#!/usr/bin/env bash
# Laboratorio aislado · ensayo de vuelta atrás (0B.4). Solo base local y datos inventados.
#   bash tests/laboratorio/ensayo-retorno.sh preparar → base de ensayo y las dos versiones (una compilación: la buena, y una copia con una falla)
#   bash tests/laboratorio/ensayo-retorno.sh          → el ensayo (unos 5 minutos); el resultado queda en LAB_DIR/retorno/FECHA
# Qué hace: recorre la versión buena, guarda y restaura una copia de la base, publica la versión fallada,
# la detecta con el recorrido, anota una tarea mientras está fallada, vuelve a la buena y compara
# navegación, datos y tareas. Usa sus propios puertos, base y datos.
# Ojo: «preparar» compila en esta carpeta de código; no lo corras donde haya otro panel andando.
set -euo pipefail
cd "$(dirname "$0")/../.."
export LAB_PG="${LAB_PG:-55433}" LAB_DB="${LAB_DB:-crm_lab_retorno}" LAB_PUERTO="${LAB_PUERTO:-3120}" LAB_API="${LAB_API:-54370}" LAB_REST="${LAB_REST:-54371}" LAB_DIR="${LAB_DIR:-/var/lib/crm-lab-retorno}"
export LAB_MODO=start LAB_URL="http://localhost:$LAB_PUERTO" LAB_PIN="${LAB_PIN:-73195284}" NODE_PATH="${NODE_PATH:-$(npm root -g)}"
unset LAB_RELOJ
fallar() { echo "NO PASÓ: $*" >&2; exit 1; }
[ "$LAB_DB" != crm_pruebas ] || fallar "el ensayo no usa crm_pruebas, que es del laboratorio común."
BUENA="$PWD"; FALLADA="$LAB_DIR/version-fallada"; COPIA="${LAB_DB}_copia"
PSQL="psql -h 127.0.0.1 -p $LAB_PG -U postgres -X -At -v ON_ERROR_STOP=1"
PANTALLA_FALLADA=".next/server/app/contactos/page.js"
PANEL=""; API=""
cerrar_panel() { if [ -n "$PANEL" ]; then kill "$PANEL" 2>/dev/null || true; wait "$PANEL" 2>/dev/null || true; PANEL=""; fi; }
limpiar() { cerrar_panel; if [ -n "$API" ]; then kill "$API" 2>/dev/null || true; wait "$API" 2>/dev/null || true; fi; }
trap limpiar EXIT; trap 'exit 143' TERM INT

esperar() { local i; for ((i = 0; i < 120; i++)); do if node -e 'fetch(process.argv[1]).then((r)=>process.exit(r.status<500?0:1),()=>process.exit(1))' "$1"; then return 0; fi; kill -0 "$2" 2>/dev/null || return 1; sleep 0.25; done; return 1; }
abrir_api() { bash tests/laboratorio/levantar.sh api > "$LAB_DIR/api.log" 2>&1 & API=$!; esperar "http://127.0.0.1:$LAB_API/laboratorio" "$API" || { cat "$LAB_DIR/api.log" >&2; fallar "la API no arrancó"; }; }

if [ "${1:-}" = preparar ]; then
  mkdir -p "$LAB_DIR"
  bash tests/laboratorio/levantar.sh base
  abrir_api
  bash tests/laboratorio/levantar.sh compilar
  # La versión fallada es la buena ya compilada, con una sola diferencia: la pantalla Contactos se rompe
  # al abrirla. Así no hace falta una segunda compilación. La copia anterior se aparta, no se borra.
  if [ -d "$FALLADA" ]; then mv "$FALLADA" "$FALLADA-$(date +%Y%m%d-%H%M%S)"; fi
  mkdir -p "$FALLADA/tests"
  cp -a tests/laboratorio "$FALLADA/tests/"
  tar --exclude=.next/cache -cf - .next public package.json $(ls next.config.* 2>/dev/null) | tar -xf - -C "$FALLADA"
  ln -s "$(readlink -f node_modules)" "$FALLADA/node_modules"
  [ -f "$PANTALLA_FALLADA" ] || fallar "no está $PANTALLA_FALLADA compilada: elegí otra pantalla para la falla conocida."
  { echo 'throw new Error("Falla conocida del ensayo de vuelta atrás");'; cat "$PANTALLA_FALLADA"; } > "$FALLADA/$PANTALLA_FALLADA"
  echo "OK preparado"; exit 0
