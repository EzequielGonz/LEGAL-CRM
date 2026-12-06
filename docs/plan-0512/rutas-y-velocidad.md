# Rutas y velocidad del panel · relevamiento y plan (05/12)

Escritorio Ingeniería · Revisor de código (rendimiento y arquitectura). Solo lectura: no se tocó código ni base. Este plan se aplica **después** de que se integre el plan del 27/11, para no pisar los paquetes en curso.

**Estado:** especificado. No implementado, no probado, no publicado, no habilitado.

**Cómo se midió:**
- Lectura del código, con archivo y línea.
- Una compilación aislada (`next build`) en una copia del repo, con variables de prueba: salió bien.
- Consultas de solo lectura (SELECT) a la base `enhgkeqiqcuwafsedaza`: `pg_stat_statements`, `pg_stat_user_tables`, índices y los avisos de Supabase.
- Todo en cifras agregadas. Ningún dato de personas.

---

## 1. En dos líneas

1. **Rutas:** conviven tres formas de dirección.
   - Jurídico vive en la raíz: `/campanas`, `/inbox`, `/agenda`…
   - Los otros tres perfiles están en `/panel/{perfil}/…`, cada uno con su copia de páginas: 33 archivos casi iguales.
   - Las pantallas comunes usan `?perfil=`.
   - Además, `/panel/juridico/campanas` da 404.
2. **Velocidad:** el JavaScript no es el problema (103 kB compartidos). Lo que hace lenta cada pantalla es:
   - las consultas en cadena (Hoy hace unas 8 esperas seguidas);
   - el sondeo de Perfiles cada 30 s (unas 36 consultas por pestaña);
   - el RPC `profile_metrics` (262 ms de media, 42.747 llamadas);
   - el CSS global (sin comprimir: 242 kB en el login y la landing pública, 298 kB en Hoy, hasta 355 kB en Cerebro), que bloquea el pintado hasta en esas pantallas.

---

## 2. Inventario de rutas

### 2.1 Tres esquemas que conviven

| Esquema | Ejemplo | Quién lo usa |
|---|---|---|
| Raíz (Jurídico) | `/campanas`, `/inbox/[id]`, `/agenda`, `/agentes`, `/bases`, `/seguimiento`, `/estadisticas`, `/configuracion` | Solo Jurídico (civil + penal) |
| `/panel/{perfil}/…` | `/panel/marketing/campanas`, `/panel/agencia_0km/chats/[id]` | coberturas_medicas, agencia_0km, marketing |
| Común con `?perfil=` | `/hoy?perfil=x`, `/contactos?perfil=x`, `/resultados`, `/salud`, `/redes/*`, `/meta/lineas`, `/wasender/*` | Los cuatro perfiles |

La fuente única que traduce entre esquemas es `src/lib/perfil-ruta.ts`:
- `RAIZ_A_PANEL`: `inbox` pasa a `chats`; el resto conserva el nombre.
- `SOLO_RAIZ = ["prospectos"]`.
- Funciones: `rutaDePerfil`, `perfilDeRuta`, `equivalenteEnPerfil`, `perfilDeReferente`.

El middleware (`src/middleware.ts`) redirige una ruta de la raíz a su equivalente del perfil solo si el *referer* dice de qué perfil se venía.

### 2.2 Páginas duplicadas (4 copias de cada una)

Cada sección existe una vez en la raíz, dentro de `(dashboard)`, y tres veces en `/panel/{agencia_0km, coberturas_medicas, marketing}`.

| Sección | Diferencia entre copias |
|---|---|
| agenda, bases, bases/[id], configuracion, casos-cerrados | Idénticas salvo el slug |
| agentes, campanas, campanas/[id] | 4 líneas (la etiqueta) |
| chats, chats/[id] y sus layouts | Idénticas por slug |
| seguimiento | Marketing difiere en 36 líneas |
| estadisticas | Marketing difiere en 137 líneas |

