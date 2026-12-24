// ===== 경기 진행 (투구 → 타격 → 타구 → 주루, 수비는 자동) =====
(function () {
  'use strict';
  const K = window.__K;
  const { S, POS, now } = K;
  const ZONE = { hw: 0.27, cy: 0.8, hh: 0.33, z: 0.3 };   // 스트라이크 존 (미터)
  const PATH = [[0, 0], [19.4, 19.4], [0, 38.8], [-19.4, 19.4], [0, 0]];

  // 난이도: 공 속도, 칠 수 있는 시간, 안타 확률, 상대 타자 힘, 번트·도루 성공률
  const DIFFS = {
    easy:   { dur: 950,  win: 190, hit: 1.0,  outHit: 0.08, opp: 0.9,  buntCon: 0.85, buntHit: 0.25, steal: 0.65, marker: true },
    normal: { dur: 760,  win: 130, hit: 0.85, outHit: 0.05, opp: 1.15, buntCon: 0.7,  buntHit: 0.15, steal: 0.5,  marker: false },
    hard:   { dur: 640,  win: 95,  hit: 0.62, outHit: 0.03, opp: 1.3,  buntCon: 0.6,  buntHit: 0.1,  steal: 0.4,  marker: false }
  };
  const D = () => DIFFS[K.diff ? K.diff() : 'normal'] || DIFFS.normal;
  const ballDur = () => D().dur;

  // ---------- 이닝 / 타석 ----------
  // ---------- 하던 경기 저장 (이 기기에만). 공 하나, 타자 한 명이 끝날 때마다 저장해서 언제 나가도 이어서 할 수 있음 ----------
  // next = 이 타석의 결과까지 다 넣은 상태라, 이어서 할 때는 다음 타자(또는 공수 교대)부터
  const PLAY = 'kidball.play.', kind = G => G.league ? 'lg' : 'one';
  function keep(next) {
    const G = K.G; if (!G || G.over) return;
    const g = {}; ['inning', 'top', 'outs', 'balls', 'strikes', 'bases', 'score', 'bat', 'stats', 'ks', 'pc', 'superUsed', 'chargeUsed', 'fullSung', 'league', 'title', 'noTie', 'tag'].forEach(k => { g[k] = G[k]; });
    try { localStorage.setItem(PLAY + kind(G), JSON.stringify({ v: 1, opp: oppNo(), next: !!next, line: K.KT_LINE, pit: K.KT_P, bench: G.usedBench ? [...G.usedBench] : null, g })); } catch (e) {}
  }
  // 저장해 둔 경기. 리그는 지금 할 차례인 바로 그 경기(tag)일 때만
  function saved(k, tag) {
    try { const d = JSON.parse(localStorage.getItem(PLAY + k) || 'null'); return d && d.v === 1 && TEAMS[d.opp] && Array.isArray(d.line) && d.line.length === 9 && d.g && d.g.score && (k === 'one' || d.g.tag === tag) ? d : null; } catch (e) { return null; }
  }
  function drop(k) { try { localStorage.removeItem(PLAY + k); } catch (e) {} }
  function goOn(d) {
    const G = K.G, { balls, strikes, superUsed, chargeUsed, fullSung } = d.g;
    S.runners = []; S.batterRunner = null; S.ball = null; S.view = G.top ? 'bat' : 'pitch';
    if (K.art2d && K.art2d.walk3()) { S.intro = { t0: now(), walk: 1e9, dur: 1e9, swings: 0, wait: now() }; S.view = 'intro'; }
    resetFielders(); K.hud();
    K.banner('이어서 하기', `${G.inning}회 ${G.top ? '초' : '말'}`, `KT ${G.score.kt} : ${G.score.opp} ${K.OPP.short}`, 2000); K.crowd(1.5, 0.15);
    K.later(2300, () => { if (d.next) return afterPA(); startPA(); Object.assign(G, { balls, strikes, superUsed, chargeUsed, fullSung }); keep(); K.hud(); });
  }

  function startHalf() {
    const G = K.G;
    G.outs = 0; G.balls = 0; G.strikes = 0; G.bases = [null, null, null]; keep();
    S.runners = []; S.batterRunner = null; S.ball = null;
    S.view = G.top ? 'bat' : 'pitch';
    if (K.art2d && K.art2d.walk3()) { S.intro = { t0: now(), walk: 1e9, dur: 1e9, swings: 0, wait: now() }; S.view = 'intro'; }      // 공수 교대 때 치는 화면이 잠깐 나오지 않게, 처음부터 덕아웃을 비춤
    resetFielders();
    K.hud();
    const half = (G.title && G.inning === 1 && G.top ? G.title + ' · ' : '') + `${G.inning}회 ${G.top ? '초' : '말'}`;
    const main = G.top ? 'KT 위즈 공격!' : '우리가 던질 차례!';
    K.banner(half, main, G.top ? '공이 오면 치기 버튼!' : '던질 곳을 고르고 던지기!', 2000);
    K.call(false, G.inning > 5 ? null : 'inn' + G.inning + (G.top ? 't' : 'b'), G.top ? (G.inning === 3 ? 'last' : G.inning === 4 ? 'extra' : null) : 'team' + oppNo());
    K.crowd(1.5, 0.15);
    if (G.top && G.inning > 1) K.later(1200, () => K.cheer.chant('half'));
    K.later(G.inning === 1 && G.top ? 5000 : G.top && K.cheer.any ? 9000 : 2900, startPA);   // 첫 회는 인사말이 있어서 조금 더
  }

  function startPA() {
    const G = K.G, wait = S.view === 'intro' && S.intro && S.intro.wait || 0;
    G.balls = 0; G.strikes = 0; G.phase = 'intro';
    G.superUsed = false; G.superArmed = false; G.charge = false; G.chargeUsed = false;
    S.ball = null; S.batterRunner = null; S.batterPose = 'stance'; S.pitcherPose = 'set'; S.aim = null; S.pitcherT0 = 0;
    S.view = G.top ? 'bat' : 'pitch';
    resetFielders(); G.fullSung = false; keep();
    const b = K.curBat();
    K.hud();
    document.getElementById('song').textContent = '';
    if (G.top) {
      document.getElementById('song').textContent = b.song ? '🎵 ' + b.song : '';
      S.intro = { t0: now(), walk: 1e9, dur: 1e9, swings: 0, wait }; S.view = 'intro';
      SET.batterURL(b).catch(() => null).then(u => {
        if (K.G !== G || K.curBat() !== b || G.phase !== 'intro') return;
        K.preMusic(u); walkUp(b, u || K.cheer.any ? 17000 : 8500, u);
      });
    } else {
      K.cheer.defence();                       // KT가 던지는 동안 응원곡이 이어짐
      S.intro = { wait }; walkUp(b, 4600, null);
    }
  }
  // ---------- 타자 등장 장면 ----------
  function walkUp(b, dur, url) {
    const G = K.G, st = G.stats[b.key] || { ab: 0, h: 0 }, el = id => document.getElementById(id);
    G.song = G.top ? { b, url } : null;
    if (G.top) K.stopMusic();       // 앞에서 나오던 응원을 끊고 새 타자의 응원가만
    const walk = G.top ? 4600 : 3000;
    const my = S.intro = { t0: now(), walk, dur, swings: G.top ? (dur > 9000 ? 3 : 1) : 0, warm: S.intro && S.intro.wait };
    // 걸어 나오는 시간표(3D 등장): 계단 끝, 가운데에 멈춤, 다시 걷기, 앞에 섬, 연습 스윙을 시작하는 때들
    my.plan = G.top ? { step: 900, mid: 2300, go: 3500, end: 4950, sw: [2280, 5400] } : { step: 600, mid: 1250, go: 2400, end: 3450, sw: [1230] };
    if (G.top) for (let a = 9800; a < dur - 2200; a += 4300) my.plan.sw.push(a);
    my.plan.sw.forEach(a => K.later(a + 500, () => { if (S.intro === my && my.d3 && S.view === 'intro') K.swoosh(); }));
    S.view = 'intro';
    el('inNo').textContent = b.no; el('inTop').textContent = `${G.top ? 'KT 위즈' : K.OPP.short} ${b.order}번 타자${b.pos ? ' · ' + b.pos : ''}`;
    el('inName').textContent = b.name;
    el('inSub').textContent = b.song && url ? '🎵 ' + b.song : G.top && !url && K.cheer.on ? '🎵 ' + K.cheer.title(b) : st.ab ? `오늘 ${st.ab}타수 ${st.h}안타` : '오늘 첫 타석';
    let sung = false;
    const go = () => {
      if (S.intro !== my || G.phase !== 'intro' || S.view !== 'intro') return;
      S.view = G.top ? 'bat' : 'pitch'; S.batterPose = 'stance';
      if (url && !sung) { sung = true; K.playMusic(url, ATBAT, true); } else K.duckMusic(ATBAT);      // 일찍 넘겨도 등장곡은 나옴
      K.cheer.pitching();
      K.later(G.top ? 900 : 300, firstPitch);
    };
    el('introSkip').onclick = go;
    K.later(dur, go);
    const on = G.bases.map((r, i) => r ? i + 1 : '').join('');
    if (G.top) {
      if (url) { K.later(3300, () => { if (S.intro === my && S.view === 'intro') { sung = true; K.playMusic(url, 0.85, true); } }); }
      else K.later(3300, () => { if (S.intro === my && S.view === 'intro') K.cheer.batter(b); });   // 이름을 부른 다음 응원가
      K.crowd(2.5, 0.16);
      K.later(700, () => K.call(false, 'kb' + b.order, K.voxName(b.name), on === '123' ? 'full' : on && Math.random() < 0.5 ? 'ron' + on : null, on.length > 1 ? K.maybe(0.35, 'a_chance') : null));
    } else {
      K.later(400, () => K.call(false, 'bat' + b.order, K.voxName(b.name), on === '123' ? 'oppfull' : null, on === '123' ? K.maybe(0.6, 'a_crisis') : null));
    }
  }
  // ---------- 타석 내내 나오는 응원곡 ----------
  // 등장곡이 끝나면 처음부터 다시. 풀카운트 응원처럼 다른 곡이 끼어들었다가 끝나도 그 타자의 곡으로 돌아옴
  const ATBAT = 0.42;                                  // 타석에 있을 때의 크기 (해설이 나오면 저절로 더 작아짐)
  function keepSong() {
    const G = K.G, s = G && G.song; if (!G || G.over || !G.top || !s || S.view !== 'bat' || G.phase === 'end' || K.curBat() !== s.b || K.musicOn()) return;
    if (s.url) K.playMusic(s.url, ATBAT, true); else if (!K.cheer.tv) K.cheer.batter(s.b);
  }
  K.musicEnd = () => K.later(250, keepSong);
  const songOff = () => { K.G.song = null; K.cheer.stop(); K.fadeMusic(700); };      // 아웃이면 서서히 끝냄
  function firstPitch() {
    K.duckMusic(K.G.top ? ATBAT : 0.3);
    nextPitch();
  }
  function nextPitch() {
    const G = K.G;
    S.view = G.top ? 'bat' : 'pitch';
    S.batterPose = G.buntArmed ? 'bunt' : 'stance'; S.pitcherPose = 'set'; S.ball = null;
    K.updateRunBtns();
    if (G.top) {
      G.phase = 'windup'; keepSong();
      if (!G.buntArmed && !G.stealArmed) K.hint('');
      K.later(700, () => {
        const inZone = Math.random() < 0.62;
        const x = inZone ? (Math.random() * 1.5 - 0.75) : (Math.random() < 0.5 ? -1.6 : 1.6);
        const y = inZone ? (Math.random() * 1.5 - 0.75) : (Math.random() * 1.6 - 0.8);
        throwBall({ inZone, x, y });
      });
    } else {
      G.phase = 'aim';
      S.aim = null; K.cheer.defence();
      K.hint('던질 곳을 골라요 👉 던지기!');
      // 저절로 던지지 않음: 던지기 버튼(또는 카메라 앞 던지는 동작)을 할 때까지 기다림
    }
  }

  // ---------- 투구 ----------
  function throwBall(t) {
    const G = K.G;
    G.phase = 'pitch';
    S.pitcherPose = 'pitch'; S.pitcherT0 = now();
    K.duckMusic(G.top ? ATBAT : 0.3); if (!G.top) K.cheer.pitching();
    const pc = ++G.pc[G.top ? 'opp' : 'kt'];
    K.hud();
    if (K.talking() || t.super) { /* 다른 말을 하는 중이면 던지는 말은 생략 */ }
    else if (G.balls + G.strikes === 0) K.call(false, pc === 1 ? 'wind3' : ['wind1', 'wind2']);
    else if (Math.random() < 0.4) K.call(false, ['wind1', 'wind2', 'wind4']);
    K.later(Math.round(1000 * CH.RELEASE), () => {
      const dur = ballDur();
      const side = G.top ? 1 : -1;                         // 우리가 던질 때는 투수 뒤에서 보니까 화면의 왼쪽 = 경기장의 오른쪽
      const to = [side * t.x * ZONE.hw, ZONE.cy - t.y * ZONE.hh, ZONE.z];
      S.ball = { mode: 'pitch', t0: now(), dur: t.super ? dur * 0.8 : dur, from: [-0.4, 2.0, 17.3], to, inZone: t.inZone, aim: t, done: false, swung: false, super: !!t.super };
      G.pitch = S.ball;
      if (G.top && G.buntArmed) S.ball.bunt = true;
      if (G.top && G.stealArmed) S.ball.steal = stealBase();
      if (!G.top) planAISwing(S.ball);
    });
  }
  function pickAim(t) {
    const G = K.G;
    if (!G || G.phase !== 'aim') return;
    S.aim = t;
    K.beep(880, 0.06, 'square', 0.08);
    document.querySelectorAll('#pad button').forEach((b, i) => b.classList.toggle('on', i === t.cell));
    K.hint(t.inZone ? '좋아요! 던지기 버튼!' : '바깥으로 빼요! 던지기 버튼!');
  }
  function doThrow() {
    const G = K.G;
    if (!G || G.phase !== 'aim') return;
    let t = S.aim || { inZone: true, x: Math.random() * 1.5 - 0.75, y: Math.random() * 1.5 - 0.75 };
    if (G.superArmed) {   // 슈퍼볼은 항상 스트라이크 존으로
      if (!t.inZone) t = { inZone: true, x: 0, y: 0, cell: 4 };
      t.super = true; G.superArmed = false; G.superUsed = true;
      K.pop('🔥 슈퍼볼!'); K.call(true, 'superball');
    }
    document.querySelectorAll('#pad button').forEach(b => b.classList.remove('on'));
    K.hint('');
    throwBall(t);
  }

  // ---------- 타격 ----------
  // 공을 칠 수 없는 때에 몸으로 휘둘렀을 때: 스트라이크로 세지 않고 캐릭터만 휘두름 (가만히 서 있으면 안 알아챈 것처럼 보여서)
  function airSwing(diff) {
    const G = K.G; let t0 = now(); if (S.batterPose === 'swing' && t0 - S.swingT0 < 700) return;
    S.batterPose = 'swing'; S.swingT0 = t0 -= SKIP; K.later(90 - SKIP, K.swoosh); if (diff) timing(diff, D().win);
    K.later(620, () => { if (S.batterPose === 'swing' && S.swingT0 === t0) S.batterPose = G.buntArmed ? 'bunt' : 'stance'; });
  }
  const SKIP = 60;       // 카메라가 알아챘을 때는 이미 휘두르는 중이라, 캐릭터는 준비 동작 60ms를 건너뛰고 바로 따라 휘두름
  // 휘두른 때가 빨랐는지 늦었는지: 막대 위에 공으로 보여 줌. diff는 딱 맞는 때와의 차이(ms, 음수 = 빠름), win은 맞힐 수 있는 폭
  let told = 0;
  function timing(diff, win) {
    const el = document.getElementById('tmg'), p = diff / win, a = Math.abs(p), n = ++told;
    el.querySelector('b').textContent = a < 0.3 ? '딱 좋아요!' : (a < 1 ? '조금 ' : '너무 ') + (p < 0 ? '빨랐어요' : '늦었어요');
    el.style.setProperty('--x', 50 + 47 * Math.max(-1, Math.min(1, p / 2)) + '%');
    el.className = ''; void el.offsetWidth; el.className = 'on ' + (a < 0.3 ? 'good' : a < 1 ? 'near' : 'far');
    setTimeout(() => { if (n === told) el.className = ''; }, 1900);
  }
  // opt.cam = 카메라로 알아챈 휘두르기. weak = 뒤로 당기는 것일 수도 있음(공이 칠 자리에 있을 때만 침), ago = 그 움직임이 몇 ms 전이었는지
  function camSwing(opt) {
    const G = K.G, b = S.ball, real = !opt.weak && !opt.ago;
    if (S.view !== 'bat' || G.phase === 'end' || (b && (b.mode !== 'pitch' || b.swung))) return false;
    if (G.buntArmed && G.buntCam && real) { G.buntArmed = false; if (b && !b.done) b.bunt = false; K.hint(''); K.updateRunBtns(); }       // 손을 모으고 기다린 것을 번트로 잘못 알았을 때
    if (G.buntArmed || (b && b.bunt)) return false;
    if (!b) { if (!opt.weak) airSwing(); return false; }
    const el = now() - (opt.ago || 0) - b.t0 - opt.lag, diff = el - (b.dur - 125 + SKIP), hit = !b.done && Math.abs(diff) < D().win * (G.charge ? 1.5 : 1);
    if (hit && !opt.ago) return true;
    if (!b.done && real && el >= b.dur * 0.35) return true;                   // 헛스윙
    if (opt.weak && !b.done) return false;                                                                      // 뒤로 당기는 것 같으면 조금 더 지켜봄
    airSwing(diff); return false;
  }
  function onSwing(opt) {
    const G = K.G;
    const lag = (opt && opt.lag) || 0;   // TV·카메라 지연 보정 (동작 인식일 때)
    if (!G || !G.top || (opt && opt.cam && !camSwing(opt))) return;
    const b = S.ball;
    if (b && b.mode === 'pitch' && b.done && !b.swung && !b.bunt && !b.late && !(opt && opt.cam) && S.view === 'bat' && G.phase !== 'end') {      // 공이 지나간 뒤에 누름: 늦었다고 알려 줌
      const late = now() - b.t0 - (b.dur - 125); if (late < 700) { b.late = true; airSwing(late); } return;
    }
    if (!b || b.mode !== 'pitch' || b.done || b.swung || b.bunt) return;
    const el = now() - b.t0 - lag, skip = opt && opt.cam ? SKIP : 0;
    if (el < b.dur * 0.35) return;            // 너무 일찍 누르면 무시 (아이용)
    b.swung = true;
    S.batterPose = 'swing'; S.swingT0 = now() - skip;
    const ideal = b.dur - 125 + skip;
    const win = D().win * (G.charge ? 1.5 : 1);
    const diff = el - ideal;                   // 음수 = 빠름(당겨침)
    timing(diff, win);
    if (Math.abs(diff) < win) {
      const q = 1 - Math.abs(diff) / win;
      const spray = Math.max(-0.95, Math.min(0.95, diff / win * 0.7 + (Math.random() - 0.5) * 0.25));
      b.pending = true;
      if (G.charge) { G.charge = false; G.chargeUsed = true; S.hotUntil = now() + 900; setTimeout(() => contactAt(b, { k: 'hit', t: 'hr', super: true }, spray * 0.6), 125 - skip); }
      else setTimeout(() => contactAt(b, contact((0.38 + 0.42 * q) * D().hit, q, !b.inZone, skill()), spray), 125 - skip);
    } else {
      b.missSwing = true;
      K.later(90 - skip, K.swoosh);
    }
  }
  function planAISwing(b) {
    if (b.super) {   // 불꽃 슈퍼볼은 절대 못 쳐요
      b.ai = setTimeout(() => { if (b.done) return; b.swung = true; b.missSwing = true; S.batterPose = 'swing'; S.swingT0 = now(); K.later(90, K.swoosh); }, b.dur - 125);
      return;
    }
    const sw = b.inZone ? Math.random() < 0.6 : Math.random() < 0.2;
    if (!sw) { b.aiTake = true; return; }
    const con = b.inZone ? Math.random() < 0.68 : Math.random() < 0.3;
    b.ai = setTimeout(() => {
      if (b.done) return;
      b.swung = true; S.batterPose = 'swing'; S.swingT0 = now();
      if (con) b.pending = true;
      else K.later(110, K.swoosh);
      if (con) setTimeout(() => contactAt(b, contact(0.42 * D().opp, 0.5, !b.inZone, skill()), (Math.random() - 0.5) * 1.5), 125);
      else b.missSwing = true;
    }, b.dur - 125);
  }
  // 볼(존 밖 공)을 치면 거의 파울이나 아웃이에요
  // 타이밍이 어긋날수록(q가 0.5보다 작을수록) 안타가 조금 줄고 내야 땅볼이나 뜬공이 조금 늘어요
  // 타순에 따라 1~2번은 안타가, 3~5번은 홈런과 2루타가 잘 나오고 8~9번은 조금 덜 나와요 (data.js의 ORDER)
  const skill = () => { const b = K.curBat(); return /^bn/.test(b.key) ? [1, 0] : ORDER[b.order - 1] || [1, 0]; };
  function contact(hitP, q, outside, B = [1, 0]) {
    hitP *= B[0];
    const off = Math.max(0, 1 - q / 0.5);
    if (outside) hitP *= D().outHit;
    hitP *= 1 - 0.25 * off;
    if (Math.random() < hitP) {
      const r = Math.random() + q * 0.08 + B[1];
      const t = r < 0.6 ? 'single' : r < 0.84 ? 'double' : r < 0.92 ? 'triple' : 'hr';
      return { k: 'hit', t };
    }
    if (Math.random() < (outside ? 0.55 : 0.28 - 0.08 * off)) return { k: 'foul' };
    return { k: 'out', t: Math.random() < 0.5 ? 'ground' : 'fly', near: Math.random() < 0.6 * off };      // near: 뜬공이 내야에 떨어짐
  }

  // 공이 홈에 도착 (안 쳤거나 헛스윙)
  function ballArrived(b) {
    if (b.resolved) return;
    b.resolved = true; b.done = true;
    if (b.bunt) return buntAt(b);
    K.mitt();
    const r = b.missSwing ? { k: 'strike', miss: true } : b.inZone ? { k: 'strike' } : { k: 'ball' };
    if (b.steal != null) return stealPlay(b.steal, r);
    resolve(r);
  }

  // ---------- 번트 ----------
  function onBunt(cam) {
    const G = K.G;
    if (!G || !G.top || G.over) return;
    const b = S.ball;
    if (b && b.mode === 'pitch' && (b.done || b.swung)) return;
    if (G.phase === 'field' || G.phase === 'end') return;
    G.buntArmed = !G.buntArmed; G.buntCam = cam === true;
    if (b && b.mode === 'pitch') b.bunt = G.buntArmed;
    S.batterPose = G.buntArmed ? 'bunt' : 'stance'; S.buntT0 = now();
    K.beep(G.buntArmed ? 740 : 440, 0.06, 'square', 0.07);
    K.hint(G.buntArmed ? '번트 자세! 공이 오면 자동으로 대요' : '');
    K.updateRunBtns();
  }
  function buntAt(b) {
    const G = K.G, d = D();
    const con = Math.random() < (b.inZone ? d.buntCon : d.buntCon * 0.45);
    if (!con) { K.mitt(); K.swoosh(); return resolve({ k: 'strike', miss: true, bunt: true }); }
    S.flash = now();
    K.batCrack(0.3);
    if (Math.random() < 0.22) {
      S.ball = { mode: 'foulpop', t0: now(), dur: 500, from: b.to, dir: Math.random() < 0.5 ? -1 : 1 };
      return resolve({ k: 'foul', bunt: true });
    }
    const res = { k: 'bunt', t: Math.random() < d.buntHit ? 'single' : 'sac' };
    K.call(true, 'bunt1');
    S.ball = { mode: 'launch', t0: now(), from: b.to, spray: 0, up: -0.6 };
    setTimeout(() => playInField(res, Math.random() < 0.5 ? -0.75 : 0.75), K.art2d && K.art2d.ready ? 620 : 300);
  }

  // ---------- 도루 ----------
  function stealBase() {             // 뛸 주자 (앞 베이스가 비어 있는 가장 앞 주자), 없으면 null
    const B = K.G.bases;
    if (B[1] && !B[2]) return 1;
    if (B[0] && !B[1]) return 0;
    return null;
  }
  function onSteal() {
    const G = K.G;
    if (!G || !G.top || G.over || stealBase() === null) return;
    const b = S.ball;
    if (b && b.mode === 'pitch' && b.done) return;
    if (G.phase === 'field' || G.phase === 'end') return;
    G.stealArmed = !G.stealArmed;
    if (b && b.mode === 'pitch') b.steal = G.stealArmed ? stealBase() : null;
    K.beep(G.stealArmed ? 880 : 440, 0.06, 'square', 0.07);
    K.hint(G.stealArmed ? (stealBase() === 1 ? '2루 주자가 3루로 뛸 거예요!' : '1루 주자가 2루로 뛸 거예요!') : '');
    K.updateRunBtns();
  }
  // 아웃·세이프: 주자가 공보다 먼저 닿으면 세이프, 공이 먼저면 아웃. 판정 글자도 공이 닿은 바로 그때 나와요
  const FIRST = [18.7, 19.0];
  function race(r, ballAt, chance) {   // 주자가 베이스에 닿을 시간을 정하고, 그 시간으로 판정
    r.per = (ballAt + (Math.random() < chance ? -1 : 1) * (130 + Math.random() * 170) - r.t0) / (r.to - r.from);
    const safe = r.t0 + r.per * (r.to - r.from) <= ballAt;
    if (!safe) r.out = ballAt;
    return safe;
  }
  function cover(key, T, ms) {         // 수비수가 1루로 가서 공 받을 준비
    const f = S.fielders.find(x => x.key === key);
    if (f) { f.from = f.pos.slice(); f.to = FIRST.slice(); f.t0 = T; f.t1 = T + ms; }
  }
  // 판정 글자: 2D 타구 화면이면 그 베이스 옆에, 아니면 화면 가운데에
  function verdict(text, cls, good) {
    const b = S.ball, flat = b && b.mode === 'field' && S.view === 'field' && K.art2d && K.art2d.usable('field');
    if (!flat) return K.pop(text, cls);
    const e = b.segs[b.segs.length - 1].to, p = b.judge || { x: e[0], z: e[2] };
    b.tag = { text, good, t: now(), x: p.x, z: p.z };
  }
  // 점수가 들어오면 큰 점수판을 띄우고 숫자를 바꿔요
  function addRuns(sd, runs, wait) {
    const G = K.G, was = G.score[sd]; G.score[sd] += runs; if (!runs) return;
    const other = G.score[sd === 'kt' ? 'opp' : 'kt'];
    K.later(wait, () => K.scoreUp(sd, was, was + runs, other));
  }
  function stealPlay(from, pitchRes) {
    const G = K.G;
    G.phase = 'field'; S.view = 'field';
    const T = now() + 150, to = from + 1;
    const runner = G.bases[from];
    const BASE = [[19.4, 19.4], [0, 38.8], [-19.4, 19.4]];
    const tgt = BASE[to];
    // 포수가 송구, 커버 수비수가 베이스로
    const ballAt = T + 1000;
    S.ball = { mode: 'field', segs: [{ from: [0, 1.6, -0.6], to: [tgt[0], 1.2, tgt[1]], t0: T + 250, dur: 750, peak: 1.2 }], judge: { at: ballAt, x: tgt[0], z: tgt[1] } };
    const cv = S.fielders.find(f => f.key === (to === 1 ? 'SS' : '3B'));
    if (cv) { cv.from = cv.pos.slice(); cv.to = [tgt[0] + (to === 1 ? -0.8 : 0.8), tgt[1] - 0.6]; cv.t0 = T; cv.t1 = T + 800; }
    S.runners = [];
    G.bases.forEach((r, i) => { if (r) S.runners.push({ p: r, from: i + 1, to: i === from ? i + 2 : i + 1, t0: T - 400, per: 1250 }); });
    const safe = race(S.runners.find(r => r.to > r.from), ballAt, D().steal);
    K.call(true, 'steal1');
    setTimeout(() => {
      if (!K.G || K.G.over) return;
      G.stealArmed = false;
      if (safe) {
        G.bases[to] = runner; G.bases[from] = null;
        verdict('세이프!', '', true); K.call(true, to === 1 ? 'safe2' : 'safe3', K.maybe(0.5, 'a_steal')); K.crowd(1.4, 0.25); K.fanfare();
      } else {
        G.bases[from] = null; G.outs++;
        verdict('아웃!', 'blue'); K.call(true, 'cs', K.maybe(0.5, 'a_cs'));
      }
      K.hud();
      K.later(1500, () => {
        S.runners = []; S.ball = null;
        S.view = 'bat';
        if (G.outs >= 3) { G.phase = 'end'; return endHalf(); }
        resolve(pitchRes);
      });
    }, ballAt + 60 - now());
  }

  function contactAt(b, res, spray) {
    if (b.resolved) return;
    b.resolved = true; b.done = true;
    S.flash = now();
    const power = res.k === 'hit' ? (res.t === 'hr' ? 1 : 0.85) : res.k === 'foul' ? 0.45 : 0.65;
    K.batCrack(power);
    if (res.k === 'foul') {
      K.flySound('foul', 0.6);
      S.ball = { mode: 'foulpop', t0: now(), dur: 700, from: b.to, dir: spray < 0 ? -1 : 1 };
      return resolve(res);
    }
    const flat = K.G.top && K.art2d && K.art2d.usable('bat'), hr = res.t === 'hr';
    const hold = flat && hr ? (res.super ? 640 : 460) : 0;      // 홈런은 맞은 순간 화면이 잠깐 멈춰요
    S.ball = { mode: 'launch', t0: now(), from: b.to, spray, up: res.t === 'ground' ? -0.3 : 1, hold, hr: hr ? (res.super ? 2 : 1) : 0, hit: res.k === 'hit' };
    if (res.super) S.superHR = now();
    const go = () => {
      if (!K.G || K.G.over) return;
      K.crowd(hr ? 3 : 1.6, res.k === 'hit' ? 0.3 : 0.18);
      if (res.super) S.shakeUntil = now() + 900; else if (hold) S.shakeUntil = now() + 520;
      if (res.t !== 'ground' && res.k !== 'bunt') K.flySound(hr ? 'hr' : 'hit', hr ? 0.85 : res.k === 'hit' ? 0.75 : 0.55);      // 땅볼과 번트는 날아가지 않음
      K.call(true, res.super ? 'superhit' : hr ? ['big1', 'big2'] : ['hit1', 'hit2', 'hit3', 'hit4']);
    };
    if (hold) setTimeout(go, hold); else go();
    setTimeout(() => playInField(res, spray), flat ? (hold ? 880 + hold : S.batterPose === 'bunt' ? 620 : 800) : !K.G.top && K.art2d && K.art2d.usable('pitch') ? 560 : 380);   // 2D 타석에서는 마무리 자세까지 보여 줌
  }

  // ---------- 타구 → 수비 화면 ----------
  function playInField(res, spray) {
    const G = K.G;
    if (!G || G.over) return;
    G.phase = 'field';
    S.view = 'field';
    if (G.top || !K.cheer.def) K.stopMusic();
    const A = Math.PI / 4;
    let a = spray * A * 0.85;
    const segs = []; let catchBy = null, end = 0, ballAt = 0;      // ballAt: 1루로 던진 공이 닿는 시간
    const T = now() + 100;
    const land = (dist, ang) => [Math.sin(ang) * dist, Math.cos(ang) * dist];
    if (res.k === 'hit') {
      const d = { single: 62, double: 86, triple: 96, hr: 125 }[res.t];
      const pk = { single: 9, double: 17, triple: 20, hr: 34 }[res.t];
      if (res.t === 'single') a = gapAngle(a);
      if (res.t === 'triple') a = Math.sign(a || 1) * A * 0.88;
      const L = land(d, a);
      const fly = 900 + d * 13;
      segs.push({ from: [0, 1, 0.4], to: [L[0], 0, L[1]], t0: T, dur: fly, peak: pk });
      if (res.t !== 'hr') {
        const rollD = Math.min(97, d + (res.t === 'single' ? 8 : 12));
        const R2 = land(rollD, a);
        segs.push({ from: [L[0], 0, L[1]], to: [R2[0], 0, R2[1]], t0: T + fly, dur: 600, peak: 1.2 });
        catchBy = { pt: R2, t: T + fly + 600, kind: 'pickup' };
        end = T + fly + 600 + 300;
      } else end = T + fly + 200;
    } else if (res.k === 'bunt') {
      // 천천히 굴러가는 번트 → 3루수나 1루수가 달려와서 1루로 송구
      const left = spray < 0;
      const key = left ? '3B' : '1B';
      const L = left ? [-5.5, 9] : [5.5, 9];
      const roll = 1050;
      segs.push({ from: [0, 0.4, 0.4], to: [L[0], 0.08, L[1]], t0: T, dur: roll, peak: 0.25, bounce: 2 });
      catchBy = { key, pt: L, t: T + roll + 150, kind: 'catch' };
      cover(key === '1B' ? '2B' : '1B', T, key === '1B' ? 1100 : 700);
      ballAt = T + roll + 350 + 480;
      segs.push({ from: [L[0], 1.3, L[1]], to: [19.4, 1.3, 19.4], t0: ballAt - 480, dur: 480, peak: 1.0 });
      end = ballAt + 400;
    } else if (res.t === 'ground') {
      const key = pickOne(['3B', 'SS', '2B', '1B'].filter(k => k !== '1B' || Math.random() < 0.3));
      const f = POS[key];
      const dv = dive(key === '1B' ? 0 : 0.2), way = f[0] < 0 ? 1 : -1;
           // 가끔은 옆으로 빠지는 공을 몸을 날려 막고, 일어나서 던짐
      const ang = Math.atan2(f[0], f[1]) + (dv ? way * 6.5 / Math.hypot(f[0], f[1]) : (Math.random() - 0.5) * 0.12);
      const dist = Math.hypot(f[0], f[1]) - 1.5;
      const L = land(dist, ang);
      const roll = 600 + dist * 10;
      segs.push({ from: [0, 0.6, 0.4], to: [L[0], 0.3, L[1]], t0: T, dur: roll, peak: 1.6, bounce: 3 });
      if (dv) { res.dive = 'low'; setTimeout(() => { if (!G.over) K.call(true, 'dive'); }, T + roll - now()); }
      catchBy = { key, pt: L, t: T + roll, kind: 'catch', dive: dv && { t: T + roll, dir: way, low: true } };
      const thr = key === '1B' ? 300 : 460;               // 1루수가 잡으면 2루수가 1루로 와서 받아요
      cover(key === '1B' ? '2B' : '1B', T, key === '1B' ? 1100 : 700);
      ballAt = T + roll + (dv ? 760 : 230) + thr;
      segs.push({ from: [L[0], 1.4, L[1]], to: [19.4, 1.4, 19.4], t0: ballAt - thr, dur: thr, peak: key === '1B' ? 0.5 : 1.5 });
      end = ballAt + 450;
    } else {
      const key = pickOne(res.near ? ['SS', '2B', '3B', '1B'] : ['LF', 'CF', 'RF', 'SS', '2B']);
      const f = POS[key];
      const dv = res.dive = dive(0.3), far = f[1] > 50, way = far ? (Math.random() < 0.5 ? -1 : 1) : f[0] < 0 ? 1 : -1;      // 가끔은 낮고 빠른 공을 몸을 날려 잡음
      const L = dv ? [f[0] + way * (far ? 11 + Math.random() * 3 : 7 + Math.random() * 1.5), f[1] + (Math.random() - 0.6) * 5] : [f[0] + (Math.random() - 0.5) * 8, f[1] + (Math.random() - 0.3) * 8];
      const dist = Math.hypot(L[0], L[1]);
      const fly = dv ? 950 + dist * 10 : 1200 + dist * 14;
      segs.push({ from: [0, 1, 0.4], to: [L[0], dv ? 0.6 : 1.3, L[1]], t0: T, dur: fly, peak: dv ? 7 + dist * 0.1 : 14 + dist * 0.25 });
      catchBy = { key, pt: L, t: T + fly, kind: 'catch', dive: dv && { t: T + fly, dir: way } };
      end = T + fly + 500;
    }
    S.ball = { mode: 'field', segs, hr: res.t === 'hr', super: !!res.super, kt: G.top, judge: ballAt ? { at: ballAt, x: 19.4, z: 19.4 } : null };
    // 수비수 자동 이동
    if (catchBy) {
      let key = catchBy.key;
      if (!key) {
        let best = 1e9;
        for (const k of ['LF', 'CF', 'RF', 'SS', '2B', '3B', '1B']) {
          const f = POS[k], dd = Math.hypot(f[0] - catchBy.pt[0], f[1] - catchBy.pt[1]);
          if (dd < best) { best = dd; key = k; }
        }
      }
      res.by = key; res.side = a;   // 해설이 방향을 맞게 말하도록
      const fd = S.fielders.find(f => f.key === key);
      if (fd) { fd.from = fd.pos.slice(); fd.to = catchBy.pt.slice(); fd.t0 = T + 150; fd.t1 = catchBy.t; }
      if (fd && catchBy.dive) { fd.dive = catchBy.dive; fd.to[0] -= fd.dive.dir * 5; setTimeout(() => { if (!G.over) K.crowd(1.2, 0.22); }, fd.dive.t - now()); }      // 뻗은 글러브가 공에 닿게 몸은 5미터 앞에서
    }
    // 주자 이동
    const b = K.curBat();
    const n = res.k === 'hit' ? { single: 1, double: 2, triple: 3, hr: 4 }[res.t] : 0;
    S.runners = [];
    if (res.k === 'hit') {
      G.bases.forEach((r, i) => { if (r) S.runners.push({ p: r, from: i + 1, to: Math.min(4, i + 1 + n), t0: T + 200, per: 900 }); });
      S.runners.push({ p: b, from: 0, to: Math.min(4, n), t0: T + 250, per: 900 });
    } else if (res.k === 'bunt') {
      G.bases.forEach((r, i) => { if (r) S.runners.push({ p: r, from: i + 1, to: Math.min(4, i + 2), t0: T + 100, per: 1100 }); });
      const r = { p: b, from: 0, to: 1, t0: T + 150 };
      race(r, ballAt, res.t === 'single' ? 1 : 0); S.runners.push(r);
    } else if (res.t === 'ground') {
      G.bases.forEach((r, i) => { if (r) S.runners.push({ p: r, from: i + 1, to: i + 1, t0: T, per: 900 }); });
      const r = { p: b, from: 0, to: 1, t0: T + 200 };
      race(r, ballAt, 0); S.runners.push(r);
    } else {
      G.bases.forEach((r, i) => { if (r) S.runners.push({ p: r, from: i + 1, to: i + 1, t0: T, per: 900 }); });
    }
    const popAt = res.k === 'hit' ? segs[0].t0 + segs[0].dur : ballAt ? ballAt + 60 : catchBy.t;
    setTimeout(() => resolve(res), Math.max(0, popAt - now()));
    S.fieldEnd = end;
  }
  function gapAngle(a) {
    const gaps = [-0.42, 0, 0.42];
    return gaps.reduce((p, c) => (Math.abs(c - a) < Math.abs(p - a) ? c : p)) + (Math.random() - 0.5) * 0.25;
  }
  const dive = p => Math.random() < p;
  const pickOne = a => a[(Math.random() * a.length) | 0];

  // ---------- 판정 결과 ----------
  function resolve(o) {
    const G = K.G;
    if (!G || G.over) return;
    const sd = K.batSide(), b = K.curBat(), ktB = G.top;
    const st = G.stats[b.key] || (G.stats[b.key] = { ab: 0, h: 0 }); if (!st.n) Object.assign(st, { n: b.name, no: b.no, kt: ktB, hr: 0, rbi: 0 });
    const had = G.score[sd]; G.now = { st, sd, had };              // 리그 기록용: 홈런, 타점, 삼진
    if (o.k !== 'strike' && o.k !== 'ball' && o.k !== 'foul') { G.buntArmed = false; G.stealArmed = false; }
    switch (o.k) {
      case 'bunt': {
        if (o.t === 'single') {
          st.ab++; st.h++;
          const runs = advance(1, b);
          addRuns(sd, runs, 1400);
          verdict('세이프!', '', true); K.call(true, 'bunthit', runLine(runs), K.maybe(0.5, 'a_bunt'));
          K.fanfare(); K.crowd(1.4, 0.25);
        } else {
          G.outs++;
          let runs = 0;
          if (G.outs < 3) {
            const nb = [null, null, null];
            G.bases.forEach((r, i) => { if (!r) return; if (i + 2 >= 4) runs++; else nb[i + 1] = r; });
            G.bases = nb; addRuns(sd, runs, 1400);
          }
          verdict('아웃!', 'blue');
          if (G.outs < 3) K.call(true, 'sac', runLine(runs), K.maybe(0.5, 'a_bunt'));
          else K.call(true, 'buntout');
        }
        S.batterPose = 'stance';
        return endPA(G.score[sd] > had ? 3700 : 2000);
      }
      case 'strike':
        G.strikes++;
        if (G.strikes >= 3) {
          G.outs++; st.ab++; ko(); if (ktB) songOff();
          K.pop('삼진!', ktB ? 'blue' : '');
          if (ktB) K.call(true, G.outs < 3 ? ['ko1', 'ko2'] : 'ko1', outLine(), K.maybe(0.4, 'a_k1', 'a_sw3'));
          else K.sayOr('v_k', pickOne(['삼진! 멋진 공이에요!', '삼진 아웃! 최고의 투구!']), true);
          if (!ktB) K.crowd(1.4, 0.25);
          return endPA(1500);
        }
        K.pop(o.miss ? '헛스윙!' : '스트라이크!', 'blue');
        if (ktB) K.call(false, o.bunt ? 'sw3' : o.miss ? ['sw1', 'sw2', 'sw3'] : ['st1', 'st2', 'st3'], cnt(), G.balls === 3 ? K.maybe(0.5, 'a_full') : null);
        else K.sayOr('v_strike', (o.miss ? '헛스윙! 스트라이크! ' : '스트라이크! ') + count());
        break;
      case 'ball':
        G.balls++;
        if (G.balls >= 4) {
          const runs = walk(b);
          addRuns(sd, runs, 1000);
          K.pop('볼넷', 'blue');
          K.call(true, runs ? 'bbrun' : ktB ? ['bb1', 'bb2'] : 'bb1', ktB ? K.maybe(0.3, 'a_ball') : null);
          if (ktB) K.cheer.chant('walk');
          return endPA(ktB && K.cheer.any ? 4500 : runs ? 3400 : 1500);
        }
        K.pop('볼', 'blue'); K.call(false, ktB ? ['ball1', 'ball2', 'ball3'] : ['ball1', 'ball2'], cnt(), G.balls === 3 && G.strikes === 2 ? K.maybe(0.5, 'a_full') : null);
        break;
      case 'foul':
        if (G.strikes < 2) G.strikes++;
        else if (o.bunt) {   // 2스트라이크 번트 파울은 삼진
          G.outs++; st.ab++; ko(); songOff(); G.buntArmed = false;
          K.pop('삼진!', 'blue'); K.call(true, 'buntk', outLine());
          return endPA(1500);
        }
        K.pop('파울', 'blue'); K.call(false, o.bunt ? 'buntfoul' : ['foul1', 'foul2', 'foul3'], cnt(), ktB && G.strikes === 2 ? K.maybe(0.25, 'a_foul') : null);
        break;
      case 'hit': {
        st.ab++; st.h++; if (o.t === 'hr') st.hr++;
        const n = { single: 1, double: 2, triple: 3, hr: 4 }[o.t];
        const runs = advance(n, b);
        addRuns(sd, runs, o.t === 'hr' ? 2150 : 1400);
        const label = o.super ? '⚡ 슈퍼 홈런!!' : { single: '안타!', double: '2루타!', triple: '3루타!', hr: '홈런!!' }[o.t];
        K.pop(label, (o.super ? 'gold' : ktB ? '' : 'red') + (o.t === 'hr' ? ' hr' : ''));
        let line, hr = o.t === 'hr';
        if (o.super) line = 'superhr';
        else if (hr) line = !ktB ? 'opphr' : runs === 4 ? 'grand' : ['hr1', 'hr2', 'hr3', 'hr4'];
        else if (o.t === 'single') line = !ktB ? 'opphit' : ['single1', 'single2', o.side > 0.25 ? 'single3' : o.side < -0.25 ? 'single4' : 'single1'];
        else line = o.t === 'double' ? ['double1', 'double2'] : ['triple1', 'triple2'];
        const an = !ktB ? null : o.super ? K.maybe(0.8, 'a_super') : hr ? K.maybe(0.8, 'a_hr1', 'a_hr2', 'a_hr3') : K.maybe(0.35, 'a_hit1', 'a_hit2', 'a_hit3');
        K.call(true, line, hr && runs < 2 && !scoreTurn(runs) ? null : runs === 4 && !scoreTurn(runs) ? null : runLine(runs), an);
        if (ktB) {
          K.fanfare();
          if (o.t === 'hr' || runs) K.cheer.chant(o.t === 'hr' ? 'hr' : 'hit');
        }
        return endPA(ktB && K.cheer.any && (o.t === 'hr' || runs) ? 7500 : o.t === 'hr' ? 4300 : runs ? 3600 : 2300);
      }
      case 'out':
        st.ab++;
        G.outs++;
        verdict(o.dive === true ? '다이빙 캐치!' : '아웃!', ktB ? 'blue' : '', !ktB);
        if (o.dive === true) K.call(true, 'dive', outLine(), !ktB ? K.maybe(0.6, 'a_out2') : null);
        else K.call(o.dive !== 'low', o.t === 'ground' ? (o.by === 'SS' ? 'gr2' : o.by === '2B' ? 'gr3' : o.by === '1B' ? 'line' : 'gr1')
          : o.by === 'CF' ? ['fl1', 'fl2'] : 'fl1', outLine(), !ktB ? K.maybe(0.35, 'nice', 'a_out2') : K.maybe(0.35, 'a_out1'));
        return endPA(o.dive ? 2300 : 1600);
    }
    K.hud();
    const full = ktB && G.balls === 3 && G.strikes === 2 && !G.fullSung;       // 풀카운트 응원은 한 타석에 한 번만
    if (full) { G.fullSung = true; K.later(400, () => K.cheer.chant('full')); }
    keep(); K.later(full && o.k !== 'foul' && K.cheer.any ? 4500 : 1200, nextPitch);
  }
  // ---------- 해설 멘트 고르기 ----------
  const oppNo = () => Math.max(0, TEAMS.findIndex(t => t.name === K.OPP.name));
  function cnt() { const G = K.G; return G.balls || G.strikes ? 'c' + G.balls + G.strikes : null; }
  function outLine() { const o = K.G.outs; return o < 3 ? 'o' + o : ['o3', 'change']; }
  // 방금 들어온 점수로 동점·역전·앞서감이 됐는지 (KT 공격일 때만)
  function scoreTurn(runs) {
    const G = K.G; if (!runs || !G.top) return null;
    const now = G.score.kt, was = now - runs, op = G.score.opp;
    return now === op ? 'tie' : was < op && now > op ? 'turn' : was === op && now > op ? 'lead' : null;
  }
  function runLine(runs) { return !runs ? null : scoreTurn(runs) || 'r' + Math.min(4, runs); }
  function count() {
    const G = K.G, N = ['', '원', '투', '쓰리'];
    if (!G.balls && !G.strikes) return '';
    return [G.balls ? N[G.balls] + ' 볼' : '', G.strikes ? N[G.strikes] + ' 스트라이크' : ''].filter(Boolean).join(' ');
  }
  function advance(n, b) {
    const G = K.G, nb = [null, null, null]; let runs = 0;
    G.bases.forEach((r, i) => { if (!r) return; const p = i + 1 + n; if (p >= 4) runs++; else nb[p - 1] = r; });
    if (n >= 4) runs++; else nb[n - 1] = b;
    G.bases = nb; return runs;
  }
  function walk(b) {
    const B = K.G.bases; let runs = 0;
    if (B[0]) { if (B[1]) { if (B[2]) runs++; B[2] = B[1]; } B[1] = B[0]; }
    B[0] = b; return runs;
  }
  function ko() { const G = K.G, p = K.curPit(), k = (G.top ? 'o' : 'k') + p.name; (G.ks[k] || (G.ks[k] = { n: p.name, no: p.no, kt: !G.top, k: 0 })).k++; }
  function endPA(wait) {
    const G = K.G; if (G.now) { G.now.st.rbi += G.score[G.now.sd] - G.now.had; G.now = null; }
    G.phase = 'end';
    G.buntArmed = false; G.stealArmed = false;
    G.bat[K.batSide()]++; keep(true);
    K.later(wait, afterPA);
  }
  function afterPA() {
    const G = K.G;
    S.runners = []; S.ball = null;
    K.hud();
    if (!G.top && G.inning >= 3 && G.score.opp > G.score.kt) return gameOver();
    if (G.outs >= 3) endHalf(); else startPA();
  }
  function endHalf() {
    const G = K.G;
    K.stopMusic();
    if (G.top) {
      if (G.inning >= 3 && G.score.kt < G.score.opp) return gameOver();
      G.top = false;
    } else {
      if (G.inning >= 3 && G.score.kt !== G.score.opp) return gameOver();
      if (G.inning >= 5 && !G.noTie) return gameOver();            // 가을 야구는 승부가 날 때까지
      G.inning++; G.top = true;
    }
    K.banner('공수 교대', G.top ? 'KT 위즈 공격!' : '수비 준비!', '', 1200);
    K.later(1300, startHalf);
  }
  function gameOver() {
    const G = K.G;
    K.clearTimers(); G.over = true; G.phase = 'over';
    const k = G.score.kt, o = G.score.opp;
    let t, sub;
    if (k > o) { t = 'KT 위즈 승리!'; sub = '우리 팀이 이겼어요! 최고예요! 🎉'; }
    else if (k < o) { t = `${K.OPP.short} 승리`; sub = '아깝다! 다음엔 꼭 이겨요! 힘내라 위즈!'; }
    else { t = '무승부'; sub = '다음에 다시 대결해요!'; }
    document.getElementById('resTitle').textContent = t;
    document.getElementById('resScore').textContent = `KT ${k} : ${o} ${K.OPP.short}`;
    document.getElementById('resSub').textContent = sub;
    K.stopMusic();
    if (k > o) { K.fanfare(); K.crowd(3, 0.3); K.cheer.chant('win'); }
    if (k > o) K.call(true, ['win1', 'win2'], 'a_win');
    else if (k < o) K.call(true, 'tw' + oppNo(), 'lose', 'a_lose');
    else K.call(true, 'draw');
    S.view = 'bat'; S.celebrate = k > o; if (K.leagueEnd) K.leagueEnd(G);
    drop(kind(G));                                      // 다 끝난 경기는 이어서 할 것이 없음
    K.show('result');
  }

  function resetFielders() {
    const keys = ['1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF'];
    S.fielders = keys.map(k => ({ key: k, pos: POS[k].slice(), from: null, to: null, t0: 0, t1: 0 }));
  }

  Object.assign(K, { nextPitch, firstPitch, startHalf, startPA, onSwing, onBunt, onSteal, stealBase, pickAim, doThrow, ballArrived, resetFielders, ZONE, PATH, DIFFS, timing, saved, goOn, playInField });
})();
