#!/usr/bin/env python3
"""Motor de piezas fijas v2: carrusel, post e historias de las 4 marcas.

Uso:  python3 docs/redes/diario/motor/estaticos.py <plan.json> [marca]
      marca: vita | mkt | cob | autos (sin marca, todas las del plan)

Lee `carrusel`, `post` e `historias` de cada marca del plan y deja en `<carpeta del plan>/salida/`:
  <id>-1.png … <id>-N.png  carrusel, 1080 × 1350
  <id>.png                 post, 1080 × 1350
  <id>.png                 cada historia, 1080 × 1920
y en `<carpeta del plan>/revision/` la hoja a tamaño de teléfono y el informe de la revisión automática.
Detalle y convenciones del texto: ESTATICOS.md.
"""
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
REC = os.path.join(AQUI, 'recursos-estaticos')
sys.path.insert(0, REC)
import objetos  # noqa: E402

RAIZ = os.path.abspath(os.path.join(AQUI, '..', '..', '..', '..'))
LOGOS = os.path.join(RAIZ, '.claude', 'referencias', 'redes', 'logos')

W, H_CAR, H_HIS = 1080, 1350, 1920
M = 88  # margen lateral

# ───────────────────────── Marcas ─────────────────────────
TEMAS = {
    'vita': dict(
        logo='vita.png', rail_logo=100, rail_nombre='VITA Abogados', his_logo=150,
        tf='"Playfair Display"', tw=500, tcase='none', tls='-0.012em', tlh=1.05, t=112, stretch='100%',
        bf='Manrope', bw=500,
        osc_bg='radial-gradient(130% 85% at 12% 0%, #1E3676 0%, #112250 44%, #0E1218 100%)',
        cla_bg='radial-gradient(120% 80% at 85% 0%, #FBFAF7 0%, #F5F4F0 50%, #ECE9E0 100%)',
        osc_txt='#F5F4F0', osc_sub='rgba(245,244,240,.86)', osc_acc='#D4AF37', osc_lin='#C1AE7A',
        cla_txt='#112250', cla_sub='#3A3E44', cla_acc='#3B507D', cla_lin='#C1AE7A',
        em_osc='color:#D4AF37;font-style:italic', em_cla='color:#3B507D;font-style:italic',
        num_style='font-style:italic;color:transparent;-webkit-text-stroke:3px #D4AF37',
        pal_osc=dict(P='rgba(212,175,55,.07)', P2='rgba(212,175,55,.16)', O='#D4AF37', I='#D4AF37', A='#D4AF37', B='rgba(212,175,55,.07)', S='none', X='#112250'),
        pal_cla=dict(P='#FFFFFF', P2='#E7E2CE', O='#112250', I='#3B507D', A='#D4AF37', B='#112250', S='#112250', X='#112250'),
        his_fondo='osc', sitio='estudiojuridicovita.com',
    ),
    'mkt': dict(
        logo='marketing.png', rail_logo=50, rail_nombre='', his_logo=60,
        tf='Outfit', tw=700, tcase='none', tls='-0.035em', tlh=0.98, t=112, stretch='100%',
        bf='Manrope', bw=500,
        osc_bg='radial-gradient(rgba(255,231,208,.075) 1.7px, transparent 1.9px) 0 0/34px 34px, radial-gradient(90% 70% at 100% 0%, #2A2420 0%, #1B1B1B 60%)',
        cla_bg='radial-gradient(rgba(93,73,61,.10) 1.7px, transparent 1.9px) 0 0/34px 34px, linear-gradient(160deg, #FFEBD8 0%, #FFE7D0 55%, #F9DCC1 100%)',
        osc_txt='#FFE7D0', osc_sub='rgba(255,231,208,.84)', osc_acc='#FC6E20', osc_lin='#FC6E20',
        cla_txt='#1B1B1B', cla_sub='#4A3B31', cla_acc='#1B1B1B', cla_lin='#FC6E20',
        em_osc='color:#FC6E20;font-style:normal',
        em_cla='font-style:normal;color:#1B1B1B;background:linear-gradient(transparent 70%, #FC6E20 70%, #FC6E20 92%, transparent 92%);-webkit-box-decoration-break:clone;box-decoration-break:clone',
        num_style='color:#FC6E20',
        pal_osc=dict(P='#FFE7D0', P2='#C9AC93', O='#FFE7D0', I='#5D493D', A='#FC6E20', B='#323232', S='#000000', X='#1B1B1B'),
        pal_cla=dict(P='#FFFFFF', P2='#C9AC93', O='#1B1B1B', I='#5D493D', A='#FC6E20', B='#1B1B1B', S='#5D493D', X='#1B1B1B'),
        his_fondo='alterna', sitio='kocosmkt.com',
    ),
    'cob': dict(
        logo='coberturas.png', rail_logo=72, rail_nombre='', his_logo=104,
        tf='Manrope', tw=800, tcase='none', tls='-0.03em', tlh=1.02, t=100, stretch='100%',
        bf='Manrope', bw=500,
        osc_bg='url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'72\' height=\'72\'><path d=\'M36 30v12M30 36h12\' stroke=\'%238EB69B\' stroke-opacity=\'.16\' stroke-width=\'2.4\' stroke-linecap=\'round\'/></svg>") 0 0/72px 72px, radial-gradient(110% 80% at 0% 0%, #0A5550 0%, #003D3B 55%, #022E2C 100%)',
        cla_bg='url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'72\' height=\'72\'><path d=\'M36 30v12M30 36h12\' stroke=\'%23235347\' stroke-opacity=\'.10\' stroke-width=\'2.4\' stroke-linecap=\'round\'/></svg>") 0 0/72px 72px, linear-gradient(170deg, #E6F5E9 0%, #DAF1DE 55%, #CFE8D5 100%)',
        osc_txt='#FFFFFF', osc_sub='rgba(255,255,255,.88)', osc_acc='#8EB69B', osc_lin='#8EB69B',
        cla_txt='#0B2B26', cla_sub='#2B4740', cla_acc='#235347', cla_lin='#235347',
        em_osc='color:#8EB69B;font-style:normal',
        em_cla='font-style:normal;color:#0B2B26;background:linear-gradient(transparent 70%, #8EB69B 70%, #8EB69B 92%, transparent 92%);-webkit-box-decoration-break:clone;box-decoration-break:clone',
        num_style='color:#8EB69B',
        pal_osc=dict(P='#FFFFFF', P2='#D5E6DA', O='#DAF1DE', I='#235347', A='#8EB69B', B='#235347', S='#000000', X='#003D3B'),
        pal_cla=dict(P='#FFFFFF', P2='#D5E6DA', O='#0B2B26', I='#235347', A='#235347', B='#003D3B', S='#0B2B26', X='#FFFFFF'),
        his_fondo='cla', sitio='comparatuobrasocial.com',
    ),
    'autos': dict(
        logo='autos.png', rail_logo=88, rail_nombre='', his_logo=130,
        tf='Archivo', tw=800, tcase='uppercase', tls='-0.01em', tlh=0.96, t=100, stretch='100%',
        bf='"Plus Jakarta Sans"', bw=500,
        osc_bg='linear-gradient(118deg, transparent 52%, rgba(32,124,207,.20) 52%, rgba(32,124,207,.20) 53.2%, transparent 53.2%, transparent 56%, rgba(78,155,228,.10) 56%, rgba(78,155,228,.10) 62%, transparent 62%), radial-gradient(90% 70% at 100% 100%, #0B2A78 0%, #020C47 45%, #000521 100%)',
        cla_bg='linear-gradient(118deg, transparent 60%, rgba(14,78,178,.07) 60%, rgba(14,78,178,.07) 72%, transparent 72%), linear-gradient(180deg, #FFFFFF 0%, #EEF3FA 100%)',
        osc_txt='#FFFFFF', osc_sub='rgba(255,255,255,.86)', osc_acc='#4E9BE4', osc_lin='#207CCF',
        cla_txt='#000521', cla_sub='#2A3552', cla_acc='#0E4EB2', cla_lin='#207CCF',
        em_osc='color:#4E9BE4;font-style:normal', em_cla='color:#0E4EB2;font-style:normal',
        num_style='color:transparent;-webkit-text-stroke:4px #4E9BE4;font-style:italic',
        pal_osc=dict(P='#FFFFFF', P2='#4E9BE4', O='#FFFFFF', I='#011F65', A='#207CCF', B='#0E4EB2', S='#000000', X='#FFFFFF'),
        pal_cla=dict(P='#FFFFFF', P2='#C9DBF2', O='#000521', I='#0E4EB2', A='#207CCF', B='#011F65', S='#011F65', X='#FFFFFF'),
        his_fondo='osc', sitio='autoskocos.com',
    ),
}

