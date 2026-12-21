// Projects: a showcase of five builds, each with its demo video, numbers and repository.
import { NODES, USES } from './data.js';

// node id, video file, what the video shows, repository (when the web node has no link)
const SHOWCASE = [
  ['computeshield', 'computeshield', 'Walkthrough from the repository: scenarios, hedges and the budget result.'],
  ['alfrd', 'anti-scalp', 'The 10,000-action market simulation from the repository.'],
  ['kinetic', 'kinetictwin', 'Demo mode: live landmarks, the 3D twins, reaction trials and a capture.'],
  ['budget', 'how-to-budget', 'A budget for a London apprentice, then the investment options.', 'https://github.com/TamiOkubote/income-breakdown'],
  ['f1', 'f1-reaction', 'One 30-second round on Intermediate.', 'https://github.com/TamiOkubote/F1-Reaction-Simulator'],
];

export function createProjects(root) {
  const title = Object.fromEntries(NODES.map((n) => [n.id, n.title]));
  root.innerHTML = SHOWCASE.map(([id, file, shows, repo], i) => {
    const n = NODES.find((x) => x.id === id), link = n.link || repo;
    return `<article class="project">
      <div class="frame">
        <div class="chrome"><i></i><i></i><i></i><span>${n.title} · demo</span></div>
        <video controls muted playsinline preload="none" poster="demos/${file}.jpg" src="demos/${file}.mp4" aria-label="${n.title} demo video"></video>
      </div>
      <div class="project-text">
        <p class="eyebrow">${String(i + 1).padStart(2, '0')} · ${n.role}${n.date ? ' · ' + n.date : ''}</p>
        <h3>${n.title}</h3>
        <p class="project-stat"><b>${n.stat}</b> ${n.statLabel}</p>
        <ul>${n.points.map((p) => `<li>${p}</li>`).join('')}</ul>
        <p class="chips">${USES[id].map((s) => `<span>${title['s-' + s]}</span>`).join('')}</p>
        <p class="muted">${shows}</p>
        <div class="actions"><button type="button" class="btn" data-play>Play demo</button><a class="btn ghost" href="${link}" target="_blank" rel="noopener">GitHub ↗</a><a class="btn ghost" href="#web">See it in the web</a></div>
      </div>
    </article>`;
  }).join('');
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
