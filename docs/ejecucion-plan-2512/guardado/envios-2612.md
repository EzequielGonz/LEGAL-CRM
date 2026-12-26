# Envíos: lo de esta noche y lo que sigue (26/12)

## Esta noche: `freno-por-spam-2612.patch`

Dos commits, sin migración. Va después de `graves-de-lineas-2612.patch` y se lleva bien con `turno-cedido-2612.patch`.

**Qué pasó:** Meta limitó por spam la línea de VITA a las 08:07 y a las 09:00 el Cerebro creó y lanzó solo un recontacto por ella. El freno pausaba lo que estaba en curso, pero no impedía lanzar otra cosa.

**Cómo queda:** nada automático (campañas del Cerebro y seguimientos) sale por una línea limitada hasta pasadas 24 horas y hasta que una persona reanude alguna de las que quedaron pausadas. Si no se puede leer el freno, tampoco sale. Un 131048 al mandar un seguimiento frena la línea y la tarea espera, antes se daba por fallida. Lo que lanza una persona sigue igual, con su aviso.

## Publicación siguiente: `envios-2612.patch`

Cuatro commits, sin migración, encima de lo anterior.

| Qué | Por qué |
| --- | --- |
| Si apagan la línea o le cambian la línea a la campaña después de reservar a la persona, no sale y vuelve a la cola con el motivo | Pedido de Codex: salía igual por la de antes |
| Los teléfonos que parecen fijos van al final de la cola, menos en Jurídico | En 60 días, en Marketing llegó el 47 % de esos y el 82 % del resto; en Coberturas, 51 % y 72 % |
| La lista de campañas avisa «Sin línea activa» en vez de decir «Enviando» | Dos de Jurídico tienen 565 personas esperando por una línea apagada |
| El mensaje de campaña guarda por qué línea salió | Para poder seguir de dónde vino cada mensaje |
