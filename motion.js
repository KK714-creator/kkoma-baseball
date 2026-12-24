// ===== 카메라 동작 인식 (구글 MediaPipe 포즈, 무료) =====
// 카메라 영상은 이 기기 안에서만 처리하고 저장하거나 보내지 않아요.
const VER = '1.5.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const K = window.__K;
const $ = id => document.getElementById(id);

let on = false, busy = false, stream = null, landmarker = null, lastT = 0, lastLm = null, seen = false, flashUntil = 0, msg = '';
const det = new MotionDetector();
const video = document.createElement('video');
video.setAttribute('playsinline', ''); video.muted = true;
let LAG = 120, SENS = 'normal';
try { LAG = +localStorage.getItem('kidball.lag') || 120; SENS = localStorage.getItem('kidball.sens') || 'normal'; } catch (e) {}
det.setSens(SENS);

function save() { try { localStorage.setItem('kidball.lag', LAG); localStorage.setItem('kidball.sens', SENS); } catch (e) {} }
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 6000); }

async function start() {
  if (busy) return; busy = true;
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nocam');
    msg = '카메라 켜는 중…'; panel();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    video.srcObject = stream; await video.play();
    if (!landmarker) {
      msg = '동작 인식 준비 중… (처음엔 몇 초 걸려요)'; panel();
      const { FilesetResolver, PoseLandmarker } = await import(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/vision_bundle.mjs`);
      const fs = await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/wasm`);
      const opts = d => ({ baseOptions: { modelAssetPath: MODEL, delegate: d }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
      try { landmarker = await PoseLandmarker.createFromOptions(fs, opts('GPU')); }
      catch (e) { landmarker = await PoseLandmarker.createFromOptions(fs, opts('CPU')); }
    }
    on = true; msg = ''; wait();
    $('camBox').classList.add('on');
    requestAnimationFrame(loop);
  } catch (e) {
    on = false; stop();
    toast(location.hostname.endsWith('claude.ai') || location.hostname.includes('claudeusercontent')
      ? 'Claude 링크에서는 카메라가 막혀 있어요. GitHub 주소에서 열어 주세요.'
      : '카메라를 켤 수 없어요. 사파리에서 카메라 허용을 눌렀는지 확인해 주세요.');
  }
  busy = false; panel();
}
function stop() {
  on = false; wait();
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  $('camBox').classList.remove('on');
  panel();
}

// ---------- 매 프레임 인식 ----------
function loop() {
  if (!on) return;
  const t = performance.now();
  if (video.readyState >= 2 && t - lastT > 30) {
    if (lastT) gap += (Math.min(200, t - lastT) - gap) * 0.1;      // 사진 한 장을 보는 데 걸리는 시간. 느린 기기는 그만큼 더 기다려 줌
    lastT = t; wait();
    let lm = null, wl = null;
    try { const r = landmarker.detectForVideo(video, t); lm = r && r.landmarks && r.landmarks[0]; wl = r && r.worldLandmarks && r.worldLandmarks[0]; } catch (e) {}
    lastLm = lm;
    const G = K.G;
    det.setMode(intro() ? 'intro' : G && !G.top ? 'pitch' : 'bat');
    const res = det.push(lm, t, wl);
    seen = res.seen;
    res.events.forEach(handle);
    draw(res);
  }
  requestAnimationFrame(loop);
}
const intro = () => !!K.G && K.G.phase === 'intro' && K.S.view === 'intro';
let gap = 33;
const wait = () => { K.motionLagNow = on ? LAG + Math.round(Math.max(0, Math.min(120, gap - 33))) : 0; K.motionHold = on ? K.motionLagNow + 60 : 0; };
function handle(e) {
  const G = K.G, S = K.S;
  if (!G || G.over || !$('game').classList.contains('on')) return;
  flashUntil = performance.now() + 400;
  if (e.type === 'swing' && G.top && S.view === 'bat') K.onSwing({ cam: true, lag: K.motionLagNow, weak: e.weak, ago: e.ago });
  else if (e.type === 'go') { if (intro()) $('introSkip').click(); }
  else if (e.type === 'pitch' && !G.top && G.phase === 'aim') {
    K.pickAim({ inZone: true, x: (e.col - 1) * 0.75, y: (e.row - 1) * 0.75, cell: e.cell });
    setTimeout(() => K.doThrow(), 120);
  } else if (e.type === 'super') {
    const b = $(G.top ? 'chargeBtn' : 'superBtn');
    if (b && b.style.display !== 'none') b.dispatchEvent(new Event('pointerdown'));
  } else if (e.type === 'bunt' && G.top) K.onBunt(true);
  else if (e.type === 'steal' && G.top) K.onSteal();
}

// ---------- 작은 카메라 창 (몸 선 표시) ----------
const LINES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26]];
function draw(res) {
  const c = $('camCv'), g = c.getContext('2d'), w = c.width, h = c.height;
  g.save(); g.translate(w, 0); g.scale(-1, 1);
  g.globalAlpha = 0.8; g.drawImage(video, 0, 0, w, h); g.globalAlpha = 1;
  if (lastLm) {
    g.strokeStyle = performance.now() < flashUntil ? '#ffd23f' : '#5aff8a'; g.lineWidth = 3;
    LINES.forEach(([a, b]) => { g.beginPath(); g.moveTo(lastLm[a].x * w, lastLm[a].y * h); g.lineTo(lastLm[b].x * w, lastLm[b].y * h); g.stroke(); });
    g.fillStyle = '#ff5a5a'; [15, 16].forEach(i => { g.beginPath(); g.arc(lastLm[i].x * w, lastLm[i].y * h, 5, 0, 7); g.fill(); });
  }
  g.restore();
  const G = K.G;
  $('camMsg').textContent = !seen ? '몸 전체가 보이게 서 주세요' :
    res.throwing ? '던지는 중!' :
    (res.holding && res.holding.length) ? ({ super: '두 손 번쩍 유지…', bunt: '번트 자세 유지…', steal: '한 손 번쩍 유지…', go: '그대로 잠깐…' })[res.holding[0]] :
    intro() ? (G.top ? '배트 내밀기 = 바로 시작' : '팔 뻗기 = 바로 시작') :
    (G && !G.top ? '던지는 동작 = 투구' : '휘두르기 = 치기');
}

// ---------- 시작 화면 설정 ----------
function panel() {
  $('motionBtn').textContent = on ? '📷 동작 인식 켜짐' : '📷 동작 인식';
  $('motionBtn').classList.toggle('on', on);
  $('motionSet').hidden = !on;
  $('lagVal').textContent = LAG + 'ms';
  document.querySelectorAll('#sensSel button').forEach(b => b.classList.toggle('sel', b.dataset.s === SENS));
  $('motionMsg').textContent = msg;
}
$('motionBtn').onclick = () => (on ? stop() : start());
$('lagDown').onclick = () => { LAG = Math.max(0, LAG - 20); wait(); save(); panel(); };
$('lagUp').onclick = () => { LAG = Math.min(400, LAG + 20); wait(); save(); panel(); };
document.querySelectorAll('#sensSel button').forEach(b => b.onclick = () => { SENS = b.dataset.s; det.setSens(SENS); save(); panel(); });
panel();
