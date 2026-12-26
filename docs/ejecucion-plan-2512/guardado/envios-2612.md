# Arreglos de envíos del 26/12

## El freno por spam lo publica Velocidad

Va esta noche con `freno-automatico-2612.patch`. `freno-por-spam-taller-2612.patch` es la versión del Taller y queda **solo como referencia, no se aplica**. Dos cosas para comparar: un 131048 al mandar un seguimiento frena la línea y la tarea queda esperando, no fallida; y se vuelve a mirar el freno justo antes de crear la campaña.

## Publicación siguiente: `envios-2612.patch`

Cuatro commits, sin migración, encima de `graves-de-lineas-2612.patch`.

| Qué | Por qué |
| --- | --- |
| Si apagan la línea o le cambian la línea a la campaña después de reservar a la persona, no sale y vuelve a la cola con el motivo | Pedido de Codex: salía igual por la de antes |
| Los teléfonos que parecen fijos van al final de la cola, menos en Jurídico | En 60 días, en Marketing llegó el 47 % de esos y el 82 % del resto; en Coberturas, 51 % y 72 % |
| La lista de campañas avisa «Sin línea activa» en vez de decir «Enviando» | Dos de Jurídico tienen 565 personas esperando por una línea apagada |
| El mensaje de campaña guarda por qué línea salió | Para poder seguir de dónde vino cada mensaje |

**Cómo se reconoce un fijo:** la primera cifra del número propio, después del código de área, es un 4 (`pareceFijo`, en `src/lib/phone.ts`). Es una pista, no una prueba: hay negocios con WhatsApp en el fijo. No sirve mirar si Google lo publica con el 9: casi todos vienen sin él y muchos igual tienen WhatsApp.
