// Oceanus Base front end: vanilla JS, read-only, data from /data/catalog.json
// (built from content/ by build.js).
//   #/            home page
//   #/series      browse (list or tiles); #/search, #/modules, #/manuals, #/releases, #/limited, #/anniversary,
//   #/compare/<code>/<code>[/<code>], #/about   pages behind the top menu
//   #/watch/<line>/<file>   watch page
//   #/ref/<line>/<file>/<code>   one reference
//   #/module/<number>   every reference that uses that module
//   #/year/<yyyy>   every reference released that year
//   #/section/<line>   one section (Early Era, Manta, 3 Hands...) on its own page
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cardName = m => (m.base_model || '').replace(/\s+Series$/, '');
// Pair entries show just the two models ("OCW-T150 / OCW-70PJ"), with no word after them (Raymond, 2026-12-25).
const family = m => m.line === 'pair' ? cardName(m) : `${cardName(m)} Series`;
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
// Casio manuals for each module, opened in a new tab: "English · 日本語 · 中文"; with several modules, one line each ("3731 English · 日本語 · 中文").
const manualLinks = v => { const ns = [...new Set(modules(v))];
  // A language Casio has no manual for (content/manuals.md) shows grey and isn't a link.
  const missing = (n, lang) => ((state.data && state.data.manuals_missing) || {})[lang]?.includes(n);
  // A direct link in content/manuals.md wins over the usual manual page.
  const direct = (n, lang) => ((state.data && state.data.manual_links) || {})[`${n} ${lang}`];
  const a = (n, site, lang, label) => missing(n, lang) && !direct(n, lang)
    ? `<span class="manual-missing" title="Casio has no ${esc(label)} manual for module ${esc(n)}">${label}</span>`
    : `<a class="mod-link" href="${esc(direct(n, lang) || `https://www.casio.com/${site}/support/watches/manual/?module=${encodeURIComponent(n)}`)}" target="_blank" rel="noopener">${label}</a>`;
  const both = n => `${a(n, 'intl', 'en', 'English')} · ${a(n, 'jp', 'ja', '日本語')} · ${a(n, 'tw', 'zh', '中文')}`;
  return ns.length === 1 ? both(ns[0]) : ns.map(n => `${esc(n)} ${both(n)}`).join('<br>'); };
// Every 4-digit year links to its year page. In a range like 2012–14 both ends link (14 -> 2014); words stay plain.
const yearLinks = (text, nested = false) => esc(text).replace(/\b(\d{4})(\s*[–-]\s*)(\d{2,4})\b|\b(\d{4})\b/g, (all, a, sep, b, single) => {
  if (single) return go(`#/year/${single}`, single, nested);
  const end = b.length === 4 ? b : a.slice(0, 4 - b.length) + b;
  return go(`#/year/${a}`, a, nested) + sep + go(`#/year/${end}`, b, nested);
});
const MONTH_NUM = d => { const m = d.match(new RegExp(`^${MONTH}`, 'i')); return m ? FULL.findIndex(f => f.toLowerCase().startsWith(m[0].replace('.', '').toLowerCase().slice(0, 3))) + 1 : 0; };
const photoUrl = f => '/photos/' + String(f).split('/').map(encodeURIComponent).join('/');
// The big pictures on detail and Compare pages use the high resolution file when there is one.
const largeOf = f => (state.data && state.data.large_photos && state.data.large_photos[f]) || f;
const img = (file, code, line, cls = '') => file
  ? `<img class="photo ${cls}" src="${esc(photoUrl(cls.includes('big') ? largeOf(file) : file))}" alt="${esc(code)}" loading="lazy">`
  : `<div class="ph-wrap ${cls}">${watchPlaceholder(code, line)}</div>`;
const cover = m => m.image || m.refs.find(r => r.image)?.image || null;
// A watch belongs to its own line and to any listed under "Also in:".
const inLine = (m, slug) => m.line === slug || (m.also || []).includes(slug);
// A negative "Sort:" puts a watch at the top of its own line (not of lines it is "Also in").
const pin = (m, slug) => (m.line === slug && m.sort < 0 ? m.sort : 0);
const lineName = slug => state.lines.find(l => l.slug === slug)?.name || slug;
const sectionLink = (slug, nested = false) => go(`#/section/${encodeURIComponent(slug)}`, lineName(slug), nested);

// ---------- browse ----------
// Search text matches as typed, or with spaces/dashes ignored ("s5000" finds OCW-S5000C-1A).
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9\u3000-\u9fff]/g, '');
const matches = (text, q) => { const t = String(text || '').toLowerCase(), x = q.trim().toLowerCase(); return !x || t.includes(x) || (norm(x) !== '' && norm(t).includes(norm(x))); };
function filtered(line = 'all', q = '') {
  return state.models.filter(m => (line === 'all' || inLine(m, line)) &&
    matches([m.base_model, family(m), m.module, m.year, m.notes, lineName(m.line), ...m.refs.map(r => r.code + ' ' + r.note + ' ' + (r.description || ''))].join(' '), q));
}

