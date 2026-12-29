# pruebas

De los 9 casos de la página 26, 8 tienen cobertura parcial y uno (publicación y retorno) no tiene prueba; ninguno valida en un navegador lo que una persona hace en la interfaz. La revisión automática corre tipos, tipos de pruebas, lint y unitarias; integración, velocidad y evals quedan afuera. Por lectura del código, en HEAD (52824a84) la base de integración no se puede preparar: hay un arreglo sin commitear en el árbol, que no es mío. Varias pruebas en verde miran funciones o pantallas que la aplicación ya no usa. No corrí ninguna prueba (no hay tsx instalado y no se pueden levantar servidores).

## PRU-1 · confirmado

- **Plan:** «La revisión automática actual comprueba tipos, estilo y pruebas unitarias. El despliegue compila.»
- **Evidencia:** .github/workflows/verificar.yml:40-48 corre npm ci, typecheck, test:tipos, lint y npm test; package.json:11 limita npm test a tests/unitarias. Las líneas 1-3 aclaran que compila Vercel (package.json:7, next build). Integración, tests/velocidad y tests/evals no corren en CI. Además, los cambios solo de documentos no disparan la revisión (líneas 9-20).
- **Qué hacer:** ninguna sobre la afirmación; sumar integración a CI una vez que PRU-2 esté resuelto (tamaño chico, riesgo bajo, toca otro)
- **Refutador:** se sostiene. verificar.yml corre npm ci, typecheck, test:tipos, lint y npm test (.github/workflows/verificar.yml:40-48) y aclara que compila Vercel (líneas 1-3). package.json:11 limita npm test a tests/unitarias. Falta decir que hay un segundo workflow, aplicar.yml, con otra lista de controles (ver faltantes).

## PRU-2 · falso

- **Plan:** Las pruebas de integración existentes sirven como cobertura (no lo dice el plan).
- **Evidencia:** En HEAD, tests/integracion/sql/00_supabase_minimo.sql no menciona storage ni extensions; supabase/migrations/0500_asistente_y_redes.sql:27 hace insert en storage.buckets y tests/integracion/preparar_base.sh:18 y 28-35 aplica las migraciones con ON_ERROR_STOP=1 sobre postgres:16 (docker-compose.yml:8). No lo ejecuté: es lectura del código. Hay un cambio sin commitear en 00_supabase_minimo.sql (32 líneas, 24/12 23:09 UTC) que apunta a esto; no es mío.
- **Qué hacer:** Revisar y commitear ese cambio, correr tests/integracion/correr.sh y recién ahí contar esos casos como cubiertos (tamaño chico, riesgo medio, toca otro)
- **Refutador:** se sostiene. Se sostiene por lectura; no lo ejecuté. 0500_asistente_y_redes.sql:27 y también 0506_adjuntos_salientes.sql:3 insertan en storage.buckets sin guardia, mientras 0117:161 y 0311:125 sí preguntan con to_regclass. preparar_base.sh:18 usa ON_ERROR_STOP=1. Además 0695:34 crea pg_trgm en el esquema extensions, que la base mínima de HEAD tampoco crea. El cambio sin commitear agrega storage, extensions y search_path, pero nadie comprobó que alcance.

## PRU-3 · parcial

