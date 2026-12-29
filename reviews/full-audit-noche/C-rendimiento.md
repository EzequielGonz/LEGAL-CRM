# C · Rendimiento y estructura (auditoría de la noche, 11/12)

**Estado:** terminado en la rama `p7/rendimiento` (sobre `94bf1499`), sin push y **sin publicar**: nada de esto está en producción todavía. Especificado, implementado y probado con pruebas unitarias y los 5 controles; no probado en pantalla después del cambio (no hay despliegue de la rama). La migración 0707 está escrita y **no aplicada**.

## Lo medido antes (producción, 11/12 ~19:40 UTC, despliegue `dpl_EKZSVasF3ZcAjT1dZe3XuuVBdXf2`)

### En pantalla (Playwright con la sesión guardada, escritorio 1366×860, solo mirar)

| Pantalla | Vuelta | TTFB | Documento termina | FCP | LCP | Pedidos | Lo que más tarda |
|---|---|---|---|---|---|---|---|
| `/hoy?perfil=juridico` | 1 (en frío) | 1.115 ms | 1.600 ms | 2.444 ms | 4.728 ms | 45 | documento 1,6 s; `/api/jarvis/parte` 1,15 s; prefetch `/contactos` 879 ms, `/campanas/<id>` 821 ms, `/campanas` 756 ms, `/salud` 742 ms |
| `/hoy?perfil=juridico` | 2 | 408 ms | — | — | 2.600 ms | — | — |
| `/hoy?perfil=juridico` | cascada aparte | 485 ms | 1.265 ms | — | 3.040 ms (cuenta del orbe de Jarvis) | — | 7 prefetch RSC automáticos al cargar (300–900 ms cada uno, cada uno es una función en Vercel); 7 hojas CSS globales que bloquean (~330 kB sin comprimir); una corrida dio **503 a los 3,1 s** |
| `/inbox?perfil=juridico` | 1 | 350 ms | — | 1.000 ms | 2.472 ms | 41 | `/api/inbox?…&atencion=esperan` 920 ms; prefetch `/campanas` 1.057 ms |
| `/inbox?perfil=juridico` | cascada aparte | 582 ms | 712 ms | — | 3.476 ms (cuenta del orbe) | — | **11 prefetch RSC** al cargar (`/resultados` 1.081 ms); `/api/inbox` 888 ms; `/api/jarvis/parte` 540 ms |
| `/cerebro` | 1 | 1.650 ms | 2.188 ms | 2.064 ms | 2.064 ms | 34 | documento de **447 kB** (espera 14 lecturas antes de mandar un byte) |
| `/cerebro` | cascada aparte | 871 ms | 1.393 ms | — | 1.396 ms | — | JS 654 kB sin comprimir; el 3D ya se carga aparte (chunk diferido de 14 kB) |

### En la base (Supabase `enhgkeqiqcuwafsedaza`, solo lectura)

`pg_stat_statements` acumulado desde el 07/09 (58.878 s de base en 19,1 millones de llamadas):

| Consulta | Llamadas | Total | Media | Máximo |
|---|---|---|---|---|
| `profile_metrics(p_rubro)` | 45.895 | 12.860 s | 280 ms | 7.851 ms |
| `campaign_metrics(...)` | 40.177 | 7.092 s | 177 ms | 7.375 ms |
| contactos de landing (`source='landing'`, últimas 48 h) | 72.469 | 5.766 s | 80 ms | 7.974 ms (devuelve 0 filas) |
| `followup_candidates` | 79.738 | 4.609 s | 58 ms | 3.435 ms |
| conteo `campaign_contacts` con `campaigns!inner(area)` | 212.560 | 4.357 s | 20 ms | 2.710 ms |
| `personas_que_escribieron(p_areas, p_desde)` | 60.994 | 2.178 s | 36 ms | 7.061 ms |
| mensajes con `conversations!inner(area, contact_id)` | 91.945 | 1.462 s | 16 ms | — |