FUENTES = '''
@font-face{font-family:"Playfair Display";font-weight:400 900;src:url(fuentes/playfair-display-normal-latin-61a963.woff2)}
@font-face{font-family:"Playfair Display";font-weight:400 900;src:url(fuentes/playfair-display-normal-latin-ext-ca7410.woff2);unicode-range:U+0100-024F,U+1E00-1EFF}
@font-face{font-family:"Playfair Display";font-style:italic;font-weight:400 900;src:url(fuentes/playfair-display-italic-latin-d14361.woff2)}
@font-face{font-family:"Playfair Display";font-style:italic;font-weight:400 900;src:url(fuentes/playfair-display-italic-latin-ext-2d6d99.woff2);unicode-range:U+0100-024F,U+1E00-1EFF}
@font-face{font-family:Manrope;font-weight:200 800;src:url(fuentes/manrope-normal-latin-58ee19.woff2)}
@font-face{font-family:Manrope;font-weight:200 800;src:url(fuentes/manrope-normal-latin-ext-59b5f9.woff2);unicode-range:U+0100-024F,U+1E00-1EFF}
@font-face{font-family:Archivo;font-weight:100 900;font-stretch:62% 125%;src:url(fuentes/archivo-normal-latin-2d6953.woff2)}
@font-face{font-family:Archivo;font-weight:100 900;font-stretch:62% 125%;src:url(fuentes/archivo-normal-latin-ext-594978.woff2);unicode-range:U+0100-024F,U+1E00-1EFF}
@font-face{font-family:"Plus Jakarta Sans";font-weight:200 800;src:url(fuentes/plus-jakarta-sans-normal-latin-d4d84d.woff2)}
@font-face{font-family:"Plus Jakarta Sans";font-weight:200 800;src:url(fuentes/plus-jakarta-sans-normal-latin-ext-5d8873.woff2);unicode-range:U+0100-024F,U+1E00-1EFF}
@font-face{font-family:Outfit;font-weight:100 900;src:url(fuentes/outfit-normal-latin-973124.woff2)}
@font-face{font-family:Outfit;font-weight:100 900;src:url(fuentes/outfit-normal-latin-ext-feaf43.woff2);unicode-range:U+0100-024F,U+1E00-1EFF}
'''

GRANO = ("url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'>"
         "<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/>"
         "<feColorMatrix values='0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .55 0'/></filter>"
         "<rect width='100%' height='100%' filter='url(%23n)'/></svg>\")")


