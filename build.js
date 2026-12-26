// Turns the files in content/ into the data the website reads.
//   node build.js   -> public/data/catalog.json and public/photos/
// Vercel runs this on every push. If a watch file can't be read, the build
// stops with a message saying which file and why, and the old site stays up.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const WATCHES = path.join(ROOT, 'content', 'watches');
const PHOTOS = path.join(ROOT, 'content', 'photos');
const REFDOCS = path.join(ROOT, 'content', 'references');
const MANUALS = path.join(ROOT, 'content', 'manuals.md');
const MATERIALS = path.join(ROOT, 'content', 'materials.md');
const OUT = path.join(ROOT, 'public');
const REPO = process.env.VERCEL_GIT_REPO_OWNER && process.env.VERCEL_GIT_REPO_SLUG
  ? `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}` : 'rayleishen/oceanusbase';
const BRANCH = process.env.VERCEL_GIT_COMMIT_REF || 'main';
const IMAGE = /\.(jpe?g|png|webp)$/i;

const errors = [];
const warnings = [];
const rel = f => path.relative(ROOT, f);

// "Key: value" lines at the top, then "## Section" blocks.
function parse(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const fields = {};
  const sections = {};
  let current = null;
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    const heading = line.match(/^#{1,6}\s*(.+?)\s*$/);
    if (heading) { current = heading[1].toLowerCase(); sections[current] = []; continue; }
    if (current) { sections[current].push(line); continue; }
    const kv = line.match(/^([A-Za-z ]+):\s*(.*)$/);
    if (kv) fields[kv[1].trim().toLowerCase()] = kv[2].trim();
    else if (line.trim()) (sections._intro ||= []).push(line);
  }
  const block = name => (sections[name] || []).join('\n').trim();
  return { fields, block, sections };
}

// Sizes are shown in mm (height × width × thickness), as Casio lists them; a size written in cm is turned into mm.
function fmtSize(v) {
  const m = String(v || '').match(/([\d.]+)\s*[×xX*]\s*([\d.]+)\s*[×xX*]\s*([\d.]+)\s*(mm|cm)?/);
  // A single number is a case diameter: "37 mm".
  if (!m) { const d = String(v || '').match(/^\s*([\d.]+)\s*(mm|cm)\s*$/i); return d ? `${Number((Number(d[1]) * (d[2].toLowerCase() === 'cm' ? 10 : 1)).toFixed(2))} mm` : ''; }
  const k = (m[4] || 'mm').toLowerCase() === 'cm' ? 10 : 1;
  return [m[1], m[2], m[3]].map(n => String(Number((Number(n) * k).toFixed(2)))).join(' × ') + ' mm';
}
// Lug width (the band width where it meets the case), in mm: "22 mm".
const fmtLug = v => { if (/integrated/i.test(String(v || ''))) return 'Integrated'; const m = String(v || '').match(/([\d.]+)\s*mm/i); return m ? `${Number(m[1])} mm` : ''; };
const fmtWeight = v => { const m = String(v || '').match(/([\d.]+)\s*g/i); return m ? `${Number(m[1])} g` : ''; };

// "- OCW-S4000C-1AJF (Edo Kiriko)" -> { code, note }
function parseRefs(lines, file) {
  return lines.map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^[-*]\s*(\S+)\s*(.*)$/);
    if (!m) { warnings.push(`${rel(file)}: ignored a line under References that doesn't start with "-": ${l}`); return null; }
    let note = m[2].replace(/^\((.*)\)$/, '$1').replace(/^[–—:-]\s*/, '').trim(), module = '', size = '', weight = '', lug = '';
    // Optional own materials: "(2018, Band: Titanium)", also "Case:" and "Glass:" (content/materials.md).
    const own = {};
    note = note.replace(/(^|,)\s*(Case|Glass|Band)\s*:\s*([^,]+?)\s*(?=,|$)/gi, (all, lead, k, v) => { own[k.toLowerCase()] = v; return lead; });
    // Optional own size / weight (e.g. a leather-band version): "(2024, Size 47.5 × 42.8 × 9.5 mm, Weight 62 g)".
    note = note.replace(/(^|,)\s*Size:?\s*((?:[\d.]+\s*[×xX*]\s*[\d.]+\s*[×xX*]\s*)?[\d.]+\s*(?:mm|cm))\s*(?=,|$)/i, (all, lead, v) => { size = fmtSize(v); return lead; })
      .replace(/(^|,)\s*Weight:?\s*([\d.]+\s*g)\s*(?=,|$)/i, (all, lead, v) => { weight = fmtWeight(v); return lead; })
      // Optional own lug width: "(2024, Lug width 22 mm)".
      .replace(/(^|,)\s*Lug width:?\s*([\d.]+\s*mm)\s*(?=,|$)/i, (all, lead, v) => { lug = fmtLug(v); return lead; });
    // Optional own module inside the brackets: "(2004, Mod. 3731)" -> module 3731, note "2004".
    note = note.replace(/(^|,)\s*Mod(?:ule)?\.?\s*([\d?]+(?:\s*\/\s*[\d?]+)*)\s*(?=,|$)/i, (all, lead, num) => { module = num.replace(/\s+/g, ' '); return lead; })
      .replace(/(,\s*)+,/g, ',').replace(/^\s*,\s*|\s*,\s*$/g, '').trim();
    return { code: m[1].replace(/[,;]$/, ''), note, module, size, weight, lug, own };
  }).filter(Boolean);
}

