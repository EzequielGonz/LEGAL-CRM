# Traspaso · aplicación del plan «cerebro vivo» (29/11)

Rama: `claude/charming-fermi-r5hues` (desde `main` 39e4531). El dueño ya aprobó todo y el PR a main: no volver a preguntar.

## Hecho

- Hooks: `cerebro-al-arrancar.sh` (núcleo corto: ORDENES → DUENO → AHORA + avisos), `ordenes-vivas.sh` (guarda el mensaje textual y pone la hoja), `conversaciones.py` (guardar, rescatar en PreCompact, pendientes), `bloqueos.py` (PreToolUse: borrar negado, main pide confirmación, SQL que borra negado). Probados: bloqueos 28/28, tapado 18/18.
- `settings.json`: SessionStart, UserPromptSubmit, PreCompact, PreToolUse y `permissions.ask` para subir a main.
- `cerebro/AHORA.md` con la lectura de la base del 29/11 (auditada con 3 conteos propios).
- Informes crudos (scratchpad, no se versionan): `lectura-base.md`, `lectura-landings.md`, `lectura-redes.md`.

## En curso / falta

1. `DUENO.md`, `HISTORIA.md`, `herramientas.md` (subagentes Opus: el modelo Fable llegó al límite hasta el 03/12) y `25-panel-completo.md` (Sonnet).
2. `permissions.deny` con la lista del catálogo.
3. «Aprendido del negocio» en `HISTORIA.md` con base, redes y landings.
4. Cognee (cargar núcleo + 5 búsquedas de prueba) y regenerar `mapa-cerebro`.
5. Prueba de sesión nueva (núcleo < 15 KB, orden correcto), dos revisores, PR chico a main, informe regla 14.