def css(m):
    t = TEMAS[m]
    return FUENTES + f'''
*{{box-sizing:border-box;margin:0;padding:0}}
body{{background:#666;width:1160px;padding:40px;display:flex;flex-direction:column;gap:40px}}
.ab{{position:relative;overflow:hidden;width:{W}px;flex:none;-webkit-font-smoothing:antialiased;font-kerning:normal;font-feature-settings:"kern","liga"}}
.ab::after{{content:"";position:absolute;inset:0;background:{GRANO};opacity:.10;mix-blend-mode:overlay;pointer-events:none}}
.carrusel,.post{{height:{H_CAR}px}} .historia{{height:{H_HIS}px}}
.osc{{background:{t["osc_bg"]};color:{t["osc_txt"]}}}
.cla{{background:{t["cla_bg"]};color:{t["cla_txt"]}}}
.z{{position:absolute;display:flex;flex-direction:column}}
.z>.c{{flex:none;display:flex;flex-direction:column;width:100%}}
.v-top{{justify-content:flex-start}} .v-center{{justify-content:center}} .v-bottom{{justify-content:flex-end}}
.t{{font-family:{t["tf"]};font-weight:{t["tw"]};line-height:{t["tlh"]};letter-spacing:{t["tls"]};text-transform:{t["tcase"]};font-stretch:{t["stretch"]};text-wrap:balance}}
.p{{font-family:{t["bf"]};font-weight:{t["bw"]};line-height:1.36;text-wrap:pretty}}
.p+.p{{margin-top:.55em}}
.osc .t{{color:{t["osc_txt"]}}} .cla .t{{color:{t["cla_txt"]}}}
.osc .p{{color:{t["osc_sub"]}}} .cla .p{{color:{t["cla_sub"]}}}
.osc em{{{t["em_osc"]}}} .cla em{{{t["em_cla"]}}}
.p b{{font-weight:700}} .osc .p b{{color:{t["osc_txt"]}}} .cla .p b{{color:{t["cla_txt"]}}}
.regla{{width:96px;height:4px;border-radius:2px;flex:none}}
.osc .regla{{background:{t["osc_lin"]}}} .cla .regla{{background:{t["cla_lin"]}}}
.fu{{font-family:{t["bf"]};font-weight:500;font-size:30px;line-height:1.3;margin-top:28px}}
.osc .fu{{color:{t["osc_sub"]}}} .cla .fu{{color:{t["cla_sub"]}}}
.llena>.c{{height:100%}} .llena>.c>*{{flex-shrink:0}} .llena .esp{{flex:1 1 0;flex-shrink:1}}
.obj{{position:absolute}} .obj.fl{{position:relative;flex:none}}
/* barra inferior: logo + avance */
.rail{{position:absolute;left:{M}px;right:{M}px;top:1200px;height:100px;display:flex;align-items:center;justify-content:space-between}}
.mca{{display:flex;align-items:center;gap:18px}}
.mca span{{font-family:{t["tf"]};font-weight:600;font-size:34px;letter-spacing:.01em}}
.osc .mca span{{color:{t["osc_txt"]}}} .cla .mca span{{color:{t["cla_txt"]}}}
.nav{{display:flex;align-items:center;gap:20px}}
.segs{{display:flex;gap:8px}} .segs i{{display:block;width:26px;height:5px;border-radius:3px}}
.osc .segs i{{background:{t["osc_txt"]};opacity:.28}} .cla .segs i{{background:{t["cla_txt"]};opacity:.22}}
.osc .segs i.on{{background:{t["osc_acc"]};opacity:1}} .cla .segs i.on{{background:{t["cla_lin"] if m != "mkt" else "#FC6E20"};opacity:1}}
.num{{font-family:{t["bf"]};font-weight:700;font-size:30px;font-variant-numeric:tabular-nums;letter-spacing:.02em}}
.osc .num{{color:{t["osc_txt"]}}} .cla .num{{color:{t["cla_txt"]}}}
.fle{{width:64px;height:64px;border-radius:50%;display:flex;align-items:center;justify-content:center}}
.osc .fle{{border:2.5px solid {t["osc_acc"]}}} .cla .fle{{border:2.5px solid {t["cla_lin"] if m != "mkt" else "#FC6E20"}}}
.osc .fle path{{stroke:{t["osc_acc"]}}} .cla .fle path{{stroke:{t["cla_acc"] if m != "mkt" else "#FC6E20"}}}
.ctapl{{font-family:{t["bf"]};font-weight:600;line-height:1.5;white-space:nowrap}}
.osc .ctapl{{color:{t["osc_txt"]}}} .cla .ctapl{{color:{t["cla_txt"]}}}
/* lista */
.li{{display:flex;flex-direction:column}}
.it{{display:flex;gap:30px;align-items:flex-start;padding:30px 0;border-top:1.5px solid}}
.it:last-child{{border-bottom:1.5px solid}}
.osc .it{{border-color:rgba(255,255,255,.16)}} .cla .it{{border-color:{"rgba(193,174,122,.55)" if m == "vita" else "rgba(0,0,0,.12)"}}}
.mk{{flex:none;width:44px;height:44px;margin-top:.12em}}
.itx{{font-family:{t["bf"]};font-weight:500;line-height:1.32;text-wrap:pretty}}
.osc .itx{{color:{t["osc_sub"]}}} .cla .itx{{color:{t["cla_sub"]}}}
.itx b{{font-weight:800}} .osc .itx b{{color:{t["osc_txt"]}}} .cla .itx b{{color:{t["cla_txt"]}}}
.dos .li{{display:grid;grid-template-columns:1fr 1fr;column-gap:44px}}
.dos .it:nth-last-child(2){{border-bottom:1.5px solid}}
.dos .it{{border-color:inherit}}
/* paso */
.numeral{{position:absolute;font-family:{t["tf"]};font-weight:{max(t["tw"], 600)};line-height:.8;letter-spacing:-.04em;{t["num_style"]}}}
/* contraste */
.cards{{display:flex;flex-direction:column;gap:26px}}
.card{{display:flex;gap:28px;align-items:flex-start;border-radius:26px;padding:38px 40px}}
.card .ic{{flex:none;width:54px;height:54px}}
.card .ctx{{font-family:{t["bf"]};line-height:1.32;text-wrap:pretty}}
.mal .ctx{{font-weight:500}} .bien .ctx{{font-weight:700}}
/* cierre */
.ctal{{font-family:{t["bf"]};font-weight:600;line-height:1.25}}
.osc .ctal{{color:{t["osc_sub"]}}} .cla .ctal{{color:{t["cla_sub"]}}}
.web{{font-family:{t["bf"]};font-weight:600;line-height:1.3;letter-spacing:.01em;margin-top:18px}}
.osc .web{{color:{t["osc_sub"]}}} .cla .web{{color:{t["cla_sub"]}}}
.pal{{align-self:flex-start;max-width:100%;font-family:{t["tf"]};line-height:1;white-space:nowrap;margin:24px 0}}
.palc{{display:inline-block;font-weight:800;border-radius:12px;padding:.08em .34em .12em}}
/* chat */
.ops{{display:flex;flex-direction:column;gap:22px;width:100%}}
.op{{display:flex;align-items:center;gap:30px;border-radius:30px;padding:26px 34px;border:3px solid}}
.op .opl{{flex:none;width:74px;height:74px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-family:{t["bf"]};font-weight:800;font-size:38px}}
.op .opt{{font-family:{t["bf"]};font-weight:700;line-height:1.15}}
.osc .op{{border-color:{t["osc_lin"]};background:rgba(255,255,255,.06)}} .cla .op{{border-color:{t["cla_lin"]};background:rgba(255,255,255,.7)}}
.osc .op .opt{{color:{t["osc_txt"]}}} .cla .op .opt{{color:{t["cla_txt"]}}}
.osc .op .opl{{background:{t["osc_acc"] if m != "mkt" else "#FC6E20"};color:{t["osc_bg_liso"] if "osc_bg_liso" in t else "#111"}}} .cla .op .opl{{background:{t["cla_txt"]};color:#fff}}
.opk{{font-family:{t["bf"]};font-weight:600;letter-spacing:.02em;margin-bottom:22px}} .osc .opk{{color:{t["osc_sub"]}}} .cla .opk{{color:{t["cla_sub"]}}}
.burbuja{{position:relative;align-self:flex-start;max-width:92%;border-radius:12px 40px 40px 40px;padding:40px 46px 34px}}
.burbuja .bt{{font-family:{t["bf"]};font-weight:600;line-height:1.3}}
.burbuja .bm{{display:flex;justify-content:flex-end;margin-top:12px}}
/* sin texto (para medir contraste contra el fondo real) */
.sin-texto *:not([data-deco]){{color:transparent!important;-webkit-text-stroke-color:transparent!important;text-decoration-color:transparent!important;text-shadow:none!important}}
.sin-obj .obj{{display:none}}
''' + EXTRA.get(m, '')


