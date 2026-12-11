# Objetos con sentido, en ilustración vectorial propia (sin fotos ni personas).
# Cada objeto se dibuja en un lienzo de 400 × 400 con estos colores:
#   P papel · P2 papel secundario · O contorno · I tinta de los detalles · A acento · B cuerpo de aparatos
# El modo «linea» (VITA sobre oscuro) imita el grabado dorado del logo: sin rellenos, solo trazo.
import re
import unicodedata

_N = [0]


def _uid():
    _N[0] += 1
    return f'o{_N[0]}'


DIBUJOS = {
 'telegrama': '''
<g transform="rotate(-7 200 200)">
 <rect x="70" y="58" width="262" height="304" rx="6" fill="{P}" stroke="{O}" stroke-width="6"/>
 <rect x="70" y="58" width="262" height="48" fill="{P2}" stroke="{O}" stroke-width="6"/>
 <path d="M96 82 H200" stroke="{I}" stroke-width="7" stroke-linecap="round"/>
 <circle cx="300" cy="82" r="11" fill="{A}"/>
 <rect x="96" y="128" width="210" height="28" rx="3" fill="{P2}" stroke="{I}" stroke-width="3"/>
 <path d="M108 142 H294" stroke="{I}" stroke-width="5" stroke-dasharray="16 9" stroke-linecap="round"/>
 <rect x="96" y="170" width="210" height="28" rx="3" fill="{P2}" stroke="{I}" stroke-width="3"/>
 <path d="M108 184 H262" stroke="{I}" stroke-width="5" stroke-dasharray="22 9" stroke-linecap="round"/>
 <rect x="96" y="212" width="160" height="28" rx="3" fill="{P2}" stroke="{I}" stroke-width="3"/>
 <path d="M108 226 H240" stroke="{I}" stroke-width="5" stroke-dasharray="12 9" stroke-linecap="round"/>
 <path d="M96 276 H214 M96 300 H190" stroke="{I}" stroke-width="4" stroke-linecap="round" opacity=".55"/>
 <circle cx="272" cy="300" r="36" fill="none" stroke="{A}" stroke-width="5"/>
 <circle cx="272" cy="300" r="26" fill="none" stroke="{A}" stroke-width="2.5"/>
 <path d="M256 300 H288 M272 284 V316" stroke="{A}" stroke-width="4" stroke-linecap="round"/>
</g>''',
 'contrato': '''
<g transform="rotate(5 200 200)">
 <rect x="84" y="46" width="236" height="312" rx="8" fill="{P}" stroke="{O}" stroke-width="6"/>
 <path d="M112 96 H246" stroke="{I}" stroke-width="9" stroke-linecap="round"/>
 <path d="M112 138 H292 M112 162 H292 M112 186 H292 M112 210 H292 M112 234 H240" stroke="{I}" stroke-width="4" stroke-linecap="round" opacity=".5"/>
 <path d="M112 312 H232" stroke="{I}" stroke-width="3" stroke-linecap="round"/>
 <path d="M114 300 C126 268 140 322 152 292 S178 276 188 300 S212 290 226 296" fill="none" stroke="{A}" stroke-width="5" stroke-linecap="round"/>
 <circle cx="276" cy="298" r="24" fill="{A}"/>
 <circle cx="276" cy="298" r="15" fill="none" stroke="{P}" stroke-width="3"/>
</g>
<g transform="rotate(34 312 250)">
 <rect x="298" y="120" width="26" height="176" rx="8" fill="{B}" stroke="{O}" stroke-width="5"/>
 <rect x="298" y="120" width="26" height="34" rx="8" fill="{A}"/>
 <path d="M298 296 L311 334 L324 296 Z" fill="{P2}" stroke="{O}" stroke-width="5" stroke-linejoin="round"/>
</g>''',
 'recibo': '''
<path d="M108 36 H292 V352 L273 337 L254 352 L235 337 L216 352 L197 337 L178 352 L159 337 L140 352 L121 337 L108 348 Z" fill="{P}" stroke="{O}" stroke-width="6" stroke-linejoin="round"/>
<path d="M134 78 H266" stroke="{I}" stroke-width="10" stroke-linecap="round"/>
<path d="M134 104 H218" stroke="{I}" stroke-width="4" stroke-linecap="round" opacity=".5"/>
<path d="M134 146 H210 M134 182 H200 M134 218 H214 M134 254 H192" stroke="{I}" stroke-width="5" stroke-linecap="round" opacity=".55"/>
<path d="M238 146 H266 M238 182 H266 M238 218 H266 M238 254 H266" stroke="{I}" stroke-width="5" stroke-linecap="round"/>
<ellipse cx="252" cy="218" rx="38" ry="24" fill="none" stroke="{A}" stroke-width="6" transform="rotate(-8 252 218)"/>
<path d="M134 290 H266 M134 304 H266" stroke="{I}" stroke-width="3"/>''',
 'celular': '''
<ellipse cx="205" cy="378" rx="96" ry="10" fill="{S}" opacity=".35"/>
<rect x="116" y="26" width="178" height="344" rx="32" fill="{B}" stroke="{O}" stroke-width="6"/>
<rect x="130" y="58" width="150" height="292" rx="16" fill="{P}"/>
<rect x="183" y="38" width="44" height="9" rx="4.5" fill="{P2}"/>
<rect x="144" y="78" width="92" height="34" rx="14" fill="{P2}"/>
<rect x="176" y="124" width="92" height="34" rx="14" fill="{A}"/>
<rect x="144" y="170" width="112" height="52" rx="14" fill="{P2}"/>
<rect x="200" y="234" width="68" height="34" rx="14" fill="{A}"/>
<rect x="144" y="306" width="122" height="28" rx="14" fill="none" stroke="{I}" stroke-width="3" opacity=".6"/>
<circle cx="292" cy="40" r="27" fill="{A}" stroke="{P}" stroke-width="7"/>
<path d="M281 40 H303" stroke="{P}" stroke-width="6" stroke-linecap="round"/>''',
 'llave': '''
<ellipse cx="205" cy="376" rx="92" ry="10" fill="{S}" opacity=".35"/>
<g transform="rotate(-30 200 210)">
 <circle cx="200" cy="64" r="36" fill="none" stroke="{O}" stroke-width="10"/>
 <rect x="148" y="98" width="104" height="156" rx="46" fill="{B}" stroke="{O}" stroke-width="6"/>
 <circle cx="200" cy="142" r="15" fill="{P2}"/>
 <rect x="183" y="174" width="34" height="15" rx="7.5" fill="{A}"/>
 <circle cx="200" cy="216" r="11" fill="{P2}"/>
 <path d="M185 254 H215 V336 L206 344 V324 H199 V356 L191 364 L185 356 Z" fill="{P2}" stroke="{O}" stroke-width="5" stroke-linejoin="round"/>
</g>''',
 'auto': '''
<ellipse cx="204" cy="300" rx="176" ry="13" fill="{S}" opacity=".35"/>
<path d="M38 250 V222 Q38 206 56 202 L108 190 L150 140 Q160 128 178 128 H262 Q280 128 292 140 L332 190 L352 196 Q368 201 368 216 V250 Q368 262 356 262 H50 Q38 262 38 250 Z" fill="{B}" stroke="{O}" stroke-width="6" stroke-linejoin="round"/>
<path d="M160 188 L178 150 H222 V188 Z" fill="{P}"/>
<path d="M234 188 V150 H262 Q270 150 276 158 L298 188 Z" fill="{P}"/>
<path d="M58 222 H350" stroke="{P2}" stroke-width="3" opacity=".7"/>
<rect x="346" y="208" width="20" height="11" rx="4" fill="{A}"/>
<circle cx="110" cy="262" r="35" fill="{O}"/><circle cx="110" cy="262" r="14" fill="{P2}"/>
<circle cx="298" cy="262" r="35" fill="{O}"/><circle cx="298" cy="262" r="14" fill="{P2}"/>''',
 'calendario': '''
<rect x="68" y="78" width="264" height="254" rx="20" fill="{P}" stroke="{O}" stroke-width="6"/>
<path d="M68 98 Q68 78 88 78 H312 Q332 78 332 98 V140 H68 Z" fill="{B}" stroke="{O}" stroke-width="6"/>
<rect x="124" y="56" width="16" height="46" rx="8" fill="{P2}" stroke="{O}" stroke-width="4"/>
<rect x="260" y="56" width="16" height="46" rx="8" fill="{P2}" stroke="{O}" stroke-width="4"/>
<g fill="{P2}">
 <rect x="98" y="164" width="36" height="30" rx="6"/><rect x="152" y="164" width="36" height="30" rx="6"/><rect x="206" y="164" width="36" height="30" rx="6"/><rect x="260" y="164" width="36" height="30" rx="6"/>
 <rect x="98" y="214" width="36" height="30" rx="6"/><rect x="152" y="214" width="36" height="30" rx="6"/><rect x="260" y="214" width="36" height="30" rx="6"/>
 <rect x="98" y="264" width="36" height="30" rx="6"/><rect x="152" y="264" width="36" height="30" rx="6"/><rect x="206" y="264" width="36" height="30" rx="6"/>
</g>
<rect x="206" y="214" width="36" height="30" rx="6" fill="{A}"/>
<circle cx="224" cy="229" r="34" fill="none" stroke="{A}" stroke-width="5"/>''',
 'reloj': '''
<circle cx="112" cy="92" r="34" fill="{P2}" stroke="{O}" stroke-width="6"/>
<circle cx="288" cy="92" r="34" fill="{P2}" stroke="{O}" stroke-width="6"/>
<circle cx="200" cy="214" r="140" fill="{P}" stroke="{O}" stroke-width="8"/>
<g stroke="{I}" stroke-width="6" stroke-linecap="round">
 <path d="M200 92 V112 M200 316 V336 M78 214 H98 M302 214 H322"/>
</g>
<path d="M200 214 V128" stroke="{I}" stroke-width="10" stroke-linecap="round"/>
<path d="M200 214 L268 252" stroke="{A}" stroke-width="9" stroke-linecap="round"/>
<circle cx="200" cy="214" r="13" fill="{I}"/>''',
 'credencial': '''
<ellipse cx="204" cy="336" rx="150" ry="10" fill="{S}" opacity=".35"/>
<g transform="rotate(-8 200 200)">
 <rect x="48" y="104" width="304" height="196" rx="22" fill="{P}" stroke="{O}" stroke-width="6"/>
 <path d="M48 126 Q48 104 70 104 H330 Q352 104 352 126 V156 H48 Z" fill="{B}"/>
 <rect x="84" y="186" width="76" height="76" rx="14" fill="{P2}"/>
 <path d="M122 202 V246 M100 224 H144" stroke="{A}" stroke-width="12" stroke-linecap="round"/>
 <path d="M184 196 H318" stroke="{I}" stroke-width="9" stroke-linecap="round"/>
 <path d="M184 226 H292 M184 252 H262" stroke="{I}" stroke-width="5" stroke-linecap="round" opacity=".55"/>
 <rect x="292" y="118" width="40" height="24" rx="6" fill="{A}"/>
</g>''',
 'ticket': '''
<ellipse cx="204" cy="372" rx="110" ry="10" fill="{S}" opacity=".35"/>
<path d="M92 40 H308 V356 H92 Z" fill="{P}" stroke="{O}" stroke-width="6" stroke-linejoin="round"/>
<circle cx="200" cy="66" r="9" fill="none" stroke="{I}" stroke-width="4"/>
<path d="M118 104 H252" stroke="{I}" stroke-width="10" stroke-linecap="round"/>
<g stroke="{I}" stroke-linecap="round">
 <path d="M118 146 H206 M118 176 H190 M118 206 H214 M118 236 H182" stroke-width="5" opacity=".5"/>
 <path d="M244 146 H282 M250 176 H282 M240 206 H282 M254 236 H282" stroke-width="5"/>
</g>
<path d="M118 266 H282" stroke="{I}" stroke-width="3" stroke-dasharray="8 8"/>
<path d="M118 302 H188" stroke="{I}" stroke-width="10" stroke-linecap="round"/>
<path d="M222 302 H282" stroke="{A}" stroke-width="12" stroke-linecap="round"/>
<path d="M222 322 H282 M222 332 H282" stroke="{A}" stroke-width="3"/>''',
 'casco': '''
<ellipse cx="200" cy="300" rx="150" ry="11" fill="{S}" opacity=".35"/>
<path d="M88 252 A112 112 0 0 1 312 252 Z" fill="{A}" stroke="{O}" stroke-width="6" stroke-linejoin="round"/>
<rect x="180" y="136" width="40" height="116" rx="8" fill="{P2}" stroke="{O}" stroke-width="5"/>
<rect x="58" y="246" width="284" height="32" rx="16" fill="{B}" stroke="{O}" stroke-width="6"/>''',
 'grafico': '''
<rect x="56" y="52" width="296" height="296" rx="24" fill="{P}" stroke="{O}" stroke-width="6"/>
<path d="M92 302 H318" stroke="{I}" stroke-width="4" stroke-linecap="round" opacity=".5"/>
<rect x="104" y="236" width="42" height="66" rx="6" fill="{P2}"/>
<rect x="166" y="206" width="42" height="96" rx="6" fill="{P2}"/>
<rect x="228" y="164" width="42" height="138" rx="6" fill="{P2}"/>
<path d="M100 220 L168 178 L222 192 L300 104" fill="none" stroke="{A}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M266 102 H302 V138" fill="none" stroke="{A}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>''',
 'velocimetro': '''
<path d="M66 272 A134 134 0 0 1 334 272" fill="none" stroke="{P2}" stroke-width="28" stroke-linecap="round"/>
<path d="M66 272 A134 134 0 0 1 300 182" fill="none" stroke="{A}" stroke-width="28" stroke-linecap="round"/>
<g stroke="{O}" stroke-width="6" stroke-linecap="round"><path d="M200 112 V132 M88 182 L104 194 M312 182 L296 194"/></g>
<path d="M200 272 L286 186" stroke="{O}" stroke-width="10" stroke-linecap="round"/>
<circle cx="200" cy="272" r="20" fill="{O}"/>''',
 'sobre': '''
<ellipse cx="204" cy="322" rx="150" ry="10" fill="{S}" opacity=".35"/>
<rect x="58" y="110" width="284" height="194" rx="12" fill="{P}" stroke="{O}" stroke-width="6"/>
<path d="M60 116 L200 218 L340 116" fill="{P2}" stroke="{O}" stroke-width="6" stroke-linejoin="round"/>
<circle cx="200" cy="216" r="28" fill="{A}"/>
<circle cx="200" cy="216" r="17" fill="none" stroke="{P}" stroke-width="3"/>''',
 'lupa': '''
<path d="M246 246 L334 334" stroke="{O}" stroke-width="34" stroke-linecap="round"/>
<circle cx="168" cy="168" r="100" fill="{P}" stroke="{O}" stroke-width="16"/>
<path d="M118 134 A60 60 0 0 1 166 106" fill="none" stroke="{A}" stroke-width="9" stroke-linecap="round"/>
<path d="M120 178 H214 M120 204 H190" stroke="{I}" stroke-width="7" stroke-linecap="round" opacity=".6"/>''',
 'lista': '''
<rect x="70" y="40" width="260" height="320" rx="18" fill="{P}" stroke="{O}" stroke-width="6"/>
<rect x="150" y="24" width="100" height="40" rx="12" fill="{B}" stroke="{O}" stroke-width="5"/>
<g stroke-linecap="round" stroke-linejoin="round" fill="none">
 <path d="M102 118 L116 132 L140 106" stroke="{A}" stroke-width="9"/>
 <path d="M102 188 L116 202 L140 176" stroke="{A}" stroke-width="9"/>
 <rect x="102" y="244" width="36" height="36" rx="8" stroke="{I}" stroke-width="5"/>
 <path d="M164 120 H298 M164 190 H284 M164 262 H290" stroke="{I}" stroke-width="7" opacity=".6"/>
</g>''',
}

