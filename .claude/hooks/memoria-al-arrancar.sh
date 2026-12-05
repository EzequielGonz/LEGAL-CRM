#!/usr/bin/env bash
# Al abrir la sesión: recarga sola la memoria (Cognee) con el núcleo del cerebro, en segundo plano.
# Motivo (29/11): en la nube Cognee es local y se pierde al cerrar el contenedor. Lo que dura es el repo.
# Solo carga lo que falta o cambió (huella guardada en ~/.cognee/cerebro-cargado.txt), así no gasta de más.
# No imprime nada ni frena el arranque: todo corre aparte y deja su registro en ~/.cognee/cerebro-carga.log.
RAIZ="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
if [ "${1:-}" != "--ya" ]; then
  nohup bash "$0" --ya >/dev/null 2>&1 &
  exit 0
fi
REG="$HOME/.cognee/cerebro-carga.log"; HUELLAS="$HOME/.cognee/cerebro-cargado.txt"
mkdir -p "$HOME/.cognee"; touch "$HUELLAS"
S=$(find "$HOME/.claude/plugins" -name cognee-remember.sh -path '*scripts*' 2>/dev/null | head -1)
[ -n "$S" ] || exit 0
D=$(dirname "$S")
echo "$(date -Is) inicio" >> "$REG"
# Esperar a que el servidor local arranque (lo levanta el propio plugin), hasta 3 minutos
for _ in $(seq 1 36); do
  "$D/cognee-doctor.sh" --json 2>/dev/null | grep -q '"reachable": true' && break
  sleep 5
done
"$D/cognee-doctor.sh" --json 2>/dev/null | grep -q '"reachable": true' || { echo "$(date -Is) sin servidor" >> "$REG"; exit 0; }
# El servidor necesita s3fs para leer archivos (faltaba el 29/11)
PY=/root/.cognee-plugin/venv/bin/python
if [ -x "$PY" ] && ! "$PY" -c 'import s3fs' 2>/dev/null; then
  uv pip install -q --python "$PY" s3fs >> "$REG" 2>&1 || true
fi
# ¿La memoria está vacía? Entonces se carga todo de nuevo.
if "$D/cognee-search.sh" "dueño" 1 --graph 2>&1 | grep -q 'no graph\|No searchable'; then : > "$HUELLAS"; fi
for f in ORDENES.md cerebro/DUENO.md cerebro/AHORA.md cerebro/HISTORIA.md cerebro/herramientas.md; do
  [ -f "$RAIZ/$f" ] || continue
  h=$(sha256sum "$RAIZ/$f" | cut -c1-16)
  grep -q "^$f $h$" "$HUELLAS" && continue
  ns=project_docs; [ "$f" = cerebro/DUENO.md ] && ns=user_context
  if COGNEE_REMEMBER_WAIT_SECONDS=0 "$S" --file "$RAIZ/$f" --node-set "$ns" 2>&1 | grep -q '"ok": true'; then
    grep -v "^$f " "$HUELLAS" > "$HUELLAS.tmp"; echo "$f $h" >> "$HUELLAS.tmp"; mv "$HUELLAS.tmp" "$HUELLAS"
    echo "$(date -Is) cargado $f" >> "$REG"
  else
    echo "$(date -Is) falló $f" >> "$REG"
  fi
done
echo "$(date -Is) fin" >> "$REG"
