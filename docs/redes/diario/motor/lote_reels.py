#!/usr/bin/env python3
"""Produce todos los reels de un plan, con tope de procesos en paralelo.

    python3 docs/redes/diario/motor/lote_reels.py <plan.json> [-j 3] [--marca vita] [--solo id1,id2]

Cada reel corre reel.py en su propio proceso (un Chromium por reel). Con 4 núcleos y 15 GB, -j 3 es el
punto justo: el cuarto núcleo queda para ffmpeg y la voz. Al final imprime el tiempo de cada reel y el total.
"""
import argparse, json, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

AQUI = Path(__file__).resolve().parent


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('plan'); ap.add_argument('-j', type=int, default=3)
    ap.add_argument('--marca'); ap.add_argument('--solo'); ap.add_argument('--sin-revision', action='store_true')
    a = ap.parse_args()
    plan = json.loads(Path(a.plan).read_text())
    ids = [r['id'] for m, d in plan['marcas'].items() if not a.marca or m == a.marca for r in d.get('reels', [])]
    if a.solo:
        quiero = set(a.solo.split(',')); ids = [i for i in ids if i in quiero]
    t0 = time.time(); res = {}
    log = Path(a.plan).resolve().parent / 'salida'; log.mkdir(exist_ok=True)

    def uno(rid):
        t = time.time()
        cmd = [sys.executable, str(AQUI / 'reel.py'), a.plan, rid] + (['--sin-revision'] if a.sin_revision else [])
        with open(log / f'{rid}.log', 'w') as f:
            rc = subprocess.run(cmd, stdout=f, stderr=subprocess.STDOUT).returncode
        ok = rc == 0
        res[rid] = (ok, time.time() - t)
        estado = 'OK ' if ok else 'REV' if rc == 3 else 'ERR'  # REV: hecho, pero la revisión marcó problemas
        print(f"{estado} {rid}  {res[rid][1]:.0f} s", flush=True)

    with ThreadPoolExecutor(max_workers=max(1, a.j)) as ex:
        list(ex.map(uno, ids))
    tot = time.time() - t0
    print(f'{len(ids)} reels en {tot / 60:.1f} min (−j {a.j}); promedio por reel {tot / max(1, len(ids)):.0f} s de reloj')
    sys.exit(0 if all(ok for ok, _ in res.values()) else 1)


if __name__ == '__main__':
    main()
