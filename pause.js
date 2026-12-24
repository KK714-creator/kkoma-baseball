// ===== 일시정지와 나가기, 하던 경기 이어서 하기 =====
(function () {
  'use strict';
  const K = window.__K, { $, S } = K, box = $('pause');
  const playing = () => !!K.G && !K.G.over && $('game').classList.contains('on');
  const where = d => `${d.g.inning}회 ${d.g.top ? '초' : '말'} · KT ${d.g.score.kt} : ${d.g.score.opp} ${TEAMS[d.opp].name.split(' ')[0]}`;
  K.where = where;

  function open() {
    if (CLOCK.on || !playing()) return;
    CLOCK.pause(); K.hold(true); K.cheer.hold(true);
    const G = K.G; $('pzInfo').textContent = `${G.title ? G.title + ' · ' : ''}${where({ g: G, opp: TEAMS.findIndex(t => t.name === K.OPP.name) })}`;
    $('pzOut').textContent = G.league ? '리그로 나가기' : '처음으로 나가기';
    K.showDiff(); document.body.classList.add('paused'); box.classList.add('on'); $('pzGo').focus({ preventScroll: true });
  }
  function close() { box.classList.remove('on'); document.body.classList.remove('paused'); }
  function go() { if (!box.classList.contains('on')) return; close(); CLOCK.resume(); K.hold(false); K.cheer.hold(false); }
  // 나가도 하던 경기는 저장돼 있음 (flow.js의 keep이 공 하나마다, 타자마다 저장)
  function leave() {
    const G = K.G, lg = G.league, b = S.ball;
    K.quiet(); G.over = true; if (b) b.resolved = b.done = true; S.ball = null; S.runners = [];
    $('picker').classList.remove('on'); close(); CLOCK.resume(); K.hold(false);
    if (lg) K.openLeague(); else { K.show('start'); K.showPlay(); }
  }
  $('pauseBtn').onclick = open; $('pzGo').onclick = go; $('pzOut').onclick = leave; $('pzFull').onclick = () => K.goFull(true);
  window.addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') { if (CLOCK.on) go(); else open(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) open(); });      // 다른 앱에 다녀오면 멈춰서 기다림

  // ---------- 처음 화면의 '이어서 하기' ----------
  K.showPlay = () => {
    const d = K.saved('one'), b = $('resumeBtn'); b.hidden = !d; if (d) b.innerHTML = `▶ 이어서 하기<span>&nbsp;(${where(d)})</span>`;
  };
  $('resumeBtn').onclick = () => { const d = K.saved('one'); if (d) { K.goFull(); K.resume(d); } else K.showPlay(); };
  $('homeBtn').addEventListener('click', K.showPlay); K.showPlay();
  K.pause = { open, go, leave };
})();
