#!/usr/bin/env python3
"""Valida un plan diario antes de producir:

    python3 docs/redes/diario/validar_plan.py docs/redes/diario/AAAA-MM-DD/plan.json

Chequea campos, ids, horarios (2 reels: 13:30 y 20:30), cierres, sitio, aclaraciones y palabras prohibidas, y
las reglas de retención de los reels (GUIONES.md, «Controles automáticos»): 8 o 9 escenas, 25 a 30 s
estimados, gancho en el segundo 1, ritmo, corte de patrón y cierre al WhatsApp. La duración se estima con
lo medido en los 8 reels del 11/12 (por escena: 0,187 s por palabra + 0,572 s por signo + 0,41 s; la placa
del cierre, 2 s). Sale con código 1 si hay errores: el plan se corrige antes de producir.
"""
import json, re, sys, unicodedata

p = sys.argv[1]; d = json.load(open(p))
fecha = d['fecha']; mmdd = fecha[5:7] + fecha[8:10]
err = []
avisos = []  # no frenan: se muestran para mejorar el guion
PLANOS = {'personaje', 'objeto', 'chat', 'documento', 'calle', 'contraste', 'impacto', 'cierre'}
EMO = {'preocupado', 'enojado', 'aliviado', 'sorprendido', 'neutro'}
OBJ = {'telegrama', 'contrato', 'recibo', 'celular', 'llave', 'auto', 'calendario', 'reloj', 'credencial', 'ticket', 'casco',
       'grafico', 'velocimetro', 'sobre', 'lupa', 'lista', 'formulario', 'folleto', 'cartilla', 'documento', 'local',
       'radiografia', 'termometro', 'monitor', 'papel'}
GANCHOS = {'pregunta que duele', 'error caro', 'dato que sorprende', 'escena en curso', 'contradicción'}
# ganchos_tipo (variantes) acepta también los nombres cortos de GUIONES.md
GANCHOS_ALT = GANCHOS | {'situación', 'situacion', 'pregunta', 'orden', 'dato', 'contradiccion', 'escena', 'error'}
SITIO = {'vita': 'estudiojuridicovita.com', 'mkt': 'kocosmkt.com', 'cob': 'comparatuobrasocial.com', 'autos': 'autoskocos.com'}
MARCA = {'vita': ['vita'], 'mkt': ['kocos'], 'cob': ['compara tu obra social', 'compara'], 'autos': ['automotores kocos', 'autos kocos', 'kocos']}
PROH = ['agencia kocos', 'orvian', 'botón', 'boton', 'comentá o mandanos']
# arranques que no enganchan: presentación, saludo o tema en abstracto
ARRANQUE_MALO = r'^(hola|buenas|hoy (te|les|vamos|hablamos)|en este (video|reel)|te (explico|cuento)|bienvenid|sab[ií]as que|¿sab[ií]as que|atenci[oó]n|importante)'

# reglas de retención (GUIONES.md, «Controles automáticos»)
ESC_MIN, ESC_MAX = 8, 9          # escenas del plan, cierre incluido
DUR_MIN, DUR_MAX = 25.0, 30.0    # segundos estimados
GANCHO_MAX_PAL, GANCHO_MAX_S = 10, 3.3
ESCENA_MAX_PAL, ESCENA_MAX_S = 14, 4.6
IMPACTO_MAX_PAL = 10       # error; más de 8 da aviso
CIERRE_FRASE_MAX_PAL = 8


def palabras(s):
    return re.findall(r"[\wáéíóúñü%]+", s or '')


def dur_escena(dice):
    return .187 * len(palabras(dice)) + .572 * len(re.findall(r'[.,;:?!…]', dice or '')) + .41


def dur_reel(es, palabra):
    """Duración estimada: el cierre se parte como en el motor (frase final al personaje, placa de 2 s)."""
    t = sum(dur_escena(e.get('dice', '')) for e in es[:-1])
    c = es[-1].get('dice', '')
    resto = ' '.join(f for f in re.findall(r'[^.!?…]+[.!?…]*', c) if f.strip() and 'whatsapp' not in f.lower())
    return t + (dur_escena(resto) if resto.strip() else 0) + 2.0