EXTRA = {
    'vita': '''
.marco{position:absolute;inset:34px;border:1.5px solid rgba(193,174,122,.55);pointer-events:none}
.marco::after{content:"";position:absolute;inset:9px;border:.8px solid rgba(193,174,122,.30)}
.cla .marco{border-color:rgba(193,174,122,.75)}
.mal{border:1.5px dashed rgba(59,80,125,.45);background:rgba(255,255,255,.55)} .mal .ctx{color:#4A4E55;text-decoration:line-through;text-decoration-color:rgba(59,80,125,.55);text-decoration-thickness:2px}
.bien{background:#112250;box-shadow:0 18px 40px -18px rgba(17,34,80,.55)} .bien .ctx{color:#F5F4F0}
.osc .mal{border-color:rgba(193,174,122,.45);background:rgba(255,255,255,.03)} .osc .mal .ctx{color:rgba(245,244,240,.78)}
.osc .bien{background:#F5F4F0} .osc .bien .ctx{color:#112250}
.palc{font-weight:600!important;letter-spacing:.06em;border:3px solid #D4AF37;outline:1.5px solid rgba(212,175,55,.5);outline-offset:8px;border-radius:2px!important;color:#F5F4F0;padding:.14em .42em .16em!important}
.cla .palc{color:#112250}
.burbuja{background:#F5F4F0;color:#112250} .cla .burbuja{background:#112250;color:#F5F4F0}
''',
    'mkt': '''
.mal{background:#323232} .mal .ctx{color:rgba(255,231,208,.78);text-decoration:line-through;text-decoration-color:#FC6E20;text-decoration-thickness:4px}
.bien{background:#FFE7D0;border:4px solid #FC6E20} .bien .ctx{color:#1B1B1B}
.cla .mal{background:rgba(27,27,27,.06)} .cla .mal .ctx{color:#5D493D}
.cla .bien{background:#1B1B1B;border-color:#FC6E20} .cla .bien .ctx{color:#FFE7D0}
.palc{background:#FC6E20;color:#1B1B1B;border-radius:34px 34px 34px 8px!important;letter-spacing:-.02em}
.burbuja{background:#FFE7D0;color:#1B1B1B} .cla .burbuja{background:#1B1B1B;color:#FFE7D0}
.bola{position:absolute;border-radius:50%;background:#FC6E20}
''',
    'cob': '''
.mal{background:rgba(255,255,255,.55);border:2px solid rgba(35,83,71,.25)} .mal .ctx{color:#2B4740;text-decoration:line-through;text-decoration-color:rgba(35,83,71,.6);text-decoration-thickness:3px}
.bien{background:#003D3B;box-shadow:0 18px 40px -18px rgba(0,61,59,.6)} .bien .ctx{color:#FFFFFF}
.osc .mal{background:rgba(255,255,255,.06);border-color:rgba(142,182,155,.35)} .osc .mal .ctx{color:rgba(255,255,255,.8)}
.osc .bien{background:#FFFFFF} .osc .bien .ctx{color:#0B2B26}
.palc{background:#FFFFFF;color:#003D3B;border-radius:28px!important}
.cla .palc{background:#003D3B;color:#FFFFFF}
.burbuja{background:#FFFFFF;color:#0B2B26} .osc .burbuja{background:#FFFFFF}
''',
    'autos': '''
.mal{background:rgba(255,255,255,.05);border:2px solid rgba(255,255,255,.16);border-radius:0!important;clip-path:polygon(0 0,100% 0,100% 100%,22px 100%,0 calc(100% - 22px))} .mal .ctx{color:rgba(255,255,255,.80);text-decoration:line-through;text-decoration-color:#4E9BE4;text-decoration-thickness:4px}
.bien{background:#FFFFFF;border-radius:0!important;clip-path:polygon(0 0,calc(100% - 34px) 0,100% 34px,100% 100%,0 100%)} .bien .ctx{color:#000521}
.cla .mal{background:rgba(0,5,33,.04);border-color:rgba(0,5,33,.14)} .cla .mal .ctx{color:#2A3552}
.cla .bien{background:#000521} .cla .bien .ctx{color:#FFFFFF}
.palc{background:#FFFFFF;color:#000521;border-radius:14px!important;border:5px solid #000521;outline:3px solid #FFFFFF;padding:.28em .4em .1em!important;position:relative;font-stretch:88%;letter-spacing:.04em}
.palc::before{content:"";position:absolute;left:0;right:0;top:0;height:.22em;background:#0E4EB2;border-radius:8px 8px 0 0}
.burbuja{background:#FFFFFF;color:#000521;border-radius:0!important;clip-path:polygon(0 0,calc(100% - 30px) 0,100% 30px,100% 100%,0 100%)}
''',
}


# ───────────────────────── Texto ─────────────────────────
def fmt(s):
    s = html.escape(s or '', quote=False)
    s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
    return re.sub(r'\*(.+?)\*', r'<em>\1</em>', s)


def tx(cls, texto, fs, mn, estilo='', tag='div'):
    return f'<{tag} class="{cls}" data-fs="{fs}" data-min="{mn}" style="font-size:{fs}px;{estilo}">{fmt(texto)}</{tag}>'


def parrafos(texto, fs, mn):
    partes = [p.strip() for p in re.split(r'\n+', texto or '') if p.strip()]
    return ''.join(tx('p', p, fs, mn) for p in partes)


def items(l):
    if l.get('items'):
        return [str(x).strip() for x in l['items'] if str(x).strip()]
    return [x.strip(' -•\t') for x in re.split(r'\n+', l.get('cuerpo') or '') if x.strip(' -•\t')]


def dos_partes(l):
    if l.get('mal') or l.get('bien'):
        return l.get('mal', ''), l.get('bien', '')
    partes = [x.strip() for x in re.split(r'\n+|\s\|\s', l.get('cuerpo') or '') if x.strip()]
    if len(partes) >= 2:
        return partes[0], ' '.join(partes[1:])
    return '', partes[0] if partes else ''


def zona(x, y, w, h, inner, v='top', nombre='zona', extra=''):
    return (f'<div class="z v-{v}" data-nombre="{nombre}" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px;{extra}">'
            f'<div class="c">{inner}</div></div>')


def crece(h, k=1.3):
    """La primera zona del bloque arranca con el texto k veces más grande y baja hasta que entra:
    con poco texto, la lámina se llena en vez de quedar con un hueco."""
    return h.replace('<div class="z ', f'<div data-crecer="{k}" class="z ', 1)


def obj(m, fondo, nombre, x=None, y=None, w=300, h=300, rot=0, flujo=False, sangrado=False, escena=False):
    t = TEMAS[m]
    pal = t['pal_osc'] if fondo == 'osc' else t['pal_cla']
    s = objetos.svg_escena(nombre, pal) if escena else objetos.svg(nombre, pal)
    pos = '' if flujo else f'left:{x}px;top:{y}px;'
    cls = 'obj fl' if flujo else 'obj'
    sg = ' data-sangrado' if sangrado else ''
    return f'<div class="{cls}" data-objeto{sg} style="{pos}width:{w}px;height:{h}px;transform:rotate({rot}deg)">{s}</div>'


def acento(m, fondo):
    t = TEMAS[m]
    if m == 'mkt':
        return '#FC6E20'
    return t['osc_acc'] if fondo == 'osc' else t['cla_acc']


def marcador(m, fondo):
    a = acento(m, fondo)
    if m == 'vita':
        return f'<svg class="mk" viewBox="0 0 44 44"><path d="M22 8 L34 22 L22 36 L10 22 Z" fill="none" stroke="{a}" stroke-width="2.6"/><path d="M22 16 L28 22 L22 28 L16 22 Z" fill="{a}"/></svg>'
    if m == 'mkt':
        return f'<svg class="mk" viewBox="0 0 44 44"><rect x="3" y="3" width="38" height="38" rx="10" fill="#FC6E20"/><path d="M12 22.5 L19 29 L32 15" fill="none" stroke="#1B1B1B" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    if m == 'cob':
        rel = '#FFFFFF' if fondo == 'osc' else '#FFFFFF'
        base = '#8EB69B' if fondo == 'osc' else '#235347'
        return f'<svg class="mk" viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" fill="{base}"/><path d="M12.5 22.5 L19 29 L31.5 16" fill="none" stroke="{rel if fondo == "cla" else "#003D3B"}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    return f'<svg class="mk" viewBox="0 0 44 44"><path d="M6 36 L22 8 H38 L22 36 Z" fill="{a}"/></svg>'


