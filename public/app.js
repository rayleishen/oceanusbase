// Oceanus Archive front end: vanilla JS, read-only, data from /data/catalog.json
// (built from content/ by build.js).
//   #/            browse (list or tiles)
//   #/watch/<line>/<file>   watch page
//   #/ref/<line>/<file>/<code>   one reference
//   #/module/<number>   every reference that uses that module
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const family = m => { const n = m.base_model || '', w = m.line === 'pair' ? 'Pair' : 'Series'; return n.endsWith(' ' + w) ? n : `${n} ${w}`; };
const state = {
  data: null, lines: [], models: [],
  // ?view=tiles or ?view=list in the URL wins, so both layouts can be linked side by side.
  layout: new URLSearchParams(location.search).get('view') || localStorage.getItem('layout') || 'list',
  line: localStorage.getItem('line') || 'all',
  q: '',
};

// Dates may carry a month ("June 2009"). The front page shows only the year; detail pages show it all.
const MONTH = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
const DATE = new RegExp(`^(?:${MONTH}\\s+)?\\d{4}\\??`, 'i');
const yearOnly = s => String(s || '').replace(new RegExp(`\\b${MONTH}\\s+(?=\\d{4})`, 'gi'), '');
// Months are always shown spelled out in full ("Feb" / "Feb." / "Sept" -> "February", "September").
const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fullMonths = s => String(s || '').replace(new RegExp(`\\b${MONTH}(?=\\s+\\d{4})`, 'gi'), m => FULL.find(f => f.toLowerCase().startsWith(m.replace('.', '').toLowerCase().slice(0, 3))));
// "4766 / 5012", "5054?" -> ["4766", "5012"], ["5054"]
const modules = v => String(v || '').split(/[\/,]/).map(x => x.replace(/\?/g, '').trim()).filter(x => /\d/.test(x));
// Module numbers as links. Inside a tile or list row (itself a link) they are spans handled by a click listener.
const modLinks = (v, nested = false) => modules(v).map(n => nested
  ? `<span class="mod-link" role="link" tabindex="0" data-mod="${esc(n)}">${esc(n)}</span>`
  : `<a class="mod-link" href="#/module/${encodeURIComponent(n)}">${esc(n)}</a>`).join(' / ');
const MONTH_NUM = d => { const m = d.match(new RegExp(`^${MONTH}`, 'i')); return m ? FULL.findIndex(f => f.toLowerCase().startsWith(m[0].replace('.', '').toLowerCase().slice(0, 3))) + 1 : 0; };
const photoUrl = f => '/photos/' + encodeURIComponent(f);
const img = (file, code, line, cls = '') => file
  ? `<img class="photo ${cls}" src="${esc(photoUrl(file))}" alt="${esc(code)}" loading="lazy">`
  : `<div class="ph-wrap ${cls}">${watchPlaceholder(code, line)}</div>`;
const cover = m => m.image || m.refs.find(r => r.image)?.image || null;
// A watch belongs to its own line and to any listed under "Also in:".
const inLine = (m, slug) => m.line === slug || (m.also || []).includes(slug);
// A negative "Sort:" puts a watch at the top of its own line (not of lines it is "Also in").
const pin = (m, slug) => (m.line === slug && m.sort < 0 ? m.sort : 0);
const lineName = slug => state.lines.find(l => l.slug === slug)?.name || slug;

// ---------- browse ----------
function filtered() {
  const q = state.q.trim().toLowerCase();
  return state.models.filter(m => (state.line === 'all' || inLine(m, state.line)) &&
    (!q || [m.base_model, m.module, m.year, m.notes, lineName(m.line), ...m.refs.map(r => r.code + ' ' + r.note + ' ' + (r.description || ''))].join(' ').toLowerCase().includes(q)));
}

function refChips(refs, max) {
  const shown = refs.slice(0, max).map(r => `<span class="chip mono">${esc(r.code)}</span>`).join('');
  return shown + (refs.length > max ? `<span class="chip more">+${refs.length - max}</span>` : '');
}

function tiles(models) {
  return `<div class="tiles">${models.map(m => `
    <a class="tile line-${m.line}" href="#/watch/${m.id}">
      ${img(cover(m), m.refs[0]?.code || m.base_model, m.line)}
      ${cover(m) ? '' : '<span class="no-photo">No photo yet</span>'}
      <div class="tile-body">
        <div class="tile-title">${esc(family(m))}</div>
        <div class="meta">${esc(yearOnly(m.year))}${m.module ? ` · Mod. ${modLinks(m.module, true)}` : ''}</div>
        <div class="meta">${m.refs.length} reference${m.refs.length === 1 ? '' : 's'}</div>
      </div>
    </a>`).join('')}</div>`;
}

