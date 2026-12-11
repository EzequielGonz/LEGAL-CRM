#!/usr/bin/env python3
"""Motor de reels v2. Un comando por reel:

    python3 docs/redes/diario/motor/reel.py <plan.json> <id> [--gancho N] [--variantes] [--sin-revision]

Lee la entrada reels[] con ese id y deja en <carpeta del plan>/salida/ el <id>.mp4 (1080x1920, 30 fps,
H.264 + AAC, 4 a 8 MB) y <id>-portada.jpg. Con «ganchos» en el reel, --gancho N elige cuál va primero
(0 = la escena 1 del plan) y --variantes renderiza todos como <id>-gN.mp4. Cada render queda anotado en
salida/ganchos.json. Al final corre la revisión automática (salida/revision/<id>-*).
"""
import argparse, asyncio, hashlib, json, os, re, shutil, ssl, subprocess, sys, time
from pathlib import Path
import numpy as np

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import sonido as SND  # noqa: E402

SR = SND.SR
FPS = 30
CACHE = Path(os.environ.get('MOTOR_REELS_CACHE', Path.home() / '.cache' / 'motor-reels'))
VOCES = {'es-AR-TomasNeural', 'es-AR-ElenaNeural'}


def log(*a):
    print('[reel]', *a, flush=True)


def run(args, **kw):
    return subprocess.run(args, check=True, **kw)


# ---------------------------------------------------------------- plan
def buscar_reel(plan, rid):
    for marca, d in plan.get('marcas', {}).items():
        for r in d.get('reels', []) or []:
            if r.get('id') == rid:
                return marca, r
    raise SystemExit(f'No encontré el reel «{rid}» en el plan.')


def velocidad(v):
    """El plan manda la velocidad, dentro de +15 % y +20 % (la revisión de 5 mentes pide 1,15 a 1,2x)."""
    m = re.match(r'([+-]?\d+)', str(v or '+18'))
    n = int(m.group(1)) if m else 18
    return f'+{max(15, min(20, n))}%'


def tipo_gancho(reel, idx):
    """0 = el gancho del guion (campo tipo_gancho); 1..N = ganchos[N-1] (ganchos_tipo va alineado con ganchos)."""
    if not idx:
        return reel.get('tipo_gancho')
    tt = reel.get('ganchos_tipo') or []
    return tt[(idx - 1) % len(tt)] if tt else None


def aplicar_gancho(reel, idx):
    """Devuelve (escenas, texto_del_gancho). ganchos[i] puede ser una escena completa o solo la frase."""
    esc = [dict(e) for e in reel['escenas']]
    gs = reel.get('ganchos') or []
    if idx and gs:
        g = gs[(idx - 1) % len(gs)]
        if isinstance(g, str):
            esc[0]['dice'] = g
        else:
            esc[0] = {**esc[0], **g}
    return esc, esc[0].get('dice', '')


def asegurar_cierre(esc, palabra):
    linea = f'Escribinos {palabra} al WhatsApp.'
    if esc and esc[-1].get('plano') == 'cierre':
        d = esc[-1].get('dice', '')
        if palabra.lower() not in d.lower():
            esc[-1]['dice'] = (d.rstrip('. ') + '. ' if d else '') + linea
    else:
        esc.append({'dice': linea, 'plano': 'cierre', 'emocion': 'aliviado'})
    # la placa dice solo «Escribinos PALABRA al WhatsApp» (≤ 2 s); el resto de la frase de cierre
    # va antes, en una escena con el personaje, para no perder retención en la placa
    c = esc[-1]
    frases = re.findall(r'[^.!?…]+[.!?…]*', c.get('dice', ''))
    wa = [f.strip() for f in frases if 'whatsapp' in f.lower()]
    resto = ' '.join(f.strip() for f in frases if f.strip() and 'whatsapp' not in f.lower())
    if wa and resto:
        esc.insert(len(esc) - 1, {'dice': resto, 'plano': 'personaje', 'emocion': c.get('emocion_frase') or ('neutro' if c.get('emocion') in (None, 'neutro') else c.get('emocion')),
                                  'muestra': c.get('muestra', ''), 'enfasis': [w for w in c.get('enfasis', []) if w.lower() in resto.lower()]})
        c['dice'] = wa[0]
    return esc


