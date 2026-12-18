// Reads a photo of a planner page. Each task starts with a coloured mark: green for fully done, yellow for
// partly done, red for not done. The marks are found by colour and the page is cut into one strip of
// handwriting per task. The handwriting itself is not turned into text.
export const STATUS = ['Not done', 'Partly done', 'Fully done'];

function markAt(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (max < 90 || d / max < 0.38) return 0; // too dark or too grey to be a mark
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 17 || h > 338) return d / max > 0.43 ? 1 : 0; // red
  if (h >= 40 && h <= 68) return max > 150 && d / max > 0.43 ? 2 : 0; // yellow
  if (h > 68 && h <= 180) return 3; // green
  return 0;
}

// source: an image, video or canvas. Returns { head, tasks: [{ s, strip }] } with strips as canvases.
export function readPage(source) {
  const sw = source.videoWidth || source.naturalWidth || source.width, sh = source.videoHeight || source.naturalHeight || source.height;
  const W = Math.min(900, sw), H = Math.round(sh * W / sw);
  const page = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const px = page.getContext('2d', { willReadFrequently: true });
  px.drawImage(source, 0, 0, W, H);
  const d = px.getImageData(0, 0, W, H).data, kind = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) kind[i] = markAt(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);

  // joined-up patches of one colour that are the size and shape of a dot
  const seen = new Uint8Array(W * H), stack = [], found = [];
  for (let i = 0; i < W * H; i++) {
    if (!kind[i] || seen[i]) continue;
    const k = kind[i]; let n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(), x = j % W, y = (j - x) / W;
      n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const q of [j - 1, j + 1, j - W, j + W]) {
        if (q < 0 || q >= W * H || seen[q] || kind[q] !== k) continue;
        if ((q === j - 1 && x === 0) || (q === j + 1 && x === W - 1)) continue;
        seen[q] = 1; stack.push(q);
      }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (w >= W * 0.011 && w <= W * 0.07 && w / h > 0.5 && w / h < 2 && n / (w * h) > 0.45) found.push({ s: k === 3 ? 2 : k === 2 ? 1 : 0, x: (x0 + x1) / 2, y: (y0 + y1) / 2, left: x0 });
  }
  if (!found.length) return { head: null, tasks: [] };

  // the marks run down one margin: keep those in the column most of them share
  const xs = found.map((f) => f.x).sort((a, b) => a - b), mid = xs[xs.length >> 1];
  const marks = found.filter((f) => Math.abs(f.x - mid) < W * 0.07).sort((a, b) => a.y - b.y);
  const gaps = marks.slice(1).map((m, i) => m.y - marks[i].y).sort((a, b) => a - b);
  const pitch = gaps.length ? gaps[Math.min(gaps.length - 1, gaps.length >> 2)] : H * 0.05; // one ruled line
  const left = Math.max(0, Math.min(...marks.map((m) => m.left)) - 4);
  // pages are rarely photographed square on, and the lines tilt more at one end of the page than the other:
  // around each task, find the slope at which the dark pixels pile up into the sharpest rows, and cut along it
  const dark = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) dark[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11 < 135 ? 1 : 0;
  const slopeAt = (yc) => {
    const span = Math.ceil(pitch * 2.5), rows = new Float64Array(span * 2 + 1);
    const score = (k) => {
      rows.fill(0);
      for (let x = left; x < W; x += 2) {
        const off = k * (x - left);
        for (let r = -span; r <= span; r++) { const y = Math.round(yc + r + off); if (y >= 0 && y < H && dark[y * W + x]) rows[r + span]++; }
      }
      // spread about the mean, so a dark desk or shadow beside the page, the same in every row, adds nothing
      let mean = 0, sum = 0;
      for (const n of rows) mean += n / rows.length;
      for (const n of rows) sum += (n - mean) * (n - mean);
      return sum;
    };
    // level unless a tilt is clearly sharper, so faint writing with nothing to measure is left as it is
    let slope = 0, best = score(0) * 1.02;
    for (let k = -0.15; k <= 0.1501; k += 0.005) { const sc = score(k); if (sc > best) { best = sc; slope = k; } }
    return slope;
  };
  const cut = (y0, y1, slope) => {
    y0 = Math.max(0, Math.round(y0)); y1 = Math.min(H, Math.round(y1));
    const h = Math.max(1, y1 - y0), c = Object.assign(document.createElement('canvas'), { width: W - left, height: h }), cx = c.getContext('2d');
    for (let x = 0; x < W - left; x += 4) cx.drawImage(page, left + x, y0 + slope * x, 4, h, x, 0, 4, h);
    return c;
  };
  const slopes = marks.map((m) => slopeAt(m.y));
  // the last task has no mark below it to end on: it runs on for as many ruled lines as carry pen strokes
  const last = marks[marks.length - 1], tilt = slopes[slopes.length - 1];
  const inked = (y0, y1) => {
    y0 = Math.max(0, Math.round(y0)); y1 = Math.min(H, Math.round(y1));
    let n = 0;
    for (let y = y0; y < y1; y++) {
      let row = 0;
      for (let x = left; x < W; x++) { const r = Math.round(y + tilt * (x - left)); if (r >= 0 && r < H && dark[r * W + x]) row++; }
      if (row < (W - left) * 0.3) n += row; // a row dark most of the way across is the ruled line, not writing
    }
    return y1 - y0 > pitch * 0.5 && n / ((y1 - y0) * (W - left)) > 0.05;
  };
  let end = last.y + pitch;
  while (end - last.y < pitch * 3.5 && inked(end - pitch * 0.47, end + pitch * 0.53)) end += pitch;
  const tasks = marks.map((m, i) => ({ s: m.s, strip: cut(m.y - pitch * 0.5, (i + 1 < marks.length ? marks[i + 1].y : end) - pitch * 0.47, slopes[i]) }));
  // whatever is written above the first task, usually the date
  const top = marks[0].y - pitch * 0.5, head = top > pitch * 0.8 ? cut(Math.max(0, top - pitch * 2.2), top, slopes[0]) : null;
  return { head, tasks };
}

// ---- the strips of handwriting are kept in IndexedDB, as they are too big for localStorage
let dbp;
const db = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('tami-calendar-strips', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('strips');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
// settles once the whole transaction has committed, not when the request inside it succeeds
const tx = async (mode, fn) => { const t = (await db()).transaction('strips', mode); return new Promise((ok, no) => { const r = fn(t.objectStore('strips')); t.oncomplete = () => ok(r.result); t.onabort = t.onerror = () => no(t.error || r.error); }); };
const urls = new Map();
export async function putStrip(canvas) {
  const w = Math.min(520, canvas.width), small = Object.assign(document.createElement('canvas'), { width: w, height: Math.round(canvas.height * w / canvas.width) });
  small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
  const blob = await new Promise((ok) => small.toBlob(ok, 'image/jpeg', 0.7));
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await tx('readwrite', (s) => s.put(blob, id));
  return id;
}
export async function stripUrl(id) {
  if (!urls.has(id)) { const blob = await tx('readonly', (s) => s.get(id)); if (!blob) return null; urls.set(id, URL.createObjectURL(blob)); }
  return urls.get(id);
}
export const dropStrip = (id) => tx('readwrite', (s) => s.delete(id)).catch(() => {});
