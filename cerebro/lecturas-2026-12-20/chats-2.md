# Pedidos del dueño, qué hizo el sistema y qué quedó a medias (solo lectura, al 20/12/2026)

**Fuentes leídas.** `cerebro/OBJETIVO.md` y Supabase (proyecto enhgkeqiqcuwafsedaza, solo SELECT):
- `asistente_charlas`: 12 charlas.
- `asistente_charla_mensajes`: 64 mensajes.
- `asistente_acciones`: 68 acciones.
- `bandeja_claude`: 70 filas.
- `cerebro_ordenes`: 69.
- `cerebro_pendientes`: 16.
- `cerebro_preguntas`: 1.
- `cerebro_conocimiento`: 3.
- `cerebro_informes`: 2.
- Tablas `oficina_empresa_*`.
- Aparte, `claude_mensajes` (el chat de Claude del panel), porque el pedido dice "todo chat".

**Límites de esta lectura.**
- No leí `ORDENES.md`, `cerebro/conversaciones/`, ni los chats de Codex ni de OpenCode. Son fuentes que faltan para el prompt de arranque.
- Las tablas de Jarvis solo tienen mensajes desde el 22/11. Todo lo anterior (hasta el 19/11 según las notas) no está en la base.
- El Jarvis de esas tablas es de las pantallas generales. No vi el chat de Jarvis por perfil, salvo una charla del Laboratorio.
- Los conteos de "veces repetido" son lo que se ve en estas tablas. El dueño probablemente lo pidió más veces fuera de acá.
- Datos tapados: no incluyo nombres de prospectos, teléfonos ni mails. Un token de GitHub pegado en el chat quedó fuera del informe.

## 1. Tabla de pedidos

Los números de pedido están en el orden de la tabla.

