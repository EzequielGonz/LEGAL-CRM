# Prueba con clics · Chats y Ficha · 05/12/2026

## Resultado: NO se pudo probar nada en el panel (bloqueo de entrada)

Todo pedido a las pantallas privadas de https://legal-crm-nine.vercel.app (con la sesión guardada, con Playwright y con curl) contesta:
`401 {"error":"Llave de captura inválida.","code":"captura_invalida"}`. Repetido en 4 rubros, 5 rutas y con 20 s de espera: es constante, no intermitente.

Causa (visto en el código publicado, `src/middleware.ts:47-49` y `src/lib/acceso/captura.ts`):
- El proxy del entorno de Claude agrega a todo pedido a ese dominio el encabezado `x-captura-key`.
- El middleware, apenas ve ese encabezado, ignora la cookie de sesión y valida solo la llave. La llave que manda el proxy no coincide con la que espera producción (`PANEL_LLAVE_CAPTURA` en Vercel): falta, está distinta o tiene otro largo.
- Las rutas públicas (`/login`) sí responden 200.

No intenté mandar una llave propia ni evitar el proxy: sería saltear un control de acceso. No se leyó ni imprimió el contenido de la sesión.

Arreglo posible (lo decide el dueño): igualar la llave del entorno de Claude con la variable de Vercel (o corregir cómo se compara: espacios, «Bearer», largo), o dejar que, si la llave no vale, el middleware siga con la cookie en vez de cortar con 401.

## Escrituras
- Pedidos de escritura (POST/PUT/PATCH/DELETE) cortados: 0. Salidos al servidor: 0. No se tocó ninguna acción.
- Ningún mensaje, plantilla, campaña, pausa ni línea tocados.

## Lo que sí quedó listo
`docs/oficina/auditoria-web/flujo-chats-ficha.js`: ayudante con el corte obligatorio (`context.route` que deja pasar solo GET/HEAD, contesta 200 simulado o 500 según `a.modo`, y cuenta cortados contra pedidos de escritura vistos; también corta GET que gastan IA). Probado: cargó y no cortó nada porque no hubo escrituras. Falta escribir los pasos de clics cuando entre.

## Mapa del código publicado (leído, NO visto en pantalla; es suposición hasta probar)
En el chat y la ficha no hay «server actions»: todas las escrituras son `fetch` a `/api/...`. Lo que habría que probar con falla simulada:
1. Chat, casilla «Agente IA activo» (`conversation-thread.tsx`, `toggleAi`): cambia la pantalla al instante y no mira la respuesta. Si el pedido falla, la pantalla seguiría diciendo «Responde una persona» sin que sea cierto. Gravedad propuesta: grave.
2. Ficha editable de Jurídico (`contact-edit-form.tsx`, `save`): no mira la respuesta y siempre muestra «Guardado ✓», aun con error 500 o datos inválidos. No valida teléfono ni correo en el cliente. Grave.
3. Cancelar cita (`cancel-appointment-button.tsx`): sin confirmación y sin aviso si falla. Medio.
4. Enviar mensaje: Enter envía (sin confirmar) y no hay aviso ni plantilla para ventana de 24 h cerrada (ya anotado en el informe previo). Grave; sin probar.
5. Bien resueltos en el código: «Devolver al bot» pide confirmación; las acciones de la ficha (`ficha-actions.tsx`) muestran mensaje de error y bloquean doble clic con `busy`; agendar cita muestra el error.
6. No existen en el código de estas pantallas: etiquetas, asignar, nota interna del chat, cerrar/reabrir, plantillas rápidas (solo notas en la ficha de Jurídico).

## No probado (todo lo pedido) y por qué
Lista, filtros, búsqueda, paginado, cambio de rubro, apertura de chat, scroll, adjuntos, caja de texto, acciones internas con éxito/falla, ficha (pestañas, edición, validaciones, citas), teclado y accesibilidad, 390×844 y 1440×900, errores de consola y GET fallidos: todo, por el bloqueo 401 de arriba.
