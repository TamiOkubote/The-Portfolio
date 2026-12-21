// Hand control: reads the camera with MediaPipe's Hand Landmarker, draws the hands as a
// wireframe hologram over the page and turns gestures into clicks, scrolling, zoom and selection.
import { HandLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import { readPose, createPinch, createStance, createSmoother } from './gestures.js';
import { drawHand } from './holo.js';
import { createKeyboard } from './keyboard.js';
import { createKeystrokes, nearestKey, TIPS } from './keystrokes.js';
import { LEGEND, openTutorial } from './tutorial.js';

const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const TINT = { pinch: '#eaf7ff', closed: '#8fb4ff', point: '#eaf7ff', down: '#57d0ff', up: '#57d0ff', null: '#57d0ff' };
const NAME = { pinch: 'Pinch', closed: 'Closed hand', point: 'Pointing up', down: 'Fingers down', up: 'Open hand', null: 'Tracking' };
const CLICKABLE = 'a[href], button, [role="button"], input, select, textarea, summary, label';
const REACH = 1.3;        // the middle of the camera frame covers the whole window
const DRAG_START = 22;    // px a pinch may drift before it becomes a drag
const TAP_DRIFT = 70;     // px the ring may wander while a held pinch loads its click
const HOLD = 900;         // ms a pinch is held before it clicks
const FLICK = 450;        // ms a hand may take to turn over in a swipe
const POINT_REPEAT = 550; // ms between scrolls while it keeps pointing
// the hologram is drawn smaller than the hand appears to the camera: [scale, longest palm in px]
const SIZES = { small: [0.55, 78], medium: [0.75, 108], large: [1, 150] };
const SIZE_KEY = 'tami-hand-size';
const HOLO_KEY = 'tami-cam-hands', MIN_KEY = 'tami-hud-min';
const PUSH = 1.3;         // how much both hands must grow on screen to count as a push

// [name, how to do it, what happens on screen]

// A subtitle at the bottom of the screen: the gesture, then what it did.
function caption(gesture, text) {
  let el = document.getElementById('hands-caption');
  if (!el) { el = document.createElement('div'); el.id = 'hands-caption'; el.setAttribute('role', 'status'); el.append(document.createElement('b'), document.createElement('span')); document.body.appendChild(el); }
  el.firstChild.textContent = gesture; el.lastChild.textContent = text;
  el.classList.toggle('is-plain', !gesture); el.classList.add('is-on');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('is-on'), 2600);
}

