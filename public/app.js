// Oceanus Archive front end: vanilla JS, read-only, data from /data/catalog.json
// (built from content/ by build.js).
//   #/            browse (list or tiles)
//   #/watch/<line>/<file>   watch page
//   #/ref/<line>/<file>/<code>   one reference
//   #/module/<number>   every reference that uses that module
//   #/year/<yyyy>   every reference released that year
//   #/section/<line>   one section (Early Era, Manta, 3 Hands...) on its own page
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
// A link; inside a tile, list row or card (itself a link) it is a span handled by the click listener below.
const go = (href, text, nested) => nested
  ? `<span class="mod-link" role="link" tabindex="0" data-go="${esc(href)}">${esc(text)}</span>`
  : `<a class="mod-link" href="${esc(href)}">${esc(text)}</a>`;
const modLinks = (v, nested = false) => modules(v).map(n => go(`#/module/${encodeURIComponent(n)}`, n, nested)).join(' / ');
// Casio's manuals for each module, opened in a new tab: "English · 日本語 · 中文"; with several modules, one line each ("3731 English · 日本語 · 中文").
const manualLinks = v => { const ns = [...new Set(modules(v))];
  // A language Casio has no manual for (content/manuals.md) shows grey and isn't a link.
  const missing = (n, lang) => ((state.data && state.data.manuals_missing) || {})[lang]?.includes(n);
  const a = (n, site, lang, label) => missing(n, lang)
    ? `<span class="manual-missing" title="Casio has no ${esc(label)} manual for module ${esc(n)}">${label}</span>`
    : `<a class="mod-link" href="https://www.casio.com/${site}/support/watches/manual/?module=${encodeURIComponent(n)}" target="_blank" rel="noopener">${label}</a>`;
  const both = n => `${a(n, 'intl', 'en', 'English')} · ${a(n, 'jp', 'ja', '日本語')} · ${a(n, 'tw', 'zh', '中文')}`;
  return ns.length === 1 ? both(ns[0]) : ns.map(n => `${esc(n)} ${both(n)}`).join('<br>'); };
// Every 4-digit year links to its year page. In a range like 2012–14 both ends link (14 -> 2014); words stay plain.
const yearLinks = (text, nested = false) => esc(text).replace(/\b(\d{4})(\s*[–-]\s*)(\d{2,4})\b|\b(\d{4})\b/g, (all, a, sep, b, single) => {
  if (single) return go(`#/year/${single}`, single, nested);
  const end = b.length === 4 ? b : a.slice(0, 4 - b.length) + b;
  return go(`#/year/${a}`, a, nested) + sep + go(`#/year/${end}`, b, nested);
});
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
const sectionLink = (slug, nested = false) => go(`#/section/${encodeURIComponent(slug)}`, lineName(slug), nested);

// ---------- browse ----------
function filtered(line = 'all') {
  const q = state.q.trim().toLowerCase();
  return state.models.filter(m => (line === 'all' || inLine(m, line)) &&
    (!q || [m.base_model, m.module, m.year, m.notes, lineName(m.line), ...m.refs.map(r => r.code + ' ' + r.note + ' ' + (r.description || ''))].join(' ').toLowerCase().includes(q)));
}

