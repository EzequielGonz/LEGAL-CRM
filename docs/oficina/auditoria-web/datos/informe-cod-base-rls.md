# Auditoría de código · Base de datos y Supabase (27/11)

Rama `integracion/rediseno-2211`, solo lectura. Leí las 92 migraciones de `supabase/migrations` y el uso del cliente de Supabase en `src/lib`, `src/app` y `src/components` (sin `redes`). No consulté la base ni producción: lo que depende del estado real de la base está marcado «sin confirmar en la base».

Lo que está bien (comprobado en el código): las 101 tablas tienen RLS (explícita o por los barridos de 0199, 0207, 0300, 0310 y 0311), no queda ninguna política abierta después de 0199, la clave pública no tiene permisos de tabla, todas las funciones posteriores a 0207 quitan el permiso de ejecución a mano, las 5 funciones con privilegios elevados fijan `search_path`, la clave de servicio no llega al navegador, el código no tiene ningún `.delete()`, las búsquedas con `or(...)` pasan por `textoBusquedaSeguro`, y las consultas de `src/lib` filtran por `rubro_id` o por área.

## Hallazgos

### 1. ALTO · Cuatro usos automáticos de Gemini no chequean el tope ni registran el gasto
- Dónde:
  - `src/lib/seguimiento/criterio-servidor.ts:92` (lo llama `src/lib/seguimiento/motor.ts:610` y `:828` en cada tarea de seguimiento, con el historial completo del chat).
  - `src/lib/audios/transcribir.ts:38` (cada audio entrante, desde `src/lib/inbound.ts`).
  - `src/lib/marketing/analysis.ts:409` (con búsqueda de Google, que se cobra aparte) y `:489` (análisis de cada lead, en cola desde `src/lib/marketing/followups.ts:42`).
  - `src/lib/limpieza/servidor.ts:209` (relectura de chats).
- Qué pasa: ninguno llama a `chequearTopeGemini` ni escribe en `agent_turn_logs`, que es lo único que suma `gasto_gemini_resumen` (0638).
- Caso: el mes llega a USD 30, el bot de conversación se frena, pero el seguimiento, los audios y el análisis de Marketing siguen llamando a Gemini. Salud muestra un gasto menor al real.
- Además: `src/lib/asistente/motor.ts:521` y `src/lib/experimento/acciones.ts:380` registran el gasto pero no chequean el tope.
- Arreglo: un único envoltorio para llamar a Gemini que chequee el tope y registre tokens con su `uso`; usarlo en los cuatro. Ampliar el CHECK de `uso` con una migración.

### 2. MEDIO · Si faltan las migraciones 0638 o 0652, el tope queda apagado sin aviso (sin confirmar en la base)
- Dónde: `src/lib/presupuesto/servidor.ts:86-89` devuelve «libre» ante cualquier error de lectura; `src/lib/experimento/servicio.ts:191` no mira el `error` del insert; `src/lib/oficina/servidor.ts:66-92` solo escribe en el registro del servidor.
- Caso: sin la función `gasto_gemini_resumen` el tope nunca frena. Sin 0652, cada gasto de la Oficina (uso `oficina`, columna `bandeja_id`) falla al insertarse y no cuenta. Las dos migraciones dicen «la aplica el dueño», y el relevamiento del 21/11 vio como última aplicada la 0634.
- Arreglo: comprobar en la base que 0636 a 0652 están aplicadas; que Salud muestre «tope sin medir» cuando la lectura falla; frenar (no dejar libre) los usos que no son conversación con una persona.

