// SQLite version of the data layer, for running locally or on your own server.
// src/store-pg.js has the same functions for Postgres (Vercel/Neon).
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const { expandReferences } = require('./references');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(path.join(DATA_DIR, 'uploads'), { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'oceanus.db'));
db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS lines (
    id INTEGER PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    full_name TEXT,
    era TEXT,
    description TEXT,
    sort INTEGER DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS models (
    id INTEGER PRIMARY KEY,
    line_id INTEGER NOT NULL REFERENCES lines(id),
    year TEXT,
    base_model TEXT NOT NULL,
    module TEXT,
    notes TEXT,
    image TEXT,
    sort INTEGER DEFAULT 0,
    updated_at TEXT,
    updated_by TEXT
  );
  CREATE TABLE IF NOT EXISTS refs (
    id INTEGER PRIMARY KEY,
    model_id INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    note TEXT,
    image TEXT,
    sort INTEGER DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS edits (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    who TEXT,
    model_id INTEGER,
    summary TEXT
  );
`);

function seedIfEmpty() {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM lines').get();
  if (n > 0) return;
  const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'seed', 'lineup.json'), 'utf8'));
  const insLine = db.prepare('INSERT INTO lines (slug, name, full_name, era, description, sort) VALUES (?, ?, ?, ?, ?, ?)');
  const insModel = db.prepare('INSERT INTO models (line_id, year, base_model, module, notes, sort, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const insRef = db.prepare('INSERT INTO refs (model_id, code, note, sort) VALUES (?, ?, ?, ?)');
  const now = new Date().toISOString();
  db.exec('BEGIN');
  seed.lines.forEach((line, li) => {
    const lineId = insLine.run(line.slug, line.name, line.full_name, line.era, line.description, li).lastInsertRowid;
    line.models.forEach(([year, base, module, variants, notes], mi) => {
      const modelId = insModel.run(lineId, year, base, module, notes, mi, now, 'Imported from spreadsheet').lastInsertRowid;
      expandReferences(variants).forEach((r, ri) => insRef.run(modelId, r.code, r.note, ri));
    });
  });
  db.exec('COMMIT');
  console.log('Seeded database from seed/lineup.json');
}
seedIfEmpty();

// A model's picture: its own image, else the first reference that has one.
const COVER = `COALESCE(m.image, (SELECT image FROM refs r WHERE r.model_id = m.id AND r.image IS NOT NULL ORDER BY sort LIMIT 1))`;

module.exports = {
  DATA_DIR,

  listLines() {
    return db.prepare(`SELECT l.*, (SELECT COUNT(*) FROM models m WHERE m.line_id = l.id) AS model_count
                       FROM lines l ORDER BY sort`).all();
  },

  listModels() {
    const models = db.prepare(`
      SELECT m.id, m.year, m.base_model, m.module, m.notes, m.updated_at,
             l.slug AS line_slug, l.name AS line_name, ${COVER} AS cover
      FROM models m JOIN lines l ON l.id = m.line_id
      ORDER BY l.sort, m.sort, m.id`).all();
    const refs = db.prepare('SELECT model_id, code FROM refs ORDER BY sort, id').all();
    const byModel = {};
    for (const r of refs) (byModel[r.model_id] ||= []).push(r.code);
    return models.map(m => ({ ...m, refs: byModel[m.id] || [] }));
  },

  getModel(id) {
    const m = db.prepare(`SELECT m.*, l.slug AS line_slug, l.name AS line_name
                          FROM models m JOIN lines l ON l.id = m.line_id WHERE m.id = ?`).get(id);
    if (!m) return null;
    m.refs = db.prepare('SELECT id, code, note, image FROM refs WHERE model_id = ? ORDER BY sort, id').all(id);
    m.history = db.prepare('SELECT at, who, summary FROM edits WHERE model_id = ? ORDER BY id DESC LIMIT 20').all(id);
    return m;
  },

  saveModel(id, data, who) {
    const line = db.prepare('SELECT id FROM lines WHERE slug = ?').get(data.line_slug);
    if (!line) throw new Error('Unknown line');
    if (!data.base_model || !data.base_model.trim()) throw new Error('Base model is required');
    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      if (id) {
        db.prepare(`UPDATE models SET line_id=?, year=?, base_model=?, module=?, notes=?, updated_at=?, updated_by=? WHERE id=?`)
          .run(line.id, data.year || '', data.base_model.trim(), data.module || '', data.notes || '', now, who, id);
      } else {
        const { s } = db.prepare('SELECT COALESCE(MAX(sort), -1) + 1 AS s FROM models WHERE line_id = ?').get(line.id);
        id = Number(db.prepare(`INSERT INTO models (line_id, year, base_model, module, notes, sort, updated_at, updated_by)
                                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(line.id, data.year || '', data.base_model.trim(), data.module || '', data.notes || '', s, now, who).lastInsertRowid);
      }
      // References: update kept ones, insert new ones, delete removed ones.
      const keep = new Set();
      (data.refs || []).filter(r => r.code && r.code.trim()).forEach((r, i) => {
        if (r.id) {
          db.prepare('UPDATE refs SET code=?, note=?, sort=? WHERE id=? AND model_id=?').run(r.code.trim(), r.note || '', i, r.id, id);
          keep.add(Number(r.id));
        } else {
          keep.add(Number(db.prepare('INSERT INTO refs (model_id, code, note, sort) VALUES (?, ?, ?, ?)').run(id, r.code.trim(), r.note || '', i).lastInsertRowid));
        }
      });
      for (const { id: rid } of db.prepare('SELECT id FROM refs WHERE model_id = ?').all(id)) {
        if (!keep.has(rid)) db.prepare('DELETE FROM refs WHERE id = ?').run(rid);
      }
      db.prepare('INSERT INTO edits (at, who, model_id, summary) VALUES (?, ?, ?, ?)').run(now, who, id, data.summary || 'Edited');
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return this.getModel(id);
  },

  deleteModel(id) {
    db.prepare('DELETE FROM models WHERE id = ?').run(id);
  },

  getImage(kind, id) {
    return db.prepare(`SELECT image FROM ${kind === 'ref' ? 'refs' : 'models'} WHERE id = ?`).get(id)?.image || null;
  },

  setImage(kind, id, file, who) {
    const table = kind === 'ref' ? 'refs' : 'models';
    db.prepare(`UPDATE ${table} SET image = ? WHERE id = ?`).run(file, id);
    const modelId = kind === 'ref' ? db.prepare('SELECT model_id FROM refs WHERE id = ?').get(id)?.model_id : id;
    db.prepare('INSERT INTO edits (at, who, model_id, summary) VALUES (?, ?, ?, ?)')
      .run(new Date().toISOString(), who, modelId, file ? 'Added a photo' : 'Removed a photo');
  },
};
