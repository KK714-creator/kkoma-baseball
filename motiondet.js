// ===== 몸 동작 판별 (카메라 관절 좌표 → 게임 동작) =====
// 입력: MediaPipe 포즈 관절 33개 (x, y: 0~1 화면 비율, 카메라 원본 기준)
// 출력 이벤트: { type: 'swing' } | { type: 'pitch', cell: 0~8 } | { type: 'super' } | { type: 'bunt' } | { type: 'steal' }
(function (root) {
  const NOSE = 0, LS = 11, RS = 12, LW = 15, RW = 16, LH = 23, RH = 24;
  const SENS = {                       // 민감도별 기준 (어깨너비/초)
    easy:   { swingV: 4.2, swingD: 0.9, pitchV: 3.8 },
    normal: { swingV: 5.5, swingD: 1.2, pitchV: 5.0 },
    hard:   { swingV: 7.0, swingD: 1.5, pitchV: 6.5 }
  };
  class MotionDetector {
    constructor(opt) {
      this.hist = [];                  // { t, lw:{x,y}, rw, cx, sy, hy, sw, ny }
      this.cool = 0;
      this.hold = {};
      this.sens = (opt && opt.sens) || 'normal';
      this.mode = 'bat';               // 'bat' | 'pitch'
    }
    setSens(s) { if (SENS[s]) this.sens = s; }
    setMode(m) { if (m !== this.mode) { this.mode = m; this.hist.length = 0; this.hold = {}; this.throwing = null; } }
    // lm: 관절 배열, t: ms. 사람이 안 보이면 null
    push(lm, t) {
      if (!lm || lm.length < 25) { this.hist.length = 0; this.hold = {}; return { seen: false, events: [] }; }
      const vis = i => (lm[i].visibility == null ? 1 : lm[i].visibility);
      if (vis(LS) < 0.4 || vis(RS) < 0.4) return { seen: false, events: [] };
      const mx = i => 1 - lm[i].x;     // 거울처럼 좌우 뒤집기 (아이 기준 오른쪽 = 화면 오른쪽)
      const sw = Math.max(0.04, Math.abs(mx(LS) - mx(RS)));
      const s = {
        t, sw,
        cx: (mx(LS) + mx(RS)) / 2,
        sy: (lm[LS].y + lm[RS].y) / 2,
        hy: (vis(LH) > 0.3 && vis(RH) > 0.3) ? (lm[LH].y + lm[RH].y) / 2 : (lm[LS].y + lm[RS].y) / 2 + sw * 1.6,
        ny: lm[NOSE].y,
        lw: { x: mx(LW), y: lm[LW].y, ok: vis(LW) > 0.3 },
        rw: { x: mx(RW), y: lm[RW].y, ok: vis(RW) > 0.3 }
      };
      this.hist.push(s);
      while (this.hist.length && t - this.hist[0].t > 900) this.hist.shift();
      const ev = [];
      if (t < this.cool) return { seen: true, events: ev };
      const C = SENS[this.sens];
      const past = ms => { for (let i = this.hist.length - 1; i >= 0; i--) if (t - this.hist[i].t >= ms) return this.hist[i]; return this.hist[0]; };
      const a = past(110), far = past(260);
      const dt = Math.max(0.03, (t - a.t) / 1000);
      // 손목별 속도 (어깨너비/초)
      const speed = (k, p) => ({ vx: (s[k].x - p[k].x) / dt / sw, vy: (s[k].y - p[k].y) / dt / sw });
      const vl = speed('lw', a), vr = speed('rw', a);

      if (this.mode === 'bat') {
        // 휘두르기: 두 손(또는 한 손)이 옆으로 빠르게, 충분히 멀리 움직임
        const vxs = [s.lw.ok ? vl.vx : 0, s.rw.ok ? vr.vx : 0];
        const vx = Math.abs(vxs[0]) > Math.abs(vxs[1]) ? vxs[0] : vxs[1];
        const k = Math.abs(vxs[0]) > Math.abs(vxs[1]) ? 'lw' : 'rw';
        const dx = Math.abs(s[k].x - far[k].x) / sw;
        if (Math.abs(vx) > C.swingV && dx > C.swingD) { ev.push({ type: 'swing' }); this.cool = t + 700; this.hold = {}; return { seen: true, events: ev }; }
      } else {
        // 던지기: 어깨보다 위에 있던 손이 빠르게 앞으로(아래로) 내려오고, 손이 멈춘 자리가 코스
        if (this.throwing) {
          const k = this.throwing.k, v = k === 'rw' ? vr : vl;
          const sp = Math.hypot(v.vx, v.vy);
          if (sp < 1.8 || t - this.throwing.t > 380) {
            const hx = (s[k].x - s.cx) / sw;
            const hyR = (s[k].y - s.sy) / Math.max(0.05, s.hy - s.sy);
            const col = hx < -0.75 ? 0 : hx > 0.75 ? 2 : 1;
            const row = hyR < 0.25 ? 0 : hyR < 0.8 ? 1 : 2;
            ev.push({ type: 'pitch', cell: row * 3 + col, row, col });
            this.throwing = null; this.cool = t + 1200; this.hold = {};
            return { seen: true, events: ev };
          }
          return { seen: true, events: ev, throwing: true };
        }
        for (const k of ['rw', 'lw']) {
          if (!s[k].ok) continue;
          const v = k === 'rw' ? vr : vl;
          const wasUp = this.hist.some(h => t - h.t < 700 && h[k].y < h.sy - h.sw * 0.1);
          if (wasUp && v.vy > C.pitchV * 0.6 && Math.hypot(v.vx, v.vy) > C.pitchV) { this.throwing = { k, t }; return { seen: true, events: ev, throwing: true }; }
        }
      }
      // 자세 유지 동작
      const still = Math.max(Math.abs(vl.vx), Math.abs(vl.vy), Math.abs(vr.vx), Math.abs(vr.vy)) < 2.5;
      const headTop = s.ny - sw * 0.35;
      const both = s.lw.ok && s.rw.ok;
      const poses = {
        super: both && s.lw.y < headTop && s.rw.y < headTop,
        steal: both && ((s.lw.y < headTop && s.rw.y > s.sy) || (s.rw.y < headTop && s.lw.y > s.sy)),
        bunt: both && still && Math.hypot(s.lw.x - s.rw.x, s.lw.y - s.rw.y) / sw < 0.7 &&
              (s.lw.y + s.rw.y) / 2 > s.sy + (s.hy - s.sy) * 0.45 && (s.lw.y + s.rw.y) / 2 < s.hy + sw * 0.3
      };
      const need = { super: 600, steal: 800, bunt: 900 };
      for (const p in poses) {
        if (poses[p]) { if (!this.hold[p]) this.hold[p] = t; if (t - this.hold[p] > need[p]) { ev.push({ type: p }); this.hold = {}; this.cool = t + 1500; break; } }
        else delete this.hold[p];
      }
      return { seen: true, events: ev, holding: Object.keys(this.hold) };
    }
  }
  root.MotionDetector = MotionDetector;
  if (typeof module !== 'undefined') module.exports = MotionDetector;
})(typeof window !== 'undefined' ? window : globalThis);
