#!/usr/bin/env bash
# Muestra el texto de una sección del cerebro por su título (reemplaza a `graphify section`, que no lee
# los archivos porque el mapa guarda rutas relativas a donde se armó). Uso: bash cerebro/mapa-cerebro/seccion.sh "Título" [máx. líneas]
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"; T="$1"; MAX="${2:-80}"
[ -n "$T" ] || { echo "Uso: seccion.sh \"Título de la sección\""; exit 1; }
cd "$RAIZ" || exit 1
grep -rnFi --include='*.md' -e "$T" ORDENES.md CLAUDE.md cerebro .claude/referencias 2>/dev/null | grep -E '^[^:]+:[0-9]+:#+ ' | grep -v '/chats/\|/mapa-' | head -3 |
while IFS=: read -r archivo linea _; do
  echo "=== $archivo:$linea"
  awk -v l="$linea" -v m="$MAX" 'NR==l {n=gsub(/#/,"#",$0); split($0,a," "); nivel=length(a[1]); print; c=1; next}
    NR>l { if ($0 ~ /^#+ / ) { split($0,b," "); if (length(b[1])<=nivel) exit } ; if (c++<m) print }' "$archivo"
done