// Reference order: 1) model number (plain number first), 2) letters after it A–Z (P before PW),
// 3) colour code by its digit 1–9, then letter, then any trailing number (-1A, -1A2, -2A, -7A).
// OCW-S1400PW-7A2 -> base S1400, letters PW, colour 7 / A / 2.
const refKey = code => {
  const m = String(code).match(/^(?:OCW-)?([A-Z]*\d+)([A-Z]*)(?:-(\d)([A-Z]*)(\d*))?(.*)$/i);
  return m ? { base: m[1], suf: m[2], d: Number(m[3] || 0), l: m[4] || '', n: Number(m[5] || 0), rest: m[6] || '' } : null;
};
const cmp = (a, b) => a.localeCompare(b, undefined, { numeric: true });
const refOrder = (a, b) => {
  const x = refKey(a.code), y = refKey(b.code);
  if (!x || !y) return cmp(a.code, b.code);
  return cmp(x.base, y.base) || (x.suf === '' ? 0 : 1) - (y.suf === '' ? 0 : 1) || cmp(x.suf, y.suf)
    || x.d - y.d || cmp(x.l, y.l) || x.n - y.n || cmp(x.rest, y.rest) || cmp(a.code, b.code);
};
// Pair entries keep their file order (the men's watch, then the ladies').
const sortedRefs = m => m.line === 'pair' ? m.refs : [...m.refs].sort(refOrder);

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
        <div class="meta">${yearLinks(yearOnly(m.year), true)}${m.module ? ` · Mod. ${modLinks(m.module, true)}` : ''}</div>
        <div class="meta">${m.refs.length} reference${m.refs.length === 1 ? '' : 's'}</div>
      </div>
    </a>`).join('')}</div>`;
}

function list(models) {
  return `<div class="list">
    <div class="list-head"><span>Year</span><span>Model</span><span>References</span><span>Notes</span></div>
    ${models.map(m => `
    <a class="list-row line-${m.line}" href="#/watch/${m.id}">
      <span class="year">${yearLinks(yearOnly(m.year), true) || '—'}</span>
      <span class="model">
        ${cover(m) ? `<img class="thumb" src="${esc(photoUrl(cover(m)))}" alt="">` : ''}
        <span><strong>${esc(family(m))}</strong><br><span class="meta">${m.module ? `Module ${modLinks(m.module, true)}` : ''}</span></span>
      </span>
      <span class="refs">${refChips(sortedRefs(m), 4) || '<span class="meta">None recorded</span>'}</span>
      <span class="notes">${esc(m.notes) || '<span class="meta">No notes yet</span>'}</span>
    </a>`).join('')}</div>`;
}

// The home page shows every section; a section page (#/section/<line>) shows just one.
function renderBrowse(section = null) {
  const sec = section && state.lines.find(l => l.slug === section);
  if (section && !sec) { $('#app').innerHTML = '<a href="#/" class="back">← All sections</a><p class="empty">There is no such section.</p>'; return; }
  const models = filtered(sec ? sec.slug : 'all');
  // A section page shows only its own group (a watch that is "Also in" another line isn't repeated under that line there).
  const groups = state.lines.filter(l => !sec || l.slug === sec.slug).map(l => ({ l, ms: models.filter(m => inLine(m, l.slug)).sort((a, b) => pin(a, l.slug) - pin(b, l.slug)) })).filter(g => g.ms.length);
  const photoCount = models.filter(cover).length;
  const count = slug => state.models.filter(m => inLine(m, slug)).length;
  $('#app').innerHTML = `
    <div class="toolbar">
      <div class="chips">
        <a class="filter ${sec ? '' : 'on'}" href="#/">All <span>${state.models.length}</span></a>
        ${state.lines.map(l => `<a class="filter line-${l.slug} ${sec === l ? 'on' : ''}" href="#/section/${l.slug}">${esc(l.name)} <span>${count(l.slug)}</span></a>`).join('')}
      </div>
      <div class="toggle" role="group" aria-label="Layout">
        <button data-layout="list" class="${state.layout === 'list' ? 'on' : ''}">☰ List</button>
        <button data-layout="tiles" class="${state.layout === 'tiles' ? 'on' : ''}">▦ Tiles</button>
      </div>
    </div>
    ${sec ? '<a href="#/" class="back">← All sections</a>' : ''}
    <p class="meta summary">${models.length} model families · ${models.reduce((n, m) => n + m.refs.length, 0)} references · ${photoCount} with photos</p>
    ${groups.map(({ l, ms }) => `
      <section class="group">
        <h2 class="line-${l.slug}"><span class="dot"></span>${sec ? esc(l.full_name) : `<a href="#/section/${l.slug}">${esc(l.full_name)}</a>`} <small>${esc(l.era)}</small></h2>
        <p class="meta">${esc(l.description)}</p>
        ${state.layout === 'tiles' ? tiles(ms) : list(ms)}
      </section>`).join('') || '<p class="empty">Nothing matches that search.</p>'}`;
  $('#app').querySelectorAll('[data-layout]').forEach(b => b.onclick = () => { state.layout = b.dataset.layout; localStorage.setItem('layout', state.layout); renderBrowse(section); });
}

