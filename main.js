// ===== 시작 화면 · 입력 · 매 프레임 =====
(function () {
  'use strict';
  const K = window.__K;
  const { S, $ } = K;

  // ---------- 시작 화면 ----------
  function buildStart() {
    const g = $('teamGrid'); g.innerHTML = '';
    TEAMS.forEach(t => {
      const b = document.createElement('button');
      b.className = 'team';
      b.innerHTML = `<i style="background:${t.c1};border-color:${t.c2}"></i><span>${t.name}</span>`;
      b.onclick = () => {
        K.selTeam = t;
        document.querySelectorAll('.team').forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
        $('startBtn').disabled = false; $('startBtn').textContent = 'PLAY BALL!';
        const cap = $('oppCap');
        cap.style.setProperty('--c1', t.c1); cap.style.setProperty('--c2', t.c2);
        cap.textContent = t.logo; $('oppName').textContent = t.name;
        K.beep(660, 0.06, 'square', 0.06);
      };
      g.appendChild(b);
    });
  }
  function begin(team, lg) {                            // lg = 리그 경기면 { title, noTie }
    K.unlock();
    K.hush(); K.bedOn();
    K.call(true, 'game_start');
    K.newGame(team); if (lg) Object.assign(K.G, { league: true, title: lg.title, noTie: lg.noTie, tag: lg.tag }); if (K.leagueButtons) K.leagueButtons(!!lg);
    K.show('game');
    K.resize();
    K.startHalf();
  }
  // 하던 경기를 이어서 (d = flow.js의 keep이 저장해 둔 것)
  K.resume = d => {
    K.unlock(); K.hush(); K.bedOn();
    K.selTeam = TEAMS[d.opp]; K.loadGame(K.selTeam, d); K.leagueButtons(!!d.g.league);
    K.show('game'); K.resize(); K.goOn(d);
  };
  // ---------- 전체화면 ----------
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); CLOCK.cancel(toast.t); toast.t = CLOCK.later(() => el.classList.remove('on'), 5000); }
  K.toast = toast;
  function goFull(silent) {
    try {
      if (fsEl()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      const el = document.documentElement, fn = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!fn) throw new Error('no');
      const p = fn.call(el);
      if (p && p.catch) p.catch(() => { if (!silent) toast('여기서는 전체화면이 막혀 있어요. 사파리 주소창 왼쪽 가가(ᴀA) → 도구 막대 가리기를 눌러 보세요.'); });
    } catch (e) { if (!silent) toast('여기서는 전체화면이 막혀 있어요. 사파리 주소창 왼쪽 가가(ᴀA) → 도구 막대 가리기를 눌러 보세요.'); }
  }
  $('fsBtn').onclick = () => goFull(false);
  $('startBtn').onclick = () => { if (!fsEl()) goFull(true); K.selTeam && begin(K.selTeam); };
  $('setBtn').onclick = () => { K.unlock(); SET.open(); };
  K.begin = begin; K.quiet = () => quiet(); K.goFull = both => { if (both) goFull(false); else if (!fsEl()) goFull(true); };
  $('againBtn').onclick = () => { if (K.G && K.G.league) { if (K.leagueFilm()) return K.ending(); quiet(); K.openLeague(); } else begin(K.selTeam); };
  function quiet() { K.clearTimers(); K.stopMusic(); K.hush(); K.bedOff(); S.celebrate = false; }
  $('homeBtn').onclick = () => {
    K.clearTimers(); K.stopMusic();
    K.hush(); K.bedOff();
    S.celebrate = false;
    K.show('start');
  };

  // ---------- 입력 ----------
  $('swingBtn').addEventListener('pointerdown', e => { e.preventDefault(); K.onSwing(); });
  $('buntBtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); K.onBunt(); });
  $('stealBtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); K.onSteal(); });
  // 난이도 선택
  function showDiff() { document.querySelectorAll('.diff [data-d]').forEach(b => b.classList.toggle('sel', b.dataset.d === K.diff())); showGuide(); }
  // 어려움에서만 고르는 '공 자리 표시' (스트라이크 존과 공이 오는 자리의 동그라미)
  function showGuide() { document.querySelectorAll('[data-guide]').forEach(b => { b.hidden = K.diff() !== 'hard'; b.textContent = K.guide() ? '공 자리 표시: 보임' : '공 자리 표시: 안 보임'; b.setAttribute('aria-pressed', K.guide()); }); }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-guide]'); if (b) { K.setGuide(!K.guide()); showGuide(); K.beep(660, 0.05, 'square', 0.06); } });
  K.showDiff = showDiff;
  document.querySelectorAll('#diffSel button').forEach(b => b.onclick = () => { K.setDiff(b.dataset.d); showDiff(); K.beep(660, 0.05, 'square', 0.06); });
  showDiff();
  $('throwBtn').addEventListener('click', () => K.doThrow());
  K.cv.addEventListener('pointerdown', e => {
    const G = K.G;
    if (!G || G.over || !$('game').classList.contains('on')) return;
    if (G.top && S.view === 'bat') { K.onSwing(); return; }
    if (!G.top && G.phase === 'aim' && S.aimRect) {
      const r = S.aimRect, x = e.clientX, y = e.clientY;
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        const i = Math.min(2, Math.floor((x - r.x) / (r.w / 3))), j = Math.min(2, Math.floor((y - r.y) / (r.h / 3)));
        const cell = j * 3 + i;
        K.pickAim({ inZone: true, x: (i - 1) * 0.75, y: (j - 1) * 0.75, cell });
      } else if (y > r.y - r.h * 0.3 && y < r.y + r.h * 1.3 && (x < r.x || x > r.x + r.w)) {
        K.pickAim({ inZone: false, x: x < r.x ? -1.6 : 1.6, y: 0, cell: 9 });
      }
    }
  });
  window.addEventListener('keydown', e => {
    if (CLOCK.on || !$('game').classList.contains('on')) return;
    if (e.code === 'Space') { e.preventDefault(); K.onSwing(); }
    if (e.code === 'Enter') K.doThrow();
  });

  // ---------- 매 프레임 ----------
  let seenW = 0, seenH = 0, drawn = 0;
  function frame() {
    if (CLOCK.on && seenW === K.W && seenH === K.H) return requestAnimationFrame(frame);       // 일시정지: 마지막 그림 그대로
    seenW = K.W; seenH = K.H;
    const t = performance.now();
    const G = K.G;
    const inGame = $('game').classList.contains('on');
    const tv = $('cheerTV'), end = $('result').classList.contains('on'), fin = $('ending').classList.contains('on');
    if (!inGame && !fin && t - drawn < 30) return requestAnimationFrame(frame); drawn = t; K.load.frame(inGame);      // 첫 화면과 결과 화면은 1초에 30장만
    document.body.classList.toggle('tvOn', !!(tv && tv.classList.contains('on')));      // 응원 창이 켜져 있으면 글자 자리를 비켜 줌
    document.body.classList.toggle('endView', end || fin);
    document.body.classList.toggle('flat', !!(K.art2d && K.art2d.usable(end ? 'result' : 'menu')));       // 시작·결과 화면도 그림으로
    $('game').classList.toggle('fieldView', S.view === 'field');
    $('game').classList.toggle('aimView', $('pitchUI').classList.contains('on'));
    document.body.classList.toggle('art2d', !!(G && inGame && K.art2d && K.art2d.usable(S.view)));
    try {
      if (!G || !inGame) K.render3d(t, fin ? 'final' : end ? 'result' : 'menu');
      else {
        const b = S.ball;
        if (b && b.mode === 'pitch' && !b.resolved && !b.pending && t - b.t0 >= b.dur + (G.top ? (K.motionHold || 0) : 0)) K.ballArrived(b);
        K.render3d(t, S.view);
        $('swingBtn').classList.toggle('ready', !!(b && b.mode === 'pitch' && !b.done && G.top));
        $('game').classList.toggle('fieldView', S.view === 'field' || S.view === 'intro');
        $('game').classList.toggle('introView', S.view === 'intro' && G.phase === 'intro');
        $('game').classList.toggle('walkWide', !!(K.art2d && K.art2d.walkWide()));
      }
    } catch (e) { console.error(e); }
    requestAnimationFrame(frame);
  }

  buildStart();
  K.resize();
  requestAnimationFrame(frame);
})();
