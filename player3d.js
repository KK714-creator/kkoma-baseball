// 3D 꼬마 선수 조립. three.js r128 + GLTFLoader. 몸·모자·글러브를 한 덩어리로 합쳐 선수 한 명을 두 번(색, 테두리)에 그린다.
// const K3 = await Player3D.load(glb바이트, 얼굴그림들);  const p = K3.make({face:0, body:'big', team:{...}, hat:'cap', glove:true});
// p.set({hat:'helmet', bat:true, glove:false}) 붙였다 떼기 · p.play('서있기') 동작 · p.root 를 장면에 넣기 · 매 프레임 p.update(초)
(() => {
const SKIN = ['ffd6b3','ffdcb8','ffd2a8','ffd6b3','ffd9b8','a8683f','ffd3ae','ffdcc2','ffd3a8'], HAIR = ['573c31','a87a45','6b2e22','c9652a','3c2b28','3d2720','4a2f28','5d5654','8a5a35'];
const BODY = { base: {}, big: { girth: 1.34, limb: 1.18 }, slim: { girth: .82, limb: .86 } };
const KT = { shirt: 'fdfdfd', pants: 'f6f5f8', trim: 'c8202c', cap: '302f35', sleeve: '2a2930', shoe: 'cc2f2f' };
const HAT = { cap: '모자', helmet: '헬멧', none: '윗머리' };
const hex = h => new THREE.Color('#' + h.replace('#', '')), mix = (a, b, t) => '#' + hex(a).lerp(hex(b), t).getHexString();
const lum = h => { const c = hex(h); return c.r * .3 + c.g * .59 + c.b * .11; };
function palette(slots, team, face) {
  const T = { ...KT, ...team }, sk = SKIN[face], hr = HAIR[face], cap = T.cap;
  const P = { 옷: T.shirt, 바지: T.pants, 줄: T.trim, 모자: cap, 챙: T.brim || mix(cap, 'ffffff', lum(cap) < .2 ? .09 : .14), 소매: T.sleeve, 신: T.shoe, 흰: 'ffffff', 띠: T.belt || '2a2a30', 쇠: 'a5a5b0', 징: '7d7f8a', 살: sk, 살그늘: mix(sk, 'c4603a', .28), 머리: hr, 머리밝: mix(hr, 'ffd9a8', .28), 가죽: '9a5a30', 가죽속: '74401f', 가죽끈: 'b9743f', 나무: 'e9bd82', 손잡이: 'd8c3a2', 선: '16141a', 반짝: mix(cap, 'ffffff', .42), 공: 'ffffff', 실밥: 'd0342c' };
  return slots.map(s => hex(P[s] || 'ff00ff').convertSRGBToLinear());
}
async function load(buf, faces) {
  const g = await new Promise((ok, no) => new THREE.GLTFLoader().parse(buf, '', ok, no));
  const parts = {}, texs = faces.map(f => { const t = new THREE.TextureLoader().load(f); t.flipY = false; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; });
  let sk = null, info = null;
  g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => { if (o.userData.info) info = JSON.parse(o.userData.info); if (o.isSkinnedMesh) { sk = sk || o.skeleton; const [n, l] = o.material.name.split('|'); (parts[n] = parts[n] || {})[l] = o.geometry; } });
  const names = sk.bones.map(b => b.name), rest = sk.bones.map(b => b.position.clone()), short = n => n.replace(/^mixamorig:?/, '');
  const rootBone = sk.bones.find(b => !b.parent.isBone), arma = rootBone.parent;
  // 체형: 뼈 자리를 부모 기준으로 옮긴 양
  const boneShift = key => sk.bones.map(b => { const d = info[key], a = d[short(b.name)], p = b.parent.isBone ? d[short(b.parent.name)] : [0, 0, 0]; return new THREE.Vector3(a[0] - p[0], a[1] - p[1], a[2] - p[2]).applyQuaternion(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert()); });
  const shift = { girth: boneShift('girth'), limb: boneShift('limb') };
  const step = new THREE.DataTexture(new Uint8Array([168,164,192,168,164,192,255,255,255,255,255,255]), 4, 1, THREE.RGBFormat); step.magFilter = step.minFilter = THREE.NearestFilter; step.needsUpdate = true;
  const line = new THREE.MeshBasicMaterial({ color: 0x030204, side: THREE.BackSide, skinning: true }); line.userData.w = { value: .0165 };
  line.onBeforeCompile = s => { s.uniforms.lw = line.userData.w; s.vertexShader = 'uniform float lw;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position+normalize(normal)*lw;'); };
  const mats = texs.map(map => { const m = new THREE.MeshToonMaterial({ map, vertexColors: true, skinning: true, gradientMap: step });
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'float fc=step(-.5,vUv.x);vec4 tx=mapTexelToLinear(texture2D(map,max(vUv,vec2(0.))));diffuseColor.rgb*=mix(vec3(1.),tx.rgb,fc);').replace('gl_FragColor = vec4( outgoingLight', 'outgoingLight=mix(outgoingLight,diffuseColor.rgb,fc);gl_FragColor = vec4( outgoingLight'); };
    m.customProgramCacheKey = () => 'kid3d'; return m; });
  const shapes = new Map(), geos = new Map();
  // 같은 부품·체형이면 점 자료를 함께 쓰고, 팀과 얼굴에 따라 색만 따로 만든다
  function shape(list, girth, limb) {
    const key = list.join() + girth + '/' + limb; if (shapes.has(key)) return shapes.get(key);
    const A = { p: [], n: [], u: [], i: [], w: [] }, I = [[], []]; let base = 0;
    for (const n of list) for (const l of ['1', '0']) { const q = parts[n][l]; if (!q) continue;
      const a = q.attributes, P = Float32Array.from(a.position.array), M = q.morphAttributes.position; if (M) for (let k = 0; k < P.length; k++) P[k] += M[0].array[k] * (girth - 1) + M[1].array[k] * (limb - 1);
      A.p.push(P); A.n.push(a.normal.array); A.u.push(a.uv.array); A.i.push(a.skinIndex.array); A.w.push(a.skinWeight.array); const L = I[l === '1' ? 0 : 1]; for (const x of q.index.array) L.push(x + base); base += a.position.count; }
    const cat = (L, T, s) => { const o = new T(base * s); let k = 0; for (const x of L) { o.set(x, k); k += x.length; } return new THREE.BufferAttribute(o, s); };
    const r = { position: cat(A.p, Float32Array, 3), normal: cat(A.n, Float32Array, 3), skinIndex: cat(A.i, Uint16Array, 4), skinWeight: cat(A.w, Float32Array, 4), raw: cat(A.u, Float32Array, 2), lines: I[0].length, index: new THREE.BufferAttribute(new Uint16Array([...I[0], ...I[1]]), 1) };
    const uv = r.raw.array.slice(); for (let k = 0; k < uv.length; k += 2) if (uv[k] > 5) { const s = info.slots[Math.floor(uv[k] - 10)]; uv[k] = uv[k + 1] = list.includes('헬멧') && s === '모자' ? -2 : -1; } r.uv = new THREE.BufferAttribute(uv, 2);
    shapes.set(key, r); return r;
  }
  function geo(list, o) {
    const s = shape(list, o.girth, o.limb), key = list.join() + o.girth + '/' + o.limb + JSON.stringify(o.team) + o.face; if (geos.has(key)) return geos.get(key);
    const pal = palette(info.slots, o.team, o.face), n = s.position.count, c = new Uint8Array(n * 3), white = new THREE.Color(1, 1, 1), gam = x => Math.round(255 * Math.sqrt(x));
    for (let k = 0; k < n; k++) { const u = s.raw.array[k * 2], q = u > 5 ? pal[Math.floor(u - 10)] : white; c[k * 3] = gam(q.r); c[k * 3 + 1] = gam(q.g); c[k * 3 + 2] = gam(q.b); }
    const mk = lines => { const g = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(a, s[a]); if (!lines) { g.setAttribute('uv', s.uv); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); } g.setIndex(s.index); if (lines) g.setDrawRange(0, s.lines); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 3); return g; };
    const r = { fill: mk(false), line: mk(true), tris: s.index.count / 3 }; geos.set(key, r); return r;
  }
  // 헬멧 반짝임: 화면을 보는 쪽 기준으로 왼쪽 위에 넓은 빛과 하얀 빛 두 개 (2D 그림의 헬멧처럼)
  const GLOSS = 'if(vUv.x<-1.5){vec3 gn=normalize(vNormal);float g1=dot(gn,normalize(vec3(-.42,.62,.66))),g0=dot(gn,normalize(vec3(-.66,.30,.69))),g2=dot(gn,normalize(vec3(-.74,.06,.67))),g3=dot(gn,normalize(vec3(.62,-.1,.77)));outgoingLight+=vec3(.028,.030,.045)*smoothstep(.80,.815,g1)+vec3(.018,.019,.03)*smoothstep(.90,.91,g3);outgoingLight=mix(outgoingLight,vec3(.93),smoothstep(.988,.990,g0)*.92+smoothstep(.9982,.9987,g2)*.9);}';
  for (const m of mats) { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=vColor*vColor;')
      .replace('#include <output_fragment>', GLOSS + '#include <output_fragment>').replace('gl_FragColor = vec4( outgoingLight', GLOSS + 'gl_FragColor = vec4( outgoingLight'); }; }   // 색은 제곱근으로 담아 8비트로도 어두운 색이 곱다
  const cloths = new Map();
  const clips = Object.fromEntries(g.animations.map(a => [a.name, a]));
  class Player {
    constructor(o) {
      this.root = new THREE.Group(); const a = arma.clone(false); a.userData = {}; const map = new Map(); const cp = (b, p) => { const c = b.clone(false); p.add(c); map.set(b, c); for (const k of b.children) if (k.isBone) cp(k, c); }; cp(rootBone, a); this.root.add(a);
      this.list = sk.bones.map(b => map.get(b)); this.bones = Object.fromEntries(this.list.map(b => [short(b.name), b])); this.skeleton = new THREE.Skeleton(this.list, sk.boneInverses);
      this.mixer = new THREE.AnimationMixer(a); this.o = { face: 0, team: {}, hat: 'cap', glove: false, bat: false, ball: false, handL: 'fist', handR: 'fist', height: 1 }; this.set(o || {});
    }
    set(o) {
      const n = Object.assign(this.o, o), b = typeof n.body === 'object' ? n.body : BODY[n.body] || {}, q = { girth: b.girth || 1, limb: b.limb || 1, team: n.team, face: n.face };
      const list = ['몸', HAT[n.hat], n.glove ? '글러브' : n.handL === 'open' ? '편손왼' : '주먹왼', n.handR === 'open' ? '편손오' : '주먹오']; if (n.bat) list.push('방망이'); if (n.ball) list.push('공');
      const g = geo(list, q);
      if (!this.mesh) { this.line = new THREE.SkinnedMesh(g.line, line); this.mesh = new THREE.SkinnedMesh(g.fill, mats[n.face]); for (const m of [this.mesh, this.line]) { this.root.add(m); m.bind(this.skeleton, new THREE.Matrix4()); } }
      this.mesh.geometry = g.fill; this.line.geometry = g.line; this.mesh.material = mats[n.face]; this.tris = g.tris; if ('height' in (o || {}) || 'mirror' in (o || {}) || !this.sized) { this.sized = true; this.root.scale.set(n.mirror ? -n.height : n.height, n.height, n.height); }
      this.g1 = q.girth - 1; this.l1 = q.limb - 1; this.shift = this.list.map((x, i) => rest[i].clone().addScaledVector(shift.girth[i], q.girth - 1).addScaledVector(shift.limb[i], q.limb - 1)); this.list.forEach((x, i) => { if (x !== this.bones.Hips) x.position.copy(this.shift[i]); }); return this;
    }
    play(name, { fade = .15, loop = true, speed = 1, at = 0 } = {}) { const c = clips[name]; if (!c) return null; const a = this.mixer.clipAction(c); a.reset(); a.time = at; a.timeScale = speed; a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.play(); if (this.act && this.act !== a) { if (fade) this.act.crossFadeTo(a, fade, false); else this.act.stop(); } this.act = a; return a; }
    update(dt) {
      if (this.kept) { for (const [b, q] of this.kept) b.quaternion.copy(q); this.kept = null; }
      this.mixer.update(dt);
      // 체형이 다르면 어깨 폭이 달라 두 손이 방망이에서 벌어진다. 어깨가 옮겨 간 만큼 손을 되돌려 다시 쥐게 한다
      const m = this.o.bat && this.act && info.moves && info.moves[this.act.getClip().name]; if (!m || !m.grip || (this.g1 === 0 && this.l1 === 0)) return;
      const f = Math.min(m.len, this.act.time * 30), w = m.grip === 1 ? 1 : m.grip[Math.floor(f)] * (1 - f % 1) + m.grip[Math.ceil(f)] * (f % 1); this.kept = [];
      this.reach('Left', 1); if (w > .01) this.reach('Right', w);
    }
    // 자세 정하기: L = [[동작, 장(1초에 30장), 섞는 정도], ...]
    pose(L) {
      this.last = L;
      if (this.kept) { for (const [b, q] of this.kept) b.quaternion.copy(q); this.kept = null; }
      const on = {}; for (const [n, f, w] of L) if (w > .001 && clips[n]) { const a = on[n] = this.mixer.clipAction(clips[n]); if (!a.isRunning()) a.reset().play(); a.paused = false; a.timeScale = 0; a.time = Math.max(0, Math.min(f / 30, clips[n].duration - 1e-4)); a.setEffectiveWeight(w); }
      for (const n in this.on || {}) if (!on[n]) this.on[n].stop(); this.on = on; this.mixer.update(0); this.kept = [];
    }
    // 뼈 하나를 선수 좌표의 축 둘레로 돌리기 (pose 다음에 부름)
    turn(name, x, y, z) {
      const b = this.bones[name]; if (!b) return; const P = b.parent && b.parent.isBone ? this.at(b.parent).q : new THREE.Quaternion(), r = Math.PI / 180, R = new THREE.Quaternion().setFromEuler(new THREE.Euler(x * r, y * r, z * r));
      this.hold(b); b.quaternion.premultiply(P.clone().invert().multiply(R).multiply(P));
    }
    hold(b) { if (!this.kept) this.kept = []; if (!this.kept.some(k => k[0] === b)) this.kept.push([b, b.quaternion.clone()]); }      // 처음 각도만 기억해 두었다가 다음 장면에서 되돌림
    // 손을 몸 기준 자리 T로 뻗기 (어깨와 팔꿈치만 돌림). side = 'Left' | 'Right', w = 0~1
    grab(side, T, w) {
      const B = this.bones, L = [B[side + 'ForeArm'], B[side + 'Arm']], h = B[side + 'Hand'], q = new THREE.Quaternion(), I = new THREE.Quaternion(); L.forEach(b => this.hold(b));
      for (let i = 0; i < 6; i++) for (const b of L) {
        const j = this.at(b).p, a = this.at(h).p.sub(j).normalize(), c = T.clone().sub(j).normalize(); q.setFromUnitVectors(a, c); if (w < 1) q.slerp(I, 1 - w);
        const P = this.at(b.parent).q; b.quaternion.premultiply(P.clone().invert().multiply(q).multiply(P)); if (w < 1 && b === L[1]) return;
      }
    }
    // 팔만 다른 동작에서 가져오기 (n 동작의 f 장, w = 정도)
    arms(n, f, w) {
      const key = n + f, C = this.armKeep || (this.armKeep = {}), B = ['Left', 'Right'].flatMap(s => ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map(x => this.bones[s + x])).filter(Boolean);
      if (!C[key]) { const L = this.last; this.pose([[n, f, 1]]); C[key] = B.map(b => b.quaternion.clone()); if (L) this.pose(L); }
      if (w > .001) B.forEach((b, i) => { this.kept.push([b, b.quaternion.clone()]); b.quaternion.slerp(C[key][i], w); });
    }
    // 등과 가슴의 글자: 몸에 꼭 맞는 얇은 천 조각에 글자를 찍어 몸과 함께 휘게 함. 천 조각은 한 번 만들어 모두 함께 씀
    cloth(side) {
      const tags = this.tags || (this.tags = {}); if (tags[side]) return tags[side];
      const key = side + this.g1 + '/' + this.l1, N = 14, M = 10, back = side === 'back', [cw, ch, cy] = back ? [1.06, .74, 1.65] : [.98, .30, 1.66];
      if (!cloths.has(key)) {
        const G = this.mesh.geometry, m = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), pos = [], uv = [], si = [], sw = [], ix = [], I = G.attributes.skinIndex, W = G.attributes.skinWeight, P = G.attributes.position, get = (a, i, k) => k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], bc = new THREE.Vector3(), d = back ? 1 : -1;
        let z = -.5 * d;
        for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
          const x = (i / N - .5) * cw, y = cy + (.5 - j / M) * ch; ray.set(new THREE.Vector3(x, y, -6 * d), new THREE.Vector3(0, 0, d)); const h = ray.intersectObject(m)[0], w = {};
          if (h) { z = h.point.z; const f = h.face, t = [f.a, f.b, f.c]; t.forEach((k, n) => v[n].fromBufferAttribute(P, k)); THREE.Triangle.getBarycoord(h.point, v[0], v[1], v[2], bc); t.forEach((k, n) => { const c = [bc.x, bc.y, bc.z][n]; for (let q = 0; q < 4; q++) { const b = get(I, k, q); w[b] = (w[b] || 0) + c * get(W, k, q); } }); } else w[this.list.indexOf(this.bones.Spine2)] = 1;
          pos.push(x, y, z - .012 * d); uv.push(back ? 1 - i / N : i / N, 1 - j / M); const L = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), s = L.reduce((a, b) => a + b[1], 0); for (let q = 0; q < 4; q++) { si.push(L[q] ? +L[q][0] : 0); sw.push(L[q] ? L[q][1] / s : 0); }
          if (i < N && j < M) { const a = j * (N + 1) + i; ix.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
        }
        if (!back) { const Z = pos.filter((_, k) => k % 3 === 2), at = (i, j) => Z[Math.max(0, Math.min(M, j)) * (N + 1) + Math.max(0, Math.min(N, i))]; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { let m = -9; for (let a = -1; a < 2; a++) for (let b = -2; b < 3; b++) m = Math.max(m, at(i + a, j + b)); pos[(j * (N + 1) + i) * 3 + 2] = m + .014; } }      // 단추 위로 글자가 지나가게 살짝 띄움
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(ix); cloths.set(key, g);
      }
      const c = document.createElement('canvas'); c.width = 384; c.height = Math.round(384 * ch / cw); const T = new THREE.CanvasTexture(c); T.encoding = THREE.sRGBEncoding; T.anisotropy = 4;
      const t = tags[side] = new THREE.SkinnedMesh(cloths.get(key), new THREE.MeshBasicMaterial({ map: T, transparent: true, skinning: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, depthWrite: false })); t.frustumCulled = false; this.root.add(t); t.bind(this.skeleton, new THREE.Matrix4()); return t;
    }
    // 팀 이름(가슴과 등 위쪽)과 등번호. ink = 글자색, edge = 테두리색
    words(word, no, ink, edge) {
      no = no == null ? '' : String(no); word = word || ''; const key = [word, no, ink, edge].join('|'); if (this.said === key) return; this.said = key;
      const put = (side, L) => { const t = this.cloth(side), T = t.material.map, C = T.image, x = C.getContext('2d'); x.clearRect(0, 0, C.width, C.height); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = edge; x.fillStyle = ink;
        for (const [s, y, size, max, lw] of L) { if (!s) continue; x.font = `900 ${size}px "Arial Black","Apple SD Gothic Neo","Malgun Gothic",sans-serif`; const w = Math.min(1, max / x.measureText(s).width); x.save(); x.translate(C.width / 2, y); x.scale(w, 1); x.lineWidth = lw; x.strokeText(s, 0, 0); x.fillText(s, 0, 0); x.restore(); }
        T.needsUpdate = true; t.visible = L.some(l => l[0]); };
      put('front', [[word, 60, 84, 236, 12]]); put('back', no ? [[word, 66, 50, 270, 8], [no, 180, 138, 280, 14]] : [[word, 120, 84, 330, 12]]);
    }
    // 방망이 옮기기: 방망이를 왼손 둘레로 R만큼 돌리고 d만큼 옮긴 자리를 두 손이 다시 쥔다 (선수 좌표, w = 정도, r = 오른손이 쥔 정도)
    bat(R, d, w, r = 1) {
      const h = { L: this.at(this.bones.LeftHand), R: this.at(this.bones.RightHand) }, q = new THREE.Quaternion().slerp(R, w), T = h.L.p.clone().addScaledVector(d, w), g = h.R.p.clone().sub(h.L.p).applyQuaternion(q), qL = q.clone().multiply(h.L.q), qR = new THREE.Quaternion().slerp(q, r).multiply(h.R.q);
      const base = this.kept.length, back = () => { while (this.kept.length > base) { const [b, k] = this.kept.pop(); b.quaternion.copy(k); } };
      for (let i = 0; i < 5; i++) {                       // 한 손이라도 안 닿으면 방망이를 그만큼 당겨서 두 손이 함께 쥐게 함
        back(); const e = this.hand('Left', T, qL); let m = e;
        if (r > .01) { const t = h.R.p.clone().lerp(T.clone().add(g), r), e2 = this.hand('Right', t, qR); if (e2.lengthSq() > m.lengthSq()) m = e2; }
        if (m.length() < .006) break; if (i < 4) T.add(m.multiplyScalar(1.08));
      }
    }
    hand(n, T, hq) {
      const B = this.bones, a = B[n + 'Arm'], f = B[n + 'ForeArm'], h = B[n + 'Hand'], Q = this.at(B[n + 'Shoulder']).q, A = this.at(a), E = this.at(f), H = this.at(h);
      const u = E.p.clone().sub(A.p), v = H.p.clone().sub(E.p), l1 = u.length(), l2 = v.length(), d = T.clone().sub(A.p), L = Math.max(Math.abs(l1 - l2) * 1.05, Math.min(d.length(), (l1 + l2) * .999)); d.normalize();
      const x = (l1 * l1 + L * L - l2 * l2) / (2 * L), pole = u.clone().addScaledVector(d, -u.dot(d)).normalize(), e = A.p.clone().addScaledVector(d, x).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - x * x))), t = A.p.clone().addScaledVector(d, L);
      const turn = (from, to) => new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()), qa = turn(u, e.clone().sub(A.p)).multiply(A.q), qf = turn(v, t.clone().sub(e)).multiply(E.q);
      for (const b of [a, f, h]) this.kept.push([b, b.quaternion.clone()]); a.quaternion.copy(Q.clone().invert().multiply(qa)); f.quaternion.copy(qa.clone().invert().multiply(qf)); h.quaternion.copy(qf.clone().invert().multiply(hq)); return t.sub(T);
    }
    at(b) { const p = new THREE.Vector3(), q = new THREE.Quaternion(); for (let x = b; x.isBone; x = x.parent) { p.applyQuaternion(x.quaternion).add(x.position); q.premultiply(x.quaternion); } return { p, q }; }
    reach(n, w) {
      const B = this.bones, a = B[n + 'Arm'], f = B[n + 'ForeArm'], h = B[n + 'Hand'], s = B[n + 'Shoulder'], i = this.list.indexOf(a), j = this.list.indexOf(s), P = this.at(s.parent).q, Q = this.at(s).q, A = this.at(a), E = this.at(f), H = this.at(h);
      const off = (k, q) => new THREE.Vector3().addScaledVector(shift.girth[k], this.g1).addScaledVector(shift.limb[k], this.l1).applyQuaternion(q), T = H.p.clone().addScaledVector(off(j, P).add(off(i, Q)), -w);
      const u = E.p.clone().sub(A.p), v = H.p.clone().sub(E.p), l1 = u.length(), l2 = v.length(), d = T.clone().sub(A.p), L = Math.min(d.length(), (l1 + l2) * .999); d.normalize();
      const x = (l1 * l1 + L * L - l2 * l2) / (2 * L), pole = u.clone().addScaledVector(d, -u.dot(d)).normalize(), e = A.p.clone().addScaledVector(d, x).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - x * x))), t = A.p.clone().addScaledVector(d, L);
      const turn = (from, to) => new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()), qa = turn(u, e.clone().sub(A.p)).multiply(A.q), qf = turn(v, t.clone().sub(e)).multiply(E.q);
      for (const b of [a, f, h]) this.kept.push([b, b.quaternion.clone()]);
      a.quaternion.copy(Q.clone().invert().multiply(qa)); f.quaternion.copy(qa.clone().invert().multiply(qf)); h.quaternion.copy(qf.clone().invert().multiply(H.q));
    }
    // 방망이 던지기처럼 손에서 떼어 낼 물건을 따로 만든다(손뼈에 붙은 채로 나오니 scene.attach로 옮기면 된다)
    loose(part, bone) { const s = shape([part], 1, 1), g = geo([part], { girth: 1, limb: 1, team: this.o.team, face: this.o.face }), G = new THREE.Group(), B = this.bones[bone], m = sk.boneInverses[this.list.indexOf(B)]; for (const [x, y] of [[g.fill, looseMat], [g.line, looseLine]]) { const k = new THREE.Mesh(x.clone().applyMatrix4(m), y); G.add(k); } B.add(G); return G; }
  }
  const looseMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: step }), looseLine = line.clone(); looseLine.skinning = false; looseLine.userData = line.userData; looseLine.onBeforeCompile = line.onBeforeCompile;
  looseMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=vColor*vColor;'); };
  const partAt = (part, bone) => { const i = names.findIndex(n => short(n) === bone), v = new THREE.Vector3(), o = []; for (const l in parts[part]) { const a = parts[part][l].attributes.position; for (let k = 0; k < a.count; k++) o.push(v.fromBufferAttribute(a, k).applyMatrix4(sk.boneInverses[i]).clone()); } return o; };
  return { partAt, make: o => new Player(o), clips, parts, info, line, SKIN, HAIR, KT, count: () => ({ shapes: shapes.size, geos: geos.size }) };
}
window.Player3D = { load };
})();
