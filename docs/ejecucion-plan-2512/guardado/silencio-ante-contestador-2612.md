# Respuestas vacías del bot de Marketing (26/12)

No va en la publicación de esta noche. Son dos parches, uno encima del otro: `silencio-ante-contestador-2612.patch` y `contestadores-ajuste-2612.patch`. Sin migración ni cambios en la guía o la configuración del bot (orden 32).

**Orden para aplicar**, con `git am` sobre el corte de esta noche: `proxima-tanda` → `proxima-tanda-pruebas` → `silencio-ante-contestador` → **`contestadores-ajuste`** → `lote-05a-en-curso`. Comprobado: entran los cinco sin choques.

**Estado (26/12, 15:40):** implementado y probado; nada publicado. Con el ajuste puesto: 618 de integración y 5.357 unitarias sin fallas, tipos y estilo bien. Meta y el modelo, simulados. No se repitió la batería con el lote 5A encima, solo que entra. Falta una revisión aparte del ajuste.

**Qué corrige el ajuste:** «gracias por su consulta, lo charlamos el lunes», contestado en menos de 90 segundos, pasaba por contestador y nadie lo veía. Lo marcó Dirección. Ahora un no, un plan, un día, un pedido o algo de su negocio lo descartan, y lo ve una persona. Las seis frases de Dirección y otras parecidas están en la prueba. Reemplaza a una primera versión del ajuste (`400de32d`) que sacaba la regla entera.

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

40 chats en 30 días que por esto pasaron a una persona (35 de Marketing, 3 de Jurídico y 2 de Coberturas). Solo conteos, sin leer mensajes:

| | Marketing | Los demás |
|---|---|---|
| Ya los reconoce lo publicado | 13 | 2 |
| Suma el menú corto de esta noche | 3 | 0 |
| Suma este parche, ya ajustado | 2 | 0 |
| Siguen yendo a una persona | 17 | 3 |

Sin el ajuste, este parche sumaba 4 en Marketing (20 en total). Con una lista corta de descartes seguían siendo 20, pero deja pasar más frases de personas. Se eligió la lista amplia, que deja 18: ante la duda, lo ve una persona.

## Qué cambia

1. Si el modelo calló y el mensaje es un saludo de negocio que llegó en 90 segundos o menos, es un contestador aunque termine en pregunta. No vale si dice algo propio o pide algo.
2. Si el bot calló y no es claro que sea un contestador, pasa a una persona como hoy, pero sin mandar «te contacta un asesor» a algo que contestó en segundos. Hoy, en 5 de los 6 chats que siguieron, lo que volvió llegó en segundos, como de una máquina.
3. Prioritarios mostraba como «Nadie le contestó» los contestadores que reconoció el modelo: 9 chats en los últimos tres días. Ya no.

No cambia los chats que hoy esperan: esos se resuelven a mano.

## Lo que queda, y necesita al dueño

Callar es ambiguo: no se distingue «es una máquina» de «no supe qué decir». La salida de fondo es que el bot lo diga con una acción propia en vez de dejar la respuesta vacía. Toca su guía, así que no se hizo.
