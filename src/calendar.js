import { reveal } from './pages.js';

// The calendar: a folder for each month, a month grid that tracks today, a clothing-label style page for each day listing
// what was done, and a summary label for every month that has ended. Entries are kept in this
// browser's localStorage only.
const KEY = 'tami-calendar-v1';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// kinds of activity: code, name and a care-label style symbol (24 x 24, stroked)
export const KINDS = [
  ['WK', 'Work', '<rect x="3" y="8" width="18" height="12"/><path d="M9 8V5h6v3"/>'],
  ['BD', 'Build', '<path d="M3 20h18L12 4z"/>'],
  ['LN', 'Learn', '<rect x="3" y="3" width="18" height="18"/><circle cx="12" cy="12" r="5.5"/>'],
  ['TR', 'Train', '<path d="M3 19h18v-5l-6-2-3-5H9v4l-6 3z"/>'],
  ['PP', 'People', '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>'],
  ['RS', 'Rest', '<path d="M3 8l2 12h14l2-12M3 8c3 3 6-3 9 0s6-3 9 0"/>'],
];
const MADE = ['Made in London', 'Fabriqué à Londres', 'Hergestellt in London', 'Hecho en Londres', 'ロンドン製', '伦敦制造', '런던 제조', 'Сделано в Лондоне'];

// a magazine cover for each month's folder: [paper, field, accent, ink]
const COVERS = [
  ['#efe6d2', '#c8392b', '#1d1d1b', '#1d1d1b'], ['#e9dfc8', '#1f4e79', '#e0a526', '#14202b'], ['#f1e9d6', '#2f6b4f', '#d9532b', '#16241c'],
  ['#ece2cc', '#e0a526', '#1f4e79', '#1d1d1b'], ['#f0e7d4', '#d9532b', '#2a2a6e', '#1d1d1b'], ['#e8dec6', '#1d1d1b', '#c8392b', '#1d1d1b'],
  ['#f2ead8', '#0f7c8a', '#e0a526', '#0f2226'], ['#ecdfc4', '#b5451b', '#234a3a', '#221a12'], ['#efe6d2', '#2a2a6e', '#d9532b', '#15152e'],
  ['#eadfc7', '#8a6a1f', '#1d1d1b', '#1d1d1b'], ['#f1e8d5', '#5a2a4a', '#e0a526', '#22121c'], ['#e9e0cc', '#c8392b', '#1f4e79', '#1d1d1b'],
];
function coverArt(m) {
  const [paper, field, accent, ink] = COVERS[m];
  let s = (m + 3) * 7919; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let g = `<rect width="200" height="200" fill="${field}"/>`;
  const kind = m % 6;
  if (kind === 0) { // a turbine
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g += `<line x1="100" y1="104" x2="${(100 + Math.cos(a) * 150).toFixed(1)}" y2="${(104 + Math.sin(a) * 150).toFixed(1)}" stroke="${paper}" stroke-width="${i % 2 ? 1 : 5}" opacity=".7"/>`; }
    g += `<circle cx="100" cy="104" r="58" fill="${paper}"/><circle cx="100" cy="104" r="40" fill="${accent}"/><circle cx="100" cy="104" r="14" fill="${paper}"/>`;
  } else if (kind === 1) { // a skyline
    g += `<circle cx="146" cy="52" r="26" fill="${accent}"/>`;
    for (let i = 0; i < 9; i++) { const h = 40 + r() * 110; g += `<rect x="${8 + i * 21}" y="${(200 - h).toFixed(1)}" width="17" height="${h.toFixed(1)}" fill="${i % 3 ? paper : ink}"/>`; }
  } else if (kind === 2) { // punched cards
    for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) g += r() > 0.38 ? `<circle cx="${20 + x * 20}" cy="${20 + y * 20}" r="${r() > 0.8 ? 8 : 4}" fill="${r() > 0.82 ? accent : paper}"/>` : '';
  } else if (kind === 3) { // girders
    for (let i = 0; i < 6; i++) { const x = r() * 160, w = 30 + r() * 70; g += `<path d="M${x.toFixed(1)} 200 L${(x + w / 2).toFixed(1)} ${(30 + r() * 90).toFixed(1)} L${(x + w).toFixed(1)} 200Z" fill="${[paper, accent, ink][i % 3]}" opacity=".92"/>`; }
  } else if (kind === 4) { // gears
    for (const [x, y, q, c] of [[72, 84, 46, paper], [140, 136, 34, accent], [150, 56, 20, ink]]) g += `<circle cx="${x}" cy="${y}" r="${q}" fill="none" stroke="${c}" stroke-width="12" stroke-dasharray="9 7"/><circle cx="${x}" cy="${y}" r="${q - 8}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${q / 3}" fill="${field}"/>`;
  } else { // ticker tape
    for (let i = 0; i < 7; i++) { let d = `M0 ${30 + i * 24}`; for (let x = 20; x <= 200; x += 20) d += ` L${x} ${(30 + i * 24 + (r() - 0.5) * 30).toFixed(1)}`; g += `<path d="${d}" fill="none" stroke="${i === 3 ? accent : paper}" stroke-width="${i === 3 ? 6 : 2.5}"/>`; }
  }
  return `<svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${g}</svg>`;
}

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icon = (k, off) => `<svg viewBox="0 0 24 24" class="${off ? 'is-off' : ''}" role="img" aria-label="${KINDS[k][1]}${off ? ', none' : ''}"><title>${KINDS[k][1]}${off ? ': none' : ''}</title>${KINDS[k][2]}${off ? '<path d="M2 2l20 20M22 2L2 22"/>' : ''}</svg>`;

