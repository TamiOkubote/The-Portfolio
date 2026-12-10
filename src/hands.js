// Hand control: reads the camera with MediaPipe's Hand Landmarker, draws the hands as a
// hologram over the page and turns gestures into scrolling, clicks, selection and zoom.
import { HandLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import { readPose, createLatch, createSmoother } from './gestures.js';

const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const TIPS = [4, 8, 12, 16, 20];
const TINT = { pinch: '#fff3c4', fist: '#7aa2ff', palm: '#8dffcf', null: '#5fe3ff' };
const NAME = { pinch: 'Pinch', fist: 'Grab', palm: 'Open palm', null: 'Tracking' };
const CLICKABLE = 'a[href], button, [role="button"], input, select, textarea, summary, label';
const REACH = 1.3;      // the middle of the camera frame covers the whole window
const DRAG_START = 22;  // px a pinch may drift and still count as a click
const SCROLL_GAIN = 2.4;

const LEGEND = [
  ['Pinch', 'thumb and index together, then apart: click what the ring is on'],
  ['Pinch and drag', 'over text selects it; over the web turns it'],
  ['Two-hand pinch', 'pull apart or together to zoom the web'],
  ['Grab', 'close a fist and move it up or down to scroll'],
  ['Open-palm swipe', 'left goes back, right goes forward'],
];

function toast(text) {
  let el = document.getElementById('hands-toast');
  if (!el) { el = document.createElement('div'); el.id = 'hands-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = text; el.classList.add('is-on');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('is-on'), 2200);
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
// What a grab should scroll: the nearest scrollable box under the hand, else the page.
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
    <dl class="hh-legend">${LEGEND.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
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
    frames.forEach((f) => { f.removeEventListener('load', watchFrame); try { f.contentWindow.removeEventListener('keydown', onKey, true); } catch { /* cross-origin */ } }); removeEventListener('hashchange', onHash);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (landmarker) landmarker.close();
    setHover(null);
    overlay.remove(); hud.remove();
    if (debug) delete window.__hands;
  }

  // ---- in-page history, so "back" never leaves the portfolio
  // Each entry is stamped with its distance from the one hand control started on, so the
  // browser's own Back and Forward buttons keep the count right.
  const stamp = (i) => history.replaceState({ ...history.state, handsAt: i }, '');
  const at = () => (history.state && history.state.handsAt) || 0;
  let top = at();
  stamp(top);
  let prevAt = top;
  function onHash() {
    if (history.state && history.state.handsAt !== undefined) { prevAt = at(); return; }
    top = prevAt + 1; stamp(top); prevAt = top;
  }
  addEventListener('hashchange', onHash);
  function goBack() {
    const w = web();
    if (w && w.clearSelection()) return toast('Back to the whole web');
    if (at() <= 0) return toast('Nothing to go back to');
    history.back(); toast('Back');
  }
  function goForward() {
    if (at() >= top) return toast('Nothing to go forward to');
    history.forward(); toast('Forward');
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
    if (el) { el.click(); toast('Click: ' + (el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) || el.getAttribute('aria-label') || el.tagName.toLowerCase())); return; }
    const w = overWeb(x, y);
    if (w) return w.tapAt(x, y);
    getSelection().removeAllRanges();
    frames.forEach((f) => { try { f.contentDocument.getSelection().removeAllRanges(); } catch { /* cross-origin */ } });
  }

  // ---- per-hand state
  const hands = new Map();
  function handFor(key) {
    let h = hands.get(key);
    if (!h) {
      h = { key, latch: createLatch(), sx: createSmoother(), sy: createSmoother(), px: createSmoother(), py: createSmoother(), gesture: null, pinch: null, fist: null, trail: [], pts: [], x: 0, y: 0, cx: 0, cy: 0, seen: 0 };
      hands.set(key, h);
    }
    return h;
  }
  let zoomSpan = 0, swipeAfter = 0;
  const glide = { target: null, v: 0, t: 0 };

  function endPinch(h, now, cancelled) {
    const p = h.pinch; h.pinch = null;
    if (p && !cancelled && !p.moved && now - p.t0 < 900) tap(p.x0, p.y0);
  }
  function endFist(h) {
    const f = h.fist; h.fist = null;
    if (f && Math.abs(f.v) > 0.15) { glide.target = f.target; glide.v = f.v; glide.t = performance.now(); }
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
      if (h.pinch && h.missed && now - h.seen > 120) h.pinch.moved = true; // tracking dropped out: not a click
      h.missed = false;
      h.seen = now;
      h.pts = lm.map((q) => ({ x: W / 2 + (0.5 - q.x) * vw * scale, y: H / 2 + (q.y - 0.5) * vh * scale, z: q.z || 0 }));
      const pose = readPose(res.worldLandmarks[i], lm.map((q) => ({ x: q.x * vw, y: q.y * vh })));
      h.gesture = h.latch(pose, now);
      h.x = h.sx((h.pts[4].x + h.pts[8].x) / 2, now); h.y = h.sy((h.pts[4].y + h.pts[8].y) / 2, now);
      h.cx = h.px((h.pts[0].x + h.pts[9].x) / 2, now); h.cy = h.py((h.pts[0].y + h.pts[9].y) / 2, now);
    });
    for (const h of hands.values()) {
      if (h.seen !== now) h.missed = true;
      if (now - h.seen > 300) { endPinch(h, now, true); endFist(h); hands.delete(h.key); }
    }
    const live = [...hands.values()].filter((h) => h.seen === now);

    // pinch: click, drag, and two-hand zoom
    for (const h of live) {
      if (h.gesture === 'pinch' && !h.pinch) glide.v = 0;
      if (h.gesture === 'pinch' && !h.pinch) h.pinch = { t0: now, x0: h.x, y0: h.y, lx: h.x, ly: h.y, moved: false, mode: null, anchor: null };
      else if (h.gesture !== 'pinch' && h.pinch) endPinch(h, now, Math.hypot(h.x - h.pinch.x0, h.y - h.pinch.y0) > DRAG_START * 3);
    }
    const pinching = live.filter((h) => h.pinch);
    if (pinching.length === 2) {
      const [a, b] = pinching, span = Math.hypot(a.x - b.x, a.y - b.y);
      a.pinch.moved = b.pinch.moved = true; a.pinch.mode = b.pinch.mode = 'zoom';
      const w = web();
      if (zoomSpan && span > 20 && w) {
        const r = w.canvas.getBoundingClientRect();
        if (r.bottom > H * 0.25 && r.top < H * 0.75) w.zoomBy(zoomSpan / span);
      }
      zoomSpan = span;
    } else {
      zoomSpan = 0;
      for (const h of pinching) {
        const p = h.pinch;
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

    // grab: scroll
    for (const h of live) {
      if (h.gesture === 'fist' && !h.fist) {
        h.fist = { ly: h.cy, t: now, v: 0, target: scrollerAt(h.cx, h.cy) };
        glide.v = 0;
        dispatchEvent(new Event('hands:scroll'));
      } else if (h.gesture === 'fist') {
        const f = h.fist, dy = -(h.cy - f.ly) * SCROLL_GAIN, dt = Math.max(now - f.t, 1);
        if (Math.abs(dy) > 0.5) scrollStep(f.target, dy);
        f.v += 0.5 * (dy / dt - f.v); f.ly = h.cy; f.t = now;
      } else if (h.fist) endFist(h);
    }

    // open-palm swipe: back and forward
    for (const h of live) {
      if (h.gesture !== 'palm') { h.trail.length = 0; continue; }
      h.trail.push({ t: now, x: h.cx, y: h.cy });
      while (h.trail.length && now - h.trail[0].t > 350) h.trail.shift();
      const o = h.trail[0], dx = h.cx - o.x, dy = h.cy - o.y;
      if (now > swipeAfter && now - o.t >= 100 && Math.abs(dx) > W * 0.3 && Math.abs(dy) < Math.abs(dx) * 0.6) {
        swipeAfter = now + 1000; h.trail.length = 0;
        if (dx < 0) goBack(); else goForward();
      }
    }

    // hover follows the first hand that is not grabbing
    const pointer = live.find((h) => h.gesture !== 'fist');
    setHover(pointer ? clickableAt(pointer.x, pointer.y) : null);
    if (pointer) { const w = overWeb(pointer.x, pointer.y); if (w) w.hoverAt(pointer.x, pointer.y); }

    setStatus(live.length ? live.map((h) => NAME[h.gesture]).join(' · ') : 'Show a hand to the camera');
    draw(live);
  }

  function draw(live) {
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const h of live) {
      const p = h.pts, tint = TINT[h.gesture];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.shadowColor = tint; ctx.shadowBlur = 18; ctx.strokeStyle = tint; ctx.fillStyle = tint;
      ctx.globalAlpha = 0.12;
      ctx.beginPath(); [0, 1, 5, 9, 13, 17].forEach((i, k) => (k ? ctx.lineTo(p[i].x, p[i].y) : ctx.moveTo(p[i].x, p[i].y))); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 0.9;
      for (const [a, b] of BONES) {
        ctx.lineWidth = Math.max(1.5, Math.min(5, 2.6 - 14 * (p[a].z + p[b].z) / 2));
        ctx.beginPath(); ctx.moveTo(p[a].x, p[a].y); ctx.lineTo(p[b].x, p[b].y); ctx.stroke();
      }
      p.forEach((q, i) => {
        ctx.beginPath();
        if (TIPS.includes(i)) { ctx.lineWidth = 1.5; ctx.arc(q.x, q.y, 7, 0, 7); ctx.stroke(); }
        else { ctx.arc(q.x, q.y, 3, 0, 7); ctx.fill(); }
      });
      ctx.shadowBlur = 0; ctx.globalAlpha = 0.75;
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`${h.key.toUpperCase()} · ${NAME[h.gesture].toUpperCase()}`, p[0].x + 14, p[0].y + 18);
      ctx.restore();
      if (h.gesture === 'fist') continue;
      // the ring marks the spot a pinch acts on
      ctx.save();
      ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.shadowColor = tint; ctx.shadowBlur = 12; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.pinch ? 9 : 15, 0, 7); ctx.stroke();
      if (h.pinch) { ctx.beginPath(); ctx.arc(h.x, h.y, 4, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  }

  // ---- inertia after a grab is released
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
    toast(err && err.name === 'NotAllowedError' ? 'Camera access was blocked, so hand control is off' : 'Hand control could not start: ' + (err && err.message ? err.message : err));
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
