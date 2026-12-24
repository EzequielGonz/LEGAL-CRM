# resultado

Derivación y resultado posterior ya se registran a mano en opportunities, con historial de eventos. No existen comprador como entidad, canal de envío, evidencia ni nada de cobro (ni importe pactado, ni devengado, ni cobrado). En Marketing hay dos fuentes de verdad: el bot o el presupuesto «aprobado» cierran el lead sin contar como venta en opportunities. Aparte del plan, encontré conteos de ventas que no coinciden y una fecha de venta que se pisa al volver a guardar. No consulté la base ni corrí pruebas: es todo lectura de código.

## RES-1 · parcial

- **Plan:** «No figuraban derivaciones ni resultados asociados»: en 30 días hubo 29 captaciones (22 de Jurídico y 7 de Coberturas). El reenvío manual puede quedar fuera del CRM.
- **Evidencia:** Las cifras no se pueden comprobar sin la base. El mecanismo sí: copiar o compartir la ficha no marca nada (src/components/ficha/ficha-actions.tsx:385) y derivar es un botón aparte (ficha-actions.tsx:261; src/app/api/oportunidades/[id]/route.ts:53-68).
- **Qué hacer:** Contar en la base (solo agregados) antes de citar las cifras. Si se confirma, ofrecer «¿Ya se lo pasaste? Marcar derivado» justo después de Copiar o Compartir, sin marcarlo solo. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. El mecanismo es cierto y las cifras no se pueden comprobar sin la base. Falta un dato: la ficha YA avisa al lado de Copiar/Compartir «Copiar o compartir no cambia nada. Cuando se lo hayas pasado, tocá Marcar como derivado» (src/components/ficha/ficha-actions.tsx:385). La acción es acercar el botón, no crear un aviso nuevo. No tiene que marcar nada sola: «Compartir una ficha no marca Derivado. Derivar es manual» (.claude/referencias/reglas-comunes.md:29).

## RES-2 · parcial

- **Plan:** Comprador elegido: con cinco compradores, mostrar los habilitados por rubro, su disponibilidad y sus resultados; registrar a quién se envió, por qué canal y cuándo.
- **Evidencia:** Quién y cuándo existen: derivation_recipient, derived_at y derived_by (0103_etapa1_modelo_oportunidades_detencion.sql, bloque de derivación; route.ts:58-66). El destinatario es texto libre opcional de 200 caracteres. No encontré tabla de compradores ni campo de canal. El resumen para compartir existe (ficha-actions.tsx:379-385).
- **Qué hacer:** Primer paso chico: sugerir destinatarios ya usados en ese rubro y guardar el canal en el detail del evento. La tabla de compradores por rubro, después y solo si el plan se aprueba. (tamaño mediano, riesgo medio, toca base_de_datos)
- **Refutador:** NO se sostiene como estaba. «No encontré tabla de compradores» es falso. Existe studios, «Estudios jurídicos a los que se derivan los casos cerrados», con contacto, área y activo (supabase/migrations/0001_init.sql:57-68), y contacts.assigned_studio_id. Está en uso: se carga por src/app/api/studios/route.ts:13, se lista en src/app/(dashboard)/configuracion/page.tsx:33 y 75, y se elige en «Derivar a estudio jurídico» (src/components/prospectos/contact-edit-form.tsx:120-136), que guarda src/app/api/contacts/[id]/route.ts:13. Ese camino no toca derivation_state ni derivation_recipient. Además, guardar el canal solo en el detail no alcanza: la ficha no lee ese campo (src/components/ficha/ficha-section.tsx:96). Canal y sugerencias no necesitan cambiar la base; la tabla para todos los rubros sí, y la decide el dueño.

## RES-3 · ya_resuelto

