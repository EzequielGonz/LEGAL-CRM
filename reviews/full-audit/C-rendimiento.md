# C · Auditoría de rendimiento del panel (11/12)

Parte de `/audit-suite:full-audit`. Enfoque `audit-as-perf-eng`, adaptado a un panel que queda abierto todo el día en PC y en celular. Solo lectura: no se tocó código ni base. Sin datos personales.

## Resumen

El panel **no es lento por volumen de datos**: las tablas son chicas (unos 20 mil contactos, 12 mil mensajes). Es lento por **frecuencia**: muchas consultas chicas que se repiten cada pocos segundos o cada minuto, y algunas funciones de la base (`profile_metrics`, `campaign_metrics`) que tardan entre 170 y 280 ms cada vez y se llaman decenas de miles de veces.

El hallazgo más grande es de publicación, no de código: **los arreglos de velocidad de esta semana no estaban en producción**. Producción servía el código del 05/12 (`c964fe3`). Los arreglos (Oficina liviana `b1325b1`, caché de 60 s de `profile_metrics` `55e1528`) están en main, y el despliegue nuevo (`dpl_CYHEJxM8…`, main `48a5931`) estaba **construyéndose** a las 08:20 UTC, todavía no listo. Hasta que quede listo, los dueños siguen viendo el panel viejo.

| Estado de los arreglos de hoy | Especificado | Implementado | Probado | Publicado | Habilitado |
|---|---|---|---|---|---|
| Oficina liviana (sin columnas pesadas) | Sí | Sí, `src/lib/oficina/servidor.ts` | Compila (build local OK) | **En curso** (despliegue en construcción) | No todavía |
| Oficina con consulta cada 20 s / 30 s y pausa con pestaña oculta | Sí | Sí, `oficina.tsx` | Leído en código | **En curso** | No todavía |
| `profile_metrics` con caché de 60 s | Sí | Sí, `src/lib/metrics.ts` | Leído en código | **En curso** | No todavía |
| Índices 0681, 0682, 0695, 0698, 0699 | Sí | Sí | Verificado en `pg_indexes`: los 9 existen y son válidos | Sí (base) | Sí, 0 usos todavía (recién creados) |

## Archivos revisados

- Cliente con consultas automáticas: `src/components/inbox/conversation-thread.tsx`, `conversation-list.tsx`, `src/components/perfiles/perfil-selector.tsx`, `en-vivo-rubros.tsx`, `marco-perfil.tsx`, `src/components/cerebro/oficina.tsx`, `oficina-visual.tsx`, `barra-mando.tsx`, `centro-cerebro.tsx`, `src/components/jarvis/jarvis.tsx`, `src/components/agentes/informe-mejoras.tsx`, `src/components/wasender/lineas-wasender.tsx`, `src/components/campanas/campaign-live-modal.tsx`, `src/components/ui/refresco-automatico.tsx`, `push-controls.tsx`.
- Servidor: `src/app/api/inbox/route.ts`, `src/app/api/conversations/[id]/messages/route.ts`, `src/app/api/oficina/route.ts`, `src/app/api/perfiles/estado/route.ts`, `src/app/api/jarvis/parte`, `src/lib/metrics.ts`, `src/lib/en-vivo.ts`, `src/lib/perfiles-stats.ts`, `src/lib/landing-seguimiento.ts`, `src/lib/oficina/servidor.ts`, `src/lib/jarvis/servidor.ts`, `src/lib/asistente/semana.ts`, `src/lib/cartera-servidor.ts`, `src/lib/campaign-metrics.ts`, middleware y `validateSession`.
- Configuración: `next.config.mjs`, `vercel.json`, `src/app/layout.tsx` y los CSS globales de `src/app`.
- Migraciones 0681, 0682, 0695, 0698 y 0699.
- Producción, solo lectura: `pg_stat_statements` (acumulado desde el 07/09, 4.797 consultas distintas), `pg_stat_user_tables`, `pg_stat_user_indexes`, `pg_indexes`, `cron.job_run_details` de 24 h, advisors de performance de Supabase, logs de Vercel de 24 h y 72 h, lista de despliegues.
- Compilación de producción local (`next build`, salida completa con tamaños por ruta).

