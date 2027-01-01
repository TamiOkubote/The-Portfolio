import { reveal } from './pages.js';
import { STATUS, readPage, putStrip } from './planner.js';
import { fetchState, pushState, sendLink, onOwner, signOut, uploadStrip, stripUrl, dropStrip, removeStripLocal, removeStripRemote } from './store.js';
import { OWNER } from './config.js';

// The calendar, laid out as a small desktop: an overview with the goals being worked towards and the year at a glance, a folder for each month, a month grid that tracks today, a clothing-label style page for each day listing
// what was done, and a summary label for every month that has ended. Supabase is the source of truth;
// localStorage keeps the last available copy for offline viewing.
const KEY = 'tami-calendar-v1', GOALS = 'tami-goals-v1', SYNC_KEY = 'tami-sync-pending', YEAR = 2027;
const SEED_KEY = 'tami-goals-seeded-2027';
const RESOLUTIONS = [
  { n: 'Neetcode problems', t: 250, text: 'Complete and understand all 250 Neetcode Problems' },
  { n: 'Hackathons', t: 6, text: 'Do 6 hackathons, including 1 abroad' },
  { n: 'Hackathon wins', t: 1, text: 'Win 1 hackathon' },
  { n: 'Courses', t: 2, text: 'Complete AI Engineering and Computer Architecture courses' },
  { n: '1:1 average', t: 2, text: 'Average 1:1 in the first year of university and for the first term of the second year' },
  { n: 'Books', t: 5, text: 'Finish reading 5 books' },
  { n: 'Advent of Code puzzles', t: 12, text: 'Attempt all Advent of Code questions' },
  { n: 'Personal project', t: 1, text: 'Complete and present 1 personal project (outside of university and hackathons)' },
  { n: 'Research', t: 1, text: "Conduct some form of research, whether it's a guided program, or university research" },
  { n: 'Equity derivatives', t: 1, text: 'Learn up about equity derivatives and option theory' },
];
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
const shown = new Map();
let shownInitialized = false;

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

// heat of a day by how much was logged: red for nothing, through orange and yellow, to deeper green
// a task from a planner page counts in full when done, half when partly done and not at all when not done
const done = (list) => list.reduce((a, e) => a + (e.s === undefined || e.s === 2 ? 1 : e.s / 2), 0);
const heat = (list) => Math.min(Math.ceil(done(list)), 5);
// an entry is typed text, or a strip of handwriting cut from a planner page (filled in after drawing)
const name = (e) => e.t || 'Handwritten task';
const show = (e) => e.t ? esc(e.t) : `<img class="strip" data-strip="${e.i}" alt="Handwritten task" />`;
const mark = (e) => e.s === undefined ? '' : `<i class="st" data-s="${e.s}" title="${STATUS[e.s]}"></i>`;
const tally = (list) => [2, 1, 0].map((v) => [STATUS[v], list.filter((e) => e.s === v).length]).filter((r) => r[1]).map(([n, c]) => `${c} ${n.toLowerCase()}`).join(' · ');
const HEAT = ['Nothing', '1', '2', '3', '4', '5 or more'];
const share = (g) => Math.min(g.c / g.t, 1);
const pct = (v) => `${Math.floor(v * 100 + 1e-9)}%`; // rounded down, so only a finished goal reads 100%
const win = (title, body, cls = '') => `<section class="os-win ${cls}" aria-label="${title}"><header class="os-bar"><i></i><i></i><i></i><span>${title}</span></header><div class="os-body">${body}</div></section>`;
// a ridge in thin lines with the sun over its summit, and a marker as far up the climb as the goals have got
function mountain(v) {
  const W = 640, H = 210, top = 0.66;
  const ridge = (x, j) => {
    const peak = (c, w, h) => h * Math.exp(-(((x - c) / w) ** 2));
    return (peak(top, 0.13, 1) + peak(0.36, 0.12, 0.5) + peak(0.9, 0.09, 0.42) + peak(0.14, 0.1, 0.24) + 0.035 * Math.sin(x * 47 + j * 1.7) + 0.02 * Math.sin(x * 113 + j)) * (1 - j * 0.045);
  };
  const Y = (x, j = 0) => H - 14 - ridge(x, j) * 132 + j * 5.5;
  let lines = '';
  for (let j = 0; j < 13; j++) { let d = ''; for (let i = 0; i <= 128; i++) d += `${i ? 'L' : 'M'}${(i / 128 * W).toFixed(1)} ${Y(i / 128, j).toFixed(1)}`; lines += `<path d="${d}" opacity="${(0.85 - j * 0.055).toFixed(2)}"/>`; }
  const x = 0.05 + (top - 0.05) * v, cx = x * W, cy = Y(x), sx = top * W, sy = Y(top) - 26;
  return `<svg class="ov-mount" viewBox="0 0 ${W} ${H}" role="img" aria-label="${pct(v)} of the way to the summit"><g fill="none" stroke="#dfe6f2" stroke-width=".8">${lines}</g>
    <path d="M${(sx - 150).toFixed(1)} ${H - 30} A150 150 0 0 1 ${(sx + 150).toFixed(1)} ${H - 30}" fill="none" stroke="#e9f26b" stroke-width=".8" stroke-dasharray="2 5" opacity=".7"/>
    <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="22" fill="#e9f26b" opacity=".16"/><circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="8" fill="#e9f26b"/>
    <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="#e9f26b" stroke="#0b0d12" stroke-width="1.5"/><text x="${(cx - 9).toFixed(1)}" y="${(cy - 10).toFixed(1)}" text-anchor="end" fill="#e9f26b" font-size="13" font-weight="700">${pct(v)}</text></svg>`;
}

