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
