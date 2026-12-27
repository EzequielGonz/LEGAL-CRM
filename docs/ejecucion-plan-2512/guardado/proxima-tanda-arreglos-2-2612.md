# Segunda vuelta de arreglos de la próxima tanda (26/12)

`proxima-tanda-arreglos-2-2612.patch`: tres commits. Se aplica con `git am` después de `proxima-tanda-arreglos-2612.patch`. Resuelve `proxima-tanda-revision-2612/SEGUNDA.md`. **Nada de esto está publicado ni encendido.** No trae migraciones.

## Planillas: vuelven al orden publicado

La columna del teléfono se elige igual que hoy en el panel (`bcf0fa74`). Única diferencia: «Celular», «WhatsApp» o «Móvil» le gana a «Teléfono» cuando los dos títulos son exactos. Si esa celda está vacía **o no trae un número** («no tiene»), vale «Teléfono»: si no, una fila que hoy entra quedaba afuera. La tabla con 32 títulos y 19 filas, comparada con lo publicado, está en `unitarias/arreglos-planillas-2612`; cada diferencia está escrita ahí.

Sigue como hoy, a propósito: un «Número» suelto le gana a «Teléfono de contacto», y si «Celular» trae un fijo y «Teléfono» un celular, ahora queda el fijo. Las dos se corrigen eligiendo la columna a mano.

## Llamadas

| Qué | Cómo queda |
| --- | --- |
| «Mañana me operan» | Frena, como lo publicado. Solo no frena si el mensaje entero es saludo, agradecimiento o acuse |
| «Mejor mañana» con la llamada de la semana que viene | La mueve: es la misma llamada solo si coincide la fecha |
| Repetir la hora exacta («el martes a las 16:30», «mañana a las 10») | La confirma: compara hora y minutos |
| Día puesto por el equipo | La marca guarda el momento: cuenta lo que el equipo escribe después de mover el día |

## Envíos

| Punto | Cómo queda |
| --- | --- |
| Recontacto rechazado en el momento | Sin fecha del intento, cuenta lo que llegó desde que se la sumó a la campaña |
| 1, 5 y captados | `envios/antes-de-reintentar.ts`: pegado a la marca de envío y solo si ya hubo un intento, el motor mira si al final le llegó, si está captada o cerrada y si escribió después. La vista previa usa la misma función |
| 3 | `sinQueSalgaSola`: pausa antes, comprueba después y solo deshace quien pausó, con la cola vacía. También al sumar gente |
| 4 | La ficha pide `batch_paused_until`, y la espera se muestra solo si es la de Meta |
| Sin WhatsApp | Un captado o cerrado con número sin WhatsApp no entra en «incluir contactados» |

Vale para las campañas de Meta. Las de WhatsApp por QR no miran esto, igual que antes.

`arreglos-bajas-2612` deja sus avisos como revisados y ya no le cambia la cuenta a `lineas-qr-2612`.

## Sobre las pruebas en memoria del revisor

- **H (captado o perdido)** va a seguir diciendo que envía: la campaña falsa no trae la tabla `opportunities`, y lo que se le agrega con `m.base.filas(...)` no se guarda. Guardándola con el cliente no envía (`unitarias/arreglos-envios-2612`).
- **A (recontacto)** usa una persona sumada en octubre: con la regla «desde que se la sumó», lo que le llegó el 18/12 cuenta. Con la persona sumada hoy, sale.

## Anotado, sin tocar

- «Mejor a la tarde», sin nombrar el día, con la llamada de la semana que viene la pasa a esta semana. Ya estaba en lo publicado.
- La respuesta o el captado de una campaña rechazada (también en la 0741) lo decide el dueño. La baja pedida desde un número ya corregido necesita dos registros.

## Controles, sobre el commit final

| Control | Resultado |
| --- | --- |
| Unitarias | 5.370 bien, 0 fallas |
| Integración completa | 636 bien, 0 fallas |
| Tipos, estilo y compilación | bien |
| Con la base igual a la real | 46 bien y 5 fallas esperadas, las de reservas que piden la 0720 |

Orden completo sobre `1c6c74b3`, con `git am` sin conflictos: `proxima-tanda-2612` → `proxima-tanda-pruebas-2612` → `silencio-ante-contestador-2612` → `contestadores-ajuste-2612` → `proxima-tanda-arreglos-2612` → `proxima-tanda-arreglos-2-2612` → `lote-05a-en-curso`.
