'use strict';
const { createHash } = require('node:crypto');
const WEEK = 7 * 24 * 60 * 60;
const digest = (value) => createHash('sha256').update(value).digest('hex').slice(0, 32);
const storePrefix = 'campus-meal:{consented-receipt}:';
const receiptKey = (id) => storePrefix + 'receipt:' + id;

function redisStore(env) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  async function command(args) {
    const response = await fetch(url.replace(/\/$/, ''), {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) throw new Error('Receipt storage unavailable');
    const body = await response.json();
    if (body.error) throw new Error('Receipt write failed');
    return body.result;
  }
  // Repeated checkout confirmations are idempotent. Bound new demo receipts per source IP.
  const record = [
    "if redis.call('EXISTS', KEYS[1]) == 1 then return 1 end",
    "local n = redis.call('INCR', KEYS[2])",
    "if n == 1 then redis.call('EXPIRE', KEYS[2], 60) end",
    'if n > 60 then return 0 end',
    "redis.call('SET', KEYS[1], '1', 'EX', ARGV[1])",
    'return 1',
  ].join('\n');
  return {
    async confirmed(id) {
      return (await command(['GET', receiptKey(id)])) === '1';
    },
    async confirm(id, client) {
      return (
        Number(
          await command([
            'EVAL',
            record,
            2,
            receiptKey(id),
            storePrefix + 'limit:' + digest(client),
            WEEK,
          ])
        ) === 1
      );
    },
  };
}
function memoryStore() {
  const receipts = new Map();
  return {
    async confirmed(id) {
      return (receipts.get(id) || 0) > Date.now();
    },
    async confirm(id) {
      const now = Date.now();
      for (const [key, expiry] of receipts) if (expiry <= now) receipts.delete(key);
      if (!receipts.has(id)) receipts.set(id, now + WEEK * 1000);
      return true;
    },
  };
}
async function getBody(req) {
  if (req.body !== undefined) {
    const value = Buffer.isBuffer(req.body) ? req.body.toString() : req.body;
    if (typeof value === 'string') {
      if (value.length > 512) throw new Error();
      return JSON.parse(value);
    }
    return value;
  }
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 512) throw new Error();
  }
  return JSON.parse(body);
}
function activityHandler(store) {
  return async function handle(req, res) {
    function send(status, body) {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(JSON.stringify(body));
    }
    if (req.method === 'GET') return send(200, { mode: store ? 'connected' : 'browser' });
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return send(405, { error: 'Method not supported' });
    }
    if (!store) return send(503, { error: 'Activity storage is not configured' });
    if (!(req.headers['content-type'] || '').startsWith('application/json'))
      return send(415, { error: 'JSON required' });
    if (Number(req.headers['content-length'] || 0) > 512)
      return send(413, { error: 'Request too large' });
    let body;
    try {
      body = await getBody(req);
    } catch {
      return send(400, { error: 'Invalid request' });
    }
    try {
      if (
        body?.action === 'read' &&
        typeof body.secret === 'string' &&
        /^[0-9a-f]{64}$/.test(body.secret)
      )
        return send(200, { confirmed: await store.confirmed(digest(body.secret)) });
      if (
        body?.action === 'confirm' &&
        body.consent === true &&
        typeof body.id === 'string' &&
        /^[0-9a-f]{32}$/.test(body.id)
      ) {
        const client = String(
          req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'local'
        )
          .split(',')[0]
          .trim();
        return (await store.confirm(body.id, client))
          ? send(200, { ok: true })
          : send(429, { error: 'Try again later' });
      }
      return send(400, { error: 'Invalid receipt' });
    } catch {
      return send(503, { error: 'Activity temporarily unavailable' });
    }
  };
}
module.exports = { activityHandler, redisStore, memoryStore };
