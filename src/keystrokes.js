// A single webcam can't measure contact. Look for a short, isolated dip towards
// the desk or camera, followed by a lift, relative to the finger's base.
export const TIPS = [4, 8, 12, 16, 20];

export function nearestKey(point, keys) {
  let hit = null;
  for (const { key, box } of keys) {
    const x = Math.abs(point.x - box.left - box.width / 2);
    const y = Math.abs(point.y - box.top - box.height / 2);
    if (x > box.width / 2 + 5 || y > box.height / 2 + 5) continue;
    const weight = 1 / (1 + (2 * x / box.width) ** 2 + (2 * y / box.height) ** 2);
    if (!hit || weight > hit.weight) hit = { key, weight };
  }
  return hit;
}

// Vote before the dip: by the bottom of a stroke a fingertip can already
// overlap the next row. Reject an ambiguous pass between two keys.
function estimate(history, finger) {
  if (history.length === 1) return history[0].hits[finger]?.key;
  const votes = new Map();
  let total = 0, best = 0, winner = null;
  for (const sample of history) {
    const hit = sample.hits[finger];
    if (!hit) continue;
    const score = (votes.get(hit.key) || 0) + hit.weight;
    votes.set(hit.key, score);
    total += hit.weight;
    if (score > best) { best = score; winner = hit.key; }
  }
  return best > total * 0.58 ? winner : null;
}

export function createKeystrokes() {
  const history = [];
  let stroke = null, last = -Infinity;
  function reset() { history.length = 0; stroke = null; }
  function read(points, size, hits, now) {
    if (now - last > 150 || now <= last) reset();
    last = now;
    if (!size) { reset(); return null; }
    const fingers = TIPS.map((tip) => {
      const p = points[tip], base = points[tip === 4 ? 2 : tip - 3];
      return { x: (p.x - base.x) / size, y: (p.y - base.y) / size, z: (p.z - base.z) / size };
    });
    if (stroke) {
      const { i, key, start, axis, t } = stroke;
      const p = fingers[i];
      const travel = axis === 'y' ? p.y - start.y : start.z - p.z;
      stroke.peak = Math.max(stroke.peak, travel);
      if (now - t > 380 || Math.abs(p.x - start.x) > 0.42 || !key.isConnected) reset();
      else if (travel < stroke.peak * 0.45) {
        reset();
        if (hits[i]?.key !== key) return null;
        // Use the lift for immediate repeats, but give it no vote once a new aim is available.
        history.push({ t: now, fingers, hits: hits.map((hit, j) => j === i ? { key, weight: 0 } : hit) });
        return key;
      }
      return null;
    }

    while (history.length && now - history[0].t > 160) history.shift();
    const first = history[0];
    if (first && now - first.t >= 45) {
      // Ignore motion shared by several fingers (turning or lowering a hand).
      const moves = fingers.map((p, i) => {
        const start = first.fingers[i], y = p.y - start.y, z = start.z - p.z;
        return { i, start, axis: y > z ? 'y' : 'z', peak: Math.max(y, z) };
      }).sort((a, b) => b.peak - a.peak);
      const move = moves[0], i = move.i;
      if (move.peak >= 0.16 && move.peak - moves[1].peak >= 0.08 && Math.abs(fingers[i].x - move.start.x) < 0.3) {
        const key = estimate(history, i);
        if (key && history.at(-1).hits[i]) stroke = { ...move, key, t: now };
      }
    }
    history.push({ t: now, fingers, hits });
    return null;
  }
  return { read, reset };
}
