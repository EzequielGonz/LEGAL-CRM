#!/usr/bin/env bash
# Deja lista una máquina nueva para los equipos: herramientas en /tmp/crm-herramientas y PostgreSQL 16 en el 55433.
# Después: LAB_POSTGREST=/tmp/crm-herramientas/pgrst/postgrest y los pasos de tests/laboratorio/LEEME.md.
set -euo pipefail
cd "$(dirname "$0")/../../.."
H=/tmp/crm-herramientas; mkdir -p "$H/pgrst"
cp docs/ejecucion-plan-2512/flujos/tipos.sh "$H/tipos.sh"
[ -d node_modules ] || npm ci
if [ ! -x "$H/pgrst/postgrest" ]; then
  curl -fsSL -o "$H/pgrst/p.tar.xz" https://github.com/PostgREST/postgrest/releases/download/v13.0.7/postgrest-v13.0.7-linux-static-x86-64.tar.xz
  tar -xJf "$H/pgrst/p.tar.xz" -C "$H/pgrst"
fi
PGBIN=$(ls -d /usr/lib/postgresql/16/bin); PGD=/var/lib/crm-lab/pg
if [ ! -s "$PGD/PG_VERSION" ]; then
  mkdir -p "$PGD"; chown -R postgres "$PGD"
  su postgres -c "$PGBIN/initdb -D $PGD -U postgres --auth=trust" >/dev/null
fi
su postgres -c "$PGBIN/pg_ctl -D $PGD status" >/dev/null 2>&1 || \
  su postgres -c "$PGBIN/pg_ctl -D $PGD -o '-p 55433 -h 127.0.0.1' -l /tmp/crm-pg.log -w start"
"$H/pgrst/postgrest" --version
echo "Listo."
