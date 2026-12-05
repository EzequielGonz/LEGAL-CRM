#!/usr/bin/env python3
"""Controles por código antes de cada herramienta (PreToolUse). Órdenes del dueño del 29/11 (ORDENES.md 8, 9 y 11):
los controles CONSULTAN, no prohíben.

- Borrar: lo chico de código pasa directo. Lo grande o específico (carpetas, documentos del cerebro, docs,
  migraciones, configuración, archivos de más de 300 líneas, más de 3 archivos a la vez, datos de la base,
  ramas remotas) PIDE CONFIRMACIÓN.
- Subir a main: permitido. Antes, el control guarda un respaldo de main en una etiqueta `respaldo/main-AAAAMMDD-HHMMSS`
  del mismo remoto. Si el respaldo falla, pide confirmación.
- Herramientas pagas o con créditos: PIDE CONFIRMACIÓN solo en la parte que gasta (generar, comprar, publicar, lanzar);
  la parte gratis (listar, consultar, preparar, ver saldo) pasa directo. Nada queda bloqueado del todo.
- Perder trabajo sin borrar un archivo versionado (git clean, reset --hard, restore, checkout -- .,
  push --force a otra rama): PIDE CONFIRMACIÓN.
Si no hay nada que objetar, no imprime nada. Ante cualquier falla interna, deja pasar.
Variable BLOQUEOS_SIN_RESPALDO=1: no hace el respaldo de verdad (solo para las pruebas).
"""
import json
import os
import re
import shlex
import subprocess
import sys
from datetime import datetime, timedelta, timezone

BA = timezone(timedelta(hours=-3))
RAIZ_PROYECTO = os.environ.get("CLAUDE_PROJECT_DIR", "")

MOTIVO_BORRAR = (
    "Borrar algo grande o específico se consulta (ORDENES.md regla 9). Si no hace falta borrar, "
    "archivá con `git mv <archivo> archivo/` y anotá el motivo."
)
MOTIVO_BASE = "Borrar datos o tablas de la base se consulta (ORDENES.md regla 9). Lo usual es archivar con una marca y motivo."
MOTIVO_PERDER = "Este comando puede perder trabajo sin guardar (ORDENES.md regla 9): confirmalo."
MOTIVO_PAGO = "Esta herramienta gasta créditos o plata (ORDENES.md regla 8): confirmá el costo antes, o buscá la opción gratis."

ENVOLTORIOS = {"sudo", "command", "time", "nohup", "nice", "exec", "builtin", "env", "stdbuf", "timeout", "xargs"}
INTERPRETES = {"bash", "sh", "zsh", "dash", "ksh"}
BORRADORES = {"rm", "unlink", "shred", "rmdir"}
# Lo que cuenta como «grande o específico» al borrar
IMPORTANTES = re.compile(
    r"(^|/)(cerebro|docs|supabase/migrations|\.claude|\.github|archivo)(/|$)|"
    r"(^|/)(ORDENES|CLAUDE|README|AGENTS)\.md$|(^|/)(package(-lock)?\.json|vercel\.json|next\.config\.\w+|tsconfig\.json|\.env[\w.-]*)$"
)
LINEAS_GRANDE = 300
ARCHIVOS_GRANDE = 3


class Decision(Exception):
    def __init__(self, decision, motivo):
        self.decision, self.motivo = decision, motivo


def preguntar(motivo):
    raise Decision("ask", motivo)


# ---------------------------------------------------------------- git

def git(args, cwd, tiempo=4):
    try:
        r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, timeout=tiempo)
        return r.returncode, r.stdout
    except Exception:
        return 1, ""


def raiz_repo(carpeta):
    while carpeta and not os.path.isdir(carpeta):
        carpeta = os.path.dirname(carpeta)
    if not carpeta:
        return ""
    codigo, salida = git(["rev-parse", "--show-toplevel"], carpeta)
    return salida.strip() if codigo == 0 else ""


def absoluta(ruta, cwd):
    ruta = os.path.expanduser(os.path.expandvars(ruta))
    return os.path.normpath(ruta if os.path.isabs(ruta) else os.path.join(cwd, ruta))


