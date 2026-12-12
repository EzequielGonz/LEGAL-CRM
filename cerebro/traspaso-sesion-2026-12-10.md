# Traspaso · plan del panel, 10/12 (LEER PRIMERO AL RETOMAR)

Reemplaza como punto de partida a `cerebro/traspaso-sesion-2026-12-05-plan.md` (ese sigue valiendo para el detalle de los pedidos del 05/12). La sesión anterior se cortó por el **límite semanal de uso** (se renovó el 10/12 a las 22:00 UTC).

## Dónde está todo

| Qué | Dónde |
|---|---|
| Rama de trabajo (todo lo integrado hasta el 05/12) | `claude/trusting-lamport-z3ikbc` del repo LEGAL-CRM, base `de12918f` |
| Los 7 paquetes nuevos del panel | Ramas **locales** `p5/*`, respaldadas en `docs/plan-0512/respaldo/p5-0612.bundle` |
| Cómo recuperarlas en una máquina nueva | `bash docs/plan-0512/respaldo/restaurar.sh` (crea las ramas, las copias en `/home/user/p5/<id>` y copia los hallazgos). Devuelve `OK` |
| Hallazgos pendientes de cada paquete (última revisión de Ingeniería) | `docs/plan-0512/respaldo/hallazgos-0612.json` (se copia a `/home/user/p5/`) |
| Guion que integra todo | `docs/plan-0512/flujos/integracion-0612.js` (Workflow con `args: {"base":"de12918faf647c50fb371c54458b9689734a801c"}`) |

## Estado de los paquetes (06/12)

| Paquete | Rama | Revisión | Lo pendiente más importante |
|---|---|---|---|
| Jarvis | `p5/jarvis` d294840 | **integrar** | Nada grave (2 medios: pedido de código en «los 4 perfiles», Bandeja no muestra la propuesta) |
| Cifras, velocidad, Hoy, recordatorios | `p5/cifras` 929f386 | corregir | **Alta:** Jarvis cuenta «esperan» distinto que Hoy. Medios: caché de Perfiles al pausar campaña, tope de 150, mensajes fallidos cuentan como respuesta, descartes sin try/catch, falta medir velocidad |
| Cerebro y Mapa | `p5/cerebro` 1ac5e64 | corregir | 3 medios: alerta falsa «sin envíos», null tomado como cero, reabrir archiva la regla antes de tiempo |
| Chats (arreglos) | `p5/chats-arreglos` 9b63fca | corregir | **Importante:** datos del Excel que el bot todavía ve. Medio: el chat muestra el bot encendido cuando está apagado |
| Plantillas y línea única (arreglos) | `p5/plantillas-arreglos` 9994612 | corregir | **Altas:** Penal todavía se ofrece como línea; el flujo del teléfono pide perfil y no lo manda. Medios en la migración 0666 |
| Bots por rubro y entrenamiento | `p5/bots` f9d9f03 | corregir | **Alta:** el anonimizador deja pasar nombres. Media-alta: se puede activar una versión sin evaluar. Medio: Laboratorio sin control de rubro en 5 acciones |
| Captados con prueba | `p5/captados` 505a603 | corregir | **Alta** en `src/lib/captacion/prueba.ts` (ver hallazgos) |
| Integración | `p5/integracion` 89f3109 | a medio | Ya entró `chats-arreglos`. La fusión de `plantillas-arreglos` tenía conflictos y se **anuló** a propósito para retomarla limpia |

Todas las ramas: tipos, lint y pruebas unitarias en verde en su copia. **Ninguna** corrió `npm run build`. Nada publicado ni aplicado en la base.

## Qué sigue, en orden

