# Segunda revisión de la próxima tanda (26/12, 19:19)

Dos revisores que no escribieron los arreglos, sobre `proxima-tanda-arreglos-2612.patch`. Las pruebas en memoria están al lado (`r2-*` envíos, `v2-*` planillas y llamadas). Controles de Dirección: 630 de 631 de integración, 5.384 unitarias, tipos y estilo bien; la que falló es un choque entre pruebas (`arreglos-bajas-2612` deja 120 avisos que `lineas-qr-2612` cuenta).

**Decisión de Dirección: no agregar más reglas.** Donde una regla de texto o de títulos falla dos veces, se vuelve a lo publicado hoy y se deja solo el cambio seguro.

## Planillas: volver al orden publicado

El arreglo trae dos fallas graves nuevas: «Teléfono fijo» le gana a «Celular con WhatsApp» y toda la base entra con fijos; y «Celular del médico» le gana a «Teléfono del trabajador». Además, filas que hoy entran quedan «Sin teléfono» («Teléfono casa | Celular» con Celular vacío).

- Queda como hoy el orden para elegir la columna. Única excepción: si están «Celular» (o «Móvil», «WhatsApp») y «Teléfono» con el título exacto, gana el celular, y si esa celda está vacía se usa «Teléfono».
- Se saca el cambio de columna por fila en cualquier otro caso.
- Se conservan: teléfono imposible con su motivo, archivo sin títulos, una fecha no es un teléfono y completar lo que falta.
- Prueba: una tabla de títulos reales que compare con lo publicado hoy; cada diferencia tiene que estar escrita y querida.

## Llamadas

| Qué | Dónde | Cómo queda |
| --- | --- | --- |
| «Mañana me operan» ya no frena el recordatorio | `citas/llamada-reglas.ts:345-348` | Solo no frena si el mensaje entero es saludo, agradecimiento o confirmación. Si queda otra cosa, frena como antes |
| «Mejor mañana» confirma la llamada de la semana que viene | `citas/llamada.ts:252-253` | Es la misma llamada solo si coincide la fecha, no el día de la semana |
| Confirmar repitiendo la hora exacta saca los recordatorios (ya estaba) | `llamada.ts:320`, `llamada-reglas.ts:316-322` | Comparar hora y minutos, y aceptar «hoy» y «mañana» |
| Con la marca del equipo no se mira lo que el equipo escribe después | `llamada.ts:460-477` | Vale lo escrito después de mover el día |

## Envíos

| Punto | Falta | Arreglo |
| --- | --- | --- |
| Nueva, media | En un recontacto a propósito, si Meta rechaza al momento, la persona queda cerrada y no recibe nunca | Sin fecha de envío, contar solo lo que llegó desde que se la sumó a esta campaña |
| 1 | Si la otra campaña llegó antes del rechazo y la persona contestó después, igual le sale el mensaje en frío | Con un intento previo, si hay un mensaje de la persona posterior, se cierra con el motivo |
| 3 | Dos pedidos a la vez dejan la campaña terminada con gente en la cola; y sumar gente a una terminada tampoco la pausa | Deshacer solo si la pausa la puso ese pedido; pausar también al sumar |
| 4 | La ficha de la campaña sigue diciendo que espera | Pedir `batch_paused_until` en `preparacion/route.ts:21` y mostrarla solo si es la espera de Meta |
| 5 | A quien ya estaba en la cola con el «entregado» guardado, o mientras está «enviando», le sale dos veces | En el motor, justo antes de marcar el envío, mirar los avisos guardados si ya hubo un intento |
| Bajas | A un captado o perdido por teléfono el reintento le escribe igual (ya estaba); con número sin WhatsApp entra en «incluir contactados» | El motor cierra la fila si está captada o perdida; esos no se suman a `respondieron` |
