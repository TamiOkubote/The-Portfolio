// The hologram: a hand as a glowing wireframe, built around the 21 tracked joints.
// finger chains from the palm outwards, and how thick each is at its base (in palm lengths)
const CHAINS = [[[1, 2, 3, 4], 0.2], [[5, 6, 7, 8], 0.155], [[9, 10, 11, 12], 0.16], [[13, 14, 15, 16], 0.15], [[17, 18, 19, 20], 0.13]];

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
function wire(p) {
  const s = Math.hypot(p[0].x - p[9].x, p[0].y - p[9].y) || 1; // palm length on screen
  const mesh = new Path2D(), skin = new Path2D();
  for (const [chain, thick] of CHAINS) {
    const left = [], right = [];
    chain.forEach((j, k) => {
      const a = p[chain[Math.max(k - 1, 0)]], b = p[chain[Math.min(k + 1, chain.length - 1)]];
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
      const r = s * thick * (1 - 0.1 * k);
      left.push({ x: p[j].x + nx * r, y: p[j].y + ny * r }); right.push({ x: p[j].x - nx * r, y: p[j].y - ny * r });
    });
    const last = chain.length - 1, tip = p[chain[last]], before = p[chain[last - 1]];
    const tl = Math.hypot(tip.x - before.x, tip.y - before.y) || 1, tr = s * thick * (1 - 0.1 * last);
    const cap = { x: tip.x + (tip.x - before.x) / tl * tr, y: tip.y + (tip.y - before.y) / tl * tr };
    // outline
    skin.moveTo(left[0].x, left[0].y);
    left.slice(1).forEach((q) => skin.lineTo(q.x, q.y));
    skin.quadraticCurveTo(cap.x + (left[last].x - tip.x), cap.y + (left[last].y - tip.y), cap.x, cap.y);
    skin.quadraticCurveTo(cap.x + (right[last].x - tip.x), cap.y + (right[last].y - tip.y), right[last].x, right[last].y);
    right.slice(0, -1).reverse().forEach((q) => skin.lineTo(q.x, q.y));
    skin.closePath();
    // lines along the finger
    for (const t of [0.3, 0.7]) {
      chain.forEach((j, k) => { const q = lerp(left[k], right[k], t); if (k) mesh.lineTo(q.x, q.y); else mesh.moveTo(q.x, q.y); });
      mesh.lineTo(cap.x, cap.y);
    }
    // rings around it, bowed so the finger reads as round
    for (let k = 0; k < last; k++) {
      const along = { x: p[chain[k + 1]].x - p[chain[k]].x, y: p[chain[k + 1]].y - p[chain[k]].y };
      for (let n = 0; n < 3; n++) {
        const t = n / 3, a = lerp(left[k], left[k + 1], t), b = lerp(right[k], right[k + 1], t), m = lerp(a, b, 0.5);
        mesh.moveTo(a.x, a.y); mesh.quadraticCurveTo(m.x + along.x * 0.22, m.y + along.y * 0.22, b.x, b.y);
      }
    }
  }
  // the palm: a grid from the heel of the hand up to the knuckles
  const heelA = lerp(p[0], p[1], 0.75), heelB = { x: p[0].x + (p[17].x - p[5].x) * 0.5, y: p[0].y + (p[17].y - p[5].y) * 0.5 };
  const out = (a, b, k) => ({ x: a.x + (a.x - b.x) * k, y: a.y + (a.y - b.y) * k });
  const top = [out(p[5], p[9], 0.45), p[5], p[9], p[13], p[17], out(p[17], p[13], 0.4)];
  const knuckle = (u) => { const f = u * (top.length - 1), i = Math.min(Math.floor(f), top.length - 2); return lerp(top[i], top[i + 1], f - i); };
  const heel = (u) => lerp(out(heelA, heelB, 0.12), out(heelB, heelA, 0.12), u);
  const bow = { x: (p[9].x - p[0].x) * 0.06, y: (p[9].y - p[0].y) * 0.06 };
  skin.moveTo(heel(0).x, heel(0).y);
  for (let u = 0; u <= 1.001; u += 0.2) skin.lineTo(knuckle(u).x, knuckle(u).y);
  skin.lineTo(heel(1).x, heel(1).y);
  skin.quadraticCurveTo(p[0].x - bow.x * 3, p[0].y - bow.y * 3, heel(0).x, heel(0).y);
  for (let n = 0; n <= 8; n++) { const u = n / 8, a = heel(u), b = knuckle(u); mesh.moveTo(a.x, a.y); mesh.lineTo(b.x, b.y); }
  for (let n = 1; n <= 5; n++) {
    const v = n / 6, a = lerp(heel(0), knuckle(0), v), b = lerp(heel(1), knuckle(1), v), m = lerp(a, b, 0.5);
    mesh.moveTo(a.x, a.y); mesh.quadraticCurveTo(m.x - bow.x * 2, m.y - bow.y * 2, b.x, b.y);
  }
  return { mesh, skin };
}

// Draws one hand. `p` is 21 points in canvas pixels.
export function drawHand(ctx, p, tint = '#57d0ff') {
  const { mesh, skin } = wire(p);
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(30,120,255,.13)'; ctx.fill(skin);
  ctx.shadowColor = '#1e7bff'; ctx.shadowBlur = 16;
  ctx.strokeStyle = tint; ctx.globalAlpha = 0.95; ctx.lineWidth = 1.6; ctx.stroke(skin);
  ctx.shadowBlur = 6; ctx.globalAlpha = 0.6; ctx.lineWidth = 0.9; ctx.stroke(mesh);
  ctx.restore();
}
