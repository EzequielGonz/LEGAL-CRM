# Jarvis nuevo · estado (26/12)

Rama `claude/jarvis-nuevo-2612`. **Nada publicado ni aplicado en la base.** El aspecto sigue la muestra aprobada del inicio (orden 59) y espera el «este sí» del dueño. La muestra que funciona se arma con `tests/laboratorio/muestra-jarvis/armar.cjs`.

| Lote | Qué hay | Probado |
|---|---|---|
| 1-0 (parte) y 2-0 | Contrato: registro de modelos, contexto, lectura del chat, lugares | Unitarias |
| 1B | Un solo camino para hablar con cualquier modelo, con reserva y gasto anotado. Lo sencillo va a Gemini | Unitarias con respuestas simuladas. **Ningún modelo real** |
| 2C | Charlas por negocio y migración 0746 (`docs/`, sin aplicar) | Unitarias e integración con Postgres local, en paralelo. **Ninguna pantalla la usa todavía** |
| 2F y 2H | Tarjeta de Jarvis: columna al lado de la charla en PC, pantalla propia en el celular, y en la ficha | `jarvis-chat.cjs`: 118 comprobaciones. Los 7 casos de `chats-grupos.cjs` se corrieron antes de vestirla |
| 2E1 (parte) | Jarvis al costado en todas las pantallas, con la charla de hoy | `jarvis-lugares.cjs`: 85 |
| Aspecto | Carbón, marco de bronce, nogal, lente y papel, en un solo archivo (`jarvis-aparato.css`) | Capturas en PC y celular, en oscuro; el chat de PC, también en claro |

## Falta

- **2A:** la charla de Jarvis todavía usa el motor anterior. Con eso se prenden la memoria (2C), el selector de modelos y la respuesta por partes.
- **2B:** nombre del objeto en «Mirando», previa de campañas y pedidos a la Oficina con vuelta. La ruta ya recibe `objeto` y no lo lee.
- **2D, resto de 2E1 y 2E2:** conversación única y retiro de los chats viejos. 2E2 espera la 0746 aplicada.
- **Resto de 1-0** (fases, riesgo, revisión, bandejas, autonomía, orden): libre.

## Para saber

- **El próximo paso lo fija el estado.** Con un trámite pendiente (derivar, marcar captado) el modelo no elige: `pasosElegibles`.
- **Abierto:** alrededor de la tarjeta, los Chats siguen con el gris y el amarillo del panel. El revisor independiente pidió vestirlos antes de mostrarle Jarvis al dueño; falta que Dirección diga quién lo hace.
- **Claude no entra solo.** «Automático» no sale de Gemini, ni en lo difícil ni si falla, salvo que quien llama lo pida (`otrosProveedores`). En la tarjeta lo decide el interruptor «Si no puede leer, probar con el más capaz», apagado y guardado por navegador. La charla de siempre (`/api/jarvis/mensaje`) conserva su respaldo del 20/12, que no pasa por este interruptor.
- La tarjeta no trae el campo «Pedile algo» de la muestra: hasta el 2A no contestaría ahí mismo. Por ahora «Preguntarle más» abre Jarvis al costado.
- `/asistente` conserva la esfera anterior hasta el 2A.
- El servicio compatible queda apagado: no hay dónde anotar su gasto.
- Sin comprobar contra la API real: Gemini con búsqueda y herramientas juntas, y Gemini retomando pedidos de Claude. La tarjeta no usa ninguna de las dos.
- No se probó en un teléfono real.
- Se desvió del plano: las pruebas no se separaron en `etapa2-previas-*`, porque los lotes los lleva una sola sesión.