fi

[ -f "$BUENA/.next/BUILD_ID" ] && [ -f "$FALLADA/.next/BUILD_ID" ] || fallar "falta compilar. Primero: ensayo-retorno.sh preparar"
R="$LAB_DIR/retorno/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$R"
decir() { echo "$*" | tee -a "$R/resultado.txt"; }

abrir_panel() { bash "$1/tests/laboratorio/levantar.sh" panel > "$R/panel-$2.log" 2>&1 & PANEL=$!; esperar "$LAB_URL/login" "$PANEL" || { cat "$R/panel-$2.log" >&2; fallar "el panel ($2) no arrancó"; }; }
recorrer() { node tests/laboratorio/recorrer.cjs "$R/$1" > "$R/recorrido-$1.txt" || fallar "el recorrido «$1» no terminó"; }
cero_salidas() { bash tests/laboratorio/levantar.sh salidas > "$R/salidas-$1.txt" || { cat "$R/salidas-$1.txt" >&2; fallar "hubo intentos de salida con la versión $1"; }; }
# Una línea por fila: tabla y huella de su contenido completo. Así se ve si algo se perdió o cambió, y dónde.
huellas() {
  $PSQL -d "$1" -c "select format('select %L || '' '' || md5(t::text) from public.%I t;', tablename, tablename) from pg_tables where schemaname = 'public' order by 1" > "$R/huellas.sql"
  $PSQL -d "$1" -f "$R/huellas.sql" | LC_ALL=C sort
}
por_tabla() { cut -d' ' -f1 | sort | uniq -c | awk '{printf "%s%s (%s)", (NR>1?", ":""), $2, $1} END {if (!NR) printf "ninguna"}'; }
# Recordatorio por la misma ruta que usa el panel, con la sesión del PIN. Escribe el id o el número de pendientes.
tarea() {
  node -e '
    const [base, pin, que, contactId] = process.argv.slice(1);
    (async () => {
      const i = await fetch(base + "/api/acceso/ingresar", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ pin }) });
      if (!i.ok) throw new Error("no ingresó: " + i.status);
      const headers = { "content-type": "application/json", origin: base, cookie: i.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") };
      const r = que === "crear"
        ? await fetch(base + "/api/recordatorios", { method: "POST", headers, body: JSON.stringify({ perfil: "juridico", contactId, frase: "recordame llamar mañana a las 10 h" }) })
        : await fetch(base + "/api/recordatorios?perfil=juridico&contactId=" + contactId, { headers });
      const j = await r.json();
      if (!r.ok) throw new Error(r.status + " " + JSON.stringify(j));
      console.log(que === "crear" ? j.recordatorio.id : j.recordatorios.map((x) => x.id).join(" "));
    })().catch((e) => { console.error(e.message); process.exit(1); });' "$LAB_URL" "$LAB_PIN" "$1" "$2"
}

decir "Ensayo de vuelta atrás · $(TZ=America/Argentina/Buenos_Aires date '+%d/%m/%Y %H:%M') AR · versión $(git rev-parse --short HEAD 2>/dev/null || echo 'sin git')"
abrir_api

abrir_panel "$BUENA" buena; recorrer buena; cero_salidas buena; cerrar_panel
node tests/laboratorio/comparar.cjs --limpio "$R/buena/informe.json" || fallar "la versión buena ya viene con fallas o errores de consola"
decir "1. Versión buena recorrida: $(node -p 'require(process.argv[1]).length' "$R/buena/informe.json") pantallas sin fallas."