def icono_mal_bien(m, bien, fondo):
    if m == 'mkt':
        c = '#FC6E20'
    elif m == 'vita':
        c = '#D4AF37'
    elif m == 'cob':
        c = '#8EB69B'
    else:
        c = '#207CCF'
    if bien:
        return f'<svg class="ic" viewBox="0 0 54 54"><circle cx="27" cy="27" r="25" fill="{c}"/><path d="M15 28 L23.5 36 L39 19" fill="none" stroke="{"#1B1B1B" if m == "mkt" else ("#112250" if m == "vita" else ("#003D3B" if m == "cob" else "#FFFFFF"))}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    sub = TEMAS[m]['osc_sub'] if fondo == 'osc' else TEMAS[m]['cla_sub']
    return f'<svg class="ic" viewBox="0 0 54 54"><circle cx="27" cy="27" r="24" fill="none" stroke="{sub}" stroke-width="2.6" opacity=".8"/><path d="M19 19 L35 35 M35 19 L19 35" stroke="{sub}" stroke-width="4" stroke-linecap="round" opacity=".85"/></svg>'


def logo(m, h, extra=''):
    return f'<img class="lg" src="logos/{TEMAS[m]["logo"]}" style="height:{h}px;width:auto;{extra}">'


def rail(m, k=None, n=None, cta=None):
    t = TEMAS[m]
    nombre = f'<span>{t["rail_nombre"]}</span>' if t['rail_nombre'] else ''
    izq = f'<div class="mca">{logo(m, t["rail_logo"])}{nombre}</div>'
    if n is None:
        der = ''
    else:
        segs = ''.join(f'<i class="{"on" if i <= k else ""}"></i>' for i in range(1, n + 1))
        flecha = '' if k == n else '<div class="fle"><svg viewBox="0 0 40 40" width="34" height="34"><path d="M9 20 H30 M22 12 L30 20 L22 28" fill="none" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>'
        num = '' if k == 1 else f'<span class="num">{k}/{n}</span>'
        der = f'<div class="nav"><div class="segs">{segs}</div>{num}{flecha}</div>'
    return f'<div class="rail">{izq}{der}</div>'


def palabra_chip(m, palabra, fs=None):
    tam = f'font-size:{fs}px;' if fs else 'font-size:1.2em;'
    return f'<span class="pal" style="{tam}margin:0 .12em;display:inline-block;vertical-align:-.08em"><span class="palc">{html.escape(palabra.upper())}</span></span>'


def palabra_bloque(m, palabra, fs, mn):
    return (f'<div class="pal" data-fs="{fs}" data-min="{mn}" style="font-size:{fs}px">'
            f'<span class="palc">{html.escape(palabra.upper())}</span></div>')


def deco_fondo(m, fondo, formato, variante=0):
    if m == 'vita':
        return '<div class="marco"></div>'
    if m == 'mkt' and fondo == 'osc' and variante == 1 and formato != 'historia':
        return '<div class="bola" data-figura data-sangrado style="width:520px;height:520px;right:-260px;top:-260px;opacity:.95"></div>'
    return ''


def pieza(m, pid, formato, fondo, contenido, alt='', variante=0, smin=0.86):
    # alt: variantes para cuando el texto no entra ('dos' reparte en dos columnas, 'sin-obj' saca el objeto);
    # 'encima': el objeto se saca solo si un renglón lo pisa.
    toks = (alt or '').split()
    enc = ' data-encima="1"' if 'encima' in toks else ''
    alt = ' '.join(x for x in toks if x != 'encima')
    a = (f' data-alt="{alt}" data-smin="{smin}"' if alt else '') + enc
    return (f'<div class="ab {formato} {fondo} {m}" id="{pid}" data-formato="{formato}"{a}>'
            f'{deco_fondo(m, fondo, formato, variante)}{contenido}</div>')


# ───────────────────────── Láminas de carrusel y post ─────────────────────────
WEB = {'vita': 'estudiojuridicovita.com', 'mkt': 'kocosmkt.com',
       'cob': 'comparatuobrasocial.com', 'autos': 'autoskocos.com'}

YMAX = 1160   # borde inferior del contenido en carrusel; el post lo sube para su cierre


USADOS = set()   # objetos ya dibujados en la pieza en curso (el carrusel los reparte sin repetir)


def objeto_de(m, l, *textos):
    cs = objetos.candidatos(m, l.get('titulo'), l.get('cuerpo'), *textos, pedido=l.get('objeto'))
    o = next((c for c in cs if c not in USADOS), cs[0])
    USADOS.add(o)
    return o


def l_gancho(m, l, fondo='osc'):
    T = TEMAS[m]['t']
    o = objeto_de(m, l)
    fs = int(T * 1.22)
    # Portada: el título no se achica. Si pasa de 3 renglones, el motor avisa «acortá el título» (código 2).
    titulo = tx('t', l.get('titulo'), fs, fs).replace('<div class="t"', '<div class="t" data-max-lineas="3"', 1)
    cuerpo = '<div class="regla" style="margin-bottom:32px"></div>' + parrafos(l.get('cuerpo'), 48, 40) if l.get('cuerpo') else ''
    ancho = W - 2 * M - (170 if m == 'mkt' else 0)   # en Marketing, libre del círculo naranja
    h = zona(M, 120, ancho, 560, titulo, 'top', 'título')
    h += zona(M, 720, 490, YMAX - 720, cuerpo, 'bottom', 'apoyo') if cuerpo else ''
    h += obj(m, fondo, o, 584, 560, 470, 470, 0, escena=True)   # sube para no dejar hueco bajo el título
    return h, 'encima', fondo


def l_lista(m, l, fondo='cla'):
    T = TEMAS[m]['t']
    o = objeto_de(m, l)
    its = ''.join(
        f'<div class="it">{marcador(m, fondo)}{tx("itx", _negrita(x), 50, 38)}</div>' for x in items(l))
    inner = tx('t', l.get('titulo'), int(T * 0.84), 64, 'max-width:700px') + f'<div class="li" style="margin-top:54px">{its}</div>'
    if len(items(l)) <= 2:  # lista corta: el renglón crece y una escena llena el resto
        h = crece(zona(M, 112, W - 2 * M, YMAX - 112 - 400, inner, 'top', 'lista'), 1.3)
        h += obj(m, fondo, o, W - M - 400, YMAX - 400, 400, 400, 0, escena=True)
        return h, 'encima', fondo
    h = zona(M, 112, W - 2 * M, YMAX + 8 - 112, inner, 'top', 'lista')
    h += obj(m, fondo, o, 812, 92, 196, 196, 6)
    return h, 'dos encima', fondo


def _negrita(x):
    # «Fecha: anotá…» → la parte antes de los dos puntos en negrita.
    if '**' in x or ':' not in x[:40]:
        return x
    a, b = x.split(':', 1)
    return f'**{a}:**{b}'


def l_paso(m, l, n, fondo='osc'):
    T = TEMAS[m]['t']
    der = {'vita': 120, 'mkt': 70, 'cob': 70, 'autos': 100}[m]
    num = f'<div class="numeral t" data-deco data-encima data-sangrado style="right:{der}px;top:{70 if m in ("vita", "autos") else 50}px;font-size:{600 if m != "autos" else 560}px">{n}</div>'
    inner = tx('t', l.get('titulo'), int(T * 0.98), 68) + '<div class="regla" style="margin:36px 0 32px"></div>' + parrafos(l.get('cuerpo'), 48, 40)
    # La ilustración del paso ocupa el hueco frente al número; si un renglón la pisa, se saca sola.
    o = objeto_de(m, l)
    ilu = obj(m, fondo, o, M - 10, 96, 380, 380, -4, escena=True)
    return num + ilu + crece(zona(M, 500, W - 2 * M, YMAX - 500, inner, 'bottom', 'paso'), 1.22), 'encima', fondo


