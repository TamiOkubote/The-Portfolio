import * as THREE from 'three';
import { NODES, STATEMENTS, CATS } from './data.js';
import { tileTexture, featureTexture } from './cards.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const span = (p, a, b) => clamp((p - a) / (b - a));

// scroll timeline
const T_TUNNEL = 0.44;
const T_BLUE = 0.5;
const T_ROOM = 0.55;

function blueMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Color('#0a2bd6') }, uB: { value: new THREE.Color('#2f6bff') }, uC: { value: new THREE.Color('#9fc0ff') } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; varying vec3 vN; varying vec3 vV;
      void main(){ float f = 1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
        vec3 c = mix(uB, uA, smoothstep(0.0, 0.75, f)); c = mix(c, uC, pow(f, 5.0)*0.8);
        gl_FragColor = vec4(c, 1.0); }`,
  });
}

export function createIntro({ canvas, section, els, opening }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor('#06070c');
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#06070c', 30, 120);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);

  const story = NODES.filter((n) => n.cat !== 'skill' && n.cat !== 'theme');
  const featured = NODES.filter((n) => n.featured).sort((a, b) => a.featured - b.featured);
  const texCache = new Map();
  const tex = (i) => {
    const node = story[i % story.length];
    const variant = (i * 5 + Math.floor(i / story.length) * 3) % 8;
    const key = node.id + ':' + variant;
    if (!texCache.has(key)) texCache.set(key, tileTexture(node, variant));
    return texCache.get(key);
  };

  // ---------------------------------------------------------- tunnel
  const tunnel = new THREE.Group();
  scene.add(tunnel);
  const RINGS = 13, GAP_Z = 4.3, TILE_L = 3.5, R0 = 10, R1 = 4.6, TILT = 0.3;
  const rings = [];
  let ti = 0;
  for (let i = 0; i < RINGS; i++) {
    const r = lerp(R0, R1, i / (RINGS - 1));
    const ring = new THREE.Group();
    ring.position.z = -i * GAP_Z;
    const count = Math.max(5, Math.floor((Math.PI * 2 * r) / (TILE_L * 1.6 + 0.5)));
    const w = ((Math.PI * 2 * r) / count) * 0.9;
    for (let k = 0; k < count; k++) {
      const holder = new THREE.Group();
      holder.rotation.z = (k / count) * Math.PI * 2;
      const panel = i === 0 && opening?.panels[k];
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 1.6), new THREE.MeshBasicMaterial({ map: panel?.texture ?? tex(ti) }));
      ti++;
      holder.userData = { panel, angle: holder.rotation.z, r, w };
      mesh.material.color.setScalar(0.8);
      mesh.position.y = -r;
      mesh.rotation.x = -Math.PI / 2 + TILT;
      holder.add(mesh);
      ring.add(holder);
    }
    ring.userData.speed = (i % 2 ? -1 : 1) * (0.05 + 0.012 * i);
    ring.rotation.z = i * 0.7;
    rings.push(ring);
    tunnel.add(ring);
  }
  const END_Z = -(RINGS - 1) * GAP_Z - 7;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(3.6, 48, 32), blueMaterial());
  orb.position.z = END_Z;
  orb.material.fog = false;
  tunnel.add(orb);

  // Project the scattered cards onto the front plane. Each successive ring
  // winds into place a little later, leaving the scroll scene at its normal pose.
  function assemble(progress) {
    const units = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / canvas.clientHeight;
    rings.forEach((ring, i) => {
      const t = ease(span(progress, i * 0.035, 0.58 + i * 0.035));
      ring.rotation.z = i * 0.7 - (i ? (1 - t) * (Math.PI * 1.5 + i * 0.12) : 0);
      ring.children.forEach((holder) => {
        const { panel, angle, r, w } = holder.userData;
        const mesh = holder.children[0];
        if (panel) {
          holder.rotation.z = lerp(panel.angle, angle + 2 * Math.PI, t);
          mesh.rotation.z = -(panel.angle > Math.PI ? panel.angle - 2 * Math.PI : panel.angle) * (1 - t);
          mesh.position.y = -lerp(panel.radius * units, r, t);
          mesh.scale.setScalar(lerp(panel.width * units / w, 1, t));
        } else {
          mesh.position.y = -r * lerp(0.42, 1, t);
          mesh.scale.setScalar(t);
        }
        mesh.rotation.x = (-Math.PI / 2 + TILT) * t;
      });
    });
    orb.scale.setScalar(ease(span(progress, 0.25, 0.8)));
  }

  // ---------------------------------------------------------- room
  const room = new THREE.Group();
  room.visible = false;
  scene.add(room);
  const floor = new THREE.Mesh(new THREE.SphereGeometry(70, 96, 48), blueMaterial());
  floor.position.y = -70;
  room.add(floor);

  const wall = new THREE.Group();
  room.add(wall);
  const WALL_R = 17, COLS = 22, ROWS = 4;
  const tw = ((Math.PI * 2 * WALL_R) / COLS) * 0.9, th = tw / 1.6;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const a = ((col + (row % 2) * 0.5) / COLS) * Math.PI * 2;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(tw, th), new THREE.MeshBasicMaterial({ map: tex(ti++) }));
      mesh.position.set(Math.sin(a) * WALL_R, 0.4 + row * (th + 0.35) + th / 2, -Math.cos(a) * WALL_R);
      mesh.rotation.y = -a;
      mesh.material.color.setScalar(0.6);
      wall.add(mesh);
    }
  }

  // silhouette
  const fig = new THREE.Group();
  const black = new THREE.MeshBasicMaterial({ color: '#04050a' });
  const part = (geo, x, y, z = 0) => { const m = new THREE.Mesh(geo, black); m.position.set(x, y, z); fig.add(m); return m; };
  part(new THREE.SphereGeometry(0.13, 20, 16), 0, 1.68);
  part(new THREE.CapsuleGeometry(0.19, 0.5, 6, 14), 0, 1.2).scale.z = 0.6;
  part(new THREE.CapsuleGeometry(0.075, 0.72, 4, 10), -0.1, 0.45);
  part(new THREE.CapsuleGeometry(0.075, 0.72, 4, 10), 0.1, 0.45);
  part(new THREE.CapsuleGeometry(0.055, 0.56, 4, 10), -0.27, 1.14).rotation.z = -0.1;
  part(new THREE.CapsuleGeometry(0.055, 0.56, 4, 10), 0.27, 1.14).rotation.z = 0.1;
  fig.position.set(0, -0.02, -0.6);
  room.add(fig);

  // featured card
  const feat = new THREE.Group();
  const FW = 8, FH = 5;
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(FW + 0.14, FH + 0.14), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  const featMat = new THREE.MeshBasicMaterial({ map: null });
  const featMesh = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), featMat);
  featMesh.position.z = 0.01;
  feat.add(frame, featMesh);
  feat.position.set(0, 4.45, -3.6);
  room.add(feat);
  const featTex = featured.map((n) => featureTexture(n));
  let featIdx = -1, featFrom = -1, featT = 1;

  // ---------------------------------------------------------- state
  let target = 0, sp = 0, mx = 0, my = 0, smx = 0, smy = 0, visible = true, last = performance.now(), time = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function measure() {
    const r = section.getBoundingClientRect();
    target = clamp(-r.top / (section.offsetHeight - innerHeight));
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 58 : 38;
    camera.updateProjectionMatrix();
  }
  addEventListener('scroll', measure, { passive: true });
  addEventListener('resize', () => { resize(); measure(); });
  addEventListener('pointermove', (e) => { mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / innerHeight) * 2 - 1; });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(section);

  // statements
  const stEls = STATEMENTS.map((s) => {
    const d = document.createElement('div');
    d.className = 'statement';
    d.innerHTML = `<span class="k">${s.k}</span><p>${s.t}</p>`;
    els.statements.appendChild(d);
    return d;
  });

  function setCaption(i) {
    const n = featured[i];
    els.capNum.textContent = `${String(i + 1).padStart(2, '0')} / ${String(featured.length).padStart(2, '0')}`;
    els.capTitle.textContent = n.title;
    els.capRole.textContent = `${n.role} · ${n.date}`;
    els.capDot.style.background = CATS[n.cat].color;
  }

  function frame_(now) {
    requestAnimationFrame(frame_);
    if (!visible) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; time += dt;
    const prev = sp;
    sp += (target - sp) * (reduce ? 1 : 1 - Math.exp(-dt * 6));
    const vel = (sp - prev) / Math.max(dt, 1e-3);
    const progress = opening?.progress ?? 1;
    const reveal = ease(span(progress, 0.46, 0.94));
    smx += (mx * reveal - smx) * 0.05; smy += (my * reveal - smy) * 0.05;

    const inRoom = sp >= T_BLUE;
    tunnel.visible = !inRoom; room.visible = inRoom;
    scene.fog.far = inRoom ? 400 : 120;

    if (!inRoom) {
      const tp = ease(span(sp, 0.02, T_TUNNEL + 0.05));
      const z = lerp(46, END_Z + 4.2, tp);
      camera.position.set(smx * 1.2 * (1 - tp), -smy * 0.8 * (1 - tp), z);
      camera.rotation.set(smy * 0.04, -smx * 0.05, tp * 0.9);
      if (opening) {
        assemble(progress);
        if (progress === 1) opening = null;
      } else {
        for (const r of rings) r.rotation.z += r.userData.speed * dt * (reduce ? 0 : 1) + vel * dt * r.userData.speed * 60;
      }
    } else {
      const rp = span(sp, T_BLUE, 1);
      const rise = ease(span(sp, T_BLUE, T_ROOM + 0.03));
      camera.position.set(smx * 0.6, lerp(0.5, 2.3, rise) - smy * 0.2, lerp(12, 10.6, rp));
      camera.lookAt(smx * 0.3, lerp(2.4, 3.5, rise), -4);
      wall.rotation.y = -rp * 1.6 + (reduce ? 0 : time * 0.012);

      const idx = Math.min(featured.length - 1, Math.floor(span(sp, T_ROOM, 0.985) * featured.length));
      if (idx !== featIdx) { featFrom = featIdx; featIdx = idx; featT = featFrom < 0 ? 1 : 0; if (featT === 1) featMat.map = featTex[idx]; setCaption(idx); }
      if (featT < 1) {
        const before = featT;
        featT = Math.min(1, featT + dt * 2.6);
        if (before < 0.5 && featT >= 0.5) featMat.map = featTex[featIdx];
        feat.scale.x = Math.max(0.02, Math.abs(Math.cos(featT * Math.PI)));
      } else feat.scale.x = 1;
      feat.position.y = 4.45 + Math.sin(time * 0.8) * 0.06;
      feat.rotation.y = smx * -0.08;
    }

    // overlays
    els.title.style.opacity = reveal * (1 - span(sp, 0.015, 0.07));
    els.title.style.transform = `translateY(${-span(sp, 0, 0.07) * 40}px)`;
    els.hint.style.opacity = reveal * (1 - span(sp, 0.005, 0.03));
    const blue = Math.min(span(sp, T_TUNNEL - 0.015, T_BLUE - 0.012), 1 - span(sp, T_BLUE, T_ROOM));
    els.blue.style.opacity = clamp(blue);
    const a0 = 0.075, a1 = T_TUNNEL - 0.02, step = (a1 - a0) / stEls.length;
    stEls.forEach((d, i) => {
      const local = (sp - (a0 + i * step)) / step;
      const o = clamp(Math.min(local / 0.22, (1 - local) / 0.22));
      d.style.opacity = o;
      d.style.transform = `translateY(${(0.5 - local) * 46}px)`;
      d.style.visibility = o > 0.01 ? 'visible' : 'hidden';
    });
    const capO = span(sp, T_ROOM, T_ROOM + 0.03);
    els.caption.style.opacity = capO;
    els.caption.style.visibility = capO > 0.01 ? 'visible' : 'hidden';
    els.progress.style.transform = `scaleX(${sp})`;

    renderer.render(scene, camera);
  }

  resize(); measure(); sp = target;
  requestAnimationFrame(frame_);
}
