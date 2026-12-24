// ===== 우승 장면: 밤 경기장에 선수들이 달려와 트로피를 함께 들어요 (약 30초, 건너뛸 수 있음) =====
(function () {
  'use strict';
  const K = window.__K, { S, $, ctx: g } = K, { cl, lp, ease, back, sheet, faceOf, fx, glow, star, SCENE } = K.a2;
  const PW = 1600, PH = 900, IN = 1600, UP = 5600, TOP = 7400, CARDS = 9200, EACH = 3300;
  let t0 = 0, crew = [], cards = [], fired = {};

  // ---------- 나올 사람과 글 ----------
  const avg = b => b.ab ? LG.fmt(b.h / b.ab) : '-';
  const kt = f => Object.values(f).filter(x => x.t === 0);
  function cast() {
    const L = LG.L, R = SET.roster(), B = kt(L.bat).sort((a, b) => (b.h + b.hr * 2 + b.rbi) - (a.h + a.hr * 2 + a.rbi)), P = kt(L.pit).sort((a, b) => b.k - a.k);
    const line = R.slice(0, 9).map((p, i) => ({ ...p, key: 'kt' + i })), find = n => line.find(p => p.name === n) || { name: n };
    const mvp = B[0] ? find(B[0].n) : line[0], ace = P[0] ? { name: P[0].n } : { ...R[9] }, rest = line.filter(p => p.name !== mvp.name);
    crew = [mvp, ace, ...rest.slice(0, 7)].map(p => faceOf(p)); return { L, B, P, mvp, ace, line };
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  function write() {
    const { L, B, P } = cast(), T = LG.table().find(t => t.i === 0), C = [], ks = L.post ? L.post.log.filter(x => x.a === 0 || x.b === 0) : [];
    C.push(`<small>정규 시즌</small><b>${T.w}승 ${T.l}패${T.d ? ` ${T.d}무` : ''}</b><p>${T.rank}등으로 가을 야구에 나갔어요</p>`);
    LG.STAGE.forEach((n, s) => { const l = ks.filter(x => x.s === s); if (l.length) C.push(`<small>${n}</small><b>${l.map(x => x.a === 0 ? `${x.x} : ${x.y}` : `${x.y} : ${x.x}`).join(' &nbsp; ')}</b><p>${esc(LG.team(l[0].a || l[0].b).name)}를 이겼어요!</p>`); });
    if (B[0]) C.push(`<small>최고의 타자</small><b>${esc(B[0].n)}</b><p>타율 ${avg(B[0])} · 안타 ${B[0].h}개 · 홈런 ${B[0].hr}개</p>`);
    if (P[0]) C.push(`<small>최고의 투수</small><b>${esc(P[0].n)}</b><p>삼진 ${P[0].k}개</p>`);
    C.push(`<small>함께 뛴 선수들</small><p class="names">${[...B, ...P].slice(0, 14).map(b => `<span>${esc(b.n)}</span>`).join('')}</p>`);
    C.push('<small>그리고</small><b>응원해 준 우리 모두!</b><p>고마워요! 최고의 팬이에요!</p>'); cards = C;
  }

  // ---------- 시작과 끝 ----------
  K.ending = () => {
    LG.load(); if (!LG.L || !LG.L.post || LG.L.post.champ !== 0) return; K.clearTimers(); K.stopMusic(); K.hush(); write(); t0 = performance.now(); fired = {}; lite = false; slow = 0; was = t0; S.celebrate = true;
    $('endSmall').textContent = `${LG.L.season}번째 시즌`; $('endBig').textContent = 'KT 위즈 우승!'; $('endCard').className = ''; $('endCard').innerHTML = ''; $('ending').className = 'screen'; K.show('ending'); K.bedOn();
  };
  const last = () => CARDS + cards.length * EACH;
  $('endSkip').onclick = () => { t0 = Math.min(t0, performance.now() - last()); };
  const leave = f => { K.quiet(); f(); };
  $('endNext').onclick = () => leave(K.openLeague);
  $('endHome').onclick = () => leave(() => K.show('start'));
  const once = (k, on, f) => { if (on && !fired[k]) { fired[k] = 1; f(); } };

  function script(e) {                                  // e = 시작한 뒤 흐른 시간
    const end = e >= last(), n = Math.floor((e - CARDS) / EACH), el = $('ending');
    once('a', e > 500, () => { if (e < 3000) { K.fanfare(); K.crowd(3, 0.3); } });
    once('b', e > 2000, () => { if (e < 5000) K.call(true, ['win1', 'win2']); });
    once('c', e > TOP - 300, () => { K.fanfare(); K.crowd(3, 0.35); K.cheer.chant('win'); });
    el.classList.toggle('t1', e > 500); el.classList.toggle('t2', e > CARDS - 500 && !end); el.classList.toggle('done', end);
    if (!end && n >= 0 && fired.card !== n) { fired.card = n; const c = $('endCard'); c.className = ''; c.innerHTML = cards[n]; void c.offsetWidth; c.className = 'on'; }
    once('z', end, () => { $('endCard').className = ''; K.crowd(3, 0.25); });
  }

  // ---------- 그림 ----------
  // 화면이 넓으면 여덟 명, 좁으면 네 명. [x, y, 달려올 때 시작하는 x, 늦게 출발하는 정도]
  const WIDE = [[655, 850, 420, 0], [945, 850, 1180, 80], [470, 812, 160, 260], [1130, 812, 1440, 330], [290, 836, -20, 420], [1310, 836, 1620, 480], [130, 800, -200, 620], [1470, 800, 1800, 680]];
  const TALL = [[655, 778, 560, 0], [945, 778, 1040, 80], [545, 700, 300, 300], [1055, 700, 1300, 380]];
  const SPARK = ['255,210,90', '255,110,110', '130,210,255', '255,255,255', '150,255,160'];
  function firework(t, W, H, sky) {                     // 정해진 시각마다 하나씩 터지는 불꽃
    for (let j = 0; j < 3; j++) {
      const T = 1500 + j * 370, n = Math.floor(t / T), u = t / T - n, r = i => Math.abs(Math.sin((n * 7 + j * 31 + i) * 91.7) * 4375.5) % 1; if (u > 0.92) continue;
      const x = W * (0.08 + 0.84 * r(1)), y = sky * (0.12 + 0.62 * r(2)), R = Math.min(W, H) * (0.12 + 0.13 * r(3)), k = 1 - Math.pow(1 - Math.min(1, u * 1.35), 3), a = Math.pow(1 - u / 0.92, 1.2), c = SPARK[(n + j) % 5];
      g.save(); g.globalCompositeOperation = 'lighter'; glow(x, y, R * (0.5 + k), c, 0.32 * a); g.strokeStyle = `rgba(${c},${a})`; g.lineCap = 'round'; g.lineWidth = Math.max(1.5, R * 0.024);
      for (let i = 0; i < 26; i++) { const q = i * Math.PI / 13 + r(4), v = R * (0.72 + 0.28 * r(10 + i)), dx = Math.cos(q), dy = Math.sin(q), drop = R * 0.3 * u * u; g.beginPath(); g.moveTo(x + dx * v * k * 0.72, y + dy * v * k * 0.72 + drop * 0.7); g.lineTo(x + dx * v * k, y + dy * v * k + drop); g.stroke(); }
      g.restore();
    }
  }
  function confetti(t, n, W, H, a) {
    const C = ['#ffd23f', '#ed1c24', '#ffffff', '#4fb8ff', '#6fe07a', '#ff8ad8']; g.save(); g.globalAlpha = a;
    for (let i = 0; i < n; i++) { const r = Math.abs(Math.sin(i * 91.7) * 4375.5) % 1, v = 0.05 + r * 0.07, y = ((t * v + i * 137.5) % (H + 40)) - 20, x = ((i * 0.618) % 1) * W + Math.sin(t / 700 + i) * 26, q = t / (260 + r * 300) + i; g.save(); g.translate(x, y); g.rotate(q * 0.6); g.scale(1, Math.cos(q)); g.fillStyle = C[i % 6]; g.fillRect(-6, -3.5, 12, 7); g.restore(); }
    g.restore();
  }
  let ray = null;
  function rays(x, y, R, t, a) {                        // 트로피 뒤에서 돌아가는 빛줄기 (한 번만 그려 두고 돌림)
    if (a <= 0) return;
    if (!ray) {
      ray = document.createElement('canvas'); ray.width = ray.height = 512; const q = ray.getContext('2d'); q.translate(256, 256); const c = q.createRadialGradient(0, 0, 12, 0, 0, 256); c.addColorStop(0, 'rgba(255,226,130,.55)'); c.addColorStop(1, 'rgba(255,190,60,0)'); q.fillStyle = c;
      for (let i = 0; i < 14; i++) { const b = i * Math.PI / 7, w = 0.09 + 0.04 * Math.sin(i * 2); q.beginPath(); q.moveTo(0, 0); q.arc(0, 0, 256, b - w, b + w); q.fill(); }
    }
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, a); g.translate(x, y); g.rotate(t / 5200); g.drawImage(ray, -R, -R, R * 2, R * 2); g.restore();
  }
  // 기기가 힘들어하면(1초에 22장도 못 그리면) 선수 수와 효과를 줄임
  let lite = false, was = 0, slow = 0;
  function pace(t) { const d = t - was; was = t; if (d > 0 && d < 400) slow = slow * 0.94 + d * 0.06; if (slow > 45 && t - t0 > 1200) lite = true; }
  function draw(t) {
    const e = t - t0, W = K.W, H = K.H, tall = W / H < 1.15, bg = sheet('finale'), A = (tall ? TALL : WIDE).slice(0, lite ? 4 : 9); script(e); pace(t);
    // 좁은 화면은 가운데 560칸, 넓은 화면은 폭에 맞춤. 땅은 늘 아래에 붙임
    const s0 = Math.max(W / PW, H / PH), s = tall ? Math.max(W / 640, 0.001) : s0, zoom = 1 + 0.05 * ease(cl((e - UP) / 3000, 0, 1)), z = s * zoom, ox = W / 2 - 800 * z, oy = H - PH * z + (tall ? H * 0.02 : 0);
    const b = tall ? s0 * zoom : z; g.fillStyle = '#071534'; g.fillRect(0, 0, W, H); if (bg) g.drawImage(bg, W / 2 - 800 * b, H - PH * b, PW * b, PH * b); g.fillStyle = 'rgba(5,14,44,.2)'; g.fillRect(0, 0, W, H);
    if (e > 900) firework(t, W, H, H * (tall ? 0.5 : 0.46));
    // 트로피: 땅에서 빛나다가 떠올라 두 선수 손으로
    const u = ease(cl((e - UP) / (TOP - UP), 0, 1)), up = 2.12 * u, k = cl((e - UP - 900) / 700, 0, 1), pump = e > TOP ? 0.1 * Math.sin((e - TOP) / 190) : 0, cy = A[0][1];
    const c = { at: [800, cy], up: up + pump, z: lp(0.9, 0.5, u), k, a: cl(e / 500, 0, 1), s: lp(1.15, 1, u), spin: 0 }, px = 0.98 * (cy - 452) / 4, tx = W / 2, ty = oy + (cy - (up + 1.05) * px) * z, R = px * z;
    rays(tx, ty, R * (e > TOP ? 5.6 : 3.4), t, cl(e / 900, 0, 1) * (0.7 + 0.3 * Math.sin(t / 260))); if (!lite) fx('burst', tx, ty, R * 3.4 * back(cl((e - TOP + 200) / 500, 0, 1)), e > TOP - 200 ? 0.35 + 0.08 * Math.sin(t / 300) : 0, t / 5200, true);
    const crewNow = A.map((q, i) => {
      const d = cl((e - IN - q[3] * 2) / 2300, 0, 1), m = 1 - Math.pow(1 - d, 1.6), far = 545, x = lp(q[2] * 0.5 + 400, q[0], m), y = lp(far, q[1], m), run = d <= 0 ? 0 : d < 1 ? 1 - ease(cl((d - 0.86) / 0.14, 0, 1)) : 0, lead = i < 2, on = e > IN + q[3] * 2;
      const cheer = lead ? cl((e - TOP + 100) / 350, 0, 1) : cl((e - 4300 - q[3]) / 350, 0, 1) * (e < TOP - 200 ? 0.55 + 0.45 * Math.sin(t / 300 + i) : 1), hop = e > TOP ? Math.abs(Math.sin((t + (lead ? 0 : i * 170)) / 270)) * (lead ? 16 : 40) : 0;
      return { on, id: '우승' + i, face: crew[i] || 0, x, y, run, turn: run * (x < q[0] ? 22 : -22) + (lead ? (i ? -9 : 9) * (1 - run) : 0), cheer, up: hop, kind: 0, hold: lead ? (i ? -1 : 1) : 0 };
    }).filter(p => p.on).sort((a, b) => a.y - b.y);
    g.save(); g.translate(ox, oy); g.scale(z, z); const L = -ox / z, T = -oy / z; let ok = K.kid && K.kid.ok();
    if (ok) try { K.kid.party(crewNow, c, t, [Math.max(L, -120), Math.max(T, 160), Math.min((W - ox) / z, 1720), Math.min((H - oy) / z, 925)]); } catch (err) { K.kid.fail(err); ok = false; }
    g.restore(); if (!ok) flat(t, e, W, H, tall);
    if (e > 300) for (let i = 0; i < 5; i++) { const q = (t / 900 + i * 0.37) % 1, r = R * 0.34 * Math.sin(q * Math.PI), a = i * 2.4 + Math.floor(t / 900 + i * 0.37) * 1.7; if (r > 1) star(tx + Math.cos(a) * R * 0.75, ty + Math.sin(a) * R * 0.95, 4, r * 0.16, r, 0, '#fff'); }
    if (e > TOP - 200) confetti(t, tall || lite ? 60 : 120, W, H, cl((e - TOP + 200) / 600, 0, 1));
    const f = e < 900 ? 1 - e / 900 : 0, w = 1 - Math.abs(e - TOP) / 260; if (f > 0) { g.fillStyle = `rgba(0,0,0,${f})`; g.fillRect(0, 0, W, H); } if (w > 0) { g.fillStyle = `rgba(255,248,220,${0.6 * w})`; g.fillRect(0, 0, W, H); }
  }
  // 3D를 못 쓰는 기기: 받은 그림으로 (트로피를 든 아이와 친구들)
  function flat(t, e, W, H, tall) {
    const im = sheet('res'); if (!im) return; const h = tall ? Math.min(H * 0.4, W * 0.8) : H * 0.56, y = H * 0.97, m = ease(cl((e - IN) / 1800, 0, 1));
    const one = (n, x, k, up) => { const q = h * k / 352; g.drawImage(im, n * 238, 0, 238, 352, x - 119 * q, y - (352 + up) * q, 238 * q, 352 * q); };
    if (!tall) { one(5, lp(-W * 0.3, W * 0.13, m), 0.86, 0); one(4, lp(W * 1.3, W * 0.87, m), 0.86, 0); } one(0, lp(-W * 0.2, W * (tall ? 0.18 : 0.3), m), tall ? 0.72 : 0.92, Math.abs(Math.sin(t / 260)) * 40); one(1, lp(W * 1.2, W * (tall ? 0.82 : 0.7), m), tall ? 0.72 : 0.92, 0); if (e > 1200) one(2, W / 2, back(cl((e - 1200) / 500, 0, 1)), 0);
  }
  draw.ok = () => { sheet('finale'); sheet('res'); return true; };
  SCENE.final = draw;
})();