- **Plan:** Caso «PIN y regreso». Cobertura: parcial.
- **Evidencia:** tests/unitarias/ingreso-pin.test.ts:5 y 13 prueban solo largo y limpieza de dígitos; acceso-y-webhooks.test.ts:43-61 prueba PIN en librería y redirección interna; retoque-visual-1012.test.ts:167-174 lee el código fuente (perfiles no monta EntradaInicio). Ninguna prueba importa la ruta de ingreso. La recuperación del foco (src/components/acceso/ingreso-pin.tsx:35), la pérdida de WebGL (:61), el teclado y los destinos activos no se prueban por comportamiento.
- **Qué hacer:** Agregar una prueba de la ruta con PIN correcto y erróneo y un recorrido en navegador (foco, pérdida de WebGL, teclado) (tamaño mediano, riesgo medio, toca permisos)
- **Refutador:** se sostiene. Parcial es correcto. ingreso-pin.tsx:35 (foco) y :61 (webglcontextlost) dicen eso. Ninguna prueba ejecuta la ruta: en tests/unitarias solo aparece como nombre en una lista (asistente-catalogo.test.ts:33). Corrección: elegir el formulario plano sin WebGL, dentro de un marco o con movimiento reducido SÍ se prueba por comportamiento (inicio-politica.test.ts:9-18). Falta la pérdida de WebGL con la escena ya andando. El recorrido sin commitear ingresa por la ruta real (tests/laboratorio/recorrer.cjs:34), pero no está en HEAD ni en CI.

## PRU-4 · parcial

- **Plan:** Caso «Resumen y bandeja». Cobertura: parcial.
- **Evidencia:** tests/integracion/indicadores.int.test.ts:35 (la cifra coincide con su lista) y :59 (no mezcla perfiles), pero fuera de CI. reglas-base-captacion.test.ts:191 solo comprueba que el retorno conserve perfil e indicador. No encontré prueba de que al volver se conserven filtros y borrador, ni de que cambiar un dato actualice juntas la cifra y las filas en pantalla.
- **Qué hacer:** Prueba de interfaz: filtrar, escribir un borrador, salir, volver y cambiar de negocio (tamaño mediano, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. Parcial es correcto. indicadores.int.test.ts:35 y :59 prueban cifra = lista y separación de perfiles, fuera de CI. Faltó citar contactos-y-citas.test.ts:45 (cambiar un filtro conserva el resto) y cifras-revision-0612.test.ts:64 (las rutas limpian las cifras guardadas después de una acción). No encontré prueba del borrador del chat al volver.

## PRU-5 · parcial

- **Plan:** Caso «Recepción». Cobertura: parcial (lo del servidor está casi completo).
- **Evidencia:** tests/unitarias/recepcion-whatsapp-2312.test.ts:48-99 importa los POST reales: falla de canal y cuarentena no confirma, la reentrega no se repite, un corte se reintenta una sola vez y la respuesta vacía no reenvía. marketing-recepcion.test.ts:56 prueba firma y control de duplicados. Falta ver en la interfaz el error de guardado o la entrada en revisión.
- **Qué hacer:** Sumar solo la verificación visible en el panel de la entrada en revisión (tamaño chico, riesgo bajo, toca otro)
- **Refutador:** se sostiene. Parcial es correcto, pero la evidencia está inflada: solo recepcion-whatsapp-2312.test.ts:47-64 usa los POST reales. Las líneas 66-76 prueban leerAntesDeGuardar, 78-85 turnoTrasGuardar y 87-98 chatGuardado/idDeEntrada, que son funciones sueltas. «Lo del servidor está casi completo» es más de lo que se demuestra.

## PRU-6 · parcial

- **Plan:** Caso «Campañas». Cobertura: parcial.
- **Evidencia:** tests/integracion/campanas-envio-seguro.int.test.ts:38-74 prueba tandas simultáneas y reserva sobre una sola campaña (integración, fuera de CI). aceptacion-base-campanas.test.ts:25 solo cuenta personas entre dos campañas. No encontré prueba de dos campañas disputando a la misma persona al enviar, de una baja que llega durante la confirmación ni de la lista de excluidos con su motivo.
- **Qué hacer:** Tres pruebas con red simulada, sin mandar ningún mensaje (tamaño mediano, riesgo alto, toca campanas_o_envios)
- **Refutador:** se sostiene. Parcial es correcto, con tres correcciones. 1) La exclusión por motivo sí se prueba, como cantidades y no como lista de personas (aceptacion-base-campanas.test.ts:12, 25, 37, 50). 2) Hay reglas contra duplicados que corren en CI: campanas-pausa-meta.test.ts:61, antibucle-envios.test.ts:50 y 174, envios-falla-base.test.ts:115. 3) La guarda contra una baja tardía existe (campaigns.ts:557-570 relee la detención antes de llamar a Meta); no encontré prueba de ese tramo. La prueba propuesta «con dos campañas sale una sola copia» no describe la regla de hoy: la reserva es por campaña (0116_etapa1_envios_seguros.sql:113) y lo común entre campañas es el tope de 3 automáticos sin respuesta (contacto/tope.ts:11-16, campaigns.ts:488). Antes de escribirla, la regla la define el dueño, que maneja las campañas.

