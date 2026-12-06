// Oceanus Archive front end: vanilla JS, hash routes.
//   #/                 browse (tiles or list)
//   #/model/:id        model page
//   #/model/:id/edit   edit form      #/new  add a model
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const state = {
  lines: [], models: [], me: null,
  // ?view=tiles or ?view=list in the URL wins, so both layouts can be linked side by side.
  layout: new URLSearchParams(location.search).get('view') || localStorage.getItem('layout') || 'list',
  line: localStorage.getItem('line') || 'all',
  q: '',
};

async function api(path, opts = {}) {
  const res = await fetch('/api/' + path, { headers: { 'Content-Type': 'application/json' }, ...opts,
    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

const photoUrl = f => /^https?:/.test(f) ? f : '/uploads/' + f;
const img = (file, code, line, cls = '') => file
  ? `<img class="photo ${cls}" src="${esc(photoUrl(file))}" alt="${esc(code)}" loading="lazy">`
  : `<div class="ph-wrap ${cls}">${watchPlaceholder(code, line)}</div>`;

// ---------- browse ----------
function filtered() {
  const q = state.q.trim().toLowerCase();
  return state.models.filter(m => (state.line === 'all' || m.line_slug === state.line) &&
    (!q || [m.base_model, m.module, m.year, m.notes, m.line_name, ...m.refs].join(' ').toLowerCase().includes(q)));
}

function refChips(refs, max) {
  const shown = refs.slice(0, max).map(r => `<span class="chip mono">${esc(r)}</span>`).join('');
  return shown + (refs.length > max ? `<span class="chip more">+${refs.length - max}</span>` : '');
}

function tiles(models) {
  return `<div class="tiles">${models.map(m => `
    <a class="tile line-${m.line_slug}" href="#/model/${m.id}">
      ${img(m.cover, m.refs[0] || m.base_model, m.line_slug)}
      ${m.cover ? '' : '<span class="no-photo">No photo yet</span>'}
      <div class="tile-body">
        <div class="tile-title">${esc(m.base_model)}</div>
        <div class="meta">${esc(m.year)} · ${esc(m.line_name)}${m.module ? ` · Mod. ${esc(m.module)}` : ''}</div>
        <div class="meta">${m.refs.length} reference${m.refs.length === 1 ? '' : 's'}</div>
      </div>
    </a>`).join('')}</div>`;
}

function list(models) {
  return `<div class="list">
    <div class="list-head"><span>Year</span><span>Model</span><span>References</span><span>Notes</span></div>
    ${models.map(m => `
    <a class="list-row line-${m.line_slug}" href="#/model/${m.id}">
      <span class="year">${esc(m.year) || '—'}</span>
      <span class="model">
        ${m.cover ? `<img class="thumb" src="${esc(photoUrl(m.cover))}" alt="">` : ''}
        <span><strong>${esc(m.base_model)}</strong><br><span class="meta">${esc(m.line_name)}${m.module ? ` · Module ${esc(m.module)}` : ''}</span></span>
      </span>
      <span class="refs">${refChips(m.refs, 4) || '<span class="meta">None recorded</span>'}</span>
      <span class="notes">${esc(m.notes) || '<span class="meta">No notes yet</span>'}</span>
    </a>`).join('')}</div>`;
}

function renderBrowse() {
  const models = filtered();
  const groups = state.lines.map(l => ({ l, ms: models.filter(m => m.line_slug === l.slug) })).filter(g => g.ms.length);
  const photoCount = state.models.filter(m => m.cover).length;
  $('#app').innerHTML = `
    <div class="toolbar">
      <div class="chips">
        <button class="filter ${state.line === 'all' ? 'on' : ''}" data-line="all">All <span>${state.models.length}</span></button>
        ${state.lines.map(l => `<button class="filter line-${l.slug} ${state.line === l.slug ? 'on' : ''}" data-line="${l.slug}">${esc(l.name)} <span>${l.model_count}</span></button>`).join('')}
      </div>
      <div class="toggle" role="group" aria-label="Layout">
        <button data-layout="list" class="${state.layout === 'list' ? 'on' : ''}">☰ List</button>
        <button data-layout="tiles" class="${state.layout === 'tiles' ? 'on' : ''}">▦ Tiles</button>
      </div>
    </div>
    <p class="meta summary">${models.length} model families · ${models.reduce((n, m) => n + m.refs.length, 0)} references · ${photoCount} with photos
      ${state.me ? ' · <a href="#/new">+ Add a model</a>' : ''}</p>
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
async function renderModel(id) {
  const m = await api('models/' + id);
  const photoBtn = (kind, rid, has) => state.me ? `
    <label class="upload">${has ? 'Replace photo' : 'Add photo'}<input type="file" accept="image/*" data-kind="${kind}" data-id="${rid}"></label>
    ${has ? `<button class="link" data-remove="${kind}:${rid}">Remove</button>` : ''}` : '';
  $('#app').innerHTML = `
    <a href="#/" class="back">← All models</a>
    <article class="model-page line-${m.line_slug}">
      <div class="hero">
        ${img(m.image, m.refs[0]?.code || m.base_model, m.line_slug, 'big')}
        <div class="hero-actions">${photoBtn('model', m.id, !!m.image)}</div>
      </div>
      <div class="facts">
        <p class="eyebrow"><span class="dot"></span>${esc(m.line_name)}</p>
        <h1>${esc(m.base_model)}</h1>
        <dl>
          <dt>Year</dt><dd>${esc(m.year) || '—'}</dd>
          <dt>Module</dt><dd>${esc(m.module) || '—'}</dd>
          <dt>References</dt><dd>${m.refs.length}</dd>
        </dl>
        <p class="notes-full">${esc(m.notes) || '<span class="meta">No notes yet.</span>'}</p>
        ${state.me ? `<a class="button primary" href="#/model/${m.id}/edit">Edit this entry</a>` : `<button class="button ghost" id="login-to-edit">Log in to edit</button>`}
        <p class="meta small">Last edited ${new Date(m.updated_at).toLocaleDateString()} by ${esc(m.updated_by || 'unknown')}</p>
      </div>
    </article>
    <h2 class="section">References</h2>
    <div class="ref-grid">
      ${m.refs.map(r => `
        <div class="ref-card">
          ${img(r.image, r.code, m.line_slug)}
          <div class="mono">${esc(r.code)}</div>
          ${r.note ? `<div class="meta">${esc(r.note)}</div>` : ''}
          <div class="ref-actions">${photoBtn('ref', r.id, !!r.image)}</div>
        </div>`).join('') || '<p class="meta">No references recorded yet.</p>'}
    </div>
    ${m.history.length ? `<h2 class="section">History</h2><ul class="history">${m.history.map(h =>
      `<li><span class="meta">${new Date(h.at).toLocaleString()}</span> ${esc(h.who)}: ${esc(h.summary)}</li>`).join('')}</ul>` : ''}`;
  $('#login-to-edit')?.addEventListener('click', openLogin);
  $('#app').querySelectorAll('input[type=file]').forEach(inp => inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return;
    const dataUrl = await shrink(file);
    await api('images', { method: 'POST', body: { kind: inp.dataset.kind, id: inp.dataset.id, dataUrl } });
    await refresh(); renderModel(id);
  });
  $('#app').querySelectorAll('[data-remove]').forEach(b => b.onclick = async () => {
    const [kind, rid] = b.dataset.remove.split(':');
    await api('images', { method: 'POST', body: { kind, id: rid, dataUrl: null } });
    await refresh(); renderModel(id);
  });
}

// Resize photos in the browser so a phone snapshot doesn't upload 8 MB.
function shrink(file, max = 1400) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height));
      const c = Object.assign(document.createElement('canvas'), { width: im.width * k, height: im.height * k });
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    im.onerror = reject;
    im.src = URL.createObjectURL(file);
  });
}

// ---------- edit ----------
async function renderEdit(id) {
  if (!state.me) { openLogin(); location.hash = id ? `#/model/${id}` : '#/'; return; }
  const m = id ? await api('models/' + id) : { line_slug: state.line !== 'all' ? state.line : 'classic', refs: [] };
  const refRow = r => `<div class="ref-row" data-id="${r.id || ''}">
      <input class="mono" name="code" value="${esc(r.code)}" placeholder="OCW-XXXX-1AJF">
      <input name="note" value="${esc(r.note)}" placeholder="Note (optional)">
      <button type="button" class="link danger" data-del>Remove</button></div>`;
  $('#app').innerHTML = `
    <a href="${id ? `#/model/${id}` : '#/'}" class="back">← Cancel</a>
    <form class="edit" id="edit">
      <h1>${id ? 'Edit ' + esc(m.base_model) : 'Add a model'}</h1>
      <div class="grid2">
        <label>Base model <input name="base_model" value="${esc(m.base_model)}" required placeholder="OCW-S7000"></label>
        <label>Line <select name="line_slug">${state.lines.map(l => `<option value="${l.slug}" ${l.slug === m.line_slug ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
        <label>Year <input name="year" value="${esc(m.year)}" placeholder="2023–26"></label>
        <label>Module <input name="module" value="${esc(m.module)}" placeholder="5701"></label>
      </div>
      <label>Notes <textarea name="notes" rows="5">${esc(m.notes)}</textarea></label>
      <fieldset><legend>References</legend>
        <div id="refs">${m.refs.map(refRow).join('')}</div>
        <button type="button" class="ghost" id="add-ref">+ Add reference</button>
      </fieldset>
      <label>What did you change? <input name="summary" placeholder="e.g. Added S7000 colourways"></label>
      <p class="error" id="edit-error"></p>
      <div class="row-end">
        ${id ? '<button type="button" class="link danger" id="delete">Delete this model</button>' : ''}
        <button class="primary">Save</button>
      </div>
    </form>`;
  const refs = $('#refs');
  refs.onclick = e => { if (e.target.matches('[data-del]')) e.target.closest('.ref-row').remove(); };
  $('#add-ref').onclick = () => { refs.insertAdjacentHTML('beforeend', refRow({})); refs.lastElementChild.querySelector('input').focus(); };
  $('#delete')?.addEventListener('click', async () => {
    if (!confirm(`Delete ${m.base_model} and all its references?`)) return;
    await api('models/' + id, { method: 'DELETE' }); await refresh(); location.hash = '#/';
  });
  $('#edit').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = Object.fromEntries(['base_model', 'line_slug', 'year', 'module', 'notes', 'summary'].map(k => [k, f.get(k)]));
    body.refs = [...refs.children].map(row => ({ id: row.dataset.id ? Number(row.dataset.id) : undefined,
      code: row.querySelector('[name=code]').value, note: row.querySelector('[name=note]').value }));
    try {
      const saved = await api(id ? 'models/' + id : 'models', { method: id ? 'PUT' : 'POST', body });
      await refresh(); location.hash = `#/model/${saved.id}`;
    } catch (err) { $('#edit-error').textContent = err.message; }
  };
}

// ---------- account ----------
function renderAccount() {
  $('#account').innerHTML = state.me
    ? `<span class="meta">Editing as ${esc(state.me)}</span> <button class="link" id="logout">Log out</button>`
    : `<button class="ghost" id="login-btn">Log in to edit</button>`;
  $('#login-btn')?.addEventListener('click', openLogin);
  $('#logout')?.addEventListener('click', async () => { await api('logout', { method: 'POST' }); state.me = null; renderAccount(); route(); });
}
function openLogin() { $('#login-error').textContent = ''; $('#login').showModal(); }
$('#login-form').addEventListener('submit', async e => {
  if (e.submitter?.value !== 'ok') return;
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    const r = await api('login', { method: 'POST', body: { name: f.get('name'), password: f.get('password') } });
    state.me = r.editor; $('#login').close(); renderAccount(); route();
  } catch (err) { $('#login-error').textContent = err.message; }
});

// ---------- boot ----------
async function refresh() { [state.lines, state.models] = await Promise.all([api('lines'), api('models')]); }
function route() {
  const [, page, id, action] = location.hash.split('/');
  window.scrollTo(0, 0);
  if (page === 'model' && action === 'edit') return renderEdit(Number(id));
  if (page === 'model') return renderModel(Number(id));
  if (page === 'new') return renderEdit(null);
  renderBrowse();
}
$('#search').addEventListener('input', e => { state.q = e.target.value; if (location.hash.length > 2) location.hash = '#/'; else renderBrowse(); });
window.addEventListener('hashchange', route);
(async () => { state.me = (await api('me')).editor; renderAccount(); await refresh(); route(); })();
