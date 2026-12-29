# Qué se perdió de la preview vieja (984386c7)

25/12/2026. Cuatro lectores compararon por función los 63 archivos de ese commit (13/12) con `917b5b00`, y un revisor aparte intentó refutar cada «perdido». Cierra el punto 0A.3 de la matriz de Codex.

| Estado | Funciones |
|---|---|
| Sigue igual | 22 |
| Reemplazada por algo mejor | 19 |
| Descartada a propósito | 11 |
| Falta y conviene recuperar | 21 |
| Falta y no hace falta | 6 |

## Se recuperan ahora

| Qué | Etapa del plan |
|---|---|
| Si se toma o se devuelve el chat desde la ficha o desde el hilo, los dos lugares muestran enseguida quién atiende. | 4 |
| Mientras se guarda el cambio de agente, la casilla queda bloqueada con «Guardando…» y no se puede enviar. | 4 |
| Con la ventana de 24 h cerrada no se puede escribir ni mandar texto libre: solo reabrir con una plantilla aprobada. | 4 |
| Mientras un mensaje se está enviando, el campo no deja escribir, para no perder lo que se teclea. | 4 |
| En pantallas de menos de 1280 px, la ficha se abre como diálogo: el foco entra y vuelve, Escape la cierra y el chat de atrás queda inactivo. | 4 |
| Un chat sin mensajes lo dice: «Todavía no hay mensajes en esta conversación». | 4 |
| El campo de mensaje avisa que el chat se toma al enviar. | 4 |
| Enter no manda el mensaje mientras el teclado está componiendo una letra. | 4 |
| En «Resolver acá», la lista dice que no queda nadie solo si lo comprobó; si no, avisa que no pudo comprobar los pendientes. | 4 |
| Al derivar desde la lista, queda claro que solo se registra y que no se envió ningún mensaje. | 4 |
| Los ejemplos de los campos de la lista sirven para cualquier rubro, y el destinatario se limita a 200 caracteres. | 4 |
| La lista de captados sin derivar muestra la fecha solo si es la de captación. | 4 |
| El universo mostraba la hora de la última lectura y avisaba «No se pudo actualizar» cuando fallaba. | 6 |
| Al volver a la pestaña después de un rato, el universo se actualizaba en el momento, sin lecturas encimadas. | 6 |
| Desde el planeta de un rubro, abrir la Oficina con los agentes de Captación de ese rubro ya filtrados. | 6 |
| Lo último que decidió el Cerebro aparecía justo debajo del mapa, antes de la explicación «Quién sabe qué». | 6 |
| El título y el botón de cerrar quedaban fijos al recorrer un panel largo. | 6 |
| Escribir varias palabras en cualquier orden, por ejemplo «Captación VITA», y encontrar esa mesa. | 2 |
| Filtrar los agentes por «En actividad», «En auditoría» o «Reciben pedidos», y ver primero a los que están trabajando. | 2 |
| Ver en la lista si un puesto recibe pedidos o es solo de consulta. | 2 |
| Leer debajo del pedido que va a la mesa de entrada del sector cuando lo mandás, sin nombrar al comité. | 2 |

La salida desde el planeta de un rubro a la Oficina filtrada espera al buscador de la Oficina.

## No se recuperan

- En la ficha, «Anotar recordatorio» aparece después de «Qué sigue» y no antes de la etapa.
- La tarjeta mostraba «N para revisar →» y no decía «Todo al día» si quedaban oportunidades marcadas para revisar.
- Ir del Cerebro al centro de trabajo con un enlace directo.
- Entrar desde un rubro del universo del Cerebro y que la Oficina abra con la mesa de ese rubro ya buscada.
- En los agentes de Captación, un botón «Preparar pedido de seguimiento» dejaba escrito un pedido editable para ordenar charlas pendientes, sin mandar nada.
- Ir de la Oficina al «Centro de actividad» con un enlace.

## Descartadas a propósito

- Podía buscar y ver la actividad de «Todos los negocios» juntos. (ORDENES.md, regla 10 («rubros separados»); CLAUDE.md, «Cada rubro separado: nada de un perfil se ve ni se abre desde otro»)
- En la vista previa, el panel era de solo lectura: frenaba cambios, avisos entrantes de WhatsApp y tareas automáticas, y mostraba «Vista previa · Solo lectura». (cerebro/traspaso-sesion-2026-12-19-b.md:34 («sin openai-servidor.ts ni preview.ts»); 226a1546: «Sin modo vista previa». Reemplazo previsto: cerebro/contraste-plan-codex-2026-12-24.md:45-47 y 132)
- Podía cargar una clave de OpenAI para sumar ese modelo pago en «Pensar juntos». (ORDENES.md, reglas 8 y 20; cerebro/plan-2026-12-19.md:17; cerebro/traspaso-sesion-2026-12-19-b.md:34)
- Los accesos de arriba (Cerebro, Oficina, Jarvis y otros) se veían planos, alineados a la izquierda y en tres columnas en el celular. (src/components/perfiles/accesos-centrales.tsx:4 («22/11, pedido del dueño»))
- Buscar y ver actividad de «todos los negocios» juntos. (ORDENES.md:14 (rubros separados), CLAUDE.md:37, cerebro/02-ordenes-vigentes.md:64, reviews/auditoria-ramas-2026-12-19.md:431)
- Sumar a OpenAI como tercera voz en «Pensar juntos», con botón propio, permiso por envío, tope de 2.000 caracteres y aviso de costo. (reviews/auditoria-ramas-2026-12-19.md:424 y :431; cerebro/plan-2026-12-19.md:17; cerebro/traspaso-sesion-2026-12-19-b.md:34; CLAUDE.md «Única restricción». La orden vigente habilita Codex con el plan )
- Ver en Conexiones si OpenAI estaba configurado. (reviews/auditoria-ramas-2026-12-19.md:405 y :431)
- Un filtro frenaba nombres, datos personales, enlaces y claves antes de mandar texto a OpenAI. (reviews/auditoria-ramas-2026-12-19.md:431)
- Una vista previa de solo lectura que frenaba envíos y gastos (de mis archivos, solo la prueba). (reviews/auditoria-ramas-2026-12-19.md:427 y :431; cerebro/traspaso-sesion-2026-12-19-b.md:34)
- Al salir del edificio, los botones decían «plaza» en vez de «costanera». (Pedido del dueño del 12/12, ciudad tipo Puerto Madero (cerebro/conversaciones/2026-12-12.md:785), y pedido para la Oficina con costanera (cerebro/conversaciones/2026-12-19.md:311))
- Un borrador preparado en el centro aparecía escrito, sin enviarse, en el Jarvis de los cuatro perfiles. (ORDENES.md:14 (rubros separados); mensaje del commit 226a1546; tests/unitarias/centro-trabajo.test.ts:200 y :213-214)