// Case and bezel, Glass, Band: worked out from the rules in content/materials.md.
const matRules = { steel: [], tOnly: [], arc2From: 5219, arc1: [] };
if (fs.existsSync(MATERIALS)) {
  for (const l of fs.readFileSync(MATERIALS, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Za-z -]+?)\s*:\s*(.*)$/);
    if (!m) continue;
    const k = m[1].toLowerCase(), list = m[2].split(/[,\s]+/).filter(Boolean).map(x => x.toUpperCase());
    if (k === 'stainless steel') matRules.steel = list;
    else if (k === 'titanium only with t') matRules.tOnly = list;
    else if (k === 'double-sided arc from module') matRules.arc2From = Number(list[0]) || matRules.arc2From;
    else if (k === 'single arc modules') matRules.arc1 = list.map(Number);
  }
}
// The letters after the model number: OCW-500TDJ-1A -> TDJ, OCW-T2600RL-3A -> RL.
const refLetters = code => ((String(code).toUpperCase().match(/^[A-Z]+-[A-Z]*?\d+([A-Z]*)/) || [])[1] || '');
function materials(series, code, module) {
  const base = String(series).toUpperCase().trim(), letters = refLetters(code);
  const metal = matRules.steel.includes(base) ? 'Stainless Steel'
    : matRules.tOnly.includes(base) ? (letters.includes('T') ? 'Titanium' : 'Stainless Steel') : 'Titanium';
  const glassOf = n => n >= matRules.arc2From && !matRules.arc1.includes(n) ? 'Sapphire with double-sided ARC' : 'Sapphire with ARC';
  const mods = (String(module).match(/\d+/g) || []).map(Number);
  const glass = mods.length ? [...new Set(mods.map(glassOf))].join(' / ') : 'Sapphire with ARC';
  return { case: metal, glass, band: letters.includes('L') ? 'Leather' : metal };
}

// "Titanium/Sapphire" -> "Titanium / Sapphire": a slash between words on the site has a space each side (Raymond, 2026-12-26).
// Links (anything with "://" or "www.") and numbers such as 1/100 are left alone.
const spaceSlash = t => String(t || '').split(/(\s+)/).map(w => /:\/\/|^www\./i.test(w) ? w
  : w.replace(/([A-Za-z)\]])\/(?=[A-Za-z(\[])/g, '$1 / ')).join('');

const firstYear = y => Number((String(y).match(/\d{4}/) || [9999])[0]);

// Photos: named after a reference code (OCW-S7000-1AJF.jpg) or a watch file (OCW-S7000-S400.jpg).
const photos = {};
if (fs.existsSync(PHOTOS)) {
  for (const f of fs.readdirSync(PHOTOS)) {
    if (!IMAGE.test(f)) continue;
    photos[f.replace(IMAGE, '').toUpperCase()] = f;
  }
}
const used = new Set();
// High resolution versions: content/photos/large/<same name>. Shown on the detail pages, the photo
// viewer and Compare; lists and cards keep using the small file so they stay quick to load.
const LARGE = path.join(PHOTOS, 'large');
const large = {};
if (fs.existsSync(LARGE)) for (const f of fs.readdirSync(LARGE)) if (IMAGE.test(f)) large[f.replace(IMAGE, '').toUpperCase()] = f;
// Optional description for one reference: content/references/<CODE>.md (plain text).
const refDocs = {};
if (fs.existsSync(REFDOCS)) {
  for (const f of fs.readdirSync(REFDOCS)) {
    if (!f.endsWith('.md')) continue;
    refDocs[f.replace(/\.md$/, '').toUpperCase()] = { file: `content/references/${f}`,
      text: fs.readFileSync(path.join(REFDOCS, f), 'utf8').replace(/\r\n/g, '\n').trim() };
  }
}
const docFor = code => refDocs[code.toUpperCase()] || null;
const photoFor = key => { const f = photos[key.toUpperCase()]; if (f) used.add(f); return f || null; };
// Extra photos of a reference: <CODE>-2, <CODE>-3, ... (shown on its detail page only).
const extrasFor = code => { const out = []; for (let n = 2; n <= 20; n++) { const f = photos[`${code}-${n}`.toUpperCase()]; if (f) { used.add(f); out.push(f); } } return out; };

