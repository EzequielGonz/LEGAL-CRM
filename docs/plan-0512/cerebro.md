# Cerebro que funciona · entrega del 06/12

Rama `p5/cerebro`. Pedido del dueño del 05/12: «La animación del Cerebro no se toca: lo que falta es que funcione».

Estado: **especificado, implementado y probado en la copia aislada**, con las correcciones de la revisión de Ingeniería del 06/12 (sección propia más abajo). **No está publicado ni habilitado**. Para habilitarlo hace falta aplicar las migraciones 0690 y 0691 en la base y desplegar la rama.

Entrar al Cerebro: menú de arriba → **Cerebro** (`/cerebro`). Arriba está la barra **Preguntale · Enseñale · Ordenale**. Abajo está el anillo de pantallas: se gira con las flechas y se abre con Enter, o se toca en el celular. El anillo y su animación quedaron iguales; cambia lo que hay dentro de cada pantalla.

## Qué incluye, pantalla por pantalla

| Dónde | Antes | Ahora |
|---|---|---|
| Barra · **Preguntale** | Devolvía hasta 5 recortes de los `.md`, sin IA, y cada uno decía «Fuente · archivo». | Responde con IA (Gemini, dentro del tope de USD 30) **solo** con la memoria: los `.md` de `cerebro/`, lo que se le enseñó y los informes semanales. Cada frase lleva su cita **[1]**, **[2]** y abajo aparece «De dónde sale», con un chip por fuente: `cerebro/archivo.md`, «Lo enseñaste vos el 05/12» o «Informe semanal del 01/12». Los archivos se abren en el visor del panel. Si no hay clave, se llegó al tope o se acabó el crédito, avisa y muestra los recortes con su fuente. |
| Barra · **Enseñale** | Guardaba en la base, pero no había forma de comprobar que el Cerebro lo usaba. | Guarda igual, con confirmación. Lo enseñado pesa más que el resto de la memoria al responder. Después de guardar aparece **«Preguntale sobre esto»**, que hace la pregunta en el momento y muestra la respuesta con «Lo enseñaste vos el …». |
| Barra · **Ordenale** | Se elegía un solo perfil y quedaba «Listo, en la mesa de entrada», sin estado. | Al confirmar se elige **para qué rubro**: uno, los 4 juntos, los 4 por separado o todo el panel, con una frase que explica qué va a pasar. Crea la tarea en la Oficina y muestra su **estado real**: mesa de entrada, trabajando, trabada o esperando tu OK, y en qué escritorio está. Se actualiza solo cada 15 s y **sigue a la vista** después de «Arrancar ahora», del arranque y de «Todavía no» (que vuelve a la orden), hasta que llega otra orden o tocás **Dejar de seguir**. |
| Pantalla **Pendientes** | Era texto fijo del 21/11. «Ya lo hice» solo dejaba una propuesta y se recordaba en el navegador. Con «Todos», mandaba a Marketing. | Sale de la base. Tiene 4 columnas: **Ustedes**, **Preguntas abiertas**, **Claude y la Oficina** (las tareas abiertas de verdad) y **Más adelante**. Cada pendiente tiene **Hecho** (o **Responder** si es pregunta), **Delegar** y **Archivar**, todos con confirmación, y **Deshacer**. Al responder, la respuesta queda como regla en lo aprendido; si después tocás **Deshacer**, esa regla se archiva (no se borra) y el Cerebro deja de usarla. Al delegar se crea la tarea en la Oficina con el rubro del pendiente; si es de todos, se elige. Con «los 4 por separado» avisa cuántas tareas quedaron. Hay **+ Sumar uno** por columna y filtro por rubro. |
| Pantalla **Recomienda** | Eran 3 tarjetas armadas con las alertas fijas del 21/11 y una tabla de propuestas del 21/11. Con «Todos», mandaba a Jurídico. | Hasta 3 recomendaciones **en vivo**, salidas de las alertas de ahora. Cada una tiene **Ir a arreglarlo**, **Hacerlo con Jarvis** y **Mandar a la Oficina**, siempre con el rubro de la alerta o todo el panel, nunca otro. La tabla vieja se cambió por «De dónde salen». |
| Pantalla **Salud** | Mostraba una lista de frases sin botones y abajo las alertas fijas del 21/11, que terminaban en «No toqué ninguna». | Junta los controles del panel, **las líneas de Wasender** y, como novedad, **los seguimientos que no salieron por rubro**: fallidos, en conflicto, inciertos y atrasados más de 2 horas. Cada problema trae sus botones: **ir a la pantalla donde se arregla**; para una línea, **Revisar la conexión ahora**, que consulta Wasender en el momento; para los seguimientos fallidos, **Reintentar los que fallaron (N)**, hasta 25 por vez y por rubro; y **Que lo vea la Oficina**, con su rubro. Abajo, **Alertas para ustedes en vivo**: salud, gasto de Gemini desde el 80 %, tareas de la Oficina trabadas más de 48 h, rubros activos que no enviaron en la semana y pendientes urgentes. |
| Pantalla **Mapa** | Mostraba cifras, piezas centrales y un filtro de «barrios» que no llevaba a ningún lado. | Suma **Buscar en el mapa**: escribís «seguimiento», «Wasender» u «órdenes vigentes» y aparecen pantallas, memoria, archivos y piezas de código. Las pantallas **se abren en el panel**, la memoria se abre en el visor (`/cerebro/archivo`, en la línea justa) y el código se abre en el repositorio. Las cifras y los barrios siguen igual, debajo. |
| Pantalla **Lo aprendido** | No aprendía solo. | Suma **«Lo que aprendí solo, cada semana»**: un informe del panel cada lunes (velocidad de los bots, errores, gasto y captados por rubro, **solo cifras**) que se agrega a la memoria sin pisar ninguno anterior, y que «Preguntale» usa. Botón **Armar el informe ahora**, con confirmación. El título dice el período medido en dd/mm («del 30/11 al 07/12»). |
| Pantalla **Laboratorio** | El número estaba fijo en 4. | Cuenta los rubros activos. |
| Cabecera | «memoria al 21/11/2026». | «memoria en vivo · 14:05», la hora de la lectura. |
| Anillo (textos encimados) | El número del centro se leía mezclado con los títulos en mayúscula del dorso de las pantallas de atrás. La pista de abajo tenía dos reglas que se pisaban. | El número y su rótulo tienen un fondo oscuro propio. El dorso de cada pantalla se apaga según lo lejos que está, así que las de atrás casi no se ven. La pista quedó en una sola regla y con mejor contraste. La animación no cambió. |

