# Lote 5A: compradores, derivaciones, importe y cobro (26/12)

`lote-05a-en-curso.patch`: cuatro commits. Se aplica con `git am` al final, después de `proxima-tanda-arreglos-3-2612`. **No está para publicar ni para aplicar migraciones** (0736 a 0739, solo archivo).

**Estado (26/12, 15:00):** implementado y probado encima de la próxima tanda; nada publicado. 5.361 unitarias y 673 de integración sin fallas, con tipos, estilo y compilación bien. Las dos fallas de la segunda revisión están corregidas. Falta verlo en pantalla (viene con el 5B).

**26/12, 20:15:** encima de las tres vueltas de arreglos, 5.387 unitarias y 696 de integración sin fallas, con tipos, estilo y compilación. En una base sin sus migraciones no rompe nada de lo que ya andaba: derivar, anotar el resultado y «cargar un comprador» funcionan como hoy, y las dos pruebas que lo comprueban ahora corren con y sin ellas. Las demás pruebas del lote sí las necesitan.

**Aceptado y anotado:** si un caso ya derivado y con resultado se marca «Perdido» después de aplicar la migración y antes de publicar el código, y nadie lo abre en el medio, nace como «En gestión» o «Cerrado» y no como «Perdido». Se evita publicando el código enseguida después de la migración; si pasa, se corrige desde la ficha.