def versionados(rutas, cwd):
    """Lista (repo, ruta relativa) de lo versionado que tocan las rutas. Lo de /tmp no cuenta."""
    hallados, por_repo = [], {}
    for r in rutas:
        a = absoluta(r, cwd)
        if a.startswith(("/tmp/", "/var/tmp/", "/dev/")):
            continue
        es_git = os.path.basename(a) == ".git" or "/.git/" in a
        repo = raiz_repo(os.path.dirname(a) if es_git or not os.path.isdir(a) else a)
        if not repo:
            continue
        if a == repo or es_git:
            hallados.append((repo, ".git" if es_git else "."))
            continue
        por_repo.setdefault(repo, []).append(os.path.relpath(a, repo))
    for repo, rel in por_repo.items():
        codigo, salida = git(["ls-files", "-z", "--", *rel], repo, tiempo=6)
        if codigo == 0:
            hallados += [(repo, x) for x in salida.split("\0") if x]
    return hallados


def es_grande(hallados):
    if not hallados:
        return False
    if len(hallados) > ARCHIVOS_GRANDE:
        return True
    for repo, rel in hallados:
        if rel in (".", ".git") or IMPORTANTES.search(rel):
            return True
        try:
            with open(os.path.join(repo, rel), "rb") as f:
                if sum(1 for _ in f) > LINEAS_GRANDE:
                    return True
        except OSError:
            pass
    return False


def revisar_borrado(rutas, cwd):
    if es_grande(versionados(rutas, cwd)):
        preguntar(MOTIVO_BORRAR)


def rama_actual(cwd):
    _, salida = git(["rev-parse", "--abbrev-ref", "HEAD"], cwd)
    return salida.strip()


def respaldo_main(cwd, remoto="origin"):
    """Antes de subir a main tiene que existir un respaldo del main actual (orden del dueño, 29/11):
    una rama o etiqueta `respaldo/main-…` que apunte a la misma versión. Si no está, intenta crear la etiqueta;
    si el remoto no deja (en la nube solo se puede subir a la rama de trabajo), pide crearla por GitHub."""
    if os.environ.get("BLOQUEOS_SIN_RESPALDO") == "1":
        return
    repo = raiz_repo(cwd) or cwd
    c1, salida = git(["ls-remote", remoto, "refs/heads/main"], repo, tiempo=20)
    actual = salida.split()[0] if c1 == 0 and salida.strip() else ""
    if not actual:
        preguntar("No pude leer el main actual para respaldarlo (ORDENES.md regla 11): confirmá si seguís igual.")
    _, respaldos = git(["ls-remote", remoto, "refs/heads/respaldo/*", "refs/tags/respaldo/*"], repo, tiempo=20)
    if any(l.split()[0] == actual for l in respaldos.splitlines() if l.strip()):
        return
    etiqueta = "respaldo/main-" + datetime.now(BA).strftime("%Y%m%d-%H%M%S")
    c2, _ = git(["push", "-q", remoto, f"{actual}:refs/tags/{etiqueta}"], repo, tiempo=20)
    if c2 != 0:
        preguntar("Falta el respaldo de main (ORDENES.md regla 11). Crealo primero por GitHub: rama "
                  f"`{etiqueta}` desde main (mcp__github__create_branch), y volvé a intentar.")


# ---------------------------------------------------------------- partir el comando

def sin_heredocs(comando):
    salida, cierre = [], None
    for linea in comando.split("\n"):
        if cierre is not None:
            if linea.strip() == cierre:
                cierre = None
            continue
        m = re.search(r"<<-?\s*['\"]?([A-Za-z_][A-Za-z0-9_]*)['\"]?", linea)
        if m:
            cierre = m.group(1)
            linea = linea[: m.start()]
        salida.append(linea)
    return "\n".join(salida)


def partir(comando):
    comando = sin_heredocs(comando)
    try:
        lexico = shlex.shlex(comando.replace("\n", " ; "), posix=True, punctuation_chars=True)
        lexico.whitespace_split = True
        piezas = list(lexico)
    except ValueError:
        piezas = comando.replace("\n", " ; ").split()
    tramo = []
    for p in piezas:
        if p and set(p) <= set(";&|(){}"):
            if tramo:
                yield tramo
            tramo = []
        else:
            tramo.append(p)
    if tramo:
        yield tramo


def es_redireccion(p):
    return bool(p) and set(p) <= set("<>&") and any(c in p for c in "<>")


