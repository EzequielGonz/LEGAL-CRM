# bandeja

La página 15 está en parte hecha: el editor de reapertura con plantilla, «Todas» y «abrir el chat antes de reprocesar» ya existen. No existen la bandeja con los cinco grupos en ese orden (hay cuatro vistas rápidas, y Captados, Seguimiento e Incidencias son pantallas aparte) ni la elección «Sigo yo / Sigue el asistente», porque hoy mandar una plantilla siempre apaga el bot en ese chat. «Si eligió Kevin, el bot espera» tiene una excepción en Marketing: un presupuesto pendiente se manda y vuelve a encender el bot. Fue solo lectura de código con comandos de Bash, sin skills ni conectores, y no probé nada en ejecución.

## BAND-1 · falso

- **Plan:** Una sola bandeja con cinco grupos en orden fijo: Captados, Prioritarios, Seguimiento, Todas, Incidencias.
- **Evidencia:** src/components/inbox/conversation-list.tsx:54-61 define cuatro vistas: «Esperan tu respuesta», «Piden hablar con alguien», «Los atiende una persona» y «Todas». src/lib/menu.ts:107-130 deja Captados, Seguimiento e Incidencias como pantallas aparte, repartidas entre Conversaciones y Contactos. src/components/inbox/conversation-list.tsx:91-93 anota que Chats abre en «Esperan tu respuesta» por pedido del dueño del 11/12.
- **Qué hacer:** Si el dueño aprueba el orden, poner cinco accesos en la bandeja que reusen las listas que ya existen, sin datos nuevos y sin rediseñar Incidencias. (tamaño mediano, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. Hay cuatro vistas rápidas, no cinco grupos (src/components/inbox/conversation-list.tsx:55-61), y Captados, Seguimiento e Incidencias son pantallas aparte (src/lib/menu.ts:107-130). Abrir en «Esperan tu respuesta» es pedido del dueño del 11/12 (conversation-list.tsx:91-93) y una prueba lo fija (tests/unitarias/cartera-y-horario.test.ts:96). Ojo: en Marketing «Prioritarios» ya nombra otra pantalla, /prospectos (menu.ts:135). Decide el dueño.

## BAND-2 · parcial

- **Plan:** Captados: cumplen el criterio del negocio, siguen visibles aunque estén derivados y permiten revisar datos, elegir destino o consultar el resultado.
- **Evidencia:** src/lib/captacion/lista.ts:94-100 filtra por rubro y capture_state=captado, sin excluir derivados, así que siguen visibles. src/app/contactos/captados/page.tsx:220-225 muestra «Ya derivado» o «Por derivar», el recordatorio y los botones de chat y ficha. No está dentro de la bandeja y la fila no ofrece elegir destino.
- **Qué hacer:** Enlazar esta lista desde la bandeja como primer grupo, sin duplicarla. La derivación la sigue haciendo una persona. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. src/lib/captacion/lista.ts:94-100 no excluye derivados y src/app/contactos/captados/page.tsx:220-225 muestra «Ya derivado» o «Por derivar». El destino se anota en la ficha, en «A quién se lo pasaste (opcional)» (src/components/ficha/ficha-actions.tsx:261), y no avisa a nadie (:310). Enlazar la lista alcanza.

## BAND-3 · parcial

- **Plan:** Prioritarios: piden una persona, muestran intención o tienen una acción urgente, con motivo y antigüedad a la vista.
- **Evidencia:** La vista «Piden hablar con alguien» existe y la fila muestra «Espera X» (src/components/inbox/conversation-list.tsx:317-331). La API devuelve attention_reason (src/app/api/inbox/route.ts:225-231), pero la fila no lo dibuja. La API ordena solo por último mensaje, lo más nuevo arriba (route.ts:156), y pierde el orden «el que más esperó» de src/lib/cifras/esperan.ts:92-93. La intención y la acción urgente no entran en esta vista.
- **Qué hacer:** En esa vista, mostrar el motivo en la fila y ordenar por el que más esperó. Sumar intención o urgencia recién con un criterio escrito. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Es parcial, pero la acción está mal medida. La fila ya muestra «Pide persona» (src/components/inbox/conversation-list.tsx:326-328); falta el motivo, que la API sí devuelve (src/app/api/inbox/route.ts:227-228). «Espera X» se mide desde el último mensaje (:318-320). Ordenar por espera exige cambiar la API, que pagina por último mensaje (route.ts:153-157): no es solo pantalla. Además, la lista ordenada, con espera y texto, ya existe en src/app/hoy/responder/page.tsx:47-78. Ese orden pone primero a quienes no recibieron ninguna respuesta y después al que más esperó (src/lib/cifras/esperan.ts:92-93).

## BAND-4 · parcial

- **Plan:** Seguimiento: compromisos y recordatorios con fecha, responsable y motivo, vencidos primero, para cumplir, reprogramar o resolver conflictos.
- **Evidencia:** La tabla recordatorios tiene texto y vence_at, pero no responsable (supabase/migrations/0680*.sql, líneas 16-38 de la definición). recordatoriosDeHoy (src/lib/recordatorios/reglas.ts, cerca de la línea 244) ordena el más viejo primero, pero solo trae lo de hoy y lo vencido, para Hoy. La pantalla Seguimiento es el circuito automático del bot (src/lib/seguimiento/panel.ts, followupOverview, desde la línea 43), con «Necesitan revisión». No encontré una lista de todos los recordatorios humanos.
- **Qué hacer:** Listar en Seguimiento los recordatorios pendientes del perfil, vencidos arriba, con las acciones que ya tienen (hecho, posponer, archivar). No agregar «responsable» sin decisión. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. La tabla no tiene responsable (supabase/migrations/0680_recordatorios.sql). La lectura general trae solo lo pendiente hasta fin del día, con tope de 50 (src/lib/recordatorios/servidor.ts:88-98). Seguimiento lee solo el circuito automático (src/lib/seguimiento/panel.ts:43-105). Matiz: los recordatorios futuros sí se ven por persona, en Captados (src/app/contactos/captados/page.tsx:221) y por contacto (servidor.ts:65-69). El código contempla que la 0680 no esté aplicada; no lo comprobé en la base.

## BAND-5 · ya_resuelto

- **Plan:** Todas: historial completo, buscador y filtros avanzados; «Espera respuesta» es una marca y un filtro.
- **Evidencia:** src/components/inbox/conversation-list.tsx:180 busca por nombre o teléfono, :193-277 tiene los filtros (base, respuesta, área, canal, atención), :317-319 marca «Espera X». src/app/api/inbox/route.ts pagina la lista y :101-115 usa la lista única de quienes esperan como filtro.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Buscador, filtros y marca «Espera X» existen (src/components/inbox/conversation-list.tsx:180, 193-277, 318-320). Salvedad: la pantalla abre en «Esperan tu respuesta» y el buscador queda limitado a esos chats (conversation-list.tsx:91-93; src/app/api/inbox/route.ts:142 y 146). Para buscar en todo el historial hay que tocar «Todas».

## BAND-6 · parcial

- **Plan:** Incidencias: errores de canal, eventos retenidos, adjuntos, detenciones y fallas técnicas, separados por categoría y con evidencia.
- **Evidencia:** src/app/incidencias/page.tsx:31 y :56-69 tiene cuatro pestañas: incidencias, detenciones, retenidos y adjuntos, separadas por perfil (:46-53). Los errores de canal y las fallas técnicas no están ahí. Eso responde a cerebro/02-ordenes-vigentes.md:119 (fallas del sistema en lugar propio), y :253 dice «Incidencias dejarlo tal cual».
- **Qué hacer:** ninguna: no mezclar las fallas técnicas con las incidencias de personas. (tamaño ninguno, riesgo medio, toca nada)
- **Refutador:** se sostiene. Cuatro pestañas separadas por perfil (src/app/incidencias/page.tsx:31, 46-53, 56-69), y «Incidencias dejarlo tal cual» está en cerebro/02-ordenes-vigentes.md:253. Es inexacto que no haya fallas de canal ni técnicas: los motivos de Retenidos incluyen «Línea no asignada a un perfil» y «Error al guardar» (src/lib/revision.ts:3-28). La acción «ninguna» es correcta.

## BAND-7 · ya_resuelto

- **Plan:** Abrir el chat existente antes de considerar un reproceso.
- **Evidencia:** src/app/incidencias/page.tsx:374-468 busca el mensaje ya guardado. Si el chat existe muestra «Abrir chat» (:447) y no reproduce el evento. Solo si no existe ofrece «Reprocesar», con confirmación.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Si el mensaje ya está guardado, muestra «Abrir chat» y no ofrece reprocesar (src/app/incidencias/page.tsx:390-399, 421, 446-455). La búsqueda exige una sola coincidencia, misma línea y mismo rubro (src/lib/webhooks/chats-retenidos.ts:32-38). Límite: la guardia es de pantalla; la ruta no la repite (src/app/api/revision/retenidos/[id]/route.ts:30-62).

## BAND-8 · ya_resuelto

- **Plan:** Cuando Meta exige plantilla, el editor explica el motivo y muestra una plantilla aprobada para la línea, con variables y vista previa.
- **Evidencia:** src/components/chat/reabrir-con-plantilla.tsx:191 explica la ventana cerrada, :209 dice por qué línea sale, :212-249 elige plantilla y variables, :251-257 «Así le llega», :275-277 confirma. src/lib/chat/reapertura-servidor.ts:142-209 usa la línea del chat y solo plantillas aprobadas del rubro.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. El modal explica el motivo, la línea, las variables y la vista previa (src/components/chat/reabrir-con-plantilla.tsx:189-277). El servidor usa la línea del chat y solo plantillas enviables del rubro (src/lib/chat/reapertura-servidor.ts:142-209; src/lib/plantillas/index.ts:348-356) y vuelve a comprobar en Meta antes de mandar (reapertura-servidor.ts:374). Se usa en el chat (src/components/inbox/conversation-thread.tsx:419) y en la ficha (src/components/ficha/ficha-actions.tsx:195).

## BAND-9 · no_comprobable

- **Plan:** El tono «Hola, [nombre], ¿cómo estás?» queda pendiente de que haya una plantilla compatible.
- **Evidencia:** src/components/chat/reabrir-con-plantilla.tsx:97-101 preselecciona la plantilla «Reapertura». El texto aprobado vive en Meta y en la base, que no se consultan en esta tarea.
- **Qué hacer:** Revisar en Plantillas, con el dueño, si el texto de «Reapertura» coincide. No crear, subir ni enviar nada desde acá. (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. El código solo preselecciona la plantilla «Reapertura» (src/components/chat/reabrir-con-plantilla.tsx:98-101). El texto aprobado está en Meta y en la base, que no se consultan acá.

## BAND-10 · falso

- **Plan:** Antes de enviar la plantilla se elige «Sigo yo», «Sigue el asistente» o un responsable, y la elección se guarda con esa salida.
- **Evidencia:** El modal manda solo template_id, valores y confirmar (src/components/chat/reabrir-con-plantilla.tsx:128-158) y el tipo del pedido no tiene otro campo (src/lib/chat/reapertura.ts:259-274). src/lib/chat/reapertura-servidor.ts:383-389 llama siempre a claim_manual_send, que apaga el bot: hoy es siempre «Sigo yo». El mensaje guardado (:422-444) no registra elección ni responsable.
- **Qué hacer:** Mínimo seguro: decir en el modal «Al enviar, el chat queda con vos y el asistente espera». Las opciones «Sigue el asistente» o responsable, solo con el ok del dueño, porque cambian cuándo responde el bot. (tamaño chico, riesgo alto, toca bots)
- **Refutador:** se sostiene. El pedido no lleva ninguna elección (src/lib/chat/reapertura.ts:259-274) y el servidor siempre toma el chat (src/lib/chat/reapertura-servidor.ts:383-389), lo que apaga el bot (supabase/migrations/0116_etapa1_envios_seguros.sql:289-301). Matices: si no salió nada, devuelve el bot a como estaba (reapertura-servidor.ts:306-316). Después se puede devolver a mano con el interruptor del chat (src/components/inbox/conversation-thread.tsx:388-392) o desde la ficha (src/components/ficha/ficha-actions.tsx:207-282). «Responsable» no tiene de dónde salir: la sesión no guarda usuario (src/lib/acceso/session.ts:27-37). El riesgo alto vale para la elección; el texto en el modal es solo pantalla y de riesgo bajo.

## BAND-11 · parcial

- **Plan:** Cuando llega la respuesta se toma una sola decisión de asignación; si eligió Kevin, el bot espera.
- **Evidencia:** En general se cumple: claim_manual_send pone ai_enabled=false (supabase/migrations/0116_etapa1_envios_seguros.sql:289-300) y el bot solo contesta si está encendido (src/lib/inbound.ts:499, src/lib/ai-agent/agent.ts:256). La excepción es Marketing: ante un entrante, src/lib/inbound.ts:417-422 llama a entregarPresupuestoPendiente, que solo revisa la detención (src/lib/marketing/presupuestos.ts:354-355), manda el presupuesto listo y vuelve a encender el bot (:424-427) aunque una persona hubiera tomado el chat.
- **Qué hacer:** Si el dueño confirma que la toma manual manda, no encender el bot (o no enviar) cuando el chat lo tomó una persona. Es comportamiento del bot y no se toca sin su ok. (tamaño chico, riesgo medio, toca bots)
- **Refutador:** se sostiene. La excepción de Marketing es real: src/lib/inbound.ts:417-428 entrega el presupuesto pendiente y src/lib/marketing/presupuestos.ts:354-355 y 424-428 envía y reenciende sin mirar si el chat está tomado. Pero no es un descuido: es una decisión documentada del 21/10 (presupuestos.ts:592-597) y se le avisa a quien carga el presupuesto (:566, :589). No es bug a corregir por cuenta propia, sino una regla que solo cambia el dueño.

## BAND-12 · parcial

- **Plan:** Sin sección «Sin responder»; la cifra del inicio abre filtrado; las incidencias urgentes se avisan arriba sin cambiar el orden; desde el chat se vuelve al mismo lugar.
- **Evidencia:** No encontré ninguna sección «Sin responder», y el filtro usa la misma lista que la cifra (src/app/api/inbox/route.ts:101-115). La lista conserva sus filtros al abrir un chat (src/components/inbox/conversation-list.tsx:164). El aviso de lo grave está en Hoy (src/components/inicio/hoy-bento.tsx:19), no en la bandeja. «Ver conversación» de Incidencias no lleva la vuelta (src/app/incidencias/page.tsx:212 y :243).
- **Qué hacer:** Envolver esos dos enlaces con conVolver. El aviso urgente arriba de la bandeja, recién junto con BAND-1. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** NO se sostiene como estaba. Dos hallazgos son falsos. 1) Los enlaces de src/app/incidencias/page.tsx:212 y 243 usan EnlaceDetalle, que ya arma el destino con conVolver y la dirección actual, filtros incluidos (src/components/ui/enlaces-navegacion.tsx). El chat dibuja el regreso (src/components/inbox/hilo-chat.tsx:48-49) y lo rotula «Volver a Incidencias» (src/lib/navegacion.ts:34). La acción propuesta sobra. 2) El aviso urgente arriba de la bandeja ya existe para lo más grave: CartelCrisis va en el marco común (src/components/perfiles/marco-perfil.tsx:73-76), arriba de cada pantalla del perfil y sin tocar el orden (src/components/perfiles/cartel-crisis.tsx:6-11), y ese marco envuelve los cuatro paneles (por ejemplo src/app/(dashboard)/layout.tsx:10 y src/app/panel/marketing/layout.tsx:11). Lo que queda solo en Hoy son los avisos del sistema, por reclamo de exceso de advertencias (marco-perfil.tsx:77).

