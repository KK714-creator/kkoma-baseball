// ===== 아이콘: 글자 속 이모지를 받은 그림(art/icons)으로 바꿔요. 그림이 안 불러와지면 이모지가 그대로 나와요 =====
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  // 그림 한 장(5칸 x 4줄)에서 몇 번째 칸인지
  const N = { '🏏': 0, '🏃': 2, '⚾': 3, '⚡': 4, '🔥': 5, '🔄': 6, '🔊': 8, '🔇': 9, '⛶': 10, '📷': 11, '📣': 12, '🎵': 13, '⚙': 14, '🎙': 15, '▶': 16, '✅': 17, '👉': 18, '🎉': 19 };
  const RE = new RegExp('(' + Object.keys(N).join('|') + ')\\uFE0F?', 'gu');
  function icon(i) { const e = document.createElement('i'); e.className = 'ic'; e.setAttribute('aria-hidden', 'true'); e.style.backgroundPosition = `${i % 5 * 25}% ${(i / 5 | 0) * 100 / 3}%`; return e; }
  function swap(node) {                                 // 글자 하나를 [글자, 아이콘, 글자]로
    const s = node.nodeValue, up = node.parentElement; RE.lastIndex = 0;
    if (!up || !RE.test(s) || /^(SCRIPT|STYLE|TEXTAREA|TITLE|OPTION)$/.test(up.tagName)) return;
    const f = document.createDocumentFragment(); let at = 0; RE.lastIndex = 0;
    s.replace(RE, (m, k, i) => { if (i > at) f.append(s.slice(at, i)); f.append(icon(k === '🔄' && up.closest('#changeBtn') ? 7 : N[k])); at = i + m.length; });
    if (at < s.length) f.append(s.slice(at).replace(/^ /, '\u00a0')); node.replaceWith(f);
  }
  function walk(root) {
    if (root.nodeType === 3) return swap(root); if (root.nodeType !== 1) return;
    const w = document.createTreeWalker(root, 4), L = []; while (w.nextNode()) L.push(w.currentNode); L.forEach(swap);
  }
  const im = new Image();
  im.onload = () => {
    const b = document.querySelector('#buntBtn span'); if (b) { b.textContent = ''; b.append(icon(1)); }
    walk(document.body);
    new MutationObserver(m => m.forEach(x => x.type === 'characterData' ? swap(x.target) : x.addedNodes.forEach(walk))).observe(document.body, { childList: true, characterData: true, subtree: true });
  };
  im.src = 'art/icons.webp?v=1226a';

  // 표정: 큰 글자 앞에 KT 아이 얼굴. 0 활짝 1 환호 2 감동 3 윙크 4 집중 5 깜짝 6 아쉬움 7 울먹 8 다시 힘내기
  const mood = new Image(); let ok = false; mood.onload = () => { ok = true; }; mood.src = 'art/mood.webp?v=1226a';
  window.__mood = (text, cls, kt) => {                  // kt = 지금 KT가 치는 중
    if (!ok) return null;
    const bad = /red/.test(cls || ''), hit = /안타|루타/.test(text);
    const i = /홈런/.test(text) ? (bad ? 7 : /슈퍼/.test(text) ? 2 : 1) : hit ? (bad ? 6 : 0) : /삼진/.test(text) ? (kt ? 6 : 3) : /헛스윙/.test(text) ? (kt ? 5 : 3) : /스트라이크/.test(text) ? (kt ? 4 : 0) : /볼넷/.test(text) ? (kt ? 0 : 6) : -1;
    if (i < 0) return null;
    const e = document.createElement('i'); e.className = 'mood'; e.setAttribute('aria-hidden', 'true'); e.style.backgroundPosition = `${i % 3 * 50}% ${(i / 3 | 0) * 50}%`; return e;
  };
})();