// The element at a point, looking inside the same-origin CV frame.
function deepAt(x, y) {
  let el = document.elementFromPoint(x, y);
  if (el && el.tagName === 'IFRAME') {
    try {
      const r = el.getBoundingClientRect(), inner = el.contentDocument.elementFromPoint(x - r.left, y - r.top);
      if (inner) el = inner;
    } catch { /* cross-origin frame: treat it as one element */ }
  }
  // open shadow roots, e.g. the CV animation's own toolbar
  while (el && el.shadowRoot) {
    const r = el.ownerDocument.defaultView.frameElement, off = r ? r.getBoundingClientRect() : { left: 0, top: 0 };
    const inner = el.shadowRoot.elementFromPoint(x - off.left, y - off.top);
    if (!inner || inner === el) break;
    el = inner;
  }
  return el;
}
function clickableAt(x, y) {
  for (const [dx, dy] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14], [10, 10], [-10, 10], [10, -10], [-10, -10]]) {
    const el = deepAt(x + dx, y + dy), hit = el && el.closest(CLICKABLE);
    if (hit) return hit;
  }
  return null;
}
function caretAt(x, y) {
  let doc = document;
  const top = document.elementFromPoint(x, y);
  if (top && top.tagName === 'IFRAME') {
    try { if (top.contentDocument) { const r = top.getBoundingClientRect(); doc = top.contentDocument; x -= r.left; y -= r.top; } } catch { /* cross-origin */ }
  }
  let node, offset;
  if (doc.caretPositionFromPoint) { const c = doc.caretPositionFromPoint(x, y); if (c) { node = c.offsetNode; offset = c.offset; } }
  else if (doc.caretRangeFromPoint) { const r = doc.caretRangeFromPoint(x, y); if (r) { node = r.startContainer; offset = r.startOffset; } }
  if (!node || node.nodeType !== Node.TEXT_NODE) return null;
  const box = node.parentElement.getBoundingClientRect();
  if (x < box.left - 8 || x > box.right + 8 || y < box.top - 8 || y > box.bottom + 8) return null;
  return { node, offset };
}
// What a swipe should scroll: the nearest scrollable box under the hand, else the page.
function scrollerAt(x, y) {
  let el = deepAt(x, y);
  const view = el && el.ownerDocument.defaultView;
  for (; el && el !== el.ownerDocument.documentElement && el !== el.ownerDocument.body; el = el.parentElement) {
    if (/(auto|scroll)/.test(view.getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 4) return el;
  }
  if (view && view !== window && view.document.documentElement.scrollHeight > view.innerHeight + 4) return view;
  return window;
}
function scrollStep(target, dy) {
  const top = () => (target === window || target.document ? target.scrollY : target.scrollTop);
  const before = top();
  target.scrollBy({ top: dy, behavior: 'instant' });
  if (target !== window && top() === before) window.scrollBy({ top: dy, behavior: 'instant' });
}

export async function createHands({ web, onStop, debug = false }) {
  const overlay = document.createElement('canvas');
  overlay.id = 'hands-overlay';
  const ctx = overlay.getContext('2d');
  const hud = document.createElement('aside');
  hud.id = 'hands-hud';
  hud.innerHTML = `
    <div class="hh-cam"><video muted playsinline></video><canvas aria-hidden="true"></canvas><button type="button" class="hh-holo">Hologram</button></div>
    <div class="hh-main">
      <div class="hh-top"><p class="hh-status">Starting…</p><button type="button" class="hh-min">Minimise</button></div>
      <p class="hh-note">Video stays on this device.</p>
      <div class="hh-row"><button type="button" class="hh-help" aria-expanded="true">Gestures</button><button type="button" class="hh-tour">Tutorial</button><button type="button" class="hh-off">Turn off</button></div>
      <div class="hh-row hh-size" role="group" aria-label="Hand size"><span>Hand size</span>${Object.keys(SIZES).map((s) => `<button type="button" data-size="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div>
    </div>
    <dl class="hh-legend">${LEGEND.map(([k, how, see]) => `<div><dt>${k}</dt><dd>${how} <em>${see}</em></dd></div>`).join('')}</dl>
    <button type="button" class="hh-restore" aria-label="Show the hand control panel">Hand control</button>`;
  document.body.append(overlay, hud);
  const cam = hud.querySelector('.hh-cam canvas'), camCtx = cam.getContext('2d');
  const video = hud.querySelector('video'), statusEl = hud.querySelector('.hh-status'), help = hud.querySelector('.hh-help');
  const setStatus = (t) => { if (statusEl.textContent !== t) statusEl.textContent = t; };
  help.addEventListener('click', () => help.setAttribute('aria-expanded', String(hud.classList.toggle('is-compact') === false)));
  hud.querySelector('.hh-tour').addEventListener('click', () => openTutorial());
  let size = 'medium';
  try { const s = localStorage.getItem(SIZE_KEY); if (s in SIZES) size = s; } catch { /* storage blocked: medium */ }
  const sizeBtns = [...hud.querySelectorAll('[data-size]')];
  const setSize = (s) => { size = s; sizeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.size === s))); };
  setSize(size);
  sizeBtns.forEach((b) => b.addEventListener('click', () => { setSize(b.dataset.size); try { localStorage.setItem(SIZE_KEY, size); } catch { /* lasts for this visit only */ } }));
  // two choices kept between visits: the hologram over the camera picture, and the panel shrunk to one button
  const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* lasts for this visit only */ } };
  const kept = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const holoBtn = hud.querySelector('.hh-holo'), minBtn = hud.querySelector('.hh-min'), restore = hud.querySelector('.hh-restore');
  let holo = kept(HOLO_KEY) !== 'off';
  const setHolo = (on) => { holo = on; holoBtn.setAttribute('aria-pressed', String(on)); };
  setHolo(holo);
  holoBtn.addEventListener('click', () => { setHolo(!holo); keep(HOLO_KEY, holo ? 'on' : 'off'); });
  const setMin = (on, focus) => { hud.classList.toggle('is-min', on); keep(MIN_KEY, on ? 'on' : 'off'); if (focus) (on ? restore : minBtn).focus(); };
  if (kept(MIN_KEY) === 'on') hud.classList.add('is-min');
  minBtn.addEventListener('click', () => setMin(true, true));
  restore.addEventListener('click', () => setMin(false, true));
  const quit = () => { cleanup(); onStop(); };
  hud.querySelector('.hh-off').addEventListener('click', quit);
  const onKey = (e) => { if (e.key === 'Escape') quit(); };
  addEventListener('keydown', onKey);
  // keys typed while a same-origin frame (the CV) has focus never reach this window
  const frames = [...document.querySelectorAll('iframe')];
  const watchFrame = (e) => { try { (e.target || e).contentWindow.addEventListener('keydown', onKey, true); } catch { /* cross-origin */ } };
  frames.forEach((f) => { watchFrame(f); f.addEventListener('load', watchFrame); });

  let W = 0, H = 0;
  function resize() {
    const dpr = Math.min(devicePixelRatio, 2);
    W = innerWidth; H = innerHeight;
    overlay.width = W * dpr; overlay.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  addEventListener('resize', resize); resize();

  let stream = null, landmarker = null, alive = true, raf = 0;
  const keyboard = createKeyboard();
  let vw = 640, vh = 480;
  function cleanup() {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize); removeEventListener('keydown', onKey);
    frames.forEach((f) => { f.removeEventListener('load', watchFrame); try { f.contentWindow.removeEventListener('keydown', onKey, true); } catch { /* cross-origin */ } });
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (landmarker) landmarker.close();
    keyboard.destroy();
    setHover(null);
    overlay.remove(); hud.remove();
    if (debug) delete window.__hands;
  }

  // ---- hover
  let hovered = null;
  function setHover(el) {
    if (el === hovered) return;
    if (hovered) { hovered.classList.remove('hand-hover'); hovered.dispatchEvent(new PointerEvent('pointerleave')); }
    hovered = el;
    if (el) { el.classList.add('hand-hover'); el.dispatchEvent(new PointerEvent('pointerenter')); }
  }
  const overWeb = (x, y) => { const w = web(); return w && document.elementFromPoint(x, y) === w.canvas ? w : null; };

  function tap(x, y) {
    const el = clickableAt(x, y);
    if (!keyboard.panel.contains(el) && el !== document.activeElement) keyboard.dismiss();
    if (el) {
      const label = 'Click: ' + (el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) || el.getAttribute('aria-label') || el.tagName.toLowerCase());
      el.click();
      if (el.matches('input, select, textarea')) el.focus({ preventScroll: true }); // a scripted click does not focus a field
      return label;
    }
    getSelection().removeAllRanges();
    frames.forEach((f) => { try { f.contentDocument.getSelection().removeAllRanges(); } catch { /* cross-origin */ } });
    const w = overWeb(x, y);
    if (w) { const title = w.tapAt(x, y); return title ? 'Open: ' + title : 'Click'; }
    return 'Click';
  }
  // the web, when enough of it is on screen to be what a zoom is aimed at
  function webInView() {
    const w = web();
    if (!w) return null;
    const r = w.canvas.getBoundingClientRect();
    return r.bottom > H * 0.3 && r.top < H * 0.7 ? w : null;
  }
  function pushOut() {
    const w = webInView();
    if (!w) return caption('Push out', 'Zoom out works on the web: open the Web page first');
    caption('Push out', w.zoomOut() === 'all' ? 'Back out to the whole web' : 'Zoom out');
  }
  function grabIn(x, y) {
    const w = webInView();
    if (!w) return caption('Grab in', 'Zoom in works on the web: open the Web page first');
    const title = w.zoomInAt(x, y);
    caption('Grab in', title ? 'Zoom in on ' + title : 'Zoom in');
  }
  const glide = { target: null, v: 0, t: 0 };
  function swipe(h, dir) {
    const far = innerHeight * 0.65 / 152; // the speed whose glide covers about two thirds of the window
    if (glide.v * dir < 0) glide.v = 0;
    glide.target = scrollerAt(h.cx, h.cy); glide.t = performance.now();
    glide.v = Math.max(-2 * far, Math.min(2 * far, glide.v + dir * far));
    dispatchEvent(new Event('hands:scroll'));
    caption(dir < 0 ? 'Point up' : 'Swipe down', dir < 0 ? 'Scroll up' : 'Scroll down');
  }

  // ---- per-hand state
  const hands = new Map();
  function handFor(key) {
    let h = hands.get(key);
    if (!h) {
      h = { key, isPinch: createPinch(), stanceOf: createStance(), sx: createSmoother(), sy: createSmoother(), px: createSmoother(), py: createSmoother(), gesture: null, stance: null, since: 0, left: {}, pinch: null, grabbed: false, flash: 0, sizes: [], size: 0, pts: [], x: 0, y: 0, cx: 0, cy: 0, seen: 0, born: performance.now() };
      hands.set(key, h);
    }
    return h;
  }
  let pushReady = true, pushAt = 0;

  // A pinch held in about the same place loads a circle round the ring; when the circle closes, it clicks.
  // Letting go, wandering off or starting a drag before then cancels it.
  function startPinch(h, now) {
    glide.v = 0;
    h.pinch = { held: 0, at: now, x0: h.x, y0: h.y, lx: h.x, ly: h.y, moved: false, mode: null, anchor: null, fired: false, off: false, key: keyAt(h) };
  }
  const keyAt = (h) => keyboard.panel.isConnected ? clickableAt(h.x, h.y)?.closest('#hand-keyboard button') ?? null : null;
  const loading = (h, now) => { const p = h.pinch; return !p || p.fired || p.off ? 0 : Math.min(p.held / HOLD, 1); };

  // Hit-test the displayed fingertips, not the larger hand in the camera preview.
  function projectHand(h) {
    const raw = h.pts, ax = (raw[4].x + raw[8].x) / 2, ay = (raw[4].y + raw[8].y) / 2;
    const k = Math.min(SIZES[size][0], SIZES[size][1] / (Math.hypot(raw[0].x - raw[9].x, raw[0].y - raw[9].y) || 1));
    return raw.map((q) => ({ x: h.x + (q.x - ax) * k, y: h.y + (q.y - ay) * k }));
  }
  function typeWithHands(live, now, scale) {
    const keys = keyboard.panel.isConnected && live.length
      ? [...keyboard.panel.querySelectorAll('button')].map((key) => ({ key, box: key.getBoundingClientRect() })) : [];
    for (const h of live) {
      h.display = projectHand(h);
      h.tips = null;
      if (!keys.length || h.pinch || h.gesture === 'pinch' || h.gap < 0.35) {
        h.strokes?.reset();
        continue;
      }
      h.strokes ??= createKeystrokes();
      const hits = TIPS.map((tip) => nearestKey(h.display[tip], keys));
      if (hits.some(Boolean)) h.tips = hits;
      const key = h.strokes.read(h.pts, h.size * scale, hits, now);
      if (!key) continue;
      const name = key.textContent;
      key.click();
      key.animate([{ backgroundColor: '#5fe3ff', color: '#06121a' }, {}], { duration: 240 });
      caption('Key tap', name);
    }
  }

  // One tracking result: { landmarks, worldLandmarks, handedness } as MediaPipe returns it.
  function process(res, now) {
    const scale = Math.max(W / vw, H / vh) * REACH;
    const seenKeys = new Set();
    (res.landmarks || []).forEach((lm, i) => {
      let key = (res.handedness && res.handedness[i] && res.handedness[i][0] && res.handedness[i][0].categoryName) || 'Hand';
      if (seenKeys.has(key)) key += i;
      seenKeys.add(key);
      const h = handFor(key);
      if (!h.seen) h.born = now;
      if (h.pinch && h.missed && now - h.seen > 120) h.pinch.off = true; // tracking dropped out: not a click
      h.missed = false;
      h.seen = now;
      h.raw = lm;
      // MediaPipe depth is in image widths, not pixels.
      h.pts = lm.map((q) => ({ x: W / 2 + (0.5 - q.x) * vw * scale, y: H / 2 + (q.y - 0.5) * vh * scale, z: (q.z || 0) * vw * scale }));
      const pose = readPose(res.worldLandmarks[i], lm.map((q) => ({ x: q.x * vw, y: q.y * vh })));
      const was = { t: now, x: h.x, y: h.y }; // the ring as last drawn in the stance being left
      h.x = h.sx((h.pts[4].x + h.pts[8].x) / 2, now); h.y = h.sy((h.pts[4].y + h.pts[8].y) / 2, now);
      h.cx = h.px((h.pts[0].x + h.pts[9].x) / 2, now); h.cy = h.py((h.pts[0].y + h.pts[9].y) / 2, now);
      h.size = pose ? pose.size : 0;
      h.gap = pose?.gap ?? 0;
      const pinching = h.isPinch(pose, now), stance = h.stanceOf(pose, now);
      if (stance !== h.stance) { h.left[h.stance] = was; h.stance = stance; h.since = now; h.grabbed = false; h.pointed = -Infinity; }
      h.gesture = pinching ? 'pinch' : stance;
    });
    for (const h of hands.values()) {
      if (h.seen !== now) { h.missed = true; h.strokes?.reset(); }
      if (now - h.seen > 300) hands.delete(h.key);
    }
    const live = [...hands.values()].filter((h) => h.seen === now);
    typeWithHands(live, now, scale);

    // pinch and hold: click. Pinch and drag: select text or turn the web
    for (const h of live) {
      const p = h.pinch;
      if (h.gesture === 'pinch' && !p) startPinch(h, now);
      else if (h.gesture !== 'pinch' && p) h.pinch = null;
      else if (p) {
        p.held += Math.min(now - p.at, 250); p.at = now; // a slow camera counts in full, a stalled one does not
        if (!p.moved && Math.hypot(h.x - p.x0, h.y - p.y0) > DRAG_START) {
          p.moved = true;
          if (clickableAt(p.x0, p.y0)) p.mode = 'none';
          else if (overWeb(p.x0, p.y0)) p.mode = 'orbit';
          else { p.anchor = caretAt(p.x0, p.y0); p.mode = p.anchor ? 'select' : 'none'; }
        }
        if (p.mode === 'orbit') { const w = web(); if (w) w.orbit(h.x - p.lx, h.y - p.ly); }
        if (p.mode === 'select') {
          const c = caretAt(h.x, h.y);
          if (c && c.node.ownerDocument === p.anchor.node.ownerDocument) c.node.ownerDocument.getSelection().setBaseAndExtent(p.anchor.node, p.anchor.offset, c.node, c.offset);
        }
        p.lx = h.x; p.ly = h.y;
        // A neighbouring key can be much closer than the usual drift allowance.
        if (!p.off && !p.fired && p.key !== keyAt(h)) p.off = true;
        if (p.mode === 'orbit' || p.mode === 'select' || Math.hypot(h.x - p.x0, h.y - p.y0) > TAP_DRIFT) p.off = true;
        if (loading(h, now) === 1) { p.fired = true; h.flash = now; caption('Pinch and hold', tap(h.x, h.y)); }
      }
    }

    // push out: both open hands grow on screen together as they near the camera
    for (const h of live) {
      h.sizes.push({ t: now, v: h.stance === 'up' ? h.size : 0 });
      while (h.sizes.length && now - h.sizes[0].t > 700) h.sizes.shift();
    }
    const grown = (h) => { let low = Infinity; for (const s of h.sizes) { if (!s.v) low = Infinity; else low = Math.min(low, s.v); } return low < Infinity ? h.size / low : 0; };
    const pushing = live.length === 2 && live.every((h) => h.stance === 'up' && !h.tips);
    if (pushing && pushReady && live.every((h) => grown(h) >= PUSH)) { pushReady = false; pushAt = now; pushOut(); }
    else if (!pushReady && now - pushAt > 500 && (!pushing || live.every((h) => grown(h) < 1.12))) pushReady = true;

    // point up, swipe down and grab in are one-hand gestures: a second hand that has settled in switches them off
    for (const h of live) {
      if (h.tips) continue;
      if (live.some((o) => o !== h && now - o.born > 250)) continue;
      const held = now - h.since;
      const from = (stance) => { const l = h.left[stance]; return l && now - held - l.t <= FLICK ? l : null; };
      if (held === 0 && h.stance === 'down' && from('up')) swipe(h, 1);
      // point up: one scroll for each point, and more while it is held
      if (h.stance === 'point' && !h.pinch && now - h.pointed >= POINT_REPEAT) { h.pointed = now; swipe(h, -1); }
      if (h.stance === 'closed' && !h.grabbed && held >= 150 && !h.pinch) {
        const l = from('up');
        h.grabbed = true;
        if (l) grabIn(l.x, l.y);
      }
    }

    // hover follows the first hand that is pointing
    const pointer = live.find((h) => h.stance !== 'down' && h.stance !== 'closed');
    setHover(pointer && !pointer.tips ? clickableAt(pointer.x, pointer.y) : null);
    if (pointer) { const w = overWeb(pointer.x, pointer.y); if (w) w.hoverAt(pointer.x, pointer.y); }

    setStatus(live.length ? live.map((h) => NAME[h.gesture]).join(' · ') : 'Show a hand to the camera');
    draw(live, now);
  }

  // the same hologram, laid over the real hands in the camera preview (mirrored and cropped like the video)
  function drawCam(live) {
    const cw = cam.clientWidth, ch = cam.clientHeight;
    if (!cw || !ch) return; // the preview is hidden on phones
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (cam.width !== Math.round(cw * dpr) || cam.height !== Math.round(ch * dpr)) { cam.width = Math.round(cw * dpr); cam.height = Math.round(ch * dpr); }
    camCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    camCtx.clearRect(0, 0, cw, ch);
    if (!holo) return;
    const s = Math.max(cw / vw, ch / vh);
    for (const h of live) drawHand(camCtx, h.raw.map((q) => ({ x: cw / 2 + (0.5 - q.x) * vw * s, y: ch / 2 + (q.y - 0.5) * vh * s })), TINT[h.gesture]);
  }

  function draw(live, now) {
    drawCam(live);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const h of live) {
      const p = h.display, tint = TINT[h.gesture];
      drawHand(ctx, p, tint);
      ctx.save();
      ctx.globalAlpha = 0.8; ctx.fillStyle = tint;
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`${h.key.toUpperCase()} · ${NAME[h.gesture].toUpperCase()}`, p[0].x + 14, p[0].y + 22);
      ctx.restore();
    }
    // the hands pass in front of the panel, thinned there so its text can still be read through them
    ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,.5)';
    for (const panel of [hud, keyboard.panel]) {
      if (!panel.isConnected) continue;
      const box = panel.getBoundingClientRect();
      ctx.fillRect(box.left, box.top, box.width, box.height);
    }
    ctx.restore();
    for (const h of live) {
      h.tips?.forEach((hit, i) => {
        if (!hit) return;
        const p = h.display[TIPS[i]];
        ctx.save(); ctx.fillStyle = '#f6ff9e'; ctx.strokeStyle = '#06070c'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); ctx.restore();
      });
      if (h.stance === 'down' || h.stance === 'closed') continue;
      // the ring marks the spot a pinch acts on; while a pinch is held a circle loads round it, and closes on the click
      const load = loading(h, now), flash = Math.max(0, 1 - (now - h.flash) / 350);
      ctx.save();
      ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.shadowColor = '#1e7bff'; ctx.shadowBlur = 12; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.pinch ? 8 : 12, 0, 7); ctx.stroke();
      if (h.pinch) { ctx.beginPath(); ctx.arc(h.x, h.y, 4, 0, 7); ctx.fill(); }
      if (load) {
        ctx.lineWidth = 4;
        ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(h.x, h.y, 20, 0, 7); ctx.stroke();
        ctx.globalAlpha = 1; ctx.strokeStyle = '#5fe3ff'; ctx.beginPath(); ctx.arc(h.x, h.y, 20, -Math.PI / 2, -Math.PI / 2 + load * Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      }
      if (flash) { ctx.globalAlpha = flash; ctx.beginPath(); ctx.arc(h.x, h.y, 12 + 30 * (1 - flash), 0, 7); ctx.stroke(); }
      ctx.restore();
    }
  }

  // ---- a swipe scrolls with inertia
  function tick(t) {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    if (!glide.v) return;
    // a frame's timestamp can be earlier than the swipe that landed during it
    const dt = Math.max(0, Math.min(t - glide.t, 50)); glide.t = Math.max(t, glide.t);
    scrollStep(glide.target, glide.v * dt);
    glide.v *= Math.pow(0.9, dt / 16);
    if (Math.abs(glide.v) < 0.03) glide.v = 0;
  }
  raf = requestAnimationFrame(tick);

  const api = { stop: cleanup };
  if (debug) {
    // ?handsdebug: no camera; frames are fed in by hand (used by automated checks)
    hud.classList.add('is-debug');
    setStatus('Debug feed');
    window.__hands = { feed: (res, t = performance.now()) => process(res, t) };
    return api;
  }

  try {
    setStatus('Waiting for camera permission…');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser cannot open the camera here');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    if (!alive) throw new Error('cancelled');
    video.srcObject = stream;
    await video.play();
    vw = video.videoWidth || vw; vh = video.videoHeight || vh;
    setStatus('Loading the hand model…');
    const fileset = { wasmLoaderPath, wasmBinaryPath };
    const options = (delegate) => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 2 });
    try { landmarker = await HandLandmarker.createFromOptions(fileset, options('GPU')); }
    catch { landmarker = await HandLandmarker.createFromOptions(fileset, options('CPU')); }
    if (!alive) throw new Error('cancelled');
  } catch (err) {
    if (!alive) { if (stream) stream.getTracks().forEach((t) => t.stop()); if (landmarker) landmarker.close(); throw err; }
    cleanup();
    caption('', err && err.name === 'NotAllowedError' ? 'Camera access was blocked, so hand control is off' : 'Hand control could not start: ' + (err && err.message ? err.message : err));
    throw err;
  }

  setStatus('Show a hand to the camera');
  let lastTime = -1;
  const onFrame = () => {
    if (!alive) return;
    if (video.readyState >= 2 && video.currentTime !== lastTime) {
      lastTime = video.currentTime;
      process(landmarker.detectForVideo(video, performance.now()), performance.now());
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame); else requestAnimationFrame(onFrame);
  };
  onFrame();
  return api;
}
