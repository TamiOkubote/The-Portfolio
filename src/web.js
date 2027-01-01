import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CATS, buildGraph } from './data.js';
import { glowTexture } from './cards.js';

function rng(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r() * 0.999)) * Math.cos(Math.PI * 2 * r());

function layout(nodes, links, r) {
  const P = nodes.map(() => new THREE.Vector3(gauss(r), gauss(r), gauss(r)).multiplyScalar(26));
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  const L = links.map((l) => [idx.get(l.a), idx.get(l.b), nodes[idx.get(l.b)].cat === 'skill' ? 15 : 22]);
  const F = nodes.map(() => new THREE.Vector3());
  const d = new THREE.Vector3();
  for (let it = 0; it < 500; it++) {
    const cool = 1 - it / 500;
    F.forEach((f) => f.set(0, 0, 0));
    for (let i = 0; i < P.length; i++) {
      for (let j = i + 1; j < P.length; j++) {
        d.subVectors(P[i], P[j]);
        const len = Math.max(d.length(), 0.5);
        d.multiplyScalar(900 / (len * len * len));
        F[i].add(d); F[j].sub(d);
      }
      F[i].addScaledVector(P[i], -0.02);
    }
    for (const [a, b, rest] of L) {
      d.subVectors(P[b], P[a]);
      const len = Math.max(d.length(), 0.01);
      d.multiplyScalar(((len - rest) / len) * 0.06);
      F[a].add(d); F[b].sub(d);
    }
    for (let i = 0; i < P.length; i++) {
      const m = F[i].length();
      if (m > 4) F[i].multiplyScalar(4 / m);
      P[i].addScaledVector(F[i], 0.9 * cool + 0.1);
    }
  }
  const c = P.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / P.length);
  const max = Math.max(...P.map((p) => p.sub(c).length()));
  P.forEach((p) => p.multiplyScalar(56 / max));
  return P;
}

