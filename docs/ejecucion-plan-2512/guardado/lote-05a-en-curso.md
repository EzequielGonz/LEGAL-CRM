# Lote 5A: compradores, derivaciones, importe y cobro (26/12, en curso)

`lote-05a-en-curso.patch` son dos commits y se aplica con `git am` encima de `proxima-tanda-2612.patch`: entra sin choques. **No está para publicar ni para aplicar migraciones** (0736 a 0739, solo archivo).

**Estado (26/12, 14:40):** las dos fallas de la segunda revisión están corregidas: el resultado elegido en la ficha se perdía si además se cambiaba la nota, y una pregunta de llamada podía salir justo cuando el caso se derivaba. Derivaciones 42 de 42, rutas 15 de 15 y captación 14 de 14, con tipos y estilo sin fallas. Falta la integración completa y la compilación encima de la próxima tanda.

**Aceptado y anotado:** si un caso ya derivado y con resultado se marca «Perdido» después de aplicar la migración y antes de publicar el código, y nadie lo abre en el medio, nace como «En gestión» o «Cerrado» y no como «Perdido». Se evita publicando el código enseguida después de la migración; si pasa, se corrige desde la ficha.
