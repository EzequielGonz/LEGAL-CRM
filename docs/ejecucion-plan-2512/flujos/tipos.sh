#!/usr/bin/env bash
# Control de tipos por turno: nunca dos iguales a la vez (la máquina tiene 4 núcleos y la comparten muchos agentes).
cd /home/user/LEGAL-CRM || exit 2
L=/tmp/crm-herramientas
if [ "${1:-}" = "pruebas" ]; then
  flock "$L/tipos-pruebas.lock" timeout 1200 npx tsc -p tests/tsconfig.json --noEmit
else
  flock "$L/tipos.lock" timeout 1200 npx tsc --noEmit -p .
fi
