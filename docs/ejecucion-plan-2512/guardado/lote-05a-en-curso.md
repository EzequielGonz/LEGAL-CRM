# Lote 5A: compradores, derivaciones, importe y cobro (26/12)

`lote-05a-en-curso.patch`: tres commits. Se aplica con `git am` encima de `proxima-tanda-2612`, también con los dos parches chicos de después. **No está para publicar ni para aplicar migraciones** (0736 a 0739, solo archivo).

**Estado (26/12, 15:00):** implementado y probado encima de la próxima tanda; nada publicado. 5.361 unitarias y 673 de integración sin fallas, con tipos, estilo y compilación bien. Las dos fallas de la segunda revisión están corregidas. Falta verlo en pantalla (viene con el 5B) y volver a correr sus pruebas sobre la segunda vuelta de arreglos (entra limpio y los tipos dan bien).

**26/12, 19:30:** con la primera vuelta de arreglos abajo, 5.374 unitarias y 688 de integración sin fallas, con compilación. Con una base sin sus migraciones no rompe nada de lo que ya andaba: las 55 fallas de más son sus propias pruebas, que necesitan esas tablas. Dos de ellas («sin las migraciones…») fallan al prepararse porque quieren esconder lo que ahí no existe: hay que hacerlas aguantar los dos casos.

**Aceptado y anotado:** si un caso ya derivado y con resultado se marca «Perdido» después de aplicar la migración y antes de publicar el código, y nadie lo abre en el medio, nace como «En gestión» o «Cerrado» y no como «Perdido». Se evita publicando el código enseguida después de la migración; si pasa, se corrige desde la ficha.
