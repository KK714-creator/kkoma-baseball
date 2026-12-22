// ===== Kenney 3D 캐릭터 (무료 CC0 모델, www.kenney.nl) =====
// 걷기·달리기·점프 같은 동작은 모델에 들어 있는 애니메이션을 쓰고,
// 투구·타격·번트·수비 자세는 기존 키프레임(CH.poseOf)을 이 모델의 관절에 맞춰 옮겨요.
const KC = (function () {
  const MODELS = ['male-d', 'male-f', 'male-a', 'male-b'];
  const S = 0.065;                    // 키프레임 단위(u) → 모델 단위
  const SHOULDER_DY = -1.8;           // 기존 키프레임과 모델의 어깨 높이 차이 (u)
  const ARM_LEN = 0.262, LEG_LEN = 0.176;
  const REST_ARM = { 'arm-right': new THREE.Vector3(-0.253, 0, 0.065).normalize(), 'arm-left': new THREE.Vector3(0.253, 0, 0.065).normalize() };
  const REST_LEG = new THREE.Vector3(0, -1, 0);
  const CLIP = { stand: 'idle', run: 'sprint', walk: 'walk', cheer: 'jump', crouch: 'crouch', umpire: 'idle', sad: 'emote-no', catch: 'holding-both' };
  // ---------- 이 모델 전용 자세 (팔 방향은 몸통 기준, 다리 방향은 몸 기준 / 앞 = +z, 왼쪽 = +x) ----------
  const ease = t => t * t * (3 - 2 * t);
  const K = o => Object.assign({ tw: 0, ln: 0, sd: 0, look: 0, dy: 0, aL: [0.45, -0.85, 0.2], aR: [-0.45, -0.85, 0.2], lL: [0.12, -1, 0], lR: [-0.12, -1, 0] }, o);
  const KPITCH = [
    { t: 0.00, p: K({ tw: -0.9, aL: [-0.35, -0.15, 1], aR: [0.35, -0.15, 1], lL: [0.15, -1, 0.15], lR: [-0.15, -1, -0.1] }) },
    { t: 0.15, p: K({ tw: -0.95, aL: [-0.35, 0.45, 0.85], aR: [0.35, 0.45, 0.85], lL: [0.15, -1, 0.15], lR: [-0.15, -1, -0.1] }) },
    { t: 0.38, p: K({ tw: -1.3, ln: -0.12, dy: 0.02, aL: [-0.3, 0.6, 0.7], aR: [0.3, 0.6, 0.7], lL: [0.15, -0.35, 0.95], lR: [-0.05, -1, 0] }) },
    { t: 0.60, p: K({ tw: -0.5, ln: 0.12, dy: -0.02, aL: [0.75, 0.15, 0.65], aR: [-0.6, 0.6, -0.55], lL: [0.12, -0.72, 0.7], lR: [-0.1, -0.8, -0.6] }) },
    { t: 0.74, p: K({ tw: 0.35, ln: 0.45, dy: -0.03, aL: [0.55, -0.55, 0.3], aR: [-0.15, 0.85, 0.5], lL: [0.12, -0.72, 0.7], lR: [-0.1, -0.85, -0.5] }) },
    { t: 0.86, p: K({ tw: 0.9, ln: 0.75, dy: -0.03, aL: [0.4, -0.7, -0.4], aR: [0.7, -0.55, 0.45], lL: [0.12, -0.75, 0.66], lR: [-0.15, -0.3, -0.95] }) },
    { t: 1.00, p: K({ tw: 0.2, ln: 0.25, aL: [0.3, -0.6, 0.7], aR: [-0.3, -0.75, 0.55], lL: [0.25, -1, 0.3], lR: [-0.25, -1, -0.1] }) }
  ];
  const KSTANCE = K({ tw: -0.45, ln: 0.15, look: 1.4, aL: [-0.55, 0.45, 0.7], aR: [0.25, 0.55, 0.8], lL: [0.38, -1, 0.02], lR: [-0.38, -1, 0.02] });
  const KLOAD = K({ tw: -0.75, ln: 0.12, look: 1.4, dy: 0.01, aL: [-0.65, 0.45, 0.6], aR: [0.1, 0.65, 0.75], lL: [0.3, -0.75, 0.35], lR: [-0.38, -1, 0.02] });
  const KSWING = [
    { t: 0.00, p: KLOAD },
    { t: 0.18, p: K({ tw: -0.45, ln: 0.15, look: 1.4, aL: [-0.5, 0.2, 0.85], aR: [0.25, 0.25, 0.95], lL: [0.5, -1, 0.05], lR: [-0.38, -1, 0.02] }) },
    { t: 0.40, p: K({ tw: 0.45, ln: 0.15, look: 1.4, dy: -0.01, aL: [-0.15, -0.15, 1], aR: [0.2, -0.15, 1], lL: [0.5, -1, 0.05], lR: [-0.3, -0.95, 0.25] }) },
    { t: 0.60, p: K({ tw: 1.0, ln: 0.12, look: 1.4, aL: [0.3, 0.1, 0.95], aR: [0.55, 0.15, 0.82], lL: [0.5, -1, 0.05], lR: [-0.25, -0.9, 0.35] }) },
    { t: 0.80, p: K({ tw: 1.3, ln: 0.1, look: 1.4, aL: [0.55, 0.55, 0.6], aR: [0.65, 0.6, 0.45], lL: [0.5, -1, 0.05], lR: [-0.2, -0.88, 0.4] }) },
    { t: 1.00, p: K({ tw: 1.45, ln: 0.08, look: 1.4, aL: [0.5, 0.75, 0.2], aR: [0.6, 0.75, 0.05], lL: [0.5, -1, 0.05], lR: [-0.2, -0.88, 0.42] }) }
  ];
  const KBUNT = K({ tw: 1.2, ln: 0.3, look: 1.4, dy: -0.02, aL: [-0.25, 0.05, 1], aR: [0.25, 0.0, 1], lL: [0.3, -1, 0.3], lR: [-0.1, -1, 0.45] });
  const KREADY = K({ ln: 0.38, dy: -0.015, aL: [0.3, -0.55, 0.8], aR: [-0.3, -0.55, 0.8], lL: [0.42, -1, 0], lR: [-0.42, -1, 0] });
  // 타격 자세의 손 위치(g)와 방망이 방향(bt), 몸 기준 좌표. 머리가 큰 모델이라 방망이가 머리를 비켜 가도록 따로 정함
  const grip = (p, g, bt) => { p.g = g; p.bt = bt; };
  grip(KSTANCE, [-0.3, 0.29, 0.17], [-0.35, 0.9, 0.25]);
  grip(KLOAD, [-0.36, 0.3, 0.12], [-0.4, 0.88, 0.2]);
  grip(KSWING[1].p, [-0.26, 0.22, 0.22], [-0.88, 0.15, 0.5]);
  grip(KSWING[2].p, [0.1, 0.2, 0.26], [0.15, -0.02, 1]);
  grip(KSWING[3].p, [0.28, 0.24, 0.16], [0.9, 0.1, 0.45]);
  grip(KSWING[4].p, [0.32, 0.29, 0], [0.6, 0.25, -0.75]);
  grip(KSWING[5].p, [0.3, 0.33, -0.06], [0.3, 0.55, -0.78]);
  grip(KBUNT, [0.27, 0.2, 0.1], [-0.05, 0.12, 1]);
  const KBUNTMID = mixK(KSTANCE, KBUNT, 0.5); grip(KBUNTMID, [-0.1, 0.17, 0.27], [-0.7, 0.1, 0.7]);
  const KBUNTDOWN = mixK(KSTANCE, KBUNT, 0.2); grip(KBUNTDOWN, [-0.27, 0.22, 0.2], [-0.9, 0.35, 0.35]);
  const KBUNTING = [{ t: 0, p: KSTANCE }, { t: 0.25, p: KBUNTDOWN }, { t: 0.5, p: KBUNTMID }, { t: 1, p: KBUNT }];
  function mixK(A, B, t) {
    const o = {};
    for (const k in A) { const a = A[k], b = B[k]; o[k] = Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t; }
    return o;
  }
  function framesK(F, t) {
    if (t <= F[0].t) return F[0].p;
    for (let i = 0; i < F.length - 1; i++) if (t <= F[i + 1].t) return mixK(F[i].p, F[i + 1].p, ease((t - F[i].t) / (F[i + 1].t - F[i].t)));
    return F[F.length - 1].p;
  }
  function kpose(o, now) {
    switch (o.pose) {
      case 'pitch': return framesK(KPITCH, o.t || 0);
      case 'bat': {
        if (o.swing >= 0) return framesK(KSWING, o.swing);
        const p = mixK(KSTANCE, KLOAD, ease(o.load || 0)), w = Math.sin(now / 260) * (1 - (o.load || 0)) * 0.08;
        p.g = [p.g[0], p.g[1] + w * 0.2, p.g[2]];
        return p;
      }
      case 'bunt': return framesK(KBUNTING, o.k >= 1 ? 1 : o.k || 0);
      case 'ready': { const p = Object.assign({}, KREADY); p.dy += Math.sin(now / 400 + (o.phase || 0)) * 0.006; return p; }
      default: return K({});
    }
  }
  const assets = {};                  // name → { scene, clips }
  let baseImg = null, ready = false;
  const V = () => new THREE.Vector3();

  // ---------- 불러오기 + 유니폼 색을 바꿀 수 있게 UV 정리 ----------
  // 몸통·팔(피부 제외) → 상의 칸, 다리 → 바지/양말/신발 칸, 허리 → 벨트 칸 (텍스처 위쪽 빈 검은 영역에 칸을 새로 칠함)
  const CELL = { shirt: 0, pants: 2, socks: 4, shoes: 6, belt: 8 };
  function remapBody(geo, jointNames) {
    if (geo.userData.remapped) return; geo.userData.remapped = true;
    const uv = geo.attributes.uv, pos = geo.attributes.position, jt = geo.attributes.skinIndex, w = geo.attributes.skinWeight;
    for (let i = 0; i < uv.count; i++) {
      let best = 0, bw = -1;
      for (let k = 0; k < 4; k++) { const ww = w.array[i * w.itemSize + k]; if (ww > bw) { bw = ww; best = jt.array[i * jt.itemSize + k]; } }
      const bone = jointNames[best];
      const u = uv.getX(i), v = uv.getY(i);
      const cx = Math.floor(u * 16), cy = Math.floor(v * 16);
      const skin = cx <= 7 && cy >= 8 && cy <= 11;
      const y = pos.getY(i);
      let cell = null;
      if (bone === 'torso') cell = skin ? null : (y < 0.196 ? 'belt' : 'shirt');
      else if (bone === 'arm-left' || bone === 'arm-right') cell = skin ? null : 'shirt';
      else if (bone === 'leg-left' || bone === 'leg-right') cell = y < 0.042 ? 'shoes' : y < 0.085 ? 'socks' : 'pants';
      if (cell === null) continue;
      const rel = (v * 512 % 128) / 128;              // 원래 칸 안의 세로 위치(그라데이션 유지)
      uv.setXY(i, (CELL[cell] * 32 + 16) / 512, (rel * 120 + 4) / 512);
    }
    uv.needsUpdate = true;
  }
  // 머리카락이 헬멧을 뚫고 나오지 않게, 헬멧 안쪽으로 눌러 넣음
  function tuckHair(geo, headPos) {
    if (geo.userData.tucked) return; geo.userData.tucked = true;
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) - headPos.x, y = pos.getY(i) - headPos.y - 0.215, z = pos.getZ(i) - headPos.z + 0.005;
      if (y <= 0) continue;
      const d = Math.hypot(x / 0.225, y / 0.17, z / 0.18);
      if (d > 1) pos.setXYZ(i, headPos.x + x / d, headPos.y + 0.215 + y / d, headPos.z - 0.005 + z / d);
    }
    pos.needsUpdate = true;
  }
  let loading = null;
  function load(base) {
    if (loading) return loading;
    loading = load2(base); return loading;
  }
  function load2(base) {
    if (!THREE.GLTFLoader || !THREE.SkeletonUtils) return Promise.resolve(false);
    const loader = new THREE.GLTFLoader();
    return Promise.all(MODELS.map(n => new Promise(res => {
      loader.load(base + n + '.json', g => {
        g.scene.traverse(o => {
          if (o.isSkinnedMesh && o.name === 'body-mesh') {
            remapBody(o.geometry, o.skeleton.bones.map(b => b.name));
            if (!baseImg && o.material.map) baseImg = o.material.map.image;
          }
          if (o.isMesh && o.name === 'head-mesh') {
            const hb = g.scene.getObjectByName('head'); g.scene.updateMatrixWorld(true);
            tuckHair(o.geometry, o.isSkinnedMesh ? o.worldToLocal(hb.getWorldPosition(V())) : V());
          }
          if (o.isMesh && o.material.map) { o.material.map.encoding = THREE.LinearEncoding; o.material.needsUpdate = true; }
          if (o.isMesh) o.frustumCulled = false;
        });
        assets[n] = { scene: g.scene, clips: g.animations };
        res(true);
      }, undefined, e => { console.warn('model load failed', n, e); res(false); });
    }))).then(r => { ready = r.every(Boolean) && !!baseImg; return ready; });
  }

  // ---------- 팀 유니폼 텍스처 ----------
  const texCache = {};
  function teamTex(o) {
    const key = [o.jersey, o.c1, o.c2, o.pants].join();
    if (texCache[key]) return texCache[key];
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    g.drawImage(baseImg, 0, 0, 512, 512);
    const band = (col, color, dark) => {
      const gr = g.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, color); gr.addColorStop(1, dark || shade(color, -35));
      g.fillStyle = gr; g.fillRect(col * 32, 0, 32, 128);
    };
    band(CELL.shirt, o.jersey || '#ffffff');
    band(CELL.pants, o.pants || '#f2f2f5');
    band(CELL.socks, o.c1 || '#1a1a1a');
    band(CELL.shoes, '#2a2a2e', '#151518');
    band(CELL.belt, o.c1 || '#1a1a1a');
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;               // 화면 출력이 선형이라 텍스처도 그대로 써야 원래 색이 나옴
    texCache[key] = t;
    return t;
  }
  function shade(hex, amt) {
    const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16);
    const f = v => Math.max(0, Math.min(255, v + amt));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }
  function textTex(lines, w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach(L => { g.font = L.font; if (L.stroke) { g.lineWidth = L.lw || 10; g.strokeStyle = L.stroke; g.lineJoin = 'round'; g.strokeText(L.text, w / 2, L.y); } g.fillStyle = L.fill; g.fillText(L.text, w / 2, L.y); });
    return new THREE.CanvasTexture(c);
  }
  const lam = {};
  const mat = c => lam[c] || (lam[c] = new THREE.MeshLambertMaterial({ color: new THREE.Color(c) }));

  let pick = 0;
  class Player {
    constructor(o) {
      this.o = o;
      const name = MODELS[(o.model != null ? o.model : pick++) % MODELS.length];
      const a = assets[name];
      this.model = THREE.SkeletonUtils.clone(a.scene);
      this.root = new THREE.Group(); this.root.add(this.model);
      this.bones = {};
      this.model.traverse(b => { if (b.isBone) this.bones[b.name] = b; });
      this.rest = {};
      for (const k in this.bones) this.rest[k] = { q: this.bones[k].quaternion.clone(), p: this.bones[k].position.clone() };
      // 유니폼
      const tex = teamTex(o);
      this.model.traverse(m => {
        if (m.isSkinnedMesh && m.name === 'body-mesh') { m.material = m.material.clone(); m.material.map = tex; m.material.needsUpdate = true; }
      });
      this.mixer = new THREE.AnimationMixer(this.model);
      this.clips = {}; a.clips.forEach(c => this.clips[c.name] = c);
      this.action = null; this.clipName = '';
      this.last = performance.now();
      const B = this.bones;
      // 그림자
      const sh = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.28, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = 0.004; this.model.add(sh); this.shadow = sh;
      // 헬멧/모자 (네모난 모델에 맞춘 각진 헬멧)
      const hc = o.helmet || o.c1 || '#1a1a1a';
      const helm = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(hc));
      helm.scale.set(0.25, 0.2, 0.205); helm.position.set(0, 0.215, -0.005); B.head.add(helm);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24), mat(hc)); rim.scale.set(0.245, 0.03, 0.2); rim.position.set(0, 0.2, -0.005); B.head.add(rim);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, false, -Math.PI / 2, Math.PI), mat(shade(hc, -20)));
      brim.scale.set(0.2, 0.02, 0.12); brim.position.set(0, 0.2, 0.19); B.head.add(brim);
      if (o.flap) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.17), mat(hc)); f.position.set(0.235, 0.15, 0.0); B.head.add(f); }
      if (o.logo) {
        const d = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.13), new THREE.MeshBasicMaterial({ map: textTex([{ text: o.logo, y: 64, font: '900 100px sans-serif', fill: o.c2 || '#ed1c24', stroke: '#00000066', lw: 6 }], 256, 128), transparent: true }));
        d.scale.setScalar(0.75); d.position.set(0, 0.29, 0.168); d.rotation.x = -0.5; B.head.add(d);
      }
      if (o.mask) {
        const mm = mat('#4a4a4a');
        for (let i = -1; i <= 1; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.02), mm); b.position.set(i * 0.09, 0.1, 0.2); B.head.add(b); }
        for (let j = 0; j < 2; j++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.02), mm); b.position.set(0, 0.06 + j * 0.1, 0.2); B.head.add(b); }
      }
      // 등번호·이름 / 가슴 글자
      if (o.no !== undefined && o.no !== '') {
        const back = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.17), new THREE.MeshBasicMaterial({ transparent: true, map: textTex([
          o.name ? { text: o.short || o.name, y: 44, font: '800 42px sans-serif', fill: o.c1 || '#1a1a1a' } : null,
          { text: String(o.no), y: 150, font: '900 130px sans-serif', fill: o.c1 || '#1a1a1a', stroke: o.c2 || '#ed1c24', lw: 12 }
        ].filter(Boolean), 256, 210) }));
        back.position.set(0, 0.085, -0.128); back.rotation.y = Math.PI; B.torso.add(back);
      }
      if (o.logo) {
        const front = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.09), new THREE.MeshBasicMaterial({ transparent: true, map: textTex([{ text: o.logo, y: 64, font: '900 96px sans-serif', fill: o.c1 || '#1a1a1a', stroke: o.c2 || '#ed1c24', lw: 8 }], 256, 128) }));
        front.position.set(0, 0.105, 0.132); B.torso.add(front);
      }
      // 글러브 / 방망이 / 손에 든 공
      if (o.glove) {
        this.glove = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.07), mat('#9a5424'));
        const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.02), mat('#6e3814')); pocket.position.z = 0.04; this.glove.add(pocket);
        this.model.add(this.glove);
      }
      if (o.bat) {
        const geo = new THREE.CylinderGeometry(0.024, 0.011, 0.42, 10); geo.translate(0, 0.17, 0);
        this.bat = new THREE.Mesh(geo, mat('#c98b4a'));
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), mat('#5a3418')); knob.position.y = -0.04; this.bat.add(knob);
        this.model.add(this.bat);
      }
      this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), mat('#ffffff')); this.ball.visible = false; this.model.add(this.ball);
      this.scale(o.height || 1.85);
      this._v = { a: V(), b: V(), c: V(), d: V() }; this._q = new THREE.Quaternion();
    }
    scale(h) { this.root.scale.setScalar(h * 0.74 / 0.67); }   // 머리가 큰 모델이라 조금 작게
    setMood() {}
    play(name, now) {
      const clip = this.clips[name];
      if (!clip) return;
      if (this.clipName !== name) {
        const act = this.mixer.clipAction(clip);
        act.reset().play();
        if (this.action && this.clipName) this.action.crossFadeTo(act, 0.15, false);
        this.action = act; this.clipName = name;
      }
    }
    resetBones() {
      for (const k in this.bones) { this.bones[k].quaternion.copy(this.rest[k].q); this.bones[k].position.copy(this.rest[k].p); }
    }
    update(o, now) {
      const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
      const pose = o.pose || 'stand';
      const clipName = CLIP[pose];
      if (this.glove) this.glove.visible = true;
      if (this.ball) this.ball.visible = false;
      if (clipName && this.clips[clipName]) {
        this.play(clipName, now);
        this.mixer.update(dt * (pose === 'run' ? 1.3 : 1));
        this.model.updateMatrixWorld(true);
        if (this.bat) {                        // 걸어 나올 때는 방망이를 어깨에 걸침
          this.handPos('arm-right', this._v.c); this.bat.position.copy(this._v.c);
          this.bat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.45, 0.85, -0.2).normalize());
        }
        this.attachHeld(null);
        return;
      }
      // 직접 움직이는 자세
      if (this.clipName) { this.mixer.stopAllAction(); this.clipName = ''; this.action = null; }
      this.resetBones();
      const kp = kpose(o, now), B = this.bones, v = this._v;
      B.root.position.y = this.rest.root.p.y + kp.dy;
      B.torso.rotation.set(kp.ln, kp.tw, kp.sd || 0, 'YXZ');
      B.head.rotation.set(-kp.ln * 0.5, (kp.look || 0) - kp.tw, 0, 'YXZ');
      const dir = a => new THREE.Vector3(a[0], a[1], a[2]).normalize();
      B['arm-left'].quaternion.setFromUnitVectors(REST_ARM['arm-left'], dir(kp.aL));
      B['arm-right'].quaternion.setFromUnitVectors(REST_ARM['arm-right'], dir(kp.aR));
      B['leg-left'].quaternion.setFromUnitVectors(REST_LEG, dir(kp.lL));
      B['leg-right'].quaternion.setFromUnitVectors(REST_LEG, dir(kp.lR));
      this.model.updateMatrixWorld(true);
      if (this.bat && (o.pose === 'bat' || o.pose === 'bunt')) {
        const g = new THREE.Vector3(kp.g[0], kp.g[1], kp.g[2]);
        this.aimLimb('arm-right', g, REST_ARM['arm-right']); this.aimLimb('arm-left', g, REST_ARM['arm-left']);
        const bd = new THREE.Vector3(kp.bt[0], kp.bt[1], kp.bt[2]).normalize();
        const r = this.handPos('arm-right', v.c), l = this.handPos('arm-left', v.a.set(0, 0, 0));
        this.bat.position.copy(r).lerp(l, Math.max(0, Math.min(1, (kp.g[0] + 0.3) / 0.6)));   // 머리에서 먼 쪽 손에 쥠
        this.bat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bd);
        this.batDir = bd;
      }
      this.model.updateMatrixWorld(true);
      this.attachHeld(o);
    }
    // 뼈(팔·다리)를 모델 좌표의 목표점 쪽으로 돌림
    aimLimb(name, target, restDir) {
      const b = this.bones[name], v = this._v;
      b.parent.updateMatrixWorld(true);
      const pos = v.a.setFromMatrixPosition(b.matrixWorld);
      const tgt = v.b.copy(target).applyMatrix4(this.model.matrixWorld);
      const dir = v.d.subVectors(tgt, pos);
      if (dir.lengthSq() < 1e-8) return;
      dir.normalize();
      const pq = b.parent.getWorldQuaternion(this._q).invert();
      dir.applyQuaternion(pq);
      b.quaternion.setFromUnitVectors(restDir, dir);
      b.updateMatrixWorld(true);
    }
    // 손 위치 (모델 좌표)
    handPos(name, out) {
      const b = this.bones[name];
      out.copy(REST_ARM[name]).multiplyScalar(ARM_LEN).applyMatrix4(b.matrixWorld);
      return this.model.worldToLocal(out);
    }
    attachHeld(o) {
      const v = this._v;
      if (this.glove) {
        this.handPos('arm-left', v.c);
        this.glove.position.copy(v.c);
      }
      if (this.ball && o && o.pose === 'pitch' && (o.t || 0) < CH.RELEASE) {
        this.handPos('arm-right', v.c);
        this.ball.position.copy(v.c); this.ball.visible = true;
      }
      if (this.bat && this.clipName !== 'walk' && (!o || o.pose !== 'bat' && o.pose !== 'bunt')) this.bat.visible = false;
      else if (this.bat) this.bat.visible = true;
    }
    batTipWorld(out) { return out.set(0, 0.4, 0).applyMatrix4(this.bat.matrixWorld); }
    batBaseWorld(out) { return out.set(0, 0.06, 0).applyMatrix4(this.bat.matrixWorld); }
  }

  return { load, Player, get ready() { return ready; }, MODELS };
})();
