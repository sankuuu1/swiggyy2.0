'use strict';
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { activityHandler, redisStore, memoryStore } = require('../lib/activity.cjs');
const directory = path.resolve(__dirname, '../docs');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

function createServer(store = redisStore(process.env) || memoryStore()) {
  const activity = activityHandler(store);
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/activity') return await activity(req, res);
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405);
        res.end();
        return;
      }
      const name = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
      const absolute = path.resolve(directory, name);
      if (!absolute.startsWith(directory + path.sep) || !mime[path.extname(absolute)]) {
        res.writeHead(404);
        res.end();
        return;
      }
      const data = await fs.readFile(absolute);
      res.writeHead(200, {
        'Content-Type': mime[path.extname(absolute)],
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  });
}
if (require.main === module) {
  const port = Number(process.env.PORT || 4173);
  const server = createServer();
  server.on('error', (err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () =>
    console.log('Prototype ready at http://127.0.0.1:' + server.address().port)
  );
}
module.exports = { createServer };
