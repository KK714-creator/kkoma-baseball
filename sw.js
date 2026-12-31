// 암호를 풀어 이 기기에 저장해 둔 게임 파일(g/ 아래)을 게임에 내주는 일꾼. 인터넷이 없어도 열리게 첫 화면도 저장함
const ROOT = self.registration.scope, G = ROOT + 'g/', SHELL = 'vault-shell';
const LIBHOST = /^https:\/\/(cdnjs\.cloudflare\.com\/ajax\/libs\/three|cdn\.jsdelivr\.net\/npm\/(three@|@mediapipe)|storage\.googleapis\.com\/mediapipe-models)/;
let now = null;
const box = async () => { if (!now) { const r = await (await caches.open('vault-now')).match(ROOT + 'now'); now = r ? await r.text() : ''; } return now ? caches.open(now) : null; };
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (/^kidball-\d/.test(k)) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', e => { if (e.data === 'now') now = null; else if (e.data === 'claim') e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url), path = u.origin + u.pathname; if (q.method !== 'GET') return;
  if (path.startsWith(G)) { e.respondWith(give(path, q)); return; }
  if (LIBHOST.test(q.url) && !q.headers.has('range')) { e.respondWith(lib(q)); return; }
  if (q.mode === 'navigate' && (path === ROOT || path === ROOT + 'index.html')) e.respondWith(first(q));
});
async function give(path, q) {
  const b = await box(), r = b && await b.match(path); if (!r) return new Response('', { status: 404 });
  const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.get('range') || ''); if (!m) return r;      // 소리·영상 태그는 조각으로 달라고 함
  const d = await r.arrayBuffer(), n = d.byteLength, s = m[1] ? +m[1] : Math.max(0, n - +m[2]), t = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1; if (s >= n) return new Response('', { status: 416, headers: { 'Content-Range': 'bytes */' + n } });
  return new Response(d.slice(s, t + 1), { status: 206, headers: { 'Content-Type': r.headers.get('Content-Type'), 'Content-Range': `bytes ${s}-${t}/${n}`, 'Content-Length': String(t - s + 1), 'Accept-Ranges': 'bytes' } });
}
async function lib(q) { const c = await caches.open('kidball-lib'), o = await c.match(q.url); if (o) return o; const r = await fetch(q); if (r.status === 200) c.put(q.url, r.clone()).catch(() => { }); return r; }
async function first(q) {
  const c = await caches.open(SHELL), o = await c.match(ROOT), net = fetch(q, { cache: 'no-cache' }).then(r => { if (r.status !== 200) throw 0; c.put(ROOT, r.clone()).catch(() => { }); return r; });
  if (!o) return net; return Promise.race([net, new Promise(s => setTimeout(s, 4000, null))]).then(r => r || o, () => o);
}
