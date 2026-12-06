// Oceanus Wiki for running locally or on your own server (Node 22.5+).
//   node server.js            -> http://localhost:3000
// Env: PORT, EDIT_PASSWORD, DATA_DIR (SQLite db + photos).
// Set DATABASE_URL to use Postgres instead of SQLite. On Vercel, api/index.js is used instead of this file.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { handle } = require('./src/api');
const { LOCAL_DIR } = require('./src/photos');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json' };

function serveFile(res, file, root) {
  const full = path.resolve(root, '.' + path.posix.normalize('/' + file));
  if (!full.startsWith(root)) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(full, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full).toLowerCase()] || 'application/octet-stream' });
    res.end(buf);
  });
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) return handle(req, res, url.pathname.split('/').filter(Boolean).slice(1));
  if (url.pathname.startsWith('/uploads/')) return serveFile(res, url.pathname.slice('/uploads/'.length), LOCAL_DIR);
  serveFile(res, url.pathname === '/' ? 'index.html' : url.pathname.slice(1), PUBLIC);
}).listen(PORT, () => console.log(`Oceanus Wiki on http://localhost:${PORT}`));