Herramientas usadas: lectura del cerebro y de la memoria del repo, los dos mapas de Graphify (para generar el índice) y las pruebas del proyecto. No se usó nada pago.

## Piezas nuevas

| Pieza | Qué hace |
|---|---|
| `src/lib/cerebro/memoria.ts` | Elige y numera los fragmentos, sin tildes. Lo enseñado pesa ×1,6 y lo reciente desempata. Arma el pedido a la IA y lee la respuesta descartando citas inventadas. Funciones puras. |
| `src/lib/cerebro/pendientes.ts` | Valida las acciones, calcula el cambio que se guarda, convierte una respuesta en regla, arma el pedido de delegación y filtra por rubro. Funciones puras. |
| `src/lib/cerebro/vivo.ts` | Alertas y recomendaciones en vivo, cada una con su rubro. Funciones puras. |
| `src/lib/cerebro/salud-cerebro.ts` | Controles de seguimientos por rubro, botones de arreglo por control y tapado de números largos antes de mandar texto a la Oficina. Funciones puras. |
| `src/lib/cerebro/mapa.ts` | Índice liviano del mapa, dirección de cada pantalla y búsqueda. Funciones puras. |
| `src/lib/cerebro/informe.ts` | Informe semanal (percentiles, turnos por rubro, conclusiones con reglas fijas, semana y título del período). Funciones puras. |
| `src/lib/cerebro/orden-seguida.ts` | Qué orden sigue mostrando Ordenale con su estado real en cada paso de la barra. Función pura. |
| `crearTareasOficina` en `src/lib/oficina/servidor.ts` | La única forma de dejar tareas en la Oficina: la usan `POST /api/oficina` y Delegar del Cerebro (antes había dos copias). |
| `src/lib/cerebro/vivo-servidor.ts` y `informe-servidor.ts` | Lecturas y escrituras con la clave de servicio. |
| `cerebro/mapa-indice/indice.json` | 858 KB contra 8,4 MB de los dos `graph.json`. Tiene 8.057 entradas: 83 pantallas, 1.885 títulos de memoria, 845 archivos y 5.244 piezas. Se regenera con `npm run mapa:indice`. Una prueba falla si quedó viejo respecto de los `graph.json`. |
| Rutas | `POST /api/cerebro/preguntar` (con IA), `GET/POST/PATCH /api/cerebro/pendientes`, `POST /api/cerebro/arreglar`, `GET /api/cerebro/tareas?ids=`, `GET /api/cerebro/mapa?q=` y `POST /api/cerebro/informe-semanal`. Todas llaman a `requireSession`. La del informe acepta en cambio el `CRON_SECRET`, comparado de forma segura, y por eso está en la lista pública del middleware. |
| Página | `/cerebro/archivo?ruta=…`: visor de la memoria. Pide sesión, solo lee `.md` dentro de `cerebro/` y rechaza `..`, rutas absolutas y otras extensiones. |

