"""Kit de marca de las 4 marcas: documenta los tokens EXISTENTES de marcas.md (no rediseña). Uso: python3 generar.py"""
import json
M = {
 "vita": {"nombre": "VITA Abogados", "titulos": "Playfair Display", "texto": "Manrope", "tono": "Sereno, claro y firme",
   "color": {"fondo-oscuro": "#112250", "noche": "#0E1218", "fondo-claro": "#F5F4F0", "superficie": "#E7E2CE", "acento": "#D4AF37",
             "linea": "#C1AE7A", "apoyo": "#3B507D", "texto": "#25282B", "texto-secundario": "#6D6D69"},
   "pares": [("acento", "fondo-oscuro"), ("fondo-claro", "fondo-oscuro"), ("texto", "fondo-claro"), ("texto-secundario", "fondo-claro"), ("acento", "fondo-claro")]},
 "mkt": {"nombre": "Kocos Marketing", "titulos": "Outfit", "texto": "Manrope", "tono": "Picante, concreto y orientado a negocio",
   "color": {"fondo-oscuro": "#1B1B1B", "carbon": "#323232", "fondo-claro": "#FFE7D0", "acento": "#FC6E20", "apoyo": "#C9AC93", "texto-secundario": "#5D493D"},
   "pares": [("fondo-claro", "fondo-oscuro"), ("acento", "fondo-oscuro"), ("fondo-oscuro", "fondo-claro"), ("texto-secundario", "fondo-claro"), ("fondo-oscuro", "acento")]},
 "cob": {"nombre": "Compara Tu Obra Social", "titulos": "Manrope", "texto": "Manrope", "tono": "Cercano, práctico y tranquilizador",
   "color": {"fondo-oscuro": "#003D3B", "texto": "#0B2B26", "bosque": "#235347", "acento": "#8EB69B", "fondo-claro": "#DAF1DE", "superficie": "#D5E6DA", "texto-secundario": "#587268", "blanco": "#FFFFFF"},
   "pares": [("blanco", "fondo-oscuro"), ("acento", "fondo-oscuro"), ("texto", "fondo-claro"), ("texto-secundario", "fondo-claro"), ("bosque", "fondo-claro")]},
 "autos": {"nombre": "Automotores Kocos", "titulos": "Archivo", "texto": "Plus Jakarta Sans", "tono": "Directo, enérgico y transparente",
   "color": {"fondo-oscuro": "#000521", "profundo": "#020C47", "navy": "#011F65", "medio": "#0E4EB2", "acento": "#207CCF", "claro": "#4E9BE4", "blanco": "#FFFFFF"},
   "pares": [("blanco", "fondo-oscuro"), ("acento", "fondo-oscuro"), ("claro", "fondo-oscuro"), ("medio", "blanco"), ("acento", "blanco")]},
}
def lum(h):
    c = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]
    c = [v/12.92 if v <= .03928 else ((v+.055)/1.055)**2.4 for v in c]
    return .2126*c[0]+.7152*c[1]+.0722*c[2]
def cr(a, b):
    x, y = sorted([lum(a), lum(b)], reverse=True); return round((x+.05)/(y+.05), 2)
tokens, css, filas = {}, [":root {"], []
for k, m in M.items():
    tokens[k] = {"nombre": m["nombre"], "tono": m["tono"], "tipografia": {"titulos": m["titulos"], "texto": m["texto"]},
                 "color": {n: {"value": v} for n, v in m["color"].items()},
                 "contraste": [{"texto": a, "fondo": b, "ratio": cr(m["color"][a], m["color"][b]),
                                "uso": "texto común" if cr(m["color"][a], m["color"][b]) >= 4.5 else ("solo títulos grandes" if cr(m["color"][a], m["color"][b]) >= 3 else "solo decoración")} for a, b in m["pares"]]}
    css.append(f"  /* {m['nombre']} */")
    css += [f"  --{k}-{n}: {v};" for n, v in m["color"].items()]
    css += [f"  --{k}-font-titulos: '{m['titulos']}', sans-serif;", f"  --{k}-font-texto: '{m['texto']}', sans-serif;"]
css.append("}")
json.dump(tokens, open("tokens.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
open("brand-tokens.css", "w", encoding="utf-8").write("\n".join(css) + "\n")
# Página visual
h = ["<!doctype html><meta charset=utf-8><title>Kit de marca · 4 marcas</title><style>body{font-family:system-ui;margin:24px;background:#f4f4f4;color:#222}h2{margin:28px 0 6px}.sw{display:inline-block;width:132px;margin:4px;font-size:12px}.sw div{height:64px;border-radius:8px;border:1px solid #0002}table{border-collapse:collapse;font-size:13px;margin-top:8px}td,th{padding:4px 10px;border-bottom:1px solid #ddd;text-align:left}.mu{display:inline-block;padding:8px 14px;border-radius:6px;margin:4px;font-weight:700}</style><h1>Kit de marca de las 4 marcas</h1><p>Valores existentes de <code>marcas.md</code>, sin rediseño. Contraste: 4,5 o más para texto común; 3 a 4,5 solo para títulos grandes.</p>"]
for k, m in M.items():
    t = tokens[k]
    h.append(f"<h2>{m['nombre']}</h2><p>Títulos: <b>{m['titulos']}</b> · Texto: <b>{m['texto']}</b> · Tono: {m['tono']}</p>")
    h += [f"<span class=sw><div style='background:{v}'></div>{n}<br><code>{v}</code></span>" for n, v in m["color"].items()]
    h.append("<table><tr><th>Texto</th><th>Fondo</th><th>Muestra</th><th>Contraste</th><th>Uso</th></tr>")
    for p in t["contraste"]:
        a, b = m["color"][p["texto"]], m["color"][p["fondo"]]
        h.append(f"<tr><td>{p['texto']}</td><td>{p['fondo']}</td><td><span class=mu style='color:{a};background:{b}'>Aa {m['nombre']}</span></td><td>{p['ratio']}</td><td>{p['uso']}</td></tr>")
    h.append("</table>")
open("brand-kit.html", "w", encoding="utf-8").write("".join(h))
print("OK", sum(len(t["contraste"]) for t in tokens.values()), "pares")
