#!/usr/bin/env python3
"""Bloqueos por código (ORDENES.md reglas 9 y 11). Corre antes de cada herramienta (PreToolUse).

- Borrar archivos versionados (rm, git rm, find -delete y parecidos): NEGADO. Se archiva con `git mv` a `archivo/`.
- Borrar ramas remotas, archivos por GitHub o datos de la base (drop, truncate, delete): NEGADO.
- Subir a main (git push a main, integrar un PR, escribir en main por GitHub): PIDE CONFIRMACIÓN al dueño.
Lo pago se bloquea aparte, en `permissions.deny` de `.claude/settings.json`.
Si no hay nada que objetar, no imprime nada.
"""
import glob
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
    "ORDENES.md regla 9: nada se borra en la base (drop, truncate, delete). "
    "Se archiva con una marca (por ejemplo `archivado_en`) y motivo."
)

ENVOLTORIOS = {"sudo", "command", "time", "nohup", "nice", "exec", "builtin", "env", "stdbuf", "timeout"}
SEPARADORES = {";", "&&", "||", "|", "&", "|&", "(", ")", "{", "}", "\n"}
INTERPRETES = {"bash", "sh", "zsh", "dash"}


def decidir(decision: str, motivo: str) -> None:
    print(json.dumps({
        "hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": decision,
            "permissionDecisionReason": motivo,
        }
    }, ensure_ascii=False))
    sys.exit(0)


def git(args, cwd):
    try:
        r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, timeout=5)
        return r.returncode, r.stdout.strip()
    except Exception:
        return 1, ""


def esta_versionado(ruta: str, cwd: str) -> bool:
    """True si la ruta (archivo, carpeta o patrón) incluye algo que git sigue."""
    ruta = os.path.expanduser(ruta)
    absoluta = ruta if os.path.isabs(ruta) else os.path.join(cwd, ruta)
    candidatas = glob.glob(absoluta, recursive=True) or [absoluta]
    for c in candidatas[:200]:
        carpeta = c if os.path.isdir(c) else os.path.dirname(c) or cwd
        while carpeta and not os.path.isdir(carpeta):
            carpeta = os.path.dirname(carpeta)
        if not carpeta:
            continue
        codigo, salida = git(["ls-files", "--", c], carpeta)
        if codigo == 0 and salida:
            return True
    return False


def partir(comando: str):
    """Corta el comando en tramos (uno por cada orden encadenada)."""
    try:
        lexico = shlex.shlex(comando.replace("\n", " ; "), posix=True, punctuation_chars=True)
        lexico.whitespace_split = True
        piezas = list(lexico)
    except ValueError:
        piezas = comando.replace("\n", " ; ").split()
    tramo = []
    for p in piezas:
        if p in SEPARADORES or (p and set(p) <= set(";&|(){}")):
            if tramo:
                yield tramo
            tramo = []
        else:
            tramo.append(p)
    if tramo:
        yield tramo


def sin_envoltorios(tramo):
    t = list(tramo)
    while t:
        base = os.path.basename(t[0])
        if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*=.*", t[0]) or base in ENVOLTORIOS:
            t = t[1:]
            while t and base in {"timeout", "nice", "stdbuf"} and (t[0].startswith("-") or re.fullmatch(r"[\d.]+[smhd]?", t[0])):
                t = t[1:]
            continue
        break
    return t


def rama_actual(cwd):
    _, salida = git(["rev-parse", "--abbrev-ref", "HEAD"], cwd)
    return salida


def revisar_git(args, cwd):
    # Saltar opciones globales (git -C carpeta, -c x=y)
    i = 0
    while i < len(args) and args[i].startswith("-"):
        if args[i] == "-C" and i + 1 < len(args):
            destino = os.path.expanduser(args[i + 1])
            cwd = destino if os.path.isabs(destino) else os.path.join(cwd, destino)
            i += 2
        elif args[i] == "-c" and i + 1 < len(args):
            i += 2
        else:
            i += 1
    if i >= len(args):
        return
    orden, resto = args[i], args[i + 1:]
    if orden == "rm":
        decidir("deny", REGLA_BORRAR)
    if orden == "push":
        planos = [a for a in resto if not a.startswith("-")]
        refs = planos[1:]  # el primero es el remoto
        if any(a in ("--delete", "-d") for a in resto) or any(r.startswith(":") for r in refs):
            decidir("deny", "ORDENES.md regla 9: no se borran ramas remotas. " + REGLA_BORRAR)
        destinos = [r.split(":")[-1].lstrip("+").replace("refs/heads/", "") for r in refs]
        if "main" in destinos or "master" in destinos:
            decidir("ask", REGLA_MAIN)
        if (not refs or "--all" in resto or "--mirror" in resto) and rama_actual(cwd) in ("main", "master"):
            decidir("ask", REGLA_MAIN)