## Rubros separados

- Las alertas, recomendaciones y arreglos llevan el rubro del problema. «Mandar a la Oficina» usa ese alcance, o «todo el panel» si el problema es del sistema.
- Se sacaron los dos mapeos que mezclaban rubros: «Todos» pasaba a Marketing en el tablero y a Jurídico en las recomendaciones.
- Un pendiente de un rubro **solo** se delega a ese rubro, y el servidor lo comprueba (400 si no).
- «Reintentar los que fallaron» actúa sobre `followup_tasks` de ese `rubro_id`, nada más.
- Preguntale acepta `perfil`: con un rubro elegido no entra lo enseñado para otro rubro.

## Qué se probó y qué no

| Comprobación | Resultado |
|---|---|
| `npm run typecheck` | Sin errores |
| `npx tsc -p tests/tsconfig.json --noEmit` | Sin errores |
| `npm run lint` | Sin advertencias ni errores |
| Pruebas unitarias (`tests/unitarias/*.test.ts`) | **1159 de 1159 pasan** (después de la revisión). Son 45 nuevas en 7 archivos: `cerebro-memoria-ia`, `cerebro-pendientes-vivos`, `cerebro-vivo`, `cerebro-mapa-informe`, `cerebro-orden-seguida`, `cerebro-mapa-indice-al-dia` y `cerebro-revision-0612`. |
| Generación del índice del mapa con los `graph.json` reales | 8.057 entradas |

**No se probó:**

- La IA real de Preguntale: no hay clave en la copia.
- Las migraciones contra una base: se pidió no aplicarlas.
- Las rutas contra Supabase.
- El reintento real de seguimientos.
- La consulta en vivo a Wasender.
- El cron.
- El manejo del foco con teclado y lector de pantalla: se controló en el código, no en un navegador.
- La reserva de Delegar con dos pestañas a la vez: está razonada y controlada en el código, no probada contra la base.
- Cómo se ve en el navegador: no se levantó el panel porque necesita la base y las claves, y no se corrió `npm run build`, como se pidió.
- El arreglo de los textos encimados es de CSS y se razonó sobre la geometría (núcleo, dorsos con `--cerca`). Hay que mirarlo en la Preview.

## Migraciones

| Número | Qué hace |
|---|---|
| `0690_cerebro_vivo.sql` | Crea `cerebro_pendientes` (con `conocimiento_id`, la regla que dejó la respuesta, y `delegado_grupo_id`, el grupo si se delegó «por separado»; si la tabla ya existía sin esas columnas, las suma con `add column if not exists`), `cerebro_informes` (uno por semana y versión, nunca se pisa) y `cerebro_preguntas`. Las tres tienen RLS, no dan permisos a `anon` ni a `authenticated` y llevan un disparador que **impide DELETE**. Suma `'cerebro'` al `uso` de `agent_turn_logs` con la técnica de la 0652, que conserva todos los valores. Carga una sola vez los pendientes y preguntas del 21/11 con origen «memoria 21/11» (`on conflict do nothing`). No cargué la columna «Claude» del 21/11, que ahora se lee de la Oficina, ni lo que ya estaba resuelto: la pregunta de Penal unificado con Civil y «Responder las preguntas de esta página». |
| `0691_cerebro_informe_cron.sql` | Programa el job `cerebro-informe-semanal`: lunes a las 12:07 UTC, que son las 9:07 en Argentina. Usa pg_net y el secreto `crm_cron_secret` de Vault, igual que el latido. Si falta pg_cron, pg_net, Vault, el secreto o la 0690, no hace nada y avisa. |

