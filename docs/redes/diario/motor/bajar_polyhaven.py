# Baja modelos glTF 1k y HDRI 1k de Poly Haven (CC0), achica texturas a 512 px JPEG y reescribe el .gltf.
import json, sys, os, ssl, urllib.request, subprocess, shutil
ctx = ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt')
UA = {'User-Agent': 'motor-reels/1.0'}
def get(url): return urllib.request.urlopen(urllib.request.Request(url, headers=UA), context=ctx, timeout=120).read()
dest = sys.argv[1]; modelos = sys.argv[2].split(','); hdris = sys.argv[3].split(',')
os.makedirs(dest, exist_ok=True); reg = []
for a in modelos:
    d = json.loads(get('https://api.polyhaven.com/files/' + a)); g = d['gltf']['1k']['gltf']
    od = os.path.join(dest, 'modelos', a); os.makedirs(od, exist_ok=True)
    gj = json.loads(get(g['url']))
    for rel, inf in g['include'].items():
        p = os.path.join(od, rel); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(get(inf['url']))
    # texturas: a 512 px JPEG
    for im in gj.get('images', []):
        rel = im['uri']; src = os.path.join(od, rel); base = os.path.splitext(rel)[0] + '.jpg'; dst = os.path.join(od, base)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', "scale='min(512,iw)':-2", '-q:v', '4', dst], check=True)
        if src != dst: os.remove(src)
        im['uri'] = base; im['mimeType'] = 'image/jpeg'
    json.dump(gj, open(os.path.join(od, a + '.gltf'), 'w'))
    reg.append(('modelo', a, 'https://polyhaven.com/a/' + a))
for h in hdris:
    if not h: continue
    d = json.loads(get('https://api.polyhaven.com/files/' + h)); u = d['hdri']['1k']['hdr']['url']
    os.makedirs(os.path.join(dest, 'hdri'), exist_ok=True); open(os.path.join(dest, 'hdri', h + '_1k.hdr'), 'wb').write(get(u))
    reg.append(('hdri', h, 'https://polyhaven.com/a/' + h))
json.dump(reg, open(os.path.join(dest, 'registro.json'), 'w'), indent=1)
print('OK', len(reg))
