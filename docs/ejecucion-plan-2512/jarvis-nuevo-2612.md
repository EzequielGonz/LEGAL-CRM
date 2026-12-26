# Jarvis nuevo · estado (26/12)

Rama `claude/jarvis-nuevo-2612`. **Nada publicado ni aplicado en la base.** El aspecto espera el «este sí» del dueño: hoy usa las piezas vigentes.

| Lote | Qué hay | Probado |
|---|---|---|
| 1-0 (parte) y 2-0 | Contrato: registro de modelos, contexto, lectura del chat, lugares | Unitarias |
| 1B | Un solo camino para hablar con cualquier modelo, con reserva y gasto anotado. Lo sencillo va a Gemini | Unitarias con respuestas simuladas. **Ningún modelo real** |
| 2C | Charlas por negocio y migración 0746 (`docs/`, sin aplicar) | Unitarias e integración con Postgres local, en paralelo. **Ninguna pantalla la usa todavía** |
| 2F y 2H | Tarjeta de Jarvis en el chat y en la ficha | `jarvis-chat.cjs`: 91 comprobaciones, y 7 casos de `chats-grupos.cjs` |
| 2E1 (parte) | Jarvis al costado en todas las pantallas, con la charla de hoy | `jarvis-lugares.cjs` |

## Falta

- **2A:** la charla de Jarvis todavía usa el motor anterior. Con eso se prenden la memoria (2C), el selector de modelos y la respuesta por partes.
- **2B:** nombre del objeto en «Mirando», previa de campañas y pedidos a la Oficina con vuelta. La ruta ya recibe `objeto` y no lo lee.
- **2D, resto de 2E1 y 2E2:** conversación única y retiro de los chats viejos. 2E2 espera la 0746 aplicada.
- **Resto de 1-0** (fases, riesgo, revisión, bandejas, autonomía, orden): libre.

## Para saber

- «Automático», en lo difícil, elige un modelo de primer nivel (Claude, dentro de su tope). Hoy nada lo usa: la tarjeta pide «liviana». Antes de prenderlo en 2A, OK del dueño.
- El servicio compatible queda apagado: no hay dónde anotar su gasto.
- Sin comprobar contra la API real: Gemini con búsqueda y herramientas juntas, y Gemini retomando pedidos de Claude. La tarjeta no usa ninguna de las dos.
- Sacar la burbuja de los chats deja sin blanco el paso «Pedile a Jarvis» del modo tutorial en esa pantalla.
- No se probó en un teléfono real.
- Se desvió del plano: las pruebas no se separaron en `etapa2-previas-*`, porque los lotes los lleva una sola sesión.