- `get_advisors` (performance): 18 claves foráneas sin índice (entre ellas `campaigns.wasender_plantilla_id`, `recordatorios.conversation_id`, `push_subscriptions.rubro_id`), 98 índices sin uso, 1 índice duplicado (`opportunities_rubro_derivados_idx` = `opportunities_rubro_derived_at_idx`, no se borra sin OK de los dueños), 69 tablas sin clave primaria (todas de esquemas de respaldo).
- **Hallazgo nuevo:** `EXPLAIN (ANALYZE, BUFFERS)` de la parte de mensajes de `profile_metrics` (Jurídico): 320 ms con **todo en memoria** (4.878 páginas `shared hit`, ninguna leída de disco). Un recorrido de 176 páginas de `conversations` tardó 59 ms y uno de 12.546 entradas de índice 156 ms: eso es entre 50 y 100 veces más lento de lo normal. La base está **corta de CPU**: no le falta un índice, le sobra trabajo de fondo. La receta es bajar la cantidad de consultas (sondeos, prefetch, latido), no solo afinarlas.
- Registros de Vercel de los últimos 30 min: `profile_metrics` de Jurídico **cortada por tiempo máximo de la base** (`canceling statement due to statement timeout`) al revalidar la caché desde `/prospectos/…`.

## Hallazgos y estado

| # | Hallazgo | Estado |
|---|---|---|
| C7a | `leerProfileMetrics`: la RPC y el conteo «esperan» iban en serie | **Arreglado** (`53dbbff3`): en paralelo |
| C7b | `campaign_metrics` con caché de 20 s sin etiqueta; la cartera la calculaba directo | **Arreglado** (`53dbbff3`): 60 s, etiqueta general y por campaña; la cartera pasa por la caché |
| C7c | `profile_metrics` sigue costando 280 ms (con timeouts) | **Pendiente** (motivo: el EXPLAIN muestra que no falta un índice sino CPU; la tabla de totales actualizada por el latido es un cambio de base que conviene decidir con los dueños) |
| C7d | `olvidarCifras()` no invalida la etiqueta `profile-metrics` | **Pendiente por decisión**: invalidarla en cada envío obligaría a recalcular la consulta más cara de la base cada vez que alguien responde un chat; son totales históricos y 60 s de atraso no cambian nada |
| C8a | Chat abierto: cada 5 s, 3 lecturas (200 estados + 50 audios) | **Arreglado** (`e7bdcb3e`): 2 lecturas por consulta (estados y audios juntos de los últimos 60), 1 al abrir; ritmo 5 → 10 → 20 s sin cambios, vuelve a 5 s al enviar; nada con la pestaña oculta |
| C8b | Lista de Chats: cada 15 s siempre, sin ponerse al día al volver | **Arreglado** (`b2773f4e`): 15 → 30 → 60 s sin cambios, se pone al día al volver, no redibuja si la lista es igual |
| C8c | `barra-mando`: cada 15 s aun con la pestaña oculta | **Arreglado** (`b2773f4e`) |
| C8d | Oficina: dos tandas en serie y la respuesta completa en cada sondeo | **Arreglado** (`b2773f4e`): una tanda; con `?firma=` el servidor responde «sin cambios» |
| C9a | Latido: N+1 de landing (una cuenta por candidato, hasta 30) | **Arreglado** (`f5361172`): dos lecturas para todos; si no alcanza para saber, cuenta de a uno como antes (nunca supone «nunca le escribimos») |
| C9b | Latido: recorrido completo de `contacts` cada minuto (80 ms × 72 mil) | **Arreglado en la migración 0707** (`f5361172`), **no aplicada** |
| C9c | Latido: saltar pasos sin campañas activas y tope por paso | **Pendiente** (motivo: toca el orden de envíos; fuera del alcance seguro de esta vuelta) |
| T1 | 7 a 11 prefetch automáticos por pantalla (cada uno, una función que lee la base) | **Arreglado** (`d5d9e362`): el menú y las pestañas preparan la sección al pasar el mouse, tocar o enfocar |
| T2 | Cerebro espera 14 lecturas (documento de 447 kB) | **Arreglado en parte** (`d5d9e362`): tope de 3,5 s a salud, Oficina, lo aprendido y presupuesto. Pendiente: partir la vista en bloques con `Suspense` (motivo: `CerebroVista` es un solo componente de cliente que recibe todo; es un rediseño) |
| T3 | Hoy: lecturas en serie | **Ya estaba** (commit `0ad400e8`): una sola tanda con topes; no hizo falta tocar |
| T4 | `/api/inbox`: 3–4 idas a la base en cadena (esperan → lista → último mensaje → audios) | **Pendiente** (motivo: cada paso depende del anterior; juntarlos pide una RPC nueva y la ruta la comparte el agente de interfaz) |
| T5 | `CartelCrisis` sin caché | **Pendiente** (motivo: tiempo de la vuelta) |
| T6 | CSS global de ~330 kB en todas las pantallas | **Pendiente** (motivo: reordenar estilos por ruta es un cambio grande de estructura) |
| T7 | LCP = cuenta del orbe de Jarvis (llega con `/api/jarvis/parte`, 0,5–1,2 s después de hidratar) | **Pendiente** (motivo: es medición, no espera real del dueño; mejorarla pide pintar la cuenta desde el servidor) |
| T8 | El 3D del Cerebro tiene que cargarse después | **Ya estaba**: en `/cerebro` el 3D va en un chunk diferido (14 kB) y no bloquea |

