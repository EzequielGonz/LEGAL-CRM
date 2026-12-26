#!/usr/bin/env python3
"""Arma cerebro/indice-plugins.md con lo que hay instalado: qué es cada plugin y qué trae.
Se corre cuando se instala o se saca un plugin. Uso: python3 .claude/indice-plugins.py"""
import json, os, re, glob, datetime
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.expanduser('~/.claude/plugins/synced')

def leer(p):
    try:
        with open(p, encoding='utf-8', errors='replace') as f: return f.read()
    except OSError: return ''

def objeto(p):
    try: d = json.loads(leer(p))
    except ValueError: return {}
    return d if isinstance(d, dict) else {}

def limpio(t, n):
    t = re.sub(r'\s+', ' ', str(t or '')).replace('|', '/').strip()
    return t if len(t) <= n else t[:n].rsplit(' ', 1)[0] + '…'

with open(os.path.join(RAIZ, '.claude/settings.json'), encoding='utf-8') as f:
    apagados = json.load(f).get('enabledPlugins', {})
filas = {}
for m in glob.glob(BASE + '/*/*/.claude-plugin/plugin.json'):
    d = os.path.dirname(os.path.dirname(m)); j = objeto(m); n = j.get('name') or os.path.basename(d)
    skills = sorted({os.path.basename(os.path.dirname(x)) for x in glob.glob(d + '/skills/**/SKILL.md', recursive=True)})
    if os.path.exists(d + '/SKILL.md'): skills.append(n)
    ags = sorted({os.path.basename(x)[:-3] for x in glob.glob(d + '/agents/**/*.md', recursive=True)})
    cmds = sorted({os.path.basename(x)[:-3] for x in glob.glob(d + '/commands/**/*.md', recursive=True)})
    trae = []
    if skills: trae.append(f'{len(skills)} skills: ' + ', '.join(skills))
    if ags: trae.append(f'{len(ags)} agentes: ' + ', '.join(ags))
    if cmds: trae.append(f'{len(cmds)} comandos: ' + ', '.join(cmds))
    if os.path.exists(d + '/.mcp.json') or j.get('mcpServers'): trae.append('conector propio')
    if os.path.exists(d + '/hooks/hooks.json') or j.get('hooks'): trae.append('corre solo (ganchos)')
    est = 'apagado' if apagados.get(n + '@synced') is False else 'prendido'
    filas[n] = f"| `{n}` | {est} | {limpio(j.get('description'), 170)} | {limpio('; '.join(trae), 420)} |"
prend = sum('| prendido |' in f for f in filas.values())
with open(os.path.join(RAIZ, 'cerebro/indice-plugins.md'), 'w', encoding='utf-8') as f:
    f.write(f"""---
description: Índice de todos los plugins instalados: qué es cada uno y qué trae. Lo genera un programa; se busca con grep, no se lee entero.
actualizado: {datetime.date.today()}
---

# Índice de plugins instalados

{len(filas)} instalados, {prend} prendidos al abrir. La descripción es la del autor: no prueba que sea bueno ni gratis. Para elegir manda `herramientas.md`; esto sirve para encontrar lo que ahí no está. Se rearma con `python3 .claude/indice-plugins.py`.

| Plugin | Al abrir | Qué dice que hace | Qué trae |
| --- | --- | --- | --- |
""" + '\n'.join(filas[k] for k in sorted(filas, key=str.lower)) + '\n')
print(len(filas), 'plugins;', prend, 'prendidos')
