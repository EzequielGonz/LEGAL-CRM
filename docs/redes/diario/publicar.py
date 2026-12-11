# Aloja en las 4 landings las piezas de un día y arma la lista para programar en Metricool.
# Uso: python3 docs/redes/diario/publicar.py 2026-12-11 [--sin-push]
# 1) copia salida/ a apps/web/public/redes/diario/<fecha>/ de cada landing
# 2) respaldo de main (rama respaldo/main-AAAAMMDD-HHMM), commit y push a main
# 3) espera a que cada URL responda 200
# 4) escribe docs/redes/diario/<fecha>/programar.json (una entrada por publicación, lista para createScheduledPost)
import json, os, re, shutil, subprocess, sys, time, datetime, urllib.request
import urllib.error


def desde_afuera(u):
    """True si la URL responde 200 desde un servidor externo (Firecrawl)."""
    try:
        body = json.dumps({'url': u, 'formats': ['markdown']}).encode()
        req = urllib.request.Request('https://api.firecrawl.dev/v2/scrape', data=body, method='POST',
                                     headers={'Content-Type': 'application/json', 'Authorization': 'Bearer x'})
        d = json.loads(urllib.request.urlopen(req, timeout=90).read())
        return d.get('success') and d.get('data', {}).get('metadata', {}).get('statusCode') == 200
    except Exception:
        return False

FECHA = sys.argv[1]
BASE = os.path.dirname(os.path.abspath(__file__))
DIA = os.path.join(BASE, FECHA)
SAL = os.path.join(DIA, 'salida')
PLAN = json.load(open(os.path.join(DIA, 'plan.json'), encoding='utf-8'))
M = {
    'vita':  {'repo': '/home/user/estudio-juridico-vita-final', 'dom': 'https://www.estudiojuridicovita.com', 'blog': '7549864'},
    'mkt':   {'repo': '/home/user/agencia-kocos-mkt', 'dom': 'https://www.kocosmkt.com', 'blog': '7242607'},
    'cob':   {'repo': '/home/user/coberturas-sociales-landing', 'dom': 'https://www.comparatuobrasocial.com', 'blog': '7549939'},
    'autos': {'repo': '/home/user/0km-kocos-agencia', 'dom': 'https://www.autoskocos.com', 'blog': '7552104'},
}
TZ = 'America/Argentina/Buenos_Aires'
PIE = ('Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n'
       'Claude-Session: https://claude.ai/code/session_01FuLgniE5x4udWfMLRXeszK')


def git(r, *a, ok=False):
    x = subprocess.run(['git', '-C', r, *a], capture_output=True, text=True)
    if x.returncode and not ok:
        raise SystemExit(f'git {" ".join(a)} en {r}: {x.stderr.strip()[:400]}')
    return x.stdout.strip()


def archivos(marca, p):
    """Archivos de cada pieza del plan, en el orden en que van a Metricool."""
    out = []
    for r in p.get('reels', []):
        out.append(('reel', r, [f"{r['id']}.mp4"], f"{r['id']}-portada.jpg"))
    c = p.get('carrusel')
    if c:
        out.append(('carrusel', c, [f"{c['id']}-{i}.png" for i in range(1, len(c['laminas']) + 1)], None))
    if p.get('post'):
        out.append(('post', p['post'], [f"{p['post']['id']}.png"], None))
    for h in p.get('historias', []):
        out.append(('historia', h, [f"{h['id']}.png"], None))
    return out


def texto(tipo, marca, pz):
    t = (pz.get('texto_publicacion') or '').strip()
    extra = []
    if 'ilustrativa' not in t.lower():
        extra.append('Situación ilustrativa.')
    if marca == 'vita' and 'no reemplaza' not in t.lower():
        extra.append('Información general: no reemplaza una consulta.')
    if tipo == 'reel' and 'voz generada' not in t.lower():
        extra.append('Voz generada con IA.')
    if extra:
        t += '\n\n' + ' '.join(extra)
    tags = ' '.join(pz.get('hashtags') or [])
    return (t + ('\n\n' + tags if tags else '')).strip()


def whatsapp(dom):
    """Enlace de WhatsApp que la landing ya publica (se lee en vivo; no se guarda en archivos)."""
    try:
        html = urllib.request.urlopen(dom + '/', timeout=20).read().decode('utf-8', 'ignore')
        m = re.search(r'https://wa\.me/\d+', html)
        return m.group(0) if m else None
    except Exception:
        return None


