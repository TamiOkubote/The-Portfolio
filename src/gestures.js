// Geometric hand-pose rules on MediaPipe's 21 landmarks (metric "world" coordinates).
const FINGERS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

function angle(a, b, c) {
  const u = [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)], v = [c.x - b.x, c.y - b.y, (c.z || 0) - (b.z || 0)];
  const n = Math.hypot(...u) * Math.hypot(...v);
  if (n < 1e-12) return 0;
  return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / n))) * 180 / Math.PI;
}

// `world` is metric 3D, `image` the same landmarks in camera pixels (y down). World depth is noisy
// when the palm faces the camera, so the palm rule also accepts the 2D evidence.
// Returns:
//   gap   thumb-to-index distance in palm lengths
//   open  how far the four fingertips are from the wrist, in knuckle distances (about 1.7 open, 0.9 curled)
//   rest  the same for middle, ring and little finger only (the index bends in a pinch)
//   index the same for the index finger only
//   up    how far the fingertips sit above (+) or below (-) the knuckles on screen, in hand sizes
//   size  the hand's size on screen in pixels; it grows as the hand nears the camera
//   palm  true for a flat open hand
export function readPose(world, image) {
  const scale = dist(world[0], world[9]);
  if (!(scale > 1e-6)) return null;
  const flat = image && image.map((q) => ({ x: q.x, y: q.y }));
  const flatScale = flat ? dist(flat[0], flat[9]) : 0;
  const size = flat ? Math.max(flatScale, dist(flat[5], flat[17])) : 0;
  let extended = 0, open = 0, rest = 0, up = 0, index = 0;
  FINGERS.forEach(([mcp, pip, tip], k) => {
    const bend = angle(world[mcp], world[pip], world[tip]);
    const reach = dist(world[tip], world[0]) / Math.max(dist(world[pip], world[0]), 1e-6);
    const bend2 = flatScale ? angle(flat[mcp], flat[pip], flat[tip]) : 0;
    if (reach > 1.15 && (bend > 150 || (bend > 135 && bend2 > 160))) extended++;
    const o = dist(world[tip], world[0]) / Math.max(dist(world[mcp], world[0]), 1e-6);
    open += o / 4;
    if (k) rest += o / 3; else index = o;
    if (size > 1e-6) up += (flat[mcp].y - flat[tip].y) / size / 4;
  });
  const gap3 = dist(world[4], world[8]) / scale;
  const gap2 = flatScale > 1e-6 ? dist(flat[4], flat[8]) / flatScale : Infinity;
  const gap = gap2 < 0.22 && gap3 < 0.85 ? Math.min(gap2, gap3) : gap3;
  // how far the index fingertip sits above its knuckle on screen, in hand sizes
  const indexUp = size > 1e-6 ? (flat[5].y - flat[8].y) / size : 0;
  // the thumb: how far its tip is from the index knuckle, in palm lengths (about 0.3 tucked in, 0.9
  // out), and how far the tip hangs below the lowest knuckle and its own base on screen, in hand sizes
  const thumb = dist(world[4], world[5]) / scale;
  const thumbDown = size > 1e-6 ? (flat[4].y - Math.max(flat[2].y, ...FINGERS.map(([mcp]) => flat[mcp].y))) / size : 0;
  return { gap, open, rest, index, indexUp, up, thumb, thumbDown, size, palm: extended === 4 && gap > 0.5 };
}

// A pinch is thumb and index touching while the other fingers stay out of a fist. It is entered
// and left quickly, with a little hysteresis, so two pinches in a row read as two.
export function createPinch() {
  let on = false, cand = false, since = 0;
  return (pose, now) => {
    const raw = !!pose && pose.rest > 1.25 && pose.up > -0.3 && pose.gap < (on ? 0.28 : 0.2);
    if (raw !== cand) { cand = raw; since = now; }
    if (raw !== on && now - since >= (raw ? 30 : 45)) on = raw;
    if (!pose) on = false;
    return on;
  };
}

// The hand's stance, steadied over a couple of frames:
//   'up'      open hand, fingers pointing up
//   'down'    fingers hanging below the knuckles
//   'closed'  fingers curled in towards the palm
//   'point'   index finger pointing up, the other fingers curled. It takes longer to settle than
//             the others, because a hand that is closing passes through it
//   'thumb'   thumbs down: a fist with the thumb out and pointing down. It settles as slowly as 'point'
export function createStance() {
  let label = null, cand = null, since = 0;
  return (pose, now) => {
    let raw = null;
    if (pose) {
      if (pose.open < 1.25 && pose.thumb > (label === 'thumb' ? 0.55 : 0.7) && pose.thumbDown > (label === 'thumb' ? 0.2 : 0.35)) raw = 'thumb';
      else if (pose.up < -0.6) raw = 'down';
      else if (pose.open > 1.42 && pose.up > 0.5) raw = 'up';
      else if (pose.index > 1.5 && pose.rest < 1.08 && pose.indexUp > 0.6) raw = 'point';
      else if (pose.open < 1.2 && pose.up > -0.45 && pose.up < 0.6) raw = 'closed';
    }
    if (raw !== cand) { cand = raw; since = now; }
    if (raw !== label && now - since >= (raw === 'point' || raw === 'thumb' ? 180 : 40)) label = raw;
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