Otras diferencias:
- La raíz de Jurídico pasa `areas=["civil","penal"]`.
- `(dashboard)/configuracion` es una versión vieja de 144 líneas con `select("*")` en las líneas 31, 32, 38 y 39. Los paneles usan el componente `ConfiguracionPerfil`.
- La altura de la bandeja no coincide: Jurídico usa `h-[calc(100vh-4rem)]` y los paneles `h-[calc(100vh-17rem)]`.

### 2.3 Tres pantallas para lo mismo

| Qué | Formas que existen hoy |
|---|---|
| Ficha de una persona | `/prospectos/[id]` (Jurídico; redirige a `/ficha` si no es civil ni penal), `/ficha/[id]`, `/panel/marketing/lead/[id]` |
| Abrir un chat | `/inbox/[id]`, `/panel/{x}/chats/[id]`, `/conversacion/[id]` (este último solo enruta) |

### 2.4 Páginas que solo redirigen, huérfanas o muertas

| Ruta | Qué hace | Quién la enlaza | Propuesta |
|---|---|---|---|
| `/` | Manda a `/perfiles` | Nadie (es la portada) | Dejar |
| `/inicio` | Verifica la sesión y manda a `/perfiles` | El login (`src/lib/acceso/pin.ts:405-407`, `pin-login-form.tsx:45`) | Que el login apunte directo a `/perfiles` y dejar `/inicio` como redirección |
| `/telefono/*` | Inalcanzable: `next.config.mjs` la redirige a `/perfiles` | `perfil-selector.tsx` (líneas 61, 65, 312 y 339-341) | Archivar las páginas y el selector, con motivo. Hoy se compilan igual |
| `/comparacion-agentes` | Manda a `/panel/{p}/agentes` o `/agentes` | `menu-mas.tsx:37`, `(dashboard)/configuracion/page.tsx:135` | Cambiar los dos enlaces y dejar la redirección |
| `/revision` | Manda a `/incidencias?…` | Enlaces viejos | Dejar la redirección |
| `/recuperar` | Manda a `/descartados?perfil=X&grupo=caidos` | `src/lib/asistente/herramientas.ts:291` | Enlazar al destino y dejar la redirección |
| `/derivar` | Manda a `/perfiles` | Nadie | Dejar la redirección (no cuesta) |
| `/diseno-muestra` | Muestra de diseño | Nadie (huérfana) | Archivar con motivo |
| `/casos-cerrados` (las 4 copias) | `destinoDeCasosViejos` | Menú oculto | Una sola redirección |
| `/panel/marketing` y `/panel/agencia_0km` | Mandan a `/hoy?perfil=…` | Menú | Absorber en `[perfil]` |
| `/panel/juridico/*` | **404**: no hay subrutas | Cualquiera que arme la URL «lógica» | Resolver con el mapa final |

### 2.5 API (154 rutas)

| Hallazgo | Detalle | Propuesta |
|---|---|---|
| Duplicados entre castellano e inglés | `/api/contacts` y `/api/contactos`; `/api/agent/process`, `/api/agents/[area]` y `/api/agentes/*`; `/api/campaigns/*` y los equivalentes en castellano; `/api/webhooks/meta` y `/api/webhooks/whatsapp` | Unificar en castellano y dejar la versión vieja respondiendo un tiempo |
| Sin referencias internas | `/api/agent/process` (manual, está en SETUP); `/api/webhooks/meta` (Meta la llama de afuera); `/api/campaigns/import` (vieja, se guarda a propósito); `/api/agentes/corpus`; `/api/seo/*` (OAuth) | No tocar las externas. Marcar las demás como «en desuso» antes de archivarlas |
| Llamada por pg_cron | `/api/campaigns/tick`, cada minuto (migración 0639) | No cambiar el nombre: está en la base |

---

## 3. Mapa final propuesto (simple, una forma por pantalla)

