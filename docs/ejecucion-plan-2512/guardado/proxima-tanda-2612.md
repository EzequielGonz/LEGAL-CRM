# Próxima tanda: líneas por QR y envíos (26/12)

No va en la publicación de esta noche. `proxima-tanda-2612.patch`: diez commits, sin migración. Se aplica con `git am` sobre `cee64d30` más `graves-de-lineas-2612.patch` y `turno-cedido-2612.patch`. Cuando esté `freno-automatico-2612.patch` hay que probarla encima.

**Estado (26/12, 10:20):** implementado y probado; nada publicado. 5.310 unitarias, 560 de integración, tipos, estilo y compilación sin fallas. Entra limpio sobre `7749bd93` con los dos parches de esta noche. Falta probarla con el freno automático y con líneas de verdad: no se tocó ni Meta ni Wasender.

**10:30, después de eso:** se sumaron dos commits. El noveno corrige el octavo: sin negocio, el enlace al borrador caía en Jurídico; lo frenó la guarda de separación. El décimo es de Chats. Con los dos: 5.311 unitarias, tipos y estilo sin fallas; la integración y la compilación se cortaron por un reinicio de la máquina y hay que repetirlas antes de publicar.

**Revisión aparte:** encontró cuatro fallas, corregidas en el séptimo commit. Sus pruebas fallan con el código anterior.

1. El rescate mandaba el presupuesto a quien había dicho que no en un audio o en un mensaje anterior, o había reclamado. Con un audio que no se pudo oír, tampoco sale.
2. Por una línea sin «Agente», el rescate gastaba el pedido de texto. Ahora queda para una persona.
3. El aviso de teléfonos fijos mostraba cifras de Marketing en los otros negocios.
4. Si dos fichas tenían el mismo fijo, la segunda quedaba y la campaña igual le escribía.

**Sin cubrir:** en el modo prueba, si la función se corta justo en el medio, el segundo mensaje puede quedar sin contestar hasta el próximo latido.

## Líneas por QR (los cuatro de `lineas-qr-antes-de-reconectar-2612.md`)

| # | Cómo queda |
| --- | --- |
| 1 | Tras un corte, el presupuesto que quedó listo sale antes de que conteste el bot, también en el rescate de la línea oficial. Usa la misma función que la recepción (`presupuesto-al-escribir.ts`), con su reserva: no sale dos veces ni a quien dijo que no |
| 2 | Sin crédito de Gemini, los chats siguen a la vista |
| 3 | Cada latido devuelve un solo chat entre todas las líneas, primero el que más esperó |
| 4 | Modo prueba, dos mensajes seguidos: contesta el segundo turno. Queda sin cubrir un instante muy corto: que el segundo mensaje entre justo cuando el primero está terminando |

Además, quien estaba cerrado y escribe durante una pausa recibe respuesta o queda para una persona con aviso. Antes, si el chat figuraba «cerrado», no pasaba ninguna de las dos.

## Envíos

| Qué | Por qué |
| --- | --- |
| Si apagan la línea o le cambian la línea a la campaña después de reservar a la persona, no sale y vuelve a la cola con el motivo | Pedido de Codex: salía igual por la de antes |
| Los teléfonos que parecen fijos van al final de la cola, menos en Jurídico | En 60 días, en Marketing llegó el 47 % de esos y el 82 % del resto; en Coberturas, 51 % y 72 %; en Jurídico, 65 % y 71 % |
| «Antes de lanzar» avisa cuántos parecen fijos, muestra quiénes son y los aparta con un toque, en todos los negocios | Pasan a un borrador nuevo con la misma configuración: no se borra a nadie ni cuentan como fallas. Con la campaña en curso, primero hay que pausarla |
| La lista de campañas avisa «Sin línea activa» en vez de «Enviando» | Dos de Jurídico tienen 565 personas esperando por una línea apagada |
| El mensaje de campaña guarda por qué línea salió | Para seguir de dónde vino cada mensaje |

**Cómo se reconoce un fijo:** la primera cifra del número propio, después del código de área, es un 4 (`pareceFijo`, en `src/lib/phone.ts`). Es una pista, no una prueba: hay negocios con WhatsApp en el fijo. No sirve mirar si Google lo publica con el 9: casi todos vienen sin él y muchos igual tienen WhatsApp.

## Pantallas

Vistas en el laboratorio, en PC y en celular: la lista con «Sin línea activa», el aviso de fijos, la lista de quiénes son y el pase al borrador, con un enlace para abrirlo. Sin errores ni desborde. De paso se corrigió el botón principal de «No encontramos esta página» y de la pantalla de error: en oscuro tenía letras blancas sobre crema.

## Chats

En una notebook (1366 de ancho y unos 650 de alto con la barra del navegador), con la plantilla al pie quedaban 52 a 76 puntos para los mensajes y el último quedaba tapado. Ahora quedan 154, o 257 con el cuadro para escribir. Si leés más arriba, un mensaje nuevo no te mueve: aparece «Hay mensajes nuevos». Medido en el laboratorio en los cuatro negocios, con una plantilla simulada.

## El freno por spam

Lo publica Velocidad con `freno-automatico-2612.patch`. `freno-por-spam-taller-2612.patch` es la versión del Taller y queda **solo como referencia, no se aplica**.