// ---------- model page ----------
function renderModel(id) {
  const m = state.models.find(m => m.id === id);
  if (!m) { $('#app').innerHTML = '<a href="#/" class="back">← All models</a><p class="empty">That watch isn\'t in the archive.</p>'; return; }
  $('#app').innerHTML = `
    <a href="#/section/${m.line}" class="back">← ${esc(lineName(m.line))}</a>
    <article class="model-page line-${m.line}">
      <div class="hero">${img(m.image || cover(m), m.refs[0]?.code || m.base_model, m.line, 'big')}</div>
      <div class="facts">
        <p class="eyebrow"><span class="dot"></span>${sectionLink(m.line)}</p>
        <h1>${esc(family(m))}</h1>
        <dl>
          <dt>Release</dt><dd>${yearLinks(fullMonths(m.year)) || '—'}</dd>
          <dt>Module</dt><dd>${modLinks(m.module) || '—'}</dd>
          ${modules(m.module).length ? `<dt>Manual</dt><dd>${manualLinks(m.module)}</dd>` : ''}
          <dt>References</dt><dd>${m.refs.length}</dd>
        </dl>
        <p class="notes-full">${esc(m.notes).replace(/\n/g, '<br>') || '<span class="meta">No notes yet.</span>'}</p>
      </div>
    </article>
    <h2 class="section">References</h2>
    <div class="ref-grid">
      ${sortedRefs(m).map(r => `
        <a class="ref-card" href="#/ref/${m.id}/${encodeURIComponent(r.code)}">
          ${img(r.image, r.code, m.line)}
          <div class="mono">${esc(r.code)}</div>
          ${refLines(m.line === 'pair' ? pairRef(r) : r)}
        </a>`).join('') || '<p class="meta">No references recorded yet.</p>'}
    </div>`;
}

