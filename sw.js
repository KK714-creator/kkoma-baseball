// ===== 인터넷이 없어도 열리게 게임 파일을 기기에 저장 =====
// 판이 바뀌면 V도 바뀌어 새 파일을 통째로 다시 받음. 넣은 음악(IndexedDB)은 건드리지 않음
const V = '1226a', BOX = 'kidball-' + V, OUT = 'kidball-lib';
const FILES = ["app.js","app.webmanifest","chars3d.js","cheer.js","clock.js","data.js","ending.js","extras.js","flow.js","game.js","icon180.png","icon192.png","icon512.png","icons.js","index.html","kchars.js","kid3d.js","league.js","leagueui.js","letter.js","load.js","lock.js","main.js","motion.js","motiondet.js","pause.js","player3d.js","scene2b.js","scene2d.js","scene3d.js","settings.js","stadium3d.js","style.css","voice.js","voicedata.js","art/ball.webp","art/bat_bat.webp","art/bat_bunt_arm.webp","art/bat_bunt_body.webp","art/bat_finish_arm.webp","art/bat_finish_body.webp","art/bat_hit_arm.webp","art/bat_hit_body.webp","art/bat_hit_far.webp","art/bat_lag.webp","art/bat_stand_body.webp","art/bat_step1.webp","art/bat_step2.webp","art/bat_step3.webp","art/bat_step4.webp","art/bat_stride_body.webp","art/bat_turn1.webp","art/bat_turn2.webp","art/bat_turn3.webp","art/bat_turn4.webp","art/bg.webp","art/cloud.webp","art/cup.webp","art/dad1.webp","art/dad1_a.webp","art/dad1_arm.webp","art/dad1_m.webp","art/dad1_o.webp","art/dad1_z.webp","art/dad2.webp","art/dad3.webp","art/dad3_a.webp","art/dad3_m.webp","art/dad3_o.webp","art/dad3_z.webp","art/dugout.webp","art/face_c.webp","art/face_h.webp","art/field.webp","art/finale.webp","art/fx.webp","art/icons.webp","art/mood.webp","art/pitch.webp","art/res.webp","art/start.webp","art/field/0.webp","art/field/1.webp","art/field/2.webp","art/field/3.webp","art/field/4.webp","art/field/5.webp","art/field/6.webp","art/field/7.webp","art/field/8.webp","art/field/k.webp","art/field/skin.webp","art/intro/0.webp","art/intro/1.webp","art/intro/2.webp","art/intro/3.webp","art/intro/4.webp","art/intro/5.webp","art/intro/6.webp","art/intro/7.webp","art/intro/8.webp","art/intro/k.webp","art/intro/skin.webp","art/kid/1.jpg","art/kid/2.jpg","art/kid/3.jpg","art/kid/4.jpg","art/kid/5.jpg","art/kid/6.jpg","art/kid/7.jpg","art/kid/8.jpg","art/kid/9.jpg","art/pitch/0.webp","art/pitch/1.webp","art/pitch/2.webp","art/pitch/3.webp","art/pitch/4.webp","art/pitch/5.webp","art/pitch/6.webp","art/pitch/7.webp","art/pitch/8.webp","art/pitch/k.webp","art/pitch/skin.webp","art/pitcher/0_cock.webp","art/pitcher/0_fol.webp","art/pitcher/0_lift.webp","art/pitcher/0_rel.webp","art/pitcher/0_set.webp","art/pitcher/1_cock.webp","art/pitcher/1_fol.webp","art/pitcher/1_lift.webp","art/pitcher/1_rel.webp","art/pitcher/1_set.webp","art/pitcher/2_cock.webp","art/pitcher/2_fol.webp","art/pitcher/2_lift.webp","art/pitcher/2_rel.webp","art/pitcher/2_set.webp","art/pitcher/3_cock.webp","art/pitcher/3_fol.webp","art/pitcher/3_lift.webp","art/pitcher/3_rel.webp","art/pitcher/3_set.webp","art/pitcher/4_cock.webp","art/pitcher/4_fol.webp","art/pitcher/4_lift.webp","art/pitcher/4_rel.webp","art/pitcher/4_set.webp","art/pitcher/5_cock.webp","art/pitcher/5_fol.webp","art/pitcher/5_lift.webp","art/pitcher/5_rel.webp","art/pitcher/5_set.webp","art/pitcher/6_cock.webp","art/pitcher/6_fol.webp","art/pitcher/6_lift.webp","art/pitcher/6_rel.webp","art/pitcher/6_set.webp","art/pitcher/7_cock.webp","art/pitcher/7_fol.webp","art/pitcher/7_lift.webp","art/pitcher/7_rel.webp","art/pitcher/7_set.webp","art/pitcher/8_cock.webp","art/pitcher/8_fol.webp","art/pitcher/8_lift.webp","art/pitcher/8_rel.webp","art/pitcher/8_set.webp","art/pitcher/skin_cock.webp","art/pitcher/skin_fol.webp","art/pitcher/skin_lift.webp","art/pitcher/skin_rel.webp","art/pitcher/skin_set.webp","models/License-Kenney.txt","models/kid.glb","models/male-a.json","models/male-b.json","models/male-d.json","models/male-f.json","models/Textures/colormap.png","sounds/bed.mp3","sounds/cheer.mp3","sounds/cheer_small.mp3","sounds/fly_foul.mp3","sounds/fly_hit.mp3","sounds/fly_hr.mp3","sounds/foul.mp3","sounds/hit.mp3","sounds/hit2.mp3","sounds/hit3.mp3","sounds/hr.mp3","sounds/mitt.mp3","sounds/swing.mp3","sounds/v_k.mp3","sounds/v_strike.mp3","sounds/voice.bin"];
// 다른 곳에서 받아 오는 부품: 3D 도구, 동작 인식
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/';
const LIB = ['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/utils/SkeletonUtils.js',
  MP + 'vision_bundle.mjs', MP + 'wasm/vision_wasm_internal.js', MP + 'wasm/vision_wasm_internal.wasm', 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'];
const LIBHOST = /^https:\/\/(cdnjs\.cloudflare\.com\/ajax\/libs\/three|cdn\.jsdelivr\.net\/npm\/(three@|@mediapipe)|storage\.googleapis\.com\/mediapipe-models)/;
const here = p => new URL(p, self.registration.scope).href;

async function save() {
  const box = await caches.open(BOX), out = await caches.open(OUT), jobs = [...FILES.map(p => [box, here(p), here(p) + '?v=' + V]), ...LIB.map(u => [out, u, u])], n = jobs.length; let ok = 0;
  const one = async ([c, key, url]) => {
    for (let i = 0; i < 3; i++) try {
      if (await c.match(key)) { ok++; return; }
      const r = await fetch(url, { mode: 'cors', credentials: 'omit', cache: c === box ? 'no-cache' : 'default' }); if (r.status !== 200) throw 0;
      await c.put(key, r); ok++; return;
    } catch (e) { await new Promise(s => setTimeout(s, 600 * (i + 1))); }
  };
  await Promise.all(Array.from({ length: 6 }, async () => { while (jobs.length) await one(jobs.shift()); }));
  await box.put(here('__saved'), new Response(JSON.stringify({ ok, n })));
  return ok === n;
}
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(save()); });
// 새 판을 다 받은 뒤에만 옛 판을 지움
async function clean() {
  const st = await (await caches.open(BOX)).match(here('__saved')), s = st ? await st.json() : null;
  if (s && s.ok === s.n) for (const k of await caches.keys()) if (k.startsWith('kidball-') && k !== BOX && k !== OUT) await caches.delete(k);
}
self.addEventListener('activate', e => e.waitUntil(clean().then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'save') e.waitUntil(save().then(clean)); });      // 덜 받은 파일이 있으면 다시 받기

self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || q.headers.has('range')) return;
  if (LIBHOST.test(q.url)) { e.respondWith(keep(OUT, q.url, q)); return; }
  if (!q.url.startsWith(self.registration.scope)) return;
  const path = u.origin + u.pathname;
  if (q.mode === 'navigate') {      // 첫 화면은 새 판이 있는지 먼저 보고, 인터넷이 없거나 느리면 저장해 둔 것
    if (path !== here('') && path !== here('index.html')) return;
    e.respondWith((async () => {
      const old = await (await caches.open(BOX)).match(here('index.html')), net = fetch(q).then(r => { if (r.status !== 200) throw 0; return r; });
      if (!old) return net;
      return Promise.race([net, new Promise(s => setTimeout(s, 4000, null))]).then(r => r || old, () => old);
    })()); return;
  }
  const v = u.searchParams.get('v'); if (v && v !== V) { e.respondWith(fetch(q).catch(async () => (await caches.match(path)) || Response.error())); return; }
  e.respondWith(keep(BOX, path, q));
});
async function keep(name, key, q) {
  const c = await caches.open(name), old = await c.match(key); if (old) return old;
  const r = await fetch(q); if (r.status === 200) c.put(key, r.clone()).catch(() => {});
  return r;
}