**Regla:** todo lo que es de un perfil vive bajo `/panel/[perfil]/…`. Es un solo segmento dinámico, validado con `esSlugPerfil` (`src/lib/marca.ts`). Lo que cruza perfiles queda global.

| Pantalla | Ruta final |
|---|---|
| Inicio del perfil | `/panel/[perfil]` → muestra Hoy |
| Hoy | `/panel/[perfil]/hoy` |
| Chats | `/panel/[perfil]/chats` y `/panel/[perfil]/chats/[id]` |
| Contactos y ficha única | `/panel/[perfil]/contactos` y `/panel/[perfil]/contactos/[id]` |
| Campañas | `/panel/[perfil]/campanas` y `/panel/[perfil]/campanas/[id]` |
| Bases | `/panel/[perfil]/bases` y `/panel/[perfil]/bases/[id]` |
| Seguimiento, Agenda, Resultados, Salud | `/panel/[perfil]/{seguimiento, agenda, resultados, salud}` |
| Bot IA | `/panel/[perfil]/bot` (hoy `agentes`) |
| Redes, WhatsApp Meta, Wasender | `/panel/[perfil]/redes/…`, `/panel/[perfil]/whatsapp/…` |
| Ajustes | `/panel/[perfil]/ajustes` |
| Solo Marketing (captación, presupuestos, consultas directas, extraer) | `/panel/marketing/…`, con 404 si se pide desde otro perfil |
| Globales | `/perfiles`, `/cerebro`, `/oficina`, `/asistente`, `/bandeja`, `/login`, `/landing` |

**Variantes por rubro:**
- Jurídico con civil y penal sale de `AREAS_DE_PERFIL`.
- Las variantes de Marketing (estadísticas y seguimiento) se resuelven con un componente por perfil dentro de la misma página, no con otra carpeta.
- Así los rubros siguen separados: cada página filtra por el perfil de la URL y nada de un perfil se abre desde otro.

**Resultado esperado:**
- Se pasa de 33 archivos de página casi iguales a unas 11 páginas, una por sección.
- Desaparece el 404 de `/panel/juridico/*`.
- El menú se arma con una sola fórmula, sin el `base = j ? "" : …` de `src/lib/menu.ts`.

### 3.1 Redirecciones para que no se rompa ningún enlace

Se usan redirecciones 308 en el middleware, porque necesitan el perfil. Las fijas pueden ir en `next.config.mjs`. Se conservan para siempre.

| Vieja | Nueva |
|---|---|
| `/inbox` y `/inbox/:id` | `/panel/juridico/chats` y `/panel/juridico/chats/:id` |
| `/campanas`, `/bases`, `/seguimiento`, `/agenda`, `/estadisticas`, `/configuracion` (con `/:id` donde aplica) | `/panel/juridico/{misma sección}`; `/configuracion` va a `/panel/juridico/ajustes` |
| `/agentes` | `/panel/juridico/bot` |
| `/panel/{p}/agentes` | `/panel/{p}/bot` |
| `/panel/{p}/configuracion` | `/panel/{p}/ajustes` |
| `/hoy?perfil=p`, `/contactos?perfil=p`, `/resultados?perfil=p`, `/salud?perfil=p` (y el resto de las comunes) | `/panel/p/{pantalla}`. Sin `perfil`, se usa el perfil activo (`perfilActivo`) |
| `/prospectos/:id`, `/ficha/:id`, `/panel/marketing/lead/:id` | `/panel/{perfil del contacto}/contactos/:id` |
| `/conversacion/:id` | Sigue como enrutador, ahora hacia `/panel/{área}/chats/:id` |
| `/casos-cerrados` (las 4) | Lo que hoy devuelve `destinoDeCasosViejos` |
| `/telefono/*`, `/inicio`, `/derivar` | `/perfiles` (ya lo hacen) |
| `/revision`, `/recuperar`, `/comparacion-agentes` | Su destino actual, con los enlaces internos ya cambiados |

`perfil-ruta.ts` sigue siendo la fuente única, con pruebas unitarias que recorran cada fila de esta tabla.

