// ===== 2D 화면: 던지기(KT가 던질 때), 시작, 결과 =====
// 던지기 화면은 투수 뒤에서 보는 1344x756 크기의 그림 한 장(art/pitch) 위에 그려요. 도구는 scene2d.js의 K.a2를 같이 써요.
(function () {
  'use strict';
  const K = window.__K, { S, ctx: g } = K, { cl, lp, ease, back, sheet, oppIdx, faceOf, face, fx, flame, glow, star, drawBall, cloud, SCENE } = K.a2;
  const PW = 1344, PH = 756;
  // 그림 속 자세: [왼쪽 끝, 폭, 높이, 발 가운데]
  const KP = { set: [0, 324, 616, 161], lift: [328, 304, 615, 173], cock: [636, 429, 637, 219], rel: [1069, 401, 635, 266], fol: [1474, 439, 598, 203], mitt: [1917, 204, 421, 102], side: [2125, 268, 416, 104], ump: [2397, 207, 431, 103], strike: [2608, 236, 446, 132] };
  const OP = { stand: [0, 207, 469, 102], stride: [211, 236, 446, 111], hit: [451, 294, 446, 198], finish: [749, 251, 446, 122] };
  const OF = { stand: [108.8, 152.2], stride: [115, 129], hit: [194.7, 129], finish: [133.2, 129] };      // 얼굴 가운데
  const NUM = { set: [160, 345, 0], lift: [180, 340, 0.03], cock: [209, 352, 0], rel: [224, 345, -0.17], fol: [226, 312, -0.2] };                   // 등번호 자리
  const ZN = { x: 663, y: 394, w: 44, h: 49 };          // 스트라이크 존 (홈플레이트 바로 위)
  const PIT = [273, 667, 0.65], BAT = [762, 470, 0.5], CAT = [663, 451, 0.46], UMP = [598, 432, 0.45];   // 서는 자리와 크기
  const HAND = [378, 345], CONTACT = 125, REACH = [74, 70];      // 공을 놓는 손, 맞기까지 시간, 발에서 방망이 맞는 자리까지
  let ps = 1, px = 0, py = 0;

  function layout() {
    const W = K.W, H = K.H, tall = H > W, small = Math.min(W, H) < 561;
    if (tall && small) { ps = W / 668; px = -160 * ps; py = H - 326 - 470 * ps; }              // 휴대폰 세로: 던질 칸 위의 빈 곳에
    else if (small) { ps = Math.max(W / PW, H / 682); px = -cl(109, 0, PW - W / ps) * ps; py = H - 226 - 466 * ps; }      // 휴대폰 가로
    else if (tall) { ps = W / 700; px = -148 * ps; py = H * 0.6 - 466 * ps; }                    // 아이패드 세로
    else { ps = Math.max(W / PW, Math.min(W / 860, H / 580)); px = cl(W / 2 - 600 * ps, W - PW * ps, 0); py = H - PH * ps; }
  }
  // 그림이 화면보다 작으면 위는 하늘, 아래는 땅을 이어 붙임
  let cap = null;
  function backdrop(im, x, y, s, W, H) {
    if (!cap || cap.of !== im) { cap = document.createElement('canvas'); cap.of = im; cap.width = 8; cap.height = 1; cap.getContext('2d').drawImage(im, im.width * 0.62, 1, 12, 4, 0, 0, 8, 1); }       // 구름도 조명탑도 없는 파란 하늘 색
    if (y > 0) { g.drawImage(cap, 0, 0, 8, 1, 0, 0, W, y + 2); }
    for (let i = 0, b = y + PH * s, h = 64 * s; b + i * h < H; i++) {       // 아래쪽 땅을 뒤집어 가며 이어 붙임
      g.save(); g.translate(0, b + i * h - 1 + (i % 2 ? 0 : h + 1)); g.scale(1, i % 2 ? 1 : -1); g.drawImage(im, 0, PH - 65, PW, 64, x, 0, PW * s, h + 1); g.restore();
    }
    g.drawImage(im, x, y, PW * s, PH * s);
    if (y > 60) { g.save(); g.translate(x, y); g.scale(s, s); for (const c of [[0, 200, -178, 1.05], [2, 560, -96, 1.1], [1, 500, -285, 1.2], [2, 190, -330, 1.2], [0, 620, -470, 1.1]]) cloud(...c); g.restore(); }       // 세로 화면의 빈 하늘에 구름
    if (y > 0) for (let i = 0; i < 20; i++) { g.globalAlpha = Math.pow(1 - i / 20, 1.4); g.drawImage(cap, 0, 0, 8, 1, 0, y + i * 3 * s, W, 3 * s + 0.6); }       // 하늘 이음새를 부드럽게
    g.globalAlpha = 1;
  }
  function pose(im, p, x, y, k, o) {
    o = o || {}; g.save(); g.globalAlpha = o.a == null ? 1 : o.a; g.translate(x, y); if (o.rot) g.rotate(o.rot); g.scale(k * (o.flip ? -1 : 1) * (o.sx || 1), k * (o.sy || 1));
    g.drawImage(im, p[0], 0, p[1], p[2], -p[3], -p[2], p[1], p[2]); if (o.on) o.on(p); g.restore();
  }
  const dark = (x, y, r, a) => { g.fillStyle = `rgba(40,24,8,${a})`; g.beginPath(); g.ellipse(x, y, r, r * 0.17, 0, 0, 7); g.fill(); };

  // ---------- 공 ----------
  const target = to => [ZN.x - to[0] / 0.27 * ZN.w, ZN.y - (to[1] - 0.8) / 0.33 * ZN.h];                 // 투수 뒤에서 보니까 왼쪽·오른쪽이 반대
  function flight(b, k) {                               // k: 0 = 손, 1 = 홈. 멀어질수록 천천히 움직이는 것처럼 보임
    const to = target(b.to), e = k * 2.1 / (1 + 1.1 * k);
    const H0 = k3() && K.kid.rel('kpit') || HAND;
    return [lp(H0[0], to[0], e), lp(H0[1], to[1], e) - Math.sin(cl(k, 0, 1) * Math.PI) * 26, lp(15, 7.5, e) * (b.super ? 1.35 : 1)];
  }
  const k3 = () => K.kid && K.kid.ok();                 // 3D 선수를 쓸 수 있나
  const mitt = { x: ZN.x, y: ZN.y };                    // 지금 포수 미트가 있는 곳
  function drawPitch(b, t) {
    const k = (t - b.t0) / b.dur; if (k < 0) return;
    if (k < 1) {
      const p = flight(b, k), q = flight(b, Math.max(0, k - 0.04));
      if (b.super) {
        glow(p[0], p[1], p[2] * 5, '255,120,20', 0.7); flame(0, p[0], p[1], p[2] * 1.7 * (1 + 0.08 * Math.sin(t / 30)), p[0] - q[0], p[1] - q[1], 1, 1.15);
        for (let i = 1; i < 9; i++) { const u = k - i * 0.03; if (u > 0) { const w = flight(b, u); glow(w[0] + Math.sin(i * 5 + t / 40) * 4, w[1] + Math.cos(i * 3 + t / 50) * 4, w[2] * (2.6 - i * 0.2), i % 2 ? '255,90,10' : '255,190,50', 0.7 - i * 0.07); } }
      }
      return drawBall(p, i => !b.super && k - i * 0.03 > 0 ? flight(b, k - i * 0.03) : null);
    }
    if (b.pending) return drawBall(flight(b, 1), () => null);
    const d = t - b.t0 - b.dur; if (d > 900) return;     // 미트에 쏙
    const c = target(b.to), u = cl(d / 70, 0, 1), x = lp(c[0], mitt.x, u), y = lp(c[1], mitt.y, u);
    if (d < 240) { const v = d / 240; if (b.super) { fx('burst', x, y, 90 * back(v * 1.4), 1 - v * v, v, true); } else { g.globalAlpha = 0.9 * (1 - v); star(x, y, 8, 9 + 10 * v, 20 + 22 * v, 0.3, '#fff6c0'); g.globalAlpha = 1; } }
    g.globalAlpha = 1 - cl((d - 700) / 200, 0, 1); g.drawImage(K.ballIm(), x - 7.5, y - 7.5, 15, 15); g.globalAlpha = 1;
  }
  function drawOut(b, t) {                              // 맞은 공: 이쪽으로 날아오며 커짐
    const h = b.hit2 || (b.hit2 = target(b.from)), d = t - b.t0;
    let f, k;
    if (b.mode === 'foulpop') { k = d / 520; f = v => [h[0] - b.dir * 330 * v, h[1] - 620 * v + 150 * v * v, lp(8, 4.5, v)]; }
    else if (b.up < 0) { k = d / 620; f = v => [h[0] - b.spray * 430 * v, v < 0.2 ? lp(h[1], 474, v / 0.2) : 474 + 260 * Math.pow((v - 0.2) / 0.8, 1.6) - Math.abs(Math.sin((v - 0.2) * 9)) * 40, lp(8, 24, v * v)]; }
    else { k = d / 560; f = v => [h[0] - b.spray * 470 * v, h[1] - 640 * Math.sin(v * 1.45), lp(8, 30, v * v)]; }
    if (d < 190) { const v = d / 190; if (!fx('hit', h[0], h[1], 62 * back(v * 1.7), 1 - v * v, 0.2)) star(h[0], h[1], 9, 26, 54, 0.2, '#ffc21a'); }
    if (k < 1) drawBall(f(k), i => k - i * 0.04 > 0 ? f(k - i * 0.04) : null);
  }

  // ---------- 투수 (뒷모습) ----------
  function pitcher(im, t) {
    if (k3()) { try { return K.kid.ktPitcher(t, faceOf(K.curPit()), K.curPit().no); } catch (e) { K.kid.fail(e); } }
    const e = S.pitcherPose === 'pitch' ? t - S.pitcherT0 : -1, no = K.curPit().no;
    const one = (n, al, dx, dy, rot, z) => al > 0 && pose(im, KP[n], PIT[0] + (dx || 0), PIT[1] + (dy || 0), PIT[2] * (z || 1), { a: al, rot, on: p => {
      const m = NUM[n]; if (no === '' || no == null) return;                                        // 등번호
      g.translate(m[0] - p[3], m[1] - p[2]); g.rotate(m[2]); g.font = '900 74px "Arial Black","Apple SD Gothic Neo","Malgun Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 9; g.strokeStyle = '#c8102e'; g.strokeText(no, 0, 0); g.fillStyle = '#ffffff'; g.fillText(no, 0, 0);
    } });
    const hold = (n, x, y, dx, dy, z) => { if (e < 740) drawBall([PIT[0] + dx + (x - KP[n][3]) * PIT[2] * z, PIT[1] + dy + (y - KP[n][2]) * PIT[2] * z, 13], () => null); };       // 던지기 전까지는 공이 손에
    dark(PIT[0], PIT[1] - 2, 118, 0.3);
    if (e < 0 || e > 1520) return one('set', 1, 0, 1.5 * Math.sin(t / 330));
    if (e < 190) return one('set', 1, 0, 7 * ease(e / 190), 0, 1 - 0.012 * ease(e / 190));
    if (e < 520) { const u = (e - 190) / 330, o = 1 - Math.pow(1 - u, 3); return one('lift', 1, 5 * o, 7 * (1 - o) - 5 * Math.sin(u * Math.PI), 0.04 * o); }       // 다리를 들고
    if (e < 680) { const u = (e - 520) / 160, x = lp(12, -2, u), y = lp(2, -5, u), z = lp(1, 0.98, u); one('cock', 1, x, y, 0, z); return hold('cock', 384, 214, x, y, z); }       // 크게 내디디며 팔을 젖히고
    if (e < 775) { const x = 39, y = -10, z = 0.97; one('rel', 1, x, y, 0, z); return hold('rel', 371, 136, x, y, z); }       // 휙!
    const u = cl((e - 775) / 170, 0, 1), o = 1 - Math.pow(1 - u, 3), k = cl((e - 1400) / 120, 0, 1);
    if (k > 0) return one('set', 1, -9 * (1 - k) * (1 - k), 6 * (1 - k));       // 다시 바로 서요
    one('fol', 1, lp(8, -7, o), -12 + 5 * Math.sin(u * Math.PI), lp(0.06, -0.01, o), 0.965);       // 팔을 내리고 몸을 숙여요
  }

  // ---------- 포수와 심판 ----------
  // 글러브를 뻗은 그림을 몸, 팔, 글러브로 나눠 두고, 어깨에서 공이 오는 자리까지 팔을 이어서 정확히 그 자리에서 잡게 함
  const ARM = [163, 224], WRIST = [196, 220], PALM = [221, 190];       // 그림(side) 속 어깨, 손목, 글러브 가운데
  let cut = null;
  function pieces(im) {
    if (cut && cut.of === im) return cut;
    const [x0, w, h] = KP.side, part = (pts, op) => { const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = w; c.height = h; const p = () => { q.beginPath(); pts.forEach((v, i) => i ? q.lineTo(...v) : q.moveTo(...v)); q.closePath(); };
      if (op) { q.drawImage(im, x0, 0, w, h, 0, 0, w, h); q.globalCompositeOperation = 'destination-out'; p(); q.fill(); } else { p(); q.clip(); q.drawImage(im, x0, 0, w, h, 0, 0, w, h); } return c; };
    return cut = { of: im, body: part([[162, 198], [175, 200], [175, 140], [268, 140], [268, 254], [162, 254]], true), arm: part([[160, 194], [176, 202], [186, 206], [194, 214], [206, 227], [198, 238], [180, 254], [158, 254]]),
      hand: part([[186, 150], [200, 144], [226, 144], [262, 170], [268, 183], [264, 206], [246, 224], [224, 231], [206, 227], [195, 214], [184, 208], [177, 196], [174, 175]]) };
  }
  // 어깨에서 (tx, ty)까지 팔을 뻗음. m = 오른쪽으로 뻗으면 1, 왼쪽이면 -1, k = 0(가슴 앞) → 1(공 자리)
  function reach(im, tx, ty, m, k, t) {
    const C = pieces(im), s = CAT[2], [, , h, mid] = KP.side, low = cl((ty - 392) / 40, 0, 1) * k, bx = CAT[0] + cl(tx - CAT[0] - m * 35, -14, 14) * k, sy = 1 - 0.08 * low + 0.012 * Math.sin(t / 300), up = -6 * low, rot = m * 0.1 * low;
    dark(bx, CAT[1] - 1, 56, 0.32);
    g.save(); g.translate(bx, CAT[1] - up); g.rotate(rot); g.scale(s * m, s * sy); g.drawImage(C.body, -mid, -h); g.restore();
    const ax = (ARM[0] - mid) * s * m, ay = (ARM[1] - h) * s * sy, px = bx + ax * Math.cos(rot) - ay * Math.sin(rot), py = CAT[1] - up + ax * Math.sin(rot) + ay * Math.cos(rot);
    const gx = lp(px - m * 24, tx, k), gy = lp(py + 12, ty, k), a = Math.atan2(gy - py, (gx - px) * m), v = Math.atan2(PALM[1] - WRIST[1], PALM[0] - WRIST[0]);       // 오른쪽으로 뻗은 것으로 놓고 재고, 왼쪽이면 뒤집음
    g.save(); g.translate(px, py); g.scale(m, 1);
    const ga = lp(a, a * 0.75 - 0.35, 0.5), hx = (gx - px) * m, hy = gy - py, wx = hx - Math.cos(ga) * 18, wy = hy - Math.sin(ga) * 18, L = Math.hypot(wx, wy), wa = Math.atan2(wy, wx), n = Math.hypot(WRIST[0] - ARM[0], WRIST[1] - ARM[1]);
    g.fillStyle = '#25262b'; g.strokeStyle = '#0c0c10'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 9.4, 0, 7); g.fill(); g.stroke();       // 소매가 꺾이는 곳
    g.save(); g.rotate(wa); g.scale(Math.max(0.6, L / n), s * 0.94); g.rotate(-Math.atan2(WRIST[1] - ARM[1], WRIST[0] - ARM[0])); g.drawImage(C.arm, -ARM[0], -ARM[1]); g.restore();
    g.translate(hx, hy); g.rotate(ga - v); g.scale(s, s); g.drawImage(C.hand, -PALM[0], -PALM[1]); g.restore();
    mitt.x = gx; mitt.y = gy;
  }
  function catcher(im, b, t) {
    let tx = ZN.x + 5, ty = ZN.y - 6, go = 0;
    if (b && b.mode === 'pitch') { const c = target(b.to); go = ease(cl(((t - b.t0) / b.dur - 0.4) / 0.35, 0, 1)); if (t - b.t0 > b.dur + 900) go = 0; tx = lp(tx, c[0], go); ty = lp(ty, c[1], go); }
    else if (S.aim && K.G.phase === 'aim') { tx += cl(S.aim.x, -1.4, 1.4) * 12; ty += S.aim.y * 8; }       // 고른 곳 쪽으로 미트를 살짝 대 줌
    // 가슴 앞으로 오는 공은 몸을 옮겨 두 손으로, 낮거나 멀리 오는 공은 팔을 뻗어서. 어느 쪽이든 글러브는 공이 온 바로 그 자리
    const c = b && b.mode === 'pitch' && go > 0 ? target(b.to) : null;
    if (c && (c[1] > 402 || Math.abs(c[0] - ZN.x) > 40)) return reach(im, c[0], c[1], c[0] < ZN.x - 5 ? -1 : 1, go, t);
    const s = CAT[2], mx = 6, my = 72, bx = tx - mx, need = CAT[1] - my - ty, sy = 1 + cl(need / 150, -0.1, 0.16) + 0.012 * Math.sin(t / 300), up = need - my * (sy - 1);
    dark(bx, CAT[1] - 1, 56, 0.32);
    if (up > 0.5) {                                     // 높은 공: 발은 땅에 둔 채 다리를 펴며 일어남 (그림을 무릎 아래에서 나눠 다리만 늘임)
      const [x0, w, h, mid] = KP.mitt, L = 112, r = 1 + up / (L * s * sy);
      g.save(); g.translate(bx, CAT[1]); g.scale(s, s * sy); g.save(); g.scale(1, r); g.drawImage(im, x0, h - L - 1, w, L + 1, -mid, -L - 1, w, L + 1); g.restore(); g.drawImage(im, x0, 0, w, h - L, -mid, -h - up / (s * sy), w, h - L); g.restore();
    } else pose(im, KP.mitt, bx, CAT[1] - up, s, { sy });
    mitt.x = tx; mitt.y = ty;
  }
  function umpire(im, b, t) {
    const d = b && b.mode === 'pitch' && b.done && (b.missSwing || b.inZone) ? t - b.t0 - b.dur - 130 : -1, on = d > 0 && d < 950, u = on ? back(cl(d / 160, 0, 1)) : 0;
    dark(UMP[0], UMP[1] - 1, 46, 0.3); pose(im, KP[on ? 'strike' : 'ump'], UMP[0], UMP[1], UMP[2], { sy: on ? 0.9 + 0.1 * u : 1 + 0.008 * Math.sin(t / 340) });
  }

  // ---------- 상대 타자 ----------
  // 네 자세(준비, 내딛기, 맞기, 마무리)를 이어서 휘둘러요. 맞기 그림의 방망이가 공 자리를 지나도록 몸을 옮기고 살짝 기울임
  const SW = { of: null, dx: 0, dy: 0, rot: 0, sy: 1 };
  function aimAt(to, miss) {
    if (SW.of === to) return; SW.of = to;
    const c = target(to), y = c[1] + (miss ? (c[1] > ZN.y ? -28 : 28) : 0), need = y - (BAT[1] - REACH[1]);
    SW.dx = cl(c[0] - (BAT[0] - REACH[0]), -62, 24); SW.sy = 1 - cl(need / REACH[1], -0.12, 0.1); SW.rot = cl(-(need - REACH[1] * (1 - SW.sy)) / REACH[0], -0.2, 0.2);
    SW.dy = need - REACH[1] * (1 - SW.sy) + REACH[0] * Math.sin(SW.rot);
  }
  function smear(a0, a1, al) {
    g.save(); g.translate(BAT[0] + SW.dx - 4, BAT[1] - 72 * SW.sy + SW.dy); g.scale(1, 0.34); g.lineWidth = 56;
    for (let i = 0; i < 6; i++) { g.strokeStyle = `rgba(255,248,225,${al * 0.16})`; g.beginPath(); g.arc(0, 0, 92, a0 + (a1 - a0) * i / 6, a1, a1 < a0); g.stroke(); }
    g.restore();
  }
  function batter3(b, t) {
    const o = { face: faceOf(K.curBat()), lift: 0 }, out = b && (b.mode === 'launch' || b.mode === 'foulpop');
    if (b && b.mode === 'pitch') { o.to = target(b.to); }       // 상대 타자도 치기 전에는 가만히
    if (S.batterPose === 'swing') {
      o.s = t - S.swingT0; if (out) { const d = Math.max(0, t - b.t0); o.s = CONTACT + (d < 60 ? d * 0.12 : d - 53); } else if (b && b.pending) o.s = Math.min(o.s, CONTACT);
      if (b && (out || b.mode === 'pitch')) { const c = target(out ? b.from : b.to); o.aim = [c[0], c[1] + (!out && b.missSwing ? (c[1] > ZN.y ? -28 : 28) : 0)]; }
    }
    K.kid.batter(b, t, o, 'obat');
  }
  function batter(im, b, t) {
    if (k3()) { try { return batter3(b, t); } catch (e) { K.kid.fail(e); } }
    const who = K.curBat(), F = faceOf(who), sk = F === 5 && sheet('pitch/skin');
    const one = (n, al, dx, dy, rot, sy) => al > 0 && pose(im, OP[n], BAT[0] + (dx || 0), BAT[1] + (dy || 0), BAT[2], { a: al, rot, sy, on: p => {
      if (sk) g.drawImage(sk, p[0], 0, p[1], p[2], -p[3], -p[2], p[1], p[2]);
      face(0, F, 0.7125, OF[n][0] - p[3], OF[n][1] - p[2], 0);
      if (n === 'stand') g.drawImage(im, 0, 0, 33, 260, -p[3], -p[2], 33, 260);       // 방망이는 얼굴보다 앞에
    } });
    dark(BAT[0] + 2, BAT[1] - 2, 62, 0.32);
    const sway = 0.012 * Math.sin(t / 380) + 0.006 * Math.sin(t / 167), sy = 1 + 0.008 * Math.sin(t / 330);
    if (S.batterPose !== 'swing') {
      return one('stand', 1, 0, 0, sway, sy);           // 치기 전에는 가만히 서 있음
    }
    const s = t - S.swingT0;
    if (b && b.mode === 'pitch') aimAt(b.to, b.missSwing); else if (b && (b.mode === 'launch' || b.mode === 'foulpop')) aimAt(b.from, false);
    if (s < 40) return one('stride', 1, 3 * s / 40, 0, 0.03 * s / 40);
    if (s < 84) { const u = (s - 40) / 44; one('stride', 1, lp(3, SW.dx * 0.7, u), 0, lp(0.03, -0.05, u)); return smear(-0.5, lp(-0.8, -2.6, u), u); }
    if (s < CONTACT + 45) { const u = cl((s - 84) / 41, 0, 1); one('hit', 1, SW.dx * lp(0.75, 1, u), SW.dy * u, lp(0.12, SW.rot, u), lp(1, SW.sy, u)); return smear(-1.2, lp(-2.6, -3.3, u), 1 - cl((s - CONTACT) / 45, 0, 1) * 0.6); }
    const f = s - CONTACT - 45, u = cl(f / 160, 0, 1), o = 1 - Math.pow(1 - u, 3);
    if (f < 90) smear(-3.1, lp(-3.4, -6.4, f / 90), 0.8 * (1 - f / 90));
    one('finish', 1, SW.dx * lp(1, 0.4, o), SW.dy * (1 - o), 0.06 * (1 - o) * Math.cos(u * 3), 1 - 0.03 * Math.sin(u * Math.PI));
  }

  // ---------- 던질 곳 ----------
  function zone(t, off) {
    const aiming = K.G.phase === 'aim', w = ZN.w * 1.12, h = ZN.h * 1.12, x = ZN.x - w, y = ZN.y - h, A = S.aim, beat = 0.72 + 0.2 * Math.sin(t / 130);
    S.aimRect = { x: px + x * ps, y: py + y * ps, w: w * 2 * ps, h: h * 2 * ps };
    if (off) return;
    g.fillStyle = aiming ? 'rgba(12,34,92,.34)' : 'rgba(12,34,92,.1)'; g.fillRect(x, y, w * 2, h * 2);
    if (A && A.inZone && A.cell != null) { const i = A.cell % 3, j = (A.cell / 3) | 0, cw = w * 2 / 3, ch = h * 2 / 3; g.fillStyle = `rgba(255,205,50,${aiming ? beat : 0.45})`; g.fillRect(x + cw * i + 1, y + ch * j + 1, cw - 2, ch - 2); }
    else if (A && !A.inZone && aiming) { g.fillStyle = `rgba(255,205,50,${beat})`; g.beginPath(); g.roundRect(A.x < 0 ? x - 24 : x + w * 2 + 5, y + h * 0.55, 19, h * 0.9, 4); g.fill(); }
    g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,24,66,.7)'; g.lineWidth = 5.5; g.strokeRect(x, y, w * 2, h * 2); g.strokeStyle = '#fff'; g.lineWidth = 2.6; g.strokeRect(x, y, w * 2, h * 2);
    g.globalAlpha = aiming ? 0.95 : 0.55; g.lineWidth = 1.3; g.beginPath(); for (let k = 1; k < 3; k++) { g.moveTo(x + w * 2 * k / 3, y); g.lineTo(x + w * 2 * k / 3, y + h * 2); g.moveTo(x, y + h * 2 * k / 3); g.lineTo(x + w * 2, y + h * 2 * k / 3); } g.stroke(); g.globalAlpha = 1;
  }

  function drawKT(t) {
    const W = K.W, H = K.H, b = S.ball, bg = sheet('pitch'), im = sheet('pitch/k'), op = sheet('pitch/' + oppIdx());
    layout();
    let m = b && (b.mode === 'launch' || b.mode === 'foulpop') ? cl(1 - (t - b.t0) / 300, 0, 1) * 9 : b && b.super && b.done ? cl(1 - (t - b.t0 - b.dur) / 320, 0, 1) * 10 : 0;
    // 공이 날아갈 때 홈 쪽으로 살짝 다가감
    const near = b && b.mode === 'pitch' ? ease(cl((t - b.t0) / b.dur, 0, 1)) * (1 - ease(cl((t - b.t0 - b.dur - 700) / 400, 0, 1))) : b ? 1 : 0, z = 1 + 0.07 * near;
    g.fillStyle = '#5f9b3c'; g.fillRect(0, 0, W, H); g.save();
    const cx = px + ZN.x * ps, cy = py + ZN.y * ps; g.translate(cx + (Math.random() - 0.5) * m * ps, cy + (Math.random() - 0.5) * m * ps); g.scale(z, z); g.translate(-cx, -cy);
    backdrop(bg, px, py, ps, W, H); g.translate(px, py); g.scale(ps, ps);
    umpire(im, b, t); catcher(im, b, t); zone(t, b && b.mode !== 'pitch');
    batter(op, b, t); pitcher(im, t);
    if (b && b.mode === 'pitch') drawPitch(b, t); else if (b && (b.mode === 'launch' || b.mode === 'foulpop')) drawOut(b, t);
    if (K.G.superArmed) { glow(PIT[0], 500, 210, '255,110,20', 0.22 + 0.08 * Math.sin(t / 90)); }
    g.restore();
  }
  K.ktAt = to => { const c = target(to); return { x: px + c[0] * ps, y: py + c[1] * ps }; };       // 시험용: 공이 갈 자리(화면 좌표)
  drawKT.ok = () => { if (!K.G || !K.OPP) return false; const a = [sheet('pitch'), sheet('pitch/k'), sheet('pitch/' + oppIdx())]; sheet('pitch/skin'); return a.every(Boolean); };
  SCENE.pitch = drawKT;

  // ===== 시작 화면 =====
  function drawMenu(t) {
    const W = K.W, H = K.H, im = sheet('start');
    if (W > H) { const s = Math.max(W / PW, Math.min(H / PH, W / 1180)), y = (H - PH * s) * 0.4; backdrop(im, (W - PW * s) / 2, y, s, W, H); }
    else {
      const s = Math.max(H / PH, W / 496), r = sheet('res'); g.drawImage(im, W / 2 - 713 * s, 0, PW * s, PH * s);       // 두 선수 사이의 가운데만
      if (r && W > 560) [['fists', 1 + 0.02 * Math.sin(t / 170), 0], ['wave', 1 + 0.012 * Math.sin(t / 300), 0], ['jump', 1, Math.abs(Math.sin(t / 280)) * 34]].forEach((k, i) => kid(r, k[0], W * (0.2 + i * 0.3), H * 0.982, H * 0.19, { sy: k[1], up: k[2] }));       // 아이패드 세로는 아래가 비어서 선수들을 세움
    }
    confetti(t, 26);
  }
  drawMenu.ok = () => !!sheet('start');
  SCENE.menu = drawMenu;
  // 색종이
  const PAPER = ['#ffd23f', '#ed1c24', '#ffffff', '#4fb8ff', '#6fe07a', '#ff8ad8'];
  function confetti(t, n) {
    const W = K.W, H = K.H;
    for (let i = 0; i < n; i++) {
      const r = Math.abs(Math.sin(i * 91.7) * 4375.5) % 1, v = 0.045 + r * 0.05, y = ((t * v + i * 137.5) % (H + 40)) - 20, x = ((i * 0.618) % 1) * W + Math.sin(t / 700 + i) * 22, a = t / (260 + r * 300) + i;
      g.save(); g.translate(x, y); g.rotate(a * 0.6); g.scale(1, Math.cos(a)); g.fillStyle = PAPER[i % 6]; g.fillRect(-6, -3.5, 12, 7); g.restore();
    }
  }

  // ===== 결과 화면 =====
  const RW = 238, RH = 352, RP = { jump: 0, wink: 1, cup: 2, sad: 3, fists: 4, wave: 5 };
  function kid(im, n, x, y, h, o) { const k = h / RH; dark(x, y - 3 * k, 74 * k * (o.up ? 0.8 : 1), 0.34); g.save(); g.translate(x, y - (o.up || 0) * k); g.rotate(o.rot || 0); g.scale(k, k * (o.sy || 1)); g.drawImage(im, RP[n] * RW, 0, RW, RH, -RW / 2, -RH, RW, RH); g.restore(); }
  function drawResult(t) {
    const W = K.W, H = K.H, im = sheet('res'), bg = sheet('pitch'), win = S.celebrate, lose = K.G && K.G.score.kt < K.G.score.opp, tall = H > W, small = !tall && H < 561, tv = document.body.classList.contains('tvOn');
    const s = Math.max(W / PW, H / PH); backdrop(bg, (W - PW * s) / 2, H - PH * s, s, W, H);
    g.fillStyle = win ? 'rgba(8,26,70,.22)' : 'rgba(8,22,60,.42)'; g.fillRect(0, 0, W, H);
    if (win) { fx('burst', W / 2, H * (tall ? 0.4 : 0.42), Math.max(W, H) * 0.62, 0.32 + 0.05 * Math.sin(t / 300), t / 5200, true); }
    const row = tall && K.$('againBtn').getBoundingClientRect().bottom, h = tall ? Math.max(90, Math.min(H * 0.3, W * 0.62, (H * 0.975 - row - 10) / 1.02)) : H * 0.5, y = H * (tall ? 0.975 : 0.965), hop = i => Math.abs(Math.sin(t / 260 + i)) * 46, br = i => 1 + 0.012 * Math.sin(t / 300 + i);
    const L = win ? [['cup', { sy: br(0) }], ['jump', { up: hop(0) }], ['wink', { sy: br(2), rot: 0.03 * Math.sin(t / 240) }]] : lose ? [['sad', { sy: br(0) }], ['fists', { sy: 1 + 0.022 * Math.sin(t / 170) }], ['wave', { sy: br(2) }]] : [['wave', { sy: br(0) }], ['fists', { sy: br(1) }], ['wink', { sy: br(2) }]];
    if (tall) [1, 0, 2].forEach((j, i) => kid(im, L[j][0], W * [0.18, 0.5, 0.82][i], y - (i === 1 ? 0 : h * 0.06), h * (i === 1 ? 1 : 0.9), L[j][1]));
    else { const e = Math.min(W * 0.15, h * 0.42); if (!(small && tv)) { kid(im, L[0][0], e, y, h, L[0][1]); kid(im, L[1][0], W - e, y, h, L[1][1]); } if (!small && W - 2 * e > 900) kid(im, L[2][0], W - e - h * 0.6, y - h * 0.04, h * 0.84, L[2][1]); }
    if (win) { confetti(t, 60); if (Math.random() < 0.02) K.fireworks(1); }
  }
  drawResult.ok = () => { const a = [sheet('res'), sheet('pitch')]; return a.every(Boolean); };
  SCENE.result = drawResult;
  ['start', 'pitch', 'pitch/k', 'res'].forEach(sheet);
})();
