# jarvis-pedidos

Las tres fallas de la página 5 se reproducen: el recorte a 960, la pisada del borrador y «No enviar mensajes» clasificado como envío (corrí claseDePalabras y las regex de respaldo.ts con Node; no corrí las pruebas del repo). El recorte a 960 y la pisada casi no se alcanzan desde la pantalla actual. Hay uno peor que el plan no nombra: «Abrir en Jarvis» de la Oficina corta a 600 caracteres y borra justo «No ejecutes nada hasta que yo te lo confirme». La clasificación no ejecuta nada, pero sí puede impedir que Gemini corra una tarea solo porque el pedido trae una prohibición. De la página 17, Jarvis no guarda «yo me ocupo» como restricción ni tiene el cálculo de «los 285».

## JAR-1 · confirmado

- **Plan:** Un traspaso de 1.062 caracteres queda en 960 y pierde «No publicar. Sólo borrador» sin avisar (p. 5).
- **Evidencia:** src/lib/cerebro/traspaso.ts:26,36,55 cortan con slice(0, 960) y prepararBorrador devuelve true (:40). src/lib/cerebro/central.ts:34,57 ya corta antes. Hoy la pantalla no llega a ese largo: la búsqueda admite 320 (central.ts:33, centro-trabajo.tsx:196) y la anotación 315 (api/cerebro/central/route.ts:82).
- **Qué hacer:** No cortar: pedidoCentral devuelve el texto entero y prepararBorrador devuelve false si pasa de 960 (la pantalla ya muestra aviso en centro-trabajo.tsx:123-125, hay que sumarle «es muy largo»). Actualizar tests/unitarias/centro-trabajo.test.ts, que hoy exige <= 960 con 5.000 caracteres. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. src/lib/cerebro/traspaso.ts:26,36,55 y src/lib/cerebro/central.ts:34,57 cortan a 960 sin avisar, y prepararBorrador devuelve true (:40). Desde la pantalla no se llega: 320 en centro-trabajo.tsx:196 y 315 en api/cerebro/central/route.ts:82, más un prefijo corto (centro-trabajo.tsx:286). El propio plan lo aclara en la página 5, así que es prevención y no una pérdida actual. La acción es viable, pero hay que cambiar tests/unitarias/centro-trabajo.test.ts:60, que exige <= 960.

## JAR-2 · confirmado

