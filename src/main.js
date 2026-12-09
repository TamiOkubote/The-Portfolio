import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter';
import './style.css';
import { createIntro } from './intro.js';
import { createWeb } from './web.js';
import { PROFILE } from './data.js';

const $ = (s) => document.querySelector(s);

async function boot() {
  try {
    await Promise.all([
      document.fonts.load('100px "Instrument Serif"'),
      document.fonts.load('500 20px "Inter Variable"'),
      document.fonts.load('600 20px "Inter Variable"'),
    ]);
  } catch { /* fall back to system fonts */ }

  const webgl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
  if (!webgl) { document.documentElement.classList.add('no-webgl'); return; }

  createIntro({
    canvas: $('#intro-canvas'), section: $('#intro'),
    els: {
      title: $('#intro-title'), hint: $('#intro-hint'), blue: $('#intro-blue'), statements: $('#intro-statements'),
      caption: $('#intro-caption'), capNum: $('#cap-num'), capTitle: $('#cap-title'), capRole: $('#cap-role'), capDot: $('#cap-dot'),
      progress: $('#intro-progress'),
    },
  });

  createWeb({
    canvas: $('#web-canvas'), wrap: $('#web-stage'), labelsEl: $('#web-labels'), panel: $('#web-panel'), chipsEl: $('#web-chips'),
    btnWander: $('#web-wander'), btnReset: $('#web-reset'), btnIn: $('#web-in'), btnOut: $('#web-out'),
  });
}

// autoplay the intro by scrolling through it
let playing = null;
function stopPlay() { if (playing) { cancelAnimationFrame(playing); playing = null; $('#intro-play').textContent = 'Play intro'; } }
$('#intro-play').addEventListener('click', () => {
  if (playing) return stopPlay();
  const sec = $('#intro');
  const start = scrollY, end = sec.offsetTop + sec.offsetHeight - innerHeight;
  if (end - start < 50) { scrollTo(0, 0); return; }
  const dur = 26000 * ((end - start) / (sec.offsetHeight - innerHeight)), t0 = performance.now();
  $('#intro-play').textContent = 'Pause';
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    scrollTo(0, start + (end - start) * t);
    playing = t < 1 ? requestAnimationFrame(step) : null;
    if (!playing) $('#intro-play').textContent = 'Replay intro';
  };
  playing = requestAnimationFrame(step);
});
for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, stopPlay, { passive: true });

// CV: load the page into the frame when it scrolls into view, so the swarm starts on cue
const frame = $('#cv-frame');
new IntersectionObserver(([e], io) => {
  if (!e.isIntersecting) return;
  io.disconnect();
  frame.src = 'cv.html?swarm=1';
}, { threshold: 0.35 }).observe(frame);
$('#cv-replay').addEventListener('click', () => {
  const w = frame.contentWindow;
  if (w && w.SwarmRebuild) { w.scrollTo(0, 0); w.SwarmRebuild.restart(); } else frame.src = 'cv.html?swarm=1';
});
$('#cv-skip').addEventListener('click', () => {
  const w = frame.contentWindow;
  if (w && w.SwarmRebuild && w.SwarmRebuild.isActive) w.SwarmRebuild.stop(true); else if (!frame.src) frame.src = 'cv.html';
});

document.querySelectorAll('[data-email]').forEach((a) => { a.href = 'mailto:' + PROFILE.email; });
const nav = $('#nav');
addEventListener('scroll', () => {
  const sec = $('#intro');
  nav.classList.toggle('is-solid', scrollY > sec.offsetTop + sec.offsetHeight - innerHeight - 4);
}, { passive: true });

boot();
