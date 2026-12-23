// ===== 2D 타석 화면 (KT가 칠 때) =====
// 그림은 모두 1671x941 크기의 한 장면 좌표를 써요. 그림이 아직 없을 때는 3D 화면이 대신 나와요.
(function () {
  'use strict';
  const K = window.__K, { S, ctx: g } = K;
  const BW = 1671, BH = 941, V = '?v=1223d';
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
  K.art2d = { draw, get ready() { return left === 0; }, usable: view => left === 0 && !!pitcherArt() && view === 'bat', HITP, ZN, preload: pitcherArt };
})();