const lines = [];
const models = [];
for (const dir of fs.readdirSync(WATCHES, { withFileTypes: true }).filter(d => d.isDirectory())) {
  const lineDir = path.join(WATCHES, dir.name);
  const aboutFile = path.join(lineDir, '_line.md');
  let line = { slug: dir.name, name: dir.name, full_name: dir.name, era: '', description: '', order: 99 };
  if (fs.existsSync(aboutFile)) {
    const { fields, sections } = parse(aboutFile);
    line = { slug: dir.name, name: fields.name || dir.name, full_name: fields['full name'] || fields.name || dir.name,
      era: fields.era || '', description: (sections._intro || []).join(' ').trim(), order: Number(fields.order) || 99,
      // Optional "Model order: module": watches listed by module number (lowest first) instead of by release date.
      model_order: (fields['model order'] || '').trim().toLowerCase() };
  }
  lines.push(line);

  for (const f of fs.readdirSync(lineDir).filter(f => f.endsWith('.md') && !f.startsWith('_')).sort()) {
    const file = path.join(lineDir, f);
    const { fields, block } = parse(file);
    if (!fields.model) { errors.push(`${rel(file)}: the first line must be "Model: ..." (for example "Model: OCW-S7000")`); continue; }
    const name = f.replace(/\.md$/, '');
    // "Size:", "Weight:" and "Lug width:" at the top apply to every reference of the watch unless a reference has its own.
    const mSize = fmtSize(fields.size), mWeight = fmtWeight(fields.weight), mLug = fmtLug(fields['lug width']);
    const refs = parseRefs(block('references').split('\n'), file).map(({ own, ...r }) => { const d = docFor(r.code);
      const mat = materials(fields.model, r.code, r.module || fields.module || '');
      for (const k of ['case', 'glass', 'band']) r[k] = spaceSlash(own[k] || fields[k] || mat[k]);
      r.note = spaceSlash(r.note);
      // A leather band with no leather named is cowhide (Raymond, 2026-12-26); "Leather (Crocodile)" etc. stay as written.
      if (/^leather$/i.test(String(r.band).trim())) r.band = 'Leather (Cowhide)';
      return { ...r, size: r.size || mSize, weight: r.weight || mWeight, lug: r.lug || mLug, image: photoFor(r.code), extra_images: extrasFor(r.code), description: d ? spaceSlash(d.text) : '', doc_file: d ? d.file : '' }; });
    models.push({
      id: `${dir.name}/${name}`,
      line: dir.name,
      base_model: fields.model,
      year: fields.year || '',
      module: fields.module || '',
      sort: Number(fields.sort) || 50,
      // Optional "After: <watch file name>": list this watch right after that one in its line, whatever the years.
      // "Always after:" does the same, and also counts between different modules in a module-ordered line.
      after: fields['always after'] || fields.after || '', always_after: !!fields['always after'],
      // Optional "Ref order: release": references listed by release date (J models first within a date) instead of by code.
      // "Ref order: j first": all J models first, then the rest, each by code. "Ref order: file": as written in the file.
      ref_order: (fields['ref order'] || '').trim().toLowerCase(),
      // Optional "Also in: three-hands": the watch is also listed under that line.
      also: (fields['also in'] || '').split(/[,\s]+/).filter(Boolean),
      notes: spaceSlash(block('notes')),
      image: photoFor(name),
      // A pair can have extra photos too: <watch file name>-2, -3, ...
      extra_images: dir.name === 'pair' ? extrasFor(name) : [],
      refs,
      file: rel(file).split(path.sep).join('/'),
    });
  }
}

// Pair entries (and "Also in" copies) take each watch's size and weight from its own page.
for (const p of models.filter(m => m.line === 'pair')) for (const r of p.refs) {
  const hr = models.filter(h => h.line !== 'pair').flatMap(h => h.refs).find(x => x.code === r.code);
  if (hr) { r.size = r.size || hr.size; r.weight = r.weight || hr.weight; r.case = hr.case; r.glass = hr.glass; r.band = hr.band; }
}

