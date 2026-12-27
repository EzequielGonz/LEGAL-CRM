# Las dos fallas que encontró Codex en la próxima tanda (26/12)

`proxima-tanda-revision-codex-2612.patch`: un commit. Se aplica con `git am` después de `proxima-tanda-captado-marketing-2612.patch`. **No está publicado ni encendido.** No trae migraciones.

| # | Qué pasaba | Cómo queda | Prueba |
| --- | --- | --- | --- |
| 1 | Un captado que escribía «cancelo la del lunes a las 10» repetía el día y la hora, y se tomaba como una confirmación: el recordatorio salía igual. También con «el lunes a las 10 no puedo atender» | Se saca lo que repite y se juzga el resto con la misma vara de siempre. Si cancela, cambia o avisa que no puede, el recordatorio no sale y lo ve una persona | `unitarias/arreglos-llamada-y-chat-2612` |
| 2 | Retenidos por QR: dos entregas que compartían el primer mensaje se trataban como iguales. Al pasar una, lo que la otra traía de más se perdía | Se compara mensaje por mensaje. Se cierra la copia solo si no trae nada más | `integracion/retenidos-qr-2612` |
| 3 | Retenidos por QR: la fila se daba por pasada antes de guardar los mensajes. Con una caída en el medio, se perdían | Sigue pendiente hasta que todo quedó guardado. La reserva dura cinco minutos y se puede retomar sin repetir | la misma: caída, falla al guardar y tres pedidos a la vez |

Hoy no hay ninguna línea por QR conectada: los puntos 2 y 3 no tienen efecto hasta que se conecte una.

## Controles, sobre la próxima tanda con los nueve parches

| Control | Resultado |
| --- | --- |
| Unitarias | 5.379 bien, 0 fallas |
| Integración completa | 650 bien, 0 fallas |
| Tipos, estilo y compilación | bien |

El lote 5A entra encima sin conflictos y con los tipos bien. Sus pruebas no se repitieron con estos dos parches abajo.

## Orden completo sobre la tanda cerrada

`proxima-tanda` · `proxima-tanda-pruebas` · `silencio-ante-contestador` · `contestadores-ajuste` · `proxima-tanda-arreglos` · `-arreglos-2` · `-arreglos-3` · `proxima-tanda-captado-marketing` · `proxima-tanda-revision-codex` · `-arreglos-4` · `lote-05a-en-curso`

## Qué no se probó

- Con un aviso real de Wasender que traiga varios mensajes: las entregas cruzadas son de prueba.
- Una frase fuera de las que están en la prueba puede salir mal. Ante la duda, el recordatorio no sale y lo ve una persona.
