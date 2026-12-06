// Preview the site on your own computer (Node 22+, nothing to install):
//   node server.js   -> builds from content/, then serves http://localhost:3000
// Restart it after changing files in content/.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

execFileSync(process.execPath, [path.join(__dirname, 'build.js')], { stdio: 'inherit' });

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json' };

http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const full = path.resolve(PUBLIC, '.' + path.posix.normalize(pathname === '/' ? '/index.html' : pathname));
  if (!full.startsWith(PUBLIC)) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(full, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full).toLowerCase()] || 'application/octet-stream' });
    res.end(buf);
  });
}).listen(PORT, () => console.log(`Oceanus Archive on http://localhost:${PORT}`));