## Veredicto

**APROBADO CON CAMBIOS.**

La base del panel está bien armada: las consultas automáticas casi todas se pausan con la pestaña oculta, no hay suscripciones de Realtime colgadas, los oyentes de eventos están pareados (56 altas y 56 bajas), la escena 3D se carga diferida y solo en `/oficina`, y los arreglos de esta semana van en la dirección correcta. Pero hay cinco problemas que, juntos, explican la lentitud y no se resuelven solo con lo que se integró hoy.

## Críticos

| # | Problema | Archivos | Impacto | Arreglo |
|---|---|---|---|---|
| 1 | Los arreglos de velocidad del 06–11/12 **no estaban publicados**: producción servía el commit del 05/12 y el despliegue nuevo seguía construyéndose a las 08:20 UTC. | Despliegues de Vercel (`dpl_2yrtsy…` viejo, `dpl_CYHEJx…` nuevo) | Todo lo que se arregló esta semana no lo ven los dueños. Explica por qué «sigue lento». | Confirmar que el despliegue nuevo quede listo y sea el de producción. Repetir la medición de `pg_stat_statements` una hora después con los dueños usando el panel. Mirar por qué los despliegues de main se trabaron 6 días. |
| 2 | `profile_metrics` es la consulta más cara de toda la base: 45.609 llamadas, **3,5 horas de base acumuladas**, 277 ms de media, picos de 7,9 s y timeouts el 10/12 y el 08/12. Incluso a las 05:20 de Argentina se llamó unas **4–5 veces por minuto**. La caché de 60 s ayuda, pero la función sigue calculando todo desde cero y `leerProfileMetrics` hace después, en serie, otro conteo de «esperan a una persona». | `src/lib/metrics.ts`, función SQL `profile_metrics`, `src/lib/perfiles-stats.ts` | Cada vez que la caché vence, un dueño espera ~0,3 s (o hasta 8 s si la base está ocupada). Con cuatro perfiles y varias pestañas, se multiplica. | Correr el conteo «esperan» en paralelo con la RPC o dentro de ella. Revisar el plan (`EXPLAIN ANALYZE`) de `profile_metrics` con los índices nuevos. Si sigue arriba de 100 ms, pasar a una tabla de totales que se actualice cada minuto desde el latido existente y que el panel solo lea. |
| 3 | El chat abierto consulta **cada 5 s** y cada consulta hace 3 lecturas; una de ellas trae los estados de entrega de **hasta 200 mensajes salientes, sin filtro de fecha**, siempre, aunque no haya nada nuevo. | `src/app/api/conversations/[id]/messages/route.ts`, `src/components/inbox/conversation-thread.tsx` | Unas **2.160 consultas por hora por chat abierto**. Un dueño con un chat abierto en la PC y otro en el celular duplica. | Traer solo los estados que cambiaron desde la última consulta (`updated_at > último visto`), o reducir a los últimos 30. Subir el intervalo a 8–10 s cuando el chat está quieto (sin mensajes nuevos en 2 minutos). A mediano plazo, Realtime para el chat abierto. |
| 4 | `campaign_metrics`: 39.344 llamadas, 170 ms de media, picos de 7,4 s, sin caché. | `src/lib/cartera-servidor.ts:209`, `src/lib/campaign-metrics.ts` | Segunda consulta más cara de la base (6.678 s acumulados). Hace lentas las pantallas de campañas y cartera. | Misma receta que `profile_metrics`: `unstable_cache` de 60 s con etiqueta por campaña, y que la etiqueta se invalide al terminar una tanda de envíos. |
| 5 | El latido de campañas (cada minuto, día y noche) dispara en Vercel: `followup_candidates` (57 ms), búsqueda de landings (77 ms, picos de 8 s), locks, rescates y un conteo por candidato de landing (**N+1**, hasta 30). El 10/12 el latido llegó al límite de 60 s y en la misma ventana la Oficina y las métricas dieron timeout. | `src/lib/landing-seguimiento.ts`, `/api/campaigns/tick`, pg_cron `campaigns-tick` | Es carga fija de fondo (1.440 corridas por día) que compite con el panel. Cuando se traba, arrastra a todo lo demás. | Reemplazar el N+1 de landing por una sola consulta agrupada. Agregar un índice parcial para `contacts (created_at) where source='landing'`. Saltar pasos del latido cuando no hay campañas activas. Ponerle a cada paso su propio tiempo máximo para que uno lento no bloquee al resto. |

