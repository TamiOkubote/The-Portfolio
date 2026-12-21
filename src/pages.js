// Pages: each section of the portfolio is its own page. A link, the pager at the foot of a page
// or the browser's back button swaps the page behind a curtain instead of scrolling to it.
import gsap from 'gsap';

export const PAGES = [
  ['intro', 'Home', 'The opening sequence.'],
  ['about', 'About', 'Who I am and what I work on.'],
  ['cv', 'CV', 'A swarm of cursors rebuilds my CV.'],
  ['web', 'Web', 'Every job, project and skill, tied together.'],
  ['projects', 'Projects', 'Five builds, with demo videos.'],
  ['calendar', 'Calendar', 'What I did, month by month.'],
  ['gestures', 'Gestures', 'Run the site with your hands.'],
  ['contact', 'Contact', 'Say hello.'],
];
const IDS = PAGES.map((p) => p[0]);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pageOf = (hash) => { const id = hash.replace(/^#/, ''); return IDS.includes(id) ? id : 'intro'; };

// Content of a page rises into place, one piece after another.
export function reveal(els, opts = {}) {
  els = [...els].filter(Boolean);
  if (!els.length || still()) return;
  gsap.fromTo(els, { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, ease: 'power3.out', stagger: 0.06, overwrite: true, clearProps: 'transform,opacity,visibility', ...opts });
}

export function createPages({ onShow = () => {} } = {}) {
  const sections = Object.fromEntries(IDS.map((id) => [id, document.getElementById(id)]));
  const links = [...document.querySelectorAll('#nav nav a')];
  const curtain = document.createElement('div');
  curtain.id = 'curtain';
  curtain.setAttribute('aria-hidden', 'true');
  curtain.innerHTML = '<p></p><h2></h2>';
  document.body.appendChild(curtain);

  // a list of every page under the intro, and a pager at the foot of each page
  document.getElementById('index-cards').innerHTML = PAGES.slice(1).map(([id, name, what], i) => `<a class="index-card" href="#${id}"><span>${String(i + 1).padStart(2, '0')}</span><h3>${name}</h3><p>${what}</p><i aria-hidden="true">→</i></a>`).join('');
  PAGES.slice(1).forEach(([id], i) => {
    const prev = PAGES[i], next = PAGES[i + 2], el = document.createElement('nav');
    el.className = 'pager'; el.setAttribute('aria-label', 'Pages');
    el.innerHTML = `<a href="#${prev[0]}"><span>← Previous</span>${prev[1]}</a>${next ? `<a href="#${next[0]}"><span>Next →</span>${next[1]}</a>` : `<a href="#intro"><span>Back to the start ↺</span>Home</a>`}`;
    sections[id].appendChild(el);
  });

  let current = null, target = null, tl = null;
  // Back and Forward return to where a page was left: each history entry keeps its own scroll position.
  // A new entry (a link, or a hash set from code) has none, so it opens at the top.
  history.scrollRestoration = 'manual';
  // Written once the scrolling stops (the intro scrolls every frame, and Safari refuses more than 100 writes in 30 s),
  // and just before a click that may leave the page.
  let pending = 0;
  const keep = () => {
    clearTimeout(pending); pending = 0;
    if (!current || current !== target) return;
    try { history.replaceState({ top: scrollY }, ''); } catch { /* refused: this page reopens at its top */ }
  };
  addEventListener('scroll', () => { clearTimeout(pending); pending = setTimeout(keep, 150); }, { passive: true });
  addEventListener('click', () => { if (pending) keep(); }, true);
  function show(id, top = 0) {
    const moved = !!current;
    current = id;
    document.body.dataset.page = id;
    for (const k of IDS) sections[k].hidden = k !== id;
    document.getElementById('index').hidden = id !== 'intro';
    links.forEach((a) => a.classList.toggle('is-current', a.getAttribute('href') === '#' + id));
    dispatchEvent(new Event('resize')); // canvases on a page that was hidden have no size until now
    scrollTo({ top, behavior: 'instant' });
    // the link that was followed is now hidden: keyboard and screen readers continue from the new page
    if (moved) { sections[id].tabIndex = -1; sections[id].focus({ preventScroll: true }); }
    onShow(id);
  }
  const pieces = (id) => (id === 'intro' ? [] : sections[id].querySelectorAll(':scope > .head, :scope > .about-grid, :scope > .facts > div, :scope > .eyebrow, :scope > h2, :scope > .links, :scope > .frame, :scope > .chips, :scope > #web-stage, :scope > #cal, :scope > #projects-list > *, :scope > #tutorial > *, :scope > .pager'));

  function go(id, animate = true) {
    const top = history.state?.top || 0;
    if (id === target) return;
    target = id;
    if (tl) { tl.kill(); tl = null; }
    if (!animate || still() || !current) { gsap.set(curtain, { autoAlpha: 0 }); show(id, top); return; }
    if (id === current) { gsap.to(curtain, { autoAlpha: 0, duration: 0.2 }); return; } // turned back before the curtain closed
    const [, name] = PAGES[IDS.indexOf(id)], dir = IDS.indexOf(id) > IDS.indexOf(current) ? 1 : -1;
    curtain.firstChild.textContent = String(IDS.indexOf(id)).padStart(2, '0') + ' / ' + String(IDS.length - 1).padStart(2, '0');
    curtain.lastChild.textContent = name;
    tl = gsap.timeline({ onComplete: () => { tl = null; } })
      .set(curtain, { autoAlpha: 1, yPercent: 100 * dir })
      .to(curtain, { yPercent: 0, duration: 0.5, ease: 'power3.inOut' }, 0)
      .fromTo(curtain.children, { y: 40 * dir, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.4, stagger: 0.05, ease: 'power2.out' }, 0.15)
      .add(() => show(id, top), 0.62)
      .to(curtain, { yPercent: -100 * dir, duration: 0.55, ease: 'power3.inOut' }, 0.7)
      .add(() => reveal(pieces(id)), 0.9)
      .set(curtain, { autoAlpha: 0 }, 1.25);
  }

  addEventListener('hashchange', () => go(pageOf(location.hash)));
  go(pageOf(location.hash), false);
  return { get current() { return current; }, go: (id) => { if (location.hash !== '#' + id) location.hash = id; else go(id); } };
}