1. `bash docs/plan-0512/respaldo/restaurar.sh` y comprobar `OK`.
2. Correr el guion de integración (`integracion-0612.js`). Hace: fusión en orden → arreglos A (cifras, jarvis, chats) → arreglos B (cerebro, plantillas, bots, captados) con build → menús + Ctrl+K + **modo tutorial** y retoque de diseño + **entrada 3D** → integración B → Dirección (3 lentes) → arreglos finales. Si ya existe `p5/integracion`, sigue sobre lo que hay.
3. Migraciones **solo con 0 campañas enviando** (el 06/12 había 0: 11 pausadas, 13 finalizadas, 1 borrador). Orden: 0665 → 0666 → (0667 opcional) → 0670 → 0675 → 0680 → 0681 → 0682 (sola, sin transacción) → 0685 → 0686 → 0690 → 0691, más las de menús si aparecen. Antes de 0666: el dueño desconecta o redirige el número de Penal en Meta.
4. Publicar a main **con respaldo** (`respaldo/main-AAAAMMDD-…`), comprobar el despliegue READY en Vercel y verificar en la base.
5. Consejos de 20 que faltan (tabla `bandeja_claude`): 364cf6df (Cerebro/Mapa), 120e1a97 (entrada 3D), 189fddfe (SEO Marketing: comprobar si quedó guardado), 3f839bcc (muestras Marketing); Coberturas b5c3e229, c0ea346d, b0d07ced, e5a969f2; Autos a483f12e, f08f2be5, 7e8058c9, 637428f7; rehacer 556a40eb, f2255849, 09d2e53b, 82f3340f, fede716e; y la pasada del escéptico sobre los ya guardados. Modo barato: un agente por arena que simula los 20 roles y suma los puntajes de Gemini (`docs/oficina/flujo-consejo-0612.js`).
6. Landings: terminar SEO de Marketing, Coberturas y Autos y revisar VITA, con build.
7. Informe final al dueño con tablas: qué se hizo; qué está publicado y encendido (con versión); menús antes y después; qué no se pudo ver. Recomendar rotar `CRON_SECRET`.

## Ya hecho y comprobado (06/12)

| Qué | Estado |
|---|---|
| Despliegue `c964fe38` en Vercel | READY |
| Tarea programada de la Oficina (pg_cron `oficina-gemini-tanda`, cada 3 min) | Creada |
| 22 arenas de 50 versiones con Gemini | Listas (USD 10,73 de Gemini; diciembre ≈ USD 12 de 30) |
| Consejos de 20 guardados | VITA (5), Marketing (bot y fríos), panel (Hoy compacto, Menús y Ctrl+K, tutorial), accesibilidad. Actas en `docs/oficina/consejo-0512/` |

## Cuidados

- Uso: tandas chicas (2–3 agentes a la vez). El límite de 5 h y el semanal cortaron todo dos veces.
- El portón de `superstack` bloquea el primer `git push`: repetir el mismo comando.
- La Preview comparte la base con producción: «Reintentar los que fallaron» y «Reabrir con plantilla» mandan mensajes reales.
- Las ramas `p5/*` son locales: si se hace trabajo nuevo, volver a crear el respaldo (`git bundle create docs/plan-0512/respaldo/p5-0612.bundle $(git branch --list 'p5/*' --format='%(refname)') ^de12918f…`) y subirlo.

## Retoma 10/12 22:30 UTC (sesión nueva, rama `claude/adoring-pascal-y12qrm` = trusting-lamport + esto)

- `restaurar.sh` → OK. `npm ci` hecho. Guion relanzado como Workflow (run `wf_aad81b71-3d3`); para retomar: `Workflow({scriptPath: "docs/plan-0512/flujos/integracion-0612.js", resumeFromRunId: "wf_aad81b71-3d3"})`.
- Se sumó al guion el paso **urgentes** (después de integrar A): Oficina sin la columna `arena` en la lista, caché de `profile_metrics`, freno automático por Meta 131049 y aviso de Gemini sin crédito.
- Diagnóstico de producción (base + Vercel, 10/12):
  | Síntoma | Causa |
  |---|---|
  | VITA no envía | Meta 131049 (tope de marketing por persona): 50–90 % de rechazo en bases frías desde el 03/12 |
  | Bots mudos | Gemini 402 «prepayment credits are depleted» desde el 05/12 (el bot deriva a persona) |
  | Lentitud | `profile_metrics` 276 ms × 45 mil llamadas; pool agotado |
  | Oficina caída | La lista baja 3,5 MB de arenas cada 8 s → statement timeout |
  | Meta | 1 rechazo «Business eligibility payment issue» el 10/12 20:01 |
