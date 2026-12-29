# Revisión de los arreglos de la rama por otro modelo (5/12)

Notas completas del subagente, tal como las entregó. Auditadas por Claude por muestreo. Sin datos personales ni claves.

## Revisión adversarial de los arreglos de la auditoría
Rama `claude/great-meitner-w1idrk`, carpeta `/home/user/LEGAL-CRM-auditoria`. Revisé solo leyendo: no modifiqué nada, no compilé, no corrí pruebas y no me conecté a la base.

No hay migraciones en el diff: no se toca nada de `supabase/`. Ningún commit bloquea la publicación. Hay tres arreglos que conviene hacer antes de publicar.

### (a) Commit → veredicto → problemas

| Commit | Qué arregla | Veredicto | Problemas |
|---|---|---|---|
| 6b63e3fb Perfil activo | Del todo | Menor | 1) `RecordarPerfil` está en el layout raíz, así que también corre en /login y /landing. Ahí `POST /api/perfiles/activo` da 401 y se repite en cada navegación. 2) La cookie se guarda recién después de mostrar la pantalla: si el dueño hace clic rápido a una pantalla común sin `?perfil=`, se abre con el perfil anterior. 3) La variable `avisado` no se entera si otra pestaña cambia la cookie. La prueba es casi toda por texto del código; la función pura sí está probada. |
| 9cf53cc0 Metadata Wasender (K012) | Del todo | Menor | `sumarMetadataMensaje` lee y después escribe, sin bloqueo. Si el eco (`src/lib/wasender/entrada.ts:167`) pone `wasender_pendiente:false` entre la lectura y la escritura, vuelve a quedar `true`. Es casi inofensivo porque `external_message_id` ya cambió. La prueba con cliente falso es buena. |
| a0839f05 Latido y seguimiento | Del todo | Menor · **cambia envíos** | Antes, si fallaba la programación, no salía nada; ahora salen los seguimientos vencidos igual. Es seguro porque la base revalida con `followup_gate` (migración 0201) si la persona respondió o está detenida. El ítem `latido_etapas` aparece en los 4 perfiles, lo cual es correcto porque es del sistema. |
| 748297f1 Formularios y respuesta manual | Del todo | Conviene revisar · **cambia envíos** | 1) Ante un fallo pasajero de Meta, el primer mensaje del formulario queda «fallido» y no se reintenta: esa persona no lo recibe nunca. 2) Si la función se corta entre guardar el mensaje como reserva y enviarlo, queda en «enviando» para siempre. 3) Una conversación sin canal se rechaza con un texto que habla del «formulario de la web», que no corresponde. La reserva no está probada en ejecución. |
| 0684c630 Respuesta vacía del bot | En parte | **Conviene arreglar** · **cambia gasto de IA y atención** | Ver punto 1 de la lista (b). Además: si el modelo no devuelve ni texto ni herramientas, se reintenta, lo que suma gasto de IA. Si `atencionDelAgente` falla dentro del try, se registra como falla del modelo y el rescate repite las herramientas. |
| 8146bf7f Jarvis | Del todo | Sin objeciones | Baja el gasto de IA: la IA solo se usa con `?ia=1`. |
| d152742f Salud completa | Del todo | Menor | La barra hace más consultas (con memoria de 60 s). El filtro por perfil se respeta. |
| 81ca1114 Anillo de Activos | Del todo | Menor | 1) Si la cuenta falla, el título dice «No se pudo contar» pero el anillo muestra un número igual. 2) «Al menos N esperan» puede contar de más, porque «te escribieron» incluye gente que ya fue contestada en parte. |
| 2e8db6be Estado de canales | Del todo | **Conviene arreglar** | Ver punto 2 de la lista (b). Además: Configuración puede tardar hasta 7 s más en cargar mientras consulta a Meta. |
| 69a1b220 «Esperan respuesta» | Del todo | Menor | La fila «Atender a N personas…» puede repetir gente que ya cuenta en «Responder a N». |
| dd3a52cf, 4246bd54, 932dc3aa Chat | Del todo | Menor | El hilo trae solo los últimos 300 mensajes. Si entre ellos no hay ninguno de la persona, el chat dice «todavía no escribió». No hay error de hidratación: el aviso de 24 h se calcula en el navegador. |
| 2bffa0d3 Prueba del cerebro | Del todo | Sin objeciones | — |
| 5d92e06f Gasto y entrantes de Wasender | En parte | Menor | 1) El gasto que no se pudo guardar solo queda en el registro (`[gasto-sin-registrar]`); el tope sigue sin contarlo. 2) Los eventos de Wasender sin línea no se cuentan como falla. |
| a5246a91, 9a296f57 CSS | Del todo | Sin objeciones | — |
| da49efcd Laboratorio (pedidos de mejora) | En parte | **Conviene arreglar** | Ver punto 3 de la lista (b). Además: el límite de 100 pedidos es de todos los rubros juntos, así que pueden faltar pendientes viejos de un rubro. El texto se corta en el primer «]»: si el nombre del rol tiene «]», sale mal. |
| 68fceb84 Campañas: tilde de «Línea que envía» (W111) | Del todo | Menor · solo pantalla, no cambia envíos | 1) Si Meta tarda, el detalle de campaña espera hasta 7 s. Cuando Meta no responde, el resultado no se guarda en memoria y cada carga vuelve a esperar. 2) Con Meta caído, el renglón dice «no se pudo comprobar con Meta», sin tilde. Es correcto, pero puede asustar. |
| b13af03e IA sin crédito | Del todo | Menor · no cambia envíos | 1) Salud mira solo el último error de las 24 h. Si se recargó el saldo y no hubo errores nuevos, sigue en rojo «La IA está sin crédito» hasta que pasan las 24 h. Caso: error 402 a las 10:00, recarga a las 11:00 y todo bien después → la barra sigue roja hasta las 10:00 del día siguiente. 2) El bot (`agent.ts`) sigue tratando el 402 como falla pasajera y lo reintenta. No es un retroceso, porque sin crédito no se gasta. |
| 2fc95aa4 Marca: el brief conserva el contacto | Del todo | Menor | `fusionarContactoDeMarca` (`src/lib/marca-contacto.ts`) conserva solo valores de texto. Si algún dato guardado del contacto es un objeto (por ejemplo, redes anidadas), se pierde al guardar. Hoy el tipo (`src/lib/contenido/brief.ts:27`) solo tiene whatsapp, web y dirección, así que no encontré un caso real. |

