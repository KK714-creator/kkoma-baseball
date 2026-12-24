// ===== 응원가: 유튜브 재생창을 화면에 띄워서 해당 시간부터 재생 =====
// 영상: 스포츠디비 SportsDB "kt wiz 응원가 모음 Ver.2026" (내려받지 않고 유튜브 재생기로 재생)
(function () {
  'use strict';
  const K = window.__K, VID = 'K6nfwgHabr8', LS = 'kidball.cheer';
  // 이름: [시작 초, 끝 초]
  const SONG = {
    최원준: [0, 55], 오윤석: [55, 111], 김상수: [111, 208], 류현인: [208, 267], 김현수: [267, 325], 허경민: [325, 393], 장성우: [393, 447],
    안현민: [447, 515], 배정대: [565, 611], 힐리어드: [611, 656], 조대현: [656, 688], 한승택: [688, 744], 장진혁: [744, 788], 권동진: [788, 867],
    김민혁: [867, 929], 강현우: [929, 979], 장준원: [979, 1052], 유준규: [1052, 1106]
  };
  const CHANT = {
    any: [['안타를 쳐주세요', 1106, 1147], ['안타 날려주세요', 1147, 1181], ['홀짝 안타', 1308, 1337], ['오른쪽 왼쪽', 1337, 1367]],
    full: [['풀카운트 어이', 1242, 1277], ['풀카운트 화이팅', 1277, 1292]],
    walk: [['볼넷', 1292, 1308]],
    hit: [['으쌰으쌰', 1367, 1391], ['kt wiz clap', 1181, 1208]],
    hr: [['신난다송', 1208, 1223], ['승리를 위하여', 1542, 1554]],
    half: [['kt wiz 승리하라', 1391, 1420]],
    win: [['위닝케이티', 2306, 2421]]
  };
  // KT가 던질 때 이어서 나오는 응원곡
  const DEF = [['라인업송', 1554, 1653], ['투혼가', 1653, 1740], ['승리하라 kt wiz', 1740, 1824], ['kt wiz 영원하리라', 1824, 1911], ['사랑한다 수원 kt wiz', 1911, 2001],
    ['으랏차차', 2001, 2129], ['Oh kt wiz', 2129, 2210], ['마법의 성', 2210, 2306], ['위닝케이티', 2306, 2421], ['we are the kt wiz', 2421, 2517], ['승리의 함성', 2517, 2611],
    ['Passion', 2611, 2722], ['너와 내가 우리가 되어', 2722, 2826], ['Lets go kt wiz', 2826, 2914], ['kt의 승리 위해', 2914, 3021]];
  let defOn = 0, held = false, quietAt = 0, aimT = 0, order = [];      // defOn: 0 꺼짐, 1 영상, 2 직접 넣은 음악
  let again = false;                                   // 타자가 타석에 있는 동안 그 선수의 응원가를 되풀이
  const nextSong = () => { if (!order.length) order = DEF.map((_, i) => i).sort(() => Math.random() - 0.5); return DEF[order.pop()]; };
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let on = true; try { on = localStorage.getItem(LS) !== 'off'; } catch (e) {}
  let yt = null, ready = false, failed = false, seg = null, t0 = 0, wantVol = 90, lastVol = -1;
  let locked = false, fix = 0, prep = false, prepared = false, req = 0;
  const box = document.createElement('div'); box.id = 'cheerTV';
  box.innerHTML = '<div id="cheerPlayer"></div><p id="cheerTip" hidden>▶ 한 번 눌러주세요</p><button type="button" id="tvOff" aria-label="응원 영상 빼기">✕</button>';
  document.body.appendChild(box);
  const tip = box.querySelector('#cheerTip');

  function load() {
    if (load.done || !on) return; load.done = true;
    window.onYouTubeIframeAPIReady = () => {
      yt = new YT.Player('cheerPlayer', {
        width: 240, height: 200, videoId: VID,
        playerVars: { playsinline: 1, rel: 0, controls: 1, origin: location.origin },
        events: { onReady: () => { ready = true; if (seg) start(); }, onError: () => { failed = true; hide(); } }
      });
    };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { failed = true; }; document.head.appendChild(s);
  }
  // 정한 시간으로 옮겨진 것을 확인할 때까지는 소리를 내지 않음 (다른 선수 응원가가 새어 나오지 않게)
  // (아이패드는 소리를 껐다 켜면 영상이 멈출 수 있어서 자리만 바로잡음)
  function start() { locked = false; fix = performance.now(); lastVol = 0; try { if (!iOS) { yt.setVolume(0); yt.mute(); } yt.seekTo(seg[0], true); yt.playVideo(); } catch (e) {} }
  function hide() {
    req++; seg = null; prep = false; defOn = 0; held = false; box.classList.remove('on'); tip.hidden = true;
    try { if (ready) yt.pauseVideo(); } catch (e) {}      // 화면에서 숨길 때는 항상 멈춤
  }
  const small = () => window.innerWidth <= 560 || window.innerHeight < 561;
  function hold(playing) {                                        // 잠깐 멈춤 (나오던 자리에서 이어짐)
    quietAt = performance.now(); tip.hidden = true;
    if (small() && K.G && K.G.phase !== 'aim' && K.G.phase !== 'intro') box.classList.remove('on');
    if (!held || playing) { held = true; try { if (ready) yt.pauseVideo(); } catch (e) {} }
  }
  function play(s, e, label, vol) {
    if (!on || failed || K.muted()) return false;
    prep = false; defOn = 0; held = false; again = false; seg = [s, e]; t0 = performance.now(); wantVol = vol || 90;
    box.classList.add('on');
    if (ready) start();
    return true;
  }
  setInterval(() => {
    if (!seg) return;
    if (K.muted()) return hide();
    if (!ready) return;
    try {
      const st = yt.getPlayerState(), c = yt.getCurrentTime(), G = K.G;
      if (defOn) {
        if (!G || G.top || G.over) return hide();
        // 아이패드·아이폰은 소리를 줄일 수 없어서, 공이 오가거나 해설이 나올 때는 잠깐 멈췄다가 이어서 재생
        // 휴대폰은 창이 투수와 타구를 가려서, 공이 오가는 동안에는 창도 숨김
        const calm = G.phase === 'aim' || G.phase === 'intro';
        if (G.phase !== 'aim') aimT = performance.now();
        const talk = K.talking() && (G.phase === 'intro' || performance.now() - aimT < 1200);       // 던질 곳을 고를 때는 오래 기다리지 않고 다시 재생
        if ((iOS && (!calm || talk)) || (small() && !calm)) hold(st === 1);
        if (calm || !small()) box.classList.add('on');
        if (performance.now() - quietAt < 500) return;
        if (held) { held = false; t0 = performance.now(); if (locked) yt.playVideo(); else start(); return; }
        wantVol = calm ? 55 : 35;
      }
      tip.hidden = st === 1 || st === 3 || performance.now() - t0 < 2500;
      if (st === 1 && !locked) {
        if (c >= seg[0] - 0.7 && c < Math.min(seg[1], seg[0] + 12)) { locked = true; lastVol = -1; if (!iOS) yt.unMute(); }
        else if (performance.now() - fix > 900) { fix = performance.now(); yt.seekTo(seg[0], true); }   // 엉뚱한 곳이면 다시 옮김
        return;
      }
      if (prep) {
        tip.textContent = st === -1 || st === 5 || st === 2 ? '▶ 한 번 눌러주세요' : '광고가 끝나면 준비돼요';
        if (locked && st === 1) { prepared = true; label(); hide(); }
        return;
      }
      tip.textContent = '▶ 한 번 눌러주세요';
      if (!locked) return;
      if (c >= seg[1] - 0.4 || c < seg[0] - 1.5) {
        if (again && K.G && K.G.top && K.S.view !== 'field') return start();
        if (!defOn) return hide();
        const s = nextSong(); seg = [s[1], s[2]]; t0 = performance.now(); return start();       // 한 곡이 끝나면 다음 곡
      }
      const v = K.talking && K.talking() ? Math.round(wantVol * 0.35) : wantVol;   // 해설이 나올 때는 작게
      if (v !== lastVol) { yt.setVolume(v); lastVol = v; }
    } catch (e) {}
  }, 200);

  const songOf = b => { const n = Object.keys(SONG).find(k => String(b.name).includes(k)); return n ? SONG[n] : null; };
  const last = {}; let was = false;
  K.cheer = {
    get on() { return on && !failed; },
    get any() { return (on && !failed) || SET.hasMusic(); },
    title: b => songOf(b) ? b.name + ' 응원가' : '안타 응원',
    batter(b) {
      const s = songOf(b), my = ++req;
      if (!s || !on || failed) return this.chant('any');
      if (my === req && play(s[0], s[1], '', 90)) again = true;
    },
    // 직접 넣은 음악이 있으면 그것만 재생하고, 없을 때만 영상
    chant(k) {
      const G = K.G, my = ++req;      // 그 사이에 다른 응원이 시작됐으면 재생하지 않음
      return SET.situURL(k).catch(() => null).then(u => { if (K.G !== G || my !== req) return; if (u) { K.stopMusic(); K.playMusic(u, 0.8); } else video(k); });
    },
    // KT가 던지는 동안 계속. 이미 나오고 있으면 그대로 둠
    get def() { return !!defOn; },
    defence() {
      const G = K.G; if (!G || G.top || G.over || defOn === 1 || (defOn === 2 && K.musicOn())) return;
      const my = ++req;
      return SET.situURL('def').catch(() => null).then(u => {
        if (K.G !== G || G.top || G.over || my !== req) return;
        if (u) { K.stopMusic(); K.playMusic(u, 0.4); defOn = 2; return; }
        const s = nextSong(); if (play(s[1], s[2], s[0], 55)) defOn = 1;
      });
    },
    // 투구가 시작되면 작게. 아이패드는 영상 소리를 줄일 수 없어서 멈춤. 세로가 짧은 화면도 가리지 않게 멈춤
    pitching() {
      if (!seg) return;
      if (defOn) { if (defOn === 1 && (iOS || small()) && K.G.phase !== 'intro') hold(); return; }
      if (iOS || window.innerHeight < 560) hide(); else wantVol = 40; },
    // 일시정지: 영상도 그 자리에서 멈췄다가 이어서
    hold(v) { try { if (!ready || !seg) return; if (v) { was = yt.getPlayerState() === 1; if (was) yt.pauseVideo(); } else if (was) { was = false; yt.playVideo(); } } catch (e) {} },
    get tv() { return on && !failed; },
    stop: hide, load
  };
  function video(k) {

      const L = CHANT[k].filter(x => x !== last[k]), c = L.length ? L[(Math.random() * L.length) | 0] : CHANT[k][0];
      last[k] = c; return play(c[1], c[2], c[0], 80);
  }
  const stopMusic = K.stopMusic; K.stopMusic = () => { stopMusic(); hide(); };
  const btn = document.getElementById('cheerBtn'), pre = document.getElementById('prepBtn');
  // 경기 전에 재생기를 한 번 켜 둠: 처음 나오는 광고와 아이패드의 첫 터치를 여기서 미리 끝냄
  pre.onclick = () => {
    if (failed) return;
    if (!on) btn.onclick();            // 꺼져 있으면 켜고 준비
    K.unlock(); load(); prep = true; seg = [1106, 1147]; t0 = performance.now(); box.classList.add('on');
    if (ready) start();
  };
  const label = () => { btn.textContent = on ? '📣 응원 영상 보임' : '📣 응원 영상 뺌'; btn.setAttribute('aria-pressed', on); pre.hidden = !on;
    pre.textContent = on && prepared ? '✅ 응원가 준비됨' : '▶ 응원가 준비'; };
  function set(v) { on = v; try { localStorage.setItem(LS, on ? 'on' : 'off'); } catch (e) {} label(); if (on) load(); else hide(); }
  btn.onclick = () => { set(!on); K.toast(on ? '응원 영상이 경기 화면에 나와요' : '응원 영상을 뺐어요. 넣은 음악만 나와요'); };
  // 경기 중에 영상 옆 ✕: 바로 빼고, 던지는 중이면 넣어 둔 응원곡으로 이어 줌
  const x = box.querySelector('#tvOff'); ['pointerdown', 'mousedown', 'touchstart'].forEach(e => x.addEventListener(e, v => v.stopPropagation(), { passive: true }));
  x.onclick = v => { v.stopPropagation(); const d = defOn; set(false); if (d) K.cheer.defence(); K.toast('영상을 뺐어요. 첫 화면에서 다시 켜요'); };
  // 음악 꾸러미를 넣으면 영상은 저절로 뺌. 영상 단추를 직접 누른 적이 있으면 그대로 둠
  K.cheer.packed = () => { let had = null; try { had = localStorage.getItem(LS); } catch (e) {} if (had === null) set(false); return !on; };
  label();
  document.getElementById('startBtn').addEventListener('click', load);
  document.getElementById('homeBtn').addEventListener('click', hide);
})();
