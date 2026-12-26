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
  const urls = {}, blobs = {}, drop = key => { const u = urls[key]; if (u) { URL.revokeObjectURL(u); delete blobs[u]; } delete urls[key]; };
  // 곡의 알맹이 (주소로 찾음)
  const bytes = url => blobs[url] ? blobs[url].arrayBuffer() : fetch(url).then(r => r.arrayBuffer());
  async function putAudio(key, file, when) {
    const d = await db(); if (!d) return false;
    return new Promise(res => {
      try {
        const tx = d.transaction('audio', 'readwrite');
        tx.objectStore('audio').put({ blob: file, name: file.name, when: when || null }, key);
        tx.oncomplete = () => { drop(key); res(true); };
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
    drop(key);
  }
  async function audioURL(key) {
    if (urls[key]) return urls[key];
    const r = await getAudio(key);
    if (!r || !r.blob) return null;
    urls[key] = URL.createObjectURL(r.blob); blobs[urls[key]] = r.blob;
    return urls[key];
  }

  // ---------- 상황별 응원 음악 ----------
  const SITU = {
    c_any: ['📣', '안타 응원', '응원가가 없는 선수가 나올 때'], c_full: ['📣', '풀카운트', '쓰리 볼 투 스트라이크일 때'], c_walk: ['📣', '볼넷', '볼넷으로 나갈 때'],
    c_hit: ['📣', '득점', '안타로 점수를 낼 때'], c_hr: ['📣', '홈런', '홈런을 쳤을 때'], c_half: ['📣', '공격 시작', 'KT 공격이 시작될 때'], c_def: ['📣', '우리가 던질 때', 'KT 투수가 던지는 동안 계속'], c_win: ['📣', '승리', 'KT가 이겼을 때']
  };
  const WORDS = [[/풀\s*카운트/, 'c_full'], [/볼넷/, 'c_walk'], [/홈런/, 'c_hr'], [/승리|위닝/, 'c_win'], [/공격|이닝/, 'c_half'], [/수비|던질|던지/, 'c_def'], [/득점|점수/, 'c_hit'], [/안타/, 'c_any']];
  // 파일 이름을 보고 선수나 상황을 찾음 (예: 안현민.mp3, 홈런.mp3)
  function matchKey(file) {
    const n = String(file).normalize('NFC').replace(/\.[^.]+$/, ''), sq = n.replace(/\s/g, '');
    const i = load().findIndex(p => p.name && sq.includes(p.name)); if (i >= 0 && i < 9) return ['kt' + i, load()[i].name];
    const b = [...KT_BENCH, ...KT_ROSTER].find(p => sq.includes(p.name)); if (b) return ['s_' + b.name, b.name];
    const w = WORDS.map(x => [n.search(x[0]), x[1]]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0])[0]; return w ? [w[1], SITU[w[1]][1]] : null;      // 여러 말이 들어 있으면 가장 앞의 말
  }
  async function allKeys() {
    const d = await db(); if (!d) return [];
    return new Promise(res => {
      try {
        const rq = d.transaction('audio').objectStore('audio').getAllKeys();
        rq.onsuccess = () => res(rq.result.map(String)); rq.onerror = () => res([]);
      } catch (e) { res([]); }
    });
  }
  // 상황 하나에 여러 곡: c_any, c_any#1, c_any#2 …
  const songNo = k => +(k.split('#')[1] || 0);
  const songKeys = async key => (await allKeys()).filter(k => k === key || k.startsWith(key + '#')).sort((a, b) => songNo(a) - songNo(b));
  // 상황은 곡을 더하고(같은 파일 이름이면 바꿈), 선수는 한 곡만
  async function addSong(key, file) {
    if (!SITU[key]) return putAudio(key, file);
    const ks = await songKeys(key);
    for (const k of ks) { const r = await getAudio(k); if (r && r.name === file.name) return putAudio(k, file); }
    let i = 0; while (ks.includes(i ? key + '#' + i : key)) i++;
    return putAudio(i ? key + '#' + i : key, file);
  }
  // zip 파일이면 풀어서 안의 노래를 꺼냄 (아빠의 크리스마스선물 음악.zip)
  async function unzip(z) {
    const num = async (a, n) => new DataView(await z.slice(a, a + n).arrayBuffer()), tail = Math.min(z.size, 66000), t = await num(z.size - tail, tail); let e = tail - 22;
    while (e >= 0 && t.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('zip');
    const n = t.getUint16(e + 10, true), d = await num(t.getUint32(e + 16, true), t.getUint32(e + 12, true)), out = []; let p = 0;
    for (let i = 0; i < n; i++) {
      const how = d.getUint16(p + 10, true), size = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true), name = new TextDecoder().decode(new Uint8Array(d.buffer, p + 46, nl)).normalize('NFC');
      p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
      const base = name.split('/').pop(), ext = (base.match(/\.(mp3|m4a|aac|wav|json)$/i) || [])[1]; if (!ext || base[0] === '.' || /^__MACOSX/.test(name)) continue;
      const h = await num(at, 30), a = at + 30 + h.getUint16(26, true) + h.getUint16(28, true); let buf = await z.slice(a, a + size).arrayBuffer();
      if (how === 8) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); else if (how) throw new Error('zip');
      out.push(new File([buf], base, { type: { mp3: 'audio/mpeg', wav: 'audio/wav', json: 'application/json' }[ext.toLowerCase()] || 'audio/mp4' }));
    }
    return out;
  }
  async function addMany(list, step) {
    const ok = [], no = [], bad = [], left = [], files = []; let i = 0, when = null, pack = false;
    for (const f of list) if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) { try { files.push(...await unzip(f)); pack = true; } catch (e) { bad.push(f.name.normalize('NFC')); } } else files.push(f);
    const js = files.findIndex(f => f.name === '아빠 목소리.json'); if (js >= 0) try { when = JSON.parse(await files.splice(js, 1)[0].text()); } catch (e) {}      // 글자와 입을 맞출 시간
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}      // 넣은 음악을 브라우저가 마음대로 지우지 않게 부탁
    for (const f of files) {
      if (step) step(++i, files.length);
      if (f.name.normalize('NFC').startsWith('아빠 목소리')) { if (await putAudio('dad', f, when)) ok.push('아빠 목소리'); else bad.push('아빠 목소리'); continue; }
      const m = matchKey(f.name);
      if (!m) { no.push(f.name.normalize('NFC')); left.push(f); } else if (await addSong(m[0], f)) ok.push(m[1]); else bad.push(f.name.normalize('NFC'));
    }
    scan(); return { ok, no, bad, left, quiet: pack && ok.length > 0 && window.__K.cheer.packed() };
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
  const lastSong = {};
  async function pickSong(key) {      // 여러 곡이면 바로 앞에 나온 곡은 빼고 고름
    const ks = await songKeys(key), L = ks.length > 1 ? ks.filter(k => k !== lastSong[key]) : ks;
    return L.length ? audioURL(lastSong[key] = L[(Math.random() * L.length) | 0]) : null;
  }
  const situURL = async k => (await pickSong('c_' + k)) || (/^(hit|hr|win)$/.test(k) ? await audioURL('cheer') : null);

  // ---------- 설정 화면 ----------
  let el = null;
  function build() {
    el = document.createElement('div');
    el.id = 'settings'; el.className = 'screen';
    el.innerHTML = `
      <div class="setBox">
        <div class="setHead"><b>⚙️ KT 선수·음악 설정</b><button id="setClose" class="big small">완료</button></div>
        <p class="setNote">이름·등번호·곡 제목을 고치고, 등장곡 음악 파일(mp3 등)을 넣으면 그 선수가 나올 때 재생돼요. 지금 쓰는 기기의 이 브라우저에만 저장됩니다.</p>
        <div class="setMany"><label class="fileBtn">🎵 여러 곡 한꺼번에 넣기<input type="file" multiple accept="audio/*,.mp3,.m4a,.aac,.wav,.zip,application/zip"></label>
          <p>파일 이름에 <b>선수 이름</b>이나 <b>안타, 풀카운트, 볼넷, 득점, 홈런, 공격, 던질 때, 승리</b>가 들어 있으면 알아서 자리를 찾아가요. 아이클라우드에 있는 <b>아빠의 크리스마스선물 음악.zip</b> 하나만 골라도 다 들어가요. 상황에는 여러 곡을 넣을 수 있고, 번갈아 나와요.</p><p class="many" role="status"></p><div class="manyLeft"></div></div>
        <div id="setList"></div>
        <details class="setLog"><summary>멈춤 기록</summary><p></p></details>
      </div>`;
    document.body.appendChild(el);
    el.querySelector('#setClose').onclick = close;
    const mi = el.querySelector('.setMany input'), mo = el.querySelector('.many');
    mi.onchange = async () => {
      const fs = [...mi.files]; if (!fs.length) return;
      mo.textContent = '넣는 중이에요';
      const r = await addMany(fs, (i, n) => { mo.textContent = `넣는 중이에요 (${i} / ${n})`; }); mi.value = '';
      mo.textContent = (r.ok.length ? `${r.ok.length}곡 넣었어요: ${[...new Set(r.ok)].map(n => { const c = r.ok.filter(x => x === n).length; return c > 1 ? `${n} ${c}곡` : n; }).join(', ')}` : '넣은 곡이 없어요') + (r.no.length ? ` / 이름으로 자리를 못 찾은 곡이 ${r.no.length}개 있어요. 아래에서 골라 주세요` : '') + (r.bad.length ? ` / 저장하지 못한 파일: ${r.bad.join(', ')}` : '') + (r.quiet ? ' / 응원 영상은 빼 두었어요. 첫 화면에서 다시 넣을 수 있어요' : '');
      const lb = el.querySelector('.manyLeft'); r.left.forEach(f => { const n = f.name.normalize('NFC'); [...lb.children].filter(x => x.dataset.name === n).forEach(x => x.remove()); lb.appendChild(leftRow(f)); });
      fill();
    };
  }
  // 이름으로 자리를 못 찾은 곡: 선수나 상황을 직접 고름
  function leftRow(f) {
    const d = document.createElement('div'), s = document.createElement('select'), b = document.createElement('b'); d.className = 'leftRow'; d.dataset.name = f.name.normalize('NFC');
    b.textContent = '🎵 ' + f.name.normalize('NFC'); s.setAttribute('aria-label', f.name.normalize('NFC') + ' 넣을 자리');
    const put = (box, v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; box.appendChild(o); }, group = t => { const o = document.createElement('optgroup'); o.label = t; s.appendChild(o); return o; };
    put(s, '', '어디에 넣을까요?'); const g1 = group('상황'), g2 = group('선수'), g3 = group('대타 선수');
    Object.keys(SITU).forEach(k => put(g1, k, SITU[k][1])); load().slice(0, 9).forEach((p, i) => put(g2, 'kt' + i, p.name)); KT_BENCH.forEach(p => put(g3, 's_' + p.name, p.name));
    s.onchange = async () => { if (!s.value) return; s.disabled = true; if (await addSong(s.value, f)) { d.remove(); fill(); } else { s.disabled = false; s.value = ''; b.textContent = '저장하지 못했어요: ' + f.name.normalize('NFC'); } };
    d.append(b, s); return d;
  }
  // 넣은 곡 한 줄 (상황별 곡, 대타 선수 곡)
  function songRow(key, title) {
    const d = document.createElement('div'); d.className = 'setRow songRow';
    d.innerHTML = '<div class="setFields"><b></b></div><div class="setAudio"><button class="play" aria-label="미리듣기">▶</button><button class="del" aria-label="지우기">✕</button></div>';
    d.querySelector('b').textContent = title;
    d.querySelector('.play').onclick = () => listen(key);
    d.querySelector('.del').onclick = async () => { await delAudio(key); d.remove(); };
    return d;
  }
  function songList(key) {
    const d = document.createElement('div');
    songKeys(key).then(async ks => { for (const k of ks) { const r = await getAudio(k); d.appendChild(songRow(k, '🎵 ' + String((r && r.name) || '저장된 곡').normalize('NFC'))); } });
    return d;
  }
  function benchList() {
    const d = document.createElement('div');
    allKeys().then(ks => ks.filter(k => k.startsWith('s_')).forEach(k => d.appendChild(songRow(k, '대타 ' + k.slice(2)))));
    return d;
  }
  let listenT = 0, listening = null;
  async function listen(key) {
    clearTimeout(listenT);
    const K = window.__K, was = K.musicOn() && listening === key; K.stopMusic(); if (was) return;
    const u = await audioURL(key); if (!u) return;
    listening = key; K.playMusic(u, 0.8);
    listenT = setTimeout(() => K.stopMusic(), 10000);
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
    if (SITU[key]) {                  // 상황: 곡을 계속 더할 수 있고, 넣은 곡은 바로 아래에 한 줄씩
      right.querySelector('.play').remove(); right.querySelector('.del').remove(); fname.remove();
      const inp = right.querySelector('input'); inp.multiple = true;
      right.querySelector('label').firstChild.textContent = '🎵 곡 더하기';
      inp.onchange = async () => { for (const f of [...inp.files]) await addSong(key, f); fill(); };
      return d;
    }
    right.querySelector('input').onchange = async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      fname.textContent = '저장 중…';
      const ok = await putAudio(key, f);
      fname.textContent = ok ? f.name : '저장 실패';
    };
    right.querySelector('.play').onclick = () => listen(key);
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
    list.appendChild(benchList());
    Object.keys(SITU).forEach(k => { list.appendChild(row(k)); list.appendChild(songList(k)); });
    list.appendChild(row('cheer'));
    list.appendChild(row('v_strike'));
    list.appendChild(row('v_k'));
    const log = window.__K.load.last(); el.querySelector('.setLog p').textContent = log.length ? log.map(o => `${new Date(o.at).toLocaleString('ko-KR')} · 켠 지 ${o.min}분 · ${o.view} ${o.inn} · 한 장 ${o.ms}(${o.worst})ms · 카메라 ${o.cam}ms · ${o.cv} · ${o.gl}${o.slow ? ' · 느림' : ''}`).join('\n') : '갑자기 멈추거나 꺼진 적이 없어요.';
  }
  function close() {
    clearTimeout(listenT); window.__K.stopMusic();
    el.classList.remove('on'); scan();
    document.getElementById('start').classList.add('on');
  }
  return { roster: load, audioURL, batterURL, situURL, hasMusic: () => has, bytes, matchKey, addMany, getAudio, allKeys, open };
})();
