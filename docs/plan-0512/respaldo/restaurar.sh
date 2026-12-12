#!/usr/bin/env bash
# Restaura las ramas locales p5/* del plan del panel (06/12) y sus copias de trabajo.
# Uso: bash docs/plan-0512/respaldo/restaurar.sh   (desde la raíz de LEGAL-CRM, en la rama claude/trusting-lamport-z3ikbc)
set -euo pipefail
R=$(git rev-parse --show-toplevel)
cd "$R"
git cat-file -e de12918faf647c50fb371c54458b9689734a801c || git fetch origin claude/trusting-lamport-z3ikbc
for ref in $(git bundle list-heads docs/plan-0512/respaldo/p5-0612.bundle | awk '{print $2}'); do
  b=${ref#refs/heads/}
  git show-ref --verify -q "$ref" || git fetch -q docs/plan-0512/respaldo/p5-0612.bundle "$ref:$ref"
  d=/home/user/$b
  [ -d "$d" ] || git worktree add -q "$d" "$b"
  [ -e "$d/node_modules" ] || ln -s "$R/node_modules" "$d/node_modules"
done
mkdir -p /home/user/p5 && cp docs/plan-0512/respaldo/hallazgos-0612.json /home/user/p5/
echo OK
