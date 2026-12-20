// The opening screen: one card flips through the work, the name opens out either side of it, then the name
// is set large in type characters and the cards scatter over it and drift.
import gsap from 'gsap';
import { NODES, PROFILE } from './data.js';
import { tileTexture } from './cards.js';

const CHARS = '$&@#%*+';
// where each card settles, as a share of the screen from its centre, and how wide it is
const SPOTS = [[-0.02, -0.3, 1.15], [-0.2, -0.02, 1.05], [0.12, -0.07, 0.9], [0.17, 0.08, 1.1], [0, 0.13, 0.8], [-0.08, 0.2, 0.85], [0.01, 0.36, 0.95], [0.3, -0.26, 0.75]];

export function createOpener(root) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [first, ...rest] = PROFILE.name.toUpperCase().split(' ');
  const story = NODES.filter((n) => n.featured).sort((a, b) => a.featured - b.featured).concat(NODES.filter((n) => !n.featured && n.cat !== 'skill' && n.cat !== 'theme')).slice(0, SPOTS.length);
  root.innerHTML = `<canvas class="op-ascii" aria-hidden="true"></canvas>
    <div class="op-word" aria-hidden="true"><span>${first}</span><span>${rest.join(' ')}</span></div>
    <div class="op-cards">${story.map((n) => `<a class="op-card" href="#web" title="${n.title}"><span>${n.title}</span></a>`).join('')}</div>
    <p class="op-say">${PROFILE.name}. Software engineer<br />at Goldman Sachs, equity derivatives.</p>
    <p class="op-foot"><a href="${PROFILE.linkedin}" target="_blank" rel="noopener">LinkedIn</a><a href="${PROFILE.github}" target="_blank" rel="noopener">GitHub</a><button type="button" class="op-replay">Replay</button><a class="op-down" href="#intro-top">Scroll to step inside ↓</a></p>`;
  const cards = [...root.querySelectorAll('.op-card')], words = root.querySelectorAll('.op-word span'), ascii = root.querySelector('.op-ascii');
  cards.forEach((a, i) => a.prepend(tileTexture(story[i], i * 3 + 1).image));

  // ---- the name, set in characters
  const ctx = ascii.getContext('2d');
  let cells = [], cw = 0, ch = 0;
  function layout() {
    const w = root.clientWidth, h = root.clientHeight, dpr = Math.min(devicePixelRatio, 2);
    if (!w || !h) return;
    ascii.width = w * dpr; ascii.height = h * dpr;
    cw = w < 700 ? 6 : 9; ch = cw * 1.5;
    const cols = Math.floor(w / cw), rows = Math.floor(h / ch), c = Object.assign(document.createElement('canvas'), { width: cols, height: rows }), x = c.getContext('2d');
    const lines = w < 700 ? [first, rest.join(' ')] : [PROFILE.name.toUpperCase()];
    x.textAlign = 'center'; x.textBaseline = 'middle';
    // the letters are drawn in thin outline at one cell per pixel, squashed because a cell is taller than it is wide
    x.scale(1, cw / ch);
    let size = 200; x.font = `600 ${size}px "Inter Variable", sans-serif`;
    size *= (cols * 0.94) / Math.max(...lines.map((l) => x.measureText(l).width)); size = Math.min(size, (rows * ch / cw) * 0.5 / lines.length);
    x.font = `600 ${size}px "Inter Variable", sans-serif`; x.lineWidth = 2.4; x.strokeStyle = '#000';
    lines.forEach((l, i) => x.strokeText(l, cols / 2, (rows * ch / cw) / 2 + (i - (lines.length - 1) / 2) * size * 0.95));
    const d = x.getImageData(0, 0, cols, rows).data;
    cells = [];
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { const a = d[(r * cols + k) * 4 + 3]; if (a > 40) cells.push([k, r, a / 255, CHARS[(Math.random() * CHARS.length) | 0]]); }
    ctx.setTransform(dpr, 0, 0, dpr, (w - cols * cw) / 2, (h - rows * ch) / 2);
    paint();
  }
  function paint() {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ascii.width, ascii.height); ctx.restore();
    ctx.font = `${ch * 0.82}px ui-monospace, Menlo, Consolas, monospace`; ctx.textBaseline = 'top';
    for (const [k, r, a, c] of cells) { ctx.fillStyle = `rgba(20,22,30,${(0.16 + a * 0.3).toFixed(2)})`; ctx.fillText(c, k * cw, r * ch); }
  }
  const shimmer = () => { if (root.hidden || document.hidden || !cells.length) return; for (let i = 0; i < cells.length / 30; i++) cells[(Math.random() * cells.length) | 0][3] = CHARS[(Math.random() * CHARS.length) | 0]; paint(); };

  // ---- the sequence
  let tl = null, drift = [], played = false;
  const spot = (i) => { const w = root.clientWidth, h = root.clientHeight, [x, y] = SPOTS[i], k = w < 700 ? 1.7 : 1; return { x: Math.max(-0.36, Math.min(0.36, x * k)) * w, y: Math.min(y, w < 700 ? 0.24 : 1) * h * 0.92 }; };
  const float = () => { drift.forEach((t) => t.kill()); drift = still ? [] : cards.map((a, i) => gsap.to(a, { x: `+=${(i % 2 ? -1 : 1) * (14 + i * 3)}`, y: `+=${(i % 3 ? 1 : -1) * (10 + i * 2)}`, rotation: (i % 2 ? 2 : -2), duration: 5 + i * 0.7, ease: 'sine.inOut', yoyo: true, repeat: -1 })); };
  function settle() {
    root.classList.add('is-open'); document.body.classList.remove('op-playing');
    gsap.set(words, { autoAlpha: 0 }); gsap.set(ascii, { autoAlpha: 1 }); gsap.set(root.querySelectorAll('.op-say, .op-foot'), { autoAlpha: 1, y: 0 });
    cards.forEach((a, i) => gsap.set(a, { ...spot(i), scale: SPOTS[i][2], autoAlpha: 1, rotation: 0, zIndex: i }));
    float();
  }
  function play() {
    if (tl) tl.kill();
    drift.forEach((t) => t.kill()); drift = [];
    if (!root.clientWidth) return;
    played = true;
    if (still) { settle(); return; }
    root.classList.remove('is-open'); document.body.classList.add('op-playing');
    const gap = Math.min(root.clientWidth * 0.11, 110);
    gsap.set(cards, { x: 0, y: 0, scale: 1, rotation: 0, autoAlpha: 0 });
    gsap.set([ascii, ...root.querySelectorAll('.op-say, .op-foot')], { autoAlpha: 0 });
    gsap.set(words, { autoAlpha: 0, x: 0 });
    tl = gsap.timeline({ onComplete: () => { tl = null; root.classList.add('is-open'); float(); } });
    // one card, flipping through the work
    cards.forEach((a, i) => { tl.set(a, { autoAlpha: 1, zIndex: 20 + i }, 0.15 + i * 0.17); if (i) tl.set(cards[i - 1], { autoAlpha: 0 }, 0.15 + i * 0.17); });
    const t1 = 0.15 + cards.length * 0.17;
    // it shrinks, and the name opens out either side of it
    tl.to(cards, { scale: 0.42, duration: 0.6, ease: 'power3.inOut' }, t1)
      .fromTo(words[0], { x: 0, autoAlpha: 0 }, { x: -gap, autoAlpha: 1, duration: 0.6, ease: 'power3.out' }, t1 + 0.15)
      .fromTo(words[1], { x: 0, autoAlpha: 0 }, { x: gap, autoAlpha: 1, duration: 0.6, ease: 'power3.out' }, t1 + 0.15)
      .add(() => document.body.classList.remove('op-playing'), t1 + 1.35)
      .to(words, { autoAlpha: 0, duration: 0.35 }, t1 + 1.35)
      .to(ascii, { autoAlpha: 1, duration: 0.9, ease: 'power1.out' }, t1 + 1.35)
      .set(cards, { autoAlpha: 1 }, t1 + 1.4);
    cards.forEach((a, i) => tl.to(a, { ...spot(i), scale: SPOTS[i][2], zIndex: i, duration: 1.1, ease: 'expo.out' }, t1 + 1.4 + i * 0.03));
    tl.fromTo(root.querySelectorAll('.op-say, .op-foot'), { y: 14 }, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.08, ease: 'power2.out' }, t1 + 1.9);
  }

  // the cards lean away from the pointer a little
  root.addEventListener('pointermove', (e) => {
    if (still || !root.classList.contains('is-open')) return;
    const r = root.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
    gsap.to(root.querySelector('.op-cards'), { x: -px * 34, y: -py * 26, duration: 0.8, ease: 'power2.out', overwrite: true });
  });
  root.querySelector('.op-replay').addEventListener('click', play);
  root.querySelector('.op-down').addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: root.offsetHeight, behavior: 'smooth' }); });
  let size = '';
  const sized = () => `${root.clientWidth}x${root.clientHeight}`;
  // a new size moves every card's place, so a sequence still playing is cut short and the cards are set down afresh
  addEventListener('resize', () => {
    if (root.hidden || sized() === size) return;
    size = sized(); layout();
    if (!played) return play();
    if (tl) { tl.kill(); tl = null; }
    settle();
  });
  layout(); size = sized();
  if (!still) setInterval(shimmer, 140);
  play();
}
