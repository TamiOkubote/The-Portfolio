// Projects: a timeline of five builds, newest first, each with its demo video, numbers,
// repository and the stages it was built in.
import { NODES, USES } from './data.js';

// Newest first. Each: node id, video file, when (from the repository's first and last commit),
// what the video shows, repository, and the big stages read from its commit history:
// [date, what happened, how, commit].
const GH = 'https://github.com/TamiOkubote/';
const SHOWCASE = [
  ['computeshield', 'computeshield', 'Dec 2026', '13 Dec 2026 · built in one day', 'Walkthrough from the repository: scenarios, hedges and the budget result.', GH + 'FDE-Algosoup-Hackathon-Princeps-Compute-Track', [
    ['09:43–10:33', 'Hedging engine and first interface', 'A Python engine simulates a year of GPU prices as mean-reverting paths and prices a fixed-for-floating swap and a full annual cap against the budget, served by FastAPI to a React front end. Follow-up commits bounded the simulation cache by memory and pinned every request to one price snapshot.', 'df08ea3'],
    ['10:51–11:26', 'ComputeShield 2.0', 'Seven new views on the same runs: reverse stress (solving for the market that breaks the budget), a telemetry twin with a duplicate-safe event store, options with Greeks, a cheapest-GPU-mix linear programme with a CVaR penalty, a lender view, a template-based analyst and a historical replay.', 'ffbcf1b'],
    ['11:34–11:53', 'Interface restyle', 'Warm dark theme with hairline frames, a sticky top bar and Lenis smooth scrolling; later commits keep keyboard focus visible under the sticky bar.', '07fc46f'],
    ['12:08', 'Physical site risk', 'Looks up a site with West Kite’s REST API (flood, wildfire, seismic, grid and outage history), archives each raw response with a SHA-256 checksum, and prices the county’s outage record as an expected and worst-year cost.', 'cee7cf6'],
    ['12:18–12:26', 'Demo walkthrough', 'A captioned walkthrough video and an updated screenshot added to the README.', 'ea2962a'],
  ]],
  ['kinetic', 'kinetictwin', 'Nov – Dec 2026', '29 Nov – 8 Dec 2026', 'Demo mode: live landmarks, the 3D twins, reaction trials and a capture.', GH + 'Kinetic_Twin', [
    ['29 Nov', 'Tracking core and local server', 'MediaPipe and OpenCV (or a synthetic source) feed 21 landmarks into a fixed-length 3D skeleton calibration with smoothing and a 100 ms constant-velocity prediction. Welch spectra, tap detection and reaction timing run in Python and stream over a local WebSocket.', '24e3cfc'],
    ['29 Nov', 'Dashboard, tests and CI', 'A local motion dashboard, tests for hand geometry, analytics and WebSocket capture, and CI on Windows and Linux.', 'dda0515'],
    ['5–6 Dec', 'Two hands', 'Tracks both hands with a landmark overlay on the camera. Duplicate detections of one hand are merged by landmark separation plus box overlap instead of box overlap alone.', '0b5a4cb'],
    ['7 Dec', 'Animated scenes', 'The dashboard becomes five scenes in React with GSAP transitions. A new cancel command ends a reaction trial when its scene is left.', '545e037'],
    ['7 Dec', 'Analytics for both hands', 'Joint-angle range of motion, band-power shares over 1–12 Hz, and left–right correlation and coherence, skipped when paired samples are more than 150 ms apart.', 'd859332'],
    ['8 Dec', 'Camera thread and handedness', 'The camera is read on its own capture thread with a measured frame rate, and Left / Right labels are corrected for the mirrored view.', '389d76b'],
  ]],
  ['alfrd', 'anti-scalp', 'Dec 2026', '5 Dec 2026 · built in one day', 'The 10,000-action market simulation from the repository.', GH + 'ALFRD_Solana-Money-that-moves', [
    ['11:43', 'Two on-chain programs', 'Each ticket is a 1-supply Token-2022 mint. A transfer-hook program rejects any transfer that does not pass through the escrow vault, and a separate escrow program lists and sells. They are two programs because Solana forbids escrow → Token-2022 → escrow re-entry.', '4407fb2'],
    ['11:45', 'React demo app', 'A wallet-connected front end for creating events, buying, listing and reselling tickets.', 'c692eef'],
    ['11:51', 'Escrow hardening', 'Deposits only against a live listing, a buyer-set maximum price, vault closure after sale, and rejection of fee-charging mints.', '2d83438'],
    ['13:49–14:14', 'Retro interface and simulation mode', 'An ASCII / pixel-art restyle, plus a synthetic-wallet simulator that exercises every instruction and anti-scalp rule without a network.', '23e77b2'],
    ['16:41–17:16', 'Guided demo video', 'The simulation recorded as a zoom-and-label video for the README.', '84521f7'],
  ]],
  ['budget', 'how-to-budget', 'Jul – Aug 2025', '30 Jul – 25 Aug 2025', 'A budget for a London apprentice, then the investment options.', GH + 'income-breakdown', [
    ['30 Jul', 'Planning app', 'A Vite, React, TypeScript and shadcn app: an income form feeds an expense and investment breakdown.', 'df78abd'],
    ['31 Jul – 2 Aug', 'Location, taxes and housing', 'Home and workplace postcodes refine the expense estimates; tax and housing costs join the breakdown.', 'fceba8b'],
    ['3–4 Aug', 'Monte Carlo simulation', '1,000 paths per strategy. The first version drew uniform random returns; the next day each return became a normal draw via the Box–Muller transform, adjusted by the Sharpe ratio.', '72e71ce'],
    ['13–14 Aug', 'Investment graphs and settings', 'Charts for each strategy, stock graphs and a settings page.', '6a5895f'],
    ['14–15 Aug', 'Analytics on Supabase', 'Sessions and page views are written to two Postgres tables with six indexes, read back on an analytics page.', 'cb58b29'],
    ['16–23 Aug', 'More pages', 'Congress trade analysis, news, bursaries and scholarships, then a weekly budget and spending tracker.', '82faf5c'],
  ]],
  ['f1', 'f1-reaction', 'May 2025', '7 May 2025 · repository upload', 'One 30-second round on Intermediate.', GH + 'F1-Reaction-Simulator', [
    ['7 May', 'Game logic', 'A p5.js sketch: menu, three difficulty levels and a 30-second round. A hit is a click within a target’s radius by Euclidean distance, after which the target moves to a random position.', '5d321fe'],
    ['7 May', 'Page and styling', 'The HTML page that loads p5.js and the sketch, and the canvas styling.', 'f6cb0ab'],
  ]],
];

