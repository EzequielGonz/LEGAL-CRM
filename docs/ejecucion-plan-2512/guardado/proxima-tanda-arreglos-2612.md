# Arreglos de la revisión aparte de la próxima tanda (26/12)

`proxima-tanda-arreglos-2612.patch`: ocho commits. Se aplica con `git am` después de `contestadores-ajuste-2612.patch`. Resuelve los puntos 1 a 10 de `proxima-tanda-revision-2612/LEEME.md`, la hora de la llamada que se corría sola y cuatro de las bajas. **Nada de esto está publicado ni encendido.** No trae migraciones.

| Punto | Qué hace ahora | Prueba |
| --- | --- | --- |
| 1 (grave) | A quien ya se le había intentado y mientras esperaba le llegó otra campaña, el motor no le escribe en frío: cierra la fila con el motivo. La vista previa usa la misma regla | `unitarias/arreglos-envios-2612` |
| 2 (grave) | El celular del vendedor, asesor, contador, productor, gestor, agente o abogado no le gana al teléfono de la persona, y en cada fila se cambia de columna solo entre las que son seguro de ella | `unitarias/arreglos-planillas-2612` |
| 3 | Volver gente a la cola en una campaña terminada la deja en pausa con el motivo: sale cuando la reanudan. Si no volvió nadie, sigue terminada | `integracion/arreglos-envios-2612` |
| 4 | La espera por Meta no se borra al terminar un envío ni se acorta, y deja de mostrarse si la reanudaron | ídem |
| 5 | A quien Meta avisó «falló» y después «entregado» o «leído» se le corrige el estado y no vuelve a la cola, tampoco si ya había vuelto | ídem |
| 6 | Fecha, hora, estado o último WhatsApp no son la columna del teléfono, y una fecha con hora no se lee como número | `unitarias/arreglos-planillas-2612` |
| 7 | Arriba del cuadro del chat: «Escribió desde el …, que no es el de la ficha: tu respuesta le llega ahí» | `unitarias/arreglos-llamada-y-chat-2612` |
| 8 | Si el día de la llamada lo puso el equipo, sus recordatorios salen aunque alguien le haya escrito. Un mensaje del equipo que no salió no cuenta | `integracion/arreglos-llamada-2612` |
| 9 | «Hasta mañana», «buenas noches» o «gracias por avisar» no sacan los recordatorios; «mañana» no cuenta si la llamada es mañana | ídem y unitaria |
| 10 | Una foto o un PDF sin texto no cambian el día. Un audio lo sigue viendo una persona | `integracion/arreglos-llamada-2612` |
| La hora | «Dale, el martes» con la llamada el martes a las 16:30 la confirma y no la corre a la hora fija | ídem |
| Bajas | Captados y cerrados por teléfono no entran como nuevos; las notas de la ficha no pisan lo que sumó el asistente; en Incidencias van primero los mensajes de personas; al pasar un retenido se abre el chat al que fue | `integracion/arreglos-bajas-2612` |

Cada prueba falla con el código anterior y pasa con el arreglo.

## Controles, sobre el commit final

| Control | Resultado |
| --- | --- |
| Unitarias | 5.365 bien, 0 fallas |
| Integración completa | 631 bien, 0 fallas |
| Tipos, estilo y compilación | bien |
| Con la base igual a la real | 50 bien y 5 fallas esperadas: las de reservas, que piden la 0720. Son las mismas con el código anterior |
| Pantalla | el aviso del chat, visto en PC y celular en el laboratorio |

La integración completa y la compilación corrieron con siete commits y el octavo entró en el medio (una sola escritura en el aviso de entrega y una prueba): sus archivos se volvieron a correr después.

## Orden completo sobre el corte de esta noche

`proxima-tanda-2612` → `proxima-tanda-pruebas-2612` → `silencio-ante-contestador-2612` → `contestadores-ajuste-2612` → `proxima-tanda-arreglos-2612` → `lote-05a-en-curso`. Los seis entran con `git am` sin conflictos.

## Lo que queda anotado, sin tocar

- **La respuesta o el captado de una campaña rechazada** que en verdad son de la que sí llegó (también en la 0741): lo decide el dueño antes de aplicar la 0741.
- **La baja pedida desde un número ya corregido** queda solo en el nuevo: pide dos registros y poder levantarlos juntos. No sale en pocas líneas.
