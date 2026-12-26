#!/usr/bin/env bash
# Los plugins quedan instalados pero apagados al abrir (ORDENES.md, orden 40).
# Para usar una skill o un agente apagado se busca acá y se lee su archivo: no hace falta prender nada.
# Uso: bash .claude/plugin-a-demanda.sh "palabra"
set -euo pipefail
[ -n "${1:-}" ] || { echo 'Falta la palabra a buscar' >&2; exit 1; }
exec python3 -I - "$1" <<'PY'
import os, re, sys
palabra = sys.argv[1].lower()
base = os.path.expanduser('~/.claude/plugins/synced')
if not os.path.isdir(base): sys.exit('No hay plugins instalados en ' + base)
exactas, otras = [], []
for d, subs, archivos in os.walk(base, followlinks=True):
    subs[:] = [s for s in subs if s not in ('node_modules', '.git')]
    for a in archivos:
        if a != 'SKILL.md' and not (a.endswith('.md') and '/agents' in d[len(base):]): continue
        ruta = os.path.join(d, a)
        try:
            with open(ruta, encoding='utf-8', errors='replace') as f: cab = f.read(1500)
        except OSError: continue
        if palabra not in (ruta[len(base):] + cab).lower(): continue
        nombre = os.path.basename(d) if a == 'SKILL.md' else a[:-3]
        propio = re.search(r'^name:\s*["\']?([^"\'\n]+)', cab, re.M)
        es = palabra in (nombre.lower(), propio.group(1).strip().lower() if propio else '')
        (exactas if es else otras).append(ruta + '\n   ' + re.sub(r'\s+', ' ', cab)[:180])
todo = exactas + sorted(otras)
print('\n'.join(todo[:20]) if todo else 'Sin resultados: probar otra palabra o cerebro/indice-plugins.md')
if len(todo) > 20: print(f'… y {len(todo) - 20} más: afinar la palabra')
PY
