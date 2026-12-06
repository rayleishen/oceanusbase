// The /api/* routes, shared by server.js (local / own server) and api/index.js (Vercel).
const crypto = require('node:crypto');
const { savePhoto, deletePhoto } = require('./photos');

const usePg = !!(process.env.DATABASE_URL || process.env.POSTGRES_URL);
const store = usePg ? require('./store-pg') : require('./db');

const EDIT_PASSWORD = process.env.EDIT_PASSWORD || (process.env.VERCEL ? '' : 'oceanus');
if (!process.env.EDIT_PASSWORD) console.warn(process.env.VERCEL
  ? 'EDIT_PASSWORD is not set: editing is disabled until you add it in Vercel.'
  : 'EDIT_PASSWORD not set: using "oceanus". Set it before putting this online.');
const SECRET = process.env.SESSION_SECRET || 'oceanus-session:' + EDIT_PASSWORD;
const MAX_AGE = 60 * 60 * 24 * 90; // 90 days

// Signed cookie "name.expiry.signature", so logins survive serverless cold starts.
const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
function makeSession(name) {
  const v = Buffer.from(name).toString('base64url') + '.' + (Date.now() + MAX_AGE * 1000);
  return v + '.' + sign(v);
}
function editor(req) {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)session=([^;]+)/);
  if (!m || !EDIT_PASSWORD) return undefined;
  const [name, exp, sig] = m[1].split('.');
  const v = `${name}.${exp}`;
  if (!sig || sig.length !== sign(v).length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(sign(v)))) return undefined;
  if (Number(exp) < Date.now()) return undefined;
  return Buffer.from(name, 'base64url').toString();
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 4 * 1024 * 1024) {
  if (req.body !== undefined) return Promise.resolve(typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}));
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('Too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks)) : {}); } catch { reject(new Error('Bad JSON')); } });
    req.on('error', reject);
  });
}

async function route(req, res, parts) {
  const who = editor(req);
  const needEditor = () => { if (!who) { send(res, 401, { error: 'Log in to edit' }); return true; } };

  if (req.method === 'GET' && parts[0] === 'me') return send(res, 200, { editor: who || null });
  if (req.method === 'POST' && parts[0] === 'login') {
    const { password, name } = await readBody(req);
    if (!EDIT_PASSWORD) return send(res, 503, { error: 'Editing is not set up yet (no EDIT_PASSWORD)' });
    const ok = typeof password === 'string' && password.length === EDIT_PASSWORD.length &&
      crypto.timingSafeEqual(Buffer.from(password), Buffer.from(EDIT_PASSWORD));
    if (!ok) return send(res, 401, { error: 'Wrong password' });
    const display = String(name || 'Editor').slice(0, 60);
    const secure = process.env.VERCEL ? '; Secure' : '';
    return send(res, 200, { editor: display },
      { 'Set-Cookie': `session=${makeSession(display)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${MAX_AGE}${secure}` });
  }
  if (req.method === 'POST' && parts[0] === 'logout') return send(res, 200, {}, { 'Set-Cookie': 'session=; Path=/; Max-Age=0' });

  if (req.method === 'GET' && parts[0] === 'lines') return send(res, 200, await store.listLines());
  if (parts[0] === 'models') {
    const id = parts[1] ? Number(parts[1]) : null;
    if (req.method === 'GET' && !id) return send(res, 200, await store.listModels());
    if (req.method === 'GET') { const m = await store.getModel(id); return m ? send(res, 200, m) : send(res, 404, { error: 'Not found' }); }
    if (needEditor()) return;
    if (req.method === 'POST' && !id) return send(res, 201, await store.saveModel(null, await readBody(req), who));
    if (req.method === 'PUT') return send(res, 200, await store.saveModel(id, await readBody(req), who));
    if (req.method === 'DELETE') { await store.deleteModel(id); return send(res, 200, {}); }
  }
  // POST /api/images { kind: 'model'|'ref', id, dataUrl }  (dataUrl null removes the photo)
  if (req.method === 'POST' && parts[0] === 'images') {
    if (needEditor()) return;
    const { kind: k, id, dataUrl } = await readBody(req);
    const kind = k === 'ref' ? 'ref' : 'model';
    let stored = null;
    if (dataUrl) {
      const m = /^data:image\/(png|jpe?g|webp);base64,(.+)$/.exec(dataUrl);
      if (!m) return send(res, 400, { error: 'Use a PNG, JPEG or WebP image' });
      const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
      stored = await savePhoto(`${kind}-${Number(id)}-${Date.now()}.${ext}`, Buffer.from(m[2], 'base64'), `image/${m[1]}`);
    }
    const old = await store.getImage(kind, Number(id));
    await store.setImage(kind, Number(id), stored, who);
    await deletePhoto(old);
    return send(res, 200, { image: stored });
  }
  send(res, 404, { error: 'Unknown endpoint' });
}

// parts: path segments after /api, e.g. ['models', '3']
async function handle(req, res, parts) {
  try {
    await route(req, res, parts);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 400, { error: e.message });
  }
}

module.exports = { handle };
