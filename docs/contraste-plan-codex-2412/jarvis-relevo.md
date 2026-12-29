# jarvis-relevo

En el código hay solo dos proveedores de IA conectados, Gemini y Claude (con Haiku como agente barato y respaldo), más una respuesta por reglas sin IA; no hay conexión con Codex, OpenCode ni otros. El respaldo de Gemini a Claude ya existe y avisa, pero no corre cuando Gemini llega a su tope ni tiene camino inverso. No hay ficha persistente por pedido ni reserva de gasto antes de llamar. Lo más grave: según las migraciones del repo, el gasto de Claude de los bots no se puede guardar y no cuenta para el tope de USD 120 (no comprobé la base ni corrí pruebas). También hay un caso chico en que el respaldo puede duplicar un pedido de código en la Bandeja.

## REL-1 · confirmado

- **Plan:** Pág. 18: hoy el panel contempla Gemini, Claude y respuestas por reglas; no hay Codex, OpenCode ni otros conectados. Tampoco hay un registro de proveedores con capacidades, costo máximo y última verificación.
- **Evidencia:** package.json: los únicos SDK de IA son @anthropic-ai/sdk y @google/genai; no hay variables ni URL de OpenAI, Codex u OpenRouter en src/. El modelo de Gemini sale de GEMINI_MODEL (src/lib/agentes/modelo.ts:36-38), la lista de Claude de la API (src/lib/claude/cliente.ts:31-50) y el barato es Haiku (src/lib/jarvis/respaldo.ts:96-101). No existe un registro común.
- **Qué hacer:** ninguna (no prometer Codex ni OpenCode dentro del panel; el registro, solo si se suma un tercer proveedor, que además sería pago a autorizar) (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Se sostiene lo central: package.json solo trae @anthropic-ai/sdk y @google/genai, y no hay cliente de OpenAI, Codex u OpenRouter en src/ (api.openai.com solo aparece en una regla de bloqueo, src/lib/claude/agente/reglas.ts:177). Le faltan dos cosas. 1) Hay un tercer camino en el código, Vertex (src/lib/agentes/modelo.ts:15; src/lib/agentes/vertex.ts:104-123; se usa en src/lib/agentes/servicio.ts:194). Es opcional y con credencial propia; no sé si está configurado. 2) Hay un informe parcial del modelo activo (modelo.ts:40-55, visible en src/components/configuracion/conexiones.tsx:25-36), aunque sin costo máximo ni última verificación. Además, decir que un tercer proveedor «sería pago» no vale para Codex: ORDENES.md:24 lo admite con el uso de ChatGPT del dueño.

## REL-2 · ya_resuelto

- **Plan:** Pág. 18: explicar al usuario cuándo se cambió de proveedor y por qué.
- **Evidencia:** src/lib/jarvis/respaldo.ts:68-78 arma el aviso con el motivo; src/app/api/jarvis/mensaje/route.ts:174-176 lo pega a la respuesta y devuelve motor y respaldo; src/app/api/asistente/general/route.ts:124-132 hace lo mismo. Único cambio callado: agente barato que falla y repite con Gemini (route.ts:148-155).
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. El aviso existe y llega a la respuesta (src/lib/jarvis/respaldo.ts:68-78; src/app/api/jarvis/mensaje/route.ts:174-176; src/app/api/asistente/general/route.ts:132). También avisa cuando se pidió Claude y no puede arrancar (src/lib/ia/eleccion.ts:72-81). Matiz: el cambio callado no es uno solo; si el agente barato no se puede usar desde el inicio, también sigue Gemini sin aviso (jarvis/mensaje/route.ts:88-99). No cambia la acción.

## REL-3 · parcial