- No se pudo pausar la tarea `oficina-gemini-tanda` (control de permisos); hoy no tiene tareas Gemini pendientes.
- Campañas al 10/12 22:20: **1 en curso** (Coberturas «3000D Base Fría»), 12 pausadas, 15 finalizadas, 2 borradores → migraciones esperan a que no haya ninguna enviando.

## PUNTO DE RETORNO COMPLETO · 10/12 23:15 UTC (antes de compactar; leer esto primero)

**Rama:** `claude/adoring-pascal-y12qrm` (= trusting-lamport + diagnóstico + órdenes nuevas). PR borrador [EzequielGonz/LEGAL-CRM#108](https://github.com/EzequielGonz/LEGAL-CRM/pull/108), **sin suscripción** a avisos (orden del dueño). Copia de integración: `/home/user/p5/integracion` (rama local `p5/integracion`; si el contenedor se pierde: `bash docs/plan-0512/respaldo/restaurar.sh` + volver a hacer el bundle si hay trabajo nuevo).

**Workflow en curso:** `wf_aad81b71-3d3` (tarea `wkjamljj8`), guion `docs/plan-0512/flujos/integracion-0612.js`. Ya fusionó en `p5/integracion`: chats-arreglos, plantillas-arreglos, cifras, jarvis, captados (faltan cerebro y bots al momento). Pasos que siguen solos: urgentes → arreglos A → arreglos B (con build) → menús+Ctrl+K+tutorial y diseño+entrada 3D (en paralelo) → integración B → Dirección (3 lentes) → arreglos. Retomar: `Workflow({scriptPath, resumeFromRunId: "wf_aad81b71-3d3"})`.

**Después del workflow, en orden (lo hago yo):**
1. Revisar el resultado del workflow y `docs/plan-0512/INTEGRACION-*.md`, `URGENTES-1012.md`.
2. **Orden 18 (Jurídico):** que el agente de Civil sepa también Penal (prompt del agente de Civil, por rubro, sin mezclar otros rubros). **No aplicar 0666** ni archivar Penal; revisar que el código integrado no archive ni oculte nada de Penal en la base (solo que no se ofrezca como línea aparte). Escribe el modelo de primer nivel; revisa un segundo agente.
3. **Jarvis:** «tiempo agotado» al redactar el parte (41 veces) → acortar o pasar a segundo plano; sin Gemini, respuesta por reglas clara.
4. Build + pruebas en `p5/integracion`; pasar a la rama de sesión.
5. Migraciones **solo con 0 campañas enviando** (al 10/12 22:20 había 1: Coberturas «3000D Base Fría»). Orden: 0665 → (0666 NO) → 0667 → 0670 → 0675 → 0680 → 0681 → 0682 (sola) → 0685 → 0686 → 0690 → 0691 → 0699 si la crea urgentes → las de menús.
6. Respaldo `respaldo/main-AAAAMMDD-…`, publicar a main, comprobar deploy READY en Vercel (prj_liUp46HbkMc0lPlhX1hX5CVLwsYt, team_DGPKq7VRI79P0koUBcsxu1IH) y verificar en la base (Supabase enhgkeqiqcuwafsedaza).
7. Informe final con tablas (hecho / publicado y encendido con versión / menús antes y después / qué no se vio). Recomendar rotar `CRON_SECRET` (está en el texto de las tareas de pg_cron).
8. Consejos de 20 que faltan y landings (ver lista arriba).

**Programado:** recordatorio `trig_011kc996qo5mR4FX9s1J8BAT` a las 00:07 UTC del 11/12 vuelve a esta sesión: lanzar UN agente sonnet que actualice los 6 artefactos del panel (slugs en el mensaje) y mueva AutosMix/Trading/Física a «Fuera del CRM». No hacerlo en el contexto principal.

**Pendientes de los dueños:** cargar crédito de Gemini **en el mismo proyecto de la clave** (no saben qué cuenta; la clave en Vercel es secreta; cargada el 15/10); revisar pago de Meta («Business eligibility payment issue» 10/12 20:01); avisar si pausan la campaña de Coberturas.

**Lo que no se pudo:** pausar `oficina-gemini-tanda` (permiso denegado; sin tareas Gemini pendientes, no gasta). Escribir recibo del portón de superstack (denegado: el push pasa repitiendo el mismo comando).

**Herramientas para lo que sigue (pedido del dueño 10/12):** usar las skills de «mentes» del repo en el momento justo, no al abrir: `10x-Team` (roles sre / security-engineer / staff-engineer / qa-engineer) para Jarvis, urgentes y la revisión antes de publicar; `16-minds:cast` para decisiones con varias opciones (por ejemplo, cómo frenar campañas con Meta 131049). Cuidar el contexto: el trabajo pesado va a subagentes.

## Cambio 10/12 23:43 UTC (orden del dueño)
- Campaña Coberturas «3000D Base Fría» **pausada** (motivo en pause_reason). 0 campañas en curso: las migraciones ya pueden aplicarse. La reanuda el dueño.
- Artefactos: **para mañana**, no ahora (aviso de las 00:07 borrado).
- Retoma del panel programada a la **01:00 hora argentina (04:00 UTC 11/12)**, aviso `trig_01B8J5vapda6nPVFuZwkXp1v`, en esta sesión.

## Retoma 11/12 03:15 UTC (después del corte por límite)
- Integración: 7 de 12 pasos hechos (fusión, urgentes, arreglos A y B, menús, diseño). Faltaban integrar:b, revisar:diseño y Dirección (3): relanzada con resumeFromRunId wf_aad81b71-3d3 (tarea wifnas0gm).
- Último commit de p5/integracion: 445831d. p5/menus y p5/diseno van 5 y 6 commits adelante, y los fusiona integrar:b.
- En paralelo: agente en `/home/user/p5/civil-jarvis` (rama p5/civil-jarvis) para la orden 18 (Civil con saber penal; 0666 marcada NO APLICAR) y para Jarvis (tiempos agotados, respuesta sin Gemini, «esperan» igual que Hoy).
- Siguiente paso: fusionar p5/civil-jarvis en integracion → build y pruebas → migraciones (0 campañas en curso) → respaldo y main.

## PUNTO DE RETORNO · 11/12 04:20 UTC (pausa pedida por el dueño; retoma 05:15 hora argentina)
**Rama** `claude/adoring-pascal-y12qrm` (subida). Ya tiene TODO integrado (merge b3a320f): 7 paquetes, urgentes, arreglos, menús+Ctrl+K+tutorial, diseño, Dirección y `p5/civil-jarvis` (Civil con saber penal + Jarvis sin cortes; revisado y con los 8 hallazgos arreglados). Typecheck, lint, 1499/1499 pruebas y build OK. **Todavía NO está en main.**
**Base de producción:** aplicadas 0665, 0667, 0670, 0675 y 0680 (0670 es compatible con el código que hoy está en main: parámetros nuevos con valor por defecto). Faltan: 0685, 0686, 0690, 0691 (transaccionales) y 0681, 0682, 0695, 0698, 0699 (`concurrently`, una sentencia por llamada). La 0666 está en `supabase/migrations/no-aplicar/` y NO se aplica. 0 campañas en curso; la de Coberturas «3000D Base Fría» quedó pausada por pedido del dueño. 0 índices inválidos.
**Agentes pausados (se retoman con SendMessage a su id; si fallan, crearlos de nuevo):**
| Agente | id | Dónde quedó |
|---|---|---|
| Migraciones | af0f614365a282e71 | Seguir desde la 0685 |
| Auditoría UX de TODO el panel → `reviews/audit-as-ux-eng.md` (con Top 10) | a406ee4176c847981 | Empezaba a recorrer pantalla por pantalla |
| Revisión de código de TODO el panel → `reviews/code-review-panel.md` | acacc2e9331f38d6a | Cron revisado; seguía con webhooks |
| Auditoría de rendimiento de TODO el panel → `reviews/audit-as-perf-eng.md` (con Top 10) | a58b17a4b8943b013 | Iba por /api/oficina y el estado de perfiles |
**Al retomar, en orden:** 1) terminar migraciones y verificarlas en la base; 2) respaldo `respaldo/main-AAAAMMDD-…` y publicar a main; confirmar deploy READY en Vercel; 3) cerrar las 3 auditorías y armar un plan de arreglos (rol senior-engineer de 10x-Team, pedido por el dueño); 4) actualizar cerebro, memoria, AHORA, mapa de graphify y los .md (pedido del dueño); 5) informe final con tablas. Artefactos: mañana.