def l_contraste(m, l, fondo):
    T = TEMAS[m]['t']
    mal, bien = dos_partes(l)
    cards = ''
    if mal:
        cards += f'<div class="card mal">{icono_mal_bien(m, False, fondo)}{tx("ctx", mal, 46, 36)}</div>'
    cards += f'<div class="card bien">{icono_mal_bien(m, True, fondo)}{tx("ctx", bien, 54, 38)}</div>'
    inner = tx('t', l.get('titulo'), int(T * 1.0), 66) + f'<div class="cards" style="margin-top:60px">{cards}</div>'
    return zona(M, 120, W - 2 * M, YMAX - 120, inner, 'center', 'contraste'), '', fondo


def figura_html(m, fig, fondo, fs):
    a = acento(m, fondo)
    est = f'color:{a};'
    if m == 'vita':
        est += 'font-style:italic;'
    if m == 'mkt' and fondo == 'cla':
        est = 'color:#1B1B1B;'
    return tx('t fig', fig, fs, 120, est + 'line-height:.92;letter-spacing:-.03em;text-wrap:nowrap;white-space:nowrap')


def anillo(m, fig, fondo, tam=260):
    mt = re.search(r'(\d+(?:[.,]\d+)?)\s*%', fig or '')
    if not mt or m not in ('cob', 'autos'):
        return ''
    v = max(0.02, min(1, float(mt.group(1).replace(',', '.')) / 100))
    r = 110
    L = 2 * 3.14159 * r
    base = 'rgba(255,255,255,.14)' if fondo == 'osc' else 'rgba(0,0,0,.08)'
    a = acento(m, fondo)
    return (f'<svg class="obj fl" data-objeto viewBox="0 0 260 260" style="width:{tam}px;height:{tam}px">'
            f'<circle cx="130" cy="130" r="{r}" fill="none" stroke="{base}" stroke-width="26"/>'
            f'<circle cx="130" cy="130" r="{r}" fill="none" stroke="{a}" stroke-width="26" stroke-linecap="round" '
            f'stroke-dasharray="{L * v:.1f} {L:.1f}" transform="rotate(-90 130 130)"/></svg>')


def l_dato(m, l, fondo='osc', escala=1.0):
    T = TEMAS[m]['t']
    if not l.get('cifra'):
        # Sin cifra corta, el título va como título (no como cifra gigante) con el objeto al lado.
        o = objeto_de(m, l)
        inner = tx("t", l.get("titulo"), int(T * 0.98 * escala), 66) + '<div class="regla" style="margin:40px 0 34px"></div>'
        if l.get('cuerpo'):
            inner += parrafos(l.get('cuerpo'), int(52 * escala), 40)
        if l.get('fuente'):
            inner += f'<div class="fu">{fmt("Fuente: " + l["fuente"])}</div>'
        # Escena ilustrada debajo, alineada a la derecha: la lámina cuenta algo aunque el texto sea corto.
        inner += (f'<div style="display:flex;justify-content:flex-end;width:100%;margin-top:26px">'
                  f'{obj(m, fondo, o, w=360, h=360, rot=0, flujo=True, escena=True)}</div>')
        return inner, 'sin-obj', fondo
    fig = l.get('cifra')
    cab = l.get('titulo')
    o = objeto_de(m, l)
    ring = anillo(m, fig, fondo)
    lado = ring or obj(m, fondo, o, w=220, h=220, rot=4, flujo=True)
    fila = (f'<div style="display:flex;align-items:center;gap:44px;width:100%">'
            f'<div style="flex:1;min-width:0">{figura_html(m, fig, fondo, int(250 * escala))}</div>{lado}</div>')
    inner = fila + '<div class="regla" style="margin:44px 0 36px"></div>'
    if cab:
        inner += tx('t', cab, int(T * 0.7 * escala), 54)
    if l.get('cuerpo'):
        inner += f'<div style="margin-top:30px">{parrafos(l.get("cuerpo"), int(46 * escala), 40)}</div>'
    if l.get('fuente'):
        inner += f'<div class="fu">{fmt("Fuente: " + l["fuente"])}</div>'
    return inner, 'sin-obj', fondo


def l_cierre(m, l, palabra, fondo='osc'):
    T = TEMAS[m]['t']
    inner = tx('t', l.get('titulo'), int(T * 1.0), 68)
    if l.get('cuerpo'):
        inner += f'<div style="margin-top:32px">{parrafos(l.get("cuerpo"), 48, 40)}</div>'
    inner += ('<div class="regla" style="margin:64px 0 40px"></div>' + tx('ctal', 'Escribinos', 52, 40)
              + palabra_bloque(m, palabra, 150, 84) + tx('ctal', 'al WhatsApp', 52, 40)
              + tx('web', WEB[m], 32, 28))
    return zona(M, 110, W - 2 * M, YMAX - 110, inner, 'center', 'cierre'), '', fondo


def l_frase(m, l, fondo='osc'):
    T = TEMAS[m]['t']
    o = objeto_de(m, l)
    inner = tx('t', l.get('titulo'), int(T * 1.08), 76)
    if l.get('cuerpo'):
        inner += '<div class="regla" style="margin:40px 0 32px"></div>' + parrafos(l.get('cuerpo'), 48, 40)
    h = obj(m, fondo, o, W - M - 390, 80, 390, 390, 0, escena=True) + crece(zona(M, 500, W - 2 * M, YMAX - 500, inner, 'bottom', 'frase'), 1.2)
    return h, 'encima', fondo


FONDO_POR_RECURSO = {
    'vita': dict(lista='cla', paso='osc', contraste='cla', dato='osc', cierre='osc', frase='osc'),
    'mkt': dict(lista='cla', paso='osc', contraste='osc', dato='osc', cierre='osc', frase='osc'),
    'cob': dict(lista='cla', paso='osc', contraste='cla', dato='cla', cierre='osc', frase='osc'),
    'autos': dict(lista='cla', paso='osc', contraste='osc', dato='osc', cierre='osc', frase='osc'),
}


def carrusel(m, c):
    USADOS.clear()
    ls = c.get('laminas') or []
    n = len(ls)
    piezas, specs = [], []
    pasos = 0
    for k, l in enumerate(ls, 1):
        rec = (l.get('recurso') or '').strip().lower()
        fondo = l.get('fondo')
        if k == 1:
            f = fondo or 'osc'
            h, alt, f = l_gancho(m, l, f)
        elif k == n:
            f = fondo or FONDO_POR_RECURSO[m]['cierre']
            h, alt, f = l_cierre(m, l, l.get('palabra') or c.get('palabra') or 'INFO', f)
        elif rec == 'lista':
            h, alt, f = l_lista(m, l, fondo or FONDO_POR_RECURSO[m]['lista'])
        elif rec == 'paso':
            pasos += 1
            h, alt, f = l_paso(m, l, l.get('numero') or pasos, fondo or FONDO_POR_RECURSO[m]['paso'])
        elif rec == 'contraste':
            h, alt, f = l_contraste(m, l, fondo or FONDO_POR_RECURSO[m]['contraste'])
        elif rec == 'dato':
            f = fondo or FONDO_POR_RECURSO[m]['dato']
            inner, alt, f = l_dato(m, l, f)
            h = crece(zona(M, 110, W - 2 * M, YMAX - 110, inner, 'center', 'dato'), 1.2)
        else:
            h, alt, f = l_frase(m, l, fondo or FONDO_POR_RECURSO[m]['frase'])
        pid = f'{c["id"]}-{k}'
        piezas.append(pieza(m, pid, 'carrusel', f, h + rail(m, k, n), alt, variante=1 if k in (1, n) else 0))
        specs.append({'id': pid, 'archivo': f'{pid}.png'})
    return piezas, specs


