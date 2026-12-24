// ===== 타석 화면의 3D 선수 (타자, 투수) =====
// 경기장 그림(1671 x 941)과 같은 자리에서 보는 카메라로 3D 선수를 그린 뒤, 2D 화면의 그 순서에 끼워 넣어요.
// 3D 파일을 못 받았거나 기기가 3D를 못 하면 ok()가 거짓이고, 전처럼 2D 그림이 나와요.
(function () {
  'use strict';
  const K = window.__K, { S, ctx: g } = K, V = '?v=1225f';
  const cl = (v, a, b) => Math.max(a, Math.min(b, v)), lp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
  // 카메라: 그림 속 홈플레이트, 투수판, 타석 선에서 계산한 값 (소실점 x, y, 초점 거리, 눈높이 미터)
  // bat = KT가 치는 화면(1671 x 941), kt = KT가 던지는 화면(1344 x 756, 투수판 폭 0.61m와 홈플레이트 폭 0.43m에서 잼)
  const VIEW = { bat: [923, 377, 2419, 0.9], kt: [672, 377, 2556, 0.883], final: [800, 452, 2400, 0.9], intro: [672, 430, 2200, 0.9] };      // final = 우승 장면(1600 x 900), intro = 덕아웃(1344 x 756)
  let [CX, CY, F, EYE] = VIEW.bat, view = '';
  function use(v) { if (view === v) return; view = v; if (v === 'field') return; [CX, CY, F, EYE] = VIEW[v]; if (cam) { cam.position.set(0, EYE, 0); cam.quaternion.set(0, 0, 0, 1); cam.updateMatrix(); cam.updateMatrixWorld(true); } }
  const HIT = 35, HRHIT = 42, LOAD = 20, REL = 47, CONTACT = 125;       // 스윙·홈런이 맞는 장, 발을 내디딘 장, 투수가 공을 놓는 장, 누른 뒤 맞기까지
  const TUNE = K.kidTune = { wide: 0.5, bat: { x: 505, y: 900, h: 862, turn: 150, line: 0.03 }, pit: { x: 945, y: 478, h: 214, turn: 0, line: 0.045 },
    kpit: { x: 273, y: 667, h: 400, turn: 176, line: 0.032 }, obat: { x: 766, y: 470, h: 226, turn: 20, turn0: -24, line: 0.045 } };
  let L3 = null, off = false, R = null, scene = null, cam = null, tip = null, knob = null, sweet = null, tall = 4;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  async function boot() {
    if (!window.THREE || !window.Player3D || !K.gl3) return;
    const buf = await fetch('models/kid.glb' + V).then(r => { if (!r.ok) throw Error('kid.glb ' + r.status); return r.arrayBuffer(); });
    const L = await Player3D.load(buf, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `art/kid/${i}.jpg${V}`));
    R = K.gl3; scene = new THREE.Scene(); const sun = new THREE.DirectionalLight(0xffffff, 1); sun.position.set(-3, 5, 6); scene.add(sun);
    cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = false; view = ''; use('bat');
    // 방망이의 양 끝과 공이 잘 맞는 자리 (왼손에서 잰 자리)
    const P = L.partAt('방망이', 'LeftHand'), far = (a) => P.reduce((m, p) => p.distanceTo(a) > m.distanceTo(a) ? p : m, P[0]);
    const mean = P.reduce((m, p) => m.add(p), V3(0, 0, 0)).multiplyScalar(1 / P.length), A = far(mean), B = far(A), end = [A, B].sort((a, b) => a.length() - b.length());
    const ring = e => { const n = P.filter(p => p.distanceTo(e) < 0.12); return n.reduce((m, p) => m.add(p), V3(0, 0, 0)).multiplyScalar(1 / n.length); };
    knob = ring(end[0]); tip = ring(end[1]); sweet = knob.clone().lerp(tip, 0.8);
    L3 = L;
  }

  // ---------- 선수 ----------
  const men = {};
  // 유니폼: KT는 검은 윗옷에 흰 바지, 다른 팀은 흰 옷에 팀 색. 가슴과 등에 팀 이름을 글자로 씀 (구단 로고는 쓰지 않음)
  const WORD = { '두산 베어스': 'BEARS', 'LG 트윈스': 'TWINS', '삼성 라이온즈': 'LIONS', '롯데 자이언츠': 'GIANTS', '한화 이글스': 'EAGLES', 'SSG 랜더스': 'LANDERS', 'NC 다이노스': 'DINOS', '키움 히어로즈': 'HEROES', 'KIA 타이거즈': 'TIGERS' };
  const KTL = { shirt: '34333c', sleeve: '1d1c22', trim: 'd8232f', word: 'KT WIZ', ink: '#ffffff', edge: '#d8232f' };
  const teamLook = t => (t && t.name && t.c1 && t.name !== (K.KT_T || {}).name) ? { cap: t.c1, trim: t.c1, shoe: t.c1, sleeve: t.c1, word: WORD[t.name] || '', ink: t.c1, edge: '#ffffff' } : KTL;
  function man(role, face, team, gear, no) {
    const key = role + face + (team.cap || 'kt'); let p = men[role];
    if (!p) { p = men[role] = L3.make({ face, team, ...gear }); p.key = key; p.root.visible = false; scene.add(p.root); p.pose([['서있기', 0, 1]]); }
    else if (p.key !== key) { p.key = key; p.set({ face, team }); }
    p.words(team.word, no, team.ink, team.edge);
    return p;
  }
  function stand(p, T) {                                // 그림의 (x, y)에 발을 딛고, 키가 h가 되게
    const d = F * EYE / (T.y - CY), s = T.h * d / F / tall;
    p.root.position.set((T.x - CX) * d / F, 0, -d); p.root.scale.setScalar(s); p.root.rotation.y = T.turn * Math.PI / 180; p.root.updateMatrixWorld(true);
  }
  const toPic = v => { const d = -v.z; return [CX + F * v.x / d, CY + F * (EYE - v.y) / d, d]; };      // 3D 자리 → 그림 자리
  const toWorld = (X, Y, d) => V3((X - CX) * d / F, EYE - (Y - CY) * d / F, -d);
  function spot(p, bone, v) { const a = p.at(p.bones[bone]); return p.root.localToWorld(v.clone().applyQuaternion(a.q).add(a.p)); }

  // 선수 하나를 3D 판에 그리고, 지금 2D 화면의 [x0, y0, x1, y1] 자리에 옮겨 그림
  function stamp(p, box, line, max) {
    const M = g.getTransform(), W = g.canvas.width, H = g.canvas.height;
    const x0 = Math.max(box[0], -M.e / M.a), y0 = Math.max(box[1], -M.f / M.d), x1 = Math.min(box[2], (W - M.e) / M.a), y1 = Math.min(box[3], (H - M.f) / M.d);
    if (x1 - x0 < 2 || y1 - y0 < 2) return;
    const C0 = R.domElement, q = Math.min(M.a, max, C0.width / (x1 - x0), C0.height / (y1 - y0)), w = Math.floor((x1 - x0) * q), h = Math.floor((y1 - y0) * q), C = C0;
    const n = 0.4, f = 60, X = CX - x0, Y = CY - y0;
    cam.projectionMatrix.set(2 * F * q / w, 0, -(2 * X * q / w - 1), 0, 0, 2 * F * q / h, -(1 - 2 * Y * q / h), 0, 0, 0, -(f + n) / (f - n), -2 * f * n / (f - n), 0, 0, -1, 0);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    for (const k in men) men[k].root.visible = Array.isArray(p) ? p.includes(men[k]) : men[k] === p; if (cup) cup.visible = !!p.cup;
    L3.line.userData.w.value = line; R.setClearColor(0, 0); R.setViewport(0, 0, w, h); R.setScissor(0, 0, w, h); R.setScissorTest(true); R.clear(); R.render(scene, cam); R.setScissorTest(false);
    g.drawImage(C, 0, C.height - h, w, h, x0, y0, w / q, h / q);
  }
  // 판 크기는 가장 큰 그림(타자)에 맞춰 화면이 바뀔 때만 한 번 정함 (그리는 도중에 바꾸면 한 장이 어긋남)
  let fitKey = '';
  function fit() {
    const M = g.getTransform(), W = g.canvas.width, H = g.canvas.height, k = W + 'x' + H, B = view === 'bat' ? [1460, 1005, 1.35] : view === 'field' ? [300, 300, 4] : view === 'final' ? [1600, 900, 1.5] : view === 'intro' ? [1150, 760, 1.5] : [640, 620, 2.2]; if (R.outputEncoding !== THREE.sRGBEncoding) R.outputEncoding = THREE.sRGBEncoding;
    const q = Math.min(M.a * 1.2, B[2]), w = Math.ceil(Math.min(B[0], W / M.a) * q), h = Math.ceil(Math.min(B[1], H / M.a) * q), C = R.domElement, same = !K.gl3big && fitKey === k;
    if (same && C.width >= w && C.height >= h) return;
    R.setPixelRatio(1); R.setSize(Math.max(w, 840, same ? C.width : 0), Math.max(h, 730, same ? C.height : 0), false); K.gl3big = false; fitKey = k;
  }
  function shadow(x, y, r, a) { g.save(); g.translate(x, y); g.scale(1, 0.2); const q = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r); q.addColorStop(0, `rgba(60,20,0,${a})`); q.addColorStop(1, 'rgba(60,20,0,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore(); }

  // ---------- 투수 ----------
  const PT = [[0, 0], [190, 7], [430, 19], [600, 33], [740, REL], [2000, 90]];            // 던지기 시작한 뒤 흐른 시간 → 동작의 장
  const curve = (L, e) => { for (let i = 1; i < L.length; i++) if (e <= L[i][0]) return lp(L[i - 1][1], L[i][1], (e - L[i - 1][0]) / (L[i][0] - L[i - 1][0])); return L[L.length - 1][1]; };
  // 기다릴 때는 홈을 보고 서서 글러브에 공을 모으고, 던지기 시작하면 몸을 돌림. 다 던지면 다시 홈을 봄
  function throwing(p, t, e) {
    const w = e < 0 ? 0 : e < 1500 ? ease(cl(e / 190, 0, 1)) : 1 - ease(cl((e - 1500) / 320, 0, 1)), still = 10 + 8 * Math.sin(t / 520);
    const c = TUNE.wide, calm = v => [['서있기', still, v * (1 - c)], ['수비준비', still, v * c]];          // 다리를 조금 벌리고 섬
    if (w <= 0) p.pose(calm(1)); else if (w >= 1) p.pose([['투구', curve(PT, e), 1]]); else p.pose([...calm(1 - w), ['투구', curve(PT, e), w]]);
    if (w < 1) p.arms('투구', 0, 1 - w);
    const ball = e < 740 || e > 1700; if (p.o.ball !== ball) p.set({ ball });
  }
  const rels = {};
  function relOf(p, role) { const k = p.key; if (!rels[role] || rels[role].k !== k) { p.pose([['투구', REL, 1]]); rels[role] = { k, p: toPic(spot(p, 'RightHand', V3(0, 0.25, 0))) }; } }
  const thrown = t => S.pitcherPose === 'pitch' ? t - S.pitcherT0 : -1;
  function pitcher(t, face) {                             // 상대 투수 (앞모습)
    use('bat'); const T = TUNE.pit, p = man('투수', face, teamLook(K.OPP), { hat: 'cap', glove: true }, K.curPit().no); fit(); stand(p, T); relOf(p, 'pit'); throwing(p, t, thrown(t));
    shadow(T.x + 4, T.y - 1, 62, 0.4); stamp(p, [T.x - 190, T.y - 290, T.x + 190, T.y + 40], T.line, 2.2);
  }
  function ktPitcher(t, face, no) {                       // KT 투수 (뒷모습, 등번호)
    use('kt'); const T = TUNE.kpit, p = man('KT투수', face, KTL, { hat: 'cap', glove: true }, no); fit(); stand(p, T); relOf(p, 'kpit'); throwing(p, t, thrown(t));
    shadow(T.x + 6, T.y - 2, 128, 0.4); stamp(p, [T.x - 300, T.y - 500, T.x + 340, T.y + 80], T.line, 2.2);
  }

  // ---------- 주자 ----------
  // 미끄러져 들어가기: 몸을 뒤로 눕히고 왼다리는 뻗고 오른다리는 접음 (k = 0~1)
  function sliding(p, k) {
    p.turn('Hips', -58 * k, 0, 0); p.turn('LeftUpLeg', -26 * k, 0, 0); p.turn('RightUpLeg', -62 * k, 0, -14 * k); p.turn('RightLeg', 78 * k, 0, 0);
    p.turn('Neck', 30 * k, 0, 0); p.turn('LeftArm', 0, 0, 62 * k); p.turn('RightArm', -20 * k, 0, -105 * k);
  }
  // 팔다리를 앞뒤로 더 크게 흔들기: 지금 기울어진 각도를 k배만큼 더함
  function stride(p, a, b, k) { const A = p.at(p.bones[a]).p.clone(), B = p.at(p.bones[b]).p, r = Math.atan2(B.z - A.z, Math.max(0.05, A.y - B.y)); p.turn(a, -r * k * 180 / Math.PI, 0, 0); }
  // X, Y = 발 자리, H = 서 있는 키(그림 크기), lean = 카메라가 내려다보는 각도, way = 뛰는 쪽(카메라에서 본 방향), run·slide = 0~1
  function runner(i, face, X, Y, H, lean, way, run, slide, t, a) {
    H *= 0.88; lean *= 0.45;      // 2D 수비수와 키를 맞추고, 헬멧이 얼굴을 가리지 않게 덜 내려다봄
    use('field'); fit(); const p = man('주자' + i, face, K.G.top ? KTL : teamLook(K.OPP), { hat: 'helmet' }), M = g.getTransform(), sc = H / (tall * (0.97 * Math.cos(lean) + 0.08)), w = cl(run, 0, 1), still = 20 + 14 * Math.sin(t / 420 + i);
    const L = w > 0 ? [['달리기', (t / 300 + i * 0.37) % 1 * 21, w]] : []; if (w < 1) L.push(['서있기', still, (1 - w) * 0.15], ['수비준비', still, (1 - w) * 0.85]); p.pose(L);
    if (w > 0) { stride(p, 'LeftUpLeg', 'LeftLeg', 0.75 * w); stride(p, 'RightUpLeg', 'RightLeg', 0.75 * w); stride(p, 'LeftArm', 'LeftForeArm', 0.5 * w); stride(p, 'RightArm', 'RightForeArm', 0.5 * w); p.turn('Spine', 7 * w, 0, 0); }
    p.turn('Neck', -9 - 12 * w * (1 - slide), 0, 0); if (slide > 0) sliding(p, slide);
    p.root.scale.setScalar(1); p.root.position.set(0, -0.76 * slide, 0); const side = cl(Math.sin(way) / 0.35, -1, 1), c = Math.cos(way);       // 뛰는 쪽을 보되 얼굴이 보이게 살짝 앞으로 돌림 (멀어질 때는 옆모습)
    p.root.rotation.y = side * lp(lp(38, 64 - 14 * c, w), 66, slide) * Math.PI / 180; p.root.updateMatrixWorld(true);
    const x0 = X - H * 0.95, y0 = Y - H * 1.25, bw = H * 1.9, bh = H * 1.65, C = R.domElement, q = Math.min(M.a * 2, C.width / bw, C.height / bh), W = Math.floor(bw * q), h = Math.floor(bh * q);
    if ((x0 + bw) * M.a + M.e < 0 || x0 * M.a + M.e > g.canvas.width || (y0 + bh) * M.d + M.f < 0) return;
    cam.position.set(0, 30 * Math.sin(lean), 30 * Math.cos(lean)); cam.rotation.set(-lean, 0, 0); cam.updateMatrix(); cam.updateMatrixWorld(true);
    cam.projectionMatrix.makeOrthographic((x0 - X) / sc, (x0 - X) / sc + W / q / sc, (Y - y0) / sc, (Y - y0) / sc - h / q / sc, 1, 60); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    for (const k in men) men[k].root.visible = men[k] === p;
    L3.line.userData.w.value = cl(1.7 / sc, 0.045, 0.09); R.setClearColor(0, 0); R.setViewport(0, 0, W, h); R.setScissor(0, 0, W, h); R.setScissorTest(true); R.clear(); R.render(scene, cam); R.setScissorTest(false);
    g.save(); g.globalAlpha = a == null ? 1 : a; g.imageSmoothingQuality = 'high'; g.drawImage(C, 0, C.height - h, W, h, x0, y0, W / q, h / q); g.restore();
  }

  // ---------- 등장 ----------
  // 방망이를 어깨에 걸치고 걷다가, 멈춰서 연습 스윙
  // o = { opp, face, x, y(발 자리), h(키), hz(땅이 멀어져 만나는 높이), up(계단 높이), walk: 0~1, step: 걸은 걸음, sw: 연습 스윙을 시작한 뒤 흐른 시간(없으면 -1), turn }
  const AIR = [[0, 0], [260, 12], [470, 27], [590, 38], [900, 52], [1250, 53]];       // 연습 스윙: 시간 → 동작의 장
  function airPose(p, t, o, s) {
    const w = s < 0 ? 0 : s < 230 ? ease(s / 230) : 1 - ease(cl((s - 880) / 370, 0, 1)), v = 1 - w, m = o.walk, still = 20 + 14 * Math.sin(t / 420);
    const wm = o.warm || 0, u = v * (1 - wm);           // warm = 계단 위에서 기다리며 몸풀기
    p.pose([['달리기', (o.step * 10.5 + 5) % 21, 0.55 * m * u], ['서있기', still, (1 - 0.55 * m) * u], ['몸풀기', (t * 0.03) % 179, wm * v], ['스윙', curve(AIR, Math.max(0, s)), w]]); if (u > 0) p.arms('타격준비', 0, u);
    if (v * m > 0) { p.turn('Spine', 0, 0, 5 * Math.sin(o.step * Math.PI) * v * m); p.turn('Neck', 0, 0, -4 * Math.sin(o.step * Math.PI) * v * m); }
  }
  function walkup(t, o) {
    use('intro'); CY = o.hz; fit(); const p = man(o.opp ? '상대타자' : '타자', o.face, o.opp ? teamLook(K.OPP) : KTL, { hat: 'helmet', bat: true }, K.curBat().no), hop = o.up + o.h * 0.022 * Math.abs(Math.sin(o.step * Math.PI)) * o.walk;
    stand(p, { x: o.x, y: o.y, h: o.h, turn: o.turn }); if (hop) { p.root.position.y += hop * -p.root.position.z / F; p.root.updateMatrixWorld(true); }
    shadow(o.x, o.y - o.up - 2, o.h * 0.27, 0.42); airPose(p, t, o, o.sw);
    if (o.sw > 480 && o.sw < 820) {                     // 방망이가 지나간 자국
      const a = 1 - cl((o.sw - 640) / 180, 0, 1), P = [], N = 9; for (let i = 0; i <= N; i++) { const u = o.sw - 95 * (1 - i / N); if (u < 470) continue; airPose(p, t, o, u); P.push([toPic(spot(p, 'LeftHand', knob.clone().lerp(tip, 1 - 0.55 * i / N))), toPic(spot(p, 'LeftHand', tip))]); }
      for (let i = 1; i < P.length; i++) { const [a0, b0] = P[i - 1], [a1, b1] = P[i]; g.fillStyle = `rgba(255,250,232,${0.7 * a * i / P.length})`; g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(b0[0], b0[1]); g.lineTo(b1[0], b1[1]); g.lineTo(a1[0], a1[1]); g.fill(); }
      airPose(p, t, o, o.sw);
    }
    stamp(p, [o.x - o.h, o.y - o.up - o.h * 1.22, o.x + o.h, o.y + o.h * 0.13], 0.032, 1.5);
  }

  // 덕아웃에 선 같은 팀 선수: 얼굴마다 한 번만 찍어서 흐리고 그늘진 작은 그림으로 간직함 (한 장면에 하나씩). kind 0 = 서 있기, 1 = 두 팔 들고 응원
  let benchS = {}, benchT = -1; const BU = [3.4, 4.8, 0.15];       // 그림에 담는 폭, 높이, 발밑 여유 (선수 좌표)
  function bench(t, face, opp, kind) {
    const team = opp ? teamLook(K.OPP) : KTL, key = face + (team.cap || 'kt') + kind; if (benchS[key]) return benchS[key]; if (benchT === t) return null; benchT = t; if (Object.keys(benchS).length > 60) for (const k in benchS) if (!k.includes(team.cap || 'kt')) delete benchS[k];      // 많이 쌓이면 다른 팀 것만 비움
    use('intro'); fit(); const p = man('벤치', face, team, { hat: 'cap' }), C = R.domElement, w = 340, h = 480; p.pose([['서있기', 12 + face * 4, 0.7], ['수비준비', 20, 0.3]]); if (kind) { p.grab('Left', V3(0.95, 2.55, 0.3), 1); p.grab('Right', V3(-0.95, 2.55, 0.3), 1); }
    p.root.position.set(0, 0, 0); p.root.scale.setScalar(1); p.root.rotation.y = (face % 3 - 1) * 0.2; p.root.updateMatrixWorld(true);
    cam.position.set(0, 0, 30); cam.quaternion.set(0, 0, 0, 1); cam.updateMatrix(); cam.updateMatrixWorld(true); cam.projectionMatrix.makeOrthographic(-BU[0] / 2, BU[0] / 2, BU[1] - BU[2], -BU[2], 1, 60); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    for (const k in men) men[k].root.visible = men[k] === p; if (cup) cup.visible = false;
    L3.line.userData.w.value = 0.05; R.setClearColor(0, 0); R.setViewport(0, 0, w, h); R.setScissor(0, 0, w, h); R.setScissorTest(true); R.clear(); R.render(scene, cam); R.setScissorTest(false);
    cam.position.set(0, EYE, 0); cam.updateMatrix(); cam.updateMatrixWorld(true);
    const mk = () => { const c = document.createElement('canvas'); c.width = w / 2; c.height = h / 2; return c; }, a = mk(), c = mk(), x = c.getContext('2d'); a.getContext('2d').drawImage(C, 0, C.height - h, w, h, 0, 0, w / 2, h / 2);
    x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1 / 13; for (let i = 0; i < 13; i++) { const r = i ? (i < 7 ? 1.5 : 3) : 0, q = i * Math.PI / 3 + (i > 6 ? 0.5 : 0); x.drawImage(a, r * Math.cos(q), r * Math.sin(q)); }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(20,28,58,.36)'; x.fillRect(0, 0, w, h); c.t0 = t; return benchS[key] = c;
  }

  // ---------- 우승 장면 ----------
  // P = [{ id, face, x, y(발 자리), run, cheer(0~1 팔 들기), kind(1 = 주먹 하나), up(뛰어오른 높이), turn, hold(트로피 왼쪽 1, 오른쪽 -1) }]
  // c = 트로피 { up: 땅에서 뜬 높이, z: 앞으로 나온 정도(몸 크기 기준), k: 손이 닿은 정도, a: 진하기, spin }. 두 선수가 양쪽에서 함께 들어요
  let cup = null;
  function party(P, c, t, box) {
    use('final'); fit(); const show = [], open = { handL: 'open', handR: 'open' }, two = [];
    if (!cup) { const m = new THREE.TextureLoader().load('art/cup.webp' + V); m.encoding = THREE.sRGBEncoding; const G = new THREE.PlaneGeometry(1.455, 2.1); G.translate(0, 1.05, 0); cup = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: m, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide })); cup.visible = false; scene.add(cup); }
    for (const o of P) {
      const p = o.p = man(o.id, o.face, KTL, { hat: 'cap', ...(o.kind === 1 ? {} : open) }), h = 0.98 * (o.y - CY); shadow(o.x, o.y - 2, h * 0.27, 0.42 * (1 - Math.min(0.5, (o.up || 0) / h)));
      stand(p, { x: o.x, y: o.y, h, turn: o.turn || 0 }); if (o.up) { p.root.position.y += o.up * -p.root.position.z / F; p.root.updateMatrixWorld(true); } if (o.hold) two.push(p.root); show.push(p);
    }
    if (c && c.a > 0) {
      const y = c.at[1], d = F * EYE / (y - CY), sc = 0.98 * (y - CY) * d / F / tall, on = two.length === 2 && c.k > 0;
      cup.position.set((c.at[0] - CX) * d / F, c.up * sc + (on ? c.k * (two[0].position.y + two[1].position.y) / 2 : 0), -d + c.z * sc); cup.scale.setScalar(sc * (c.s || 1)); cup.scale.x *= Math.cos(c.spin || 0); cup.material.opacity = c.a; show.cup = true;
      if (c.up < 0.4) shadow(c.at[0], y - 2, 70, 0.4);
    }
    for (const o of P) {
      const p = o.p, h = 0.98 * (o.y - CY), w = cl(o.run || 0, 0, 1), still = 20 + 14 * Math.sin(t / 420 + o.x), k = cl(o.cheer || 0, 0, 1);
      const L = w > 0 ? [['달리기', (t / 300 + o.x * 0.013) % 1 * 21, w]] : []; if (w < 1) { const r = 0.4 - 0.22 * k; L.push(['서있기', still, (1 - w) * (1 - r)], ['수비준비', still, (1 - w) * r]); } p.pose(L);
      if (w > 0) { stride(p, 'LeftUpLeg', 'LeftLeg', 0.6 * w); stride(p, 'RightUpLeg', 'RightLeg', 0.6 * w); }
      if (o.up > 2) { const u = cl(o.up / (h * 0.1), 0, 1); p.turn('LeftUpLeg', -18 * u, 0, 10 * u); p.turn('LeftLeg', 46 * u, 0, 0); p.turn('RightUpLeg', 6 * u, 0, -12 * u); p.turn('RightLeg', 30 * u, 0, 0); }
      const wave = 0.14 * Math.sin(t / 130 + o.x), arm = (s, m) => { if (k > 0) p.grab(s, V3(m * lp(0.8, 1.0 + wave, k), lp(1.2, 2.5 + Math.abs(wave), k), 0.3), 1); };
      if (o.hold) {                                     // 안쪽 손은 트로피 받침을, 바깥 손은 번쩍
        const s = o.hold > 0 ? 'Left' : 'Right'; if (c && c.k > 0) { const v = cup.position.clone(); v.x -= o.hold * 0.45 * cup.scale.y; v.y += 0.24 * cup.scale.y; p.root.worldToLocal(v); const r = p.at(p.bones[s + 'Hand']).p; p.grab(s, r.lerp(v, ease(cl(c.k, 0, 1))), 1); }
        arm(o.hold > 0 ? 'Right' : 'Left', -o.hold);
      } else { arm('Left', 1); if (o.kind !== 1) arm('Right', -1); }
    }
    stamp(show, box, 0.034, 1.5);
  }

  // ---------- 타자 ----------
  // 두 타석: KT 타자(뒤에서 봄)와 상대 타자(투수 쪽에서 봄). dir = 홈플레이트가 있는 쪽, zone = 존 가운데와 반폭
  const seat = (T, v, dir, zone, sh, box, max) => ({ T, v, dir, zone, sh, box, max, u: T.h / (T.y - VIEW[v][1]) * VIEW[v][3] / 1.483, mem: { swing: false, back: 0, last: null, bunt: 0 } });
  const SEAT = { bat: seat(TUNE.bat, 'bat', 1, [930, 150], [6, 235], [-760, 0, 700, 965], 1.35), obat: seat(TUNE.obat, 'kt', -1, [663, 44], [-1, 62], [-230, 0, 230, 510], 2.6) };
  let ST = SEAT.bat, mem = ST.mem;
  // 맞는 순간 방망이의 좋은 자리가 그림의 (X, Y)에 오도록, 얼마나 돌리고 옮길지 미리 계산
  // 기다릴 때(turn0)와 맞는 순간(turn)에 몸이 보는 쪽이 다르면, 휘두르며 돌아감 (k = 0~1)
  function facing(p, k) { const T = ST.T; if (T.turn0 == null) return; p.root.rotation.y = lp(T.turn0, T.turn, k) * Math.PI / 180; p.root.updateMatrixWorld(true); }
  const plans = {}, BACK = -0.12;                       // 번트는 앞발이 홈플레이트를 밟지 않게 조금 물러서서
  function plan(p, clip, f, X, Y) {
    const key = clip + f + '|' + Math.round(X) + '|' + Math.round(Y) + '|' + p.key; if (plans[key]) return plans[key];
    const bunt = clip === '번트', pt = knob.clone().lerp(tip, bunt ? 0.93 : 0.8 + 0.12 * cl(ST.dir * (X - ST.zone[0]) / ST.zone[1], 0, 1)), x0 = p.root.position.x, u = ST.u, P = { step: bunt ? BACK * u * ST.dir : 0 }, near = ST.dir > 0 ? 2 : 0.6, ry = p.root.rotation.y; facing(p, 1); let ax = X, ay = Y;      // 바깥쪽 공은 방망이 끝 쪽으로
    for (let i = 0; i < 7; i++) {
      p.root.position.x = x0 + P.step; p.root.updateMatrixWorld(true); p.pose([[clip, f, 1]]);
      const inv = p.root.matrixWorld.clone().invert(), s0 = spot(p, 'LeftHand', pt), a = spot(p, 'LeftHand', knob).applyMatrix4(inv), d = -s0.z, b = s0.clone().applyMatrix4(inv), c = toWorld(ax, ay, d).applyMatrix4(inv);
      // 절반은 손을 옮기고 절반은 방망이를 기울여서, 팔이 억지로 늘어나지 않게
      const sh = c.clone().sub(b).multiplyScalar(bunt ? 0.85 : 0.55), rot = new THREE.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), c.clone().sub(a.clone().add(sh)).normalize()), keep = p.at(p.bones.LeftHand).p.sub(a);      // 손잡이 끝 둘레로 돌린 만큼 손도 옮김
      P.rot = rot; P.d = sh.add(keep.clone().applyQuaternion(rot).sub(keep)); p.bat(P.rot, P.d, 1);
      const q = toPic(spot(p, 'LeftHand', pt)), ex = X - q[0], ey = Y - q[1]; P.off = Math.hypot(ex, ey); if (P.off < near) break;
      ay += ey * 0.8; P.step = ST.dir * cl(ST.dir * (P.step + ex * 0.9 * q[2] / F), (bunt ? BACK * 2 : -0.1) * u, 0.42 * u);      // 모자란 만큼 몸이 따라감
    }
    p.root.position.x = x0; p.root.rotation.y = ry; p.root.updateMatrixWorld(true); return plans[key] = P;
  }
  function follow(p, P, w) { p.root.position.x += P.step * w; p.root.updateMatrixWorld(true); }
  const swingF = (s, f0) => s < 50 ? lp(f0, Math.max(f0, 27.5), ease(s / 50)) : s < CONTACT ? lp(Math.max(f0, 27.5), HIT, (s - 50) / 75) : HIT + 19 * (1 - Math.pow(1 - cl((s - CONTACT) / 560, 0, 1), 1.7));
  const waitF = t => 12 + 0.7 * Math.sin(t / 900);      // 치기 전에는 가만히: 숨만 쉬듯 아주 조금
  // 휘두르는 자세: s = 누른 뒤 흐른 시간
  function swung(p, s, o) {
    facing(p, ease(cl(s / 105, 0, 1)));
    if (o.hr && s > CONTACT) { const w = cl((s - CONTACT) / 14, 0, 1), f = HRHIT + 0.034 * (s - CONTACT); p.pose([['홈런', f, w], ['스윙', HIT, 1 - w]]); }
    else { const w = ease(cl(s / 45, 0, 1)); p.pose(w < 1 ? [['스윙', swingF(s, o.f0), w], ['타격준비', waitF(performance.now()), 1 - w]] : [['스윙', swingF(s, o.f0), 1]]); }       // 가만히 서 있다가 바로 휘두르기로
    if (o.plan) { const w = s < CONTACT ? ease(cl((s - 40) / 80, 0, 1)) : 1 - ease(cl((s - CONTACT) / 150, 0, 1)); p.root.position.x = o.x0 + o.plan.step * (s < CONTACT ? lp(0.6 * o.f0 / LOAD, 1, ease(cl(s / 100, 0, 1))) : 1); p.root.updateMatrixWorld(true); if (w > 0.002) p.bat(o.plan.rot, o.plan.d, w); }
  }
  // 방망이가 지나간 자국
  function trail(p, s, o, blue) {
    const a = cl((s - 60) / 40, 0, 1) * (1 - cl((s - 190) / 90, 0, 1)); if (a <= 0) return; const P = [], N = 12, span = 40;
    for (let i = 0; i <= N; i++) { const u = s - span * (1 - i / N); if (u < 45) continue; swung(p, u, o); P.push([toPic(spot(p, 'LeftHand', knob.clone().lerp(tip, 1 - 0.6 * i / N))), toPic(spot(p, 'LeftHand', tip))]); }
    g.save(); g.lineJoin = 'round';
    for (let i = 1; i < P.length; i++) { const [a0, b0] = P[i - 1], [a1, b1] = P[i], k = i / P.length; g.fillStyle = blue ? `rgba(90,205,255,${0.85 * a * k})` : `rgba(255,250,232,${0.72 * a * k})`; g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(b0[0], b0[1]); g.lineTo(b1[0], b1[1]); g.lineTo(a1[0], a1[1]); g.fill(); }
    g.restore(); swung(p, s, o);
  }
  // b = 공, o = { face, lift: 발 내딛기 0~1, aim: 공이 오는 그림 자리, miss, s: 휘두른 뒤 시간(없으면 기다리기), blue }
  function batter(b, t, o, at) {
    ST = SEAT[at || 'bat']; mem = ST.mem; use(ST.v); const T = ST.T, p = man(at === 'obat' ? '상대타자' : '타자', o.face, at === 'obat' ? teamLook(K.OPP) : KTL, { hat: 'helmet', bat: true }, K.curBat().no);
    fit(); stand(p, T); const wait = w => [['타격준비', waitF(t), w]];
    shadow(T.x + ST.sh[0], T.y - 2, ST.sh[1], 0.42);
    if (S.batterPose === 'bunt') {
      const u = cl((t - (S.buntT0 || 0)) / 320, 0, 1), f = u < 1 ? 34 * ease(u) : 34 + 2 + 2 * Math.sin(t / 500), pl = o.aim ? plan(p, '번트', 34, o.aim[0], o.aim[1] - 6) : null;
      p.pose([['번트', f, 1]]); const w = pl ? ease(cl(o.near, 0, 1)) * ease(u) : 0, st = lp(BACK * ease(u), pl ? pl.step : 0, w); follow(p, { step: st }, 1);
      if (u < 1) p.pose([['번트', f, ease(cl(u * 3, 0, 1))], ...wait(1 - ease(cl(u * 3, 0, 1)))]);
      if (w > 0) p.bat(pl.rot, pl.d, w); mem.last = null; mem.swing = false; mem.bunt = { at: t, step: st };
    } else if (o.s != null) {
      if (!mem.swing) { mem.swing = true; mem.f0 = LOAD * o.lift; }
      const q = { f0: mem.f0, x0: p.root.position.x, hr: !!(b && b.hold), plan: o.aim ? plan(p, '스윙', HIT, o.aim[0], o.aim[1]) : mem.last && mem.last.q.plan }; mem.last = { s: o.s, q, at: t };
      swung(p, o.s, q); trail(p, o.s, q, o.blue);
    } else {
      if (mem.swing) { mem.swing = false; mem.back = t; }
      const bk = mem.bunt ? cl((t - mem.bunt.at) / 260, 0, 1) : 1; if (bk >= 1) mem.bunt = null;                 // 번트 자세에서 돌아오기
      const k = mem.back ? cl((t - mem.back) / 380, 0, 1) : 1, w = ease(k); facing(p, mem.last && w < 1 ? 1 - w : 0); const li = cl(o.lift * 4, 0, 1), l = mem.last;
      if (bk < 1) { const v = ease(bk); follow(p, mem.bunt, 1 - v); p.pose([...wait(v), ['번트', 34 * (1 - v), 1 - v]]); }
      else if (w < 1 && l) { const h = l.q.hr; if (l.q.plan) follow(p, l.q.plan, 1 - w); p.pose([...wait(w), [h ? '홈런' : '스윙', h ? HRHIT + 0.034 * (l.s - CONTACT) : swingF(l.s, l.q.f0), 1 - w]]); }
      else { if (li > 0 && o.to) follow(p, plan(p, '스윙', HIT, o.to[0], o.to[1]), 0.6 * o.lift); p.pose([...wait(1 - li), ['스윙', LOAD * o.lift, li]]); }       // 발을 내디디며 공 쪽으로
    }
    stamp(p, [T.x + ST.box[0], ST.box[1] - (ST.v === 'bat' ? 40 : 0), T.x + ST.box[2], ST.box[3]], T.line, ST.max);
  }

  boot().catch(e => { off = true; console.warn('3D 선수를 못 받아서 2D 그림으로 나와요', e); });
  // 아이패드에서 다른 앱에 갔다 오면 3D 그림판이 비워질 때가 있음: 되살아날 때까지는 2D 그림이 나오고, 덕아웃 그림은 다시 찍음
  let lost = false; if (K.gl3) { const c = K.gl3.domElement; c.addEventListener('webglcontextlost', () => { lost = true; benchS = {}; }); c.addEventListener('webglcontextrestored', () => { lost = false; benchS = {}; }); }
  K.kid = { ok: () => !!L3 && !off && !lost, pitcher, batter, ktPitcher, runner, party, walkup, bench, BU, rel: k => (rels[k || 'pit'] || {}).p || null, fail: e => { off = true; console.error(e); }, plan, toPic, spot, men, get sweet() { return sweet; }, get L() { return L3; } };
})();
