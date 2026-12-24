// ===== 3D 화면 (카메라 · 선수 배치 · 공 · 효과) =====
(function () {
  'use strict';
  const K = window.__K;
  const { S } = K;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  // 경기 계산 좌표(z = 투수 쪽 +) → 3D 좌표(z = 투수 쪽 -)
  const W3 = (x, y, z) => V3(x, y, -z);

  // 3D를 쓸 수 없을 때: 빈 화면 대신 이유를 알려 줌
  const no3d = msg => { const el = document.getElementById('noGL'); el.textContent = msg; el.hidden = false; K.render3d = () => {}; K.fireworks = () => {}; };
  if (!window.THREE) { no3d('3D 화면을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.'); return; }
  const glc = document.getElementById('gl');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { no3d('이 기기나 브라우저에서는 3D 화면을 켤 수 없어요. 아이패드 사파리에서 열거나, 앱을 모두 닫고 다시 열어 주세요.'); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  K.gl3 = renderer;                                     // 3D 선수(kid3d.js)도 이 판을 같이 써요
  const scene = new THREE.Scene();
  const stadium = ST.build(scene);
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 900);
  window.__onResize = (w, h) => { K.gl3big = true; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  window.__onResize(window.innerWidth, window.innerHeight);

  // ---------- 선수 ----------
  const pool = {};
  let used = new Set();
  function look(t) { return { c1: t.c1, c2: t.c2, jersey: t.jersey, helmet: t.helmet, logo: t.logo }; }
  function getP(key, base, extra) {
    let p = pool[key];
    if (!p) {
      let h = 0; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
      const Cls = typeof KC !== 'undefined' && KC.ready ? KC.Player : CH.Player;
      p = new Cls(Object.assign({ model: h % 4 }, base, extra));
      pool[key] = p; scene.add(p.root);
    }
    used.add(key);
    p.root.visible = true;
    return p;
  }
  let SIZE = 1.85;
  function place(p, x, zOld, yaw, pose, y) {
    if (p.size !== SIZE) { p.size = SIZE; p.scale(SIZE); }
    p.root.position.set(x, y || 0, -zOld);
    p.root.rotation.y = yaw;
    p.root.updateMatrixWorld();
    p.update(pose, performance.now());
    return p;
  }
  const faceHome = (x, zOld) => Math.atan2(-x, zOld);
  // Kenney 모델을 다 불러오면 기존(도형) 선수들을 지우고 새 모델로 다시 만듦
  function clearPool() { for (const k in pool) { scene.remove(pool[k].root); delete pool[k]; } }
  if (typeof KC !== 'undefined') KC.load('models/').then(ok => { if (ok) clearPool(); });
  function endFrame() {
    for (const k in pool) if (!used.has(k)) pool[k].root.visible = false;
    used = new Set();
  }
  const teamKey = t => (t && t.name) || 'kt';

  // ---------- 공 ----------
  const ballTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const g = c.getContext('2d'); g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, 128, 64);
    g.strokeStyle = '#e0262b'; g.lineWidth = 3;
    g.beginPath(); for (let x = 0; x <= 128; x += 2) { const y = 32 + Math.sin(x / 128 * Math.PI * 4) * 18; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    return new THREE.CanvasTexture(c);
  })();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), new THREE.MeshBasicMaterial({ map: ballTex }));
  scene.add(ball);
  const ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3, depthWrite: false }));
  ballShadow.rotation.x = -Math.PI / 2; scene.add(ballShadow);
  const ghosts = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(ball.geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08 + i * 0.05, depthWrite: false }));
    scene.add(m); ghosts.push(m);
  }
  const hist = [];
  function setBall(p, scale) {
    if (!p) { ball.visible = ballShadow.visible = false; ghosts.forEach(g => g.visible = false); hist.length = 0; return; }
    ball.visible = ballShadow.visible = true;
    ball.position.copy(p); ball.scale.setScalar(scale || 1); ball.rotation.x += 0.4;
    ballShadow.position.set(p.x, 0.09, p.z); ballShadow.scale.setScalar((scale || 1) * (1 + p.y * 0.05));
    hist.push(p.clone()); if (hist.length > 7) hist.shift();
    ghosts.forEach((g, i) => { const h = hist[i]; g.visible = !!h && hist.length > 2; if (h) { g.position.copy(h); g.scale.setScalar((scale || 1) * (0.5 + i * 0.08)); } });
  }

  // ---------- 불꽃·빛 효과 (슈퍼볼, 슈퍼 차지, 슈퍼 홈런) ----------
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const fx = [];
  for (let i = 0; i < 40; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff8800, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    s.visible = false; scene.add(s); fx.push(s);
  }
  let fxN = 0;
  function fxReset() { fx.forEach(s => s.visible = false); fxN = 0; }
  function fxAdd(p, size, color, op) {
    const s = fx[fxN++]; if (!s) return;
    s.visible = true; s.position.copy(p); s.scale.setScalar(size); s.material.color.set(color); s.material.opacity = op == null ? 1 : op;
  }
  const FIRE = ['#ff2a00', '#ff5a00', '#ff8a00', '#ffb000', '#ffd84a', '#fff2a0'];
  function fireTrail(scale, gold) {
    const n = hist.length;
    hist.forEach((h, i) => {
      const k = (i + 1) / n;
      const j = V3((Math.random() - 0.5) * 0.06 * scale, (Math.random() - 0.5) * 0.06 * scale + (1 - k) * 0.05 * scale, (Math.random() - 0.5) * 0.06 * scale);
      fxAdd(h.clone().add(j), (0.16 + 0.22 * k) * scale, gold ? (k > 0.6 ? '#fff6b0' : '#ffc400') : FIRE[Math.min(5, Math.floor(k * 6))], 0.55 + 0.45 * k);
      fxAdd(h.clone().add(j.multiplyScalar(-1.5)), (0.1 + 0.12 * k) * scale, gold ? '#ffe066' : '#ff3d00', 0.5 * k);
    });
    if (n) fxAdd(hist[n - 1], 0.55 * scale, gold ? '#ffe680' : '#ff9a1a', 0.9);
  }
  function aura(t) {
    const c = V3(-0.82, 1.0, 0.25), pulse = 0.5 + 0.5 * Math.sin(t / 120);
    fxAdd(c, 3.2 + pulse * 0.6, '#ffcc00', 0.35 + pulse * 0.2);
    fxAdd(V3(c.x, 0.2, c.z), 2.6, '#ffe066', 0.4);
    for (let k = 0; k < 16; k++) {
      const a = t / 240 + k / 16 * Math.PI * 2, up = ((t / 800 + k / 16) % 1);
      fxAdd(V3(c.x + Math.cos(a) * 0.95, up * 2.4, c.z + Math.sin(a) * 0.95), 0.35 + 0.12 * Math.sin(t / 90 + k), k % 2 ? '#fff3a0' : '#ffb300', 1 - up);
    }
  }

  // ---------- 스윙 잔상 (리본) ----------
  const TRAIL = 12;
  const trailGeo = new THREE.BufferGeometry();
  const trailPos = new Float32Array(TRAIL * 2 * 3), trailAlpha = new Float32Array(TRAIL * 2);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('alpha', new THREE.BufferAttribute(trailAlpha, 1));
  const idx = []; for (let i = 0; i < TRAIL - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  trailGeo.setIndex(idx);
  const trailMesh = new THREE.Mesh(trailGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float alpha; varying float va; void main(){ va = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying float va; void main(){ gl_FragColor = vec4(1.0, 0.97, 0.85, va); }'
  }));
  trailMesh.frustumCulled = false; scene.add(trailMesh);
  const trailPts = [];
  const _a = V3(0, 0, 0), _b = V3(0, 0, 0);
  function updateTrail(p, active) {
    if (active && p && p.bat) {
      p.root.updateMatrixWorld(true);
      trailPts.push([p.batBaseWorld(_a).clone(), p.batTipWorld(_b).clone()]);
      if (trailPts.length > TRAIL) trailPts.shift();
    } else if (trailPts.length) trailPts.shift();
    trailMesh.visible = trailPts.length > 1;
    for (let i = 0; i < TRAIL; i++) {
      const q = trailPts[Math.max(0, Math.min(trailPts.length - 1, i - (TRAIL - trailPts.length)))];
      const al = trailPts.length ? Math.max(0, (i - (TRAIL - trailPts.length)) / TRAIL) * 0.55 : 0;
      [0, 1].forEach(j => {
        const v = q ? q[j] : _a;
        trailPos.set([v.x, v.y, v.z], (i * 2 + j) * 3); trailAlpha[i * 2 + j] = q ? al * (j ? 1 : 0.3) : 0;
      });
    }
    trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.alpha.needsUpdate = true;
  }

  // ---------- 스트라이크 존 ----------
  const zone = new THREE.Group(); scene.add(zone);
  (() => {
    const Z = { hw: 0.27, cy: 0.8, hh: 0.33 };
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(Z.hw * 2, Z.hh * 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false }));
    zone.add(fill);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    [[0, Z.hh, Z.hw * 2 + 0.02, 0.012], [0, -Z.hh, Z.hw * 2 + 0.02, 0.012], [Z.hw, 0, 0.012, Z.hh * 2], [-Z.hw, 0, 0.012, Z.hh * 2]].forEach(([x, y, w, h]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, 0.001); zone.add(m);
    });
    zone.position.set(0, Z.cy, -0.3);
  })();

  // ---------- 카메라 ----------
  const camPos = V3(0, 30, 60), camLook = V3(0, 0, -30), wantPos = V3(0, 0, 0), wantLook = V3(0, 0, 0);
  let lastView = '';
  function setCam(view, t, snap) {
    let fov = 40;
    if (view === 'intro') {   // 등장: 타자 앞에서 비추며 따라감
      const p = introAt(t), close = clamp((p.u - 0.75) / 0.25, 0, 1);
      wantLook.set(p.x + 0.3 + close * 0.3, 0.95 - close * 0.05, -p.z);   // 왼쪽의 응원가 창에 가리지 않게
      wantPos.set(p.x + lerp(2.6, 1.7, close), lerp(1.5, 1.15, close), -p.z - lerp(5.2, 3.9, close)); fov = 34;
    } else if (view === 'bat') { wantPos.set(0.6, 2.25, 6.6); wantLook.set(-0.45, 0.9, -14); fov = 33; }
    else if (view === 'pitch') { wantPos.set(1.0, 2.5, -27.3); wantLook.set(0, 0.95, 0); fov = 20; }
    else if (view === 'field') {
      const fb = fieldBall(t);
      const bx = fb ? fb.p[0] : 0, bz = fb ? -fb.p[2] : -20;
      wantLook.set(bx * 0.55, fb ? Math.min(fb.p[1] * 0.7, 24) : 0, Math.min(-14, bz * 0.75 - 6));
      wantPos.set(wantLook.x * 0.6, 34, wantLook.z + 56); fov = 46;
    } else if (view === 'result' || view === 'final') { wantPos.set(0, 5.5, -6); wantLook.set(0, 2.2, -18.4); fov = 42; }
    else { // 메뉴: 경기장을 천천히 돌아봄
      const a = t / 9000;
      wantLook.set(0, 4, -32); wantPos.set(Math.sin(a) * 62, 30 + Math.sin(a * 0.7) * 6, -32 + Math.cos(a) * 62); fov = 45;
    }
    if (cam.aspect < 1) fov = Math.min(80, fov * 1.45);
    const jump = snap || view !== lastView;
    lastView = view;
    const k = jump ? 1 : (view === 'field' ? 0.07 : 0.2);
    camPos.lerp(wantPos, k); camLook.lerp(wantLook, k);
    cam.position.copy(camPos); cam.lookAt(camLook);
    if (S.shakeUntil && t < S.shakeUntil) { const m = (S.shakeUntil - t) / 900 * (view === 'field' ? 1.2 : 0.06); cam.position.x += (Math.random() - 0.5) * m; cam.position.y += (Math.random() - 0.5) * m; }
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  function project(v) {
    const p = v.clone().project(cam);
    return { x: (p.x + 1) / 2 * K.W, y: (1 - p.y) / 2 * K.H, z: p.z };
  }

  // ---------- 장면별 선수 배치 ----------
  function pitchT(t) { return S.pitcherPose === 'pitch' ? clamp((t - S.pitcherT0) / 1000, 0, 1) : 0; }
  function batPose(t) {
    if (S.batterPose === 'bunt') return { pose: 'bunt', k: clamp((t - (S.buntT0 || 0)) / 220, 0, 1) };
    if (S.batterPose === 'swing') return { pose: 'bat', swing: clamp((t - S.swingT0) / 320, 0, 1) };
    let load = 0;
    const b = S.ball;
    if (S.pitcherPose === 'pitch') load = clamp((pitchT(t) - 0.35) / 0.35, 0, 1);
    if (b && b.mode === 'pitch' && b.done) load = clamp(1 - (t - b.t0 - b.dur) / 300, 0, 1);
    return { pose: 'bat', load, swing: -1 };
  }
  function drawDefense(def, t, opt) {
    const tk = teamKey(def), now = performance.now();
    S.fielders.forEach((f, i) => {
      let pose = { pose: 'ready', phase: i };
      if (opt.field && f.to) {
        const k = clamp((t - f.t0) / Math.max(1, f.t1 - f.t0), 0, 1);
        f.pos = [lerp(f.from[0], f.to[0], k), lerp(f.from[1], f.to[1], k)];
        if (k > 0 && k < 1) pose = { pose: 'run', phase: i };
        else if (k >= 1 && t - f.t1 < 700) pose = { pose: 'catch' };
      }
      if (opt.cheer) pose = { pose: 'cheer', phase: i, mood: 'happy' };
      let yaw = faceHome(f.pos[0], f.pos[1]);
      if (pose.pose === 'run' && f.to) yaw = Math.atan2(f.to[0] - f.from[0], -(f.to[1] - f.from[1]));
      const p = getP('f:' + tk + f.key, look(def), { glove: true, outline: opt.outline !== false, sleeve: true });
      place(p, f.pos[0], f.pos[1], yaw, pose);
    });
  }
  function drawPitcher(pit, t, cheer) {
    const p = getP('p:' + pit.key + teamKey(pit), Object.assign(look(pit), { no: pit.no, name: pit.name, short: pit.name }), { glove: true });
    place(p, 0, 18.4, 0, cheer ? { pose: 'cheer', mood: 'happy' } : { pose: 'pitch', t: pitchT(t) }, 0.25);
  }
  function drawCatcher(def, view) {
    const p = getP('c:' + teamKey(def), look(def), { glove: true, mask: true, sleeve: true });
    place(p, view === 'bat' ? 0.1 : 0, -1.05, Math.PI, { pose: 'crouch' });
  }
  function drawUmpire() {
    const p = getP('ump', { c1: '#1f2733', c2: '#3a4657', jersey: '#2b3340', helmet: '#1f2733', pants: '#4a5363' }, { mask: true, sleeve: true });
    place(p, 0.15, -1.9, Math.PI, { pose: 'umpire' });
  }
  // ---------- 타자 등장 ----------
  function introAt(t) {           // 대기 타석에서 타석까지 걸어오는 위치
    const I = S.intro, e = t - I.t0, u = clamp(e / I.walk, 0, 1), s = u * (2 - u) * 0.35 + u * 0.65;
    return { u, e, x: lerp(-8.6, -0.82, s), z: lerp(-2.6, 0.05, s) };
  }
  function drawIntro(b, t) {
    const p = getP('b:' + b.key + teamKey(b), Object.assign(look(b), { no: b.no, name: b.name, short: String(b.name).replace(/^[^ ]+ /, '') }), { bat: true, flap: true });
    const a = introAt(t), dirYaw = Math.atan2(7.78, -2.65);
    if (a.u < 1) return place(p, a.x, a.z, dirYaw - 0.25 * Math.sin(a.u * 3.14), { pose: 'walk' }, 0.05);
    // 타석에 도착: 몸을 돌려 연습 스윙을 하고 자세 잡기
    const w = a.e - S.intro.walk, turn = clamp(w / 350, 0, 1), c = (w - 700) % 2300, n = Math.floor((w - 700) / 2300);
    const left = S.intro.dur - a.e, sw = w > 700 && n < S.intro.swings && left > 700 && c < 900 ? clamp(c / 620, 0, 1) : -1;
    return place(p, a.x, a.z, lerp(dirYaw, Math.PI / 2, turn), { pose: 'bat', load: 0, swing: sw }, 0.05);
  }
  function drawBatter(b, t) {
    const p = getP('b:' + b.key + teamKey(b), Object.assign(look(b), { no: b.no, name: b.name, short: String(b.name).replace(/^[^ ]+ /, '') }), { bat: true, flap: true });
    place(p, -0.82, 0.05, Math.PI / 2, batPose(t));
    return p;
  }

  // ---------- 공 위치 ----------
  function pitchBallPos(b, t) {
    const s = clamp((t - b.t0) / b.dur, 0, 1.25);
    const x = lerp(b.from[0], b.to[0], s), z = lerp(b.from[2], b.to[2], s);
    const y = lerp(b.from[1], b.to[1], s) + Math.sin(clamp(s, 0, 1) * Math.PI) * 0.35;
    return W3(x, y, z);
  }
  function fieldBall(t) {
    const b = S.ball;
    if (!b || b.mode !== 'field') return null;
    const segs = b.segs;
    let seg = segs[0];
    if (t < seg.t0) return { p: seg.from };
    for (const sg of segs) if (t >= sg.t0) seg = sg;
    const s = clamp((t - seg.t0) / seg.dur, 0, b.hr && seg === segs[segs.length - 1] ? 1.15 : 1);
    const x = lerp(seg.from[0], seg.to[0], s), z = lerp(seg.from[2], seg.to[2], s);
    let y = lerp(seg.from[1], seg.to[1], s);
    if (seg.bounce) y += Math.abs(Math.sin(s * Math.PI * seg.bounce)) * seg.peak * (1 - s);
    else y += 4 * seg.peak * s * (1 - s);
    return { p: [x, Math.max(0.08, y), z] };
  }
  function basePt(p) {
    const P = K.PATH, i = Math.floor(clamp(p, 0, 3.999)), f = clamp(p, 0, 4) - i;
    return [lerp(P[i][0], P[i + 1][0], f), lerp(P[i][1], P[i + 1][1], f)];
  }

  // ---------- 2D 덧그림 (타이밍 원, 조준칸, 번쩍임, 폭죽) ----------
  const ctx = K.ctx;
  function ring(t) {
    const G = K.G, b = S.ball;
    if (!G || !G.top || !b || b.mode !== 'pitch' || b.done) return;
    const tgt = W3(b.to[0], b.to[1], b.to[2]);
    const c = project(tgt), e = project(tgt.clone().add(V3(0.27, 0, 0)));
    const pxm = Math.abs(e.x - c.x) / 0.27;
    const s = (t - b.t0) / b.dur, ideal = (b.dur - 125) / b.dur;
    const k = clamp((ideal - s) / ideal, 0, 1);
    const r0 = pxm * 0.1;
    ctx.strokeStyle = k < 0.15 ? 'rgba(255,80,80,0.95)' : 'rgba(255,215,0,0.95)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(c.x, c.y, r0 + k * pxm * 0.7, 0, 7); ctx.stroke();
    if (K.DIFFS && (K.DIFFS[K.diff()] || {}).marker) {
      ctx.fillStyle = 'rgba(255,215,0,0.35)';
      ctx.beginPath(); ctx.arc(c.x, c.y, r0, 0, 7); ctx.fill();
    }
  }
  function aimGrid() {
    const G = K.G;
    const a = project(V3(-0.27 * 1.12, 0.8 + 0.33 * 1.12, -0.3)), b = project(V3(0.27 * 1.12, 0.8 - 0.33 * 1.12, -0.3));
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    S.aimRect = { x, y, w, h };
    const aiming = G.phase === 'aim';
    ctx.fillStyle = aiming ? 'rgba(20,40,90,0.25)' : 'rgba(20,40,90,0.08)';
    ctx.fillRect(x, y, w, h);
    if (S.aim && S.aim.inZone) {
      const i = S.aim.cell % 3, j = (S.aim.cell / 3) | 0;
      ctx.fillStyle = 'rgba(255,210,63,0.7)'; ctx.fillRect(x + w * i / 3 + 2, y + h * j / 3 + 2, w / 3 - 4, h / 3 - 4);
    } else if (S.aim && aiming) {
      ctx.fillStyle = 'rgba(255,210,63,0.6)';
      ctx.fillRect(S.aim.x < 0 ? x - w * 0.32 : x + w * 1.07, y + h * 0.3, w * 0.25, h * 0.4);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = 1.5;
    for (let k = 1; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(x + w * k / 3, y); ctx.lineTo(x + w * k / 3, y + h);
      ctx.moveTo(x, y + h * k / 3); ctx.lineTo(x + w, y + h * k / 3); ctx.stroke();
    }
  }
  function flash(t) {
    const hold = S.ball && S.ball.hold;                  // 2D 홈런은 멈춤 효과가 따로 있어서 짧게만 번쩍
    const sup = S.superHR && t - S.superHR < 700 && !hold;
    const a = 1 - (t - (S.flash || 0)) / (sup ? 600 : hold ? 90 : 200);
    if (a <= 0) return;
    ctx.fillStyle = sup ? `rgba(255,214,60,${0.7 * a})` : `rgba(255,255,255,${0.6 * a})`; ctx.fillRect(0, 0, K.W, K.H);
  }
  const parts = [];
  function fireworks(n) {
    const cols = ['#ffd23f', '#ed1c24', '#ffffff', '#5ad2ff', '#7dff7a', '#ff8ad8'];
    for (let k = 0; k < (n || 4); k++) {
      const x = K.W * (0.2 + Math.random() * 0.6), y = K.H * (0.1 + Math.random() * 0.25);
      const c = cols[k % cols.length], t0 = performance.now() + k * 250;
      for (let i = 0; i < 40; i++) {
        const a = i / 40 * Math.PI * 2, v = 2 + Math.random() * 3.5;
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c, t0, life: 1400 });
      }
      parts.push({ x, y, vx: 0, vy: 0, t0, life: 900, r: Math.min(K.W, K.H) * (0.14 + Math.random() * 0.1), rot: Math.random() * 6 });      // 폭죽 그림
    }
  }
  function drawParts(t) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i], age = t - p.t0;
      if (age < 0) continue;
      if (age > p.life) { parts.splice(i, 1); continue; }
      if (p.r) { const u = age / p.life; if (K.a2) K.a2.fx('work', p.x, p.y + 14 * u, p.r * (1 - Math.pow(1 - u, 3)), 1 - u * u * u, p.rot, true); continue; }
      p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.vx *= 0.985; p.vy *= 0.985;
      ctx.globalAlpha = 1 - age / p.life; ctx.fillStyle = p.c; ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- 관중 들썩임 / 전광판 ----------
  let boardKey = '';
  function crowdAndBoard(t) {
    const G = K.G;
    const hot = S.cheerUntil && t < S.cheerUntil;
    stadium.crowdTex.offset.y = hot ? Math.abs(Math.sin(t / 90)) * 0.06 : 0;
    if (G) {
      const key = `${G.score.kt}-${G.score.opp}-${G.inning}${G.top}`;
      if (key !== boardKey) {
        if (boardKey && key.split('-').slice(0, 2).join() !== boardKey.split('-').slice(0, 2).join()) S.cheerUntil = t + 2500;
        boardKey = key;
        stadium.setBoard(G.score.kt, G.score.opp, K.OPP ? K.OPP.short : '', `${G.inning}회 ${G.top ? '초' : '말'}`);
      }
    }
  }

  // ---------- 매 프레임 ----------
  function render(t, view) {
    const G = K.G;
    ctx.clearRect(0, 0, K.W, K.H);
    if (K.art2d && K.art2d.usable(view)) {      // 타석, 타구·수비, 등장은 2D 그림으로 (3D는 쉬게 함)
      crowdAndBoard(t);
      K.art2d.draw(t, view); setBall(null); trailPts.length = 0; lastView = '2d';
      flash(t); drawParts(t);
      return;
    }
    crowdAndBoard(t);
    zone.visible = false; trailMesh.visible = false;
    fxReset();
    let batterP = null;
    SIZE = view === 'field' ? 3.3 : view === 'menu' ? 2.6 : 1.85;
    if (!G || view === 'menu' || view === 'result' || view === 'final') {
      const cheer = (view === 'result' || view === 'final') && S.celebrate;
      if (!S.fielders.length) K.resetFielders();
      if (cheer) {
        // 마운드에 모여 기뻐하는 KT 선수들
        K.KT_LINE.forEach((b, i) => {
          const a = i / 9 * Math.PI * 2, r = 3.2 + (i % 2) * 1.6;
          const p = getP('w:' + b.key, Object.assign(look(K.KT_T), { no: b.no, name: b.name, short: b.name }), { sleeve: true });
          place(p, Math.sin(a) * r, 18.4 + Math.cos(a) * r - 1, Math.sin(a) * 0.4, { pose: 'cheer', phase: i, mood: 'happy' }, 0.2);
        });
        if (Math.random() < 0.025) fireworks(1);
      } else {
        drawDefense(K.KT_T, t, { outline: false });
        drawPitcher(Object.assign({ key: 'menuP', no: 1, name: '' }, K.KT_T), t, false);
      }
      setBall(null);
      setCam(cheer ? 'result' : 'menu', t);
    } else if (view === 'field') {
      const def = K.defTeam();
      drawDefense(def, t, { field: true, outline: false });
      drawPitcher(K.curPit(), t, false);
      drawCatcher(def, 'field'); drawUmpire();
      S.runners.forEach((r, i) => {
        const n = r.to - r.from;
        const k = n > 0 ? clamp((t - r.t0) / (r.per * n), 0, 1) : 1;
        const pp = basePt(r.from + n * k), nx = basePt(r.from + n * Math.min(1, k + 0.02));
        const moving = k > 0 && k < 1;
        const p = getP('r:' + r.p.key + teamKey(r.p), Object.assign(look(r.p), { no: r.p.no, name: r.p.name, short: String(r.p.name).replace(/^[^ ]+ /, '') }), { sleeve: true, flap: true });
        const yaw = moving ? Math.atan2(nx[0] - pp[0], -(nx[1] - pp[1])) : faceHome(pp[0], pp[1]);
        place(p, pp[0], pp[1], yaw, { pose: moving ? 'run' : 'stand', phase: i });
      });
      const fb = fieldBall(t);
      setBall(fb ? W3(fb.p[0], fb.p[1], fb.p[2]) : null, 4.5);
      if (fb && S.ball.super) fireTrail(11, true);
      if (fb && S.ball.hr && fb.p[2] > 95 && !S.ball.boom) {
        S.ball.boom = true; fireworks(S.ball.super ? 10 : 5); S.cheerUntil = t + (S.ball.super ? 5000 : 3000);
        if (S.ball.super) { S.shakeUntil = t + 900; K.crowd(3.5, 0.35); K.fanfare(); }
      }
      setCam('field', t);
    } else if (view === 'intro') {
      const def = K.defTeam();
      drawDefense(def, t, { outline: false });
      drawPitcher(K.curPit(), t, false);
      place(getP('c:' + teamKey(def), look(def), { glove: true, mask: true, sleeve: true }), 1.9, -1.7, Math.PI, { pose: 'crouch' }, 0.05);   // 포수는 옆으로 비켜 있음
      drawIntro(K.curBat(), t);
      setBall(null);
      setCam('intro', t);
    } else {
      const def = K.defTeam();
      const bat = K.curBat();
      if (view === 'bat') {
        drawDefense(def, t, { outline: false });
        drawPitcher(K.curPit(), t, false);
        batterP = drawBatter(bat, t);
        zone.visible = true;
      } else {
        drawDefense(def, t, { outline: false });
        drawPitcher(K.curPit(), t, false);
        drawCatcher(def, 'pitch'); drawUmpire();
        batterP = drawBatter(bat, t);
      }
      const b = S.ball;
      if (b && b.mode === 'pitch') { setBall(pitchBallPos(b, t)); if (b.super) fireTrail(view === 'pitch' ? 3.2 : 1.3, false); }
      else if (b && b.mode === 'launch') {
        const s = clamp((t - b.t0) / 380, 0, 1);
        setBall(W3(b.from[0] + b.spray * 22 * s, b.from[1] + 9 * s * b.up, b.from[2] + 30 * s));
      } else if (b && b.mode === 'foulpop') {
        const s = clamp((t - b.t0) / b.dur, 0, 1);
        setBall(W3(b.from[0] + b.dir * 6 * s, b.from[1] + 9 * s - 6 * s * s, b.from[2] - 14 * s));
      } else setBall(null);
      if (view === 'bat' && G.charge) aura(t);
      if (b && b.mode === 'launch' && S.superHR && t - S.superHR < 600) fireTrail(1.6, true);
      const swinging = S.batterPose === 'swing' && t - S.swingT0 < 340;
      updateTrail(batterP, swinging);
      setCam(view, t);
    }
    endFrame();
    if (!K.gl3big) { renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6)); renderer.outputEncoding = THREE.LinearEncoding; window.__onResize(K.W, K.H); renderer.setViewport(0, 0, K.W, K.H); }
    renderer.render(scene, cam);
    // 덧그림
    if (G && view === 'bat') ring(t);
    if (G && view === 'pitch') aimGrid();
    flash(t);
    drawParts(t);
  }

  Object.assign(K, { render3d: render, fireworks, drawParts: () => {} });
})();
