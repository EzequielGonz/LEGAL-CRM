# Auditoría del 12 de diciembre de 2026

Comparé `origin/respaldo/main-20261212-1015` (`4d3a1e132716`) con `claude/adoring-pascal-y12qrm` (`1e1a76109976`, HEAD auditado). El diff abarca 197 archivos, 11.929 altas y 1.726 bajas. Las líneas corresponden al segundo commit. Revisé el código y las migraciones sin modificar la aplicación. Distingo los comportamientos heredados que siguen afectando a las pantallas y flujos modificados.

## Críticos

Priorizá el texto que llega al modelo y la posibilidad de programar publicaciones sin conocer el cupo. Los casos describen condiciones reproducibles por lectura del código. Las dos comprobaciones ejecutadas aparte se identifican abajo.

| Problema y caso que falla | Archivo:línea | Impacto | Arreglo recomendado |
|---|---|---|---|
| El chat habilita a Gemini para consultar `chats_que_esperan`. Si el mensaje incluye un domicilio en palabras con una altura corta, los primeros 140 caracteres conservan ese dato aunque se acorte el campo nombre. | `src/app/api/claude/chat/route.ts:252-256,273-275,291` · `src/lib/claude/conexiones-servidor.ts:69-80,162` · `src/lib/bandeja-claude.ts:175-180` | Con conexiones activas, la siguiente vuelta puede enviar texto identificable al proveedor. La herramienta ya existía y ahora también se ofrece a Gemini. | Quitá el mensaje libre de la respuesta al modelo. Mandá solo antigüedad, motivos categóricos y estado. Probá el objeto completo que sale del servidor. |
| Una falla al leer acciones devuelve cero usos y una falla al leer horarios devuelve agenda vacía. Con dos publicaciones ya hechas en una red, si falla solo la primera lectura, vuelven a quedar dos cupos. | `src/lib/cerebro/manos/redes-servidor.ts:99-107,137-138,165-172,224-235` | El arnés recibe el mismo conteo incorrecto y puede autorizar más publicaciones o repetir horarios. | Si falla cualquiera de las lecturas, frená esa red y registrá el error. Reservá cupo y horario por rubro, red y fecha en una operación atómica. |
| Las citas se cruzan por contacto sin área. Un contacto captado hace más de 24 horas en A, sin derivar y con una única cita futura en B, desaparece de los pendientes de A. La herramienta de captados también atribuye la cita de B a A. | `src/components/inicio/tablero-hoy.tsx:110-115` · `src/lib/claude/conexiones-servidor.ts:87-103` · `supabase/migrations/0001_init.sql:193-199` | Se omite un llamado y se informa una fecha de otro rubro. Ambas consultas son heredadas y siguen en los flujos revisados. | Filtrá las citas por las áreas del perfil y, cuando corresponda, por la conversación de la oportunidad. Probá el mismo contacto en dos áreas. |

## Otros fallos y casos de regresión

| Problema y caso que falla | Archivo:línea | Impacto y recomendación |
|---|---|---|
| Dos pestañas confirman la misma acción pendiente antes de que se guarde el nuevo estado. También alcanza con que falle la segunda escritura y se reintente. | `src/app/api/claude/accion/route.ts:25-35` · `src/lib/cerebro/nucleo/bitacora-servidor.ts:34` · `src/lib/claude/servidor.ts:198-200` | La bitácora puede recibir dos anotaciones. Guardá decisión y anotación en una transacción con unicidad por mensaje y acción. |
| El comité registra una entrega para redes y la aprueba. Ni el alta ni el cierre escriben `pieza_id` o `chequeo_reel`, que exige el lector. | `src/lib/oficina/empresa/auditoria-servidor.ts:47-52,136-147` · `src/lib/cerebro/manos/redes-servidor.ts:115-128,187` · `supabase/migrations/0712_empresa_autonoma.sql:53-56` | Por este circuito el reel queda sin aprobación utilizable. Vinculá pieza, rubro, versión, controles y votos de la vuelta. Elegí la decisión vigente antes de comprobar si fue aprobada. |
| Con ambos votos y seis controles positivos, una pieza de formato video que trae solamente una imagen PNG propia con texto alternativo pasa la validación. | `src/lib/cerebro/manos/redes.ts:73-93` | El control acepta un reel sin video. Exigí al menos un video válido y correspondencia entre tipo y archivo. |
| Hay 20 piezas listas de Instagram sin cupo y después una de Facebook con lugar. El límite se aplica antes de descartar Instagram. | `src/lib/cerebro/manos/redes-servidor.ts:38,174-183,195-201` | Cada vuelta puede ignorar la pieza 21. Consultá por red con lugares disponibles y paginá si hay descartes. |
| El proveedor acepta una programación pero la respuesta llega sin identificador. Se clasifica como `sin_respuesta` y la pieza vuelve a lista. | `src/lib/redes/metricool.ts:119` · `src/lib/cerebro/manos/redes-servidor.ts:262-271` | Riesgo heredado de duplicar una publicación al reintentar. Dejá el resultado incierto pendiente de conciliación antes de reenviar. |
| La actualización del dictamen devuelve un error y el código igual anota el resultado y puede archivar la tarea. | `src/lib/oficina/empresa/auditoria-servidor.ts:136-151` | La ejecución queda en auditoría con un cierre anunciado. Verificá el error y la fila afectada antes de avanzar. Guardá los cambios relacionados juntos. |
| Si los 300 resultados más recientes son de B, la última evaluación de A desaparece aunque exista. | `src/app/api/agentes/evaluacion/route.ts:22-30` | El límite global heredado vacía el historial del perfil. Filtrá por claves en la consulta antes de limitar y distinguí error de lista vacía. |
| Una consulta de batería tarda más de cinco segundos. La segunda termina primero y la primera vuelve después de cambiar de perfil o de simulación. | `src/components/laboratorio/bateria-perfil.tsx:73-97` | El intervalo se limpia, pero la respuesta vieja puede volver a abrir la simulación anterior o reemplazar datos. Cancelá solicitudes pendientes o descartá resultados de otra generación y programá la próxima consulta al terminar. |
| En Dirección, el cartel 3D muestra «Para tu OK» incluso con cero entregas. El tablero conserva la misma etiqueta. | `src/components/oficina/torre-oficina.tsx:838` · `src/components/oficina/torre-3d.tsx:551-554` · `src/components/oficina/tablero-tareas.tsx:18` · `src/components/cerebro/oficina.tsx:303-313` | Los textos heredados sugieren una aprobación manual en el circuito del comité. Usá el estado real en ambos lugares y reservá el pedido de decisión para intervenciones del dueño. |