---

## 4. Velocidad: qué hace lenta cada pantalla

### 4.1 Cifras de la compilación

**Lo compartido:**
- JS de primera carga compartido: 103 kB.
- Middleware: 37 kB.

**Rutas más pesadas en primera carga:**

| Ruta | Primera carga | JS propio |
|---|---|---|
| `/cerebro` | 176 kB | 19,1 kB |
| `/oficina` | 152 kB | 20,6 kB |
| `/contactos` | 143 kB | |
| `campanas/[id]` (las 4) | 141 kB | |
| `/asistente` | 141 kB | |
| `/configuracion`, `/redes/plantillas` | 139 kB | |
| `agenda` (las 4) | 136 kB | |
| `/hoy` y las comunes | unos 133 kB | |

**CSS por ruta, sin comprimir:**

| Ruta | CSS | JS total |
|---|---|---|
| `/hoy` | 298 kB | 429 kB |
| `/cerebro` | 355 kB | 566 kB |
| `/oficina` | 354 kB | 486 kB |
| `/contactos` | 320 kB | |
| `/login` | 242 kB | |
| `/landing` (pública) | 242 kB | |

**El resto:**
- Fuentes: 27 archivos woff2 que suman 548 kB.
- Los modelos `.glb` de `public/` pesan 250-385 kB cada uno y solo cargan en la Oficina, así que no molestan.

**Conclusión:** el JS está bien. Pesan el CSS global y las fuentes, que bloquean el pintado hasta en el login y la landing, y sobre todo las idas y vueltas a la base.

### 4.2 Base de datos (medido, solo SELECT)

Las tablas son chicas:
- contacts y opportunities: unas 16,5 mil filas cada una;
- campaign_contacts: 11,3 mil;
- messages: 10,1 mil;
- conversations: 7,5 mil.

El costo no está en el volumen, sino en cuántas veces se llama a cada consulta.

| Consulta | Llamadas | Media | Total | De dónde sale |
|---|---|---|---|---|
| RPC `profile_metrics` | 42.747 | 262 ms | 11.190 s | `src/lib/metrics.ts:7` (cache de 20 s) y `:42`; la llaman Perfiles, estadísticas, Jarvis y el asistente |
| RPC `campaign_metrics` | 36.415 | 161 ms | 5.862 s | `src/lib/campaign-metrics.ts:47`; lista y detalle de campañas |
| RPC `followup_candidates` | 71.353 | 54 ms | 3.874 s | Seguimiento automático |
| RPC `personas_que_escribieron` | 50.364 | 31 ms | | Tableros |
| campaign_contacts + `campaigns!inner(area)`, filtrada por `status IN` y `sent_at >=` | 212.368 | 20,4 ms | | `src/lib/en-vivo.ts:40-46`, `src/lib/asistente/semana.ts:34`, `src/lib/jarvis/servidor.ts:293` |
| contacts con `source='landing'`, rango de `created_at` y `phone` no nulo | 64.183 | 67 ms | | `src/lib/landing-seguimiento.ts:56-65`, desde tick cada minuto |

Otros RPC:

| RPC | Media |
|---|---|
| `embudo_etapa` | 89 ms |
| `conocimiento_estadisticas` | 116 ms |
| `base_quality` | 70 ms |

Avisos de Supabase, solo informativos:
- 11 claves foráneas sin índice, en tablas menores;
- 83 índices sin uso;
- 69 tablas sin clave primaria en los esquemas `respaldo_*`.

Lo que sí está bien cubierto por índices: opportunities, messages (incluido `messages_campaign_saliente_idx`), conversations y `campaign_contacts(campaign_id, …)`.

### 4.3 Pantalla por pantalla

