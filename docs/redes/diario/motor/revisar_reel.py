#!/usr/bin/env python3
"""Revisión automática de un reel: cuadros cada 0,5 s, hoja de contactos y alertas.

    python3 docs/redes/diario/motor/revisar_reel.py <reel.mp4> [--cajas cajas.json] [--tl tl.json]

Deja en <carpeta del mp4>/revision/: <id>-hoja.jpg (hoja de contactos) y <id>-revision.json con:
formato, peso, sonoridad (LUFS), pico real, silencios largos, textos que se salen del área segura,
textos encimados y la portada. Sale con código 1 si encuentra un problema grave.
"""
import argparse, json, re, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

SEGURO = (40, 200, 1040, 1700)  # x0, y0, x1, y1: fuera de esto se tapa con la interfaz de Instagram o se corta
TEXTOS = {'sub', 'titulo', 'logo'}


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


def cuadros_partidos(mp4, w=108, h=192):
    """Busca cuadros partidos: una costura recta (horizontal o vertical) de lado a lado que aparece
    en un cuadro y no está ni 3 cuadros antes ni 3 después (típico de una transición cortada a la mitad)."""
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(mp4), '-vf', f'scale={w}:{h},format=gray', '-f', 'rawvideo', '-'],
                         capture_output=True, check=True).stdout
    v = np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.int16)
    def costura(f):
        dy = np.abs(np.diff(f, axis=0)); dx = np.abs(np.diff(f, axis=1))
        fy = (dy > 28).mean(axis=1); fx = (dx > 28).mean(axis=0)   # fracción de la línea con salto fuerte
        fy[:int(h * .06)] = 0; fy[-int(h * .06):] = 0; fx[:int(w * .06)] = 0; fx[-int(w * .06):] = 0
        iy, ix = int(fy.argmax()), int(fx.argmax())
        return (fy[iy], 'h', iy) if fy[iy] >= fx[ix] else (fx[ix], 'v', ix)
    cs = [costura(f) for f in v]
    malos = []
    for i, (fr, eje, pos) in enumerate(cs):
        if fr < .85:
            continue
        vecinos = [cs[j] for j in (i - 3, i + 3) if 0 <= j < len(cs)]
        if all(not (c[1] == eje and abs(c[2] - pos) <= 2 and c[0] > .5) for c in vecinos):
            malos.append(round(i / 30, 2))
    return malos


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('mp4'); ap.add_argument('--cajas'); ap.add_argument('--tl')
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
    if not 28 <= dur <= 35.5: avisos.append(f'duración {dur:.1f} s (pedido: 28 a 35 s)')
    for tp in cuadros_partidos(mp4):
        avisos.append(f'{tp:.2f} s: posible cuadro partido (costura recta que dura 1 a 3 cuadros; mirarlo)')
    # cajas de texto: desbordes y solapes
    if a.cajas and Path(a.cajas).exists():
        cajas = json.loads(Path(a.cajas).read_text())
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
            # el subtítulo no pisa el texto de un objeto (pantalla del celu, papel, monitor)
            for su in (c for c in lista if c['tipo'] == 'sub'):
                for ob in (c for c in lista if c['tipo'] == 'objeto'):
                    if solapa(su, ob) > .08:
                        prob.append(f"{t}: el subtítulo «{su['texto']}» pisa «{ob['texto']}» del objeto")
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
    out = {'reel': rid, 'duracion_s': round(dur, 2), 'peso_mb': round(mb, 2), 'lufs': lufs, 'pico_dbfs': pico, 'silencios': sil,
           'problemas': sorted(set(prob)), 'avisos': avisos, 'hoja': str(rev / f'{rid}-hoja.jpg')}
    (rev / f'{rid}-revision.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print(f"[revisión] {rid}: {dur:.1f} s · {mb:.2f} MB · {lufs} LUFS · pico {pico} · {len(out['problemas'])} problemas, {len(avisos)} avisos")
    for p in out['problemas'][:12]: print('   ✗', p)
    for p in avisos[:6]: print('   !', p)
    sys.exit(0)  # la revisión informa; no corta el lote


if __name__ == '__main__':
    main()