LUGARES = [
    ('clinica', r'cl[ií]nica|guardia|hospital|sanatorio|consultorio|farmacia'),
    ('taller', r'concesionaria|taller|agencia de autos|garage|cochera|playa de autos'),
    ('local', r'local|negocio|inmobiliaria|peluquer|gimnasio|aberturas|comercio|mostrador|kiosco'),
    ('oficina', r'oficina|escritorio|estudio|trabajo|empresa|recursos humanos'),
    ('casa', r'casa|cocina|living|heladera|departamento|depto|comedor|dormitorio|mesa'),
    ('calle', r'calle|vereda|esquina|parada|colectivo|moto|ruta|avenida|plaza|estaci[oó]n|choque|tr[aá]nsito|auto'),
]


def lugar_de(reel):
    for txt in (reel.get('lugar', ''), ' '.join(e.get('muestra', '') for e in reel['escenas'][:3] if e.get('plano') in ('personaje', 'calle'))):
        for k, rx in LUGARES:
            if re.search(rx, txt.lower()):
                return k
    return 'casa'


def momento_de(reel):
    txt = (reel.get('lugar', '') + ' ' + ' '.join(e.get('muestra', '') for e in reel['escenas'])).lower()
    if re.search(r'noche|3 a\.?m|madrugada|de noche|nocturn', txt):
        return 'noche'
    if re.search(r'mañana|mediod[ií]a|sol', txt):
        return 'dia'
    return 'tarde'


# ---------------------------------------------------------------- voz
def parche_proxy():
    import edge_tts.network as n, edge_tts.communicate as c
    ca = '/root/.ccr/ca-bundle.crt'
    if os.path.exists(ca):
        ctx = ssl.create_default_context(cafile=ca)
        n.SSL_CTX = ctx
        c.SSL_CTX = ctx


async def _tts(texto, voz, rate, mp3):
    import edge_tts
    com = edge_tts.Communicate(texto, voz, rate=rate, boundary='WordBoundary', proxy=os.environ.get('HTTPS_PROXY'))
    pal = []
    with open(mp3, 'wb') as f:
        async for ch in com.stream():
            if ch['type'] == 'audio':
                f.write(ch['data'])
            elif ch['type'] == 'WordBoundary':
                pal.append([ch['offset'] / 1e7, (ch['offset'] + ch['duration']) / 1e7, ch['text']])
    return pal


async def tts(texto, voz, rate):
    """Voz + tiempos por palabra, con caché en disco. Reintenta si la red falla."""
    key = hashlib.sha1(f'{texto}|{voz}|{rate}'.encode()).hexdigest()[:16]
    d = CACHE / 'tts'; d.mkdir(parents=True, exist_ok=True)
    mp3, js = d / f'{key}.mp3', d / f'{key}.json'
    if mp3.exists() and js.exists():
        return mp3, json.loads(js.read_text())
    for i in range(4):
        try:
            pal = await _tts(texto, voz, rate, mp3)
            if pal and mp3.stat().st_size > 1000:
                js.write_text(json.dumps(pal, ensure_ascii=False))
                return mp3, pal
        except Exception as e:  # red o servicio
            log('reintento voz', i + 1, type(e).__name__)
        await asyncio.sleep(1.5 * (i + 1))
    raise SystemExit('edge-tts no respondió (revisá la red o el proxy).')


def decodificar(mp3):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(mp3), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype='<f4').copy()


def norm(s):
    return re.sub(r'[^a-záéíóúñü0-9]', '', s.lower())


