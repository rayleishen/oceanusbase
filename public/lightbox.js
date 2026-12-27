// Photo viewer: click a reference photo to see the whole picture (bracelet included), then zoom and pan.
//   Zoom: mouse wheel, pinch, double click / double tap, the + and − buttons, or the + − 0 keys.
//   Pan: drag when zoomed in. Arrows (buttons or keys) step through the other photos on the page. Esc closes.
//   Swipe: on a touch screen, swipe left / right for the next / previous photo while not zoomed in, or down to close,
//   same as the ✕ button (Raymond, 2026-12-27).
// Only on a reference page (#/ref/...) and a Pair page, main and extra photos (Raymond, 2026-12-10 and 2026-12-25):
// cards elsewhere still link to that page.
(() => {
  const ZOOMABLE = 'body[data-page="ref"] .hero img.photo, body[data-page="watch"] .line-pair .hero img.photo, .extras img.photo';
  const MAX = 4; // Raymond, 2026-12-27: zoom stops at 400% (was 200%)
  const TAP = 2; // a double click / double tap goes to 200%, the next one to 400%, the next back to 100% (Raymond, 2026-12-27)
  const box = document.createElement('div');
  box.className = 'lb';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Photo viewer');
  box.innerHTML = `
    <div class="lb-stage"><img class="lb-img" alt="" draggable="false"></div>
    <div class="lb-top">
      <span class="lb-cap"></span>
      <button type="button" class="lb-btn lb-close" aria-label="Close" title="Close (Esc)">✕</button>
    </div>
    <button type="button" class="lb-btn lb-prev" aria-label="Previous photo" title="Previous">‹</button>
    <button type="button" class="lb-btn lb-next" aria-label="Next photo" title="Next">›</button>
    <div class="lb-bar">
      <button type="button" class="lb-btn lb-out" aria-label="Zoom out" title="Zoom out (−)">−</button>
      <button type="button" class="lb-btn lb-pct" aria-label="Fit to screen" title="Fit to screen (0)">100%</button>
      <button type="button" class="lb-btn lb-in" aria-label="Zoom in" title="Zoom in (+)">+</button>
    </div>`;
  document.body.appendChild(box);
  const q = s => box.querySelector(s);
  const stage = q('.lb-stage'), pic = q('.lb-img'), cap = q('.lb-cap'), pct = q('.lb-pct');

  let list = [], at = 0, scale = 1, x = 0, y = 0, lastFocus = null;

  // The picture is laid out to fit the screen (scale 1); zoom and pan are a transform on top of that.
  const apply = (animate = false) => {
    pic.style.transition = animate ? 'transform .18s ease-out' : 'none';
    pic.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    // Swiping down to close: the dark background clears as the photo goes down.
    box.style.transition = animate ? 'background-color .18s ease-out' : 'none';
    box.style.backgroundColor = scale <= 1.001 && y > 0 ? `rgba(10, 22, 40, ${.95 * Math.max(0, 1 - y / stage.clientHeight)})` : '';
    pct.textContent = Math.round(scale * 100) + '%';
    stage.classList.toggle('zoomed', scale > 1.001);
  };
  // Keep the picture from being dragged off screen.
  const clamp = () => {
    const w = pic.offsetWidth * scale, h = pic.offsetHeight * scale, sw = stage.clientWidth, sh = stage.clientHeight;
    const mx = Math.max(0, (w - sw) / 2), my = Math.max(0, (h - sh) / 2);
    x = Math.min(mx, Math.max(-mx, x)); y = Math.min(my, Math.max(-my, y));
  };
  // Zoom to a new scale, keeping the point under (cx, cy) (screen coordinates) still.
  const zoomTo = (s, cx, cy, animate) => {
    s = Math.min(MAX, Math.max(1, s));
    const r = stage.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - (r.left + r.width / 2), py = (cy ?? r.top + r.height / 2) - (r.top + r.height / 2);
    x = px - (px - x) * (s / scale); y = py - (py - y) * (s / scale);
    scale = s; clamp(); apply(animate);
  };
  const reset = animate => { scale = 1; x = 0; y = 0; apply(animate); };

  let turning = null; // a swipe on its way out: { timer, dir }, dir 0 when it closes the viewer
  const stopTurn = () => { if (turning) clearTimeout(turning.timer); turning = null; };

  const show = i => {
    stopTurn();
    at = (i + list.length) % list.length;
    const el = list[at];
    pic.src = el.currentSrc || el.src;
    pic.alt = el.alt;
    const link = el.closest('a[href]');
    const here = link && link.getAttribute('href') !== location.hash ? link.getAttribute('href') : '';
    cap.innerHTML = '';
    const name = document.createElement(here ? 'a' : 'span');
    name.textContent = el.alt;
    if (here) { name.href = here; name.title = 'Open this reference'; }
    cap.appendChild(name);
    if (list.length > 1) cap.append(` · ${at + 1} of ${list.length}`);
    q('.lb-prev').hidden = q('.lb-next').hidden = list.length < 2;
    reset(false);
    // Fetch the photos on either side now, so a swipe does not wait for them.
    if (list.length > 1) for (const d of [-1, 1]) {
      const n = list[(at + d + list.length) % list.length];
      new Image().src = n.currentSrc || n.src;
    }
  };
  // After a swipe: this photo slides off, then the next (dir 1) or previous (dir -1) one slides in behind it.
  const turn = dir => {
    const w = stage.clientWidth;
    x = -dir * w; apply(true);
    turning = { dir, timer: setTimeout(() => {
      show(at + dir);
      x = dir * w; apply(false);
      pic.getBoundingClientRect(); // start the slide from the side
      x = 0; apply(true);
    }, 180) };
  };
  // After a swipe down: the photo slides off the bottom, then the viewer closes.
  const dismiss = () => {
    y = stage.clientHeight; apply(true);
    turning = { dir: 0, timer: setTimeout(close, 180) };
  };
  const open = el => {
    list = [...document.querySelectorAll(ZOOMABLE)];
    lastFocus = document.activeElement;
    box.hidden = false;
    document.body.classList.add('lb-open');
    show(Math.max(0, list.indexOf(el)));
    q('.lb-close').focus();
  };
  const close = () => {
    stopTurn();
    pts.clear();
    box.hidden = true;
    document.body.classList.remove('lb-open');
    pic.removeAttribute('src');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };

  // Open: capture phase, so the card link underneath does not navigate.
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest(ZOOMABLE);
    if (!el || box.contains(el)) return;
    e.preventDefault(); e.stopPropagation();
    open(el);
  }, true);

  q('.lb-close').addEventListener('click', close);
  q('.lb-prev').addEventListener('click', () => show(at - 1));
  q('.lb-next').addEventListener('click', () => show(at + 1));
  q('.lb-in').addEventListener('click', () => zoomTo(scale * 1.5, null, null, true));
  q('.lb-out').addEventListener('click', () => zoomTo(scale / 1.5, null, null, true));
  pct.addEventListener('click', () => reset(true));
  cap.addEventListener('click', e => { if (e.target.closest('a')) close(); });

  document.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    else if (e.key === 'ArrowLeft' && list.length > 1) show(at - 1);
    else if (e.key === 'ArrowRight' && list.length > 1) show(at + 1);
    else if (e.key === '+' || e.key === '=') zoomTo(scale * 1.5, null, null, true);
    else if (e.key === '-' || e.key === '_') zoomTo(scale / 1.5, null, null, true);
    else if (e.key === '0') reset(true);
    else if (e.key === 'Tab') { // keep focus inside the viewer
      const f = [...box.querySelectorAll('button:not([hidden]), a[href]')];
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });

  // Wheel / trackpad: zoom around the pointer.
  stage.addEventListener('wheel', e => {
    e.preventDefault();
    zoomTo(scale * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY, false);
  }, { passive: false });

  // Mouse, pen and touch: one pointer drags, two pinch. A tap on the dark background closes.
  const pts = new Map();
  let start = null, moved = false, pinched = false, lastTap = 0, onBackground = false;
  const snapshot = () => {
    const [a, b] = [...pts.values()];
    start = { x, y, scale, t: Date.now(), a: { ...a }, mid: b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null, dist: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 };
  };
  const canSwipe = e => e.pointerType === 'touch' && !pinched && scale <= 1.001;
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0 || (turning && !turning.dir)) return; // already closing
    // Pointer capture makes pointerup report the stage even over the picture, so note the real target here.
    if (!pts.size) onBackground = e.target === stage;
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) { moved = false; pinched = false; } else pinched = true;
    if (turning) show(at + turning.dir); // touched again mid-swipe: finish that one first
    snapshot();
  });
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a, b] = [...pts.values()];
    if (b && start.mid) {
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const s = Math.min(MAX, Math.max(1, start.scale * Math.hypot(a.x - b.x, a.y - b.y) / start.dist));
      const r = stage.getBoundingClientRect(), ox = start.mid.x - (r.left + r.width / 2), oy = start.mid.y - (r.top + r.height / 2);
      scale = s;
      x = ox - (ox - start.x) * (s / start.scale) + (mid.x - start.mid.x);
      y = oy - (oy - start.y) * (s / start.scale) + (mid.y - start.mid.y);
      moved = true; clamp(); apply(false);
    } else if (!b) {
      const dx = a.x - start.a.x, dy = a.y - start.a.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      if (scale > 1) { x = start.x + dx; y = start.y + dy; clamp(); apply(false); }
      else if (canSwipe(e)) {
        // The first few pixels decide the direction, and the photo then follows the finger that way only.
        if (!start.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 8) start.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        x = start.axis === 'x' && list.length > 1 ? dx : 0;
        y = start.axis === 'y' ? Math.max(0, dy) : 0;
        apply(false);
      }
    }
  });
  const up = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size) { snapshot(); return; }
    if (moved) {
      if (canSwipe(e)) {
        lastTap = 0;
        const quick = Date.now() - start.t < 250, ok = e.type === 'pointerup';
        if (ok && x && (Math.abs(x) > Math.min(80, stage.clientWidth * .2) || (quick && Math.abs(x) > 30))) turn(x < 0 ? 1 : -1);
        else if (ok && y && (y > Math.min(110, stage.clientHeight * .15) || (quick && y > 40))) dismiss();
        else reset(true);
      }
      return;
    }
    const now = Date.now();
    if (now - lastTap < 300) { // double tap / double click: one step closer there, or back to fit from the last step
      lastTap = 0;
      if (scale > MAX - .01) reset(true); else zoomTo(scale < TAP - .01 ? TAP : MAX, e.clientX, e.clientY, true);
    } else {
      lastTap = now;
      if (onBackground && e.type === 'pointerup') setTimeout(() => { if (lastTap === now && scale <= 1.001) close(); }, 300);
    }
  };
  // Otherwise the browser takes a quick swipe for a page scroll, and ignores a tap on a button right after it.
  stage.addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  window.addEventListener('resize', () => { if (!box.hidden) { clamp(); apply(false); } });
  window.addEventListener('hashchange', () => { if (!box.hidden) close(); });
})();
