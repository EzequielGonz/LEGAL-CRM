# Lote 5A: compradores, derivaciones, importe y cobro (26/12)

`lote-05a-en-curso.patch`: tres commits. Se aplica con `git am` encima de `proxima-tanda-2612`, también con los dos parches chicos de después. **No está para publicar ni para aplicar migraciones** (0736 a 0739, solo archivo).

**Estado (26/12, 15:30):** implementado y probado encima de la próxima tanda; nada publicado. 5.361 unitarias y 673 de integración sin fallas, con tipos, estilo y compilación bien. Las dos fallas de la segunda revisión están corregidas. Falta verlo en pantalla (viene con el 5B) y probarlo con una base sin sus migraciones.

**Aceptado y anotado:** si un caso ya derivado y con resultado se marca «Perdido» después de aplicar la migración y antes de publicar el código, y nadie lo abre en el medio, nace como «En gestión» o «Cerrado» y no como «Perdido». Se evita publicando el código enseguida después de la migración; si pasa, se corrige desde la ficha.
