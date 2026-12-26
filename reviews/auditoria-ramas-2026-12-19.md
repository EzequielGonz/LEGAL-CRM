# Auditoría de ramas sin integrar · 19/12

Un auditor por rama grande y un verificador con otro modelo; las ramas viejas, con el modelo barato. Solo lectura.

## claude-panel/20261216-fbccab

**Veredicto:** integrar

Solo documentación (2 commits, +26 líneas): una entrada del 16/12 en cerebro/08-pendientes-y-plan.md con el diagnóstico de por qué no sale nada en Marketing y la elección del dueño de la opción B, y un archivo nuevo cerebro/conversaciones/2026-12-16.md. No toca código, migraciones ni tests.

**Ya en main:** no. Ninguno de los dos archivos tiene esa entrada en main (el de conversaciones ni existe). Main sumó 2 commits desde el punto de unión, todos en src/ y tests/, sin tocar cerebro/, así que no hay conflicto.

- [bajo] cerebro/08-pendientes-y-plan.md: La entrada dice que la opción B quedó como propuesta 5da84d4c en la base y que no envía nada hasta que el dueño apriete el botón. No se pudo comprobar esa propuesta desde acá (solo lectura, sin base). Hay que verificar en la base que siga pendiente y que la campaña 13/12-14/12 siga pausada antes de dar el texto por vigente.
- [bajo] cerebro/08-pendientes-y-plan.md: La opción B choca con la orden 15 (04/12: todo primer mensaje de Marketing con PDF personalizado). El texto lo explica y dice que el dueño eligió B, pero conviene que ORDENES.md y cerebro/02-ordenes-vigentes.md se actualicen para que no queden dos órdenes contradictorias. La rama no los toca.
- [bajo] cerebro/conversaciones/2026-12-16.md: Las reglas del proyecto piden mensajes textuales del dueño con datos tapados. Este archivo es una reconstrucción del contexto, no una transcripción, y lo reconoce. Es aceptable, pero no cumple del todo la convención.
- [bajo] cerebro/08-pendientes-y-plan.md: Trae cifras de la campaña (173 contactos, 159 sin analizar, 14 listos, 19 fallos) y nombres de plantillas. No hay datos personales de prospectos. La línea "actualizado" del encabezado sigue en 20/11/2026.

**Qué rescatar:** Todo. Se puede integrar tal cual, con fast-forward o merge limpio sin conflictos. Después conviene actualizar ORDENES.md y 02-ordenes-vigentes.md con la opción B para cerrar la contradicción con la orden 15. Cambiar la plantilla de la campaña en la base sigue siendo decisión del dueño y no depende de este merge.

## claude-panel/20261216-fbccab

**Veredicto:** integrar

Solo documentación: 2 commits con +26 líneas y 0 borradas. Suma una entrada del 16/12 en cerebro/08-pendientes-y-plan.md que explica por qué no sale nada en Marketing, plantea las opciones A y B y registra que el dueño eligió la B. También crea cerebro/conversaciones/2026-12-16.md. No toca código, migraciones ni tests.

**Ya en main:** No. Lo comprobé con la API de comparación: la rama va 2 commits adelante y 2 atrás. Main no tiene la entrada del 16/12 y en cerebro/conversaciones/ de main el último archivo es 2026-12-12.md. Los 2 commits de main tocan solo src/ y tests/ (28 archivos) y no rozan cerebro/, así que el merge sale limpio. No es fast-forward porque main avanzó: hace falta un merge o un rebase.

- [medio] ORDENES.md: Confirmado y lo subo de bajo a medio. La orden 15 sigue igual en main: «Sin PDF no sale el mensaje». ORDENES.md manda sobre todo y se carga sola en cada sesión. Si se integra la rama sin tocar ORDENES.md ni cerebro/02-ordenes-vigentes.md, los próximos agentes van a seguir la orden 15 y no la opción B, y pueden volver a poner mkt_propuesta_pdf en campañas de base cargada. No frena el merge, pero hay que actualizar esos dos archivos en el mismo paso.
- [bajo] cerebro/conversaciones/2026-12-16.md: Confirmado y agrego algo. El archivo es una reconstrucción y lo dice. Además, la elección de la opción B, que es lo que cambia una orden vigente, no quedó registrada con las palabras del dueño en ninguna parte: ni acá ni en 08. Para pisar la orden 15 conviene sumar su mensaje textual, con datos tapados.
- [bajo] cerebro/08-pendientes-y-plan.md: Confirmado, pero no se puede verificar desde acá porque es solo lectura y sin base. El texto da por hecho que hay una propuesta 5da84d4c pendiente y que la campaña «13/12/2026 - 14/12/2026» sigue pausada. Antes de tomarlo como vigente hay que comprobarlo en la base: pasaron 3 días y en main entraron cambios de campañas y pausas de Meta (src/lib/campaigns.ts, campanas-pausa-meta.test.ts).
- [bajo] cerebro/08-pendientes-y-plan.md: Confirmado y sin impacto. Trae cifras agregadas y nombres de plantillas, sin datos personales de prospectos ni claves. La línea «actualizado» del encabezado sigue en 20/11/2026 06:15 y no se actualizó.

**Qué rescatar:** Todo. Corrijo dos cosas de la auditoría original: no es fast-forward sino merge limpio, porque main avanzó 2 commits en src/ y tests/; y el riesgo de la orden 15 lo subo a medio. En el mismo paso del merge hay que actualizar ORDENES.md (orden 15) y cerebro/02-ordenes-vigentes.md con la opción B, y guardar el mensaje textual del dueño en conversaciones. Antes de tomar el texto como vigente, verificar en la base que la propuesta 5da84d4c siga pendiente y la campaña pausada. Aplicar la propuesta o reanudar la campaña sigue siendo decisión del dueño.

## claude/wizardly-fermi-7gul13

**Veredicto:** rescatar_partes

Es el motor propio de redes de las 4 marcas: reels en 3D con personaje, voz edge-tts, música y revisión automática, más carruseles, posts e historias. Trae la tarea diaria, la guía, las series, el calendario del 11 al 24/12, el aprendizaje medido con Metricool, el kit de marca (tokens y logos), publicar.py, que aloja las piezas en las landings y arma programar.json, y el informe SEO local de las 4 landings. Tiene dos días producidos: 11/12, ya publicado, y 19/12, con 24 entradas armadas pero sin programar por el 403 del push.

**Ya en main:** No. Ni `docs/redes/diario/`, ni `cerebro/26-redes-motor-diario.md`, ni `.claude/referencias/redes/kit/`, ni `docs/seo/INFORME-2026-12-10.md` existen en main (comprobado con el árbol de main del 17/12). En main solo está la fábrica vieja, `.claude/referencias/redes/herramientas/reels/`, que el dueño rechazó el 29/11, y AHORA.md de main todavía dice «no producir». Las conversaciones del 10 y 11/12 sí están en main, en otra versión. La rama no tiene base común con main: va 65 commits adelante y 696 atrás.