## Mirada 1 · Ingeniería de rendimiento (`audit-suite:audit-as-perf-eng`), salida completa

**Perspectiva:** ingeniero de rendimiento. **Fecha:** 11/12/2026. **Plan:** esta vuelta (rama `p7/rendimiento`).

### Resumen
El panel se siente lento por la suma: sondeos cada 5–15 s, 7 a 11 prefetch por pantalla y un latido por minuto contra una base corta de CPU. Las consultas no están mal indexadas; son demasiadas.

### Archivos revisados
| Archivo | Rol de rendimiento | Riesgo |
|---|---|---|
| `src/app/api/conversations/[id]/messages/route.ts` | sondeo del chat abierto | Alto (720 llamadas/hora por chat) |
| `src/components/inbox/conversation-thread.tsx` | reloj del sondeo del chat | Alto |
| `src/components/inbox/conversation-list.tsx`, `src/app/api/inbox/route.ts` | sondeo de la lista | Medio |
| `src/components/cerebro/barra-mando.tsx`, `oficina.tsx`, `src/app/api/oficina/route.ts`, `src/lib/oficina/servidor.ts` | sondeos del Cerebro | Medio |
| `src/lib/metrics.ts`, `src/lib/campaign-metrics.ts`, `src/lib/cartera-servidor.ts` | las dos funciones más caras de la base | Alto |
| `src/lib/landing-seguimiento.ts`, `/api/campaigns/tick` | latido de fondo | Alto (1.440 corridas/día) |
| `src/components/menu-perfil.tsx`, `perfiles/encabezado-panel.tsx` | prefetch del menú | Alto (7–11 funciones por carga) |
| `src/app/cerebro/page.tsx` | primera carga del Cerebro | Medio |

### Veredicto: APROBADO CON CAMBIOS
Lo que más pesaba quedó arreglado en la rama. Faltan publicarlo, aplicar la 0707 y decidir la tabla de totales para `profile_metrics`.

### Críticos (hay que arreglar)
| # | Problema | Archivos | Impacto | Arreglo | Estado |
|---|---|---|---|---|---|
| 1 | Chat: 3 lecturas cada 5 s, 200 estados siempre | ruta de mensajes, hilo | ~2.160 consultas/hora por chat abierto | 2 lecturas de ≤60 filas; ritmo que afloja | Arreglado `e7bdcb3e` |
| 2 | 7–11 prefetch automáticos por pantalla | menú, pestañas | 7–11 funciones y decenas de lecturas por cada carga | prefetch al pasar el mouse | Arreglado `d5d9e362` |
| 3 | `profile_metrics` 280 ms, timeouts hoy | `metrics.ts`, función SQL | revalidaciones que fallan | conteo en paralelo (hecho); tabla de totales (pendiente) | Parcial `53dbbff3` |
| 4 | `campaign_metrics` sin caché en la cartera | `cartera-servidor.ts` | 177 ms en cada carga | caché 60 s | Arreglado `53dbbff3` |
| 5 | Latido: seq scan de landing cada minuto + N+1 | `landing-seguimiento.ts` | 5.766 s de base acumulados | índice parcial (0707) + lectura única | Arreglado `f5361172` (índice sin aplicar) |

