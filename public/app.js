// Oceanus Archive front end: vanilla JS, read-only, data from /data/catalog.json
// (built from content/ by build.js).
//   #/            browse (list or tiles)
//   #/watch/<line>/<file>   watch page
//   #/ref/<line>/<file>/<code>   one reference
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const state = {
  data: null, lines: [], models: [],
  // ?view=tiles or ?view=list in the URL wins, so both layouts can be linked side by side.
  layout: new URLSearchParams(location.search).get('view') || localStorage.getItem('layout') || 'list',
  line: localStorage.getItem('line') || 'all',
  q: '',
};

const photoUrl = f => '/photos/' + encodeURIComponent(f);
const img = (file, code, line, cls = '') => file
  ? `<img class="photo ${cls}" src="${esc(photoUrl(file))}" alt="${esc(code)}" loading="lazy">`
  : `<div class="ph-wrap ${cls}">${watchPlaceholder(code, line)}</div>`;
const cover = m => m.image || m.refs.find(r => r.image)?.image || null;
// A watch belongs to its own line and to any listed under "Also in:".
const inLine = (m, slug) => m.line === slug || (m.also || []).includes(slug);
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
        <div class="tile-title">${esc(m.base_model)}</div>
        <div class="meta">${esc(m.year)}${m.module ? ` · Mod. ${esc(m.module)}` : ''}</div>
        <div class="meta">${m.refs.length} reference${m.refs.length === 1 ? '' : 's'}</div>
      </div>
    </a>`).join('')}</div>`;
}

function list(models) {
  return `<div class="list">
    <div class="list-head"><span>Year</span><span>Model</span><span>References</span><span>Notes</span></div>
    ${models.map(m => `
    <a class="list-row line-${m.line}" href="#/watch/${m.id}">
      <span class="year">${esc(m.year) || '—'}</span>
      <span class="model">
        ${cover(m) ? `<img class="thumb" src="${esc(photoUrl(cover(m)))}" alt="">` : ''}
        <span><strong>${esc(m.base_model)}</strong><br><span class="meta">${m.module ? `Module ${esc(m.module)}` : ''}</span></span>
      </span>
      <span class="refs">${refChips(m.refs, 4) || '<span class="meta">None recorded</span>'}</span>
      <span class="notes">${esc(m.notes) || '<span class="meta">No notes yet</span>'}</span>
    </a>`).join('')}</div>`;
}

function renderBrowse() {
  const models = filtered();
  const groups = state.lines.map(l => ({ l, ms: models.filter(m => inLine(m, l.slug)) })).filter(g => g.ms.length);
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
  const editUrl = `https://github.com/${state.data.repo}/edit/${state.data.branch}/${m.file}`;
  $('#app').innerHTML = `
    <a href="#/" class="back">← All models</a>
    <article class="model-page line-${m.line}">
      <div class="hero">${img(m.image || cover(m), m.refs[0]?.code || m.base_model, m.line, 'big')}</div>
      <div class="facts">
        <p class="eyebrow"><span class="dot"></span>${esc(lineName(m.line))}</p>
        <h1>${esc(m.base_model)}</h1>
        <dl>
          <dt>Year</dt><dd>${esc(m.year) || '—'}</dd>
          <dt>Module</dt><dd>${esc(m.module) || '—'}</dd>
          <dt>References</dt><dd>${m.refs.length}</dd>
        </dl>
        <p class="notes-full">${esc(m.notes).replace(/\n/g, '<br>') || '<span class="meta">No notes yet.</span>'}</p>
        <p class="meta small"><a href="${esc(editUrl)}" target="_blank" rel="noopener">Edit this page on GitHub</a> · <span class="mono">${esc(m.file)}</span></p>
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

// "(2018, Edo Kiriko)" -> year line, then the rest as a third line.
const splitNote = note => ({ year: (note.match(/^\d{4}\??/) || [''])[0], extra: note.replace(/^\d{4}\??\s*,?\s*/, '') });
function refLines(r) {
  if (!r.note) return '';
  const { year, extra } = splitNote(r.note);
  return `<div class="meta">${esc(year) || '&nbsp;'}</div>${extra ? `<div class="meta ref-extra">${esc(extra)}</div>` : ''}`;
}

// ---------- reference page ----------
function renderRef(id, code) {
  const m = state.models.find(m => m.id === id);
  const r = m && m.refs.find(r => r.code === code);
  if (!r) { $('#app').innerHTML = '<a href="#/" class="back">← All models</a><p class="empty">That reference isn\'t in the archive.</p>'; return; }
  const { year, extra } = splitNote(r.note);
  const gh = `https://github.com/${state.data.repo}`;
  const editUrl = r.doc_file
    ? `${gh}/edit/${state.data.branch}/${r.doc_file}`
    : `${gh}/new/${state.data.branch}/content/references?filename=${encodeURIComponent(r.code)}.md`;
  const i = m.refs.indexOf(r), prev = m.refs[i - 1], next = m.refs[i + 1];
  const link = x => `#/ref/${m.id}/${encodeURIComponent(x.code)}`;
  $('#app').innerHTML = `
    <a href="#/watch/${m.id}" class="back">← ${esc(m.base_model)}</a>
    <article class="model-page line-${m.line}">
      <div class="hero">${img(r.image, r.code, m.line, 'big')}</div>
      <div class="facts">
        <p class="eyebrow"><span class="dot"></span>${esc(lineName(m.line))}</p>
        <h1 class="mono">${esc(r.code)}</h1>
        <dl>
          <dt>Year</dt><dd>${esc(year) || '—'}</dd>
          ${extra ? `<dt>Note</dt><dd>${esc(extra)}</dd>` : ''}
          <dt>Model</dt><dd><a href="#/watch/${m.id}">${esc(m.base_model)}</a></dd>
          <dt>Module</dt><dd>${esc(m.module) || '—'}</dd>
        </dl>
        <p class="notes-full">${esc(r.description).replace(/\n/g, '<br>') || '<span class="meta">No description yet.</span>'}</p>
        <p class="meta small"><a href="${esc(editUrl)}" target="_blank" rel="noopener">${r.doc_file ? 'Edit this description on GitHub' : 'Add a description on GitHub'}</a></p>
        <p class="meta small ref-nav">${prev ? `<a href="${link(prev)}">← ${esc(prev.code)}</a>` : ''} ${next ? `<a href="${link(next)}">${esc(next.code)} →</a>` : ''}</p>
      </div>
    </article>`;
}

// ---------- boot ----------
function route() {
  const [, page, line, name, code] = location.hash.split('/').map(decodeURIComponent);
  window.scrollTo(0, 0);
  if (page === 'ref') return renderRef(`${line}/${name}`, code);
  if (page === 'watch') return renderModel(`${line}/${name}`);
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