def sin_tildes(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn')


ids = set()


def chk_id(i):
    if i in ids: err.append(f'id repetido {i}')
    ids.add(i)


def chk_texto(m, pz, reel):
    t = pz['texto_publicacion']; pal = pz['palabra']
    if f'Escribinos {pal} al WhatsApp desde {SITIO[m]}' not in t: err.append(f'{pz["id"]}: falta línea de cierre con sitio')
    if 'Situación ilustrativa.' not in t: err.append(f'{pz["id"]}: falta aclaración')
    if m == 'vita' and 'no reemplaza una consulta' not in t: err.append(f'{pz["id"]}: falta aclaración VITA')
    if reel and 'Voz generada con IA.' not in t: err.append(f'{pz["id"]}: falta voz IA')
    if not 3 <= len(pz['hashtags']) <= 5: err.append(f'{pz["id"]}: hashtags {len(pz["hashtags"])}')


def chk_retencion(m, r):
    """Reglas de retención de un reel. Cada error dice qué cambiar."""
    rid = r['id']; es = r['escenas']; pal = r.get('palabra', '')
    if not ESC_MIN <= len(es) <= ESC_MAX:
        err.append(f'{rid}: {len(es)} escenas (van {ESC_MIN} o {ESC_MAX}, cierre incluido)')
    seg = dur_reel(es, pal)
    if not DUR_MIN <= seg <= DUR_MAX:
        err.append(f'{rid}: duración estimada {seg:.1f} s (van {DUR_MIN:.0f} a {DUR_MAX:.0f} s: {"acortá frases" if seg > DUR_MAX else "sumá una idea"})')
    if not re.fullmatch(r'[A-ZÁÉÍÓÚÑ0-9]{2,14}', pal or ''):
        err.append(f'{rid}: palabra «{pal}» (una sola palabra en mayúsculas, de 2 a 14 letras)')
    # gancho: segundo 1
    g = es[0]; gd = g.get('dice', '')
    if len(palabras(gd)) > GANCHO_MAX_PAL: err.append(f'{rid}: gancho de {len(palabras(gd))} palabras (máximo {GANCHO_MAX_PAL})')
    if dur_escena(gd) > GANCHO_MAX_S: err.append(f'{rid}: el gancho dura {dur_escena(gd):.1f} s estimados (máximo {GANCHO_MAX_S}: el conflicto entra en el segundo 1)')
    if re.match(ARRANQUE_MALO, sin_tildes(gd).strip()): err.append(f'{rid}: el gancho arranca con presentación o saludo («{gd[:30]}…»)')
    if any(x in sin_tildes(gd) for x in MARCA[m]): err.append(f'{rid}: el gancho nombra la marca (va el dolor, no la marca)')
    if g.get('plano') in ('cierre', 'contraste'): err.append(f'{rid}: la escena 1 no puede ser {g.get("plano")}')
    if not g.get('enfasis'): err.append(f'{rid}: el gancho no tiene énfasis (la palabra del dolor)')
    if not (g.get('muestra') or '').strip(): err.append(f'{rid}: el gancho no dice qué se ve en el cuadro 0 (muestra)')
    # búsqueda de Instagram: la palabra del dolor en la voz de los 3 s y en la primera frase del texto
    prim = sin_tildes(re.split(r'(?<=[.!?])\s', r.get('texto_publicacion', '').strip(), maxsplit=1)[0])
    if g.get('enfasis') and not any(sin_tildes(w) in prim for w in g['enfasis']):
        avisos.append(f'{rid}: la primera frase del texto de la publicación no repite el énfasis del gancho (búsqueda de Instagram)')
    # ritmo
    for k, e in enumerate(es[:-1], 1):
        n = len(palabras(e.get('dice', '')))
        if n > ESCENA_MAX_PAL: err.append(f'{rid} escena {k}: {n} palabras (máximo {ESCENA_MAX_PAL}; partila)')
        elif dur_escena(e.get('dice', '')) > ESCENA_MAX_S: err.append(f'{rid} escena {k}: {dur_escena(e["dice"]):.1f} s estimados (máximo {ESCENA_MAX_S})')
        if e.get('plano') == 'impacto' and n > IMPACTO_MAX_PAL: err.append(f'{rid} escena {k}: impacto de {n} palabras (máximo {IMPACTO_MAX_PAL})')
        elif e.get('plano') == 'impacto' and n > 8: avisos.append(f'{rid} escena {k}: impacto de {n} palabras (pega más con 8 o menos)')
        if k > 1 and e.get('plano') == es[k - 2].get('plano') and e.get('objeto') == es[k - 2].get('objeto'):
            avisos.append(f'{rid} escenas {k - 1} y {k}: mismo plano y mismo objeto seguidos ({e.get("plano")}, {e.get("objeto")}); cambiá uno')
        if not e.get('enfasis'): err.append(f'{rid} escena {k}: sin énfasis')
        elif len(e['enfasis']) > 3: err.append(f'{rid} escena {k}: {len(e["enfasis"])} énfasis (máximo 3)')
    if not any(e.get('plano') in ('impacto', 'contraste') for e in es[2:6]):
        err.append(f'{rid}: falta el corte de patrón (un impacto o contraste entre las escenas 3 y 6)')
    planos = [e.get('plano') for e in es[:-1]]
    if len(set(planos)) < 4: err.append(f'{rid}: solo {len(set(planos))} planos distintos (mínimo 4 para que algo cambie cada 2 o 3 s)')
    # cierre al WhatsApp
    c = es[-1]
    if not c.get('dice', '').startswith(f'Escribinos {pal} al WhatsApp'): err.append(f'{rid} cierre: empieza con «Escribinos {pal} al WhatsApp»')
    if c.get('plano') != 'cierre': err.append(f'{rid}: plano de cierre')
    resto = re.sub(rf'^Escribinos {re.escape(pal)} al WhatsApp\.?\s*', '', c.get('dice', ''))
    if len(palabras(resto)) > CIERRE_FRASE_MAX_PAL: err.append(f'{rid} cierre: la frase final tiene {len(palabras(resto))} palabras (máximo {CIERRE_FRASE_MAX_PAL})')
    # variantes de gancho
    gs = r.get('ganchos') or []
    for i, x in enumerate(gs, 1):
        t = x if isinstance(x, str) else x.get('dice', '')
        if len(palabras(t)) > GANCHO_MAX_PAL: err.append(f'{rid} ganchos[{i}]: {len(palabras(t))} palabras (máximo {GANCHO_MAX_PAL})')
        if isinstance(x, dict) and x.get('plano') and x['plano'] not in PLANOS: err.append(f'{rid} ganchos[{i}]: plano {x["plano"]}')
    if gs and r.get('ganchos_tipo') is not None:
        if len(r['ganchos_tipo']) != len(gs): err.append(f'{rid}: ganchos_tipo tiene {len(r["ganchos_tipo"])} y ganchos {len(gs)} (van alineados)')
        for t in r['ganchos_tipo']:
            if t not in GANCHOS_ALT: err.append(f'{rid}: ganchos_tipo «{t}»')
    if 'gancho_elegido' in r and not 0 <= int(r['gancho_elegido']) <= len(gs): err.append(f'{rid}: gancho_elegido fuera de rango')
    return seg


rep = {}
for m in ('vita', 'mkt', 'cob', 'autos'):
    b = d['marcas'][m]; reels = b['reels']
    if len(reels) != 2: err.append(f'{m}: {len(reels)} reels')
    tipos = []
    for k, (r, h) in enumerate(zip(reels, ['13:30', '20:30']), 1):
        chk_id(r['id'])
        if r['id'] != f'{m}-{mmdd}-r{k}': err.append(f'id {r["id"]}')
        if r['hora'] != h: err.append(f'{r["id"]} hora {r["hora"]}')
        for c in ('serie', 'palabra', 'voz', 'velocidad', 'personaje', 'lugar', 'escenas', 'texto_publicacion', 'hashtags', 'tipo_gancho'):
            if not r.get(c): err.append(f'{r["id"]} falta {c}')
        if r.get('tipo_gancho') not in GANCHOS: err.append(f'{r["id"]} tipo_gancho «{r.get("tipo_gancho")}» (uno de: {", ".join(sorted(GANCHOS))})')
        tipos.append(r.get('tipo_gancho'))
        v = int(str(r['velocidad']).strip('+%'))
        if not 12 <= v <= 20: err.append(f'{r["id"]} velocidad')
        es = r['escenas']
        for e in es:
            if e['plano'] not in PLANOS: err.append(f'{r["id"]} plano {e["plano"]}')
            if e['emocion'] not in EMO: err.append(f'{r["id"]} emocion {e["emocion"]}')
            if e.get('objeto') and e['objeto'] not in OBJ: err.append(f'{r["id"]} objeto {e["objeto"]}')
            for w in e.get('enfasis', []):
                if w.lower() not in e['dice'].lower(): err.append(f'{r["id"]} énfasis «{w}» no está en «{e["dice"]}»')
        seg = chk_retencion(m, r)
        rep[r['id']] = (len(es), sum(len(palabras(e['dice'])) for e in es), round(seg, 1))
        chk_texto(m, r, True)
    if len(set(tipos)) != len(tipos): err.append(f'{m}: tipos de gancho repetidos')
    c = b['carrusel']; chk_id(c['id'])
    if c['id'] != f'{m}-{mmdd}-c' or c['hora'] != '11:00': err.append(f'{m} carrusel id/hora')
    if not 6 <= len(c['laminas']) <= 8: err.append(f'{m} láminas {len(c["laminas"])}')
    if len(palabras(c['laminas'][0].get('titulo'))) > 9: err.append(f'{m} carrusel: la portada tiene {len(palabras(c["laminas"][0].get("titulo")))} palabras (máximo 9)')
    if c['laminas'][-1]['cuerpo'] != f'Escribinos {c["palabra"]} al WhatsApp.': err.append(f'{m} carrusel cierre')
    chk_texto(m, c, False)
    po = b['post']; chk_id(po['id'])
    if po['id'] != f'{m}-{mmdd}-p' or po['hora'] != '18:00': err.append(f'{m} post id/hora')
    if f'Escribinos {po["palabra"]} al WhatsApp' not in po['cuerpo']: err.append(f'{m} post cierre')
    chk_texto(m, po, False)
    hs = b['historias']
    for k, (h, hh) in enumerate(zip(hs, ['09:30', '19:30']), 1):
        chk_id(h['id'])
        if h['id'] != f'{m}-{mmdd}-h{k}' or h['hora'] != hh: err.append(f'{h["id"]} id/hora')
        if h['tipo'] not in ('pregunta', 'mito', 'te-paso', 'dato', 'encuesta'): err.append(f'{h["id"]} tipo')
        if not h['cuerpo'].endswith(f'Respondé esta historia o escribinos {h["palabra"]} al WhatsApp.'): err.append(f'{h["id"]} cierre')
        ops = h.get('opciones')
        if h['tipo'] == 'encuesta' and not ops: err.append(f'{h["id"]}: encuesta sin opciones')
        if ops is not None and (not 2 <= len(ops) <= 3 or any(len(palabras(o)) > 4 for o in ops)):
            err.append(f'{h["id"]}: opciones (2 o 3, de 4 palabras como máximo)')
    if len(hs) != 2: err.append(f'{m} historias')
    elif not any(h['tipo'] in ('encuesta', 'te-paso', 'pregunta') or h.get('opciones') for h in hs):
        err.append(f'{m}: ninguna historia pide respuesta (una tiene que ser encuesta, pregunta o te-paso)')
txt = json.dumps(d, ensure_ascii=False).lower()
for w in PROH:
    if w in txt: err.append(f'palabra prohibida: {w}')
for k, v in rep.items(): print(k, 'escenas', v[0], 'palabras', v[1], 'seg estimados', v[2])
if avisos: print('AVISOS (no frenan):', *avisos, sep='\n')
print('ERRORES:' if err else 'OK', *err, sep='\n')
sys.exit(1 if err else 0)
