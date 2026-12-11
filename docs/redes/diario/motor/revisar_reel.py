#!/usr/bin/env python3
"""Revisión automática de un reel: cuadros cada 0,5 s, hoja de contactos, controles y transcripción.

    python3 docs/redes/diario/motor/revisar_reel.py <reel.mp4> [--cajas cajas.json] [--tl tl.json]
                                                    [--sin-voz] [--no-cortar]

Deja en <carpeta del mp4>/revision/: <id>-hoja.jpg (hoja de contactos) y <id>-revision.json.

Controles que FALLAN (problemas, salida con código 1):
- formato (1080×1920, H.264, AAC, 30 fps), peso de 4 a 8 MB, sonoridad −14 ± 1,5 LUFS y pico ≤ −0,5 dBFS;
- cajas de texto: fuera del área segura, textos encimados, subtítulo encima del texto de un objeto,
  subtítulo fuera de la franja 288–1536, texto de objeto por debajo de y = 1056 (objeto en el 55 % de arriba)
  y letra de menos de 40 px efectivos (solo si la caja trae «px», ver abajo);
- cuadro partido: un cuadro (o hasta 3 seguidos) con dos escenas mezcladas;
- voz: falta una palabra clave (énfasis de cada escena y la palabra del cierre) en la transcripción de
  faster-whisper (modelo small, cpu, int8). Se toleran los errores típicos del transcriptor («Ainaldo»).

Avisos (no fallan): duración fuera de 28 a 35,5 s, silencios largos, palabra clave que aparece corrida de
su escena, parecido bajo entre voz y guion, faster-whisper no instalado.

Formato de cajas (lo escribe reel/render.cjs, cada 15 cuadros, más la portada):
    {"<cuadro>": [{"tipo": "sub|titulo|logo|objeto", "x": 0, "y": 0, "w": 0, "h": 0, "texto": "…",
                   "px": 44.5}], "portada": [...]}
«px» es opcional: tamaño de letra efectivo en píxeles del video final (tamaño de la fuente × escala de la
transformación del lienzo). Si ninguna caja lo trae, el control de letra mínima no corre y no falla.
Sin --cajas/--tl se buscan en ~/.cache/motor-reels/trabajo/<id>/ (si la duración coincide con el mp4).
"""
import argparse, json, os, re, subprocess, sys, tempfile, unicodedata
from difflib import SequenceMatcher
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

SEGURO = (40, 200, 1040, 1700)  # x0, y0, x1, y1: fuera de esto se tapa con la interfaz de Instagram o se corta
FRANJA_SUB = (288, 1536)         # el subtítulo vive dentro de esta franja (60 % central de 1920)
LIMITE_OBJETO = 1056             # el texto de los objetos queda en el 55 % de arriba
LETRA_MIN = 40                   # px efectivos
TEXTOS = {'sub', 'titulo', 'logo'}
CACHE = Path(os.environ.get('MOTOR_REELS_CACHE', Path.home() / '.cache' / 'motor-reels'))


def sondear(mp4):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(mp4)], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def audio_metricas(mp4):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(mp4), '-af', 'ebur128=peak=true,silencedetect=noise=-38dB:d=0.7', '-f', 'null', '-'],
                       capture_output=True, text=True)
    e = r.stderr
    lufs = re.findall(r'I:\s+(-?[\d.]+) LUFS', e)
    pico = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', e)
    sil = [(float(a), float(b)) for a, b in zip(re.findall(r'silence_start: (-?[\d.]+)', e), re.findall(r'silence_end: ([\d.]+)', e))]
    return (float(lufs[-1]) if lufs else None), (float(pico[-1]) if pico else None), sil


def solapa(a, b):
    x0, y0 = max(a['x'], b['x']), max(a['y'], b['y'])
    x1, y1 = min(a['x'] + a['w'], b['x'] + b['w']), min(a['y'] + a['h'], b['y'] + b['h'])
    if x1 <= x0 or y1 <= y0:
        return 0
    return (x1 - x0) * (y1 - y0) / max(1, min(a['w'] * a['h'], b['w'] * b['h']))


# ------------------------------------------------------------------ cuadros partidos
def leer_cuadros(mp4, w=54, h=96):
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(mp4), '-vf', f'scale={w}:{h}:flags=area,format=rgb24', '-f', 'rawvideo', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3).astype(np.float32)


def _lineas(gh, gw):
    """Particiones de la grilla en dos lados por una recta: horizontales, verticales y diagonales."""
    import numpy as np
    yy, xx = np.mgrid[0:gh, 0:gw]; yy = (yy + .5) / gh; xx = (xx + .5) / gw
    for c in np.linspace(.15, .85, 15):
        yield yy < c
        yield xx < c
    for c in np.linspace(-.6, .6, 13):
        yield (yy - xx) < c
        yield (yy + xx - 1) < c


