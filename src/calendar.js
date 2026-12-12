// The calendar: a month grid that tracks today, a clothing-label style page for each day listing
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

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icon = (k, off) => `<svg viewBox="0 0 24 24" class="${off ? 'is-off' : ''}" role="img" aria-label="${KINDS[k][1]}${off ? ', none' : ''}"><title>${KINDS[k][1]}${off ? ': none' : ''}</title>${KINDS[k][2]}${off ? '<path d="M2 2l20 20M22 2L2 22"/>' : ''}</svg>`;

export function createCalendar(root, { now = () => new Date() } = {}) {
  let data = {};
  // read again before every change, so an edit made in another tab is not overwritten
  const load = () => { try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* keep what is in memory */ } };
  load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { note = 'This browser would not save that change.'; load(); } }; // show what is really stored
  let today = now(), note = '';
  let view = { y: today.getFullYear(), m: today.getMonth() }, open = null; // open: { day } or { summary: true }
  const todayIso = () => iso(today.getFullYear(), today.getMonth(), today.getDate());
  const ended = (y, m) => y < today.getFullYear() || (y === today.getFullYear() && m < today.getMonth());
  const monthEntries = (y, m) => {
    const out = [], n = new Date(y, m + 1, 0).getDate();
    for (let d = 1; d <= n; d++) { const list = data[iso(y, m, d)]; if (list && list.length) out.push([d, list]); }
    return out;
  };

  function grid() {
    const { y, m } = view, first = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
    let cells = DAYS.map((d) => `<span class="cal-dow">${d}</span>`).join('') + '<span></span>'.repeat(first);
    for (let d = 1; d <= n; d++) {
      const id = iso(y, m, d), count = (data[id] || []).length;
      const cls = ['cal-day', count ? 'has' : '', id === todayIso() ? 'is-today' : '', open && open.day === id ? 'is-open' : ''].join(' ');
      cells += `<button type="button" class="${cls}" data-day="${id}" aria-label="${d} ${MONTHS[m]} ${y}${id === todayIso() ? ', today' : ''}, ${count} ${count === 1 ? 'entry' : 'entries'}"><b>${d}</b>${id === todayIso() ? '<i>Today</i>' : ''}${count ? `<em>${count}</em>` : ''}</button>`;
    }
    const done = ended(y, m), next = new Date(y, m + 1, 1);
    return `<div class="cal-month">
      <div class="cal-bar"><button type="button" class="cal-nav" data-go="-1" aria-label="Previous month">←</button><h3>${MONTHS[m]} <span>${y}</span></h3><button type="button" class="cal-nav" data-go="1" aria-label="Next month">→</button><button type="button" class="cal-nav cal-now" data-go="0">Today</button></div>
      <div class="cal-grid">${cells}</div>
      <div class="cal-foot"><button type="button" class="btn ${open && open.summary ? 'is-active' : ''}" data-summary ${done ? '' : 'disabled'}>${MONTHS[m]} summary</button><span>${done ? `${monthEntries(y, m).reduce((a, [, l]) => a + l.length, 0)} things logged this month.` : `The summary opens on 1 ${MONTHS[next.getMonth()]}, once ${MONTHS[m]} has ended.`}</span></div>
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
    root.innerHTML = grid() + `<div class="cal-side">${open ? (open.summary ? summaryLabel() : dayLabel(open.day)) : '<p class="cal-hint">Pick a day to see its label and add what you did.</p>'}</div>`;
    note = '';
    const sel = root.querySelector('.lb-add select'); if (sel && kind) sel.value = kind;
    if (focus) root.querySelector(focus)?.focus({ preventScroll: true });
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !root.contains(b)) return;
    if (b.dataset.go !== undefined) {
      const g = +b.dataset.go, d = g ? new Date(view.y, view.m + g, 1) : today;
      view = { y: d.getFullYear(), m: d.getMonth() }; open = g ? null : { day: todayIso() };
      render(`[data-go="${g}"]`);
    } else if (b.dataset.day) { open = { day: b.dataset.day }; render(`[data-day="${b.dataset.day}"]`); }
    else if ('summary' in b.dataset) { open = { summary: true }; render('[data-summary]'); }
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

  open = { day: todayIso() };
  render();
}
