// ===== 대타 · 투수 교체 · 슈퍼 차지 · 슈퍼볼 =====
(function () {
  'use strict';
  const K = window.__K;
  const $ = id => document.getElementById(id);
  let onPick = null, onCancel = null;

  // ---------- 고르기 창 ----------
  function openPicker(title, items, pick, cancel) {
    $('pickTitle').textContent = title;
    const list = $('pickList'); list.innerHTML = '';
    items.forEach(p => {
      const b = document.createElement('button');
      b.innerHTML = `<i>${p.no === '' ? '-' : p.no}</i><b></b><small></small>`;
      b.querySelector('b').textContent = p.name;
      b.querySelector('small').textContent = p.pos || '';
      b.onclick = () => { close(); pick(p); };
      list.appendChild(b);
    });
    onPick = pick; onCancel = cancel;
    $('picker').classList.add('on');
  }
  function close() { $('picker').classList.remove('on'); }
  $('pickClose').onclick = () => { close(); if (onCancel) onCancel(); };

  function pause() { K.clearTimers(); K.stopMusic(); try { speechSynthesis.cancel(); } catch (e) {} K.G.phase = 'menu'; K.S.ball = null; }

  // ---------- 대타 ----------
  $('pinchBtn').addEventListener('click', () => {
    const G = K.G; if (!G || !G.top) return;
    pause();
    G.usedBench = G.usedBench || new Set();
    const inLine = new Set(K.KT_LINE.map(p => p.name));
    const items = KT_BENCH.filter(p => !inLine.has(p.name) && !G.usedBench.has(p.name));
    const slot = G.bat.kt % 9;
    openPicker(`대타 고르기 · ${slot + 1}번 ${K.KT_LINE[slot].name} 대신`, items, p => {
      G.usedBench.add(K.KT_LINE[slot].name); G.usedBench.add(p.name);
      K.setLineup(slot, p);
      K.banner('대타!', p.name, `No.${p.no} · ${p.pos}`, 1800);
      K.say(`대타! ${p.name}!`, true);
      K.later(1600, K.startPA);
    }, () => K.startPA());
  });

  // ---------- 투수 교체 ----------
  $('changeBtn').addEventListener('click', () => {
    const G = K.G; if (!G || G.top) return;
    const fresh = G.balls + G.strikes === 0;
    pause();
    const cur = K.curPit();
    openPicker('KT 투수 교체', KT_PITCHERS.filter(p => p.name !== cur.name), p => {
      K.setKTPitcher(p); G.pc.kt = 0; K.hud();
      K.banner('투수 교체', p.name, p.no !== '' ? `No.${p.no}` : '', 1800);
      K.say(`KT 위즈 투수 교체! ${p.name}!`, true);
      K.later(1900, fresh ? K.startPA : K.nextPitch);
    }, () => (fresh ? K.startPA() : K.nextPitch()));
  });

  // ---------- 슈퍼 차지 (안현민·힐리어드) ----------
  $('chargeBtn').addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    const G = K.G; if (!G || !G.top || G.chargeUsed || !K.isSuper(K.curBat())) return;
    G.charge = !G.charge;
    if (G.charge) { K.pop('⚡ 슈퍼 차지!', 'gold'); K.say('슈퍼 차지! 맞히면 무조건 홈런!', true); K.beep(523, 0.1, 'triangle', 0.15); K.beep(1046, 0.25, 'triangle', 0.15, 0.1); K.S.chargeT0 = performance.now(); }
    K.updateSideBtns();
  });

  // ---------- 슈퍼볼 (타자 한 명당 한 번) ----------
  $('superBtn').addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    const G = K.G; if (!G || G.top || G.superUsed) return;
    G.superArmed = !G.superArmed;
    K.hint(G.superArmed ? '🔥 슈퍼볼 준비! 던지기 버튼을 눌러요' : '');
    K.beep(G.superArmed ? 880 : 440, 0.08, 'sawtooth', 0.08);
    K.updateSideBtns();
  });

  // 버튼 표시 상태는 자주 갱신
  setInterval(() => { if (K.G && !K.G.over) K.updateSideBtns(); }, 250);
})();