### Recomendaciones
| # | Problema | Archivos | Por qué | Arreglo |
|---|---|---|---|---|
| 1 | Tabla de totales para `profile_metrics` | migración + latido | la base está corta de CPU; hoy se recalcula al vencer la caché en cada instancia | precalcular cada 1–2 min y que el panel solo lea; pedir OK a los dueños |
| 2 | Plan de la base | Supabase | todas las páginas en memoria y aun así 50–100× lento | revisar el tamaño de cómputo y el uso de CPU en el tablero de Supabase (lo pago se consulta) |
| 3 | `CartelCrisis` con caché de 60 s | `cartel-crisis.tsx` | se lee en cada pantalla | memoria corta por rubro |
| 4 | `/api/inbox` en cadena | ruta del inbox | 3–4 idas a la base | RPC que devuelva lista + último mensaje + detenciones |
| 5 | Latido: saltar pasos sin campañas activas | `/api/campaigns/tick` | carga fija nocturna | leer una vez si hay campañas en curso y saltar los pasos que dependen de eso |

### Lindo de tener
| # | Sugerencia | Por qué |
|---|---|---|
| 1 | Realtime para el chat abierto | elimina el sondeo del hilo |
| 2 | CSS por ruta | primera carga más liviana en el celular |
| 3 | Pintar la cuenta del orbe de Jarvis desde el servidor | mejora el LCP medido |

### Resource Budget
| Recurso | Antes | Después de esta vuelta | ¿Preocupa? |
|---|---|---|---|
| Lecturas a la base por chat abierto | 3 cada 5 s = 2.160/h | 2 cada 5–20 s = 360 a 1.440/h (con 60 filas en vez de 250) | No |
| Lecturas al abrir un chat | 3 | 1 | No |
| Consultas de la lista de Chats | 240/h siempre, también al volver tarde | 60 a 240/h según cambios; una al volver | No |
| `barra-mando` con la pestaña oculta | 240/h | 0 | No |
| Oficina por sondeo | 2 tandas en serie, respuesta completa | 1 tanda; «sin cambios» si es igual | No |
| Funciones de Vercel por pantalla abierta | 1 + 7 a 11 prefetch | 1 (+1 por sección que se apunta) | No |
| `campaign_metrics` en la cartera | cada carga | 1 por minuto por campaña | No |
| Latido, formularios de landing | seq scan de 21 mil filas + hasta 30 conteos | índice parcial (al aplicar 0707) + 2 lecturas | No |
| Escuchas de eventos agregadas | — | 1 `visibilitychange` por sondeo, se saca al desmontar | No |
| Memoria por hora | — | refs de firma (un texto corto por sondeo) | No |
| Peso del JS | — | +1 componente chico (`EnlaceAlPasar`) y el hook | No |

### Hot Path Analysis
- **Chat abierto (el camino más caliente):** antes, cada 5 s: mensajes nuevos + 200 estados + 50 audios, aunque no hubiera nada. Ahora: mensajes nuevos + una lectura de ≤60 filas, y el intervalo crece a 10 s y 20 s si no entra nada. Enviar un mensaje vuelve a 5 s para ver «Entregado / Leído». Al abrir el chat, una sola lectura.
- **Cada carga de pantalla:** antes, documento + 7 a 11 pedidos RSC por adelantado (cada uno corre el marco del perfil y lee la base), compitiendo con `/api/inbox` y `/api/jarvis/parte`. Ahora solo el documento y sus datos; la sección se prepara al pasar el mouse.
- **Fondo:** el latido corre cada minuto; con la 0707 la búsqueda de formularios deja de recorrer la tabla de contactos.
- **Cuello de botella que queda:** la CPU de la base. `profile_metrics` y el conteo de `campaign_contacts` ya usan índices y aun así tardan 15–300 ms con todo en memoria.

### Detalle del veredicto
- Manejo de memoria: APROBADO (los sondeos no acumulan; las firmas reemplazan, no suman).
- Eficiencia de idas y vueltas (el «IPC» de esta app web: pedidos al servidor y a la base): APROBADO tras los cambios.
- Patrones de E/S: OBSERVACIONES (`/api/inbox` sigue en cadena; `profile_metrics` sigue cara).
- Impacto en el arranque: APROBADO (menos pedidos al cargar).
- Estabilidad en sesiones largas: APROBADO (ritmo que afloja, pausa oculta, sin superposición de consultas).

