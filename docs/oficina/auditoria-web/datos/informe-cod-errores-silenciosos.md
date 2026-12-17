# Auditoría de fallas silenciosas · 27/11 · solo lectura

Rama `integracion/rediseno-2211` (HEAD d835670), copia `crm-main`. Todo sale de leer el código: no se ejecutó nada, no se consultó la base ni se llamó a rutas. No repite los 54 + 20 hallazgos de los dos informes del 27/11.

Patrón de fondo: el cliente de Supabase no lanza, devuelve `{ data, error }`. En unas 500 lecturas y 235 escrituras de `src/` el `error` no se mira. Los `try/catch` que las rodean no atrapan nada. Abajo van solo las que rompen algo concreto.

## Alto

1. **El latido se anota «bien» aunque fallen sus etapas.** `src/app/api/campaigns/tick/route.ts:86-299` y `:302`. Cada etapa (seguimiento, recontacto, segundo intento, caídos, rescate, formularios, presupuestos) atrapa su error y lo guarda solo en la respuesta HTTP que nadie lee; no hay `console.error` ni registro. Al final `registrarLatido(true, …)`. Caso: `runFollowupTick` falla en cada vuelta → no sale ningún seguimiento de los 4 perfiles y Salud muestra el latido en verde. Arreglo: guardar las etapas con error en el latido, marcarlo `ok:false` si alguna falló y avisar.

2. **Una sola candidata rota frena todo el seguimiento.** `src/lib/seguimiento/motor.ts:189` (y los `setOpportunityState` de `planOne`). Un error al programar una fila lanza, corta `planFollowups` y `runFollowupTick` (`:964-967`) nunca llega a `runDueFollowups`. Caso: una oportunidad con un dato inválido → ninguna tarea vencida se envía mientras esa fila siga ahí; con el punto 1, nadie se entera. Arreglo: `try/catch` por fila y correr el envío aunque falle la programación.

3. **Si no se pueden leer las campañas activas, no se envía nada y no queda rastro.** `src/lib/campaigns.ts:701-704`. `activeCampaigns ?? []` con el error descartado → `results: []`, latido en verde. Arreglo: mirar `error` y lanzar.

4. **Los topes de envío se abren cuando falla la cuenta.** Todos usan `count ?? 0` sin mirar `error`:
   - límite diario de la línea de Meta, `src/lib/campaigns.ts:262-272`;
   - límite diario de la campaña, `src/lib/campaigns.ts:339-357`;
   - cupo diario y calentamiento de la línea de Wasender, `src/lib/wasender/campanas.ts:335-352`;
   - freno automático de la línea, `src/lib/wasender/campanas.ts:392-420`.
   Caso: con una campaña grande la cuenta exacta sobre `campaign_contacts` vence por tiempo → «0 enviados hoy» → la línea en entrenamiento (20 por día) sigue enviando sin tope, que es lo que más bloquea un número. Arreglo: si hay `error`, no enviar en esa vuelta (como ya hacen `frenaPorTope` y el calendario).

5. **El gasto del bot puede dejar de contarse sin ningún aviso.** `src/lib/experimento/servicio.ts:188-214`. `registrarTurno` no mira el `error` del insert; el `catch` no se dispara. Si el insert es rechazado (valor nuevo en `uso`, columna que falta), no queda ni una línea en el registro. El tope de USD 30 se calcula solo con esa tabla → los bots siguen sin tope. Arreglo: mirar `error`, registrarlo y avisar en Salud.

6. **Gemini fuera del tope y fuera de la cuenta.** Llaman a Gemini sin `chequearTopeGemini` y sin escribir en `agent_turn_logs`: audios a texto (`src/lib/audios/transcribir.ts:38`, encendido en los 4 perfiles), criterio del seguimiento (`src/lib/seguimiento/criterio-servidor.ts:92`), análisis de negocios de Marketing (`src/lib/marketing/analysis.ts:409` y `:489`) y puntaje de limpieza (`src/lib/limpieza/servidor.ts:209`). El informe del Laboratorio ya cubrió las pruebas; estas son de producción. Caso: el mes muestra USD 12 y el gasto real es mayor; con el tope alcanzado, estas cuatro siguen llamando. Arreglo: un único envoltorio que chequee el tope y registre los tokens.

7. **Salud y los avisos de falla cuentan un error de lectura como «cero».** `src/lib/salud/fallas.ts:44` y `:52-55` (`r.error ? 0 : …`) y `src/lib/salud/index.ts:56-62` (`seguro(…, 0)`). Caso: la consulta de turnos con error falla → «0 errores de la IA», sin aviso al teléfono. Justo cuando la base anda mal, el tablero queda en verde. Arreglo: devolver «no se pudo leer» como estado propio (amarillo).