def alinear(texto, pal):
    """Une los tiempos de edge-tts con las palabras del guion (con mayúsculas y signos)."""
    toks = texto.split()
    out, j = [], 0
    for t0, t1, w in pal:
        nw = norm(w)
        if j < len(toks) and (norm(toks[j]) == nw or not nw):
            out.append([t0, t1, toks[j]]); j += 1
            continue
        # edge-tts a veces junta o separa (números, siglas): buscar adelante
        hallado = False
        for k in range(j, min(j + 3, len(toks))):
            if norm(toks[k]).startswith(nw) or nw.startswith(norm(toks[k])):
                if k > j and out:  # palabras salteadas: se pegan a la anterior
                    out[-1][2] += ' ' + ' '.join(toks[j:k])
                out.append([t0, t1, toks[k]]); j = k + 1; hallado = True
                break
        if not hallado:
            if out and norm(out[-1][2]).endswith(nw):
                out[-1][1] = t1
            else:
                out.append([t0, t1, w])
    if j < len(toks) and out:
        out[-1][2] += ' ' + ' '.join(toks[j:])
    return out


def compactar(x, pal):
    """Recorta silencios: entre palabras deja la pausa natural si es corta y la acorta si es larga.
    Entre frases (punto, signo de pregunta o exclamación) asegura una pausa mínima de 0,28 s, y si hace falta
    la agrega en silencio: sin ella la palabra siguiente se pega a la anterior («nada. Error» sonaba «nada, Terror»).
    Cada palabra arranca 20 ms antes y tiene fundidos de 8 ms para no cortar consonantes ni dejar clics.
    Devuelve el audio nuevo y las palabras con los tiempos reales del audio nuevo."""
    seg, nuevas, t = [], [], 0.0
    fade = int(.008 * SR)
    for i, (a, b, w) in enumerate(pal):
        a0 = max(0, a - (.03 if i == 0 else .02)); pausa = 0.0
        if i + 1 < len(pal):
            gap = max(0.0, pal[i + 1][0] - .02 - b)
            if re.search(r'[.?!…]["»]?$', w):      # fin de frase: pausa mínima garantizada
                keep = min(gap, .34); pausa = max(0.0, .28 - keep)
            elif re.search(r'[,:;»]$', w):        # coma: respiro corto
                keep = min(gap, .2); pausa = max(0.0, .1 - keep)
            else:
                keep = gap if gap < .1 else min(gap, .1 + (gap - .1) * .25, .17)
            b0 = b + keep
        else:
            b0 = b + .08
        s = x[int(a0 * SR):int(b0 * SR)].copy()
        if len(s) > 2 * fade:
            s[:fade] *= np.linspace(0, 1, fade); s[-fade:] *= np.linspace(1, 0, fade)
        if pausa > 0:
            s = np.concatenate([s, np.zeros(int(pausa * SR))])
        nuevas.append([round(t + (a - a0), 3), round(t + (b - a0), 3), w])
        seg.append(s); t += len(s) / SR
    return (np.concatenate(seg) if seg else np.zeros(1)), nuevas


# ---------------------------------------------------------------- boca por sílabas (visemas)
# Cada vocal es una forma de boca; m, b y p cierran los labios; f y v muerden apenas. Las demás consonantes
# se mezclan con la vocal que sigue (coarticulación). [abertura, ancho, redondez]
VIS = {'a': (.95, 1.0, 0), 'e': (.55, 1.16, 0), 'i': (.3, 1.28, 0), 'o': (.72, .72, .9), 'u': (.42, .52, 1),
       'm': (0, .94, 0), 'f': (.1, 1.05, 0), 'c': (.2, 1.0, 0), '-': (0, 1.0, 0)}
VOCAL = {'a': 'a', 'á': 'a', 'e': 'e', 'é': 'e', 'i': 'i', 'í': 'i', 'o': 'o', 'ó': 'o', 'u': 'u', 'ú': 'u', 'ü': 'u'}
NUM_TXT = {'0': 'cero', '1': 'uno', '2': 'dos', '3': 'tres', '4': 'cuatro', '5': 'cinco', '6': 'seis', '7': 'siete', '8': 'ocho', '9': 'nueve'}