## Recomendaciones

1. **`barra-mando.tsx`** consulta `/api/cerebro/tareas` cada 15 s y **no se pausa** con la pestaña oculta. Agregar la misma pausa que ya usa la Oficina.
2. **`leerOficina`** hace dos tandas en serie (primero tres lecturas, después arranques y estado de Gemini). Pueden ir las cinco juntas en un solo `Promise.all`: ahorra un viaje completo a la base por cada consulta de la Oficina.
3. **`CartelCrisis`** (en el marco de cada perfil) cuenta incidencias **sin caché en cada navegación**. Darle 60 s de caché como a `BarraSalud`.
4. **La lista del inbox** no se pone al día al volver a la pestaña: el dueño vuelve y ve datos de hace minutos hasta la próxima vuelta de 15 s. Agregar el oyente de `visibilitychange` que ya tiene `perfil-selector`.
5. **Índice duplicado**: `opportunities_rubro_derived_at_idx` (0681) repite a `opportunities_rubro_derivados_idx`, que ya existía y tiene 71 mil usos. El advisor lo marca. Pasarlo a revisión para archivarlo (no borrar sin OK): cada índice de más encarece las escrituras.
6. **`olvidarCifras()`** vacía la memoria de la instancia pero no la etiqueta de `unstable_cache`, así que después de un cambio el panel puede mostrar cifras viejas hasta 60 s. Agregar `revalidateTag("profile-metrics")`.
7. **Conteos de envíos de `campaign_contacts` con `campaigns!inner(area)`**: 214 mil llamadas, 20 ms cada una (4.345 s acumulados). Siguen vivos en `jarvis/servidor.ts:448` y `asistente/semana.ts:34`. Conviene una función que cuente por rubro de una vez.
8. **Doble validación de sesión**: el middleware y la ruta validan la sesión en cada pedido. La versión de sesión tiene caché de 30 s, así que el costo es bajo, pero se puede pasar el resultado del middleware por cabecera interna.
9. **16 claves foráneas sin índice** (advisor INFO). Ninguna está en el camino caliente; indexar solo `recordatorios.conversation_id` y `campaigns.wasender_plantilla_id`, que sí se consultan desde el panel.

## Detalles menores

- Código muerto que suma al repo pero no al bundle: `src/components/ui/refresco-automatico.tsx`, `src/components/perfiles/en-vivo-rubros.tsx`, `src/components/cerebro/oficina-3d.tsx` y `oficina-edificio-3d.tsx` (unas 1.600 líneas). Archivar.
- `src/app/perfiles/page.tsx` dice «cada 20 s» y el selector consulta cada 60 s: el comentario quedó viejo.
- `oficina-visual.tsx:30` precarga la escena 3D apenas se evalúa el módulo. Como solo se usa en `/oficina` es aceptable; si se quiere más fino, precargar recién cuando el navegador está libre (`requestIdleCallback`).
- `campaign-live-modal.tsx` tiene 5 `setInterval` y 3 `clearInterval` en el texto. No se revisó en detalle; conviene confirmar que los dos que faltan se limpian por otro camino.
- CSS global: unos 17 archivos importados en `layout.tsx`. Compilados suman 548 KB sin comprimir en `.next/static/css` (los tres mayores, 65–71 KB). Se cargan en todas las pantallas. Mover los estilos de Oficina, Cerebro y Jarvis a sus rutas.
- 69 tablas sin clave primaria, todas en esquemas de respaldo (`respaldo_etapa1`, `respaldo_20261015`): no afectan al panel.
- `campaigns` (30 filas) tiene 2,6 millones de lecturas secuenciales: es normal en una tabla tan chica, pero muestra cuántas veces por minuto se la consulta.