export function createProjects(root) {
  const title = Object.fromEntries(NODES.map((n) => [n.id, n.title]));
  root.innerHTML = SHOWCASE.map(([id, file, when, span, shows, link, stages]) => {
    const n = NODES.find((x) => x.id === id);
    return `<article class="project">
      <p class="project-when"><b>${when}</b><span>${span}</span><em class="project-locked">Locked · keep scrolling</em></p>
      <div class="project-main">
        <div class="frame">
          <div class="chrome"><i></i><i></i><i></i><span>${n.title} · demo</span></div>
          <video controls muted playsinline preload="none" poster="demos/${file}.jpg" src="demos/${file}.mp4" aria-label="${n.title} demo video"></video>
        </div>
        <div class="project-text">
          <p class="eyebrow">${n.role}</p>
          <h3>${n.title}</h3>
          ${n.stat ? `<p class="project-stat"><b>${n.stat}</b> ${n.statLabel}</p>` : ''}
          <ul>${n.points.map((p) => `<li>${p}</li>`).join('')}</ul>
          ${n.soon ? '<p><span class="soon" role="status"><i></i>more to come soon<b>.</b><b>.</b><b>.</b></span></p>' : ''}
          <p class="chips">${USES[id].map((s) => `<span>${title['s-' + s]}</span>`).join('')}</p>
          <p class="muted">${shows}</p>
          <div class="actions"><button type="button" class="btn" data-play>Play demo</button><a class="btn ghost" href="${link}" target="_blank" rel="noopener">GitHub ↗</a><a class="btn ghost" href="#web">See it in the web</a></div>
        </div>
      </div>
      <h4>How it was built <span>from ${stages.length} stages in the commit history</span></h4>
      <ol class="stages">${stages.map(([date, what, how, sha]) => `<li>
        <p class="stage-date">${date}</p>
        <h5>${what}</h5>
        <p>${how}</p>
        <a href="${link}/commit/${sha}" target="_blank" rel="noopener" aria-label="Commit ${sha}: ${what}">${sha} ↗</a>
      </li>`).join('')}</ol>
    </article>`;
  }).join('');
  const items = [...root.querySelectorAll('.project, .project-text ul li, .stages li')];
  const queued = new Set(), queue = [];
  // keyboard and screen-reader users reach a locked project by focus, which unlocks it at once
  root.addEventListener('focusin', (e) => {
    const project = e.target.closest('.project:not(.is-lit)');
    if (project) [project, ...project.querySelectorAll('.project-text ul li, .stages li')].forEach((el) => el.classList.add('is-lit'));
  });
  const section = root.closest('#projects');
  let maxFill = 0, timer = 0, frame = 0;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('print').matches;
  const lightNext = () => {
    timer = 0;
    const item = queue.shift();
    if (!item) return;
    queued.delete(item);
    item.classList.add('is-lit');
    if (queue.length) timer = setTimeout(lightNext, 130);
  };
  const update = () => {
    frame = 0;
    if (section.hidden) return;
    if (reduced()) {
      clearTimeout(timer); timer = 0; queue.length = 0; queued.clear();
      items.forEach((item) => item.classList.add('is-lit'));
      root.style.setProperty('--fill', `${root.offsetHeight}px`);
      maxFill = root.offsetHeight;
      return;
    }
    const readingLine = innerHeight * 0.72;
    const list = root.getBoundingClientRect();
    const atBottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2 || list.bottom <= readingLine;
    const line = atBottom ? Infinity : readingLine;
    maxFill = Math.max(maxFill, atBottom ? root.offsetHeight : Math.max(0, Math.min(root.offsetHeight, line - list.top)));
    root.style.setProperty('--fill', `${maxFill}px`);
    items.forEach((item) => {
      if (!item.classList.contains('is-lit') && !queued.has(item) && item.getBoundingClientRect().top <= line) {
        queued.add(item); queue.push(item);
      }
    });
    if (!timer && queue.length) lightNext();
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });
  addEventListener('hashchange', () => setTimeout(schedule, 700));
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', schedule);
  matchMedia('print').addEventListener('change', schedule);
  addEventListener('beforeprint', schedule);
  schedule();
  // one video at a time, and none left playing on a page that was left
  const videos = [...root.querySelectorAll('video')];
  // the video's own controls cannot be pressed with hand control, so each card has a button too
  const label = (v) => { v.closest('.project').querySelector('[data-play]').textContent = v.paused ? 'Play demo' : 'Pause demo'; };
  root.addEventListener('click', (e) => {
    const v = e.target.closest('[data-play]')?.closest('.project').querySelector('video');
    if (v) v.paused ? v.play() : v.pause();
  });
  root.addEventListener('play', (e) => { videos.forEach((v) => { if (v !== e.target) v.pause(); }); label(e.target); }, true);
  root.addEventListener('pause', (e) => label(e.target), true);
  return { pause: () => videos.forEach((v) => v.pause()) };
}