**Aplicar**, en este orden, desde el editor SQL de Supabase o con la herramienta de migraciones:

1. 0690.
2. 0691.

Las dos son repetibles. En Vercel no hace falta ninguna variable nueva: usa `GEMINI_API_KEY` y `CRON_SECRET`, que ya existen. Si falta aplicar la 0690, el panel no se rompe: Pendientes dice «falta activar», los informes no aparecen y Preguntale sigue andando con los `.md` y lo aprendido.

**Revertir sin perder datos:**

- Cron: `select cron.unschedule('cerebro-informe-semanal');`.
- Tablas: copiarlas a un respaldo (`create table respaldo_cerebro_pendientes as select * from public.cerebro_pendientes;`, y lo mismo para las otras dos) y volver al código anterior. Las tablas pueden quedar, porque nadie las lee.
- El valor `'cerebro'` del uso se deja: no estorba. Si se quiere sacar, recrear el CHECK sin ese valor solo si no hay filas con `uso = 'cerebro'`.
- Nada se borra.

## Riesgos

- **Gasto de IA.** Cada pregunta es una llamada a Gemini, dentro del tope único de USD 30 y registrada como uso `cerebro`; hasta aplicar la 0690 se registra como `analisis`. Si el tope corta, responde sin IA. No hay límite por minuto propio de Preguntale.
- **Reintentar seguimientos envía mensajes reales.** Lo hace el motor, con todos sus controles, y solo los fallidos con teléfono, hasta 25 por vez. Siempre pide confirmación y no toca los inciertos. La Preview comparte la base con producción: probar ese botón en la Preview tiene efectos reales.
- **Enlaces al código.** Llevan al repositorio de GitHub. Si el repositorio pasa a privado (está pedido), solo los ve quien tenga acceso. Las pantallas y la memoria se abren en el panel y no dependen de eso.
- **El índice del mapa no se regenera solo en el build.** Se regenera con `npm run mapa:indice` después de rehacer los mapas de Graphify, y la prueba `cerebro-mapa-indice-al-dia` falla si quedó viejo, así que no se integra desactualizado. No va en `prebuild` porque el generador necesita `tsx`, que no está en las dependencias: bajarlo en cada build de Vercel agrega una descarga que puede fallar. Si falta el archivo, el buscador lo dice.
- **Conteo de seguimientos.** Ahora cuenta con `count: "exact"` (20 conteos chicos en paralelo, sin traer filas), así que no lo corta el `max_rows` de Supabase. «Quedan» también es un conteo exacto.
- **Ordenale y Delegar** usan la misma función que la Oficina (`crearTareasOficina`). `POST /api/oficina` cambió por dentro (misma respuesta, mismos códigos); si otra rama toca esa ruta, el conflicto es chico.
- **Delegar en dos pasos.** Si la Oficina guarda la tarea pero falla el último paso (anotar su id en el pendiente), el pendiente queda «delegado» sin el id de la tarea. La tarea existe igual en la Oficina; solo falta el vínculo.
- **Archivos compartidos con otras ramas.** Hay cambios chicos en `src/middleware.ts` (una línea pública más), `next.config.mjs` (el índice y el visor en el tracing) y `src/lib/asistente/catalogo.ts` (motivo de las rutas nuevas). Pueden dar conflictos al juntar ramas, pero son fáciles de resolver.

## Correcciones de la revisión de Ingeniería (06/12)

