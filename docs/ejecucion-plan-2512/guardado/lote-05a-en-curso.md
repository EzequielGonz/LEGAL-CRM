# Lote 5A: compradores, derivaciones, importe y cobro (26/12, en curso)

`lote-05a-en-curso.patch` se aplica con `git am` sobre `7390c3e2`. **No está para publicar ni para aplicar migraciones** (0736 a 0739, solo archivo).

La segunda revisión encontró fallas y se están corrigiendo; este resguardo tiene las correcciones a medias, sin sus controles finales. Las que marcó: el resultado elegido en la ficha se perdía si además se cambiaba la nota, y una pregunta de llamada podía salir justo cuando el caso se derivaba.
