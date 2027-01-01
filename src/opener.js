// The opening: on the dark of the intro, one card flips through the work, the name opens out either side of it,
// then the cards scatter over the name and become the outer panels of the 3D tunnel.
import gsap from 'gsap';
import { NODES, PROFILE } from './data.js';
import { tileTexture } from './cards.js';

const CHARS = '$&@#%*+';
// where each card lands, as a share of the screen from its centre, and how wide it is
const SPOTS = [[-0.02, -0.3, 1.15], [-0.2, -0.02, 1.05], [0.12, -0.07, 0.9], [0.17, 0.08, 1.1], [0, 0.13, 0.8], [-0.08, 0.2, 0.85], [0.01, 0.36, 0.95], [0.3, -0.26, 0.75]];

export function createOpener(root) {
  // it plays once, on arriving at the home page, and not for visitors who asked for less motion
  if (document.body.dataset.page !== 'intro' || matchMedia('(prefers-reduced-motion: reduce)').matches) { root.remove(); return; }
  root.removeAttribute('aria-hidden');
  const [first, ...rest] = PROFILE.name.toUpperCase().split(' ');
  const work = NODES.filter((n) => n.cat === 'work');
  const story = work.filter((n) => n.featured).sort((a, b) => a.featured - b.featured)
    .concat(work.filter((n) => !n.featured)).slice(0, SPOTS.length);
  root.innerHTML = `<canvas class="op-ascii"></canvas>
    <div class="op-word"><span>${first}</span><span>${rest.join(' ')}</span></div>
    <div class="op-cards">${story.map(() => '<div class="op-card"></div>').join('')}</div>`;
  const cards = [...root.querySelectorAll('.op-card')], words = root.querySelectorAll('.op-word span'), ascii = root.querySelector('.op-ascii');
  const textures = story.map((node, i) => tileTexture(node, i * 3 + 1));
  cards.forEach((a, i) => a.append(textures[i].image));
  const speeds = [0.5, 1, 1.5, 2];
  const speedControl = document.createElement('div');
  speedControl.className = 'op-speed';
  speedControl.setAttribute('role', 'group');
  speedControl.setAttribute('aria-label', 'Intro speed');
  speedControl.innerHTML = `<span>Speed</span>${speeds.map((value) => `<button type="button" data-speed="${value}">${value}x</button>`).join('')}`;
  root.append(speedControl);
  const speedButtons = [...speedControl.querySelectorAll('button')];
  let speed = 1, tl;
  try {
    const savedSpeed = Number(localStorage.getItem('tami-intro-speed'));
    if (speeds.includes(savedSpeed)) speed = savedSpeed;
  } catch {}
  function setSpeed(value) {
    speed = value;
    try { localStorage.setItem('tami-intro-speed', String(speed)); } catch {}
    speedButtons.forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.speed) === speed)));
    if (tl) tl.timeScale(0.75 * speed);
  }
  setSpeed(speed);
  speedControl.addEventListener('click', (e) => {
    const button = e.target.closest('button[data-speed]');
    if (button) setSpeed(Number(button.dataset.speed));
  });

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
    for (const [k, r, a, c] of cells) { ctx.fillStyle = `rgba(244,241,234,${(0.2 + a * 0.4).toFixed(2)})`; ctx.fillText(c, k * cw, r * ch); }
  }
  const shimmer = () => { if (document.hidden || !cells.length) return; for (let i = 0; i < cells.length / 30; i++) cells[(Math.random() * cells.length) | 0][3] = CHARS[(Math.random() * CHARS.length) | 0]; paint(); };

  // ---- the sequence
  const spot = (i) => { const w = root.clientWidth, h = root.clientHeight, [x, y] = SPOTS[i], k = w < 700 ? 1.7 : 1; return { x: Math.max(-0.36, Math.min(0.36, x * k)) * w, y: Math.min(y, w < 700 ? 0.24 : 1) * h * 0.92 }; };
  const gap = Math.min(root.clientWidth * 0.11, 110), t1 = 0.15 + cards.length * 0.17;
  const panels = cards.map((card, i) => {
    const { x, y } = spot(i);
    const angle = (Math.atan2(x, y) + 2 * Math.PI) % (2 * Math.PI);
    return { angle, radius: Math.hypot(x, y), width: card.offsetWidth * SPOTS[i][2], texture: textures[i] };
  }).sort((a, b) => a.angle - b.angle);
  const opening = { panels, progress: 0 };
  layout();
  const flicker = setInterval(shimmer, 140);
  document.body.classList.add('op-playing');
  const ways = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'hashchange', 'resize'];
  let over = false;
  function done() {
    if (over) return;
    over = true;
    opening.progress = 1;
    clearInterval(flicker); tl.kill(); speedControl.remove(); root.remove();
    document.body.classList.remove('op-playing');
    ways.forEach((w) => removeEventListener(w, leave, true));
  }
  // any input (and a resize, which would move every card) lifts it away at once
  function leave(e) {
    if (e?.target?.closest?.('.op-speed') || over || leaving) return;
    if (e?.type === 'keydown' && (e.key === 'Tab' || e.key === 'Shift')) return; // Tab (or Shift+Tab) walks focus to the speed buttons
    leaving = true; opening.progress = 1; tl.kill(); gsap.to(root, { autoAlpha: 0, duration: 0.3, onComplete: done });
  }
  let leaving = false;
  ways.forEach((w) => addEventListener(w, leave, { capture: true, passive: true }));

  gsap.set(cards, { autoAlpha: 0 });
  tl = gsap.timeline({ paused: true, onComplete: done });
  // one card, flipping through the work
  cards.forEach((a, i) => { tl.set(a, { autoAlpha: 1, zIndex: 20 + i }, 0.15 + i * 0.17); if (i) tl.set(cards[i - 1], { autoAlpha: 0 }, 0.15 + i * 0.17); });
  // it shrinks, and the name opens out either side of it
  tl.to(cards, { scale: 0.42, duration: 0.6, ease: 'power3.inOut' }, t1)
    .fromTo(words[0], { x: 0, autoAlpha: 0 }, { x: -gap, autoAlpha: 1, duration: 0.6, ease: 'power3.out' }, t1 + 0.15)
    .fromTo(words[1], { x: 0, autoAlpha: 0 }, { x: gap, autoAlpha: 1, duration: 0.6, ease: 'power3.out' }, t1 + 0.15)
    // the name in characters, the cards scattered over it
    .to(words, { autoAlpha: 0, duration: 0.35 }, t1 + 1.35)
    .to(ascii, { autoAlpha: 1, duration: 0.9, ease: 'power1.out' }, t1 + 1.35)
    .set(cards, { autoAlpha: 1 }, t1 + 1.4);
  cards.forEach((a, i) => tl.to(a, { ...spot(i), scale: SPOTS[i][2], zIndex: i, duration: 1.1, ease: 'expo.out' }, t1 + 1.4 + i * 0.03));
  // Crossfade onto the same textures at the same screen coordinates before they turn.
  const t2 = t1 + 3.5;
  tl.to(ascii, { autoAlpha: 0, scale: 1.08, duration: 0.5, ease: 'power2.in' }, t2)
    .to(root, { autoAlpha: 0, duration: 0.32, ease: 'power1.inOut' }, t2 + 0.22)
    .to(opening, { progress: 1, duration: 2.15, ease: 'none' }, t2 + 0.52);
  tl.timeScale(0.75 * speed).play(0);
  return opening;
}