## Mirada 2 · Ingeniería estructural (`audit-suite:audit-as-structural-eng`), salida completa

**Perspectiva:** arquitecto de sistemas. **Fecha:** 11/12/2026. **Plan:** esta vuelta.

### Resumen
Se agrega una pieza compartida (`useSondeo` + reglas puras) que reemplaza cuatro relojes escritos a mano, un módulo puro para el reparto de cambios del chat, un enlace con prefetch al pasar y una caché por campaña. No se crean ciclos de dependencias.

### Archivos revisados
| Archivo | Rol estructural | Capa | Riesgo |
|---|---|---|---|
| `src/lib/sondeo/reglas.ts` | reglas puras (ritmo, firma) | lib pura | Bajo |
| `src/lib/sondeo/use-sondeo.ts` | hook de cliente compartido | lib de cliente | Bajo |
| `src/lib/inbox/cambios-hilo.ts` | contrato de la respuesta del sondeo del chat | lib pura | Bajo |
| `src/components/enlace-al-pasar.tsx` | envoltorio de `next/link` | componente | Bajo |
| `src/lib/campaign-metrics.ts` ← `cartera-servidor.ts` | caché única de la cifra de campaña | lib de servidor | Bajo |
| `src/lib/landing-seguimiento.ts` | latido, formularios | lib de servidor | Medio (envía mensajes) |
| `src/app/api/oficina/route.ts` ← `sondeo/reglas` | firma de respuesta | ruta | Bajo |

### Veredicto: APROBADO CON CAMBIOS (recomendaciones, sin críticos)

### Críticos
Ninguno.

### Recomendaciones
| # | Problema | Por qué | Arreglo |
|---|---|---|---|
| 1 | `useSondeo` vive en `src/lib`, que es mayormente de servidor y puro | mezcla capas: un hook de React junto a reglas | mantener el hook en un archivo propio (así quedó) y no importarlo desde servidor; a futuro, carpeta `src/hooks/` |
| 2 | Quedan sondeos con `setInterval` propio (`perfil-selector`, `lineas-wasender`, `informe-mejoras` cada 5 s, `campaign-live-modal`, `jv-resultado`, `empresa-tablero`) | cada uno reimplementa pausa y ritmo | pasarlos a `useSondeo` (el de la empresa es de otro agente) |
| 3 | `contactosYaEscritos` es pura pero vive en un módulo que importa el cliente de la base | las pruebas cargan dependencias de servidor | moverla a un `landing-reglas.ts` cuando el agente de landing toque el archivo |
| 4 | La firma de la Oficina se calcula sobre toda la respuesta | si un campo cambia con la hora, nunca da «sin cambios» (no rompe, solo no ahorra) | firmar solo tareas + arranque |

### Lindo de tener
| # | Sugerencia | Por qué |
|---|---|---|
| 1 | Un solo `EnlaceAlPasar` también en Perfiles y accesos | coherencia del menú |
| 2 | Documentar en `cerebro/herramientas.md` el patrón de sondeo | que los próximos sondeos lo usen |

### Dependency Map
```
conversation-thread ─┐
conversation-list ───┼──► lib/sondeo/use-sondeo ──► lib/sondeo/reglas (pura)
barra-mando ─────────┘                               ▲
api/oficina (ruta) ──────────────────────────────────┘  (firmaDe)
oficina.tsx ──► /api/oficina?firma=

api/conversations/[id]/messages ──► lib/inbox/cambios-hilo (pura) ──► lib/inbox/estados (tipos)

cartera-servidor ──► campaign-metrics ──► supabase/admin   (sin ciclo: campaign-metrics no importa cartera)
metrics.ts ──► indicadores, definiciones/cifras            (conEsperan pura)

menu-perfil, encabezado-panel ──► components/enlace-al-pasar ──► next/link, next/navigation

/api/campaigns/tick ──► landing-seguimiento ──► (contactosYaEscritos pura + leerYaEscritos)
```
Flechas que preocupan: ninguna nueva. La única cruzada es `api/oficina` (servidor) → `sondeo/reglas` (pura, sin React), que es limpia.