def _puntaje(v, i, K, gh, gw, lineas):
    """Para el cuadro i: cuántos bloques cambian de escena alrededor (c), cuántos se parecen al cuadro de
    antes (a) y al de después (d) separados por una recta, y qué parte de los bloques clasificados separa
    esa recta (b)."""
    import numpy as np
    n, H, W, _ = v.shape; bh, bw = H // gh, W // gw
    def bl(d):
        d = np.abs(d).mean(axis=-1)[:bh * gh, :bw * gw]
        return d.reshape(gh, bh, gw, bw).mean(axis=(1, 3))
    dA = np.min([bl(v[i] - v[i - k]) for k in K], axis=0)
    dD = np.min([bl(v[i] - v[i + k]) for k in K], axis=0)
    cambia = bl(v[i - K[-1]] - v[i + K[-1]]) > 22
    A = cambia & (dA < 9) & (dD > 2.2 * dA + 6)
    D = cambia & (dD < 9) & (dA > 2.2 * dD + 6)
    lab = A | D; mejor = (0, 0, 0)
    for m in lineas:
        for lado in (m, ~m):
            a = int((A & lado).sum()); d = int((D & ~lado).sum())
            if min(a, d) and (a + d) / max(1, lab.sum()) > mejor[0]:
                mejor = ((a + d) / lab.sum(), a, d)
    return int(cambia.sum()), mejor[1], mejor[2], mejor[0]


def cuadros_partidos(mp4, gh=12, gw=6, K=(2, 3, 4, 6, 8)):
    """Cuadros con dos escenas mezcladas: una parte de la escena que sale y otra de la que entra.

    Por bloque de una grilla de 12×6 se decide si el cuadro i se parece a los de antes (A, 2 a 8 cuadros)
    o a los de después (D). Es candidato si alrededor hay un cambio de escena (20 bloques o más cambian
    entre i−8 e i+8; un objeto que se mueve rápido cambia menos), una recta separa A de D con 85 % de
    acierto y cada lado tiene 6 bloques o más y el 20 % de los que cambian.
    Después se mira cómo sigue: si en los cuadros vecinos la parte «de antes» se achica de golpe, la
    costura viaja por la pantalla y es un barrido (la transición diagonal de escContraste); si no, es un
    cuadro partido de verdad (dos escenas quietas en un mismo cuadro).
    Devuelve (partidos, barridos): listas de segundos. Calibrado el 11/12 con los 8 reels aprobados, 4 de
    prueba y 4 sintéticos; un corte entre dos escenas con el mismo fondo no se ve (la mitad es igual)."""
    v = leer_cuadros(mp4); n = len(v); lineas = list(_lineas(gh, gw)); k = K[-1]
    pt = {}
    def P(i):
        if i not in pt:
            pt[i] = _puntaje(v, i, K, gh, gw, lineas) if k <= i < n - k else (0, 0, 0, 0)
        return pt[i]
    import numpy as np
    # preselección barata: solo cuadros con cambio de escena alrededor
    H, W = v.shape[1:3]
    gruesa = [i for i in range(k, n - k) if (np.abs(v[i - k] - v[i + k]).mean(axis=-1) > 22).mean() > .25]
    cand = []
    for i in gruesa:
        c, a, d, b = P(i)
        if c >= 20 and b >= .85 and min(a, d) >= max(6, .2 * c):
            cand.append(i)
    partidos, barridos, visto = [], [], set()
    for i in cand:
        if i in visto:
            continue
        fr = []
        for j in range(i - 2, i + 3):
            c, a, d, b = P(j)
            if c >= 20 and a + d >= .2 * c and b >= .85:
                fr.append(a / (a + d))
            visto.add(j)
        (barridos if len(fr) >= 2 and max(fr) - min(fr) > .4 else partidos).append(round(i / 30, 2))
    return partidos, barridos


# ------------------------------------------------------------------ voz contra guion (faster-whisper)
UNI = 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte'.split()
VEI = {21: 'veintiuno', 22: 'veintidos', 23: 'veintitres', 24: 'veinticuatro', 25: 'veinticinco', 26: 'veintiseis', 27: 'veintisiete', 28: 'veintiocho', 29: 'veintinueve'}
DEC = {3: 'treinta', 4: 'cuarenta', 5: 'cincuenta', 6: 'sesenta', 7: 'setenta', 8: 'ochenta', 9: 'noventa'}
CEN = {1: 'ciento', 2: 'doscientos', 3: 'trescientos', 4: 'cuatrocientos', 5: 'quinientos', 6: 'seiscientos', 7: 'setecientos', 8: 'ochocientos', 9: 'novecientos'}


