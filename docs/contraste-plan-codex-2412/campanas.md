# campanas

No: ni la confirmación de lanzamiento ni «Antes de enviar» muestran cuántos quedarían frenados ni por qué; el tope se mira recién al enviar, persona por persona, y esas filas terminan como «Falló». El solapamiento entre campañas no se controla al armar la lista ni al reservar, y por lectura del código dos líneas en paralelo pueden pasarse del tope de 3 (no lo probé). La reserva por fila, el estado incierto, la baja durante el envío y el segundo clic ya están resueltos. Encontré algo que el plan no nombra y que arreglaría primero: un error de lectura de la base deja a la persona cerrada para siempre como «Falló por tope» o «Pidió la baja» sin que sea cierto. Todo sale de leer código: no corrí pruebas ni consulté la base.

## CAMP-1 · confirmado

- **Plan:** Pág. 5: tres fallos, o dos fallos más una lectura, activan el tope; con dos fallos todavía deja pasar. Hay que distinguir intentos, entregas e incertidumbre.
- **Evidencia:** src/lib/contacto/tope.ts:10-15 (tope >=3) y :44-56 (cuenta salientes automáticos desde la última respuesta, sin mirar si se entregaron). Matiz: solo cuentan los envíos que el proveedor aceptó; el rechazo en el momento y el incierto salen antes de registrar el mensaje (src/lib/campaigns.ts:627-645). El texto de tope.ts:64 dice «Ya recibió 3 mensajes» aunque alguno no haya llegado.
- **Qué hacer:** Mantener la regla del 15/11. Corregir solo TEXTO_TOPE a «ya se le mandaron 3 automáticos sin respuesta (incluye los no entregados)». (tamaño chico, riesgo bajo, toca campanas_o_envios)
- **Refutador:** se sostiene. Confirmado: el tope es >=3 (src/lib/contacto/tope.ts:10-15) y cuenta salientes automáticos desde la última respuesta sin mirar si se entregaron (:44-56). El rechazo en el momento sale antes de registrar el mensaje (src/lib/campaigns.ts:624-632 contra :690-701). Cuidado con la acción: TEXTO_TOPE no es solo de campañas, también queda como motivo en src/lib/seguimiento/motor.ts:673, :887 y :924, src/lib/seguimiento/segundo-intento-motor.ts:164 y src/lib/landing-seguimiento.ts:155. Cambiarlo cambia esos textos.

## CAMP-2 · confirmado

- **Plan:** Págs. 5 y 9: antes de lanzar, la pantalla tiene que mostrar elegibles, excluidos por motivo y dudosos.
- **Evidencia:** src/app/api/campaigns/[id]/preparacion/route.ts:27-36 devuelve solo ready, missing y pausa. src/components/campanas/campaign-controls.tsx:183-201 confirma sin ningún número. campaign-detail-view.tsx:176 muestra el total de destinatarios. La propuesta del asistente dice «pueden salir mensajes a N personas» contando todos los pendientes (src/lib/asistente/operaciones.ts:196-199).
- **Qué hacer:** Un cálculo de solo lectura en src/lib sobre los pendientes (puede salir, detenido, tope, sin teléfono, en otra cola, no se pudo verificar), con grupos sin duplicados, usado en el diálogo, en «Antes de enviar» y en el asistente. Conviene contar el tope en lote con una función SQL, no persona por persona. No cambia filas ni envía. (tamaño mediano, riesgo medio, toca campanas_o_envios)
- **Refutador:** se sostiene. Confirmado: la preparación no devuelve cantidades (src/app/api/campaigns/[id]/preparacion/route.ts:27-35), el diálogo no muestra números (src/components/campanas/campaign-controls.tsx:183-201) y el asistente cuenta todos los pendientes (src/lib/asistente/operaciones.ts:196-199). Correcciones a la acción: 1) faltan grupos que el motor también cierra antes de enviar: dato faltante de la plantilla y sin WhatsApp; 2) ya existe un cálculo previo del tope para reusar, en tandas de 10 (src/lib/cerebro/manos/campanas-servidor.ts:130-140); 3) si se hace con una función SQL, aplicarla en producción pide el OK del dueño (ORDENES.md:15), así que «decide_dueno: false» vale solo para la versión sin SQL.