## Fuera del plan

- Marketing: con un presupuesto listo sin enviar, el próximo mensaje del cliente dispara el envío y vuelve a encender el bot aunque una persona haya tomado el chat (src/lib/inbound.ts:417-422; src/lib/marketing/presupuestos.ts:354-355 y 424-427). Ver BAND-11.
- Menor, no lo veo grave hoy: leer y escribir un chat por API no comprueba el perfil activo (src/app/api/conversations/[id]/messages/route.ts:31-75 y 80-127; la ruta plantilla tampoco), a diferencia de toggle-ai, que sí lo hace desde el 21/12 (src/app/api/conversations/[id]/toggle-ai/route.ts:15-48). Las pantallas redirigen por perfil, pero la API no.

## Lo que sumó el refutador

- Marketing: con un presupuesto listo, si el cliente escribe un reclamo o un mensaje enojado, el envío del presupuesto corre antes de esos controles (src/lib/inbound.ts:417-428 contra :430-447 y :478-484), y la verificación previa solo mira detenciones (src/lib/marketing/presupuestos.ts:354-355). Lo deduje leyendo, no lo ejecuté. Es comportamiento del bot: decide el dueño.
- El buscador de Chats arranca limitado a «Esperan tu respuesta» (src/components/inbox/conversation-list.tsx:91-93; src/app/api/inbox/route.ts:142 y 146): se puede no encontrar a alguien que existe hasta tocar «Todas». Mejora chica posible: al buscar, ofrecer «Buscar en todas», sin cambiar la vista inicial que pidió el dueño.
- «Prioritarios» ya es el nombre de otra pantalla en Marketing, /prospectos (src/lib/menu.ts:135): usarlo también como grupo de la bandeja daría dos cosas distintas con el mismo nombre.
- El informe no menciona /hoy/responder (src/app/hoy/responder/page.tsx:32-97), que ya da la lista por perfil de quienes esperan, con tiempo de espera, texto y botón Responder. Cubre buena parte de «Prioritarios» sin construir nada.