| Pantalla | Qué la frena | Archivo y línea |
|---|---|---|
| **Hoy** | Unas 8 esperas seguidas. `CuerpoHoy` hace 2 tandas (líneas 69 y 86) y `TableroHoy` suma 5 más, en cadena | `src/app/hoy/page.tsx:69,86`; `src/components/inicio/tablero-hoy.tsx:123,149,167,183-184,369` |
| **Perfiles** | `EnVivoRubros` sondea cada 30 s `/api/perfiles/en-vivo`, que no tiene cache. Son 4 rubros × unas 9 consultas = unas 36 por pestaña abierta, 16 de ellas sobre campaign_contacts sin índice que las cubra. `loadPerfiles` hace 6 consultas por rubro | `src/components/perfiles/en-vivo-rubros.tsx:22`, `src/app/api/perfiles/en-vivo/route.ts`, `src/lib/en-vivo.ts:33-60`, `src/lib/perfiles-stats.ts:69-86` |
| **Lista de campañas** | `select("*")` y después, por cada campaña, `embudoEnMemoria` y `getCampaignMetrics` (N+1, a 161 ms cada uno) | `src/components/campanas/campanas-list-view.tsx:155,158,178-181` |
| **Detalle de campaña** | Unas 6 esperas: campaña, Wasender, tanda, estado de la línea en Meta (externo), conversaciones y bases | `src/components/campanas/campaign-detail-view.tsx:78,99,100,123,132,136` |
| **Contactos** | Primero los conteos y recién después la lista | `src/app/contactos/page.tsx:54,81` |
| **Estadísticas de Marketing** | Unos 16 conteos sueltos dentro de un `Promise.all` | `src/app/panel/marketing/estadisticas/page.tsx:41` |
| **Ficha de Marketing (lead)** | 3 tandas en cadena y `select("*")` sobre marketing_events | `src/app/panel/marketing/lead/[id]/page.tsx:41,43,49,64` |
| **Prospectos por base** | Varias tandas y el RPC `cifras_prospectos_por_base` | `src/app/prospectos-por-base/page.tsx:121,137,140,147` |
| **Ficha de Jurídico** | `select("*, studios(name), conversations(…), appointments(*), imported_bases(…)")` | `src/app/(dashboard)/prospectos/[id]/page.tsx` |
| **Configuración vieja** | `select("*")` en channels, studios y availability_rules | `src/app/(dashboard)/configuracion/page.tsx:31,32,38,39` |
| **Salud** | Consulta a Meta las líneas de los 4 rubros, en serie y sin memoria (ya estaba registrado como K054) | Auditoría del 27/11 |
| **Todas las privadas** | La sesión se valida en el middleware (`currentSessionVersion`, con cache de 30 s) y otra vez en layout y página con `requirePageSession` | `src/middleware.ts`, `src/app/panel/*/layout.tsx:9`, cada `page.tsx` |
| **Todas** | 15 CSS globales importados en `src/app/layout.tsx` (vivo.css solo pesa 52 kB) y 4 familias de fuentes. Cerebro y Oficina vuelven a declarar las fuentes | `src/app/layout.tsx`, `src/app/cerebro/page.tsx:2`, `src/app/oficina/page.tsx:3` |
| **Login** | Va a `/inicio`, que verifica la sesión y recién ahí manda a `/perfiles`: un salto de más | `src/lib/acceso/pin.ts:405-407`, `pin-login-form.tsx:45` |

Lo que ya está bien y no hace falta tocar:
- La bandeja de Jurídico (`(dashboard)/inbox/[id]`) hace una sola tanda.
- Cerebro hace un solo `Promise.all` de 9 (línea 55).
- `MarcoPerfil` espera en paralelo las marcas y el menú, que están en cache, y el resto lo transmite en `Suspense`.
- Jarvis ya no espera a Gemini (K051, arreglado en la rama).
- El sondeo de los clientes (hilo cada 5 s, lista, refresco cada 30 s) respeta `visibilityState`.
- De los 142 `select("*")`, la mayoría son conteos con `head` y no cuestan.

---

## 5. Arreglos propuestos e impacto estimado

