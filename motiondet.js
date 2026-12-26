// ===== 몸 동작 판별 (카메라 관절 좌표 → 게임 동작) =====
// 입력: MediaPipe 포즈 관절 33개 (x, y: 0~1 화면 비율, 카메라 원본 기준)
// 출력 이벤트: { type: 'swing' } | { type: 'pitch', cell: 0~8 } | { type: 'super' } | { type: 'bunt' } | { type: 'steal' } | { type: 'go' } (등장 화면에서 팔이나 배트를 카메라 쪽으로 뻗음)
(function (root) {
  const NOSE = 0, LS = 11, RS = 12, LW = 15, RW = 16, LH = 23, RH = 24;
  const SENS = {                       // 민감도별 기준 (어깨너비/초)
    easy:   { swingV: 3.6, swingD: 0.8,  pitchV: 3.8 },
    normal: { swingV: 4.6, swingD: 1.0,  pitchV: 5.0 },
    hard:   { swingV: 6.0, swingD: 1.3,  pitchV: 6.5 }
  };
  class MotionDetector {
    constructor(opt) {
      this.hist = [];                  // { t, lw:{x,y}, rw, cx, sy, hy, sw, ny }
      this.cool = 0;                   // 자세(번트·도루·슈퍼) 쉬는 시간
      this.thCool = 0;                 // 던지기 쉬는 시간
      this.swCool = 0;                 // 휘두르기 쉬는 시간
      this.size = 0;                   // 몸 크기(어깨너비). 옆으로 서면 어깨가 겹쳐 보여서, 몸통 길이와 조금 전까지의 너비로 잡음
      this.asp = 0.75;                 // 카메라 그림의 높이 / 폭
      this.rest = null;                // 방망이를 들고 가만히 있는 자리 { x, t0: 가만히 있기 시작한 때, ok: 칠 준비가 됐는지 }
      this.home = 0; this.lastSw = -1e9; // 늘 준비하는 쪽(-1 왼쪽, 1 오른쪽), 마지막으로 휘두른 때
      this.seenT = -1e9;
      this.point = 0;                  // 팔을 뻗어 바로 시작한 때
      this.goT = -1e9;                 // 팔을 뻗은 것을 마지막으로 본 때
      this.hold = {};
      this.sens = (opt && opt.sens) || 'normal';
      this.mode = 'bat';               // 'bat' | 'pitch' | 'intro'(타자 등장)
    }
    setSens(s) { if (SENS[s]) this.sens = s; }
    setMode(m) { if (m !== this.mode) { this.mode = m; this.hist.length = 0; this.hold = {}; this.throwing = null; this.rest = null; this.armed = false; } }
    // lm: 관절 배열, t: ms. 사람이 안 보이면 null
    // world: 실제 길이(m)로 나온 관절. 팔이 카메라 쪽으로 뻗었는지 볼 때만 씀
    push(lm, t, world) {
      const vis = i => (lm[i].visibility == null ? 1 : lm[i].visibility);
      if (!lm || lm.length < 25 || vis(LS) < 0.4 || vis(RS) < 0.4) {      // 빨리 휘두르면 몸을 한두 장 놓치기도 해서 0.4초까지는 앞의 움직임을 기억함
        const gone = t - this.seenT > 400;
        if (gone) { this.hist.length = 0; this.hold = {}; }
        return { seen: !gone, events: [] };
      }
      this.seenT = t;
      const mx = i => 1 - lm[i].x;     // 거울처럼 좌우 뒤집기 (아이 기준 오른쪽 = 화면 오른쪽)
      const size = this.scale(lm, vis, t), sw = this.mode === 'bat' ? size : Math.max(0.04, Math.abs(mx(LS) - mx(RS)));      // 치는 동안은 옆으로 서도 안 줄어드는 몸 크기로 잼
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
      const C = SENS[this.sens];
      if (this.point) {                 // 바로 시작하려고 뻗은 팔을 내리는 중: 다 내리고 0.45초까지는 던지기나 휘두르기로 보지 않음
        if (this.toCam(world) !== false && t - this.point < 6000) { this.thCool = Math.max(this.thCool, t + 450); this.swCool = Math.max(this.swCool, t + 450); } else this.point = 0;
      }
      if (this.mode === 'bat') { const w = this.swing(s, t, C, world); if (w) { ev.push(w); this.hold = {}; return { seen: true, events: ev }; } }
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
        poses.go = !!f && !!this.armed && !poses.super; if (poses.go) this.goT = t;
      }
      if (this.mode === 'pitch') { delete poses.steal; delete poses.bunt; }       // 손을 들고 겨누거나 글러브 앞에 모은 것을 도루나 번트로 알고 쉬지 않게
      const need = { super: 600, steal: 800, bunt: 900, go: 400 };
      for (const p in poses) {
        if (poses[p]) { if (!this.hold[p]) this.hold[p] = t; if (t - this.hold[p] > need[p]) { ev.push({ type: p }); if (p === 'go') this.point = t; this.hold = {}; this.cool = t + 1500; this.swCool = Math.max(this.swCool, t + (p === 'go' ? 900 : 200)); break; } }
        else if (p !== 'go' || t - this.goT > 130) delete this.hold[p];      // 내민 팔은 한두 장 잘못 보여도 이어서 셈
      }
      return { seen: true, events: ev, holding: Object.keys(this.hold) };
    }
    // 팔 하나라도 펴서 카메라 쪽을 가리키는지 (알 수 없으면 null)
    toCam(w) {
      if (!w || w.length < 17) return null;
      const d = (a, b) => Math.hypot(w[a].x - w[b].x, w[a].y - w[b].y, w[a].z - w[b].z);
      return [[LS, 13, LW], [RS, 14, RW]].some(([s, e, h]) => { const l = d(s, h); return l / (d(s, e) + d(e, h) || 1) > 0.82 && (w[s].z - w[h].z) / (l || 1) > 0.7; });
    }
    // 몸 크기: 지금 어깨너비와 몸통 길이 가운데 큰 것. 커질 때는 바로, 작아질 때는 천천히 따라감 (휘두르며 몸이 돌아도 크기가 안 흔들리게)
    scale(lm, vis, t) {
      const w = Math.abs(lm[LS].x - lm[RS].x), hip = vis(LH) > 0.3 && vis(RH) > 0.3;
      const body = hip ? ((lm[LH].y + lm[RH].y) - (lm[LS].y + lm[RS].y)) / 2 * this.asp * 0.68 : 0, now = Math.max(0.05, w, body);
      const dt = Math.min(200, t - (this.sizeT || t)); this.sizeT = t;
      return this.size = !this.size ? now : this.size + (now - this.size) * (now > this.size ? Math.min(1, dt / 150) : Math.min(1, dt / 2500));
    }
    // 휘두르기: 방망이를 들고 잠깐 가만히 있던 자리에서, 몸 반대쪽으로 빠르고 길게 지나간 것만
    // 뒤로 당기기, 팔을 내밀었다가 돌아오기, 다 휘두르고 제자리로 돌아오기는 세지 않음
    swing(s, t, C, world) {
      const both = s.lw.ok && s.rw.ok, one = both ? null : s.lw.ok ? s.lw : s.rw.ok ? s.rw : null;
      if (!both && !one) return null;
      s.h = ((both ? (s.lw.x + s.rw.x) / 2 : one.x) - s.cx) / s.sw; s.gap = both ? (s.lw.x - s.rw.x) / s.sw : null;                            // 두 손 가운데가 몸에서 떨어진 정도
      const H = this.hist.filter(h => h.h != null), n = H.length; if (n < 3) return null;
      // 가만히 있는지: 0.2초 동안 움직인 폭
      let lo = 9, hi = -9; for (let i = n - 1; i >= 0 && t - H[i].t <= 220; i--) { lo = Math.min(lo, H[i].h); hi = Math.max(hi, H[i].h); }
      const calm = hi - lo < 0.42 && t - H[0].t > 200, mid = (lo + hi) / 2;
      if (calm && t >= this.swCool) {
        const o = this.rest; if (!o || Math.abs(mid - o.x) > 0.6) this.rest = { x: mid, t0: t, ok: !!o && o.ok && t - o.t < 1200 && mid * o.x > 0 && Math.abs(mid) > Math.abs(o.x) };      // 준비한 자리에서 더 뒤로 당겨 멈춘 것은 그대로 준비된 것
        this.rest.x += (mid - this.rest.x) * 0.2; this.rest.t = t;
        const side = Math.abs(this.rest.x) < 0.2 ? 0 : Math.sign(this.rest.x), back = this.home && side === -this.home && t - this.lastSw < 3000;      // 다 휘두른 자리에서 쉬는 중
        if (t - this.rest.t0 > 180 && !back && this.toCam(world) !== true) this.rest.ok = true;
      }
      const r = this.rest; if (!r || !r.ok || t < this.swCool || t - r.t > 900) return null;
      // 지금 한 방향으로 움직여 온 길: 방향이 바뀐 곳까지 거슬러 올라감
      const last = H[n - 1], dir = Math.sign(last.h - H[n - 2].h) || Math.sign(last.h - H[n - 3].h); let j = n - 1, big = 0, steps = 0;
      while (j > 0 && t - H[j - 1].t < 420 && (H[j].h - H[j - 1].h) * dir > -0.05) { const d = Math.abs(H[j].h - H[j - 1].h); big = Math.max(big, d); if (d > 0.12) steps++; j--; }
      const d = Math.abs(last.h - H[j].h), side = Math.abs(r.x) < 0.2 ? 0 : Math.sign(r.x);
      if (side && dir === side) return null;                                                       // 바깥으로 = 뒤로 당기기
      let v = 0; for (let i = n - 1; i > j; i--) { let k = i - 1; while (k > j && H[i].t - H[k].t < 60) k--; v = Math.max(v, Math.abs(H[i].h - H[k].h) / Math.max(0.05, (H[i].t - H[k].t) / 1000)); }
      if (d < C.swingD * (side ? 1 : 1.25) || v < C.swingV || ((steps < 2 || big > d * 0.9) && !(steps && d > C.swingD * 1.4 && s.gap != null && H[j].gap != null && Math.abs(s.gap - H[j].gap) < 0.5))) return null;      // 한 장만 튄 것은 움직임이 아님
      if (side && last.h * side > 0.35) return null;                                               // 아직 몸 앞까지 오지 않음
      this.home = side || -dir; this.lastSw = t; this.swCool = t + 700; this.rest = null;
      return { type: 'swing' };
    }
  }
  root.MotionDetector = MotionDetector;
  if (typeof module !== 'undefined') module.exports = MotionDetector;
})(typeof window !== 'undefined' ? window : globalThis);
