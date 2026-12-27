# Marketing: el captado que contesta el día de la llamada (26/12)

**Estado:** implementado y probado en la base local. No publicado. Dirección le pregunta al dueño aparte.

## Qué pasaba

En Marketing, si la persona pidió presupuesto y después aceptó la llamada, el bot le pregunta qué día le queda bien y se apaga
en ese chat. La recepción seguía aplicando la regla del 16/10 («con presupuesto, la venta la sigue el bot») y salteaba el
camino del captado que vuelve a escribir: no tomaba el día, no se lo confirmaba y no lo marcaba «Captado: volvió a escribir».

El chat se seguía viendo en Captados («Día a confirmar») y en Prioritarios («Te contestó: lo atendés vos»), mezclado con el resto.

El 26/12 les pasó a los dos captados del día. En la base no hay casos de otro negocio.

## Qué cambia

| Caso | Antes | Ahora |
|---|---|---|
| Bot apagado, contesta el día | No se tomaba | Queda ese día y se le confirma (de 8 a 21; fuera de hora, el día queda y lo confirma una persona) |
| Bot apagado, escribe otra cosa | Sin marca | Queda para una persona, arriba, y no sale nada solo |
| Bot encendido, presupuesto pedido o enviado | Lo sigue el bot | Igual |
| Bot apagado y presupuesto listo para salir | Sale el documento y vuelve al bot | Igual |

Un solo archivo, `src/lib/inbound.ts`. Sin migraciones. No toca la guía ni la configuración de los bots.

## Dónde va cada parche

| Archivo | Sobre qué |
|---|---|
| `captado-marketing-2612.patch` | La versión del 26/12 a la noche, `1c6c74b3` |
| `proxima-tanda-captado-marketing-2612.patch` | Al final de la próxima tanda, después de `proxima-tanda-arreglos-3-2612.patch` |

No se aplican los dos: es el mismo cambio, escrito para cada versión.

## Qué se probó

| Control | Versión de la noche (`1c6c74b3`) | Próxima tanda, después de arreglos 3 |
|---|---|---|
| Unitarias | 5.304 bien, 0 fallas | 5.378 bien, 0 fallas |
| Integración completa | 565 bien, 0 fallas | 645 bien, 0 fallas |
| Tipos, estilo y compilación | bien | bien |
| La prueba nueva en una base igual a la real, sin las migraciones pendientes | 6 bien | no se corrió |

Después de esos controles solo cambió un comentario del código; se repitieron los tipos.

La prueba nueva es `tests/integracion/captado-marketing-presupuesto-2612.int.test.ts`. Sobre `cee64d30` sin el arreglo fallan los dos
casos de esta falla. Vale a cualquier hora: se corrió pasadas las 21 y con el reloj puesto a las 18.

## Qué no se probó

- Encima de la versión con el inicio nuevo: esa copia no está en GitHub.
- Con WhatsApp real.
- Los dos chats del 26/12 no se corrigen solos: hay que contestarles a mano.