| # | Fecha | Área | Cita textual | Pedido | Veces | ¿Se hizo? |
|---|---|---|---|---|---|---|
| 1 | 22/11 | Jarvis / datos | «Pq en el cerebro dice 12mil y pico de prospectos y vos me tiras 9 mil y pico» | Que las cifras de Jarvis y del Cerebro coincidan | 1 | NO. Jarvis explicó la diferencia (bases activas contra histórico), pero no unificó nada. |
| 2 | 22/11 y 25/11 | Cerebro | «quiero responder las preguntas del cerebro» (23/11). Orden del 25/11: «el cerebro no deja responder preguntas, es 0 funcional. quiero que el mismo aprenda, que clickee y haga un informe del panel…» | Poder responder las preguntas del Cerebro. Que aprenda solo, entre a internet y haga informes. | 2 | NO. Jarvis solo preguntó "¿de qué perfil?". La tarea del 25/11 se descartó el 27/11 como "tarea vieja". Hay 16 pendientes del Cerebro abiertos desde el 11/12 y solo 1 pregunta en `cerebro_preguntas`. |
| 3 | 25/11 | Seguridad entre rubros | Alerta del Cerebro: «Retenidos de Jurídico visibles en los otros rubros… no ejecutes nada hasta que yo te lo confirme» | Que los retenidos guarden el perfil y no se vean entre rubros | 1 | NO. La tarea a Claude se descartó. No hay evidencia de que se haya aplicado. |
| 4 | 27/11 | Panel / auditoría | «analiza el panel completo, busca fallas, bugs, errores de diseño, de código, de carga, de funcionamiento, accesibilidad… usalo como si fuese tuyo» | Auditoría completa | 3 (27/11, 30/11 y 13/12 en versión de auditoría con tareas) | PARCIAL. Hubo auditoría: 298 hallazgos, 1 crítico, 31 graves, 27 de 32 arreglados y publicados. Las 7 tareas de código del 13/12 que el directorio aprobó terminaron archivadas sin cambios (ver sección 3). |
| 5 | 27/11 | Laboratorio de bots | «¿Cómo viene el bot de este perfil? ¿Qué versiones hay y qué me conviene probar?» | Estado del bot por perfil | 1 | SÍ. Jurídico 39/100, v2 vigente, propuesta de una v3. |
| 6 | 5/12 | Plantillas Meta | «Tengo un archivo JSON que contiene plantillas de meta pero para los 4 rubros» | Cargar y clasificar 8 plantillas de recordatorio de llamada | 1 | SÍ en el análisis (Jarvis clasificó las 8 plantillas). No hay constancia de que se hayan subido a Meta. |
| 7 | 5/12 | Rediseño (pedidos "arena 50") | Menús y Ctrl+K, Hoy compacto, modo tutorial. «Panel clásico oscuro». | Especificar esas pantallas y el tutorial | 1 por pieza | PARCIAL. Quedaron como especificación (en el texto de la tarea dice «Nada implementado, probado ni publicado todavía»). No hay evidencia de que se hayan programado. |
| 8 | 5/12 y 20/12 | Diseño / entrada | 5/12: «Entrada 3D del panel en lugar de la lámpara». OBJETIVO 20/12: «el inicio 3D que hablamos: súper fluido» | Entrada 3D con estilo propio | 2 o más | CONTRADICTORIO. El 11/12 se cerró la tarea diciendo que ya estaba hecha y publicada en main. El 20/12 el dueño la vuelve a pedir como objetivo. |
| 9 | 5/12 | Bots | «Regla para que el bot marque "captado" solo con prueba» | Captado solo con prueba (pidió o aceptó la llamada) | 1, más "mejorá el bot de captación" por 4 rubros | PARCIAL. Hay borradores de Gemini. Dos se aceptaron como listos (Jurídico y Marketing). Los otros dos se archivaron sin repaso. |
| 10 | 5/12 | Redes y SEO | Muestras de contenido, SEO/landing y reactivar fríos para los 4 rubros | 12 piezas (3 por rubro) | 1 pedido x 4 rubros | NO / PARCIAL. De las 12 piezas, 9 se archivaron el 11/12 como "borrador de Gemini sin repasar". Quedaron listas SEO VITA y Reactivar fríos de VITA y Marketing. Nada publicado. |
| 11 | 10/12 | Informes | «toda la base de inteligencia de entrenamiento de bots fue mejorando?» y «tiene que ser rubro por rubro, hay que poder generar informes sobre la base principal de todo el panel» | Informe por rubro y uno general | 2 | PARCIAL. Jarvis explicó la mejora (puntajes 38 a 46 sobre 100). Hay 2 informes semanales en `cerebro_informes` (11/12, versiones 1 y 2). Nunca generó los 4 informes por rubro ni el general. |
| 12 | 10/12 | VITA líneas | «la unica linea que hoy esta activa en vita que lleguen y envie mensajes por ahi, hasta corregirlo» y «la linea activa CIVIL de VITA tiene un problema, solucionarlo» | Dejar una sola línea activa y arreglar CIVIL | 2 | PARCIAL. La primera quedó como borrador de análisis. La segunda sigue **pendiente desde el 10/12** en la bandeja. |
| 13 | 11/12 | Gemini | «poder cargar creditos a gemini, con autorizacion nuestra» | Circuito de recarga autorizada | 1 | NO. Solo borrador de "billetera predictiva". |
| 14 | 11/12 | Claude / API | «por que no me deja ejecutar una tarea por que no tiene creditos supuestamente claude en powershell si es la api» | Que Claude Code ande con la API | 4 en el día | PARCIAL. Jarvis dio instrucciones de PowerShell. "listo ya esta operativo" (11/12). Luego: «por que en code, no sigue???? y me corta». |
| 15 | 11/12 | Claude Code en el panel | «terminemos de poner code aca», «te doy acceso a github como conector, y a vercel y a supabase, asi tambien ejecutas vos» | Claude Code dentro del panel | 3 o más | PARCIAL. Quedó "operativo" y el 12/12 pidió que corra. Falla de variable en otras partes del panel y cortes de sesión. |
| 16 | 11/12 | Ventas | «Registrar ventas cerradas de otra forma» | Nuevo flujo de ventas cerradas | 1 (pendiente del Cerebro) | NO. Delegado, sin resultado. |
| 17 | 11/12 | Panel | «Ajustes del panel del 19/11 (archivar prospectos): siguen sin publicar» | Publicar archivar prospectos | 1 | NO. Sigue "delegado" desde el 11/12. |
| 18 | 12/12 | Marketing líneas | «hay 5 lineas de marketing la cual las quiero desactivar/sacar» | Que aparezca 1 sola línea | 4 mensajes | PARCIAL. Hay una respuesta y el dueño dice "ahí prendí panel". No hay constancia de que se corrigió. |
| 19 | 12/12 y 20/12 | Oficina y Edificio | 12/12: «hay que agregar personal, al menos 100 agentes mas en el edificio y 30 personas mas en la oficina. siempre el edificio seria la estructura central…». 20/12: «La Oficina y el Edificio tienen que ser iguales… 1 millón de agentes» | Edificio de agentes y oficina como mismo mundo, muy específicos | 3 o más | PARCIAL. En la base hay 201 cargos (166 edificio, 35 oficina). Funcionan solo 15 tareas (ver sección 4). La unión de los dos mundos NO está hecha. |
| 20 | 13/12 | Cerebro / arnés | «El arnes… es para que entiendas todo el panel… Solo jarvis no, es una conexion de ABSOLUTAMENTE TODO el panel» | Contexto compartido y aprendizaje diario | 2 (13/12 y OBJETIVO 20/12) | NO. La tarea sigue **pendiente**. |
| 21 | 16/12 | Campañas Marketing | «revisa el perfil de marketing y fijate por que no se lanzan las campañas. reanuda la ultima y vas a ver que se pausa por falta de analisis» y «si pero los fallidos aparece por que no hay analisis» | Arreglar el flujo Marketing: que se mande sin análisis o que el análisis se haga | 4 mensajes | NO. Jarvis reanudó (164 personas) y terminó en `failed_send` con "el análisis del negocio no está listo". Primero dijo que estaba pausada, luego "corriendo", luego admitió que fue una suposición. Nunca se arregló la causa. |
| 22 | 16/12 y 17/12 | Campañas / pausas | «las campañas tambien de vita y coberturas medicas se pausan por fallas de meta, que no se pausen, que sigan enviando mensajes». 17/12: «pero antes estaba hecho asi, no se frenaba a cada rato», «no podes implentarlo vos», «entonces necesito que cada vez que se pausen las actives». | Que solo la calidad baja confirmada de la línea pause una campaña | 6 mensajes, más orden del Cerebro y 4 tareas duplicadas | NO. De 4 tareas, 1 se descartó el 16/12 y 3 quedaron **en "espera de permiso"** desde el 17/12. Jarvis no puede tocar código ni reanudar solo. |
| 23 | 16/12 | Jarvis | «borra eso por favor no es lo que te pedi» | Borrar una tarea mal creada | 1 (más el 13/12 «Archivar una campaña» con error) | NO. Jarvis respondió que no tenía el identificador. Otra acción del 13/12 falló con "Falta el perfil". |
| 24 | 17/12 | Marketing | «por que no llegan los mensajes entrantes a marketing» | Diagnóstico | 1 | NO. La respuesta guardada es solo "Esto es lo que encontré en la memoria:", sin contenido. |
| 25 | 19/12 | Regla 131049 | Orden 23: el rechazo 131049 de Meta no frena ni pausa nada, se reintenta a los 4 días, con tope de 100 por perfil | Regla nueva | 1 | PARCIAL. Hay informe de diagnóstico y matriz de pruebas. La implementación figura "en programación". |
| 26 | 20/12 | Todo | `OBJETIVO.md`: panel con inicio 3D, decisiones a un costado, chat de IA con muchos modelos, Claude Code desde el panel, Jarvis con control real, empresa autónoma aparte | Visión final | 20/12 | NO. Es el objetivo, no un estado. |