def sin_redirecciones(tramo):
    limpio, i = [], 0
    while i < len(tramo):
        p = tramo[i]
        if es_redireccion(p):
            i += 2
            continue
        if p.isdigit() and i + 1 < len(tramo) and es_redireccion(tramo[i + 1]):
            i += 1
            continue
        limpio.append(p)
        i += 1
    return limpio


def sin_envoltorios(tramo):
    t = list(tramo)
    while t:
        base = os.path.basename(t[0])
        if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*=.*", t[0]):
            t = t[1:]
            continue
        if base in ENVOLTORIOS:
            t = t[1:]
            while t and (t[0].startswith("-") or re.fullmatch(r"[\d.]+[smhd]?", t[0]) or re.fullmatch(r"[A-Za-z_]\w*=.*", t[0])):
                t = t[1:]
            continue
        break
    return t


# ---------------------------------------------------------------- reglas

def sql_limpio(sql):
    sql = re.sub(r"--[^\n]*", " ", sql)
    sql = re.sub(r"/\*.*?\*/", " ", sql, flags=re.S)
    sql = re.sub(r"\$([A-Za-z_]*)\$.*?\$\1\$", " ", sql, flags=re.S)
    return re.sub(r"'(?:[^']|'')*'", "''", sql)


def revisar_sql(sql):
    s = sql_limpio(sql)
    if re.search(r"(?is)\b(drop\s+(table|schema|database|materialized\s+view|view)\b|truncate\b|delete\s+from\b)", s) \
            or re.search(r"(?is)\balter\s+table\b[^;]*?\bdrop\s+column\b", s):
        preguntar(MOTIVO_BASE)


def revisar_git(args, estado):
    cwd = estado["cwd"]
    i = 0
    while i < len(args) and args[i].startswith("-"):
        if args[i] == "-C" and i + 1 < len(args):
            cwd = absoluta(args[i + 1], cwd)
            i += 2
        elif args[i] == "-c" and i + 1 < len(args):
            i += 2
        else:
            i += 1
    if i >= len(args):
        return
    orden, resto = args[i], args[i + 1:]
    rama = estado.get("rama") or rama_actual(cwd)
    planos = [a for a in resto if not a.startswith("-")]
    if orden in ("checkout", "switch"):
        if "--" in resto or (orden == "checkout" and "." in planos):
            preguntar(MOTIVO_PERDER + " (descarta cambios sin guardar)")
        if planos:
            estado["rama"] = planos[0]
        return
    if orden == "rm":
        revisar_borrado(planos, cwd)
    if orden == "clean" and not any(a in ("-n", "--dry-run") for a in resto):
        preguntar(MOTIVO_PERDER + " (`git clean` borra archivos sin versionar)")
    if orden == "reset" and "--hard" in resto:
        preguntar(MOTIVO_PERDER + " (`git reset --hard`)")
    if orden == "restore" and "--staged" not in resto and planos:
        preguntar(MOTIVO_PERDER + " (`git restore` descarta cambios)")
    if orden == "push":
        if "--dry-run" in resto or "-n" in resto:
            return
        refs = planos[1:]
        remoto = planos[0] if planos else "origin"
        if any(a in ("--delete", "-d") for a in resto) or any(r.startswith(":") for r in refs):
            preguntar("Borrar una rama remota se consulta (ORDENES.md regla 9).")
        destinos = [rama if d in ("HEAD", "@") else d for d in
                    (r.split(":")[-1].lstrip("+").replace("refs/heads/", "") for r in refs)]
        if not refs or "--all" in resto or "--mirror" in resto:
            destinos.append(rama)
        forzado = any(a in ("--force", "-f") or (a.startswith("+") and ":" in a) for a in resto) and "--force-with-lease" not in resto
        if "main" in destinos or "master" in destinos:
            if forzado:
                preguntar("Forzar la subida a main reescribe su historia: confirmalo.")
            respaldo_main(cwd, remoto)
        elif forzado:
            preguntar("`git push --force` reescribe la historia de la rama remota: confirmalo.")


def revisar_find(args, cwd):
    if not ("-delete" in args or any(os.path.basename(a) in BORRADORES for a in args)):
        return
    raices, i = [], 0
    while i < len(args) and not (args[i].startswith("-") or args[i] in ("(", "!")):
        raices.append(args[i])
        i += 1
    filtros, j = [], i
    while j < len(args):
        a = args[j]
        if a == "-delete":
            j += 1
            continue
        if a in ("-exec", "-execdir", "-ok", "-okdir"):
            while j < len(args) and args[j] not in (";", "\\;", "+"):
                j += 1
            j += 1
            continue
        filtros.append(a)
        j += 1
    try:
        r = subprocess.run(["find", *(raices or ["."]), *filtros, "-print"], cwd=cwd, capture_output=True, text=True, timeout=4)
        hallados = [x for x in r.stdout.splitlines() if x][:3000]
    except Exception:
        hallados = raices or ["."]
    revisar_borrado(hallados, cwd)


