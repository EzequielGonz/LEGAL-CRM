# Oficina (/oficina) · prueba con clics · 27/11

Producción, sesión del panel, tema oscuro, 1440 px. Scripts y registros en esta carpeta (`01`…`12`, `*.log`).
Claude figuraba «sin conectar» toda la corrida, así que «Arrancar ahora» fue siempre por el plan B con Gemini.

## Qué se probó y qué pasó

| # | Acción | Esperado | Resultado |
|---|--------|----------|-----------|
| 1 | Abrir /oficina | Barra, pestañas, tareas | 200. Barra y 5 pestañas bien. Con la escena 3D el navegador de prueba (sin placa de video) no respondió a clics en 15-30 s; el resto se probó en el plano liviano. |
| 2 | Tarea vacía y solo espacios | Aviso, sin pedido | «Escribí la tarea para la oficina.» Sin pedido. Bien. |
| 3 | Tarea con teléfono, correo, documento con y sin puntos (inventados) | Frenarla | «Sacá teléfonos, documentos o correos…». Sin pedido, el texto se conserva. Bien. |
| 4 | Alcance: un rubro, varios (0, 1, 2; juntos y separados), 4 juntos, 4 separados, panel | Texto de ayuda y bloqueo si no hay rubro | Todos correctos; «varios» sin rubro deshabilita el botón. |
| 5 | Cantidad de respuestas: 0, -5, 999, 2.7, vacío | Ajuste a 1-101 | 0, -5 y vacío pasan a 1; 999 a 101; 2.7 queda escrito. |
| 6 | Texto de 5000 caracteres | Límite visible | Se corta en 4000 sin avisar ni contador. |
| 7 | Crear tarea de Coberturas, 2 respuestas, con dos clics en el mismo instante | Una tarea | Dos tareas y dos ordenamientos de Gemini (201 y 201). |
| 8 | Crear tarea con doble clic real de mouse | Una tarea | Una sola: a los 200 ms el botón ya dice «Ordenando…» deshabilitado. Tardó 12,7 s y el ordenamiento cayó a «palabras» sin avisar. |
| 9 | «Arrancar ahora» (doble clic), formulario cerrado | Aviso de que lo toma Gemini y avance | Un solo pedido (503) y después Gemini en mis 2 tareas (38 s y 43 s). Botón «Arrancando…» 85 s. La barra y las pestañas se actualizaron solas. Ningún mensaje visible en toda la vuelta. |
| 10 | Ver resultado, arena y juez | Ranking, puntajes, motivo | Se ven: ganador, puntaje por respuesta, motivo del juez, costo y modelo; cada respuesta se despliega. Markdown sin interpretar. |
| 11 | Aprobar lo hecho por Gemini | Bloqueado | «Aprobar» deshabilitado con «Falta el repaso de Claude…». Bien. No se aprobó nada. |
| 12 | Pedir cambios: vacío, con teléfono, 1500 caracteres, real con doble clic | Validar y volver a la mesa | 400 «Contá qué cambiar.», 400 por dato personal, corta en 1000, 200 con un solo pedido. Vuelve a la mesa de entrada. |
| 13 | «Que lo haga Gemini» sobre la tarea con cambios pedidos (1 respuesta, doble clic) | Nueva versión que respete el cambio | Un pedido, 200 en 18 s. La nueva versión ignoró el cambio pedido. |
| 14 | Descartar: vacío, «ok», real | Motivo obligatorio | 400 dos veces con mensaje claro; 200 y pasa a «Cerradas» con la nota. |
| 15 | Tarea de código para Jurídico + Marketing por separado | 2 tareas agrupadas, Gemini no la toma | 2 tareas con «0 de 2 rubros listos»; en cada una «Cambia el código del panel: lo hace Claude.» sin botón. Bien. |
| 16 | «Arrancar ahora» solo con tareas de código, formulario abierto y cerrado | Mensaje claro | 503. Con el formulario abierto: «Claude no está conectado y las tareas que esperan son de código, publicación o envío…». Con el formulario cerrado: nada visible. |
| 17 | Bandeja por perfil | Cada rubro ve lo suyo | Coberturas y Autos: 0 tareas de prueba; Jurídico y Marketing: la propia. Bien. Descartar pide 3 letras; 200 con un pedido. |
| 18 | Chat con un agente: preguntas rápidas, vacío, con teléfono, mensaje real con Enter | Respuestas locales, freno, tarea en la mesa | Preguntas sin pedidos; vacío deshabilitado; teléfono frenado; el mensaje real creó una tarea en 9,6 s. Cayó en Jurídico sin preguntar. |
| 19 | «Que lo haga Gemini» directo, mirando la oficina | Agentes trabajando | 15 s. Solo la etiqueta de la tarjeta dijo «Gemini trabajando»; la barra siguió en «0 trabajando» y los agentes en «Libre» o «En cola». |

## Hallazgos

Ver la lista devuelta (misma numeración de gravedad). Resumen:

- Alto: pedir cambios no llega a Gemini; «Arrancar ahora» no muestra ningún mensaje si el formulario está plegado.
- Medio: tarea de panel o conjunta sin forma de descartarla mientras está pendiente; el chat manda la tarea a Jurídico sin decirlo; el enlace «Pedírselo a Jarvis» lleva el dato personal que se acaba de frenar; la oficina no muestra a nadie trabajando con el botón de Gemini; resultado con Markdown crudo; avance al 100 % en tareas que volvieron a la mesa.
- Bajo: doble alta con dos clics simultáneos; alta lenta sin aviso de que Gemini no ordenó; sin mensaje de éxito al decidir; nota compartida entre «cambios» y «descartar»; campo numérico; textos; juez que pone 10/10; descartadas invisibles en la Bandeja.

## Creado en producción y cómo quedó

5 tareas, todas con «PRUEBA AUDITORÍA 27/11» en el pedido, todas descartadas con ese motivo:

1. Coberturas, texto (doble por los dos clics simultáneos): 2 tareas. Descartadas desde la Oficina.
2. Jurídico y Marketing, código: 2 tareas. Descartadas desde la Bandeja de cada perfil.
3. Jurídico, texto (desde el chat con un agente): 1 tarea. Descartada desde la Oficina.

Además quedaron 3 intentos de arranque «sin disparador» en el historial (no se pueden archivar desde la pantalla).
Gemini: 8 acciones (4 ordenamientos, 4 corridas), de USD 2,81 a USD 2,89 del mes.
La tarea ajena que estaba en la mesa de entrada no se tocó.

## Sin probar

- Escena 3D en movimiento: el navegador de prueba no tiene placa de video y la página quedó sin responder.
- «Arrancar ahora» con Claude conectado, y el límite de 15 minutos entre arranques.
- Aprobar una entrega: no hubo ninguna propia aprobable.
- Tarea de «Todo el panel» o conjunta de punta a punta: no se podía dejar descartada si quedaba pendiente.
- Tope de gasto de Gemini alcanzado, corrida con error de Gemini y corrida de 20 o más respuestas.
- Teléfono y modo claro.
