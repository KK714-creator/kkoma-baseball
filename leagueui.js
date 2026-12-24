// ===== 리그 화면: 다음 경기 · 순위 · 기록 =====
(function () {
  'use strict';
  const K = window.__K, { $ } = K, box = $('lgBox');
  let tab = 'next', rk = 'avg', sure = false, saved = true, redo = false;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const chip = (i, big) => { const t = LG.team(i); return `<i class="lgCap${big ? ' b' : ''}" style="background:${t.c1};border-color:${t.c2};color:${t.c1 === '#ffffff' ? '#123' : '#fff'}">${esc(t.logo)}</i>`; };
  const rec = t => `${t.w}승 ${t.l}패${t.d ? ` ${t.d}무` : ''}`;
  const kt = () => LG.table().find(t => t.i === 0);
  const diff = () => '<div class="diff" role="group" aria-label="난이도"><button data-d="easy">쉬움</button><button data-d="normal">보통</button><button data-d="hard">어려움</button></div>';
  // 하던 경기가 있으면 '이어서 하기'를 먼저
  const guide = '<button type="button" class="big ghost small guideBtn" data-guide hidden></button>';
  function play() {
    const d = K.saved('lg', LG.tag());
    return `<div class="lgGo">${diff()}${guide}<button class="big" id="${d ? 'lgOn' : 'lgPlay'}">${d ? '▶ 이어서 하기' : '경기 시작!'}</button></div>${d ? `<p class="lgLive">하던 경기 <b>${K.where(d)}</b><button class="lgLink" id="lgRedo">${redo ? '한 번 더 누르면 처음부터 해요' : '처음부터 다시'}</button></p>` : ''}`;
  }
  const versus = o => `<div class="lgVs"><div>${chip(0, 1)}<b>KT 위즈</b></div><em>VS</em><div>${chip(o, 1)}<b>${esc(LG.team(o).name)}</b></div></div>`;
  const score = g => `<li class="${g.includes(0) && (g[0] === 0 || g[1] === 0) ? 'me' : ''}"><span class="${g[2] > g[3] ? 'w' : ''}">${LG.short(g[0])}</span><b>${g[2]} : ${g[3]}</b><span class="${g[3] > g[2] ? 'w' : ''}">${LG.short(g[1])}</span></li>`;

  // ---------- 처음 ----------
  function first() {
    return `<div class="lgIntro"><img src="art/cup.webp?v=1225f" alt=""><div><b>KT 위즈를 우승시켜 주세요!</b>
      <p>KT 경기만 직접 해요. 다른 팀 경기는 자동으로 끝나요.</p><p>10팀 중에 <b>4등 안</b>에 들면 가을 야구! 끝까지 이기면 우승 트로피!</p></div></div>
      <div class="lgPick"><button class="big small" data-new="9">9경기 시즌<small>모든 팀과 한 번씩</small></button><button class="big ghost small" data-new="18">18경기 시즌<small>모든 팀과 두 번씩</small></button></div>`;
  }
  // ---------- 다음 경기 ----------
  function next() {
    const L = LG.L, n = LG.next(), me = kt();
    if (L.post) return post(n, me);
    return `<b class="lgTitle">${n.title}<small> / 모두 ${L.size}경기</small></b>${versus(n.opp)}
      <p class="lgNow">KT <b>${rec(me)}</b>${me.g ? ` · 지금 <b>${me.rank}등</b>` : ''}${me.g ? `<span> · ${LG.short(n.opp)} ${LG.rankOf(n.opp)}등</span>` : ""}</p>
      ${play()}
      ${L.last ? `<h4>지난 경기 결과</h4><ul class="lgScores">${L.last.map(score).join('')}</ul>` : ''}${again()}`;
  }
  const again = () => `<div class="lgFoot">${sure ? `<p>지금 시즌을 그만두고 새로 시작할까요? <small>(지금까지의 기록은 따로 보관돼요)</small></p><button class="big small" data-new="9">9경기로 새로</button><button class="big small" data-new="18">18경기로 새로</button><button class="big ghost small" id="lgNo">아니요</button>` : '<button class="lgLink" id="lgAsk">새 시즌 시작</button>'}</div>`;
  // ---------- 가을 야구 ----------
  function post(n, me) {
    const P = LG.L.post, seat = [[P.top[2], P.top[3]], [P.top[1], null], [P.top[0], null]];
    const rows = [0, 1, 2].map(s => {
      const log = P.log.filter(g => g.s === s), up = s < P.stage || P.champ >= 0, on = s === P.stage && !up, pair = log.length ? [log[0].a, log[0].b] : on ? P.pair : seat[s], hi = pair[0] === seat[s][0] ? pair : [pair[1], pair[0]];
      const wins = i => log.filter(g => (g.a === i ? g.x > g.y : g.y > g.x)).length, w = up ? hi.find(i => wins(i) >= LG.NEED[s]) : -1;
      const cell = (i, r) => i == null ? '<span class="q">이긴 팀</span>' : `<span class="${i === w ? 'w' : up ? 'lose' : ''}${i === 0 ? ' me' : ''}">${chip(i)}${LG.short(i)}<small>${r ? r + '등' : ''}</small></span>`, rk4 = i => i == null ? 0 : P.top.indexOf(i) + 1;
      return `<li class="${on ? 'on' : ''}"><b>${LG.STAGE[s]}<small>${s === 2 ? '먼저 2번 이기면 우승' : '한 번 이기면 올라가요'}</small></b><div>${cell(hi[0], rk4(hi[0]))}<em>${log.length ? log.map(g => g.a === hi[0] ? `${g.x}:${g.y}` : `${g.y}:${g.x}`).join('<br>') : 'vs'}</em>${cell(hi[1], rk4(hi[1]))}</div></li>`;
    }).join('');
    let top;
    if (n) top = `<b class="lgTitle">🏆 가을 야구 <small>${n.title}</small></b>${versus(n.opp)}${play()}`;
    else if (P.champ === 0) top = `<div class="lgWin"><img src="art/cup.webp?v=1225f" alt=""><div><b>KT 위즈 우승!</b><p>${LG.L.season}번째 시즌 챔피언이 됐어요!</p><button class="big small" id="lgFilm">우승 장면 다시 보기</button></div></div>`;
    else top = `<div class="lgWin"><div><b>${esc(LG.team(P.champ).name)} 우승</b><p>KT는 정규 시즌 ${me.rank}등이었어요. 다음 시즌에 또 도전해요!</p></div></div>`;
    return `${top}<ol class="lgLadder">${rows}</ol>${P.champ >= 0 ? `<div class="lgPick"><button class="big small" data-new="9">다음 시즌 (9경기)</button><button class="big ghost small" data-new="18">다음 시즌 (18경기)</button></div>` : again()}`;
  }
  // ---------- 순위 ----------
  function table() {
    return `<table class="lgTab"><thead><tr><th>순위</th><th>팀</th><th>경기</th><th>승</th><th>패</th><th>무</th><th>승률</th></tr></thead><tbody>${LG.table().map(t => `<tr class="${t.i === 0 ? 'me' : ''}${t.rank === 4 ? ' cut' : ''}${t.rank <= 4 ? ' in' : ''}"><td>${t.rank}</td><td>${chip(t.i)}${esc(LG.team(t.i).name)}</td><td>${t.g}</td><td>${t.w}</td><td>${t.l}</td><td>${t.d}</td><td>${t.g ? LG.fmt(t.p) : '-'}</td></tr>`).join('')}</tbody></table><p class="lgNote">노란 줄 위의 4팀이 가을 야구에 나가요</p>`;
  }
  // ---------- 기록 ----------
  function leaders() {
    const R = LG.RANKS.find(r => r.k === rk), A = LG.leaders(rk), top = A.slice(0, 10), mine = A.filter(b => b.t === 0 && !top.includes(b)).slice(0, 3);
    const li = b => `<li class="${b.t === 0 ? 'me' : ''}"><i>${b.rank}</i>${chip(b.t)}<b>${esc(b.n)}<small>${LG.short(b.t)}</small></b><em>${b.s}</em></li>`;
    return `<div class="lgKinds">${LG.RANKS.map(r => `<button data-k="${r.k}" class="${r.k === rk ? 'sel' : ''}">${r.n}</button>`).join('')}</div><p class="lgNote">${R.d}</p>
      ${top.length ? `<ol class="lgLead">${top.map(li).join('')}${mine.length ? '<li class="gap">우리 팀은</li>' + mine.map(li).join('') : ''}</ol>` : '<p class="lgEmpty">첫 경기를 하면 순위가 나와요!</p>'}<p class="lgNote">정규 시즌의 게임 속 기록이에요. 실제 프로야구 기록이 아니에요.</p>`;
  }

  function draw() {
    const L = LG.load();
    box.innerHTML = `<div class="lgHead"><b>🏆 KT 리그</b>${L ? `<span>${L.season}번째 시즌${LG.cups() ? ` · 우승 ${LG.cups()}번` : ''}</span>` : ''}<button class="big ghost small" id="lgHome">처음으로</button></div>
      ${saved ? '' : '<p class="lgWarn">이 브라우저에서는 기록이 저장되지 않아요. 창을 닫으면 사라져요.</p>'}
      ${L ? `<div class="lgTabs">${[['next', L.post ? '가을 야구' : '다음 경기'], ['table', '순위'], ['lead', '기록']].map(([k, n]) => `<button data-t="${k}" class="${k === tab ? 'sel' : ''}">${n}</button>`).join('')}</div><div class="lgBody">${tab === 'next' ? next() : tab === 'table' ? table() : leaders()}</div>` : `<div class="lgBody">${first()}</div>`}`;
    K.showDiff();
  }
  const go = f => { f(); K.beep(660, 0.05, 'square', 0.06); draw(); box.querySelector('.lgBody').scrollTop = 0; };
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.d) { K.setDiff(d.d); K.showDiff(); K.beep(660, 0.05, 'square', 0.06); return; }
    if (d.t) return go(() => { tab = d.t; sure = false; });
    if (d.k) return go(() => { rk = d.k; });
    if (d.new) return go(() => { LG.start(+d.new); saved = LG.save(); sure = false; tab = 'next'; });
    if (b.id === 'lgAsk') { sure = true; draw(); const f = box.querySelector('.lgFoot'); f.scrollIntoView({ block: 'end' }); return; }
    if (b.id === 'lgNo') return go(() => { sure = false; });
    if (b.id === 'lgHome') { K.show('start'); return; }
    if (b.id === 'lgFilm') return K.ending();
    if (b.id === 'lgOn') { const d = K.saved('lg', LG.tag()); if (!d) return draw(); K.goFull(); return K.resume(d); }
    if (b.id === 'lgRedo' && !redo) { redo = true; return draw(); }
    if (b.id === 'lgPlay' || b.id === 'lgRedo') { const n = LG.next(); if (!n) return; K.goFull(); K.selTeam = TEAMS[n.opp - 1]; K.begin(K.selTeam, { title: n.title, noTie: n.post, tag: LG.tag() }); }
  });
  K.openLeague = () => { K.unlock(); LG.load(); sure = redo = false; tab = 'next'; draw(); K.show('league'); };
  $('leagueBtn').onclick = K.openLeague;

  // ---------- 경기가 끝나면 바로 저장하고, 결과 화면의 글과 버튼을 바꿈 ----------
  let film = false;
  K.leagueButtons = on => { film = false; $('againBtn').textContent = on ? '리그로 ▶' : '다시 하기'; };
  K.leagueEnd = G => {
    if (!G.league || G.told) return; G.told = true; const was = LG.L.post ? LG.L.post.stage : -1, opp = LG.next().opp;
    const st = Object.values(G.stats).filter(s => s.n), side = s => s.kt ? 0 : opp, ks = Object.values(G.ks), P = K.curPit();
    const pit = ks.map(p => ({ t: side(p), n: p.n, no: p.no, k: p.k })); if (!ks.some(p => p.kt === !G.top && p.n === P.name)) pit.push({ t: G.top ? opp : 0, n: P.name, no: P.no, k: 0 });
    LG.finish({ opp, kt: G.score.kt, op: G.score.opp, bat: st.map(s => ({ t: side(s), n: s.n, no: s.no, ab: s.ab, h: s.h, hr: s.hr, rbi: s.rbi })), pit }); saved = LG.save();
    const L = LG.L, P2 = L.post, me = kt(), win = G.score.kt > G.score.opp; let t;
    if (P2 && P2.champ === 0) { t = 'KT 위즈가 우승했어요! 이제 트로피를 들러 가요!'; film = true; $('againBtn').textContent = '🏆 트로피 들기'; $('resTitle').textContent = '한국시리즈 우승!'; }
    else if (was < 0 && P2) t = me.rank <= 4 ? `정규 시즌 ${me.rank}등! 가을 야구에 나가요!` : `정규 시즌 ${me.rank}등으로 끝났어요. 다음 시즌에 또 도전해요!`;
    else if (was < 0) t = `KT ${rec(me)} · 지금 ${me.rank}등이에요`;
    else if (P2.champ > 0) t = '가을 야구가 끝났어요. 정말 잘했어요! 다음 시즌에 또 도전해요!';
    else t = win ? (P2.stage > was ? `이겼어요! 이제 ${LG.STAGE[P2.stage]}예요!` : '한 번만 더 이기면 우승이에요!') : '괜찮아요! 다음 경기를 이기면 돼요!';
    $('resSub').textContent = t;
  };
  K.leagueFilm = () => film;
})();