El impacto es una estimación a partir de las mediciones de arriba. Se confirma midiendo después de cada paso.

| # | Arreglo | Impacto estimado | Esfuerzo | Riesgo |
|---|---|---|---|---|
| V1 | **Hoy en 2 tandas.** Juntar en un solo `Promise.all` las consultas de `CuerpoHoy` y de `TableroHoy` que no dependen entre sí, y mover el estado de las líneas de Meta (línea 149) a un `Suspense` propio | Hoy pasa de unas 8 esperas a 2 y Meta deja de frenar el resto: **−1 a −3 s** en la carga real (coincide con K053) | Medio | Bajo |
| V2 | **En vivo en un solo RPC** agrupado por rubro y estado, con `unstable_cache` de 30 s compartido entre pestañas, más un índice `campaign_contacts(sent_at) INCLUDE (status, campaign_id)` | De unas 36 consultas a 1 cada 30 s, y en total, de las 212 mil llamadas de 20 ms a una fracción: **≈ −90 %** de esa carga | Medio | Bajo |
| V3 | **`profile_metrics` con cache de 60-120 s** y una etiqueta que se invalida al captar o derivar (`revalidateTag`). Si no alcanza, una tabla resumen que refresca pg_cron | Es la consulta de mayor tiempo total (11.190 s): **−60 a −80 %** de las llamadas | Bajo | Bajo: la cifra puede tardar hasta 2 min en moverse si falta invalidar algún camino |
| V4 | **Lista de campañas:** un RPC `campaign_metrics_lote(ids[])` y las columnas justas en lugar de `select("*")` | De N+1 a 1. Con 10 campañas, de 10 llamadas de 161 ms (ya van en paralelo, `campanas-list-view.tsx:178-181`) a 1 consulta: baja la carga de la base; en pantalla, **a confirmar midiendo** (techo optimista −0,5 a −1 s si hoy se encolan) | Medio | Bajo |
| V5 | **Detalle de campaña y ficha de Marketing en paralelo**, con Meta en su propio `Suspense` | De 6 y 3 esperas a 2 y 1: **−300 a −800 ms** | Bajo | Bajo |
| V6 | **Contactos:** conteos y lista en el mismo `Promise.all` | **−100 a −300 ms** | Bajo | Nulo |
| V7 | **Estadísticas de Marketing:** un RPC con `GROUP BY` en vez de 16 conteos | De 16 idas a 1: **−200 a −500 ms** | Bajo | Bajo |
| V8 | **Índice parcial para la landing:** `contacts(source, created_at) WHERE phone IS NOT NULL` | 64 mil llamadas de 67 ms pasan a menos de 5 ms: la base respira cada minuto | Bajo (migración `07xx`, repetible) | Bajo |
| V9 | **Sesión validada una sola vez por pedido:** el middleware deja el resultado en un encabezado interno y `requirePageSession` lo reutiliza; si no, `cache()` de React por pedido | Una ida a la base menos por pantalla: **−30 a −80 ms** | Medio | Medio: es seguridad, va con pruebas de ingreso |
| V10 | **CSS:** de los 15 globales queda solo la base (globals + controles + marca); el resto se importa en `MarcoPerfil` o por sección, y `vivo.css` va solo donde se usa | El login y la landing pasan de 242 kB a menos de 60 kB; Hoy, de 298 kB a unos 150 kB. **Mejor primer pintado**, sobre todo en el celular | Alto (hay que revisar a ojo cada pantalla) | Medio: algún estilo puede perderse; va con capturas antes y después |
| V11 | **Fuentes:** quedan 2 familias con los pesos que se usan y se dejan de declarar otra vez en Cerebro y Oficina | De 27 woff2 (548 kB) a unos 8: **−300 kB** potenciales | Bajo | Bajo: chequear que no cambie el aspecto |
| V12 | **Login directo a `/perfiles`** | Un salto menos al entrar: **−100 a −200 ms** | Mínimo | Nulo |
| V13 | **Salud:** estados de Meta en paralelo y con memoria corta (K054) | **−1 a −4 s** en Salud | Bajo | Bajo |
| V14 | **Configuración y ficha de Jurídico con columnas justas**, sin `select("*")` | Pequeño en tiempo; ordena el código | Bajo | Nulo |