- **Plan:** Resultado: distinguir recibido, en gestión, cerrado, perdido y sin actualización.
- **Evidencia:** Hay 7 valores (src/lib/captacion/reglas.ts:105-124; check en 0203_etapa2_reglas_base.sql:73-76): contacto_previsto, pendiente_actualizacion, contactado_por_profesional, avanzo, operacion_concretada, no_avanzo (con motivo) y necesita_nueva_gestion. «Recibido» no está como estado propio; lo más cercano es contactado_por_profesional. NULL se lee como sin resultado (src/lib/indicadores.ts:61).
- **Qué hacer:** No crear estados nuevos: agrupar los 7 en esos cinco rótulos al mostrarlos. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Los 7 valores existen (src/lib/captacion/reglas.ts:105-124) y coinciden con la regla escrita (.claude/referencias/reglas-comunes.md:77-79). Matiz: está resuelto el registro, no los cinco rótulos del plan. Al agrupar hay que decidir dónde cae necesita_nueva_gestion. contacto_previsto y contactado_por_profesional no equivalen a «recibido»: nada se infiere del silencio.

## RES-4 · parcial

- **Plan:** Registrar quién informó el cierre y la evidencia; si se corrige, preservar el historial.
- **Evidencia:** La fuente es obligatoria (profesional, operador o prospecto; reglas.ts:149, 183) y queda un evento from/to (src/lib/captacion/index.ts:294-302), que la ficha muestra (ficha-section.tsx:383-388). No hay campo de evidencia ni fecha real del cierre, solo nota opcional. Si falla el insert del evento, solo va a consola y el estado ya se cambió (src/lib/opportunities.ts:71). El formulario no aparece en la vista compacta de chat y agenda (ficha-section.tsx:290).
- **Qué hacer:** Sumar evidencia y fecha del cierre en el detail del evento, y pedir evidencia cuando el resultado es operacion_concretada. (tamaño chico, riesgo bajo, toca otro)
- **Refutador:** se sostiene. La fuente es obligatoria (src/lib/captacion/reglas.ts:183) y no hay campo de evidencia ni fecha real de cierre. Corrección: la fuente queda en el detail del evento (src/lib/captacion/index.ts:301), pero la ficha solo lee id, at, actor, dimension, from_value, to_value y reason (src/components/ficha/ficha-section.tsx:96) y nunca muestra la fuente. Si hay nota, tampoco el motivo (index.ts:300). Sumar evidencia al detail sin mostrarlo la dejaría invisible. Si se vuelve obligatoria, hay que cambiar también la acción de Jarvis que registra el resultado (src/lib/asistente/catalogo.ts:632-650), o empezaría a fallar. Exigirla agrega un paso al equipo: lo decide el dueño.

## RES-5 · confirmado

- **Plan:** Cobro: separar importe pactado, devengado por cierre y cobrado; un perdido no genera cobro y un cierre no produce dos cargos.
- **Evidencia:** Es un faltante total: no encontré columnas de importe, devengado ni cobrado en supabase/migrations ni en src. opportunities solo tiene post_derivation_* (0203:59-64) y marketing_leads solo fechas y sale_data (0311_marketing_extraer_y_presupuestos.sql:48-57).
- **Qué hacer:** Ninguna hasta que el dueño decida. cerebro/02-ordenes-vigentes.md:216 dice que las ventas cerradas se registran «de otra forma (pendiente), por ahora sin monto». Si da el sí: tabla aparte con un cargo único por oportunidad, sin borrados y sin mover dinero. (tamaño mediano, riesgo medio, toca base_de_datos)
- **Refutador:** NO se sostiene como estaba. La evidencia es falsa: marketing_budgets sí tiene importe (monto numeric(14,2) y moneda, supabase/migrations/0311_marketing_extraer_y_presupuestos.sql:83-84) y vínculo con la oportunidad (:73). Se carga desde src/app/api/marketing/presupuestos/route.ts:49-57. Sí es cierto que no existen devengado ni cobrado en ningún rubro. La acción de esperar al dueño es correcta: ventas «por ahora sin monto» (cerebro/02-ordenes-vigentes.md:216).

