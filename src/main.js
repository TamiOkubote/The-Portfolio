import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter';
import './style.css';
import { createIntro } from './intro.js';
import { createWeb } from './web.js';
import { PROFILE } from './data.js';
import { createCalendar } from './calendar.js';
import { createTutorial } from './tutorial.js';
import { createPages } from './pages.js';
import { createOpener } from './opener.js';
import { createProjects } from './projects.js';
import { createKeyboard } from './keyboard.js';

const $ = (s) => document.querySelector(s);
let playing = null;

createCalendar($('#cal'));
createTutorial($('#tutorial'));
const projects = createProjects($('#projects-list'));
const nav = $('#nav');
const solid = () => {
  const sec = $('#intro');
  nav.classList.toggle('is-solid', sec.hidden || scrollY > sec.offsetTop + sec.offsetHeight - innerHeight - 4);
};
createPages({ onShow: () => { stopPlay(); solid(); projects.pause(); } });

let web = null;
async function boot() {
  try {
    await Promise.all([
      document.fonts.load('100px "Instrument Serif"'),
      document.fonts.load('500 20px "Inter Variable"'),
      document.fonts.load('600 20px "Inter Variable"'),
    ]);
  } catch { /* fall back to system fonts */ }
  const opening = createOpener($('#opener'));

  const webgl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
  if (!webgl) { document.documentElement.classList.add('no-webgl'); return; }

  createIntro({
    canvas: $('#intro-canvas'), section: $('#intro'), opening,
    els: {
      title: $('#intro-title'), hint: $('#intro-hint'), blue: $('#intro-blue'), statements: $('#intro-statements'),
      caption: $('#intro-caption'), capNum: $('#cap-num'), capTitle: $('#cap-title'), capRole: $('#cap-role'), capDot: $('#cap-dot'),
      progress: $('#intro-progress'),
    },
  });

  web = createWeb({
    canvas: $('#web-canvas'), wrap: $('#web-stage'), labelsEl: $('#web-labels'), panel: $('#web-panel'), chipsEl: $('#web-chips'),
    btnWander: $('#web-wander'), btnReset: $('#web-reset'), btnIn: $('#web-in'), btnOut: $('#web-out'),
  });
}

// autoplay the intro by scrolling through it
function stopPlay() { if (playing) { cancelAnimationFrame(playing); playing = null; $('#intro-play').textContent = 'Play intro'; } }
$('#intro-play').addEventListener('click', () => {
  if (playing) return stopPlay();
  const sec = $('#intro');
  const end = sec.offsetTop + sec.offsetHeight - innerHeight;
  const start = end - scrollY < 50 ? sec.offsetTop : Math.max(scrollY, sec.offsetTop);
  const dur = 26000 * ((end - start) / (sec.offsetHeight - innerHeight)), t0 = performance.now();
  $('#intro-play').textContent = 'Pause';
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    scrollTo({ top: start + (end - start) * t, behavior: 'instant' });
    playing = t < 1 ? requestAnimationFrame(step) : null;
    if (!playing) $('#intro-play').textContent = 'Replay intro';
  };
  playing = requestAnimationFrame(step);
});
// any other input hands control back; presses on the play button itself are left to its click handler
const onPlayBtn = (e) => e.target === $('#intro-play');
addEventListener('wheel', stopPlay, { passive: true });
addEventListener('touchstart', (e) => { if (!onPlayBtn(e)) stopPlay(); }, { passive: true });
addEventListener('keydown', (e) => { if (!(onPlayBtn(e) && (e.key === 'Enter' || e.key === ' '))) stopPlay(); });
$('#intro-skip').addEventListener('click', stopPlay);
addEventListener('hands:scroll', stopPlay);

// CV: load the page into the frame when it scrolls into view, so the swarm starts on cue
const frame = $('#cv-frame');
const cvObserver = new IntersectionObserver(([e], io) => {
  if (!e.isIntersecting) return;
  io.disconnect();
  frame.src = 'cv.html?swarm=1';
}, { threshold: 0.35 });
cvObserver.observe(frame);
$('#cv-replay').addEventListener('click', () => {
  const w = frame.contentWindow;
  if (w && w.SwarmRebuild) { w.scrollTo(0, 0); w.SwarmRebuild.restart(); } else frame.src = 'cv.html?swarm=1';
});
$('#cv-skip').addEventListener('click', () => {
  const w = frame.contentWindow;
  if (w && w.SwarmRebuild && w.SwarmRebuild.isActive) w.SwarmRebuild.stop(true); else if (!frame.src) { cvObserver.disconnect(); frame.src = 'cv.html'; }
});

document.querySelectorAll('[data-email]').forEach((a) => { a.href = 'mailto:' + PROFILE.email; });
addEventListener('scroll', solid, { passive: true });

// hand control: the camera and model are only loaded once it is switched on
// with a real keyboard the on-screen one is always there, lighting each key as it is typed;
// on touch screens it only appears with hand control, so the phone's own keyboard still works
const keyboard = matchMedia('(pointer: fine)').matches ? createKeyboard() : undefined;
const handsBtn = $('#hands-toggle');
let hands = null, attempt = 0;
async function toggleHands() {
  if (hands) { hands.stop(); hands = null; handsBtn.classList.remove('is-on'); handsBtn.setAttribute('aria-pressed', 'false'); return; }
  const mine = ++attempt;
  handsBtn.disabled = true;
  // cancelling a start that is still loading frees the button at once
  const onStop = () => { if (hands) toggleHands(); else if (attempt === mine) { attempt++; handsBtn.disabled = false; } };
  try {
    const { createHands } = await import('./hands.js');
    const started = await createHands({ web: () => web, onStop, keyboard, debug: new URLSearchParams(location.search).has('handsdebug') });
    if (attempt !== mine) { started.stop(); return; }
    hands = started;
    handsBtn.classList.add('is-on'); handsBtn.setAttribute('aria-pressed', 'true');
  } catch { /* createHands has already told the visitor why */ } finally { if (attempt === mine) handsBtn.disabled = false; }
}
handsBtn.addEventListener('click', toggleHands);

boot();