### Boundary Crossing Analysis
| Cruce | De → A | ¿Limpio? | Notas |
|---|---|---|---|
| Sondeo del chat | hilo (cliente) → ruta de mensajes (servidor) | Sí | la forma de la respuesta (`messages`, `estados`, `audios`) no cambió |
| Firma de la Oficina | cliente → ruta | Sí | parámetro opcional; sin él, respuesta completa como antes (otros lectores no se enteran) |
| Lista de Chats | cliente → `/api/inbox` | Sí | sin cambios en la ruta |
| Prefetch | menú (cliente) → router de Next | Sí | `router.prefetch` es la API pública |
| Caché de campaña | cartera → `getCampaignMetrics` | Sí | la cartera deja de llamar la RPC por su cuenta |
| Latido → base | `landing-seguimiento` → `conversations`/`messages` | Sí | misma pregunta, mismas tablas; si falla, la respuesta es «no se envía» |
| Migración 0707 | repo → base | Sí | solo índices, `if not exists`, sin permisos |

### Detalle del veredicto
- Dirección de dependencias: APROBADO.
- Acoplamiento: APROBADO (cuatro relojes pasan a depender de una pieza chica con contrato claro).
- Cohesión: OBSERVACIONES (recomendaciones 1 y 3).
- Límites de capa: APROBADO.
- Propagación de cambios: APROBADO (cambiar el ritmo de todos los sondeos es tocar `reglas.ts`).

## Migración 0707 (escrita, NO aplicada)

`supabase/migrations/0707_indices_latido_y_fk.sql`: tres `create index concurrently if not exists` (contactos de landing, parcial; `recordatorios(conversation_id)`; `campaigns(wasender_plantilla_id)`). Sin borrados, sin funciones nuevas, sin permisos. Se aplica a mano, una sentencia por vez.

| Consulta | Antes (medido) | Después (esperado) |
|---|---|---|
| Formularios de la landing (latido, cada minuto) | Seq Scan de 21.095 contactos, 28,6 ms en el EXPLAIN, 80 ms de media en producción | Index Scan sobre un índice parcial hoy vacío, < 0,1 ms |

## Veredicto

**APROBADO CON CAMBIOS.** Lo que más pesaba (sondeos del chat y de la lista, prefetch del menú, caché de campañas, conteo en serie de las métricas, N+1 del latido) quedó arreglado y probado en la rama. Para que los dueños lo noten falta: publicar la rama, aplicar la 0707 y, después, medir de nuevo con las mismas pantallas. Lo que sigue pesando es la CPU de la base: si después de publicar `profile_metrics` sigue arriba de 200 ms, la tabla de totales es el próximo paso (y revisar el tamaño de la base, que es pago y se consulta).

## Controles (sobre `a3837fb2`)

| Control | Resultado |
|---|---|
| `npm run typecheck` | pasa |
| `npx tsc -p tests/tsconfig.json --noEmit` | pasa |
| `npm run lint` | pasa, sin avisos |
| pruebas unitarias (`tsx --test tests/unitarias/*.test.ts`) | 1.750 de 1.750 (13 nuevas en `rendimiento-1112-noche.test.ts`) |
| `npm run build` | pasa (`/cerebro` 186 kB, `/hoy` 145 kB, `/inbox` 104 kB de primera carga) |

## Qué no se pudo probar
- En pantalla después del cambio: la rama no está desplegada (Preview comparte base con producción; no se desplegó).
- El EXPLAIN «después» de la 0707: la migración no se aplicó (pedido expreso).
- El sondeo del chat con mensajes reales entrando (solo lectura; no se tocó ningún chat).

## Herramientas usadas
Skills `audit-suite:audit-as-perf-eng` y `audit-suite:audit-as-structural-eng`; Supabase `execute_sql` (solo SELECT y EXPLAIN) y `get_advisors`; Vercel `get_runtime_logs`; Playwright con la sesión guardada (solo mirar); `git`, `tsc`, `eslint`, `tsx --test`, `next build`.
