# Traspaso · plan del panel y acelerador del negocio, 05/12 (LEER PRIMERO AL RETOMAR)

> **10/12: para retomar, leé primero `cerebro/traspaso-sesion-2026-12-10.md`.** Este archivo queda como detalle de los pedidos del 05/12.

Sesión que lo dejó: session_01FuLgni3XwqMYQwPfHGCnVY (06/12 ~00:40 UTC). Subagentes cortados por el límite de 5 h de Claude.

## Pedidos del dueño en esta sesión (vigentes; textuales en `cerebro/conversaciones/2026-12-05.md`)

1. Aplicar TODO el plan del 27/11 (`cerebro/22-plan-panel-2711.md`): reabrir con plantilla desde chat y ficha; ficha con todas las columnas del Excel y el bot que las lee; plantillas a mano; Penal unido a Civil; captados ordenados y bot que capta solo con prueba de pedido de llamada; menús solo Jarvis y Bandeja; Biblioteca y Comparar dentro de Bot IA; Ctrl+K; Hoy compacto sin cifras repetidas y botones que sirvan; recordatorios por contacto; retoque de diseño (perfiles, logos, tipografía, sin pastel); entrada 3D en vez de la lámpara; velocidad.
2. Al máximo, simple, accesible, y **modo tutorial** que se prende y apaga.
3. Cerebro, Mapa, Graphify y entrenamiento de bots que sirvan y aprendan solos; Jarvis responde CUALQUIER pregunta y propone cambios de código que se aplican solo con su permiso (ORDENES 16).
4. Acelerador del negocio: Claude como dueño, CEO, vendedor, marketer, CM, Meta Ads y analista; velocidad, rutas simples, fríos, orgánico, landings, SEO (ORDENES 17).
5. Subagentes con los roles de la Oficina (escritorios de `src/lib/oficina/reglas.ts`), agentes personalizados, MCP y skills; «mil subagentes», «a fondo».
6. Oficina del panel con arena de **50 versiones de Gemini**; después de cada arena, **consejo de 20 subagentes** (un rol cada uno) que lee TODAS las versiones, suma los puntajes de Gemini y decide una o arma la final. «Usalas para todo lo que tenés que hacer».
7. «SACA LA LLAVE»: hecho (main 654c65ff). El código del panel NO se escribe en archivos.

## Qué quedó hecho

| Qué | Estado | Dónde |
|---|---|---|
| Auditoría integrada con main + 3 arreglos de la revisión cruzada (silencio pedido no pausa el chat, Salud ve Wasender, pedidos por rubro) | Hecho y probado, sin publicar | rama `claude/trusting-lamport-z3ikbc` |
| Arena de 50 respuestas juntas + corrida automática `/api/oficina/gemini-tanda` (CRON_SECRET) | **Publicado en main `c964fe38`** (respaldo: rama `respaldo/main-20261206-oficina-auto` = 1bfe04f2). Despliegue estaba BUILDING al cerrar: verificar READY | `src/lib/oficina/ejecucion.ts`, `src/app/api/oficina/gemini-tanda/route.ts` |
| Paquete Chats y ficha (reabrir con plantilla, Excel en la ficha y al bot, chat a 1024 px) | Hecho y probado por su agente, **falta revisión cruzada**; integrado en la rama de trabajo | `docs/plan-0512/chats.md` |
| Paquete Plantillas (asignación por uso, Penal→Civil, plantilla de Autos marcada en revisión) | Igual que Chats. Migraciones 0665–0667 **NO aplicadas** | `docs/plan-0512/plantillas.md` |
| Rama de trabajo con todo junto + main al día | Tipos, 1114/1114 pruebas y lint en verde (build sin correr) | `1761696d` y siguientes |
| Diagnóstico con datos y plan de 30 días | Hecho | `docs/negocio-0512/` |
| Evaluación de los 4 bots + texto propuesto (sin activar) | Hecho y repasado | `docs/bots-0512/` |
| Rutas y velocidad (plan en 10 pasos) | Solo especificado | `docs/plan-0512/rutas-y-velocidad.md` |
| Consejo de 20 sobre la arena de accesibilidad (c6330103) | Guardado como repaso «corregida» | `docs/oficina/consejo-0512/` |
| 22 tareas de la Oficina con arena 50 («05/12 · … (arena 50)») | Cargadas, pendientes | tabla `bandeja_claude` |
| Landings: VITA (origen para el CRM y medición) + SEO a medio hacer en Marketing, Coberturas y Autos | Subidas a `claude/trusting-lamport-z3ikbc` de cada repo; **las 3 últimas sin revisar ni compilar** | repos de landing |