def numero(n):
    if n <= 20: return UNI[n]
    if n < 30: return VEI[n]
    if n < 100: return DEC[n // 10] + ('' if n % 10 == 0 else ' y ' + UNI[n % 10])
    if n == 100: return 'cien'
    if n < 1000: return CEN[n // 100] + ('' if n % 100 == 0 else ' ' + numero(n % 100))
    if n < 1000000:
        m, r = divmod(n, 1000)
        return ('mil' if m == 1 else numero(m) + ' mil') + ('' if r == 0 else ' ' + numero(r))
    return str(n)


def norm(s):
    s = unicodedata.normalize('NFD', str(s).lower())
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'(\d)[.,](\d{3})', r'\1\2', s)
    s = re.sub(r'\d+', lambda m: ' ' + numero(int(m.group())) + ' ', s)
    return re.sub(r'[^a-zñ ]+', ' ', s).split()


def fon(w):
    """Forma fonética rioplatense simple: los errores típicos del transcriptor quedan iguales."""
    w = re.sub(r'gu([ei])', r'g\1', w); w = re.sub(r'qu', 'k', w); w = re.sub(r'c([ei])', r's\1', w)
    w = w.replace('ll', 'y').replace('z', 's').replace('v', 'b').replace('h', '').replace('c', 'k').replace('x', 'ks')
    return re.sub(r'(.)\1+', r'\1', w)


def parecido(clave, tokens):
    """Mejor parecido entre la clave (lista de palabras) y cualquier tramo seguido del transcripto."""
    k = fon(''.join(clave)); mejor, donde = 0.0, None
    for i in range(len(tokens)):
        for j in range(i + 1, min(len(tokens), i + len(clave) + 2) + 1):
            c = fon(''.join(t[0] for t in tokens[i:j]))
            r = SequenceMatcher(None, k, c).ratio()
            if r > mejor: mejor, donde = r, tokens[i][1]
    return mejor, donde


def umbral(clave):
    n = len(fon(''.join(clave)))
    return 1.0 if n <= 3 else .8 if n <= 5 else .72


_MODELO = None


def transcribir(mp4):
    global _MODELO
    import numpy as np
    from faster_whisper import WhisperModel
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(mp4), '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    audio = np.frombuffer(raw, np.float32)  # con la ruta del mp4 falla por la versión de av
    if _MODELO is None:
        _MODELO = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=int(os.environ.get('WHISPER_HILOS', '2')))
    segs, _ = _MODELO.transcribe(audio, language='es', beam_size=1, word_timestamps=True, vad_filter=False,
                                 condition_on_previous_text=False)
    tokens, texto = [], []
    for s in segs:
        texto.append(s.text.strip())
        for w in s.words or []:
            for t in norm(w.word):
                tokens.append((t, round((w.start + w.end) / 2, 2)))
    return ' '.join(texto), tokens


def claves_de(tl):
    """(escena, clave, t0, t1): énfasis de cada escena y palabra del cierre. Quedan afuera las claves de una sola
    palabra corta (no, sí, ya): el transcriptor las pierde y no dicen nada del audio."""
    out = []
    for i, e in enumerate(tl.get('escenas', [])):
        for w in e.get('enfasis', []) or []:
            c = norm(w)
            if c and len(''.join(c)) > 2 and norm(w) and all(x in norm(e.get('dice', '')) for x in c):
                out.append((i, c, e['t0'], e['t1'], w))
    pal = tl.get('palabra')
    if pal and tl.get('escenas'):
        e = tl['escenas'][-1]
        if not any(o[0] == len(tl['escenas']) - 1 and o[1] == norm(pal) for o in out):
            out.append((len(tl['escenas']) - 1, norm(pal), e['t0'], e['t1'], pal))
    return out


