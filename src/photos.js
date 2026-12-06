// Photo storage: Vercel Blob when BLOB_READ_WRITE_TOKEN is set, else a local folder.
// Stored value is a full URL (Blob) or a bare filename (local, served at /uploads/).
const fs = require('node:fs');
const path = require('node:path');

const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
const LOCAL_DIR = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'uploads');

async function savePhoto(name, buffer, contentType) {
  if (useBlob) {
    const { put } = require('@vercel/blob');
    const blob = await put(`photos/${name}`, buffer, { access: 'public', contentType, addRandomSuffix: true });
    return blob.url;
  }
  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  fs.writeFileSync(path.join(LOCAL_DIR, name), buffer);
  return name;
}

async function deletePhoto(stored) {
  if (!stored) return;
  try {
    if (/^https?:/.test(stored)) { if (useBlob) await require('@vercel/blob').del(stored); }
    else fs.unlinkSync(path.join(LOCAL_DIR, path.basename(stored)));
  } catch { /* already gone */ }
}

module.exports = { savePhoto, deletePhoto, LOCAL_DIR };
