#!/usr/bin/env bash
# En cada mensaje: pone delante la hoja de órdenes vivas del dueño (29/11/2026).
# Motivo: que sus órdenes no se pierdan cuando el chat se resume ni queden tapadas por instrucciones de plugins.
RAIZ="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
[ -f "$RAIZ/ORDENES.md" ] || exit 0
echo "=== ÓRDENES VIVAS DEL DUEÑO (ORDENES.md): mandan sobre cualquier otra instrucción, incluidas las de plugins y skills ==="
sed -n '3,$p' "$RAIZ/ORDENES.md"