def revisar_voz(mp4, tl, prob, avisos):
    try:
        texto, tokens = transcribir(mp4)
    except ImportError:
        avisos.append('faster-whisper no está instalado: no se comparó la voz con el guion (pip install faster-whisper)')
        return None
    guion = [t for e in tl.get('escenas', []) for t in norm(e.get('dice', ''))]
    oido = [t[0] for t in tokens]
    # por palabras y sin «autojunk» (con textos largos, difflib descarta las letras comunes y da parecidos bajos falsos)
    sim = SequenceMatcher(None, [fon(w) for w in guion], [fon(w) for w in oido], autojunk=False).ratio() if guion else 0
    faltan = []
    for i, clave, t0, t1, orig in claves_de(tl):
        cerca = [t for t in tokens if t0 - 1.2 <= t[1] <= t1 + 1.2]
        r, _ = parecido(clave, cerca)
        if r >= umbral(clave):
            continue
        rg, donde = parecido(clave, tokens)
        if rg >= umbral(clave):
            avisos.append(f'voz: «{orig}» (escena {i + 1}) se oye en {donde:.1f} s, fuera de su escena ({t0:.1f}–{t1:.1f} s)')
        else:
            faltan.append(orig)
            prob.append(f'voz: no se oye «{orig}» (escena {i + 1}, {t0:.1f}–{t1:.1f} s); parecido {max(r, rg):.2f}')
    if guion and sim < .6:
        prob.append(f'voz: la transcripción se parece poco al guion ({sim:.2f}); escuchar el reel')
    elif guion and sim < .8:
        avisos.append(f'voz: parecido voz/guion {sim:.2f} (normal: ≥ 0,80)')
    return {'transcripcion': texto, 'parecido': round(sim, 3), 'faltan': faltan}


# ------------------------------------------------------------------ cajas
def revisar_cajas(cajas, prob, avisos):
    letras = []
    for k, lista in cajas.items():
        t = 'portada' if k == 'portada' else f'{int(k) / 30:.1f} s'
        tx = [c for c in lista if c['tipo'] in TEXTOS]
        for c in tx:
            if c['x'] < SEGURO[0] or c['y'] < SEGURO[1] or c['x'] + c['w'] > SEGURO[2] or c['y'] + c['h'] > SEGURO[3]:
                prob.append(f"{t}: «{c['texto']}» ({c['tipo']}) se sale del área segura {c['x']},{c['y']},{c['w']}x{c['h']}")
        for i in range(len(tx)):
            for j in range(i + 1, len(tx)):
                if tx[i]['tipo'] == 'titulo' and tx[j]['tipo'] == 'titulo':
                    continue  # líneas de un mismo bloque
                if solapa(tx[i], tx[j]) > .08:
                    prob.append(f"{t}: texto encimado «{tx[i]['texto']}» con «{tx[j]['texto']}»")
        subs = [c for c in lista if c['tipo'] == 'sub']
        obs = [c for c in lista if c['tipo'] == 'objeto']
        for su in subs:
            if su['y'] < FRANJA_SUB[0] or su['y'] + su['h'] > FRANJA_SUB[1]:
                prob.append(f"{t}: el subtítulo «{su['texto']}» sale de la franja {FRANJA_SUB[0]}–{FRANJA_SUB[1]} (y {su['y']}–{su['y'] + su['h']})")
            for ob in obs:
                if solapa(su, ob) > .08:
                    prob.append(f"{t}: el subtítulo «{su['texto']}» pisa «{ob['texto']}» del objeto")
        if k != 'portada':
            for ob in obs:
                if ob['y'] + ob['h'] > LIMITE_OBJETO and ob['h'] > 0:
                    prob.append(f"{t}: el texto «{ob['texto']}» del objeto baja hasta y {ob['y'] + ob['h']} (límite {LIMITE_OBJETO})")
        for c in lista:
            px = c.get('px')
            if isinstance(px, (int, float)) and c['tipo'] in {'sub', 'titulo', 'objeto'}:
                letras.append(px)
                if px < LETRA_MIN:
                    prob.append(f"{t}: letra de {px:.0f} px efectivos en «{c['texto']}» ({c['tipo']}; mínimo {LETRA_MIN})")
    return {'cajas_con_px': len(letras), 'letra_min_px': round(min(letras), 1) if letras else None}


