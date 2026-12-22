// ===== 선수·음악 설정 (이 기기 브라우저에만 저장) =====
const SET = (function () {
  const LS = 'kidball.roster.v1';
  let roster = null;
  function load() {
    if (roster) return roster;
    roster = KT_ROSTER.map(p => ({ ...p }));
    try {
      const s = JSON.parse(localStorage.getItem(LS) || 'null');
      if (Array.isArray(s)) s.forEach((p, i) => { if (roster[i] && p) Object.assign(roster[i], p); });
    } catch (e) {}
    return roster;
  }
  function save() { try { localStorage.setItem(LS, JSON.stringify(roster)); } catch (e) {} }

  // IndexedDB: 음악 파일 저장
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res) => {
      try {
        const r = indexedDB.open('kidball', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('audio');
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch (e) { res(null); }
    });
    return dbp;
  }
  const urls = {};
  async function putAudio(key, file) {
    const d = await db(); if (!d) return false;
    return new Promise(res => {
      try {
        const tx = d.transaction('audio', 'readwrite');
        tx.objectStore('audio').put({ blob: file, name: file.name }, key);
        tx.oncomplete = () => { if (urls[key]) URL.revokeObjectURL(urls[key]); delete urls[key]; res(true); };
        tx.onerror = () => res(false);
      } catch (e) { res(false); }
    });
  }
  async function getAudio(key) {
    const d = await db(); if (!d) return null;
    return new Promise(res => {
      try {
        const rq = d.transaction('audio').objectStore('audio').get(key);
        rq.onsuccess = () => res(rq.result || null);
        rq.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  async function delAudio(key) {
    const d = await db(); if (!d) return;
    try { d.transaction('audio', 'readwrite').objectStore('audio').delete(key); } catch (e) {}
    if (urls[key]) URL.revokeObjectURL(urls[key]); delete urls[key];
  }
  async function audioURL(key) {
    if (urls[key]) return urls[key];
    const r = await getAudio(key);
    if (!r || !r.blob) return null;
    urls[key] = URL.createObjectURL(r.blob);
    return urls[key];
  }

  // ---------- 상황별 응원 음악 ----------
  const SITU = {
    c_any: ['📣', '안타 응원', '응원가가 없는 선수가 나올 때'], c_full: ['📣', '풀카운트', '쓰리 볼 투 스트라이크일 때'], c_walk: ['📣', '볼넷', '볼넷으로 나갈 때'],
    c_hit: ['📣', '득점', '안타로 점수를 낼 때'], c_hr: ['📣', '홈런', '홈런을 쳤을 때'], c_half: ['📣', '공격 시작', 'KT 공격이 시작될 때'], c_win: ['📣', '승리', 'KT가 이겼을 때']
  };
  const WORDS = [[/풀\s*카운트/, 'c_full'], [/볼넷/, 'c_walk'], [/홈런/, 'c_hr'], [/승리|위닝/, 'c_win'], [/공격|이닝/, 'c_half'], [/득점|점수/, 'c_hit'], [/안타/, 'c_any']];
  // 파일 이름을 보고 선수나 상황을 찾음 (예: 안현민.mp3, 홈런.mp3)
  function matchKey(file) {
    const n = String(file).normalize('NFC').replace(/\.[^.]+$/, ''), sq = n.replace(/\s/g, '');
    const i = load().findIndex(p => p.name && sq.includes(p.name)); if (i >= 0 && i < 9) return ['kt' + i, load()[i].name];
    const b = [...KT_BENCH, ...KT_ROSTER].find(p => sq.includes(p.name)); if (b) return ['s_' + b.name, b.name];
    const w = WORDS.find(x => x[0].test(n)); return w ? [w[1], SITU[w[1]][1]] : null;
  }
  async function addMany(files) {
    const ok = [], no = [];
    for (const f of files) { const m = matchKey(f.name); if (m && await putAudio(m[0], f)) ok.push(m[1]); else no.push(f.name.normalize('NFC')); }
    return { ok, no };
  }
  // 상황별로 넣은 음악이 하나라도 있는지
  let has = false;
  async function scan() {
    const d = await db(); if (!d) return;
    try { const rq = d.transaction('audio').objectStore('audio').getAllKeys(); rq.onsuccess = () => { has = rq.result.some(k => /^c_|^cheer$/.test(k)); }; } catch (e) {}
  }
  scan();
  // 타자 음악: 자리에 넣은 것 → 이름으로 넣은 것
  const batterURL = async b => (await audioURL(b.key)) || (await audioURL('s_' + b.name));
  const situURL = async k => (await audioURL('c_' + k)) || (/^(hit|hr|win)$/.test(k) ? await audioURL('cheer') : null);

  // ---------- 설정 화면 ----------
  let el = null, preview = new Audio();
  function build() {
    el = document.createElement('div');
    el.id = 'settings'; el.className = 'screen';
    el.innerHTML = `
      <div class="setBox">
        <div class="setHead"><b>⚙️ KT 선수·음악 설정</b><button id="setClose" class="big small">완료</button></div>
        <p class="setNote">이름·등번호·곡 제목을 고치고, 등장곡 음악 파일(mp3 등)을 넣으면 그 선수가 나올 때 재생돼요. 이 아이패드에만 저장됩니다.</p>
        <div class="setMany"><label class="fileBtn">🎵 여러 곡 한꺼번에 넣기<input type="file" multiple accept="audio/*,.mp3,.m4a,.aac,.wav"></label>
          <p>파일 이름에 <b>선수 이름</b>이나 <b>안타, 풀카운트, 볼넷, 득점, 홈런, 공격, 승리</b>가 들어 있으면 알아서 자리를 찾아가요.</p><p class="many" role="status"></p></div>
        <div id="setList"></div>
      </div>`;
    document.body.appendChild(el);
    el.querySelector('#setClose').onclick = close;
    const mi = el.querySelector('.setMany input'), mo = el.querySelector('.many');
    mi.onchange = async () => {
      const fs = [...mi.files]; if (!fs.length) return;
      mo.textContent = '넣는 중이에요';
      const r = await addMany(fs); mi.value = '';
      mo.textContent = (r.ok.length ? `${r.ok.length}곡 넣었어요: ${r.ok.join(', ')}` : '넣은 곡이 없어요') + (r.no.length ? ` / 자리를 못 찾은 파일: ${r.no.join(', ')}` : '');
      fill();
    };
  }
  function row(i, p, label) {
    const key = typeof i === 'string' ? i : 'kt' + i;
    const d = document.createElement('div'); d.className = 'setRow';
    const special = { ...SITU, cheer: ['📣', 'KT 응원가 (공통)', '홈런·득점·승리에 넣은 음악이 없을 때 재생'], v_strike: ['🎙️', '내 목소리: 스트라이크', '내가 투수일 때 스트라이크에서 재생 (음성 메모 파일)'], v_k: ['🎙️', '내 목소리: 삼진 아웃', '내가 투수일 때 삼진에서 재생 (음성 메모 파일)'] }[i];
    if (special) {
      d.innerHTML = `<span class="setOrd">${special[0]}</span><div class="setFields"><b>${special[1]}</b><small>${special[2]}</small></div>`;
    } else {
      d.innerHTML = `<span class="setOrd">${label}</span>
        <div class="setFields">
          <div class="l1"><input class="no" type="number" inputmode="numeric" aria-label="등번호">
          <input class="nm" aria-label="이름"></div>
          <input class="sg" placeholder="등장곡 제목 (선택)" aria-label="곡 제목">
        </div>`;
      d.querySelector('.no').value = p.no; d.querySelector('.nm').value = p.name; d.querySelector('.sg').value = p.song || '';
      d.querySelector('.no').oninput = e => { p.no = e.target.value; save(); };
      d.querySelector('.nm').oninput = e => { p.name = e.target.value; save(); };
      d.querySelector('.sg').oninput = e => { p.song = e.target.value; save(); };
    }
    const right = document.createElement('div'); right.className = 'setAudio';
    right.innerHTML = `<label class="fileBtn">🎵 음악<input type="file" accept="audio/*,.mp3,.m4a,.aac,.wav"></label>
      <button class="play" aria-label="미리듣기">▶</button><button class="del" aria-label="지우기">✕</button>
      <small class="fname">없음</small>`;
    d.appendChild(right);
    const fname = right.querySelector('.fname');
    getAudio(key).then(r => { if (r) fname.textContent = r.name || '저장됨'; });
    right.querySelector('input').onchange = async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      fname.textContent = '저장 중…';
      const ok = await putAudio(key, f);
      fname.textContent = ok ? f.name : '저장 실패';
    };
    right.querySelector('.play').onclick = async () => {
      if (!preview.paused) { preview.pause(); return; }
      const u = await audioURL(key); if (!u) return;
      preview.src = u; preview.currentTime = 0; preview.play().catch(() => {});
      setTimeout(() => preview.pause(), 10000);
    };
    right.querySelector('.del').onclick = async () => { await delAudio(key); fname.textContent = '없음'; };
    return d;
  }
  function open() {
    if (!el) build();
    fill();
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('on'));
    el.classList.add('on');
  }
  function fill() {
    load();
    const list = el.querySelector('#setList'); list.innerHTML = '';
    roster.forEach((p, i) => list.appendChild(row(i, p, i < 9 ? `${i + 1}번` : '투수')));
    Object.keys(SITU).forEach(k => list.appendChild(row(k)));
    list.appendChild(row('cheer'));
    list.appendChild(row('v_strike'));
    list.appendChild(row('v_k'));
  }
  function close() {
    try { preview.pause(); } catch (e) {}
    el.classList.remove('on'); scan();
    document.getElementById('start').classList.add('on');
  }
  return { roster: load, audioURL, batterURL, situURL, hasMusic: () => has, matchKey, addMany, open };
})();