export function createCalendar(root, { now = () => new Date() } = {}) {
  let data = {};
  let goals = [], editing = null;
  let today = now(), note = '', countedMessage = '', menuBump = null, menuTimer = 0, fresh = false, formDay = null;
  let ownerSession = false, remoteReady = false, ownerOpen = false, ownerEmail = '', ownerMessage = '', saveStatus = '', remoteState = null;
  let writeQueue = Promise.resolve();
  const dirty = new Map();
  const checkRemote = new Set();
  const lastUpdatedAt = { calendar: null, goals: null };
  let restoredPending = { keys: [], strips: [], drops: [] };
  try {
    const value = JSON.parse(localStorage.getItem(SYNC_KEY) || '{}');
    restoredPending = {
      keys: Array.isArray(value.keys) ? value.keys.filter((key) => key === 'calendar' || key === 'goals') : [],
      strips: Array.isArray(value.strips) ? value.strips.filter((id) => typeof id === 'string' && id) : [],
      drops: Array.isArray(value.drops) ? value.drops.filter((id) => typeof id === 'string' && id) : [],
    };
  } catch { /* no pending local sync state */ }
  const pendingKeys = new Set(restoredPending.keys);
  const pendingStrips = new Set(restoredPending.strips);
  const pendingDrops = new Set(restoredPending.drops);
  const canEdit = () => ownerSession && remoteReady;
  const hasPending = () => pendingKeys.size > 0 || pendingStrips.size > 0 || pendingDrops.size > 0;
  const persistPending = () => {
    try { localStorage.setItem(SYNC_KEY, JSON.stringify({ keys: [...pendingKeys], strips: [...pendingStrips], drops: [...pendingDrops] })); } catch {}
  };
  const clearPendingKey = (key) => { pendingKeys.delete(key); dirty.delete(key); checkRemote.delete(key); persistPending(); };
  const clearPendingStrip = (id) => { pendingStrips.delete(id); persistPending(); };
  const queueStrip = (id) => { if (id) { pendingStrips.add(id); persistPending(); } };
  const clearPendingDrop = (id) => { pendingDrops.delete(id); persistPending(); };
  const queueDrop = (id) => { if (id) { pendingDrops.add(id); persistPending(); } };
  const updateSyncStatus = () => {
    const status = root.querySelector('.os-sync-status');
    if (status) status.textContent = saveStatus;
  };
  const persistDirty = () => {
    if (!canEdit() || !hasPending()) return;
    saveStatus = 'Saving…';
    updateSyncStatus();
    writeQueue = writeQueue.catch(() => {}).then(async () => {
      if (!canEdit() || !hasPending()) return;
      let updatedElsewhere = false;
      for (const id of [...pendingStrips]) {
        const uploaded = await uploadStrip(id);
        if (uploaded || uploaded === null) clearPendingStrip(id);
      }
      if (pendingDrops.size && !pendingKeys.has('calendar')) await processDrops();
      if (checkRemote.size) {
        const checking = new Map(dirty);
        const state = await fetchState();
        if (!state) {
          saveStatus = 'Not saved — will retry';
          updateSyncStatus();
          return;
        }
        const changedDuringCheck = dirty.size !== checking.size || [...checking].some(([key, value]) => dirty.get(key) !== value);
        if (changedDuringCheck) return;
        const stale = ['calendar', 'goals'].some((key) => {
          const latest = state.updatedAt?.[key], seen = lastUpdatedAt[key];
          return latest && (!seen || Date.parse(latest) > Date.parse(seen));
        });
        if (stale) {
          adoptRemoteState(state, true);
          for (const key of ['calendar', 'goals']) {
            pendingKeys.delete(key);
            dirty.delete(key);
            checkRemote.delete(key);
          }
          persistPending();
          updatedElsewhere = true;
          await processDrops();
          render();
        } else {
          for (const key of ['calendar', 'goals']) {
            if (state.updatedAt?.[key]) lastUpdatedAt[key] = state.updatedAt[key];
            checkRemote.delete(key);
          }
        }
      }
      if (!updatedElsewhere) for (const [key, value] of [...dirty]) {
        if (key === 'calendar' && pendingStrips.size) continue;
        const updatedAt = new Date().toISOString();
        const ok = await pushState(key, value, updatedAt);
        if (ok && dirty.get(key) === value) {
          clearPendingKey(key);
          lastUpdatedAt[key] = updatedAt;
          if (remoteState) {
            remoteState[key] = value;
            remoteState.updatedAt ||= { calendar: null, goals: null };
            remoteState.updatedAt[key] = updatedAt;
          }
          if (key === 'calendar') await processDrops();
        }
        if (!ok) break;
      }
      saveStatus = hasPending() ? 'Not saved — will retry' : updatedElsewhere ? 'Updated from another device — make your change again' : 'Saved';
      updateSyncStatus();
    }).catch(() => {
      saveStatus = 'Not saved — will retry';
      updateSyncStatus();
    });
  };
  const queueState = (key, value) => {
    if (!canEdit()) return;
    if (!pendingKeys.has(key)) checkRemote.add(key);
    dirty.set(key, JSON.parse(JSON.stringify(value)));
    pendingKeys.add(key);
    persistPending();
    persistDirty();
  };
  // read again before every change, so an edit made in another tab is not overwritten
  const load = () => { try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* keep what is in memory */ } };
  load();
  const validGoals = (g) => Array.isArray(g) ? g.filter((x) => x && typeof x.n === 'string' && x.t >= 1 && x.c >= 0) : [];
  const loadGoals = () => { try { goals = validGoals(JSON.parse(localStorage.getItem(GOALS))); } catch { /* keep what is in memory */ } };
  loadGoals();
  // editing: the goal being changed, 'new', or nothing
  // the goal that was on screen, found again after re-reading: at its old place if it is still there, else by its values;
  // its count may have moved on in another tab, so name and target alone will do when nothing matches in full
  const same = (a, b) => a.n === b.n && a.t === b.t && a.c === b.c;
  const named = (a, b) => a.n === b.n && a.t === b.t;
  const whereIs = (was, i) => {
    if (!was) return -1;
    if (goals[i] && named(goals[i], was)) return i;
    const full = goals.findIndex((g) => same(g, was));
    return full >= 0 ? full : goals.findIndex((g) => named(g, was));
  };
  const saveGoals = () => {
    try { localStorage.setItem(GOALS, JSON.stringify(goals)); queueState('goals', goals); }
    catch { note = 'This browser would not save that change.'; loadGoals(); }
  };
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); queueState('calendar', data); }
    catch { note = 'This browser would not save that change.'; load(); }
  }; // show what is really stored
  const seedGoals = () => {
    try {
      if (localStorage.getItem(SEED_KEY)) return;
      let changed = false;
      RESOLUTIONS.forEach((resolution) => {
        const existing = goals.find((g) => g.n.toLowerCase() === resolution.n.toLowerCase());
        if (existing) {
          if (existing.text !== resolution.text) { existing.text = resolution.text; changed = true; }
        } else {
          goals.push({ n: resolution.n, t: resolution.t, c: 0, text: resolution.text });
          changed = true;
        }
      });
      if (changed) localStorage.setItem(GOALS, JSON.stringify(goals));
      localStorage.setItem(SEED_KEY, '1');
    } catch {}
  };
  seedGoals();
  for (const key of pendingKeys) dirty.set(key, JSON.parse(JSON.stringify(key === 'calendar' ? data : goals)));
  const cacheRemote = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const adoptRemoteState = (state, includePending = false) => {
    remoteState = state;
    remoteReady = true;
    for (const key of ['calendar', 'goals']) lastUpdatedAt[key] = state.updatedAt?.[key] || lastUpdatedAt[key];
    if (state.calendar !== undefined && (includePending || !pendingKeys.has('calendar'))) {
      data = state.calendar && typeof state.calendar === 'object' && !Array.isArray(state.calendar) ? state.calendar : {};
      cacheRemote(KEY, state.calendar);
    }
    if (state.goals !== undefined) {
      try { localStorage.setItem(SEED_KEY, '1'); } catch {}
      if (includePending || !pendingKeys.has('goals')) {
        goals = validGoals(state.goals);
        cacheRemote(GOALS, state.goals);
      }
    }
  };
  const processDrops = async () => {
    for (const id of [...pendingDrops]) {
      const referenced = Object.values(data).some((entries) => Array.isArray(entries) && entries.some((entry) => entry && entry.i === id));
      if (referenced || await removeStripRemote(id)) clearPendingDrop(id);
    }
  };
  let migratingOwner = false;
  const migrateOwner = async () => {
    if (!canEdit() || !remoteState || migratingOwner) return;
    migratingOwner = true;
    try {
      const ids = new Set(Object.values(data).flatMap((entries) => Array.isArray(entries) ? entries.map((entry) => entry && entry.i).filter(Boolean) : []));
      await Promise.all([...ids].map(async (id) => {
        const uploaded = await uploadStrip(id);
        if (uploaded) clearPendingStrip(id);
        else if (uploaded === false) queueStrip(id);
      }));
      if (remoteState.calendar === undefined) {
        remoteState.calendar = JSON.parse(JSON.stringify(data));
        queueState('calendar', data);
      }
      if (remoteState.goals === undefined) {
        seedGoals();
        remoteState.goals = JSON.parse(JSON.stringify(goals));
        queueState('goals', goals);
      }
      persistDirty();
    } finally {
      migratingOwner = false;
    }
  };
  const hydrateRemote = async () => {
    const state = await fetchState();
    if (state === null) {
      remoteReady = false;
      if (ownerSession && hasPending()) saveStatus = 'Not saved — will retry';
      render();
      return;
    }
    adoptRemoteState(state);
    render();
    if (ownerSession) await migrateOwner();
  };
  let view = { y: Math.max(today.getFullYear(), YEAR), m: today.getFullYear() < YEAR ? 0 : today.getMonth() }, open = null; // open: { day } or { summary: true }
  let stage = 'home'; // the overview, the year's 'folders', or one 'month'
  const todayIso = () => iso(today.getFullYear(), today.getMonth(), today.getDate());
  const ended = (y, m) => y < today.getFullYear() || (y === today.getFullYear() && m < today.getMonth());
  const monthEntries = (y, m) => {
    const out = [], n = new Date(y, m + 1, 0).getDate();
    for (let d = 1; d <= n; d++) { const list = data[iso(y, m, d)]; if (list && list.length) out.push([d, list]); }
    return out;
  };
  const datedEntries = (days, y, m) => days.flatMap(([d, list]) => list.map((entry, order) => ({ ...entry, d: iso(y, m, d), order })));
  const dateKey = (date) => iso(date.getFullYear(), date.getMonth(), date.getDate());
  const dateLabel = (date) => `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}`;
  const weekInfo = (date) => {
    const thursday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
    const year = thursday.getUTCFullYear(), week = Math.ceil(((thursday - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
    return { year, week };
  };
  const weekDays = (monday) => Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(monday); date.setDate(date.getDate() + offset);
    const id = dateKey(date), list = data[id] || [];
    return { date, id, list, entries: list.map((entry, order) => ({ ...entry, d: id, order })) };
  });
  const brief = (entries) => {
    if (!entries.length) return 'Nothing logged yet';
    const dayCount = new Set(entries.map((entry) => entry.d)).size;
    const parts = [`${entries.length} ${entries.length === 1 ? 'thing' : 'things'} on ${dayCount} ${dayCount === 1 ? 'day' : 'days'}`];
    const kinds = new Map();
    entries.forEach((entry) => { if (KINDS[entry.k]) kinds.set(entry.k, (kinds.get(entry.k) || 0) + 1); });
    const kindMix = [...kinds].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 2).map(([k, count]) => `${KINDS[k][1]} (${count})`);
    if (kindMix.length) parts.push(`mostly ${kindMix.join(' and ')}`);
    const gains = new Map();
    entries.forEach((entry) => {
      if (entry.g) gains.set(entry.g, (gains.get(entry.g) || 0) + Math.max(1, Math.floor(+entry.a || 1)));
    });
    if (gains.size) parts.push([...gains].sort((a, b) => b[1] - a[1]).map(([goal, count]) => `+${count} ${esc(goal)}`).join(', '));
    const highlights = entries.slice().sort((a, b) => b.d.localeCompare(a.d) || b.order - a.order).slice(0, 2).map((entry) => {
      const text = String(entry.t || name(entry)), short = text.length > 36 ? `${text.slice(0, 36)}…` : text;
      return `“${entry.t ? show({ ...entry, t: short }) : esc(short)}”`;
    });
    if (highlights.length) parts.push(highlights.join(', '));
    return parts.join(' · ');
  };

  function goalForm(g, i) {
    return `<form class="goal-form" data-i="${i}"><input name="n" type="text" maxlength="60" required placeholder="Goal, e.g. Neetcode problems" aria-label="Goal" value="${g ? esc(g.n) : ''}" autocomplete="off" /><label>Done <input name="c" type="number" min="0" max="999999" step="1" required value="${g ? g.c : 0}" /></label><label>Target <input name="t" type="number" min="1" max="999999" step="1" required value="${g ? g.t : ''}" /></label><button type="submit">${g ? 'Save' : 'Add goal'}</button><button type="button" data-goal-cancel>Cancel</button></form>`;
  }
  function goalsWin() {
    const all = goals.length ? goals.reduce((a, g) => a + share(g), 0) / goals.length : 0, met = goals.filter((g) => g.c >= g.t).length;
    const rows = goals.map((g, i) => canEdit() && editing === i ? `<li>${goalForm(g, i)}</li>` : `<li class="goal${g.c >= g.t ? ' is-met' : ''}">
      <p class="goal-name">${esc(g.n)}</p><p class="goal-count"><b>${g.c}</b>/${g.t}</p><p class="goal-pct">${pct(share(g))}</p>
      <div class="goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${g.t}" aria-valuenow="${Math.min(g.c, g.t)}" aria-label="${esc(g.n)}"><i style="width:${(share(g) * 100).toFixed(1)}%"></i></div>
      <p class="goal-state">${g.c >= g.t ? 'Completed' : g.c ? 'On the way' : 'Not started'}</p>
      ${canEdit() ? `<div class="goal-act"><button type="button" data-goal-step="-1" data-i="${i}" aria-label="One fewer: ${esc(g.n)}" ${g.c ? '' : 'disabled'}>−</button><button type="button" data-goal-step="1" data-i="${i}" aria-label="One more: ${esc(g.n)}">+</button><button type="button" data-goal-edit="${i}" aria-label="Edit: ${esc(g.n)}">Edit</button><button type="button" data-goal-del="${i}" aria-label="Remove: ${esc(g.n)}">×</button></div>` : ''}</li>`).join('');
    return win('Goals', `<div class="goal-head"><p class="goal-total"><b>${pct(all)}</b><span>${goals.length ? `${met} of ${goals.length} ${goals.length === 1 ? 'goal' : 'goals'} completed` : 'No goals chosen yet'}</span></p><div class="goal-bar is-all"><i style="width:${(all * 100).toFixed(1)}%"></i></div></div>
      ${rows ? `<ul class="goal-list">${rows}</ul>` : '<p class="goal-none">Choose what you are working towards. Each goal has a count and a target, and shows how far along it is.</p>'}
      ${canEdit() ? (editing === 'new' ? goalForm(null, 'new') : '<div class="goal-new"><button type="button" data-goal-new>+ Add a goal</button></div>') : ''}
      ${note ? `<p class="goal-none" role="alert">${note}</p>` : ''}`, 'os-goals');
  }
  function overview() {
    const { y } = view, all = goals.length ? goals.reduce((a, g) => a + share(g), 0) / goals.length : 0;
    const met = goals.filter((g) => g.c >= g.t).length;
    const goalBumps = new Map();
    goals.forEach((g) => {
      const previous = shown.get(g.n) ?? 0, bumped = shownInitialized && g.c > previous;
      const from = bumped ? previous : g.c;
      goalBumps.set(g.n, { from, bumped, diff: g.c - from });
      shown.set(g.n, g.c);
    });
    shownInitialized = true;
    const lastLine = (last) => {
      if (!last) return '';
      const [, lm, ld] = last.d.split('-').map(Number);
      const fullText = String(last.t || ''), text = fullText.slice(0, 40);
      return `<p class="ov-last">+${last.a} on ${ld} ${MONTHS[lm - 1].slice(0, 3)}${text ? ` · ${esc(text)}${fullText.length > 40 ? '…' : ''}` : ''}</p>`;
    };
    const objectiveTiles = goals.map((g) => {
      const { from, bumped, diff } = goalBumps.get(g.n);
      return `<article class="ov-tile${g.c >= g.t ? ' is-met' : ''}${bumped ? ' is-bumped' : ''}"${bumped ? ` data-from="${from}" data-to="${g.c}" data-diff="${g.c - from}"` : ''}>
        <div class="ov-measure"><b class="ov-count">${from}</b><span>/${g.t}</span>${bumped ? `<i>+${diff}</i>` : ''}</div>
        <p class="ov-name">${esc(g.n)}</p><div class="goal-bar"><i style="width:${(share(g) * 100).toFixed(1)}%"></i></div>
        ${g.c >= g.t ? '<p class="ov-state">Completed</p>' : ''}${lastLine(g.last)}
      </article>`;
    }).join('');
    const objectives = goals.length
      ? `<div class="ov-obj"><h4>Objectives · ${met} of ${goals.length} completed</h4><div class="ov-obj-list">${objectiveTiles}</div></div>`
      : `<div class="ov-obj ov-obj-empty"><p>No objectives yet</p>${canEdit() ? '<button type="button" data-goal-new>+ Add an objective</button>' : ''}</div>`;
    const resolutionRows = goals.map((g, index) => {
      const { from, bumped, diff } = goalBumps.get(g.n), completed = g.c >= g.t;
      const text = typeof g.text === 'string' && g.text.trim() ? g.text : g.n;
      return `<li class="ov-resolution${completed ? ' is-met' : ''}${bumped ? ' is-bumped' : ''}"${bumped ? ` data-from="${from}" data-to="${g.c}" data-diff="${diff}"` : ''}>
        <span class="ov-resolution-number">${index + 1}</span>
        <div class="ov-resolution-copy">
          <div class="ov-resolution-top"><p class="ov-resolution-text">${esc(text)}</p>
            <div class="ov-resolution-measure"><span><b class="ov-count">${from}</b> / ${g.t}</span>${bumped ? `<i>+${diff}</i>` : ''}${completed ? '<strong class="ov-resolution-done">✓ Done</strong>' : ''}</div>
          </div>
          <div class="goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${g.t}" aria-valuenow="${Math.min(g.c, g.t)}" aria-label="${esc(g.n)}"><i style="width:${(share(g) * 100).toFixed(1)}%"></i></div>
          ${lastLine(g.last)}
        </div>
      </li>`;
    }).join('');
    const resolutions = win('2027 goals', `<div class="ov-resolutions">
      <div class="ov-resolutions-head"><h3>2027 goals</h3><span>${met} of ${goals.length} done</span>${canEdit() ? '<button type="button" data-goals-editor>Edit goals</button>' : ''}</div>
      ${resolutionRows ? `<ol class="ov-resolution-list">${resolutionRows}</ol>` : '<p class="goal-none">No goals yet</p>'}
    </div>`, 'os-resolutions');
    const monthData = MONTHS.map((name, m) => {
      const days = monthEntries(y, m), entries = datedEntries(days, y, m);
      return { name, m, days, entries, count: entries.length };
    });
    const yearEntries = monthData.flatMap((month) => month.entries);
    const active = monthData.reduce((count, month) => count + month.days.length, 0);
    const busiest = monthData.reduce((best, month) => month.count > best.count ? month : best, { count: 0 });
    const yearSummary = `${y} so far: ${brief(yearEntries)}${yearEntries.length ? ` · Busiest month: ${busiest.name} (${busiest.count})` : ''}`;
    // one block a month, each laid out as a calendar: weekdays across, Monday first
    let rows = '';
    monthData.forEach(({ name, m, count }) => {
      const n = new Date(y, m + 1, 0).getDate(), first = (new Date(y, m, 1).getDay() + 6) % 7;
      let cells = '<span></span>'.repeat(first);
      for (let d = 1; d <= n; d++) {
        const id = iso(y, m, d), list = data[id] || [], ahead = id > todayIso();
        cells += `<button type="button" class="yr-d${id === todayIso() ? ' is-today' : ''}" data-day="${id}" data-heat="${ahead && !list.length ? 'ahead' : heat(list)}" title="${d} ${name}: ${list.length ? `${list.length} logged` : ahead ? 'not yet' : 'nothing'}" aria-label="${d} ${name} ${y}, ${list.length} ${list.length === 1 ? 'entry' : 'entries'}"></button>`;
      }
      rows += `<section class="yr-mo${y === today.getFullYear() && m === today.getMonth() ? ' is-now' : ''}"><button type="button" class="yr-m" data-folder="${m}" aria-label="Open ${name} ${y}">${name}<span>${count || ''}</span></button><div class="yr-days">${cells}</div></section>`;
    });
    const future = (m) => y > today.getFullYear() || (y === today.getFullYear() && m > today.getMonth());
    const monthRows = monthData.map(({ name, m, entries, count }) => `<button type="button" class="os-sum-row" data-month="${m}"><b>${name}</b><span>${future(m) && !count ? 'Not yet begun' : brief(entries)}</span></button>`).join('');
    return resolutions + goalsWin() + win(`${y} · Year at a glance`, `<div class="ov-hero"><div><h3 class="ov-year">${y}<i>.</i></h3><p>${yearEntries.length} ${yearEntries.length === 1 ? 'thing' : 'things'} logged on ${active} ${active === 1 ? 'day' : 'days'}</p><p class="ov-sum">${yearSummary}</p>
        <div class="cal-bar"><button type="button" class="cal-nav" data-year="-1" aria-label="Previous year">←</button><button type="button" class="cal-nav" data-year="1" aria-label="Next year">→</button><button type="button" class="cal-nav" data-go="0">Today</button><button type="button" class="cal-nav" data-folders>Months</button></div></div><div class="ov-summit">${objectives}${mountain(all)}</div></div>
      <div class="yr">${rows}</div>
      <p class="cal-key" aria-hidden="true">Less${HEAT.map((t, i) => `<i data-heat="${i}" title="${t}"></i>`).join('')}More</p>`, 'os-year')
      + win(`${y} · Month by month`, `<div class="os-sum-list">${monthRows}</div>`, 'os-sum');
  }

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
    return `<div class="cal-bar"><button type="button" class="cal-nav" data-year="-1" aria-label="Previous year">←</button><h3>${y}</h3><button type="button" class="cal-nav" data-year="1" aria-label="Next year">→</button><button type="button" class="cal-nav cal-now" data-go="0">Today</button>${canEdit() ? '<button type="button" class="cal-nav" data-import>Import planner page</button>' : ''}</div><div class="folders">${items}</div>`;
  }

  function grid() {
    const { y, m } = view, first = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
    // weeks run across and weekdays down, as on a contribution graph
    let cells = DAYS.map((d) => `<span class="cal-dow">${d}</span>`).join('') + '<span></span>'.repeat(first);
    for (let d = 1; d <= n; d++) {
      const id = iso(y, m, d), count = (data[id] || []).length, hot = heat(data[id] || []), ahead = id > todayIso();
      const cls = ['cal-day', id === todayIso() ? 'is-today' : '', open && open.day === id ? 'is-open' : ''].join(' ');
      cells += `<button type="button" class="${cls}" data-day="${id}" data-heat="${ahead && !count ? 'ahead' : hot}" title="${count ? `${count} ${count === 1 ? 'thing' : 'things'}` : ahead ? 'Not yet' : 'Nothing'} on ${d} ${MONTHS[m]}" aria-label="${d} ${MONTHS[m]} ${y}${id === todayIso() ? ', today' : ''}, ${count} ${count === 1 ? 'entry' : 'entries'}">${d}</button>`;
    }
    const done = ended(y, m), current = y === today.getFullYear() && m === today.getMonth(), next = new Date(y, m + 1, 1);
    const days = monthEntries(y, m), entries = datedEntries(days, y, m), total = entries.length;
    const feed = days.slice().reverse().map(([d, l]) => `<li><button type="button" data-day="${iso(y, m, d)}"><i data-heat="${heat(l)}"></i>${d} ${MONTHS[m].slice(0, 3)}<span>${l.length} ${l.length === 1 ? 'thing' : 'things'}</span></button><ul>${l.map((e) => `<li><span>${mark(e)}${KINDS[e.k][1]}</span>${show(e)}</li>`).join('')}</ul></li>`).join('');
    const firstMonday = new Date(y, m, 1);
    firstMonday.setDate(firstMonday.getDate() - ((firstMonday.getDay() + 6) % 7));
    const lastDay = new Date(y, m + 1, 0), weeks = [];
    for (let monday = new Date(firstMonday); monday <= lastDay; monday.setDate(monday.getDate() + 7)) {
      const start = new Date(monday), end = new Date(start); end.setDate(end.getDate() + 6);
      const daysOfWeek = weekDays(start), weekEntries = daysOfWeek.flatMap((day) => day.entries), { week } = weekInfo(start);
      const futureWeek = start > new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const summary = weekEntries.length ? brief(weekEntries) : futureWeek ? 'Not yet begun' : brief(weekEntries);
      const range = `${dateLabel(start)}–${dateLabel(end)}`;
      weeks.push(`<button type="button" class="cal-week-row${open && open.week === dateKey(start) ? ' is-active' : ''}" data-week="${dateKey(start)}"><b>Week ${pad(week)} · ${range}</b><span>${summary}</span></button>`);
    }
    const summaryName = current ? `${MONTHS[m]} so far` : `${MONTHS[m]} summary`;
    const summaryNote = done ? `Everything logged in ${MONTHS[m]}, in one label.` : current ? `Everything logged in ${MONTHS[m]} so far.` : `Opens on 1 ${MONTHS[next.getMonth()]}, once ${MONTHS[m]} has ended.`;
    return `<div class="cal-month">
      <div class="cal-bar"><button type="button" class="cal-nav" data-folders>← All months</button><button type="button" class="cal-nav" data-go="-1" aria-label="Previous month">←</button><button type="button" class="cal-nav" data-go="1" aria-label="Next month">→</button><button type="button" class="cal-nav cal-now" data-go="0">Today</button>${canEdit() ? '<button type="button" class="cal-nav" data-import>Import planner page</button>' : ''}</div>
      <h3>${total} ${total === 1 ? 'thing' : 'things'} logged in ${MONTHS[m]} ${y}</h3>
      <p class="cal-brief">${brief(entries)}</p>
      <div class="cal-card">
        <div class="cal-grid">${cells}</div>
        <p class="cal-key" aria-hidden="true">Less${HEAT.map((t, i) => `<i data-heat="${i}" title="${t}"></i>`).join('')}More</p>
      </div>
      <h3>Weeks</h3><div class="cal-weeks">${weeks.join('')}</div>
      <h3>Activity</h3>
      ${feed ? `<ol class="cal-feed">${feed}</ol>` : `<p class="cal-none">Nothing logged in ${MONTHS[m]} yet. Pick a day to add what you did.</p>`}
      <div class="cal-foot"><button type="button" class="${open && open.summary ? 'is-active' : ''}" data-summary ${done || current ? '' : 'disabled'}>${summaryName}</button><p>${summaryNote}</p></div>
    </div>`;
  }

  const head = (code, lines) => `<header><p class="lb-code">${code}</p><p class="lb-made">${lines.join('<br />')}</p></header>`;
  const foot = () => '<footer><p>Tami Okubote&nbsp; London<br />github.com/TamiOkubote</p><p class="lb-mark">Tami Okubote</p></footer>';
  const care = (used) => `<div class="lb-care">${KINDS.map((_, k) => icon(k, !used.has(k))).join('')}</div>`;

  function dayLabel(id) {
    const [y, m, d] = id.split('-').map(Number), list = data[id] || [], date = new Date(y, m - 1, d);
    // tasks from a planner page are grouped by how far they got; typed entries follow
    const row = (e, i) => `<li><span>${pad(i + 1)}</span><span>${KINDS[e.k][0]}</span><span>${show(e)}</span>${canEdit() ? `<button type="button" data-del="${i}" aria-label="Remove: ${esc(name(e))}">×</button>` : ''}</li>`;
    const marked = list.some((e) => e.s !== undefined);
    const rows = !marked ? `<ol class="lb-list">${list.map(row).join('')}</ol>` : [2, 1, 0, undefined].map((v) => {
      const part = list.map((e, i) => [e, i]).filter(([e]) => e.s === v);
      return part.length ? `<h4>${v === undefined ? 'LOGGED' : STATUS[v].toUpperCase()} · ${part.length}</h4><ol class="lb-list">${part.map(([e, i]) => row(e, i)).join('')}</ol>` : '';
    }).join('');
    return `<article class="label" aria-label="${d} ${MONTHS[m - 1]} ${y}">
      ${head(`TO-${y}-${pad(m)}${pad(d)}<br />${DAYS[(date.getDay() + 6) % 7].toUpperCase()}${pad(list.length)}-`, [...MADE.slice(0, 6), `${d} ${MONTHS[m - 1]} ${y}${id === todayIso() ? ' · Today' : ''}`])}
      ${list.length ? rows : '<p class="lb-empty">Nothing logged for this day yet.</p>'}
      ${canEdit() ? `<form class="lb-add"><select name="k" aria-label="Kind">${KINDS.map(([c, n], k) => `<option value="${k}">${c} ${n}</option>`).join('')}</select><input name="t" type="text" maxlength="140" placeholder="What did you do?" aria-label="What you did" autocomplete="off" required /><select name="g" aria-label="Counts towards"${goals.length ? '' : ' hidden'}><option value="">No objective</option>${goals.map((g) => `<option value="${esc(g.n)}">${esc(g.n)}</option>`).join('')}</select><input name="a" type="number" min="1" max="999" step="1" value="1" aria-label="How many"${goals.length ? '' : ' hidden'} disabled /><button type="submit">Add</button></form>` : ''}
      ${countedMessage ? `<p class="lb-counted">${esc(countedMessage)}</p>` : ''}
      ${canEdit() ? '<button type="button" class="lb-import" data-import>Import a planner page</button>' : ''}
      ${note ? `<p class="lb-empty" role="alert">${note}</p>` : ''}
      ${care(new Set(list.map((e) => e.k)))}
      ${foot()}
    </article>`;
  }

  function summaryLabel() {
    const { y, m } = view, days = monthEntries(y, m), all = days.flatMap(([, l]) => l), total = all.length;
    const current = y === today.getFullYear() && m === today.getMonth();
    const mix = KINDS.map(([c, n], k) => [c, n, all.filter((e) => e.k === k).length]).filter((r) => r[2]).sort((a, b) => b[2] - a[2]);
    return `<article class="label" aria-label="${MONTHS[m]} ${y} summary">
      ${head(`TO-${y}-${pad(m + 1)}SUM<br />D${pad(days.length)}-N${pad(total)}-`, [...MADE.slice(0, 6), `${MONTHS[m]} ${y} · ${current ? 'Month so far' : 'Monthly summary'}`])}
      ${total ? `<p class="lb-stat">${total} ${total === 1 ? 'thing' : 'things'} done on ${days.length} of ${new Date(y, m + 1, 0).getDate()} days</p>
      ${tally(all) ? `<p>${tally(all)}</p>` : ''}
      <ul class="lb-mix">${mix.map(([c, n, v]) => `<li><span>${c}</span><span>${Math.round(v / total * 100)}%</span><span>${n} (${v})</span></li>`).join('')}</ul>
      ${days.map(([d, l]) => `<h4>${pad(d)} ${MONTHS[m].slice(0, 3).toUpperCase()}</h4><ol class="lb-list">${l.map((e, i) => `<li><span>${pad(i + 1)}</span><span>${KINDS[e.k][0]}</span><span>${mark(e)}${show(e)}</span></li>`).join('')}</ol>`).join('')}`
    : '<p class="lb-empty">Nothing was logged this month.</p>'}
      ${care(new Set(all.map((e) => e.k)))}
      ${foot()}
    </article>`;
  }

  function weekLabel(id) {
    const [y, m, d] = id.split('-').map(Number), monday = new Date(y, m - 1, d), days = weekDays(monday);
    const entries = days.flatMap((day) => day.entries), active = days.filter((day) => day.list.length), info = weekInfo(monday);
    const sunday = new Date(monday); sunday.setDate(sunday.getDate() + 6);
    const range = `${dateLabel(monday)}–${dateLabel(sunday)}`;
    const lists = days.filter((day) => day.list.length).map(({ date, list }) => `<h4>${pad(date.getDate())} ${MONTHS[date.getMonth()].slice(0, 3).toUpperCase()}</h4><ol class="lb-list">${list.map((entry, i) => `<li><span>${pad(i + 1)}</span><span>${KINDS[entry.k][0]}</span><span>${mark(entry)}${show(entry)}</span></li>`).join('')}</ol>`).join('');
    return `<article class="label" aria-label="Week ${pad(info.week)} ${range} weekly summary">
      ${head(`TO-${info.year}-W${pad(info.week)}SUM<br />D${pad(active.length)}-N${pad(entries.length)}-`, [...MADE.slice(0, 6), `Week ${pad(info.week)} · ${range} · Weekly summary`])}
      ${entries.length ? `<p class="cal-brief">${brief(entries)}</p>${lists}` : '<p class="lb-empty">Nothing was logged this week.</p>'}
      ${care(new Set(entries.map((entry) => entry.k)))}
      ${foot()}
    </article>`;
  }

  function render(focus) {
    const kind = root.querySelector('.lb-add select')?.value; // the chosen kind outlives a redraw
    const stale = fresh || formDay !== (open && open.day); // a draft stays with its own day
    const draftInput = root.querySelector('.lb-add input[name="t"]');
    const draft = stale ? '' : draftInput?.value || '';
    const draftFocused = document.activeElement === draftInput;
    const objective = stale ? '' : root.querySelector('.lb-add select[name="g"]')?.value || '';
    const amount = stale ? '1' : root.querySelector('.lb-add input[name="a"]')?.value || '1';
    const objectiveTouched = !stale && root.querySelector('.lb-add')?.dataset.goalTouched === '1';
    fresh = false; formDay = open && open.day;
    root.dataset.stage = stage;
    const side = stage !== 'month' ? '' : open ? (open.summary ? summaryLabel() : open.week ? weekLabel(open.week) : dayLabel(open.day)) : '<p class="cal-hint">Pick a day to see its label and add what you did.</p>';
    const [, om, od] = open && open.day ? open.day.split('-').map(Number) : [];
    const [wy, wm, wd] = open && open.week ? open.week.split('-').map(Number) : [];
    const paneTitle = open && open.day ? `Day · ${od} ${MONTHS[om - 1]}` : open && open.week
      ? `Week ${pad(weekInfo(new Date(wy, wm - 1, wd)).week)}`
      : open && open.summary ? 'Summary' : 'Day';
    const desk = stage === 'home' ? overview() : stage === 'folders' ? win(`Months · ${view.y}`, folders(), 'os-files')
      : win(`${MONTHS[view.m]} ${view.y}`, grid(), 'os-month') + win(paneTitle, `<div class="cal-side">${side}</div>`, 'os-day');
    const app = (attr, name, on, path) => `<button type="button" ${attr} class="${on ? 'is-on' : ''}" title="${name}"><svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg><span>${name}</span></button>`;
    const met = goals.filter((g) => g.c >= g.t).length;
    const bump = menuBump && menuBump.until > Date.now() ? `<span class="os-obj-bump">+${menuBump.a} ${esc(menuBump.n)} → ${menuBump.c}/${menuBump.t}</span>` : '';
    const ownerControls = ownerSession
      ? `<span class="os-owner-label">${canEdit() ? 'Editing as owner ·' : 'Owner signed in · read-only'}</span><button type="button" class="os-owner-signout" data-owner-signout>Sign out</button><span class="os-sync-status" aria-live="polite">${esc(saveStatus)}</span>`
      : `<div class="os-auth"><button type="button" data-owner-open>Owner sign in</button>${ownerOpen ? `<div class="os-owner-popover"><form class="os-owner-form"><label>Email <input type="email" name="email" autocomplete="email" required value="${esc(ownerEmail)}" /></label><button type="submit">Email me a link</button>${ownerMessage ? `<p role="status">${esc(ownerMessage)}</p>` : ''}</form></div>` : ''}</div>`;
    const importApp = canEdit() ? app('data-import', 'Import', false, '<path d="M12 4v11m0 0l-4-4m4 4l4-4M4 20h16"/>') : '';
    root.innerHTML = `<div class="os"><div class="os-menu"><b>Tami OS</b><span>Calendar</span><span class="os-obj">Objectives ${met}/${goals.length}</span>${bump}<span class="os-date">${DAYS[(today.getDay() + 6) % 7]} ${today.getDate()} ${MONTHS[today.getMonth()].slice(0, 3)} ${today.getFullYear()}</span>${ownerControls}</div>
      <div class="os-desk" data-stage="${stage}">${desk}</div>
      <nav class="os-dock" aria-label="Calendar views">${app('data-home', 'Overview', stage === 'home', '<path d="M3 20l6-10 4 6 3-4 5 8z"/><circle cx="17" cy="6" r="2"/>')}${app('data-folders', 'Months', stage === 'folders', '<path d="M3 6h6l2 3h10v10H3z"/>')}${app('data-go="0"', 'Today', stage === 'month', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>')}${importApp}</nav></div>`;
    note = ''; countedMessage = '';
    const sel = root.querySelector('.lb-add select[name="k"]'); if (sel && kind) sel.value = kind;
    const nextDraftInput = root.querySelector('.lb-add input[name="t"]');
    if (nextDraftInput) nextDraftInput.value = draft;
    const objectiveSelect = root.querySelector('.lb-add select[name="g"]'), amountInput = root.querySelector('.lb-add input[name="a"]');
    if (objectiveSelect) { objectiveSelect.value = objective; amountInput.value = amount; amountInput.disabled = !objectiveSelect.value; root.querySelector('.lb-add').dataset.goalTouched = objectiveTouched ? '1' : ''; }
    if (root.querySelector('.ov-obj-list')) {
      root.querySelectorAll('.ov-tile.is-bumped, .ov-resolution.is-bumped').forEach((item) => {
        const count = item.querySelector('.ov-count'), from = +item.dataset.from, to = +item.dataset.to, start = performance.now();
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { count.textContent = to; return; }
        const tick = (now) => {
          const progress = Math.min(1, (now - start) / 700), eased = 1 - (1 - progress) ** 3;
          count.textContent = Math.round(from + (to - from) * eased);
          if (progress < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }
    if (bump && !menuTimer) menuTimer = setTimeout(() => { menuBump = null; root.querySelector('.os-obj-bump')?.remove(); menuTimer = 0; }, Math.max(0, menuBump.until - Date.now()));
    if (focus) root.querySelector(focus)?.focus({ preventScroll: true });
    else if (draftFocused && nextDraftInput) {
      nextDraftInput.focus({ preventScroll: true });
      nextDraftInput.setSelectionRange(draft.length, draft.length);
    }
    root.querySelectorAll('img[data-strip]').forEach(async (im) => {
      const u = await stripUrl(im.dataset.strip).catch(() => null);
      if (u) im.src = u; else im.replaceWith('Handwritten task (its photo is not in this browser)');
    });
  }

  // ---- a planner page, from a photo or the camera, cut into tasks to add to a day
  function openImport(day, back) {
    if (!canEdit()) return;
    const box = document.createElement('div');
    box.className = 'cal-import'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Import a planner page');
    box.innerHTML = `<div class="ci-box">
      <header><h3>Import a planner page</h3><button type="button" data-close aria-label="Close">×</button></header>
      <p>Use a page where each task starts with a coloured dot: <i class="st" data-s="2"></i> green for fully done, <i class="st" data-s="1"></i> yellow for partly done, <i class="st" data-s="0"></i> red for not done. The handwriting is kept as a picture; type a task out if you want it as text.</p>
      <div class="ci-src"><label class="ci-file">Upload a photo<input type="file" accept="image/*" /></label><button type="button" data-cam>Use the camera</button></div>
      <div class="ci-cam" hidden><video muted playsinline></video><div><button type="button" data-snap>Take the photo</button><button type="button" data-camoff>Cancel</button></div></div>
      <p class="ci-msg" role="status"></p>
      <form class="ci-result" hidden>
        <div class="ci-head"></div>
        <div class="ci-meta"><label>Day <input type="date" name="day" required /></label><label>Kind <select name="k">${KINDS.map(([c, n], k) => `<option value="${k}">${c} ${n}</option>`).join('')}</select></label><button type="button" data-all="1">Select all</button><button type="button" data-all="0">Select none</button></div>
        <ol class="ci-tasks"></ol>
        <button type="submit">Add to the calendar</button>
      </form></div>`;
    const $ = (q) => box.querySelector(q), msg = $('.ci-msg'), form = $('.ci-result'), list = $('.ci-tasks'), video = $('video');
    const outside = [...document.querySelectorAll('body > header, main')];
    let stream = null, tasks = [], adding = false;
    const camOff = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; $('.ci-cam').hidden = true; };
    const close = () => { camOff(); removeEventListener('keydown', onKey, true); outside.forEach((el) => { el.inert = false; }); box.remove(); (back && back.isConnected ? back : root.querySelector('[data-import]'))?.focus({ preventScroll: true }); };
    const count = () => { const n = list.querySelectorAll('input[type=checkbox]:checked').length, b = form.querySelector('[type=submit]'); b.textContent = `Add ${n} ${n === 1 ? 'task' : 'tasks'} to the calendar`; b.disabled = !n; };
    function found(source) {
      let page;
      try { page = readPage(source); } catch { page = { tasks: [] }; }
      tasks = page.tasks; list.textContent = ''; $('.ci-head').textContent = '';
      form.hidden = !tasks.length;
      msg.textContent = tasks.length ? `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'} found. Untick any you do not want, and check each status.` : 'No coloured dots were found on that picture. Mark each task with a green, yellow or red dot and try again in good light.';
      if (!tasks.length) { $('.ci-file input').focus({ preventScroll: true }); return; }
      if (page.head) $('.ci-head').append(page.head);
      form.elements.day.value = day;
      tasks.forEach((t, i) => {
        const li = document.createElement('li');
        li.innerHTML = `<input type="checkbox" checked aria-label="Keep task ${i + 1}" /><div><select aria-label="Status of task ${i + 1}">${[2, 1, 0].map((v) => `<option value="${v}"${v === t.s ? ' selected' : ''}>${STATUS[v]}</option>`).join('')}</select><input type="text" maxlength="140" placeholder="Type it out (optional)" aria-label="Text of task ${i + 1}" autocomplete="off" /></div>`;
        li.dataset.s = t.s; li.querySelector('div').prepend(t.strip);
        list.append(li);
      });
      count(); form.elements.day.focus({ preventScroll: true });
    }
    // caught before the hand control's own Escape, which would switch the camera off
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); }
      if (e.key !== 'Tab') return;
      // Tab stays inside the panel; the hand-control panel beside it is still there for the hands
      const stops = [...box.querySelectorAll('button, input, select')].filter((el) => el.tabIndex >= 0 && !el.disabled && el.getClientRects().length), at = stops.indexOf(document.activeElement);
      const to = at < 0 ? (e.shiftKey ? stops.length - 1 : 0) : at === 0 && e.shiftKey ? stops.length - 1 : at === stops.length - 1 && !e.shiftKey ? 0 : -1;
      if (to >= 0) { e.preventDefault(); stops[to].focus({ preventScroll: true }); }
    };
    addEventListener('keydown', onKey, true);
    box.addEventListener('change', (e) => {
      if (e.target.type === 'checkbox') count();
      if (e.target.matches('.ci-tasks select')) e.target.closest('li').dataset.s = e.target.value;
      if (e.target.type !== 'file' || !e.target.files[0]) return;
      const im = new Image(), url = URL.createObjectURL(e.target.files[0]);
      im.onload = () => { found(im); URL.revokeObjectURL(url); };
      im.onerror = () => { tasks = []; list.textContent = ''; form.hidden = true; msg.textContent = 'That file could not be opened as a picture.'; URL.revokeObjectURL(url); };
      im.src = url; e.target.value = '';
    });
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) { if (e.target === box) close(); return; }
      if ('close' in b.dataset) close();
      else if ('camoff' in b.dataset) camOff();
      else if (b.dataset.all) { list.querySelectorAll('input[type=checkbox]').forEach((c) => { c.checked = b.dataset.all === '1'; }); count(); }
      else if ('snap' in b.dataset) { if (video.videoWidth) { found(video); camOff(); } }
      else if ('cam' in b.dataset) {
        try {
          msg.textContent = 'Waiting for camera permission…';
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
          if (!box.isConnected) { camOff(); return; }
          video.srcObject = stream; $('.ci-cam').hidden = false; await video.play();
          msg.textContent = 'Hold the page flat so it fills the picture, then take the photo.';
          $('[data-snap]').focus({ preventScroll: true });
        } catch { camOff(); msg.textContent = 'The camera could not be opened. Upload a photo instead.'; }
      }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!canEdit()) { close(); return; }
      const to = form.elements.day.value, k = +form.elements.k.value; if (!to || adding) return;
      const add = [], kept = [];
      adding = true; // a second press while the pictures are still being kept must not add the tasks again
      try {
        for (const [i, li] of [...list.children].entries()) {
          if (!li.querySelector('input[type=checkbox]').checked) continue;
          const t = li.querySelector('input[type=text]').value.trim(), entry = { t, k, s: +li.querySelector('select').value };
          if (!t) {
            entry.i = await putStrip(tasks[i].strip);
            kept.push(entry.i);
            if (await uploadStrip(entry.i) === false) queueStrip(entry.i);
          }
          add.push(entry);
        }
      } catch { kept.forEach((id) => { clearPendingStrip(id); void dropStrip(id); }); msg.textContent = 'This browser would not keep the pictures of the handwriting. Type each task out and add again.'; return; } finally { adding = false; }
      load();
      (data[to] ||= []).push(...add);
      save();
      if (note) { kept.forEach((id) => { clearPendingStrip(id); void dropStrip(id); }); msg.textContent = note; note = ''; return; }
      const [y, m] = to.split('-').map(Number);
      view = { y, m: m - 1 }; open = { day: to }; stage = 'month';
      close(); render(`[data-day="${to}"]`);
      reveal(root.querySelectorAll('.label'), { y: 14, duration: 0.4 });
    });
    outside.forEach((el) => { el.inert = true; });
    document.body.append(box);
    $('.ci-file input').focus({ preventScroll: true });
  }

  root.addEventListener('input', (e) => {
    if (!e.target.matches('.lb-add input[name="t"]')) return;
    const form = e.target.form, select = form.elements.g;
    if (form.dataset.goalTouched === '1') return;
    loadGoals();
    const text = e.target.value.toLowerCase();
    const match = goals.find((g) => {
      const word = g.n.split(/\s+/).map((part) => part.replace(/[^\p{L}]/gu, '')).find((part) => part.length >= 4)?.toLowerCase().replace(/s$/, '');
      return word && new RegExp(`(^|[^\\p{L}\\p{N}])${word}`, 'u').test(text);
    });
    const next = match ? match.n : '';
    if (select.value !== next) form.elements.a.value = '1';
    select.value = next;
    form.elements.a.disabled = !select.value;
  });
  root.addEventListener('change', (e) => {
    if (e.target.matches('.lb-add select[name="g"]')) {
      e.target.form.dataset.goalTouched = '1';
      e.target.form.elements.a.disabled = !e.target.value;
    }
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !root.contains(b)) return;
    if ('ownerOpen' in b.dataset) { ownerOpen = !ownerOpen; ownerMessage = ''; render(ownerOpen ? '.os-owner-form input' : undefined); return; }
    if ('ownerSignout' in b.dataset) { void signOut(); return; }
    if (!canEdit() && ('goalNew' in b.dataset || 'goalEdit' in b.dataset || 'goalCancel' in b.dataset || 'goalStep' in b.dataset || 'goalDel' in b.dataset || 'goalsEditor' in b.dataset || 'import' in b.dataset || b.dataset.del !== undefined)) return;
    if (b.dataset.go !== undefined) {
      const g = +b.dataset.go, d = g ? new Date(view.y, view.m + g, 1) : today, was = stage;
      view = { y: d.getFullYear(), m: d.getMonth() }; open = g ? null : { day: todayIso() }; stage = 'month';
      render(`[data-go="${g}"]`);
      reveal(root.querySelectorAll(was === 'month' ? '.cal-day, .cal-feed > li' : '.cal-bar, .cal-day, .cal-feed > li, .cal-foot, .cal-side'), { y: 12, duration: 0.35, stagger: 0.012 });
    } else if ('home' in b.dataset) { stage = 'home'; open = null; editing = null; loadGoals(); render('[data-home]'); reveal(root.querySelectorAll('.os-win'), { y: 14, duration: 0.4, stagger: 0.06 }); }
    else if ('goalNew' in b.dataset) { editing = 'new'; render('.goal-form input'); }
    else if ('goalCancel' in b.dataset) { const at = editing; editing = null; render(at === 'new' ? '[data-goal-new]' : `[data-goal-edit="${at}"]`); }
    else if (b.dataset.goalEdit) { editing = +b.dataset.goalEdit; render('.goal-form input'); }
    else if ('goalsEditor' in b.dataset) {
      const editor = root.querySelector('.os-goals');
      if (editor) {
        editor.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        (editor.querySelector('[data-goal-edit]') || editor.querySelector('[data-goal-new]'))?.focus({ preventScroll: true });
      }
    }
    else if (b.dataset.goalStep !== undefined || b.dataset.goalDel !== undefined) {
      // found again by name after re-reading, so a change made in another tab is not overwritten
      const i = +(b.dataset.i ?? b.dataset.goalDel), was = goals[i];
      loadGoals();
      const at = whereIs(was, i);
      let focus = '[data-goal-new]';
      if (at >= 0 && b.dataset.goalDel !== undefined) {
        const removed = goals[at].n;
        goals.splice(at, 1);
        load();
        Object.values(data).forEach((entries) => {
          if (Array.isArray(entries)) entries.forEach((entry) => {
            if (entry && entry.g === removed) { delete entry.g; delete entry.a; }
          });
        });
        save();
      }
      else if (at >= 0) { goals[at].c = Math.max(0, goals[at].c + +b.dataset.goalStep); focus = `[data-goal-step="${goals[at].c ? b.dataset.goalStep : 1}"][data-i="${at}"]`; }
      editing = null; saveGoals(); render(focus);
    }
    else if (b.dataset.year) { view = { y: view.y + +b.dataset.year, m: view.m }; render(`[data-year="${b.dataset.year}"]`); reveal(root.querySelectorAll('.folder'), { stagger: 0.03 }); }
    else if (b.dataset.folder !== undefined || b.dataset.month !== undefined) {
      view = { y: view.y, m: +(b.dataset.month ?? b.dataset.folder) }; open = null; stage = 'month';
      render('.cal-bar [data-folders]');
      reveal(root.querySelectorAll('.cal-bar, .cal-day, .cal-feed > li, .cal-foot, .cal-side'), { y: 12, duration: 0.35, stagger: 0.012 });
    } else if ('folders' in b.dataset) { stage = 'folders'; open = null; render(`[data-folder="${view.m}"]`); reveal(root.querySelectorAll('.folder'), { stagger: 0.03 }); }
    else if (b.dataset.week) { open = { week: b.dataset.week }; render(`[data-week="${b.dataset.week}"]`); reveal(root.querySelectorAll('.label'), { y: 14, duration: 0.4 }); }
    else if (b.dataset.day && stage !== 'month') {
      const [y, m] = b.dataset.day.split('-').map(Number);
      view = { y, m: m - 1 }; open = { day: b.dataset.day }; stage = 'month';
      render(`[data-day="${b.dataset.day}"]`);
      reveal(root.querySelectorAll('.os-win'), { y: 14, duration: 0.4, stagger: 0.06 });
    }
    else if (b.dataset.day) { open = { day: b.dataset.day }; render(`${b.closest('.cal-feed') ? '.cal-feed ' : ''}[data-day="${b.dataset.day}"]`); reveal(root.querySelectorAll('.label'), { y: 14, duration: 0.4 }); }
    else if ('import' in b.dataset) openImport(open && open.day ? open.day : todayIso(), b);
    else if ('summary' in b.dataset) { open = { summary: true }; render('[data-summary]'); reveal(root.querySelectorAll('.label'), { y: 14, duration: 0.4 }); }
    else if (b.dataset.del !== undefined && open && open.day) {
      const gone = data[open.day][+b.dataset.del];
      load(); loadGoals();
      const list = data[open.day] || [], at = list.findIndex((x) => gone && x.t === gone.t && x.k === gone.k && x.i === gone.i && x.s === gone.s && x.g === gone.g && x.a === gone.a);
      if (at >= 0) {
        list.splice(at, 1);
        if (gone.i) { clearPendingStrip(gone.i); void removeStripLocal(gone.i); queueDrop(gone.i); }
        if (gone.g) {
          const goal = goals.find((g) => g.n === gone.g);
          if (goal) goal.c = Math.max(0, goal.c - (gone.a || 1));
          saveGoals();
        }
      }
      if (!list.length) delete data[open.day];
      save(); render('.lb-add input');
    }
  });
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (e.target.classList.contains('os-owner-form')) {
      const email = String(new FormData(e.target).get('email') || '').trim();
      ownerEmail = email;
      if (email.toLowerCase() !== OWNER.toLowerCase()) {
        ownerMessage = 'Only the site owner can sign in';
        render('.os-owner-form input');
        return;
      }
      ownerMessage = await sendLink(email) ? 'Check your inbox for the sign-in link' : 'Could not send the sign-in link. Please try again.';
      render('.os-owner-form input');
      return;
    }
    if (!canEdit()) return;
    if (e.target.classList.contains('goal-form')) {
      const f = new FormData(e.target), n = String(f.get('n')).trim(), c = Math.floor(+f.get('c')), t = Math.floor(+f.get('t')), i = e.target.dataset.i;
      if (!n || !(t >= 1) || !(c >= 0)) return;
      const was = i === 'new' ? null : goals[+i];
      loadGoals();
      const at = whereIs(was, +i);
      if (goals.some((g, index) => index !== at && g.n.toLowerCase() === n.toLowerCase())) {
        const field = e.target.elements.n; // the form stays as typed, so no redraw can move the draft
        field.setCustomValidity(`You already have an objective called ${n}`);
        field.reportValidity();
        field.addEventListener('input', () => field.setCustomValidity(''), { once: true });
        return;
      }
      if (at >= 0) {
        const oldName = goals[at].n;
        if (oldName !== n) {
          load();
          Object.values(data).forEach((entries) => {
            if (Array.isArray(entries)) entries.forEach((entry) => { if (entry && entry.g === oldName) entry.g = n; });
          });
          save();
        }
        goals[at] = { ...goals[at], n, c: c === was.c ? goals[at].c : c, t }; // a count left alone keeps what another tab made it
      } else goals.push({ n, c, t });
      editing = null; saveGoals(); render(at >= 0 ? `[data-goal-edit="${at}"]` : '[data-goal-new]');
      return;
    }
    if (!open || !open.day) return;
    const f = new FormData(e.target), t = String(f.get('t')).trim(), k = +f.get('k');
    if (!t) return;
    load(); loadGoals();
    const entry = { t, k }, goalName = String(f.get('g') || ''), goal = goals.find((g) => g.n === goalName);
    if (goal) {
      const a = Math.min(999, Math.max(1, Math.floor(+f.get('a') || 1)));
      entry.g = goal.n; entry.a = a;
      goal.c = (+goal.c || 0) + a; goal.last = { d: open.day, a, t };
      countedMessage = `Counted towards ${goal.n}: ${goal.c}/${goal.t}`;
      menuBump = { a, n: goal.n, c: goal.c, t: goal.t, until: Date.now() + 4000 };
      clearTimeout(menuTimer); menuTimer = 0;
      saveGoals();
    }
    (data[open.day] ||= []).push(entry);
    save(); fresh = true; render('.lb-add input[name="t"]');
  });

  // keep "today" right when the date changes while the page is open
  const roll = () => { const d = now(); if (d.toDateString() !== today.toDateString()) { today = d; render(); } };
  setInterval(roll, 30000);
  document.addEventListener('visibilitychange', () => {
    roll();
    if (document.visibilityState === 'visible' && !hasPending()) void hydrateRemote();
  });
  addEventListener('storage', (e) => { if (e.key === GOALS && editing === null) { loadGoals(); render(); } });
  addEventListener('storage', (e) => { if (e.key === KEY) { load(); render(); } });

  addEventListener('online', () => {
    if (remoteReady) persistDirty();
    else void hydrateRemote();
  });
  onOwner((owner) => {
    ownerSession = owner;
    if (owner) {
      saveStatus = hasPending() ? 'Not saved — will retry' : remoteReady ? 'Saved' : '';
      if (remoteReady) void migrateOwner();
    } else {
      saveStatus = '';
      editing = null;
    }
    render();
  });
  render();
  void hydrateRemote();
}
