// ===== 중계석: 캐스터 + 해설위원 음성 =====
// K.call(급한지, '멘트id', ['아무거나', '하나'], {t:'자동 음성으로 읽을 글'}, ...)
(function () {
  'use strict';
  const K = window.__K;
  const CTX = window.AudioContext || window.webkitAudioContext;
  let bin = null, q = [], cur = null, seq = 0, bed = null;
  const dec = {};
  const got = fetch('sounds/voice.bin?v=1226a').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => { bin = b; }).catch(() => {});

  const one = a => a[(Math.random() * a.length) | 0];
  const lastPick = {};
  function pick(x) {                       // 같은 멘트가 연달아 나오지 않게
    if (!Array.isArray(x)) return x;
    const k = x.join(), pool = x.filter(i => i !== lastPick[k]);
    return (lastPick[k] = one(pool.length ? pool : x));
  }
  const text = i => typeof i === 'string' ? (VOX[i] ? VOX[i][2] : '') : i.t;
  function load(i) {
    if (dec[i]) { const p = dec[i]; delete dec[i]; return dec[i] = p; }
    const old = Object.keys(dec); if (old.length > 30) delete dec[old[0]];      // 풀어 둔 말은 요즘 쓴 30개만 간직
    const v = VOX[i], ac = K.audioCtx();
    if (!v || !ac) return Promise.reject();
    if (!bin) return Promise.race([got, new Promise(r => setTimeout(r, 5000))]).then(() => bin ? load(i) : Promise.reject());      // 아직 받는 중이면 잠깐 기다림
    return (dec[i] = new Promise((res, rej) => {
      const p = ac.decodeAudioData(bin.slice(v[0], v[0] + v[1]), res, rej);
      if (p && p.catch) p.catch(rej);
    }).catch(e => { delete dec[i]; throw e; }));
  }
  function stop() {
    seq++; q = [];
    if (cur) { try { cur.onended = null; cur.stop(); } catch (e) {} cur = null; }
    try { speechSynthesis.cancel(); } catch (e) {}
    busy = false;
  }
  let busy = false;
  function next() {
    const my = seq;
    if (q.length && K.voiceBusy()) { busy = true; setTimeout(() => { if (my === seq) next(); }, 120); return; }   // 녹음한 목소리가 끝날 때까지
    const it = q.shift();
    if (!it) { busy = false; return; }
    busy = true;
    if (it.cap) K.caption(it.cap);
    const go = ms => setTimeout(() => { if (my === seq) next(); }, ms);
    const tts = () => {
      let done = false; const end = () => { if (!done && my === seq) { done = true; next(); } };
      if (!K.speak(text(it.i), end)) return go(300);
      setTimeout(end, 900 + text(it.i).length * 190);
    };
    if (typeof it.i !== 'string') return tts();
    load(it.i).then(b => {
      if (my !== seq) return;
      const ac = K.audioCtx(), s = ac.createBufferSource(), g = ac.createGain();
      s.buffer = b; g.gain.value = 1; s.connect(g); g.connect(ac.destination);
      s.onended = () => { if (cur === s) cur = null; go(it.gap); };
      cur = s; s.start();
    }).catch(() => { if (my === seq) tts(); });
  }
  function call(urgent, ...items) {
    items = items.filter(Boolean).map(pick).filter(i => i && text(i));
    if (!items.length) return;
    const cap = items.filter(i => !(typeof i === 'string' && i.indexOf('a_') === 0)).map(text).join(' ');
    if (K.muted()) { K.caption(cap || text(items[0])); return; }
    if (urgent) { stop(); K.stopVoiceEl(); }
    else {                                 // 밀린 말은 버리고 지금 상황을 말하기
      q = q.filter(x => !(typeof x.i === 'string' && x.i.indexOf('a_') === 0));
      if (q.length > 3) q = [];
    }
    items.forEach((i, n) => {
      const an = typeof i === 'string' && i.indexOf('a_') === 0;
      q.push({ i, cap: an ? '해설위원: ' + text(i) : n === 0 ? cap : '', gap: 90 });
    });
    if (!busy) next();
  }
  // 가끔 해설위원이 한마디
  const maybe = (p, ...ids) => Math.random() < p ? pick(ids) : null;
  const name = n => VOX['n_' + n] ? 'n_' + n : { t: n + '!' };

  // 관중 소리를 작게 계속 깔기
  function bedOn() {
    const ac = K.audioCtx(); if (!ac || bed) return;
    bed = 'wait';
    fetch('sounds/bed.mp3').then(r => r.arrayBuffer()).then(b => new Promise((res, rej) => { const p = ac.decodeAudioData(b, res, rej); if (p && p.catch) p.catch(rej); })).then(b => {
      if (bed !== 'wait') return;
      const s = ac.createBufferSource(), g = ac.createGain();
      s.buffer = b; s.loop = true; s.loopStart = 0.1; s.loopEnd = b.duration - 0.1;
      g.gain.value = K.muted() ? 0 : 0.16; s.connect(g); g.connect(ac.destination); s.start();
      bed = { s, g };
    }).catch(() => { bed = null; });
  }
  function bedOff() { if (bed && bed.s) { try { bed.s.stop(); } catch (e) {} } bed = null; }
  function bedMute(m) { if (bed && bed.g) bed.g.gain.value = m ? 0 : 0.16; }

  Object.assign(K, { call, maybe, voxName: name, hush: stop, talking: () => busy || K.voiceBusy(), bedOn, bedOff, bedMute, voxReady: () => !!bin });
})();
