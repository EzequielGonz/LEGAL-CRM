# Tercera vuelta de arreglos de la próxima tanda (26/12)

`proxima-tanda-arreglos-3-2612.patch`: dos commits. Se aplica con `git am` después de `proxima-tanda-arreglos-2-2612.patch`. Resuelve los tres puntos de `proxima-tanda-revision-2612/TERCERA.md`. **No está publicado ni encendido.** No trae migraciones.

| # | Cómo queda | Prueba (falla con el código anterior) |
| --- | --- | --- |
| 1 | El reintento se cierra por captada o perdida solo si pasó después del intento, o desde que está en la campaña. La fecha sale de `captured_at` y del evento de cierre, leídos de a 100 personas. Sin fecha, se cierra | `unitarias/arreglos-envios-2612` (recontacto) e `integracion/arreglos-envios-2612` (perdido) |
| 2 | `sinQueSalgaSola` vuelve a leer la cola después de devolverla a «finalizada» y, si hay alguien, la pausa | unitaria «un pedido falla mientras otro suma a alguien» |
| 3 | Con «entregado» o «leído», la fila «enviando» de ese mensaje se corrige y pierde la reserva si el envío no empezó. Con el envío empezado no se toca. Es la misma escritura de antes, no una más | dos unitarias y una de integración |

En las pruebas `r3-nuevas`, T1 y T1b van a seguir diciendo que la cierra: cargan a la persona sin `captured_at` ni evento, así que cae en «sin fecha». Con la fecha, sale.

El segundo commit es solo de pruebas: la base falsa de `etapa1a-recepcion` ignoraba las condiciones «o» y daba por cambiada una fila que la base de verdad no toca. Ahora las cumple, y una prueba de integración confirma que un «entregado» tardío no cambia una fila cerrada por falla.

## Controles

| Control | Resultado |
| --- | --- |
| Unitarias, commit final | 5.378 bien, 0 fallas |
| Integración completa | 638 bien, 0 fallas (con el primer commit; el segundo suma una, corrida aparte y bien) |
| Tipos, estilo y compilación | bien |

Orden completo sobre `1c6c74b3`, con `git am` sin conflictos: los seis de `proxima-tanda-arreglos-2-2612.md`, después este y al final `lote-05a-en-curso`.