pg_dump -h 127.0.0.1 -p "$LAB_PG" -U postgres -Fc -f "$R/base.dump" "$LAB_DB"
$PSQL -q -d postgres -c "drop database if exists $COPIA with (force)" -c "create database $COPIA"
pg_restore -h 127.0.0.1 -p "$LAB_PG" -U postgres -d "$COPIA" --exit-on-error "$R/base.dump"
huellas "$LAB_DB" > "$R/antes.txt"; huellas "$COPIA" > "$R/copia.txt"
[ -s "$R/antes.txt" ] || fallar "la base de ensayo está vacía"
cmp -s "$R/antes.txt" "$R/copia.txt" || fallar "la copia restaurada no es igual a la base"
decir "2. Copia guardada y restaurada en otra base: $(wc -l < "$R/copia.txt") filas en $(cut -d' ' -f1 "$R/copia.txt" | sort -u | wc -l) tablas, todas iguales."

contacto="$($PSQL -d "$LAB_DB" -c "select c.id from contacts c join rubros r on r.id = c.rubro_id where r.slug = 'juridico' order by c.id limit 1")"
[ -n "$contacto" ] || fallar "no hay un contacto de Jurídico para la tarea de prueba"
abrir_panel "$FALLADA" fallada; recorrer fallada
nuevo="$(tarea crear "$contacto")" || fallar "no se pudo anotar la tarea durante la falla"
cero_salidas fallada
if node tests/laboratorio/comparar.cjs "$R/buena/informe.json" "$R/fallada/informe.json" > "$R/deteccion.txt"; then fallar "el recorrido no detectó la falla conocida"; elif [ $? -ne 1 ]; then fallar "no se pudo comparar el recorrido de la versión fallada"; fi
grep -q '^contactos ' "$R/deteccion.txt" || fallar "el recorrido detectó otra cosa y no la falla conocida: $(cat "$R/deteccion.txt")"
decir "3. Versión fallada publicada y detectada por el recorrido:"; sed 's/^/   - /' "$R/deteccion.txt" | tee -a "$R/resultado.txt"

SECONDS=0
cerrar_panel; abrir_panel "$BUENA" vuelta
decir "4. Vuelta a la versión buena en $SECONDS segundos (acá no hay que compilar: ya estaba lista)."
recorrer vuelta; pendientes="$(tarea ver "$contacto")" || fallar "no se pudieron leer las tareas después de volver"
cero_salidas vuelta; cerrar_panel
node tests/laboratorio/comparar.cjs "$R/buena/informe.json" "$R/vuelta/informe.json" > "$R/navegacion.txt" || fallar "la navegación no quedó igual: $(cat "$R/navegacion.txt")"
decir "5. $(cat "$R/navegacion.txt")"

huellas "$LAB_DB" > "$R/despues.txt"
LC_ALL=C comm -23 "$R/antes.txt" "$R/despues.txt" > "$R/faltan.txt"; LC_ALL=C comm -13 "$R/antes.txt" "$R/despues.txt" > "$R/nuevas.txt"
# Lo único que puede cambiar de contenido por entrar y mirar. Cualquier otra tabla corta el ensayo.
ajenas="$(cut -d' ' -f1 "$R/faltan.txt" | sort -u | grep -vxE "${LAB_CAMBIAN:-access_pin|access_origin_limits}" || true)"
[ -z "$ajenas" ] || fallar "se perdieron o cambiaron filas en: $ajenas"
decir "6. Datos: ninguna fila perdida. Cambiadas por entrar al panel: $(por_tabla < "$R/faltan.txt"). Nuevas: $(por_tabla < "$R/nuevas.txt")."
case " $pendientes " in *" $nuevo "*) ;; *) fallar "la tarea anotada durante la falla no aparece después de volver" ;; esac
decir "7. Tareas: la anotada mientras estaba la versión fallada sigue pendiente después de volver."
decir "8. Salidas a internet: cero en las tres versiones."
decir "PASÓ"
echo "Detalle en $R"
