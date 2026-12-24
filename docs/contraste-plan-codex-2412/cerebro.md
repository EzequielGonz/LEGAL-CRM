# cerebro

Los «sin dato» tienen dos causas: las lecturas a la base (tope de 2,5 s) fallan sin dejar registro, así que con el código solo no se sabe si es tiempo agotado, tabla o entorno; y algunos ceros reales se muestran como «sin dato». Mapa muestra número porque sale de un archivo del repo, no de la base. El mapa está viejo: unos 256 de 1260 .ts/.tsx de src no figuran y no se guarda el commit indexado. La memoria separada por rubro y la bitácora ya existen; faltan el reemplazo visible de decisiones (con motivo), vigencia y evidencia, fecha de la fuente y que las decisiones tildadas lleguen al Cerebro. No ejecuté pruebas ni consulté la base ni los registros.

## CER-1 · parcial

- **Plan:** En /cerebro casi todos los nodos dicen «sin dato» y solo Mapa muestra número (visto el 21/12, cerebro/traspaso-sesion-2026-12-24.md:31).
- **Evidencia:** src/lib/cerebro/universo-servidor.ts:99 saca el dato de Mapa de un archivo (GRAPH_REPORT.md). El resto sale de la base: filas() (líneas 26-34) y contar() (84-91) cortan a los 2,5 s (línea 22) y devuelven null ante error o tiempo agotado, sin registrar nada. universo.ts muestra null como «sin dato». El mecanismo está confirmado; la causa exacta no se puede saber sin registros. Hipótesis sin comprobar: el tope se agota porque src/app/cerebro/page.tsx:80-103 lanza muchas lecturas a la vez, además de las del universo. Esos archivos no cambiaron desde ed130cf.
- **Qué hacer:** En filas() y contar(), registrar tabla y motivo (tiempo agotado o código de error). Después mirar los registros de Vercel/Supabase y recién ahí corregir (tope, menos consultas o esquema). En pantalla, distinguir «no pude leer» de «vacío». (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Confirmado: universo-servidor.ts:22, 26-34 y 84-91 cortan a 2,5 s y devuelven null sin registrar; Mapa sale de un archivo (línea 99). Tres correcciones. 1) No todo falla en silencio: la bitácora avisa una vez por instancia con «[cerebro/bitacora]» (nucleo/bitacora-servidor.ts:16-19 y 76-85) y la Oficina escribe «[oficina/leer]» (src/lib/oficina/servidor.ts:299). Conviene buscar esas marcas en los registros de Vercel antes de tocar código. 2) Registrar solo el «código de error» no alcanza en contar(): usa head:true, y con un 404 sin cuerpo la librería devuelve error null y count null (node_modules/@supabase/postgrest-js/src/PostgrestBuilder.ts:460-468); con otros fallos sin cuerpo el mensaje queda vacío. Hay que registrar también r.status y tratar count null como fallo. 3) La hipótesis de saturación por page.tsx:80-103 es débil si el «sin dato» dura más de un minuto: la pantalla vuelve a leer sola por /api/cerebro/universo, sin las otras lecturas de la página (universo-cerebro.tsx:211-222).

## CER-2 · confirmado

- **Plan:** Un cero real se muestra como «sin dato», contra la regla del propio archivo (null = no se pudo leer).
- **Evidencia:** src/lib/cerebro/universo.ts:365 usa `e.bitacora?.length // null` (0 anotaciones = «sin dato»). La línea 375 hace lo mismo con `ranking?.medidos` y la 388 con `versiones.size`. tests/unitarias/cerebro-universo.test.ts:74 pasa bitacora: [] pero no verifica la cifra de la bitácora.
- **Qué hacer:** Cambiar `// null` por `?? null`, o por un chequeo de null del origen, en las tres líneas. Revisar la prueba del ranking, que hoy fija que sin mediciones se omite el panel. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. universo.ts:365, 375 y 388 tienen el «// null» citado y cerebro-universo.test.ts:74 no verifica la bitácora. Bitácora: «?? null» alcanza. Empresa: cambiar universo.ts:375 no hace nada, porque universo-servidor.ts:127 ya manda null si medidos es 0; además leerRanking devuelve un ranking vacío cuando la base falla (src/lib/oficina/empresa/resultados-servidor.ts:59), así que mostrar 0 convertiría un error en un cero falso. Primero tiene que distinguir error de vacío. Encima, el nodo Empresa muestra «Encendida/Apagada» cuando se leyó el interruptor (universo-cerebro.tsx:394-395). Bot: versiones es un Map que existe aunque manos.bot sea null (universo.ts:386), así que «?? null» daría 0 en una lectura fallida; solo sirve chequear e.manos.bot == null.