## CAMP-3 · parcial

- **Plan:** Pág. 26: la lista explica quién quedó afuera.
- **Evidencia:** El motivo aparece recién cuando el motor procesa la fila: el tope la cierra como «fallo» (src/lib/campaigns.ts:487-491) y se lee fila por fila (campaign-detail-view.tsx:304-308). El agrupado «Por qué fallaron» solo toma errores con número de Meta (:128), así que tope y detenciones no se suman, y el filtro «Fallidos» los mezcla con fallas reales (:53-57).
- **Qué hacer:** Agrupar y filtrar en pantalla «Frenados por tope» y «Detenidos» a partir del texto de error ya guardado, sin cambiar estados. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Parcial, correcto: el agrupado solo toma errores con código de Meta (src/components/campanas/campaign-detail-view.tsx:128). Corrección: el motivo por fila se ve para «fallo», «pendiente» y «revisar» (:304-318), pero una fila «opt_out» no muestra ninguno, y la consulta de errores tampoco la trae (:120). Para contar «Detenidos» hay que sumar «opt_out» a esa consulta; no alcanza con reagrupar lo que ya llega.

## CAMP-4 · parcial

- **Plan:** Pág. 9: la vista previa al sumar una base muestra excluidos por motivo y los grupos cierran.
- **Evidencia:** Ya muestra detenidos, contactados antes, ya en la campaña y filas sin teléfono (src/components/campanas/add-base-to-campaign.tsx:135-147; src/lib/campaign-recipients.ts:154-175 y :233-243). No cuenta tope, ni pendientes en otra campaña, ni dudosos; si se tilda «incluir ya contactados» (:149-156) no avisa cuántos van a quedar frenados.
- **Qué hacer:** Sumar a planSummary las cuentas «frenados por tope» y «pendientes en otra campaña», con el mismo cálculo de CAMP-2. Mostrar solo cantidades, sin decir de qué perfil viene el historial. (tamaño chico, riesgo bajo, toca campanas_o_envios)
- **Refutador:** se sostiene. Parcial, correcto: la vista previa muestra elegibles, detenidos, contactados antes, ya en la campaña y filas sin teléfono (src/components/campanas/add-base-to-campaign.tsx:135-147). El tilde para incluir contactados no avisa del tope (:149-156). planRecipients y planSummary no miran tope ni colas de otras campañas (src/lib/campaign-recipients.ts:154-175 y :233-243). Como el tope cruza perfiles (src/lib/contacto/tope.ts:27-30), está bien mostrar solo cantidades.

## CAMP-5 · confirmado

- **Plan:** Págs. 4 y 9: el mismo teléfono puede estar en dos campañas y nada avisa ni lo frena antes de enviar.
- **Evidencia:** planRecipients solo mira la campaña actual e historial ya enviado (src/lib/campaign-recipients.ts:154-175), no las colas pendientes de otras. El motor no vuelve a mirar contacto anterior ni otras colas (src/lib/campaigns.ts:479-491). Las campañas de la empresa de agentes usan la misma función (src/lib/cerebro/manos/campanas-servidor.ts:97-127 y :234-258). Único límite posterior: el tope de 3. Civil y Penal pueden tener dos fichas con el mismo número (índice único por área, supabase/migrations/0001_init.sql:119) y tope.ts:28 compara el teléfono exacto, mientras la detención lo normaliza (0103:122-124).
- **Qué hacer:** Mostrar «también pendiente en otra campaña» al armar y antes de lanzar, comparando el teléfono normalizado. No sacar filas ni pausar campañas. Excluir o exigir un plazo entre dos campañas lo decide el dueño (no está en ORDENES.md ni en 02-ordenes-vigentes.md). (tamaño mediano, riesgo medio, toca campanas_o_envios)
- **Refutador:** se sostiene. Se sostiene para el armado manual, el asistente y «Ejecutar base»: todos usan planRecipients, que no mira pendientes de otras campañas (src/lib/campaign-recipients.ts:154-175; src/lib/asistente/campanas.ts:49; src/lib/marketing/ejecutar-base.ts:104). Dos matices: la empresa de agentes sí filtra el tope antes de armar (src/lib/cerebro/manos/campanas-servidor.ts:130-140 y :226), aunque no el solapamiento pendiente; y la prospección automática de Marketing sí descarta a quien ya está en cualquier campaña (src/lib/marketing/outreach.ts, enqueueQualifiedLeads: consulta campaign_contacts por contact_id sin filtrar campaña). Decisión del dueño: correcto.