## Controles transversales y recomendaciones

- **Sesión y navegación.** Los 12 manejadores de las ocho rutas de API modificadas llaman a `requireSession`. No encontré una ruta privada nueva sin ese control. TypeScript resolvió los imports. Contrasté destinos literales de los archivos modificados con las páginas y rutas de Next.js. Las dos referencias a `/api/plantillas/propuestas` tienen manejador. No confirmé enlaces rotos.
- **Oficina y Cerebro.** Comparten `problemaDeReel` y el tope del arnés en `src/lib/oficina/empresa/arnes.ts:74,338-342,385-391` y `src/lib/cerebro/manos/redes.ts:75,106-107`. La duplicación está en cómo se determina la disponibilidad. En `src/lib/cerebro/orquestador.ts:297-308` se descuenta un total agregado. En `src/lib/cerebro/manos/redes-servidor.ts:101-105,165-171` se reconstruye la red desde el texto del motivo y se descuenta por canal. Con dos redes, una agotada y todas las piezas de esa red, el planificador puede generar una orden sin nada programable. Guardá el canal como dato y compartí un cálculo por red entre el planificador y la ejecución. Conservá el control final del arnés.
- **Hoy.** En `src/components/inicio/tablero-hoy.tsx:79-115` las lecturas principales salen en paralelo. Las métricas necesitan la campaña y las citas necesitan los contactos. Para reducir viajes, contá los pendientes sin cita con una consulta por rubro y área. Hoy el límite de 500 antes de filtrar puede esconder al único pendiente si ocupa el puesto 501.
- **Chats.** En `src/components/inbox/conversation-list.tsx:70-74,112,138` las opciones y la lista se disparan por separado. En la API heredada `src/app/api/inbox/route.ts:140-158` se espera lista y conteo antes de buscar últimos mensajes y detenciones. Luego se consultan transcripciones si hay audios. Si el conteo tarda, retrasa consultas que solo necesitan las filas. Iniciá esas consultas al recibir la lista y devolvé la transcripción con el último mensaje. Medí antes y después.
- **Limpieza.** No identifiqué un intervalo o listener persistente sin retiro en los componentes modificados revisados. La carrera de la batería requiere cubrir también las promesas que ya arrancaron.

## Verificación local

| Comando | Primera vuelta | Segunda vuelta |
|---|---|---|
| `npm run typecheck` | Pasó | Pasó |
| `npx tsc -p tests/tsconfig.json --noEmit` | Pasó | Pasó |
| `npm run lint` | Pasó | Pasó |
| `npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json --test tests/unitarias/*.test.ts` | 2.015 de 2.015 | 2.015 de 2.015 |

Los ocho procesos terminaron con código 0. No hubo pruebas omitidas, canceladas ni fallas intermitentes observadas en estas dos vueltas. Next.js avisó que retirará `next lint` en la versión 16.

Además ejecuté dos funciones puras con entradas inventadas. `problemaDePieza` devolvió `null` para el reel con un único PNG. `taparDatosPersonales` devolvió intacto «Vivo en Calle Ficticia 123». Esto comprueba el comportamiento de las funciones. No envié el texto a ningún modelo ni programé publicaciones.

## Qué quedó sin verificar

No usé datos de prospectos, credenciales, base de datos ni servicios de la aplicación. No comprobé migraciones aplicadas, productores externos de aprobaciones, respuestas reales de proveedores, concurrencia en producción ni latencias. No abrí un navegador para recorrer enlaces dinámicos, observar el cartel o medir listeners tras desmontar componentes. Los escenarios de errores de persistencia y respuestas fuera de orden se deducen del flujo de código. Dos rondas exitosas no descartan fallas esporádicas.