faltan, programar = [], []
for marca, p in PLAN['marcas'].items():
    cfg = M[marca]
    dest = os.path.join(cfg['repo'], 'apps/web/public/redes/diario', FECHA)
    os.makedirs(dest, exist_ok=True)
    url = f"{cfg['dom']}/redes/diario/{FECHA}/"
    wa = whatsapp(cfg['dom'])
    for tipo, pz, fs, portada in archivos(marca, p):
        todos = fs + ([portada] if portada else [])
        perdidos = [f for f in todos if not os.path.exists(os.path.join(SAL, f))]
        if perdidos:
            faltan.append((marca, pz['id'], perdidos))
            continue
        for f in todos:
            shutil.copy2(os.path.join(SAL, f), os.path.join(dest, f))
        fecha_hora = f"{FECHA}T{pz['hora']}:00"
        info = {'autoPublish': True, 'draft': False, 'media': [url + f for f in fs],
                'publicationDate': {'dateTime': fecha_hora, 'timezone': TZ},
                'providers': [{'network': 'instagram'}, {'network': 'facebook'}]}
        if tipo == 'reel':
            info.update(text=texto(tipo, marca, pz), videoThumbnailUrl=url + portada,
                        instagramData={'type': 'REEL', 'showReelOnFeed': True, 'isAiGenerated': True},
                        facebookData={'type': 'REEL'})
        elif tipo == 'historia':
            info.update(instagramData={'type': 'STORY'}, facebookData={'type': 'STORY'})
        else:
            info.update(text=texto(tipo, marca, pz), instagramData={'type': 'POST'}, facebookData={'type': 'POST'})
        if wa and tipo != 'historia' and pz.get('palabra'):
            info['firstCommentText'] = f"Escribinos {pz['palabra']} al WhatsApp y te respondemos al toque 👉 {wa}"
        programar.append({'marca': marca, 'id': pz['id'], 'tipo': tipo, 'blogId': cfg['blog'],
                          'date': fecha_hora + '-03:00', 'info': info})

if faltan:
    print('FALTAN archivos (esas piezas no se programan):', json.dumps(faltan, ensure_ascii=False))

if '--sin-push' not in sys.argv:
    sello = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3))).strftime('%Y%m%d-%H%M')
    for marca, cfg in M.items():
        r = cfg['repo']
        if not git(r, 'status', '--porcelain', 'apps/web/public/redes/diario'):
            continue
        git(r, 'fetch', '-q', 'origin', 'main')
        git(r, 'push', '-q', 'origin', f'origin/main:refs/heads/respaldo/main-{sello}', ok=True)
        actual = git(r, 'branch', '--show-current')
        git(r, 'checkout', '-q', '-B', 'diario-redes', 'origin/main')
        git(r, 'add', 'apps/web/public/redes/diario')
        git(r, 'commit', '-q', '-m', f'Redes: piezas del {FECHA} para Metricool\n\n'
            'Videos e imágenes que Metricool toma por URL pública para Instagram y Facebook.\n\n' + PIE)
        for i in range(4):
            x = subprocess.run(['git', '-C', r, 'push', '-q', 'origin', 'HEAD:main'], capture_output=True, text=True)
            if not x.returncode:
                break
            git(r, 'pull', '-q', '--rebase', 'origin', 'main', ok=True)
            time.sleep(2 ** (i + 1))
        else:
            raise SystemExit(f'push a main falló en {r}: {x.stderr[:300]}')
        if actual:
            git(r, 'checkout', '-q', actual, ok=True)
        print(f'{marca}: subido a main (respaldo/main-{sello})')

    # esperar a que Vercel publique: cada URL tiene que responder 200
    pend = {m for x in programar for m in x['info']['media'] + [x['info'].get('videoThumbnailUrl')] if m}
    for _ in range(60):
        for u in list(pend):
            try:
                req = urllib.request.Request(u, method='HEAD')
                if urllib.request.urlopen(req, timeout=15).status == 200:
                    pend.discard(u)
            except urllib.error.HTTPError as e:
                # 11/12: Vercel muestra su control de seguridad (403) a esta máquina;
                # en ese caso se comprueba desde afuera con Firecrawl (la clave la pone el proxy).
                if e.code == 403 and desde_afuera(u):
                    pend.discard(u)
            except Exception:
                pass
        if not pend:
            break
        time.sleep(20)
    if pend:
        print('Sin 200 todavía:', sorted(pend)[:5], f'(+{max(0, len(pend) - 5)})')

json.dump(programar, open(os.path.join(DIA, 'programar.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'OK: {len(programar)} publicaciones en {DIA}/programar.json')
