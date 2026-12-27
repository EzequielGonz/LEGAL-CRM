# Tercera revisión de la próxima tanda (26/12, 19:50): solo envíos

Sobre `73d3f21b` (arreglos 2). **Ninguna grave.** De los seis renglones de «Envíos» de `SEGUNDA.md`, cinco quedaron cerrados y uno en parte. Planillas y llamadas las leyó Dirección línea por línea: sin fallas.

Controles completos sobre `73d3f21b`, 19:47: 636 de integración y 5.389 unitarias pasan, 0 fallas, 21 salteadas a pedido (piden navegador), tipos y estilo bien.

| # | Falla | Gravedad | ¿Ya estaba en lo de esta noche? | Arreglo pedido | Prueba |
|---|---|---|---|---|---|
| 1 | En un recontacto a propósito («Incluir también a los ya contactados»), quien ya estaba perdido o captado **antes** de sumarlo queda cerrado al reintentar y no recibe nunca | Media | No | En `antes-de-reintentar.ts`, cerrar por captada o perdida solo si pasó después de `desdeElIntento(f)`, como con los mensajes. La fecha sale de `captured_at` y del evento que ya lee `cuandoSePerdio`. Sin fecha, cerrar como ahora. En tandas, sin una consulta por persona | `r3-nuevas` T1 y T1b |
| 2 | Si un pedido falla mientras otro suma gente, la campaña puede quedar «finalizada» con gente en la cola, y el reintento automático la reabre | Baja | Sí, y era peor | En `sinQueSalgaSola`, después de devolverla a «finalizada», volver a leer la cola y, si hay alguien, `pausar()` | `r3-hueco2`, `r3-mas` T7 |
| 3 | Si el aviso de «entregado» o «leído» entra justo entre la última comprobación y la marca de envío, sale el segundo mensaje | Baja | Sí, con más tiempo de exposición | En `marcarCampana`, con entregado o leído, corregir también la fila «enviando» de ese `message_id` cuando `send_started_at` es null, y sacarle el `claim_token`: la marca de envío da falso y no sale | `r3-nuevas` T3 |

Anotado, no frena: si se reanudó antes y la pausa entre tandas termina después que la espera anotada, la ficha sigue diciendo «Espera por Meta» (`en-curso-frenada.ts:66`). Es solo texto y ya pasaba.

Las pruebas se copian a `tests/unitarias/` sin el `.txt`. En `r3-nuevas`, T1, T1b y T3 muestran la falla: después del arreglo tienen que decir lo contrario.