def unidades(palabra):
    """Secuencia de visemas de una palabra, con su peso relativo en el tiempo."""
    w = palabra.lower()
    w = ''.join(NUM_TXT.get(c, c) for c in w)
    w = re.sub(r'[^a-záéíóúüñ]', '', w).replace('qu', 'k').replace('gu', 'g')
    out = []
    for j, c in enumerate(w):
        if c in VOCAL:
            v = VOCAL[c]
            prev = w[j - 1] if j else ''
            if c in 'iu' and prev in VOCAL and VOCAL[prev] in 'aeo' and (j + 1 >= len(w) or w[j + 1] not in VOCAL):
                out.append((v, .45))            # diptongo: la i/u final es corta
            elif prev in VOCAL and VOCAL[prev] == v:
                continue
            else:
                out.append((v, 1.0))
        elif c in 'mbp':
            out.append(('m', .5))
        elif c in 'fv':
            out.append(('f', .35))
        elif c == 'y' and (j + 1 >= len(w)):
            out.append(('i', .6))
        elif out and out[-1][0] not in 'cmf' and j + 1 < len(w):
            out.append(('c', .25))              # consonante entre vocales: la boca se entrecierra (marca la sílaba)
    return out or [('a', 1.0)]


def visemas(tl):
    """Por cuadro: [abertura, ancho, redondez], repartiendo las vocales dentro de cada palabra según los
    tiempos de WordBoundary de edge-tts. La abertura se modula con el volumen real (tl['boca'])."""
    nf, fps = tl['nframes'], tl['fps']
    obj = [VIS['-']] * nf
    for e in tl['escenas']:
        for a, b, w in e['palabras']:
            us = unidades(w); tot = sum(p for _, p in us); t = a
            for v, p in us:
                d = (b - a) * p / tot
                for f in range(int(t * fps), min(nf, int(np.ceil((t + d) * fps)))):
                    obj[f] = VIS[v]
                t += d
    out, cur = [], np.array(VIS['-'], float)
    for f in range(nf):
        tgt = np.array(obj[f], float); amp = tl['boca'][f] if f < len(tl['boca']) else 0
        if tgt[0] > 0:
            tgt[0] = min(1.05, tgt[0] * (.45 + .75 * amp))
        cur = cur + (tgt - cur) * (.75 if tgt[0] > cur[0] else .6)   # abre rápido y cierra un poco más lento
        out.append([round(float(v), 3) for v in cur])
    return out


# ---------------------------------------------------------------- línea de tiempo
def tomas(t0, t1, pal, plano):
    """Cortes de cámara cada ~1,5 s, en el arranque de una palabra."""
    d = t1 - t0
    if plano in ('cierre',):
        return [[t0, t1, 0]]
    n = max(1, round(d / 1.5))
    if n == 1:
        return [[t0, t1, 0]]
    cortes = []
    for k in range(1, n):
        ideal = t0 + d * k / n
        cand = [p[0] for p in pal if t0 + .7 < p[0] < t1 - .7]
        c = min(cand, key=lambda v: abs(v - ideal)) if cand else ideal
        if not cortes or c - cortes[-1] > .8:
            cortes.append(c)
    b = [t0] + cortes + [t1]
    return [[b[i], b[i + 1], i] for i in range(len(b) - 1)]


def construir(reel, marca, esc, voces_audio):
    escenas, cursor = [], 0.0
    voz_total = []
    for k, (e, (x, pal)) in enumerate(zip(esc, voces_audio)):
        ini = cursor + (.04 if k == 0 else .1)
        dur_voz = len(x) / SR
        cola = .25 if e.get('plano') == 'cierre' else .38   # un golpe entre escenas para el corte y el efecto
        t1 = max(ini + dur_voz + cola, cursor + 1.3)
        palabras = [[round(ini + a, 3), round(ini + b, 3), w] for a, b, w in pal]
        escenas.append({**e, 't0': round(cursor, 3), 't1': round(t1, 3), 'voz0': round(ini, 3), 'palabras': palabras,
                        'tomas': tomas(cursor, t1, palabras, e.get('plano', 'personaje'))})
        voz_total.append((ini, x))
        cursor = t1
    return escenas, cursor, voz_total


# ---------------------------------------------------------------- eventos que comparten imagen y sonido
_CITA = re.compile(r'«([^»]+)»|"([^"]+)"')
def _sint(s):
    import unicodedata
    return ''.join(c for c in unicodedata.normalize('NFD', str(s or '')) if unicodedata.category(c) != 'Mn').lower()
