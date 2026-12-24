# recepcion

5fee5e9a cerró el doble fallo de WhatsApp (ahora responde 503) y ya no manda a retenidos un mensaje guardado cuando la IA devuelve vacío. El error de producción sale de rescate.ts:59, cuando el turno reintentado vuelve a venir sin texto ni acciones; por qué Gemini devuelve vacío no se puede saber desde el código, porque no se registra el motivo. Si es la segunda falla, el chat pasa a una persona pero el acuse al cliente queda bloqueado (chat_pausado). Si es la primera, el chat no se reintenta más ni se marca para atención. Lo comprobé leyendo src (igual a 5fee5e9a); no corrí pruebas ni miré producción.

## RESC-1 · confirmado

- **Plan:** Qué pasa con el chat del error «[rescate] No se pudo revisar la conversación: El modelo devolvió una respuesta vacía».
- **Evidencia:** agent.ts:668 lanza el error si no hay texto ni herramientas. agent.ts:682 lo anota como falla_modelo y agent.ts:688 llama a derivarSiFallaDeNuevo, que deriva recién con 2 fallas desde el último entrante (agent.ts:1532-1540). Después agent.ts:697 relanza y rescate.ts:59 lo escribe en el log. El rescate reserva cada mensaje una sola vez (rescate.ts:109-114), así que las repeticiones son de mensajes distintos, no un bucle. En el webhook la primera falla se absorbe (recepcion.ts:17-22). Que sea la segunda falla deja el chat con ai_enabled=false y en atención humana (captacion/index.ts:339-351).
- **Qué hacer:** Cambiar el texto del log para distinguir «turno vacío: derivado» de «turno vacío sin derivar» de una falla real de lectura, con el id de conversación. El arreglo de fondo está en RESC-3 y RESC-4. (tamaño chico, riesgo bajo, toca bots)
- **Refutador:** se sostiene. Confirmado. agent.ts:667-668 lanza el error, 681-682 lo registra como falla_modelo, 688 llama a derivarSiFallaDeNuevo (con menos de 2 fallas no deriva, 1539), 697 relanza y rescate.ts:59 lo escribe. La reserva única por mensaje está en rescate.ts:109-114, así que no es un bucle. Matiz: el log sale igual en la primera o en la segunda falla, así que solo con el log no se sabe si el chat quedó derivado; hay que mirar agent_turn_logs y el estado del chat.

## RESC-2 · no_comprobable

- **Plan:** Causa de la respuesta vacía del modelo.
- **Evidencia:** agent.ts:172 toma candidates[0].content.parts o [] y descarta finishReason y el motivo de bloqueo; no hay ninguna referencia a finishReason, blockReason ni promptFeedback en src. Una respuesta vacía no es excepción, así que no entra el respaldo de Claude (agent.ts:185-188) ni el reintento de reintento.ts:63-89.
- **Qué hacer:** Registrar finishReason y blockReason en el error del turno (sin texto ni datos de la persona) y mirar los casos reales antes de cambiar nada. Probar Claude de respaldo ante vacío cambia cómo responde el bot: proponerlo aparte. (tamaño chico, riesgo bajo, toca bots)
- **Refutador:** se sostiene. Confirmado: agent.ts:172 usa parts ?? [] y descarta finishReason; busqué finishReason, blockReason y promptFeedback en src y no aparecen. El respaldo de Claude entra solo por excepción (agent.ts:178-191) y reintento.ts:43-69 también. Matiz: ya hay una pista sin tocar código, porque agent_turn_logs guarda tokens de salida, de razonamiento y el modelo que respondió (agent.ts:515-537, experimento/servicio.ts:201-205). Claude de respaldo también puede volver vacío (agent.ts:142-144).

## RESC-3 · falso