// Pair entries: Release and Module come from each watch's own page, so they never drift.
// Release: one date when both watches came out the same year (the later/more exact one), otherwise both ("March 2014 / March 2012").
// Module: each watch's module, men's first, a shared module shown once.
{
  const NOTE_DATE = /^\s*((?:[A-Za-z]+\.?\s+)?\d{4}\??)(?=\s*(,|$))/;
  const MONS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  const key = d => { const m = String(d).match(/(?:([A-Za-z]+)\.?\s+)?(\d{4})/); return m ? Number(m[2]) * 100 + (m[1] ? MONS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1 : 0) - (/\?/.test(d) ? 0.5 : 0) : 0; };
  for (const p of models.filter(m => m.line === 'pair')) {
    const parts = p.refs.map(r => {
      const home = models.find(h => h.line !== 'pair' && h.refs.some(x => x.code === r.code));
      const hr = home && home.refs.find(x => x.code === r.code);
      const date = ((hr && hr.note.match(NOTE_DATE)) || [])[1] || (home && home.year) || ((r.note.match(NOTE_DATE)) || [])[1] || '';
      if (!home) warnings.push(`${p.file}: ${r.code} isn't listed in any other line, so its date and module come from the pair file`);
      return { date, module: (hr && hr.module) || (home && home.module) || '' };
    });
    const dates = parts.map(x => x.date).filter(Boolean);
    if (dates.length) {
      const years = new Set(dates.map(d => d.match(/\d{4}/)[0]));
      p.year = years.size === 1 ? dates.reduce((a, b) => key(b) > key(a) ? b : a) : [...new Set(dates)].join(' / ');
    }
    const mods = [...new Set(parts.flatMap(x => x.module.split(/\s*[\/,]\s*/)).map(x => x.trim()).filter(Boolean))];
    if (mods.length) p.module = mods.join(' / ');
  }
}

lines.sort((a, b) => a.order - b.order);
// Oldest first by the model's release date (month counts when given, a year alone comes before the months of that year); ties by the optional "Sort:" number (lower first, default 50), then by the earliest reference year, then by name (numbers in order).
const refYear = m => Math.min(9999, ...m.refs.map(r => firstYear(r.note)));
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const dateKey = y => { const n = firstYear(y), m = String(y).match(/([A-Za-z]+)\.?\s+(\d{4})/);
  return n * 100 + (m && Number(m[2]) === n ? MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1 : 0); };
models.sort((a, b) => dateKey(a.year) - dateKey(b.year) || a.sort - b.sort || refYear(a) - refYear(b)
  || a.base_model.localeCompare(b.base_model, undefined, { numeric: true }));
// Lines with "Model order: module": lowest module number first (release date order is kept within one module).
const byModule = new Set(lines.filter(l => l.model_order === 'module').map(l => l.slug));
const modNum = m => Number((String(m.module).match(/\d+/) || [])[0]) || 99999;
for (const slug of byModule) {
  const slots = models.map((m, i) => (m.line === slug ? i : -1)).filter(i => i >= 0);
  const sorted = slots.map(i => models[i]).sort((a, b) => modNum(a) - modNum(b));
  slots.forEach((i, k) => { models[i] = sorted[k]; });
}
// Repeated a few times so chains (A after B, B after C) settle whatever order they are read in.
// In a module-ordered line an "After:" only counts between two watches with the same module ("Always after:" is the exception).
for (let pass = 0; pass < 5; pass++) for (const m of models.filter(m => m.after)) {
  const target = models.find(t => t.id === `${m.line}/${m.after}` || t.base_model === m.after);
  if (!target) { if (pass === 0) warnings.push(`${m.file}: "After: ${m.after}" doesn't match a watch file in the same line, so it was ignored`); continue; }
  if (byModule.has(m.line) && !m.always_after && modNum(target) !== modNum(m)) continue;
  models.splice(models.indexOf(m), 1);
  models.splice(models.indexOf(target) + 1, 0, m);
}

const codes = {};
for (const m of models) for (const r of m.refs) (codes[r.code] ||= []).push(m.file);
for (const [code, files] of Object.entries(codes)) if (files.length > 1) warnings.push(`Reference ${code} is listed more than once: ${files.join(', ')}`);
for (const f of Object.values(photos)) if (!used.has(f)) warnings.push(`content/photos/${f} doesn't match any reference code or watch file name, so it isn't shown`);

const slugs = new Set(lines.map(l => l.slug));
for (const m of models) for (const a of m.also) if (!slugs.has(a)) warnings.push(`${m.file}: "Also in: ${a}" doesn't match a line folder`);

for (const w of warnings) console.warn('Note: ' + w);
if (errors.length) {
  for (const e of errors) console.error('Problem: ' + e);
  console.error(`\nThe site was not updated because of ${errors.length} problem(s) above.`);
  process.exit(1);
}