## CER-3 · confirmado

- **Plan:** Página 22: el mapa de código está desactualizado, y hay que mostrar el commit indexado, compararlo con el actual y avisar.
- **Evidencia:** cerebro/mapa-codigo/GRAPH_REPORT.md está fechado 2026-12-11 y el último commit que tocó graph.json es b5ae7cf6 (20/12). 256 de 1260 .ts/.tsx de src no figuran (universo-servidor.ts y universo.ts entre ellos) y 5 archivos indexados ya no existen. No se guarda el commit. src/lib/cerebro/anillo.ts:154-164 y universo.ts:363 muestran solo fecha y cantidades; nucleo/armar.ts:304-312 dice «regenerado el …» sin aviso. La prueba cerebro-mapa-indice-al-dia.test.ts solo compara indice.json con graph.json, no con src.
- **Qué hacer:** Regenerar los mapas y el índice, guardar el SHA al generar y compararlo con VERCEL_GIT_COMMIT_SHA; si difiere, mostrar «mapa desactualizado» en el nodo y en el contexto. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Repetí la cuenta: 256 de 1260 .ts/.tsx de src no figuran y 5 indexados ya no existen; GRAPH_REPORT.md:1 dice 2026-12-11 y graph.json no guarda el commit. Dos correcciones. 1) «Último commit que tocó graph.json: b5ae7cf6 (20/12)» no prueba nada: el clon es superficial y ese commit es un borde del historial (figura en .git/shallow), por eso git le atribuye todo. La fecha válida es la del informe y la de indice.json («generado»: 2026-12-11). 2) Comparar el SHA guardado con VERCEL_GIT_COMMIT_SHA daría «desactualizado» siempre: commitear el mapa ya crea otro SHA, y cualquier commit de documentos también. Hay que comparar una huella del contenido de src y supabase (por ejemplo, el hash del árbol) calculada al generar y en el build. Mostrar el commit indexado sí sirve como dato. Además no es «solo pantalla»: nucleo/armar.ts:304-312 cambia el contexto de Jarvis, Claude y la Oficina.

## CER-4 · confirmado

- **Plan:** Al corregir una preferencia tiene que quedar visible qué decisión reemplazó y por qué.
- **Evidencia:** Falta. cerebro_conocimiento (migración 0650) no tiene reemplazo ni motivo, y src/app/api/cerebro/conocimiento/route.ts:42 solo pone archivada_at. La corrección se hace archivando y cargando otra, sin vínculo entre las dos.
- **Qué hacer:** Migración aditiva con reemplaza_id y motivo, y una acción «Corregir» que archive la vieja y enlace la nueva. Nada se borra. (tamaño mediano, riesgo bajo, toca base_de_datos)
- **Refutador:** se sostiene. La migración 0650 no tiene reemplazo ni motivo, y conocimiento/route.ts:42 solo pone archivada_at. Matiz: ya hay un vínculo parcial que el informe no nombra. Responder un pendiente crea una regla, guarda su id y «Deshacer» la archiva (src/app/api/cerebro/pendientes/route.ts:107-116 y 139-149; columna conocimiento_id en 0690_cerebro_vivo.sql:50). Une pregunta con regla, no regla vieja con nueva. La acción debe cubrir ese segundo camino. Coincide con la orden 9 (archivar con motivo, ORDENES.md:13).

## CER-5 · parcial

- **Plan:** El conocimiento común guarda origen, fecha, responsable, vigencia, evidencia y mecanismo de retiro.
- **Evidencia:** Existen fuente, creado_por, created_at y archivada_at (migración 0650; el retiro es archivar, route.ts:42). No hay vigencia ni evidencia, y creado_por es siempre «operador» (conocimiento/route.ts:27).
- **Qué hacer:** Agregar vigente_hasta y evidencia, opcionales, en la misma migración de CER-4. (tamaño chico, riesgo bajo, toca base_de_datos)
- **Refutador:** se sostiene. Columnas confirmadas en 0650 y creado_por fijo en «operador» en los dos lugares que insertan (conocimiento/route.ts:27 y pendientes/route.ts:141). Riesgo que falta: si se suma la columna nueva a COLUMNAS (conocimiento-servidor.ts:7) antes de aplicar la migración, leerAprendido falla entero y devuelve vacío (líneas 12-13), y el Cerebro se queda sin lo aprendido. Va primero la migración. La vigencia también hay que filtrarla en jarvis/alcance.ts:95-97 y en el conteo de universo-servidor.ts:100.

## CER-6 · parcial