## Presupuesto de recursos

### Consultas por pantalla (una pestaña visible)

| Pantalla | Qué consulta sola | Frecuencia | Consultas a la base por hora (aprox.) | Se pausa oculta |
|---|---|---|---|---|
| Chat abierto | mensajes + estados (200) + audios | 5 s | ~2.160 | Sí |
| Lista de chats | página de 40 + últimos mensajes + detenidos + audios; total 1 de cada 4 | 15 s | ~1.000–1.200 | Sí (no se pone al día al volver) |
| Perfiles (selector) | estado y cifras por perfil (caché 30 s en memoria) | 60 s | ~60 llamadas a la ruta; a la base, según caché | Sí |
| Oficina | lista liviana (3 lecturas) + arranques + Gemini | 20 s con movimiento / 30 s quieta | ~600–900 | Sí |
| Centro del Cerebro con orden seguida | tareas por id | 15 s | ~240 | **No** |
| Marco de cada perfil (al navegar) | marcas + menú + incidencias (sin caché) + barra de salud (caché 60 s) | por navegación | 2–4 por navegación | — |
| Jarvis (parte del día) | `/api/jarvis/parte`, ~11 lecturas | una vez cada 10 min por perfil (caché en el navegador) | ~66 como máximo | — |

Medido en producción con el código viejo: entre las 08:16:43 y las 08:20:12 UTC (05:16–05:20 en Argentina, sin uso activo esperado) `profile_metrics` se llamó 16 veces y `campaign_metrics` 13. Es decir, **hay pestañas abiertas consultando de noche**. Con la pausa por pestaña oculta del código nuevo esto debería caer; hay que volver a medirlo con el despliegue nuevo.

### Latido de fondo (sin nadie mirando)

| Trabajo | Frecuencia | Por día | Costo en la base | Costo real |
|---|---|---|---|---|
| `campaigns-tick` | 1 min | 1.440 | 35 ms (solo el aviso HTTP) | En Vercel: candidatos de seguimiento, landing, locks, rescates; 1 timeout de 60 s el 10/12 |
| `oficina-gemini-tanda` | 3 min | 480 | 36 ms | En Vercel; hoy Gemini responde 402 (sin crédito), así que corre sin hacer nada útil |

### Oyentes y suscripciones

- Oyentes de eventos: 56 altas, 56 bajas. Sin fugas detectadas.
- Realtime de Supabase en el navegador: **ninguno**.
- Suscripción de avisos push: una, con su baja.
- Intervalos: todos se limpian al desmontar, salvo la duda de `campaign-live-modal.tsx`.

### Crecimiento de memoria por hora

| Fuente | Crecimiento | Techo |
|---|---|---|
| Hilo del chat abierto | solo con mensajes nuevos | el tamaño de la conversación |
| Lista de chats | reemplaza la página, no acumula | 40 filas |
| Oficina | reemplaza la lista | 80 + 40 + 100 filas, ahora sin columnas pesadas |
| Escena 3D de `/oficina` | fija después de cargar | se libera al salir de la ruta |

Estimado: **crecimiento plano** en uso normal. Un chat con mucho movimiento abierto todo el día es lo único que crece, y crece con la charla real.

### Carga inicial y bundle (compilación local de hoy)

| Medida | Valor |
|---|---|
| JS compartido por todas las pantallas | 103 kB |
| Middleware | 37 kB |
| Pantalla más pesada | `/cerebro` 184 kB de primera carga |
| Siguientes | `/oficina` 154 kB, `/contactos` 148 kB, `/redes/plantillas` 146 kB, `/hoy` 144 kB, `/asistente` 144 kB |
| Pantallas típicas de un perfil | 104–152 kB |
| Escena 3D (three y compañía) | trozos diferidos de 335–379 kB, solo en `/oficina`, no en la primera carga |
| CSS compilado | 548 kB sin comprimir en total, buena parte global |
| Fuentes | Inter Tight y Playfair Display con `next/font` (se sirven del mismo dominio) |