8. **Formularios de la web: el primer mensaje puede repetirse.** `src/lib/landing-seguimiento.ts:67-72` y `:90-99`. La única protección contra repetir es que exista el mensaje guardado. `count: yaEscrito` sin mirar `error` (falla → 0) y `insertMessageRow` sin mirar su resultado (devuelve `{error}`, no lanza). Caso: el guardado falla → al minuto siguiente sale la misma plantilla, y así durante 48 h. Arreglo: si la cuenta falla, no enviar; si el guardado falla, dejar una marca propia de «ya enviado».

9. **Formulario de la web que se pierde y responde «ok».** `src/app/api/landing/route.ts:59-84` y `:91`. Si no se encuentra el canal `landing` del área (o la lectura falla), se saltea la conversación, el mensaje y la oportunidad, y responde `{ ok: true }`. El insert del mensaje tampoco se comprueba. Caso: la persona ve «recibimos tu consulta» y en el panel no hay chat ni oportunidad. Arreglo: sin canal o sin mensaje guardado, responder error y registrar.

10. **Responder a mano en una conversación de formulario dice «enviado» y no manda nada.** `src/lib/messaging.ts:221-239`. Para el canal `landing` o `database_import` no hay envío, pero igual guarda el mensaje como saliente y la ruta responde `{ ok: true }` (`src/app/api/conversations/[id]/messages/route.ts:107-119`). No encontré ningún bloqueo en el Inbox. Caso: el asesor contesta la consulta de la web desde el chat y la persona nunca recibe nada. Sin ver en el navegador. Arreglo: rechazar con «esta conversación no tiene WhatsApp».

11. **Mensajes entrantes de Wasender que fallan quedan en una tabla que nadie lee.** `src/lib/wasender/entrada.ts:41-56` y `:477-480`. El error se guarda en `wasender_eventos`, que no se lee en ningún lugar de `src/`. No pasan a «Mensajes retenidos» ni cuentan en Salud (Meta sí lo hace bien en `src/lib/webhooks/process.ts:83-97`). Caso: alguien responde «no me escriban más» por Wasender y el guardado falla → no hay chat, no hay detención y siguen los envíos. Arreglo: pasar esos eventos a `webhook_quarantine` con su rubro.

## Medio

12. **«Campaña iniciada» aunque no arrancó.** `src/lib/campaigns.ts:809-822` no comprueba el cambio a `en_curso`; la ruta responde `ok:true` con `action:"not_running"`. `src/components/telefono/phone-campaign-flow.tsx:217-221` muestra siempre «Campaña iniciada. Los envíos siguen solos». Arreglo: tratar `not_running` y `busy` como error en la ruta.

13. **Si no se guarda el ritmo, el próximo envío sale al minuto.** `src/lib/campaigns.ts:574` y `:692`. Sin `last_sent_at` ni pausa entre tandas guardados, la vuelta siguiente no espera. Arreglo: reintentar y, si no se guardó, pausar la campaña.

14. **Un error pasajero deja a un destinatario como «baja» o «tope» para siempre.** `src/lib/campaigns.ts:442-453`. Si la detención o el tope no se pueden leer, se cierra como `opt_out` («Detenido: No se pudo verificar…») o `fallo` («Ya recibió 3 mensajes…»), que no es cierto. Arreglo: devolverlo a `pendiente`.

15. **Mensaje enviado que no queda en el chat.** `src/lib/messaging.ts:227`. Si el guardado falla, el mensaje salió pero no figura; el tope de 3 automáticos (`src/lib/contacto/tope.ts`) cuenta mensajes guardados y queda corto. Arreglo: reintentar y registrar el error.

16. **Bloqueo duro que se abre para envíos manuales.** `src/lib/detention.ts:47-58` y `:96`. Si la consulta falla, el bloqueo inventado trae `hardBlock:false` → se permite escribir a mano a quien pidió no ser contactado o a un número informado como de una menor. Arreglo: `hardBlock:true` cuando no se pudo verificar.

17. **Otros controles que se abren al fallar la lectura.**
    - Recontacto a un captado: `src/lib/recontacto/motor.ts:215-240`.
    - Segundo intento a quien sí respondió o ya lo recibió: `src/lib/seguimiento/segundo-intento-motor.ts:77` y `:90-96` (puede haber un índice único que lo frene; no lo comprobé).
    - Rescate que responde dos veces: `src/lib/ai-agent/rescate.ts:80-87`.
    - Turnos ocupados ofrecidos como libres: `src/lib/agenda.ts:24-45`.
    - Límite de 5 formularios por hora: `src/app/api/landing/route.ts:49-56`.
    - «Contactados antes» incompleto: `src/lib/campaign-recipients.ts:114`.