// Reference order: 1) model number (plain number first), 2) letters after it A–Z (P before PW),
// 3) colour code by its digit 1–9, then letter, then any trailing number (-1A, -1A2, -2A, -7A).
// OCW-S1400PW-7A2 -> base S1400, letters PW, colour 7 / A / 2.
const refKey = code => {
  const m = String(code).match(/^(?:[A-Z]+-)?([A-Z]*\d+)([A-Z]*)(?:-(\d)([A-Z]*)(\d*))?(.*)$/i);
  return m ? { base: m[1], suf: m[2], d: Number(m[3] || 0), l: m[4] || '', n: Number(m[5] || 0), rest: m[6] || '' } : null;
};
const cmp = (a, b) => a.localeCompare(b, undefined, { numeric: true });
const refOrder = (a, b) => {
  const x = refKey(a.code), y = refKey(b.code);
  if (!x || !y) return cmp(a.code, b.code);
  return cmp(x.base, y.base) || (x.suf === '' ? 0 : 1) - (y.suf === '' ? 0 : 1) || cmp(x.suf, y.suf)
    || x.d - y.d || cmp(x.l, y.l) || x.n - y.n || cmp(x.rest, y.rest) || cmp(a.code, b.code);
};
// "Ref order: release" in a watch file: earliest release first (a year alone comes before that year's months,
// undated last), then J models before the rest, then the usual order above.
const relKey = r => { const d = splitNote(r.note).year, y = (d.match(/\d{4}/) || [])[0]; return y ? Number(y) * 100 + MONTH_NUM(d) : 999999; };
const isJ = r => (refKey(r.code)?.suf || '').includes('J');
const releaseOrder = (a, b) => relKey(a) - relKey(b) || isJ(b) - isJ(a) || refOrder(a, b);
// Pair entries keep their file order (the men's watch, then the ladies').
// "Ref order: file" keeps the order the references are written in the file.
// "Ref order: j first" puts every J model before the rest, each group in the usual order.
const jFirstOrder = (a, b) => isJ(b) - isJ(a) || refOrder(a, b);
const REF_ORDERS = { release: releaseOrder, 'j first': jFirstOrder };
const sortedRefs = m => m.line === 'pair' || m.ref_order === 'file' ? m.refs : [...m.refs].sort(REF_ORDERS[m.ref_order] || refOrder);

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
        <div class="tile-title">${esc(cardName(m))}</div>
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
        <span><strong>${esc(cardName(m))}</strong><br><span class="meta">${m.module ? `Module ${modLinks(m.module, true)}` : ''}</span></span>
      </span>
      <span class="refs">${refChips(sortedRefs(m), 4) || '<span class="meta">None recorded</span>'}</span>
      <span class="notes">${esc(m.notes) || '<span class="meta">No notes yet</span>'}</span>
    </a>`).join('')}</div>`;
}

// The home page shows every section; a section page (#/section/<line>) shows just one.
function renderBrowse(section = null) {
  const sec = section && state.lines.find(l => l.slug === section);
  if (section && !sec) { $('#app').innerHTML = '<a href="#/series" class="back">← All series</a><p class="empty">There is no such section.</p>'; return; }
  const models = filtered(sec ? sec.slug : 'all');
  // A section page shows only its own group (a watch that is "Also in" another line isn't repeated under that line there).
  const groups = state.lines.filter(l => !sec || l.slug === sec.slug).map(l => ({ l, ms: models.filter(m => inLine(m, l.slug)).sort((a, b) => pin(a, l.slug) - pin(b, l.slug)) })).filter(g => g.ms.length);
  const photoCount = models.filter(cover).length;
  const count = slug => state.models.filter(m => inLine(m, slug)).length;
  $('#app').innerHTML = `
    <div class="toolbar">
      <div class="chips">
        <a class="filter ${sec ? '' : 'on'}" href="#/series">All <span>${state.models.length}</span></a>
        ${state.lines.map(l => `<a class="filter line-${l.slug} ${sec === l ? 'on' : ''}" href="#/section/${l.slug}">${esc(l.name)} <span>${count(l.slug)}</span></a>`).join('')}
      </div>
      <div class="toggle" role="group" aria-label="Layout">
        <button data-layout="list" class="${state.layout === 'list' ? 'on' : ''}">☰ List</button>
        <button data-layout="tiles" class="${state.layout === 'tiles' ? 'on' : ''}">▦ Tiles</button>
      </div>
    </div>
    ${sec ? '<a href="#/series" class="back">← All series</a>' : '<h1 class="page-title">Series</h1>'}
    <p class="meta summary">${models.length} model families · ${models.reduce((n, m) => n + m.refs.length, 0)} references · ${photoCount} with photos</p>
    ${groups.map(({ l, ms }) => `
      <section class="group">
        <h2 class="line-${l.slug}"><span class="dot"></span>${sec ? esc(l.full_name) : `<a href="#/section/${l.slug}">${esc(l.full_name)}</a>`} <small>${esc(l.era)}</small></h2>
        <p class="meta">${esc(l.description)}</p>
        ${state.layout === 'tiles' ? tiles(ms) : list(ms)}
      </section>`).join('') || '<p class="empty">Nothing matches that search.</p>'}`;
  $('#app').querySelectorAll('[data-layout]').forEach(b => b.onclick = () => { state.layout = b.dataset.layout; localStorage.setItem('layout', state.layout); renderBrowse(section); });
}

