// Hand control: reads the camera with MediaPipe's Hand Landmarker, draws the hands as a
// wireframe hologram over the page and turns gestures into clicks, scrolling, zoom and selection.
import { HandLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import { readPose, createPinch, createStance, createSmoother } from './gestures.js';

const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
// finger chains from the palm outwards, and how thick each is at its base (in palm lengths)
const CHAINS = [[[1, 2, 3, 4], 0.2], [[5, 6, 7, 8], 0.155], [[9, 10, 11, 12], 0.16], [[13, 14, 15, 16], 0.15], [[17, 18, 19, 20], 0.13]];
const TINT = { pinch: '#eaf7ff', closed: '#8fb4ff', down: '#57d0ff', up: '#57d0ff', null: '#57d0ff' };
const NAME = { pinch: 'Pinch', closed: 'Closed hand', down: 'Fingers down', up: 'Open hand', null: 'Tracking' };
const CLICKABLE = 'a[href], button, [role="button"], input, select, textarea, summary, label';
const REACH = 1.3;        // the middle of the camera frame covers the whole window
const DRAG_START = 22;    // px a pinch may drift before it becomes a drag
const TAP_DRIFT = 70;     // px the ring may move during one quick pinch of a click
const DOUBLE = 800;       // ms allowed between the two pinches of a click
const FLICK = 450;        // ms a hand may take to turn over in a swipe
const SWIPE_RESET = 1100; // ms in which the hand may return to where a swipe started
const PUSH = 1.3;         // how much both hands must grow on screen to count as a push

// [name, how to do it, what happens on screen]
const LEGEND = [
  ['Pinch twice', 'Tap thumb and index finger together twice.', 'Clicks what the ring is on. The ring fills after the first pinch and flashes on the click.'],
  ['Push out', 'Hold both open palms near your chest, then push them towards the camera.', 'The web zooms out. If a light is open, it closes and the whole web comes back.'],
  ['Grab in', 'Hold an open hand out, then curl it closed and pull it back, like "come here".', 'The web zooms in on the light nearest the ring.'],
  ['Swipe up', 'Point your fingers down, then flick them up.', 'The page scrolls up.'],
  ['Swipe down', 'Point your fingers up, then flick them down.', 'The page scrolls down.'],
  ['Also', 'Pinch, hold and drag.', 'Selects text, or turns the web.'],
];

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
    <video muted playsinline></video>
    <div class="hh-main">
      <p class="hh-status">Starting…</p>
      <p class="hh-note">Video stays on this device.</p>
      <div class="hh-row"><button type="button" class="hh-help" aria-expanded="true">Gestures</button><button type="button" class="hh-off">Turn off</button></div>
    </div>
    <dl class="hh-legend">${LEGEND.map(([k, how, see]) => `<div><dt>${k}</dt><dd>${how} <em>${see}</em></dd></div>`).join('')}</dl>`;
  document.body.append(overlay, hud);
  const video = hud.querySelector('video'), statusEl = hud.querySelector('.hh-status'), help = hud.querySelector('.hh-help');
  const setStatus = (t) => { if (statusEl.textContent !== t) statusEl.textContent = t; };
  help.addEventListener('click', () => help.setAttribute('aria-expanded', String(hud.classList.toggle('is-compact') === false)));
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
  let vw = 640, vh = 480;
  function cleanup() {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize); removeEventListener('keydown', onKey);
    frames.forEach((f) => { f.removeEventListener('load', watchFrame); try { f.contentWindow.removeEventListener('keydown', onKey, true); } catch { /* cross-origin */ } });
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (landmarker) landmarker.close();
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
    if (el) {
      const label = 'Click: ' + (el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) || el.getAttribute('aria-label') || el.tagName.toLowerCase());
      el.click();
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
    if (!w) return caption('Push out', 'Zoom out works on the web: scroll to it first');
    caption('Push out', w.zoomOut() === 'all' ? 'Back out to the whole web' : 'Zoom out');
  }
  function grabIn(x, y) {
    const w = webInView();
    if (!w) return caption('Grab in', 'Zoom in works on the web: scroll to it first');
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
    caption(dir < 0 ? 'Swipe up' : 'Swipe down', dir < 0 ? 'Scroll up' : 'Scroll down');
  }

  // ---- per-hand state
  const hands = new Map();
  function handFor(key) {
    let h = hands.get(key);
    if (!h) {
      h = { key, isPinch: createPinch(), stanceOf: createStance(), sx: createSmoother(), sy: createSmoother(), px: createSmoother(), py: createSmoother(), gesture: null, stance: null, since: 0, left: {}, pinch: null, taps: null, grabbed: false, flash: 0, sizes: [], size: 0, pts: [], x: 0, y: 0, cx: 0, cy: 0, seen: 0, born: performance.now() };
      hands.set(key, h);
    }
    return h;
  }
  let lastSwipe = { dir: 0, t: 0 }, pushReady = true, pushAt = 0;

  // A pinch that was not a drag counts towards a click: the second one, soon after the first
  // and in about the same place, clicks. Any more in the same run are ignored.
  function startPinch(h, now) {
    glide.v = 0;
    h.pinch = { t0: now, x0: h.x, y0: h.y, lx: h.x, ly: h.y, moved: false, mode: null, anchor: null };
    const t = h.taps;
    if (!t || !t.n || now - t.t > DOUBLE || Math.hypot(h.x - t.x, h.y - t.y) > TAP_DRIFT * 2) { h.taps = { n: 0, x: h.x, y: h.y, t: now }; return; }
    if (t.n === 1) { caption('Pinch twice', tap(h.x, h.y)); h.flash = now; }
    if (t.n >= 1) { h.pinch.moved = true; h.pinch.mode = 'none'; t.n = 2; t.t = now; }
  }
  function endPinch(h, now, cancelled) {
    const p = h.pinch, t = h.taps; h.pinch = null;
    if (!p || !t) return;
    if (t.n >= 2) t.t = now;
    else if (!cancelled && !p.lost && now - p.t0 < 600) { t.n = 1; t.t = now; }
    else h.taps = null;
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
      if (h.pinch && h.missed && now - h.seen > 120) h.pinch.lost = true; // tracking dropped out: not a click
      h.missed = false;
      h.seen = now;
      h.pts = lm.map((q) => ({ x: W / 2 + (0.5 - q.x) * vw * scale, y: H / 2 + (q.y - 0.5) * vh * scale, z: q.z || 0 }));
      const pose = readPose(res.worldLandmarks[i], lm.map((q) => ({ x: q.x * vw, y: q.y * vh })));
      const was = { t: now, x: h.x, y: h.y }; // the ring as last drawn in the stance being left
      h.x = h.sx((h.pts[4].x + h.pts[8].x) / 2, now); h.y = h.sy((h.pts[4].y + h.pts[8].y) / 2, now);
      h.cx = h.px((h.pts[0].x + h.pts[9].x) / 2, now); h.cy = h.py((h.pts[0].y + h.pts[9].y) / 2, now);
      h.size = pose ? pose.size : 0;
      const pinching = h.isPinch(pose, now), stance = h.stanceOf(pose, now);
      if (stance !== h.stance) { h.left[h.stance] = was; h.stance = stance; h.since = now; h.grabbed = false; }
      h.gesture = pinching ? 'pinch' : stance;
    });
    for (const h of hands.values()) {
      if (h.seen !== now) h.missed = true;
      if (now - h.seen > 300) { endPinch(h, now, true); hands.delete(h.key); }
    }
    const live = [...hands.values()].filter((h) => h.seen === now);

    // pinch twice: click. Pinch, hold and drag: select text or turn the web
    for (const h of live) {
      const p = h.pinch;
      if (h.gesture === 'pinch' && !p) startPinch(h, now);
      else if (h.gesture !== 'pinch' && p) endPinch(h, now, Math.hypot(h.x - p.x0, h.y - p.y0) > TAP_DRIFT);
      else if (p) {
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
      }
    }

    // push out: both open hands grow on screen together as they near the camera
    for (const h of live) {
      h.sizes.push({ t: now, v: h.stance === 'up' ? h.size : 0 });
      while (h.sizes.length && now - h.sizes[0].t > 700) h.sizes.shift();
    }
    const grown = (h) => { let low = Infinity; for (const s of h.sizes) { if (!s.v) low = Infinity; else low = Math.min(low, s.v); } return low < Infinity ? h.size / low : 0; };
    const pushing = live.length === 2 && live.every((h) => h.stance === 'up');
    if (pushing && pushReady && live.every((h) => grown(h) >= PUSH)) { pushReady = false; pushAt = now; pushOut(); }
    else if (!pushReady && now - pushAt > 500 && (!pushing || live.every((h) => grown(h) < 1.12))) pushReady = true;

    // swipe up, swipe down and grab in are one-hand gestures: a second hand that has settled in switches them off
    for (const h of live) {
      if (live.some((o) => o !== h && now - o.born > 250)) continue;
      const held = now - h.since;
      const from = (stance) => { const l = h.left[stance]; return l && now - held - l.t <= FLICK ? l : null; };
      if (held === 0 && (h.stance === 'up' || h.stance === 'down')) {
        const dir = h.stance === 'up' ? -1 : 1;
        if (from(dir < 0 ? 'down' : 'up')) {
          // right after a swipe, the opposite flick is the hand going back to where it started
          if (lastSwipe.dir === -dir && now - lastSwipe.t < SWIPE_RESET) lastSwipe = { dir: 0, t: 0 };
          else { lastSwipe = { dir, t: now }; swipe(h, dir); }
        }
      }
      if (h.stance === 'closed' && !h.grabbed && held >= 150 && !h.pinch) {
        const l = from('up');
        h.grabbed = true;
        if (l) grabIn(l.x, l.y);
      }
    }

    // hover follows the first hand that is pointing
    const pointer = live.find((h) => h.stance !== 'down' && h.stance !== 'closed');
    setHover(pointer ? clickableAt(pointer.x, pointer.y) : null);
    if (pointer) { const w = overWeb(pointer.x, pointer.y); if (w) w.hoverAt(pointer.x, pointer.y); }

    setStatus(live.length ? live.map((h) => NAME[h.gesture]).join(' · ') : 'Show a hand to the camera');
    draw(live, now);
  }

  // ---- the hologram: each hand as a glowing wireframe, built around the 21 tracked joints
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  function wire(p) {
    const s = Math.hypot(p[0].x - p[9].x, p[0].y - p[9].y) || 1; // palm length on screen
    const mesh = new Path2D(), skin = new Path2D();
    for (const [chain, thick] of CHAINS) {
      const left = [], right = [];
      chain.forEach((j, k) => {
        const a = p[chain[Math.max(k - 1, 0)]], b = p[chain[Math.min(k + 1, chain.length - 1)]];
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
        const r = s * thick * (1 - 0.1 * k);
        left.push({ x: p[j].x + nx * r, y: p[j].y + ny * r }); right.push({ x: p[j].x - nx * r, y: p[j].y - ny * r });
      });
      const last = chain.length - 1, tip = p[chain[last]], before = p[chain[last - 1]];
      const tl = Math.hypot(tip.x - before.x, tip.y - before.y) || 1, tr = s * thick * (1 - 0.1 * last);
      const cap = { x: tip.x + (tip.x - before.x) / tl * tr, y: tip.y + (tip.y - before.y) / tl * tr };
      // outline
      skin.moveTo(left[0].x, left[0].y);
      left.slice(1).forEach((q) => skin.lineTo(q.x, q.y));
      skin.quadraticCurveTo(cap.x + (left[last].x - tip.x), cap.y + (left[last].y - tip.y), cap.x, cap.y);
      skin.quadraticCurveTo(cap.x + (right[last].x - tip.x), cap.y + (right[last].y - tip.y), right[last].x, right[last].y);
      right.slice(0, -1).reverse().forEach((q) => skin.lineTo(q.x, q.y));
      skin.closePath();
      // lines along the finger
      for (const t of [0.3, 0.7]) {
        chain.forEach((j, k) => { const q = lerp(left[k], right[k], t); if (k) mesh.lineTo(q.x, q.y); else mesh.moveTo(q.x, q.y); });
        mesh.lineTo(cap.x, cap.y);
      }
      // rings around it, bowed so the finger reads as round
      for (let k = 0; k < last; k++) {
        const along = { x: p[chain[k + 1]].x - p[chain[k]].x, y: p[chain[k + 1]].y - p[chain[k]].y };
        for (let n = 0; n < 3; n++) {
          const t = n / 3, a = lerp(left[k], left[k + 1], t), b = lerp(right[k], right[k + 1], t), m = lerp(a, b, 0.5);
          mesh.moveTo(a.x, a.y); mesh.quadraticCurveTo(m.x + along.x * 0.22, m.y + along.y * 0.22, b.x, b.y);
        }
      }
    }
    // the palm: a grid from the heel of the hand up to the knuckles
    const heelA = lerp(p[0], p[1], 0.75), heelB = { x: p[0].x + (p[17].x - p[5].x) * 0.5, y: p[0].y + (p[17].y - p[5].y) * 0.5 };
    const out = (a, b, k) => ({ x: a.x + (a.x - b.x) * k, y: a.y + (a.y - b.y) * k });
    const top = [out(p[5], p[9], 0.45), p[5], p[9], p[13], p[17], out(p[17], p[13], 0.4)];
    const knuckle = (u) => { const f = u * (top.length - 1), i = Math.min(Math.floor(f), top.length - 2); return lerp(top[i], top[i + 1], f - i); };
    const heel = (u) => lerp(out(heelA, heelB, 0.12), out(heelB, heelA, 0.12), u);
    const bow = { x: (p[9].x - p[0].x) * 0.06, y: (p[9].y - p[0].y) * 0.06 };
    skin.moveTo(heel(0).x, heel(0).y);
    for (let u = 0; u <= 1.001; u += 0.2) skin.lineTo(knuckle(u).x, knuckle(u).y);
    skin.lineTo(heel(1).x, heel(1).y);
    skin.quadraticCurveTo(p[0].x - bow.x * 3, p[0].y - bow.y * 3, heel(0).x, heel(0).y);
    for (let n = 0; n <= 8; n++) { const u = n / 8, a = heel(u), b = knuckle(u); mesh.moveTo(a.x, a.y); mesh.lineTo(b.x, b.y); }
    for (let n = 1; n <= 5; n++) {
      const v = n / 6, a = lerp(heel(0), knuckle(0), v), b = lerp(heel(1), knuckle(1), v), m = lerp(a, b, 0.5);
      mesh.moveTo(a.x, a.y); mesh.quadraticCurveTo(m.x - bow.x * 2, m.y - bow.y * 2, b.x, b.y);
    }
    return { mesh, skin };
  }

  function draw(live, now) {
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const h of live) {
      const p = h.pts, tint = TINT[h.gesture], { mesh, skin } = wire(p);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(30,120,255,.13)'; ctx.fill(skin);
      ctx.shadowColor = '#1e7bff'; ctx.shadowBlur = 16;
      ctx.strokeStyle = tint; ctx.globalAlpha = 0.95; ctx.lineWidth = 1.6; ctx.stroke(skin);
      ctx.shadowBlur = 6; ctx.globalAlpha = 0.6; ctx.lineWidth = 0.9; ctx.stroke(mesh);
      ctx.shadowBlur = 0; ctx.globalAlpha = 0.8; ctx.fillStyle = tint;
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`${h.key.toUpperCase()} · ${NAME[h.gesture].toUpperCase()}`, p[0].x + 14, p[0].y + 22);
      ctx.restore();
      if (h.stance === 'down' || h.stance === 'closed') continue;
      // the ring marks the spot a pinch acts on; it fills after the first pinch of a click
      const waiting = h.taps && h.taps.n === 1 && now - h.taps.t < DOUBLE, flash = Math.max(0, 1 - (now - h.flash) / 350);
      ctx.save();
      ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.shadowColor = '#1e7bff'; ctx.shadowBlur = 12; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.pinch ? 9 : 15, 0, 7); ctx.stroke();
      if (h.pinch || waiting) { ctx.beginPath(); ctx.arc(h.x, h.y, waiting && !h.pinch ? 7 : 4, 0, 7); ctx.fill(); }
      if (flash) { ctx.globalAlpha = flash; ctx.beginPath(); ctx.arc(h.x, h.y, 15 + 30 * (1 - flash), 0, 7); ctx.stroke(); }
      ctx.restore();
    }
  }

  // ---- a swipe scrolls with inertia
  function tick(t) {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    if (!glide.v) return;
    const dt = Math.min(t - glide.t, 50); glide.t = t;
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