- **Plan:** Se distinguen una conversación, una recomendación y una regla aprobada.
- **Evidencia:** decisiones_dueno separa propuesta y estado pendiente, aprobada o rechazada, con historial (supabase/migrations/0718_decisiones_dueno.sql:28-59). El Cerebro no lee esa tabla: en src solo la usan lib/decisiones, api/decisiones y components/decisiones, y guardarDecision no anota en la bitácora ni en el conocimiento. Los tipos de conocimiento (nota, regla, documento, enlace, aprendizaje) no tienen estado de aprobación.
- **Qué hacer:** Al decidir con tilde o cruz, anotar en la bitácora (pieza «panel», con rubro) con referencia a la decisión. Sin cambiar bots ni su entrenamiento. (tamaño chico, riesgo bajo, toca otro)
- **Refutador:** se sostiene. Confirmado: 0718 separa tipo y estado y guarda historial; en src solo usan la tabla lib/decisiones, api/decisiones y components/decisiones; guardarDecision (decisiones/servidor.ts:195-228) no anota en la bitácora. La pieza «panel» es válida y ya se usa igual al confirmar o descartar propuestas del asistente (api/asistente/acciones/[id]/route.ts:46 y 62), así que hay patrón para copiar. Cuidado: casi todo lo que hoy se tilda es «requiere_dueno» (decisiones/reglas.ts:41-56), un aviso operativo y no una regla. La anotación tiene que decir el tipo para no presentarlo como regla aprobada.

## CER-7 · parcial

- **Plan:** Sesión y tarea: se guardan hilo, decisiones y próximo paso por negocio, y se puede retomar después de cerrar la pestaña.
- **Evidencia:** Se guardan en la base las charlas de /asistente (migración 0634) y los chats de Claude (0700), y la bitácora tiene campo «pendiente» (0709) y la escriben Jarvis, chats, Oficina, agente y empresa. La charla de Jarvis vive en sessionStorage, máximo 30 mensajes (src/components/jarvis/almacen.ts:38-55): se pierde al cerrar la pestaña.
- **Qué hacer:** Guardar la charla de Jarvis por perfil y alcance en el mecanismo de charlas existente (requiere ampliar `ambito`), o al menos avisar que no queda guardada. (tamaño mediano, riesgo medio, toca base_de_datos)
- **Refutador:** se sostiene. almacen.ts:21 y 38-55 usa sessionStorage con máximo 30 mensajes. 0634 limita ambito a general o laboratorio y exige perfil solo en laboratorio, así que ampliar requiere cambiar los dos controles de la tabla. Matices: las charlas de /asistente se guardan sin negocio (asistente/charlas.ts:22 y 36), y el «próximo paso por negocio» ya existe también en cerebro_pendientes, con rubro y estado (api/cerebro/pendientes/route.ts:66-152), que el informe omite.

## CER-8 · ya_resuelto

- **Plan:** La memoria de los cuatro negocios (y la futura Empresa) está aislada por rubro.
- **Evidencia:** Con un perfil, src/lib/cerebro/nucleo/armar.ts:213 y 323-324 filtra lo aprendido y la bitácora por rubro y por renglón; conocimiento-servidor.ts:28-34 y jarvis/alcance.ts:95-97 filtran la búsqueda. La pantalla /cerebro y GET /api/cerebro/conocimiento (route.ts:16) son generales y muestran todos los rubros a quien inició sesión. Revisé el código; no lo ejecuté.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** NO se sostiene como estaba. Con un perfil elegido el filtro existe y se usa (armar.ts:211-219 y 323-324; conocimiento-servidor.ts:26-32; alcance.ts:95-97). «ya_resuelto» es demasiado: 1) el chat Claude y Claude Code piden el contexto sin perfil y reciben los cuatro rubros juntos (api/claude/chat/route.ts:197 y api/claude-code/mensaje/route.ts:122); 2) /cerebro y su GET muestran todo, como admite el propio informe (conocimiento/route.ts:16); 3) la futura Empresa no existe como rubro: el tipo de perfil tiene solo los cuatro, así que no hay nada aislado para ella; 4) el núcleo lee las 60 entradas más nuevas de todos los rubros y filtra después (nucleo/contexto-servidor.ts:65), por lo que un rubro con mucho movimiento puede dejar afuera reglas de otro. Los puntos 1 y 2 pueden ser intencionales por ser vistas generales; conviene que lo confirme el dueño.

## CER-9 · parcial