// Sections that do not show a Lug width row (Raymond, December 2026).
const NO_LUG = ['vintage', 'ladies', 'pair'];
// Case size / Weight on a series page: one value when every reference agrees, otherwise "See each reference".
const sameOr = (refs, k, label) => {
  const vs = [...new Set(refs.map(r => r[k]).filter(Boolean))];
  if (!vs.length) return '';
  return `<dt>${label}</dt><dd>${vs.length === 1 && refs.every(r => r[k]) ? esc(vs[0]) : 'See each reference'}</dd>`;
};
// Case and bezel / Crystal / Band on a series page: every value the references use, e.g. "Titanium / Leather" (Titanium first, Leather last).
const MAT_ORDER = ['Titanium', 'Stainless Steel', 'Sapphire with double-sided ARC', 'Sapphire with ARC', 'Leather', 'Soft Urethane', 'Resin', 'Cloth'];
const allOf = (refs, k, label) => {
  const rank = v => { const i = MAT_ORDER.indexOf(v); return i < 0 ? MAT_ORDER.length - 1 : i; };
  // A value that is already a mix ("Titanium/Sapphire") counts as its parts, so a series never repeats one.
  // Band on a series page shows the material only ("Leather", not "Leather (Cowhide)" or a part number); reference pages show the detail (Raymond, 2026-12-26).
  const base = v => k === 'band' ? v.replace(/\s*[([].*$/, '') : v;
  const vs = [...new Set(refs.flatMap(r => String(r[k] || '').split('/')).map(v => base(v.trim())).filter(Boolean))].sort((a, b) => rank(a) - rank(b));
  return vs.length ? `<dt>${label}</dt><dd>${vs.map(esc).join(' / ')}</dd>` : '';
};

// Extra photos on reference pages and pair pages: side by side in a row under the main photo and the facts (Raymond, 2026-12-25).
const extraPhotos = (files, name) => (files || []).length ? `<div class="extras">${files.map((f, i) => `<img class="photo extra" src="${esc(photoUrl(largeOf(f)))}" alt="${esc(name)} photo ${i + 2}" loading="lazy">`).join('')}</div>` : '';

// ---------- model page ----------
function renderModel(id) {
  const m = state.models.find(m => m.id === id);
  if (!m) { $('#app').innerHTML = '<a href="#/" class="back">← All models</a><p class="empty">That watch is not in the archive.</p>'; return; }
  $('#app').innerHTML = `
    <a href="#/section/${m.line}" class="back">← ${esc(lineName(m.line))}</a>
    <article class="model-page line-${m.line}">
      <div class="hero">${img(m.image || cover(m), m.line === 'pair' ? cardName(m) : m.refs[0]?.code || m.base_model, m.line, 'big')}</div>
      <div class="facts">
        <p class="eyebrow"><span class="dot"></span>${sectionLink(m.line)}</p>
        <h1>${m.line === 'pair' ? pairTitle(m) : esc(cardName(m))}</h1>
        <dl>
          <dt>Release</dt><dd>${yearLinks(fullMonths(m.year)) || '—'}</dd>
          <dt>Module</dt><dd>${modLinks(m.module) || '—'}</dd>
          ${modules(m.module).length ? `<dt>Manual</dt><dd>${manualLinks(m.module)}</dd>` : ''}
          ${allOf(m.refs, 'case', 'Case and bezel') + allOf(m.refs, 'band', 'Band') + allOf(m.refs, 'glass', 'Crystal')}
          ${m.line !== 'pair' ? sameOr(m.refs, 'size', 'Case size') + sameOr(m.refs, 'weight', 'Weight') + sameOr(m.refs, 'lug', 'Lug width') : ''}
          <dt>References</dt><dd>${m.refs.length}</dd>
        </dl>
        <p class="notes-full">${esc(m.notes).replace(/\n/g, '<br>') || '<span class="meta">No notes yet.</span>'}</p>
      </div>
      ${extraPhotos(m.extra_images, cardName(m))}
    </article>
    <h2 class="section">References</h2>
    <div class="ref-grid">
      ${sortedRefs(m).map(r => `
        <a class="ref-card" href="${esc(m.line === 'pair' ? homeHref(m, r) : `#/ref/${m.id}/${encodeURIComponent(r.code)}`)}">
          ${img(r.image, r.code, m.line)}
          <div class="mono">${esc(r.code)}</div>
          ${refLines(m.line === 'pair' ? pairRef(r) : r)}
        </a>`).join('') || '<p class="meta">No references recorded yet.</p>'}
    </div>`;
}

// "(2018, Edo Kiriko)" or "(June 2009, ...)" -> date line, then the rest as a third line.
const splitNote = note => { const d = (note.match(DATE) || [''])[0]; return { year: d, extra: note.slice(d.length).replace(/^\s*,?\s*/, '') }; };
// Limited edition wording (Raymond, 2026-12-17): the site never shows the word "Limited".
// "Worldwide Limited 500 pieces" shows as "Worldwide 500 pieces"; a bare "Limited edition" (count unknown) shows as "Yes" on the reference page.
const LTD = /\s*(?:Worldwide Limited [\d,]+ pieces(?: \([^)]*\))?|Limited edition)\s*/i;
const limitedValue = note => { const m = (note || '').match(LTD); return m ? (/^\s*Limited edition/i.test(m[0]) ? 'Yes' : m[0].trim().replace(/Limited\s+/i, '')) : 'No'; };
// Anniversary, Baselworld and FIFA World Cup wording in a note goes before the edition: "Oceanus 15th Anniversary | Baselworld 2019 | Worldwide 200 pieces".
const TAG = /(?:^|,\s*)([^,]*\b(?:Anniversary|Baselworld|World Cup)\b[^,]*)/gi;
const tagsOf = extra => [...extra.matchAll(TAG)].map(m => m[1].trim());
const noTags = extra => extra.replace(TAG, '').replace(/^\s*,\s*/, '');
const isAnniversary = r => /\bAnniversary\b/i.test(r.note || '');
const editionValue = extra => { const t = tagsOf(extra), l = limitedValue(extra); return t.length ? [...t, /^(No|Yes)$/.test(l) ? '' : l].filter(Boolean).join(' | ') : l; };
const otherNote = extra => noTags(extra).replace(LTD, ' ').split(/,\s+|^\s*,|,\s*$/).map(x => x.trim()).filter(Boolean).join(', ');
const showExtra = extra => extra.replace(/Worldwide Limited /gi, 'Worldwide ').split(/,\s+/).map(x => x.trim()).filter(x => x && !/^Limited edition$/i.test(x)).join(', ');
// The same wording under a card: each part on a line of its own.
const extraLines = extra => [...tagsOf(extra), showExtra(noTags(extra))]
  .filter(Boolean).map(t => `<div class="meta ref-extra">${esc(t)}</div>`).join('');
// A watch in a Pair entry links to its own page in its own Series (the pair's page only if it is listed nowhere else).
const homeOf = code => state.models.find(x => x.line !== 'pair' && x.refs.some(y => y.code === code));
const homeHref = (m, r) => `#/ref/${(homeOf(r.code) || m).id}/${encodeURIComponent(r.code)}`;
// Pair heading: each model name in "OCW-T150 / OCW-70PJ" links to its watch, in the order of the References list.
const pairTitle = m => cardName(m).split(' / ').map((n, i) => m.refs[i] ? `<a href="${esc(homeHref(m, m.refs[i]))}">${esc(n)}</a>` : esc(n)).join(' / ');
// On a Pair page each watch shows the full date from its own Series (e.g. "May 2025"), keeping the pair's note ("Ladies").
function pairRef(r) {
  const home = homeOf(r.code);
  const date = home && splitNote(home.refs.find(y => y.code === r.code).note).year;
  if (!date) return r;
  const { extra } = splitNote(r.note);
  return { ...r, note: extra ? `${date}, ${extra}` : date };
}
function refLines(r) {
  if (!r.note) return '';
  const { year, extra } = splitNote(r.note);
  return `<div class="meta">${yearLinks(fullMonths(year), true) || '&nbsp;'}</div>${extraLines(extra)}`;
}

// ---------- reference page ----------
function renderRef(id, code) {
  const m = state.models.find(m => m.id === id);
  const r = m && m.refs.find(r => r.code === code);
  if (!r) { $('#app').innerHTML = '<a href="#/" class="back">← All models</a><p class="empty">That reference is not in the archive.</p>'; return; }
  const { year, extra } = splitNote(r.note);
  const gh = `https://github.com/${state.data.repo}`;
  const editUrl = `${gh}/edit/${state.data.branch}/${r.doc_file}`;
  $('#app').innerHTML = `
    <a href="#/watch/${m.id}" class="back">← ${esc(cardName(m))}</a>
    <article class="model-page line-${m.line}">
      <div class="hero">${img(r.image, r.code, m.line, 'big')}</div>
      <div class="facts">
        <p class="eyebrow"><span class="dot"></span>${sectionLink(m.line)}</p>
        <h1 class="mono">${esc(r.code)}</h1>
        <dl>
          <dt>Release</dt><dd>${yearLinks(fullMonths(year)) || '—'}</dd>
          <dt>Limited Edition</dt><dd>${esc(editionValue(extra))}</dd>
          ${otherNote(extra) ? `<dt>Note</dt><dd>${esc(otherNote(extra))}</dd>` : ''}
          <dt>Series</dt><dd><a href="#/watch/${m.id}">${esc(cardName(m))}</a></dd>
          <dt>Module</dt><dd>${modLinks(r.module || m.module) || '—'}</dd>
          ${modules(r.module || m.module).length ? `<dt>Manual</dt><dd>${manualLinks(r.module || m.module)}</dd>` : ''}
          <dt>Case and bezel</dt><dd>${esc(r.case) || '—'}</dd>
          <dt>Band</dt><dd>${esc(r.band) || '—'}</dd>
          <dt>Crystal</dt><dd>${esc(r.glass) || '—'}</dd>
          <dt>Case size</dt><dd>${esc(r.size) || '—'}</dd>
          <dt>Weight</dt><dd>${esc(r.weight) || '—'}</dd>
          ${NO_LUG.includes(m.line) ? '' : `<dt>Lug width</dt><dd>${esc(r.lug) || '—'}</dd>`}
        </dl>
        <p class="notes-full">${esc(r.description).replace(/\n/g, '<br>') || '<span class="meta">No description yet.</span>'}</p>
        ${r.doc_file ? `<p class="meta small"><a href="${esc(editUrl)}" target="_blank" rel="noopener">Edit this description on GitHub</a></p>` : ''}
      </div>
      ${extraPhotos(r.extra_images, r.code)}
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
// A reference card with its series and section; extra adds the anniversary and edition lines.
const refCard = ({ m, r, d }, extra) => `
  <a class="ref-card line-${m.line}" href="#/ref/${m.id}/${encodeURIComponent(r.code)}">
    ${img(r.image, r.code, m.line)}
    <div class="mono">${esc(r.code)}</div>
    <div class="meta">${esc(family(m))} · ${sectionLink(m.line, true)}</div>
    <div class="meta">${yearLinks(fullMonths(d), true) || '—'}</div>
    ${extra ? extraLines(splitNote(r.note).extra) : ''}
  </a>`;
function refList(title, summary, items, empty, back = ['#/series', '← All series']) {
  const extra = back[2];
  $('#app').innerHTML = `
    <a href="${back[0]}" class="back">${esc(back[1])}</a>
    <h1 class="page-title">${esc(title)}${back[3] ? ` <span class="title-manual">Manual: ${back[3]}</span>` : ''}</h1>
    <p class="meta summary">${esc(summary)}</p>
    <div class="ref-grid">
      ${items.map(x => refCard(x, extra)).join('') || `<p class="meta">${esc(empty)}</p>`}
    </div>`;
}
const byCode = (a, b) => refOrder(a.r, b.r);
const refCount = n => `${n} reference${n === 1 ? '' : 's'}`;
function renderModule(num) {
  const items = allRefs().filter(x => modules(x.r.module || x.m.module).includes(num))
    .sort((a, b) => cmp(a.m.base_model, b.m.base_model) || byCode(a, b));
  refList(`Module ${num}`, `${refCount(items.length)}, by model number`, items, 'No references use this module.', ['#/modules', '← All modules', false, manualLinks(num)]);
}
function renderYear(y) {
  const items = allRefs().filter(x => x.year === Number(y)).sort((a, b) => a.month - b.month || byCode(a, b));
  refList(`Released in ${y}`, `${refCount(items.length)}, by month`, items, 'No references recorded for this year.', ['#/releases', '← All years']);
}

// ---------- top menu ----------
const NAV = [['search', 'Search'], ['series', 'Series'], ['modules', 'Module'], ['manuals', 'Manual'], ['releases', 'Release'], ['limited', 'Limited Edition'], ['compare', 'Compare'], ['about', 'About']];
// The ☰ menu also has Anniversary Models, right under Limited Edition (Raymond, 2026-12-21: not in the top menu).
const DRAWER_NAV = NAV.flatMap(n => n[0] === 'limited' ? [n, ['anniversary', 'Anniversary Models']] : [n]);
// Which menu item a page belongs to (a section page is under Series, a year page under Release...).
const NAV_OF = { section: 'series', watch: 'series', ref: 'series', module: 'modules', year: 'releases' };
function setNav(page) {
  const on = NAV_OF[page] || page;
  const links = (items, cur) => items.map(([k, label]) => `<a href="#/${k}" class="${k === cur ? 'on' : ''}">${esc(label)}</a>`).join('');
  const put = (s, html) => { const el = $(s); if (el) el.innerHTML = html; };
  // Anniversary Models is the Limited Edition page in another order, so the top menu marks Limited Edition.
  const top = links(NAV, on === 'anniversary' ? 'limited' : on);
  put('#nav', top); put('#footer-nav', top); put('#drawer-nav', links(DRAWER_NAV, on));
  document.body.dataset.page = page || 'home';
  openDrawer(false);
}
function openDrawer(open) {
  const d = $('#drawer'), b = $('#menu-btn');
  if (!d) return;
  d.hidden = !open;
  b.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('drawer-open', open);
}
$('#menu-btn')?.addEventListener('click', () => openDrawer($('#drawer').hidden));
$('#drawer')?.addEventListener('click', e => { if (e.target.id === 'drawer' || e.target.closest('.drawer-close, a')) openDrawer(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') openDrawer(false); });

// Newest first: a reference dated only by year counts as that year's start.
const when = x => (x.year || 0) * 100 + (x.month === 13 ? 0 : x.month);
const isLimited = r => /limited/i.test(r.note || '');
const refHref = ({ m, r }) => `#/ref/${m.id}/${encodeURIComponent(r.code)}`;
const card = (x, extra = false) => `
  <a class="ref-card line-${x.m.line}" href="${refHref(x)}">
    ${img(x.r.image, x.r.code, x.m.line)}
    <div class="mono">${esc(x.r.code)}</div>
    <div class="meta">${esc(family(x.m))}</div>
    <div class="meta">${yearLinks(fullMonths(x.d), true) || '—'}</div>
    ${extra ? extraLines(splitNote(x.r.note).extra) : ''}
  </a>`;
// The picture for a section: its newest watch that has a photo.
const lineCover = slug => { const ms = state.models.filter(m => m.line === slug && cover(m)); return ms.length ? ms[ms.length - 1] : state.models.find(m => inLine(m, slug) && cover(m)); };
const moduleIndex = () => {
  const by = new Map();
  for (const x of allRefs()) for (const n of new Set(modules(x.r.module || x.m.module))) {
    if (!by.has(n)) by.set(n, []);
    by.get(n).push(x);
  }
  return [...by].sort((a, b) => cmp(a[0], b[0])).map(([n, items]) => ({ n, items, fams: [...new Map(items.map(x => [x.m.id, x.m])).values()].filter(m => m.line !== 'pair') }));
};

// ---------- home ----------
function renderHome() {
  const refs = allRefs();
  const latest = refs.filter(x => x.year && x.r.image).sort((a, b) => when(b) - when(a) || byCode(a, b));
  const limited = refs.filter(x => isLimited(x.r)).sort((a, b) => when(b) - when(a) || byCode(a, b));
  // Hero: the three watches named in content/home.md ("Banner:"); each opens its own section.
  // Without that file, the newest watch from three different series.
  const conf = state.data.home || { banner: [], covers: {} };
  let hero = conf.banner.map(b => ({ ...b, x: refs.find(x => x.r.code.toUpperCase() === b.code) })).filter(b => b.x)
    .map(b => ({ code: b.x.r.code, image: b.image, cutout: b.cutout, href: `#/section/${b.x.m.line}`, title: lineName(b.x.m.line) }));
  if (!hero.length) {
    const seen = new Set();
    for (const x of latest) if (!seen.has(x.m.line) && x.m.line !== 'pair') { seen.add(x.m.line); hero.push({ code: x.r.code, image: x.r.image, href: `#/section/${x.m.line}`, title: lineName(x.m.line) }); if (hero.length === 4) break; }
  }
  // Section cards follow the order of the lines in content/home.md; sections not listed there come last.
  const conf0 = state.data.home || {}, rank = s => { const i = (conf0.order || []).indexOf(s); return i < 0 ? 99 : i; };
  const sections = state.lines.filter(l => state.models.some(m => inLine(m, l.slug))).sort((a, b) => rank(a.slug) - rank(b.slug));
  const count = slug => state.models.filter(m => inLine(m, slug)).length;
  const first = Math.min(...refs.map(x => x.year).filter(Boolean));
  // Anniversary Models: a box after Limited Edition and a section card (Raymond, 2026-12-21); place and photo from content/home.md.
  const anniversary = refs.filter(x => isAnniversary(x.r)), annivYears = anniversary.map(x => x.year).filter(Boolean);
  const cards = sections.map(l => { const m = lineCover(l.slug); return { slug: l.slug, href: `#/section/${l.slug}`, title: l.full_name, meta: `${l.era}${l.era ? ' · ' : ''}${count(l.slug)} families`, pic: conf.covers[l.slug] || (m && cover(m)) }; });
  if (anniversary.length) cards.push({ slug: 'anniversary', href: '#/anniversary', title: 'Anniversary Models', meta: `${annivYears.length ? `${Math.min(...annivYears)}–Present · ` : ''}${refCount(anniversary.length)}`, pic: conf.covers.anniversary || (anniversary.find(x => x.r.image) || { r: {} }).r.image });
  cards.sort((a, b) => rank(a.slug) - rank(b.slug));
  $('#app').innerHTML = `
    <section class="hero-band">
      <div class="hero-bg" aria-hidden="true">
        <img class="bg-clasp" src="/home-bg/oceanus-clasp.webp" alt="">
        <img class="bg-back" src="/home-bg/oceanus-back.webp" alt="">
        <img class="bg-dial" src="/home-bg/oceanus-dial.webp" alt="">
      </div>
      <div class="wrap hero-in">
        <div class="hero-text">
          <p class="kicker">Casio Oceanus · Since ${first}</p>
          <h1 class="display">Every Oceanus,<br>in one place.</h1>
          <p class="lead">An unofficial archive of Casio Oceanus watches: every series, reference, module and limited edition, from the first models to the newest.</p>
          <p class="cta"><a class="btn-light" href="#/series">Explore the series</a> <a class="btn-line" href="#/releases">Release history</a></p>
        </div>
        <div class="hero-pics n${hero.length}">${hero.map((h, i) => `
          <a class="hero-pic p${i}${h.cutout ? ' cutout' : ''}" href="${h.href}" title="${esc(h.title)}">
            <img src="${esc(photoUrl(h.image))}" alt="${esc(h.code)}">
            <span class="hero-sec">${esc(h.title.replace(/\s*\(.*\)\s*$/, ''))}</span>
          </a>`).join('')}</div>
      </div>
    </section>

    <section class="stats wrap">
      <a href="#/series"><b>${state.models.filter(m => m.line !== 'pair').length}</b><span>model families</span></a>
      <a href="#/search"><b>${refs.length}</b><span>references</span></a>
      <a href="#/modules"><b>${moduleIndex().length}</b><span>modules</span></a>
      <a href="#/limited"><b>${limited.length}</b><span>limited editions</span></a>
      <a href="#/anniversary"><b>${anniversary.length}</b><span>anniversary models</span></a>
      <a href="#/releases"><b>${new Set(refs.map(x => x.year).filter(Boolean)).size}</b><span>years of releases</span></a>
    </section>

    <section class="intro wrap">
      <h2 class="serif-title">The ocean in a watch</h2>
      <div class="intro-cols">
        <p>Casio officially marks the OCW-500 series of 2004 as the start of Oceanus: premium metal analogue watches with light titanium cases, solar charging and radio-controlled timekeeping, made in Yamagata, Japan. Yet the Oceanus name first appeared in the late 80s, on simple Casio quartz watches in ordinary materials, with Japanese movements but cased outside Japan.</p>
        <p>It has since grown into several families. The thin, polished Manta, with Zaratsu finishing and Edo Kiriko cut-glass bezels. The Classic T-series chronographs. The sporty Cachalot, named after the sperm whale. And the GPS hybrids that set themselves by satellite and by smartphone over Bluetooth.</p>
        <p>This archive lists each of them with its references, release dates, movements (modules) and the Casio manuals. Tap any picture to open it.</p>
      </div>
    </section>

    <section class="sea-band">
      <div class="wrap">
        <h2 class="serif-title light">The series</h2>
        <div class="series-grid">${cards.map(c => `
          <a class="series-card line-${c.slug}" href="${c.href}">
            <div class="series-pic">${c.pic ? `<img src="${esc(photoUrl(c.pic))}" alt="" loading="lazy">` : ''}</div>
            <div class="series-body">
              <h3>${esc(c.title)}</h3>
              <p class="meta">${esc(c.meta)}</p>
              <span class="more">Explore <span class="arrow">→</span></span>
            </div>
          </a>`).join('')}</div>
      </div>
    </section>

    <section class="wrap home-block">
      <div class="block-head"><h2 class="serif-title">Latest releases</h2><a href="#/releases" class="more">All years <span class="arrow">→</span></a></div>
      <div class="ref-grid wide">${latest.slice(0, 12).map(x => card(x)).join('')}</div>
    </section>

    <section class="wrap home-block">
      <div class="block-head"><h2 class="serif-title">Limited editions</h2><a href="#/limited" class="more">All ${limited.length} <span class="arrow">→</span></a></div>
      <div class="strip">${limited.filter(x => x.r.image).slice(0, 14).map(x => card(x, true)).join('')}</div>
    </section>

    <section class="wrap home-block">
      <div class="tools">
        <a href="#/modules"><b>Module</b><span>Every movement and the watches that use it.</span></a>
        <a href="#/manuals"><b>Manual</b><span>Casio manuals in English, 日本語 and 中文.</span></a>
        <a href="#/compare"><b>Compare</b><span>Up to three references side by side.</span></a>
        <a href="#/search"><b>Search</b><span>Find a reference, module or note.</span></a>
      </div>
    </section>`;
}

// ---------- search ----------
function renderSearch(q) {
  if (q !== undefined) state.q = q;
  $('#app').innerHTML = `
    <h1 class="page-title">Search</h1>
    <input id="q" class="big-search" type="search" placeholder="Reference, model, module, year or note… (e.g. S5000, 5501, Edo Kiriko)" autocomplete="off" value="${esc(state.q)}">
    <div id="results"></div>`;
  const input = $('#q');
  const show = () => {
    const q = state.q.trim();
    if (!q) { $('#results').innerHTML = '<p class="meta">Type to search every reference and series.</p>'; return; }
    const refs = allRefs().filter(x => matches([x.r.code, x.r.note, x.r.description, x.r.module || x.m.module, family(x.m), lineName(x.m.line)].join(' '), q)).sort((a, b) => byCode(a, b));
    const ms = filtered('all', q);
    $('#results').innerHTML = `
      <p class="meta summary">${ms.length} series · ${refCount(refs.length)}</p>
      ${ms.length ? `<h2 class="section">Series</h2>${list(ms)}` : ''}
      ${refs.length ? `<h2 class="section">References</h2><div class="ref-grid">${refs.slice(0, 120).map(x => card(x, true)).join('')}</div>` : ''}
      ${refs.length > 120 ? '<p class="meta">Showing the first 120. Add more words to narrow it down.</p>' : ''}`;
  };
  input.addEventListener('input', () => { state.q = input.value; show(); history.replaceState(null, '', state.q ? `#/search/${encodeURIComponent(state.q)}` : '#/search'); });
  show();
  input.focus();
}

// ---------- module, manual, release, limited ----------
function renderModules() {
  const mods = moduleIndex();
  $('#app').innerHTML = `
    <h1 class="page-title">Module</h1>
    <p class="meta summary">${mods.length} modules (Casio movement numbers). Open one to see every reference that uses it.</p>
    <div class="index-grid">${mods.map(({ n, items, fams }) => `
      <a class="index-card" href="#/module/${encodeURIComponent(n)}">
        <b>${esc(n)}</b>
        <span class="meta">${refCount(items.length)}</span>
        <span class="meta fams">${fams.map(m => esc(m.base_model)).join(', ')}</span>
      </a>`).join('')}</div>`;
}
function renderManuals() {
  const mods = moduleIndex();
  $('#app').innerHTML = `
    <h1 class="page-title">Manual</h1>
    <p class="meta summary">The Casio operation manual for each module, opened on casio.com. Grey means Casio has no manual in that language.</p>
    <div class="table-wrap"><table class="manuals">
      <thead><tr><th>Module</th><th>Manual</th><th>Used in</th></tr></thead>
      <tbody>${mods.map(({ n, fams }) => `
        <tr><td><a class="mod-link" href="#/module/${encodeURIComponent(n)}">${esc(n)}</a></td>
          <td class="nowrap">${manualLinks(n)}</td>
          <td>${fams.map(m => `<a href="#/watch/${m.id}">${esc(m.base_model)}</a>`).join(', ')}</td></tr>`).join('')}</tbody>
    </table></div>`;
}
function renderReleases() {
  const refs = allRefs();
  const years = [...new Set(refs.map(x => x.year).filter(Boolean))].sort((a, b) => a - b);
  const undated = refs.filter(x => !x.year).length;
  $('#app').innerHTML = `
    <h1 class="page-title">Release</h1>
    <p class="meta summary">${years.length} years, oldest first.${undated ? ` ${refCount(undated)} have no date yet.` : ''}</p>
    <div class="year-grid">${years.map(y => { const items = refs.filter(x => x.year === y).sort((a, b) => a.month - b.month || byCode(a, b)); const pics = items.filter(x => x.r.image).slice(0, 4); return `
      <a class="year-card" href="#/year/${y}">
        <div class="year-head"><b>${y}</b><span class="meta">${refCount(items.length)}</span></div>
        <div class="year-pics">${pics.map(x => `<img src="${esc(photoUrl(x.r.image))}" alt="${esc(x.r.code)}" loading="lazy">`).join('')}</div>
      </a>`; }).join('')}</div>`;
}
// Limited Edition page order (Raymond, 2026-12-10): Early Era, Classic, Manta, GPS, then the other sections; model number within each.
const LIMITED_ORDER = ['early', 'classic', 'manta', 'gps'];
const limitedRank = slug => { const i = LIMITED_ORDER.indexOf(slug); return i >= 0 ? i : 10 + state.lines.findIndex(l => l.slug === slug); };
// One page, two blocks: #/limited shows Limited Edition first, #/anniversary shows Anniversary Models first (Raymond, 2026-12-21).
// Anniversary Models are listed by release date, oldest first; an undated reference uses the year of its series.
function renderLimited(anniversaryFirst = false) {
  const refs = allRefs();
  const limited = refs.filter(x => isLimited(x.r)).sort((a, b) => limitedRank(a.m.line) - limitedRank(b.m.line) || byCode(a, b));
  const yearOf = x => x.year || Number((String(x.m.year).match(/\d{4}/) || [9999])[0]);
  const anniversary = refs.filter(x => isAnniversary(x.r)).sort((a, b) => yearOf(a) - yearOf(b) || a.month - b.month || byCode(a, b));
  const blocks = [
    ['Limited Edition', `${refCount(limited.length)} marked limited, by section and model number`, limited],
    ['Anniversary Models', `${refCount(anniversary.length)}, by year`, anniversary],
  ];
  if (anniversaryFirst) blocks.reverse();
  $('#app').innerHTML = `
    <a href="#/" class="back">← Home</a>
    ${blocks.map(([title, summary, items], i) => `
      <section class="${i ? 'second-block' : ''}">
        <h${i + 1} class="page-title">${title}</h${i + 1}>
        <p class="meta summary">${summary}</p>
        <div class="ref-grid">${items.map(x => refCard(x, true)).join('') || '<p class="meta">None recorded.</p>'}</div>
      </section>`).join('')}`;
}

// ---------- compare ----------
function renderCompare(...codes) {
  const refs = allRefs();
  const find = c => (c && refs.find(x => x.r.code.toLowerCase() === c.toLowerCase())) || null;
  codes = codes.slice(0, 3).map(c => c || '');
  const picks = codes.map(find);
  const col = x => x ? `
    <div class="cmp-col line-${x.m.line}">
      <a href="${refHref(x)}">${img(x.r.image, x.r.code, x.m.line, 'big')}</a>
      <h2 class="mono"><a href="${refHref(x)}">${esc(x.r.code)}</a></h2>
      <dl>
        <dt>Series</dt><dd><a href="#/watch/${x.m.id}">${esc(cardName(x.m))}</a></dd>
        <dt>Section</dt><dd>${sectionLink(x.m.line)}</dd>
        <dt>Release</dt><dd>${yearLinks(fullMonths(x.d)) || '—'}</dd>
        <dt>Limited Edition</dt><dd>${esc(editionValue(splitNote(x.r.note).extra))}</dd>
        <dt>Module</dt><dd>${modLinks(x.r.module || x.m.module) || '—'}</dd>
        ${modules(x.r.module || x.m.module).length ? `<dt>Manual</dt><dd>${manualLinks(x.r.module || x.m.module)}</dd>` : ''}
        <dt>Case and bezel</dt><dd>${esc(x.r.case) || '—'}</dd>
        <dt>Band</dt><dd>${esc(x.r.band) || '—'}</dd>
        <dt>Crystal</dt><dd>${esc(x.r.glass) || '—'}</dd>
        <dt>Case size</dt><dd>${esc(x.r.size) || '—'}</dd>
        <dt>Weight</dt><dd>${esc(x.r.weight) || '—'}</dd>
        <dt>Lug width</dt><dd>${esc(x.r.lug) || '—'}</dd>
      </dl>
    </div>` : '<div class="cmp-col empty-col"><p class="meta">Pick a reference above.</p></div>';
  const ph = ['First reference, e.g. OCW-S7000-1A', 'Second reference', 'Third reference (optional)'];
  $('#app').innerHTML = `
    <h1 class="page-title">Compare</h1>
    ${codes.some((c, i) => c && !picks[i]) ? '<p class="error">A reference above is not in the archive. Pick one from the list.</p>' : ''}
    <form class="cmp-grid" id="cmp">
      ${['a', 'b', 'c'].map((n, i) => `<input class="cmp-in cmp-in-${i}" name="${n}" list="codes" placeholder="${ph[i]}" value="${esc(picks[i]?.r.code || codes[i])}" autocomplete="off">`).join('')}
      <div class="cmp-go"><button class="primary" type="submit">Compare</button></div>
      ${picks.map((x, i) => `<div class="cmp-slot cmp-slot-${i}">${col(x)}</div>`).join('')}
      <datalist id="codes">${[...refs].sort(byCode).map(x => `<option value="${esc(x.r.code)}">`).join('')}</datalist>
    </form>`;
  $('#cmp').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target), v = k => encodeURIComponent(String(f.get(k) || '').trim());
    location.hash = `#/compare/${v('a')}/${v('b')}` + (v('c') ? `/${v('c')}` : '');
  };
}

