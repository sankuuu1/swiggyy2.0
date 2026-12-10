'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const Meal = require('../docs/assets/model.js');
const { activityHandler, memoryStore, redisStore } = require('../lib/activity.cjs');

test('a fresh share carries only the chosen meal and works under a repository subpath', async () => {
  const { source, secret } = await Meal.issue('aditi', { size: 'large', extra: false, qty: 2 });
  const url = new URL(Meal.mealURL(source, 'https://example.org/campus/?preview=local'));
  assert.equal(url.pathname, '/campus/');
  assert.equal(url.search, '');
  assert.match(url.hash, /^#meal\/v2\/deccan-kitchen-north-campus\/paneer-biryani\//);
  assert(!url.href.includes(secret));
  assert.equal(source.id, createHash('sha256').update(secret).digest('hex').slice(0, 32));
  assert.deepEqual(Meal.parseLink(url.hash), { mode: 'link', source });
  assert.equal(Meal.parseLink(url.hash.replace('north-campus', 'south-campus')).mode, 'invalid');
  assert.equal(
    Meal.parseLink(url.hash.replace('paneer-biryani', 'chicken-biryani')).mode,
    'invalid'
  );
  const fresh = Meal.newSession(Meal.parseLink(url.hash).source, 'link');
  Meal.openMeal(fresh);
  assert.equal(fresh.receiverView, 'cart');
  assert.deepEqual(fresh.cart, { size: 'large', extra: false, qty: 2, offer: false });
});

test('invalid links recover without silently changing the meal', () => {
  const prefix = '#meal/v1/aditi/' + 'b'.repeat(32) + '/';
  for (const bad of [
    'large/2/1',
    'huge/0/1',
    'regular/1/0',
    'regular/1/11',
    'regular/1/1/extra',
    'regular/1/01',
  ]) {
    assert.equal(Meal.parseLink(prefix + bad).mode, 'invalid');
  }
  assert.equal(Meal.parseLink('#other').mode, 'invalid');
  assert.equal(Meal.parseLink('').mode, 'demo');
});

test('portion, extras, quantity and coupon have independent effects on the bill', () => {
  assert.deepEqual(Meal.bill(Meal.defaultMeal), {
    unit: 189,
    items: 189,
    fees: 16,
    discount: 0,
    total: 205,
  });
  assert.equal(Meal.bill(Meal.defaultMeal, true).total, 185);
  assert.deepEqual(Meal.bill({ size: 'large', extra: false, qty: 2 }, true), {
    unit: 219,
    items: 438,
    fees: 16,
    discount: 20,
    total: 434,
  });
});

test('stock and existing-cart conflicts need an explicit decision', async () => {
  const { source } = await Meal.issue('aditi', Meal.defaultMeal);
  const existing = Meal.newSession(source, 'demo', 'existing');
  assert.equal(Meal.openMeal(existing), 'collision');
  assert.equal(existing.cart, null);
  assert.equal(Meal.checkout(existing), null);
  existing.hasExisting = false;
  assert.equal(Meal.openMeal(existing), null);
  const stock = Meal.newSession(source, 'demo', 'stock');
  assert.equal(Meal.openMeal(stock), 'stock');
  assert.equal(Meal.checkout(stock), null);
  Meal.acceptStock(stock);
  assert.equal(stock.cart.extra, false);
  assert.equal(Meal.bill(stock.cart).total, 185);
  assert.equal(source.meal.extra, true);
});

test('only a confirmed order updates the receipt and resharing snapshots the purchased version', async () => {
  const { source } = await Meal.issue('aditi', Meal.defaultMeal);
  const s = Meal.newSession(source);
  Meal.openMeal(s);
  assert.equal(s.activity, false);
  Object.assign(s.cart, { size: 'large', extra: false, qty: 2, offer: true });
  const privateSession = Meal.newSession(source);
  Meal.openMeal(privateSession);
  assert.ok(Meal.checkout(privateSession));
  assert.equal(privateSession.activity, false);
  s.shareConfirmation = true;
  const first = Meal.checkout(s);
  assert.equal(first.bill.total, 434);
  assert.equal(s.activity, true);
  assert.equal(Meal.checkout(s).id, first.id);
  const next = (await Meal.issue(Meal.recipient(source), first.meal)).source;
  assert.notEqual(next.id, source.id);
  assert.equal(next.from, 'kabir');
  assert.equal(Meal.recipient(next), 'meera');
  assert.deepEqual(next.meal, { size: 'large', extra: false, qty: 2 });
  assert.deepEqual(source.meal, Meal.defaultMeal);
});

async function request(handler, method, body) {
  let status, result;
  const response = {
    setHeader() {},
    writeHead(code) {
      status = code;
    },
    end(json) {
      result = JSON.parse(json);
    },
  };
  await handler({ method, body, headers: { 'content-type': 'application/json' } }, response);
  return { status, result };
}

test('the original sender can read a receipt, and an opened link alone has no activity', async () => {
  const api = activityHandler(memoryStore());
  const { source, secret } = await Meal.issue('aditi', Meal.defaultMeal);
  assert.deepEqual((await request(api, 'GET')).result, { mode: 'connected' });
  assert.equal((await request(api, 'POST', { action: 'read', secret })).result.confirmed, false);
  for (let i = 0; i < 2; i++) {
    assert.equal((await request(api, 'POST', { action: 'confirm', id: source.id })).status, 400);
    assert.equal((await request(api, 'POST', { action: 'confirm', id: source.id, consent: true })).status, 200);
  }
  assert.equal((await request(api, 'POST', { action: 'read', secret })).result.confirmed, true);
  assert.equal((await request(api, 'POST', { action: 'read', secret: source.id })).status, 400);
  const stranger = await Meal.issue('aditi', Meal.defaultMeal);
  assert.equal(
    (await request(api, 'POST', { action: 'read', secret: stranger.secret })).result.confirmed,
    false
  );
});

test('the static Vercel fallback and optional Redis adapter use the same receipt contract', async (t) => {
  const inactive = activityHandler(redisStore({}));
  assert.deepEqual((await request(inactive, 'GET')).result, { mode: 'browser' });
  const recorded = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://redis.example.test');
    assert.equal(init.headers.Authorization, 'Bearer test-only');
    const command = JSON.parse(init.body);
    recorded.push(command);
    return Response.json({ result: command[0] === 'GET' ? '1' : 1 });
  });
  const adapter = redisStore({
    UPSTASH_REDIS_REST_URL: 'https://redis.example.test/',
    UPSTASH_REDIS_REST_TOKEN: 'test-only',
  });
  const id = 'a'.repeat(32);
  assert.equal(await adapter.confirm(id, 'test-client'), true);
  assert.equal(await adapter.confirmed(id), true);
  assert.equal(recorded[0][3], recorded[1][1]);
  assert.equal(recorded[0].at(-1), 7 * 86400);
});
