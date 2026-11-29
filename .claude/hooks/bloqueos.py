#!/usr/bin/env python3
"""Bloqueos por código (ORDENES.md reglas 9 y 11). Corre antes de cada herramienta (PreToolUse).

- Borrar archivos versionados (rm, git rm, find -delete, mover fuera del repo y parecidos): NEGADO.
  Se archiva con `git mv <archivo> archivo/` y motivo.
- Borrar ramas remotas, archivos por GitHub o datos de la base (drop table, truncate, delete from): NEGADO.
- Subir a main (git push a main, integrar un PR, integración automática): PIDE CONFIRMACIÓN al dueño.
- Lo que puede perder trabajo sin borrar un archivo versionado (git clean, reset --hard, restore,
  stash drop, branch -D, push --force, borrar desde python o node): PIDE CONFIRMACIÓN.
Lo pago se bloquea aparte, en `permissions.deny` de `.claude/settings.json`.
Si no hay nada que objetar, no imprime nada. Ante cualquier falla interna, deja pasar (no frena el trabajo).
Revisado el 29/11/2026 con la auditoría de seguridad (hallazgos 1 a 11).
"""
import json
import os
import re
import shlex
import subprocess
import sys

REGLA_BORRAR = (
    "ORDENES.md regla 9: nada se borra. Archivá con `git mv <archivo> archivo/` (o pasalo a borrador) "
    "y anotá el motivo. Si de verdad hay que borrar, lo decide el dueño."
)
REGLA_MAIN = "ORDENES.md regla 11: subir a main pide la confirmación del dueño."
REGLA_BASE = (
    "ORDENES.md regla 9: nada se borra en la base (drop table, drop column, truncate, delete from). "
    "Se archiva con una marca (por ejemplo `archivado_en`) y motivo."
)
REGLA_PERDER = "Este comando puede perder trabajo (ORDENES.md regla 9). Confirmalo antes."

ENVOLTORIOS = {"sudo", "command", "time", "nohup", "nice", "exec", "builtin", "env", "stdbuf", "timeout", "xargs"}
INTERPRETES = {"bash", "sh", "zsh", "dash", "ksh"}
BORRADORES = {"rm", "unlink", "shred", "rmdir"}


class Decision(Exception):
    def __init__(self, decision, motivo):
        self.decision, self.motivo = decision, motivo


def negar(motivo):
    raise Decision("deny", motivo)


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
    """True si alguna ruta (archivo, carpeta o patrón) incluye algo que git sigue. Una consulta por repo.
    Lo que está en /tmp (copias de trabajo, scratchpad) no cuenta."""
    por_repo = {}
    for r in rutas:
        a = absoluta(r, cwd)
        if a.startswith(("/tmp/", "/var/tmp/", "/dev/")):
            continue
        es_git = os.path.basename(a) == ".git" or "/.git/" in a
        repo = raiz_repo(os.path.dirname(a) if es_git or not os.path.isdir(a) else a)
        if not repo:
            continue
        if a == repo or es_git:
            return True
        por_repo.setdefault(repo, []).append(os.path.relpath(a, repo))
    for repo, rel in por_repo.items():
        codigo, salida = git(["ls-files", "-z", "--", *rel], repo, tiempo=6)
        if codigo == 0 and salida.strip("\0"):
            return True
    return False

def rama_actual(cwd):
    _, salida = git(["rev-parse", "--abbrev-ref", "HEAD"], cwd)
    return salida.strip()


# ---------------------------------------------------------------- partir el comando

def sin_heredocs(comando):
    """Saca el cuerpo de los heredoc (texto que se escribe, no que se ejecuta)."""
    salida, lineas, cierre = [], comando.split("\n"), None
    for linea in lineas:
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
    """Saca «> archivo», «2>&1», «2>/dev/null»: no son argumentos del comando."""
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

SQL_COLUMNA = re.compile(r"(?is)\balter\s+table\b[^;]*?\bdrop\s+column\b")


def sql_limpio(sql):
    sql = re.sub(r"--[^\n]*", " ", sql)
    sql = re.sub(r"/\*.*?\*/", " ", sql, flags=re.S)
    sql = re.sub(r"\$([A-Za-z_]*)\$.*?\$\1\$", " ", sql, flags=re.S)  # cuerpos de funciones
    sql = re.sub(r"'(?:[^']|'')*'", "''", sql)  # textos entre comillas
    return sql


def revisar_sql(sql):
    s = sql_limpio(sql)
    if re.search(r"(?is)\b(drop\s+(table|schema|database|materialized\s+view|view)\b|truncate\b|delete\s+from\b)", s) \
            or SQL_COLUMNA.search(s):
        negar(REGLA_BASE)