# Palabras que eligen el objeto cuando la pieza no lo indica (sin tildes, en minúscula).
CLAVES = [
    ('telegrama', 'telegrama'), ('carta documento', 'sobre'), ('despid', 'telegrama'), ('intimac', 'sobre'),
    ('recibo', 'recibo'), ('sueldo', 'recibo'), ('aporte', 'recibo'), ('liquidacion', 'recibo'),
    ('firm', 'contrato'), ('contrato', 'contrato'), ('acuerdo', 'contrato'),
    ('llave', 'llave'), ('retir', 'llave'), ('entrega', 'llave'),
    ('presupuesto', 'ticket'), ('precio', 'ticket'), ('cuota', 'ticket'), ('flete', 'ticket'),
    ('whatsapp', 'celular'), ('chat', 'celular'), ('mensaje', 'celular'), ('respond', 'celular'), ('foto', 'celular'),
    ('casco', 'casco'), ('art ', 'casco'), ('laboral', 'casco'),
    ('choc', 'auto'), ('0 km', 'auto'), ('usado', 'auto'), (' auto ', 'auto'), (' autos ', 'auto'), ('patente', 'auto'),
    ('prepaga', 'credencial'), ('obra social', 'credencial'), ('cartilla', 'credencial'), ('credencial', 'credencial'),
    ('plazo', 'calendario'), ('vence', 'calendario'), ('por ano', 'calendario'), ('anos', 'calendario'), ('dias', 'calendario'),
    ('hora', 'reloj'), ('tarde', 'reloj'), ('demora', 'reloj'),
    ('venta', 'grafico'), ('seguidores', 'grafico'), ('publicidad', 'grafico'),
    ('revis', 'lupa'), ('mira', 'lupa'),
]