- [alto] cerebro/AHORA.md, cerebro/mapa-*/graph.json, GRAPH_REPORT.md, cerebro/conversaciones/2026-12-1*.md: Integrarla tal cual pisa el cerebro y los mapas de Graphify de main (696 commits más nuevos). Esos archivos no se integran: se rehacen a mano y se regeneran los mapas.
- [medio] docs/redes/diario/publicar.py: Hace commit y push directo a main de las 4 landings. Guarda antes un respaldo de main, como pide la regla 11. Tiene rutas absolutas /home/user/... y deja escrito un Claude-Session de otra sesión en el pie del commit.
- [medio] docs/redes/diario/publicar.py: Verifica las URL con la API de Firecrawl. Manda «Bearer x» y la clave la pone el proxy, así que no hay clave en el código. Pero Firecrawl puede ser pago: hay que confirmar que esté autorizado o cambiarlo por un curl propio.
- [medio] docs/redes/diario/motor/reel/assets-cc0/**, fuentes/, vendor/: Muchos binarios (texturas y modelos de Poly Haven, HDRI, fuentes, three.js) que agrandan el repo. Son CC0, pero conviene bajarlos con bajar_polyhaven.py en vez de guardarlos en git.
- [bajo] docs/redes/diario/2026-12-19/programar.json: Las 24 entradas son para hoy, 19/12, desde las 09:30. Los mp4 y png no están subidos a las landings (las URL no responden), así que hay que volver a producir y alojar, o correr las fechas. Programarlas sin piezas falla en Metricool.
- [bajo] .10x/*, cerebro/traspaso-sesion-*.md: Notas de trabajo y traspasos de sesión ya viejos. No aportan a main.
- [bajo] motor/reel.py: La voz es edge-tts y la transcripción es faster-whisper, las dos gratis. No hay OpenAI, Gemini ni claves en el código.

**Qué rescatar:** Copiar a main como carpetas nuevas, sin conflicto: docs/redes/diario/ completo (BRIEF, TAREA-DIARIA, SERIES, CALENDARIO, APRENDIZAJE, validar_plan.py, publicar.py y la carpeta motor/ con reel.py, estaticos.py, sonido.py, lote_reels.py, revisar_reel.py, GUIONES, ESTATICOS y TRASPASO); los planes revisados 2026-12-11/12/19 (plan.json, con las normas ya verificadas en Infoleg) y programar.json del 19/12 como plantilla; .claude/referencias/redes/kit/ (tokens.json, brand-tokens.css, brand-kit); cerebro/26-redes-motor-diario.md; docs/seo/INFORME-2026-12-10.md; .claude/skills/kocos-crm-contexto/HISTORIA-2026-10.md. Revisar a mano los cambios chicos de marcas.md, direccion-de-arte.md, las SKILL.md de kocos-* y las líneas de ORDENES.md, DUENO.md, 08 y herramientas.md (órdenes del 10 y 11/12: 2 reels por marca por día, programar en Metricool sin pedir OK, trato en masculino) y volver a aplicarlos sobre main. Lo viejo y descartable: los cambios a AHORA, mapas, bitácora y conversaciones, .10x/ y los traspasos. Los assets-cc0 conviene sacarlos de git y bajarlos con el script. La fábrica vieja de main (herramientas/reels) queda reemplazada y se archiva, no se borra.

## claude-panel/movimiento-aplicado-1212

**Veredicto:** rescatar_partes

Pasada de movimiento del 12/12: DESIGN.md (578 líneas), hoja nueva movimiento.css con tokens --mv-* (120 a 240 ms, 480 ms solo para llenados), componente Movimiento (IntersectionObserver, cascadas con tope), pausa con pestaña oculta y esfera del Cerebro, y retoques en unas 30 hojas CSS. Además trae en el último commit una pantalla de inicio de /claude (saludo, pestañas, barra lateral, ruta /api/claude/seguir) que no es de movimiento.

**Ya en main:** Parcial. Main no tiene nada de --mv-*, DESIGN.md, movimiento.css ni movimiento.tsx. Sí tiene su propio motion.css (tokens --m-ease, entrada de 170 ms solo en primera carga) y, desde el 12/12, una base de estilos unida (17 hojas a 12, reglas sin uso archivadas en src/app/archivo-estilos, «panel que sirva, no decoración»). El inicio de /claude ya existe en main (inicio-claude.tsx e inicio.ts), pero con otra versión (137 y 277 líneas de diferencia).

- [alto] src/app/*.css (panel, vidrio, vivo, premium, panel-premium, renovacion, chats-campanas), layout.tsx: Chocan 9 archivos al fusionar con main. Main unió y archivó esas hojas, así que la rama retoca reglas que ya no existen o cambiaron de lugar. Además estilo-2211.css fue borrado en main (pasó a retoque.css) y la rama lo modifica. Fusionar tal cual revive CSS archivado.
- [alto] src/components/claude/inicio-claude.tsx, chat-claude.tsx, agente-claude.tsx, src/lib/claude/inicio.ts: Choque de código entre la pantalla de inicio de /claude de la rama y la que ya está en main. Al fusionar se pisaría trabajo más nuevo de main. Va aparte de movimiento: no se debe traer.
- [medio] src/app/api/claude/uso/route.ts: Suma el campo cuentas con uso de Claude, Gemini y la Oficina. Es solo lectura, con requireSession y sin pago, pero depende de armarCuentas en el inicio.ts de la rama, que choca con main. Esto y /api/claude/seguir (también con requireSession) salen con el inicio de /claude, no con movimiento.
- [medio] src/app/movimiento.css y motion.css: Dos familias de tokens a la vez: la rama pisa por alias (--m-ease, --d-curva, --vv-*) con html:root. Sumar capa encima de capa va contra la orden 16 de main (sin sumar capa capa capa). La entrada en cada navegación (240 ms) revierte la decisión de main de 170 ms solo en primera carga; el dueño se había quejado de que se sacaron animaciones, así que hay que decidir cuál rige antes de aplicar.
- [medio] src/components/ui/movimiento.tsx, src/lib/primera-carga.ts: Observer global sobre selectores amplios (div con rounded-xl y border). Con tantas hojas movidas en main, el selector puede marcar piezas que ya no existen o dejar en opacity 0 lo que no se marca bien. Hay rescate a 2,5 s, pero hay que probarlo en Preview, que comparte base con producción.
- [bajo] DESIGN.md: Dice «implementado y sin publicar» y que el dueño delegó la aprobación. Las claves, rubros y pagos no se tocan. No hay migraciones ni claves en el código. Sin riesgo de pago ni de borrado.

**Qué rescatar:** No fusionar la rama. Copiar a mano sobre la base nueva de main, en este orden:
1) Tokens --mv-* (duraciones 120/160/200/240 ms, 480 ms solo para barras, anillos y cifras con dato; curvas llega, suave, recorre, se-va, resorte contenido 1.2; distancias 2/6/8 px; presión .97 y .985; pasos 30/20/60 ms). Ponerlos en motion.css de main o reemplazar sus --m-*, sin crear otra hoja ni alias con html:root.
2) Bloque prefers-reduced-motion que apaga distancias, escalas y cascadas y deja un fundido de 120 ms, más la regla html[data-oculto] que pausa todas las animaciones con la pestaña oculta (con el script SCRIPT_VISIBILIDAD de src/lib/movimiento.ts). Es barato y no choca.
3) Pausa de la esfera del Cerebro (requestAnimationFrame) fuera de pantalla y con pestaña oculta, y quitar las animaciones sin función: nubes, círculos flotantes y 70 partículas con animación propia (cerebro/centro.css, vivo.css, jarvis-vivo.css). Primero verificar en main si ya se hizo.
4) Reglas de oficio del DESIGN.md §4 y §5: solo transform/opacity, nada de filter blur en títulos, esqueletos con translate en vez de background-position, brillo del botón de ingreso una sola pasada, resorte solo en piezas chicas, tope de bucles por pantalla.
5) src/lib/movimiento.ts (cascadas con tope: 5 tarjetas, 7 filas, menos de 400 ms) con su prueba tests/unitarias/movimiento-1212.test.ts, y el componente Movimiento (un solo IntersectionObserver, sin JS todo queda visible). Aplicarlo solo si el dueño confirma que quiere entrada en cada navegación; si no, dejar la de 170 ms de main.
6) DESIGN.md como documento de referencia, no como fuente que manda sobre ORDENES.md.
No rescatar: el commit 31b91f02 (inicio de /claude, pestañas, barra lateral, /api/claude/seguir y cuentas en /api/claude/uso), porque main ya tiene su propia versión; ni los retoques en panel.css, vidrio.css, vivo.css, premium.css, panel-premium.css, renovacion.css, chats-campanas.css y estilo-2211.css (hojas archivadas o unidas en main).

## claude/llave-captura-1796485921

**Veredicto:** integrar_con_arreglos

Llave de captura de solo mirar para que Claude saque fotos del panel: src/lib/acceso/captura.ts nuevo, cambios en middleware, session y autorizacion, y env.example.

**Ya en main:** No. src/lib/acceso/captura.ts no existe en main y main no menciona captura en middleware.ts.

- [alto] src/middleware.ts: Toca el middleware de acceso; hay que revisar que no abra rutas privadas y que cada ruta siga llamando requireSession.
- [alto] src/lib/acceso/captura.ts: Credencial nueva para el acceso de Claude al panel. Revisar que la clave venga solo de variables de entorno y que no quede en el repo.

**Qué rescatar:** Todo el mecanismo de llave de captura, despues de revision de seguridad y de correr pruebas.

## claude/llave-captura-ajuste-1796486718

**Veredicto:** archivar

Ajuste de la llave de captura (captura.ts y su prueba) y mensajes del dueño del 05/12.

**Ya en main:** No. captura.ts no esta en main.

- [alto] src/lib/acceso/captura.ts: Mismo riesgo que llave-captura: codigo de acceso sin integrar en main. Es una version intermedia de la misma funcion.

**Qué rescatar:** Nada por separado; si se integra la llave, usar la version final de llave-captura y no esta.

## claude/oficina-disparo-1796478269

**Veredicto:** rescatar_partes

Mezcla grande: llave de captura, video de tareas de la Oficina (route, video.ts, menu-video.ts, video-tarea.tsx), cambios en middleware, sesion, autorizacion, asistente/catalogo y CSS.

**Ya en main:** Parcial. video.ts, video-tarea.tsx y la ruta de video son identicos a main. Falta captura.ts, y middleware, session, autorizacion y tarea-oficina difieren de main.

- [alto] src/middleware.ts: Mezcla cambios de acceso con cambios de video. Integrarla entera mezcla dos temas y puede romper el acceso.
- [medio] src/lib/acceso/autorizacion.ts: Difiere de main; revisar antes de cualquier integracion.

**Qué rescatar:** Lo de captura (igual que llave-captura, con revision). El video ya esta en main, asi que no hace falta traerlo de nuevo.

## claude/oficina-video-arreglo-1796495927

**Veredicto:** archivar

Arreglos del video de la Oficina: marco 16:9, cajas Donde y Que se propone, y ajustes en servidor.ts, video.ts y el CSS.

**Ya en main:** Si, en gran parte. video.ts y video-tarea.tsx son identicos a main (mismo blob). Solo difieren la ruta de video, servidor.ts, oficina.css y la prueba.

- [bajo] src/lib/oficina/servidor.ts: Difiere de main; comparar antes de dar por cubierto.

**Qué rescatar:** Verificar en main servidor.ts y oficina.css; si faltan los arreglos del marco, traer solo esas lineas.

## claude/oficina-video-gemini-1796512918

**Veredicto:** rescatar_partes

Guion del video con razonamiento bajo (el minimo no lo acepta el modelo) en src/lib/oficina/servidor.ts, mas notas del dueño.

**Ya en main:** Parcial. servidor.ts difiere de main; no hay certeza de que el cambio de razonamiento bajo este ya en main (el PR #106 aparece en la rama pulido).

- [bajo] src/lib/oficina/servidor.ts: Cambio chico sobre llamada al modelo; verificar que el resto del archivo no retroceda.

**Qué rescatar:** Solo el ajuste de razonamiento bajo en la llamada al guion, si main todavia no lo tiene.

## claude/oficina-video-pulido-1796514427

**Veredicto:** rescatar_partes

Pulido de diseno del video y la lista en celular: video-tarea.tsx, oficina.css, cerebro.css y mensajes del dueño.

**Ya en main:** Si en video-tarea.tsx (mismo blob que main). oficina.css y cerebro.css difieren de main.

- [bajo] src/app/cerebro/cerebro.css: Toca CSS de otra pantalla; cambiarlo sin mirar puede mover el Cerebro.

**Qué rescatar:** Revisar oficina.css (dorado, toques de 44 px) contra main y traer solo lo que falte. cerebro.css solo si el dueño lo pidio.

## claude/oficina-video-real-1796488982

**Veredicto:** archivar

Video de la pantalla real del panel: ruta de video, video-tarea.tsx, menu-video.ts, video.ts, next.config.mjs, middleware, catalogo y CSS.

**Ya en main:** Parcial. Ruta, video.ts y video-tarea.tsx estan en main con el mismo contenido. Difieren next.config.mjs, middleware.ts, tarea-oficina.tsx y catalogo.ts.

- [medio] next.config.mjs: Cambio de configuracion de build; revisar antes de integrar.
- [alto] src/middleware.ts: Cambio de acceso mezclado con video.

**Qué rescatar:** Nada que no este ya en main o en la rama de captura; revisar next.config.mjs solo si se necesita.

## claude/eloquent-bell-qs1wy4

**Veredicto:** rescatar_partes

Validador de Marketing, cambios en agentes (contrato.ts, ai-agent/agent.ts), CLAUDE.md, pendientes, historia y conversaciones del 04 y 05/12.

**Ya en main:** Parcial. contrato.ts y el test validador-marketing-0412 son identicos a main. ai-agent/agent.ts difiere de main (es un archivo de 75 KB).

- [medio] src/lib/ai-agent/agent.ts: Codigo del agente que difiere de main; no hay garantia de que sea mejora. Revisar con sus pruebas antes de tomar algo.
- [bajo] CLAUDE.md: Cambia las instrucciones del proyecto; main es la referencia.

**Qué rescatar:** Revisar el diff de src/lib/ai-agent/agent.ts contra main; el resto ya esta en main o es cerebro viejo.

## claude/practical-knuth-uz0f4b

**Veredicto:** archivar

Propuesta en PDF para Marketing (pdf.ts, reglas.ts, servicio.ts, muestra PDF), test, plus cambios en campaigns.ts, leads.ts, whatsapp/client.ts, package.json y package-lock.

**Ya en main:** Si para el nucleo: pdf.ts, reglas.ts, servicio.ts, test y la muestra PDF son identicos a main. Difieren campaigns.ts, leads.ts, whatsapp/client.ts, plantillas/catalogo.ts, package.json y lock.

- [medio] package.json: Cambio de dependencias; si se integra sin mirar, puede romper el build o sumar paquetes no pedidos.
- [medio] src/lib/whatsapp/client.ts: Toca el cliente de WhatsApp; no se mezcla sin revisar sus pruebas.

**Qué rescatar:** Nada del nucleo (ya en main). Revisar package.json y whatsapp/client.ts solo si se necesita algo de ellos.

## claude/reglas-aparte-1796488684

**Veredicto:** archivar

Borra ORVIAN y Orven por pedido del dueño, saca AutosMix, Fisica y Trading de los informes y actualiza DUENO.md y la conversacion del 05/12.

**Ya en main:** Parcial. DUENO.md en main no menciona ORVIAN, por lo que el borrado ya parece estar hecho o no aplica. El resto es cerebro.

- [bajo] cerebro/DUENO.md: Perfil del dueño; cualquier cambio tiene que venir de sus propias palabras.

**Qué rescatar:** Nada de codigo. Solo confirmar con el dueño si ORVIAN, AutosMix, Fisica y Trading siguen vigentes.

## claude/cerebro-reglas-1796488465

**Veredicto:** archivar

Notas de cerebro: AHORA.md, DUENO.md, conversacion del 05/12 y regla del dueño sobre cambios con menu.

**Ya en main:** Parcial. Son notas del cerebro; main tiene la misma linea de trabajo con archivos mas nuevos.

- [bajo] cerebro/DUENO.md: Podria pisar preferencias del dueño mas nuevas si se integra.

**Qué rescatar:** Nada. Las reglas del dueño ya estan en main.

## claude/cerebro-autos-179647673314366

**Veredicto:** archivar

Notas de cerebro sobre Autos y el mensaje del dueño del 04 y 05/12; AHORA.md y conversaciones.

**Ya en main:** Parcial. Son notas de cerebro, main esta mas adelante.

- [bajo] cerebro/AHORA.md: Estado de frentes; puede estar desactualizado frente a main.

**Qué rescatar:** Nada.

## claude/beautiful-feynman-9vligl

**Veredicto:** rescatar_partes

Cerebro: area de ingenieria nueva, bitacora y conversacion del 05/12.

**Ya en main:** No para cerebro/areas/ingenieria.md, que no existe en main; el resto es bitacora.

- [bajo] cerebro/bitacora.md: Bitacora de sesion; no es codigo.

**Qué rescatar:** cerebro/areas/ingenieria.md si el dueño quiere esa area; el resto archivar.

## claude/carpetas-crm-1796477261

**Veredicto:** archivar

ORDENES.md (carpetas del CRM en artefactos) y conversacion del 05/12.

**Ya en main:** Parcial. ORDENES.md es la hoja viva; main ya la tiene con versiones posteriores.

- [medio] ORDENES.md: Es la orden de mayor jerarquia del proyecto; pisarla con una version vieja cambiaria reglas vigentes.

**Qué rescatar:** Revisar si la regla de carpetas de artefactos ya esta en ORDENES.md de main; si no, agregarla a mano.

## claude/conversaciones-0512-1796477003

**Veredicto:** archivar

ORDENES.md, CLAUDE.md y conversacion del 05/12 (orden de artefactos y respaldo de main).

**Ya en main:** Parcial. Son los mismos cambios de ORDENES y CLAUDE que ya aparecen en main con el respaldo de main.

- [medio] CLAUDE.md: Instrucciones del proyecto; no debe pisarse por una rama vieja.

**Qué rescatar:** Nada; las reglas ya estan en main.

## claude/conversaciones-1796477603

**Veredicto:** archivar

Solo conversacion del 05/12 (mensajes de carpetas y paginas).

**Ya en main:** Parcial. Es el mismo registro de conversacion.


**Qué rescatar:** Nada.

## claude/conversacion-0512-1796489295

**Veredicto:** archivar

Solo conversacion del 05/12 (mensaje de prueba de arranque).

**Ya en main:** Parcial. Registro de conversacion.


**Qué rescatar:** Nada.

## claude/charming-fermi-r5hues

**Veredicto:** archivar

Checkpoint para retomar en otra sesion (29/11 y 04/12): herramientas.md y traspaso.

**Ya en main:** Parcial. Son notas de traspaso viejas; main tiene el cerebro actual.


**Qué rescatar:** Nada; herramientas.md de main es el vigente.

## claude/charming-franklin-ipitl8

**Veredicto:** archivar

Registro del 11/12 (clave de Claude cargada en Vercel, vinculacion hecha) en conversaciones/2026-12-11.md.

**Ya en main:** Si. main tiene cerebro/conversaciones/2026-12-11.md (204 KB), mas completo que el de la rama.


**Qué rescatar:** Nada. Nota: el registro de la clave de Vercel no contiene la clave; solo el estado.

## claude/eloquent-bell-qs1wy4-oficina-video-arreglo-2

**Veredicto:** archivar

Un commit de la Oficina (video de cambios y plan B); ademas de la rama oficina-video-arreglo-2 que la sigue.

**Ya en main:** Parcial, la version final esta en oficina-video-arreglo-1796495927 y en main.


**Qué rescatar:** Nada.

## oficina-video-arreglo-2

**Veredicto:** archivar

Un commit: video de cambios que termina a tiempo y plan B (4 archivos, 707 commits atras de main).

**Ya en main:** Parcial. Las versiones finales de video estan en main (ver oficina-video-arreglo-1796495927).


**Qué rescatar:** Nada.

## claude-panel/diseno-movimiento-1212

**Veredicto:** rescatar_partes

DESIGN.md: gramatica de movimiento premium y plan del edificio con 1.001 agentes; el commit de agente con Sonnet y conectores quedo en esta rama segun el log local (no verificado con la API).

**Ya en main:** No verificado. La API de GitHub dice 1 commit adelante y 169 atras con 1 archivo cambiado.

- [bajo] DESIGN.md: Documento de diseño de movimiento; revisar que no contradiga las reglas del proyecto (diseno-panel.md).

**Qué rescatar:** DESIGN.md de movimiento, si el dueño quiere esa guia. Revisar lo de agentes antes de tomarlo.

## claude/sweet-carson-rlq97z

**Veredicto:** archivar

Llamada al captado publicada: plantillas de recordatorio (4 rubros) en docs/llamada-captado/plantillas-recordatorio-llamada.json y menu de dia en AHORA.md.

**Ya en main:** Si. El JSON de plantillas es identico a main (mismo blob). AHORA.md es cerebro.


**Qué rescatar:** Nada.

## claude-panel/movimiento-aplicado-1212

**Veredicto:** rescatar_partes

Pasada de movimiento del 12/12: DESIGN.md (578 líneas), movimiento.css con tokens --mv-* y alias sobre los viejos, componente Movimiento (IntersectionObserver + MutationObserver, rescate por tiempo), pausa con pestaña oculta, pausa de la esfera del Cerebro y retoques en unas 30 hojas. El commit 31b91f02 suma además otra pantalla de inicio de /claude (pestañas, barra lateral, /api/claude/seguir y `cuentas` en /api/claude/uso). Va 6 commits adelante y 158 atrás de main.

**Ya en main:** Parcial. Main no tiene --mv-*, DESIGN.md, movimiento.css, movimiento.tsx, lib/movimiento.ts, lateral-claude, pestanas-claude, /api/claude/seguir ni claude/inicio.css. Sí tiene su motion.css (--m-*, entrada de 170 ms solo con html[data-primera]) y la unificación de estilos del 12/12 (17 hojas a 12, reglas sin uso en src/app/archivo-estilos). Corrección: panel.css, vidrio.css, vivo.css, premium.css, panel-premium.css, renovacion.css y chats-campanas.css siguen vivas en main; solo se archivaron sus reglas sin uso. La que sí se borró es estilo-2211.css. Main ya tiene su propio inicio de /claude (inicio-claude.tsx e inicio.ts de ea2dfc3e y cdc0589d), sin armarCuentas. Además, main archivó la esfera vieja del Cerebro: escena-cerebro.tsx y centro.css pasaron a src/components/cerebro/archivo/, y la vista viva ahora es universo-escena.tsx.

- [alto] src/app/{panel,vidrio,vivo,premium,panel-premium,renovacion,chats-campanas}.css, estilo-2211.css, layout.tsx: Confirmado con git merge-tree: 13 choques en total, 9 de estilos y layout. estilo-2211.css choca porque main lo borró y la rama lo modifica: si se resuelve mal, vuelve a la base con 176 líneas. Corrección: las otras siete hojas no están archivadas enteras, siguen en main; el choque viene de que main las unió y les sacó reglas. Fusionar a ciegas puede devolver reglas archivadas a las hojas.
- [alto] src/components/cerebro/archivo/escena-cerebro.tsx, src/components/cerebro/archivo/centro.css: La auditoría no lo vio. Git detecta que main movió esos archivos a archivo/ y aplica los cambios de la rama ahí sin avisar: no hay choque. La pausa de la esfera y la quietud de partículas y nubes terminan en código archivado y no tocan nada vivo. El Cerebro vivo de main es universo-escena.tsx, que no tiene esa pausa.
- [alto] src/components/claude/inicio-claude.tsx, chat-claude.tsx, agente/agente-claude.tsx, src/lib/claude/inicio.ts: Confirmado: los cuatro chocan, dos porque ambos lados agregaron el mismo archivo. Main tiene otra versión de la pantalla de /claude. No se trae.
- [medio] tests/unitarias/diseno-emil-1112.test.ts: La auditoría no lo vio. La rama afloja la guarda de diseño #10: sube el tope de 180 a 240 ms, quita la exigencia de html[data-primera] en las entradas y pasa a exigir que la lista de chats NO use data-primera. Choca con la regla de que las pruebas de diseño no pueden empeorar. Solo vale si el dueño elige entrada en cada navegación.
- [medio] src/app/movimiento.css, src/app/motion.css, src/lib/primera-carga.ts: Confirmado: html:root redirige --m-ease, --d-curva, --vv-*, --d-t-* y --d-escalon a --mv-*. Es otra capa encima de motion.css, y primera-carga.ts sube DURACION_ENTRADA_MS a 240 con entrada en cada navegación. Contradice la decisión de main (170 ms, solo en la primera carga). Hay que decidir cuál rige antes de aplicar.
- [medio] src/components/ui/movimiento.tsx: Confirmado a medias. Hay un MutationObserver sobre body (se corta después de una ventana) y un rescate por tiempo que solo revela lo que está a la vista; si no hay IntersectionObserver o se pidió reducir movimiento, no marca nada. Lo marcado fuera de la vista depende del observador. Hay que probarlo en Preview, que comparte base con producción.
- [bajo] src/app/api/claude/seguir/route.ts, src/app/api/claude/uso/route.ts: Confirmado: las dos llaman a requireSession, son de solo lectura y no generan gasto. /seguir devuelve la bitácora común con rubro_id de todos los perfiles, pero es la pantalla de /claude del dueño. Depende de armarCuentas, que main no tiene. Sale con el commit 31b91f02, no con el movimiento.
- [bajo] DESIGN.md: Sin claves, migraciones, pagos ni borrados. Dice «implementado y sin publicar» y habla de una aprobación delegada: es solo un documento de referencia y no manda sobre ORDENES.md.

**Qué rescatar:** No fusionar. Copiar a mano sobre main:
1) Tokens --mv-* (120/160/200/240 ms y 480 ms solo para llenados con dato; curvas; distancias 2/6/8 px; presión .97/.985; pasos 30/20/60 ms), metidos en motion.css o reemplazando sus --m-*, sin hoja nueva ni alias con html:root.
2) prefers-reduced-motion con fundido de 120 ms, la regla html[data-oculto] y SCRIPT_VISIBILIDAD de src/lib/movimiento.ts. Es barato y no choca.
3) Corregido: la pausa de la esfera y los cambios de centro.css NO se copian tal cual, porque en main esos archivos están archivados. Aplicar la idea (pausar requestAnimationFrame fuera de pantalla y con la pestaña oculta) en universo-escena.tsx después de mirar cómo anima, y revisar jarvis-vivo.css y vivo.css de main para sacar las animaciones que no cumplen función.
4) Reglas de oficio del DESIGN.md §4 y §5: solo transform/opacity, nada de blur en títulos, esqueletos con translate, brillo de una sola pasada, resorte solo en piezas chicas, tope de bucles.
5) movimiento.ts (cascadas con tope) con movimiento-1212.test.ts, y el componente Movimiento, solo si el dueño confirma entrada en cada navegación. En ese caso se ajusta diseno-emil-1112.test.ts como cambio decidido; si no, queda la entrada de 170 ms de main y la guarda #10 sin tocar.
6) DESIGN.md como referencia, por debajo de ORDENES.md.
No rescatar: el commit 31b91f02 (inicio de /claude, pestañas, barra lateral, /seguir y cuentas en /uso), los retoques en las hojas que chocan, estilo-2211.css ni los cambios sobre escena-cerebro.tsx y centro.css.

## claude/wizardly-fermi-7gul13

**Veredicto:** rescatar_partes

Motor propio de redes de las 4 marcas, todo en carpetas nuevas. Trae reels 3D con personaje, voz edge-tts, música y revisión automática con faster-whisper, más estáticos, tarea diaria, series, calendario, aprendizaje con Metricool y kit de marca. Trae también `publicar.py` y el informe SEO. No toca `src/`, `supabase/` ni tests: 0 cambios, 241 archivos nuevos y 25 modificados (casi todo cerebro), sin borrados. Está comprobado en el diff. Corrección al original: el 11/12 solo quedó programado, con los 24 ids en estado PENDING; no hay evidencia de que haya salido publicado. Las URL del 11/12 responden 200. El 19/12 está producido pero sin alojar, y sus URL dan 404.

**Ya en main:** No, y se confirma. En origin/main no existen `docs/redes/diario/`, `cerebro/26-redes-motor-diario.md`, `.claude/referencias/redes/kit/` ni `docs/seo/INFORME-2026-12-10.md`. Main solo tiene la fábrica vieja (`herramientas/reels`) y su fila Redes de AHORA.md sigue diciendo «No producir». Corrección: la rama SÍ tiene base común con main (c964fe38, 05/12). No es «sin base común». Va 65 commits adelante y 696 atrás, y un merge de prueba (`git merge-tree`) da conflictos en 14 archivos: ORDENES.md, DUENO.md, 08-pendientes, herramientas.md, conversaciones 10 y 11/12 (add/add), `.10x/handoff.md` y `.10x/status.md` (add/add, main también tiene `.10x`) y los mapas de Graphify. AHORA.md auto-fusiona, o sea que no se pisa a mano, pero la fila Redes de la rama reemplazaría la de main con texto viejo del 19/12.

- [alto] ORDENES.md (reglas 16 y 17 de la rama): Choque de numeración y de fondo. Main ya usa 16 («Panel que sirva») y 17 («Acelerador»), y la regla 11 de main dice textual que Metricool es «solo con pedido u OK». La rama agrega una regla 16 de redes diarias y una 17 de SEO, y dice «se programa en Metricool sin pedir OK». Esa orden del dueño solo aparece en la versión de la rama de `conversaciones/2026-12-11.md` (líneas 361 y 365). La versión de main, de 2346 líneas, no la tiene. Hay que renumerar y reconciliar con la 11 y con la 17 de main, que ya dice que el contenido no depende del «este sí». Si esto no se hace, quedan dos órdenes contradictorias sobre Metricool.
- [alto] cerebro/AHORA.md, cerebro/mapa-*/graph.*, GRAPH_REPORT.md, cerebro/conversaciones/2026-12-1*.md, .10x/*: Confirmado y precisado. Estos archivos no se integran: se rehace a mano la fila Redes de AHORA, se regeneran los mapas, y no se sobreescriben las conversaciones de main, que son más completas. Las conversaciones de la rama pueden aportar solo el mensaje del 11/12 sobre Metricool, copiado textual y con datos tapados. Los mapas pesan unos 11 MB en la rama.
- [medio] docs/redes/diario/publicar.py: Confirmado. Hace respaldo y push directo a main de las 4 landings, que son otros repos con deploy automático en producción. Un push por día dispara 4 deploys y suma unos 11 MB de mp4 más PNG por marca y por día a repos de producción. Corrección: no pushea al CRM; la propia tarea prohíbe tocar main del CRM. Tiene rutas fijas `/home/user/...` y `/root/.ccr/ca-bundle.crt`. El pie del commit trae «Co-Authored-By: Claude Opus 5.5» y un Claude-Session fijo, `session_01FuLgniE5…`, que no es el de esta sesión. Antes de usarlo hay que parametrizar rutas, quitar el pie fijo y sacar el `checkout -B diario-redes origin/main`, que pisa la rama local.
- [medio] docs/redes/diario/publicar.py (desde_afuera): Confirmado: llama a `api.firecrawl.dev` con «Bearer x» y la clave la pone el proxy, así que no hay clave en el código. Solo corre si Vercel da 403, pero depende del proxy de esta nube y puede ser pago. Hay que confirmar la autorización o cambiarlo por un chequeo propio. Si el 403 de Vercel pasa a ser permanente, la espera de 60 vueltas de 20 s puede quedar colgada.
- [medio] docs/redes/diario/2026-12-19/programar.json y 2026-12-11/programar.json: Confirmado y ampliado. Las 24 entradas del 19/12 son para hoy, de 09:30 a 20:30, con `autoPublish:true`, y las URL del 19/12 dan 404. Programarlas sin piezas falla, o peor, publica contra URL rotas. Además estos JSON traen el WhatsApp de cada marca (`wa.me/549…`) en `firstCommentText`, aunque `publicar.py` dice que no se guarda en archivos, y el INFORME 19/12 afirma que `programar.json` «no va en este commit», pero sí está en la rama. Las 4 marcas son los 4 números públicos de las landings; el riesgo es de política, no de fuga. Conviene guardar solo la plantilla, sin el número.
- [medio] docs/redes/diario/2026-12-19/plan.json (vita-1219-r2) e INFORME 19/12: Corrección a «normas ya verificadas». El propio INFORME deja abierta una duda: Ramiro es «repartidor en moto» y la ley 27.802 trata como independientes a los repartidores de plataformas, que podrían no tener ART. Está anotado como pendiente para `SERIES.md`. Es contenido legal de VITA que no debería publicarse sin resolver. Las normas fueron verificadas con JurisprudenciaARG por los guionistas y el revisor, no por mí.
- [medio] docs/redes/diario/motor/reel/assets-cc0/**, fuentes/, vendor/: Confirmado. El motor pesa unos 24,8 MB (assets-cc0 22 MB, fuentes 1,9 MB, three.js 0,8 MB) de los 39,5 MB nuevos de la rama. Todo es CC0 u OFL/MIT, con `LICENCIAS.md` y `LICENSE-three.txt`. Matiz: `bajar_polyhaven.py` ya existe, pero exige pasarle la lista de modelos y cielos por argumento, aunque `registro.json` los tiene anotados. Sacarlos de git obliga a que la tarea diaria tenga salida a `api.polyhaven.com`, que hoy anda, y a guardar la lista. Alternativa más simple: dejarlos, porque 22 MB no es un problema grave.
- [bajo] docs/redes/diario/motor/reel.py, sonido.py, revisar_reel.py: Confirmado: no hay OpenAI, Gemini, ElevenLabs ni claves; hay edge-tts y faster-whisper, gratis. Matiz: edge-tts usa el servicio en línea de Microsoft Edge, sin contrato ni garantía de continuidad. TAREA-DIARIA gasta además 5 subagentes de primer nivel por día, que consumen cupo de Claude. No es dinero ni se cobra aparte, pero conviene que los dueños lo sepan.
- [bajo] .10x/*, cerebro/traspaso-sesion-2026-12-1*.md: Confirmado que no aportan. Corrección: `.10x/handoff.md` y `status.md` chocan con los de main, así que hay que excluirlos del todo, no solo ignorarlos. Los 3 traspasos del 10 y 11/12 son opcionales.

**Qué rescatar:** Se mantiene «rescatar_partes». Se copian como carpetas nuevas, sin conflicto: `docs/redes/diario/` (BRIEF, SERIES, CALENDARIO, TAREA-DIARIA, APRENDIZAJE, validar_plan.py y `motor/` entero), `.claude/referencias/redes/kit/`, `cerebro/26-redes-motor-diario.md`, `docs/seo/INFORME-2026-12-10.md` y `.claude/skills/kocos-crm-contexto/HISTORIA-2026-10.md`. Del 11/12 sirve el plan y el `programadas.json` como registro. Los planes del 12 y el 19/12 son plantilla; el 12/12 ya pasó. Antes de copiar: sacar el WhatsApp y el número de `programar.json`, y decidir qué hacer con `publicar.py` (parametrizar rutas, quitar el pie fijo de commit, confirmar o reemplazar Firecrawl). No se integran: AHORA, mapas, bitácora, conversaciones, `.10x/` ni traspasos. Hay que reescribir a mano, sobre main, estos cambios: la regla de redes (renumerada y reconciliada con la 11 y la 17 de main), las líneas de DUENO, 08 y herramientas.md, los cambios chicos de `marcas.md`, `direccion-de-arte.md` y las SKILL de kocos-*. Falta resolver el caso de Ramiro (VITA) antes de reutilizar ese plan. La fábrica vieja `herramientas/reels` se archiva, no se borra. Antes de reactivar la tarea diaria, los dueños tienen que darle push a los 5 repos y confirmar que Metricool sin OK sigue vigente. Nada de esto lo toqué: auditoría de solo lectura, sin push, sin base ni Vercel.

## codex/panel-conectado-preview

**Veredicto:** rescatar_partes

Un solo commit de Codex (13/12) que toca 63 archivos. Trae: un centro de trabajo en /perfiles con búsqueda en la memoria y en el mapa de Graphify (ruta nueva /api/cerebro/central); muestra quién cerró cada captación y si ya se derivó; suma botones «con IA» que abren un pedido editable en Jarvis; agrega a «Pensar juntos» del chat de Claude una sugerencia paga de OpenAI; y deja una vista previa de solo lectura atada al nombre de la rama.

**Ya en main:** No. Ninguno de sus archivos nuevos está en main (openai*.ts, centro-trabajo, cerebro/central, inbox/atencion, traspaso, acceso/preview). La rama está 1 adelante y 4 atrás de main. Con git merge-tree se combina sin conflictos.

- [critico] src/lib/claude/openai-servidor.ts: Llama a la API de OpenAI desde el panel (gpt-4.1-mini/nano, /v1/responses). Ese pago no está autorizado. El propio env.example lo anuncia como «de pago, factura separada, sin tope mensual del panel» y el gasto no pasa por el presupuesto del panel. Hoy solo se enciende si alguien carga OPENAI_API_KEY en Vercel, pero el código queda listo para gastar. Hay que sacarlo entero: openai.ts, openai-servidor.ts, el bloque consultaOpenAI y sugerirOpenAI de src/app/api/claude/chat/route.ts, el botón «Enviar con OpenAI» y la fila OpenAI de conexiones en chat-claude.tsx, el valor «openai» de PasoColaboracion en colaboracion.ts, avisoOpenAI en inicio-servidor.ts, las variables de env.example y tests/unitarias/claude-openai.test.ts.
- [medio] tests/unitarias/menus-paleta-tutorial.test.ts: Rompe 1 prueba de 2097. La paleta suma /perfiles#central y la prueba «paleta: pantallas y acciones son las del perfil activo» no tiene esa dirección en su lista permitida. Se arregla agregándola a la lista o cambiando el href. Los dos typecheck (app y tests) pasan.
- [medio] src/app/api/cerebro/central/route.ts: Tiene requireSession y bloquea claves y datos personales, pero con perfil null («Todos los negocios») junta en una sola lista la bitácora y las notas de memoria de los cuatro rubros. Se ve desde /perfiles, fuera de cualquier perfil, y roza la regla de rubros separados. Conviene exigir un perfil o que lo confirmen los dueños.
- [medio] src/lib/acceso/preview.ts: El modo de solo lectura en el middleware depende del nombre exacto de la rama. En producción no hace nada y queda como código muerto. En la preview deja pasar cualquier GET, y la preview comparte base y líneas con producción: no revisé si algún GET dispara Gemini o Claude, así que podría generar gasto.
- [bajo] src/components/acceso/pin-login-form.tsx: Cambia el diseño del ingreso (saca Paralaje y Cartel animado) y reemplaza el encabezado de /perfiles por CentroTrabajo. Es una decisión de diseño que no pidieron los dueños. Las pruebas diseno-guardas pasan.
- [bajo] src/app/api/claude/chat/route.ts: Además de lo de OpenAI, cambia cuándo se muestra el paso «Armó una propuesta» y agrega una señal de corte combinada. Hay que volver a probar el flujo de «Pensar juntos» con Gemini después de sacar OpenAI.

**Qué rescatar:** 1) Quién cerró la captación: responsablesDeCaptacion (filtra por rubro_id), src/lib/inbox/atencion.ts y su uso en ficha-section, captados y resumen/lista. 2) AyudaChat (pedido editable a Jarvis que no envía nada ni cambia estados) y la limpieza de campos en ficha-actions. 3) Del chat de Claude: el escape de < y > en las propuestas, la instrucción de ignorar órdenes dentro de los borradores y la mejora que evita una llamada paga después de que el dueño corta. 4) Las referencias de Graphify por turno en contextoDelCerebro (vinculos.ts, indice-servidor.ts), con sus pruebas. 5) Si los dueños lo aprueban, CentroTrabajo y /api/cerebro/central, exigiendo un perfil. Descartar todo lo de OpenAI y preview.ts/middleware. Antes de integrar, arreglar la prueba de la paleta.

Cómo lo revisé: comparé contra main con git diff y la API de GitHub. En una copia temporal hice npm ci, typecheck y pruebas unitarias: 2096 de 2097 pasan. Borré la copia al terminar. No modifiqué nada del repo ni toqué la base o Vercel. Herramientas: Bash (git, gh, npm, tsc, tsx). No usé skills ni conectores.

## codex/panel-conectado-preview

**Veredicto:** rescatar_partes

Un solo commit de Codex (63 archivos, 984386c). Trae un centro de trabajo en /perfiles con búsqueda en memoria y mapa (ruta nueva /api/cerebro/central), quién cerró cada captación, botones «con IA» que arman un pedido editable para Jarvis, una sugerencia paga de OpenAI en «Pensar juntos» y una vista previa de solo lectura atada al nombre de la rama.

**Ya en main:** No. Verificado: openai.ts, openai-servidor.ts, atencion.ts, central/route.ts, centro-trabajo.tsx, traspaso.ts y preview.ts no existen en main. La rama está 1 adelante y 4 atrás; git merge-tree la combina sin conflictos.

- [critico] src/lib/claude/openai-servidor.ts: CONFIRMADO. Llama a https://api.openai.com/v1/responses (gpt-4.1-mini/nano), pago no autorizado. No pasa por el presupuesto del panel (no importa nada de presupuesto) y env.example lo admite: «sin tope mensual del panel». Matiz que corrige la auditoría: hoy no gasta nada porque exige OPENAI_API_KEY en Vercel y además un clic explícito en «Enviar con OpenAI» (incluirOpenAI===true, modo juntos, Gemini propuso). El filtro de datos personales (impedimentoOpenAI) es bastante estricto y no manda la propuesta de Gemini ni el contexto del panel. Igual no debe entrar: es código listo para gastar fuera de la orden de pagos. Sacar openai.ts, openai-servidor.ts, el bloque consultaOpenAI/sugerirOpenAI y el paso «openai» de chat/route.ts, el botón y la fila de conexiones en chat-claude.tsx, avisoOpenAI en inicio-servidor.ts, el valor «openai» de PasoColaboracion, las variables de env.example y claude-openai.test.ts.
- [medio] tests/unitarias/menus-paleta-tutorial.test.ts: CONFIRMADO por lectura (no corrí la suite). La paleta suma href «/perfiles#central» en paleta-busqueda.ts y la prueba de la línea 50 solo admite «/perfiles» entre otras direcciones; fallaría. Se arregla ampliando la lista o cambiando el href.
- [bajo] src/app/api/cerebro/central/route.ts: RECLASIFICADO de medio a bajo. Con perfil null junta bitácora y notas de todos los rubros, pero main ya hace lo mismo sin filtro: /cerebro/page.tsx usa leerBitacora(10) y inicio-servidor usa leerBitacora(40). Tiene requireSession, valida el perfil, limita el texto a 320, rechaza claves y datos personales, no manda nada a un modelo y no guarda la consulta. Con perfil sí filtra por rubro (bitácora y memoria). Alcanza con confirmar con los dueños que «Todo el panel» es aceptable en /perfiles.
- [bajo] src/lib/acceso/preview.ts: RECLASIFICADO de medio a bajo. El modo solo lectura corre en middleware solo si VERCEL_ENV=preview y la rama coincide; en producción es código muerto, y de paso corta con 403 los POST/PUT/DELETE y los latidos/webhooks/tick. Revisé los GET de /api/*: ninguno dispara generación paga (/api/claude/modelos solo lista modelos; los demás leen). Lo que sí sigue valiendo: la preview lee la base de producción. Se saca con el resto de la preview; hay que quitar también el uso de esPreviewPanel en perfiles/page.tsx (prop beta).
- [bajo] src/components/acceso/pin-login-form.tsx: CONFIRMADO. Saca Paralaje, Cartel y el logo con trazo del ingreso y el encabezado animado de /perfiles. Es un cambio de diseño que los dueños no pidieron en este alcance; revisar contra cerebro/diseno-panel.md antes de aceptar.
- [bajo] src/app/api/claude/chat/route.ts: CONFIRMADO. Además de OpenAI: «Armó una propuesta» pasa a mostrarse solo si Gemini devolvió texto, se agrega una señal de corte combinada (cancelacion.abort en cancel()) y la consulta de Graphify por turno. Las mejoras de corte son rescatables, pero hay que rehacer el flujo de «Pensar juntos» con Gemini sin la parte de OpenAI y volver a probarlo.

**Qué rescatar:** 1) Quién cerró la captación: responsablesDeCaptacion (filtra por rubro_id y tolera la falta de revoked_at) y src/lib/inbox/atencion.ts, con su uso en ficha-section, captados y resumen/lista, y atencion-chat.test.ts. 2) AyudaChat (pedido editable a Jarvis sin ids personales, que no envía ni cambia estados) y la limpieza de campos en ficha-actions. 3) Del chat de Claude: escape de < y > en las propuestas, instrucción de ignorar órdenes dentro de borradores, y la señal de corte que evita una llamada paga tras cortar el dueño. 4) Referencias de Graphify por turno (vinculos.ts, indice-servidor.ts, contexto-servidor.ts) con central.test.ts. 5) Si los dueños lo aprueban, CentroTrabajo y /api/cerebro/central, idealmente exigiendo un perfil. Descartar todo lo de OpenAI y preview.ts con su gancho en middleware. Antes de integrar, arreglar la prueba de la paleta. Límite de esta verificación: leí el código y el diff; no corrí typecheck ni la suite (el 2096/2097 de la auditoría original no lo reproduje)."

