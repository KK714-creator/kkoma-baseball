// ===== 3D 경기장 =====
// 월드 좌표: 홈플레이트 (0,0,0), 투수·외야 쪽 = -z, 1루 쪽 = +x, 위 = +y (미터)
const ST = (function () {
  const TAU = Math.PI * 2, A = Math.PI / 4;
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }
  const lam = c => new THREE.MeshLambertMaterial({ color: new THREE.Color(c) });
  // 평면 모양(바닥에 눕힘). 모양 좌표 (x, d) → 월드 (x, y, -d)
  function flatShape(shape, mat, y) {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape, 48), mat);
    m.rotation.x = -Math.PI / 2; m.position.y = y; return m;
  }

  function build(scene) {
    seed = 11;
    const g = new THREE.Group(); scene.add(g);
    // 하늘
    scene.background = canvasTex(4, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#2f7fd8'); gr.addColorStop(0.55, '#86c9ff'); gr.addColorStop(1, '#e2f4ff');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    scene.fog = new THREE.Fog(0xcfe9ff, 180, 420);
    // 빛
    scene.add(new THREE.HemisphereLight(0xffffff, 0x5d7f4a, 0.62));
    const sun = new THREE.DirectionalLight(0xfff4e0, 0.55); sun.position.set(-40, 80, 30); scene.add(sun);

    // 잔디 (줄무늬)
    const grass = new THREE.MeshLambertMaterial({ map: canvasTex(256, 256, (c, w, h) => {
      for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#4fa443' : '#46983b'; c.fillRect(0, i * h / 8, w, h / 8); }
      for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,40,0'},0.05)`; c.fillRect(rnd() * w, rnd() * h, 2, 2); }
    }, [30, 30]) });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), grass);
    ground.rotation.x = -Math.PI / 2; ground.rotation.z = A; g.add(ground);
    // 경고 트랙
    const track = new THREE.Mesh(new THREE.RingGeometry(96, 101, 64, 1, Math.PI / 2 - A - 0.02, 2 * A + 0.04), lam('#c58a55'));
    track.rotation.x = -Math.PI / 2; track.position.y = 0.02; g.add(track);
    // 내야 흙
    const dirt = lam('#c98d57');
    const ds = new THREE.Shape();
    ds.moveTo(0, -0.5); ds.lineTo(27.5, 27.5); ds.absarc(0, 18.4, 29, Math.atan2(9.1, 27.5), Math.PI - Math.atan2(9.1, 27.5), false); ds.lineTo(0, -0.5);
    g.add(flatShape(ds, dirt, 0.03));
    const igs = new THREE.Shape();
    igs.moveTo(0, 3.6); igs.lineTo(16.6, 19.5); igs.lineTo(0, 35.6); igs.lineTo(-16.6, 19.5); igs.lineTo(0, 3.6);
    g.add(flatShape(igs, lam('#4fa443'), 0.05));
    const hc = new THREE.Mesh(new THREE.CircleGeometry(4.4, 40), dirt); hc.rotation.x = -Math.PI / 2; hc.position.y = 0.04; g.add(hc);
    // 마운드
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.9, 0.25, 32), lam('#d8a26b')); mound.position.set(0, 0.12, -18.4); g.add(mound);
    const rubber = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.05, 0.15), lam('#ffffff')); rubber.position.set(0, 0.27, -18.4); g.add(rubber);
    // 선 (파울 라인, 타석)
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const line = (x1, z1, x2, z2, w) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w || 0.1, len), white);
      m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(x2 - x1, -(z2 - z1)) * -1;
      m.position.set((x1 + x2) / 2, 0.07, (z1 + z2) / 2); g.add(m);
    };
    line(0.3, -0.3, 71, -71); line(-0.3, -0.3, -71, -71);
    [-1, 1].forEach(s => {
      line(s * 0.35, 0.9, s * 1.55, 0.9, 0.07); line(s * 0.35, -0.9, s * 1.55, -0.9, 0.07);
      line(s * 0.35, 0.9, s * 0.35, -0.9, 0.07); line(s * 1.55, 0.9, s * 1.55, -0.9, 0.07);
    });
    // 베이스
    [[19.4, -19.4], [0, -38.8], [-19.4, -19.4]].forEach(([x, z]) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.4), lam('#ffffff')); b.position.set(x, 0.08, z); b.rotation.y = A; g.add(b);
    });
    const ps = new THREE.Shape();
    ps.moveTo(-0.22, 0.43); ps.lineTo(0.22, 0.43); ps.lineTo(0.22, 0.22); ps.lineTo(0, 0); ps.lineTo(-0.22, 0.22); ps.lineTo(-0.22, 0.43);
    const plate = flatShape(ps, new THREE.MeshLambertMaterial({ color: 0xffffff }), 0.08); g.add(plate);

    // 외야 펜스 (광고판)
    const ads = [['#ed1c24', 'PLAY BALL'], ['#1a1a1a', 'WIZ FAN'], ['#1d6fd6', '꼬마야구'], ['#ffb400', 'HOME RUN'], ['#16a36a', '힘내라'], ['#7b3fe4', 'GO GO']];
    const adTex = canvasTex(2048, 64, (c, w, h) => {
      const n = 12;
      for (let i = 0; i < n; i++) {
        const [col, txt] = ads[i % ads.length];
        c.fillStyle = col; c.fillRect(i * w / n, 0, w / n, h);
        c.fillStyle = '#fff'; c.font = '800 34px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(txt, (i + 0.5) * w / n, h / 2 + 2);
      }
      c.fillStyle = '#ffd23f'; c.fillRect(0, 0, w, 4);
    });
    adTex.wrapS = THREE.RepeatWrapping; adTex.repeat.x = -1;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(101, 101, 3.2, 96, 1, true, Math.PI - A, 2 * A),
      new THREE.MeshBasicMaterial({ map: adTex, side: THREE.BackSide }));
    wall.position.y = 1.6; g.add(wall);

    // 관중석 (계단식, 관중 그림)
    const crowdTex = canvasTex(512, 128, (c, w, h) => {
      c.fillStyle = '#3d5d93'; c.fillRect(0, 0, w, h);
      const cols = ['#ffffff', '#ed1c24', '#1a1a1a', '#ffd23f', '#ff9db0', '#9ad0ff', '#f4a261', '#ed1c24'];
      for (let r = 0; r < 4; r++) for (let i = 0; i < 46; i++) {
        const x = (i + 0.5 + (rnd() - 0.5) * 0.5) * w / 46, y = 16 + r * 30 + rnd() * 4;
        c.fillStyle = cols[(rnd() * cols.length) | 0]; c.fillRect(x - 4.5, y + 3, 9, 12);
        c.fillStyle = '#ffd9b8'; c.beginPath(); c.arc(x, y, 4.3, 0, TAU); c.fill();
        c.fillStyle = '#2a1d16'; c.beginPath(); c.arc(x, y - 1.5, 4.3, Math.PI, TAU); c.fill();
      }
    }, [-10, 1]);
    const crowdMat = new THREE.MeshLambertMaterial({ map: crowdTex, side: THREE.BackSide });
    const standMat = lam('#2c3f63');
    const stands = new THREE.Group(); g.add(stands);
    // 외야~내야 큰 관중석 (홈 뒤까지 크게 감쌈)
    for (let t = 0; t < 5; t++) {
      const r0 = 106 + t * 10, y0 = 3.5 + t * 4.5;
      const geo = new THREE.CylinderGeometry(r0 + 10, r0, 4.5, 96, 1, true, Math.PI - A - 0.55, 2 * A + 1.1);
      const m = new THREE.Mesh(geo, crowdMat); m.position.y = y0 + 2.25; stands.add(m);
    }
    // 홈 뒤 관중석
    for (let t = 0; t < 7; t++) {
      const r0 = 21 + t * 6, y0 = 2.3 + t * 4;
      const geo = new THREE.CylinderGeometry(r0 + 6, r0, 4, 64, 1, true, -1.25, 2.5);
      const m = new THREE.Mesh(geo, crowdMat); m.position.y = y0 + 2; stands.add(m);
    }
    // 백스톱 벽 + 그물
    const backTex = canvasTex(1024, 64, (c, w, h) => {
      c.fillStyle = '#1f5f3a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffd23f'; c.fillRect(0, 0, w, 4);
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.font = '800 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      ['꼬마 야구', 'KT WIZ', '⚾ PLAY BALL', '힘내라 위즈'].forEach((t, i) => c.fillText(t, (i + 0.5) * w / 4, h / 2 + 2));
    });
    backTex.wrapS = THREE.RepeatWrapping; backTex.repeat.x = -3;
    const back = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 2.2, 48, 1, true, -1.25, 2.5), new THREE.MeshBasicMaterial({ map: backTex, side: THREE.BackSide }));
    back.position.y = 1.1; g.add(back);
    const backTop = new THREE.Mesh(new THREE.CylinderGeometry(24, 20, 0.1, 48, 1, true, -1.25, 2.5), lam('#2c3f63')); backTop.position.y = 2.3; g.add(backTop);
    const net = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 9, 48, 1, true, -1.25, 2.5), new THREE.MeshBasicMaterial({
      map: canvasTex(64, 64, (c, w, h) => { c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.strokeRect(0, 0, w, h); }, [60, 6]),
      transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    net.position.y = 7.5; g.add(net);

    // 조명탑
    [[-80, -110], [80, -110], [-112, -30], [112, -30], [-45, 30], [45, 30]].forEach(([x, z]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.2, 60, 8), lam('#7c8592')); pole.position.set(x, 30, z); g.add(pole);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 1.5), lam('#dfe6ef')); panel.position.set(x, 63, z); panel.lookAt(0, 40, -30); g.add(panel);
      const lights = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 5.6), new THREE.MeshBasicMaterial({ map: canvasTex(128, 64, (c, w, h) => {
        c.fillStyle = '#c9d3de'; c.fillRect(0, 0, w, h);
        for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { c.fillStyle = '#fffbe3'; c.fillRect(4 + i * 21, 4 + j * 20, 17, 16); }
      }) }));
      lights.position.set(0, 0, 0.8); panel.add(lights);
    });
    // 전광판 (점수가 바뀌면 다시 그림)
    const sbC = document.createElement('canvas'); sbC.width = 1024; sbC.height = 384;
    const sbT = new THREE.CanvasTexture(sbC);
    const board = new THREE.Mesh(new THREE.BoxGeometry(46, 17, 2), [lam('#141924'), lam('#141924'), lam('#141924'), lam('#141924'), new THREE.MeshBasicMaterial({ map: sbT }), lam('#141924')]);
    board.position.set(0, 52, -168); g.add(board);
    const legs = new THREE.Mesh(new THREE.BoxGeometry(4, 44, 2), lam('#2b3340')); legs.position.set(0, 22, -169); g.add(legs);
    function setBoard(kt, opp, oppName, inn) {
      const c = sbC.getContext('2d');
      c.fillStyle = '#0d1a33'; c.fillRect(0, 0, 1024, 384);
      c.strokeStyle = '#ffd23f'; c.lineWidth = 10; c.strokeRect(10, 10, 1004, 364);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ffd23f'; c.font = '900 64px sans-serif'; c.fillText(inn || '꼬마 야구', 512, 70);
      c.font = '900 92px sans-serif';
      c.fillStyle = '#fff'; c.fillText('KT', 250, 190); c.fillText(oppName || '', 774, 190);
      c.fillStyle = '#ffd23f'; c.font = '900 120px sans-serif'; c.fillText(`${kt ?? 0}  :  ${opp ?? 0}`, 512, 300);
      sbT.needsUpdate = true;
    }
    setBoard(0, 0, '', '꼬마 야구');
    // 구름
    const cloudTex = canvasTex(256, 128, (c, w, h) => {
      c.fillStyle = 'rgba(255,255,255,0.95)';
      [[70, 80, 40], [120, 60, 52], [175, 82, 38], [105, 90, 34], [150, 92, 30]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); });
    });
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, fog: false, transparent: true, depthWrite: false }));
      const a = Math.PI + (rnd() - 0.5) * 2.6, r = 260 + rnd() * 80;
      s.position.set(Math.sin(a) * r, 95 + rnd() * 60, Math.cos(a) * r); s.scale.set(90 + rnd() * 50, 45 + rnd() * 25, 1); g.add(s);
    }
    return { group: g, setBoard, crowdTex };
  }
  return { build };
})();
