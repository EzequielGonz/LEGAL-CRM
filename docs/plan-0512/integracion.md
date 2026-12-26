# Integración p5 · bloqueantes de la revisión de Dirección (11/12, Escritorio Ingeniería)

Rama `p5/integracion` (sin subir). Arregla los 18 bloqueantes de la revisión de Dirección y los faltantes chicos y seguros. Nada se aplicó en la base, nada se publicó y nada se encendió.

| Estado | Qué |
|---|---|
| Especificado | Los 18 bloqueantes y los faltantes de la revisión del 11/12. |
| Implementado | Los 18 bloqueantes (los de migraciones, como cambios en los archivos y en este documento) y 8 faltantes chicos. |
| Probado | Typecheck, typecheck de pruebas, lint, build y 1474 pruebas unitarias en esta copia. |
| Publicado | Nada. Ni Preview ni main. |
| Encendido | Nada. Ninguna migración aplicada. |

## Qué cambia, por pantalla (con el menú donde cambia)

| Dónde (menú) | Antes | Después |
|---|---|---|
| **Hoy** (barra: Hoy) | Sin la migración 0680 decía «No se pudieron leer los recordatorios de hoy» y además «No pude comprobar si hay algo para decidir: faltan cifras». | Dice «Recordatorios: falta aplicar la migración 0680 de la base». «Faltan cifras» aparece solo si de verdad falló una cifra. |
| **Ficha del contacto** y **chat abierto** (Contactos › ficha; Chats › conversación) | El botón «Anotar recordatorio» estaba a la vista y fallaba con «No se pudo guardar el recordatorio». | El botón aparece solo cuando la tabla de recordatorios existe. Si alguien llega igual a la API, responde 503 con «Falta aplicar la migración 0680». |
| **Bandeja** (Más › Bandeja) y **Oficina** | «Aprobar» un pedido de código de Jarvis solo cambiaba el estado. La tarjeta decía «pasó a la cola de la Oficina». | Al aprobar, si el disparo está conectado, arranca la Oficina (respeta los 15 min entre arranques y queda anotado en `oficina_arranques`). Si no está conectado, dice «Aprobado. Queda esperando: apretá «Arrancar ahora» en la Oficina», con enlace. |
| **Bandeja**, modo claro | Cajas pastel (`bg-violet-50`, `bg-amber-50`), incluida «Espera tu permiso». | Cajas blancas con borde fino y una franja de color profundo a la izquierda. Además, `retoque.css` tapa en modo claro todos los `*-50` y `*-100` del panel. |
| **Salud** (Más › Salud) | La alerta de errores de IA decía «Último: <nombre del prospecto>». | Dice «Último: una conversación (Jurídico)», con enlace a la conversación, que ya filtra por rubro. La consulta ya no lee `contacts.full_name`. |
| **Tutorial**: pantallas sin recorrido | Resultados, Etapas, Configuración, Líneas, Plantillas, Redes, Salud, Laboratorio, la conversación abierta, la ficha de Marketing y otras decían «Esta pantalla no tiene recorrido». | Cada ruta del menú de los 4 perfiles tiene al menos un paso que dice qué es la pantalla. Una prueba recorre `src/lib/menu.ts` y falla si falta alguna. |
| **Tutorial de Captados** | Hablaba de «para derivar, derivados o todos». | Muestra las pestañas reales («Captados», «Revisar captados viejos» o «Interesados») y la definición vigente: captado es quien pidió o aceptó la llamada o el contacto por WhatsApp. |
| **Tutorial en el celular** | Señalaba elementos ocultos y salía centrado, y decía «Apretá Ctrl+K». | Señala el primer elemento visible, como la lupa y Jarvis de la barra de abajo. El texto dice «Tocá Buscar (la lupa en el celular) o apretá Ctrl+K en la compu». |
| **Más › Modo tutorial** (celular) | El recorrido arrancaba detrás de la hoja «Más» y no se podía tocar. | Al prenderlo, «Más» se cierra y el recorrido arranca después, con el foco libre. |
| **Interruptor «Modo tutorial»**, modo claro | Prendido y apagado se veían iguales. | Prendido es dorado profundo con la bolita blanca. Apagado es blanco con borde gris y bolita gris oscura. Al lado dice «Prendido» o «Apagado». El foco con teclado se ve en claro (#7a5c22). |
| **Búsqueda (Ctrl+K)** | «Cambiar entre modo oscuro y claro» dejaba desfasado el botón «Modo oscuro» del menú. La opción marcada saltaba cuando llegaban contactos. En el celular, el botón decía «Esc». | La acción dice «Pasar a modo claro» o «Pasar a modo oscuro» y el botón del menú se actualiza. La opción marcada se mantiene aunque lleguen resultados. En el celular, el botón dice «Cerrar» y no aparece la ayuda de teclas. El error de búsqueda se anuncia. |
| **Encabezado de cada perfil** (computadora) | No había forma visible de ver el recorrido: solo Ctrl+K o apagar y prender el modo. | Botón «Ver cómo se usa» junto a «Buscar». En Mac, el atajo dice «⌘K». |
| **Tarjeta del tutorial** (teclado y lector) | Escape funcionaba solo con el foco adentro. «Paso 1 de 4» no se leía. Después de cada «Siguiente», el foco volvía al título. | Escape la cierra desde cualquier lugar y F6 vuelve a la tarjeta. El paso se lee y se anuncia. El foco queda en el botón. Desde /cerebro, el Mapa se reconoce al abrir. |
| **Configuración › Perfil › Líneas** | Se podía registrar una línea con la conexión o el nombre de Penal usando el área Civil. | El servidor lo rechaza con 400. El selector nunca ofrece Penal. |
| **Campañas** (detalle; Perfiles › Pausar; teléfono › Iniciar) | Lanzar, pausar y «Volver a la cola los limitados por Meta» funcionaban con cualquier id de campaña, aunque fuera de otro rubro. | Cada pantalla manda su perfil. Sin perfil, el servidor responde 400. Si la campaña es de otro rubro, responde 403. |
| **Bot IA › Biblioteca / Comparar** | Una versión que ganó «gana biblioteca:X@N» podía activarse sin evaluación desde el asistente, y «publicado» habilitaba cualquier versión. | Activar exige la versión exacta publicada, o ganadora con evaluación aprobada. Si no, 409. La ruta sigue pidiendo PIN. |
| **Cerebro › Salud del cerebro** | «Reintentar seguimientos» pedía confirmación solo en la pantalla. | El servidor también la exige (409 sin `confirmado: true`). |
| **Datos personales** (bot y entrenamiento semanal) | Se escapaban teléfonos con espacios dobles o paréntesis, y nombres al abrir la oración («Yamila pregunta por el plan»). | Se tapan. Los números cortos (edad, año, «2020 - 2021») quedan. |

## Qué se probó y qué no

- Probado en esta copia: `npm run typecheck`, `npx tsc -p tests/tsconfig.json --noEmit`, `npm run lint`, `npm run build` y las 1474 pruebas unitarias, sin fallas. Hay pruebas nuevas en `tests/unitarias/datos-personales-1112.test.ts`, `seguridad-1112.test.ts`, `revision-direccion-1112.test.ts` y `tutorial-cobertura-1112.test.ts`.
- Comprobado con la función real: las 9 frases de la revisión («Por favor no», «Ok gracias», «Dale, pasame precios por acá», …) y los 3 pedidos dudosos ya no captan en ningún rubro, y «A la tarde» sigue captando. Ya estaba arreglado en la rama; no hubo que cambiar nada.
- **No probado:** navegador, lector de pantalla (NVDA y VoiceOver), axe, capturas en claro y oscuro a 1440 y 390 px, Preview con sesión, pruebas de integración con PostgREST y las migraciones juntas sobre una base limpia. La velocidad tampoco se midió.

## Migraciones (ninguna aplicada; las aplica el dueño)

| Migración | Qué cambia en esta vuelta | Cómo aplicarla | Cómo revertirla |
|---|---|---|---|
| `0670_captado_con_prueba.sql` | Ahora va entera dentro de `begin; … commit;` (con `set local lock_timeout`). | Antes de publicar el código de captados, el archivo entero en el editor SQL. Después, comprobar que `capture_register` tenga 7 argumentos y que exista el índice único parcial `capture_events_vigente_por_oportunidad … where revoked_at is null` (las consultas están en el encabezado). | El bloque «Reversión» del encabezado. Si falla a mitad, la transacción deja la base como estaba. |
| `0681`, `0682`, `0695`, `0698`, `0699` (`concurrently`) | Encabezado nuevo con el paso a paso. | Con cero campañas enviando, **a mano**, una sentencia por vez y sin `begin` (editor SQL o psql). Después, `supabase migration repair --status applied <número>` para que `db push` no las repita. En 0695, antes, `select n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pg_trgm';`: si dice `public`, usar `public.gin_trgm_ops`. 0699 agrega `campaigns.reanudada_at`, que usan el freno 131049 y `launchCampaign`, así que va antes de publicar ese código. | El `drop index concurrently if exists …` de cada encabezado. |
| `0666_penal_unificado_en_civil.sql` | Se movió (no se borró) a `supabase/migrations/no-aplicar/`, con un `LEEME.md`, para que `db push` no la corra. | Solo con el OK escrito del dueño de que el número de Penal está redirigido o desconectado en Meta. Después de 0665, el archivo entero (va en su transacción). Revisar `ops_change_log` y correr `supabase migration repair --status applied 0666`. | Los `update` del encabezado, con los ids que quedaron en `ops_change_log`. |
| Resto (0665, 0667, 0675, 0680, 0685, 0686, 0690, 0691) | Sin cambios en esta vuelta. | Como dicen INTEGRACION-a y b. 0691: antes, comprobar que exista el secreto `crm_cron_secret` en Vault. | Sus encabezados. |

Orden sugerido: 0665 → (0666 solo con el OK) → 0667 → 0670 → 0675 → 0680 → 0685 → 0686 → 0690 → 0691 y, aparte y a mano, 0681, 0682, 0695, 0698 y 0699. Todo antes de publicar el código que las usa.

## Riesgos

- **Campañas:** si alguna pantalla que no encontré llama a lanzar o pausar sin perfil ni `?perfil=`, ahora recibe 400. Las 4 llamadas que hay (detalle, Perfiles, teléfono y reintentar) mandan el perfil. Las acciones de Jarvis no pasan por estas rutas y ya filtran por área.
- **Activar versiones:** una versión publicada que no sea la aprobada (`version_aprobada`) ya no se activa sin comparación y evaluación. Es lo buscado, pero puede sorprender a quien activaba borradores desde el asistente.
- **Tapar números:** `taparDatosEnTexto` ahora junta dígitos con hasta dos separadores, así que puede tapar de más (por ejemplo, «2019 45 000 km»). Se prefirió tapar de más que dejar pasar un documento.
- **Retoque de pasteles en claro:** el mapeo de `*-50` y `*-100` alcanza a todo el panel (salvo `.pin-tarjeta`). Falta mirarlo en pantalla.
- **Escape global del tutorial:** no actúa si hay un diálogo modal abierto. Si alguna pantalla usa Escape para otra cosa sin modal, se va a cerrar el recorrido.
- **Ramas paralelas:** p5/civil-jarvis también movió 0666 a `no-aplicar/`, con otro contenido. Al integrar, hay que quedarse con una sola versión.

## Lo que queda pendiente (no entró en esta vuelta)

- Aplicar las migraciones, la Preview con sesión, subir a main con respaldo y comprobar en la base. Nada de eso lo puede hacer este escritorio.
- Medir la velocidad (`tests/velocidad/medir.mjs`) y escribir el «después» en `docs/plan-0512/cifras.md`.
- «Que aprendan solos y ejecuten»: el entrenamiento semanal sigue dejando solo una propuesta y nunca se corrió con Gemini ni con datos reales. El índice del Mapa se regenera a mano. Hasta probar el anonimizador con datos reales, `ENTRENAMIENTO_SEMANAL=apagado` en Vercel.
- La arena de 50 versiones y el consejo de 20 no se usaron. Falta actualizar la memoria del cerebro (AHORA, 07, 08 y README).
- Decisiones del dueño: la entrada 3D de Perfiles, las de diseño que nombra INTEGRACION-b y que la Oficina sin perfil pueda aprobar pedidos de cualquier rubro.
- Crons con la URL de producción fija (0691 y el latido).
- Accesibilidad en pantalla: los botones flotantes podrían tapar el foco a 390 px (2.4.11), falta revisar `text-slate-400` sobre `slate-200` en oscuro, los `aria-controls` de Bot IA apuntan a paneles sin montar, y en Perfiles el logo y el nombre son dos enlaces al mismo lugar.

Herramientas: Bash (git, grep, sed y python para cambios mecánicos), Read y Edit, tsx con node:test, tsc, eslint, next build y las skills del repo como guía (reglas de captación, diseño y accesibilidad, pruebas de aceptación y Supabase).

---

# Integración p5 · paquete «Urgentes 10/12» (Escritorio Ingeniería)

Lo que entró antes en esta rama (fusión, conflictos, orden de migraciones) está en `INTEGRACION-a.md`.
El detalle completo de este paquete está en `URGENTES-1012.md`. Acá va lo que pide el guion de integración.

## Qué incluye, por pantalla

| Pantalla | Menú | Antes | Después |
|---|---|---|---|
| Oficina (Cerebro → Oficina) | sin cambios | La lista traía la arena completa cada 8 s; vencía la base y frenaba todo el panel. | Lista liviana cada 20–30 s, quieta con la pestaña oculta; la arena se carga al abrir la tarea (con aviso «Cargando…» y error accesible si falla). |
| Perfiles (/perfiles y su estado) | sin cambios | Cada consulta recalculaba las cifras (276 ms cada vez). | Cifras guardadas 60 s. |
| Campaña (Campañas → una campaña) | sin cambios | Con 131049 seguía mandando y quemaba la base. | Se pausa sola con motivo claro; botón «Volver a la cola los limitados por Meta» en el grupo del error 131049. |
| Hoy | sin cambios | Sin aviso de bots caídos. | Cartel rojo de Gemini sin crédito mientras dure. |
| Salud | sin cambios | Ítem técnico. | El mismo cartel rojo arriba. |

Los menús no cambian en este paquete.

## Qué se probó y qué no

- Probado: `typecheck`, `tsc` de pruebas, `lint` y las 1386 pruebas unitarias (19 nuevas en `tests/unitarias/urgentes-1012.test.ts`).
- No probado: `npm run build` (se corre al integrar), pantallas en el navegador, EXPLAIN en la base real, envíos reales.

## Migraciones

| Archivo | Qué hace | Aplicar | Revertir |
|---|---|---|---|
| `0699_indices_urgentes_1012.sql` | `campaigns.reanudada_at` (nula) + 2 índices `concurrently` | Con cero campañas enviando, cada sentencia sola en el editor SQL | `drop index concurrently if exists` de los dos índices; la columna se deja |

## Riesgos

Ver `URGENTES-1012.md` → «Riesgos» (cifras hasta 60 s atrasadas, freno por mayoría simple, marca de crédito solo en memoria si la base no deja escribir).

---

# Arreglos A (06/12) · hallazgos de Ingeniería de cifras, jarvis y chats-arreglos

Escritorio Ingeniería · Desarrollador + Seguridad. Detalle por paquete en la sección «Arreglos de la integración (06/12)» de `cifras.md`, `jarvis.md` y `chats-arreglos.md`. Sin push, sin base real, sin envíos.

## Qué cambia, por pantalla (con el menú donde cambia)

| Pantalla (dónde) | Antes | Después |
|---|---|---|
| **Hoy → Jarvis** (botón de Jarvis, tarjeta del parte del día) | Anillo «Chats»; la cifra salía de otra cuenta y podía no coincidir con «Responder a N personas» de Hoy. Botón «Ver chats». Si fallaba la lectura: «Está todo al día». | Anillo **«Esperan respuesta»** con la misma N que Hoy. Botón **«Ver quiénes»** → la lista de Hoy de ese perfil. Si no se pudo leer: «—» y «No pude leer quiénes esperan respuesta». |
| **Hoy** (cifra «Esperan respuesta» y lista /hoy/responder) | Cortada en 150; un envío fallido contaba como respondido. | Completa; un envío fallido no cuenta. |
| **Perfiles** (tarjeta del perfil → «Pausar») | Después de pausar, la tarjeta seguía «enviando» hasta 30 s. | Se actualiza enseguida. |
| **Perfiles** (tarjeta de Jurídico → «Campañas» / «Historial») | Abrían sin perfil. | Abren Jurídico. |
| **Hoy → Para decidir** (recordatorios: Hecho, Posponer, Archivar) | El foco del teclado se perdía. | Pasa a la fila siguiente. |
| **Bandeja para Claude** (menú Más → Bandeja) | Tarjeta violeta con el texto plano del pedido. | Muestra **Qué cambia · Por qué · Pantalla · Archivos que toca · Cómo se comprueba**, y después «Aprobado el …». |
| **Oficina** (Cerebro → Oficina) | Los pedidos de código de todo el panel no tenían dónde aprobarse. | Bloque nuevo arriba: **«N cambios de código esperan tu permiso»**, con la propuesta y el botón «Aprobar». Solo aparece si hay alguno. La escena 3D no se tocó. |
| **Chats → un chat → «Reabrir con plantilla»** | Tras un error dudoso el interruptor del bot quedaba al revés; si no salía nada, el bot quedaba apagado; «Taller Demo Srl». | El interruptor lee el estado real; si no salió nada el bot vuelve a como estaba; «Taller Demo SRL». |
| **Jarvis con planillas** (adjuntar Excel/CSV) | Fechas de nacimiento en claro; el servidor confiaba en el navegador. | Solo el rango de edad; el servidor vuelve a tapar correos, teléfonos y documentos. |

Los menús no cambian de lugar ni de nombre: solo el botón de la tarjeta de Jarvis («Ver chats» → «Ver quiénes») y el bloque nuevo de la Oficina.

## Qué se probó y qué no

- Probado: `npm run typecheck`, `npx tsc -p tests/tsconfig.json --noEmit`, `npm run lint` (sin avisos) y las pruebas unitarias completas (ver resultado en el resumen de la entrega). Nuevas: `arreglos-integracion-1012.test.ts` (9), `arreglos-jarvis-0612.test.ts` (8) y casos sumados en `datos-excel`, `reapertura-plantilla`, `jarvis-parte`, `jarvis-revision-0612` y `cifras-revision-0612`.
- No probado: `npm run build` (va al integrar), pantallas en el navegador, Preview con sesión, medición de velocidad, consultas contra la base real (paginado, `!inner`), revisión manual de accesibilidad (teclado, lector, zoom 200 %, claro y oscuro).

## Migraciones

| Archivo | Qué hace | Aplicar | Revertir |
|---|---|---|---|
| `0698_indice_registro_reaperturas.sql` | Índice `idx_ops_change_log_target_at` en `ops_change_log (target, at desc)`. Repetible, sin datos ni permisos nuevos. | Con OK del dueño y cero campañas enviando, la sentencia sola en el editor SQL (es `concurrently`). | `drop index concurrently if exists public.idx_ops_change_log_target_at;` |

Las columnas de la propuesta de código son de la 0686 (ya en la rama); sin ella todo se lee como antes.

## Riesgos

- La lectura completa de «Esperan respuesta» trae más filas: con miles de pendientes tarda más (tope 5000; pasado el tope, «—» en vez de una cifra corta).
- El bloqueo de búsquedas por nombre puede frenar una búsqueda legítima que comparta una palabra de 4 letras o más con un contacto del turno (lado seguro).
- Tapar números en el servidor puede tapar también montos largos sin «$» en una planilla.
- Olvidar las cifras vale en la instancia que atendió el pedido; en otras puede tardar 20–30 s.
- El costo fijo de la búsqueda en internet (USD 0,035) es una estimación a confirmar en la factura.

---

# Arreglos B (06/12) · hallazgos de Ingeniería de cerebro, plantillas-arreglos, bots y captados

Escritorio Ingeniería · Desarrollador + Seguridad. Detalle por paquete en la sección «Arreglos de la integración (06/12)» de `cerebro.md`, `plantillas-arreglos.md`, `bots.md` y `captados.md`. Sin push, sin base real, sin envíos.

## Qué cambia, por pantalla (con el menú donde cambia)

| Pantalla (dónde) | Antes | Después |
|---|---|---|
| **Perfiles → Jurídico → Ajustes → Líneas** | Penal se ofrecía al crear una línea, y la línea de Penal archivada tenía «Activar». | Penal no se ofrece. La línea archivada muestra «Archivada: motivo», sin «Activar» y con «Campañas» bloqueado. |
| **Campaña nueva** (Teléfono, Bases → una base, Campañas) | Plantillas del perfil de la cookie. | Plantillas del perfil de la pantalla. |
| **Chats → un chat** (escribió al número de Penal) | Parecía ventana abierta. | Cartel «Escribió al número archivado: el texto libre no le llega»; solo plantilla. |
| **Perfil → Bot IA → Comparar** | Ganar alcanzaba para activar. | Además tiene que pasar la evaluación del perfil. |
| **Perfil → Bot IA → Laboratorio** | Acciones sin mirar el perfil. | Lo de otro perfil responde «Eso es de otro perfil: no se cruzan rubros». |
| **Bot IA → Entrenamiento semanal → «Correr ahora»** | Pisaba la corrida anterior; dos clics, dos corridas. | La anterior queda guardada; el segundo clic: «Ya está corriendo». |
| **Cerebro → alertas** | «no envió nada… Ni campañas ni seguimientos». | «no envió campañas… Ninguna campaña envió mensajes». |
| **Cerebro → Pendientes → «Reabrir»** | Podía archivar la regla sin reabrir y dejaba la respuesta vieja. | Reabre primero, después archiva; limpia la respuesta; con la tarea abierta en la Oficina, no deja. |
| **Cerebro → Salud → «Reintentar los que fallaron»** | «(hasta 25)». | Dice cuántos mensajes salen y que se mandan de verdad. |
| **Marketing → Circuitos** y **Marketing → Pide presupuesto** | «presupuesto (captado)»; Interesado no se veía. | «queda como Interesado»; pastilla «Interesado» en cada pedido. |
| **Captación del bot** (en todos los rubros) | «Por favor no», «Mañana viajo», «Ok gracias», «pasame precios por acá», «Lo pienso. Dale» captaban. | No captan. Ver la tabla de `captados.md`. |

Los menús no cambian de lugar ni de nombre.

## Qué se probó y qué no

- Probado en `/home/user/p5/integracion`: `npm run typecheck`, `npx tsc -p tests/tsconfig.json --noEmit`, `npm run lint` (sin avisos), la suite unitaria completa (1422 de 1422) y `npm run build` (salida 0; la primera vez falló al bajar las fuentes de Google por la red y la segunda salió bien, sin cambios en el código).
- `0666` corrida dos veces más en un Postgres 16 local con datos inventados: repetible; identidades, conversaciones movidas con su canal anterior y choques anotados.
- No probado: pantallas en el navegador, Preview con sesión, la base real, envíos reales, Gemini real (entrenamiento semanal), lector de pantalla y zoom.

## Migraciones

| Archivo | Qué cambió | Aplicar | Revertir |
|---|---|---|---|
| `0666_penal_unificado_en_civil.sql` (modificada, sin aplicar) | Identidades solo con su contacto; conversaciones de Civil en canal de Penal pasan al canal de Civil (con `canal_anterior` en el registro); choques anotados. | Con el OK de los dueños y cero campañas enviando, el archivo entero en el editor SQL, después de 0665. | El encabezado del archivo. Las conversaciones movidas: `update conversations set channel_id = canal_anterior where id = …` con la lista de `conversaciones_pasadas_al_canal_de_civil`. |

No hay migraciones nuevas en esta tanda.

## Riesgos

- Captación más estricta: alguna aceptación real con un horario y «tengo/estoy» («mañana estoy en casa, llamame») no cuenta como aceptación de la propuesta. Si dice «llamame», sí cuenta como pedido. Lado seguro: no se capta sin prueba.
- El anonimizador tapa más palabras con mayúscula en medio de la frase: puede tapar una marca o un lugar en las propuestas semanales.
- Activar una versión que ganó una comparación ahora pide evaluación: hasta correrla, el botón responde 409.
- Si `ops_change_log` no deja escribir, «Correr ahora» no vuelve a correr la semana (prefiere no perder la anterior).
