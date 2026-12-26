// ===== 일시정지 시계: 멈춘 동안에는 게임 속 시간과 예약해 둔 일이 모두 그대로 서 있어요 =====
// 게임은 어디서나 performance.now, setTimeout, setInterval로 시간을 재기 때문에, 가장 먼저 불러서 셋을 감싸 둠
(function () {
  'use strict';
  const real = performance.now.bind(performance), ST = window.setTimeout.bind(window), CT = window.clearTimeout.bind(window), SI = window.setInterval.bind(window);
  let off = 0, at = 0, n = 1e9;                          // off = 지금까지 멈춰 있던 시간, at = 멈춘 때(0이면 가는 중)
  const T = new Map(), arm = x => { x.t0 = real(); x.h = ST(x.run, x.left); };
  performance.now = () => (at || real()) - off;
  window.setTimeout = (fn, ms, ...a) => {
    if (typeof fn !== 'function') return ST(fn, ms);
    const id = ++n, x = { left: Math.max(0, +ms || 0), h: 0, run: () => { T.delete(id); fn(...a); } };
    T.set(id, x); if (!at) arm(x); return id;
  };
  window.clearTimeout = id => { const x = T.get(id); if (x) { CT(x.h); T.delete(id); } else CT(id); };
  window.setInterval = (fn, ms, ...a) => SI(typeof fn === 'function' ? () => { if (!at) fn(...a); } : fn, ms);
  window.CLOCK = {
    get on() { return !!at; }, real, later: ST, cancel: CT,     // later: 멈춘 동안에도 가는 예약 (안내 글씨용)
    pause() { if (at) return; at = real(); T.forEach(x => { CT(x.h); x.left = Math.max(0, x.left - (at - x.t0)); }); },
    resume() { if (!at) return; off += real() - at; at = 0; T.forEach(arm); }
  };
})();