---

## 6. Plan en orden (DESPUÉS de integrar el plan del 27/11)

Los paquetes en curso tocan Hoy, menús, pestañas del Bot IA, chats, ficha, Jarvis y Cerebro (`cerebro/AHORA.md`; rama de auditoría `claude/great-meitner-w1idrk`, PR 86 en borrador). Por eso se empieza por lo que no los cruza.

| Paso | Qué | Toca archivos de un paquete en curso | Cuándo |
|---|---|---|---|
| 0 | Medición de base: tiempos de Hoy, Perfiles, Campañas y Contactos en la Preview, para comparar después | No | Apenas se integre el plan |
| 1 | **V8** (índice de la landing) y el índice de **V2**, en una migración `07xx` repetible y sin borrados. Es la base de producción: va con OK del dueño | No | Primero |
| 2 | **V3** (cache de `profile_metrics` con etiqueta) y **V2** (un RPC para en vivo con cache) | No (`src/lib/metrics.ts`, `src/lib/en-vivo.ts`) | Con el paso 1 |
| 3 | **V4, V5, V6, V7, V13, V14**: pantallas que no están en los paquetes (campañas, contactos, estadísticas de Marketing, Salud, configuración vieja) | No | Después |
| 4 | **V12** (login directo) y cambio de los enlaces que pasan por redirecciones (`menu-mas.tsx:37`, `configuracion:135`, `herramientas.ts:291`) | Roza el menú: va **después** del paquete de menús | Cuando cierre ese paquete |
| 5 | **V1** (Hoy en 2 tandas) | Sí, Hoy está en un paquete | Cuando cierre el paquete de Hoy, sobre su versión final |
| 6 | **V9** (sesión una sola vez) | Toca el ingreso: va solo, con pruebas | Separado |
| 7 | **Mapa de rutas** (sección 3): `[perfil]` único, redirecciones 308 y pruebas de `perfil-ruta.ts`. Las copias viejas no se borran: se archivan con motivo | Sí: chats, ficha y menú | Al final, cuando ningún paquete esté abierto |
| 8 | **V10 y V11** (CSS y fuentes), con capturas antes y después de cada pantalla, en celular y en PC | Sí: estilos de todo | Último, en una Preview, con «este sí» del dueño |
| 9 | Medición final, comparada con el paso 0, e informe con versión | | Cierre |

Cada paso en su rama, con estas pruebas:
- `npm run typecheck`
- `npm run lint`
- `npm run build`
- las pruebas unitarias

Recordatorios:
- La Preview comparte base y líneas con producción: probar ahí tiene efectos reales.
- Antes de subir a main se guarda el respaldo `respaldo/main-…`.

---

## 7. Qué no se pudo ver

- **Tiempos reales en el navegador.** No se abrió la Preview, para no generar tráfico sobre la base de producción. Las estimaciones salen del código, de la compilación y de `pg_stat_statements`.
- **Logs de Vercel.** No se miraron el tiempo de arranque en frío ni la duración por ruta.
- **Planes de ejecución (`EXPLAIN`).** No se corrieron sobre los RPC. Los índices que se proponen hay que confirmarlos con `EXPLAIN` antes de crearlos.

## 8. Órdenes cumplidas

| Orden | Cumplida |
|---|---|
| Solo lectura en código y base | Sí |
| Ningún dato personal | Sí: solo cifras agregadas |
| Rubros separados y sin los nombres de marca prohibidos (ORDENES 10) | Sí |
| Nada se borra: se propone archivar con motivo | Sí |
| Producción y base, solo con OK | Sí: el plan lo pide en el paso 1 |
| Nada pago | Sí |