- **Plan:** El recorte también pasa en «Abrir en Jarvis» de la Oficina y se come la restricción final (el plan no lo nombra).
- **Evidencia:** src/lib/oficina/recorrido.ts:291-292 agrega «No ejecutes nada hasta que yo te lo confirme.» al final y después hace slice(0, 600). La caja admite 2.000 (src/components/oficina/torre-oficina.tsx:319, enlace en :331). Con 700 caracteres la frase queda afuera.
- **Qué hacer:** Poner la restricción al principio y no cortar en silencio: si el pedido no entra, bajar maxLength o avisar en lugar de armar el enlace. (tamaño chico, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. src/lib/oficina/recorrido.ts:291-292 pone la restricción al final y corta a 600. La caja admite 2.000 (torre-oficina.tsx:319) y es la pantalla viva (cerebro/oficina.tsx:8,314). Falta un segundo recorte: src/app/asistente/page.tsx:56 corta `pedido` a 1.000 al recibirlo. La prueba propuesta solo decodifica el enlace, así que pasaría aunque el destino siga cortando. Hay que tocar los dos lados. Alcance real acotado: el texto queda precargado (page.tsx:95) y el servidor igual exige la confirmación (api/asistente/acciones/[id]/route.ts:33-35).

## JAR-3 · parcial

- **Plan:** Preparar Jarvis y luego Oficina en la misma sesión reemplaza el primer borrador (p. 5).
- **Evidencia:** src/lib/cerebro/traspaso.ts:24,39 usan una sola clave «central:borrador». En pantalla delegar navega enseguida (centro-trabajo.tsx:123-127), así que solo se pisa si el primer destino no llegó a tomarlo. Además :52 borra antes de validar vencimiento y negocio, y jarvis.tsx:85-86 lo consume antes de comparar el negocio.
- **Qué hacer:** Clave por destino (`central:borrador:<destino>`) en prepararBorrador y tomarBorrador. Alcanza: no hace falta un identificador por pedido. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Hay una sola clave (traspaso.ts:24,39) y delegar navega enseguida (centro-trabajo.tsx:123-127), así que la pisada es casi inalcanzable. La clave por destino no cubre todo: dos pedidos a Jarvis de negocios distintos se seguirían pisando, y jarvis.tsx:85-86 consume el borrador antes de comparar el negocio. El informe lo señala pero no lo corrige en la acción. Conviene clave por destino y perfil, y comparar antes de borrar. Además, centro-trabajo.test.ts:114 escribe la clave literal «central:borrador»: con la clave nueva pasaría sin probar nada, hay que actualizarla.

## JAR-4 · confirmado

- **Plan:** «No enviar mensajes» se clasifica como envío (p. 5).
- **Evidencia:** src/lib/oficina/clases.ts:33 busca «envi» + «ar» y después «mensaje», sin mirar la negación. :56-57 hace que eso mande sobre Gemini. src/lib/oficina/servidor.ts:413-415 devuelve 409 y :67 muestra «Manda mensajes o campañas». Pasa igual con «No publicar. Sólo borrador» (queda publicacion) y con «Analizá las respuestas. No enviar mensajes ni campañas» (queda envio).
- **Qué hacer:** En claseDePalabras, sacar antes los tramos negados de envío y publicación («no/sin/nunca + verbo …» hasta el punto), sin tocar la pista «no anda/no funciona». Antes de publicar, confirmar que Gemini en la Oficina solo deja texto (no lo revisé). (tamaño chico, riesgo medio, toca permisos)
- **Refutador:** se sostiene. Corrí claseDePalabras: «No enviar mensajes» da envio, «No publicar. Sólo borrador» da publicacion y «Analizá las respuestas. No enviar mensajes ni campañas» da envio (clases.ts:33-34,43,56-57). El bloqueo está en servidor.ts:413-415 y también en pantalla (tarea-oficina.tsx:169-171, arranque-cliente.ts:26). La duda del informe se resuelve: Gemini en la Oficina no recibe herramientas y solo devuelve texto (servidor.ts:349-362), que queda «sin_repasar» (:527-531). Riesgo de la acción: borrar «hasta el punto» se come pedidos reales, como «No enviar hoy, mandá el mensaje mañana» o «No te olvides de enviar el mensaje», y rompe «en la duda, gana Claude» (clases.ts:6). Hay que limitar la negación al verbo inmediato y cortar en coma, «pero» y «sino». La clase se guarda al crear la tarea (servidor.ts:179,196) y se reusa (:413): las tareas ya cargadas no cambian.

## JAR-5 · confirmado

- **Plan:** «¿Podés reanudar los envíos?» sale como tarea sencilla y como texto (p. 5).
- **Evidencia:** src/lib/jarvis/respaldo.ts:139 no tiene «reanudar», así que esTareaSencilla (:155-163) da true. clases.ts:33 tampoco, y «Reanudá los envíos» o «No mandes mensajes» quedan como texto. Impacto acotado: solo va a Haiku con «Agente barato» prendido (api/jarvis/mensaje/route.ts:90-92) y reanudar igual pide confirmación (jarvis/seguridad.ts:24).
- **Qué hacer:** Sumar reanud/retom/deten a PEDIDO_DE_ACCION, y reanudar/reactivar de envíos o campañas a la pista de envío, junto con JAR-4. (tamaño chico, riesgo bajo, toca otro)
- **Refutador:** se sostiene. Lo corrí: «¿Podés reanudar los envíos?» da esTareaSencilla true y clase texto; «Reanudá los envíos» y «No mandes mensajes» dan texto. respaldo.ts:139 no tiene «reanudar» y :155-163 lo deja pasar. Solo pesa con el agente barato prendido (api/jarvis/mensaje/route.ts:90-92), y reanudar pide confirmación (jarvis/seguridad.ts:24). Detalle de la acción: la lista cierra con (?![\p{L}]), así que las raíces «reanud/retom/deten» solas no coinciden; van con terminación, como las demás (reanud[aá](r/me)?).

## JAR-6 · ya_resuelto

- **Plan:** Ninguna clasificación de texto debe alcanzar para ejecutar (p. 5).
- **Evidencia:** claseDePalabras solo decide quién puede hacer la tarea (clases.ts:63-69) y esTareaSencilla solo elige el modelo (route.ts:92-97). Las propuestas sensibles de Jarvis piden confirmación reforzada (src/lib/jarvis/seguridad.ts:68-74).
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. claseFinal solo guarda la clase (servidor.ts:179,196) y decide si corre Gemini (:413-415). esTareaSencilla solo elige el modelo (route.ts:92-97). Falta la mejor evidencia: seguridad.ts:68-74 es una función pura; el control que vale está en el servidor, src/app/api/asistente/acciones/[id]/route.ts:33-35, que devuelve 428 si falta la confirmación.

## JAR-7 · confirmado

- **Plan:** «Conservar el pedido completo» (p. 5): el chat de Jarvis también corta pedidos sin avisar.
- **Evidencia:** La caja no tiene maxLength (src/components/jarvis/jarvis-hoja.tsx:491-505) y api/jarvis/mensaje/route.ts:48 corta a 4.000 (igual api/asistente/general/route.ts:35). src/lib/jarvis/sin-ia.ts:77-85 manda al modelo solo los últimos 10 mensajes y recorta los anteriores a 1.200.
- **Qué hacer:** Avisar y no enviar si pasa de 4.000 (contador en la caja). El recorte del historial es por costo: dejarlo y ver JAR-8 para las restricciones. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. El textarea no tiene maxLength (jarvis-hoja.tsx:491-505), enviar() no mide el largo (:192-216) y el servidor corta a 4.000 sin avisar (api/jarvis/mensaje/route.ts:48; api/asistente/general/route.ts:35). historialLiviano deja 10 mensajes y recorta los anteriores a 1.200 (sin-ia.ts:77-85, usado en motor.ts:557, también para Claude en :788). Avisar antes del POST es correcto y de bajo riesgo.

## JAR-8 · falso

- **Plan:** Jarvis guardaría «yo me ocupo» como restricción de la tarea, con objetivo, exclusiones, prueba y gasto estimado (p. 17).
- **Evidencia:** Hoy no existe (el plan lo presenta como propuesta). La restricción vive solo en el texto del historial, que se cae después de 10 mensajes (sin-ia.ts:77-85). pedir_cambio_de_codigo tiene qué, por qué, archivos y cómo se comprueba, sin exclusiones ni gasto (src/lib/asistente/herramientas.ts:255-268).
- **Qué hacer:** Paso mínimo: campo opcional «no tocar» en pedir_cambio_de_codigo que viaje con el pedido a la Bandeja. La ficha completa queda para la etapa de Jarvis. (tamaño mediano, riesgo bajo, toca otro)
- **Refutador:** se sostiene. El dato es cierto: pedir_cambio_de_codigo no tiene exclusiones ni gasto (asistente/herramientas.ts:255-268; pedido-codigo.ts:21-32). «Falso» está mal puesto: la página 17 cierra con «El flujo completo de este ejemplo es una propuesta». También es inexacto que la restricción se caiga recién después de 10 mensajes: si el mensaje pasa de 1.200 caracteres, el final se pierde en la vuelta siguiente (sin-ia.ts:82-84). El campo «no tocar» es viable, pero tiene que sumarse en validarPropuestaCodigo y en textoDelPedido (pedido-codigo.ts:52-82); si no, no llega a la Bandeja.

## JAR-9 · falso

- **Plan:** Jarvis consultaría el mismo cálculo que el motor («el control frenaría 285») y ofrecería «Ver los 285» (p. 17).
- **Evidencia:** No hay herramienta para eso en src/lib/jarvis/herramientas.ts:17-51 ni en src/lib/asistente/herramientas.ts (listar_campanas :92-95 solo cuenta por estado). El freno está en src/lib/contacto/tope.ts, usado por campaigns.ts:24 y los motores, no por Jarvis.
- **Qué hacer:** Después del aviso previo al lanzamiento (página 9): una herramienta de solo lectura que reutilice esa misma función. No tocar topes ni campañas. (tamaño mediano, riesgo medio, toca campanas_o_envios)
- **Refutador:** se sostiene. No hay herramienta para eso (jarvis/herramientas.ts:10; asistente/herramientas.ts:92-95) y el freno está en contacto/tope.ts:22-60, usado en campaigns.ts:488. Problema de la acción: automaticosSinRespuesta hace varias consultas por persona (tope.ts:24-53). Con 490 contactos son unas 2.000 lecturas, contra 40 s por charla (sin-ia.ts:22-31). El propio código limita ese chequeo por costo (cerebro/manos/campanas-servidor.ts:40-41,126-139). Hace falta un cálculo por lote con la misma regla, compartido con el aviso previo de la página 9. El motor además frena por baja, sin teléfono y sin WhatsApp (campaigns.ts:481-507): la cifra debe llamarse «frenados por este tope», no «no van a salir».

## JAR-10 · parcial

- **Plan:** Hoy Jarvis tiene herramientas para borradores, líneas, cifras, memoria, búsqueda y plantillas; en el ejemplo, los envíos y límites quedan afuera (p. 17).
- **Evidencia:** Las seis existen (src/lib/jarvis/herramientas.ts:17-51), pero Jarvis además propone lanzar, cambiar el límite diario y pedir código (asistente/herramientas.ts:114,137,255; motor.ts:664-668). Lo que frena es la tarjeta de confirmación (seguridad.ts:68-74), no el «yo me ocupo».
- **Qué hacer:** ninguna (es la orden del 22/11: puede proponer y siempre pregunta). Corregir la frase del plan. (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Las seis herramientas existen (jarvis/herramientas.ts:10,15-60) y Jarvis además tiene proponer_lanzamiento, proponer_limite_diario y pedir_cambio_de_codigo (asistente/herramientas.ts:114,137,255; motor.ts:664-668). Matiz: «Quedan afuera los envíos y los cambios de límite» describe el alcance de la tarea del ejemplo, no lo que Jarvis puede hacer. Alcanza con aclararlo en el plan, sin tocar código.

## Fuera del plan

- src/lib/oficina/recorrido.ts:289-292 (botón en src/components/oficina/torre-oficina.tsx:331): el texto libre viaja en la dirección (/asistente?pedido=…) sin filtro de datos personales ni claves, así que puede quedar en el historial del navegador y en registros del servidor (esto último es inferencia). El otro traspaso evita justamente eso (src/lib/cerebro/traspaso.ts:4-9,37).
- src/lib/oficina/recorrido.ts:292: el mismo botón abre el Jarvis de los cuatro perfiles aunque el agente sea de un rubro, contra el criterio de src/lib/cerebro/traspaso.ts:6-7 («nunca en el Jarvis de los cuatro perfiles»).

## Lo que sumó el refutador

- src/app/asistente/page.tsx:56: el pedido que llega por la dirección se corta otra vez, a 1.000 caracteres y sin avisar. Arreglar solo enlaceJarvis (src/lib/oficina/recorrido.ts:292) no alcanza.
- src/lib/jarvis/sin-ia.ts:82-84: un mensaje de más de 1.200 caracteres pierde su final en la vuelta siguiente, no después de 10 mensajes. Si «No publicar» o «yo me ocupo» va al final de un pedido largo, el modelo deja de verlo enseguida. Mejora chica posible: al recortar, conservar principio y final.
- src/lib/contacto/tope.ts:22-56: la regla del tope se calcula persona por persona. Tanto «los 285» de Jarvis como el aviso previo al lanzamiento necesitan antes una versión por lote de solo lectura, probada contra la misma regla del motor (src/lib/campaigns.ts:488).
