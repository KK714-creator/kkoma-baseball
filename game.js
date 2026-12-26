(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  let W = 1, H = 1;
  const now = () => performance.now();

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    const slow = window.__K && window.__K.load && window.__K.load.slow, d = Math.min(2, window.devicePixelRatio || 1, Math.max(slow ? 0.75 : 1, Math.sqrt((slow ? 1.2e6 : 2.2e6) / (W * H))));      // 아이패드처럼 큰 화면은 220만 점까지만 그림
    cv.width = W * d; cv.height = H * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (window.__onResize) window.__onResize(W, H);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 300));

  // ================= 소리 =================
  let MUTE = false, AC = null, noiseBuf = null;
  const bgm = new Audio(); bgm.preload = 'auto'; bgm.setAttribute('playsinline', '');
  let held = null;                                       // 일시정지 중이면 { 멈춰 둔 재생기들 }
  function wake() { if (held) return; if (AC && AC.state !== 'running') try { const p = AC.resume(); if (p) p.catch(() => {}); } catch (e) {} }
  function unlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}      // 아이폰·아이패드가 무음 모드여도 소리가 나게
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      wake();
      loadSounds();
    } catch (e) {}
    // iOS: 첫 터치 때 한 번 재생해 두면 이후 음악 재생이 허용됨
    try {
      bgm.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
      const p = bgm.play(); if (p) p.catch(() => {});
    } catch (e) {}
  }
  // 전화가 오거나 다른 앱에 다녀오면 아이폰이 소리를 멈춰 둠. 화면을 다시 누르면 이어지게 함
  ['pointerup', 'touchend', 'click'].forEach(e => window.addEventListener(e, wake, { capture: true, passive: true }));
  function noiseSrc() {
    if (!noiseBuf) {
      const len = Math.floor(AC.sampleRate * 2.5);
      noiseBuf = AC.createBuffer(1, len, AC.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = AC.createBufferSource(); s.buffer = noiseBuf; return s;
  }
  function env(node, t, peak, a, dcy) {
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
    node.connect(g); g.connect(AC.destination);
    return g;
  }
  function beep(f, d, type, v, when) {
    if (MUTE || !AC) return;
    try {
      const t = AC.currentTime + (when || 0), o = AC.createOscillator();
      o.type = type || 'sine'; o.frequency.value = f;
      env(o, t, v || 0.15, 0.01, d); o.start(t); o.stop(t + d + 0.05);
    } catch (e) {}
  }
  function fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => beep(f, i > 3 ? 0.4 : 0.18, 'triangle', 0.18, i * 0.13)); }
  // ---- 효과음 파일 (sounds/*.mp3) ----
  const BUF = {};
  function loadSounds() {
    if (!AC || loadSounds.done) return; loadSounds.done = true;
    ['hit', 'hit2', 'hit3', 'hr', 'foul', 'mitt', 'swing', 'cheer', 'cheer_small', 'fly_foul', 'fly_hit', 'fly_hr'].forEach(n => {
      fetch('sounds/' + n + '.mp3?v=1226a').then(r => r.arrayBuffer()).then(ab => new Promise((res, rej) => {
        try { const pr = AC.decodeAudioData(ab, res, rej); if (pr && pr.then) pr.then(res, rej); } catch (e) { rej(e); }
      })).then(b => { BUF[n] = b; }).catch(() => {});
    });
  }
  function sfx(name, vol, rate) {
    if (MUTE || !AC || !BUF[name]) return false;
    try {
      const s = AC.createBufferSource(), g = AC.createGain();
      s.buffer = BUF[name]; s.playbackRate.value = rate || 1; g.gain.value = vol == null ? 1 : vol;
      s.connect(g); g.connect(AC.destination); s.start();
      return true;
    } catch (e) { return false; }
  }
  // 공이 야구장을 날아가는 소리 (foul 빗맞음, hit 안타·뜬공, hr 홈런)
  function flySound(kind, vol) { setTimeout(() => sfx('fly_' + kind, vol == null ? 0.8 : vol, 0.97 + Math.random() * 0.06), kind === 'hr' ? 0 : 70); }      // '딱'이 먼저 또렷하게
  // 나무 배트 "딱!"
  function batCrack(power) {
    if (power >= 1 ? sfx('hr', 1) : power < 0.5 ? sfx('foul', 0.9, 0.97 + Math.random() * 0.06) : sfx(pickOne(['hit', 'hit2', 'hit3']), 0.85 + power * 0.15, 0.97 + Math.random() * 0.06)) return;
    if (MUTE || !AC) return;
    try {
      const t = AC.currentTime;
      const s = noiseSrc(), bp = AC.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1900 + power * 1100; bp.Q.value = 0.8;
      s.connect(bp); env(bp, t, 1.0 * power, 0.003, 0.09);
      s.start(t, Math.random()); s.stop(t + 0.15);
      const hp = noiseSrc(), hf = AC.createBiquadFilter();
      hf.type = 'highpass'; hf.frequency.value = 4500;
      hp.connect(hf); env(hf, t, 0.5 * power, 0.001, 0.03);
      hp.start(t, Math.random()); hp.stop(t + 0.05);
      const o = AC.createOscillator(); o.type = 'triangle';
      o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.14);
      env(o, t, 0.35 * power, 0.002, 0.14); o.start(t); o.stop(t + 0.2);
    } catch (e) {}
  }
  // 포수 미트 "퍽"
  function mitt() {
    if (sfx('mitt', 0.9)) return;
    if (MUTE || !AC) return;
    try {
      const t = AC.currentTime, s = noiseSrc(), lp = AC.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 900;
      s.connect(lp); env(lp, t, 0.9, 0.002, 0.08); s.start(t, Math.random()); s.stop(t + 0.12);
      const o = AC.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.1);
      env(o, t, 0.5, 0.002, 0.1); o.start(t); o.stop(t + 0.15);
    } catch (e) {}
  }
  function swoosh() {
    if (sfx('swing', 0.9)) return;
    if (MUTE || !AC) return;
    try {
      const t = AC.currentTime, s = noiseSrc(), bp = AC.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 1.3;
      bp.frequency.setValueAtTime(600, t); bp.frequency.exponentialRampToValueAtTime(2800, t + 0.2);
      s.connect(bp); env(bp, t, 0.45, 0.04, 0.2); s.start(t, Math.random()); s.stop(t + 0.3);
    } catch (e) {}
  }
  function crowd(dur, vol) {
    if (sfx(dur >= 2 ? 'cheer' : 'cheer_small', Math.min(1, (vol || 0.25) * 3.2))) return;
    if (MUTE || !AC) return;
    try {
      const t = AC.currentTime, s = noiseSrc(), bp = AC.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1000; bp.Q.value = 0.5;
      s.connect(bp); env(bp, t, vol || 0.25, 0.3, dur); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.4);
    } catch (e) {}
  }
  // 해설: 음성(TTS) + 화면 자막
  let voice = null; const utts = [];
  function pickVoice() {
    try {
      const vs = speechSynthesis.getVoices().filter(v => /^ko/i.test(v.lang));
      voice = vs.find(v => /yuna|유나|google|heami|sunhi/i.test(v.name)) || vs[0] || null;
    } catch (e) {}
  }
  try { speechSynthesis.onvoiceschanged = pickVoice; pickVoice(); } catch (e) {}
  function caption(text) {
    const el = document.getElementById('cmt');
    if (!el) return;
    el.textContent = '🎙️ ' + text; el.classList.add('on');
    clearTimeout(caption.t); caption.t = setTimeout(() => el.classList.remove('on'), 3200);
  }
  function say(text, urgent) {
    caption(text);
    if (MUTE) return;
    try {
      if (!('speechSynthesis' in window)) return;
      const go = () => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'ko-KR'; u.rate = 1.12; u.pitch = 1.05; u.volume = 1;
        if (!voice) pickVoice();
        if (voice) u.voice = voice;
        utts.push(u); if (utts.length > 8) utts.shift();
        speechSynthesis.speak(u);
      };
      if (urgent && (speechSynthesis.speaking || speechSynthesis.pending)) { speechSynthesis.cancel(); setTimeout(go, 60); }
      else go();
    } catch (e) {}
  }
  // 준비된 음성이 없는 말만 자동 음성으로 (끝나면 done)
  function speak(text, done) {
    if (MUTE || !('speechSynthesis' in window)) return false;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR'; u.rate = 1.12; u.pitch = 1.05;
      if (!voice) pickVoice();
      if (voice) u.voice = voice;
      u.onend = u.onerror = done;
      utts.push(u); if (utts.length > 8) utts.shift();
      speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }
  const pickOne = a => a[(Math.random() * a.length) | 0];
  // 직접 녹음한 목소리 (설정에서 넣은 파일). 있으면 그걸, 없으면 자동 해설
  const voiceEl = new Audio(); voiceEl.setAttribute('playsinline', '');
  function playVoice(url) {
    if (!url || MUTE) return false;
    if (window.__K.hush) window.__K.hush();
    try { voiceEl.src = url; voiceEl.currentTime = 0; voiceEl.volume = 1; const p = voiceEl.play(); if (p) p.catch(() => {}); return true; } catch (e) { return false; }
  }
  const builtin = {};
  ['v_strike', 'v_k'].forEach(k => {
    fetch('sounds/' + k + '.mp3').then(r => { if (r.ok) builtin[k] = 'sounds/' + k + '.mp3'; }).catch(() => {});
  });
  function sayOr(key, text, urgent) {
    SET.audioURL(key).then(u => u || builtin[key] || null).then(u => { if (u && !MUTE) { caption(text); playVoice(u); } else say(text, urgent); }).catch(() => say(text, urgent));
  }

  // 음악 (설정 화면에서 넣은 파일)
  let fadeT = null;
  // 게임 효과음과 같은 길(WebAudio)로 틈. 아이폰·아이패드는 음악 재생기(Audio)를 자주 막고 크기도 못 줄이게 해서
  // 그 길이 안 될 때만 음악 재생기(bgm)로 틈
  let musicVol = 0.8, talkDuck = 1, cur = null, bgmGain = null;      // cur: 지금 나오는 곡 { url, src, gain }
  const DEC = new Map();                                              // 풀어 둔 곡 (자리를 많이 차지해서 두 곡까지만)
  // 32000으로 풀면 자리를 3분의 1쯤 덜 차지함. 안 되는 기기에서는 전처럼 풂
  let small = null;
  function unpack(ab) {
    const go = (c, x) => new Promise((ok, no) => { const r = c.decodeAudioData(x, ok, no); if (r && r.catch) r.catch(no); }), O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    try { small = small || new O(2, 1, 32000); } catch (e) { return go(AC, ab); }
    const keep = ab.slice(0); return go(small, ab).catch(() => go(AC, keep));
  }
  function decode(url) {
    if (DEC.has(url)) { const p = DEC.get(url); DEC.delete(url); DEC.set(url, p); return p; }
    const p = SET.bytes(url).then(unpack);
    DEC.set(url, p); p.catch(() => DEC.delete(url)); while (DEC.size > 2) DEC.delete(DEC.keys().next().value);
    return p;
  }
  const preMusic = url => { if (url && AC && !MUTE) decode(url).catch(() => {}); };      // 곧 틀 곡을 미리 풀어 둠
  const musicOn = () => !!cur;
  function setMusicVol(v) {
    musicVol = v; const x = v * talkDuck;
    if (cur && cur.gain) cur.gain.gain.setTargetAtTime(x, AC.currentTime, 0.12); else if (bgmGain) bgmGain.gain.setTargetAtTime(x, AC.currentTime, 0.12); else bgm.volume = x;
  }
  setInterval(() => {            // 해설이 나올 때는 음악을 작게
    const d = window.__K && window.__K.talking && window.__K.talking() ? 0.35 : 1;
    if (d !== talkDuck) { talkDuck = d; if (musicOn()) setMusicVol(musicVol); }
  }, 150);
  // loop = 끝나면 처음부터 다시. 한 번만 나오는 곡이 끝나면 K.musicEnd를 부름
  const ended = me => { if (cur !== me) return; cur = null; const K = window.__K; if (K.musicEnd) K.musicEnd(); };
  function playMusic(url, vol, loop) {
    stopMusic();
    if (!url || MUTE) return;
    musicVol = vol == null ? 0.8 : vol; const me = cur = { url, loop: !!loop };
    if (!AC) return playTag(me);
    wake();
    decode(url).then(buf => {
      if (cur !== me) return;
      const s = me.src = AC.createBufferSource(), g = me.gain = AC.createGain(); s.buffer = buf; s.loop = me.loop; g.gain.value = musicVol * talkDuck; s.connect(g); g.connect(AC.destination);
      s.onended = () => ended(me); s.start();
    }).catch(() => { if (cur === me) playTag(me); });
  }
  function playTag(me) {
    try {
      if (AC && !bgmGain) { try { const s = AC.createMediaElementSource(bgm); bgmGain = AC.createGain(); s.connect(bgmGain); bgmGain.connect(AC.destination); } catch (e) { bgmGain = null; } }
      bgm.onended = () => ended(me); bgm.src = me.url; bgm.loop = me.loop; me.tag = true; setMusicVol(musicVol);
      const p = bgm.play(); if (p) p.catch(() => { if (cur === me) cur = null; });
    } catch (e) { if (cur === me) cur = null; }
  }
  function duckMusic(v) { try { if (musicOn()) setMusicVol(v); } catch (e) {} }
  function stopMusic() {
    clearInterval(fadeT); const c = cur; cur = null;
    try { if (c && c.src) { c.src.onended = null; c.src.stop(); c.gain.disconnect(); } } catch (e) {}
    try { bgm.pause(); } catch (e) {}
  }
  // 일시정지: 나오던 소리를 그 자리에서 멈췄다가 이어서 냄
  function hold(on) {
    if (on === !!held) return;
    if (on) {
      held = [bgm, voiceEl].filter(a => !a.paused && !a.ended); held.forEach(a => a.pause());
      try { if (AC) AC.suspend(); } catch (e) {} try { speechSynthesis.pause(); } catch (e) {}
    } else {
      const a = held; held = null; a.forEach(x => { try { const p = x.play(); if (p) p.catch(() => {}); } catch (e) {} });
      wake(); try { speechSynthesis.resume(); } catch (e) {}
    }
  }
  function fadeMusic(ms) {
    clearInterval(fadeT); if (!cur) return;
    const step = 50, dv = musicVol / (ms / step);
    fadeT = setInterval(() => {
      try { setMusicVol(Math.max(0, musicVol - dv)); if (musicVol <= 0.01) stopMusic(); } catch (e) { stopMusic(); }
    }, step);
  }
  $('muteBtn').onclick = () => {
    MUTE = !MUTE;
    $('muteBtn').textContent = MUTE ? '🔇' : '🔊';
    if (MUTE) { window.__K.hush(); try { voiceEl.pause(); } catch (e) {} stopMusic(); }
    window.__K.bedMute(MUTE);
  };

  // ================= 팀 / 상태 =================
  const KT_T = { name: 'KT 위즈', short: 'KT', logo: 'kt', c1: '#1a1a1a', c2: '#ed1c24', jersey: '#ffffff', helmet: '#1a1a1a' };
  let OPP = null, KT_LINE = [], KT_P = null, OPP_LINE = [], OPP_P = null, selTeam = null;
  let G = null;
  // 장면 상태
  const S = {
    view: 'bat', pitcherPose: 'set', pitcherT0: 0, batterPose: 'stance', swingT0: 0,
    ball: null, fielders: [], runners: [], batterRunner: null, aim: null, hover: null,
    shake: 0, flash: 0
  };
  const POS = { C: [0, -1.1], '1B': [16.5, 25], '2B': [8, 35], SS: [-8, 35], '3B': [-16.5, 25], LF: [-30, 68], CF: [0, 80], RF: [30, 68] };

  function makeKT() {
    const roster = SET.roster();
    KT_LINE = roster.slice(0, 9).map((p, i) => ({ ...KT_T, ...p, order: i + 1, key: 'kt' + i }));
    KT_P = { ...KT_T, ...roster[9], key: 'kt9' };
  }
  function newGame(t) {
    makeKT();
    OPP = { ...t, short: t.name.split(' ')[0], jersey: t.c1, helmet: t.c1, c1: t.c1 === '#ffffff' ? '#074ca1' : t.c1, c2: t.c2 };
    OPP_LINE = t.line.map(([no, name, pos], i) => ({ ...OPP, name, no, pos, order: i + 1, key: 'op' + i }));
    OPP_P = { ...OPP, name: t.pit[1], no: t.pit[0], pos: '투수', key: 'opP' };
    G = {
      inning: 1, top: true, outs: 0, balls: 0, strikes: 0, bases: [null, null, null],
      score: { kt: 0, opp: 0 }, bat: { kt: 0, opp: 0 }, phase: 'idle', timers: [], over: false,
      stats: {}, ks: {}, pc: { kt: 0, opp: 0 }, pitch: null
    };
    S.ball = null; S.runners = []; S.batterRunner = null; S.aim = null;
    $('oppTc').textContent = OPP.short.slice(0, 2);
    $('oppTc').style.background = t.c1; $('oppTc').style.borderColor = t.c2;
    buildPad();
  }
  function later(ms, fn) { G.timers.push(setTimeout(() => { if (G && !G.over) fn(); }, ms)); }
  function clearTimers() { if (G) { G.timers.forEach(clearTimeout); G.timers = []; } }
  const ktBats = () => G.top;
  const batSide = () => (G.top ? 'kt' : 'opp');
  // 투수 교체 / 대타
  // 하던 경기를 저장해 둔 것(d)에서 다시 차려 놓음
  function loadGame(t, d) {
    newGame(t);
    KT_LINE = d.line; if (d.pit) KT_P = d.pit;
    Object.assign(G, d.g); if (d.bench) G.usedBench = new Set(d.bench);
  }
  function setKTPitcher(p) { KT_P = { ...KT_T, ...p, key: 'ktp' + p.no + p.name }; }
  function setLineup(i, p) { KT_LINE[i] = { ...KT_T, ...p, order: i + 1, key: 'bn' + p.no + p.name }; }
  const isSuper = b => !!b && b.c2 === KT_T.c2 && SUPER_HITTERS.some(n => String(b.name).includes(n));
  const curBat = () => (G.top ? KT_LINE : OPP_LINE)[G.bat[batSide()] % 9];
  const curPit = () => (G.top ? OPP_P : KT_P);
  const defTeam = () => (G.top ? OPP : KT_T);

  // ================= HUD =================
  function dots(el, n, max) {
    let h = ''; for (let i = 0; i < max; i++) h += `<i class="${i < n ? 'on' : ''}"></i>`;
    $(el).innerHTML = h;
  }
  function hud() {
    $('sKT').textContent = G.score.kt; $('sOpp').textContent = G.score.opp;
    $('innNo').textContent = G.inning; $('innArrow').textContent = G.top ? '▲' : '▼';
    dots('dB', G.balls, 3); dots('dS', G.strikes, 2); dots('dO', G.outs, 2);
    ['b1', 'b2', 'b3'].forEach((id, i) => $(id).classList.toggle('on', !!G.bases[i]));
    const b = curBat(), p = curPit(), st = G.stats[b.key] || { ab: 0, h: 0 };
    $('bNo').textContent = b.no; $('bName').textContent = b.name;
    $('bInfo').textContent = `${b.order}번 타자 · 오늘 ${st.ab}타수 ${st.h}안타`;
    $('bNo').style.background = G.top ? '#ed1c24' : OPP.c1;
    $('pName').textContent = p.name;
    $('pInfo').textContent = `투구수 ${G.pc[G.top ? 'opp' : 'kt']}`;
    $('swingBtn').style.display = G.top ? '' : 'none';
    updateRunBtns();
    updateSideBtns();
    $('pitchUI').classList.toggle('on', !G.top);
  }
  // 대타·슈퍼 차지 / 투수 교체·슈퍼볼 버튼
  function updateSideBtns() {
    if (!G) return;
    const b = curBat(), fresh = G.balls + G.strikes === 0 && !(S.ball && S.ball.mode === 'pitch');
    $('pinchBtn').style.display = G.top && fresh && G.phase !== 'field' && G.phase !== 'end' ? '' : 'none';
    $('chargeBtn').style.display = G.top && isSuper(b) && !G.chargeUsed ? '' : 'none';
    $('chargeBtn').classList.toggle('on', !!G.charge);
    $('changeBtn').style.display = !G.top && (G.phase === 'aim' || G.phase === 'intro') ? '' : 'none';
    $('superBtn').style.display = !G.top && !G.superUsed ? '' : 'none';
    $('superBtn').classList.toggle('on', !!G.superArmed);
  }
  // 번트·도루 버튼 (우리 공격 때만, 도루는 뛸 주자가 있을 때만)
  function updateRunBtns() {
    if (!G) return;
    const canSteal = G.top && window.__K.stealBase && window.__K.stealBase() !== null;
    $('buntBtn').style.display = G.top ? '' : 'none';
    $('stealBtn').style.display = canSteal ? '' : 'none';
    $('buntBtn').classList.toggle('on', !!G.buntArmed);
    $('stealBtn').classList.toggle('on', !!(G.stealArmed && canSteal));
    if (!canSteal) G.stealArmed = false;
  }
  // 난이도 (이 기기에 기억)
  let DIFF = 'normal';
  try { DIFF = localStorage.getItem('kidball.diff') || 'normal'; } catch (e) {}
  function diff() { return DIFF; }
  // 공 자리 표시(스트라이크 존과 공이 오는 자리)는 어려움에서만 끌 수 있음
  let GUIDE = true; try { GUIDE = localStorage.getItem('kidball.guide') !== 'off'; } catch (e) {}
  const guide = () => GUIDE || diff() !== 'hard';
  function setGuide(v) { GUIDE = v; try { localStorage.setItem('kidball.guide', v ? 'on' : 'off'); } catch (e) {} }
  function setDiff(d) { DIFF = d; try { localStorage.setItem('kidball.diff', d); } catch (e) {} }
  function pop(text, cls) {
    const el = $('pop'), f = window.__mood && window.__mood(text, cls, G && G.top); if (f && /홈런/.test(text)) text = text.replace(/^⚡ /, '');
    el.className = ''; void el.offsetWidth;
    el.textContent = text; el.className = 'on ' + (cls || '') + (S.view === 'bat' ? ' atBat' : '');      // 치는 화면에서는 투수와 타자를 덜 가리는 자리에
    if (/\bhr\b/.test(cls || '')) {                   // 홈런은 글자가 하나씩 튀어나와요
      el.textContent = '';
      [...text].forEach((c, i) => { const s = document.createElement('span'); s.textContent = c === ' ' ? '\u00a0' : c; s.style.animationDelay = i * 0.09 + 's'; el.appendChild(s); });
    }
    if (f) el.prepend(f);         // 표정 얼굴
  }
  // 큰 점수판: 전 점수를 보여 주고, 숫자가 뒤집히며 새 점수로
  function scoreUp(sd, was, now, other) {
    const el = $('runs'), kt = sd === 'kt', cell = kt ? $('rKT') : $('rOpp');
    $('rKT').textContent = kt ? was : other; $('rOpp').textContent = kt ? other : was;
    $('rOppT').textContent = OPP.short; $('rOppT').style.background = OPP.c1; $('rPlus').textContent = `+${now - was}점!`;
    el.className = kt ? 'on' : 'on opp'; cell.classList.remove('flip');
    clearTimeout(scoreUp.a); clearTimeout(scoreUp.b);
    scoreUp.a = setTimeout(() => { if (!G || G.over) return; void cell.offsetWidth; cell.classList.add('flip'); cell.textContent = now; hud(); beep(kt ? 1046 : 392, 0.12, 'triangle', 0.2); }, 600);
    scoreUp.b = setTimeout(() => { el.className = ''; }, 2100);
  }
  function banner(top, main, sub, ms) {
    $('banTop').textContent = top || ''; $('banMain').textContent = main || ''; $('banSub').textContent = sub || '';
    $('banner').classList.add('on');
    clearTimeout(banner.t); banner.t = setTimeout(() => $('banner').classList.remove('on'), ms || 1800);
  }
  const hint = t => { $('hint').textContent = t || ''; };
  function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); }

  // 공유: 다른 부분에서 쓸 함수
  window.__K = { $, cv, ctx, S, POS, now, get G() { return G; }, get W() { return W; }, get H() { return H; },
    caption, speak, audioCtx: () => AC, muted: () => MUTE, voiceBusy: () => !voiceEl.paused && !voiceEl.ended, stopVoiceEl: () => { try { voiceEl.pause(); } catch (e) {} },
    beep, fanfare, batCrack, flySound, mitt, swoosh, crowd, say, pickOne, playMusic, musicOn, preMusic, duckMusic, stopMusic, fadeMusic, unlock,
    hud, pop, scoreUp, banner, updateRunBtns, updateSideBtns, diff, setDiff, guide, setGuide, setKTPitcher, setLineup, loadGame, hold, isSuper, playVoice, sayOr, hint, show, later, clearTimers, newGame, resize, curBat, curPit, defTeam, batSide, ktBats,
    get OPP() { return OPP; }, KT_T, get KT_LINE() { return KT_LINE; }, get KT_P() { return KT_P; }, get OPP_LINE() { return OPP_LINE; }, set selTeam(v) { selTeam = v; }, get selTeam() { return selTeam; } };

  function buildPad() {
    const pad = $('pad'); pad.innerHTML = '';
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const b = document.createElement('button'); b.textContent = '●';
      b.onclick = () => window.__K.pickAim({ inZone: true, x: (i - 1) * 0.75, y: (j - 1) * 0.75, cell: j * 3 + i });
      pad.appendChild(b);
    }
    const o = document.createElement('button'); o.className = 'out'; o.textContent = '바깥으로 빼기';
    o.onclick = () => window.__K.pickAim({ inZone: false, x: Math.random() < 0.5 ? -1.6 : 1.6, y: Math.random() - 0.5, cell: 9 });
    pad.appendChild(o);
  }
})();
