# Listo y sin publicar: los siete graves de líneas y mensajes, el menú corto y las ocho correcciones (26/12)

Espera el OK del dueño para la publicación de esta noche, después de las 21. La pide y la sube Dirección. Se aplica con `git am docs/ejecucion-plan-2512/guardado/graves-de-lineas-2612.patch` sobre `77bebfb9` o `0140acbb` (comprobado en los dos). Son seis commits y no necesitan migración.

- **Trae:** lineas-02 a lineas-08 de la auditoría, el menú corto de los contestadores y las ocho fallas que encontró la segunda revisión, cada una con una prueba que falla con el código de antes y pasa con el nuevo.
- **Las ocho:** no se le escribe a quien se cerró o pidió la baja después de su mensaje (ni al reanudar ni al volver un corte); quien volvió a escribir ya cerrado recibe respuesta si la pausa fue corta y, si fue larga, queda para una persona con aviso al celular; una lectura que falla no gasta el único intento; el presupuesto que sale solo no cuenta como respuesta nuestra; el audio que contesta una campaña no se da por contestado; «Pausar» sin poder leer lo guardado pausa igual y lo avisa.
- **Probado el 26/12 sobre `0140acbb`:** 5.302 pruebas unitarias, 546 de integración, tipos, estilo y compilación, sin fallas. No se probó contra Meta ni Wasender reales.
- **Al publicarlo:** sale un aviso al celular por cada línea oficial activa que ya esté sin funcionar. Si la IA está en pausa en ese momento, al reanudar contesta de a poco lo de las últimas 23 horas.

## Aparte, para la publicación siguiente

`linea-que-cambia-2612.patch` va encima del anterior. Lo pidió Codex: si apagan la línea o le cambian la línea a la campaña después de reservar a la persona, no sale nada y vuelve a la cola con el motivo. Probado solo con sus 15 pruebas de integración y tipos.
