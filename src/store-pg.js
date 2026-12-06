// Postgres version of the data layer (used on Vercel with Neon/Supabase, or any
// Postgres via DATABASE_URL). Same functions as src/db.js, but async.
const { Pool } = require('pg');
const { expandReferences } = require('./references');
const seed = require('../seed/lineup.json');

const pool = new Pool({ connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL, max: 3 });
const q = async (text, params) => (await pool.query(text, params)).rows;

let ready;
function init() {
  return (ready ||= (async () => {
    await q(`
      CREATE TABLE IF NOT EXISTS lines (
        id SERIAL PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
        full_name TEXT, era TEXT, description TEXT, sort INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS models (
        id SERIAL PRIMARY KEY, line_id INTEGER NOT NULL REFERENCES lines(id),
        year TEXT, base_model TEXT NOT NULL, module TEXT, notes TEXT, image TEXT,
        sort INTEGER DEFAULT 0, updated_at TEXT, updated_by TEXT);
      CREATE TABLE IF NOT EXISTS refs (
        id SERIAL PRIMARY KEY, model_id INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
        code TEXT NOT NULL, note TEXT, image TEXT, sort INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS edits (
        id SERIAL PRIMARY KEY, at TEXT NOT NULL, who TEXT, model_id INTEGER, summary TEXT);`);
    const [{ n }] = await q('SELECT COUNT(*)::int AS n FROM lines');
    if (n > 0) return;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const now = new Date().toISOString();
      for (const [li, line] of seed.lines.entries()) {
        const { rows: [{ id: lineId }] } = await client.query(
          'INSERT INTO lines (slug, name, full_name, era, description, sort) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
          [line.slug, line.name, line.full_name, line.era, line.description, li]);
        for (const [mi, [year, base, module, variants, notes]] of line.models.entries()) {
          const { rows: [{ id: modelId }] } = await client.query(
            'INSERT INTO models (line_id, year, base_model, module, notes, sort, updated_at, updated_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',
            [lineId, year, base, module, notes, mi, now, 'Imported from spreadsheet']);
          for (const [ri, r] of expandReferences(variants).entries())
            await client.query('INSERT INTO refs (model_id, code, note, sort) VALUES ($1,$2,$3,$4)', [modelId, r.code, r.note, ri]);
        }
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      ready = null;
      throw e;
    } finally {
      client.release();
    }
  })());
}

const COVER = `COALESCE(m.image, (SELECT image FROM refs r WHERE r.model_id = m.id AND r.image IS NOT NULL ORDER BY sort LIMIT 1))`;

module.exports = {
  async listLines() {
    await init();
    return q(`SELECT l.*, (SELECT COUNT(*)::int FROM models m WHERE m.line_id = l.id) AS model_count FROM lines l ORDER BY sort`);
  },

  async listModels() {
    await init();
    const models = await q(`
      SELECT m.id, m.year, m.base_model, m.module, m.notes, m.updated_at,
             l.slug AS line_slug, l.name AS line_name, ${COVER} AS cover
      FROM models m JOIN lines l ON l.id = m.line_id ORDER BY l.sort, m.sort, m.id`);
    const refs = await q('SELECT model_id, code FROM refs ORDER BY sort, id');
    const byModel = {};
    for (const r of refs) (byModel[r.model_id] ||= []).push(r.code);
    return models.map(m => ({ ...m, refs: byModel[m.id] || [] }));
  },

  async getModel(id) {
    await init();
    const [m] = await q(`SELECT m.*, l.slug AS line_slug, l.name AS line_name
                         FROM models m JOIN lines l ON l.id = m.line_id WHERE m.id = $1`, [id]);
    if (!m) return null;
    m.refs = await q('SELECT id, code, note, image FROM refs WHERE model_id = $1 ORDER BY sort, id', [id]);
    m.history = await q('SELECT at, who, summary FROM edits WHERE model_id = $1 ORDER BY id DESC LIMIT 20', [id]);
    return m;
  },

  async saveModel(id, data, who) {
    await init();
    const [line] = await q('SELECT id FROM lines WHERE slug = $1', [data.line_slug]);
    if (!line) throw new Error('Unknown line');
    if (!data.base_model || !data.base_model.trim()) throw new Error('Base model is required');
    const now = new Date().toISOString();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const vals = [line.id, data.year || '', data.base_model.trim(), data.module || '', data.notes || '', now, who];
      if (id) {
        await client.query('UPDATE models SET line_id=$1, year=$2, base_model=$3, module=$4, notes=$5, updated_at=$6, updated_by=$7 WHERE id=$8', [...vals, id]);
      } else {
        const { rows: [{ s }] } = await client.query('SELECT COALESCE(MAX(sort), -1) + 1 AS s FROM models WHERE line_id = $1', [line.id]);
        ({ rows: [{ id }] } = await client.query(
          'INSERT INTO models (line_id, year, base_model, module, notes, updated_at, updated_by, sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', [...vals, s]));
      }
      const keep = [];
      for (const [i, r] of (data.refs || []).filter(r => r.code && r.code.trim()).entries()) {
        if (r.id) {
          await client.query('UPDATE refs SET code=$1, note=$2, sort=$3 WHERE id=$4 AND model_id=$5', [r.code.trim(), r.note || '', i, r.id, id]);
          keep.push(Number(r.id));
        } else {
          const { rows: [n] } = await client.query('INSERT INTO refs (model_id, code, note, sort) VALUES ($1,$2,$3,$4) RETURNING id', [id, r.code.trim(), r.note || '', i]);
          keep.push(n.id);
        }
      }
      await client.query('DELETE FROM refs WHERE model_id = $1 AND NOT (id = ANY($2::int[]))', [id, keep]);
      await client.query('INSERT INTO edits (at, who, model_id, summary) VALUES ($1,$2,$3,$4)', [now, who, id, data.summary || 'Edited']);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
    return this.getModel(id);
  },

  async deleteModel(id) {
    await q('DELETE FROM models WHERE id = $1', [id]);
  },

  async getImage(kind, id) {
    const [row] = await q(`SELECT image FROM ${kind === 'ref' ? 'refs' : 'models'} WHERE id = $1`, [id]);
    return row?.image || null;
  },

  async setImage(kind, id, file, who) {
    await q(`UPDATE ${kind === 'ref' ? 'refs' : 'models'} SET image = $1 WHERE id = $2`, [file, id]);
    const modelId = kind === 'ref' ? (await q('SELECT model_id FROM refs WHERE id = $1', [id]))[0]?.model_id : id;
    await q('INSERT INTO edits (at, who, model_id, summary) VALUES ($1,$2,$3,$4)',
      [new Date().toISOString(), who, modelId, file ? 'Added a photo' : 'Removed a photo']);
  },
};
