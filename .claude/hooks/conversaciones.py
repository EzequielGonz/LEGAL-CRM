#!/usr/bin/env python3
"""Guarda los mensajes del dueño, textuales y con los datos sensibles tapados.

Orden del dueño (29/11/2026, ORDENES.md regla 7): sus mensajes se guardan textuales en
cerebro/conversaciones/AAAA-MM-DD.md, con teléfonos, mails, claves y tokens tapados.

Uso (lee por la entrada el JSON que manda Claude Code al hook):
  conversaciones.py guardar    en cada mensaje (UserPromptSubmit)
  conversaciones.py rescatar   antes de cada resumen automático (PreCompact): suma los que falten
  conversaciones.py pendientes cuenta los mensajes todavía sin destilar al perfil
No escribe nada en la salida normal (lo que sale ahí entra al contexto); los errores van a la salida de error.
"""
import hashlib
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone

BA = timezone(timedelta(hours=-3))  # Buenos Aires
RAIZ = os.environ.get("CLAUDE_PROJECT_DIR") or os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..")
)
CARPETA = os.path.join(RAIZ, "cerebro", "conversaciones")
LEIDO = os.path.join(CARPETA, "LEIDO.md")

ENCABEZADO = (
    "# Mensajes del dueño · {dia}\n\n"
    "Textuales, guardados solos por el hook (`.claude/hooks/conversaciones.py`). "
    "Teléfonos, mails, claves y números largos se tapan antes de guardar. "
    "Si igual quedó un dato de un prospecto, se tapa a mano.\n"
)