## Qué falta, en orden

1. **Tarea programada de la Oficina (pide OK del dueño: la base no dejó crearla sin permiso).** En Supabase, sin escribir la clave: `select cron.schedule('oficina-gemini-tanda','*/3 * * * *', replace(replace((select command from cron.job where jobname='campaigns-tick'),'/api/campaigns/tick','/api/oficina/gemini-tanda'),'timeout_milliseconds := 55000','timeout_milliseconds := 295000'));` y después `update bandeja_claude set ejecutor='gemini' where origen='oficina' and estado='pendiente' and titulo like '05/12 · %(arena 50)';`. Antes: despliegue `c964fe38` READY. Después: mirar que las tareas pasen a «lista» y el gasto de Gemini.
2. Al terminar cada arena: consejo de 20 con `docs/oficina/flujo-consejo-arena.js` (args `{"ids":[...]}`, 2–3 ids por flujo). Rehacer también 556a40eb (Hoy), f2255849 (recordatorios), 09d2e53b (financiación Autos), 82f3340f (cierre diario), fede716e (nota obra social): se cortaron.
3. Relanzar con los guiones de `docs/plan-0512/flujos/` (desde otra sesión no sirve `resumeFromRunId`):
   - `plan-panel.js` con `{"base":"<HEAD de claude/trusting-lamport-z3ikbc>"}` y en PAQ solo lo que falta: **bots, cifras (Hoy, recordatorios, velocidad), captados, jarvis, cerebro**; revisión cruzada también de chats y plantillas; integración; capa final **menus (Ctrl+K y tutorial)** y **diseno (entrada 3D)**; Dirección.
   - `negocio-acelerador.js` salteando diagnóstico y plan (ya están): **vendedor-frios, seo-landings (terminar lo a medio hacer y compilar), cm-organico, meta-ads**, revisión de Dirección.
   - Sumar `rutas-y-velocidad.md` como paquete después de integrar.
4. Migraciones solo con 0 campañas en curso (al 05/12 20:45: 0 en curso, 11 pausadas, 13 finalizadas, 1 borrador). Respaldo de main (rama `respaldo/main-…`) antes de publicar; después mirar campañas y Vercel.
5. Informe al dueño con los menús antes y después (DUENO, corrección 9) y la verdad por punto (ORDENES 14); actualizar `cerebro/AHORA.md`.

## Cuidados

- Superstack frena el primer `git push`: repetir el comando idéntico. Las etiquetas no suben por el proxy: respaldos como rama.
- El gancho de conversaciones mete informes de subagentes (`<agent-message>`) en `cerebro/conversaciones/`: limpiarlos antes de cada commit.
- La sesión vio la clave del latido al leer `cron.job` (no quedó en ningún archivo). Recomendado: rotar CRON_SECRET en Vercel y en el cron de Supabase.
- Gemini: tope USD 30/mes compartido; diciembre ≈ USD 0,85 + arenas (≈ USD 9 previsto). Saldo repuesto (turnos sin error desde el 05/12 20 h).
- Sin mensajes a personas, campañas ni publicidad; contenido en serie solo con su «este sí»; nada pago.

## Retoma del 06/12 (sesión session_01FuLgnjTFEtcNaTKwP4S3xJ) · punto de retorno

