// Dependency-free, local preview. Only these three public fixture files are served.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const files = {
  '/': ['tests/preview.html', 'text/html; charset=utf-8'],
  '/tests/lampa-fixture.js': ['tests/lampa-fixture.js', 'text/javascript; charset=utf-8'],
  '/ladd/themes.js': ['ladd/themes.js', 'text/javascript; charset=utf-8']
};
const port = Number(process.env.PORT || 4173);
http.createServer((req, res) => {
  const route = files[new URL(req.url, 'http://preview').pathname];
  if (!route) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'Content-Type': route[1], 'Cache-Control': 'no-store' });
  fs.createReadStream(path.join(__dirname, '..', route[0])).pipe(res);
}).listen(port, '0.0.0.0', () => {
  console.log(`NES theme preview on port ${port} (mock Lampa API, no external assets)`);
});
