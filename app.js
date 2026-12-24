// ===== 홈 화면 앱: 파일 저장(sw.js)과 가족 음악 꾸러미 넣기 =====
(function () {
  'use strict';
  const K = window.__K, V = (document.currentScript.src.split('v=')[1] || ''), app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  document.documentElement.classList.toggle('app', app);
  const can = 'serviceWorker' in navigator && 'caches' in window && (location.hostname.endsWith('.github.io') || /[?&]app\b/.test(location.search));
  // 게임 파일이 이 기기에 다 저장됐는지: {ok, n} 또는 null
  async function saved() { try { const r = await (await caches.open('kidball-' + V)).match(new URL('__saved', location.href.split(/[?#]/)[0]).href); return r ? await r.json() : null; } catch (e) { return null; } }
  if (can) addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(async r => {
    const s = await saved(), w = r.active; if (s && s.ok < s.n && w) w.postMessage('save');
  }).catch(() => {}));

  // 아빠 목소리를 아직 안 넣은 기기에서만 영상편지 첫 화면에 단추가 보임
  async function setup() {
    const L = K.letter; if (!L) return; const keys = await SET.allKeys(); if (keys.includes('dad')) return;
    const d = document.createElement('div'); d.className = 'pack';
    d.innerHTML = '<label class="packBtn"><span>가족 음악 넣기</span><input type="file" multiple accept=".zip,application/zip,audio/*"></label><p role="status">처음 한 번만 넣으면 돼요</p>';
    const inp = d.querySelector('input'), p = d.querySelector('p'), b = d.querySelector('.packBtn');
    inp.onchange = async () => {
      const fs = [...inp.files]; if (!fs.length) return; b.hidden = true; p.textContent = '넣는 중이에요';
      const r = await SET.addMany(fs, (i, n) => { p.textContent = `넣는 중이에요 (${i} / ${n})`; }); inp.value = '';
      if (!r.ok.length) { b.hidden = false; p.textContent = '넣지 못했어요. 음악 꾸러미 파일을 골라 주세요'; return; }
      await L.ready(); const sv = can ? await saved() : null;
      p.textContent = `${r.ok.length}개 넣었어요${r.ok.includes('아빠 목소리') ? ' (아빠 목소리도 있어요)' : ''}${r.bad.length ? `. ${r.bad.length}개는 저장하지 못했어요` : ''}${r.quiet ? '. 응원 영상은 빼 두었어요' : ''}`; d.classList.add('done');
      if (can && !(sv && sv.ok === sv.n)) wait(p, p.textContent);
    };
    L.box.appendChild(d);
  }
  // 게임 파일까지 다 저장되면 알려 줌
  async function wait(p, t) {
    for (let i = 0; i < 90; i++) { const s = await saved(); if (s && s.ok === s.n) { p.textContent = t + '. 이제 인터넷이 없어도 열려요'; return; } p.textContent = t + '. 게임도 저장하는 중이에요'; await new Promise(r => setTimeout(r, 1000)); }
    p.textContent = t;
  }
  addEventListener('DOMContentLoaded', setup);
  K.app = { saved, on: app };
})();