## PRU-7 · parcial

- **Plan:** Casos «Plantilla y atención» y «Cierre». Cobertura: parcial en los dos.
- **Evidencia:** Plantilla: tests/unitarias/ventana-24h.test.ts, reapertura-plantilla.test.ts y tests/integracion/intervencion-humana.int.test.ts:37-180 cubren ventana y toma manual; no encontré una que elija quién sigue y simule la respuesta. Cierre: captacion-y-atencion.int.test.ts:114 (cierre repetido = un evento y un aviso, fuera de CI). No encontré prueba de «un caso perdido no suma ingreso», ni código con «reasignar» en src.
- **Qué hacer:** Agregar las pruebas de quién sigue y de perdido sin ingreso; confirmar si «reasignar» existe con otro nombre antes de probarlo (tamaño mediano, riesgo medio, toca base_de_datos)
- **Refutador:** se sostiene. Parcial es correcto. Aclaración: captacion-y-atencion.int.test.ts:114 prueba captaciones simultáneas (un evento y un aviso), no el cierre ni la derivación. El resultado posterior está en :218-238 (solo después de derivar y con motivo). La ruta tolera derivar dos veces (api/oportunidades/[id]/route.ts:57), sin prueba que yo haya visto. «Un perdido no suma ingreso» no se puede probar todavía: no encontré una cifra de ingresos por perfil; el único monto que vi es el del presupuesto de Marketing (api/marketing/presupuestos/route.ts:49). Primero hay que definir esa cifra. «Reasign» solo aparece en un comentario (webhooks/process.ts:25).

## PRU-8 · parcial

- **Plan:** Caso «Jarvis». Cobertura: parcial.
- **Evidencia:** Proveedor agotado: tests/unitarias/jarvis-respaldo-2012, ia-credito y jarvis-sin-ia-1112. Fuera de perfil: jarvis-alcance y jarvis-seguridad. Doble confirmación: claude-accion-doble. Borrador: centro-trabajo.test.ts:74-115 (una vez y con vencimiento), pero no dos traspasos seguidos sobre la clave única de src/lib/cerebro/traspaso.ts:39. No encontré prueba de Jarvis con respuesta vacía, datos viejos o relevo. tests/evals/claude-panel evalúa el chat Claude del panel, no Jarvis, y solo tiene una estimación guardada.
- **Qué hacer:** Pruebas con modelo simulado: respuesta vacía, dato vencido, relevo y dos traspasos seguidos (tamaño mediano, riesgo medio, toca bots)
- **Refutador:** se sostiene. El estado parcial se sostiene, pero dos citas están mal. 1) «No encontré prueba de relevo» es falso para la decisión: jarvis-respaldo-2012.test.ts:20-36 prueba cuándo pasa a Claude y que no repita si ya había propuestas guardadas. Falta el relevo de punta a punta. 2) claude-accion-doble.test.ts:60-98 es de las anotaciones del panel de Claude, no de Jarvis. Sí falta la respuesta vacía: motor.ts:828 contesta «Listo.» cuando el modelo no devuelve texto. Los dos traspasos seguidos sobre la clave única (traspaso.ts:24 y 39) tampoco están en centro-trabajo.test.ts:74-116.