def buscar(rid, nombre, dur):
    """cajas.json o tl.json del trabajo del motor, solo si son de este mismo render (misma duración)."""
    d = CACHE / 'trabajo' / rid
    tl = d / 'tl.json'
    if not tl.exists():
        return None
    try:
        if abs(json.loads(tl.read_text()).get('dur', 0) - dur) > .15:
            return None
    except Exception:
        return None
    f = d / nombre
    return f if f.exists() else None


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('mp4'); ap.add_argument('--cajas'); ap.add_argument('--tl')
    ap.add_argument('--sin-voz', action='store_true', help='no transcribe (más rápido)')
    ap.add_argument('--no-cortar', action='store_true', help='sale con 0 aunque haya problemas')
    a = ap.parse_args()
    mp4 = Path(a.mp4); rid = mp4.stem; rev = mp4.parent / 'revision'; rev.mkdir(exist_ok=True)
    info = sondear(mp4); v = next(s for s in info['streams'] if s['codec_type'] == 'video'); au = [s for s in info['streams'] if s['codec_type'] == 'audio']
    dur = float(info['format']['duration']); mb = mp4.stat().st_size / 1e6
    prob, avisos = [], []
    if (v['width'], v['height']) != (1080, 1920): prob.append(f"resolución {v['width']}x{v['height']}")
    if v['codec_name'] != 'h264': prob.append('el video no es H.264')
    if not au or au[0]['codec_name'] != 'aac': prob.append('falta audio AAC')
    num, den = (int(x) for x in v['r_frame_rate'].split('/'))
    if num / den != 30: prob.append(f"cuadros por segundo {v['r_frame_rate']}")
    if not 4 <= mb <= 8: prob.append(f'peso {mb:.2f} MB (fuera de 4 a 8 MB)')
    lufs, pico, sil = audio_metricas(mp4)
    if lufs is None or abs(lufs + 14) > 1.5: prob.append(f'sonoridad {lufs} LUFS (objetivo −14)')
    if pico is not None and pico > -0.5: prob.append(f'pico {pico} dBFS: satura')
    for s0, s1 in sil:
        if s1 - s0 > 1.2 and s1 < dur - .3: avisos.append(f'silencio de {s1 - s0:.1f} s en {s0:.1f}')
    if not 24 <= dur <= 31.5: avisos.append(f'duración {dur:.1f} s (objetivo: 25 a 30 s, GUIONES.md)')
    partidos, barridos = cuadros_partidos(mp4)
    for tp in partidos:
        prob.append(f'{tp:.2f} s: cuadro partido (dos escenas quietas mezcladas en el mismo cuadro)')
    for tp in barridos:  # el barrido diagonal de escContraste; cuando lo cambien por corte limpio, que falle
        (prob if os.environ.get('REVISION_BARRIDO') == 'falla' else avisos).append(
            f'{tp:.2f} s: barrido diagonal (dos escenas en el mismo cuadro durante la transición)')
    cajas_p = Path(a.cajas) if a.cajas else buscar(rid, 'cajas.json', dur)
    tl_p = Path(a.tl) if a.tl else buscar(rid, 'tl.json', dur)
    letra = None
    if cajas_p and cajas_p.exists():
        letra = revisar_cajas(json.loads(cajas_p.read_text()), prob, avisos)
    else:
        avisos.append('sin cajas.json: no se controlaron textos, franjas ni letra')
    voz = None
    if a.sin_voz:
        pass
    elif tl_p and tl_p.exists():
        voz = revisar_voz(mp4, json.loads(tl_p.read_text()), prob, avisos)
    else:
        avisos.append('sin tl.json: no se comparó la voz con el guion')
    # hoja de contactos (cuadros cada 0,5 s)
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(['ffmpeg', '-v', 'error', '-i', str(mp4), '-vf', 'fps=2,scale=216:384', f'{d}/c%04d.jpg'], check=True)
        fr = sorted(Path(d).glob('c*.jpg'))
        cols = 10; filas = (len(fr) + cols - 1) // cols; hoja = Image.new('RGB', (cols * 216, filas * 404), (18, 18, 18)); dr = ImageDraw.Draw(hoja)
        try: fnt = ImageFont.truetype(str(Path(__file__).parent / 'reel' / 'fuentes' / 'Manrope.ttf'), 16)
        except Exception: fnt = ImageFont.load_default()
        for i, f in enumerate(fr):
            x, y = (i % cols) * 216, (i // cols) * 404; hoja.paste(Image.open(f), (x, y)); dr.text((x + 6, y + 386), f'{i * .5:.1f} s', fill=(220, 220, 220), font=fnt)
        hoja.save(rev / f'{rid}-hoja.jpg', quality=86)
    prob = sorted(set(prob), key=prob.index)
    out = {'reel': rid, 'duracion_s': round(dur, 2), 'peso_mb': round(mb, 2), 'lufs': lufs, 'pico_dbfs': pico, 'silencios': sil,
           'cuadros_partidos': partidos, 'barridos': barridos, 'letra': letra, 'voz': voz,
           'problemas': prob, 'avisos': avisos, 'hoja': str(rev / f'{rid}-hoja.jpg')}
    (rev / f'{rid}-revision.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print(f"[revisión] {rid}: {dur:.1f} s · {mb:.2f} MB · {lufs} LUFS · pico {pico} · {len(prob)} problemas, {len(avisos)} avisos")
    for p in prob[:12]: print('   ✗', p)
    for p in avisos[:8]: print('   !', p)
    sys.exit(1 if prob and not a.no_cortar else 0)


if __name__ == '__main__':
    main()