| Paso | Estado (06/12 03:10 UTC) |
|---|---|
| Despliegue `c964fe38` en Vercel | READY (comprobado) |
| Tarea programada `oficina-gemini-tanda` (cada 3 min) | Creada con OK del dueño (job 2). Queda activa: sin tareas para Gemini no gasta |
| 22 tareas «(arena 50)» | **Las 22 en «lista», 1.100 versiones** (comprobado en la base) |
| Consejo de 20 | Sin empezar: correr `docs/oficina/flujo-consejo-arena.js` con 2-3 ids por flujo sobre las 22 + las 5 cortadas |
| Flujos del panel | Guion nuevo `docs/plan-0512/flujos/plan-panel-0612.js` (args `{"base":"de12918…","paq":[...]}`). Lanzado en 3 lotes (bots+captados, cifras+jarvis, cerebro+chats+plantillas): **se cortaron por el límite de 5 h sin hacer nada**. Quedaron copias vacías en /home/user/p5/{bots,captados,cerebro,cifras,jarvis} (en de12918): reusarlas |
| Flujo del negocio | Guion nuevo `docs/plan-0512/flujos/negocio-0612.js` (fríos, orgánico, Meta Ads y SEO por landing): sin lanzar |
| Después | Integración (p5/integracion), capa final menús + diseño, rutas y velocidad, build, migraciones con 0 campañas enviando (al 06/12: 0 enviando, 11 pausadas, 13 finalizadas, 1 borrador), respaldo de main y publicar |
| Ramas | Trabajo en `claude/trusting-lamport-z3ikbc` local; se sube a `claude/cool-dirac-4q0m5w` (rama de esta sesión) |

### 03:15 UTC · relanzado
- Panel: 3 lotes relanzados (resume de wf_3c7b620f-446, wf_0b6965ca-039, wf_1e4123ce-1c6). Negocio: wf_c166ba27-623.
- Consejo en curso: VITA bot + fríos VITA (wf_311776d7-f7b), captado con prueba + SEO VITA (wf_20dc2c57-92d).
- Consejo en cola (en este orden): f7ff239b (muestras VITA), 032e09d3, 6bdb8495, 189fddfe, 3f839bcc (Marketing); d17a8342, b52f5986, 7d2e4c83, 364cf6df, 120e1a97 (panel); b5c3e229, c0ea346d, b0d07ced, e5a969f2 (Coberturas); a483f12e, f08f2be5, 7e8058c9, 637428f7 (Autos); rehacer 556a40eb, f2255849, 09d2e53b, 82f3340f, fede716e.

### 04:30 UTC · segundo corte por límite y cambio de plan
- 03:15–03:25 todo se volvió a cortar (límite de 5 h; reseteó 04:20). Nada hecho en esa vuelta.
- Lección: 20 agentes de Claude leyendo 50 versiones (≈300 KB por arena) agotan el límite. Un pedido de la Oficina admite hasta 4.000 caracteres, así que Gemini no puede hacer el consejo leyendo las versiones sin cambiar código.
- Nuevo guion `docs/oficina/flujo-consejo-0612.js`: un agente por arena simula los 20 roles y suma los votos de Gemini; un escéptico por tanda. Unas 7 veces menos uso.
- Corriendo (04:25): panel ×3 (mismos run ids, resume) y consejo VITA (wf_e0016cfc-51a: ec100932, b1a1122a, 931b94ec, 7476d7ce, f7ff239b).
- Negocio: fríos, orgánico y Meta Ads quedan cubiertos por las arenas + consejo (no se relanzan agentes aparte). Landings (código + build): después del panel.
- Gasto de Gemini de las 22 arenas: USD 10,73 (en la base).
- 04:45 consejo VITA OK (5 arenas: ec100932, b1a1122a, 931b94ec, 7476d7ce, f7ff239b). Corriendo: Marketing (wf_39b61e37-4b0), panel (wf_0bd2793d-a41). Faltan Coberturas, Autos y las 5 a rehacer.

- **09:25 UTC 06/12:** actas Marketing+panel subidas (8a72da4). Relanzadas tandas del panel: wf_3c7b620f-446 (bots,captados), wf_0b6965ca-039 (cifras,jarvis), wf_1e4123ce-1c6 (cerebro,chats,plantillas). Sigue: integración → pruebas → build → migraciones (0 enviando) → main con respaldo.
- **09:55 UTC 06/12:** las 7 tandas del panel terminaron (jarvis aprobado; resto con hallazgos en /home/user/p5/hallazgos-0612.json). Lanzada integración wf_94ae5283-9d3 (docs/plan-0512/flujos/integracion-0612.js, args base de12918…): fusión → arreglos a/b → menús+tutorial+diseño → Dirección.