def post(m, p):
    global YMAX
    YMAX = 1024
    try:
        return _post(m, p)
    finally:
        YMAX = 1160


def cta_post(m, palabra):
    # «Escribinos PALABRA al WhatsApp» en una línea; si no entra, el ajuste la achica.
    linea = (f'<div class="ctapl" data-fs="44" data-min="32" style="font-size:44px">Escribinos '
             f'{palabra_chip(m, palabra, None)} al WhatsApp</div>' + tx('web', WEB[m], 30, 26, 'margin-top:6px'))
    return zona(M, 1046, W - 2 * M, 150, linea, 'center', 'cierre-post')


def _post(m, p):
    rec = (p.get('recurso') or 'frase').strip().lower()
    fondo = p.get('fondo')
    if rec == 'lista':
        h, alt, f = l_lista(m, p, fondo or 'cla')
    elif rec == 'dato':
        f = fondo or FONDO_POR_RECURSO[m]['dato']
        inner, alt, f = l_dato(m, p, f)
        h = zona(M, 110, W - 2 * M, YMAX - 110, inner, 'center', 'dato')
    elif rec == 'contraste':
        h, alt, f = l_contraste(m, p, fondo or FONDO_POR_RECURSO[m]['contraste'])
    elif rec == 'paso':
        h, alt, f = l_paso(m, p, p.get('numero') or 1, fondo or 'osc')
    else:
        h, alt, f = l_frase(m, p, fondo or 'osc')
    pid = p['id']
    return [pieza(m, pid, 'post', f, h + cta_post(m, p.get('palabra') or 'INFO') + rail(m), alt, variante=1)], [{'id': pid, 'archivo': f'{pid}.png'}]


# ───────────────────────── Historias ─────────────────────────
Y0, Y1 = 470, 1670          # contenido + cierre, en un solo bloque centrado (250 px libres abajo)


def h_cta(m, palabra):
    # El contenido queda centrado en el espacio libre y el cierre apoyado abajo, justo sobre la zona segura.
    return ('<div class="esp" style="min-height:90px"></div>'
            + tx('ctal', 'Respondé esta historia con', 46, 40) + palabra_bloque(m, palabra, 104, 64))


PREP = {'para', 'de', 'del', 'con', 'en', 'por', 'a', 'al', 'sin'}


def _corta(frase):
    """Deja una opción en 5 palabras como máximo (si pasa, se queda con el final: «… la elegiste»)."""
    w = frase.strip(' ,.¿?').split()
    if len(w) > 5:
        k = 3 if len(w) >= 3 and w[-2].lower() in PREP else 2
        w = w[-k:]
    t = ' '.join(w)
    return t[:1].upper() + t[1:]


def opciones_de(hst):
    """Opciones de la encuesta: las del plan («opciones») o, si no hay, las de la pregunta «¿A, B o C?»
    del título o del cuerpo. Te-paso y mito llevan sus dos respuestas. Devuelve (opciones, pregunta usada)."""
    ops = hst.get('opciones')
    if ops:
        return [str(o) for o in ops][:3], None
    tipo = (hst.get('tipo') or 'pregunta').lower()
    if tipo == 'te-paso':
        return ['Sí, me pasó', 'Todavía no'], None
    if tipo == 'mito':
        return ['Lo creía', 'Ya lo sabía'], None
    for campo in ('cuerpo', 'titulo'):
        for q in re.findall(r'¿([^?¿]{3,140})\?', hst.get(campo) or ''):
            if re.match(r'\s*(qu[eé]|cu[aá]l|c[oó]mo|cu[aá]ndo|d[oó]nde|qui[eé]n|cu[aá]nt|por qu[eé])\b', q, re.I):
                continue
            mt = re.match(r'(.+?)\s+o\s+(.+)$', q)
            if not mt:
                continue
            partes = [x for x in re.split(r',\s*', mt.group(1)) if x.strip()] + [mt.group(2)]
            if not 2 <= len(partes) <= 3:
                continue
            ops = [_corta(x) for x in partes]
            if all(1 <= len(o.split()) <= 5 for o in ops):
                return ops, ('¿' + q + '?') if campo == 'cuerpo' else None
    return [], None


def opciones_html(m, ops, fs=46):
    letras = 'ABC'
    filas = ''.join(f'<div class="op"><div class="opl">{letras[i]}</div>{tx("opt", o, fs, 32)}</div>' for i, o in enumerate(ops))
    return tx('opk', 'Elegí una y respondé la historia con la letra', 36, 28) + f'<div class="ops">{filas}</div>'


