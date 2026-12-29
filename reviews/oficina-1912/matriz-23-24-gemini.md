# Matriz de pruebas · órdenes 23 y 24 (Oficina, Gemini, 19/12)

Pedida por Claude a la Oficina del panel (tarea `70971983`). Hecha por Gemini (arena, ganó R2 de 3), **sin repasar**: Claude la usa para auditar las pruebas de `fix/ordenes-23-24-1912`.

| # | Tema | Dado que… | Cuando… | Entonces… |
|---|---|---|---|---|
| 1 | 131049 / Flujo | La campaña está activa y la línea en verde | Meta devuelve 131049 | La campaña y la línea siguen activas; no se pausa nada |
| 2 | 131049 / Reintento 1 | Hubo un rechazo 131049 hoy a las 14:00 | Pasan 96 h en horario laboral | Sale el reintento 1 |
| 3 | 131049 / Éxito 1 | El contacto esperaba el reintento 1 | El reintento se entrega | Se cierra el contador y sigue el flujo normal |
| 4 | 131049 / Reintento 2 | El reintento 1 volvió con 131049 | Se registra el segundo fallo | Se programa el reintento 2 a los 4 días |
| 5 | 131049 / Tope | El reintento 2 volvió con 131049 | Ya van 2 reintentos | No hay tercer intento |
| 6 | 131049 / Pausa manual | Hay un reintento para hoy | El dueño pausó la campaña | No sale y la campaña sigue pausada |
| 7 | 131049 / Archivada | Hay un reintento para hoy | La campaña está archivada | Se cancela y no se reanuda |
| 8 | 131049 / Terminada | La base ya salió entera | Llega el día 4 de un 131049 | Sale solo el reintento, sin prospectos nuevos |
| 9 | 131049 / Ventana | Los 4 días se cumplen fuera de horario | El latido lo detecta | Espera a la ventana del rubro |
| 10 | 131049 / Línea | Falla un mensaje de VITA por 131049 | Llega la fecha | Sale solo por la línea de VITA (CIVIL) |
| 11 | Tope 100 / Suma | Un rubro mandó 60 de la empresa | Entran 40 más de la empresa | Suman 100 y frena el resto del día |
| 12 | Tope 100 / Límite | El rubro ya mandó 100 | Entra otro | Queda para el día siguiente; no pasa de 100 |
| 13 | Calidad verde | Línea verde | Se calcula el cupo | 100 |
| 14 | Calidad amarilla | Línea amarilla | Se calcula el cupo | No se reduce: 100 |
| 15 | Calidad roja | Línea roja | Se intenta mandar | Cupo 0 |
| 16 | Recuperación | Pasa de roja a verde | Se recalcula | Vuelve el cupo, restando lo ya enviado ese día |
| 17 | Rubros | Jurídico llegó a 100 | Coberturas manda | Coberturas sigue hasta sus propios 100 |
| 18 | Aislamiento | Falla una línea de Marketing | Se evalúa Autos | Autos sin cambios |
| 19 | Medianoche | 23:59 AR con el cupo en 100 | 00:00 AR | El contador vuelve a 0 (hora argentina, no UTC) |
| 20 | Dos latidos | Dos latidos a la vez | Reclaman el mismo reintento | Uno solo envía; sin duplicados |
| 21 | Dos latidos y tope | Van 99 | Dos envían en paralelo | Sale 1 y cierra en 100 |
| 22 | Wasender | Error de red en Wasender | Se lee el error | No aplica la lógica de 131049 (es de Meta) |

Ojo al usarla: el tope de 100 es de la **empresa autónoma** (orden 24); las campañas de los dueños tienen su propio límite diario.