- **Plan:** Pág. 19: si falta saldo antes de empezar, probar otro proveedor permitido dentro del presupuesto; si no, reglas y dejar pendiente.
- **Evidencia:** Ante 402, 429, 5xx o tiempo agotado Gemini pasa a Claude Haiku con su propio tope (respaldo.ts:16-27 y 47-56; route.ts:111-121 y 159-170); si no se puede, contesta por reglas (route.ts:57-77). No queda nada anotado como pendiente. Si el elegido es Claude y falla a mitad de llamada, no se prueba Gemini (route.ts:159; general/route.ts:135).
- **Qué hacer:** ninguna (el pendiente automático va junto con la ficha, REL-8) (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Bien descripto: respaldo a Haiku con el tope de Claude (src/lib/jarvis/respaldo-servidor.ts:14-46) y, si no, reglas (jarvis/mensaje/route.ts:57-77). El resumen del informe exagera al decir que no hay camino inverso: si Claude no puede arrancar por clave o por tope, responde Gemini con aviso (src/lib/ia/eleccion.ts:72-81; src/lib/ia/motor.ts:33-49), y si falla Haiku barato se repite con Gemini (jarvis/mensaje/route.ts:148-155). Solo falta cuando el Claude elegido se cae a mitad de llamada (route.ts:159; asistente/general/route.ts:135).

## REL-4 · confirmado

- **Plan:** Cuando Gemini llega a su tope de gasto (no por falta de saldo), Jarvis no prueba con Claude aunque Claude tenga margen.
- **Evidencia:** src/app/api/jarvis/mensaje/route.ts:101-108: tope.bloquea devuelve sinIA("tope") sin llamar a prepararRespaldo; general/route.ts:68-69 responde 503. ORDENES.md:23 autoriza el respaldo cuando Gemini no responde o no tiene crédito, y no habla del tope.
- **Qué hacer:** Preguntar al dueño; si dice que sí, llamar a prepararRespaldo en la rama del tope (respetando el tope de Claude). (tamaño chico, riesgo medio, toca bots)
- **Refutador:** se sostiene. jarvis/mensaje/route.ts:101-108 devuelve sinIA("tope") sin preparar respaldo, y asistente/general/route.ts:65-71 responde 503. Está bien que decida el dueño: ORDENES.md:23 habla de «no responde o no tiene crédito», no del tope. Está mal «toca: bots»: los bots tienen su propio freno (src/lib/ai-agent/agent.ts:549-572) y no hay que tocarlos. Antes de preguntar conviene saber que el 20/12 Claude ya estaba en USD 120,16 de 120 (cerebro/traspaso-sesion-2026-12-20-b.md:25): en ese estado el cambio no daría ningún respaldo.

## REL-5 · parcial

- **Plan:** Pág. 19: ante una falla en lectura, repetición acotada, sin ida y vuelta, y mostrar la hora de la última lectura buena.
- **Evidencia:** Hay una sola repetición y con plazo: route.ts:145-170 (respaldoUsado, 55 s) y respaldo.ts:29 y 47-56 (mínimo 8 s). Si no se pueden leer cifras lo dice y muestra «—», sin inventar ceros (src/lib/jarvis/sin-ia.ts:222-261). No muestra hora de última lectura buena ni enlace al origen.
- **Qué hacer:** Opcional: sumar «leído a las HH:MM» y el enlace en las tarjetas sin IA. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Una sola repetición y con plazo mínimo (jarvis/mensaje/route.ts:143-170; src/lib/jarvis/respaldo.ts:29 y 47-56). Las tarjetas sin IA muestran «—» y la nota «Cifras de la base, sin IA.», sin hora ni enlace (src/lib/jarvis/sin-ia.ts:222-261). El tipo de tarjeta ya admite enlace y otras lo usan (src/lib/jarvis/tablero.ts:157-158 y 199), así que esa parte es chica.

## REL-6 · parcial

- **Plan:** Pág. 19: si ya se guardó un borrador, continuar sin recrearlo.
- **Evidencia:** Con propuestas o borradores guardados no se repite el turno: viajan con el error (src/lib/asistente/motor.ts:801-810) y se muestran para confirmar (route.ts:57-77, 143-163; respaldo.ts:47-56). No duplica, pero tampoco retoma desde el identificador en el otro modelo.
- **Qué hacer:** ninguna (alcanza con que lo confirme una persona) (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. src/lib/asistente/motor.ts:801-811 adjunta lo ya guardado al error cuando hay propuestas o borradores, y la ruta no repite el turno y lo muestra (jarvis/mensaje/route.ts:57-77 y 143-163). No retoma desde el identificador. La excepción es el pedido de código de REL-7.

## REL-7 · confirmado

- **Plan:** Falla: si pedir_cambio_de_codigo ya escribió en la Bandeja y el modelo se corta después, el respaldo repite el turno y puede cargar el pedido dos veces.
- **Evidencia:** motor.ts:422-428, 754-758 y 972-976 llaman a dejarPedidoDeCodigo, que hace un insert sin control de repetidos (src/lib/jarvis/pedido-codigo-servidor.ts:26-40). motor.ts:805-806 solo frena la repetición si hay propuestas o borradores, así que ese pedido no cuenta. No ejecuta nada: queda «Espera tu permiso».
- **Qué hacer:** Marcar en el turno que hubo una escritura (pedido guardado) y adjuntarla a los parciales para que hayGuardado sea true y se muestre el enlace. (tamaño chico, riesgo bajo, toca otro)
- **Refutador:** se sostiene. pedir_cambio_de_codigo escribe directo y solo suma un enlace (src/lib/asistente/motor.ts:422-428 y 754-761). El insert no controla repetidos (src/lib/jarvis/pedido-codigo-servidor.ts:26-42) y los índices de bandeja_claude que hay en las migraciones no son únicos (0502_bandeja_claude.sql:38-39; 0636_oficina_agentes.sql:55; 0686_bandeja_pedido_codigo.sql:71-73). El catch solo mira propuestas y borradores (motor.ts:805-806). Sobra la cita motor.ts:972-976: es el agente del panel y este respaldo no lo repite. El arreglo también tiene que tocar parcialesDelError, cuya cuenta ignora los enlaces (motor.ts:621-625). Efecto a aceptar: ese turno cierra por reglas y no con Claude.

## REL-8 · confirmado

- **Plan:** Pág. 19: hoy no hay una ficha persistente por pedido (objetivo, exclusiones, límite de gasto, último paso confirmado, siguiente acción).
- **Evidencia:** Lo que queda son piezas sueltas: filas en asistente_acciones (motor.ts:224-233), la bitácora (route.ts:172-175) y el estado e intentos de las tareas de la Oficina (src/lib/oficina/empresa/servidor.ts:872-876). Ninguna permite retomar un turno de Jarvis con otro modelo.
- **Qué hacer:** No hacerlo entero ahora; si se quiere, empezar por guardar el pendiente cuando se sale por reglas. (tamaño grande, riesgo medio, toca base_de_datos)
- **Refutador:** se sostiene. No encontré una ficha por pedido con límite de gasto y último paso para retomar con otro modelo. La cita src/lib/oficina/empresa/servidor.ts:872-876 no muestra estado ni intentos: ahí está revisarConClaude; lo correcto es 628-632 y 899-900. Omite que las charlas de Jarvis sí se guardan, con sus propuestas y el estado actual (src/lib/asistente/charlas-servidor.ts:31-67; supabase/migrations/0634_asistente_charlas.sql). Si algún día se guarda el pendiente, conviene partir de ahí.

## REL-9 · confirmado

- **Plan:** Pág. 19: hoy no se reserva el gasto antes de llamar al modelo para conciliarlo después (Jarvis, chat y bots).
- **Evidencia:** Se chequea con caché y se anota al terminar: src/lib/presupuesto/servidor.ts:84-98 (60 s) y 186-193 (20 s); src/lib/presupuesto/llamada.ts:111-124. Los bucles de 8 vueltas no vuelven a mirar el tope (src/lib/claude/bucle.ts:53; motor.ts:491). Una llamada Gemini fallida anota 0. La Oficina sí estima antes (empresa/presupuesto.ts:239-242) y Claude Code revisa en cada paso (claude-code/agente.ts:86-90).
- **Qué hacer:** Mínimo: volver a chequear el tope entre vueltas del bucle. La reserva con conciliación, solo si se ven excesos reales. (tamaño chico, riesgo medio, toca otro)
- **Refutador:** se sostiene. Cierto: se chequea antes, con caché, y se anota después (src/lib/presupuesto/servidor.ts:84-98 y 186-199; src/lib/presupuesto/llamada.ts:111-127). Pero volver a chequear el tope entre vueltas no vería el gasto del turno en curso, porque se anota recién al final (src/lib/claude/bucle.ts:47-50, 79, 107 y 110; src/lib/asistente/motor.ts:794-812). Hay que sumar el costo acumulado del turno a lo ya gastado. En Claude Code sí sirve porque anota y vacía la caché en cada paso (src/lib/claude-code/agente.ts:86-93 y 158). La prueba propuesta fallaría con el arreglo tal cual.

## REL-10 · parcial

- **Plan:** Pág. 19: medir gasto por negocio, proveedor y tarea, con límites por turno y mes.
- **Evidencia:** Por proveedor sí (agent_turn_logs para Gemini, claude_gasto para Claude). Gemini tiene rubro y tope diario por perfil (presupuesto/servidor.ts:84-88). Claude no guarda rubro (supabase/migrations/0700_claude_chats.sql:78-94; src/lib/claude/precios.ts:152-170) y solo tiene tope mensual (servidor.ts:192). En Jarvis el límite por turno es de tiempo y vueltas, no de plata.
- **Qué hacer:** Si hace falta saber cuánto gasta Claude por negocio, sumar rubro_id a claude_gasto con una migración. (tamaño mediano, riesgo bajo, toca base_de_datos)
- **Refutador:** se sostiene. Cierto que claude_gasto no guarda rubro (supabase/migrations/0700_claude_chats.sql:78-94; src/lib/claude/precios.ts:152-170) y que el tope general de Claude es solo mensual. Pero «solo tiene tope mensual» no vale para todo: la Oficina tiene cupo mensual propio de Claude y tope por tarea (src/lib/oficina/empresa/presupuesto.ts:32 y 240-250), y Claude Code tiene topeUsd por tarea (src/lib/claude-code/agente.ts:95-100). La columna origen ya da un reparto grueso por uso. Sumar rubro_id es migración: necesita OK del dueño (ORDENES.md:15).

## REL-11 · confirmado

- **Plan:** Falla: el gasto de Claude de respaldo de los bots no se puede guardar, así que no cuenta para el tope de USD 120.
- **Evidencia:** src/lib/ai-agent/agent.ts:144 anota con origen "bots", pero el CHECK de claude_gasto solo admite chat, jarvis, oficina, cerebro y code (supabase/migrations/0702_claude_code.sql:89-90). El insert falla y solo queda un console.error (src/lib/presupuesto/llamada.ts:89-97). Según el repo; no comprobé la base.
- **Qué hacer:** Comprobar el CHECK en la base y, si es así, migración repetible que sume 'bots' (se aplica con OK del dueño; no toca la configuración de los bots). (tamaño chico, riesgo medio, toca base_de_datos)
- **Refutador:** se sostiene. src/lib/ai-agent/agent.ts:144 y 153 anotan con origen «bots»; el CHECK vigente admite chat, jarvis, oficina, cerebro y code (supabase/migrations/0702_claude_code.sql:89-90) y ninguna migración posterior lo cambia. El fallo queda en un console.error (src/lib/presupuesto/llamada.ts:89-98). La prueba existente no lo detecta porque solo mira la fila armada en memoria (tests/unitarias/claude-respaldo-bots-1212.test.ts:57-66). Aplicar la migración en producción requiere pedido u OK del dueño (ORDENES.md:15). El arreglo solo no alcanza: ver el primer faltante.

## REL-12 · parcial

- **Plan:** Pág. 19: reconocer negaciones, voseo, correcciones y «solo borrador»; si el pedido es ambiguo, limitarlo a lectura.
- **Evidencia:** No hay un filtro por código que deje el turno en solo lectura: eso queda a criterio del modelo. La red que sí existe es que lanzar, publicar y escribirle a alguien está vedado (motor.ts:963) y el resto queda como propuesta a confirmar. respaldo.ts:137-164 (esTareaSencilla) solo decide qué modelo usar.
- **Qué hacer:** ninguna por ahora (la confirmación humana cubre el riesgo; no tocar el prompt de los bots) (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** NO se sostiene como estaba. Es falso que lanzar, publicar y escribirle a alguien esté vedado. motor.ts:963 consulta HERRAMIENTAS_VEDADAS, y esa lista está vacía (src/lib/jarvis/seguridad.ts:12); esPropuestaVedada siempre devuelve false (seguridad.ts:45-48). Desde el 22/11 Jarvis puede proponer lanzamientos, publicaciones y respuestas, siempre con tarjeta y confirmación reforzada o código (seguridad.ts:4-7, 15-18 y 67-75; src/lib/asistente/herramientas.ts:114). Tampoco «el resto queda como propuesta»: el pedido de código se escribe directo en la Bandeja (motor.ts:422-428). Sí es cierto que no hay un filtro por código que deje el turno en solo lectura y que esTareaSencilla solo elige modelo (src/lib/jarvis/respaldo.ts:155-164). La acción «ninguna» puede mantenerse, pero no apoyada en una veda que no existe.

## Fuera del plan

- El gasto de Claude de los bots no se registra: origen "bots" (src/lib/ai-agent/agent.ts:144) no está permitido por el CHECK (supabase/migrations/0702_claude_code.sql:89-90), así que el tope de USD 120 cuenta de menos. Falta comprobarlo en la base.
- Posible pedido de código duplicado en la Bandeja cuando entra el respaldo: src/lib/asistente/motor.ts:805-806 no cuenta la escritura de src/lib/jarvis/pedido-codigo-servidor.ts:26-40.

## Lo que sumó el refutador

- Lo que consume Claude como respaldo de los bots se carga además a la cuenta de Gemini: los tokens del turno van a agent_turn_logs con proveedor fijo «gemini_api» y sin precio (src/lib/ai-agent/agent.ts:508-528) y gasto_gemini_resumen suma todas las filas sin filtrar proveedor ni modelo (supabase/migrations/0638_gasto_gemini_tope.sql:64-73), a precio de Gemini. Si solo se arregla el CHECK de REL-11, el mismo turno queda contado en los dos topes. Falta comprobar en la base cuántas filas hay.
- El respaldo de los bots no usa Haiku: resolverModeloClaude() se llama sin pedido (src/lib/ai-agent/agent.ts:124), así que toma el modelo predeterminado o el primero de la lista (src/lib/claude/modelos.ts:80-83), que puede ser más caro. Justo ese gasto es el que no se registra (REL-11). Cambiarlo toca configuración de los bots: lo decide el dueño.
- La veda de herramientas de Jarvis es código sin efecto: la lista está vacía (src/lib/jarvis/seguridad.ts:12), pero motor.ts:783 y 963 conservan mensajes que dicen que lanzar, publicar y escribir «lo hacen los dueños». Lleva a leer mal la seguridad, como le pasó al informe. Hoy la única barrera es la confirmación de la persona (seguridad.ts:67-75). Conviene confirmar con el dueño si sigue queriendo que Jarvis pueda proponer lanzamientos.
- El tope de Claude ya estaba superado el 20/12 (USD 120,16 de 120, cerebro/traspaso-sesion-2026-12-20-b.md:25). Mientras siga así, el respaldo de Gemini a Claude existe en el código pero no puede gastar, y si Gemini cae Jarvis termina en reglas. El informe lo presenta como disponible. No comprobé el estado de hoy.
- Vertex es un tercer camino a un modelo ya escrito en el código (src/lib/agentes/modelo.ts:15; src/lib/agentes/vertex.ts:104-123; src/lib/agentes/servicio.ts:194) y el informe no lo nombra, aunque el encargo preguntaba qué proveedores hay conectados de verdad. No sé si tiene credencial cargada.