## RES-6 · no_comprobable

- **Plan:** «El modelo comercial acordado es cobrar cuando el comprador concreta el cierre. Kevin acuerda el importe.»
- **Evidencia:** No lo encontré en ORDENES.md, cerebro/OBJETIVO.md, cerebro/02-ordenes-vigentes.md ni buscando en cerebro/conversaciones. Lo vigente que sí figura es derivar a mano por rubro (02-ordenes-vigentes.md:183) y ventas sin monto (línea 216, del 21/11).
- **Qué hacer:** Pedir al dueño que confirme el modelo y si reemplaza el «sin monto»; recién después anotarlo en ORDENES.md. (tamaño ninguno, riesgo medio, toca nada)
- **Refutador:** se sostiene. Busqué en ORDENES.md, cerebro/ y las conversaciones guardadas: ese modelo solo figura en el plan. Lo vigente es que las ventas se registran de otra forma pendiente y sin monto (cerebro/02-ordenes-vigentes.md:216). Corresponde preguntarle al dueño.

## RES-7 · confirmado

- **Plan:** Dos fuentes de verdad en Marketing: una «venta» del lead o del presupuesto no es la misma venta que la de la oportunidad.
- **Evidencia:** aprobarPresupuesto pone budget=aprobado, sale_stage=cerrado y outreach_status=cerrado sin tocar post_derivation_state (src/lib/marketing/presupuestos.ts:189-218; a mano en src/app/api/marketing/presupuestos/route.ts:71-80). El bot hace lo mismo (src/lib/ai-agent/agent.ts:1336 y marketing/leads.ts:272-299; tools.ts:160-199), contra «el cierre lo hace una persona» (02-ordenes-vigentes.md:95). Circuitos y Estadísticas cuentan eso como aprobados (circuitos-marketing.tsx:67; panel/marketing/estadisticas/page.tsx:51-54). Resultados cuenta ventas solo por post_derivation_state (0612_embudo_etapas.sql:53-57).
- **Qué hacer:** Sin tocar el bot (orden 32): definir operacion_concretada, cargada por una persona, como única «venta». Rotular lo demás como «aceptó (sin confirmar)» y ofrecer registrar el resultado desde el presupuesto aprobado. Un aprobado sin captación hoy no puede registrar venta (reglas.ts:181; route.ts:54-55). (tamaño mediano, riesgo medio, toca otro)
- **Refutador:** se sostiene. El fondo es cierto: aprobarPresupuesto cierra el presupuesto y el lead sin tocar post_derivation_state (src/lib/marketing/presupuestos.ts:189-217) y Ventas cuenta solo derivado + operacion_concretada (supabase/migrations/0612_embudo_etapas.sql:53-58). Correcciones: 1) no es «lo mismo» en el bot, son dos caminos: presupuesto_aprobado llama a aprobarPresupuesto (src/lib/ai-agent/agent.ts:1333-1346), y registrar_resultado_marketing (agent.ts:1217-1232) usa setMarketingOutcome, que cierra lead, contacto y chat y apaga la IA pero no marca sale_stage ni el presupuesto (src/lib/marketing/leads.ts:272-301). 2) Hay tres cuentas, no dos: Circuitos cuenta presupuestos aprobados (src/components/marketing/circuitos-marketing.tsx:67), Estadísticas cuenta leads cerrados (src/app/panel/marketing/estadisticas/page.tsx:51-54) y Resultados cuenta oportunidades. 3) El resultado cargado a mano en Presupuestos ya lo hace una persona (src/app/panel/marketing/presupuestos/page.tsx:199-214): no hay que rotularlo «sin confirmar».

## RES-8 · confirmado

