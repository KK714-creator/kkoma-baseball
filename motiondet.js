// ===== 몸 동작 판별 (카메라 관절 좌표 → 게임 동작) =====
// 입력: MediaPipe 포즈 관절 33개 (x, y: 0~1 화면 비율, 카메라 원본 기준)
// 출력 이벤트: { type: 'swing', weak: 뒤로 당기는 것일 수도 있음, ago: 몇 ms 전 움직임인지 } | { type: 'pitch', cell: 0~8 } | { type: 'super' } | { type: 'bunt' } | { type: 'steal' } | { type: 'go' } (등장 화면에서 팔이나 배트를 카메라 쪽으로 뻗음)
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
      this.cool = 0;                   // 자세(번트·도루·슈퍼) 쉬는 시간
      this.thCool = 0;                 // 던지기 쉬는 시간
      this.swCool = 0;                 // 휘두르기 쉬는 시간
      this.weak = null;                // 뒤로 당기는 것인지 휘두른 것인지 아직 모르는 움직임
      this.seenT = -1e9;
      this.point = 0;                  // 팔을 뻗어 바로 시작한 때
      this.hold = {};
      this.sens = (opt && opt.sens) || 'normal';
      this.mode = 'bat';               // 'bat' | 'pitch' | 'intro'(타자 등장)
    }
    setSens(s) { if (SENS[s]) this.sens = s; }
    setMode(m) { if (m !== this.mode) { this.mode = m; this.hist.length = 0; this.hold = {}; this.throwing = null; this.weak = null; this.armed = false; } }
    // lm: 관절 배열, t: ms. 사람이 안 보이면 null
    // world: 실제 길이(m)로 나온 관절. 팔이 카메라 쪽으로 뻗었는지 볼 때만 씀
    push(lm, t, world) {
      const vis = i => (lm[i].visibility == null ? 1 : lm[i].visibility);
      if (!lm || lm.length < 25 || vis(LS) < 0.4 || vis(RS) < 0.4) {      // 빨리 휘두르면 몸을 한두 장 놓치기도 해서 0.4초까지는 앞의 움직임을 기억함
        const gone = t - this.seenT > 400;
        if (gone) { this.hist.length = 0; this.hold = {}; }
        return { seen: !gone, events: this.late(t) };
      }
      this.seenT = t;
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
      const ev = this.late(t);
      const C = SENS[this.sens];
      if (this.point) {                 // 바로 시작하려고 뻗은 팔을 내리는 중: 다 내리고 0.45초까지는 던지기나 휘두르기로 보지 않음
        if (this.toCam(world) !== false && t - this.point < 6000) { this.thCool = Math.max(this.thCool, t + 450); this.swCool = Math.max(this.swCool, t + 450); } else this.point = 0;
      }
      if (this.mode === 'bat') { const w = this.swing(s, t, C); if (w) { ev.push(w); if (!w.weak) this.hold = {}; return { seen: true, events: ev }; } }
      const past = ms => { for (let i = this.hist.length - 1; i >= 0; i--) if (t - this.hist[i].t >= ms) return this.hist[i]; return this.hist[0]; };
      const a = past(110), far = past(260);
      const dt = Math.max(0.03, (t - a.t) / 1000);
      // 손목별 속도 (어깨너비/초)
      const speed = (k, p) => ({ vx: (s[k].x - p[k].x) / dt / sw, vy: (s[k].y - p[k].y) / dt / sw });
      const vl = speed('lw', a), vr = speed('rw', a);

      if (this.mode === 'pitch') {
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
            this.throwing = null; this.thCool = t + 1200; this.cool = t + 1200; this.hold = {};
            return { seen: true, events: ev };
          }
          return { seen: true, events: ev, throwing: true };
        }
        // 만세 했다가 두 손을 나란히 내리는 것은 던지기가 아님
        const joy = s.lw.ok && s.rw.ok && Math.abs(vl.vy - vr.vy) < 0.35 * Math.max(vl.vy, vr.vy) && Math.abs(s.lw.y - s.rw.y) < sw * 0.45;
        for (const k of ['rw', 'lw']) {
          if (!s[k].ok || joy || t < this.thCool) continue;
          const v = k === 'rw' ? vr : vl;
          const wasUp = this.hist.some(h => t - h.t < 700 && h[k].y < h.sy - h.sw * 0.1);
          if (wasUp && v.vy > C.pitchV * 0.6 && Math.hypot(v.vx, v.vy) > C.pitchV) { this.throwing = { k, t }; return { seen: true, events: ev, throwing: true }; }
        }
      }
      if (t < this.cool) return { seen: true, events: ev };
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
      if (this.mode === 'intro') {                                      // 등장 화면: 팔을 내렸다가 배트를 카메라 쪽으로 내밀고 잠깐 멈추면 바로 시작
        const f = this.toCam(world); delete poses.steal; delete poses.bunt; if (f === false) this.armed = true;
        poses.go = !!f && !!this.armed && !poses.super;
      }
      if (this.mode === 'pitch') { delete poses.steal; delete poses.bunt; }       // 손을 들고 겨누거나 글러브 앞에 모은 것을 도루나 번트로 알고 쉬지 않게
      const need = { super: 600, steal: 800, bunt: 900, go: 400 };
      for (const p in poses) {
        if (poses[p]) { if (!this.hold[p]) this.hold[p] = t; if (t - this.hold[p] > need[p]) { ev.push({ type: p }); if (p === 'go') this.point = t; this.hold = {}; this.cool = t + 1500; this.swCool = Math.max(this.swCool, t + (p === 'go' ? 900 : 200)); break; } }
        else delete this.hold[p];
      }
      return { seen: true, events: ev, holding: Object.keys(this.hold) };
    }
    // 팔 하나라도 펴서 카메라 쪽을 가리키는지 (알 수 없으면 null)
    toCam(w) {
      if (!w || w.length < 17) return null;
      const d = (a, b) => Math.hypot(w[a].x - w[b].x, w[a].y - w[b].y, w[a].z - w[b].z);
      return [[LS, 13, LW], [RS, 14, RW]].some(([s, e, h]) => { const l = d(s, h); return l / (d(s, e) + d(e, h) || 1) > 0.82 && (w[s].z - w[h].z) / (l || 1) > 0.7; });
    }
    // 휘두르기: 두 손(또는 한 손)이 옆으로 빠르게, 충분히 멀리 움직임
    // 반대쪽에서 몸 앞으로 오면 진짜 휘두르기, 몸 앞에서 바깥으로 나가면 뒤로 당기는 것일 수도 있어서 weak로 알리고 쉬지 않음
    swing(s, t, C) {
      if (t < this.swCool) return null;
      let best = null;
      for (const k of ['lw', 'rw']) {
        if (!s[k].ok) continue;
        let p = null, q = null, far = s;
        for (let i = this.hist.length - 2; i >= 0; i--) { const h = this.hist[i]; if (!h[k].ok || t - h.t < 55) continue; if (!q) q = h; if (t - h.t >= 100) { if (t - h.t <= 420) p = h; break; } }
        if (!p) continue;
        const sp = h => (s[k].x - h[k].x) / ((t - h.t) / 1000) / s.sw, v = sp(p), quick = Math.abs(sp(q)), dir = Math.sign(v);
        for (const h of this.hist) if (h[k].ok && t - h.t <= 350 && (h[k].x - far[k].x) * dir < 0) far = h;       // 움직임이 시작된 자리
        const d = Math.abs(s[k].x - far[k].x) / s.sw;
        if (!best || Math.abs(v) > Math.abs(best.v)) best = { v, dir, d, quick, from: (far[k].x - far.cx) / far.sw };
      }
      const real = best && best.from * best.dir < -0.35;
      if (!best || Math.abs(best.v) <= C.swingV || (best.d <= C.swingD && !(real && best.quick > C.swingV * 1.7 && best.d > C.swingD * 0.55))) return null;       // 아주 빠르면 조금만 움직여도 바로 알아챔
      if (real) { this.weak = null; this.swCool = t + 700; return { type: 'swing' }; }
      if (this.weak || t < (this.weakT || 0)) return null;
      this.weak = { t }; this.weakT = t + 500;
      return { type: 'swing', weak: true };
    }
    // weak 다음에 진짜 휘두르기가 오지 않으면 그것이 휘두르기였음
    late(t) {
      if (!this.weak || t - this.weak.t < 650) return [];
      const ago = t - this.weak.t; this.weak = null;
      return this.mode === 'bat' ? [{ type: 'swing', ago }] : [];
    }
  }
  root.MotionDetector = MotionDetector;
  if (typeof module !== 'undefined') module.exports = MotionDetector;
})(typeof window !== 'undefined' ? window : globalThis);
