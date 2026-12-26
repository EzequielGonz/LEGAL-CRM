# Respuestas vacías del bot de Marketing (26/12)

No va en la publicación de esta noche. `silencio-ante-contestador-2612.patch`: un commit, sin migración ni cambios en la guía o la configuración del bot (orden 32). Se aplica con `git am` sobre `cee64d30` más `graves-de-lineas-2612`, `turno-cedido-2612`, `freno-automatico-2612`, `freno-y-rescate-2612` y `proxima-tanda-2612`, en ese orden.

**Estado:** implementado y probado; nada publicado. 574 de integración y 5.316 unitarias, tipos y estilo sin fallas. Meta y el modelo, simulados. **Falta un ajuste chico (Dirección, 15:10):** una persona que contesta «gracias por su consulta, lo charlamos el lunes» en menos de 90 segundos pasa por contestador. Dirección ya sumó este parche a la próxima tanda; Bandeja manda el ajuste aparte. **Lectura del Taller (26/12, 15:00):** leído entero; ese caso no lo vio. Aplica encima de los 42 commits de `proxima-tanda-2612` y pasan sus unitarias. El Taller tenía otro arreglo para lo mismo, solo por el texto; se descartó porque este reconoce más: 20 de los 40 chats de 30 días, contra 17.

## Por qué pasa

Es la guía, no el modelo. La guía le pide dejar la respuesta vacía ante un contestador automático. El bot obedece, pero el código no reconoce al contestador, lo toma por una falla, repite la llamada y pasa el chat a una persona.

| Prueba (base real, solo conteos) | Resultado |
|---|---|
| Cómo terminaron las 15 vacías de hoy | Las 15 con «fin: STOP»: terminó bien y no escribió nada. Ninguna cortada por largo ni por seguridad |
| Letras escritas y razonamiento | 0 de salida; unos 330 de razonamiento, 501 como máximo. No se quedó sin lugar |
| Qué había del otro lado | En 8 de los 9 chats de hoy, un saludo de negocio («gracias por comunicarte», «bienvenido a») |
| Cuánto tardó en llegar el primer mensaje (10 días) | Vacías: 57 s la mitad. Contestadores ya reconocidos: 57 s. Personas a las que el bot contestó: 9 minutos |
| Consecuencia | 29 de los 42 chats de Marketing que esperan a una persona vienen de esto |

El motivo se guarda en `agent_turn_logs.error` recién desde hoy. Las de antes no lo tienen, pero son iguales en salida y razonamiento. No falta guardar nada más.

## Cuánto se achica

34 chats de Marketing en 21 días:

| | Hoy (9) | Antes (25) |
|---|---|---|
| Ya los reconoce lo publicado | 0 | 13 |
| Suma el menú corto de esta noche | 3 | 0 |
| Suma este parche | 1 | 3 |
| Siguen yendo a una persona | 5 | 9 |

## Qué cambia el parche

1. Si el modelo calló y el mensaje es un saludo de negocio que llegó en 90 segundos o menos, es un contestador aunque termine en pregunta. No vale si alguien habla de sí o pide algo: ante la duda, lo ve una persona.
2. Si calló y no es claro, pasa a una persona como hoy, pero sin mandar «te contacta un asesor» a algo que contestó en segundos. Hoy, en 5 de los 6 chats que siguieron, lo que volvió llegó en segundos, como de una máquina.
3. Prioritarios mostraba como «Nadie le contestó» los contestadores que reconoció el modelo: 9 chats en los últimos tres días. Ya no.

No cambia los chats que hoy esperan: esos se resuelven a mano.

## Lo que queda, y necesita al dueño

Callar es ambiguo: no se distingue «es una máquina» de «no supe qué decir». La salida de fondo es que el bot lo diga con una acción propia en vez de dejar la respuesta vacía. Toca su guía, así que no se hizo.
