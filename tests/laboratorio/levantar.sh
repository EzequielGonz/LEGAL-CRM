#!/usr/bin/env bash
# Laboratorio aislado del panel: base local, datos inventados y salidas bloqueadas.
# No usa Supabase, Meta, Gemini, Anthropic ni Vercel: no puede enviar mensajes ni gastar.
# En este orden:
#   bash tests/laboratorio/levantar.sh base     → recrea la base y siembra los datos
#   bash tests/laboratorio/levantar.sh api      → PostgREST + «Supabase» de mentira (queda corriendo)
#   bash tests/laboratorio/levantar.sh compilar → compila (sin claves; solo baja las tipografías)
#   bash tests/laboratorio/levantar.sh panel    → panel en http://127.0.0.1:3100 (queda corriendo; LAB_MODO=dev|start)
# Todo junto: levantar.sh todo. Controles: levantar.sh salidas (cero salidas) y levantar.sh tareas (nada programado).
# Necesita PostgreSQL 16 en LAB_PG (por defecto 127.0.0.1:55433) y PostgREST en LAB_POSTGREST.
# Para tener dos a la vez, cada uno con su LAB_DB, LAB_DIR, LAB_PUERTO, LAB_API, LAB_REST y su propia carpeta de código.
set -euo pipefail
cd "$(dirname "$0")/../.."
AQUI="$PWD/tests/laboratorio"
fallar() { echo "$*" >&2; exit 1; }

# Next lee estos archivos del disco aunque el entorno arranque vacío.
for f in .env .env.*; do
  case "$f" in *.example) continue ;; esac
  if [ -e "$f" ]; then fallar "Hay un $f: Next lo leería y el laboratorio dejaría de estar aislado. Movelo afuera de la carpeta y volvé a probar."; fi
done

export LAB_PG="${LAB_PG:-55433}" LAB_DB="${LAB_DB:-crm_pruebas}" LAB_REST="${LAB_REST:-54331}" LAB_API="${LAB_API:-54330}" LAB_PUERTO="${LAB_PUERTO:-3100}"
[[ "$LAB_DB" =~ ^crm_[a-z0-9_]+$ ]] || fallar "LAB_DB tiene que empezar con crm_ y llevar solo minúsculas, números y guion bajo."
DIR="${LAB_DIR:-/var/lib/crm-lab}"; mkdir -p "$DIR"
SALIDAS="$DIR/salidas.log"
SECRETO="secreto-de-pruebas-locales-con-al-menos-32-caracteres"
PSQL="psql -h 127.0.0.1 -p $LAB_PG -U postgres"