// Modules with no manual on a Casio site (content/manuals.md): "English: 4740, 5701" etc.
const manualsMissing = { en: [], ja: [], zh: [] };
// Direct links for single manuals: "- 5728 English: https://..." -> { '5728 en': 'https://...' }.
const manualLinks = {};
if (fs.existsSync(MANUALS)) {
  const keys = { english: 'en', '日本語': 'ja', japanese: 'ja', '中文': 'zh', chinese: 'zh' };
  for (const l of fs.readFileSync(MANUALS, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([^:#]+?)\s*:\s*(.*)$/);
    const k = m && keys[m[1].toLowerCase()];
    const d = l.match(/^\s*-\s*(\d+)\s+(\S+?)\s*:\s*(https:\/\/\S+)\s*$/);
    if (d && keys[d[2].toLowerCase()]) manualLinks[`${d[1]} ${keys[d[2].toLowerCase()]}`] = d[3];
    if (k) manualsMissing[k].push(...(m[2].match(/\d+/g) || []));
  }
}

// Home page photos (content/home.md): "Banner: CODE, CODE, CODE" and "- <section folder>: PHOTO NAME".
const HOME = path.join(ROOT, 'content', 'home.md');
const home = { banner: [], covers: {}, order: [] }, homeCuts = new Set();
if (fs.existsSync(HOME)) {
  for (const l of fs.readFileSync(HOME, 'utf8').split(/\r?\n/)) {
    const b = l.match(/^\s*banner\s*:\s*(.*)$/i), c = l.match(/^\s*-\s*([a-z-]+)\s*:\s*(\S*)/i);
    if (b) for (const code of b[1].split(/[,\s]+/).filter(Boolean)) {
      const image = photoFor(code);
      // A cut-out with a see-through background (content/photos/home/<CODE>.png) is used for the banner if there is one.
      const cut = fs.existsSync(path.join(PHOTOS, 'home', `${code}.png`)) ? `home/${code}.png` : null;
      if (cut) homeCuts.add(cut);
      if (image) home.banner.push({ code: code.toUpperCase(), image: cut || image, cutout: !!cut }); else console.warn(`content/home.md: no photo named ${code}`);
    }
    if (c) home.order.push(c[1].toLowerCase());
    if (c && c[2]) { const image = photoFor(c[2]); if (image) home.covers[c[1].toLowerCase()] = image; else console.warn(`content/home.md: no photo named ${c[2]}`); }
  }
}

fs.rmSync(path.join(OUT, 'photos'), { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'photos'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'data'), { recursive: true });
for (const f of used) fs.copyFileSync(path.join(PHOTOS, f), path.join(OUT, 'photos', f));
if (homeCuts.size) fs.mkdirSync(path.join(OUT, 'photos', 'home'), { recursive: true });
for (const f of homeCuts) fs.copyFileSync(path.join(PHOTOS, f), path.join(OUT, 'photos', f));
// Small file name -> large file, for photos that are in use.
const largePhotos = {};
for (const f of used) {
  const big = large[f.replace(IMAGE, '').toUpperCase()];
  if (big) largePhotos[f] = `large/${big}`;
}
if (Object.keys(largePhotos).length) fs.mkdirSync(path.join(OUT, 'photos', 'large'), { recursive: true });
for (const f of Object.values(largePhotos)) fs.copyFileSync(path.join(PHOTOS, f), path.join(OUT, 'photos', f));
fs.writeFileSync(path.join(OUT, 'data', 'catalog.json'), JSON.stringify({
  repo: REPO, branch: BRANCH, built_at: new Date().toISOString(), lines, models, manuals_missing: manualsMissing, manual_links: manualLinks, home, large_photos: largePhotos,
}));
console.log(`Built ${models.length} watches, ${models.reduce((n, m) => n + m.refs.length, 0)} references, ${used.size} photos.`);

// Cache-busting: index.html asks for app.js and styles.css with a "?v=" made from their contents,
// so a returning visitor always gets the matching new files after a change.
{
  const hash = f => require('node:crypto').createHash('md5').update(fs.readFileSync(path.join(OUT, f))).digest('hex').slice(0, 10);
  const idx = path.join(OUT, 'index.html');
  let html = fs.readFileSync(idx, 'utf8');
  for (const f of ['app.js', 'styles.css', 'lightbox.js']) html = html.replace(new RegExp(`/${f.replace('.', '\\.')}(\\?v=[^"]*)?"`), `/${f}?v=${hash(f)}"`);
  fs.writeFileSync(idx, html);
}