Los pedidos 7, 9, 10 y 16 a 18 ya figuran en la tabla anterior como pendientes; no los repito.

## 2. Lo que SÍ funcionó
- Jarvis prepara campañas en borrador. Son unas 15 ejecutadas entre octubre y diciembre, que no envían nada.
- Jarvis edita el bot ("cambio_agente"): unas 14 ejecutadas, con opción de deshacer.
- Jarvis crea y asigna roles de bot y operaciones del panel (calendario, menú, ficha de conocimiento).
- Persistencia de charlas del asistente (20/11): publicada.
- Entrada 3D: el 11/12 se dio por hecha y publicada en main.
- Auditoría del 27/11 al 5/12: 27 de los 32 hallazgos críticos y graves arreglados.
- El recontacto automático corrió el 19/12 (50 personas en cada rubro: VITA, Marketing y Coberturas).

## 3. Lo que salió mal
1. **Aprobado no significa hecho.** El 13/12 el directorio aprobó 7 tareas de código de auditoría. Las 6 que corrieron terminaron "archivadas, el agente no propuso cambios; paré al llegar al tope de USD 0.22". Costaron USD 0.65 de Claude y no dejaron ningún cambio. Las otras 5 quedaron en cola por falta de cupo.
2. **El dueño repite y el sistema no escala.** El pedido de las pausas de campañas se repitió en 6 mensajes y 4 tareas duplicadas. Todas terminaron esperando un "Aprobar" que nadie dio, o descartadas.
3. **Jarvis no puede ejecutar.** Dice "yo nunca toco el código". No puede borrar una tarea sin identificador. No puede reanudar de fondo. Todo termina en la Bandeja, y la Bandeja necesita que alguien diga "ok" en una sesión externa.
4. **Jarvis afirmó cosas falsas y las corrigió después.** Dijo "la campaña está pausada", después "ya salió", y admitió "fue una suposición". El dueño tuvo que insistir 4 veces. También explicó con seguridad la diferencia 12 mil contra 9 mil sin resolverla.
5. **La Oficina y el Cerebro están apagados.** `oficina_empresa_config.encendida = false`. La mayoría de las órdenes del motor del Cerebro (unas 47 de 69) se rechazaron con "La autonomía de la empresa está apagada para este rubro". Una de Marketing (19/12) figura "rechazada" aunque el directorio votó 3 de 3 a favor.
6. **Falta de cupo de Claude.** El tope mensual de Claude (USD 30) estaba al 94,4% el 16/12 y 96% después. El 13/12 las tareas decían "Claude necesita USD 0.40 y hoy quedan USD 0.03". Seis tareas esperaron cupo y no se movieron.
7. **Mucho borrador de Gemini sin repasar.** Unas 25 tareas de la bandeja son borradores de Gemini. 11 se archivaron el 11/12 como "borrador sin repasar". Los 12 pedidos de contenido y SEO del 5/12 casi no produjeron algo publicable.
8. **Pedidos que reaparecen como "hechos".** La entrada 3D (hecha el 11/12, vuelta a pedir el 20/12) y el paquete del Cerebro (descartado como "ya hecho" el 11/12, vuelto a pedir el 13/12 y el 20/12).
9. **Cerebro sin preguntas respondidas.** 16 pendientes abiertos desde el 11/12 (5 son del dueño). Una sola fila en `cerebro_preguntas`, con una respuesta vacía.
10. **Datos de prueba mezclados con producción.** Hay tareas "PRUEBA AUDITORÍA 27/11" en la bandeja, 2 notas de prueba en `cerebro_conocimiento` y un feriado de prueba en 2027.
11. **Riesgo de seguridad.** El 11/12 el dueño pegó un token de GitHub en el chat de Claude del panel (`claude_mensajes`). Conviene rotarlo y sacarlo de la base.
12. **Duplicados de líneas.** Marketing aparece con 5 líneas cuando es 1. Eso rompe la asignación de plantillas y el lanzamiento.
13. **Los errores de Meta frenan todo.** Las campañas de VITA y Coberturas se pausan por calidad, pago o desconexión. La orden del dueño es que solo la calidad baja confirmada pause.

