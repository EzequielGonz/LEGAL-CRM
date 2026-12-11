# C · Rendimiento y estructura (auditoría de la noche, 11/12)

**Estado:** EN CURSO (WIP). Rama `p7/rendimiento`, sobre `94bf1499`. Este informe se va completando con cada commit; lo que dice «Pendiente» todavía no se hizo.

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

| # | Hallazgo (crítico de la mañana) | Estado |
|---|---|---|
| C7a | `leerProfileMetrics` hace la RPC y después, en serie, el conteo «esperan» | Pendiente (se arregla en el próximo commit: en paralelo) |
| C7b | `campaign_metrics` con caché de 20 s sin etiqueta y `cartera-servidor.ts` la llama directo, sin caché | Pendiente (próximo: 60 s con etiqueta y la cartera por la caché) |
| C7c | `olvidarCifras()` no invalida la etiqueta `profile-metrics` | Pendiente |
| C8a | Chat abierto: cada 5 s, 3 lecturas (200 estados + 50 audios), aunque no haya nada nuevo | Pendiente (plan: 2 lecturas, estados y audios juntos de los últimos 60; al abrir, 1 sola; ritmo 5 s → 10 s → 20 s según actividad; despertar al enviar) |
| C8b | Lista de Chats: cada 15 s la lista completa, no se pone al día al volver a la pestaña | Pendiente (plan: firma liviana del perfil cada 15 s y lista completa solo si cambió o cada 60 s; puesta al día al volver) |
| C8c | `barra-mando`: cada 15 s sin pausa con la pestaña oculta | Pendiente (hook de sondeo compartido) |
| C8d | Oficina: ya pausa oculta y se pone al día; `leerOficina` hace dos tandas en serie | Pendiente (una sola tanda; firma para no redibujar si no cambió) |
| C9 | Latido: N+1 de landing en `src/lib/landing-seguimiento.ts` + recorrido completo de `contacts` (80 ms × 72 mil) | Pendiente: índice parcial en la migración 0707. El cambio de código del N+1 queda para el agente de landing (zona suya; hoy hay 0 candidatos, así que el N+1 no corre) |
| T1 | 7 a 11 prefetch RSC automáticos por cada pantalla abierta (cada uno, una función en Vercel que lee la base) | Pendiente (plan: prefetch al pasar el mouse en el menú, no al cargar) |
| T2 | Cerebro espera 14 lecturas antes de mandar nada (documento de 447 kB) | Pendiente (plan: tope de tiempo a las lecturas lentas) |
| T3 | `CartelCrisis` sin caché | Pendiente |
| T4 | CSS global de ~330 kB en todas las pantallas | Pendiente (motivo: cambio grande de estructura; fuera de esta vuelta) |

## Migración 0707

Pendiente de escribir (no se aplica): índice parcial de landing, índices de las FK que usa el panel.

## Herramientas usadas hasta ahora

Skill `audit-suite:audit-as-perf-eng` (cargada; su salida completa va en la próxima versión de este informe); Supabase `execute_sql` (solo SELECT y EXPLAIN) y `get_advisors`; Vercel `get_runtime_logs`; Playwright (scripts en el scratchpad, fuera del repo).