export function createWeb({ canvas, wrap, labelsEl, panel, chipsEl, btnWander, btnReset, btnIn, btnOut }) {
  const { nodes, links, byId } = buildGraph();
  const r = rng(7);
  const pos = layout(nodes, links, r);
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const neighbours = nodes.map(() => []);
  links.forEach((l, li) => {
    neighbours[index.get(l.a)].push({ i: index.get(l.b), li });
    neighbours[index.get(l.b)].push({ i: index.get(l.a), li });
  });
  const weight = (n, i) => (n.cat === 'skill' ? 0.55 : n.cat === 'theme' ? 0.75 : 1) * (0.8 + Math.min(neighbours[i].length, 12) * 0.045);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor('#05060b');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
  camera.position.set(0, 18, 112);
  const controls = new OrbitControls(camera, canvas);
  canvas.style.touchAction = 'pan-y';
  controls.enableDamping = true;
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.35;
  controls.minDistance = 18; controls.maxDistance = 240;

  const glow = glowTexture();
  const colorOf = (n) => new THREE.Color(CATS[n.cat].color);

  // ---- nebula particles
  const counts = nodes.map((n, i) => Math.round(70 * weight(n, i) ** 2 + 30));
  const total = counts.reduce((a, b) => a + b, 0);
  const pCenter = new Float32Array(total * 3), pOff = new Float32Array(total * 3), pCol = new Float32Array(total * 3);
  const pSeed = new Float32Array(total), pAlpha = new Float32Array(total), pNode = new Uint16Array(total);
  let k = 0;
  nodes.forEach((n, i) => {
    const c = colorOf(n), rad = 2.6 * weight(n, i);
    for (let j = 0; j < counts[i]; j++, k++) {
      pos[i].toArray(pCenter, k * 3);
      pOff[k * 3] = gauss(r) * rad; pOff[k * 3 + 1] = gauss(r) * rad * 0.7; pOff[k * 3 + 2] = gauss(r) * rad;
      const tint = 0.65 + r() * 0.5, white = r() * 0.35;
      pCol[k * 3] = lerp(c.r, 1, white) * tint; pCol[k * 3 + 1] = lerp(c.g, 1, white) * tint; pCol[k * 3 + 2] = lerp(c.b, 1, white) * tint;
      pSeed[k] = r(); pAlpha[k] = 1; pNode[k] = i;
    }
  });
  function lerp(a, b, t) { return a + (b - a) * t; }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pCenter, 3));
  pGeo.setAttribute('aOff', new THREE.BufferAttribute(pOff, 3));
  pGeo.setAttribute('aCol', new THREE.BufferAttribute(pCol, 3));
  pGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));
  pGeo.setAttribute('aAlpha', new THREE.BufferAttribute(pAlpha, 1));
  pGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400);
  const uniforms = { uTime: { value: 0 }, uMap: { value: glow }, uPx: { value: 1 } };
  const pMat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aOff; attribute vec3 aCol; attribute float aSeed; attribute float aAlpha;
      uniform float uTime; uniform float uPx; varying vec3 vCol; varying float vA;
      void main(){ float a = uTime*(0.08+aSeed*0.22) + aSeed*40.0; float c = cos(a), s = sin(a);
        vec3 o = vec3(aOff.x*c - aOff.z*s, aOff.y + sin(a*1.7)*0.25, aOff.x*s + aOff.z*c);
        vec4 mv = modelViewMatrix*vec4(position + o, 1.0);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = min(uPx*(0.3 + aSeed*0.75)/-mv.z, 46.0);
        vCol = aCol; vA = aAlpha*(0.3 + 0.22*sin(uTime*(0.6+aSeed*2.0) + aSeed*90.0)); }`,
    fragmentShader: `uniform sampler2D uMap; varying vec3 vCol; varying float vA;
      void main(){ float t = texture2D(uMap, gl_PointCoord).r; gl_FragColor = vec4(vCol*t*vA, 1.0); }`,
  });
  scene.add(new THREE.Points(pGeo, pMat));

  // ---- cores
  const cores = nodes.map((n, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: colorOf(n), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.position.copy(pos[i]);
    s.userData.base = 6.5 * weight(n, i);
    s.scale.setScalar(s.userData.base);
    scene.add(s);
    return s;
  });

  // ---- threads
  const SEG = 14;
  const curves = links.map((l) => {
    const a = pos[index.get(l.a)], b = pos[index.get(l.b)];
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.addScaledVector(mid.clone().normalize(), a.distanceTo(b) * 0.12);
    return new THREE.QuadraticBezierCurve3(a, mid, b);
  });
  const lPos = new Float32Array(links.length * SEG * 6), lCol = new Float32Array(links.length * SEG * 6), lBase = new Float32Array(links.length * SEG * 6);
  links.forEach((l, li) => {
    const ca = colorOf(byId.get(l.a)), cb = colorOf(byId.get(l.b));
    const pts = curves[li].getPoints(SEG);
    for (let s = 0; s < SEG; s++) {
      const o = (li * SEG + s) * 6;
      pts[s].toArray(lPos, o); pts[s + 1].toArray(lPos, o + 3);
      ca.clone().lerp(cb, s / SEG).toArray(lBase, o); ca.clone().lerp(cb, (s + 1) / SEG).toArray(lBase, o + 3);
    }
  });
  const lGeo = new THREE.BufferGeometry();
  lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
  lGeo.setAttribute('color', new THREE.BufferAttribute(lCol, 3));
  scene.add(new THREE.LineSegments(lGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));

  // ---- pulses of light travelling along threads
  const PULSES = links.length;
  const uPos = new Float32Array(PULSES * 3), uCol = new Float32Array(PULSES * 3);
  const pulse = links.map((l, li) => ({ li, t: r(), speed: 0.1 + r() * 0.12, dir: r() > 0.5 ? 1 : -1 }));
  const uGeo = new THREE.BufferGeometry();
  uGeo.setAttribute('position', new THREE.BufferAttribute(uPos, 3));
  uGeo.setAttribute('color', new THREE.BufferAttribute(uCol, 3));
  uGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400);
  const uMat = new THREE.PointsMaterial({ map: glow, size: 2.6, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  scene.add(new THREE.Points(uGeo, uMat));

  // ---- far stars
  const sN = 1400, sPos = new Float32Array(sN * 3);
  for (let i = 0; i < sN; i++) {
    const v = new THREE.Vector3(gauss(r), gauss(r), gauss(r)).normalize().multiplyScalar(260 + r() * 200);
    v.toArray(sPos, i * 3);
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  scene.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ color: '#8fa0d8', size: 1.1, sizeAttenuation: false, transparent: true, opacity: 0.55 })));

  // ---- labels
  const labels = nodes.map((n, i) => {
    const el = document.createElement('button');
    el.className = 'wlabel cat-' + n.cat;
    el.type = 'button';
    el.textContent = n.title;
    el.style.setProperty('--c', CATS[n.cat].color);
    el.addEventListener('click', () => select(i, true));
    el.addEventListener('pointerenter', () => { hover = i; applyState(); });
    el.addEventListener('pointerleave', () => { if (hover === i) { hover = -1; applyState(); } });
    labelsEl.appendChild(el);
    return el;
  });

  // ---- state
  let selected = -1, hover = -1, wander = false, wanderAt = 0, visible = false, time = 0, last = performance.now();
  const off = new Set();
  const level = new Float32Array(nodes.length).fill(1); // target brightness per node
  const cur = new Float32Array(nodes.length).fill(1);
  const linkLevel = new Float32Array(links.length).fill(1), linkCur = new Float32Array(links.length).fill(1);
  const fly = { on: false, target: new THREE.Vector3(), dist: 60 };

  function applyState() {
    const focus = hover >= 0 ? hover : selected;
    const near = new Set(focus >= 0 ? [focus, ...neighbours[focus].map((x) => x.i)] : []);
    nodes.forEach((n, i) => {
      let v = off.has(n.cat) ? 0.06 : 1;
      if (focus >= 0 && !near.has(i)) v *= 0.14;
      level[i] = v;
      const el = labels[i];
      const minor = n.cat === 'skill' || n.cat === 'theme';
      el.classList.toggle('is-on', v > 0.5 && (!minor || near.has(i)));
      el.classList.toggle('is-focus', i === focus);
      el.classList.toggle('is-selected', i === selected);
    });
    links.forEach((l, li) => {
      const a = index.get(l.a), b = index.get(l.b);
      let v = Math.min(off.has(nodes[a].cat) ? 0.05 : 1, off.has(nodes[b].cat) ? 0.05 : 1);
      if (focus >= 0) v *= a === focus || b === focus ? 2.4 : 0.1;
      linkLevel[li] = v;
    });
  }

  function renderPanel() {
    if (selected < 0) {
      panel.innerHTML = `<p class="eyebrow">The web</p><h3>Everything connects.</h3>
        <p class="muted">${nodes.length} lights, ${links.length} threads. Each light is a job, competition, hackathon, project, theme or skill. Click one to step inside and follow its threads.</p>
        <p class="muted small">Drag to turn the web. Use + and − to zoom.</p>`;
      return;
    }
    const n = nodes[selected];
    const th = neighbours[selected].map(({ i, li }) => ({ i, why: links[li].why, n: nodes[i] }))
      .sort((a, b) => (a.n.cat === 'skill') - (b.n.cat === 'skill'));
    panel.innerHTML = `
      <p class="eyebrow"><i style="background:${CATS[n.cat].color}"></i>${CATS[n.cat].label}${n.date ? ' · ' + n.date : ''}</p>
      <h3>${n.title}</h3>
      ${n.role ? `<p class="role">${n.role}</p>` : ''}
      ${n.stat ? `<div class="stat"><b>${n.stat}</b><span>${n.statLabel}</span></div>` : ''}
      ${n.points ? `<ul>${n.points.map((p) => `<li>${p}</li>`).join('')}</ul>` : ''}
      ${n.soon ? '<p><span class="soon" role="status"><i></i>more to come soon<b>.</b><b>.</b><b>.</b></span></p>' : ''}
      ${n.link ? `<p><a class="ext" href="${n.link}" target="_blank" rel="noopener">View on GitHub ↗</a></p>` : ''}
      <p class="eyebrow threads-h">${th.length} threads</p>
      <div class="threads">${th.map((t) => `<button type="button" data-i="${t.i}"><i style="background:${CATS[t.n.cat].color}"></i><span><b>${t.n.title}</b><em>${t.why}</em></span></button>`).join('')}</div>`;
    panel.scrollTop = 0;
    panel.querySelectorAll('.threads button').forEach((b) => b.addEventListener('click', () => select(+b.dataset.i, true)));
  }

  function select(i, user) {
    if (user) setWander(false);
    selected = i;
    if (i >= 0) {
      fly.on = true; fly.target.copy(pos[i]); fly.dist = nodes[i].cat === 'skill' ? 42 : 48;
      controls.autoRotateSpeed = 0.18;
    } else {
      fly.on = true; fly.target.set(0, 0, 0); fly.dist = 114; controls.autoRotateSpeed = 0.35;
    }
    applyState(); renderPanel();
    wrap.classList.toggle('has-selection', i >= 0);
  }

  function setWander(on) {
    wander = on;
    btnWander.classList.toggle('is-active', on);
    btnWander.textContent = on ? 'Stop wandering' : 'Wander';
    if (on) { wanderAt = 0; }
  }
  function wanderStep() {
    const live = nodes.map((n, i) => i).filter((i) => !off.has(nodes[i].cat));
    const on = live.some((i) => nodes[i].cat !== 'skill') ? live.filter((i) => nodes[i].cat !== 'skill') : live;
    const home = off.has('work') ? on[Math.floor(Math.random() * on.length)] : index.get('gs');
    if (home === undefined) return setWander(false);
    let next;
    if (selected < 0) next = home;
    else {
      const opts = neighbours[selected].filter((x) => !off.has(nodes[x.i].cat));
      const major = opts.filter((x) => nodes[x.i].cat !== 'skill');
      const pool = major.length && Math.random() < 0.8 ? major : opts;
      next = pool.length ? pool[Math.floor(Math.random() * pool.length)].i : home;
    }
    select(next, false);
  }

  btnWander.addEventListener('click', () => setWander(!wander));
  btnReset.addEventListener('click', () => { setWander(false); select(-1, false); });
  const zoom = (f) => { fly.on = true; fly.target.copy(controls.target); fly.dist = THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * f, 20, 230); };
  btnIn.addEventListener('click', () => zoom(0.7));
  btnOut.addEventListener('click', () => zoom(1.4));

  for (const [key, c] of Object.entries(CATS)) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip is-on';
    b.innerHTML = `<i style="background:${c.color}"></i>${c.label}`;
    b.setAttribute('aria-pressed', 'true');
    b.addEventListener('click', () => {
      if (off.has(key)) off.delete(key); else off.add(key);
      b.classList.toggle('is-on', !off.has(key));
      b.setAttribute('aria-pressed', String(!off.has(key)));
      applyState();
    });
    chipsEl.appendChild(b);
  }

  // ---- picking
  const v = new THREE.Vector3();
  const screen = nodes.map(() => ({ x: 0, y: 0, z: 0, ok: false }));
  function pick(cx, cy, reach = 26) {
    let best = -1, bd = reach;
    nodes.forEach((n, i) => {
      const s = screen[i];
      if (!s.ok || level[i] < 0.1) return;
      const d = Math.hypot(s.x - cx, s.y - cy);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; fly.on = false; });
  function tapAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const i = pick(clientX - rect.left, clientY - rect.top);
    if (i >= 0) select(i, true); else if (selected >= 0) select(-1, true);
    return i >= 0 ? nodes[i].title : null;
  }
  function hoverAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const i = pick(clientX - rect.left, clientY - rect.top);
    if (i !== hover) { hover = i; canvas.style.cursor = i >= 0 ? 'pointer' : 'grab'; applyState(); }
  }
  canvas.addEventListener('pointerup', (e) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 5) tapAt(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => hoverAt(e.clientX, e.clientY));
  canvas.addEventListener('pointerleave', () => { if (hover >= 0) { hover = -1; applyState(); } });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    uniforms.uPx.value = h * renderer.getPixelRatio() / 0.93;
    const shift = w > 820 ? Math.min(400, w * 0.3) / 2 : 0;
    if (shift) camera.setViewOffset(w, h, shift, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.05 }).observe(wrap);

  const tmp = new THREE.Vector3(), white = new THREE.Color(1, 1, 1), col = new THREE.Color();
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
    uniforms.uTime.value = time;

    if (wander && time > wanderAt) { wanderStep(); wanderAt = time + 5.5; }
    if (fly.on) {
      const kf = 1 - Math.exp(-dt * 2.6);
      controls.target.lerp(fly.target, kf);
      tmp.subVectors(camera.position, controls.target);
      const d = tmp.length();
      tmp.multiplyScalar(lerp(d, fly.dist, kf) / d);
      camera.position.copy(controls.target).add(tmp);
      if (controls.target.distanceTo(fly.target) < 0.05 && Math.abs(d - fly.dist) < 0.1) fly.on = false;
    }
    controls.update();

    // ease brightness
    let dirty = false;
    for (let i = 0; i < nodes.length; i++) {
      const d = level[i] - cur[i];
      if (Math.abs(d) > 0.002) { cur[i] += d * Math.min(1, dt * 7); dirty = true; }
      const pulseS = 1 + Math.sin(time * 1.4 + i) * 0.06 + (i === selected ? 0.5 : i === hover ? 0.3 : 0);
      cores[i].scale.setScalar(cores[i].userData.base * pulseS);
      cores[i].material.opacity = Math.min(1, cur[i]);
    }
    if (dirty) {
      for (let p = 0; p < total; p++) pAlpha[p] = cur[pNode[p]];
      pGeo.attributes.aAlpha.needsUpdate = true;
    }
    for (let li = 0; li < links.length; li++) {
      linkCur[li] += (linkLevel[li] - linkCur[li]) * Math.min(1, dt * 7);
      const a = 0.2 * linkCur[li];
      for (let o = li * SEG * 6, e = o + SEG * 6; o < e; o++) lCol[o] = lBase[o] * a;
    }
    lGeo.attributes.color.needsUpdate = true;
    pulse.forEach((p, i) => {
      p.t += p.speed * dt;
      if (p.t > 1) { p.t = 0; p.dir = -p.dir; }
      curves[p.li].getPoint(p.dir > 0 ? p.t : 1 - p.t, tmp).toArray(uPos, i * 3);
      const o = (p.li * SEG + Math.floor((p.dir > 0 ? p.t : 1 - p.t) * (SEG - 0.01))) * 6;
      col.setRGB(lBase[o], lBase[o + 1], lBase[o + 2]).lerp(white, 0.45).multiplyScalar(Math.min(1, linkCur[p.li]) * Math.sin(p.t * Math.PI));
      col.toArray(uCol, i * 3);
    });
    uGeo.attributes.position.needsUpdate = true; uGeo.attributes.color.needsUpdate = true;

    renderer.render(scene, camera);

    const w = canvas.clientWidth, h = canvas.clientHeight;
    nodes.forEach((n, i) => {
      v.copy(pos[i]).project(camera);
      const s = screen[i];
      s.ok = v.z < 1 && v.z > -1;
      s.x = (v.x * 0.5 + 0.5) * w; s.y = (-v.y * 0.5 + 0.5) * h;
      const el = labels[i];
      if (!s.ok || s.x < -80 || s.x > w + 80 || s.y < -20 || s.y > h + 20) { el.style.display = 'none'; return; }
      el.style.display = '';
      const depth = camera.position.distanceTo(pos[i]);
      el.style.transform = `translate(-50%, 0) translate(${s.x.toFixed(1)}px, ${(s.y + 10 + 380 * weight(n, i) / depth).toFixed(1)}px)`;
      el.style.setProperty('--depth', THREE.MathUtils.clamp(1.4 - depth / 230, 0.4, 1).toFixed(2));
      el.style.zIndex = String(1000 - Math.round(depth));
      s.ly = s.y + 10 + 380 * weight(n, i) / depth; s.d = depth;
    });
    // hide a label when a nearer one already covers its spot, so taps hit what they show
    const placed = [];
    nodes.map((n, i) => i)
      .filter((i) => labels[i].style.display !== 'none' && labels[i].classList.contains('is-on'))
      .sort((a, b) => (b === hover) - (a === hover) || (b === selected) - (a === selected) || screen[a].d - screen[b].d)
      .forEach((i) => {
        const s = screen[i], hw = nodes[i].title.length * 3.6 + 8;
        const hit = placed.some((q) => Math.abs(q.x - s.x) < q.hw + hw && Math.abs(q.ly - s.ly) < 20);
        labels[i].style.visibility = hit ? 'hidden' : '';
        if (!hit) placed.push({ x: s.x, ly: s.ly, hw });
      });
  }

  resize(); applyState(); renderPanel();
  requestAnimationFrame(frame);
  // entry points for input that is not a pointer (the hand controller)
  const orb = new THREE.Spherical(), arm = new THREE.Vector3();
  function moveCamera(change) {
    fly.on = false; setWander(false);
    orb.setFromVector3(arm.copy(camera.position).sub(controls.target));
    change(orb);
    orb.phi = THREE.MathUtils.clamp(orb.phi, 0.15, Math.PI - 0.15);
    orb.radius = THREE.MathUtils.clamp(orb.radius, 20, 230);
    camera.position.copy(controls.target).add(arm.setFromSpherical(orb));
  }
  return {
    canvas,
    select: (id) => select(index.get(id), true),
    tapAt, hoverAt,
    orbit: (dx, dy) => moveCamera((o) => { o.theta -= dx * 0.006; o.phi -= dy * 0.006; }),
    zoomBy: (f) => moveCamera((o) => { o.radius *= f; }),
    // zoom in on the node nearest a point, or just closer when none is near; returns the node's title
    zoomInAt: (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect(), i = pick(clientX - rect.left, clientY - rect.top, 110);
      if (i < 0 || i === selected) { setWander(false); zoom(0.65); return null; }
      select(i, true); return nodes[i].title;
    },
    // step back: close the open node if there is one ('all'), otherwise move the camera away ('out')
    zoomOut: () => { setWander(false); if (selected >= 0) { select(-1, true); return 'all'; } zoom(1.5); return 'out'; },
  };
}