## 4. Qué hace hoy de verdad la Oficina
- **Estructura (`oficina_empresa_*`).**
  - 6 pisos: Landing y SEO, Panel, Redes, Cerebro, Diseño y preferencias, Dirección.
  - 28 roles (5 por piso, 4 en Redes y en Dirección).
  - 201 cargos activos: **166 son del "edificio"** (32 de Claude Opus que deciden, 134 de Claude Sonnet especialistas) y **35 son de la "oficina"** (28 de Gemini Flash y 7 de Claude Haiku, de apoyo).
- **Tareas.** Hay 15 en total, todas del 12 y 13/12. No hay ninguna más reciente.

| Estado | Cantidad | De qué |
|---|---|---|
| Entregadas | 3 | Análisis: 9 mensajes retenidos de VITA, 7 respuestas de IA con error, y el CI sin pruebas (C8). Las tres son informes, no código. |
| Archivadas | 6 | Código de auditoría. Cada una paró en USD 0.22 sin proponer cambios. |
| En cola | 6 | Cinco de código/análisis de auditoría y una de diseño. Esperan cupo de Claude. |

- **Turnos.** 10 turnos, todos terminados (4 desde el panel y 6 por cron), con 15 tareas asignadas y 3 entregadas. Gasto total aproximado: USD 1.21 (Gemini 0.02 y Claude 1.19).
- **Votos y ejecuciones.** 1 ejecución real (`entregar_informe`, el 13/12) con 3 votos de auditores a favor, que pidieron un retoque no bloqueante.
- **Registro.** 71 eventos entre el 12/12 y el 13/12 más una "pausa" el 17/12.
- **Configuración.** `encendida = false`. Presupuesto mensual de USD 5 para Gemini y USD 30 para Claude. Tope por tarea USD 0.40. 2 tareas por turno.
- **Arranques desde el panel.** Hay 21: 15 quedaron "sin_disparador" (25 al 30/11), 3 "disparado" (10 al 13/12), 3 "terminado".
- **Conclusión.** La Oficina hoy produce un puñado de informes cortos. Las tareas de código no entregan, por tope de costo y falta de cupo. Está apagada. "El millón de agentes" no existe: hay 201 cargos escritos en una tabla y 15 tareas que se movieron en dos días.

## 5. Para el prompt de arranque (conclusiones útiles)
- Lo que más pide el dueño y menos recibe: que la ejecución real llegue sin aprobaciones intermedias (pausas de campañas, arreglo de líneas, Claude Code dentro del panel) y que lo ya hecho no se vuelva a pedir.
- Antes de decir "hecho", comprobar en la base y con la versión publicada. Separar especificado, implementado, probado, publicado y habilitado.
- Pedir las cosas una sola vez: el dueño ya repitió 4 a 6 veces cada pedido de campañas y líneas.
- La Oficina necesita tres cosas antes de escalar: subir el tope por tarea y el cupo de Claude (o repartir las tareas chicas a Gemini y Haiku), encenderla, y que el "aprobado" del directorio se traduzca en un cambio real en una rama.
- Rotar el token de GitHub pegado en el chat.

**Memoria.** Nada nuevo para guardar. Los hechos de este informe salen de la base y de `OBJETIVO.md`, no de la memoria. La nota sobre muchos subagentes con roles específicos (19/12) coincide con el pedido del 20/12.