// "(2018, Edo Kiriko)" or "(June 2009, ...)" -> date line, then the rest as a third line.
const splitNote = note => { const d = (note.match(DATE) || [''])[0]; return { year: d, extra: note.slice(d.length).replace(/^\s*,?\s*/, '') }; };
// On a Pair page each watch shows the full date from its own Series (e.g. "May 2025"), keeping the pair's note ("Ladies").
function pairRef(r) {
  const home = state.models.find(x => x.line !== 'pair' && x.refs.some(y => y.code === r.code));
  const date = home && splitNote(home.refs.find(y => y.code === r.code).note).year;
  if (!date) return r;
  const { extra } = splitNote(r.note);
  return { ...r, note: extra ? `${date}, ${extra}` : date };
}
function refLines(r) {
  if (!r.note) return '';
  const { year, extra } = splitNote(r.note);
  return `<div class="meta">${yearLinks(fullMonths(year), true) || '&nbsp;'}</div>${extra ? `<div class="meta ref-extra">${esc(extra)}</div>` : ''}`;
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
        <p class="eyebrow"><span class="dot"></span>${sectionLink(m.line)}</p>
        <h1 class="mono">${esc(r.code)}</h1>
        <dl>
          <dt>Year</dt><dd>${yearLinks(fullMonths(year)) || '—'}</dd>
          ${extra ? `<dt>Note</dt><dd>${esc(extra)}</dd>` : ''}
          <dt>Model</dt><dd><a href="#/watch/${m.id}">${esc(family(m))}</a></dd>
          <dt>Module</dt><dd>${modLinks(r.module || m.module) || '—'}</dd>
        </dl>
        <p class="notes-full">${esc(r.description).replace(/\n/g, '<br>') || '<span class="meta">No description yet.</span>'}</p>
        ${r.doc_file ? `<p class="meta small"><a href="${esc(editUrl)}" target="_blank" rel="noopener">Edit this description on GitHub</a></p>` : ''}
        <p class="meta small ref-nav"><a href="#/watch/${m.id}">← Back to ${esc(family(m))}</a></p>
      </div>
    </article>`;
}

// ---------- module and year pages ----------
// Every reference once: home series first, so a watch that is also in 3 Hands or a Pair entry shows under its own series.
function allRefs() {
  const seen = new Set(), out = [];
  const ms = [...state.models.filter(m => m.line !== 'pair'), ...state.models.filter(m => m.line === 'pair')];
  for (const m of ms) for (const r of m.refs) {
    if (seen.has(r.code)) continue;
    seen.add(r.code);
    // Only the reference's own date counts; an undated reference shows "—" and isn't listed under any year.
    const d = splitNote(r.note).year, y = (d.match(/\d{4}/) || [])[0];
    out.push({ m, r, d, year: y ? Number(y) : null, month: MONTH_NUM(d) || 13 });
  }
  return out;
}
function refList(title, summary, items, empty) {
  $('#app').innerHTML = `
    <a href="#/" class="back">← All models</a>
    <h1>${esc(title)}</h1>
    <p class="meta summary">${esc(summary)}</p>
    <div class="ref-grid">
      ${items.map(({ m, r, d }) => `
        <a class="ref-card line-${m.line}" href="#/ref/${m.id}/${encodeURIComponent(r.code)}">
          ${img(r.image, r.code, m.line)}
          <div class="mono">${esc(r.code)}</div>
          <div class="meta">${esc(family(m))} · ${sectionLink(m.line, true)}</div>
          <div class="meta">${yearLinks(fullMonths(d), true) || '—'}</div>
        </a>`).join('') || `<p class="meta">${esc(empty)}</p>`}
    </div>`;
}
const byCode = (a, b) => refOrder(a.r, b.r);
const refCount = n => `${n} reference${n === 1 ? '' : 's'}`;
function renderModule(num) {
  const items = allRefs().filter(x => modules(x.r.module || x.m.module).includes(num))
    .sort((a, b) => cmp(a.m.base_model, b.m.base_model) || byCode(a, b));
  refList(`Module ${num}`, `${refCount(items.length)}, by model number`, items, 'No references use this module.');
}
function renderYear(y) {
  const items = allRefs().filter(x => x.year === Number(y)).sort((a, b) => a.month - b.month || byCode(a, b));
  refList(`Released in ${y}`, `${refCount(items.length)}, by month`, items, 'No references recorded for this year.');
}

// Module and year links inside tiles, list rows and cards: open their page, not the tile.
document.addEventListener('click', e => {
  const t = e.target.closest('[data-go]');
  if (!t) return;
  e.preventDefault(); e.stopPropagation();
  location.hash = t.dataset.go;
}, true);
document.addEventListener('keydown', e => {
  const t = e.target.closest && e.target.closest('[data-go]');
  if (t && e.key === 'Enter') { e.preventDefault(); location.hash = t.dataset.go; }
});

// ---------- boot ----------
function route() {
  const [, page, line, name, code] = location.hash.split('/').map(decodeURIComponent);
  window.scrollTo(0, 0);
  if (page === 'ref') return renderRef(`${line}/${name}`, code);
  if (page === 'watch') return renderModel(`${line}/${name}`);
  if (page === 'module') return renderModule(line);
  if (page === 'year') return renderYear(line);
  if (page === 'section') return renderBrowse(line);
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