// signal, wifi and battery, as on a phone's status bar
const STATUS = '<svg viewBox="0 0 68 12" fill="#fff"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/><path d="M31 2.2a9 9 0 0 1 6.6 2.9l-1.3 1.3a7.2 7.2 0 0 0-10.6 0l-1.3-1.3A9 9 0 0 1 31 2.2zm0 3.7a5.4 5.4 0 0 1 4 1.8l-1.3 1.3a3.6 3.6 0 0 0-5.4 0L27 7.7a5.4 5.4 0 0 1 4-1.8zm0 3.6a1.8 1.8 0 0 1 1.4.7L31 11.7l-1.4-1.5a1.8 1.8 0 0 1 1.4-.7z"/><rect x="43.5" y=".5" width="21" height="11" rx="3.2" fill="none" stroke="#fff" stroke-opacity=".45"/><rect x="45" y="2" width="18" height="8" rx="2"/><rect x="65.5" y="4" width="1.8" height="4" rx=".9" fill-opacity=".5"/></svg>';

export function createCalendar(root, { now = () => new Date() } = {}) {
  let data = {};
  // read again before every change, so an edit made in another tab is not overwritten
  const load = () => { try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* keep what is in memory */ } };
  load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { note = 'This browser would not save that change.'; load(); } }; // show what is really stored
  let today = now(), note = '';
  let view = { y: today.getFullYear(), m: today.getMonth() }, open = null; // open: { day } or { summary: true }
  let stage = 'folders'; // the year's folders, or one 'month'
  const todayIso = () => iso(today.getFullYear(), today.getMonth(), today.getDate());
  const ended = (y, m) => y < today.getFullYear() || (y === today.getFullYear() && m < today.getMonth());
  const monthEntries = (y, m) => {
    const out = [], n = new Date(y, m + 1, 0).getDate();
    for (let d = 1; d <= n; d++) { const list = data[iso(y, m, d)]; if (list && list.length) out.push([d, list]); }
    return out;
  };

  function folders() {
    const { y } = view;
    const items = MONTHS.map((name, m) => {
      const days = monthEntries(y, m), total = days.reduce((a, [, l]) => a + l.length, 0);
      const now = y === today.getFullYear() && m === today.getMonth(), [paper, , , ink] = COVERS[m];
      const state = now ? 'This month' : ended(y, m) ? 'Summary inside' : 'Not yet begun';
      return `<button type="button" class="folder${now ? ' is-now' : ''}" data-folder="${m}" style="--paper:${paper};--ink:${ink}" aria-label="${name} ${y}, ${total} ${total === 1 ? 'thing' : 'things'} logged${now ? ', this month' : ''}">
        <span class="fd-tab">${pad(m + 1)}</span>
        <span class="fd-cover"><span class="fd-top"><span>Tami Okubote</span><span>${y}</span></span><b>${name}</b><span class="fd-art">${coverArt(m)}</span><span class="fd-foot"><span>${state}</span><span>${total ? `${total} logged · ${days.length} ${days.length === 1 ? 'day' : 'days'}` : 'Nothing logged'}</span></span></span>
      </button>`;
    }).join('');
    return `<div class="cal-bar"><button type="button" class="cal-nav" data-year="-1" aria-label="Previous year">←</button><h3>${y}</h3><button type="button" class="cal-nav" data-year="1" aria-label="Next year">→</button><button type="button" class="cal-nav cal-now" data-go="0">Today</button></div><div class="folders">${items}</div>`;
  }

  function grid() {
    const { y, m } = view, first = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
    let cells = DAYS.map((d) => `<span class="cal-dow">${d}</span>`).join('') + '<span></span>'.repeat(first);
    for (let d = 1; d <= n; d++) {
      const id = iso(y, m, d), count = (data[id] || []).length;
      const cls = ['cal-day', count ? 'has' : '', id === todayIso() ? 'is-today' : '', open && open.day === id ? 'is-open' : ''].join(' ');
      cells += `<button type="button" class="${cls}" data-day="${id}" aria-label="${d} ${MONTHS[m]} ${y}${id === todayIso() ? ', today' : ''}, ${count} ${count === 1 ? 'entry' : 'entries'}"><b>${d}</b>${count ? `<em>${count}</em>` : ''}</button>`;
    }
    const done = ended(y, m), next = new Date(y, m + 1, 1), total = monthEntries(y, m).reduce((a, [, l]) => a + l.length, 0);
    const clock = new Date();
    return `<div class="cal-month">
      <div class="ios-status" aria-hidden="true"><span>${clock.getHours()}:${pad(clock.getMinutes())}</span>${STATUS}</div>
      <div class="cal-bar"><button type="button" class="cal-nav cal-back" data-folders>‹ ${y}</button><h3>${MONTHS[m]} ${y}</h3><button type="button" class="cal-nav cal-now" data-go="0">Today</button></div>
      <div class="ios-body">
        <div class="ios-title"><div><b>${MONTHS[m]}</b><span>${n} days · ${total} logged</span></div><button type="button" class="cal-nav" data-go="-1" aria-label="Previous month">‹</button><button type="button" class="cal-nav" data-go="1" aria-label="Next month">›</button></div>
        <p class="ios-head">Days</p>
        <div class="cal-grid">${cells}</div>
        <p class="ios-head">Summary</p>
        <div class="cal-foot"><button type="button" class="${open && open.summary ? 'is-active' : ''}" data-summary ${done ? '' : 'disabled'}>${MONTHS[m]} summary<span>${done ? total : 'Locked'}</span><i aria-hidden="true">›</i></button><p>${done ? `Everything logged in ${MONTHS[m]}, in one label.` : `Opens on 1 ${MONTHS[next.getMonth()]}, once ${MONTHS[m]} has ended.`}</p></div>
      </div>
      <div class="ios-home" aria-hidden="true"></div>
    </div>`;
  }

  const head = (code, lines) => `<header><p class="lb-code">${code}</p><p class="lb-made">${lines.join('<br />')}</p></header>`;
  const foot = () => '<footer><p>Tami Okubote&nbsp; London<br />github.com/TamiOkubote</p><p class="lb-mark">Tami Okubote</p></footer>';
  const care = (used) => `<div class="lb-care">${KINDS.map((_, k) => icon(k, !used.has(k))).join('')}</div>`;

  function dayLabel(id) {
    const [y, m, d] = id.split('-').map(Number), list = data[id] || [], date = new Date(y, m - 1, d);
    const rows = list.map((e, i) => `<li><span>${pad(i + 1)}</span><span>${KINDS[e.k][0]}</span><span>${esc(e.t)}</span><button type="button" data-del="${i}" aria-label="Remove: ${esc(e.t)}">×</button></li>`).join('');
    return `<article class="label" aria-label="${d} ${MONTHS[m - 1]} ${y}">
      ${head(`TO-${y}-${pad(m)}${pad(d)}<br />${DAYS[(date.getDay() + 6) % 7].toUpperCase()}${pad(list.length)}-`, [...MADE.slice(0, 6), `${d} ${MONTHS[m - 1]} ${y}${id === todayIso() ? ' · Today' : ''}`])}
      ${list.length ? `<ol class="lb-list">${rows}</ol>` : '<p class="lb-empty">Nothing logged for this day yet.</p>'}
      <form class="lb-add"><select name="k" aria-label="Kind">${KINDS.map(([c, n], k) => `<option value="${k}">${c} ${n}</option>`).join('')}</select><input name="t" type="text" maxlength="140" placeholder="What did you do?" aria-label="What you did" autocomplete="off" required /><button type="submit">Add</button></form>
      ${note ? `<p class="lb-empty" role="alert">${note}</p>` : ''}
      ${care(new Set(list.map((e) => e.k)))}
      ${foot()}
    </article>`;
  }

  function summaryLabel() {
    const { y, m } = view, days = monthEntries(y, m), all = days.flatMap(([, l]) => l), total = all.length;
    const mix = KINDS.map(([c, n], k) => [c, n, all.filter((e) => e.k === k).length]).filter((r) => r[2]).sort((a, b) => b[2] - a[2]);
    return `<article class="label" aria-label="${MONTHS[m]} ${y} summary">
      ${head(`TO-${y}-${pad(m + 1)}SUM<br />D${pad(days.length)}-N${pad(total)}-`, [...MADE.slice(0, 6), `${MONTHS[m]} ${y} · Monthly summary`])}
      ${total ? `<p class="lb-stat">${total} ${total === 1 ? 'thing' : 'things'} done on ${days.length} of ${new Date(y, m + 1, 0).getDate()} days</p>
      <ul class="lb-mix">${mix.map(([c, n, v]) => `<li><span>${c}</span><span>${Math.round(v / total * 100)}%</span><span>${n} (${v})</span></li>`).join('')}</ul>
      ${days.map(([d, l]) => `<h4>${pad(d)} ${MONTHS[m].slice(0, 3).toUpperCase()}</h4><ol class="lb-list">${l.map((e, i) => `<li><span>${pad(i + 1)}</span><span>${KINDS[e.k][0]}</span><span>${esc(e.t)}</span></li>`).join('')}</ol>`).join('')}`
    : '<p class="lb-empty">Nothing was logged this month.</p>'}
      ${care(new Set(all.map((e) => e.k)))}
      ${foot()}
    </article>`;
  }

  function render(focus) {
    const kind = root.querySelector('.lb-add select')?.value; // the chosen kind outlives a redraw
    root.dataset.stage = stage;
    root.innerHTML = stage === 'folders' ? folders() : grid() + `<div class="cal-side">${open ? (open.summary ? summaryLabel() : dayLabel(open.day)) : '<p class="cal-hint">Pick a day to see its label and add what you did.</p>'}</div>`;
    note = '';
    const sel = root.querySelector('.lb-add select'); if (sel && kind) sel.value = kind;
    if (focus) root.querySelector(focus)?.focus({ preventScroll: true });
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !root.contains(b)) return;
    if (b.dataset.go !== undefined) {
      const g = +b.dataset.go, d = g ? new Date(view.y, view.m + g, 1) : today, was = stage;
      view = { y: d.getFullYear(), m: d.getMonth() }; open = g ? null : { day: todayIso() }; stage = 'month';
      render(`[data-go="${g}"]`);
      reveal(root.querySelectorAll(was === 'month' ? '.cal-day' : '.cal-bar, .cal-day, .cal-foot, .cal-side'), { y: 12, duration: 0.35, stagger: 0.012 });
    } else if (b.dataset.year) { view = { y: view.y + +b.dataset.year, m: view.m }; render(`[data-year="${b.dataset.year}"]`); reveal(root.querySelectorAll('.folder'), { stagger: 0.03 }); }
    else if (b.dataset.folder) {
      view = { y: view.y, m: +b.dataset.folder }; open = null; stage = 'month';
      render('[data-folders]');
      reveal(root.querySelectorAll('.cal-bar, .cal-day, .cal-foot, .cal-side'), { y: 12, duration: 0.35, stagger: 0.012 });
    } else if ('folders' in b.dataset) { stage = 'folders'; open = null; render(`[data-folder="${view.m}"]`); reveal(root.querySelectorAll('.folder'), { stagger: 0.03 }); }
    else if (b.dataset.day) { open = { day: b.dataset.day }; render(`[data-day="${b.dataset.day}"]`); reveal(root.querySelectorAll('.label'), { y: 14, duration: 0.4 }); }
    else if ('summary' in b.dataset) { open = { summary: true }; render('[data-summary]'); reveal(root.querySelectorAll('.label'), { y: 14, duration: 0.4 }); }
    else if (b.dataset.del !== undefined && open && open.day) {
      const gone = data[open.day][+b.dataset.del];
      load();
      const list = data[open.day] || [], at = list.findIndex((x) => gone && x.t === gone.t && x.k === gone.k);
      if (at >= 0) list.splice(at, 1);
      if (!list.length) delete data[open.day];
      save(); render('.lb-add input');
    }
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!open || !open.day) return;
    const f = new FormData(e.target), t = String(f.get('t')).trim(), k = +f.get('k');
    if (!t) return;
    load();
    (data[open.day] ||= []).push({ t, k });
    save(); render('.lb-add input');
  });

  // keep "today" right when the date changes while the page is open
  const roll = () => { const d = now(); if (d.toDateString() !== today.toDateString()) { today = d; render(); } };
  setInterval(roll, 30000);
  document.addEventListener('visibilitychange', roll);
  addEventListener('storage', (e) => { if (e.key === KEY && !root.querySelector('.lb-add input')?.value) { load(); render(); } });

  render();
}