El JS está bien. El punto flojo de la primera carga es el **CSS global**, que se baja entero en cualquier pantalla, sobre todo en celular.

## Camino caliente

El recorrido que más se repite en el día, de punta a punta:

1. **Navegador** (pestaña de chat visible) → cada 5 s `GET /api/conversations/[id]/messages?after=…`.
2. **Middleware** valida la sesión (caché de 30 s de la versión) → **ruta** vuelve a llamar a `requireSession`.
3. La ruta lanza 3 lecturas en paralelo: mensajes nuevos (límite 500), **estados de hasta 200 salientes** y audios de los últimos 2 minutos.
4. Responde casi siempre «nada nuevo», pero ya hizo 3 viajes a la base.

En paralelo, la lista de chats cada 15 s, las cifras de perfiles cada 60 s (con `profile_metrics` al vencer la caché) y, de fondo, el latido de campañas cada minuto. El cuello de botella no es una consulta lenta sino **la suma**: muchas lecturas que devuelven lo mismo. Los tres arreglos que más mueven la aguja están en este camino: estados solo de lo que cambió (crítico 3), cifras precalculadas (crítico 2) y latido más liviano (crítico 5).

## Detalle del veredicto

- **Por qué no es APROBADO:** el código nuevo no estaba publicado, y aun publicado quedan dos funciones de la base de 170–280 ms llamadas decenas de miles de veces, un chat que relee 200 estados cada 5 s y un latido con N+1 que ya llegó al límite de 60 s.
- **Por qué no es REHACER:** la arquitectura está bien. La pausa por pestaña oculta, la caché de 60 s, la Oficina liviana, los índices y la carga diferida del 3D están bien hechos y verificados. No hay fugas de memoria ni suscripciones colgadas. Todo lo que falta son ajustes puntuales sobre lo que ya existe.
- **Evidencia de producción:** sin timeouts ni errores 57014 en las últimas 24 h. La última cascada fue el 10/12 entre las 04:36 y las 04:42 UTC (Oficina, métricas de perfiles y latido de campañas juntos). Los errores de las últimas 24 h son todos 402 de Gemini por falta de crédito (webhook de WhatsApp 18, latido 9, parte de Jarvis 4): no son de rendimiento, pero el latido gasta tiempo intentando.
- **Límite de esta auditoría:** `pg_stat_statements` acumula desde el 07/09, así que todavía no refleja ni los índices ni los arreglos de hoy. Hay que repetir la medición con el despliegue nuevo listo y en horario de uso.

## Top 10 para que el panel ande rápido (por impacto)

1. **Confirmar que el despliegue nuevo quede listo y en producción**, y averiguar por qué main estuvo 6 días sin publicarse. Sin esto, nada de lo de abajo llega a los dueños.
2. **Chat abierto: traer solo los estados que cambiaron** (o los últimos 30) en lugar de 200 cada 5 s, y bajar el ritmo a 8–10 s cuando el chat está quieto.
3. **`profile_metrics`: conteo «esperan» en paralelo**, revisar el plan con los índices nuevos y, si sigue lento, pasar a una tabla de totales actualizada por el latido.
4. **Caché de 60 s para `campaign_metrics`**, con etiqueta por campaña.
5. **Latido de campañas: sacar el N+1 de landing**, índice parcial para landings y no correr pasos cuando no hay campañas activas.
6. **Pausar `barra-mando` con la pestaña oculta.**
7. **Oficina: las dos tandas de lecturas en una sola.**
8. **Caché de 60 s para `CartelCrisis`** y `revalidateTag` en `olvidarCifras()`.
9. **Lista del inbox: ponerse al día al volver a la pestaña.**
10. **CSS por ruta**: sacar del `layout.tsx` los estilos de Oficina, Cerebro y Jarvis para alivianar la primera carga en el celular.

## Herramientas usadas

Skill `audit-suite:audit-as-perf-eng`; Supabase (`execute_sql` de solo lectura, `get_advisors` de performance, `get_project`); Vercel (`get_runtime_logs`, `list_deployments`, `get_deployment`); `git`, `grep` y `next build` local.