## CAMP-6 · confirmado

- **Plan:** Págs. 9 y 26: dos campañas compiten por el mismo teléfono y solo una puede reservarlo; no sale una segunda copia.
- **Evidencia:** La reserva es por fila de campaign_contacts, no por persona (supabase/migrations/0116_etapa1_envios_seguros.sql:105-127). Las líneas corren en paralelo, hasta 5 (src/lib/campaigns.ts:103, :761-768, :786-796). El mensaje que cuenta para el tope se registra después de enviar (:648-690). Con 2 salidas previas, dos líneas podrían leer 2 a la vez y mandar ambas. Deducido del código, no reproducido.
- **Qué hacer:** En una migración repetible, que la reserva tome un bloqueo por teléfono y no reserve si otra fila del mismo número está «enviando» o salió hace instantes; la otra queda pendiente con el conflicto anotado. Probar primero con base local. (tamaño mediano, riesgo alto, toca base_de_datos)
- **Refutador:** se sostiene. El hueco existe: la reserva es por fila (supabase/migrations/0116_etapa1_envios_seguros.sql:105-127) y el mensaje que cuenta para el tope se guarda después de enviar (src/lib/campaigns.ts:690-701). Es deducción de lectura, sin prueba. Dos correcciones: 1) no hace falta simultaneidad: con una salida previa o ninguna, dos campañas mandan dos mensajes aunque corran en serie, así que el choque de líneas solo explica pasarse de 3; 2) «salió hace instantes» fija un plazo entre campañas, que es regla de negocio, y es una migración sobre la base de producción: lo decide el dueño (ORDENES.md:15). Contradice a CAMP-5, que sí le deja ese plazo.

## CAMP-7 · ya_resuelto

- **Plan:** Pág. 9: la reserva va en una transacción y el segundo clic no crea otro lote.
- **Evidencia:** Dentro de una campaña: reserva atómica y marca de inicio (0116:105-157), bloqueo por campaña (0116:54-66), destinatario único por campaña (0001_init.sql:237) y botón deshabilitado mientras carga (campaign-controls.tsx:193). Lanzar solo pone «en_curso» (campaigns.ts:848-858). No cubre dos campañas (ver CAMP-6).
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. La conclusión vale: hay bloqueo por campaña (0116:54-66), reserva por fila (0116:105-157) y destinatario único por campaña (supabase/migrations/0001_init.sql:237). La evidencia está mal en un punto: lanzar NO «solo pone en_curso». Además reordena los pendientes por gravedad (src/lib/campaigns.ts:839) y termina en tickCampaign (:864), que puede mandar el primer mensaje en el acto. Importa para CAMP-10: cualquier comparación tiene que ir antes de esas líneas. No vi una prueba específica de doble clic.

## CAMP-8 · ya_resuelto

- **Plan:** Pág. 9: separar rechazo definitivo, entrega confirmada, pendiente e incierto; no reintentar solo lo incierto.
- **Evidencia:** src/lib/envios/errores.ts:127-139 manda lo incierto a «revisar»; 0116:94-98 hace lo mismo con una ejecución cortada; volver a la cola exige confirmación (0116:210-213 y la ruta destinatarios/[ccId]/route.ts:36-40). La pantalla tiene el filtro «A revisar» (campaign-detail-view.tsx:56).
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** NO se sostiene como estaba. Lo incierto sí está resuelto (src/lib/envios/errores.ts:127-139; 0116:210-213). Pero el pedido también es separar el rechazo definitivo, y «fallo» mezcla rechazo de Meta, freno por tope (src/lib/campaigns.ts:488-490), descartes de Marketing («Prioridad baja», «Ya fue contactado antes», src/lib/marketing/outreach.ts, pickNextMarketingContact) y descartado a mano (0116:220-224). La pantalla los junta en «Fallidos» (src/components/campanas/campaign-detail-view.tsx:55). El propio informe lo reconoce en CAMP-3, así que «ya_resuelto» se contradice.

