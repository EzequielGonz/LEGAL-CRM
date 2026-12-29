#!/usr/bin/env bash
# Levanta el PostgREST falso y la app con variables INVENTADAS y entorno limpio (env -i).
D=/tmp/claude-0/s/404693554376/scratchpad/simulado
NODO=$(dirname "$(command -v node)")
cd "$D"
env -i PATH="$NODO:/usr/bin:/bin" PUERTO_FALSO=54399 nohup node postgrest-falso.mjs > falso.log 2>&1 &
echo $! > falso.pid
cd /home/user/LEGAL-CRM
env -i PATH="$NODO:/usr/bin:/bin" HOME="$D/home" NEXT_TELEMETRY_DISABLED=1 \
  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 \
  NEXT_PUBLIC_SUPABASE_ANON_KEY=clave-publica-inventada \
  SUPABASE_SERVICE_ROLE_KEY=clave-de-servicio-inventada-no-sirve-en-ningun-lado \
  SESSION_SECRET=secreto-de-sesion-inventado-solo-para-la-prueba \
  nohup node node_modules/next/dist/bin/next dev -p 3939 -H 127.0.0.1 > "$D/app.log" 2>&1 &
echo $! > "$D/app.pid"