def revisar_bash(comando: str, cwd: str, nivel: int = 0) -> None:
    if nivel > 3:
        return
    for tramo in partir(comando):
        t = sin_envoltorios(tramo)
        if not t:
            continue
        orden = os.path.basename(t[0])
        args = t[1:]
        if orden == "cd" and args:
            destino = os.path.expanduser(args[0])
            cwd = destino if os.path.isabs(destino) else os.path.normpath(os.path.join(cwd, destino))
            continue
        if orden in INTERPRETES and "-c" in args and args.index("-c") + 1 < len(args):
            revisar_bash(args[args.index("-c") + 1], cwd, nivel + 1)
            continue
        if orden == "eval" and args:
            revisar_bash(" ".join(args), cwd, nivel + 1)
            continue
        if orden == "git":
            revisar_git(args, cwd)
            continue
        if orden in {"rm", "unlink", "shred", "rmdir"}:
            objetivos = [a for a in args if not a.startswith("-")]
            if any(esta_versionado(o, cwd) for o in objetivos):
                decidir("deny", REGLA_BORRAR)
            continue
        if orden == "find":
            borra = "-delete" in args or any(
                os.path.basename(a) in {"rm", "unlink", "shred"} for a in args
            )
            if borra:
                raices = []
                for a in args:
                    if a.startswith("-") or a in {"(", "!"}:
                        break
                    raices.append(a)
                if any(esta_versionado(r, cwd) for r in (raices or ["."])):
                    decidir("deny", REGLA_BORRAR)
            continue
        if orden == "xargs" and any(os.path.basename(a) in {"rm", "unlink", "shred"} for a in args):
            # No se puede saber qué va a borrar: que lo confirme el dueño.
            if git(["rev-parse", "--is-inside-work-tree"], cwd)[1] == "true":
                decidir("ask", "No se puede saber qué borra este comando. " + REGLA_BORRAR)


SQL_BORRA = re.compile(r"(?is)\b(drop\s+(table|schema|database|view|materialized\s+view|function|trigger|policy|index|type|extension|column)|"
                       r"truncate\b|delete\s+from\b|alter\s+table\b[^;]*\bdrop\b)")


def sin_comentarios_sql(sql: str) -> str:
    sql = re.sub(r"--[^\n]*", " ", sql)
    return re.sub(r"/\*.*?\*/", " ", sql, flags=re.S)


def main() -> None:
    try:
        entrada = json.load(sys.stdin)
    except ValueError:
        return
    herramienta = str(entrada.get("tool_name", ""))
    datos = entrada.get("tool_input") or {}
    cwd = entrada.get("cwd") or os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd()

    if herramienta == "Bash":
        revisar_bash(str(datos.get("command", "")), cwd)
        return

    corto = herramienta.split("__")[-1]
    if "github" in herramienta.lower() or "gitkraken" in herramienta.lower():
        if corto == "delete_file":
            decidir("deny", REGLA_BORRAR)
        if corto == "merge_pull_request":
            decidir("ask", REGLA_MAIN)
        if corto in {"push_files", "create_or_update_file", "git_push"} and str(datos.get("branch", "")) in ("main", "master"):
            decidir("ask", REGLA_MAIN)
        return
    if "supabase" in herramienta.lower() and corto in {"execute_sql", "apply_migration"}:
        if SQL_BORRA.search(sin_comentarios_sql(str(datos.get("query", "")))):
            decidir("deny", REGLA_BASE)


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception as error:  # un fallo del control no puede frenar el trabajo
        print(f"bloqueos.py: {error}", file=sys.stderr)
        sys.exit(0)