def revisar_bash(comando, cwd, nivel=0):
    if nivel > 3 or not comando:
        return
    estado = {"cwd": cwd, "rama": ""}
    for tramo in partir(comando):
        t = sin_envoltorios(sin_redirecciones(tramo))
        if not t:
            continue
        orden, args = os.path.basename(t[0]), t[1:]
        if orden in ("cd", "pushd") and args:
            destino = (raiz_repo(estado["cwd"]) or estado["cwd"]) if ("$(" in args[0] or "`" in args[0]) else absoluta(args[0], estado["cwd"])
            if os.path.isdir(destino):
                estado["cwd"] = destino
            continue
        if orden in INTERPRETES:
            for k, a in enumerate(args):
                if a.startswith("-") and not a.startswith("--") and "c" in a and k + 1 < len(args):
                    revisar_bash(args[k + 1], estado["cwd"], nivel + 1)
                    break
            continue
        if orden == "eval" and args:
            revisar_bash(" ".join(args), estado["cwd"], nivel + 1)
            continue
        if orden == "git":
            revisar_git(args, estado)
            continue
        if orden == "gh":
            texto = " ".join(args)
            if args[:2] == ["pr", "merge"] or re.search(r"/pulls/\d+/merge|/merges\b", texto):
                respaldo_main(estado["cwd"])
            if (args[:1] == ["api"] and re.search(r"-X\s*DELETE|--method\s*DELETE", texto)) or args[:2] in (["repo", "delete"], ["release", "delete"]):
                preguntar("Borrar en GitHub se consulta (ORDENES.md regla 9).")
            continue
        if orden in BORRADORES:
            revisar_borrado([a for a in args if not a.startswith("-")], estado["cwd"])
            continue
        if orden == "mv":
            planos = [a for a in args if not a.startswith("-")]
            if len(planos) >= 2:
                destino = absoluta(planos[-1], estado["cwd"])
                repo = raiz_repo(estado["cwd"])
                if destino == "/dev/null" or (repo and not destino.startswith(repo + os.sep) and destino != repo):
                    revisar_borrado(planos[:-1], estado["cwd"])
            continue
        if orden == "find":
            revisar_find(args, estado["cwd"])
            continue
        if orden in ("python", "python3", "node", "deno", "bun", "perl", "ruby") and any(a in ("-c", "-e", "--eval") for a in args):
            codigo = " ".join(args)
            if re.search(r"\b(os\.remove|os\.unlink|shutil\.rmtree|os\.rmdir|unlinkSync|rmSync|rmdirSync|fs\.rm\b|fs\.unlink|\.unlink\()", codigo) \
                    and re.search(r"cerebro|docs|migrations|\.claude|ORDENES|CLAUDE\.md|rmtree|recursive", codigo):
                preguntar(MOTIVO_BORRAR)
            continue
        if orden == "psql":
            revisar_sql(" ".join(args[k + 1] for k, a in enumerate(args) if a in ("-c", "--command") and k + 1 < len(args)))
            continue
        if orden == "supabase" and args[:2] == ["db", "reset"]:
            preguntar(MOTIVO_BASE)


# ---------------------------------------------------------------- herramientas pagas: consultar solo lo que gasta

# Servidores donde casi todo gasta: se consulta todo menos lo gratis (saldo, perfil, ayuda).
TODO_PAGO = re.compile(r"vidiq|manifold|context(-dev)?__|parallel_search|ubersuggest|supermetrics|mobbin|finestructure|codewords|railway|apiai|"
                       r"admakeai|arcads|hyperfx|blueprint-studio|adspirer|ayrshare|intuit-quickbooks|shopify", re.I)
GRATIS_SIEMPRE = re.compile(r"(balance|credits?_?(balance|usage|link)|get_?(profile|account|user|me|auth|usage|limits)|user_limits|auth_status|"
                            r"whoami|who_am_i|_help$|help$|feedback|list_?(models|projects|connectors|workspaces)|get_?task|query_tasks|"
                            r"console_|analytics_|business_|monitoring_get|guide|docs|consult_docs|search_docs|status)", re.I)
