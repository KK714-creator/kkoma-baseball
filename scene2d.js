// ===== 2D 화면: 타석(KT가 칠 때), 타구·수비, 타자 등장 (던지기·시작·결과 화면은 scene2b.js) =====
// 타석 그림은 모두 1671x941 크기의 한 장면 좌표를 써요. 그림이 아직 없을 때는 3D 화면이 대신 나와요.
(function () {
  'use strict';
  const K = window.__K, { S, ctx: g } = K;
  const BW = 1671, BH = 941, V = '?v=1225f';
  const cl = (v, a, b) => Math.max(a, Math.min(b, v)), lp = (a, b, k) => a + (b - a) * k;
  // 그림 파일과 놓을 자리 [x, y, 폭, 높이]
  const ART = {
    bg: ['bg', 0, 0, BW, BH], ball: ['ball', 0, 0, 94, 94],
    // 타자(2등신): 몸과 팔+방망이를 따로. 서기·내딛기는 방망이만, 맞기는 두 팔을, 마무리·번트는 팔+방망이를 떼어 냄
    stand_body: ['bat_stand_body', 183, 73, 573, 863],
    stride_body: ['bat_stride_body', 185, 73, 571, 863],
    bat: ['bat_bat', 282, 88, 287, 390],
    lag: ['bat_lag', -9, 73, 765, 863],
    hit_far: ['bat_hit_far', 533, 478, 103, 64],
    hit_body: ['bat_hit_body', 185, 73, 571, 863],
    hit_arm: ['bat_hit_arm', 534, 523, 488, 149],
    finish_body: ['bat_finish_body', 232, 73, 544, 861],
    finish_arm: ['bat_finish_arm', -32, 287, 415, 228],
    bunt_body: ['bat_bunt_body', -1, 133, 647, 803],
    bunt_arm: ['bat_bunt_arm', 478, 449, 579, 195]
  };
  const ZN = { x: 945, y: 530, w: 118, h: 138 };       // 스트라이크 존: 가운데와 반쪽 크기
  const REL = [894, 326];                              // 투수가 공을 놓는 곳
  const CONTACT = 125, FREEZE = 60;                    // 누른 뒤 맞기까지, 맞은 순간 느려짐 (1/1000초)
  const FOOT = [505, 900];                             // 타자 발 가운데
  const I = {};
  let left = Object.keys(ART).length, sc = 1, ox = 0, oy = 0, parts = [], lastT = 0, sparkFor = null;
  Object.keys(ART).forEach(k => {
    const im = new Image();
    im.onload = () => { I[k] = im; left--; };
    im.src = 'art/' + ART[k][0] + '.webp' + V;
  });

  // ---------- 나눠 쓰는 그림 (처음 쓸 때 한 번만 불러옴) ----------
  const SH = {};
  function sheet(path) {
    if (!SH[path]) { const s = SH[path] = {}; const im = new Image(); im.onload = () => { s.im = im; }; im.onerror = () => setTimeout(() => { delete SH[path]; }, 4000); im.src = `art/${path}.webp${V}`; }
    return SH[path].im || null;
  }
  const oppIdx = () => Math.max(0, TEAMS.findIndex(x => K.OPP && x.name === K.OPP.name));
  // 얼굴 아홉 가지: 모자·헬멧은 그대로 두고 얼굴만 갈아 끼워요. 0 = 원래 얼굴, 5 = 갈색 피부(손과 팔은 skin 그림을 겹침)
  const FACE = {}, FC = 341, FR = [140, 195, 209];      // 판 한 칸의 폭, 얼굴이 있는 줄의 시작과 높이, 얼굴 가운데 줄
  function faceOf(p) {                                  // 선수마다 정해진 얼굴
    const m = /^(kt|op)(\d)$/.exec((p && p.key) || ''); if (m) return (+m[2] + (m[1] === 'kt' ? 0 : oppIdx())) % 9;
    let h = 7; for (const c of String((p && p.name) || '')) h = (h * 31 + c.charCodeAt(0)) % 9973; return h % 9;
  }
  function face(cap, i, s, x, y, rot) {                 // x, y = 얼굴 가운데가 놓일 자리, s = 크기
    if (!i) return; const im = sheet(cap ? 'face_c' : 'face_h'); if (!im) return;
    const key = (cap ? 'c' : 'h') + i + '_' + s; let c = FACE[key];
    if (!c) {                                           // 작게 쓸 얼굴은 미리 곱게 줄여 둠 (반씩 여러 번)
      let w = FC, h = FR[1], src = im, sx = i * FC;
      do { const nw = Math.max(Math.round(FC * s), Math.ceil(w / 2)), nh = Math.max(Math.round(FR[1] * s), Math.ceil(h / 2)), n = document.createElement('canvas'); n.width = nw; n.height = nh; const q = n.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(src, sx, 0, w, h, 0, 0, nw, nh); src = n; sx = 0; w = nw; h = nh; } while (w > Math.round(FC * s));
      c = FACE[key] = src;
    }
    g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.drawImage(c, -FC / 2 * s, (FR[0] - FR[2]) * s, FC * s, FR[1] * s); g.restore();
  }
  // 특수 효과 그림: 이름 → [가운데 x, y, 반쪽 폭, 반쪽 높이]
  const FX = { hit: [199, 211, 144, 144], bang: [517, 205, 76, 132], fire: [931, 211, 0, 0], gold: [1254, 211, 0, 0], ring: [199, 551, 138, 138], burst: [512, 552, 150, 158], dust: [830, 556, 140, 122], work: [1146, 554, 142, 142] };
  function fx(n, x, y, r, al, rot, add, ky) {           // r = 반쪽 폭
    const im = sheet('fx'), q = FX[n]; if (!im) return false; if (!(al > 0) || !(r > 0)) return true;
    g.save(); g.globalAlpha = Math.min(1, al); if (add) g.globalCompositeOperation = 'lighter'; g.translate(x, y); if (ky) g.scale(1, ky); if (rot) g.rotate(rot);
    const k = r / q[2]; g.drawImage(im, q[0] - q[2], q[1] - q[3], q[2] * 2, q[3] * 2, -r, -q[3] * k, r * 2, q[3] * 2 * k); g.restore(); return true;
  }
  function flame(gold, x, y, r, dx, dy, al, long) {     // 공 뒤의 불꽃: r = 공 반지름, (dx, dy) = 날아가는 쪽
    const im = sheet('fx'), q = FX[gold ? 'gold' : 'fire']; if (!im || !(al > 0)) return;
    const k = r / 21; g.save(); g.globalAlpha = Math.min(1, al); g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.rotate(Math.atan2(dy, dx)); g.scale(k * (long || 1), k);
    g.drawImage(im, q[0] - 266, q[1] - 90, 336, 180, -266, -90, 336, 180); g.restore();
  }

  // ---------- 투수 (상대 팀마다 색이 다른 그림 세 장) ----------
  // 세 장은 같은 크기·같은 자리로 잘라서 발 위치가 이어져요. 발 가운데 = 그림의 (190, 416)
  const PK = ['set', 'lift', 'cock', 'rel', 'fol'], PIT = {}, PS = 0.5, MOUND = [945, 478];           // 서기, 다리 들기, 팔 젖히기, 공 놓기, 던진 뒤
  const PF = { set: [0.67, -2.5, -278, 0], lift: [0.67, -10, -276, 0], cock: [0.6, 12, -298, -0.03], rel: [0.606, 45, -296, 0.06], fol: [0.61, 64, -282, 0.05] };       // 그림마다 얼굴이 놓일 자리 [크기, 발에서 x, y, 기울기]
  const PH = { cock: [-96, -273], rel: [-98, -300] };        // 공을 쥔 손의 자리
  const pitFace = () => (oppIdx() * 2 + 1) % 9;
  function pitcherArt() {
    const i = Math.max(0, TEAMS.findIndex(x => K.OPP && x.name === K.OPP.name));
    if (!PIT[i]) {
      const p = PIT[i] = { n: 0 };
      PK.forEach(k => { const im = new Image(); im.onload = () => { p[k] = im; p.n++; }; im.src = `art/pitcher/${i}_${k}.webp${V}`; });
    }
    return PIT[i].n === PK.length ? PIT[i] : null;
  }
  const kid = () => K.kid && K.kid.ok();
  function pitcher(t) {
    if (kid()) { try { return K.kid.pitcher(t, pitFace()); } catch (e) { K.kid.fail(e); } }
    const p = pitcherArt(); if (!p) return;
    const F = pitFace(), e = S.pitcherPose === 'pitch' ? t - S.pitcherT0 : -1, one = (k, al, dx, dy, rot, z) => {
      if (al <= 0) return;
      g.save(); g.globalAlpha = al; g.translate(MOUND[0] + (dx || 0), MOUND[1] + (dy || 0)); g.rotate(rot || 0); g.scale(PS * (z || 1), PS * (z || 1));
      g.drawImage(p[k], -210, -428);
      if (F === 5) { const s = sheet('pitcher/skin_' + k); if (s) g.drawImage(s, -210, -428); }
      const q = PF[k]; face(1, F, q[0], q[1], q[2], q[3]);
      if (PH[k] && e < 740) drawBall([PH[k][0], PH[k][1], 12], () => null);                      // 던지기 전까지는 공이 손에
      g.restore();
    };
    const idle = () => one('set', 1, 0, Math.sin(t / 330) * 0.8);
    if (e < 0 || e > 1520) return idle();
    if (e < 190) return one('set', 1, 0, 4 * ease(e / 190), 0, 1 - 0.012 * ease(e / 190));       // 살짝 앉았다가
    if (e < 520) { const u = (e - 190) / 330, o = 1 - Math.pow(1 - u, 3); return one('lift', 1, -3 * o, 4 * (1 - o) - 3 * Math.sin(u * Math.PI), -0.045 * o); }      // 다리를 들고
    if (e < 680) { const u = (e - 520) / 160; return one('cock', 1, lp(-9, 3, u), lp(-3, 6, u), lp(-0.05, 0.02, u), lp(1, 1.045, u)); }      // 크게 내디디며 팔을 젖히고
    if (e < 775) { const u = cl((e - 680) / 60, 0, 1); return one('rel', 1, lp(-4, 2, u), 7, lp(-0.05, 0.03, u), 1.06); }                     // 휙!
    const u = cl((e - 775) / 170, 0, 1), o = 1 - Math.pow(1 - u, 3), k = cl((e - 1400) / 120, 0, 1);
    if (k > 0) return one('set', 1, 26 * (1 - k) * (1 - k), 5 * (1 - k));                                                                       // 다시 바로 서요
    one('fol', 1, lp(-6, 1, o), 8 + 3 * Math.sin(u * Math.PI), lp(-0.07, 0.015, o), 1.07);                              // 팔이 몸 앞으로 내려와요
    if (u < 1) swish([-104, -318], [40, -330], [112, -112], 0.75 * (1 - u), u);
  }
  // 팔이 지나간 자국 (발에서 잰 그림 좌표: 처음, 굽은 점, 끝)
  function swish(a, c, b, al, u) {
    g.save(); g.translate(MOUND[0], MOUND[1] + 8); g.scale(PS * 1.07, PS * 1.07); g.lineCap = 'round';
    const at = v => [(1 - v) * (1 - v) * a[0] + 2 * v * (1 - v) * c[0] + v * v * b[0], (1 - v) * (1 - v) * a[1] + 2 * v * (1 - v) * c[1] + v * v * b[1]];
    for (let i = 0; i < 14; i++) { const v = lp(u * 0.8, 1, i / 14), p = at(v), q = at(Math.min(1, v + (1 - u * 0.8) / 14)); g.strokeStyle = `rgba(255,255,255,${al * (0.15 + 0.85 * i / 14)})`; g.lineWidth = 4 + 20 * i / 14; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
    g.restore();
  }

  function layout() {
    const W = K.W, H = K.H;
    sc = Math.max(W / BW, Math.min(H / BH, W / 1070));
    ox = Math.min(0, Math.max(W - BW * sc, W / 2 - (W / sc < 1300 ? 557 : 835) * sc));
    oy = BH * sc >= H ? H - BH * sc : (H - BH * sc) * 0.55;
  }
  const put = k => { const a = ART[k]; g.drawImage(I[k], a[1], a[2], a[3], a[4]); };

  // ---------- 공 ----------
  // 공이 날아갈 자리 (경기 계산의 미터 좌표 → 그림 좌표)
  const target = b => [ZN.x + b.to[0] / 0.27 * ZN.w, ZN.y - (b.to[1] - 0.8) / 0.33 * ZN.h];
  function flight(b, k) {                               // k: 0 = 투수 손, 1 = 홈플레이트
    const to = target(b), RL = kid() && K.kid.rel() || REL, v = Math.max(0, k), e = 0.26 * v + 0.74 * Math.pow(v, 2.15);          // 손에서 바로 떠나고, 가까워질수록 빨라짐
    return [lp(RL[0], to[0], e), lp(RL[1], to[1], e) - Math.sin(cl(k, 0, 1) * Math.PI) * 26, lp(6, 43, e)];
  }
  function drawBall(p, tail, gold) {
    for (let i = 6; i > 0; i--) {
      const q = tail(i); if (!q) continue;
      g.globalAlpha = gold ? 0.12 * (7 - i) : 0.045 * (7 - i); g.fillStyle = gold ? (i % 2 ? '#ffd23f' : '#ff9a1a') : '#fff';
      g.beginPath(); g.arc(q[0], q[1], q[2] * (gold ? 1.5 - i * 0.12 : 0.9), 0, 7); g.fill();
    }
    g.globalAlpha = p[3] == null ? 1 : p[3];
    g.drawImage(I.ball, p[0] - p[2], p[1] - p[2], p[2] * 2, p[2] * 2);
    g.globalAlpha = 1;
  }
  // 휘두를 때 방망이가 공이 오는 자리를 지나도록 팔 각도, 팔 위치, 몸 높이를 정함
  const GRIP = [672, 557], TIP = [995, 645], SA = { of: null, deg: 0, dx: 0, q: 1, l: 0, hit: [930, 543] };
  function swingPt(p, deg) {                            // 맞는 순간, 방망이 위의 점이 놓이는 자리
    const P = PIV.hit_arm, c = Math.cos(deg * D2R), n = Math.sin(deg * D2R), x = P[0] + SA.dx + (p[0] - P[0]) * c - (p[1] - P[1]) * n, y = P[1] + (p[0] - P[0]) * n + (p[1] - P[1]) * c;
    return [x - (0.014 + SA.l) * (y - FOOT[1]), FOOT[1] + (y - FOOT[1]) * SA.q];
  }
  function swingAim(to, miss) {                         // to = 공이 오는 자리(경기장 좌표), miss = 헛스윙(공 위로 지나감)
    if (SA.of === to) return SA;
    const c = target({ to }), y = c[1] - (miss ? (c[1] > 500 ? 88 : -88) : 0), far = cl((c[0] - 930) * 0.55, -80, 90);
    SA.of = to; SA.l = far * 0.0013; SA.dx = far * 0.2; SA.q = 1 - 0.06 * cl((y - 520) / 120, 0, 1);
    if (kid()) { SA.hit = [c[0], y]; return SA; }         // 3D 타자는 방망이를 공 자리로 옮겨요
    let a = -48, z = 34, m = 0, p = c;
    for (let i = 0; i < 14; i++) {
      m = (a + z) / 2; const g0 = swingPt(GRIP, m), g1 = swingPt(TIP, m), u = cl((c[0] - g0[0]) / (g1[0] - g0[0]), 0, 1.06);
      p = [lp(g0[0], g1[0], u), lp(g0[1], g1[1], u)]; if (p[1] < y) a = m; else z = m;
    }
    SA.deg = m; SA.hit = p; return SA;
  }
  function pitched(b, t) {
    const k = (t - b.t0) / b.dur;
    if (b.pending && S.batterPose === 'swing') {        // 맞을 공: 오던 길 그대로 와서 방망이에 맞아요
      const u = cl((t - S.swingT0) / CONTACT, 0, 1), k0 = cl((S.swingT0 - b.t0) / b.dur, 0, 1), h = swingAim(b.to).hit, c = target(b);
      const at = v => { const q = flight(b, lp(k0, 1, v)); return [q[0] + (h[0] - c[0]) * v, q[1] + (h[1] - c[1] - OVER) * v, q[2]]; };
      return drawBall(at(u), i => u - i * 0.1 > 0 ? at(u - i * 0.1) : null);
    }
    if (k < 0 || k > 1.25) return;                      // 지나간 공은 포수가 받은 것
    const p = flight(b, k); p[3] = cl((1.25 - k) / 0.15, 0, 1);
    drawBall(p, i => k - i * 0.028 > 0 && k < 1.1 ? flight(b, k - i * 0.028) : null);
  }
  const contact = () => S.batterPose === 'bunt' && bunt.hit ? bunt.hit : SA.hit;     // 공이 방망이에 맞은 자리
  // 포수 쪽에서 보는 화면이라 공은 방망이 건너편(투수 쪽)에서 맞아요. 방망이를 공 앞에 그리고, 공은 그 너머로 OVER만큼 위로 보여요
  const OVER = 34, beyond = (b, t) => t - b.t0 - (b.hold || FREEZE) < (S.batterPose === 'bunt' ? 120 : 70);
  function path(b, t) {                                 // 맞은 공이 날아가는 길 f(k)와 지금 자리 k
    const [hx, hy] = contact(), HITP = [hx, hy - OVER];
    const e = Math.max(0, t - b.t0 - (b.hold || FREEZE));
    const f = b.mode === 'foulpop'
      ? k => [HITP[0] + b.dir * 760 * k, HITP[1] - 1150 * k + 260 * k * k, lp(43, 70, k)]
      : S.batterPose === 'bunt'                         // 번트: 톡 떨어져서 투수 앞으로 데굴데굴
        ? k => [HITP[0] + b.dir2 * 70 * k, k < 0.3 ? lp(HITP[1], 800, Math.pow(k / 0.3, 1.6)) : 800 - 210 * Math.sin((k - 0.3) / 0.7 * 1.5) - Math.abs(Math.sin((k - 0.3) * 11)) * 40 * (1 - k), lp(40, 17, k)]
      : b.up < 0
        ? k => [lp(HITP[0], 915 + b.spray * 560, k), k < 0.3 ? lp(HITP[1], 690, k / 0.3) : lp(690, 500, (k - 0.3) / 0.7) - Math.abs(Math.sin((k - 0.3) * 9)) * 34 * (1 - k), lp(43, 7, Math.sqrt(k))]
        : b.hold                                        // 홈런: 더 높이, 더 멀리
          ? k => [lp(HITP[0], 940 + b.spray * 760, k), HITP[1] - 940 * Math.sin(k * 1.5), lp(46, 9, Math.sqrt(k))]
        : k => [lp(HITP[0], 930 + b.spray * 620, k), HITP[1] - 800 * Math.sin(k * 1.6), lp(43, 6, Math.sqrt(k))];
    if (b.dir2 == null) b.dir2 = Math.random() * 2 - 1;
    const k = e / (b.mode === 'foulpop' ? 520 : S.batterPose === 'bunt' ? 760 : b.hold ? 800 : FLY);
    return { f, k, e };
  }
  // 치면 화면이 공을 따라 움직여요 (번트는 그대로)
  const FLY = 720;
  function follow(b, t) {
    if (!b || S.batterPose === 'bunt' || (b.mode !== 'launch' && b.mode !== 'foulpop')) return null;
    const { f, k, e } = path(b, t), foul = b.mode === 'foulpop'; if (e <= 0) return null;
    const u = ease(cl(e / 340, 0, 1)) * (foul ? 0.6 * (1 - ease(cl((e - 480) / 320, 0, 1))) : b.up < 0 ? 0.6 : 0.88); if (u <= 0) return null;
    const p = f(Math.min(k, 1)), z = 1 + 0.16 * u, s = sc * z, x = lp(ox + p[0] * sc, K.W * 0.5, u), y = lp(oy + p[1] * sc, K.H * 0.42, u);
    return { u, s, x: cl(x - p[0] * s, Math.min(0, K.W - BW * s), 0), y: Math.max(y - p[1] * s, BH * s >= K.H ? K.H - BH * s : oy - (BH * s - BH * sc) / 2), p, q: f(Math.max(0, Math.min(k, 1) - 0.06)) };
  }
  let skyC = null;
  // 하늘의 구름: 모양, 왼쪽 위 자리, 크기
  const CLOUDS = [[0, 560, -262, 1.75], [2, 330, -175, 1.5], [1, 60, -330, 1.5], [1, 1160, -250, 1.6], [2, 960, -420, 1.6], [0, 150, -760, 1.9], [1, 700, -640, 1.9], [0, 1290, -700, 1.7], [2, 560, -900, 1.8], [1, 1050, -1010, 1.8]];
  const CLOUD = [[0, 0, 218, 162], [304, 0, 252, 72], [304, 100, 136, 48]];      // 받은 덕아웃 그림에서 오린 구름 세 가지
  function cloud(i, x, y, z) { const c = sheet('cloud'), p = CLOUD[i]; if (c) g.drawImage(c, ...p, x, y, p[2] * z, p[3] * z); }
  function sky2(a) {                                    // 위로 올라가면 보이는 하늘과 구름
    if (!skyC) { skyC = document.createElement('canvas'); skyC.width = 6; skyC.height = 1; skyC.getContext('2d').drawImage(I.bg, 0, 0, I.bg.width, 4, 0, 0, 6, 1); }
    g.globalAlpha = a; g.drawImage(skyC, 0, 0, 6, 1, -20, -2200, BW + 40, 2203); 
    for (const c of CLOUDS) cloud(...c);
    g.globalAlpha = 1;
  }
  // 그림 아래로 이어지는 흙과 하얀 선 (세로 화면은 그림이 짧아서)
  const CHALK = [[-31, 35, -1.72, -1.64], [624, 687, -0.64, -0.55], [1098, 1164, 0.46, 0.6], [1611, 1676, 1.49, 1.6]];       // 그림 맨 아래의 하얀 선: 왼쪽 끝, 오른쪽 끝, 각각의 기울기
  let soilC = null;
  function soil() {
    if (!soilC) {
      const w = BW / 2, h = 400, s = I.bg.width / BW; soilC = document.createElement('canvas'); soilC.width = w; soilC.height = h; const q = soilC.getContext('2d');
      for (let j = 0; j * 58 < h; j++) for (let i = 0; i * 118 < w; i++) { q.save(); q.translate(i * 118 + (i % 2 ? 118 : 0), j * 58 + (j % 2 ? 0 : 58)); q.scale(i % 2 ? -1 : 1, j % 2 ? 1 : -1); q.drawImage(I.bg, 1200 * s, 822 * s, 236 * s, 116 * s, 0, 0, 118.5, 58.5); q.restore(); }      // 흙만 있는 곳을 뒤집어 가며 이어 붙임
      q.scale(0.5, 0.5); q.translate(0, -BH); q.fillStyle = 'rgba(250,246,240,.94)';
      for (const [x0, x1, k0, k1] of CHALK) { q.beginPath(); q.moveTo(x0, BH - 2); q.lineTo(x1, BH - 2); q.lineTo(x1 + k1 * 802, BH + 800); q.lineTo(x0 + k0 * 802, BH + 800); q.fill(); }
      q.setTransform(1, 0, 0, 1, 0, 0); const v = q.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(58,28,10,0)'); v.addColorStop(1, 'rgba(58,28,10,.5)'); q.fillStyle = v; q.fillRect(0, 0, w, h);
    }
    g.drawImage(soilC, 0, BH - 1, BW, 800);
  }
  function rush(v) {                                    // 화면이 움직일 때 스치는 바람 줄
    const dx = v.p[0] - v.q[0], dy = v.p[1] - v.q[1], d = Math.hypot(dx, dy); if (d < 8) return;
    const L = Math.min(260, d * 3.2), a = Math.min(0.34, d / 260) * v.u; g.strokeStyle = '#fff'; g.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const r = Math.abs(Math.sin(i * 91.7) * 4375.5) % 1, X = v.p[0] + (r - 0.5) * 1500, Y = v.p[1] + ((i * 0.618) % 1 - 0.5) * 1100; if (Math.hypot(X - v.p[0], Y - v.p[1]) < 130) continue;
      g.globalAlpha = a * (0.4 + r * 0.6); g.lineWidth = 2 + r * 4; g.beginPath(); g.moveTo(X, Y); g.lineTo(X - dx / d * L, Y - dy / d * L); g.stroke();
    }
    g.globalAlpha = 1;
  }
  function launched(b, t) {
    const { f, k, e } = path(b, t);
    if (k >= 1) return;                                 // 멀리 날아가 보이지 않음
    if (b.hold && e > 0) comet(j => k - j * 0.022 > 0 ? f(k - j * 0.022) : null, 18, b.hr, t, 1);
    drawBall(f(k), i => !b.hold && k - i * 0.035 > 0 ? f(k - i * 0.035) : null);
  }
  function zone(b, t) {
    if (!K.guide()) return;                             // 어려움에서 '공 자리 표시'를 껐을 때
    const ready = b && b.mode === 'pitch' && !b.done;
    g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(ZN.x - ZN.w, ZN.y - ZN.h, ZN.w * 2, ZN.h * 2);
    for (const [w, col] of [[15, 'rgba(70,24,0,.75)'], [8, '#ff9a1f']]) {                              // 네 귀퉁이만 주황색으로
      g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
      for (const i of [-1, 1]) for (const j of [-1, 1]) { const X = ZN.x + i * ZN.w, Y = ZN.y + j * ZN.h; g.moveTo(X - i * 46, Y); g.lineTo(X, Y); g.lineTo(X, Y - j * 46); }
      g.stroke();
    }
    if (!ready || b.swung) return;
    const c = target(b), ideal = b.dur - CONTACT, k = cl((ideal - (t - b.t0)) / ideal, 0, 1);     // 원이 공 크기로 줄어들 때가 칠 때
    g.strokeStyle = k < 0.15 ? 'rgba(255,80,80,.95)' : 'rgba(255,215,0,.95)'; g.lineWidth = 7;
    g.beginPath(); g.arc(c[0], c[1], 46 + k * 130, 0, 7); g.stroke();
    if ((K.DIFFS[K.diff()] || {}).marker) { g.fillStyle = 'rgba(255,215,0,.35)'; g.beginPath(); g.arc(c[0], c[1], 46, 0, 7); g.fill(); }
  }

  // ---------- 타자 ----------
  const hot = () => K.G.charge || K.now() < S.hotUntil;
  function smear(a0, a1, al) {
    const C = hot() ? '90,205,255' : '255,248,225', on = hot() ? 1.35 : 1;
    g.save(); g.translate(520, 560); g.scale(1, 0.36);
    const q = g.createRadialGradient(0, 0, 230, 0, 0, 520);
    q.addColorStop(0, `rgba(${C},0)`); q.addColorStop(0.85, `rgba(${C},${Math.min(1, al * 0.75 * on)})`); q.addColorStop(1, `rgba(255,255,255,${al * 0.2})`);
    g.strokeStyle = q; g.globalAlpha = 0.34 * on; g.lineWidth = 290;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(0, 0, 375, a0 + (a1 - a0) * i / 6, a1, a1 < a0); g.stroke(); }
    g.restore();
  }
  // 팔+방망이는 어깨(또는 손)를 중심으로 돌리고, 몸은 발을 중심으로 기울여요
  const PIV = { bat: [560, 478], hit_arm: [570, 558], hit_far: [570, 558], finish_arm: [335, 482] };
  const D2R = Math.PI / 180, ease = k => k * k * (3 - 2 * k), out3 = k => 1 - Math.pow(1 - k, 3);
  const track = { back: 0, seen: 0, swing: false };
  function lean(l, sy) { g.translate(FOOT[0], FOOT[1]); g.transform(1, 0, -l, sy || 1, 0, 0); g.translate(-FOOT[0], -FOOT[1]); }
  function arm(k, deg, dx, dy) {
    const p = PIV[k]; g.save(); g.translate(p[0] + (dx || 0), p[1] + (dy || 0)); g.rotate(deg * D2R); g.translate(-p[0], -p[1]); put(k); g.restore();
  }
  function blurArm(k, deg, step, dx, dy) {              // 빠르게 돌 때 뒤따르는 잔상
    const a = g.globalAlpha;
    if (Math.abs(step) > 0.5) for (let i = 3; i > 0; i--) { g.globalAlpha = a * (0.34 - i * 0.08); arm(k, deg - step * i, dx, dy); }
    g.globalAlpha = a; arm(k, deg, dx, dy);
  }
  const waggle = t => 1.6 * Math.sin(t / 380) + 0.8 * Math.sin(t / 167);     // 기다릴 때 방망이를 살살 흔들기
  // 치기 전에는 가만히 서 있음. 발을 먼저 내디디면 언제 쳐야 할지 헷갈려서, 내딛기는 휘두를 때만 (0 = 서서 기다리기)
  const liftAt = () => 0;
  function standing(b, t, lift, deg, l) {
    g.save(); lean((l || 0) + (1 - lift) * 0.003 * Math.sin(t / 620), 1 + (1 - lift) * 0.004 * Math.sin(t / 330));
    g.translate(-34 * (1 - lift), 0); put(lift < 0.3 ? 'stand_body' : 'stride_body'); arm('bat', deg == null ? (1 - lift) * 0.25 * waggle(t) - 4 * lift : deg); g.restore();
  }
  // 휘두르기: s = 버튼을 누른 뒤 흐른 시간
  function swinging(b, t, s) {
    if (s < 88) {
      const T0 = S.swingT0, l0 = liftAt(b, T0), r0 = (1 - l0) * 0.25 * waggle(T0) - 4 * l0, lift = Math.max(l0, cl(l0 + s / 60, 0, 1));
      if (s < 42) { const u = ease(s / 42); return standing(b, t, lift, lp(r0, -10, u), -0.012 * u); }            // 뒤로 힘 모으기
      const u = (s - 42) / 46;                                                                                  // 방망이가 몸 뒤로 눕고, 두 손이 앞으로 나옴
      g.save(); lean(-0.012 + 0.014 * u);
      if (u < 0.35) { g.translate(-34 * (1 - lift), 0); put('stride_body'); blurArm('bat', -10 - 90 * u, -10, 0, 0); } else put('lag');
      g.restore(); return;
    }
    if (s < CONTACT) {                                  // 우리 쪽을 지나 앞으로 휘둘러 맞는 자리까지
      const u = (s - 88) / 37, d = 62 * (1 - u) + SA.deg * u;
      g.save(); lean(lp(0.002, 0.014 + SA.l, u), lp(1, SA.q, u)); if (d < 24) arm('hit_far', d, SA.dx * u, 0); put('hit_body'); smear(2.7, lp(1.5, 0.3, u), 0.8); blurArm('hit_arm', d, -17 * (1 - u * 0.5), SA.dx * u, 0); g.restore();
      return;
    }
    // 맞은 뒤: 팔은 투수 쪽으로 돌아서 왼쪽 어깨 위로 넘어가고, 몸도 돌아요
    const f = s - CONTACT, hold = 1 - ease(cl((f - 10) / 60, 0, 1));
    if (f > 6 && f < 110) smear(0.3, lp(0.2, -2.9, f / 110), 0.65 * (1 - f / 110));                  // 몸 뒤(먼 쪽)로 지나가는 자국
    g.save();
    if (f < 66) {
      const d = SA.deg * hold - 96 * Math.pow(f / 66, 1.5);
      lean(0.014 + SA.l * hold, lp(1, SA.q, hold)); arm('hit_far', d, SA.dx * hold, 0); put('hit_body'); blurArm('hit_arm', d, -15 * Math.min(1, f / 30), SA.dx * hold, 0);
    } else {
      const u = cl((f - 66) / 190, 0, 1), k = cl((f - 66) / 150, 0, 1), pop = Math.sin(k * Math.PI) * (1 - k);
      lean(-0.02 * pop, 1 - 0.035 * pop + 0.003 * k * Math.sin(t / 330)); g.translate(16 * (1 - out3(k)), 0);
      blurArm('finish_arm', 13 + 78 * (1 - out3(u)) - 6 * Math.sin(cl((f - 150) / 260, 0, 1) * Math.PI), 13 * Math.max(0, 1 - u / 0.6), 0, 0); put('finish_body');
    }
    g.restore();
  }
  // 번트: 무릎을 굽히고 팔을 돌려서 방망이를 공이 오는 높이에 맞춰요
  const BP = [625, 613], BH1 = [733, 544], BH2 = [1004, 498], BF = [319, 912], BREST = [2, 0.98, 0];
  const bunt = { cur: BREST.slice(), last: 0, from: 0, hit: null, aim: null, on: false };
  const buntPt = (p, [deg, q, l]) => {                  // 방망이 위의 점이 자세에 따라 옮겨 간 자리
    const c = Math.cos(deg * D2R), n = Math.sin(deg * D2R), x = BP[0] + (p[0] - BP[0]) * c - (p[1] - BP[1]) * n, y = BP[1] + (p[0] - BP[0]) * n + (p[1] - BP[1]) * c;
    return [x - l * (y - BF[1]), BF[1] + (y - BF[1]) * q];
  };
  function buntAim(b) {                                 // 공 살짝 위에 방망이가 오도록 각도 찾기
    const to = target(b), y = to[1] - 24, low = cl((y - 400) / 230, 0, 1), q = 1 - 0.1 * low, l = 0.075 * cl((to[0] - 930) / 100, 0, 1);
    let a = -30, z = 34;
    for (let i = 0; i < 12; i++) {
      const m = (a + z) / 2, p1 = buntPt(BH1, [m, q, l]), p2 = buntPt(BH2, [m, q, l]);
      if (lp(p1[1], p2[1], cl((to[0] - p1[0]) / (p2[0] - p1[0]), 0, 1)) < y) a = m; else z = m;
    }
    return [a, q, l];
  }
  function bunting(b, t) {
    const pitch = b && b.mode === 'pitch', out = b && (b.mode === 'launch' || b.mode === 'foulpop');
    if (!bunt.on) { bunt.on = true; bunt.from = t - S.buntT0 < 250 ? S.buntT0 : 0; bunt.cur = BREST.slice(); bunt.aim = null; }
    let want = BREST;
    if (pitch) {
      const k = (t - b.t0) / b.dur;
      if (bunt.of !== b) { bunt.of = b; bunt.aim = buntAim(b); const to = target(b); bunt.hit = [to[0], to[1] - 4]; }
      if (k > 0.3 && k < 1.3) want = bunt.aim;
    } else if (out && bunt.aim) { const d = t - b.t0; want = bunt.aim.slice(); want[0] -= 7 * Math.sin(cl(d / 260, 0, 1) * Math.PI); }     // 맞고 살짝 밀림
    const e = 1 - Math.exp(-cl(t - bunt.last, 0, 60) / (out ? 25 : 85)); bunt.last = t;
    bunt.cur = bunt.cur.map((v, i) => v + (want[i] - v) * e);
    let u = bunt.from ? cl((t - bunt.from) / 190, 0, 1) : 1;
    if (u < 0.5) return standing(b, t, liftAt(b, t), 30 * ease(u * 2), 0.02 * u);         // 방망이를 앞으로 눕히기 시작
    u = (u - 0.5) * 2;
    const [deg, q, l] = bunt.cur, w = Math.sin(t / 330) * 0.004;
    g.save(); g.translate(BF[0], BF[1]); g.transform(1, 0, -l, q + w + 0.05 * (1 - ease(u)), 0, 0); g.translate(-BF[0], -BF[1]);
    g.save(); g.translate(BP[0], BP[1]); g.rotate((deg - 34 * (1 - ease(u))) * D2R); g.translate(-BP[0], -BP[1]); put('bunt_arm'); g.restore();
    put('bunt_body'); g.restore();
  }
  function batter3(b, t) {
    const o = { face: faceOf(K.curBat()), lift: liftAt(b, t), blue: hot() }, out = b && (b.mode === 'launch' || b.mode === 'foulpop');
    if (b && b.mode === 'pitch') o.to = target(b);
    if (S.batterPose === 'bunt') {
      if (b && b.mode === 'pitch') { const c = target(b); bunt.hit = [c[0], c[1] - 4]; bunt.aim3 = c; o.near = ((t - b.t0) / b.dur - 0.25) / 0.45; } else o.near = out ? 1 - cl((t - b.t0 - 150) / 400, 0, 1) : 0;
      o.aim = bunt.aim3 && o.near > 0 ? bunt.aim3 : null;
    } else if (S.batterPose === 'swing') {
      let s = t - S.swingT0;
      if (b && b.mode === 'pitch') swingAim(b.to, b.missSwing); else if (out) swingAim(b.from);
      if (out) { const d = Math.max(0, t - b.t0), F = b.hold || FREEZE, c = b.hold ? 0.012 : 0.12; s = CONTACT + (d < F ? d * c : F * c + d - F); } else if (b && b.pending) s = Math.min(s, CONTACT);
      o.s = s; if (b) o.aim = SA.hit;
    }
    K.kid.batter(b, t, o);
  }
  function batter(b, t) {
    if (kid()) { try { return batter3(b, t); } catch (e) { K.kid.fail(e); } }
    if (S.batterPose === 'bunt') { track.swing = false; track.seen = t; return bunting(b, t); }
    bunt.on = false;
    const sw = S.batterPose === 'swing', fresh = t - track.seen < 200;
    if (track.swing && !sw) track.back = fresh ? t : 0;       // 휘두른 뒤 다시 준비 자세로 부드럽게
    track.swing = sw; track.seen = t;
    if (!sw) {
      const u = track.back ? cl((t - track.back) / 200, 0, 1) : 1;
      if (u < 1) swinging(null, t, 9999);
      g.save(); g.globalAlpha = u; standing(b, t, liftAt(b, t)); g.restore();
      return;
    }
    let s = t - S.swingT0;
    if (b && b.mode === 'pitch') swingAim(b.to, b.missSwing); else if (b && (b.mode === 'launch' || b.mode === 'foulpop')) swingAim(b.from);
    if (b && (b.mode === 'launch' || b.mode === 'foulpop')) {     // 맞은 순간 잠깐 느려졌다가 끝까지 돌려요
      const d = Math.max(0, t - b.t0), F = b.hold || FREEZE, c = b.hold ? 0.012 : 0.12;       // 홈런은 오래 멈춤
      s = CONTACT + (d < F ? d * c : F * c + d - F);
    } else if (b && b.pending) s = Math.min(s, CONTACT);
    swinging(b, t, s);
  }
  function aura(t) {                                    // 슈퍼 차지: 타자를 감싸는 금빛
    const p = 0.5 + 0.5 * Math.sin(t / 120), q = g.createRadialGradient(480, 500, 60, 480, 500, 560);
    q.addColorStop(0, `rgba(255,214,60,${0.55 + p * 0.25})`); q.addColorStop(0.6, `rgba(255,190,0,${0.28 + p * 0.15})`); q.addColorStop(1, 'rgba(255,190,0,0)');
    g.fillStyle = q; g.fillRect(-100, -70, 1210, 1130);
    g.save(); g.translate(490, 893); g.scale(1, 0.26);       // 발밑에서 도는 파란 빛 고리
    const w = g.createRadialGradient(0, 0, 60, 0, 0, 400); w.addColorStop(0, 'rgba(60,190,255,.9)'); w.addColorStop(0.7, 'rgba(20,110,255,.7)'); w.addColorStop(1, 'rgba(40,130,255,0)'); g.fillStyle = w; g.beginPath(); g.arc(0, 0, 400, 0, 7); g.fill();
    if (!fx('ring', 0, 0, 380 * (1 + 0.03 * p), 0.95, t / 700, true)) for (const [r, n, v, lw] of [[330, 3, 1, 26], [245, 5, -1.6, 18]]) for (let i = 0; i < n; i++) { const a = t / 420 * v + i * Math.PI * 2 / n; g.strokeStyle = i % 2 ? '#7fe0ff' : '#e8fbff'; g.lineWidth = lw * (1 + 0.3 * p); g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, r, a, a + Math.PI * 1.35 / n); g.stroke(); } else fx('ring', 0, 0, 260 * (1 - 0.03 * p), 0.8, -t / 500, true);
    g.restore();
    for (let i = 0; i < 9; i++) {                       // 고리에서 솟는 빛기둥
      const u = (t / 620 + i * 0.37) % 1, a = i * 2.4, X = 490 + Math.cos(a) * 320, Y = 893 + Math.sin(a) * 80, h = 190 * Math.sin(u * Math.PI), l = g.createLinearGradient(0, Y - h, 0, Y);
      l.addColorStop(0, 'rgba(120,225,255,0)'); l.addColorStop(1, 'rgba(150,235,255,.8)'); g.fillStyle = l; g.fillRect(X - 8, Y - h, 16, h);
    }
    for (let i = 0; i < 18; i++) {
      const u = (t / 900 + i / 18 * 7.3) % 1, x = 480 + Math.sin(i * 2.4) * 290 + Math.sin(t / 200 + i) * 14;
      g.globalAlpha = 1 - u; g.fillStyle = i % 2 ? '#fff3a0' : '#ffb300'; g.beginPath(); g.arc(x, 900 - u * 860, 11 * (1 - u * 0.5), 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }
  // ---------- 특수 효과 ----------
  // 빛 덩어리: 한 번 그려 두고 겹쳐 찍음
  const GLOW = {};
  function glow(x, y, r, col, al) {
    let c = GLOW[col];
    if (!c) {
      c = GLOW[col] = document.createElement('canvas'); c.width = c.height = 128;
      const q = c.getContext('2d'), a = q.createRadialGradient(64, 64, 2, 64, 64, 64);
      a.addColorStop(0, `rgba(${col},1)`); a.addColorStop(0.35, `rgba(${col},.55)`); a.addColorStop(1, `rgba(${col},0)`); q.fillStyle = a; q.fillRect(0, 0, 128, 128);
    }
    g.globalAlpha = cl(al, 0, 1); g.drawImage(c, x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
  }
  function star(x, y, n, r0, r1, rot, fill, line, w) {  // 뾰족한 별 (n = 뿔 수)
    g.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, r = i % 2 ? r0 : r1 * (i % 4 ? 0.8 : 1); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    g.closePath(); if (line) { g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = line; g.stroke(); } g.fillStyle = fill; g.fill();
  }
  const back = k => { k = cl(k, 0, 1) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; };       // 툭 튀어나왔다가 자리 잡기
  // 홈런 공 뒤의 불꽃 꼬리: at(j) = j칸 전의 공 자리 [x, y, 반지름], kind 1 = 홈런(금빛), 2 = 슈퍼 홈런(불꽃)
  function comet(at, n, kind, t, size) {
    const a = at(0), z = at(3) || at(1); if (a && z) flame(kind !== 2, a[0], a[1], a[2] * (kind === 2 ? 1.75 : 1.45) * (1 + 0.06 * Math.sin(t / 45)), a[0] - z[0], a[1] - z[1], 0.95, 1.25);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let j = n; j >= 0; j--) {
      const q = at(j); if (!q) continue;
      const k = 1 - j / (n + 1), w = (kind === 2 ? 5 : 2.5) * size * Math.sin(j * 2.1 + t / 38) * (1 - k), r = q[2] * (kind === 2 ? 3.4 : 2.7) * (0.35 + 0.65 * k);
      glow(q[0] + w, q[1] + w, r, kind === 2 ? '255,84,10' : '255,170,30', 0.5 * k); glow(q[0] + w, q[1] + w, r * 0.58, '255,226,120', 0.6 * k);
    }
    const h = at(0); if (h) glow(h[0], h[1], h[2] * (4.6 + 0.5 * Math.sin(t / 60)), kind === 2 ? '255,130,30' : '255,214,90', 0.7);
    g.restore();
    for (let j = 2; j < n; j += 3) {                    // 꼬리에 떨어지는 반짝이
      const q = at(j); if (!q) continue; const u = j / n, r = q[2] * (1.1 - u) * (0.6 + 0.4 * Math.sin(t / 70 + j * 2));
      if (r > 0.6) star(q[0] + Math.sin(j * 7.3) * q[2] * 1.7, q[1] + Math.cos(j * 4.1) * q[2] * 1.7 + u * q[2] * 2, 4, r * 0.28, r, 0, j % 2 ? '#fff' : '#ffe680');
    }
  }
  function bang(x, y, s, rot) {                         // 느낌표
    if (fx('bang', x, y, 84 * s, g.globalAlpha, rot)) return;
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
    const p = new Path2D(); p.moveTo(-40, -118); p.quadraticCurveTo(0, -142, 40, -118); p.lineTo(17, 34); p.quadraticCurveTo(0, 46, -17, 34); p.closePath(); p.moveTo(27, 86); p.arc(0, 86, 27, 0, 7);
    g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 40; g.stroke(p); g.strokeStyle = '#3a1200'; g.lineWidth = 22; g.stroke(p);
    const q = g.createLinearGradient(0, -130, 0, 110); q.addColorStop(0, '#fff27a'); q.addColorStop(0.5, '#ffb800'); q.addColorStop(1, '#ff4d1a'); g.fillStyle = q; g.fill(p); g.restore();
  }
  // 홈런을 친 순간: 주변이 어두워지고, 집중선이 모이고, 충격 별과 느낌표가 튀어나와요 (타자 뒤에 그리는 것)
  function homerBack(b, t) {
    const d = t - b.t0, h = b.hold, [x, y] = SA.hit, on = cl(d / 70, 0, 1) * (1 - cl((d - h - 160) / 420, 0, 1)), sup = b.hr === 2;
    if (on > 0) {
      const q = g.createRadialGradient(x, y, 90, x, y, 900);
      q.addColorStop(0, `rgba(8,10,44,${0.3 * on})`); q.addColorStop(0.35, `rgba(8,10,44,${0.62 * on})`); q.addColorStop(1, `rgba(4,4,26,${0.82 * on})`);
      g.fillStyle = q; g.fillRect(-1500, -2500, 5000, 5000);
      glow(480, 490, 640, sup ? '255,190,40' : '255,236,170', 0.34 * on); fx('burst', 480, 470, 620 * (0.9 + 0.1 * Math.sin(d / 60)), 0.5 * on, d / 2600, true);                                    // 타자 뒤의 빛
    }
    const ln = cl(d / 90, 0, 1) * (1 - cl((d - h) / 200, 0, 1));
    if (ln > 0) {                                       // 집중선
      const m = Math.floor(d / 130); g.fillStyle = sup ? 'rgba(255,226,120,.75)' : 'rgba(255,255,255,.6)'; g.globalAlpha = ln; g.beginPath();
      for (let i = 0; i < 44; i++) {
        const v = Math.abs(Math.sin(i * 12.99 + m * 3.7) * 43758.5) % 1, a = (i + v * 0.7) / 44 * Math.PI * 2, r = 330 + v * 190, w = 0.008 + 0.014 * v;
        g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(a - w) * 1900, y + Math.sin(a - w) * 1900); g.lineTo(x + Math.cos(a + w) * 1900, y + Math.sin(a + w) * 1900);
      }
      g.fill(); g.globalAlpha = 1;
    }
    const s = back(d / 130) * (1 + 0.5 * cl((d - h) / 170, 0, 1)), al = 1 - cl((d - h) / 170, 0, 1);
    if (al > 0 && s > 0) {                              // 충격 별
      g.globalAlpha = al; const z = s * (sup ? 1.25 : 1) * (1 + 0.025 * Math.sin(d / 28));
      if (!fx('hit', x, y, 262 * z, al, 0.12)) { star(x, y, 12, 118 * z, 240 * z, 0.2, '#ff5a1f', '#3a1200', 14); star(x, y, 11, 92 * z, 186 * z, 0.5, '#ffc21a'); star(x, y, 10, 62 * z, 122 * z, 0.1, '#fffbe0'); } g.globalAlpha = 1;
    }
  }
  function homerFront(b, t) {                           // 타자 앞에 그리는 것
    const d = t - b.t0, h = b.hold, [x, y] = SA.hit, sup = b.hr === 2, u = (d - h) / 420;
    if (u > 0 && u < 1) {                               // 퍼지는 충격파
      const o = 1 - Math.pow(1 - u, 3); g.strokeStyle = `rgba(255,240,180,${0.85 * (1 - u)})`; g.lineWidth = 34 * (1 - u) + 2;
      g.beginPath(); g.ellipse(x, y, 90 + 900 * o, 60 + 620 * o, 0, 0, 7); g.stroke();
    }
    const a = 1 - cl((d - h - 260) / 200, 0, 1), k = d - 90;
    if (k > 0 && a > 0) {
      g.globalAlpha = a; const w = 0.05 * Math.sin(d / 45) * cl(1 - k / 500, 0, 1), up = 26 * cl((d - h) / 300, 0, 1);
      bang(792, 214 - up, back(k / 170) * 0.94, 0.2 + w); if (sup) bang(902, 240 - up, back((k - 70) / 170) * 0.84, 0.3 - w);
      g.globalAlpha = 1;
    }
  }
  function sparks(b, t) {
    if (b && b.hold && t - b.t0 > b.hold && b.boomed !== 1) {        // 홈런: 멈춤이 풀리는 순간 불똥이 터짐
      b.boomed = 1; for (let i = 0; i < 54; i++) { const a = Math.random() * 6.28, v = 0.35 + Math.random() * 1.25; parts.push([...SA.hit, Math.cos(a) * v, Math.sin(a) * v, 1.25]); }
    }
    if (b && (b.mode === 'launch' || b.mode === 'foulpop') && sparkFor !== b) {
      sparkFor = b; const n = S.batterPose === 'bunt' ? 9 : b.hold ? 0 : b.mode === 'foulpop' ? 12 : 28;
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 0.25 + Math.random() * 0.8; parts.push([...contact(), Math.cos(a) * v, Math.sin(a) * v, 1]); }
    }
    const dt = Math.min(50, Math.max(0, t - lastT)); lastT = t;
    parts = parts.filter(p => { p[0] += p[2] * dt; p[1] += p[3] * dt; p[4] -= dt / 420; return p[4] > 0; });
    parts.forEach(p => { g.globalAlpha = p[4]; g.fillStyle = p[2] > 0 ? '#ffd23f' : '#fff'; g.beginPath(); g.arc(p[0], p[1], 11 * p[4], 0, 7); g.fill(); });
    g.globalAlpha = 1;
  }

  // ---------- 관중 (배경 그림의 관중석을 잘게 나눠 들썩이게) ----------
  const SEATS = [];
  for (let x = 2, i = 0; x < 1668; i++) {
    const w = 13 + (i * 7) % 8;
    if (x + w < 796) SEATS.push([x, 356 + x * 0.034, w, i]); else if (x > 1176) SEATS.push([x, 382 - (x - 1176) * 0.034, Math.min(w, BW - x), i]);
    x += w;
  }
  let fun = 0;
  function crowd(b, t) {
    const hot = (b && b.mode === 'launch' && b.up > 0) || (S.cheerUntil && t < S.cheerUntil);
    fun += ((hot ? 1 : 0) - fun) * (hot ? 0.16 : 0.03);        // 안타가 나오면 벌떡, 천천히 가라앉음
    const k = I.bg.naturalWidth / BW, amp = 1.8 + 10 * fun, sp = 420 - 285 * fun;
    SEATS.forEach(([x, y, w, i]) => {
      const up = Math.abs(Math.sin(crowdT / 420 + i * 2.17)) * amp;
      g.drawImage(I.bg, x * k, (y - 50) * k, w * k, 49 * k, x, y - 50 - up, w + 0.6, 49);
    });
    crowdT += Math.min(50, Math.max(0, t - crowdL)) * 420 / sp; crowdL = t;
  }
  let crowdT = 0, crowdL = 0;

  // ---------- 한 장면 그리기 ----------
  function draw(t) {
    const W = K.W, H = K.H, b = S.ball;
    layout();
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1f7df0'); sky.addColorStop(0.5, '#3a94f5'); sky.addColorStop(0.5, '#b06e4a'); sky.addColorStop(1, '#9c5f3f');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const hr = b && b.mode === 'launch' && b.hold ? b : null, hd = hr ? t - hr.t0 : 0;
    let m = hr ? (hd < hr.hold ? 5 * cl(1 - hd / 200, 0, 1) : 0) : b && (b.mode === 'launch' || b.mode === 'foulpop') ? cl(1 - (t - b.t0) / 320, 0, 1) * 16 : 0;
    if (S.shakeUntil && t < S.shakeUntil) m = Math.max(m, (S.shakeUntil - t) / 900 * 34);
    const v = follow(b, t), s0 = v ? v.s : sc;
    g.save();
    g.translate((v ? v.x : ox) + (Math.random() - 0.5) * m * sc, (v ? v.y : oy) + (Math.random() - 0.5) * m * sc); g.scale(s0, s0);
    if (hr) {                                           // 홈런: 맞은 곳으로 화면이 다가갔다가 풀림
      const near = hd < hr.hold ? 1 - Math.pow(1 - cl(hd / 220, 0, 1), 3) : 1 - ease(cl((hd - hr.hold) / 420, 0, 1)), z = 1 + 0.1 * near;
      g.translate(760 - (W / sc < 1300 ? 105 * near : 0), 480); g.scale(z, z); g.translate(-760, -480);          // 휴대폰 세로에서는 맞는 곳이 가운데로 오게
    }
    const up = oy > 0 ? 1 : v ? cl(v.u * 3, 0, 1) : 0; if (up) sky2(up); if (oy > 0) soil();
    put('bg'); crowd(b, t);
    if (up) { for (let i = 0; i < 24; i++) { g.globalAlpha = up * Math.pow(1 - i / 24, 1.5); g.drawImage(skyC, 0, 0, 6, 1, -20, i * 6, BW + 40, 6.3); } g.globalAlpha = 1; } if (v) rush(v);          // 하늘 이음새를 부드럽게
    pitcher(t);
    zone(b, t);
    if (hr) homerBack(hr, t); else if (b && b.mode === 'launch' && b.hit && t - b.t0 < 170) {      // 안타: 작은 충격 별
      const d = (t - b.t0) / 170, z = back(d * 1.8) * (1 + 0.3 * d); g.globalAlpha = 1 - d * d; if (!fx('hit', ...SA.hit, 122 * z, 1 - d * d, 0.2)) { star(...SA.hit, 9, 52 * z, 108 * z, 0.2, '#ffc21a'); star(...SA.hit, 8, 34 * z, 70 * z, 0.5, '#fffbe0'); } g.globalAlpha = 1;
    }
    if (hot()) aura(t);
    const out = b && (b.mode === 'launch' || b.mode === 'foulpop');
    if (b && b.mode === 'pitch') pitched(b, t); const far = out && beyond(b, t); if (far) launched(b, t);
    batter(b, t);
    if (out && !far) launched(b, t);
    if (hr) homerFront(hr, t);
    sparks(b, t);
    g.restore();
  }

  // ===== 타구·수비 화면 =====
  // 경기장 그림(1344x756) 한 장 위에 수비수·주자·공을 그려요. 자리와 시간은 경기 계산(S.fielders, S.runners, S.ball)을 그대로 써요.
  const FW = 1344, FH = 756, TALL = 264;                // 그림 크기, 팀 그림 속 선수의 서 있는 키
  // 팀 그림(art/field) 속 자세: [왼쪽 끝, 폭, 높이, 발 가운데, 글러브나 손의 자리]
  const FP = {
    ready: [0, 173, 216, 86, 106, 163], run1: [177, 221, 231, 118, 196, 94], run2: [402, 213, 234, 114, 62, 152], up: [619, 205, 272, 117, 176, 32],
    throw: [828, 203, 249, 112, 53, 45], r1: [1035, 228, 227, 122], r2: [1267, 227, 227, 120], catch: [1498, 198, 235, 128, 32, 76],
    reach: [1700, 231, 240, 92, 205, 76], tag: [1935, 228, 216, 78, 200, 172], slide: [2167, 265, 217, 128], lead: [2436, 200, 238, 84]
  };
  const FF = { ready: [0.34, 84.9, 64.2, 0], up: [0.33, 732.5 - 619, 70, -0.05] };       // 앞을 보는 자세에는 저마다 다른 얼굴
  // 등장 그림(art/intro) 속 자세: [왼쪽 끝, 폭, 높이, 발 가운데]
  const IP = { stand: [0, 349, 579, 183], walk1: [353, 398, 577, 212], walk2: [755, 340, 578, 205] };
  const IF = { stand: [0.94, 185.5, 172.8], walk1: [0.94, 560.5, 172.8], walk2: [0.93, 963.1, 172.6] };
  const batKey = () => K.G.top ? 'k' : oppIdx(), defKey = () => K.G.top ? oppIdx() : 'k';
  function fieldArt() {                                 // 하나라도 아직이면 null (그동안은 3D가 대신 나옴)
    const a = [sheet('field'), sheet('field/' + defKey()), sheet('field/' + batKey())];
    return a.every(Boolean) ? a : null;
  }
  // 땅의 자리(미터) → 그림 자리와 1미터의 크기
  function ground(x, z) {
    const w = 1 + 0.00013238 * x + 0.01742413 * z;
    return [(18.0557 * x + 11.709 * z + 672) / w, (0.06553 * x + 2.49092 * z + 614) / w, 18.06 / w];
  }
  const sizeAt = s => 96 * (s / 18) / TALL;           // 땅이 멀어지며 작아지는 만큼 선수도 똑같이 작아지게 (진짜 원근)
  // 자세 속 한 점(글러브, 손)이 그림에서 놓이는 자리
  function ptOf(k, x, z, flip) { const p = FP[k], c = ground(x, z), q = sizeAt(c[2]); return [c[0] + (p[4] - p[3]) * q * (flip ? -1 : 1), c[1] + (p[5] - p[2]) * q + p[1] * q * 0.04]; }
  function man(im, k, x, z, o) {
    const p = FP[k], c = ground(x, z), q = sizeAt(c[2]);
    g.save(); g.globalAlpha = o.a == null ? 1 : o.a; g.translate(c[0], c[1] + p[1] * q * 0.04 - (o.up || 0) * q); g.rotate(o.rot || 0); g.scale(q * (o.flip ? -1 : 1), q * (o.sy || 1));
    g.drawImage(im, p[0], 0, p[1], p[2], -p[3], -p[2], p[1], p[2]);
    if (o.face === 5) { const s = sheet('field/skin'); if (s) g.drawImage(s, p[0], 0, p[1], p[2], -p[3], -p[2], p[1], p[2]); }
    const f = FF[k]; if (f && o.face) face(1, o.face, f[0], f[1] - p[3], f[2] - p[2], f[3]);
    g.restore();
  }
  function shade(x, z, wide, a) {
    const c = ground(x, z), r = wide * sizeAt(c[2]);
    g.fillStyle = `rgba(20,40,10,${a})`; g.beginPath(); g.ellipse(c[0], c[1], r, r * 0.26, 0, 0, 7); g.fill();
  }
  function puff(X, Y, u, r) {                           // 흙먼지: u 0 → 1
    if (u <= 0 || u >= 1) return;
    if (fx('dust', X, Y - r * 1.1, r * (1.5 + 1.6 * u), 0.9 * (1 - u))) return;
    g.fillStyle = `rgba(236,214,180,${0.55 * (1 - u)})`;
    for (let i = -2; i < 3; i++) { g.beginPath(); g.arc(X + i * r * (0.5 + u), Y - r * u * (1.2 - Math.abs(i) * 0.35), r * (0.35 + 0.5 * u), 0, 7); g.fill(); }
  }

  // 이 타구를 누가 받고 누가 던지는지 한 번만 정리
  const TAG = [-4.5, 0.4], SIDE = [-3.1, 0.6];                            // 아웃·세이프를 가리는 베이스에서는 받는 수비수가 베이스 왼쪽에 비켜서서, 달려온 주자에 가리지 않게
  let plan = { of: null, get: [] };
  function readPlay(b) {
    if (plan.of === b) return plan;
    plan = { of: b, get: [] };
    if (b) b.segs.forEach((sg, i) => {
      const te = sg.t0 + sg.dur, nx = b.segs[i + 1];
      if (b.hr || (nx && nx.t0 - te < 20)) return;       // 홈런이거나, 떨어져서 계속 굴러가는 공
      let who = null, best = 6;
      S.fielders.forEach(f => { const e = f.to || f.pos, d = Math.hypot(e[0] - sg.to[0], e[1] - sg.to[2]); if (d < best) { best = d; who = f; } });
      const dv = S.fielders.find(f => f.dive && Math.abs(f.dive.t - te) < 2); if (dv) { plan.get[i] = { who: dv, te, pose: 'dive', at: [dv.to[0] + dv.dive.dir * 1.3, dv.to[1]], thr: nx ? nx.t0 : 0, dir: nx && ground(nx.to[0], nx.to[2])[0] < ground(sg.to[0], sg.to[2])[0] }; return; }
      const side = !!(who && who.to && b.judge && !nx), e = who && (who.to || who.pos);
      if (who) plan.get[i] = { who, te, side, pose: side ? (sg.from[2] < 0 ? 'tag' : 'reach') : !sg.bounce && sg.to[1] > 1 ? 'up' : 'ready', at: side ? [e[0] + (sg.from[2] < 0 ? TAG : SIDE)[0], e[1] + (sg.from[2] < 0 ? TAG : SIDE)[1]] : e, thr: nx ? nx.t0 : 0, dir: nx && ground(nx.to[0], nx.to[2])[0] < ground(sg.to[0], sg.to[2])[0] };
    });
    return plan;
  }
  // 공이 그려질 자리 [x, y, 반지름, 땅 x, 땅 y, 높이] (받을 때는 글러브로, 던질 때는 손에서)
  function ballAt(b, t) {
    const segs = b.segs; let i = 0;
    while (segs[i + 1] && t >= segs[i + 1].t0) i++;
    const sg = segs[i], s = cl((t - sg.t0) / sg.dur, 0, 1), got = plan.get[i], from = plan.get[i - 1];
    const x = lp(sg.from[0], sg.to[0], s), z = lp(sg.from[2], sg.to[2], s);
    const y = Math.max(0.08, lp(sg.from[1], sg.to[1], s) + (sg.bounce ? Math.abs(Math.sin(s * Math.PI * sg.bounce)) * sg.peak * (1 - s) : 4 * sg.peak * s * (1 - s)));
    const c = ground(x, z), lift = u => u * 0.89;
    let X = c[0], Y = c[1] - y * lift(c[2]), r = Math.max(4 / cam.z, 9 * Math.pow(c[2] / 18, 0.75) * (1 + y / 75));
    const e = ground(sg.to[0], sg.to[2]), a = ground(sg.from[0], sg.from[2]);
    if (got) { const p = got.pose === 'dive' ? divePt(got.who, t) : ptOf(got.pose, got.at[0], got.at[1], got.side && got.pose !== 'tag'), k = s * s; X += (p[0] - e[0]) * k; Y += (p[1] - e[1] + sg.to[1] * lift(e[2])) * k; r *= 1 - 0.15 * k; }
    if (b.hr) { const k = s * s; Y -= (b.super ? 175 : 34) * k; r *= 1 - (b.super ? 0.55 : 0.1) * k; }       // 관중석으로, 슈퍼 홈런은 경기장 밖 하늘로
    if (from) { const p = ptOf('throw', from.at[0], from.at[1], from.dir), k = (1 - s) * (1 - s); X += (p[0] - a[0]) * k; Y += (p[1] - a[1] + sg.from[1] * lift(a[2])) * k; }
    else if (i === 0 && sg.from[2] < 0) { const p = ptOf('catch', ...CATCH), k = (1 - s) * (1 - s); X += (p[0] - a[0]) * k; Y += (p[1] - a[1] + sg.from[1] * lift(a[2])) * k; }       // 포수가 던짐 (도루)
    else if (i === 0) Y -= 24 * (1 - s) * (1 - s);
    if (got && got.thr && t > got.thr - 130) { const p = ptOf('throw', got.at[0], got.at[1], got.dir), u = cl((t - got.thr + 130) / 110, 0, 1); X = lp(X, p[0], u); Y = lp(Y, p[1], u); }
    return [X, Y, r, c[0], c[1], y];
  }
  // 몸을 날려 잡기: 손을 뻗은 그림(up)을 옆으로 눕혀 날아가고, 미끄러지고, 일어남. f.dive = { t: 잡는 때, dir: 1 오른쪽 / -1 왼쪽, low: 땅볼 }
  function diving(f, t) {
    const v = f.dive, d = v ? t - v.t : -1e9; if (d < -360) return null;
    const stay = v.low ? 150 : 520, rise = v.low ? 240 : 340, a = ease(cl((d + 360) / 270, 0, 1)), b = ease(cl((d - stay) / rise, 0, 1)); if (v.low && b >= 1) return null;
    return { rot: v.dir * 1.36 * a * (1 - b), up: 52 * a * (1 - b) + (d < 0 ? 36 * Math.sin((d + 360) / 360 * Math.PI) : 0), slide: v.dir * slideTo(d), dust: d };
  }
  const slideTo = d => 1.3 * (1 - Math.pow(1 - cl(d / 340, 0, 1), 2));
  function divePt(f, t) {
    const now = diving(f, t); if (!now && f.dive.low && t > f.dive.t) return ptOf('ready', f.pos[0] + f.dive.dir * 1.3, f.pos[1]);       // 일어나서 던지기 전
    const D = now || { rot: 0, up: 0, slide: f.dive.dir * 1.3 }, p = FP.up, c = ground(f.pos[0] + D.slide, f.pos[1]), q = sizeAt(c[2]), x = (p[4] - p[3]) * f.dive.dir, y = p[5] - p[2], C = Math.cos(D.rot), S1 = Math.sin(D.rot);
    return [c[0] + (x * C - y * S1) * q, c[1] + (p[1] * 0.04 - D.up + x * S1 + y * C) * q];
  }
  const CATCH = [-2.3, -2.2];                           // 포수 자리: 홈 바로 뒤, 주자를 가리지 않게 살짝 왼쪽
  const defFace = i => (i * 2 + (K.G.top ? oppIdx() * 2 + 3 : 1)) % 9;       // 수비수 여덟 명이 모두 다른 얼굴
  function fielders(im, t) {
    const out = [];
    S.fielders.forEach((f, i) => {
      let k = 'ready', o = { sy: 1 + 0.013 * Math.sin(t / 250 + i * 1.7) }, sx = 0, sz = 0;
      if (f.to) {
        const u = cl((t - f.t0) / Math.max(1, f.t1 - f.t0), 0, 1);
        f.pos = [lp(f.from[0], f.to[0], u), lp(f.from[1], f.to[1], u)];
        const q = plan.get.find(q => q && q.side && q.who === f), off = q && q.pose === 'tag' ? TAG : SIDE; if (q) { sx = off[0] * u; sz = off[1] * u; }
        if (u > 0 && u < 1) {
          const n = Math.floor(t / 125 + i) % 2; k = n ? 'run2' : 'run1';
          o = { up: Math.abs(Math.sin((t / 125 + i) * Math.PI)) * 12, flip: ground(f.to[0] + (u && sx / u), f.to[1] + (u && sz / u))[0] < ground(f.from[0], f.from[1])[0], run: true };
        }
      }
      plan.get.forEach(q => {
        if (q.who !== f) return;
        if (q.thr && t > q.thr - 130 && t < q.thr + 480) { k = 'throw'; o = { flip: q.dir }; if (f.dive) sx = f.dive.dir * 1.3; }
        else if (q.pose === 'dive') {
          const D = diving(f, t); if (D) { k = 'up'; o = { flip: f.dive.dir < 0, rot: D.rot, up: D.up, dive: D.dust, mid: 2.6 * D.rot / 1.36 }; sx = D.slide; } else if (t > q.te) sx = f.dive.dir * 1.3;
        } else if (t > q.te - (q.pose === 'up' ? 200 : q.pose === 'ready' ? 60 : 260) && (!q.thr || t < q.thr)) {
          k = q.pose; const d = t - q.te; o = { flip: q.side && k !== 'tag', sy: d > 0 && d < 260 ? 1 - 0.07 * Math.sin(d / 260 * Math.PI) : 1 };        // 공을 받는 순간 살짝 눌림
        }
      });
      out.push({ im, k, who: f, x: f.pos[0] + sx, z: f.pos[1] + sz, o, wide: k === 'ready' || k === 'up' ? 62 : 70 }); o.face = defFace(i);
    });
    out.push({ im, k: 'ready', x: 0, z: 18.4, o: { sy: 1 + 0.013 * Math.sin(t / 270), face: K.G.top ? pitFace() : faceOf(K.curPit()) }, wide: 62 });      // 투수
    const b = plan.of, d = b && b.segs[0].from[2] < 0 ? t - b.segs[0].t0 : -1, hop = d > -160 && d < 260 && d !== -1 ? Math.sin((d + 160) / 420 * Math.PI) : 0;       // 도루: 벌떡 일어나며 던짐
    out.push({ im, k: 'catch', x: CATCH[0], z: CATCH[1], o: { sy: 1 + 0.012 * Math.sin(t / 260) + 0.12 * hop, up: 16 * hop, rot: 0.1 * hop }, wide: 78 });
    return out;
  }
  const baseAt = p => { const P = K.PATH, c = cl(p, 0, 4), i = Math.min(3, Math.floor(c)), f = c - i; return [lp(P[i][0], P[i + 1][0], f), lp(P[i][1], P[i + 1][1], f)]; };
  const slid = r => { const b = plan.of; return r.to < 4 && !!(b && b.judge && r.to > 1 && r.to > r.from && Math.hypot(K.PATH[r.to][0] - b.judge.x, K.PATH[r.to][1] - b.judge.z) < 5); };       // 2루, 3루에서 아슬아슬하면 미끄러져 들어감
  // 3D 주자: 땅 그림의 기울기에서 내려다보는 각도와 뛰는 방향을 구함
  function runner3(p) {
    const o = p.r3, c = ground(p.x, p.z), a1 = ground(p.x + 0.5, p.z), a0 = ground(p.x - 0.5, p.z), b1 = ground(p.x, p.z + 0.5), b0 = ground(p.x, p.z - 0.5), ax = a1[0] - a0[0], ay = a1[1] - a0[1], bx = b1[0] - b0[0], by = b1[1] - b0[1], s = c[2];
    const sn = cl(Math.abs(ax * by - ay * bx) / (s * s), 0.2, 0.8), u = ax * o.dir[0] + bx * o.dir[1], v = ay * o.dir[0] + by * o.dir[1], q = sizeAt(s);
    K.kid.runner(o.i, p.o.face, c[0], c[1] + 9 * q, TALL * q, Math.asin(sn), Math.atan2(u, v / sn), o.run, o.slide, o.t, p.o.a);
  }
  function runners(im, t) {
    const out = [];
    S.runners.forEach((r, i) => {
      const n = r.to - r.from, end = r.t0 + r.per * n, u = n > 0 ? cl((t - r.t0) / (r.per * n), 0, 1) : 1, at = r.from + n * u, p = baseAt(at);
      const run = u > 0 && u < 1, leg = cl(Math.floor(at + (run ? 1e-6 : 0.01)), 0, 3), A = ground(...K.PATH[leg]), B = ground(...K.PATH[leg + 1]);
      const o = { flip: B[0] < A[0], face: faceOf(r.p) }; let k = n > 0 && u >= 1 && slid(r) ? 'slide' : 'lead';
      if (run) { k = Math.floor(t / 115 + i) % 2 ? 'r2' : 'r1'; o.up = Math.abs(Math.sin((t / 115 + i) * Math.PI)) * 14; o.run = true; }
      else o.sy = 1 + 0.012 * Math.sin(t / 240 + i);
      if (k === 'slide' && t - end > 520) k = 'lead';                          // 슬라이딩한 뒤 일어나기
      if (run && slid(r) && end - t < 300) { k = 'slide'; o.up = 0; o.dust = 1; }
      if (n > 0 && u >= 1 && (r.to >= 4 || r.out)) o.a = 1 - cl((t - end - (r.to >= 4 ? 150 : 550)) / 450, 0, 1);       // 홈에 들어왔거나 아웃이면 사라짐
      const go3 = n > 0 ? ease(cl((t - r.t0) / 140, 0, 1)) * (1 - ease(cl((t - end) / 220, 0, 1))) : 0, h0 = baseAt(cl(at - 0.05 * go3, 0, 3.95)), h1 = baseAt(cl(at + 0.05, 0.05, 4));       // 서 있을 때는 다음 베이스 쪽을 봄
      const sl = n > 0 && slid(r) ? cl((t - end + 300) / 130, 0, 1) * (1 - ease(cl((t - end - 420) / 260, 0, 1))) : 0, r3 = { i, t, dir: [h1[0] - h0[0], h1[1] - h0[1]], run: go3, slide: ease(sl) };
      if (o.a !== 0) out.push({ im, k, x: p[0], z: p[1], o, r3, wide: 72, near: 1.5 });      // 베이스에서 수비수와 겹치면 주자가 앞에 보이게
    });
    return out;
  }
  // 앞줄 관중: 그림을 좁은 세로줄로 나눠 물결처럼 들썩이게
  let waveT = 0, waveL = 0, joy = 0;
  function frontRow(im, t, x0, x1) {
    const hot = S.cheerUntil && t < S.cheerUntil; joy += ((hot ? 1 : 0) - joy) * (hot ? 0.12 : 0.03);
    waveT += Math.min(50, Math.max(0, t - waveL)) * (1 + 1.6 * joy); waveL = t;
    const amp = 2.2 + 6 * joy, CW = 10;
    for (let x = Math.max(0, Math.floor(x0 / CW) * CW); x < Math.min(FW, x1); x += CW) {
      const w = Math.min(CW, FW - x), y = Math.round(662 - 75 * Math.abs(x - 672) / 672), d = amp * (0.5 + 0.5 * Math.sin(waveT / 190 + x * 0.045)) * (0.65 + 0.35 * Math.sin(x * 0.017 + waveT / 700));
      g.drawImage(im, x, y, w, 34, x, y, w + 0.4, 34 - d);
      g.drawImage(im, x, y + 34, w, FH - y - 34, x, y + 34 - d, w + 0.4, FH - y - 34);
    }
    if (joy > 0.05) for (let i = 0; i < 26; i++) {       // 관중석의 카메라 불빛
      const n = Math.floor(t / 110 + i * 0.37), h = Math.abs(Math.sin(n * 12.9898 + i * 78.233) * 43758.5453) % 1, q = Math.abs(Math.sin(n * 39.35 + i * 11.13) * 24634.6345) % 1;
      const X = i % 2 ? 130 + h * 430 : 775 + h * 430, Y = i % 4 < 2 ? 242 + q * 26 : 196 + q * 20;
      g.globalAlpha = joy * (0.4 + 0.6 * q); g.fillStyle = '#fff'; g.beginPath(); g.arc(X, Y, 1.6 + 1.6 * q, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }
  function board() {                                   // 전광판: 점수와 회
    const G = K.G, font = '"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    g.save(); g.beginPath(); g.rect(582, 143, 179, 69); g.clip(); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 26px ' + font; g.fillStyle = '#ffe9a0'; g.fillText(`${G.score.kt} : ${G.score.opp}`, 671, 168);
    g.font = '800 15px ' + font; g.fillStyle = '#fff'; g.fillText('KT', 611, 168); g.fillText(K.OPP.short, 731, 168);
    g.fillStyle = '#8fd0ff'; g.fillText(`${G.inning}회 ${G.top ? '초' : '말'}`, 671, 196);
    g.restore();
  }
  // 화면이 볼 곳: 공을 따라가다가, 공이 멈추면 아직 뛰는 주자를 봄
  const cam = { x: 672, y: 400, z: 1, t: 0 };
  let tight = 0, dash = 0, dasher = null;               // dash: 몸을 날려 잡는 순간 그 수비수에게 다가가는 정도
  function look(b, t, vw, vh) {
    let f = null;
    if (b) {
      const L = b.segs[b.segs.length - 1], over = t > L.t0 + L.dur + (b.hr ? 500 : 350);
      if (over) for (const r of S.runners) if (r.to > r.from && t < r.t0 + r.per * (r.to - r.from) + 300) { const p = baseAt(r.from + (r.to - r.from) * cl((t - r.t0) / (r.per * (r.to - r.from)), 0, 1)), c = ground(p[0], p[1]); f = [c[0], c[1] - 50]; }
      if (!f && !(over && b.hr)) f = ballAt(b, t);
      if (tight > 0) { const c = ground(b.judge.x + SIDE[0] * 0.4, b.judge.z); f = [lp(f ? f[0] : c[0], c[0], tight), lp(f ? f[1] : c[1], c[1] - 34, tight)]; }
      if (dash > 0) { const v = dasher.dive, c = ground(dasher.to[0] + v.dir * 3, dasher.to[1]); f = [lp(f ? f[0] : c[0], c[0], dash), lp(f ? f[1] : c[1], c[1] - 24, dash)]; }
    }
    const gain = tight > 0 ? 1 : dash > 0 ? lp(cl(1.25 - vw / FW * 0.65, 0.6, 1), 1, dash) : cl(1.25 - vw / FW * 0.65, 0.6, 1), snap = t - cam.t > 400 || t < cam.t;       // 화면이 좁을수록 바짝 따라감
    if (snap) { cam.x = 672; cam.y = 440; }
    if (f || snap) {
      const e = snap && !f ? 1 : 1 - Math.exp(-cl(t - cam.t, 0, 60) / 170);
      if (f) { cam.x += (672 + (f[0] - 672) * gain - cam.x) * e; cam.y += (f[1] - cam.y) * e; }
    }
    cam.t = t; cam.x = cl(cam.x, vw / 2, FW - vw / 2); cam.y = cl(cam.y, vh / 2, FH - vh / 2);
  }
  // 공을 받을 수비수 발밑의 주황색 고리와 이름표
  const POSN = { P: '투수', C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수' };
  function catcherNow(b, t) {
    if (!b || t < b.segs[0].t0) return null;
    return plan.get.find(q => q && t < q.te + 260) || null;
  }
  function ring(p, t) {
    const c = ground(p.x, p.z), q = sizeAt(c[2]), r = 112 * q * (1 + 0.1 * Math.sin(t / 85));
    g.save(); g.translate(c[0], c[1]); g.scale(1, 0.42);
    g.fillStyle = 'rgba(255,140,20,.3)'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.lineWidth = 26 * q; g.strokeStyle = 'rgba(80,28,0,.6)'; g.stroke(); g.lineWidth = 17 * q; g.strokeStyle = '#ff9a1f'; g.stroke();
    g.restore();
  }
  const FONT = '"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  function nameTag(x, z, text, col) {
    const c = ground(x, z), s = 1 / cam.z, y = c[1] + 62 * sizeAt(c[2]) + 13 * s;
    g.font = `800 ${14 * s}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(text).width + 14 * s; g.fillStyle = col; g.beginPath(); g.roundRect(c[0] - w / 2, y - 11 * s, w, 22 * s, 6 * s); g.fill();
    g.lineWidth = 1.5 * s; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke(); g.fillStyle = '#fff'; g.fillText(text, c[0], y + s);
  }
  // 아웃·세이프 글자: 그 베이스(공을 잡은 자리) 바로 옆에 (화면 좌표)
  function verdict(b, t) {
    const v = b && b.tag; if (!v) return;
    const d = t - v.t; if (d < 0 || d > 1500) return;
    const c = ground(v.x, v.z), W = K.W, H = K.H, n = Math.max(38, Math.min(76, W * 0.075)), k = d < 170 ? 2.1 - 1.1 * back(d / 170) : 1;
    g.save(); g.font = `italic 900 ${n}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const w = g.measureText(v.text).width, X = cl(W / 2 + (c[0] - cam.x) * cam.z + 46 * cam.z, 14, W - w - 18), Y = cl(H / 2 + (c[1] - cam.y) * cam.z + n * 0.75, H * 0.3, H * 0.7);
    g.globalAlpha = 1 - cl((d - 1250) / 250, 0, 1); const half = Math.min(W / 2, w * k / 2 + n * 0.25 * k); g.translate(cl(X + w / 2, half, W - half), Y); g.scale(k, k); g.rotate(-0.05); g.translate(-w / 2, 0);
    const q = g.createLinearGradient(0, -n / 2, 0, n / 2), good = v.good; q.addColorStop(0, good ? '#fff7a8' : '#fff'); q.addColorStop(1, good ? '#ff9a1f' : '#5fc4ff');
    g.lineWidth = n * 0.3; g.strokeStyle = '#fff'; g.strokeText(v.text, 0, 0); g.lineWidth = n * 0.2; g.strokeStyle = good ? '#8a2a00' : '#0b2f7a'; g.strokeText(v.text, 0, 0); g.fillStyle = q; g.fillText(v.text, 0, 0); g.restore();
  }
  function drawField(t) {
    const W = K.W, H = K.H, b = S.ball && S.ball.mode === 'field' ? S.ball : null, [im, di, ri] = fieldArt();
    readPlay(b);
    // 아웃·세이프가 갈리는 순간에는 그 베이스를 크게 보여 줌
    const J = b && b.judge; tight = J ? ease(cl((t - J.at + 620) / 380, 0, 1)) * (1 - ease(cl((t - J.at - 900) / 400, 0, 1))) : 0;
    dasher = b ? S.fielders.find(f => f.dive) : null; dash = dasher ? ease(cl((t - dasher.dive.t + 620) / 420, 0, 1)) * (1 - ease(cl((t - dasher.dive.t - (dasher.dive.low ? 230 : 1050)) / 380, 0, 1))) : 0;
    let z = Math.max(W / FW, H / FH) * (1 + 0.6 * tight * cl(W / FW * 1.3, 0.35, 1) + (!dasher || dasher.dive.low ? 0.85 : dasher.to[1] > 50 ? 2.2 : 1.5) * dash), m = 0;
    if (S.shakeUntil && t < S.shakeUntil) { m = (S.shakeUntil - t) / 900 * 16; z *= 1 + m / 300; }
    cam.z = z; look(b, t, W / z, H / z);
    g.save(); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-cam.x + (Math.random() - 0.5) * m * 0.5, -cam.y + (Math.random() - 0.5) * m * 0.5);
    g.drawImage(im, 0, 0, FW, FH); board();
    const all = [...fielders(di, t), ...runners(ri, t)].sort((p, q) => q.z - (q.near || 0) - p.z + (p.near || 0));
    all.forEach(p => shade(p.x + (p.o.mid || 0), p.z, p.wide + Math.abs(p.o.mid || 0) * 26, 0.42 * (p.o.a == null ? 1 : p.o.a)));
    const Q = catcherNow(b, t), qp = Q && all.find(p => p.who === Q.who); if (qp && qp.o.dive == null) ring(qp, t);
    if (b) b.segs.forEach((sg, i) => { if (!b.hr && !plan.get[i] || sg.bounce) { const c = ground(sg.to[0], sg.to[2]); puff(c[0], c[1], (t - sg.t0 - sg.dur) / 420, 9); } });       // 공이 떨어진 자리
    if (dasher) diveBack(t);
    all.forEach(p => { if (p.o.dive != null) diveGhost(p, t); if (p.o.dive > 0) { const c = ground(p.x, p.z), q = sizeAt(c[2]), m = p.who.dive.dir; for (let j = 0; j < 4; j++) puff(c[0] + m * (30 + j * 62) * q, c[1] + 4 * q, (p.o.dive - j * 45) / 460, 26 * q); } });       // 몸이 땅에 닿은 자리의 흙먼지
    all.forEach(p => {
      if (p.k === 'slide' && p.o.dust) { const c = ground(p.x, p.z), q = sizeAt(c[2]), d = p.o.flip ? 1 : -1; for (let j = 0; j < 3; j++) { const u = (t / 260 + j / 3) % 1; fx('dust', c[0] + d * (70 + u * 70) * q, c[1] - (14 + 26 * u) * q, (34 + 40 * u) * q, 0.85 * (1 - u)); } }
      else if (p.o.run) { const c = ground(p.x, p.z), q = sizeAt(c[2]), d = p.o.flip ? 1 : -1; for (let j = 0; j < 3; j++) { const u = (t / 330 + j / 3) % 1; g.fillStyle = `rgba(236,214,180,${0.5 * (1 - u)})`; g.beginPath(); g.arc(c[0] + d * (48 + u * 60) * q, c[1] - u * 16 * q, (7 + u * 13) * q, 0, 7); g.fill(); } }
      if (p.r3 && kid()) { try { return runner3(p); } catch (e) { K.kid.fail(e); } }
      man(p.im, p.k, p.x, p.z, p.o);
    });
    const big = b && b.hr && b.kt, row = () => frontRow(im, t, cam.x - W / z / 2 - 10, cam.x + W / z / 2 + 10);
    if (big) {                                          // KT 홈런: 공만 환하게 보이도록 주변을 살짝 어둡게
      row(); const s0 = b.segs[0], v = cl((t - s0.t0) / 260, 0, 1) * (1 - cl((t - s0.t0 - s0.dur + 260) / 260, 0, 1));
      if (v > 0) { const p = ballAt(b, t), q = g.createRadialGradient(p[0], p[1], 40, p[0], p[1], 520); q.addColorStop(0, 'rgba(6,8,40,0)'); q.addColorStop(1, `rgba(6,8,40,${(b.super ? 0.44 : 0.34) * v})`); g.fillStyle = q; g.fillRect(-60, -60, FW + 120, FH + 120); }
    }
    if (qp && POSN[Q.who.key]) nameTag(qp.x + (qp.o.mid || 0), qp.z, POSN[Q.who.key], 'rgba(190,84,0,.92)');
    if (b) fieldBalls(b, t);
    if (dasher) diveFront(t);
    if (!big) row();
    g.restore();
    verdict(b, t);
    if (b && b.hr && !b.boom && t > b.segs[0].t0 + b.segs[0].dur * 0.95) {           // 담장을 넘어감: 불꽃과 함성
      b.boom = true; K.fireworks(b.super ? 10 : 5); S.cheerUntil = t + (b.super ? 5000 : 3000);
      if (b.super) { S.shakeUntil = t + 900; K.crowd(3.5, 0.35); K.fanfare(); }
    }
  }
  // 다이빙 캐치의 특수 효과. 뒤(back): 주변이 살짝 어두워지고 옅은 빛줄기와 땅의 고리, 날아가는 몸의 잔상. 앞(front): 글러브 바깥에 튀는 작은 별
  function diveBack(t) {
    const f = dasher, v = f.dive, d = t - v.t; if (dash <= 0.02) return;
    const e = ground(f.to[0] + v.dir * 5, f.to[1]), q = sizeAt(e[2]), P = d > -10 ? divePt(f, t) : [e[0], e[1] - 40 * q], X = P[0], Y = P[1], R = 330 * q, big = v.low ? 0.6 : 1;
    const G = g.createRadialGradient(X, Y, R * 0.9, X, Y, R * 4.2); G.addColorStop(0, 'rgba(6,8,40,0)'); G.addColorStop(1, `rgba(6,8,40,${0.36 * dash * big})`); g.fillStyle = G; g.fillRect(-60, -60, FW + 120, FH + 120);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 18; i++) {                      // 수비수에게 모여드는 빛줄기
      const r = Math.abs(Math.sin(i * 57.3) * 913.7) % 1, a = i / 18 * Math.PI * 2 + r * 0.2, k = (t / 420 + r) % 1, r0 = R * (1.5 + 2.2 * (1 - k)), w = 0.012 + 0.018 * r;
      g.fillStyle = `rgba(255,${200 + 50 * r | 0},120,${0.2 * dash * big * Math.sin(k * Math.PI)})`; g.beginPath(); g.moveTo(X + Math.cos(a) * r0, Y + Math.sin(a) * r0); g.lineTo(X + Math.cos(a - w) * (r0 + R * 1.6), Y + Math.sin(a - w) * (r0 + R * 1.6)); g.lineTo(X + Math.cos(a + w) * (r0 + R * 1.6), Y + Math.sin(a + w) * (r0 + R * 1.6)); g.fill();
    }
    g.restore();
    if (d > 0 && d < 360) { const u = d / 360; g.strokeStyle = `rgba(255,226,120,${0.45 * (1 - u) * big})`; g.lineWidth = 14 * q * (1 - u) + 1; g.beginPath(); g.ellipse(X - v.dir * 110 * q, Y + 40 * q, R * (0.7 + 0.8 * u), R * (0.22 + 0.25 * u), 0, 0, 7); g.stroke(); }      // 땅에 퍼지는 옅은 고리 (선수 뒤에 그림)
  }
  function diveFront(t) {                               // 선수를 가리지 않게: 글러브 바깥쪽에만 작고 짧게
    const f = dasher, v = f.dive, d = t - v.t; if (d < 0 || d > 700) return;
    const P = divePt(f, t), q = sizeAt(ground(f.to[0], f.to[1])[2]), N = v.low ? 4 : 6, u = d / 700;
    if (d < 200) { const w = d / 200; fx('hit', P[0] + v.dir * 34 * q, P[1] - 6 * q, 46 * q * back(w * 1.8), 0.85 * (1 - w * w), 0.2); }
    for (let i = 0; i < N; i++) {                       // 글러브 쪽 바깥으로 튀는 작은 별
      const r = Math.abs(Math.sin(i * 33.1) * 517.3) % 1, a = -0.15 - 1.15 * i / (N - 1), s = 1 - Math.pow(1 - u, 2), L = (90 + 90 * r) * q;
      g.globalAlpha = 0.9 * (1 - u * u); star(P[0] + v.dir * (40 * q + Math.cos(a) * L * s), P[1] + Math.sin(a) * L * s, 5, 5 * q, (11 + 6 * r) * q, t / 200 + i, i % 2 ? '#ffd23f' : '#fff', '#8a4a00', 2 * q); g.globalAlpha = 1;
    }
  }
  // 날아가는 몸의 잔상
  function diveGhost(p, t) {
    const f = p.who, d = t - f.dive.t; if (d < -300 || d > 160) return; const im = p.im;
    for (let j = 3; j > 0; j--) { const s = t - j * 38, D = diving(f, s); if (!D) continue; const u = cl((s - f.t0) / Math.max(1, f.t1 - f.t0), 0, 1); man(im, 'up', lp(f.from[0], f.to[0], u) + D.slide, lp(f.from[1], f.to[1], u), { flip: f.dive.dir < 0, rot: D.rot, up: D.up, face: p.o.face, a: 0.3 - j * 0.07 }); }
  }
  function fieldBalls(b, t) {
    if (t < b.segs[0].t0) return;                       // 아직 치거나 던지기 전
    const L = b.segs[b.segs.length - 1], te = L.t0 + L.dur, p = ballAt(b, t);
    if (b.hr && t > te) {                               // 떨어진 자리에서 반짝
      const u = (t - te) / 700; if (u >= 1) return;
      g.strokeStyle = b.super ? '#fff6b0' : '#ffd23f'; g.lineWidth = 3.5 * (1 - u); g.lineCap = 'round';
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? 0.6 : 1; g.beginPath(); g.moveTo(p[0] + Math.cos(a) * 26 * u * q, p[1] + Math.sin(a) * 26 * u * q); g.lineTo(p[0] + Math.cos(a) * (12 + 38 * u) * q, p[1] + Math.sin(a) * (12 + 38 * u) * q); g.stroke(); }
      return;
    }
    if (p[5] > 0.4) { g.fillStyle = `rgba(20,40,10,${cl(0.4 - p[5] * 0.006, 0.15, 0.4)})`; g.beginPath(); g.ellipse(p[3], p[4], p[2] * 0.9, p[2] * 0.36, 0, 0, 7); g.fill(); }
    if (b.hr && b.kt) comet(j => { const s = t - j * 30; return s < b.segs[0].t0 || t > te + 150 ? null : ballAt(b, s); }, b.super ? 20 : 15, b.super ? 2 : 1, t, 0.5);
    const N = b.hr && b.kt ? 0 : b.super ? 16 : 7;
    for (let i = N; i > 0; i--) {
      const s = t - i * (b.super ? 26 : 34); if (s < b.segs[0].t0 || t > te + 150) continue;
      const q = ballAt(b, s), k = 1 - i / (N + 1);
      if (b.super) { g.globalAlpha = 0.55 * k; g.fillStyle = ['#ff7a00', '#ffb000', '#ffe066'][i % 3]; g.beginPath(); g.arc(q[0] + Math.sin(i * 5 + t / 40) * 3, q[1] + Math.cos(i * 3 + t / 50) * 3, q[2] * (0.7 + 1.1 * k), 0, 7); g.fill(); }
      else { g.globalAlpha = 0.42 * k; g.fillStyle = '#fff'; g.beginPath(); g.arc(q[0], q[1], q[2] * (0.35 + 0.5 * k), 0, 7); g.fill(); }
    }
    g.globalAlpha = 1;
    g.drawImage(I.ball, p[0] - p[2], p[1] - p[2], p[2] * 2, p[2] * 2);
  }

  // ===== 타자 등장 화면 =====
  const introArt = () => sheet('intro/' + batKey());
  // 타자가 설 자리: 응원가 창, 이름표, 버튼에 가리지 않는 곳 [발 x, 발 y, 키]
  const spot = { key: '', v: null };
  function introSpot(W, H) {
    const el = K.$('intro'), key = [W, H, el.offsetLeft, el.offsetTop, el.offsetWidth, tvOn()].join();
    if (spot.key === key) return spot.v;
    if (!el.offsetWidth) { const G = K.$('game').classList; if (!G.contains('introView')) { G.add('introView'); const v = el.offsetWidth ? introSpot(W, H) : null; G.remove('introView'); if (v) { spot.key = key; return spot.v = v; } } }      // 이름표가 아직 안 보일 때도 이름표 자리를 미리 잼
    const tv = tvOn(), pl = el.offsetWidth ? [el.offsetLeft, el.offsetTop, el.offsetLeft + el.offsetWidth] : [0, H - 120, W * 0.4];
    let x, y, h;
    if (H < 561 && W > H) {                             // 휴대폰 가로: 창이 켜지면 창 오른쪽, 아니면 왼쪽 빈 곳
      if (tv) { x = 276 + (W - 130 - 276) * 0.5; y = pl[1] - 6; h = y - 88; } else { x = Math.min(276, pl[0]) * 0.54; y = H - 14; h = y - 100; }
    } else if (W < 700 || H > W) {                      // 세로: 창과 이름표 사이
      y = pl[1] - 12; h = Math.min(y - (tv ? 316 : 190), W * 1.25); x = W / 2;
    } else {                                            // PC, 아이패드 가로: 이름표와 오른쪽 창 사이
      y = H * 0.955; h = Math.min(H * 0.74, y - 134); x = Math.max((pl[2] + W - 276) / 2, W * 0.46);
    }
    spot.key = key; return spot.v = [x, y, h];
  }
  // 3D 선수가 뒤쪽 덕아웃 계단에서 걸어 나와 연습 스윙을 하고 앞에 섬. DUG = 그림(1344 x 756) 속 계단 가운데, 계단 위와 아래의 높이, 그 자리의 키
  const DUG = { w: 1344, h: 756, x: 672, top: 486, foot: 539, tall: 172 }, PLAN0 = { step: 900, mid: 2300, go: 3550, end: 5000, sw: [] };
  const walk3 = () => kid() && !!sheet('dugout');
  // 덕아웃 난간 뒤에 선 같은 팀 선수들 (난간과 담은 그림에서 떼어 다시 덮음). 타자가 휘두르면 두 팔을 들고 응원
  const BENCHX = [528, 818, 424, 926, 312, 1038, 200, 1150], RAIL = [[102, 408, 468, 20], [102, 472, 468, 70], [776, 408, 460, 20], [776, 472, 468, 70], ...[107, 252, 401, 551, 776, 927, 1077, 1219].map(x => [x, 408, 17, 84])];
  let front = null;
  function drawBench(t, opp, fun) {
    const L = opp ? K.OPP_LINE : K.KT_LINE, me = K.curBat(), P = L.filter(p => p.order !== me.order).slice(0, BENCHX.length), u = 37, [bw, bh, bb] = K.kid.BU;
    P.forEach((p, i) => {
      const f = faceOf(p), hot = fun > 0 && Math.sin(t / 210 + i * 1.9) > -0.35, a = K.kid.bench(t, f, opp, 0), b = K.kid.bench(t, f, opp, 1), c = hot && b || a; if (!c) return;
      const y = 485 - (hot ? 7 * Math.abs(Math.sin(t / 150 + i)) : 1.6 * Math.sin(t / 520 + i * 2)); g.save(); g.globalAlpha *= cl((t - (a || b).t0) / 300, 0, 1); g.drawImage(c, BENCHX[i] - bw * u / 2, y - (bh - bb) * u, bw * u, bh * u); g.restore();
    });
    if (!front) { const D = sheet('dugout'); front = document.createElement('canvas'); front.width = DUG.w; front.height = 140; const x = front.getContext('2d'); for (const [rx, ry, rw, rh] of RAIL) x.drawImage(D, rx, ry, rw, rh, rx, ry - 405, rw, rh); }
    g.drawImage(front, 0, 405);
  }
  // 눕힌 휴대폰: 해설 글을 타자 오른쪽 아래 잔디 위로 옮길 자리 (왼쪽 끝, 바닥에서 띄운 높이)
  let sayKey = '';
  function sayAt(W, H, left, low) { const k = [W, H, Math.round(left), Math.round(low)].join(); if (sayKey === k) return; sayKey = k; const s = K.$('game').style; s.setProperty('--sayX', Math.round(left) + 'px'); s.setProperty('--sayB', Math.round(H - low) + 'px'); }
  const walkWide = () => S.view === 'intro' && !!S.intro && !!S.intro.d3 && K.H < 561 && K.W > K.H;
  function drawWalk(t) {
    const W = K.W, H = K.H, N = S.intro, P = N.plan || PLAN0, e = N.plan ? Math.max(0, t - N.t0) : 0, opp = !K.G.top, [X, Y, HT] = introSpot(W, H), wide = H < 561 && W > H, ez = k => k * k * (3 - 2 * k);
    const warm = N.plan ? (N.warm ? 1 - ez(cl(e / 420, 0, 1)) : 0) : N.wait ? ez(cl((t - N.wait) / 450, 0, 1)) : 0;                    // 회가 바뀔 때 계단 위에서 몸풀기
    const z1 = Math.max(W / DUG.w, H / DUG.h) * (wide ? 1.28 : 1), tx1 = cl((wide ? X : W < 700 || H > W ? W / 2 : W * 0.54) - DUG.x * z1, W - DUG.w * z1, 0), ty1 = H - DUG.h * z1, x1 = (X - tx1) / z1, y1 = (Y - ty1) / z1, h1 = HT / z1, soft = k => lp(k, k * k * (3 - 2 * k), 0.6);
    if (wide) sayAt(W, H, (DUG.x + DUG.tall * 0.54) * z1 + tx1, Math.min(590 * z1 + ty1, H - 106));
    const h0 = Math.min(DUG.tall, h1 * 0.62), a = (h1 - h0) / Math.max(24, y1 - DUG.foot), hz = DUG.foot - h0 / a;                       // 가까울수록 커지는 정도
    const q0 = cl(e / P.step, 0, 1), q1 = cl((e - P.step) / (P.mid - P.step), 0, 1), q2 = cl((e - P.go) / (P.end - P.go), 0, 1), s = 0.5 * soft(q1) + 0.5 * soft(q2);
    const y = hz + 1 / lp(a / h0, a / h1, s), h = a * (y - hz), x = lp(DUG.x, x1, (h - h0) / Math.max(1, h1 - h0)), n = q0 * 3, st = n >= 3 ? 3 : Math.floor(n) + cl((n % 1) * 1.6, 0, 1), up = (DUG.foot - DUG.top) * (1 - st / 3);
    const on = (A, B) => cl(Math.min((e - A) / 160, (B - e) / 160), 0, 1), walk = N.plan ? Math.max(e < P.mid ? cl(Math.min((e + 40) / 160, (P.mid - e) / 160), 0, 1) : 0, on(P.go, P.end)) : 0, step = (Math.min(e, P.mid) + cl(e - P.go, 0, P.end - P.go)) / (opp ? 270 : 300);
    const z = z1 * lp(1.1, 1, soft(cl((e - 200) / (P.end - 200), 0, 1))), cx = x, cy = y - up - h * 0.5, tx = cl(cx * z1 + tx1 - cx * z, W - DUG.w * z, 0), ty = cl(cy * z1 + ty1 - cy * z, H - DUG.h * z, 0);      // 처음에는 덕아웃을 가까이 비추다가 물러남
    let sw = -1; for (const b of P.sw) if (e >= b && e < b + 1250) sw = e - b;
    g.save(); g.translate(tx, ty); g.scale(z, z); const D = sheet('dugout');
    g.save(); if (opp) { g.translate(DUG.w, 0); g.scale(-1, 1); } g.drawImage(D, 0, 0, DUG.w, DUG.h); drawBench(t, opp, sw > 480 || (N.plan && e < P.step) || (N.wait && !N.plan) ? 1 : 0); g.restore();
    const l = e - P.end, al = cl(l / 400, 0, 1) * (0.5 + 0.08 * Math.sin(t / 300));
    if (al > 0) { const q = g.createRadialGradient(x, y - h * 0.55, h * 0.1, x, y - h * 0.55, h * 0.8); q.addColorStop(0, `rgba(255,244,190,${al})`); q.addColorStop(1, 'rgba(255,244,190,0)'); g.fillStyle = q; g.fillRect(x - h, y - h * 1.4, h * 2, h * 1.7); }
    K.kid.walkup(t, { opp, face: faceOf(K.curBat()), x, y, h, hz, up, walk, step, sw, warm, turn: lp(0, 8, s) });
    if (l > 20 && l < 440) {                            // 헬멧이 반짝
      const v = (l - 20) / 420, r = h * 0.1 * Math.sin(v * Math.PI); g.save(); g.translate(x - h * 0.13, y - h * 0.86); g.rotate(v * 1.2); g.fillStyle = '#fff'; g.beginPath();
      for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4, d = i % 2 ? r * 0.16 : r; g.lineTo(Math.cos(q) * d, Math.sin(q) * d); } g.fill(); g.restore();
    }
    g.restore();
  }
  function drawIntro(t) {
    if (S.intro.d3 == null || !introArt()) S.intro.d3 = walk3();
    if (S.intro.d3 && kid()) { const M = g.getTransform(), A = g.globalAlpha; try { return drawWalk(t); } catch (e) { K.kid.fail(e); g.setTransform(M); g.globalAlpha = A; S.intro.d3 = false; if (!introArt()) return; } }
    const W = K.W, H = K.H, im = introArt(), N = S.intro, e = Math.max(0, t - N.t0), u = cl(e / N.walk, 0, 1), s = u * (2 - u) * 0.35 + u * 0.65;
    const [X, Y, HT] = introSpot(W, H), z = Math.max(W / BW, H / BH) * (W > H ? 1.14 : 1), room = BW * z - W;
    g.save(); g.translate(-room * lp(0.3, 0.56, s), H - BH * z); g.scale(z, z); put('bg'); crowd(null, t); g.restore();       // 배경도 같이 흘러감
    const k = HT / 600 * lp(0.74, 1, s), x = lp(-HT * 0.24, X, s), y = lp(Y - H * 0.07, Y, s), a = e - N.walk;
    let key = 'stand', up = 0, rot = 0, sy = 1;
    if (u < 1) {                                        // 방망이를 메고 성큼성큼
      const p = e / 290; key = Math.floor(p) % 2 ? 'walk2' : 'walk1'; up = Math.sin((p % 1) * Math.PI) * 12; rot = Math.sin(p * Math.PI / 2) * 0.014;
    } else { sy = a < 320 ? 1 - 0.05 * Math.sin(a / 320 * Math.PI) : 1 + 0.009 * Math.sin((a - 320) / 280); up = 0; }       // 멈춰 서서 씩 웃기
    if (u >= 1) {
      const q = g.createRadialGradient(x, y - HT * 0.55, HT * 0.1, x, y - HT * 0.55, HT * 0.75), al = cl(a / 400, 0, 1) * (0.5 + 0.08 * Math.sin(t / 300));
      q.addColorStop(0, `rgba(255,244,190,${al})`); q.addColorStop(1, 'rgba(255,244,190,0)'); g.fillStyle = q; g.fillRect(x - HT, y - HT * 1.4, HT * 2, HT * 1.6);
    }
    g.fillStyle = 'rgba(50,25,10,.38)'; g.beginPath(); g.ellipse(x, y - 4 * k, 158 * k, 26 * k, 0, 0, 7); g.fill();
    const p = IP[key]; g.save(); g.translate(x, y - up * k); g.rotate(rot); g.scale(k, k * sy); g.drawImage(im, p[0], 0, p[1], p[2], -p[3], -p[2], p[1], p[2]);
    const F = faceOf(K.curBat()), f = IF[key]; if (F === 5) { const s = sheet('intro/skin'); if (s) g.drawImage(s, p[0], 0, p[1], p[2], -p[3], -p[2], p[1], p[2]); }
    face(0, F, f[0], f[1] - p[0] - p[3], f[2] - p[2], 0); g.restore();
    if (a > 60 && a < 760) {                            // 헬멧이 반짝
      const v = (a - 60) / 700, r = 62 * k * Math.sin(v * Math.PI), cx = x + (112 - IP.stand[3]) * k, cy = y - 540 * k * sy;
      g.save(); g.translate(cx, cy); g.rotate(v * 1.2); g.fillStyle = '#fff'; g.beginPath();
      for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4, d = i % 2 ? r * 0.16 : r; g.lineTo(Math.cos(q) * d, Math.sin(q) * d); } g.fill(); g.restore();
    }
  }

  // ---------- 화면 고르기 ----------
  // 그림이 다 온 화면만 2D로. 부를 때마다 다음 화면에 쓸 그림도 미리 불러 둠
  const tvOn = () => K.G.top ? !!K.cheer.on : document.body.classList.contains('tvOn');       // 응원 창 자리를 비워 둘지
  function usable(view) {
    if (view === 'menu' || view === 'result' || view === 'final' || view === 'pitch') { const s = SCENE[view]; return !left && !!s && s.ok(); }
    if (!K.G || !K.OPP) return false;
    const p = pitcherArt(), f = fieldArt(), n = introArt(); sheet('intro/k'); sheet('intro/' + oppIdx()); if (SCENE.pitch) SCENE.pitch.ok();
    if (left) return false;
    return view === 'bat' ? !!p : view === 'field' ? !!f : view === 'intro' ? !!S.intro && (!!n || walk3()) : false;
  }
  ['dugout', 'field', 'field/k', 'intro/k', 'face_c', 'face_h', 'fx', 'field/skin', 'intro/skin'].forEach(sheet);      // 어느 팀과 하든 쓰는 그림은 미리
  const SCENE = { bat: draw, field: drawField, intro: drawIntro };
  K.ballIm = () => I.ball;
  K.a2 = { V, cl, lp, ease, back, sheet, oppIdx, faceOf, face, fx, flame, glow, star, comet, drawBall, cloud, SCENE };
  K.art2d = { draw: (t, view) => SCENE[view || S.view](t), get ready() { return left === 0; }, usable, walk3, walkWide, SA, target, ZN, preload: pitcherArt };
})();