## CAMP-9 · ya_resuelto

- **Plan:** Pág. 26: llega una baja o cae el canal durante la confirmación y no sale nada indebido.
- **Evidencia:** Justo antes de enviar se releen pausa, estado de la campaña y detención (src/lib/campaigns.ts:552-571). La detención cruza áreas del mismo rubro por teléfono normalizado (0103:118-125). Al lanzar se revisan preparación y plantilla en Meta (campaigns.ts:826-833).
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Baja: resuelto, justo antes de enviar se releen pausa general, estado de la campaña y detención (src/lib/campaigns.ts:552-571). Canal: no se relee la línea en ese punto; si cae, el proveedor rechaza y la fila va a «revisar» o se reintenta una vez (src/lib/envios/errores.ts:132-138), sin duplicar. Quedan dos huecos: el tope no se relee ahí, solo antes (:488), y no encontré en tests/integracion/campanas-envio-seguro.int.test.ts una prueba de baja entre la reserva y el envío.

## CAMP-10 · confirmado

- **Plan:** Pág. 9: la confirmación muestra línea, plantilla, horario, tope, responsable y fecha del cálculo; si la lista cambió, pide confirmar de nuevo.
- **Evidencia:** El diálogo no muestra ninguno de esos datos (campaign-controls.tsx:183-201) y launchCampaign no recibe ni compara una foto de la lista (src/lib/campaigns.ts:803-865). Línea, plantilla y horario sí se ven en el detalle (campaign-detail-view.tsx:172-177).
- **Qué hacer:** Después de CAMP-2: mostrar el resumen y la hora del cálculo en el diálogo, mandar esas cantidades al lanzar y responder 409 si cambiaron. El motor sigue revalidando cada envío. (tamaño mediano, riesgo medio, toca campanas_o_envios)
- **Refutador:** se sostiene. Confirmado: el diálogo no muestra esos datos (src/components/campanas/campaign-controls.tsx:183-201) y launchCampaign recibe solo el id (src/lib/campaigns.ts:803). Riesgo que falta: la llaman otros cinco caminos (src/lib/asistente/acciones.ts:159, src/lib/asistente/general-servidor.ts:676, src/lib/marketing/ejecutar-base.ts:112, src/app/api/marketing/scraping/route.ts:155, src/lib/cerebro/manos/campanas-servidor.ts:264). La comparación tiene que ser opcional o vivir en la ruta launch (src/app/api/campaigns/[id]/launch/route.ts:28), o los rompe.

## CAMP-11 · confirmado

- **Plan:** Falla que el plan no nombra: un error de lectura de la base cierra al destinatario para siempre con un motivo falso.
- **Evidencia:** Si no se puede contar el tope, frenaPorTope devuelve true (src/lib/contacto/tope.ts:59-62) y la fila queda «fallo · Tope por persona» (campaigns.ts:487-490). Si falla la consulta de detención se devuelve un bloqueo (src/lib/detention.ts:50-59) y la fila queda «opt_out» (campaigns.ts:481-484 y :565-568), que la pantalla muestra como «Pidió la baja» (campaign-detail-view.tsx:47). El motor solo reserva «pendiente», así que no vuelve sola.
- **Qué hacer:** Ante «no se pudo verificar», no enviar y devolver la fila a «pendiente» con ese motivo. No reabrir filas ya cerradas sin OK del dueño. (tamaño chico, riesgo medio, toca campanas_o_envios)
- **Refutador:** se sostiene. Confirmado: sin lectura, frenaPorTope da true (src/lib/contacto/tope.ts:58-62) y la fila cierra como «fallo» (src/lib/campaigns.ts:488-490); si falla la consulta de detención, cierra como «opt_out» (src/lib/detention.ts:50-59; campaigns.ts:481-484 y :565-568). Frenar ante la duda es decisión del 15/11 y se mantiene; lo malo es el cierre definitivo. La acción está incompleta: volver a «pendiente» conserva el lugar en la cola y descuenta el intento (0116:179-183), así que un error persistente dejaría a la campaña girando sobre la misma persona. Hace falta un límite o pasar a «revisar». Además, los cierres falsos por tope guardan el mismo texto que los verdaderos (campaigns.ts:490) y no se distinguen después; los de detención sí, por su etiqueta.