def historia(m, hst, idx):
    T = TEMAS[m]['t']
    t = TEMAS[m]
    tipo = (hst.get('tipo') or 'pregunta').lower()
    fondo = hst.get('fondo') or (t['his_fondo'] if t['his_fondo'] != 'alterna' else ('osc' if idx % 2 == 0 else 'cla'))
    o = objeto_de(m, hst)
    cab = f'<div style="position:absolute;left:{M}px;top:262px">{logo(m, t["his_logo"])}</div>'
    alt = 'sin-obj'
    ops, usada = opciones_de(hst)
    if ops:  # con encuesta, el cierre va en una línea: la respuesta principal es la letra
        cta = ('<div class="esp" data-cta></div>'
               f'<div class="ctapl" data-fs="44" data-min="32" style="font-size:44px;padding:10px 0;line-height:1.5">o escribinos '
               f'{palabra_chip(m, hst.get("palabra") or "INFO", None)} al WhatsApp</div>')
    else:
        cta = h_cta(m, hst.get('palabra') or 'INFO')
    if usada:  # la pregunta ya está en las opciones: no se repite en el cuerpo
        hst = dict(hst, cuerpo=(hst.get('cuerpo') or '').replace(usada, '').strip())
    if tipo == 'encuesta':
        tipo = 'pregunta'
    if tipo == 'mito':
        a = acento(m, fondo)
        ver = hst.get('veredicto') or 'Mito.'
        cita = tx('t', hst.get('titulo'), int(T * 0.74), 56, f'opacity:.92;{"font-style:italic;" if m == "vita" else ""}')
        ic = icono_mal_bien(m, False, fondo).replace('class="ic"', 'class="ic" style="width:64px;height:64px;flex:none;margin-top:10px"')
        if m == 'mkt' and fondo == 'cla':  # el naranja sobre crema no da contraste: letra negra, subrayado naranja
            a = '#1B1B1B;text-decoration:underline;text-decoration-color:#FC6E20;text-decoration-thickness:16px;text-underline-offset:10px'
        inner = (f'<div style="display:flex;gap:30px">{ic}{cita}</div>'
                 + tx('t', ver, 230, 140, f'color:{a};margin:56px 0 40px;{"font-style:italic;" if m == "vita" else ""}line-height:.9')
                 + parrafos(hst.get('cuerpo'), 50, 42))
        body = obj(m, fondo, o, W - M - 240, 226, 236, 236, -5) + zona(M, Y0 + 20, W - 2 * M, Y1 - Y0 - 20, inner + cta, 'center', 'mito')
        alt = 'encima'
    elif tipo == 'te-paso':
        cuerpo = re.sub(r'^\s*¿\s*te pas[oó]\??\s*', '', hst.get('cuerpo') or '', flags=re.I)
        cuerpo = re.sub(r'\s*¿\s*te pas[oó]\?\s*', ' ', cuerpo, flags=re.I).strip()
        check = acento(m, 'osc' if fondo == 'cla' else 'cla') if m != 'mkt' else '#FC6E20'
        burb = (f'<div class="burbuja" data-objeto-no>{tx("bt", hst.get("titulo"), 52, 40)}'
                f'<div class="bm"><svg viewBox="0 0 48 24" width="48" height="24"><path d="M3 13 L10 20 L24 5 M20 17 L23 20 L37 5" fill="none" stroke="{check if m != "autos" else "#207CCF"}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div></div>')
        inner = (burb + tx('t', '¿Te pasó?', int(T * 1.2), 90, 'margin:70px 0 34px')
                 + parrafos(cuerpo, 50, 42))
        body = obj(m, fondo, o, W - M - 240, 226, 236, 236, -5) + zona(M, Y0 + 20, W - 2 * M, Y1 - Y0 - 20, inner + cta, 'center', 'te-pasó')
        alt = 'encima'
    elif tipo == 'dato':
        inner, alt, _ = l_dato(m, hst, fondo, escala=1.08)
        body = zona(M, Y0, W - 2 * M, Y1 - Y0, inner + cta, 'center', 'dato')
    else:  # pregunta
        # El objeto va arriba a la derecha, frente al logo: el texto conserva todo el alto.
        inner = (tx('t', hst.get('titulo'), int(T * 1.1), 60 if ops else 80) + '<div class="regla" style="margin:44px 0 34px"></div>'
                 + parrafos(hst.get('cuerpo'), 50, 42))
        body = obj(m, fondo, o, W - M - 240, 226, 236, 236, -5) + zona(M, Y0 + 20, W - 2 * M, Y1 - Y0 - 20, inner + cta, 'center', 'pregunta')
        alt = 'encima'
    if ops:  # la encuesta va entre el contenido y el cierre: pide una respuesta de un toque
        # Sin el objeto de arriba: la encuesta necesita ese alto; el texto arranca debajo del logo.
        body = re.sub(r'<div class="obj"[^>]*data-objeto[^>]*>.*?</svg></div>', '', body, count=1, flags=re.S)
        top = 262 + t['his_logo'] + 40
        body = body.replace(f'top:{Y0 + 20}px', f'top:{top}px', 1).replace(f'height:{Y1 - Y0 - 20}px', f'height:{Y1 - top}px', 1)
        bloque = '<div style="margin-top:48px;width:100%">' + opciones_html(m, ops) + '</div>'
        body = body.replace('<div class="esp" data-cta></div>', bloque + '<div class="esp" style="min-height:36px"></div>', 1)
    body = body.replace('class="z v-center"', 'class="z v-center llena" data-crecer="1.24"', 1)
    body = body.replace('<div class="c">', '<div class="c"><div class="esp"></div>', 1)
    pid = hst['id']
    return pieza(m, pid, 'historia', fondo, cab + body, alt, variante=1), {'id': pid, 'archivo': f'{pid}.png'}


# ───────────────────────── Armado y render ─────────────────────────
def pagina(m, piezas):
    return f'<!doctype html><html lang="es"><head><meta charset="utf-8"><style>{css(m)}</style></head><body>{"".join(piezas)}</body></html>'


def generar_marca(m, datos, salida, revision):
    if m not in TEMAS:
        raise SystemExit(f'Marca desconocida: {m}')
    piezas, specs = [], []
    if datos.get('carrusel'):
        a, b = carrusel(m, datos['carrusel']); piezas += a; specs += b
    if datos.get('post'):
        a, b = post(m, datos['post']); piezas += a; specs += b
    for i, hst in enumerate(datos.get('historias') or []):
        a, b = historia(m, hst, i); piezas.append(a); specs.append(b)
    if not piezas:
        return None
    trabajo = tempfile.mkdtemp(prefix=f'estaticos-{m}-')
    try:
        os.symlink(os.path.join(REC, 'fuentes'), os.path.join(trabajo, 'fuentes'))
        os.symlink(LOGOS, os.path.join(trabajo, 'logos'))
        html_ruta = os.path.join(trabajo, f'{m}.html')
        with open(html_ruta, 'w') as f:
            f.write(pagina(m, piezas))
        if os.environ.get('ESTATICOS_HTML'):
            shutil.copy(html_ruta, os.path.join(revision, f'{m}.html'))
        spec = {'salida': salida, 'revision': revision, 'marca': m, 'piezas': specs}
        spec_ruta = os.path.join(trabajo, 'spec.json')
        res_ruta = os.path.join(trabajo, 'resultado.json')
        with open(spec_ruta, 'w') as f:
            json.dump(spec, f)
        r = subprocess.run(['node', os.path.join(REC, 'render.cjs'), html_ruta, spec_ruta, res_ruta], capture_output=True, text=True)
        if r.returncode != 0:
            raise SystemExit(f'Falló el render de {m}:\n{r.stderr[-2000:]}')
        with open(res_ruta) as f:
            return json.load(f)
    finally:
        shutil.rmtree(trabajo, ignore_errors=True)


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    plan_ruta = os.path.abspath(sys.argv[1])
    solo = sys.argv[2] if len(sys.argv) > 2 else None
    with open(plan_ruta) as f:
        plan = json.load(f)
    base = os.path.dirname(plan_ruta)
    salida = os.path.join(base, 'salida')
    revision = os.path.join(base, 'revision')
    os.makedirs(salida, exist_ok=True)
    os.makedirs(revision, exist_ok=True)
    informe, errores = {}, 0
    for m, datos in (plan.get('marcas') or {}).items():
        if solo and m != solo:
            continue
        t0 = time.time()
        res = generar_marca(m, datos, salida, revision)
        if res is None:
            continue
        seg = time.time() - t0
        avisos = [(p['archivo'], a) for p in res['piezas'] for a in p['avisos']]
        graves = [x for x in avisos if x[1].startswith('NO ENTRA')]
        errores += len(graves)
        informe[m] = {'segundos': round(seg, 1), **res}
        estado = 'OK' if not avisos else f'{len(avisos)} aviso(s)'
        print(f'{m}: {len(res["piezas"])} PNG en {seg:.1f} s · {estado}')
        for arch, a in avisos:
            print(f'   - {arch}: {a}')
        if res.get('fuentesConError'):
            print(f'   - Fuentes que no cargaron: {res["fuentesConError"]}')
    with open(os.path.join(revision, 'estaticos-informe.json'), 'w') as f:
        json.dump(informe, f, ensure_ascii=False, indent=2)
    if errores:
        sys.exit(2)


if __name__ == '__main__':
    main()
