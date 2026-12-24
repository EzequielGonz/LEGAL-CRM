#!/usr/bin/env bash
# Laboratorio aislado del panel: base local, datos inventados y salidas bloqueadas.
# No usa Supabase, Meta, Gemini, Anthropic ni Vercel: no puede enviar mensajes ni gastar.
#   bash tests/laboratorio/levantar.sh base     → recrea la base y siembra los datos
#   bash tests/laboratorio/levantar.sh api      → PostgREST + «Supabase» de mentira
#   bash tests/laboratorio/levantar.sh compilar → compila (sin claves; solo baja las tipografías)
#   bash tests/laboratorio/levantar.sh panel    → panel en http://127.0.0.1:3100 (LAB_MODO=dev|start)
# Necesita PostgreSQL 16 en LAB_PG (por defecto 127.0.0.1:55433) y PostgREST en LAB_POSTGREST.
set -euo pipefail
cd "$(dirname "$0")/../.."
if compgen -G ".env*.local" > /dev/null; then echo "Hay un .env*.local: Next lo leería y el laboratorio dejaría de estar aislado. Movelo y volvé a probar."; exit 1; fi
export LAB_PG="${LAB_PG:-55433}" LAB_REST="${LAB_REST:-54331}" LAB_API="${LAB_API:-54330}" LAB_PUERTO="${LAB_PUERTO:-3100}"
DIR="${LAB_DIR:-/var/lib/crm-lab}"; mkdir -p "$DIR"
SECRETO="secreto-de-pruebas-locales-con-al-menos-32-caracteres"
PSQL="psql -h 127.0.0.1 -p $LAB_PG -U postgres"

jwt() { node -e '
  const c=require("node:crypto"),b=(o)=>Buffer.from(JSON.stringify(o)).toString("base64url");
  const h=b({alg:"HS256",typ:"JWT"})+"."+b({role:process.argv[1],iss:"laboratorio",exp:4102444800});
  console.log(h+"."+c.createHmac("sha256",process.argv[2]).update(h).digest("base64url"))' "$1" "$SECRETO"; }

case "${1:-}" in
  base)
    PSQL="$PSQL" bash tests/integracion/preparar_base.sh > "$DIR/preparar.log" 2>&1 || { grep -m3 ERROR "$DIR/preparar.log"; exit 1; }
    $PSQL -X -q -v ON_ERROR_STOP=1 -d crm_pruebas -f tests/laboratorio/sembrar.sql
    $PSQL -X -q -d crm_pruebas -c "notify pgrst, 'reload schema'"
    echo "OK base" ;;
  api)
    PGRST_DB_URI="postgres://authenticator:pruebas@127.0.0.1:$LAB_PG/crm_pruebas" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
    PGRST_DB_POOL=20 PGRST_DB_MAX_ROWS=1000 PGRST_JWT_SECRET="$SECRETO" PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT="$LAB_REST" \
      "${LAB_POSTGREST:-postgrest}" > "$DIR/postgrest.log" 2>&1 &
    exec node tests/laboratorio/proxy.mjs ;;
  compilar)
    # Las claves públicas quedan escritas en el paquete: tienen que ser las mismas que usa «panel».
    exec env -i PATH="$PATH" HOME="$HOME" NEXT_TELEMETRY_DISABLED=1 \
      HTTPS_PROXY="${HTTPS_PROXY:-}" https_proxy="${HTTPS_PROXY:-}" SSL_CERT_FILE="${SSL_CERT_FILE:-}" NODE_EXTRA_CA_CERTS="${NODE_EXTRA_CA_CERTS:-}" \
      NODE_OPTIONS="${SSL_CERT_FILE:+--use-openssl-ca }--max-old-space-size=6144" \
      NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:$LAB_API" NEXT_PUBLIC_SUPABASE_ANON_KEY="$(jwt anon)" SUPABASE_SERVICE_ROLE_KEY="$(jwt service_role)" \
      npx next build ;;
  panel)
    # Entorno desde cero: ninguna clave de la máquina llega al panel.
    exec env -i PATH="$PATH" HOME="$HOME" TZ=America/Argentina/Buenos_Aires NEXT_TELEMETRY_DISABLED=1 \
      NODE_OPTIONS="--require $PWD/tests/laboratorio/bloqueo.cjs" LAB_SALIDAS="$DIR/salidas.log" \
      NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:$LAB_API" NEXT_PUBLIC_SUPABASE_ANON_KEY="$(jwt anon)" SUPABASE_SERVICE_ROLE_KEY="$(jwt service_role)" \
      SESSION_SECRET="secreto-de-sesion-solo-para-el-laboratorio" ACCESS_PIN="${LAB_PIN:-73195284}" NEXT_PUBLIC_SITE_URL="http://127.0.0.1:$LAB_PUERTO" \
      npx next "${LAB_MODO:-start}" -p "$LAB_PUERTO" -H 127.0.0.1 ;;
  *) echo "Uso: levantar.sh base|api|compilar|panel"; exit 1 ;;
esac