### 3. MEDIO · Límites mayores a 1000 filas que la API corta en silencio
El propio código dice que el tope de la API es de 1000 filas (`src/lib/campaign-recipients.ts:250`, `src/lib/estadisticas-personas.ts:152`). Sin confirmar si el proyecto lo tiene subido.
- `src/lib/contactos/servidor.ts:109`: la exportación pide 2001 filas para detectar el corte (`TOPE_EXPORTACION = 2000`, `src/lib/contactos/consulta.ts:15`). Con más de 1000 contactos el CSV sale con 1000 y `truncado` queda en falso: no avisa.
- `src/lib/resultados.ts:150`, `:263` y `:291` (`TOPE_ORIGENES = 3000`, `:120`): el desglose por origen y la lista de «Respondieron» se calculan sobre 1000 filas, y `origenesParciales` nunca se enciende. Con más de 1000 mensajes entrantes en el período, el total de «Respondieron» queda corto.
- `src/lib/asistente/operaciones.ts:145` (`limit(5000)`): el asistente cuenta destinatarios por estado sobre 1000 filas por campaña. `:137` analiza 1000 filas diciendo hasta 2000.
- Mismo patrón, menor efecto: `src/components/campanas/campaign-detail-view.tsx:118`, `src/lib/seguimiento/panel.ts:255`, `src/lib/estadisticas-personas.ts:40`, `src/lib/limpieza/servidor.ts:356`, `src/lib/agentes/reabrir-ahora-no.ts:33`, `src/lib/agentes/informe-mejoras.ts:88`, `src/lib/experimento/servicio.ts:134` y `:352`.
- Arreglo: paginar con `.range()` de a 1000 (como ya hace `campaign-recipients.ts`) o contar en la base (`campaign_metrics`, `count: "exact"`).

### 4. MEDIO · Los avisos al teléfono quedan atados a un solo rubro
- Dónde: `src/lib/push.ts:52` y `:105`, `src/app/api/push/suscripcion/route.ts:37`, `src/components/telefono/push-controls.tsx:128`, migración 0637.
- Qué pasa: el dispositivo se guarda una vez por `endpoint` con el `rubro_id` del perfil desde el que se activó, y después solo recibe avisos de ese rubro.
- Caso: el dueño activa los avisos estando en Jurídico; deja de recibir los captados y pedidos de atención de Coberturas, Autos y Marketing en ese teléfono. Si después los activa desde Autos, pierde los de Jurídico. Activarlos desde el nivel general no limpia el rubro.
- Arreglo: guardar una lista de rubros por dispositivo (o una fila por dispositivo y rubro) y mostrar en la pantalla de avisos de qué perfiles recibe.

### 5. MEDIO · La vista «Detenidos» de Chats lee las detenciones de todos los rubros y se rompe al crecer
- Dónde: `src/app/api/inbox/route.ts:81-83`.
- Qué pasa: trae `contact_detentions` vigentes sin filtrar por `rubro_id`, con `limit(2000)` (la API devuelve 1000), y mete todos los ids en un `.in("contact_id", ids)` que viaja en la dirección del pedido.
- Caso: con unos cientos de detenciones vigentes (sumando los 4 rubros) la dirección supera el largo que acepta la API y la vista devuelve error; con más de 1000, faltan chats. El umbral exacto no lo medí.
- Arreglo: filtrar por `rubro_id` y resolverlo con un join (`contact_detentions!inner`) o una función en la base.

### 6. MEDIO · «Nada se borra» no está garantizado en las tablas con datos de prospectos
- Dónde: los disparadores `prevent_hard_delete` cubren unas 40 tablas secundarias, pero no `messages`, `conversations`, `contacts`, `opportunities`, `appointments`, `campaign_contacts`, `incidences` ni `system_settings`. `supabase/migrations/0001_init.sql:128`, `:144`, `:159`, `:195` y `:232` tienen `on delete cascade`.
- Caso: un `delete` sobre `conversations` desde el editor SQL o desde un agente con el conector de Supabase borra en cascada todos los mensajes de ese chat, sin error. El código del panel no borra nada; el riesgo es por fuera del panel.
- Arreglo: migración que agregue `prevent_hard_delete` a esas tablas (repetible, como en 0300).

### 7. MEDIO · La base de pruebas de integración no se puede crear desde la migración 0500 (no lo ejecuté)
- Dónde: `supabase/migrations/0500_asistente_y_redes.sql:27` y `0506_adjuntos_salientes.sql:3` hacen `insert into storage.buckets` sin la guarda `to_regclass('storage.buckets')` que sí tienen 0117 y 0311. `tests/integracion/preparar_base.sh` corre todo con `ON_ERROR_STOP=1` y `tests/integracion/sql/00_supabase_minimo.sql` no crea el esquema `storage`.
- Caso: `bash tests/integracion/correr.sh` se corta en 0500; las pruebas de envío seguro, pausa general e intervención humana no llegan a correr.
- Arreglo: envolver esos dos `insert` en la misma guarda.