def _lineas_doc(e):
    """Igual que lineasDoc() del motor: los renglones citados o, si no, los de después de los dos puntos."""
    q = [a or b for a, b in _CITA.findall(e.get('muestra', ''))]
    if q:
        return q[:5]
    m = str(e.get('muestra', '')); tras = m[m.rfind(':') + 1:] if ':' in m else ''
    L = [x.strip() for x in re.split(r',|;|·|\by\b', tras) if x.strip()] if tras else []
    if len(L) < 2 or any(len(x.split()) > 4 for x in L):
        L = []
    return L[:5]
def fin_placa(e):
    """Fin de la placa de cierre (igual que finPlaca() del motor): 2 s como máximo."""
    fw = next((b + .3 for a, b, w in e['palabras'] if 'whatsapp' in w.lower()), e['t0'] + 1.6)
    return min(e['t0'] + 2.0, max(e['t0'] + 1.25, fw), e['t1'])
def eventos_compartidos(escenas):
    """Tiempos que usan el motor (imagen) y la mezcla (sonido): renglones del ticket, corte del contraste, inserto."""
    ticket = 1
    for i, e in enumerate(escenas):
        ob = (e.get('objeto') or '').lower(); plano = e.get('plano', 'personaje'); pal = e['palabras']
        dur = max(.6, (pal[-1][1] if pal else e['t1']) - e['t0'])
        previo = ticket
        if re.search(r'ticket|presupuesto', ob) and plano != 'personaje':
            d = re.sub(r'[.!?¿¡]', '', e.get('dice', '')).strip()
            if d and len(d.split()) <= 4:
                ticket += len([x for x in re.split(r',|\by\b', d) if x.strip()])
        if 'ticket' in ob and plano in ('objeto', 'impacto', 'documento'):
            L = _lineas_doc(e); gancho = i == 0 or any(re.search(r'llave en mano|total', x, re.I) for x in L)
            n, desde = ((len(L) if len(L) >= 3 else 5), 0) if gancho else (ticket, min(ticket, previo))
            if n > desde:
                paso = min(.42, max(.22, dur * .72 / max(1, n - desde)))
                e['renglones_t'] = [round(e['t0'] + (-.3 if desde == 0 and k == 0 else .15 + k * paso), 3) for k in range(n - desde)]
                e['ticket_total'] = gancho
        if plano == 'contraste' and not (e.get('objeto') and not re.search(r'partid|tachad|\bvs\b|·|mitad|del otro lado', _sint(e.get('muestra')))):
            im = next((k for k in range(1, len(pal)) if re.search(r'[.:;]$', pal[k - 1][2])), -1)
            if im < 1:
                im = len(pal) // 2
            e['corte_t'] = round(pal[im][0] - .1, 3) if pal else round((e['t0'] + e['t1']) / 2, 3)
        if plano == 'personaje' and re.search(r'celular|notific|telefono', ob) and _CITA.search(e.get('muestra', '')) \
                and re.search(r'notific|aviso|mensaje|mira el celular', _sint(e.get('muestra'))) and (i == 0 or len(e['tomas']) > 1):
            e['inserto_t'] = e['t0']
        if plano == 'cierre':
            e['fin_placa'] = round(fin_placa(e), 3)