- **Plan:** Al fallar dos veces, la persona recibe el acuse «te contacta un asesor» (comentario agent.ts:690-691).
- **Evidencia:** derivarSiFallaDeNuevo llama a solicitarAtencion sin chatYaPausado (agent.ts:1541-1550). consulta_fuera_alcance tiene pausarChat (captacion/reglas.ts:306), así que pone ai_enabled=false y ai_ack_token=null (captacion/index.ts:339-346). agent.ts:692 envía con toolCtx.finalAckToken, que es null sin herramientas, y claim_ai_send devuelve chat_pausado (0116_etapa1_envios_seguros.sql:274-276; messaging.ts:217-221). El catch de agent.ts:692-693 solo avisa por consola, y agent.ts:695 anota en la bitácora que «mandó el acuse».
- **Qué hacer:** Derivar pidiendo el permiso de acuse (atencionDelAgente/grant_ai_final_ack, como en el tope de gasto) y anotar en la bitácora según si salió. Vuelve a salir un mensaje automático al cliente: avisar al dueño antes de publicar. No toca prompts ni configuración. (tamaño chico, riesgo medio, toca bots)
- **Refutador:** se sostiene. Confirmado. agent.ts:1541-1550 deriva sin chatYaPausado, captacion/index.ts:339-351 apaga la IA y borra el token, agent.ts:692 envía con finalAckToken nulo y claim_ai_send (0116) devuelve chat_pausado. El catch de 692-694 solo avisa por consola y 695 anota que mandó el acuse. Corrección 1: también pasa con falta de crédito y con fallas después de usar herramientas, porque usan la misma llamada (agent.ts:688-692). Corrección 2: el arreglo hace que vuelva a salir un mensaje automático al cliente, así que lo decide el dueño. El permiso hay que pedirlo antes de apagar la IA, como en agent.ts:554-561 y 934-953: grant_ai_final_ack solo lo da si ai_enabled seguía encendido. Corregir la bitácora se puede hacer aparte y sin riesgo.

## RESC-4 · parcial

- **Plan:** Plan pág. 8: ante respuesta vacía el chat queda en «Necesita atención», con rescate limitado.
- **Evidencia:** Si la primera falla ocurre dentro del rescate (el webhook no dejó turno: se cortó o una compuerta lo frenó), turn_rescue_at ya quedó puesto (rescate.ts:109-114) y no hay segundo intento. derivarSiFallaDeNuevo cuenta 1 y no deriva (agent.ts:1539). El chat sigue con la IA encendida y solo aparece como «Te escribieron» (indicadores.ts:73, hoy/colas.ts:58-59), sin marca de atención. Lo mismo con «Devolver al bot» (api/oportunidades/[id]/route.ts:138-140).
- **Qué hacer:** Si la falla viene del rescate, derivar en esa misma vez (pasar yaMismo) con una nota correcta; hoy la nota por defecto de yaMismo habla de falta de crédito (agent.ts:1547-1549). (tamaño chico, riesgo medio, toca bots)
- **Refutador:** se sostiene. Confirmado: turn_rescue_at se reserva antes de correr el turno (rescate.ts:109-114) y solo se libera ante una falla de base en la oportunidad (130-133), no ante una falla del modelo. Con una sola falla no se deriva (agent.ts:1539). El chat no queda invisible: pasados 10 minutos entra en «Te escribieron» (hoy/colas.ts:157-160) y el cierre automático por descarte no lo toma, salvo un cierre claro de la persona (hoy/sin-respuesta.ts:44-55, colas.ts:193-196). Le falta la marca de atención. Para la acción hay que sumar un parámetro a runAgentTurn (agent.ts:239) y pasar una nota propia, porque la de yaMismo habla de crédito (agent.ts:1547-1549).

## REC-1 · ya_resuelto

