// ===== 기기가 힘들어하는지 살피기 · 멈춤 기록 =====
// 경기 중 6초 넘게 화면이 느리면 그림을 조금 작게 그리고 카메라도 덜 자주 봄. 갑자기 꺼지거나 멈춘 적이 있으면 바로 앞의 상태를 남겨 둠(이 기기에만)
(function () {
  'use strict';
  const K = window.__K, now = CLOCK.real, BOX = 'kidball.box', OLD = 'kidball.box.last';
  let cam = 0, avg = 17, worst = 0, bad = 0, last = 0, put = 0; const born = now();
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const b = read(BOX, null); if (b && !b.end) try { localStorage.setItem(OLD, JSON.stringify([b, ...read(OLD, [])].slice(0, 5))); } catch (e) {}      // 지난번에 제대로 끝나지 않았음
  function note(end) {
    const G = K.G, S = K.S, on = document.getElementById('game').classList.contains('on'), c = K.gl3 && K.gl3.domElement;
    const o = { at: Date.now(), min: Math.round((now() - born) / 6000) / 10, view: on ? S.view + '/' + (G && G.phase) : (document.querySelector('.screen.on') || {}).id, inn: on && G ? G.inning + (G.top ? '초' : '말') + (G.league ? ' 리그' : '') : '', ms: Math.round(avg), worst: Math.round(worst), cam: K.motionLagNow ? Math.round(cam) : 0, slow: L.slow, cv: K.cv.width + 'x' + K.cv.height, gl: c ? c.width + 'x' + c.height : '' };
    if (end) o.end = 1; try { localStorage.setItem(BOX, JSON.stringify(o)); } catch (e) {}
  }
  const L = K.load = {
    slow: 0,
    cam(ms) { cam += (ms - cam) * 0.1; },
    frame(play) {                                        // 화면을 한 장 그릴 때마다. play = 경기 중
      const t = now(), d = t - last; last = t; if (d > 1500 || document.hidden) return;
      avg += (Math.min(d, 200) - avg) * 0.05; worst = Math.max(worst, d); bad = !play ? 0 : avg > 48 ? bad + d : Math.max(0, bad - d * 2);      // 처음 불러올 때 잠깐 느린 것은 세지 않음
      if (bad > 6000 && !L.slow) { L.slow = 1; K.resize(); }
      if (t - put > 5000) { put = t; note(); worst = 0; }
    },
    last: () => read(OLD, [])
  };
  document.addEventListener('visibilitychange', () => { last = 0; note(document.hidden); });
  window.addEventListener('pagehide', () => note(true));
})();
