#!/usr/bin/env python3
"""게임 파일을 암호로 잠그기/풀기. 비밀번호는 저장소에 적지 않고 VAULT_PW 환경 변수로 받음.
잠그기: vault.py pack <원본폴더> <올릴폴더> <판이름>    풀기: vault.py unpack <올릴폴더> <풀어둘폴더>"""
import base64, json, os, re, struct, sys, mimetypes, hashlib, shutil
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
B = lambda b: base64.b64encode(b).decode(); U = base64.b64decode
SALT = 'a2tvbWEtdmF1bHQtMjAyNg=='; ITER = 1000000; CHUNK = 8 << 20
T = {'js': 'text/javascript', 'css': 'text/css', 'html': 'text/html; charset=utf-8', 'json': 'application/json', 'webmanifest': 'application/manifest+json', 'webp': 'image/webp', 'png': 'image/png', 'jpg': 'image/jpeg', 'mp3': 'audio/mpeg', 'wasm': 'application/wasm', 'woff2': 'font/woff2', 'glb': 'model/gltf-binary'}
def key(): return hashlib.pbkdf2_hmac('sha256', os.environ['VAULT_PW'].encode(), U(SALT), ITER, 32)
def pack(src, out, ver, skip=()):
    here = os.path.dirname(os.path.abspath(__file__)); conf = json.load(open(os.path.join(out, 'look.json'), encoding='utf-8')); a = AESGCM(key()); files = []
    for d, _, fs in os.walk(src):
        for f in fs:
            p = os.path.relpath(os.path.join(d, f), src).replace(os.sep, '/')
            if p.startswith('.') or p in skip: continue
            files.append(p)
    groups = [[]]; n = 0
    for p in sorted(files):
        s = os.path.getsize(os.path.join(src, p))
        if n and n + s > CHUNK: groups.append([]); n = 0
        groups[-1].append(p); n += s
    shutil.rmtree(os.path.join(out, 'pack'), ignore_errors=True); os.makedirs(os.path.join(out, 'pack')); parts = []
    for i, g in enumerate(groups):
        data = [open(os.path.join(src, p), 'rb').read() for p in g]; h = json.dumps([[p, len(x), T.get(p.split('.')[-1], 'application/octet-stream')] for p, x in zip(g, data)]).encode()
        iv = os.urandom(12); c = iv + a.encrypt(iv, struct.pack('>I', len(h)) + h + b''.join(data), f'{ver}:{i}'.encode()); parts.append(len(c)); open(os.path.join(out, 'pack', f'{i}.bin'), 'wb').write(c)
    iv = os.urandom(12); C = dict(ver=ver, len=len(os.environ['VAULT_PW']), salt=SALT, iter=ITER, check=[B(iv), B(a.encrypt(iv, b'ok', b'check'))], parts=parts)
    t = open(os.path.join(here, 'loader.html'), encoding='utf-8').read()
    for k, v in conf.items(): t = t.replace('@@' + k + '@@', v)
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(t.replace('@@CONF@@', json.dumps(C))); shutil.copy(os.path.join(here, 'sw.js'), os.path.join(out, 'sw.js'))
    json.dump({'name': conf['TITLE'], 'short_name': conf['SHORT'], 'lang': 'ko', 'start_url': './', 'scope': './', 'display': 'standalone', 'background_color': conf['COLOR'], 'theme_color': conf['COLOR'], 'icons': [{'src': f'icon{n}.png', 'sizes': f'{n}x{n}', 'type': 'image/png'} for n in (192, 512)]}, open(os.path.join(out, 'app.webmanifest'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(ver, len(files), '개', sum(parts) >> 20, 'MB', len(parts), '묶음')
def unpack(out, dst):
    C = json.loads(re.search(r'const C = (\{.*?\}), \$', open(os.path.join(out, 'index.html'), encoding='utf-8').read()).group(1)); a = AESGCM(key()); a.decrypt(U(C['check'][0]), U(C['check'][1]), b'check'); m = 0
    for i in range(len(C['parts'])):
        c = open(os.path.join(out, 'pack', f'{i}.bin'), 'rb').read(); d = a.decrypt(c[:12], c[12:], f"{C['ver']}:{i}".encode()); n = struct.unpack('>I', d[:4])[0]; at = 4 + n
        for p, l, _ in json.loads(d[4:at].decode()):
            q = os.path.join(dst, p); os.makedirs(os.path.dirname(q) or '.', exist_ok=True); open(q, 'wb').write(d[at:at + l]); at += l; m += 1
    print(C['ver'], m, '개 풀었음')
if __name__ == '__main__': {'pack': pack, 'unpack': unpack}[sys.argv[1]](*sys.argv[2:])