DEFECTO = {'vita': 'contrato', 'mkt': 'celular', 'cob': 'credencial', 'autos': 'llave'}


def plano(s):
    s = unicodedata.normalize('NFD', s or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[*«»"]', '', s)


def elegir(marca, *textos, pedido=None):
    if pedido in DIBUJOS:
        return pedido
    t = ' ' + plano(' '.join(x for x in textos if x)) + ' '
    for clave, obj in CLAVES:
        if clave in t:
            return obj
    return DEFECTO.get(marca, 'contrato')


ROTA = {'vita': ['contrato', 'telegrama', 'calendario', 'recibo', 'sobre', 'lupa'],
        'mkt': ['celular', 'grafico', 'reloj', 'lista', 'lupa'],
        'cob': ['credencial', 'recibo', 'lupa', 'calendario', 'celular'],
        'autos': ['llave', 'ticket', 'auto', 'velocimetro', 'calendario']}


def candidatos(marca, *textos, pedido=None):
    """Todos los objetos que le corresponden al texto, en orden de preferencia, y después la rotación de la
    marca: sirve para no repetir la misma ilustración en dos láminas del mismo carrusel."""
    if pedido in DIBUJOS:
        return [pedido]
    t = ' ' + plano(' '.join(x for x in textos if x)) + ' '
    out = []
    for clave, obj in CLAVES:
        if clave in t and obj not in out:
            out.append(obj)
    for o in [DEFECTO.get(marca, 'contrato')] + ROTA.get(marca, []):
        if o not in out and o in DIBUJOS:
            out.append(o)
    return out


def svg(nombre, pal):
    cuerpo = DIBUJOS.get(nombre, DIBUJOS['contrato'])
    for k in ('P2', 'P', 'O', 'I', 'A', 'B', 'S'):
        cuerpo = cuerpo.replace('{' + k + '}', pal.get(k, 'none'))
    return f'<svg viewBox="0 0 400 400" width="100%" height="100%" aria-hidden="true">{cuerpo}</svg>'


# Escena de dolor: el objeto principal con lo que lo vuelve urgente (el plazo, la hora, el costo que se suma).
SEGUNDO = {
    'telegrama': 'calendario', 'contrato': 'calendario', 'recibo': 'credencial', 'credencial': 'recibo',
    'celular': 'reloj', 'grafico': 'celular', 'ticket': 'auto', 'auto': 'ticket', 'llave': 'ticket',
    'casco': 'calendario', 'calendario': 'reloj', 'reloj': 'celular', 'lupa': 'contrato', 'sobre': 'calendario',
    'lista': 'reloj', 'velocimetro': 'ticket',
}


def _pinta(cuerpo, pal):
    for k in ('P2', 'P', 'O', 'I', 'A', 'B', 'S'):
        cuerpo = cuerpo.replace('{' + k + '}', pal.get(k, 'none'))
    return cuerpo


def svg_escena(nombre, pal):
    """Dos objetos compuestos, una mano que toca el principal y una señal de alerta: se lee como una situación
    en curso (alguien hace algo), no como un ícono."""
    a = DIBUJOS.get(nombre, DIBUJOS['contrato'])
    b = DIBUJOS.get(SEGUNDO.get(nombre, 'reloj'), DIBUJOS['reloj'])
    acc = pal.get('A', '#D4AF37')
    fondo = pal.get('X', '#FFFFFF')
    alerta = (f'<g transform="translate(318 92)"><circle r="34" fill="{acc}"/>'
              f'<path d="M0 -17 V5" stroke="{fondo}" stroke-width="8" stroke-linecap="round"/>'
              f'<circle cy="17" r="5" fill="{fondo}"/></g>'
              f'<path d="M352 40 L370 24 M364 70 L388 66 M330 30 L334 8" stroke="{acc}" stroke-width="5" stroke-linecap="round"/>')
    # Tercer elemento con acción: una mano que entra desde abajo y toca el objeto principal (con ondas de toque).
    mano = (f'<g transform="translate(308 318) rotate(-36) scale(.72)">'
            f'<g stroke="{acc}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9">'
            f'<path d="M-20 -146 A26 26 0 0 1 20 -146"/><path d="M-34 -160 A44 44 0 0 1 34 -160"/></g>'
            f'<rect x="-46" y="52" width="92" height="40" rx="8" fill="{{P2}}" stroke="{{O}}" stroke-width="6"/>'
            f'<rect x="-48" y="30" width="96" height="26" rx="7" fill="{acc}" stroke="{{O}}" stroke-width="6"/>'
            f'<path d="M-40 34 V-30 Q-40 -50 -20 -50 H24 Q44 -50 44 -30 V34 Z" fill="{{P}}" stroke="{{O}}" stroke-width="6" stroke-linejoin="round"/>'
            f'<rect x="-15" y="-124" width="30" height="88" rx="15" fill="{{P}}" stroke="{{O}}" stroke-width="6"/>'
            f'<path d="M-40 -6 Q-64 -14 -62 -36 Q-60 -52 -42 -44" fill="{{P}}" stroke="{{O}}" stroke-width="6" stroke-linejoin="round"/>'
            f'<path d="M16 -50 V-24 M30 -48 V-24" stroke="{{O}}" stroke-width="4" stroke-linecap="round" opacity=".55"/></g>')
    cuerpo = (f'<g transform="translate(-6 -2) scale(.56) rotate(-9 200 200)" opacity=".92">{b}</g>'
              f'<g transform="translate(92 78) scale(.78)">{a}</g>' + mano + alerta)
    return f'<svg viewBox="0 0 400 400" width="100%" height="100%" aria-hidden="true">{_pinta(cuerpo, pal)}</svg>'
