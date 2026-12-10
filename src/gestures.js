// Geometric hand-pose rules on MediaPipe's 21 landmarks (metric "world" coordinates).
const FINGERS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

function angle(a, b, c) {
  const u = [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)], v = [c.x - b.x, c.y - b.y, (c.z || 0) - (b.z || 0)];
  const n = Math.hypot(...u) * Math.hypot(...v);
  if (n < 1e-12) return 0;
  return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / n))) * 180 / Math.PI;
}

// `world` is metric 3D, `image` the same landmarks in pixels. World depth is noisy when the palm
// faces the camera, so each rule also accepts the 2D evidence.
// Returns { gap, fist, palm }; gap is the thumb-to-index distance in palm lengths.
export function readPose(world, image) {
  const scale = dist(world[0], world[9]);
  if (!(scale > 1e-6)) return null;
  const flat = image && image.map((q) => ({ x: q.x, y: q.y }));
  const flatScale = flat ? dist(flat[0], flat[9]) : 0;
  let extended = 0, folded = 0;
  for (const [mcp, pip, tip] of FINGERS) {
    const bend = angle(world[mcp], world[pip], world[tip]);
    const reach = dist(world[tip], world[0]) / Math.max(dist(world[pip], world[0]), 1e-6);
    const bend2 = flatScale ? angle(flat[mcp], flat[pip], flat[tip]) : 0;
    if (reach > 1.15 && (bend > 150 || (bend > 135 && bend2 > 160))) extended++;
    if (bend < 125 && reach < 1.12) folded++;
  }
  const gap3 = dist(world[4], world[8]) / scale;
  const gap2 = flatScale > 1e-6 ? dist(flat[4], flat[8]) / flatScale : Infinity;
  const gap = gap2 < 0.22 && gap3 < 0.85 ? Math.min(gap2, gap3) : gap3;
  const thumbOut = angle(world[2], world[3], world[4]) > 145 && dist(world[4], world[5]) / scale > 0.5;
  return { gap, fist: folded === 4 && !thumbOut, palm: extended === 4 && gap > 0.5 };
}

// Turns per-frame poses into a steady gesture: 'pinch' | 'fist' | 'palm' | null.
// A pinch is entered quickly and held with hysteresis so a drag does not drop out.
export function createLatch() {
  let label = null, cand = null, since = 0, seen = 0;
  return (pose, now) => {
    let raw = null;
    if (pose) {
      if (label === 'pinch' ? pose.gap < 0.5 : pose.gap < 0.3 && !pose.fist) raw = 'pinch';
      else if (pose.fist) raw = 'fist';
      else if (pose.palm) raw = 'palm';
    }
    if (raw !== cand) { cand = raw; since = now; }
    if (raw && raw === label) seen = now;
    if (raw && now - since >= (raw === 'pinch' ? 60 : 140)) { label = raw; seen = now; }
    if (now - seen > 160) label = null;
    return label;
  };
}

// One-euro filter: steady when the hand is still, responsive when it moves.
export function createSmoother(minCutoff = 1.4, beta = 0.012) {
  let x = null, dx = 0, t0 = 0;
  const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
  return (v, t) => {
    if (x === null) { x = v; t0 = t; return v; }
    const dt = Math.max((t - t0) / 1000, 1e-3); t0 = t;
    const d = (v - x) / dt;
    dx += alpha(1, dt) * (d - dx);
    x += alpha(minCutoff + beta * Math.abs(dx), dt) * (v - x);
    return x;
  };
}
