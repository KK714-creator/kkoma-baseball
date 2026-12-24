// ===== 리그: KT 경기만 직접 하고, 다른 팀 경기는 자동으로 계산 =====
// 10팀이 한 번(9경기) 또는 두 번(18경기)씩 만나고, 상위 4팀이 가을 야구를 해요.
//   준플레이오프(3위-4위, 1경기) → 플레이오프(2위, 1경기) → 한국시리즈(1위, 먼저 2승)
// 기록은 모두 게임 속 기록이고, 이 기기의 브라우저에만 저장돼요. 지난 시즌은 따로 보관해요.
(function () {
  'use strict';
  const LS = 'kidball.league.v1', OLD = 'kidball.league.old';
  const KT = { name: 'KT 위즈', short: 'KT', logo: 'KT', c1: '#1a1a1a', c2: '#ed1c24' };
  const team = i => i ? TEAMS[i - 1] : KT, short = i => i ? TEAMS[i - 1].name.split(' ')[0] : 'KT';
  const STAGE = ['준플레이오프', '플레이오프', '한국시리즈'], NEED = [1, 1, 2];
  let L = null;

  // ---------- 저장 (데이터가 사라지지 않게: 새 시즌을 시작하면 지난 시즌은 보관함으로) ----------
  function load() {
    if (L) return L;
    try { const s = JSON.parse(localStorage.getItem(LS) || 'null'); if (s && s.v === 1 && Array.isArray(s.tab) && s.tab.length === 10) L = s; } catch (e) {}
    return L;
  }
  function save() { try { localStorage.setItem(LS, JSON.stringify(L)); return true; } catch (e) { return false; } }
  function keep() {
    if (!L) return;
    try { const a = JSON.parse(localStorage.getItem(OLD) || '[]'); a.push(L); localStorage.setItem(OLD, JSON.stringify(a.slice(-6))); } catch (e) {}
  }

  // ---------- 새 시즌 ----------
  // 원탁 방식: 모든 팀이 서로 한 번씩, 한 바퀴에 다섯 경기
  function schedule(size) {
    const a = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => Math.random() - 0.5), out = [];
    a.splice(0, 0, 0);
    for (let r = 0; r < 9; r++) {
      const g = []; for (let i = 0; i < 5; i++) g.push([a[i], a[9 - i]]);
      out.push(g.map(x => x.includes(0) ? [0, x[0] || x[1]] : x)); a.splice(1, 0, a.pop());
    }
    return size > 9 ? [...out, ...out.map(g => g.map(x => x[0] === 0 ? x : [x[1], x[0]]))] : out;
  }
  function start(size) {
    const hall = L ? L.hall : [], n = L ? L.season + 1 : 1; keep();
    L = { v: 1, season: n, size, round: 0, sched: schedule(size), seed: Math.floor(Math.random() * 1e9), tab: Array.from({ length: 10 }, () => ({ w: 0, l: 0, d: 0, f: 0, a: 0 })),
      pow: Array.from({ length: 10 }, () => +(0.88 + Math.random() * 0.24).toFixed(3)), bat: {}, pit: {}, last: null, post: null, hall };
    save(); return L;
  }

  // ---------- 순위 ----------
  const pct = t => t.w + t.l ? t.w / (t.w + t.l) : 0;
  function table() {
    return L.tab.map((t, i) => ({ i, ...t, g: t.w + t.l + t.d, p: pct(t) })).sort((a, b) => b.p - a.p || (b.f - b.a) - (a.f - a.a) || b.f - a.f || a.i - b.i).map((t, k) => ({ ...t, rank: k + 1 }));
  }
  const rankOf = i => table().find(t => t.i === i).rank;

  // ---------- 자동 경기 ----------
  // 선수마다 시즌 동안 변하지 않는 실력 (이름과 시즌 번호로 정해지는 게임 속 값. 실제 성적과는 상관없음)
  function skill(name, salt) { let h = (L.seed ^ salt) >>> 0; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822507) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; }
  function simGame(a, b, noTie) {
    const side = t => ({ t, line: TEAMS[t - 1].line, pit: TEAMS[t - 1].pit, at: 0, r: 0, k: 0, st: {} }), A = side(a), B = side(b);
    const half = (X, Y) => {
      let out = 0, on = [0, 0, 0]; const ace = 0.86 + 0.28 * skill(Y.pit[1], 7);      // 작을수록 좋은 투수
      while (out < 3) {
        const O = ORDER[X.at % 9], [no, n] = X.line[X.at++ % 9], s = X.st[n] || (X.st[n] = { no, ab: 0, h: 0, hr: 0, rbi: 0 }), hit = (0.25 + 0.2 * skill(n, 1)) * O[0] * L.pow[X.t] * ace, x = Math.random(); let r = 0;
        const go = k => { const nb = [0, 0, 0]; on.forEach((v, i) => { if (v) { if (i + 1 + k >= 4) r++; else nb[i + k] = 1; } }); if (k >= 4) r++; else nb[k - 1] = 1; on = nb; };
        if (x < 0.07) { if (on[0]) { if (on[1]) { if (on[2]) r++; on[2] = on[1]; } on[1] = on[0]; } on[0] = 1; }
        else { s.ab++; if (Math.random() < hit) { s.h++; const p = (0.05 + 0.24 * Math.pow(skill(n, 2), 2)) * (1 + 7 * O[1]), y = Math.random(); if (y < p) { s.hr++; go(4); } else go(y < p + 0.04 ? 3 : y < p + 0.24 + O[1] ? 2 : 1); } else { out++; if (Math.random() < 0.32 - 0.16 * (ace - 0.86) / 0.28) Y.k++; } }
        s.rbi += r; X.r += r;
      }
    };
    for (let i = 1; i <= 3 || (A.r === B.r && (noTie || i <= 5)); i++) { half(A, B); if (i >= 3 && B.r > A.r) break; half(B, A); if (i > 40) { B.r++; break; } }
    return [A, B];
  }
  function addBat(t, n, s) { const k = t + '|' + n, x = L.bat[k] || (L.bat[k] = { t, n, no: s.no, g: 0, ab: 0, h: 0, hr: 0, rbi: 0 }); x.no = s.no; x.g++; ['ab', 'h', 'hr', 'rbi'].forEach(f => { x[f] += s[f] || 0; }); }
  function addPit(t, n, no, k) { const id = t + '|' + n, x = L.pit[id] || (L.pit[id] = { t, n, no, g: 0, k: 0 }); x.g++; x.k += k; }
  function addScore(a, b, x, y) {
    const A = L.tab[a], B = L.tab[b]; A.f += x; A.a += y; B.f += y; B.a += x;
    if (x > y) { A.w++; B.l++; } else if (x < y) { A.l++; B.w++; } else { A.d++; B.d++; }
  }
  function auto(a, b) {                                 // 정규 시즌의 다른 팀 경기
    const [A, B] = simGame(a, b); addScore(a, b, A.r, B.r);
    for (const X of [A, B]) for (const n in X.st) addBat(X.t, n, X.st[n]);
    addPit(a, A.pit[1], A.pit[0], A.k); addPit(b, B.pit[1], B.pit[0], B.k); return [a, b, A.r, B.r];
  }

  // ---------- KT 경기 결과 넣기. r = { opp, kt, op, bat: [{t,n,no,ab,h,hr,rbi}], pit: [{t,n,no,k}] } ----------
  function finish(r) {
    if (!L) return;
    if (L.post) { postResult(0, r.opp, r.kt, r.op); advance(); save(); return; }
    const o = r.opp, day = L.sched[L.round]; addScore(0, o, r.kt, r.op);
    r.bat.forEach(b => addBat(b.t, b.n, b)); r.pit.forEach(p => addPit(p.t, p.n, p.no, p.k));
    L.last = [[0, o, r.kt, r.op], ...day.filter(g => !g.includes(0)).map(g => auto(g[0], g[1]))];
    L.round++;
    if (L.round >= L.sched.length) openPost();
    save();
  }

  // ---------- 가을 야구 ----------
  function openPost() {
    const top = table().slice(0, 4).map(t => t.i);
    L.post = { top, stage: 0, pair: [top[2], top[3]], win: [0, 0], log: [], champ: -1 }; advance();
  }
  function postResult(a, b, x, y) {
    const P = L.post, flip = P.pair[0] !== a, up = (x > y) !== flip ? 0 : 1; P.win[up]++;
    P.log.push({ s: P.stage, a, b, x, y });
    if (P.win[up] < NEED[P.stage]) return;
    const w = P.pair[up]; if (P.stage === 2) { P.champ = w; L.hall.push({ season: L.season, champ: w, rank: rankOf(0), w: L.tab[0].w, l: L.tab[0].l, d: L.tab[0].d }); return; }
    P.stage++; P.pair = [P.top[P.stage === 1 ? 1 : 0], w]; P.win = [0, 0];
  }
  function advance() {                                  // KT 차례가 되거나 우승 팀이 나올 때까지 자동으로
    const P = L.post; for (let i = 0; i < 20 && P.champ < 0 && !P.pair.includes(0); i++) { const [A, B] = simGame(P.pair[0], P.pair[1], true); postResult(P.pair[0], P.pair[1], A.r, B.r); }
  }

  // 다음에 KT가 할 경기 (없으면 null)
  function next() {
    if (!L) return null;
    if (!L.post) { const g = L.sched[L.round].find(x => x.includes(0)); return { opp: g[0] || g[1], title: `${L.round + 1}번째 경기`, post: false }; }
    const P = L.post; if (P.champ >= 0 || !P.pair.includes(0)) return null;
    return { opp: P.pair[0] || P.pair[1], title: STAGE[P.stage] + (NEED[P.stage] > 1 ? ` ${P.win[0] + P.win[1] + 1}차전` : ''), post: true };
  }

  // 하던 경기를 저장할 때 붙이는 이름표: 시즌과 순서가 같을 때만 이어서 할 수 있게
  const tag = () => { const n = next(); return n ? [L.season, L.seed, L.round, L.post ? L.post.stage + '-' + L.post.log.length : '', n.opp].join('|') : ''; };

  // ---------- 기록 순위 ----------
  const RANKS = [
    { k: 'avg', n: '타율', d: '안타를 친 비율이 높은 순서' }, { k: 'h', n: '안타', d: '안타를 많이 친 순서', u: '개' }, { k: 'hr', n: '홈런', d: '홈런을 많이 친 순서', u: '개' },
    { k: 'rbi', n: '타점', d: '점수를 많이 낸 순서', u: '점' }, { k: 'k', n: '삼진', d: '삼진을 많이 잡은 투수 순서', u: '개', pit: true }
  ];
  const fmt = v => v >= 1 ? '1.000' : v.toFixed(3).slice(1);
  function leaders(k) {
    const R = RANKS.find(r => r.k === k), games = Math.max(1, ...L.tab.map(t => t.w + t.l + t.d));
    let a = Object.values(R.pit ? L.pit : L.bat);
    if (k === 'avg') a = a.filter(b => b.ab >= games).map(b => ({ ...b, v: b.h / b.ab }));           // 경기 수만큼은 타석에 나와야 순위에
    else a = a.map(b => ({ ...b, v: b[k] })).filter(b => b.v > 0);
    a.sort((x, y) => y.v - x.v || (y.h || 0) - (x.h || 0) || (x.ab || x.g) - (y.ab || y.g) || (x.t - y.t)); let r = 0;
    return a.map((b, i) => ({ ...b, rank: i && b.v === a[i - 1].v ? r : (r = i + 1), s: k === 'avg' ? fmt(b.v) : b.v + R.u }));
  }
  const cups = () => L ? L.hall.filter(h => h.champ === 0).length : 0;

  window.LG = { load, save, start, table, rankOf, simGame, finish, next, tag, leaders, cups, fmt, team, short, STAGE, NEED, RANKS, get L() { return L; }, set L(v) { L = v; } };
})();
