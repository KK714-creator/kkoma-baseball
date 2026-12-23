// ===== 2D 타석 화면 (KT가 칠 때) =====
// 그림은 모두 1671x941 크기의 한 장면 좌표를 써요. 그림이 없거나 번트일 때는 3D 화면이 대신 나와요.
(function () {
  'use strict';
  const K = window.__K, { S, ctx: g } = K;
  const BW = 1671, BH = 941, V = '?v=1223b';
  const cl = (v, a, b) => Math.max(a, Math.min(b, v)), lp = (a, b, k) => a + (b - a) * k;
  // 그림 파일과 놓을 자리 [x, y, 폭, 높이]
  const ART = {
    bg: ['bg', 0, 0, BW, BH], stand: ['bat_stand', 92, 23, 446, 909], stride: ['bat_stride', 85, 23, 485, 908],
    hit: ['bat_hit', 84, 19, 855, 911], finish: ['bat_finish', -79, 29, 679, 900],
    ball: ['ball', 0, 0, 94, 94]
  };
  const ZN = { x: 945, y: 530, w: 118, h: 138 };       // 스트라이크 존: 가운데와 반쪽 크기
  const HITP = [1000, 540], REL = [896, 312];          // 방망이에 맞는 곳, 투수가 공을 놓는 곳
  const CONTACT = 125, FREEZE = 110;                   // 누른 뒤 맞기까지, 맞은 순간 멈춤 (1/1000초)
  const FOOT = [365, 900];                             // 타자 발 가운데
  const I = {};
  let left = Object.keys(ART).length, sc = 1, ox = 0, oy = 0, parts = [], lastT = 0, sparkFor = null;
  Object.keys(ART).forEach(k => {
    const im = new Image();
    im.onload = () => { I[k] = im; left--; };
    im.src = 'art/' + ART[k][0] + '.webp' + V;
  });

  // ---------- 투수 (상대 팀마다 색이 다른 그림 세 장) ----------
  // 세 장은 같은 크기·같은 자리로 잘라서 발 위치가 이어져요. 발 가운데 = 그림의 (136, 434)
  const PK = ['set', 'lift', 'throw'], PIT = {}, PS = 0.47, MOUND = [945, 476];
  function pitcherArt() {
    const i = Math.max(0, TEAMS.findIndex(x => K.OPP && x.name === K.OPP.name));
    if (!PIT[i]) {
      const p = PIT[i] = { n: 0 };
      PK.forEach(k => { const im = new Image(); im.onload = () => { p[k] = im; p.n++; }; im.src = `art/pitcher/${i}_${k}.webp${V}`; });
    }
    return PIT[i].n === PK.length ? PIT[i] : null;
  }
  function pitcher(t) {
    const p = pitcherArt(); if (!p) return;
    const e = S.pitcherPose === 'pitch' ? t - S.pitcherT0 : -1, one = (k, al, dx, dy, rot, z) => {
      if (al <= 0) return;
      g.save(); g.globalAlpha = al; g.translate(MOUND[0] + (dx || 0), MOUND[1] + (dy || 0)); g.rotate(rot || 0); g.scale(PS * (z || 1), PS * (z || 1));
      g.drawImage(p[k], -136, -434); g.restore();
    };
    const mix = (a, b, u, A, B) => { one(a, Math.min(1, 2 - 2 * u), ...(A || [])); one(b, Math.min(1, 2 * u), ...(B || [])); };
    if (e < 0) return one('set', 1, 0, Math.sin(t / 330) * 0.8);
    if (e < 170) return one('set', 1, 0, 3 * e / 170);                                     // 살짝 앉았다가
    if (e < 250) return mix('set', 'lift', (e - 170) / 80);                                // 다리를 들고
    if (e < 660) return one('lift', 1, -5 * Math.sin((e - 250) / 410 * Math.PI / 2), 0, -0.05 * (e - 250) / 410);   // 뒤로 힘을 모은 뒤
    if (e < 740) { const u = (e - 660) / 80; return mix('lift', 'throw', u, [-5 + 12 * u, 0, -0.05 + 0.1 * u], [0, 4 * u, -0.06 * (1 - u), 1 + 0.06 * u]); }   // 던져요
    if (e < 1500) return one('throw', 1, 0, 4, 0.03 * cl((e - 740) / 200, 0, 1), 1.06);
    if (e < 1680) return mix('throw', 'set', (e - 1500) / 180, [0, 4, 0.03, 1.06]);
    one('set', 1, 0, Math.sin(t / 330) * 0.8);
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
    const to = target(b), e = Math.pow(Math.max(0, k), 1.9);
    return [lp(REL[0], to[0], e), lp(REL[1], to[1], e) - Math.sin(cl(k, 0, 1) * Math.PI) * 26, lp(6, 43, e)];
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
  function pitched(b, t) {
    const k = (t - b.t0) / b.dur;
    if (b.pending && S.batterPose === 'swing') {        // 맞을 공: 방망이가 오는 자리로 모여요
      const u = cl((t - S.swingT0) / CONTACT, 0, 1), k0 = cl((S.swingT0 - b.t0) / b.dur, 0, 1);
      const at = v => { const q = flight(b, lp(k0, 1, v)); return [lp(q[0], HITP[0], v), lp(q[1], HITP[1], v), q[2]]; };
      return drawBall(at(u), i => u - i * 0.1 > 0 ? at(u - i * 0.1) : null);
    }
    if (k < 0 || k > 1.25) return;                      // 지나간 공은 포수가 받은 것
    const p = flight(b, k); p[3] = cl((1.25 - k) / 0.15, 0, 1);
    drawBall(p, i => k - i * 0.028 > 0 && k < 1.1 ? flight(b, k - i * 0.028) : null);
  }
  function launched(b, t) {
    const e = Math.max(0, t - b.t0 - FREEZE);
    const f = b.mode === 'foulpop'
      ? k => [HITP[0] + b.dir * 760 * k, HITP[1] - 1150 * k + 260 * k * k, lp(43, 70, k)]
      : b.up < 0
        ? k => [lp(HITP[0], 915 + b.spray * 560, k), k < 0.3 ? lp(HITP[1], 690, k / 0.3) : lp(690, 500, (k - 0.3) / 0.7) - Math.abs(Math.sin((k - 0.3) * 9)) * 34 * (1 - k), lp(43, 7, Math.sqrt(k))]
        : k => [lp(HITP[0], 930 + b.spray * 620, k), HITP[1] - 640 * Math.sin(k * 1.6), lp(43, 6, Math.sqrt(k))];
    const k = e / (b.mode === 'foulpop' ? 520 : 480);
    if (k >= 1) return;                                 // 멀리 날아가 보이지 않음
    drawBall(f(k), i => k - i * 0.035 > 0 ? f(k - i * 0.035) : null, b.mode === 'launch' && S.superHR && t - S.superHR < 900);
  }
  function zone(b, t) {
    const ready = b && b.mode === 'pitch' && !b.done;
    g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(ZN.x - ZN.w, ZN.y - ZN.h, ZN.w * 2, ZN.h * 2);
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.strokeRect(ZN.x - ZN.w, ZN.y - ZN.h, ZN.w * 2, ZN.h * 2);
    if (!ready || b.swung) return;
    const c = target(b), ideal = b.dur - CONTACT, k = cl((ideal - (t - b.t0)) / ideal, 0, 1);     // 원이 공 크기로 줄어들 때가 칠 때
    g.strokeStyle = k < 0.15 ? 'rgba(255,80,80,.95)' : 'rgba(255,215,0,.95)'; g.lineWidth = 7;
    g.beginPath(); g.arc(c[0], c[1], 46 + k * 130, 0, 7); g.stroke();
    if ((K.DIFFS[K.diff()] || {}).marker) { g.fillStyle = 'rgba(255,215,0,.35)'; g.beginPath(); g.arc(c[0], c[1], 46, 0, 7); g.fill(); }
  }

  // ---------- 타자 ----------
  function smear(a0, a1, al) {
    g.save(); g.translate(525, 430); g.scale(1, 0.42);
    const q = g.createRadialGradient(0, 0, 230, 0, 0, 520);
    q.addColorStop(0, 'rgba(255,248,225,0)'); q.addColorStop(0.85, `rgba(255,248,225,${al * 0.75})`); q.addColorStop(1, `rgba(255,255,255,${al * 0.2})`);
    g.strokeStyle = q; g.globalAlpha = 0.34; g.lineWidth = 290;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(0, 0, 375, a0 + (a1 - a0) * i / 6, a1); g.stroke(); }
    g.restore();
  }
  function pose(k, al, dx, rot, sy) {
    g.save(); g.globalAlpha = al == null ? 1 : al;
    g.translate(FOOT[0] + (dx || 0), FOOT[1]); if (rot) g.rotate(rot); if (sy) g.scale(1, sy);
    g.translate(-FOOT[0], -FOOT[1]); put(k); g.restore();
  }
  function batter(b, t) {
    if (S.batterPose !== 'swing') {
      let lift = 0;                                     // 0 = 서서 기다리기, 1 = 발 내딛기
      if (b && b.mode === 'pitch') { lift = cl((t - b.t0 - b.dur * 0.5) / 160, 0, 1); if (b.done) lift = Math.min(lift, cl(1 - (t - b.t0 - b.dur - 350) / 220, 0, 1)); }
      if (lift >= 1) return pose('stride');
      pose('stand', Math.min(1, 2 - 2 * lift), 0, 0, 1 + (lift ? 0 : Math.sin(t / 330) * 0.005));
      if (lift > 0) pose('stride', Math.min(1, lift * 2));
      return;
    }
    let s = t - S.swingT0;
    if (b && (b.mode === 'launch' || b.mode === 'foulpop')) {     // 맞은 순간 잠깐 멈췄다가 끝까지 돌려요
      const c = b.t0 - S.swingT0; s = CONTACT + Math.max(0, s - c - FREEZE);
    } else if (b && b.pending) s = Math.min(s, CONTACT);
    if (s < 80) pose('stride', 1, -7 * s / 80, -0.022 * s / 80);
    else if (s < 110) { smear(-2.6, 0.75 * (s - 80) / 30 - 0.2, 0.9); pose('hit'); }
    else if (s < 190) { if (s < 160) smear(-1.2, 0.75, 0.75 * (1 - (s - 110) / 50)); pose('hit', 1, (s - 110) * 0.05); }
    else if (s < 230) { smear(-2.9, 0.1, 0.8 * (1 - (s - 190) / 40) + 0.15); pose('finish', 1, -8 * (1 - (s - 190) / 40)); }
    else pose('finish');
  }
  function aura(t) {                                    // 슈퍼 차지: 타자를 감싸는 금빛
    const p = 0.5 + 0.5 * Math.sin(t / 120), q = g.createRadialGradient(330, 480, 60, 330, 480, 520);
    q.addColorStop(0, `rgba(255,214,60,${0.55 + p * 0.25})`); q.addColorStop(0.6, `rgba(255,190,0,${0.28 + p * 0.15})`); q.addColorStop(1, 'rgba(255,190,0,0)');
    g.fillStyle = q; g.fillRect(-200, -60, 1060, 1010);
    for (let i = 0; i < 18; i++) {
      const u = (t / 900 + i / 18 * 7.3) % 1, x = 330 + Math.sin(i * 2.4) * 290 + Math.sin(t / 200 + i) * 14;
      g.globalAlpha = 1 - u; g.fillStyle = i % 2 ? '#fff3a0' : '#ffb300'; g.beginPath(); g.arc(x, 900 - u * 860, 11 * (1 - u * 0.5), 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }
  function sparks(b, t) {
    if (b && (b.mode === 'launch' || b.mode === 'foulpop') && sparkFor !== b) {
      sparkFor = b; const n = S.superHR && t - S.superHR < 300 ? 60 : b.mode === 'foulpop' ? 12 : 28;
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 0.25 + Math.random() * 0.8; parts.push([HITP[0], HITP[1], Math.cos(a) * v, Math.sin(a) * v, 1]); }
    }
    const dt = Math.min(50, Math.max(0, t - lastT)); lastT = t;
    parts = parts.filter(p => { p[0] += p[2] * dt; p[1] += p[3] * dt; p[4] -= dt / 420; return p[4] > 0; });
    parts.forEach(p => { g.globalAlpha = p[4]; g.fillStyle = p[2] > 0 ? '#ffd23f' : '#fff'; g.beginPath(); g.arc(p[0], p[1], 11 * p[4], 0, 7); g.fill(); });
    g.globalAlpha = 1;
  }

  // ---------- 한 장면 그리기 ----------
  function draw(t) {
    const W = K.W, H = K.H, b = S.ball;
    layout();
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1f7df0'); sky.addColorStop(0.5, '#3a94f5'); sky.addColorStop(0.5, '#b06e4a'); sky.addColorStop(1, '#9c5f3f');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    let m = b && (b.mode === 'launch' || b.mode === 'foulpop') ? cl(1 - (t - b.t0) / 320, 0, 1) * 16 : 0;
    if (S.shakeUntil && t < S.shakeUntil) m = Math.max(m, (S.shakeUntil - t) / 900 * 34);
    g.save();
    g.translate(ox + (Math.random() - 0.5) * m * sc, oy + (Math.random() - 0.5) * m * sc); g.scale(sc, sc);
    put('bg');
    pitcher(t);
    zone(b, t);
    if (K.G.charge) aura(t);
    const out = b && (b.mode === 'launch' || b.mode === 'foulpop');
    if (b && b.mode === 'pitch' && !b.pending) pitched(b, t);
    batter(b, t);
    if (b && b.mode === 'pitch' && b.pending) pitched(b, t);
    if (out) launched(b, t);
    sparks(b, t);
    g.restore();
  }
  K.art2d = { draw, get ready() { return left === 0; }, usable: view => left === 0 && !!pitcherArt() && view === 'bat' && S.batterPose !== 'bunt', HITP, ZN, preload: pitcherArt };
})();