# Orden: primero lo más específico.
TAPAR = [
    # Claves con prefijo conocido
    (re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}"), "[token tapado]"),
    (re.compile(r"\b(?:sk|pk|rk)[-_][A-Za-z0-9_-]{16,}"), "[clave tapada]"),
    (re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr|github_pat|glpat|xox[abprs]|sbp|sb_secret|sb_publishable|shpat|whsec|re)_[A-Za-z0-9_-]{16,}"), "[clave tapada]"),
    (re.compile(r"\bAIza[0-9A-Za-z_-]{20,}"), "[clave tapada]"),
    (re.compile(r"\bEAA[A-Za-z0-9]{20,}"), "[token tapado]"),
    (re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._~+/=-]{12,}"), "Bearer [token tapado]"),
    # Usuario y clave dentro de una dirección
    (re.compile(r"(?i)\b([a-z][a-z0-9+.-]*://)[^\s/:@]+:[^\s/@]+@"), r"\1[acceso tapado]@"),
    # «clave: xxxx», «código de acceso 1234», «token = ...»
    (re.compile(
        r"(?i)\b((?:clave|contrase[ñn]a|password|passwd|pass|pin|token|secret[oa]?|api[ _-]?key|"
        r"c[oó]digo(?:\s+de\s+(?:acceso|ingreso|verificaci[oó]n))?)\b(?:\s+(?:es|era|nueva|nuevo|del\s+panel))?\s*[:=]?\s*)"
        r"(?=[^\s,;]*\d)([^\s,;]{4,})"), r"\1[tapado]"),
    # Mails
    (re.compile(r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b"), "[mail tapado]"),
    # Cadenas largas que mezclan letras y números (tokens sin prefijo)
    (re.compile(r"\b(?=[A-Za-z0-9_-]*[A-Za-z])(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{28,}\b"), "[clave tapada]"),
    # Teléfonos, DNI, CUIT y cualquier número de 7 cifras o más (con espacios, guiones, puntos o paréntesis)
    (re.compile(r"(?<![\w/#-])\+?\(?\d(?:[\s().-]{0,2}\d){6,}(?![\w-])"), "[número tapado]"),
]


def tapar(texto: str) -> str:
    for patron, reemplazo in TAPAR:
        texto = patron.sub(reemplazo, texto)
    return texto


def es_del_dueno(texto: str) -> bool:
    t = texto.strip()
    if not t:
        return False
    # Avisos del sistema, resultados de tareas y órdenes internas: no son palabras del dueño.
    if t.startswith(("<task-notification", "<system", "<local-command", "<command-", "<wake", "<child-session",
                     "<webhook-payload", "Caveat:", "[Request interrupted", "This session is being continued")):
        return False
    return True


def huella(texto: str) -> str:
    return hashlib.sha256(texto.strip().encode("utf-8")).hexdigest()[:12]


def huellas_guardadas() -> set:
    vistas = set()
    if not os.path.isdir(CARPETA):
        return vistas
    for nombre in os.listdir(CARPETA):
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}\.md", nombre):
            with open(os.path.join(CARPETA, nombre), encoding="utf-8") as f:
                vistas.update(re.findall(r"<!-- id:([0-9a-f]{12}) -->", f.read()))
    return vistas


def guardar(texto: str, cuando: datetime, vistas=None) -> bool:
    if not es_del_dueno(texto):
        return False
    h = huella(texto)
    if vistas is None:
        vistas = huellas_guardadas()
    if h in vistas:
        return False
    os.makedirs(CARPETA, exist_ok=True)
    dia = cuando.strftime("%Y-%m-%d")
    ruta = os.path.join(CARPETA, f"{dia}.md")
    nuevo = not os.path.exists(ruta)
    with open(ruta, "a", encoding="utf-8") as f:
        if nuevo:
            f.write(ENCABEZADO.format(dia=cuando.strftime("%d/%m/%Y")))
        f.write(f"\n## {cuando.strftime('%H:%M')} <!-- id:{h} -->\n\n{tapar(texto.strip())}\n")
    vistas.add(h)
    return True


def texto_de(contenido) -> str:
    if isinstance(contenido, str):
        return contenido
    if isinstance(contenido, list):
        partes = [b.get("text", "") for b in contenido if isinstance(b, dict) and b.get("type") == "text"]
        return "\n".join(p for p in partes if p)
    return ""


def rescatar(ruta_transcripcion: str) -> int:
    if not ruta_transcripcion or not os.path.exists(ruta_transcripcion):
        return 0
    vistas = huellas_guardadas()
    sumados = 0
    with open(ruta_transcripcion, encoding="utf-8", errors="replace") as f:
        for linea in f:
            try:
                e = json.loads(linea)
            except ValueError:
                continue
            if e.get("type") != "user" or e.get("isMeta") or e.get("isSidechain") or e.get("isCompactSummary"):
                continue
            contenido = (e.get("message") or {}).get("content")
            if isinstance(contenido, list) and any(
                isinstance(b, dict) and b.get("type") == "tool_result" for b in contenido
            ):
                continue
            texto = texto_de(contenido)
            # Lo que agregan el sistema y los hooks no es del dueño.
            texto = re.sub(r"<system-reminder>.*?</system-reminder>", "", texto, flags=re.S).strip()
            try:
                cuando = datetime.fromisoformat(str(e.get("timestamp", "")).replace("Z", "+00:00")).astimezone(BA)
            except ValueError:
                cuando = datetime.now(BA)
            if guardar(texto, cuando, vistas):
                sumados += 1
    return sumados


def pendientes() -> int:
    """Mensajes guardados después del último que ya se destiló al perfil (LEIDO.md)."""
    if not os.path.isdir(CARPETA):
        return 0
    ultimo = ""
    if os.path.exists(LEIDO):
        with open(LEIDO, encoding="utf-8") as f:
            m = re.search(r"^hasta:\s*([0-9a-f]{12})", f.read(), flags=re.M)
            ultimo = m.group(1) if m else ""
    ids = []
    for nombre in sorted(os.listdir(CARPETA)):
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}\.md", nombre):
            with open(os.path.join(CARPETA, nombre), encoding="utf-8") as f:
                ids += re.findall(r"<!-- id:([0-9a-f]{12}) -->", f.read())
    if ultimo in ids:
        return len(ids) - ids.index(ultimo) - 1
    return len(ids)


def main() -> int:
    modo = sys.argv[1] if len(sys.argv) > 1 else "guardar"
    if modo == "pendientes":
        print(pendientes())
        return 0
    try:
        entrada = json.load(sys.stdin)
    except ValueError:
        entrada = {}
    if modo == "guardar":
        guardar(str(entrada.get("prompt", "")), datetime.now(BA))
    elif modo == "rescatar":
        rescatar(str(entrada.get("transcript_path", "")))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:  # nunca frenar al dueño por un fallo del guardado
        print(f"conversaciones.py: {error}", file=sys.stderr)
        sys.exit(0)