function list(models) {
  return `<div class="list">
    <div class="list-head"><span>Year</span><span>Model</span><span>References</span><span>Notes</span></div>
    ${models.map(m => `
    <a class="list-row line-${m.line}" href="#/watch/${m.id}">
      <span class="year">${esc(yearOnly(m.year)) || '—'}</span>
      <span class="model">
        ${cover(m) ? `<img class="thumb" src="${esc(photoUrl(cover(m)))}" alt="">` : ''}
        <span><strong>${esc(family(m))}</strong><br><span class="meta">${m.module ? `Module ${modLinks(m.module, true)}` : ''}</span></span>
      </span>
      <span class="refs">${refChips(m.refs, 4) || '<span class="meta">None recorded</span>'}</span>
      <span class="notes">${esc(m.notes) || '<span class="meta">No notes yet</span>'}</span>
    </a>`).join('')}</div>`;
}

function renderBrowse() {
  const models = filtered();
  const groups = state.lines.map(l => ({ l, ms: models.filter(m => inLine(m, l.slug)).sort((a, b) => pin(a, l.slug) - pin(b, l.slug)) })).filter(g => g.ms.length);
  const photoCount = state.models.filter(cover).length;
  const count = slug => state.models.filter(m => inLine(m, slug)).length;
  $('#app').innerHTML = `
    <div class="toolbar">
      <div class="chips">
        <button class="filter ${state.line === 'all' ? 'on' : ''}" data-line="all">All <span>${state.models.length}</span></button>
        ${state.lines.map(l => `<button class="filter line-${l.slug} ${state.line === l.slug ? 'on' : ''}" data-line="${l.slug}">${esc(l.name)} <span>${count(l.slug)}</span></button>`).join('')}
      </div>
      <div class="toggle" role="group" aria-label="Layout">
        <button data-layout="list" class="${state.layout === 'list' ? 'on' : ''}">☰ List</button>
        <button data-layout="tiles" class="${state.layout === 'tiles' ? 'on' : ''}">▦ Tiles</button>
      </div>
    </div>
    <p class="meta summary">${models.length} model families · ${models.reduce((n, m) => n + m.refs.length, 0)} references · ${photoCount} with photos</p>
    ${groups.map(({ l, ms }) => `
      <section class="group">
        <h2 class="line-${l.slug}"><span class="dot"></span>${esc(l.full_name)} <small>${esc(l.era)}</small></h2>
        <p class="meta">${esc(l.description)}</p>
        ${state.layout === 'tiles' ? tiles(ms) : list(ms)}
      </section>`).join('') || '<p class="empty">Nothing matches that search.</p>'}`;
  $('#app').querySelectorAll('[data-line]').forEach(b => b.onclick = () => { state.line = b.dataset.line; localStorage.setItem('line', state.line); renderBrowse(); });
  $('#app').querySelectorAll('[data-layout]').forEach(b => b.onclick = () => { state.layout = b.dataset.layout; localStorage.setItem('layout', state.layout); renderBrowse(); });
}

// ---------- model page ----------
function renderModel(id) {
  const m = state.models.find(m => m.id === id);
  if (!m) { $('#app').innerHTML = '<a href="#/" class="back">← All models</a><p class="empty">That watch isn\'t in the archive.</p>'; return; }
  $('#app').innerHTML = `
    <a href="#/" class="back">← All models</a>
    <article class="model-page line-${m.line}">
      <div class="hero">${img(m.image || cover(m), m.refs[0]?.code || m.base_model, m.line, 'big')}</div>
      <div class="facts">
        <p class="eyebrow"><span class="dot"></span>${esc(lineName(m.line))}</p>
        <h1>${esc(family(m))}</h1>
        <dl>
          <dt>Release</dt><dd>${esc(fullMonths(m.year)) || '—'}</dd>
          <dt>Module</dt><dd>${modLinks(m.module) || '—'}</dd>
          <dt>References</dt><dd>${m.refs.length}</dd>
        </dl>
        <p class="notes-full">${esc(m.notes).replace(/\n/g, '<br>') || '<span class="meta">No notes yet.</span>'}</p>
      </div>
    </article>
    <h2 class="section">References</h2>
    <div class="ref-grid">
      ${m.refs.map(r => `
        <a class="ref-card" href="#/ref/${m.id}/${encodeURIComponent(r.code)}">
          ${img(r.image, r.code, m.line)}
          <div class="mono">${esc(r.code)}</div>
          ${refLines(r)}
        </a>`).join('') || '<p class="meta">No references recorded yet.</p>'}
    </div>`;
}

// "(2018, Edo Kiriko)" or "(June 2009, ...)" -> date line, then the rest as a third line.
const splitNote = note => { const d = (note.match(DATE) || [''])[0]; return { year: d, extra: note.slice(d.length).replace(/^\s*,?\s*/, '') }; };
function refLines(r) {
  if (!r.note) return '';
  const { year, extra } = splitNote(r.note);
  return `<div class="meta">${esc(fullMonths(year)) || '&nbsp;'}</div>${extra ? `<div class="meta ref-extra">${esc(extra)}</div>` : ''}`;
}