# ---------------------------------------------------------------- audio
def mezclar(tl, voz_total, marca, out_wav):
    T = tl['dur']; N = int(T * SR) + 1
    V = np.zeros(N); S = np.zeros(N)
    for ini, x in voz_total:
        SND.add(V, ini, x)
    sfx = []
    for i, e in enumerate(tl['escenas']):
        p = e.get('plano'); t0 = e['t0']
        if i > 0:
            sfx.append((t0 - .2, 'whoosh', .55))
        if p == 'impacto':
            sfx += [(t0 - .9, lambda: SND.S_riser(.9), .3), (t0, 'hit', .75)]
        elif p == 'documento':
            sfx += [(t0 + .05, 'paper', .9)]
            if e.get('sello'):
                sfx.append((e['sello'], 'stamp', .9))
        elif p == 'chat':
            sfx += [(t0 + .1, 'popin', .6), (t0 + .25, 'typing', .45)]
            for b in e.get('burbujas_t', []):
                sfx.append((b, 'popin', .55))
        elif p == 'cierre':
            sfx += [(t0 + .05, 'hit', .45), (t0 + .3, 'ding', .4)]
            if e.get('fin_placa') and e['t1'] - e['fin_placa'] >= .5:
                sfx += [(e['fin_placa'] - .12, 'whoosh', .35), (e['fin_placa'] + .25, 'popin', .35)]
        elif p == 'contraste':
            tc = e.get('corte_t', e['t0'] + (e['t1'] - e['t0']) * .5)
            sfx += [(t0 + .05, 'glitch', .5), (tc, 'click', .6), (tc, 'popout', .45)]
        elif p == 'objeto':
            sfx += [(t0 + .05, 'thud', .5)]
        for k, rt in enumerate(e.get('renglones_t', [])):  # cada renglón del ticket: la impresora y un tic
            if rt >= 0:
                sfx += [(rt, lambda: SND.S_printer()[:int(.22 * SR)], .7), (rt + .18, 'tick', .35)]
        if e.get('renglones_t') and e.get('ticket_total'):
            sfx += [(e['renglones_t'][-1] + .22, 'thud', .7), (e['renglones_t'][-1] + .24, 'popout', .35)]
        if e.get('inserto_t') is not None:  # el celular vibra y suena en el inserto del gancho
            sfx += [(e['inserto_t'] + .02, lambda: SND.S_vibra(.45), .9), (e['inserto_t'] + .18, 'ding', .3)]
        for tm in e['tomas'][1:]:
            sfx.append((tm[0] - .03, 'click', .35))
        for a, b, w in e['palabras']:
            if norm(w) in {norm(x) for x in e.get('enfasis', [])}:
                sfx.append((a, 'popin', .3))
    if tl['escenas'][0].get('plano') in ('personaje', 'objeto', 'calle', 'documento'):
        sfx.append((0.0, 'hit', .55))  # golpe en el cuadro 1
    for t, k, g in sfx:
        SND.add(S, t, (k() if callable(k) else SND.SFX[k]()), g)
    # música en capas (estéreo): se corta antes de cada impacto y resuelve en la tónica en el cierre
    quiebres = [(max(0, e['t0'] - .5), e['t0']) for e in tl['escenas'] if e.get('plano') == 'impacto' and e['t0'] > .6]
    cierre = next((e['t0'] for e in tl['escenas'] if e.get('plano') == 'cierre'), None)
    try:
        M = SND.musica_loop2(tl['marca'], T, quiebres, cierre)
        M = np.pad(M, ((0, max(0, N - len(M))), (0, 0)))[:N]
        gm = .32
    except Exception as ex:  # si la música nueva falla, vuelve la de antes (el motor nunca queda roto)
        log(tl['id'], f'música v2 falló ({ex}); uso la v1')
        M = SND.musica_loop(tl['marca'], T); M = np.pad(M, (0, max(0, N - len(M))))[:N]; M = np.stack([M, M], 1); gm = .34
    # ducking de la música con la envolvente de la voz (la voz manda)
    env = np.convolve(np.abs(V), np.ones(int(.08 * SR)) / int(.08 * SR), 'same')
    duck = 1 - .72 * np.clip(env / .05, 0, 1)
    voz = V * 1.0 + S * .5
    mix = voz[:, None] + M * gm * duck[:, None]
    mix[-int(.04 * SR):] *= np.linspace(1, .6, int(.04 * SR))[:, None]
    if os.environ.get('MOTOR_STEMS'):  # para medir: voz+efectos y música por separado, con la misma ganancia
        SND.guardar(voz * .7, str(out_wav.with_suffix('.voz.wav'))); SND.guardar(M * gm * duck[:, None] * .7, str(out_wav.with_suffix('.mus.wav')))
    tmp = out_wav.with_suffix('.pre.wav')
    SND.guardar(mix * .7, str(tmp))
    # loudnorm en dos pasadas a −14 LUFS, pico real −1,5 dB
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(tmp), '-af', 'loudnorm=I=-14:TP=-1.5:LRA=9:print_format=json',
                        '-f', 'null', '-'], capture_output=True, text=True)
    m = json.loads(r.stderr[r.stderr.rfind('{'):r.stderr.rfind('}') + 1])
    af = (f"loudnorm=I=-14:TP=-1.5:LRA=9:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
          f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    run(['ffmpeg', '-v', 'error', '-y', '-i', str(tmp), '-af', af, '-ar', '48000', str(out_wav)])
    tmp.unlink()
    # envolvente por cuadro para la boca (lip sync)
    hop = SR // FPS
    nf = tl['nframes']
    boca = []
    for i in range(nf):
        s = V[i * hop:(i + 1) * hop]
        boca.append(float(np.sqrt(np.mean(s * s))) if len(s) else 0.0)
    mx = max(max(boca), 1e-6)
    return [round(min(1, (b / mx) ** .7 * 1.15), 3) for b in boca]


# ---------------------------------------------------------------- video
def codificar(frames_mkv, wav, mp4, dur):
    """x264 en dos pasadas con el bitrate calculado para caer entre 4 y 8 MB."""
    total_bits = min(7.2e6, max(4.6e6, 0.2e6 * dur)) * 8
    vb = int(min(2.6e6, total_bits / dur - 128e3))
    tmpd = mp4.parent / f'.{mp4.stem}-2pass'
    tmpd.mkdir(exist_ok=True)
    base = ['ffmpeg', '-v', 'error', '-y', '-i', str(frames_mkv)]
    comun = ['-c:v', 'libx264', '-preset', 'medium', '-b:v', str(vb), '-maxrate', str(int(vb * 1.8)), '-bufsize', str(int(vb * 2.5)),
             '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.1', '-r', str(FPS), '-g', str(FPS * 2), '-passlogfile', str(tmpd / 'x')]
    run(base + comun + ['-pass', '1', '-an', '-f', 'null', '-'])
    run(base + ['-i', str(wav)] + comun + ['-pass', '2', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
                                           '-movflags', '+faststart', '-shortest', str(mp4)])
    shutil.rmtree(tmpd, ignore_errors=True)


def un_reel(plan_path, rid, gancho=0, sufijo='', revisar=True):
    t_ini = time.time()
    plan_path = Path(plan_path).resolve()
    plan = json.loads(plan_path.read_text())
    marca, reel = buscar_reel(plan, rid)
    salida = plan_path.parent / 'salida'; salida.mkdir(exist_ok=True)
    trabajo = CACHE / 'trabajo' / f'{rid}{sufijo}'; trabajo.mkdir(parents=True, exist_ok=True)
    voz = reel.get('voz') if reel.get('voz') in VOCES else 'es-AR-TomasNeural'
    rate = velocidad(reel.get('velocidad'))
    palabra = (reel.get('palabra') or 'INFO').upper()
    esc, texto_gancho = aplicar_gancho(reel, gancho)
    esc = asegurar_cierre(esc, palabra)

    # 1) voz de cada escena en paralelo, con silencios recortados
    parche_proxy()

    async def todas():
        return await asyncio.gather(*[tts(e.get('dice', '').strip() or '…', voz, rate) for e in esc])
    res = asyncio.run(todas())
    voces = []
    for e, (mp3, pal) in zip(esc, res):
        x = decodificar(mp3)
        pal = alinear(e.get('dice', ''), pal)
        voces.append(compactar(x, pal))
    log(rid, 'voz lista', f'{time.time() - t_ini:.1f}s')

    # 2) línea de tiempo
    escenas, T, voz_total = construir(reel, marca, esc, voces)
    eventos_compartidos(escenas)
    for e in escenas:  # tiempos de eventos que comparten imagen y sonido
        if e.get('plano') == 'documento':
            e['sello'] = round(e['t0'] + (e['t1'] - e['t0']) * .62, 3)
        if e.get('plano') == 'chat':
            n = max(1, len(re.findall(r'«([^»]+)»', e.get('muestra', ''))) or 1)
            e['burbujas_t'] = [round(e['t0'] + .35 + i * min(.9, (e['t1'] - e['t0'] - .6) / n), 3) for i in range(n)]
    T = round(T, 3)
    tl = {'id': rid + sufijo, 'marca': marca, 'palabra': palabra, 'fps': FPS, 'dur': T, 'nframes': int(round(T * FPS)),
          'personaje': reel.get('personaje', ''), 'lugar': lugar_de(reel), 'lugar_texto': reel.get('lugar', ''),
          'momento': momento_de(reel), 'semilla': rid, 'serie': reel.get('serie', ''), 'voz': voz, 'escenas': escenas,
          'logo_desde': 2.0}
    wav = trabajo / 'audio.wav'
    tl['boca'] = mezclar(tl, voz_total, marca, wav)
    tl['visemas'] = visemas(tl)
    (trabajo / 'tl.json').write_text(json.dumps(tl, ensure_ascii=False))
    log(rid, f'dur {T:.1f}s, {tl["nframes"]} cuadros, audio listo', f'{time.time() - t_ini:.1f}s')

    # 3) cuadros (Chromium + Canvas, placas 3D cacheadas) -> mkv con JPEG
    frames = trabajo / 'cuadros.mkv'
    portada = salida / f'{rid}{sufijo}-portada.jpg'
    run(['node', str(AQUI / 'reel' / 'render.cjs'), str(trabajo / 'tl.json'), str(frames), str(portada), str(trabajo / 'cajas.json')])
    log(rid, 'cuadros listos', f'{time.time() - t_ini:.1f}s')

    # 4) mp4 final
    mp4 = salida / f'{rid}{sufijo}.mp4'
    codificar(frames, wav, mp4, T)
    mb = mp4.stat().st_size / 1e6
    log(rid, f'mp4 {mb:.2f} MB', f'{time.time() - t_ini:.1f}s')

    # 5) registro del gancho usado
    reg = salida / 'ganchos.json'
    data = json.loads(reg.read_text()) if reg.exists() else []
    data = [d for d in data if d.get('pieza') != rid + sufijo]
    data.append({'pieza': rid + sufijo, 'reel': rid, 'marca': marca, 'gancho': gancho, 'texto': texto_gancho,
                 'plano': esc[0].get('plano'), 'tipo': tipo_gancho(reel, gancho),
                 'renderizado': time.strftime('%Y-%m-%d %H:%M')})
    reg.write_text(json.dumps(data, ensure_ascii=False, indent=1))

    rev_ok = True
    if revisar:  # sale 1 si la revisión encontró problemas: el mp4 queda, pero no se publica sin corregir
        rc = subprocess.run([sys.executable, str(AQUI / 'revisar_reel.py'), str(mp4), '--cajas', str(trabajo / 'cajas.json'),
                             '--tl', str(trabajo / 'tl.json')]).returncode
        if rc == 1:
            rev_ok = False; log(rid + sufijo, 'REVISIÓN CON PROBLEMAS: ver salida/revision/' + rid + sufijo + '-revision.json')
        elif rc:
            raise subprocess.CalledProcessError(rc, 'revisar_reel.py')
    log(rid, 'LISTO', f'{time.time() - t_ini:.1f}s')
    return rev_ok


def main():
    ap = argparse.ArgumentParser(description='Motor de reels v2')
    ap.add_argument('plan'); ap.add_argument('id')
    ap.add_argument('--gancho', type=int, default=None, help='0 = escena 1 del plan; 1..N = ganchos[N-1]')
    ap.add_argument('--variantes', action='store_true', help='renderiza todas las variantes de gancho como <id>-gN')
    ap.add_argument('--sin-revision', action='store_true')
    a = ap.parse_args()
    plan = json.loads(Path(a.plan).read_text())
    _, reel = buscar_reel(plan, a.id)
    if a.variantes and reel.get('ganchos'):
        oks = [un_reel(a.plan, a.id, n, f'-g{n}', not a.sin_revision) for n in range(len(reel['ganchos']) + 1)]
    else:
        g = a.gancho if a.gancho is not None else int(reel.get('gancho_elegido', 0) or 0)
        oks = [un_reel(a.plan, a.id, g, '', not a.sin_revision)]
    sys.exit(0 if all(oks) else 3)  # 3 = renderizado, con problemas en la revisión


if __name__ == '__main__':
    main()