- **Plan:** «Una captura no es una venta»: hoy el estado cerrado_ganado se usa para captados, no para ventas.
- **Evidencia:** El bot pone contacts.status=cerrado_ganado cuando la persona acepta la llamada (agent.ts:1167) y al completar el cuestionario (ai-agent/intake-flow.ts:214). El rótulo es «Cerrado (ganado)» (src/lib/definiciones/estado-chat.ts:21), aunque estadoVisibleDelChat ya lo trata como captado (estado-chat.ts:46-47).
- **Qué hacer:** Cambiar solo el rótulo visible donde se muestre crudo (p. ej. StatusBadge en prospectos/[id]/page.tsx:81). No tocar el dato ni el bot. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. El fondo es cierto por src/lib/ai-agent/agent.ts:1167. Dos citas no sirven: handleIntakeFlow (src/lib/ai-agent/intake-flow.ts:107) no tiene quien lo llame, es código muerto; y el rótulo de src/lib/definiciones/estado-chat.ts:21 no llega a verse, porque las líneas 46-47 lo atrapan antes. El texto crudo visible sale de src/components/ui/badge.tsx:70. En prospectos/[id]/page.tsx:80-81 ya está rotulado como estado histórico. El lugar que más importa y que el informe no nombra es la cabecera del chat (src/components/inbox/conversation-thread.tsx:289).

## RES-9 · parcial

- **Plan:** Pérdida y reasignación: completar a mano casos de pérdida y reasignación sin mezclar estados.
- **Evidencia:** Hay dos pérdidas: capture_state=perdido (route.ts, caso «perder») y post_derivation_state=no_avanzo. El botón de perder sigue disponible con la oportunidad ya derivada (ficha-actions.tsx:270); los indicadores de derivados exigen captado (indicadores.ts:60-61) y Resultados no (src/lib/resultados.ts:157). Reasignar es deshacer y volver a derivar, y deshacer no limpia resultado, destinatario ni fecha (route.ts:71-83).
- **Qué hacer:** Con la oportunidad derivada, cargar la pérdida como no_avanzo. Agregar «Reasignar» que registre el evento y deje sin resultado al nuevo comprador, conservando el anterior en el historial. (tamaño chico, riesgo medio, toca otro)
- **Refutador:** se sostiene. Verificado: «Cerrar como perdido» aparece aunque ya esté derivado (src/components/ficha/ficha-actions.tsx:270-274) y deshacer solo cambia derivation_state (src/app/api/oportunidades/[id]/route.ts:71-83). Falta un requisito: el destinatario de cada derivación queda en el detail del evento, que la ficha no muestra (src/components/ficha/ficha-section.tsx:96). La prueba «el historial muestra los dos» fallaría si no se agrega eso. Al limpiar el resultado para el nuevo comprador, el anterior tiene que quedar en un evento: nada se borra.

## RES-10 · parcial

- **Plan:** «La vista de resultados debe conciliar con cada ficha.»
- **Evidencia:** Ventas de la Oficina filtra solo post_derivation_state=operacion_concretada (src/lib/oficina/empresa/resultados-servidor.ts:38). Embudo e indicador exigen además derivation_state=derivado (0612:56-57; indicadores.ts:78). Tras «Deshacer la derivación», la ficha oculta el resultado (ficha-section.tsx:279) pero la Oficina lo sigue contando.
- **Qué hacer:** Agregar derivation_state=derivado en resultados-servidor.ts:38 y en el conteo de «medido» (línea 41). (tamaño chico, riesgo bajo, toca otro)
- **Refutador:** se sostiene. Verificado: src/lib/oficina/empresa/resultados-servidor.ts:38 filtra solo operacion_concretada y :41 solo «no nulo», mientras :37 sí filtra derivado para derivados. Hoy usa la función de 0612:53-58 (src/lib/hoy/periodos.ts:131) y Cartera usa el indicador «venta» (src/lib/indicadores.ts:78), y los dos exigen derivado. La ruta está en uso (src/components/oficina/informe-empresa.tsx:37, torre-oficina.tsx:759). El arreglo es chico, de solo lectura y no choca con ninguna orden.

## Fuera del plan