// ---------- reference page ----------
function renderRef(id, code) {
  const m = state.models.find(m => m.id === id);
  const r = m && m.refs.find(r => r.code === code);
  if (!r) { $('#app').innerHTML = '<a href="#/" class="back">← All models</a><p class="empty">That reference isn\'t in the archive.</p>'; return; }
  const { year, extra } = splitNote(r.note);
  const gh = `https://github.com/${state.data.repo}`;
  const editUrl = `${gh}/edit/${state.data.branch}/${r.doc_file}`;
  $('#app').innerHTML = `
    <a href="#/watch/${m.id}" class="back">← ${esc(family(m))}</a>
    <article class="model-page line-${m.line}">
      <div class="hero">${img(r.image, r.code, m.line, 'big')}${(r.extra_images || []).map((f, i) => `<img class="photo big extra" src="${esc(photoUrl(f))}" alt="${esc(r.code)} photo ${i + 2}" loading="lazy">`).join('')}</div>
      <div class="facts">
        <p class="eyebrow"><span class="dot"></span>${esc(lineName(m.line))}</p>
        <h1 class="mono">${esc(r.code)}</h1>
        <dl>
          <dt>Year</dt><dd>${esc(fullMonths(year)) || '—'}</dd>
          ${extra ? `<dt>Note</dt><dd>${esc(extra)}</dd>` : ''}
          <dt>Model</dt><dd><a href="#/watch/${m.id}">${esc(family(m))}</a></dd>
          <dt>Module</dt><dd>${modLinks(m.module) || '—'}</dd>
        </dl>
        <p class="notes-full">${esc(r.description).replace(/\n/g, '<br>') || '<span class="meta">No description yet.</span>'}</p>
        ${r.doc_file ? `<p class="meta small"><a href="${esc(editUrl)}" target="_blank" rel="noopener">Edit this description on GitHub</a></p>` : ''}
        <p class="meta small ref-nav"><a href="#/watch/${m.id}">← Back to ${esc(family(m))}</a></p>
      </div>
    </article>`;
}

// ---------- module page ----------
function renderModule(num) {
  const seen = new Set(), items = [];
  // Home series first, so a watch that also appears in a Pair entry is shown once, under its own series.
  const ms = [...state.models.filter(m => m.line !== 'pair'), ...state.models.filter(m => m.line === 'pair')];
  for (const m of ms) if (modules(m.module).includes(num)) for (const r of m.refs) {
    if (seen.has(r.code)) continue;
    seen.add(r.code);
    const d = splitNote(r.note).year, y = (d.match(/\d{4}/) || [])[0];
    items.push({ m, r, d, key: y ? Number(y) * 100 + (MONTH_NUM(d) || 13) : Infinity });
  }
  items.sort((a, b) => a.key - b.key || a.r.code.localeCompare(b.r.code, undefined, { numeric: true }));
  $('#app').innerHTML = `
    <a href="#/" class="back">← All models</a>
    <h1>Module ${esc(num)}</h1>
    <p class="meta summary">${items.length} reference${items.length === 1 ? '' : 's'}, oldest first</p>
    <div class="ref-grid">
      ${items.map(({ m, r, d }) => `
        <a class="ref-card line-${m.line}" href="#/ref/${m.id}/${encodeURIComponent(r.code)}">
          ${img(r.image, r.code, m.line)}
          <div class="mono">${esc(r.code)}</div>
          <div class="meta">${esc(family(m))} · ${esc(lineName(m.line))}</div>
          <div class="meta">${esc(fullMonths(d)) || '—'}</div>
        </a>`).join('') || '<p class="meta">No references use this module.</p>'}
    </div>`;
}

// Module numbers inside tiles and list rows: open the module page, not the tile.
document.addEventListener('click', e => {
  const t = e.target.closest('.mod-link[data-mod]');
  if (!t) return;
  e.preventDefault(); e.stopPropagation();
  location.hash = `#/module/${encodeURIComponent(t.dataset.mod)}`;
}, true);
document.addEventListener('keydown', e => {
  const t = e.target.closest && e.target.closest('.mod-link[data-mod]');
  if (t && e.key === 'Enter') { e.preventDefault(); location.hash = `#/module/${encodeURIComponent(t.dataset.mod)}`; }
});

// ---------- boot ----------
function route() {
  const [, page, line, name, code] = location.hash.split('/').map(decodeURIComponent);
  window.scrollTo(0, 0);
  if (page === 'ref') return renderRef(`${line}/${name}`, code);
  if (page === 'watch') return renderModel(`${line}/${name}`);
  if (page === 'module') return renderModule(line);
  renderBrowse();
}
$('#search').addEventListener('input', e => { state.q = e.target.value; if (location.hash.length > 2) location.hash = '#/'; else renderBrowse(); });
window.addEventListener('hashchange', route);
(async () => {
  try {
    state.data = await (await fetch('/data/catalog.json', { cache: 'no-cache' })).json();
  } catch {
    $('#app').innerHTML = '<p class="empty">Couldn\'t load the catalogue. Run <code>node build.js</code> first.</p>';
    return;
  }
  state.lines = state.data.lines;
  state.models = state.data.models;
  route();
})();
