// ===== 2D 화면: 타석(KT가 칠 때), 타구·수비, 타자 등장 =====
// 타석 그림은 모두 1671x941 크기의 한 장면 좌표를 써요. 그림이 아직 없을 때는 3D 화면이 대신 나와요.
(function () {
  'use strict';
  const K = window.__K, { S, ctx: g } = K;
  const BW = 1671, BH = 941, V = '?v=1223e';
  const cl = (v, a, b) => Math.max(a, Math.min(b, v)), lp = (a, b, k) => a + (b - a) * k;
  // 그림 파일과 놓을 자리 [x, y, 폭, 높이]
  const ART = {
    bg: ['bg', 0, 0, BW, BH], ball: ['ball', 0, 0, 94, 94],
    // 타자: 몸과 팔+방망이를 따로 (stand → step1~4 → stride 는 발 내딛기, hit → turn1~4 → finish 는 몸 돌리기)
    stand_body: ['bat_stand_body', 182, 23, 446, 909],
    step1: ['bat_step1', 183, 23, 454, 907],
    step2: ['bat_step2', 183, 23, 460, 907],
    step3: ['bat_step3', 185, 23, 464, 906],
    step4: ['bat_step4', 180, 23, 475, 906],
    stride_body: ['bat_stride_body', 175, 23, 485, 908],
    bat: ['bat_bat', 261, 33, 328, 463],
    hit_body: ['bat_hit_body', 174, 19, 486, 911],
    hit_arm: ['bat_hit_arm', 445, 346, 584, 264],
    turn1: ['bat_turn1', 188, 21, 472, 906],
    turn2: ['bat_turn2', 200, 23, 459, 903],
    turn3: ['bat_turn3', 235, 27, 426, 903],
    turn4: ['bat_turn4', 247, 28, 425, 901],
    finish_body: ['bat_finish_body', 255, 29, 435, 900],
    finish_arm: ['bat_finish_arm', 11, 209, 338, 223],
    bunt_body: ['bat_bunt_body', 195, 92, 475, 813],
    bunt_arm: ['bat_bunt_arm', 507, 350, 514, 204]
  };
  const ZN = { x: 945, y: 530, w: 118, h: 138 };       // 스트라이크 존: 가운데와 반쪽 크기
  const HITP = [1000, 540], REL = [896, 312];          // 방망이에 맞는 곳, 투수가 공을 놓는 곳
  const CONTACT = 125, FREEZE = 60;                    // 누른 뒤 맞기까지, 맞은 순간 느려짐 (1/1000초)
  const FOOT = [405, 900];                             // 타자 발 가운데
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
  const contact = () => S.batterPose === 'bunt' && bunt.hit ? bunt.hit : HITP;     // 공이 방망이에 맞은 자리
  function launched(b, t) {
    const HITP = contact();
    const e = Math.max(0, t - b.t0 - FREEZE);
    const f = b.mode === 'foulpop'
      ? k => [HITP[0] + b.dir * 760 * k, HITP[1] - 1150 * k + 260 * k * k, lp(43, 70, k)]
      : S.batterPose === 'bunt'                         // 번트: 톡 떨어져서 투수 앞으로 데굴데굴
        ? k => [HITP[0] + b.dir2 * 70 * k, k < 0.3 ? lp(HITP[1], 800, Math.pow(k / 0.3, 1.6)) : 800 - 210 * Math.sin((k - 0.3) / 0.7 * 1.5) - Math.abs(Math.sin((k - 0.3) * 11)) * 40 * (1 - k), lp(40, 17, k)]
      : b.up < 0
        ? k => [lp(HITP[0], 915 + b.spray * 560, k), k < 0.3 ? lp(HITP[1], 690, k / 0.3) : lp(690, 500, (k - 0.3) / 0.7) - Math.abs(Math.sin((k - 0.3) * 9)) * 34 * (1 - k), lp(43, 7, Math.sqrt(k))]
        : k => [lp(HITP[0], 930 + b.spray * 620, k), HITP[1] - 640 * Math.sin(k * 1.6), lp(43, 6, Math.sqrt(k))];
    if (b.dir2 == null) b.dir2 = Math.random() * 2 - 1;
    const k = e / (b.mode === 'foulpop' ? 520 : S.batterPose === 'bunt' ? 760 : 480);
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
    g.save(); g.translate(500, 430); g.scale(1, 0.42);
    const q = g.createRadialGradient(0, 0, 230, 0, 0, 520);
    q.addColorStop(0, 'rgba(255,248,225,0)'); q.addColorStop(0.85, `rgba(255,248,225,${al * 0.75})`); q.addColorStop(1, `rgba(255,255,255,${al * 0.2})`);
    g.strokeStyle = q; g.globalAlpha = 0.34; g.lineWidth = 290;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(0, 0, 375, a0 + (a1 - a0) * i / 6, a1); g.stroke(); }
    g.restore();
  }
  // 팔+방망이는 어깨(또는 손)를 중심으로 돌리고, 몸은 발을 중심으로 기울여요
  const PIV = { bat: [515, 420], hit_arm: [485, 440], finish_arm: [350, 400] };
  const STEP = ['stand_body', 'step1', 'step2', 'step3', 'step4', 'stride_body'], TURN = ['hit_body', 'turn1', 'turn2', 'turn3', 'turn4', 'finish_body'];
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
  function liftAt(b, t) {                               // 0 = 서서 기다리기, 1 = 발 내딛기
    if (!b || b.mode !== 'pitch') return 0;
    let k = cl((t - b.t0 - b.dur * 0.42) / 260, 0, 1);
    if (b.done) k = Math.min(k, cl(1 - (t - b.t0 - b.dur - 320) / 340, 0, 1));
    return ease(k);
  }
  function standing(b, t, lift, deg, l) {
    g.save(); lean((l || 0) + (1 - lift) * 0.003 * Math.sin(t / 620), 1 + (1 - lift) * 0.004 * Math.sin(t / 330));
    put(STEP[Math.round(cl(lift, 0, 1) * 5)]); arm('bat', deg == null ? (1 - lift) * waggle(t) - 4 * lift : deg); g.restore();
  }
  // 휘두르기: s = 버튼을 누른 뒤 흐른 시간
  function swinging(b, t, s) {
    if (s < 88) {
      const T0 = S.swingT0, l0 = liftAt(b, T0), r0 = (1 - l0) * waggle(T0) - 4 * l0, lift = Math.max(l0, cl(l0 + s / 60, 0, 1));
      if (s < 42) { const u = ease(s / 42); return standing(b, t, lift, lp(r0, -10, u), -0.012 * u); }            // 뒤로 힘 모으기
      const u = (s - 42) / 46, e = u * u;                                                                       // 방망이가 나오기 시작
      g.save(); lean(-0.012 + 0.014 * u); put(STEP[Math.round(lift * 5)]); blurArm('bat', -10 + 92 * e, 20 * u, 26 * e, 18 * e); g.restore();
      return;
    }
    if (s < CONTACT) {                                  // 앞으로 휘둘러 맞는 자리까지
      const u = (s - 88) / 37;
      smear(-2.3, lp(-1.5, 0.35, u), 0.8);
      g.save(); lean(lp(0.002, 0.014, u)); put('hit_body'); blurArm('hit_arm', -66 * (1 - u), 17 * (1 - u * 0.5)); g.restore();
      return;
    }
    // 맞은 뒤: 팔은 몸 뒤로 돌아서 왼쪽 어깨 위로, 몸은 투수 쪽으로 돌아요
    const f = s - CONTACT, turn = ease(cl((f - 15) / 120, 0, 1)), n = Math.round(turn * 5), l = 0.014 * (1 - turn);
    if (f < 110) smear(-1.9, lp(0.35, -1.2, f / 110), 0.65 * (1 - f / 110));
    g.save(); lean(l, 1 + 0.003 * turn * Math.sin(t / 330));
    if (f < 90) { const a = g.globalAlpha; g.globalAlpha = a * (1 - cl((f - 68) / 22, 0, 1)); blurArm('hit_arm', -112 * Math.pow(f / 90, 1.35), -15 * Math.min(1, f / 30), 115 * turn, 8 * turn); g.globalAlpha = a; }
    if (f > 62) {
      const a = g.globalAlpha, u = cl((f - 62) / 190, 0, 1), deg = 84 * (1 - out3(u)) - 6 * Math.sin(cl((f - 150) / 260, 0, 1) * Math.PI);
      g.globalAlpha = a * cl((f - 62) / 22, 0, 1); blurArm('finish_arm', deg, -13 * Math.max(0, 1 - u / 0.6), -115 * (1 - turn), -8 * (1 - turn)); g.globalAlpha = a;
    }
    put(TURN[n]); g.restore();
  }
  // 번트: 무릎을 굽히고 팔을 돌려서 방망이를 공이 오는 높이에 맞춰요
  const BP = [586, 509], BH1 = [735, 433], BH2 = [999, 384], BF = [519, 902], BREST = [5, 0.975, 0];
  const bunt = { cur: BREST.slice(), last: 0, from: 0, hit: null, aim: null, on: false };
  const buntPt = (p, [deg, q, l]) => {                  // 방망이 위의 점이 자세에 따라 옮겨 간 자리
    const c = Math.cos(deg * D2R), n = Math.sin(deg * D2R), x = BP[0] + (p[0] - BP[0]) * c - (p[1] - BP[1]) * n, y = BP[1] + (p[0] - BP[0]) * n + (p[1] - BP[1]) * c;
    return [x - l * (y - BF[1]), BF[1] + (y - BF[1]) * q];
  };
  function buntAim(b) {                                 // 공 살짝 위에 방망이가 오도록 각도 찾기
    const to = target(b), y = to[1] - 24, low = cl((y - 400) / 230, 0, 1), q = 1 - 0.1 * low, l = 0.075 * cl((to[0] - 930) / 100, 0, 1);
    let a = -8, z = 34;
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
  function batter(b, t) {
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
    if (b && (b.mode === 'launch' || b.mode === 'foulpop')) {     // 맞은 순간 잠깐 느려졌다가 끝까지 돌려요
      const d = Math.max(0, t - b.t0), F = S.superHR && b.t0 - S.superHR < 50 && t - S.superHR < 2000 ? 110 : FREEZE;
      s = CONTACT + (d < F ? d * 0.12 : F * 0.12 + d - F);
    } else if (b && b.pending) s = Math.min(s, CONTACT);
    swinging(b, t, s);
  }
  function aura(t) {                                    // 슈퍼 차지: 타자를 감싸는 금빛
    const p = 0.5 + 0.5 * Math.sin(t / 120), q = g.createRadialGradient(405, 480, 60, 405, 480, 560);
    q.addColorStop(0, `rgba(255,214,60,${0.55 + p * 0.25})`); q.addColorStop(0.6, `rgba(255,190,0,${0.28 + p * 0.15})`); q.addColorStop(1, 'rgba(255,190,0,0)');
    g.fillStyle = q; g.fillRect(-200, -90, 1210, 1130);
    for (let i = 0; i < 18; i++) {
      const u = (t / 900 + i / 18 * 7.3) % 1, x = 405 + Math.sin(i * 2.4) * 290 + Math.sin(t / 200 + i) * 14;
      g.globalAlpha = 1 - u; g.fillStyle = i % 2 ? '#fff3a0' : '#ffb300'; g.beginPath(); g.arc(x, 900 - u * 860, 11 * (1 - u * 0.5), 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }
  function sparks(b, t) {
    if (b && (b.mode === 'launch' || b.mode === 'foulpop') && sparkFor !== b) {
      sparkFor = b; const n = S.batterPose === 'bunt' ? 9 : S.superHR && t - S.superHR < 300 ? 60 : b.mode === 'foulpop' ? 12 : 28;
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
    let m = b && (b.mode === 'launch' || b.mode === 'foulpop') ? cl(1 - (t - b.t0) / 320, 0, 1) * 16 : 0;
    if (S.shakeUntil && t < S.shakeUntil) m = Math.max(m, (S.shakeUntil - t) / 900 * 34);
    g.save();
    g.translate(ox + (Math.random() - 0.5) * m * sc, oy + (Math.random() - 0.5) * m * sc); g.scale(sc, sc);
    put('bg'); crowd(b, t);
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

  // ===== 타구·수비 화면 =====
  // 경기장 그림(1344x756) 한 장 위에 수비수·주자·공을 그려요. 자리와 시간은 경기 계산(S.fielders, S.runners, S.ball)을 그대로 써요.
  const FW = 1344, FH = 756, TALL = 264;                // 그림 크기, 팀 그림 속 선수의 서 있는 키
  // 팀 그림(art/field) 속 자세: [왼쪽 끝, 폭, 높이, 발 가운데, 글러브나 손의 자리]
  const FP = {
    ready: [0, 137, 231, 69, 88, 170], run1: [141, 187, 256, 90, 164, 85], run2: [332, 179, 259, 94, 51, 150], up: [515, 176, 293, 96, 150, 30],
    throw: [695, 147, 245, 80, 13, 45], r1: [846, 191, 263, 95], r2: [1041, 194, 263, 96]
  };
  // 등장 그림(art/intro) 속 자세: [왼쪽 끝, 폭, 높이, 발 가운데]
  const IP = { stand: [0, 311, 669, 172], walk1: [315, 353, 667, 192], walk2: [672, 320, 669, 194] };
  const SH = {};                                        // 불러온 그림들 (처음 쓸 때 한 번만 불러옴)
  function sheet(path) {
    if (!SH[path]) { const s = SH[path] = {}; const im = new Image(); im.onload = () => { s.im = im; }; im.onerror = () => setTimeout(() => { delete SH[path]; }, 4000); im.src = `art/${path}.webp${V}`; }
    return SH[path].im || null;
  }
  const oppIdx = () => Math.max(0, TEAMS.findIndex(x => K.OPP && x.name === K.OPP.name));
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
  const sizeAt = s => 128 * Math.pow(s / 18, 0.72) / TALL;
  // 자세 속 한 점(글러브, 손)이 그림에서 놓이는 자리
  function ptOf(k, x, z, flip) { const p = FP[k], c = ground(x, z), q = sizeAt(c[2]); return [c[0] + (p[4] - p[3]) * q * (flip ? -1 : 1), c[1] + (p[5] - p[2]) * q + p[1] * q * 0.04]; }
  function man(im, k, x, z, o) {
    const p = FP[k], c = ground(x, z), q = sizeAt(c[2]);
    g.save(); g.globalAlpha = o.a == null ? 1 : o.a; g.translate(c[0], c[1] + p[1] * q * 0.04 - (o.up || 0) * q); g.rotate(o.rot || 0); g.scale(q * (o.flip ? -1 : 1), q * (o.sy || 1));
    g.drawImage(im, p[0], 0, p[1], p[2], -p[3], -p[2], p[1], p[2]); g.restore();
  }
  function shade(x, z, wide, a) {
    const c = ground(x, z), r = wide * sizeAt(c[2]);
    g.fillStyle = `rgba(20,40,10,${a})`; g.beginPath(); g.ellipse(c[0], c[1], r, r * 0.26, 0, 0, 7); g.fill();
  }
  function puff(X, Y, u, r) {                           // 흙먼지: u 0 → 1
    if (u <= 0 || u >= 1) return;
    g.fillStyle = `rgba(236,214,180,${0.55 * (1 - u)})`;
    for (let i = -2; i < 3; i++) { g.beginPath(); g.arc(X + i * r * (0.5 + u), Y - r * u * (1.2 - Math.abs(i) * 0.35), r * (0.35 + 0.5 * u), 0, 7); g.fill(); }
  }

  // 이 타구를 누가 받고 누가 던지는지 한 번만 정리
  let plan = { of: null, get: [] };
  function readPlay(b) {
    if (plan.of === b) return plan;
    plan = { of: b, get: [] };
    if (b) b.segs.forEach((sg, i) => {
      const te = sg.t0 + sg.dur, nx = b.segs[i + 1];
      if (b.hr || (nx && nx.t0 - te < 20)) return;       // 홈런이거나, 떨어져서 계속 굴러가는 공
      let who = null, best = 6;
      S.fielders.forEach(f => { const e = f.to || f.pos, d = Math.hypot(e[0] - sg.to[0], e[1] - sg.to[2]); if (d < best) { best = d; who = f; } });
      if (who) plan.get[i] = { who, te, pose: !sg.bounce && sg.to[1] > 1 ? 'up' : 'ready', at: who.to || who.pos, thr: nx ? nx.t0 : 0, dir: nx && ground(nx.to[0], nx.to[2])[0] > ground(sg.to[0], sg.to[2])[0] };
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
    let X = c[0], Y = c[1] - y * lift(c[2]), r = 9.5 * Math.pow(c[2] / 18, 0.45) * (1 + y / 90);
    const e = ground(sg.to[0], sg.to[2]), a = ground(sg.from[0], sg.from[2]);
    if (got) { const p = ptOf(got.pose, got.at[0], got.at[1]), k = s * s; X += (p[0] - e[0]) * k; Y += (p[1] - e[1] + sg.to[1] * lift(e[2])) * k; r *= 1 - 0.15 * k; }
    if (b.hr) { const k = s * s; Y -= (b.super ? 175 : 34) * k; r *= 1 - (b.super ? 0.55 : 0.1) * k; }       // 관중석으로, 슈퍼 홈런은 경기장 밖 하늘로
    if (from) { const p = ptOf('throw', from.at[0], from.at[1], from.dir), k = (1 - s) * (1 - s); X += (p[0] - a[0]) * k; Y += (p[1] - a[1] + sg.from[1] * lift(a[2])) * k; }
    else if (i === 0) Y -= 24 * (1 - s) * (1 - s);
    if (got && got.thr && t > got.thr - 130) { const p = ptOf('throw', got.at[0], got.at[1], got.dir), u = cl((t - got.thr + 130) / 110, 0, 1); X = lp(X, p[0], u); Y = lp(Y, p[1], u); }
    return [X, Y, r, c[0], c[1], y];
  }
  function fielders(im, t) {
    const out = [];
    S.fielders.forEach((f, i) => {
      let k = 'ready', o = { sy: 1 + 0.013 * Math.sin(t / 250 + i * 1.7) };
      if (f.to) {
        const u = cl((t - f.t0) / Math.max(1, f.t1 - f.t0), 0, 1);
        f.pos = [lp(f.from[0], f.to[0], u), lp(f.from[1], f.to[1], u)];
        if (u > 0 && u < 1) {
          const n = Math.floor(t / 125 + i) % 2; k = n ? 'run2' : 'run1';
          o = { up: Math.abs(Math.sin((t / 125 + i) * Math.PI)) * 12, flip: ground(f.to[0], f.to[1])[0] < ground(f.from[0], f.from[1])[0], run: true };
        }
      }
      plan.get.forEach(q => {
        if (q.who !== f) return;
        if (q.thr && t > q.thr - 130 && t < q.thr + 480) { k = 'throw'; o = { flip: q.dir }; }
        else if (t > q.te - (q.pose === 'up' ? 200 : 60) && (!q.thr || t < q.thr)) {
          k = q.pose; const d = t - q.te; o = { sy: d > 0 && d < 260 ? 1 - 0.07 * Math.sin(d / 260 * Math.PI) : 1 };        // 공을 받는 순간 살짝 눌림
        }
      });
      out.push({ im, k, x: f.pos[0], z: f.pos[1], o, wide: k === 'ready' || k === 'up' ? 62 : 70 });
    });
    out.push({ im, k: 'ready', x: 0, z: 18.4, o: { sy: 1 + 0.013 * Math.sin(t / 270) }, wide: 62 });      // 투수
    return out;
  }
  const baseAt = p => { const P = K.PATH, c = cl(p, 0, 4), i = Math.min(3, Math.floor(c)), f = c - i; return [lp(P[i][0], P[i + 1][0], f), lp(P[i][1], P[i + 1][1], f)]; };
  function runners(im, t) {
    const out = [];
    S.runners.forEach((r, i) => {
      const n = r.to - r.from, end = r.t0 + r.per * n, u = n > 0 ? cl((t - r.t0) / (r.per * n), 0, 1) : 1, at = r.from + n * u, p = baseAt(at);
      const run = u > 0 && u < 1, leg = cl(Math.floor(at + (run ? 1e-6 : 0.01)), 0, 3), A = ground(...K.PATH[leg]), B = ground(...K.PATH[leg + 1]);
      const o = { flip: B[0] < A[0] }; let k = 'r2';
      if (run) { k = Math.floor(t / 115 + i) % 2 ? 'r2' : 'r1'; o.up = Math.abs(Math.sin((t / 115 + i) * Math.PI)) * 14; o.run = true; }
      else o.sy = 1 + 0.012 * Math.sin(t / 240 + i);
      if (n > 0 && u >= 1 && (r.to >= 4 || r.to % 1)) o.a = 1 - cl((t - end - (r.to >= 4 ? 150 : 700)) / 450, 0, 1);       // 홈에 들어왔거나 아웃이면 사라짐
      if (o.a !== 0) out.push({ im, k, x: p[0], z: p[1], o, wide: 72, near: 1.5 });      // 베이스에서 수비수와 겹치면 주자가 앞에 보이게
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
  const cam = { x: 672, y: 400, t: 0, of: null };
  function look(b, t, vw, vh) {
    let f = null;
    if (b) {
      const L = b.segs[b.segs.length - 1], over = t > L.t0 + L.dur + (b.hr ? 500 : 350);
      if (over) for (const r of S.runners) if (r.to > r.from && t < r.t0 + r.per * (r.to - r.from) + 300) { const p = baseAt(r.from + (r.to - r.from) * cl((t - r.t0) / (r.per * (r.to - r.from)), 0, 1)), c = ground(p[0], p[1]); f = [c[0], c[1] - 50]; }
      if (!f && !(over && b.hr)) f = ballAt(b, t);
    }
    const gain = cl(1.25 - vw / FW * 0.65, 0.6, 1), snap = t - cam.t > 400 || t < cam.t;       // 화면이 좁을수록 바짝 따라감
    if (snap) { cam.x = 672; cam.y = 440; }
    if (f || snap) {
      const e = snap && !f ? 1 : 1 - Math.exp(-cl(t - cam.t, 0, 60) / 170);
      if (f) { cam.x += (672 + (f[0] - 672) * gain - cam.x) * e; cam.y += (f[1] - cam.y) * e; }
    }
    cam.t = t; cam.x = cl(cam.x, vw / 2, FW - vw / 2); cam.y = cl(cam.y, vh / 2, FH - vh / 2);
  }
  function drawField(t) {
    const W = K.W, H = K.H, b = S.ball && S.ball.mode === 'field' ? S.ball : null, [im, di, ri] = fieldArt();
    readPlay(b);
    let z = Math.max(W / FW, H / FH), m = 0;
    if (S.shakeUntil && t < S.shakeUntil) { m = (S.shakeUntil - t) / 900 * 16; z *= 1 + m / 300; }
    look(b, t, W / z, H / z);
    g.save(); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-cam.x + (Math.random() - 0.5) * m * 0.5, -cam.y + (Math.random() - 0.5) * m * 0.5);
    g.drawImage(im, 0, 0, FW, FH); board();
    const all = [...fielders(di, t), ...runners(ri, t)].sort((p, q) => q.z - (q.near || 0) - p.z + (p.near || 0));
    all.forEach(p => shade(p.x, p.z, p.wide, 0.42 * (p.o.a == null ? 1 : p.o.a)));
    if (b) b.segs.forEach((sg, i) => { if (!b.hr && !plan.get[i] || sg.bounce) { const c = ground(sg.to[0], sg.to[2]); puff(c[0], c[1], (t - sg.t0 - sg.dur) / 420, 9); } });       // 공이 떨어진 자리
    all.forEach(p => {
      if (p.o.run) { const c = ground(p.x, p.z), q = sizeAt(c[2]), d = p.o.flip ? 1 : -1; for (let j = 0; j < 3; j++) { const u = (t / 330 + j / 3) % 1; g.fillStyle = `rgba(236,214,180,${0.5 * (1 - u)})`; g.beginPath(); g.arc(c[0] + d * (48 + u * 60) * q, c[1] - u * 16 * q, (7 + u * 13) * q, 0, 7); g.fill(); } }
      man(p.im, p.k, p.x, p.z, p.o);
    });
    if (b) fieldBalls(b, t);
    frontRow(im, t, cam.x - W / z / 2 - 10, cam.x + W / z / 2 + 10);
    g.restore();
    if (b && b.hr && !b.boom && t > b.segs[0].t0 + b.segs[0].dur * 0.95) {           // 담장을 넘어감: 불꽃과 함성
      b.boom = true; K.fireworks(b.super ? 10 : 5); S.cheerUntil = t + (b.super ? 5000 : 3000);
      if (b.super) { S.shakeUntil = t + 900; K.crowd(3.5, 0.35); K.fanfare(); }
    }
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
    const N = b.super ? 16 : 7;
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
    const el = K.$('intro'), key = [W, H, el.offsetLeft, el.offsetTop, el.offsetWidth, K.cheer.on && K.G.top].join();
    if (spot.key === key) return spot.v;
    const tv = K.cheer.on && K.G.top, pl = el.offsetWidth ? [el.offsetLeft, el.offsetTop, el.offsetLeft + el.offsetWidth] : [0, H - 120, W * 0.4];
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
  function drawIntro(t) {
    const W = K.W, H = K.H, im = introArt(), N = S.intro, e = Math.max(0, t - N.t0), u = cl(e / N.walk, 0, 1), s = u * (2 - u) * 0.35 + u * 0.65;
    const [X, Y, HT] = introSpot(W, H), z = Math.max(W / BW, H / BH) * (W > H ? 1.14 : 1), room = BW * z - W;
    g.save(); g.translate(-room * lp(0.3, 0.56, s), H - BH * z); g.scale(z, z); put('bg'); crowd(null, t); g.restore();       // 배경도 같이 흘러감
    const k = HT / 669 * lp(0.74, 1, s), x = lp(-HT * 0.24, X, s), y = lp(Y - H * 0.07, Y, s), a = e - N.walk;
    let key = 'stand', up = 0, rot = 0, sy = 1;
    if (u < 1) {                                        // 방망이를 메고 성큼성큼
      const p = e / 290; key = Math.floor(p) % 2 ? 'walk2' : 'walk1'; up = Math.sin((p % 1) * Math.PI) * 12; rot = Math.sin(p * Math.PI / 2) * 0.014;
    } else { sy = a < 320 ? 1 - 0.05 * Math.sin(a / 320 * Math.PI) : 1 + 0.009 * Math.sin((a - 320) / 280); up = 0; }       // 멈춰 서서 씩 웃기
    if (u >= 1) {
      const q = g.createRadialGradient(x, y - HT * 0.55, HT * 0.1, x, y - HT * 0.55, HT * 0.75), al = cl(a / 400, 0, 1) * (0.5 + 0.08 * Math.sin(t / 300));
      q.addColorStop(0, `rgba(255,244,190,${al})`); q.addColorStop(1, 'rgba(255,244,190,0)'); g.fillStyle = q; g.fillRect(x - HT, y - HT * 1.4, HT * 2, HT * 1.6);
    }
    g.fillStyle = 'rgba(50,25,10,.38)'; g.beginPath(); g.ellipse(x, y - 4 * k, 158 * k, 26 * k, 0, 0, 7); g.fill();
    const p = IP[key]; g.save(); g.translate(x, y - up * k); g.rotate(rot); g.scale(k, k * sy); g.drawImage(im, p[0], 0, p[1], p[2], -p[3], -p[2], p[1], p[2]); g.restore();
    if (a > 60 && a < 760) {                            // 헬멧이 반짝
      const v = (a - 60) / 700, r = 62 * k * Math.sin(v * Math.PI), cx = x + (113 - IP.stand[3]) * k, cy = y - 622 * k * sy;
      g.save(); g.translate(cx, cy); g.rotate(v * 1.2); g.fillStyle = '#fff'; g.beginPath();
      for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4, d = i % 2 ? r * 0.16 : r; g.lineTo(Math.cos(q) * d, Math.sin(q) * d); } g.fill(); g.restore();
    }
  }

  // ---------- 화면 고르기 ----------
  // 그림이 다 온 화면만 2D로. 부를 때마다 다음 화면에 쓸 그림도 미리 불러 둠
  function usable(view) {
    if (!K.G || !K.OPP) return false;
    const p = pitcherArt(), f = fieldArt(), n = introArt(); sheet('intro/k'); sheet('intro/' + oppIdx());
    if (left) return false;
    return view === 'bat' ? !!p : view === 'field' ? !!f : view === 'intro' ? !!n && !!S.intro : false;
  }
  ['field', 'field/k', 'intro/k'].forEach(sheet);      // 어느 팀과 하든 쓰는 그림은 미리
  const SCENE = { bat: draw, field: drawField, intro: drawIntro };
  K.art2d = { draw: t => SCENE[S.view](t), get ready() { return left === 0; }, usable, HITP, ZN, preload: pitcherArt };
})();