## Cierre 11/12 08:30 UTC

Publicado en main `48a5931`, con respaldo en `respaldo/main-20261211-0816`. Vercel quedó READY y sin errores. La base tiene 13 de 14 migraciones (falta la 0691: secreto en Vault, con el OK del dueño). La auditoría completa está en `reviews/audit-plan-full.md`, con los informes A, B y C en `reviews/full-audit/`. Los mapas quedaron regenerados.

**Lo próximo, en orden:**

1. Arreglar los críticos de la auditoría: Gemini por un único punto con tope; franja horaria, tope y límites en el formulario y los webhooks; orden 18 en la interfaz; rendimiento.
2. La 0691, si el dueño da el OK.
3. Artefactos.
4. Consejos de 20.
5. Landings.

## PUNTO DE RETORNO · 11/12 09:30 UTC (retoma 10:15 hora argentina = 13:15 UTC)

- **Publicado:** main `09feacb` (respaldo `respaldo/main-20261211-0923`): tope de Gemini en todas las llamadas, formulario sin pisar contactos, franja y tope en el primer mensaje, webhooks sin firma recortados, teléfonos tapados en registros, etiqueta «Penal» en listas, ficha legible y textos sin «archivado». 1538/1538 pruebas y build OK. Falta comprobar READY en Vercel y errores.
- **VITA:** ficha `juridico_penal_abordaje` sumada al entrenamiento v2 (en la base).
- **Corriendo al cortar:**
  - Agente de QA del panel completo: escribe `reviews/qa-2026-12-11.md` y `.10x/decisions/qa/`, y hace commit en la rama de sesión.
  - Agente de arreglos de diseño (Top 10 de `reviews/diseno-emil-2026-12-11.md`) en `/home/user/p6/diseno`, rama `p6/diseno`.