## PRU-9 · parcial

- **Plan:** Caso «Diseño y rendimiento». Cobertura: parcial.
- **Evidencia:** diseno-guardas.test.ts, aceptacion-accesibilidad.test.ts y velocidad-1112.test.ts revisan el código fuente (tamaños, foco, movimiento reducido), no la pantalla. tests/velocidad/medir.mjs es manual, sin umbrales y fuera de CI. En package.json no hay herramienta de navegador (playwright ni testing-library). Zoom, textos largos, red lenta y acciones tapadas no tienen prueba.
- **Qué hacer:** Recorrido en navegador contra entorno aislado: dos orientaciones, zoom 200 %, textos largos, red lenta (tamaño grande, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. Parcial es correcto. medir.mjs solo sale con error si faltan variables (tests/velocidad/medir.mjs:15-18) y no tiene umbrales. package.json no trae herramienta de navegador. Matices: velocidad-1112.test.ts:10-25 también prueba funciones puras e inicio-3d.test.ts:25 comprueba el encuadre en las dos orientaciones. En el árbol, sin commitear, ya hay un recorrido con Playwright (tests/laboratorio/recorrer.cjs): conviene revisarlo antes de armar otro.

## PRU-10 · confirmado

- **Plan:** Caso «Publicación y retorno». Cobertura: sin cubrir.
- **Evidencia:** No encontré prueba ni workflow que despliegue una versión de ensayo, detecte la falla y vuelva atrás. Solo se prueba el nombre del respaldo (tests/unitarias/claude-code.test.ts:81-83) y que el arnés lo exija (oficina-empresa-autonoma.test.ts:233).
- **Qué hacer:** Escribir el ensayo manual de vuelta atrás con su planilla de evidencia, en entorno aislado (la Preview comparte base y líneas) (tamaño mediano, riesgo alto, toca otro)
- **Refutador:** se sostiene. claude-code.test.ts:81-83 solo prueba el nombre del respaldo y oficina-empresa-autonoma.test.ts:233-245 que el arnés exija respaldo y controles en verde. Ninguno de los dos workflows despliega un ensayo ni vuelve atrás. La acción es prudente mientras el ensayo no use la Preview, que comparte base y líneas con producción.

## PRU-11 · confirmado

- **Plan:** Hay reglas con pruebas en verde sobre funciones que la aplicación ya no llama (no lo dice el plan).
- **Evidencia:** Sin ningún llamador en src: evidenciaDeCaptacion (src/lib/captacion/evidencia.ts:41, arreglos-2211-evidencia.test.ts:7-42; la regla viva es validarPruebaDeCaptacion, src/lib/ai-agent/agent.ts:1430, probada en captacion-prueba.test.ts); unificarCola (src/lib/hoy/colas.ts:261, hoy-colas.test.ts:45); estadoVisibleDelChat (src/lib/definiciones/estado-chat.ts:36, arreglos-2211-estado-chat.test.ts:23); prioridadesDeInicio (src/lib/inicio.ts:25, inicio-y-nivel.test.ts:14); coherenciaDeTotales (src/lib/definiciones/cifras.ts:66).
- **Qué hacer:** Anotar esas pruebas como código sin uso o pasar el caso a la función viva; no borrar nada (tamaño mediano, riesgo medio, toca otro)
- **Refutador:** se sostiene. Busqué llamadas en src y no hay para evidenciaDeCaptacion (captacion/evidencia.ts:41), unificarCola (hoy/colas.ts:261), estadoVisibleDelChat (definiciones/estado-chat.ts:36), prioridadesDeInicio (inicio.ts:25) ni coherenciaDeTotales (definiciones/cifras.ts:66). La regla viva es validarPruebaDeCaptacion (ai-agent/agent.ts:1430). Dos cuidados: los módulos siguen vivos (agent.ts:47 importa textoDeEvidencia de evidencia.ts) y esos archivos de prueba también tienen casos vivos. Hay que anotar caso por caso, no el archivo.

## PRU-12 · confirmado

- **Plan:** Hay pruebas que pasan sobre pantallas o componentes archivados que no se ven.
- **Evidencia:** No se llega a ellos desde ninguna página ni ruta: tests/unitarias/oficina-para-tu-ok.test.ts:38 y 136 (cerebro/oficina-visual.tsx); diseno-emil-1112.test.ts:119 (acceso/aviso-codigo-anterior.tsx); retoque-visual-1012.test.ts:177 (lampara-ingreso.tsx, a propósito: comprueba que dice ARCHIVADA); asistente-general.test.ts:294 (incluye src/archivo); arreglos-2211-hidratacion.test.ts:5 (cifras-animadas, solo usado desde src/archivo); cerebro-anillo.test.ts (giro y radio, solo usados por cerebro/archivo/centro-cerebro.tsx); inicio-politica.test.ts (entrada anterior: debeMostrarInicio, destinoDe, elegirModoInicio). inicio-3d.test.ts, en cambio, usa módulos vivos.
- **Qué hacer:** Marcarlas como pruebas de archivo y no contarlas como cobertura de la interfaz (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** NO se sostiene como estaba. Los componentes archivados son ciertos, pero la conclusión por archivo no. inicio-politica.test.ts:9 y :52 prueban código vivo (ingreso-pin.tsx:4, inicio/escena.ts:5). cerebro-anillo.test.ts solo es archivo en 28-67; :22 y 73-118 cubren funciones que usa el Cerebro actual (cerebro-vista.tsx:33). oficina-para-tu-ok.test.ts revisa 7 archivos y uno solo es archivado (:38). asistente-general.test.ts:294 incluye dos archivos que no son de archivo. Al revés, «inicio-3d.test.ts usa módulos vivos» es verdad a medias: sus casos de gestos (:74, 89, 103, 116) prueban gestos(), que solo llama montarEscena (escena.ts:213), y a esa escena solo la carga inicio-3d.tsx:258, al que no llega ninguna página. Marcar archivos enteros descontaría cobertura real.

## Fuera del plan

- La base de las pruebas de integración de HEAD no crea storage y la migración 0500 lo usa: tests/integracion/preparar_base.sh:18 y supabase/migrations/0500_asistente_y_redes.sql:27 (por lectura, no ejecutado). Como no corren en CI, el plan no lo ve.
- Trabajo en curso de otro proceso en el árbol, que no toqué: tests/integracion/sql/00_supabase_minimo.sql modificado y tests/laboratorio/ sin versionar. tests/laboratorio/levantar.sh:24 usa tests/laboratorio/sembrar.sql, que a las 23:20 UTC todavía no existía.

## Lo que sumó el refutador

- Jarvis contesta «Listo.» cuando el modelo no devuelve texto (src/lib/asistente/motor.ts:828; lo mismo en :595). El gasto se anota como «sin_texto», pero la persona lee que se hizo. No encontré prueba de ese caso. El bot de WhatsApp sí tiene regla y prueba (tests/unitarias/respuesta-vacia.test.ts:11-18). Es el hueco más concreto del caso «Jarvis».
- El informe no menciona el segundo workflow, .github/workflows/aplicar.yml. Se dispara al subir un kocos-pipeline*.zip en cualquier rama (líneas 3-7), descomprime encima del repo y borra archivos de la raíz (25-28), corre tipos y pruebas pero no lint ni compilación (36-40), y después commitea y sube solo (42-48). No crea el respaldo previo de main que piden las órdenes. Conviene preguntarle al dueño si todavía se usa.
- La revisión automática corre solo en pull requests, en subidas a main o a mano (.github/workflows/verificar.yml:7-21). Una rama sin pull request no tiene ningún control, y en una subida directa a main la revisión arranca con el código ya subido.