def destinos_push(resto, rama):
    planos = [a for a in resto if not a.startswith("-")]
    refs = planos[1:]
    if any(a in ("--delete", "-d") for a in resto) or any(r.startswith(":") for r in refs):
        negar("ORDENES.md regla 9: no se borran ramas remotas. " + REGLA_BORRAR)
    destinos = []
    for r in refs:
        d = r.split(":")[-1].lstrip("+").replace("refs/heads/", "")
        destinos.append(rama if d in ("HEAD", "@") else d)
    if not refs or "--all" in resto or "--mirror" in resto:
        destinos.append(rama)
    return destinos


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
    if orden in ("checkout", "switch"):
        planos = [a for a in resto if not a.startswith("-")]
        if "--" in resto or (orden == "checkout" and "." in planos):
            preguntar(REGLA_PERDER + " (descarta cambios sin guardar)")
        if planos:
            estado["rama"] = planos[0]
        return
    if orden == "rm":
        if "--cached" in resto:
            preguntar("Sacar del repo sin borrar del disco (`git rm --cached`): confirmalo. " + REGLA_BORRAR)
        negar(REGLA_BORRAR)
    if orden == "clean" and not any(a in ("-n", "--dry-run") for a in resto):
        preguntar(REGLA_PERDER + " (`git clean` borra archivos sin versionar)")
    if orden == "reset" and "--hard" in resto:
        preguntar(REGLA_PERDER + " (`git reset --hard`)")
    if orden == "restore" and "--staged" not in resto:
        preguntar(REGLA_PERDER + " (`git restore` descarta cambios)")
    if orden == "stash" and resto[:1] and resto[0] in ("drop", "clear"):
        preguntar(REGLA_PERDER + " (`git stash drop/clear`)")
    if orden == "branch" and any(a in ("-D", "-d", "--delete") or a.startswith("-D") for a in resto):
        preguntar("Borrar una rama local: confirmalo. " + REGLA_BORRAR)
    if orden == "worktree" and resto[:1] == ["remove"] and "--force" in resto:
        preguntar(REGLA_PERDER + " (`git worktree remove --force`)")
    if orden == "push":
        if "--dry-run" in resto or "-n" in resto:
            return
        destinos = destinos_push(resto, rama)
        if "main" in destinos or "master" in destinos:
            preguntar(REGLA_MAIN)
        if any(a in ("--force", "-f") or (a.startswith("+") and ":" in a) for a in resto) and "--force-with-lease" not in resto:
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
    if hallados and versionados(hallados, cwd):
        negar(REGLA_BORRAR)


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
            if "$(" in args[0] or "`" in args[0]:
                destino = raiz_repo(estado["cwd"]) or estado["cwd"]
            else:
                destino = absoluta(args[0], estado["cwd"])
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
            if args[:2] == ["pr", "merge"] or re.search(r"/pulls/\d+/merge|/merges\b|auto-?merge", texto):
                preguntar(REGLA_MAIN)
            if args[:1] == ["api"] and re.search(r"-X\s*DELETE|--method\s*DELETE", texto):
                negar(REGLA_BORRAR)
            if args[:2] in (["repo", "delete"], ["release", "delete"]):
                negar(REGLA_BORRAR)
            continue
        if orden in BORRADORES:
            objetivos = [a for a in args if not a.startswith("-")]
            if objetivos and versionados(objetivos, estado["cwd"]):
                negar(REGLA_BORRAR)
            continue
        if orden == "mv":
            planos = [a for a in args if not a.startswith("-")]
            if len(planos) >= 2:
                destino = absoluta(planos[-1], estado["cwd"])
                repo = raiz_repo(estado["cwd"])
                fuera = destino == "/dev/null" or (repo and not destino.startswith(repo + os.sep) and destino != repo)
                if fuera and versionados(planos[:-1], estado["cwd"]):
                    negar("Mover archivos versionados fuera del repo es como borrarlos. " + REGLA_BORRAR)
            continue
        if orden == "find":
            revisar_find(args, estado["cwd"])
            continue
        if orden in ("python", "python3", "node", "deno", "bun", "perl", "ruby") and any(a in ("-c", "-e", "--eval") for a in args):
            codigo = " ".join(args)
            if re.search(r"\b(os\.remove|os\.unlink|shutil\.rmtree|os\.rmdir|unlinkSync|rmSync|rmdirSync|fs\.rm\b|fs\.unlink|Path\([^)]*\)\.unlink|unlink\()", codigo):
                preguntar("Borrar archivos desde " + orden + ": confirmalo. " + REGLA_BORRAR)
            continue
        if orden == "psql":
            sql = " ".join(args[k + 1] for k, a in enumerate(args) if a in ("-c", "--command") and k + 1 < len(args))
            revisar_sql(sql)
            continue
        if orden == "supabase" and args[:2] == ["db", "reset"]:
            negar(REGLA_BASE)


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
    cwd = entrada.get("cwd") or os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd()
    nombre = herramienta.lower()
    corto = nombre.split("__")[-1]
    try:
        if herramienta == "Bash":
            revisar_bash(str(datos.get("command", "")), cwd)
        elif "desktop-commander" in nombre and corto in ("start_process", "interact_with_process"):
            revisar_bash(str(datos.get("command") or datos.get("input") or ""), cwd)
        elif "github" in nombre or "gitkraken" in nombre:
            if corto in ("delete_file", "delete_branch"):
                negar(REGLA_BORRAR)
            if corto in ("merge_pull_request", "enable_pr_auto_merge"):
                preguntar(REGLA_MAIN)
            rama = str(datos.get("branch") or datos.get("ref") or "")
            if corto == "git_push" and not rama:
                rama = rama_actual(str(datos.get("directory") or cwd))
            if corto in ("push_files", "create_or_update_file", "git_push") and rama.replace("refs/heads/", "") in ("main", "master"):
                preguntar(REGLA_MAIN)
        elif "supabase" in nombre:
            if corto in ("execute_sql", "apply_migration"):
                revisar_sql(str(datos.get("query", "")))
            elif corto in ("reset_branch", "delete_branch", "pause_project"):
                negar(REGLA_BASE)
            elif corto == "merge_branch":
                preguntar("Integrar una rama de la base en producción: confirmalo (ORDENES.md regla 11).")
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
