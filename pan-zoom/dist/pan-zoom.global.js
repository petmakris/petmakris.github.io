/*! @petmakris/pan-zoom@0.2.1 | MIT | https://petmakris.github.io/pan-zoom/ */
(function () {
'use strict';
// pan-zoom: one way to move and zoom a board, chosen by the person from a few profiles and kept per app.
//
// The app owns its view. It gives three moves: zoomAt(factor, x, y) around a point in board pixels,
// moveBy(dx, dy) in screen pixels (the content moves that way), and fit(). The library turns the
// trackpad, the mouse, touch and the keys into those moves, as the chosen profile says, and shows a
// small picker so the person can choose another profile. The choice is kept in localStorage per app.
//
//   import { panZoom } from '@petmakris/pan-zoom';
//   panZoom(board, { app: 'atlas-grid', zoomAt, moveBy, fit });

const VERSION = '0.2.1';

// Two fingers moving up send deltaY > 0 under macOS natural scrolling; they zoom in, into the document.
const ZOOM_RATE = 0.006;
// A pinch arrives as a wheel event with ctrlKey and small deltas; spreading the fingers sends deltaY < 0.
const PINCH_RATE = 0.01;
// A mouse notch sends about 100 at once; capping one event keeps a notch near 1.27x.
const CAP = 40;

const PROFILES = [
  { id: 'A', name: '⌘ + two fingers zoom', line: 'Like Figma. Two fingers always move.',
    help: 'Two fingers move. ⌘ + two fingers up zoom in. Drag to move.' },
  { id: 'B', name: 'Two fingers ↕ zoom', line: 'Like a map. Up zooms in, sideways moves, drag to move.',
    help: 'Two fingers up zoom in, down zoom out, sideways moves. Drag to move.' },
  { id: 'C', name: 'Hold Z + two fingers zoom', line: 'One hand on Z, no ⌘. Two fingers move.',
    help: 'Two fingers move. Hold Z: two fingers up zoom in, a click zooms in, ⌥ + click zooms out.' },
  { id: 'D', name: 'Double-click zooms', line: 'No scroll zoom at all. Two fingers move.',
    help: 'Two fingers move. Double-click zooms in, ⌥ + double-click zooms out.' },
  { id: 'E', name: 'A Move / Zoom switch', line: 'A switch says what two fingers do.',
    help: 'The switch says what two fingers do: Zoom (up zooms in) or Move. M flips it. Drag to move.' },
  { id: 'F', name: 'Click a thing to zoom to it', line: 'Zoom by choosing, not by gesture.',
    help: 'Two fingers move. Click a thing to zoom to it; Esc or a click on the background shows everything.' },
];
const DEFAULTS = { profile: 'A', pinch: true, mode: 'zoom' };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// One wheel event, as the profile reads it. Pure, so it is tested without a browser.
// ev: { deltaX, deltaY, deltaMode, ctrlKey, metaKey }; st: { profile, pinch, mode, ctrlHeld, zHeld, pageH }.
// Returns { zoom } (a factor at the pointer), { dx, dy } (screen pixels to move the content), or { none: true }.
function wheelAction(ev, st) {
  const unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? (st.pageH || 800) : 1;
  const dx = ev.deltaX * unit, dy = ev.deltaY * unit;
  const capped = clamp(dy, -CAP, CAP);
  if (ev.ctrlKey) {
    if (!st.ctrlHeld && !st.pinch) return { none: true };            // a pinch, and pinch is off
    return { zoom: Math.exp(-capped * PINCH_RATE) };                  // a pinch, or Ctrl + a mouse wheel
  }
  const up = Math.abs(dy) >= Math.abs(dx);
  const zoom = { zoom: Math.exp(capped * ZOOM_RATE) };
  switch (st.profile) {
    case 'A': if (ev.metaKey) return zoom; break;
    case 'C': if (st.zHeld) return zoom; break;
    case 'E': if (st.mode === 'zoom') return up ? zoom : { dx: -dx, dy: 0 }; break;
    case 'D': case 'F': break;
    case 'B': return up ? zoom : { dx: -dx, dy: 0 };
  }
  return { dx: -dx, dy: -dy };
}

function profileById(id) { return PROFILES.find((p) => p.id === id) || PROFILES[0]; }

function storageKey(app) { return 'pan-zoom:' + app; }
function loadChoice(app, store) {
  try {
    const raw = (store || globalThis.localStorage).getItem(storageKey(app));
    const v = raw ? JSON.parse(raw) : {};
    return { ...DEFAULTS, ...(v && typeof v === 'object' ? v : {}) };
  } catch (e) { return { ...DEFAULTS }; }
}
function saveChoice(app, choice, store) {
  try { (store || globalThis.localStorage).setItem(storageKey(app), JSON.stringify(choice)); } catch (e) { /* file:// or private mode */ }
}

// ── The browser part ──

const CSS = `
.pz-pick{position:absolute;right:12px;top:12px;z-index:30;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;color:var(--pz-ink,#1d2228)}
.pz-pick>button.pz-btn{display:flex;align-items:center;gap:6px;height:30px;padding:0 10px;border:0;border-radius:8px;background:var(--pz-card,#fff);color:inherit;font:inherit;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.08),0 4px 14px rgba(0,0,0,.08)}
.pz-pick>button.pz-btn svg{width:16px;height:16px}
.pz-menu{position:absolute;right:0;top:36px;width:300px;padding:6px;border-radius:12px;background:var(--pz-card,#fff);box-shadow:0 2px 6px rgba(0,0,0,.1),0 12px 32px rgba(0,0,0,.14);display:none}
.pz-pick.open .pz-menu{display:block}
.pz-menu button.pz-item{display:grid;grid-template-columns:18px 1fr;gap:6px;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;padding:7px 8px;border-radius:8px;cursor:pointer}
.pz-menu button.pz-item:hover,.pz-menu button.pz-item:focus-visible{background:var(--pz-hover,#f0f2f5);outline:none}
.pz-menu .pz-check{color:var(--pz-accent,#3b6fd8);font-weight:700}
.pz-menu b{display:block;font-weight:600}
.pz-menu small{display:block;color:var(--pz-dim,#5a626c);font-size:12px}
.pz-menu .pz-sep{height:1px;background:var(--pz-line,#e6e8eb);margin:6px 4px}
.pz-mode{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:30;display:none;padding:3px;border-radius:9px;background:var(--pz-card,#fff);box-shadow:0 1px 2px rgba(0,0,0,.08),0 4px 14px rgba(0,0,0,.08);font:13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}
.pz-mode.on{display:flex}
.pz-mode button{border:0;background:none;color:var(--pz-ink,#1d2228);font:inherit;padding:7px 12px;border-radius:7px;cursor:pointer}
.pz-mode button.on{background:var(--pz-ink,#1d2228);color:var(--pz-card,#fff)}
.pz-board.pz-grab{cursor:grabbing}.pz-board.pz-zcur{cursor:zoom-in}
@media (prefers-color-scheme:dark){.pz-dark-auto{--pz-ink:#e6e8eb;--pz-card:#24282e;--pz-hover:#30353c;--pz-dim:#a7adb5;--pz-line:#3a4048;--pz-accent:#7aa2f7}}
`;
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M12 9v6M9.5 11.5 12 9l2.5 2.5"/></svg>';

let cssDone = false;
function addCss(doc) {
  if (cssDone || doc.getElementById('pz-css')) { cssDone = true; return; }
  const s = doc.createElement('style'); s.id = 'pz-css'; s.textContent = CSS; doc.head.appendChild(s); cssDone = true;
}

function typing(t) { return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); }

// Whether something between the target and the board scrolls by itself in the wheel's direction: then it scrolls.
function scrollsItself(target, board, dx, dy) {
  for (let el = target; el && el !== board && el.nodeType === 1; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (dy && /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
      if ((dy < 0 && el.scrollTop > 0) || (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1)) return true;
    }
    if (dx && /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) {
      if ((dx < 0 && el.scrollLeft > 0) || (dx > 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 1)) return true;
    }
  }
  return false;
}

/**
 * Attach the controls to a board.
 * opts.app       a name for this app; the choice is kept under it (required)
 * opts.zoomAt(f, x, y)   zoom by factor f round (x, y), board pixels from its top left (required)
 * opts.moveBy(dx, dy)    move the content by screen pixels (required)
 * opts.fit()             show everything (required)
 * opts.zoomTo(target)    profile F: zoom to the thing under a click; return true if it was one (profile F is offered only with it)
 * opts.drag      'any' (default): a left drag moves; 'space': only Space + drag and a middle drag move (the left button draws)
 * opts.keys      false to leave every key to the app; opts.arrows false to leave the arrows to it
 * opts.ignore(ev)        true for an event the library must leave alone (a panel, a toolbar)
 * opts.onUser(ev)        called when the person moves or zooms
 * opts.picker    false for no picker; an element to put it in (default: the board's top right corner)
 * opts.dark      'auto' (default) follows the system; false keeps the light picker
 * Returns { choice, setProfile(id), setPinch(on), help(), fit(), destroy(), on(fn) }.
 */
function panZoom(board, opts) {
  if (!board || !opts || !opts.app) throw new Error('pan-zoom: a board and opts.app are needed');
  const doc = board.ownerDocument, win = doc.defaultView;
  addCss(doc);
  board.classList.add('pz-board');
  if (win.getComputedStyle(board).position === 'static' && opts.picker !== false && !(opts.picker instanceof win.Element)) board.style.position = 'relative';
  const offerF = typeof opts.zoomTo === 'function';
  let choice = loadChoice(opts.app);
  if (choice.profile === 'F' && !offerF) choice.profile = DEFAULTS.profile;
  const listeners = [];
  let ctrlHeld = false, zHeld = false, space = false, anim = 0;
  const off = [];
  const on = (t, type, fn, o) => { t.addEventListener(type, fn, o); off.push(() => t.removeEventListener(type, fn, o)); };
  const user = (ev) => { if (opts.onUser) opts.onUser(ev); };
  const ignored = (ev) => (opts.ignore && opts.ignore(ev)) || (ev.target && ev.target.closest && ev.target.closest('.pz-pick, .pz-mode'));
  const local = (ev) => { const r = board.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  const centre = () => [board.clientWidth / 2, board.clientHeight / 2];
  const stop = () => { if (anim) win.cancelAnimationFrame(anim); anim = 0; };
  // An eased zoom: the factor split over frames, so any app's zoomAt animates without knowing it.
  function zoomSoft(f, x, y) {
    stop(); const n = 10; let i = 0, done = 0;
    const step = () => {
      i++; const t = 1 - Math.pow(1 - i / n, 3), want = Math.log(f) * t;
      opts.zoomAt(Math.exp(want - done), x, y); done = want;
      anim = i < n ? win.requestAnimationFrame(step) : 0;
    };
    anim = win.requestAnimationFrame(step);
  }

  // ── wheel ──
  on(board, 'wheel', (ev) => {
    if (ignored(ev)) return;
    if (!ev.ctrlKey && scrollsItself(ev.target, board, ev.deltaX, ev.deltaY)) return;
    ev.preventDefault(); stop();
    const a = wheelAction(ev, { ...choice, ctrlHeld, zHeld, pageH: board.clientHeight });
    if (a.none) return;
    if (a.zoom) { const [x, y] = local(ev); opts.zoomAt(a.zoom, x, y); }
    else opts.moveBy(a.dx, a.dy);
    user(ev);
  }, { passive: false });

  // ── pointers: drag moves, two touches pinch ──
  const pts = new Map(); let press = null, dragged = false, pinch = null;
  on(board, 'pointerdown', (ev) => {
    if (ignored(ev)) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0 && ev.button !== 1) return;
    pts.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (pts.size === 2 && ev.pointerType === 'touch') {
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; press = null; dragged = true; return;
    }
    const moves = ev.button === 1 || space || opts.drag !== 'space';
    if (!moves) return;
    if (ev.button === 1) ev.preventDefault();
    stop(); dragged = false;
    press = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, slop: ev.pointerType === 'touch' ? 10 : 4, on: false };
  });
  on(win, 'pointermove', (ev) => {
    if (pts.has(ev.pointerId)) pts.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const r = board.getBoundingClientRect();
      opts.moveBy(m[0] - pinch.m[0], m[1] - pinch.m[1]);
      if (pinch.d > 0) opts.zoomAt(d / pinch.d, m[0] - r.left, m[1] - r.top);
      pinch = { d, m }; user(ev); return;
    }
    if (!press || ev.pointerId !== press.id) return;
    const dx = ev.clientX - press.x, dy = ev.clientY - press.y;
    if (!press.on) {
      if (dx * dx + dy * dy <= press.slop * press.slop) return;
      press.on = true; dragged = true; board.classList.add('pz-grab');
      try { board.setPointerCapture(press.id); } catch (e) { /* gone */ }
    }
    opts.moveBy(dx, dy); press.x = ev.clientX; press.y = ev.clientY; user(ev);
  });
  const lift = (ev) => {
    pts.delete(ev.pointerId); if (pts.size < 2) pinch = null;
    if (press && ev.pointerId === press.id) { press = null; board.classList.remove('pz-grab'); }
  };
  on(win, 'pointerup', lift); on(win, 'pointercancel', lift);
  // A click that ends a drag does nothing.
  on(board, 'click', (ev) => {
    if (dragged) { dragged = false; ev.stopPropagation(); ev.preventDefault(); return; }
    if (ignored(ev)) return;
    const [x, y] = local(ev);
    if (choice.profile === 'C' && zHeld) { ev.stopPropagation(); ev.preventDefault(); zoomSoft(ev.altKey ? 0.6 : 1.6, x, y); user(ev); return; }
    if (choice.profile === 'F' && offerF) {
      if (opts.zoomTo(ev.target)) { ev.stopPropagation(); ev.preventDefault(); user(ev); }
      else if (ev.target === board || !ev.target.closest('a, button, input, textarea, [role=button]')) { opts.fit(); user(ev); }
    }
  }, true);
  on(board, 'dblclick', (ev) => {
    if (choice.profile !== 'D' || ignored(ev)) return;
    ev.preventDefault(); const [x, y] = local(ev); zoomSoft(ev.altKey ? 0.6 : 1.6, x, y); user(ev);
  });

  // ── keys ──
  on(doc, 'keydown', (ev) => {
    if (ev.key === 'Control') ctrlHeld = true;
    if (typing(ev.target)) return;
    if (ev.code === 'Space' && opts.drag === 'space' && !ev.repeat) { space = true; board.classList.add('pz-grab'); }
    if ((ev.key === 'z' || ev.key === 'Z') && choice.profile === 'C' && !ev.metaKey && !ev.ctrlKey) { zHeld = true; board.classList.add('pz-zcur'); ev.preventDefault(); return; }
    if (opts.keys === false || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if ((ev.key === 'm' || ev.key === 'M') && choice.profile === 'E') { setMode(choice.mode === 'zoom' ? 'move' : 'zoom'); ev.preventDefault(); return; }
    const [cx, cy] = centre(); let done = true;
    if (ev.key === '+' || ev.key === '=') zoomSoft(1.25, cx, cy);
    else if (ev.key === '-' || ev.key === '_' || ev.key === '−') zoomSoft(0.8, cx, cy);
    else if (ev.key === '0') opts.fit();
    else if (ev.key === 'Escape' && choice.profile === 'F') opts.fit();
    else if (opts.arrows !== false && ev.key === 'ArrowLeft') opts.moveBy(90, 0);
    else if (opts.arrows !== false && ev.key === 'ArrowRight') opts.moveBy(-90, 0);
    else if (opts.arrows !== false && ev.key === 'ArrowUp') opts.moveBy(0, 90);
    else if (opts.arrows !== false && ev.key === 'ArrowDown') opts.moveBy(0, -90);
    else done = false;
    if (done) { ev.preventDefault(); user(ev); }
  });
  on(doc, 'keyup', (ev) => {
    if (ev.key === 'Control') ctrlHeld = false;
    if (ev.code === 'Space') { space = false; if (!press) board.classList.remove('pz-grab'); }
    if (ev.key === 'z' || ev.key === 'Z') { zHeld = false; board.classList.remove('pz-zcur'); }
  });
  on(win, 'blur', () => { ctrlHeld = zHeld = space = false; board.classList.remove('pz-zcur', 'pz-grab'); });

  // ── the picker and the Move / Zoom switch ──
  let pick = null, modeSw = null;
  const changed = () => { saveChoice(opts.app, choice); paint(); listeners.forEach((fn) => fn(api)); };
  function setMode(m) { choice.mode = m; changed(); }
  function paint() {
    if (modeSw) {
      modeSw.classList.toggle('on', choice.profile === 'E');
      modeSw.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.m === choice.mode));
    }
    if (!pick) return;
    pick.querySelector('.pz-btn span').textContent = profileById(choice.profile).name;
    pick.querySelectorAll('[data-p]').forEach((b) => {
      const sel = b.dataset.p === choice.profile;
      b.setAttribute('aria-checked', String(sel)); b.querySelector('.pz-check').textContent = sel ? '✓' : '';
    });
    const pb = pick.querySelector('[data-pinch]');
    pb.setAttribute('aria-checked', String(!!choice.pinch)); pb.querySelector('.pz-check').textContent = choice.pinch ? '✓' : '';
  }
  if (opts.picker !== false) {
    const host = opts.picker instanceof win.Element ? opts.picker : board;
    pick = doc.createElement('div'); pick.className = 'pz-pick' + (opts.dark === false ? '' : ' pz-dark-auto');
    if (host !== board) pick.style.position = 'relative', pick.style.right = pick.style.top = 'auto';
    const items = PROFILES.filter((p) => p.id !== 'F' || offerF).map((p) =>
      `<button type="button" class="pz-item" role="menuitemradio" data-p="${p.id}"><span class="pz-check"></span><span><b>${p.name}</b><small>${p.line}</small></span></button>`).join('');
    pick.innerHTML = `<button type="button" class="pz-btn" aria-haspopup="menu" aria-expanded="false" title="How the trackpad moves and zooms">${ICON}<span></span></button>`
      + `<div class="pz-menu" role="menu">${items}<div class="pz-sep"></div>`
      + `<button type="button" class="pz-item" role="menuitemcheckbox" data-pinch><span class="pz-check"></span><span><b>A pinch also zooms</b><small>Two fingers apart zoom in, together zoom out.</small></span></button></div>`;
    host.appendChild(pick);
    const btn = pick.querySelector('.pz-btn');
    const open = (v) => { pick.classList.toggle('open', v); btn.setAttribute('aria-expanded', String(v)); if (v) (pick.querySelector('[aria-checked=true]') || pick.querySelector('.pz-item')).focus(); };
    on(btn, 'click', (e) => { e.stopPropagation(); open(!pick.classList.contains('open')); });
    on(pick, 'click', (e) => {
      const it = e.target.closest('.pz-item'); if (!it) return; e.stopPropagation();
      if (it.dataset.p) { choice.profile = it.dataset.p; open(false); btn.focus(); }
      else choice.pinch = !choice.pinch;
      changed();
    });
    on(pick, 'keydown', (e) => {
      const list = [...pick.querySelectorAll('.pz-item')], i = list.indexOf(doc.activeElement);
      if (e.key === 'Escape') { e.stopPropagation(); open(false); btn.focus(); }
      else if (e.key === 'ArrowDown' && i >= 0) { e.preventDefault(); e.stopPropagation(); list[(i + 1) % list.length].focus(); }
      else if (e.key === 'ArrowUp' && i >= 0) { e.preventDefault(); e.stopPropagation(); list[(i - 1 + list.length) % list.length].focus(); }
    });
    on(doc, 'pointerdown', (e) => { if (!pick.contains(e.target)) open(false); });
  }
  modeSw = doc.createElement('div'); modeSw.className = 'pz-mode pz-dark-auto';
  modeSw.innerHTML = '<button type="button" data-m="move">Move</button><button type="button" data-m="zoom">Zoom</button>';
  board.appendChild(modeSw);
  on(modeSw, 'click', (e) => { const b = e.target.closest('button'); if (b) { e.stopPropagation(); setMode(b.dataset.m); } });
  paint();

  const api = {
    get choice() { return { ...choice }; },
    setProfile(id) { if (PROFILES.some((p) => p.id === id) && (id !== 'F' || offerF)) { choice.profile = id; changed(); } },
    setPinch(v) { choice.pinch = !!v; changed(); },
    help() { return profileById(choice.profile).help; },
    zoomIn() { const [x, y] = centre(); zoomSoft(1.25, x, y); },
    zoomOut() { const [x, y] = centre(); zoomSoft(0.8, x, y); },
    on(fn) { listeners.push(fn); return () => listeners.splice(listeners.indexOf(fn), 1); },
    destroy() { stop(); off.forEach((f) => f()); if (pick) pick.remove(); modeSw.remove(); board.classList.remove('pz-board', 'pz-grab', 'pz-zcur'); },
  };
  return api;
}


window.PanZoom = { VERSION, PROFILES, DEFAULTS, wheelAction, profileById, loadChoice, saveChoice, panZoom };
})();