## CAMP-12 · no_comprobable

- **Plan:** Págs. 4 y 9: cifras en vivo (160 y 10 contactos en dos campañas, 580 teléfonos en borradores, 490 filas con 285 frenadas: 202 y 83, 205 sin freno).
- **Evidencia:** Salen de la base de producción y esta revisión fue solo de código. El mecanismo que las permitiría sí está (CAMP-1, CAMP-2 y CAMP-5).
- **Qué hacer:** No citarlas como vigentes sin una consulta de solo lectura. (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Correcto: son cifras de la base y no se comprueban leyendo código. No las consulté. El mecanismo que las permitiría está en src/lib/contacto/tope.ts:44-56 y src/lib/campaign-recipients.ts:154-175.

## Fuera del plan

- Un error transitorio al verificar el tope o la detención cierra al destinatario para siempre como «Falló por tope» o «Pidió la baja»: src/lib/contacto/tope.ts:59-62, src/lib/detention.ts:50-59, src/lib/campaigns.ts:481-490 y :565-568, src/components/campanas/campaign-detail-view.tsx:47.
- Cualquier detención (desinterés, número equivocado, etc.) se guarda como «opt_out» y se muestra como «Pidió la baja», aunque la persona no la haya pedido; además esas filas entran en el filtro «Con envío» aunque nunca salieron: src/lib/campaigns.ts:481-484, src/components/campanas/campaign-detail-view.tsx:47 y :53.

## Lo que sumó el refutador

- La pantalla le atribuye a Meta los frenos internos: una fila cerrada por tope se dibuja con lineaError y explicarError (src/components/campanas/campaign-detail-view.tsx:304-308) y, como no trae código, sale «Meta informó: Tope por persona…» y «Meta no informó el motivo» (src/lib/envios/explicacion.ts:126-131). Es falso y responde directo a la pregunta del capítulo sobre el porqué. Arreglo chico, solo de pantalla: sumarlo a CAMP-3.
- El mismo cierre por error de lectura (CAMP-11) existe fuera de campañas y ahí pega más fuerte: si no se puede leer el tope, src/lib/seguimiento/motor.ts:673, :887 y :924 llaman a noInsistir, que cancela la tarea y pasa la oportunidad a «caído» (:544-565). El segundo intento de Wasender queda «fallido» (src/lib/seguimiento/segundo-intento-motor.ts:163-164). Arreglar solo campaigns.ts deja la mitad del problema.
- La solapa «Con envío» suma todos los «opt_out» (src/components/campanas/campaign-detail-view.tsx:53), pero la cifra de enviados los cuenta solo si tienen fecha de envío (supabase/migrations/0116_etapa1_envios_seguros.sql, bloque «env» de campaign_metrics): la lista y el número de la misma pantalla pueden no coincidir.
- El tope busca fichas por teléfono exacto sin filtrar rubro ni área (src/lib/contacto/tope.ts:27-30): alguien puede quedar frenado en un perfil por mensajes de otro. Toca la orden de rubros separados. No cambiarlo sin el dueño y, al mostrar los frenados, no decir de qué perfil viene.
- Deducido por lectura, no probado: si una ejecución se corta y después se pausa la campaña, la fila puede quedar en «enviando» hasta que se reanude, porque la recuperación corre dentro del paso de la campaña (src/lib/campaigns.ts:177-179) y el latido solo toma campañas «en_curso» (:733-740). La vista previa de CAMP-2 debería contar aparte «en envío» y «a revisar».
