// The gesture tutorial: one looping hologram per gesture, with its name, how to do it and what it does.
import { drawHand } from './holo.js';
import { CLIPS } from './tutorial-data.js';

// name, how to do it, what happens, animation
export const LEGEND = [
  ['Pinch twice', 'Tap thumb and index finger together twice.', 'Clicks what the ring is on. The ring fills after the first pinch and flashes on the click.', 'pinch'],
  ['Push out', 'Hold both open palms near your chest, then push them towards the camera.', 'The web zooms out. If a light is open, it closes and the whole web comes back.', 'push'],
  ['Grab in', 'Hold an open hand out, then curl it closed and pull it back, like "come here".', 'The web zooms in on the light nearest the ring.', 'grab'],
  ['Point up', 'Point your index finger up, other fingers curled. Hold it, or point again and again.', 'The page scrolls up, once for each point and again while you hold it.', 'point'],
  ['Swipe down', 'Point your fingers up, then flick them down.', 'The page scrolls down.', 'down'],
  ['Pinch and drag', 'Pinch, hold and move your hand.', 'Selects text, or turns the web.', 'drag'],
];

const FPS = 12, REST = 0.7; // seconds held on the last frame before the loop starts again

export function openTutorial() {
  document.getElementById('gestures')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