| Hallazgo | Qué se hizo |
|---|---|
| Ordenale dejaba de mostrar el estado real al tocar «Arrancar ahora», y con «Todavía no» se perdía. | La orden seguida es un estado aparte de los pasos de la barra (`orden-seguida.ts`). El bloque **Estado real de «…»** queda debajo de la barra en todos los pasos, con **Ver en la Oficina** y **Dejar de seguir**. «Todavía no» vuelve a la orden recién mandada. Prueba: el estado sigue después de pedir el arranque y de arrancar. |
| «Deshacer» después de Responder dejaba la regla activa, y al responder de nuevo quedaban dos. | El pendiente guarda `conocimiento_id`. Al reabrir, esa fila de `cerebro_conocimiento` se archiva con `archivada_at` (no se borra) y el vínculo se suelta. El aviso lo dice: «la regla que había dejado la respuesta quedó archivada». |
| Delegar creaba la tarea antes de marcar el pendiente: con dos pestañas o un doble envío quedaban tareas huérfanas. Con «por separado» solo se guardaba el primer id. | Primero se **reserva** el pendiente con un update condicional (abierto → delegado); recién después se crea la tarea. Si la Oficina falla, vuelve a abierto (solo esa reserva, por su marca de tiempo). Se guarda también `delegado_grupo_id`. La creación de tareas es una sola función común con `POST /api/oficina`. |
| El índice del mapa se generó a mano y nada lo regeneraba. | `npm run mapa:indice` y una prueba que falla si el índice no coincide con los dos `graph.json`. |
| Con teclado, el foco caía al `body` al abrir o cerrar una confirmación; el campo «Tu respuesta» no recibía el foco. | En Pendientes, en los arreglos de Salud y en «Armar el informe ahora»: al abrir, el foco va al primer control (el campo, el selector o «Sí»); al cancelar vuelve al botón que la abrió; al terminar, al mensaje de estado. Cada botón de arreglo se asocia con el título de su control con `aria-describedby` (sale el texto oculto suelto). |
| El conteo de seguimientos pedía 5.000 filas y Supabase corta en 1.000; «quedan» salía de 125 filas. | Conteos exactos sin traer filas; el reintento ya filtra en la base los que no tienen teléfono. |
| El informe del lunes 07/12 se titulaba «semana del 2026-12-07» aunque medía del 30/11 al 07/12. | La clave es el lunes en que empieza el período (`semanaDelPeriodo`) y el título dice «del 30/11 al 07/12», en dd/mm. Pruebas ajustadas. |
| En el visor de la memoria había que pasar cientos de Tab por los números de línea, en gris de contraste 4,1:1. | Los números quedan fuera del orden de tabulación (`tabIndex={-1}`, el ancla `#L12` sigue andando) y pasan a `text-slate-400` (más de 7:1 sobre el fondo). |

## Pendiente

- Aplicar la 0690 y la 0691 en la base, con el OK de los dueños.
- Mirar el anillo en la Preview para confirmar que no quedan textos encimados.
- Probar Preguntale con la clave real.
- Decidir si el informe semanal también se avisa por notificación.

## Arreglos de la integración (06/12)

Revisión de Ingeniería de `p5/cerebro`, resuelta en la rama `p5/integracion`.

| Dónde (menú) | Antes | Después |
|---|---|---|
| **Cerebro → alertas en vivo** | «Marketing no envió nada esta semana · Ni campañas ni seguimientos en 7 días», aunque hubieran salido seguimientos. | «Marketing no envió campañas esta semana · Ninguna campaña envió mensajes en 7 días.» |
| **Cerebro → informe semanal** | Si no se podía leer cuántos mensajes salieron, guardaba en la memoria «no salió ningún mensaje». | Sin dato no guarda nada. Las fechas del texto van en dd/mm, como el título. Con 50 versiones en la semana: «Ya hay 50 versiones de esta semana». El costo de IA se pagina sin repetir ni saltear filas. |
| **Cerebro → Pendientes → «Reabrir»** | Archivaba la regla aprendida aunque el pendiente no se reabriera, y dejaba la respuesta vieja. Un delegado se podía reabrir con la tarea abierta en la Oficina (y al volver a delegarlo quedaban dos tareas). | Primero se reabre y recién después se archiva la regla; la respuesta vieja se limpia. Con la tarea abierta: «La tarea delegada sigue abierta en la Oficina: terminala o descartala allá antes de reabrir». |
| **Cerebro → Salud → «Reintentar los que fallaron»** | «¿Vuelvo a poner en cola los que fallaron… (hasta 25)?» | «¿Vuelvo a poner en cola N mensajes que fallaron de …? Se mandan de verdad a esas personas (también desde la Preview, que usa la misma base).» |

Corrección del documento: la barra de Preguntale del Cerebro pregunta sobre todo el panel y no manda perfil. La ruta `/api/cerebro/preguntar` acepta `perfil` para quien lo mande, pero esa barra no lo usa.

Sin migraciones nuevas. Pendiente (bajo): los enlaces del Mapa a archivos de código apuntan al repositorio público; si el repo pasa a privado, se muestran sin enlace. Los documentos de la memoria ya abren en el visor interno.

Pruebas nuevas: `tests/unitarias/arreglos-0612-cerebro-integracion.test.ts`.