### (b) Lo que conviene arreglar antes de publicar, en orden

**1. 0684c630 · el bot ahora pausa chats en los que antes se callaba a propósito.**
- `escalar_a_humano` devuelve la instrucción `ninguna` («No respondas nada más.», `src/lib/ai-agent/agent.ts:710` y `847-852`) para seis categorías que no pausan el chat: error_plantilla, error_archivo, error_asociacion, envio_incierto, motivo_historico y diferencia_migracion (`captacion/reglas.ts`).
- Caso: el bot escala por `error_plantilla` y no escribe texto → esperado: silencio y el bot sigue activo, como antes → real: `destinoSinTexto` da `pedir_persona`, se pausa el chat y se crea una tarea de atención.
- Arreglo: si la última herramienta devolvió la instrucción `ninguna`, tratarlo como silencio intencional y no pedir una persona. Sumar una prueba de ese caso.

**2. 2e8db6be · alarma roja falsa para perfiles que andan solo por Wasender.**
- La regla `perfilesSinLineaActiva` (`src/lib/salud/reglas.ts` ~196, `src/lib/salud/index.ts` ~141) solo mira las líneas de Meta (`profile_lines`).
- Caso: un perfil tiene credenciales de Meta cargadas, sus líneas de Meta apagadas y una línea de Wasender conectada → esperado: sin alarma → real: ROJO «no tiene una línea de WhatsApp activa… el bot no recibe ni contesta», en la barra de todas sus pantallas.
- Arreglo: contar también las líneas de Wasender habilitadas y conectadas de ese rubro, o bajar el aviso a amarillo cuando hay Wasender.

**3. da49efcd · los pedidos de mejora de un rubro llegan al navegador de los otros.**
- `GET /api/agentes/pedidos` (`src/app/api/agentes/pedidos/route.ts:17`) devuelve los últimos 100 pedidos de todos los rubros, y recién el navegador filtra por el prefijo `[Rubro · `.
- Caso: el dueño abre el Laboratorio de Coberturas → la respuesta trae también los pedidos de Jurídico y Marketing. Además, el PATCH no comprueba a qué rubro pertenece el pedido que cambia.
- Arreglo: recibir el rubro en la consulta, filtrarlo en la base y comprobar el rubro en el PATCH.

**4. 748297f1 · el primer mensaje del formulario sin reintento.**
- Decidir con el dueño si se acepta. Si no, reintentar los «fallido» por error pasajero de Meta, con tope, y dar por vencidos los «enviando» de más de unos minutos.

### (c) Se pueden publicar tal cual

8146bf7f, 2bffa0d3, a5246a91, 9a296f57, d152742f, 9cf53cc0, a0839f05, 5d92e06f, 6b63e3fb, 81ca1114, 69a1b220, dd3a52cf, 4246bd54, 932dc3aa, 68fceb84, b13af03e y 2fc95aa4. Todos con observaciones menores como mucho.

Conviene esperar a corregir 0684c630, 2e8db6be y da49efcd. 748297f1 puede salir si el dueño acepta que no haya reintento.

### (d) Lo que no se pudo comprobar leyendo

- Si Next 15 pasa `sec-fetch-dest` y `sec-purpose` al middleware en todas las navegaciones.
- Cuánto tardan de verdad Configuración y el detalle de campaña con la consulta a Meta.
- Si hoy algún perfil funciona solo con Wasender (define si la alarma falsa ya aparece).
- Qué hace Gemini en la práctica ante la instrucción «ninguna».
- El texto exacto del error 402 de Gemini (la detección se basa en el texto del mensaje).
- Cómo se ven las pantallas en claro y oscuro, y si hay errores de hidratación en ejecución.

Herramientas usadas: solo Bash de lectura (git show, git log, grep, sed). No usé skills, plugins ni conectores.
