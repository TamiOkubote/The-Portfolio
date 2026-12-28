// The gesture tutorial: one looping hologram per gesture, with its name, how to do it and what it does.
import { drawHand } from './holo.js';
import { CLIPS } from './tutorial-data.js';

// name, how to do it, what happens, animation
export const LEGEND = [
  ['Pinch and hold', 'Touch thumb and index finger together and keep them there.', 'When the circle fills, the ring clicks. Let go early to cancel. In a text box, pinch and hold each key to type, releasing between keys.', 'hold'],
  ['Push out', 'Hold both open palms near your chest, then push them towards the camera.', 'The web zooms out. If a light is open, it closes and the whole web comes back.', 'push'],
  ['Grab in', 'Hold an open hand out, then curl it closed and pull it back, like "come here".', 'The web zooms in on the light nearest the ring.', 'grab'],
  ['Point up', 'Point your index finger up, other fingers curled, and keep it there.', 'The page scrolls up for as long as you point. Raise your hand towards the top of the screen to go faster.', 'point'],
  ['Thumbs down', 'Make a fist with your thumb pointing down, and keep it there.', 'The page scrolls down for as long as you hold it. Lower your hand towards the bottom of the screen to go faster.', 'thumb'],
  ['Pinch and drag', 'Pinch, then move your hand straight away.', 'Selects text, or turns the web.', 'drag'],
];

// pinch and hold: the recorded pinch, kept closed for a second while its circle loads
const SHUT = 5, KEPT = 12;
CLIPS.hold = [...CLIPS.pinch.slice(0, SHUT + 1), ...Array(KEPT).fill(CLIPS.pinch[SHUT]), ...CLIPS.pinch.slice(14)];

// thumbs down: a posed fist with the thumb pointing down, sinking as the scroll speeds up
const FIST = [700, 440, 640, 550, 560, 630, 520, 730, 500, 830, 430, 600, 330, 590, 340, 540, 420, 545, 400, 520, 300, 515, 310, 465, 390, 470, 410, 440, 315, 435, 325, 390, 400, 395, 440, 370, 355, 365, 365, 325, 430, 330];
CLIPS.thumb = Array.from({ length: 22 }, (_, i) => { const k = Math.min(i / 16, 1), dy = -230 + 330 * k * k * (3 - 2 * k); return [FIST.map((v, j) => (j % 2 ? v + dy : v))]; });

const FPS = 12, REST = 0.7; // seconds held on the last frame before the loop starts again

export function openTutorial() {
  location.hash = 'gestures';
}

export function createTutorial(root) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cards = LEGEND.map(([name, how, what, clip], i) => {
    const el = document.createElement('article');
    el.className = 'gesture';
    el.innerHTML = '<canvas aria-hidden="true"></canvas><p class="g-num"></p><h3></h3><p class="g-how"></p><p class="g-what"></p>';
    el.querySelector('.g-num').textContent = String(i + 1).padStart(2, '0');
    el.querySelector('h3').textContent = name;
    el.querySelector('.g-how').textContent = how;
    el.querySelector('.g-what').textContent = what;
    root.appendChild(el);
    return { canvas: el.querySelector('canvas'), frames: CLIPS[clip], seen: false };
  });

  function paint(card, time) {
    const { canvas, frames } = card, dpr = Math.min(devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const span = (frames.length - 1) / FPS, t = Math.min(time % (span + REST), span) * FPS;
    const a = frames[Math.floor(t)], b = frames[Math.min(Math.floor(t) + 1, frames.length - 1)], f = t - Math.floor(t);
    const side = Math.min(w, h) * 0.86, ox = (w - side) / 2, oy = (h - side) / 2;
    a.forEach((hand, n) => {
      const next = b[n] || hand, pts = [];
      for (let j = 0; j < 42; j += 2) pts.push({ x: ox + (hand[j] + (next[j] - hand[j]) * f) / 1000 * side, y: oy + (hand[j + 1] + (next[j + 1] - hand[j + 1]) * f) / 1000 * side });
      drawHand(ctx, pts);
      const load = frames === CLIPS.hold ? Math.min((t - SHUT) / KEPT, 1) : 0;
      if (load > 0 && t < SHUT + KEPT + 2) {
        const x = (pts[4].x + pts[8].x) / 2, y = (pts[4].y + pts[8].y) / 2;
        ctx.save(); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = '#5fe3ff';
        ctx.beginPath(); ctx.arc(x, y, 16, -Math.PI / 2, -Math.PI / 2 + load * Math.PI * 2); ctx.stroke(); ctx.restore();
      }
    });
  }

  const io = new IntersectionObserver((es) => es.forEach((e) => { const c = cards.find((k) => k.canvas === e.target); if (c) c.seen = e.isIntersecting; }));
  cards.forEach((c) => io.observe(c.canvas));
  function tick(now) {
    for (const c of cards) if (c.seen) paint(c, still ? 0 : now / 1000);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