- **Plan:** Si fallan la consulta del canal y el guardado en retenidos, ahora se responde con error recuperable y se repiten solo lecturas.
- **Evidencia:** security.ts:101-105 lanza si no se pudo retener un evento verificado; whatsapp/route.ts:53-55 y meta/route.ts:50-54 responden 503. recepcion.ts:4-13 reintenta una vez solo lecturas (408, 500, 502, 504), usadas en inbound.ts:88-108. Hay prueba en tests/unitarias/recepcion-whatsapp-2312.test.ts:47-58. No existe el estado «Pendiente de guardar» con hora y último intento que propone la pág. 8.
- **Qué hacer:** ninguna sobre el arreglo. La prueba con una entrada real en producción sigue pendiente. (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Confirmado en el código: security.ts:101-105 lanza si es WhatsApp verificado y no se pudo retener; whatsapp/route.ts:53-55 y meta/route.ts:50-54 responden 503; recepcion.ts:4-13 repite una sola vez la lectura. Las pruebas existen (recepcion-whatsapp-2312.test.ts:47-64), no las corrí. Falta comprobarlo con una entrada real en producción. No encontré «Pendiente de guardar» en src.

## REC-2 · parcial

- **Plan:** Persistir antes de confirmar vale para toda la recepción.
- **Evidencia:** Solo para WhatsApp. En Instagram y Facebook, si falla el guardado y también la cuarentena, security.ts:103 no lanza y meta/route.ts:55 responde 200: el mensaje se pierde sin reintento.
- **Qué hacer:** Lanzar también con source «meta» verificado y responder 503. (tamaño chico, riesgo bajo, toca otro)
- **Refutador:** se sostiene. Confirmado: security.ts:103 lanza solo con source whatsapp y meta/route.ts:50-55 da 503 solo si el objeto es whatsapp_business_account; el resto recibe 200. Además, inbound.ts:95 y 108 también lanzan solo para WhatsApp, así que el arreglo debería revisar esas lecturas. Un reintento de Meta no duplicaría el mensaje: lo frena inbound.ts:87-99 y 150-153.

## REC-3 · parcial

- **Plan:** Un mensaje ya guardado no se presenta como perdido.
- **Evidencia:** recepcion.ts:20 solo absorbe la respuesta vacía en WhatsApp. Cualquier otra falla posterior al guardado (IA, envío) sigue yendo a retenidos (process.ts:94-107). En WhatsApp la pantalla ofrece «Abrir chat» si lo encuentra (chats-retenidos.ts:31-37; incidencias/page.tsx:446-447); en Instagram y Facebook no (chats-retenidos.ts:23).
- **Qué hacer:** Opcional: marcar en el detalle del retenido que el mensaje ya está guardado. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Confirmado: recepcion.ts:17-22 absorbe solo la respuesta vacía en WhatsApp; las demás fallas van a retenidos (process.ts:94-107). «Abrir chat» está en incidencias/page.tsx:446-447. Corrección de cita: la condición que deja afuera a Instagram y Facebook es chats-retenidos.ts:22, no 23.

## REC-4 · ya_resuelto

- **Plan:** Un identificador repetido no crea otra entrada ni otro turno.
- **Evidencia:** inbound.ts:87-99 corta si ya existe; inbound.ts:150-153 trata el 23505 como duplicado; índice único en 0101_etapa1_acceso_y_seguridad.sql:137-139. Consecuencia: un reintento de Meta no vuelve a correr el bot; eso queda para el rescate, solo entre 2 y 60 minutos (rescate.ts:24).
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Confirmado: inbound.ts:87-99 corta si el identificador ya existe, 150-153 trata el 23505 como duplicado y el índice único está en 0101:137-139. Matiz: que el rescate cubra lo que el reintento no repite vale solo para texto, botón e interactivo (rescate.ts:25 y 84), no para audios.

## REC-5 · ya_resuelto

- **Plan:** Sin firma válida no se activa el bot ni se asocia a un perfil por el número declarado.
- **Evidencia:** whatsapp/route.ts:37-49 retiene sin procesar y sin rubro; decisiones/servidor.ts clasifica solo por rubro_id (cambio de 5fee5e9a); chats-retenidos.ts:23 no enlaza eventos sin firma; reprocesarlos exige escribir «SIN FIRMA» (webhooks/reprocesar.ts:29-39).
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Confirmado: whatsapp/route.ts:37-49 retiene sin procesar ni asignar rubro, y reprocesar exige «SIN FIRMA» (reprocesar.ts:29-39), con constancia guardada antes (api/revision/retenidos/[id]/route.ts:44-54). Corrección de cita: el filtro del enlace está en chats-retenidos.ts:22.

## EST-1 · parcial

- **Plan:** Cada estado de entrega queda marcado en la salida que corresponde.
- **Evidencia:** delivery-status.ts:29-70 no revisa ningún error de Supabase, y Supabase no lanza: un estado se pierde en silencio, con 200 y sin retenido (process.ts:111-117 ni se entera). Además, si el aviso de Meta llega antes de guardar el saliente (messaging.ts:277), queda en message_status_events y no se reaplica; reaplicarEstados existe solo para Wasender (wasender/entrada.ts:234-253).
- **Qué hacer:** Exigir el resultado de cada escritura y, ante falla, retener o responder 503 (haciendo idempotente el insert del evento). Reaplicar estados guardados después de insertar el saliente de Meta. (tamaño mediano, riesgo medio, toca campanas_o_envios)
- **Refutador:** se sostiene. Confirmado: delivery-status.ts:29-36, 38-43, 46-49 y 59-63 no miran error. Para Meta el identificador externo se conoce recién después del envío (messaging.ts:277, insert en 285-290) y no hay reaplicación; la única es la de Wasender (wasender/entrada.ts:236-254). La acción toca una función compartida: Wasender también llama a applyDeliveryStatus (wasender/entrada.ts:555), así que hay que probar los dos canales. No dispara envíos, solo corrige estados.

## EST-2 · ya_resuelto

- **Plan:** No retroceder de leído a enviado.
- **Evidencia:** delivery-status.ts:45 compara DELIVERY_RANK (whatsapp-parse.ts:175) y delivery-status.ts:54-70 limita los estados de origen en campaign_contacts. Queda un borde: en messages se lee y después se actualiza sin condición (delivery-status.ts:38-50), así que dos avisos simultáneos podrían pisarse.
- **Qué hacer:** Opcional: poner la condición del estado anterior en el mismo update. (tamaño chico, riesgo bajo, toca campanas_o_envios)
- **Refutador:** se sostiene. Confirmado: delivery-status.ts:45 compara el rango (whatsapp-parse.ts:175) y 54-55 limita los estados de origen en campañas. El borde también es real: en messages se lee en 38-43 y se actualiza en 46-49 sin condición, así que dos avisos simultáneos pueden pisarse. Es poco probable y opcional.

## EST-3 · parcial

- **Plan:** Un aviso técnico no aumenta la cantidad de clientes pendientes.
- **Evidencia:** process.ts:53-65 retiene también lotes que solo traen estados, y resumenRetenidosDelPerfil cuenta toda fila sin revisar (definiciones/retenidos.ts:53-55). 5fee5e9a cambió el rótulo a «eventos» (retenidos.ts:65) pero no los separa por tipo.
- **Qué hacer:** Clasificar en la lectura (entrada, estado, otro) y contar como pendientes solo las entradas; no borrar filas. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Confirmado: process.ts:53-65 retiene lotes que solo traen estados y el conteo no los separa. Corrección de cita: resumenRetenidosDelPerfil está en definiciones/retenidos.ts:49-52, no 53-55. También entran estados por firma inválida (whatsapp/route.ts:37-49). La acción queda corta en archivos: el mismo conteo se hace por separado en salud/index.ts:178, components/salud/aviso-retenidos.tsx:12-22 y salud/fallas.ts:86-91; si no se cambian juntos, las cifras no van a coincidir. revision.ts:53-55 ya reconoce un retenido que trae solo estados y se puede reutilizar. Los guardados recortados sin firma pueden no clasificarse: deberían ir a «otro», nunca a cero.

## Fuera del plan

- El acuse tras dos fallas de la IA nunca sale y la bitácora dice que sí: src/lib/ai-agent/agent.ts:688-695 y 1541-1550, con src/lib/captacion/index.ts:339-346 (ver RESC-3).
- Los estados de entrega de Meta se pierden en silencio si falla la base: src/lib/delivery-status.ts:29-70 (ver EST-1).
- Instagram y Facebook pueden perder un mensaje con doble fallo y responder 200: src/lib/webhooks/security.ts:103 y src/app/api/webhooks/meta/route.ts:50-55 (ver REC-2).
- Una falla del rescate no cuenta como etapa con error en Salud, porque se atrapa adentro y devuelve solo revisadas y rescatadas: src/lib/ai-agent/rescate.ts:55-62 y src/lib/salud/latido-etapas.ts:44-50.

## Lo que sumó el refutador

- Audio transcripto más respuesta vacía en WhatsApp: el audio pasado a texto se vuelve legible y el bot corre (src/lib/inbound.ts:184-199), recepcion.ts:20-21 absorbe la falla, pero el rescate excluye el tipo audio (src/lib/ai-agent/rescate.ts:25 y 84). Desde 5fee5e9a ese chat no queda retenido, ni se reintenta, ni se deriva (una sola falla, agent.ts:1539). Solo aparece como chat sin respuesta en Hoy.
- Un turno que termina en «sin_lectura» solo se registra como falla_modelo y vuelve (src/lib/ai-agent/agent.ts:705-721): no deriva aunque sea la segunda falla, y como no lanza error el rescate lo cuenta como rescatado (src/lib/ai-agent/rescate.ts:156-158).
- El rescate puede no correr sin que se note: rescate.ts:41-48 no mira el error de la lectura e informa 0 revisadas, y api/campaigns/tick/route.ts:176-178 lo saltea si la pasada ya usó 20 segundos y atiende un solo chat por vez. A los 60 minutos el mensaje queda fuera de la franja (rescate.ts:24).
- Matiz al último punto de «fuera del plan»: la falla del rescate no figura como etapa con error (salud/latido-etapas.ts:34-51), pero Salud sí la ve por otro lado, porque el turno queda con resultado error en agent_turn_logs y se muestra como «respuestas de la IA con error en 24 h» (src/lib/salud/index.ts:119-131, src/lib/salud/reglas.ts:217-236). Las que no dejan turno, como un error de lectura, no se ven en ninguno de los dos.
- No encontré ninguna prueba en tests que cubra derivarSiFallaDeNuevo ni el acuse tras la segunda falla: tests/unitarias/respuesta-vacia.test.ts:27-32 solo revisa que el texto del código exista. Conviene escribir esa prueba antes de tocar RESC-3 y RESC-4.
