// ===== 숫자 잠금 (GitHub 주소에서만) =====
// 우연히 들어온 사람이 바로 하지 못하게 막는 간단한 잠금이에요. 완벽한 보안은 아니에요.
(function () {
  const LOCK_HASH = 'a916598283cb2a2ee83f564267fc6f264717f568200fb898a0e88fc0f759791c';   // 4자리 숫자의 SHA-256 값 (정해지면 넣어요). 비어 있으면 잠금 없음
  if (!LOCK_HASH || !location.hostname.endsWith('github.io')) return;
  try { if (localStorage.getItem('kidball.unlock') === LOCK_HASH) return; } catch (e) {}
  const box = document.createElement('div');
  box.id = 'lock';
  box.innerHTML = '<div class="lockIn"><b>⚾ 아빠의 크리스마스선물</b><p>비밀번호 4자리</p><div id="lockDots"></div><div id="lockPad"></div></div>';
  document.body.appendChild(box);
  let code = '';
  const dots = () => { document.getElementById('lockDots').textContent = '●'.repeat(code.length) + '○'.repeat(4 - code.length); };
  async function hash(s) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kkoma:' + s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  async function press(k) {
    if (k === '⌫') code = code.slice(0, -1);
    else if (code.length < 4) code += k;
    dots();
    if (code.length === 4) {
      if (await hash(code) === LOCK_HASH) { try { localStorage.setItem('kidball.unlock', LOCK_HASH); } catch (e) {} box.remove(); }
      else { box.classList.add('shake'); setTimeout(() => { box.classList.remove('shake'); code = ''; dots(); }, 450); }
    }
  }
  const pad = document.getElementById('lockPad');
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].forEach(k => {
    const b = document.createElement('button'); b.textContent = k; if (!k) b.style.visibility = 'hidden';
    b.onclick = () => press(k); pad.appendChild(b);
  });
  dots();
})();