18. **El calendario de excepciones se ignora si no se puede leer.** `src/lib/messaging.ts:122`, `src/lib/citas/index.ts:198` y `:216`, `src/lib/marketing/presupuestos.ts:279`, `:428` y `:466`, `src/lib/ai-agent/rescate.ts:118`. Toman `calendar` sin mirar `error` y usan el horario general: un día marcado como cerrado se trata como normal. Campañas y seguimiento sí frenan.

19. **Importar una base: resumen con ceros que no son ciertos.** `src/lib/bases/import.ts:310`, `:323`, `:343-347`, `:364` y `:376`. Si fallan esas lecturas, el resumen dice «0 detenidos, 0 contactados antes» y las filas quedan guardadas así. El envío vuelve a comprobar la detención, pero el resumen engaña. `:549` tampoco comprueba el guardado final. Arreglo: lanzar si falla cualquiera.

20. **Pantallas que muestran vacío o cero cuando falló la lectura.** Bases (`src/components/bases/bases-list-view.tsx:28`), destinatarios y cifras de campaña (`src/lib/campaigns.ts:936-960` y `:1123-1147`, `src/components/campanas/campaign-detail-view.tsx:98`), Agenda (`src/components/agenda/agenda-supervision.tsx:92-140`). Mismo defecto que el ya anotado para Chats.

21. **Formularios que dicen «listo» sin mirar la respuesta.**
    - `src/components/prospectos/contact-edit-form.tsx:48-66`: «Guardado ✓» aunque el servidor rechace; si se corta la red, queda en «Guardando».
    - `src/components/prospectos/cancel-appointment-button.tsx:10-15`: la cita sigue y no avisa.
    - `src/components/configuracion/notification-phones-form.tsx:20-41`: cierra el formulario aunque el teléfono de avisos no se haya guardado.
    - `src/components/configuracion/studio-form.tsx:15-29`: igual.

22. **Oficina.**
    - `src/app/api/oficina/arrancar/route.ts:36-45`: dispara a Claude y después guarda el arranque; si el guardado falla responde «no se pudo registrar» con Claude ya en marcha y sin la espera de 15 minutos → se puede disparar de nuevo.
    - `src/lib/oficina/servidor.ts:91`: si no se guarda el gasto solo queda en el registro del servidor; no cuenta en el tope.
    - `src/lib/oficina/servidor.ts:344-348`: si falla el cierre responde «La tarea cambió mientras Gemini trabajaba», que no es la causa.
    - `src/lib/oficina/arranque-cliente.ts:53-57`: si no se pueden leer las tareas dice que no hay ninguna para Gemini.

## Bajo

23. `src/lib/limpieza/servidor.ts:83` y `:191`: una detención que falla se traga (`.catch(() => null)`) y el movimiento queda como hecho.
24. `src/lib/citas/index.ts:156-163`: `cerrar` sin comprobar y sin recuperación de tareas en «enviando». Las citas del servidor están apagadas por defecto.
25. `src/components/bases/import-flow.tsx:127-130`: si no sube el archivo original, la base se importa igual sin avisar.
26. `src/lib/campaigns.ts:614-617`: el teléfono del destinatario va al registro de Vercel en cada envío. No es mi capa.
27. `src/lib/landing-seguimiento.ts:42-99`: no consulta horario ni calendario. Un formulario de las 23:30 recibe la plantilla a las 23:35. Puede ser decisión del dueño: confirmar.

## Bien resuelto

Pausa general, detención en envíos automáticos, tope de 3 por persona y calendario en campañas y seguimiento frenan ante la duda. Las reservas atómicas evitan envíos dobles. Meta retiene los entrantes que fallan. El panel de seguimiento muestra su error.

## No revisado

`docs/redes` y `src/app/redes`; `agent.ts` completo (solo los cortes citados); asistente y Jarvis; marketing salvo lo citado; estadísticas, resultados y Hoy en detalle; las migraciones (índices únicos y RPC); nada en navegador ni en la base. No corrí typecheck ni pruebas: no cambié código.

## Herramientas

Bash, Read y Grep, más dos scripts de búsqueda en esta misma carpeta (`scan.py`, `scan2.py`). No usé skills, agentes ni conectores: la tarea era leer código, sin base ni rutas.
