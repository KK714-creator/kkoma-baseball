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

  // ---------- 설정 화면 ----------
  let el = null, preview = new Audio();
  function build() {
    el = document.createElement('div');
    el.id = 'settings'; el.className = 'screen';
    el.innerHTML = `
      <div class="setBox">
        <div class="setHead"><b>⚙️ KT 선수·음악 설정</b><button id="setClose" class="big small">완료</button></div>
        <p class="setNote">이름·등번호·곡 제목을 고치고, 등장곡 음악 파일(mp3 등)을 넣으면 그 선수가 나올 때 재생돼요. 이 아이패드에만 저장됩니다.</p>
        <div id="setList"></div>
      </div>`;
    document.body.appendChild(el);
    el.querySelector('#setClose').onclick = close;
  }
  function row(i, p, label) {
    const key = typeof i === 'string' ? i : 'kt' + i;
    const d = document.createElement('div'); d.className = 'setRow';
    const special = { cheer: ['📣', 'KT 응원가', '홈런·득점·승리 때 재생'], v_strike: ['🎙️', '내 목소리: 스트라이크', '내가 투수일 때 스트라이크에서 재생 (음성 메모 파일)'], v_k: ['🎙️', '내 목소리: 삼진 아웃', '내가 투수일 때 삼진에서 재생 (음성 메모 파일)'] }[i];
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
    load();
    const list = el.querySelector('#setList'); list.innerHTML = '';
    roster.forEach((p, i) => list.appendChild(row(i, p, i < 9 ? `${i + 1}번` : '투수')));
    list.appendChild(row('cheer'));
    list.appendChild(row('v_strike'));
    list.appendChild(row('v_k'));
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('on'));
    el.classList.add('on');
  }
  function close() {
    try { preview.pause(); } catch (e) {}
    el.classList.remove('on');
    document.getElementById('start').classList.add('on');
  }
  return { roster: load, audioURL, open };
})();