- La fecha de la venta se pisa: cada guardado del resultado pone post_derivation_at = ahora (src/lib/captacion/index.ts:285). Corregir una nota de un cierre viejo mueve la venta a la semana o período actual (resultados-servidor.ts:38; 0612_embudo_etapas.sql:53-58). Además la nota vacía borra la anterior en la oportunidad (index.ts:288); queda solo en el evento.
- Una venta deshecha sigue contando en el tablero de la Oficina y la empresa autónoma, que mide por ventas: route.ts:71-83 no limpia post_derivation_* y src/lib/oficina/empresa/resultados-servidor.ts:38 no filtra por derivación.
- El bot registra cierres sin una persona: sale_stage=cerrado, presupuesto aprobado, lead y contacto cerrado_ganado, y apaga la IA (src/lib/ai-agent/agent.ts:1336; src/lib/marketing/leads.ts:272-299; src/lib/marketing/presupuestos.ts:189-218). Choca con «una venta la hace siempre una persona»; cambiar la conducta del bot está frenado por la orden 32.
- Marketing marca «derivado» solo al salir el presupuesto, con actor «sistema» (src/lib/marketing/derivar-presupuesto.ts:12-39), cuando .claude/referencias/reglas-comunes.md:29 dice que derivar es manual. El disparador es un envío del equipo; conviene que el dueño sepa que existe.
- El historial puede perderse sin aviso: logOpportunityEvent solo escribe en consola si falla (src/lib/opportunities.ts:62-71) y el cambio de estado ya quedó hecho.

## Lo que sumó el refutador

- Segunda fuente de verdad de a quién se derivó, en Jurídico: el desplegable «Derivar a estudio jurídico» (src/components/prospectos/contact-edit-form.tsx:120-136) guarda contacts.assigned_studio_id (src/app/api/contacts/[id]/route.ts:13) y la página muestra «Derivado a: …» (src/app/(dashboard)/prospectos/[id]/page.tsx:126-127), sin marcar derivada la oportunidad ni dejar evento. Alguien puede creer que derivó y no cuenta en ningún indicador. Conviene unificarlo antes de crear otra tabla de compradores.
- El historial de la ficha nunca muestra el detail de los eventos: la consulta no lo pide (src/components/ficha/ficha-section.tsx:96). Destinatario de cada derivación, fuente del resultado y motivo (cuando hay nota) se guardan pero no se ven. Es la base de RES-2, RES-4 y RES-9.
- El formulario de resultado no precarga lo ya guardado: arranca con fuente «profesional» y nota vacía (src/components/ficha/resultado-posterior-form.tsx:22-25). Como el servidor pisa nota y fecha en cada guardado (src/lib/captacion/index.ts:285-288), corregir un dato borra la nota de la oportunidad y mueve la fecha de la venta.
- Posible error al aprobar a mano en Marketing: la ruta marca «aprobado» el presupuesto elegido y después llama a aprobarPresupuesto solo con el contacto (src/app/api/marketing/presupuestos/route.ts:71-81), que busca otro presupuesto abierto de esa persona y también lo aprueba (src/lib/marketing/presupuestos.ts:191-207). Con dos presupuestos abiertos quedarían aprobados los dos. Es lectura de código: falta una prueba que lo confirme.
- Hay otras puertas para derivar y cargar resultados además de la ficha: Jarvis registra el resultado (src/lib/asistente/catalogo.ts:632-650) y el asistente de chats marca derivado con destinatario (src/lib/asistente/chats.ts:176-187). Toda regla nueva (canal, evidencia, reasignar) va en la función compartida del servidor, no solo en la pantalla.
- «Llamada hecha» se deduce de post_derivation_state sin mirar si sigue derivado (src/lib/captacion/lista-reglas.ts:50 y 63): después de deshacer la derivación, la lista sigue mostrando la llamada como hecha. Es el mismo origen que RES-10 y conviene corregirlo junto.