### 8. BAJO · Volver a correr la 0640 cambia datos y reactiva lo apagado
- Dónde: `supabase/migrations/0640_recontacto_plantilla_meta.sql`, pasos 3c y 4.
- Caso: el paso 4 vuelve a crear la asignación `recontacto` activa si el dueño la desactivó (así dice la propia reversión). El paso 3c vuelve a marcar como `plantilla_recontacto` los contactos 2 comunes de Jurídico de los últimos 30 días: cuentan para el tope diario y bloquean 30 días a esas personas.
- Arreglo: que los pasos 3c y 4 corran solo si la clave `recontacto_plantilla_meta` todavía no existe.

### 9. BAJO · El permiso por defecto de ejecución de funciones no quedó quitado
- Dónde: `0202_etapa1_funciones_sin_acceso_publico.sql` y `0207_etapa2_cierre_seguridad.sql` usan `alter default privileges in schema public revoke execute on functions from public`. En PostgreSQL un permiso por defecto global no se puede quitar por esquema.
- Caso: una función nueva que olvide su `revoke` queda ejecutable con la clave pública; si es `security definer`, lee datos. Hoy todas lo hacen a mano (las revisé una por una).
- Arreglo: `alter default privileges for role postgres revoke execute on functions from public;` (sin `in schema`).

### 10. BAJO · El esquema base no está en `supabase/migrations`
- Las tablas `rubros`, `notification_phones` y `scraped_places`, las columnas `campaigns.batch_*`, `campaign_contacts.message_id`, `priority` y `queued_at`, `contacts.rubro_id` y el depósito `bases-originales` no los crea ninguna migración del repo. La estructura previa está solo en `tests/integracion/sql/01_estructura_previa_etapa1.sql`. `docs/SETUP.md:33-35` todavía dice que 0001 es «el esquema completo».
- Los depósitos `bases-originales` y `presupuestos` no tienen límite de tamaño ni de tipo (relevamiento del 21/11).
- Arreglo: una migración base que refleje la estructura real y los depósitos con sus límites.

## Auditoría de RLS

| Tablas | RLS | Políticas | Permisos clave pública | Gravedad |
|---|---|---|---|---|
| 0001 a 0005 (contactos, mensajes, campañas, bases, marketing) | sí (0002, 0003, 0005) | ninguna tras 0199 | quitados en 0199 | sin hallazgo |
| Etapa 1 y 2 (0100 a 0207) | sí (explícita o barrido 0199 y 0207) | ninguna | quitados | sin hallazgo |
| Etapa 3 (0300, 0310, 0311: 23 tablas) | sí (bucle con `format`) | ninguna | quitados en el bucle | sin hallazgo |
| 0400 a 0652 | sí (explícita en cada tabla) | ninguna | quitados | sin hallazgo |
| `rubros`, `notification_phones`, `scraped_places` | no lo define el repo | — | — | bajo (hallazgo 10); el 21/11 se vio RLS en las 101 tablas |

## Qué revisé y qué no
- Revisé: las 92 migraciones (RLS, permisos, funciones, índices, restricciones, repetibilidad), `src/lib/supabase/*`, todas las consultas a tablas grandes con tres barridos automáticos (sin límite, sin filtro de rubro, dentro de bucles) y lectura manual de las que saltaron.
- No revisé: el estado real de la base (migraciones aplicadas, tope de filas de la API, cantidad de detenciones), las rutas `/api` una por una (otra capa), `src/app/redes` y `docs/redes`, ni corrí typecheck o pruebas (no cambié código). El hallazgo 7 no lo ejecuté: no levanté Docker.

## Herramientas
- Bash, Grep y Read sobre el repo; tres guiones propios de barrido (en esta carpeta: `scan.py`, `scan2.py`, `n1.py`, `cols.py`).
- `cerebro/biblioteca/analisis-2026-11-21/G-supabase-vercel.md` como línea de base del estado de la base al 21/11, para no repetirlo.
- No usé el conector de Supabase: el pedido decía no tocar la base.