// ---------- about ----------
function renderAbout() {
  $('#app').innerHTML = `
    <article class="about">
      <h1 class="page-title">About</h1>
      <p class="lead dark">Oceanus Base is an independent reference archive of Casio Oceanus watches. It records every model since the line began in 2004.</p>
      <p>Oceanus is a niche line, and many models were sold only in Japan, so the details are spread across catalogues, shops and old pages. Oceanus Base brings them together in one place: each series and reference, its release date, the module (movement) inside it, photos, and links to the Casio manuals.</p>
      <h2 class="section">What you can do here</h2>
      <ul class="about-list">
        <li><a href="#/series">Series</a>: browse every model family, from the Early Era to Manta, Classic, Cachalot and the GPS hybrids.</li>
        <li><a href="#/modules">Module</a>: see every watch that uses the same movement.</li>
        <li><a href="#/releases">Release</a>: follow the line year by year.</li>
        <li><a href="#/limited">Limited Edition</a>: find the numbered and regional limited models.</li>
        <li><a href="#/compare">Compare</a>: put up to three references side by side.</li>
        <li><a href="#/manuals">Manual</a>: open the Casio manual for each module.</li>
      </ul>
      <h2 class="section">Contact us</h2>
      <p>Questions, corrections or photos to share? Email us at <a href="mailto:oceanusbase@gmail.com">oceanusbase@gmail.com</a>.</p>
      <div class="disclaimer">
        <p><b>Unofficial fan site, not affiliated with CASIO.</b> Oceanus is a trademark of CASIO COMPUTER CO., LTD. Photos and information are shared for reference.</p>
        <p>For current models, prices and support, see the <a href="https://www.casio.com/jp/watches/oceanus/" target="_blank" rel="noopener">official Oceanus site ↗</a>.</p>
      </div>
    </article>`;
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
  setNav(page || '');
  if (!page) return renderHome();
  if (page === 'series') return renderBrowse();
  if (page === 'search') return renderSearch(line);
  if (page === 'modules') return renderModules();
  if (page === 'manuals') return renderManuals();
  if (page === 'releases') return renderReleases();
  if (page === 'limited') return renderLimited();
  if (page === 'anniversary') return renderLimited(true);
  if (page === 'compare') return renderCompare(line, name, code);
  if (page === 'about') return renderAbout();
  if (page === 'ref') return renderRef(`${line}/${name}`, code);
  if (page === 'watch') return renderModel(`${line}/${name}`);
  if (page === 'module') return renderModule(line);
  if (page === 'year') return renderYear(line);
  if (page === 'section') return renderBrowse(line);
  renderHome();
}
window.addEventListener('hashchange', route);
setNav(location.hash.split('/')[1] || '');
(async () => {
  try {
    state.data = await (await fetch('/data/catalog.json', { cache: 'no-cache' })).json();
  } catch {
    $('#app').innerHTML = '<p class="empty">Could not load the catalogue. Run <code>node build.js</code> first.</p>';
    return;
  }
  state.lines = state.data.lines;
  state.models = state.data.models;
  route();
})();
