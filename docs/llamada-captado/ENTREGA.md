# Llamada al captado y recordatorios (05/12)

Pedido del dueño del 05/12, para los 4 rubros. Rama `claude/sweet-carson-rlq97z`.

## Qué hace

| Momento | Qué pasa | Quién lo ve |
|---|---|---|
| Queda captado | Se crea sola una cita «Llamada al captado» el próximo día hábil a las 10:00, con la etiqueta «día a confirmar» | Equipo, en Citas |
| 2 minutos después (después del cierre del bot) | Sale el menú: «¿qué día te queda mejor? 1. Lunes … 5. Viernes» y «¿a la mañana o a la tarde?» | Prospecto |
| Contesta («el martes a la tarde», «3», «mañana a la mañana») | La cita se corre (mañana 10:00, tarde 16:00), queda «día elegido» y se le confirma el día | Los dos |
| Contesta «no puedo» u «otro día» | Se le vuelve a preguntar el día | Prospecto |
| Contesta otra cosa | No se toca nada: va a una persona como hasta hoy | Equipo |
| Un día antes (día hábil anterior, a la misma hora; para un lunes, el sábado) | 1.er recordatorio con el día y que puede reprogramar | Prospecto |
| Una hora antes | 2.º recordatorio, también con la opción de reprogramar | Prospecto |
| En Citas | Botón «Elegir día»: Lunes a Viernes y Mañana o Tarde. «Mover» sigue para una hora exacta. Los dos reprograman los recordatorios | Solo el equipo |

Quién llama, según el rubro: «un abogado del estudio» (Jurídico), «un asesor» (Coberturas), «un asesor comercial» (0 km), «una persona de nuestro equipo» (Marketing, sin nombre propio porque suele ser el de un negocio).

## Controles antes de cada envío

- Pausa general de envíos: no sale nada.
- Contacto detenido: se cancela.
- Franja de envíos (lunes a sábado 8 a 21): fuera de horario se corre a la próxima franja; si ya no llega antes de la llamada, se cancela.
- Cita cancelada, realizada o ausente: no sale.
- Ventana de 24 h de WhatsApp cerrada:
  - por Wasender sale igual;
  - por Meta solo con plantilla aprobada; sin plantilla queda «a revisar» y no sale.
- La pausa del chat después de captar no frena los recordatorios (es la pausa de la gestión comercial del bot).

## Plantillas de Meta (categoría «Utilidad», idioma es_AR)

Están en `src/lib/plantillas/propuestas.ts` (propósito `recordatorio_llamada`), con ejemplos reales para la revisión de Meta y un botón «Cambiar el día»; tocar el botón vuelve a preguntar el día.

1. `recordatorio_llamada_dia_antes`: «Hola, te recordamos que {{1}} te llama {{2}}. Si ese día no podés, tocá «Cambiar el día» o escribinos por acá y lo pasamos al día que quieras.» ({{1}} = «el martes 9 a la tarde», {{2}} = quién llama según el rubro).
2. `recordatorio_llamada_1h`: «Hola, en una hora te llama {{1}}. Si no podés atender, tocá «Cambiar el día» o decinos por acá qué día te queda bien y lo reprogramamos.»

Se mandan a revisión desde el panel (Plantillas, por archivo o «Enviar a Meta» por línea). Meta cobra cada envío de una plantilla de utilidad, como las campañas.

## Archivos

- `src/lib/citas/llamada-reglas.ts`: reglas puras (día, franja, horarios, lectura de la respuesta, textos).
- `src/lib/citas/llamada.ts`: creación, cambio, respuesta entrante y envío de cada tarea.
- `src/lib/captacion/index.ts`: al captar se crea la llamada (nunca frena la captación).
- `src/lib/inbound.ts`: la respuesta del captado con un día corre la cita.
- `src/lib/citas/index.ts`: la cola de citas ejecuta las tareas nuevas.
- `src/lib/messaging.ts` y `src/lib/contacto/origen.ts`: origen nuevo «recordatorio_cita».
- `src/app/api/appointments/[id]/llamada/route.ts`, `.../mover/route.ts`, `src/components/agenda/*`: menú en Citas.
- `supabase/migrations/0653_llamada_captado.sql`.
- `tests/unitarias/llamada-captado.test.ts`.