# Servidores con parte gratis: se consulta solo la acción que gasta.
CON_PARTE_PAGA = re.compile(r"kling|creative-claw|abracadabrax|logo-maker|anime-story|ugc-video|video-image-maker|ai-video-editor|8b|hyperframes|"
                            r"animatedwebs|codesign|vercel|supabase|figma|adobe|windsor|lucid|adcopilot|elevenlabs|aws|kling-ai", re.I)
ACCION_PAGA = re.compile(r"(generate|generation|render|upscale|text_to_|image_to_|motion_control|omni_ref|create_video|compose$|clone_voice|"
                         r"design_voice|lip_sync|swap_|isolate_audio|separate_music|increase_frame|scale_video|image_to_3d|remove_background|"
                         r"buy_|purchase|license|boost|run_flow|weave_run|execute_action|create_project|create_branch|create_sandbox|"
                         r"create_storage|create_drain|transfer_domain|outbound_call|batch_call|media_forge|video_editor_(instruct|create_video|export)|"
                         r"generative|fill_area|asset_generate|set_campaign_status|update_ad_status|update_campaign|request_license|run_script|"
                         r"refine_component|generate_site)", re.I)


def revisar_pago(herramienta):
    nombre = herramienta.lower()
    if not nombre.startswith("mcp__"):
        return
    corto = nombre.split("__")[-1]
    if TODO_PAGO.search(nombre) and not GRATIS_SIEMPRE.search(corto):
        preguntar(MOTIVO_PAGO)
    if re.match(r"(estimate|prepare|list|get|search|check|describe|read|view|show|find|explain|inspect)", corto.split("_", 1)[-1] if corto.startswith(("vidiq_", "creative_", "agents_")) else corto):
        return  # consultar, estimar, preparar o listar no gasta
    if CON_PARTE_PAGA.search(nombre) and ACCION_PAGA.search(corto):
        if "elevenlabs" in nombre and not re.search(r"outbound_call|batch_call", corto):
            return  # ElevenLabs Starter ya pago: solo se consultan las llamadas a gente real
        preguntar(MOTIVO_PAGO)


def main():
    try:
        entrada = json.load(sys.stdin)
    except ValueError:
        return
    if not isinstance(entrada, dict):
        return
    herramienta = str(entrada.get("tool_name", ""))
    datos = entrada.get("tool_input")
    datos = datos if isinstance(datos, dict) else {}
    cwd = entrada.get("cwd") or RAIZ_PROYECTO or os.getcwd()
    nombre = herramienta.lower()
    corto = nombre.split("__")[-1]
    try:
        if herramienta == "Bash":
            revisar_bash(str(datos.get("command", "")), cwd)
            return
        if "desktop-commander" in nombre and corto in ("start_process", "interact_with_process"):
            revisar_bash(str(datos.get("command") or datos.get("input") or ""), cwd)
            return
        if "github" in nombre or "gitkraken" in nombre:
            if corto in ("delete_file", "delete_branch"):
                preguntar("Borrar en GitHub se consulta (ORDENES.md regla 9).")
            rama = str(datos.get("branch") or datos.get("ref") or "").replace("refs/heads/", "")
            if corto == "git_push" and not rama:
                rama = rama_actual(str(datos.get("directory") or cwd))
            if corto in ("merge_pull_request", "enable_pr_auto_merge") or \
                    (corto in ("push_files", "create_or_update_file", "git_push") and rama in ("main", "master")):
                respaldo_main(str(datos.get("directory") or cwd))
            return
        if "supabase" in nombre:
            if corto in ("execute_sql", "apply_migration"):
                revisar_sql(str(datos.get("query", "")))
            elif corto in ("reset_branch", "delete_branch", "pause_project"):
                preguntar(MOTIVO_BASE)
            elif corto == "merge_branch":
                preguntar("Integrar una rama de la base en producción se consulta (ORDENES.md regla 11).")
        revisar_pago(herramienta)
    except Decision as d:
        print(json.dumps({"hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": d.decision,
            "permissionDecisionReason": d.motivo,
        }}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # un fallo del control no puede frenar el trabajo
        print(f"bloqueos.py: {error}", file=sys.stderr)
    sys.exit(0)