jwt() { node -e '
  const c=require("node:crypto"),b=(o)=>Buffer.from(JSON.stringify(o)).toString("base64url");
  const h=b({alg:"HS256",typ:"JWT"})+"."+b({role:process.argv[1],iss:"laboratorio",exp:4102444800});
  console.log(h+"."+c.createHmac("sha256",process.argv[2]).update(h).digest("base64url"))' "$1" "$SECRETO"; }

existe_base() { [ "$($PSQL -X -At -d postgres -c "select 1 from pg_database where datname = '$LAB_DB'")" = 1 ]; }

puerto_libre() {
  if (exec 3<> "/dev/tcp/127.0.0.1/$1") 2>/dev/null; then fallar "El puerto $1 ya está ocupado: hay otro laboratorio andando. Cerralo o elegí otro ($2)."; fi
}

# Lo que en producción dispara trabajo solo (pg_cron) o llama afuera desde la base (pg_net y parecidos) acá no puede existir.
tareas_reales() {
  $PSQL -X -At -v ON_ERROR_STOP=1 -d "$LAB_DB" -c "
    select 'extensión ' || extname from pg_extension where extname in ('pg_cron', 'pg_net', 'http', 'dblink', 'postgres_fdw', 'supabase_vault')
    union all select 'esquema ' || nspname from pg_namespace where nspname in ('cron', 'net', 'vault', 'supabase_functions')
    union all select 'servidor externo ' || srvname from pg_foreign_server
    union all select 'suscripción ' || subname from pg_subscription where subdbid = (select oid from pg_database where datname = current_database())"
}
sin_tareas_reales() {
  local hay; hay="$(tareas_reales)" || fallar "No pude revisar la base $LAB_DB."
  [ -z "$hay" ] || fallar "La base $LAB_DB no es de laboratorio, tiene: $hay"
}

# La API tiene que estar viva y servir esta misma base: si no, el panel mostraría datos de otro laboratorio.
api_propia() {
  local base; base="$(node -e '
    fetch("http://127.0.0.1:"+process.argv[1]+"/laboratorio").then((r)=>r.ok?r.json():{base:"(versión vieja)"}).then((j)=>console.log(j.base),()=>process.exit(1))' "$LAB_API")" \
    || fallar "La API no responde en el puerto $LAB_API. Primero: levantar.sh api (y dejalo corriendo)."
  [ "$base" = "$LAB_DB" ] || fallar "La API del puerto $LAB_API sirve la base $base y no $LAB_DB. Reiniciala con levantar.sh api."
}

esperar() { # dirección, segundos
  local i; for ((i = 0; i < $2 * 2; i++)); do if node -e 'fetch(process.argv[1]).then((r)=>process.exit(r.status<500?0:1),()=>process.exit(1))' "$1"; then return 0; fi; sleep 0.5; done
  return 1
}

case "${1:-}" in
  base)
    if existe_base; then sin_tareas_reales; fi # se rehace desde cero: antes, comprobar que es del laboratorio
    PRUEBAS_DB="$LAB_DB" PSQL="$PSQL" bash tests/integracion/preparar_base.sh > "$DIR/preparar.log" 2>&1 || { grep -m3 -i error "$DIR/preparar.log" >&2 || tail -3 "$DIR/preparar.log" >&2; exit 1; }
    $PSQL -X -q -v ON_ERROR_STOP=1 -d "$LAB_DB" -f tests/laboratorio/sembrar.sql
    $PSQL -X -q -d "$LAB_DB" -c "notify pgrst, 'reload schema'"
    sin_tareas_reales
    echo "OK base $LAB_DB" ;;
  api)
    existe_base || fallar "No existe la base $LAB_DB. Primero: levantar.sh base."
    sin_tareas_reales
    puerto_libre "$LAB_API" LAB_API; puerto_libre "$LAB_REST" LAB_REST
    # Los dos programas viven y mueren juntos: al cerrar este paso no queda ninguno suelto.
    trap 'kill $(jobs -p) 2>/dev/null || true' EXIT; trap 'exit 143' TERM INT
    PGRST_DB_URI="postgres://authenticator:pruebas@127.0.0.1:$LAB_PG/$LAB_DB" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
    PGRST_DB_POOL=20 PGRST_DB_MAX_ROWS=1000 PGRST_JWT_SECRET="$SECRETO" PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT="$LAB_REST" \
      "${LAB_POSTGREST:-postgrest}" > "$DIR/postgrest.log" 2>&1 &
    node tests/laboratorio/proxy.mjs &
    wait -n || true
    fallar "La API se cerró. Mirá $DIR/postgrest.log" ;;
  compilar)
    api_propia # una página que se arma al compilar leería la base: sin API quedaría guardada con error
    # Las claves públicas quedan escritas en el paquete: tienen que ser las mismas que usa «panel».
    proxy_host="$(node -e 'try{console.log(new URL(process.argv[1]).hostname)}catch{}' "${HTTPS_PROXY:-}")"
    env -i PATH="$PATH" HOME="$HOME" NEXT_TELEMETRY_DISABLED=1 CRM_ENSAYO=1 \
      HTTPS_PROXY="${HTTPS_PROXY:-}" https_proxy="${HTTPS_PROXY:-}" SSL_CERT_FILE="${SSL_CERT_FILE:-}" NODE_EXTRA_CA_CERTS="${NODE_EXTRA_CA_CERTS:-}" \
      NODE_OPTIONS="${SSL_CERT_FILE:+--use-openssl-ca }--max-old-space-size=6144 --require $AQUI/bloqueo.cjs" \
      LAB_SALIDAS="$DIR/salidas-compilar.log" LAB_PERMITIR="fonts.googleapis.com,fonts.gstatic.com,$proxy_host" \
      NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:$LAB_API" NEXT_PUBLIC_SUPABASE_ANON_KEY="$(jwt anon)" SUPABASE_SERVICE_ROLE_KEY="$(jwt service_role)" \
      node node_modules/next/dist/bin/next build
    echo "$LAB_API" > .next/laboratorio-api
    echo "OK compilar" ;;
  panel)
    MODO="${LAB_MODO:-start}"
    if [ "$MODO" = start ]; then
      [ -f .next/BUILD_ID ] || fallar "Falta compilar. Primero: levantar.sh compilar."
      if [ -f .next/laboratorio-api ] && [ "$(cat .next/laboratorio-api)" != "$LAB_API" ]; then fallar "Este panel se compiló para la API del puerto $(cat .next/laboratorio-api) y ahora pedís $LAB_API. Volvé a compilar."; fi
    fi
    api_propia; puerto_libre "$LAB_PUERTO" LAB_PUERTO
    # Un registro por arranque. El anterior se guarda con fecha: nada se borra.
    if [ -s "$SALIDAS" ]; then mv "$SALIDAS" "$DIR/salidas-$(date +%Y%m%d-%H%M%S).log"; else rm -f "$SALIDAS"; fi
    [ -z "${LAB_RELOJ:-}" ] || echo "Reloj corrido: $LAB_RELOJ (la base sigue con la hora real)"
    # Un Gemini de mentira en esta máquina (gemini-simulado.cjs). Nunca el de verdad: solo se acepta 127.0.0.1.
    MODELO=()
    if [ -n "${LAB_GEMINI:-}" ]; then
      [[ "$LAB_GEMINI" =~ ^http://127\.0\.0\.1:[0-9]+$ ]] || fallar "LAB_GEMINI tiene que ser http://127.0.0.1:PUERTO."
      MODELO=(GEMINI_API_KEY=laboratorio "GOOGLE_GEMINI_BASE_URL=$LAB_GEMINI")
    fi
    # Entorno desde cero: ninguna clave de la máquina llega al panel.
    exec env -i PATH="$PATH" HOME="$HOME" TZ=America/Argentina/Buenos_Aires NEXT_TELEMETRY_DISABLED=1 CRM_ENSAYO=1 \
      NODE_OPTIONS="--require $AQUI/bloqueo.cjs" LAB_SALIDAS="$SALIDAS" LAB_RELOJ="${LAB_RELOJ:-}" \
      NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:$LAB_API" NEXT_PUBLIC_SUPABASE_ANON_KEY="$(jwt anon)" SUPABASE_SERVICE_ROLE_KEY="$(jwt service_role)" \
      SESSION_SECRET="secreto-de-sesion-solo-para-el-laboratorio" ACCESS_PIN="${LAB_PIN:-73195284}" NEXT_PUBLIC_SITE_URL="http://127.0.0.1:$LAB_PUERTO" ${MODELO[@]+"${MODELO[@]}"} \
      node node_modules/next/dist/bin/next "$MODO" -p "$LAB_PUERTO" -H 127.0.0.1 ;;
  salidas)
    # El archivo lo crea el propio bloqueo al cargarse: que falte no es «cero salidas».
    [ -f "$SALIDAS" ] || fallar "No hay registro en $SALIDAS: el panel no arrancó con el bloqueo puesto."
    if [ -s "$SALIDAS" ]; then echo "Hubo $(wc -l < "$SALIDAS") intentos de salida, todos frenados:"; cat "$SALIDAS"; exit 1; fi
    prueba="$(mktemp)"
    LAB_SALIDAS="$prueba" node --require "$AQUI/bloqueo.cjs" -e 'fetch("https://salida.invalid").then(()=>process.exit(1),(e)=>process.exit(e.code==="ELABORATORIO"?0:1))' && [ -s "$prueba" ] \
      || { rm -f "$prueba"; fallar "El bloqueo no frenó o no anotó la salida de prueba: el registro vacío no vale."; }
    rm -f "$prueba"
    echo "OK: cero salidas (el registro existe, está vacío y el bloqueo anota)" ;;
  tareas)
    sin_tareas_reales
    echo "OK: en $LAB_DB no hay tareas programadas, llamadas a afuera desde la base ni claves guardadas" ;;
  todo)
    trap 'kill $(jobs -p) 2>/dev/null || true' EXIT; trap 'exit 143' TERM INT
    # Antes de rehacer la base: con la API ocupada, otro laboratorio puede estar usándola.
    puerto_libre "$LAB_PUERTO" LAB_PUERTO; puerto_libre "$LAB_API" LAB_API; puerto_libre "$LAB_REST" LAB_REST
    bash "$AQUI/levantar.sh" base
    bash "$AQUI/levantar.sh" api &
    esperar "http://127.0.0.1:$LAB_API/laboratorio" 30 || fallar "La API no arrancó."
    [ "${LAB_MODO:-start}" = dev ] || bash "$AQUI/levantar.sh" compilar
    bash "$AQUI/levantar.sh" panel &
    wait -n || true ;;
  *) echo "Uso: levantar.sh base|api|compilar|panel|todo|salidas|tareas"; exit 1 ;;
esac