- **Plan:** La prueba de inteligencia es recuperar una decisión vigente, citar su fuente y aplicar su corrección.
- **Evidencia:** Lo archivado sale de la lectura y la fuente se agrega al texto, pero aSecciones (src/lib/cerebro/conocimiento.ts:64-66) descarta la fecha: la búsqueda no puede decir de cuándo es la regla. No encontré una prueba de punta a punta de corrección.
- **Qué hacer:** Incluir la fecha (created_at) junto a la fuente en aSecciones y sumar una prueba de «corregir y recuperar». (tamaño chico, riesgo bajo, toca otro)
- **Refutador:** se sostiene. aSecciones (conocimiento.ts:64-66) agrega la fuente y descarta la fecha. El arreglo queda corto: el contexto que reciben Jarvis, Claude y la Oficina se arma en otra función, lineasAprendido (nucleo/armar.ts:212-219), que no pone ni fuente ni fecha, y su tipo AprendidoNucleo (armar.ts:87-93) tampoco las incluye. Hay que cambiar las dos para que la pieza pueda citar la fuente.

## CER-10 · no_comprobable

- **Plan:** Hay una sola entrada activa en la tabla de conocimiento.
- **Evidencia:** Depende de los datos de cerebro_conocimiento y no consulté la base. El nodo Memoria cuenta e.aprendidos (cerebro/page.tsx y universo-servidor.ts), no mide calidad.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Es un dato de la base y no se consultó. El plan lo menciona en plan-codex-2026-12-23.md:576. Lo único escrito en el repo es viejo: 0 filas al crear la tabla (cerebro/07-estado-verificado.md:109). El nodo Memoria solo cuenta filas sin archivar (universo-servidor.ts:100).

## CER-11 · parcial

- **Plan:** Motor de diseño y marketing (para más adelante): unir promesa, canal, versión de la pieza y público con consultas, captaciones y cierres.
- **Evidencia:** Existe content_pieces y sus intentos de publicación (migración 0206), y src/lib/fuente.ts trata el origen de las consultas. En las migraciones, pieza_id solo aparece en publicaciones (0206) y en ejecuciones de la empresa (0712): no vi una unión entre pieza y captación. El plan mismo lo deja para después.
- **Qué hacer:** ninguna en esta fase. Si sale barato, registrar el id de pieza en el origen de la consulta. (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. No hay unión entre pieza y captación, y el plan lo deja para después (plan-codex-2026-12-23.md:569-575). Faltó nombrar dos bases ya hechas: la tabla content_results tiene pieza_id, alcance, clics y consultas (0206_etapa2_contenido_y_seo.sql:93-102); en src encontré lecturas pero ninguna escritura. Y fuente.ts:81-88 ya guarda el id del anuncio cuando la consulta llega con referral de Meta. El registro mínimo debería partir de ahí.

## Fuera del plan

- src/lib/cerebro/universo-servidor.ts:79 — si hay más de 300 acciones del arnés en 7 días, todas las acciones quedan en null: la actividad de planetas y manos pasa a «sin dato» justo cuando hay más trabajo.
- src/lib/cerebro/universo-servidor.ts:26-34 y 84-91 — los errores de base se tragan sin registro; una tabla o columna rota en producción no deja rastro.

## Lo que sumó el refutador

- La actualización de cada minuto pisa datos buenos: src/components/cerebro/universo-cerebro.tsx:215-222 reemplaza todo el universo con la respuesta nueva. Si esa lectura se pasa de los 2,5 s, llega con 200 y nulls, y los números que se veían pasan a «sin dato». Solo conserva lo anterior si falla la red o la respuesta no es ok. Arreglo: por cada dato, mantener el último valor leído y marcarlo como viejo.
- Un error de base en el ranking se disfraza de ranking vacío: src/lib/oficina/empresa/resultados-servidor.ts:59 devuelve un ranking sin mediciones cuando la consulta falla, sin registrarlo. Hay que resolverlo antes de mostrar ceros en el nodo Empresa (CER-2).
- contar() puede fallar sin dar error: con head:true y un 404 sin cuerpo, supabase-js devuelve error null y count null (node_modules/@supabase/postgrest-js/src/PostgrestBuilder.ts:460-468). Afecta a los nodos Memoria, Jarvis, Claude, Campañas, Plantillas y Redes (universo-servidor.ts:100-107).
- El contexto común no lleva fuente ni fecha de lo aprendido (src/lib/cerebro/nucleo/armar.ts:87-93 y 212-219), aunque el plan pide citar la fuente de la decisión vigente. El informe solo miró la búsqueda.
- El nodo Arnés da «sin dato» si falta leer un solo rubro, aunque los otros tres se hayan leído (src/lib/cerebro/universo.ts:355-358). La migración 0710:37-38 carga las cuatro filas, así que si aparece así es porque falló la lectura o falta una fila.
