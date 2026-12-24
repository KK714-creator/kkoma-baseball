// ===== 아빠의 영상편지 (게임을 열면 한 번 나오고, 끝나면 팀 고르는 화면으로) =====
// 그림: art/dad1.webp(손 흔들기), dad1_arm.webp(흔드는 팔), dad2.webp(하트), dad3.webp(선물). 배경은 art/finale.webp
(function () {
  'use strict';
  const K = window.__K, V = (document.currentScript.src.split('?')[1] || '');
  // 아빠 목소리는 가족만 듣게 게임 파일에 넣지 않음. 음악 꾸러미(zip)로 이 기기에 넣은 것을 씀. 없으면 캐럴만 나옴
  // a: '사랑하는 내 아들' 시작~끝 초, b: '메리크리스마스' 시작~끝 초, c: 그다음 말 시작 초 (꾸러미 안의 '아빠 목소리.json')
  let VOICE = null;
  const box = document.createElement('div'), src = n => `art/${n}.webp?${V}`;
  const face = d => ['a', 'o', 'm', 'z'].map(k => `<img class="f${k}" alt="" src="${src(d + '_' + k)}">`).join('');      // 아, 오, 다문 입, 감은 눈
  box.id = 'letter';
  box.innerHTML = `<canvas class="snow"></canvas>
    <div class="cover"><div class="envelope"><small>영상편지가 왔어요</small><b>아빠의<br>크리스마스선물</b><button type="button" class="play" aria-label="영상편지 보기"><i></i></button><em>눌러서 보기</em></div></div>
    <div class="film"><div class="words"><p></p><h2></h2></div>
      <div class="dad"><div class="pose p1 on"><img class="arm" alt="" src="${src('dad1_arm')}"><img alt="" src="${src('dad1')}">${face('dad1')}</div><div class="pose p2"><img alt="" src="${src('dad2')}"></div><div class="pose p3"><img alt="" src="${src('dad3')}">${face('dad3')}</div></div>
      <div class="rec"><i></i>REC <span>00:00</span></div><div class="frame"></div>
      <button type="button" class="open">선물 열기 ▶</button></div>
    <button type="button" id="letterSkip">건너뛰기</button>`;
  document.body.appendChild(box);
  const q = s => box.querySelector(s), T = [], later = (ms, f) => T.push(setTimeout(f, ms));
  let live = true, started = 0, voice = null, notes = [];

  // ---------- 눈 ----------
  const cv = q('.snow'), g = cv.getContext('2d'), F = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.6, v: 0.03 + Math.random() * 0.05, a: Math.random() * 6 }));
  let last = 0;
  function snow(t) {
    if (!live) return; requestAnimationFrame(snow);
    const w = box.clientWidth, h = box.clientHeight, dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath();
    for (const f of F) { f.y += f.v * dt * 1.6; if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); } const x = (f.x + 0.012 * Math.sin(t / 900 + f.a)) * w, y = f.y * h; g.moveTo(x + f.r, y); g.arc(x, y, f.r, 0, 7); }
    g.fill();
    if (started) { const s = Math.floor((t - started) / 1000); q('.rec span').textContent = '00:' + String(Math.max(0, s) % 60).padStart(2, '0'); }
  }
  requestAnimationFrame(snow);

  // ---------- 오르골 (징글벨, 오래된 노래라 누구나 쓸 수 있음) ----------
  function music() {
    const A = K.audioCtx(); if (!A || K.muted()) return;
    const N = { C: 1046.5, D: 1174.66, E: 1318.51, F: 1396.91, G: 1567.98 }, B = 0.27;
    const M = 'E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5 E1 D1 D1 E1 D2 G2 E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4'.split(' ');
    let t = A.currentTime + 0.25; const out = A.createGain(); out.gain.value = voice ? 0.05 : 0.16; out.connect(A.destination); notes.push(out);
    for (const m of M) { const f = N[m[0]], d = parseFloat(m.slice(1)) * B; [[1, 1], [2, 0.35], [4.02, 0.12]].forEach(([k, v]) => { const o = A.createOscillator(), e = A.createGain(); o.type = 'sine'; o.frequency.value = f * k; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v, t + 0.006); e.gain.exponentialRampToValueAtTime(0.001, t + 0.9 / k + 0.25); o.connect(e); e.connect(out); o.start(t); o.stop(t + 1.3); }); t += d; }
  }
  function hush() { const A = K.audioCtx(); notes.forEach(n => { try { n.gain.setTargetAtTime(0, A.currentTime, 0.15); setTimeout(() => n.disconnect(), 900); } catch (e) {} }); notes = []; if (voice) try { voice.stop(); } catch (e) {} }

  // ---------- 편지 ----------
  const mouth = k => { q('.dad').dataset.m = k || ''; };
  // 한 글자씩 나오면서 그 글자의 모음에 맞춰 입을 움직임. 다 말하는 데 걸리는 시간을 돌려줌
  function say(el, text, at, ms) {
    el.textContent = ''; let t = at;
    [...text].forEach(c => {
      const u = c.charCodeAt(0) - 0xac00, han = u >= 0 && u < 11172, v = Math.floor(u / 28) % 21, end = u % 28;
      later(t, () => { el.textContent += c; if (han) { if (!voice) mouth([8, 12, 13, 17, 18].includes(v) ? 'o' : v === 20 ? '' : 'a'); } });
      if (han) { later(t + ms * ([16, 17, 26].includes(end) ? 0.55 : 0.8), () => { if (!voice) mouth('m'); }); t += ms; } else t += c === ' ' ? ms * 0.5 : ms;
    });
    later(t, () => { if (!voice) mouth(''); }); return t;
  }
  // 진짜 목소리: 캐럴을 작게 하고, 목소리 크기대로 입을 움직임. 다 끝나면 done
  let raw = null;
  const ready = async () => { try { const r = await SET.getAudio('dad'); if (r && r.blob) { const b = await r.blob.arrayBuffer(), w = r.when || {}; VOICE = { a: w.a || [0.1, 1.3], b: w.b || [1.8, 3.2], c: w.c || 0 }; raw = b; } } catch (e) {} return !!raw; };
  const first = ready();
  function talk(buf, at) {
    const A = K.audioCtx(), n = A.createAnalyser(), d = new Float32Array(n.fftSize = 1024); voice = A.createBufferSource(); voice.buffer = buf; voice.connect(n); n.connect(A.destination);
    voice.start(A.currentTime + at / 1000); let k = 0;
    const id = setInterval(() => { if (!live) return clearInterval(id); n.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; s = Math.sqrt(s / d.length); mouth(s < 0.025 ? 'm' : s > 0.13 ? 'a' : k++ % 4 < 2 ? 'o' : 'a'); }, 70);
    later(at + buf.duration * 1000, () => { clearInterval(id); mouth(''); notes.forEach(o => o.gain.setTargetAtTime(0.16, A.currentTime, 0.4)); });
  }
  const pose = n => box.querySelectorAll('.pose').forEach(p => p.classList.toggle('on', p.classList.contains('p' + n)));
  async function play() {
    if (started) return; started = performance.now(); K.unlock(); box.classList.add('on');
    for (let t = 700; t < 60000; t += 2300 + 900 * Math.random()) { later(t, () => q('.dad').classList.add('blink')); later(t + 130, () => q('.dad').classList.remove('blink')); }
    const A = K.audioCtx(); await Promise.race([first, new Promise(s => setTimeout(s, 1500))]); if (!live) return;
    if (raw && A && !K.muted()) { const p = new Promise((ok, no) => { const r = A.decodeAudioData(raw, ok, no); if (r && r.catch) r.catch(no); }); p.then(b => { if (live) roll(b); }, () => roll()); } else roll();
  }
  function roll(buf) {
    const P = '사랑하는 내 아들', H = '메리크리스마스~', W = 900; let a, b;
    if (buf) talk(buf, W);
    later(120, music);
    if (buf) { a = W + VOICE.b[0] * 1000; say(q('.words p'), P, W + VOICE.a[0] * 1000, (VOICE.a[1] - VOICE.a[0]) * 1000 / 8); say(q('.words h2'), H, a, (VOICE.b[1] - VOICE.b[0]) * 1000 / 7.5); b = W + buf.duration * 1000; if (VOICE.c) later(W + VOICE.c * 1000, () => pose(3)); }      // 그다음 말은 선물을 들고 함
    else { a = say(q('.words p'), P, 900, 200) + 450; b = say(q('.words h2'), H, a, 200); }
    later(a, () => box.classList.add('merry'));
    later(b + 150, () => pose(2)); later(b + 2900, () => { pose(3); box.classList.add('ready'); });
  }
  function close() {
    if (!live) return; live = false; K.unlock(); T.forEach(clearTimeout); hush(); box.classList.add('bye'); setTimeout(() => box.remove(), 450);
  }
  q('.cover').onclick = play;
  q('.open').onclick = close;
  q('#letterSkip').onclick = close;
  K.letter = { play, close, ready, box, get on() { return live; } };
})();
