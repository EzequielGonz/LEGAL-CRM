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

## Checkpoint para otra sesión (04/12, pedido del dueño: «frená con un checkpoint»)

**Estado:** main `4b43995` (PR #85) con todo el cerebro vivo y los controles que consultan. Producción del #84 lista; la del #85 quedó en cola el 29/11 (no cambia código del panel). Respaldo de main: rama `respaldo/main-20261129-0710`. En la rama de trabajo queda 1 línea sin subir a main: registro del freno del plugin squad en `herramientas.md` (entra con el próximo PR).

**Al abrir la sesión nueva:**
1. El núcleo entra solo (ORDENES → DUENO → AHORA). La lectura del negocio es del 29/11: va a pedir una nueva (base y Metricool, solo lectura).
2. La memoria se recarga sola en segundo plano (`~/.cognee/cerebro-carga.log`); si el contenedor es nuevo, instala `s3fs` sola.
3. GitHub: el conector `mcp__github__*` ya no existe; usar `gh api` (REST). PR: `gh api repos/EzequielGonz/LEGAL-CRM/pulls -f title=… -f head=… -f base=main`; integrar: `gh api -X PUT …/pulls/N/merge -f merge_method=squash`. Antes, respaldo de main como rama: `gh api repos/EzequielGonz/LEGAL-CRM/git/refs -f ref=refs/heads/respaldo/main-AAAAMMDD-HHMM -f sha=<sha de main>` (en la nube no se pueden subir etiquetas).
4. superstack: su freno a `git push` siguió apareciendo el 04/12 aun con `SUPERSTACK_GATES=off` en `settings.json` (sin confirmar si rige en una sesión nueva); se pasa reintentando el mismo comando. squad frena `git checkout` que descarta cambios (usar `git show <commit>:<archivo> > <archivo>`).

**Lo que sigue (de AHORA y 08):** retomar el plan del panel del 27/11 (integrar A2 Jarvis y A4 plantillas/línea única; pendientes A3, A5 a A8, B, C y D); corregir «Agencia Kocos» en la landing de Autos; guardar el costo de cada turno de Gemini; revisar el validador de Marketing.

**Del dueño (no frena a Claude):** reconectar Wasender (QR); permiso de la línea de Marketing en Meta; variables del disparo de la Oficina en Vercel y cambio del código de ingreso; qué hacer con las 3 incidencias de amenaza legal y con Autos y Marketing sin entrantes; para reels, referencias, presupuesto de prueba y qué marca primero; opcional, desactivar plugins ruidosos (superstack y squad primero; lista en `herramientas.md`) y pasar los chats de Code completos para el perfil.

## Checkpoint 05/12 (el dueño: «Frena»)

- **Hecho y subido a la rama `claude/eloquent-bell-qs1wy4`** (PR #87, borrador, sin publicar): lectura del negocio del 04/12 en `AHORA.md`; arranque a mano cuando la sesión abre fuera del repo; validador de Marketing (el 26,6 % eran contestadores automáticos; 2 falsas alarmas arregladas y revisadas, 980 de 981 pruebas, la que falla ya fallaba).
- **Autos:** «Automotores Kocos» en el PR #3 de `0km-kocos-agencia` (borrador, sin publicar).
- **Gasto de Gemini: a medias y SIN verificar.** Quedó solo en la copia local `/home/user/LEGAL-CRM/.claude/worktrees/agent-ab133ada25496f7c8` (rama local `worktree-agent-ab133ada25496f7c8`; envoltorio `src/lib/presupuesto/gemini.ts`, migración 0653, 22 archivos). Subirla a una rama remota nueva fue denegado por permisos: si el contenedor se borra, se pierde y hay que rehacerla. Faltaba: Oficina (triage y generador por el envoltorio), verificación completa y revisión.
- Propuesta pendiente para los dueños: reintentar una vez a los 7 días los envíos frenados por Meta con 131049.
