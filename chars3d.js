// ===== 3D 치비 야구 캐릭터 (Three.js, 툰 셰이딩 + 외곽선 + IK 관절) =====
// 캐릭터 안쪽 좌표: 앞 = +z, 왼쪽 = +x, 위 = +y, 단위 u (키 약 10.3u)
const CH = (function () {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const TAU = Math.PI * 2;
  // ---------- 재료 ----------
  const grad = (() => {
    const d = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
    const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
  })();
  const matCache = {};
  function toon(color) {
    const k = 't' + color;
    if (!matCache[k]) matCache[k] = new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap: grad });
    return matCache[k];
  }
  function flat(color) {
    const k = 'b' + color;
    if (!matCache[k]) matCache[k] = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) });
    return matCache[k];
  }
  const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x241a24, side: THREE.BackSide });
  // ---------- 모양 ----------
  const G = {};
  function seg(name, r1, r2, len) {          // 아래(0)에서 위(len)로 뻗는 원기둥
    if (!G[name]) { G[name] = new THREE.CylinderGeometry(r2, r1, len, 14); G[name].translate(0, len / 2, 0); }
    return G[name];
  }
  function sph(name, r, ws, hs, ps, pl, ts, tl) {
    if (!G[name]) G[name] = new THREE.SphereGeometry(r, ws || 24, hs || 16, ps, pl, ts, tl);
    return G[name];
  }
  function mesh(geo, mat, outline, ow) {
    const m = new THREE.Mesh(geo, mat);
    if (outline) {
      const o = new THREE.Mesh(geo, OUTLINE);
      o.scale.setScalar(ow || 1.07); m.add(o);
    }
    return m;
  }
  function textTex(lines, w, h, opt) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach(L => {
      g.font = L.font;
      if (L.stroke) { g.lineWidth = L.lw || 10; g.strokeStyle = L.stroke; g.lineJoin = 'round'; g.strokeText(L.text, w / 2, L.y); }
      g.fillStyle = L.fill; g.fillText(L.text, w / 2, L.y);
    });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  function decal(tex, w, h) {
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  }

  // ---------- 동작 키프레임 ----------
  const ease = t => t * t * (3 - 2 * t);
  const L = (a, b, t) => a + (b - a) * t;
  function mix(A, B, t) {
    const o = {};
    for (const k in A) {
      const a = A[k], b = B[k] !== undefined ? B[k] : a;
      o[k] = Array.isArray(a) ? a.map((v, i) => L(v, b[i], t)) : L(a, b, t);
    }
    for (const k in B) if (o[k] === undefined) o[k] = B[k];
    return o;
  }
  function frames(F, t) {
    if (t <= F[0].t) return F[0].p;
    for (let i = 0; i < F.length - 1; i++)
      if (t <= F[i + 1].t) return mix(F[i].p, F[i + 1].p, ease((t - F[i].t) / (F[i + 1].t - F[i].t)));
    return F[F.length - 1].p;
  }
  const BASE = { hip: [0, 3.5, 0], tw: 0, ln: 0, sd: 0, look: 0, lf: [0.85, 0, 0], rf: [-0.85, 0, 0], lh: [1.9, 3.7, 0.3], rh: [-1.9, 3.7, 0.3] };
  const P = o => Object.assign({}, BASE, o);

  // 오른손 투수 (홈 쪽 = +z, 던지는 손 = 오른손 rh, -x 쪽)
  const PITCH = [
    { t: 0.00, p: P({ tw: -1.2, rf: [-0.3, 0, -0.4], lf: [0.3, 0, 1.1], lh: [-1.1, 5.0, 0.5], rh: [-1.1, 5.0, -0.1] }) },
    { t: 0.15, p: P({ tw: -1.2, rf: [-0.3, 0, -0.4], lf: [0.3, 0, 1.1], lh: [-0.9, 6.3, 0.5], rh: [-0.9, 6.3, 0.0] }) },
    { t: 0.38, p: P({ tw: -1.5, ln: -0.1, hip: [0, 3.8, -0.2], rf: [-0.3, 0, -0.4], lf: [0.0, 3.0, 0.8], lh: [-1.0, 5.7, 0.4], rh: [-1.0, 5.7, 0.0] }) },
    { t: 0.60, p: P({ tw: -0.6, ln: 0.1, hip: [0, 3.0, 0.8], rf: [-0.4, 0, -0.6], lf: [0.6, 0, 2.7], lh: [1.3, 5.4, 2.3], rh: [-2.5, 6.6, -1.8] }) },
    { t: 0.74, p: P({ tw: 0.3, ln: 0.45, hip: [0, 2.9, 1.3], rf: [-0.4, 0.2, -0.4], lf: [0.6, 0, 2.7], lh: [1.7, 4.3, 0.6], rh: [-0.8, 7.2, 2.1] }) },
    { t: 0.86, p: P({ tw: 0.9, ln: 0.8, hip: [0.2, 2.8, 1.6], rf: [-0.6, 1.9, -1.6], lf: [0.6, 0, 2.7], lh: [1.6, 4.0, -0.5], rh: [1.2, 2.7, 2.5] }) },
    { t: 1.00, p: P({ tw: 0.2, ln: 0.25, hip: [0, 3.3, 1.2], rf: [-0.7, 0, 0.7], lf: [0.7, 0, 2.2], lh: [1.3, 4.5, 1.4], rh: [-1.3, 4.1, 1.1] }) }
  ];
  // 오른손 타자 (홈플레이트 쪽 = +z, 투수 쪽 = +x, 포수 쪽 = -x)
  const STANCE = P({ hip: [-0.1, 3.2, 0], tw: -0.35, ln: 0.3, look: 1.45, lf: [1.6, 0, 0.1], rf: [-1.6, 0, 0.1], hands: [-1.2, 6.3, 0.9], bat: [-0.35, 0.88, -0.32] });
  const LOAD = P({ hip: [-0.5, 3.3, 0], tw: -0.6, ln: 0.3, look: 1.45, lf: [1.1, 1.1, 0.3], rf: [-1.6, 0, 0.1], hands: [-1.7, 6.5, 0.6], bat: [-0.5, 0.8, -0.35] });
  const SWING = [
    { t: 0.00, p: LOAD },
    { t: 0.18, p: P({ hip: [0.1, 3.0, 0], tw: -0.35, ln: 0.3, look: 1.45, lf: [2.0, 0, 0.2], rf: [-1.6, 0, 0.1], hands: [-1.6, 5.6, 1.0], bat: [-0.75, 0.25, -0.6] }) },
    { t: 0.40, p: P({ hip: [0.4, 3.0, 0], tw: 0.35, ln: 0.3, look: 1.45, lf: [2.0, 0, 0.2], rf: [-1.5, 0.35, 0.1], hands: [0.3, 4.9, 2.3], bat: [0.15, 0.0, 1.0] }) },
    { t: 0.60, p: P({ hip: [0.4, 3.0, 0], tw: 0.95, ln: 0.25, look: 1.45, lf: [2.0, 0, 0.2], rf: [-1.4, 0.45, 0.2], hands: [1.6, 5.3, 1.6], bat: [0.95, 0.1, 0.3] }) },
    { t: 0.80, p: P({ hip: [0.4, 3.05, 0], tw: 1.3, ln: 0.2, look: 1.45, lf: [2.0, 0, 0.2], rf: [-1.3, 0.5, 0.35], hands: [1.8, 6.2, 0.2], bat: [0.4, 0.5, -0.75] }) },
    { t: 1.00, p: P({ hip: [0.4, 3.1, 0], tw: 1.45, ln: 0.15, look: 1.45, lf: [2.0, 0, 0.2], rf: [-1.3, 0.5, 0.4], hands: [1.3, 6.8, -0.5], bat: [-0.2, 0.55, -0.8] }) }
  ];
  function poseOf(o, now) {
    const pose = o.pose || 'stand';
    if (pose === 'pitch') return frames(PITCH, o.t || 0);
    if (pose === 'bat') {
      if (o.swing >= 0) return frames(SWING, o.swing);
      const p = mix(STANCE, LOAD, ease(o.load || 0));
      const w = Math.sin(now / 260) * (1 - (o.load || 0));
      p.hands = [p.hands[0] + w * 0.15, p.hands[1] + w * 0.1, p.hands[2]];
      p.bat = [p.bat[0] + w * 0.12, p.bat[1], p.bat[2]];
      return p;
    }
    if (pose === 'bunt') {   // 투수 쪽으로 몸을 돌리고 방망이를 앞으로 눕혀 듦
      const B = P({ hip: [0.2, 3.0, 0.3], tw: 1.25, ln: 0.35, look: 1.45, lf: [1.3, 0, 0.7], rf: [-0.5, 0, 1.2], hands: [0.9, 5.0, 0.9], bat: [-0.05, 0.12, 1.0] });
      return o.k >= 1 ? B : mix(STANCE, B, ease(o.k || 0));
    }
    if (pose === 'ready') {
      const b = Math.sin(now / 400 + (o.phase || 0)) * 0.08;
      return P({ hip: [0, 3.0 + b, 0], ln: 0.4, lf: [1.4, 0, 0], rf: [-1.4, 0, 0], lh: [0.7, 3.3 + b, 2.0], rh: [-0.7, 3.3 + b, 2.0] });
    }
    if (pose === 'crouch') return P({ hip: [0, 1.7, -0.6], ln: 0.3, lf: [1.7, 0, 0.3], rf: [-1.7, 0, 0.3], lh: [0.6, 4.3, 2.3], rh: [-1.5, 2.6, 1.3] });
    if (pose === 'umpire') return P({ hip: [0, 2.6, -0.3], ln: 0.45, lf: [1.5, 0, 0], rf: [-1.5, 0, 0], lh: [1.3, 3.0, 1.5], rh: [-1.3, 3.0, 1.5] });
    if (pose === 'run') {
      const k = Math.sin(now / 70 + (o.phase || 0));
      return P({ hip: [0, 3.4 + Math.abs(k) * 0.25, 0], ln: 0.3, lf: [0.8, 0.7 * Math.max(0, k), 1.5 * k], rf: [-0.8, 0.7 * Math.max(0, -k), -1.5 * k], lh: [1.8, 4.3, -1.4 * k], rh: [-1.8, 4.3, 1.4 * k] });
    }
    if (pose === 'catch') return P({ hip: [0, 3.2, 0], ln: 0.15, lf: [1.0, 0, 0.3], rf: [-1.0, 0, -0.3], lh: [0.6, 7.6, 1.6], rh: [-0.8, 6.4, 1.6] });
    if (pose === 'cheer') {
      const k = Math.abs(Math.sin(now / 170 + (o.phase || 0)));
      return P({ hip: [0, 3.5 + k * 1.2, 0], lf: [0.9, k * 1.1, 0], rf: [-0.9, k * 1.1, 0], lh: [2.0, 8.8 + k, 0.4], rh: [-2.0, 8.8 + k, 0.4] });
    }
    if (pose === 'sad') return P({ hip: [0, 3.3, 0], ln: 0.35, lh: [1.4, 3.2, 0.8], rh: [-1.4, 3.2, 0.8] });
    return P({});
  }

  // ---------- 2관절 IK ----------
  const _d = V(0, 0, 0), _p = V(0, 0, 0), _up = V(0, 1, 0);
  function ik(A, T, l1, l2, pole, outJ, outE) {
    _d.subVectors(T, A);
    let dist = _d.length();
    dist = Math.max(0.01, Math.min(l1 + l2 - 0.001, dist));
    _d.normalize();
    _p.copy(pole).addScaledVector(_d, -pole.dot(_d));
    if (_p.lengthSq() < 1e-6) _p.set(0, 0, 1);
    _p.normalize();
    const c = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
    const s = Math.sqrt(Math.max(0, 1 - c * c));
    outJ.copy(A).addScaledVector(_d, l1 * c).addScaledVector(_p, l1 * s);
    outE.copy(A).addScaledVector(_d, dist);
  }
  function aim(obj, A, B) {
    obj.position.copy(A);
    _d.subVectors(B, A).normalize();
    obj.quaternion.setFromUnitVectors(_up, _d);
  }

  // ---------- 캐릭터 ----------
  class Player {
    constructor(o) {
      this.o = o;
      const outline = o.outline !== false;
      const c1 = o.c1 || '#1a1a1a', c2 = o.c2 || '#ed1c24', jersey = o.jersey || '#ffffff';
      const skin = '#ffd9b8', pants = o.pants || '#f2f2f5';
      this.root = new THREE.Group();
      this.body = new THREE.Group(); this.root.add(this.body);
      // 바닥 그림자
      const sh = new THREE.Mesh(sph('shadow', 1, 16, 4), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
      sh.scale.set(2.6, 0.02, 2.0); sh.position.y = 0.05; this.root.add(sh); this.shadow = sh;
      // 골반 + 몸통 (몸통 그룹이 비틀림/기울기를 가짐)
      this.torso = new THREE.Group(); this.torso.rotation.order = 'YXZ'; this.body.add(this.torso);
      const pelvis = mesh(sph('pelvis', 1.45), toon(pants), outline); pelvis.scale.set(1, 0.75, 0.8); pelvis.position.y = 0.15; this.torso.add(pelvis);
      const belt = mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.32, 20), toon(c1), false); belt.scale.z = 0.8; belt.position.y = 0.55; this.torso.add(belt);
      if (!G.chest) { G.chest = new THREE.CylinderGeometry(1.62, 1.38, 2.3, 20); G.chest.translate(0, 1.85, 0); }
      const chest = mesh(G.chest, toon(jersey), outline); chest.scale.z = 0.78; this.torso.add(chest);
      const shoulder = mesh(sph('shoulderTop', 1.62, 20, 10, 0, TAU, 0, Math.PI / 2), toon(jersey), outline); shoulder.scale.set(1, 0.35, 0.78); shoulder.position.y = 3.0; this.torso.add(shoulder);
      const trim = mesh(new THREE.CylinderGeometry(1.63, 1.63, 0.18, 20), toon(c2), false); trim.scale.z = 0.79; trim.position.y = 2.8; this.torso.add(trim);
      // 등번호·이름 / 앞 로고
      if (o.no !== undefined && o.no !== '') {
        const back = decal(textTex([
          o.name ? { text: o.short || o.name, y: 52, font: '800 46px sans-serif', fill: c1 } : null,
          { text: String(o.no), y: 160, font: '900 140px sans-serif', fill: c1, stroke: c2, lw: 14 }
        ].filter(Boolean), 256, 230), 2.4, 2.15);
        back.position.set(0, 1.75, -1.29); back.rotation.y = Math.PI; this.torso.add(back);
      }
      if (o.logo) {
        const front = decal(textTex([{ text: o.logo, y: 64, font: '900 96px sans-serif', fill: c1, stroke: c2, lw: 8 }], 256, 128), 2.2, 1.1);
        front.position.set(0, 2.15, 1.29); this.torso.add(front);
      }
      // 머리
      this.head = new THREE.Group(); this.head.position.y = 4.95; this.torso.add(this.head);
      const head = mesh(sph('head', 2.4, 32, 20), toon(skin), outline, 1.05); this.head.add(head);
      const hair = mesh(sph('hair', 2.45, 24, 12, Math.PI, Math.PI, 0.25 * Math.PI, 0.5 * Math.PI), toon('#2a1d16'), false); this.head.add(hair);
      [1, -1].forEach(s => { const e = mesh(sph('ear', 0.45), toon(skin), outline); e.position.set(s * 2.35, -0.25, 0); this.head.add(e); });
      // 얼굴
      const face = new THREE.Group(); this.head.add(face);
      [1, -1].forEach(s => {
        const eye = new THREE.Mesh(sph('eye', 0.34, 12, 10), flat('#2a1b14')); eye.scale.set(0.8, 1.15, 0.45); eye.position.set(s * 0.85, -0.05, 2.17); face.add(eye);
        const hl = new THREE.Mesh(sph('hl', 0.11, 8, 6), flat('#ffffff')); hl.position.set(s * 0.85 - 0.1, 0.12, 2.32); face.add(hl);
        const bl = new THREE.Mesh(sph('blush', 0.36, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff8f8f, transparent: true, opacity: 0.55 })); bl.scale.set(1, 0.6, 0.3); bl.position.set(s * 1.42, -0.62, 1.82); face.add(bl);
      });
      this.mouths = {};
      const mk = (name, arc, rot, y) => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 6, 12, arc), flat('#5a2a1a'));
        m.rotation.z = rot; m.position.set(0, y, 2.25); m.visible = false; face.add(m); this.mouths[name] = m;
      };
      mk('happy', Math.PI, Math.PI, -0.62); mk('sad', Math.PI, 0, -0.95); mk('neutral', 0.9, Math.PI + 1.12, -0.5);
      this.setMood(o.mood || 'neutral');
      // 헬멧/모자
      const helmetCol = o.helmet || c1;
      const helm = mesh(sph('helmet', 2.62, 32, 16, 0, TAU, 0, 0.56 * Math.PI), toon(helmetCol), outline, 1.04); helm.position.y = 0.22; this.head.add(helm);
      if (!G.brim) G.brim = new THREE.CylinderGeometry(1.9, 1.9, 0.2, 20, 1, false, -Math.PI / 2, Math.PI);
      const brim = mesh(G.brim, toon(helmetCol), outline); brim.position.set(0, 0.25, 1.55); brim.rotation.x = 0.15; brim.scale.z = 0.8; this.head.add(brim);
      if (o.flap) { const f = mesh(sph('flap', 1.0), toon(helmetCol), outline); f.scale.set(0.55, 1.0, 1.0); f.position.set(2.15, -0.45, 0.1); this.head.add(f); }
      if (o.logo) {
        const hl = decal(textTex([{ text: o.logo, y: 64, font: '900 100px sans-serif', fill: c2, stroke: '#00000055', lw: 6 }], 256, 128), 1.7, 0.85);
        hl.position.set(0, 1.55, 2.08); hl.rotation.x = -0.55; this.head.add(hl);
      }
      if (o.mask) {
        const mm = flat('#4a4a4a');
        for (let i = -1; i <= 1; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), mm); b.position.set(i * 0.75, -0.4, 2.5); this.head.add(b); }
        for (let j = 0; j < 2; j++) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 0.12), mm); b.position.set(0, -0.1 - j * 0.8, 2.5); this.head.add(b); }
      }
      // 팔다리
      const lim = (geo, col, ow) => mesh(geo, toon(col), outline, ow || 1.18);
      this.uaL = lim(seg('ua', 0.52, 0.48, 1.65), jersey); this.uaR = lim(seg('ua', 0.52, 0.48, 1.65), jersey);
      this.faL = lim(seg('fa', 0.46, 0.4, 1.55), o.sleeve ? jersey : skin); this.faR = lim(seg('fa', 0.46, 0.4, 1.55), o.sleeve ? jersey : skin);
      this.thL = lim(seg('th', 0.66, 0.6, 1.9), pants); this.thR = lim(seg('th', 0.66, 0.6, 1.9), pants);
      this.shL = lim(seg('sh', 0.58, 0.5, 1.9), pants); this.shR = lim(seg('sh', 0.58, 0.5, 1.9), pants);
      [this.uaL, this.uaR, this.faL, this.faR, this.thL, this.thR, this.shL, this.shR].forEach(m => this.body.add(m));
      [this.shL, this.shR].forEach(s => { const sock = mesh(seg('sock', 0.52, 0.5, 0.75), toon(c1), false); s.add(sock); });
      const jointCol = [jersey, jersey, pants, pants];
      this.elL = mesh(sph('joint', 0.5), toon(o.sleeve ? jersey : skin), false); this.elR = this.elL.clone();
      this.knL = mesh(sph('knee', 0.62), toon(pants), false); this.knR = this.knL.clone();
      [this.elL, this.elR, this.knL, this.knR].forEach(m => this.body.add(m));
      this.shoeL = mesh(sph('shoe', 0.8), toon('#262626'), outline); this.shoeL.scale.set(0.85, 0.55, 1.35);
      this.shoeR = this.shoeL.clone();
      this.body.add(this.shoeL, this.shoeR);
      const glovedBat = o.bat;
      this.handL = mesh(sph('hand', 0.58), toon(glovedBat ? '#fafafa' : skin), outline); this.handR = this.handL.clone();
      this.body.add(this.handL, this.handR);
      if (o.glove) {
        this.glove = mesh(sph('glove', 1.0), toon('#9a5424'), outline); this.glove.scale.set(1, 1.1, 0.6);
        const pocket = mesh(sph('pocket', 0.6), toon('#6e3814'), false); pocket.position.z = 0.7; pocket.scale.set(1, 1, 0.4); this.glove.add(pocket);
        this.body.add(this.glove);
      }
      if (o.bat) {
        if (!G.bat) { G.bat = new THREE.CylinderGeometry(0.34, 0.15, 5.8, 14); G.bat.translate(0, 2.4, 0); }
        this.bat = mesh(G.bat, toon('#c98b4a'), outline, 1.12);
        const knob = mesh(sph('knob', 0.24), toon('#5a3418'), false); knob.position.y = -0.5; this.bat.add(knob);
        this.body.add(this.bat);
      }
      this.ball = new THREE.Mesh(sph('handball', 0.42), toon('#ffffff')); this.ball.visible = false; this.body.add(this.ball);
      this.scale(o.height || 1.85);
      this.v = { sL: V(0, 0, 0), sR: V(0, 0, 0), hL: V(0, 0, 0), hR: V(0, 0, 0), eL: V(0, 0, 0), eR: V(0, 0, 0), kL: V(0, 0, 0), kR: V(0, 0, 0), fL: V(0, 0, 0), fR: V(0, 0, 0), t: V(0, 0, 0) };
    }
    scale(h) { this.root.scale.setScalar(h / 10.3); }
    setMood(m) { if (this.mood === m) return; this.mood = m; for (const k in this.mouths) this.mouths[k].visible = k === m; }
    // 자세 적용
    update(o, now) {
      const p = poseOf(o, now), v = this.v;
      if (o.mood) this.setMood(o.mood);
      this.torso.position.set(p.hip[0], p.hip[1], p.hip[2]);
      this.torso.rotation.set(p.ln, p.tw, p.sd);
      this.head.rotation.y = (p.look || 0) - p.tw;
      this.head.rotation.x = -p.ln * 0.6;
      this.torso.updateMatrix();
      v.sL.set(1.75, 2.75, 0).applyMatrix4(this.torso.matrix);
      v.sR.set(-1.75, 2.75, 0).applyMatrix4(this.torso.matrix);
      let lh, rh;
      if (p.hands && p.bat && this.bat) {
        const bd = V(p.bat[0], p.bat[1], p.bat[2]).normalize();
        rh = V(p.hands[0], p.hands[1], p.hands[2]);
        lh = rh.clone().addScaledVector(bd, 0.75);
        this.bat.position.copy(rh);
        this.bat.quaternion.setFromUnitVectors(_up, bd);
        this.batDir = bd;
      } else { lh = V(p.lh[0], p.lh[1], p.lh[2]); rh = V(p.rh[0], p.rh[1], p.rh[2]); }
      // 팔
      const poleL = V(0.6, -1, -0.6), poleR = V(-0.6, -1, -0.6);
      ik(v.sL, lh, 1.65, 1.55, poleL, v.eL, v.hL); ik(v.sR, rh, 1.65, 1.55, poleR, v.eR, v.hR);
      aim(this.uaL, v.sL, v.eL); aim(this.faL, v.eL, v.hL); aim(this.uaR, v.sR, v.eR); aim(this.faR, v.eR, v.hR);
      this.elL.position.copy(v.eL); this.elR.position.copy(v.eR);
      this.handL.position.copy(v.hL); this.handR.position.copy(v.hR);
      if (this.glove) { this.glove.position.copy(v.hL); this.glove.lookAt(v.t.copy(v.hL).add(V(0, 0, 3)).applyMatrix4(this.root.matrixWorld)); }
      if (this.ball) {
        this.ball.visible = o.pose === 'pitch' && (o.t || 0) < CH.RELEASE;
        this.ball.position.copy(v.hR).add(V(0, 0.4, 0.3));
      }
      // 다리
      const hipL = V(0.85, 0, 0).applyMatrix4(this.torso.matrix), hipR = V(-0.85, 0, 0).applyMatrix4(this.torso.matrix);
      const fL = V(p.lf[0], p.lf[1] + 0.55, p.lf[2]), fR = V(p.rf[0], p.rf[1] + 0.55, p.rf[2]);
      const kp = V(0, 0.2, 1);
      ik(hipL, fL, 1.9, 1.9, V(0.25, 0, 1), v.kL, v.fL); ik(hipR, fR, 1.9, 1.9, V(-0.25, 0, 1), v.kR, v.fR);
      aim(this.thL, hipL, v.kL); aim(this.shL, v.kL, v.fL); aim(this.thR, hipR, v.kR); aim(this.shR, v.kR, v.fR);
      this.knL.position.copy(v.kL); this.knR.position.copy(v.kR);
      this.shoeL.position.set(v.fL.x, v.fL.y - 0.25, v.fL.z + 0.3); this.shoeR.position.set(v.fR.x, v.fR.y - 0.25, v.fR.z + 0.3);
      this.shadow.position.x = p.hip[0]; this.shadow.position.z = p.hip[2];
    }
    // 방망이 끝 (월드 좌표) — 잔상용
    batTipWorld(out) {
      if (!this.bat) return null;
      return out.set(0, 5.4, 0).applyMatrix4(this.bat.matrixWorld);
    }
    batBaseWorld(out) { return out.set(0, 0.8, 0).applyMatrix4(this.bat.matrixWorld); }
  }

  return { Player, RELEASE: 0.74, poseOf, frames, SWING };
})();