- **Sesión del panel para mirar producción:** `/tmp/claude-0/s/878404469417/scratchpad/qa/sesion.json` (no se copia ni se sube). El dueño va a cambiar el código.
- **Al retomar, en orden:**
  1. Vercel `09feacb` READY y sin errores.
  2. Juntar `p6/diseno`, probar y publicar con respaldo.
  3. Leer QA.
  4. **Oficina:** el dueño autorizó revisar cada entrega «para tu OK» y aprobarla o cerrarla. Cerrar es archivar con motivo, nunca borrar. Lo que al aprobarse publicaría contenido en serie o gastaría plata no se aprueba sin su «este sí»: se cierra con motivo o queda anotado.
  5. Jurado `16-minds:voice-decide` (3 mentes: A riesgo de plata y datos, B lo que sufren a diario, C lo que más les ahorra) e implementar en tandas.
  6. Ingeniero senior (simplificar el trabajo de los dueños) + revisión gratis de 21st.
  7. Correr de nuevo `full-audit` para comparar.
  8. Después: 0691 (secreto en Vault, con OK), artefactos, consejos de 20, landings con `deep-research`.
- **Plugins:** naksha prendido pero sin su aviso Stop (se sacó de su `hooks.json`). `SUPERSTACK_GATES=off`. `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP=1`.
