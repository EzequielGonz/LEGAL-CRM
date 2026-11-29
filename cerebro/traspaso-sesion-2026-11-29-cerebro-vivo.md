# Traspaso · aplicación del plan «cerebro vivo» (29/11)

Rama: `claude/charming-fermi-r5hues` (desde `main` 39e4531). El dueño ya aprobó todo y el PR a main: no volver a preguntar.

## Hecho

- Hooks: `cerebro-al-arrancar.sh` (núcleo corto: ORDENES → DUENO → AHORA + avisos), `ordenes-vivas.sh` (guarda el mensaje textual y pone la hoja), `conversaciones.py` (guardar, rescatar en PreCompact, pendientes), `bloqueos.py` (PreToolUse: borrar negado, main pide confirmación, SQL que borra negado). Probados: bloqueos 28/28, tapado 18/18.
- `settings.json`: SessionStart, UserPromptSubmit, PreCompact, PreToolUse y `permissions.ask` para subir a main.
- `cerebro/AHORA.md` con la lectura de la base del 29/11 (auditada con 3 conteos propios).
- Informes crudos (scratchpad, no se versionan): `lectura-base.md`, `lectura-landings.md`, `lectura-redes.md`.

## Cierre (29/11, 03:40 BA)

Todo el plan aplicado y probado en la rama; pasa a main con el PR del 29/11.
- Dos revisores: seguridad (4 fallas graves, arregladas: 79 de 79 bloqueos y 37 de 37 tapado) y contenido (17 hallazgos, aplicados).
- Sesión nueva de verdad (`claude -p` en una copia fuera de /tmp): arranque completo en dos tandas (7.597 y 7.300 caracteres), borrar frenado, subir a main frenado, 99 herramientas pagas fuera de la sesión, mensaje guardado con el teléfono tapado.
- Memoria: 5 de 5. Mapa del cerebro regenerado.
- Por orden del dueño (29/11): sin suscripción a avisos del PR; lo programado en Metricool hasta el 07/12 sale.

## Ajuste del dueño (29/11, mañana)

Los controles consultan, no prohíben (ORDENES 5, 8, 9 y 11). Subir a main permitido con respaldo automático. Memoria con recarga sola al abrir. Todo probado en sesión nueva. Ver bitácora.
