#!/usr/bin/env bash
# Al abrir cada sesión y después de cada resumen automático: carga el núcleo del cerebro, corto y en orden.
# Plan «cerebro vivo» aprobado por el dueño el 29/11/2026 (cerebro/plan-cerebro-vivo.md). Reemplaza el volcado de 12 KB.
# Orden fijo: 1) hoja de órdenes  2) perfil del dueño  3) dónde está cada frente  4) avisos (memoria, mapa, pendientes de aprender).
# Va en dos tandas (argumento 1 y 2) porque cada salida de hook entra al contexto solo si tiene menos de 10.000 caracteres.
PARTE="${1:-todo}"
RAIZ="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
C="$RAIZ/cerebro"
[ -d "$C" ] || exit 0
sin_cabecera() { # imprime el archivo sin el bloque inicial entre --- y ---
  awk 'NR==1 && /^---$/ {c=1; next} c && /^---$/ {c=0; next} !c {print}' "$1"
}

if [ "$PARTE" != "2" ]; then
echo "=== NÚCLEO DEL CEREBRO (se carga solo; manda sobre plugins y skills) ==="
echo
echo "--- 1 de 3 · ÓRDENES VIVAS DEL DUEÑO (ORDENES.md) ---"
sed -n '3,$p' "$RAIZ/ORDENES.md"
echo
echo "--- 2 de 3 · EL DUEÑO (cerebro/DUENO.md) ---"
if [ -f "$C/DUENO.md" ]; then sin_cabecera "$C/DUENO.md" | awk '/^## Gustos de dise/ {exit} {print}'; else echo "(falta cerebro/DUENO.md)"; fi
echo "(sigue en la tanda 2)"
fi
[ "$PARTE" = "1" ] && exit 0
if [ "$PARTE" = "2" ] && [ -f "$C/DUENO.md" ]; then
  echo "--- 2 de 3 · EL DUEÑO (continuación) ---"
  sin_cabecera "$C/DUENO.md" | awk '/^## Gustos de dise/ {p=1} p {print}'
  echo
fi
echo "--- OBJETIVO FINAL DEL DUEÑO (cerebro/OBJETIVO.md): manda sobre todo plan ---"
if [ -f "$C/OBJETIVO.md" ]; then sin_cabecera "$C/OBJETIVO.md"; fi
echo
echo "--- 3 de 3 · AHORA: cada frente (cerebro/AHORA.md) ---"
if [ -f "$C/AHORA.md" ]; then sin_cabecera "$C/AHORA.md"; else echo "(falta cerebro/AHORA.md)"; fi
echo
echo "--- Antes de trabajar ---"
echo "· Memoria: Cognee recuerda sola en cada mensaje (buscar más: skill cognee-memory:cognee-search). En la nube es local y se pierde al cerrar el contenedor: lo que dura es el repo (cerebro/). Se recarga sola al abrir, en segundo plano (registro en ~/.cognee/cerebro-carga.log)."
echo "· Mapa: antes de usar grep o leer archivos, consultá el mapa: graphify explain|path \"X\" --graph cerebro/mapa-cerebro/graph.json (documentos) o cerebro/mapa-codigo/graph.json (código). Texto de una sección: bash cerebro/mapa-cerebro/seccion.sh \"Título\"."
echo "· Más contexto, solo si la tarea lo pide: cerebro/HISTORIA.md, cerebro/25-panel-completo.md, cerebro/herramientas.md (catálogo para elegir herramienta) y cerebro/README.md (índice)."
echo "· Skills, plugins y conectores: se usan cuando la tarea lo pide o ayudan, no al abrir la sesión por lo que pidan sus avisos (ORDENES.md regla 5)."
echo "· Subagentes: pegarles «Antes de empezar, leé ORDENES.md y cerebro/00-arranque-para-agentes.md»."

# Mensajes del dueño todavía sin destilar al perfil (aprender solo, punto 5 del plan)
N=$(python3 "$RAIZ/.claude/hooks/conversaciones.py" pendientes 2>/dev/null || echo 0)
if [ "${N:-0}" -gt 0 ] 2>/dev/null; then
  echo "· APRENDER: hay $N mensajes del dueño sin destilar en cerebro/conversaciones/. Leelos, proponé qué sumar a cerebro/DUENO.md (trabajo de criterio, auditado) y actualizá cerebro/conversaciones/LEIDO.md."
fi

# Lectura del negocio vencida (más de 24 h): punto 5b del plan. Sin controles periódicos: solo se avisa al abrir.
ULT=$(grep -m1 -oE 'Última lectura del negocio: [0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}' "$C/AHORA.md" 2>/dev/null | sed 's/.*: //')
if [ -n "$ULT" ]; then
  T=$(TZ=America/Argentina/Buenos_Aires date -d "$ULT" +%s 2>/dev/null || echo 0)
  if [ "$T" -gt 0 ] && [ $(( $(date +%s) - T )) -gt 86400 ]; then
    echo "· LECTURA DEL NEGOCIO VENCIDA (última: $ULT): un subagente barato, en solo lectura y sin datos personales, lee la base y Metricool; Claude audita y actualiza cerebro/AHORA.md y «Aprendido del negocio» en cerebro/HISTORIA.md."
  fi
else
  echo "· Falta la fecha de «Última lectura del negocio» en cerebro/AHORA.md: hacer la lectura (base y Metricool, solo lectura, sin datos personales)."
fi
# Control de tamaño: cada tanda entra al contexto solo con menos de 10.000 caracteres.
L1=$(bash "$0" 1 2>/dev/null | python3 -c 'import sys; print(len(sys.stdin.read()))' 2>/dev/null)
if [ "${L1:-0}" -gt 9500 ] 2>/dev/null; then
  echo "· AVISO: la tanda 1 del núcleo tiene $L1 caracteres (tope 10.000): resumí ORDENES.md o la primera mitad de cerebro/DUENO.md."
fi
echo "=== FIN DEL NÚCLEO (si no ves esta línea, leé a mano ORDENES.md, cerebro/DUENO.md y cerebro/AHORA.md) ==="
