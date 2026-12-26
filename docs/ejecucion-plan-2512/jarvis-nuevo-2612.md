# Jarvis nuevo · estado (26/12)

Rama `claude/jarvis-nuevo-2612`. **Nada publicado ni aplicado en la base.** El aspecto sigue la muestra aprobada del inicio (orden 59) y espera el «este sí» del dueño. La muestra que funciona se arma con `tests/laboratorio/muestra-jarvis/armar.cjs`.

| Lote | Qué hay | Probado |
|---|---|---|
| 1-0 (parte) y 2-0 | Contrato: registro de modelos, contexto, lectura del chat, lugares | Unitarias |
| 1B | Un solo camino para hablar con cualquier modelo, con reserva y gasto anotado. Lo sencillo va a Gemini | Unitarias con respuestas simuladas. **Ningún modelo real** |
| 2C | Charlas por negocio y migración 0746 (`docs/`, sin aplicar) | Unitarias e integración con Postgres local, en paralelo |
| 2A (parte): un solo motor | `src/lib/asistente/bucle.ts` reemplaza a los dos bucles de herramientas y habla por los conectores de 1B: mismos plazos, 8 vueltas y recorte. Una herramienta que falla ahora le dice al modelo la causa (antes, siempre «tardó demasiado») | `etapa2-jarvis-motor`, 9 pruebas; punta a punta con Gemini y Claude simulados |
| 2A (parte): Jarvis usa la memoria | `/api/jarvis/mensaje` acepta `turnoId` y `charlaId`: lee la charla de la base, guarda la respuesta y el mismo envío no corre dos veces. Sin esos datos, o sin la 0746, contesta como antes | `etapa2-jarvis-turno-guardado`: 11 pruebas con la ruta real, la 0746 en memoria y Gemini simulado. La hoja de Jarvis ya los manda; `jarvis-lugares` y `jarvis-chat`, bien, sin la 0746 |
| 2A (parte): contesta mientras escribe | `/api/jarvis/mensaje` con `Accept: application/x-ndjson` manda una línea por evento (`src/lib/jarvis/por-partes.ts`); sin eso, la respuesta de siempre. La hoja muestra el texto a medida que sale, saca el preámbulo y dice qué está mirando. Cerrar la pestaña no corta el turno | `etapa2-jarvis-turno-guardado` y `jarvis-en-vivo.cjs`: 40 comprobaciones (con la previa y «Detener») en PC y celular con el panel compilado y un Gemini de mentira (`gemini-simulado.cjs`, `LAB_GEMINI`) |
| 2A (parte): detener y volver a pedir | «Detener» es un pedido aparte (POST `/api/jarvis/detener`): corta el modelo, guarda lo escrito como «cortado» y no contesta nadie más. Si contesta otro servidor, lo ve en `jarvis_pedidos` (0721) en 1,5 s; sin esa tabla corta solo en el mismo servidor. «Probar de nuevo», después de un corte de red, manda el mismo turno y trae lo ya contestado (sin la 0746, solo en el mismo servidor y por 6 minutos) | `etapa2-jarvis-turno-guardado` y `jarvis-en-vivo.cjs` |
| 2A (parte): elegir el modelo, del lado del servidor | GET `/api/jarvis/modelos` da la lista con el motivo de cada uno que no se puede usar. `modelo` y `esfuerzo` en el mensaje: ese o ninguno; si falla, no pasa solo a Claude. La respuesta dice quién contestó | `etapa2-jarvis-modelos`. **Falta el botón**, que es del 2D y del aspecto |
| 2B (parte): lo que tenés abierto | La ruta lee `objeto`: el servidor comprueba que sea de ese negocio (404 si no, antes de abrir la charla o llamar al modelo) y le pasa al modelo tipo, nombre y estado como dato. «Mirando» dice el nombre (GET `/api/jarvis/mirando`) | `etapa2-jarvis-mirando` y `etapa2-jarvis-turno-guardado` |
| 2B (parte): previa de campaña | Herramienta `previa_campana`, solo lectura, con el cálculo de «Antes de lanzar»: pueden salir, salen después, frenados por motivo y dudosos, sin nombres. Con varias del mismo nombre pregunta y no calcula. El enlace abre la lista (`?previa=`) | `etapa2-jarvis-mirando`; en navegador, `jarvis-en-vivo.cjs` |
| 2F y 2H | Tarjeta de Jarvis: columna al lado de la charla en PC, pantalla propia en el celular, y en la ficha | `jarvis-chat.cjs`: 118 comprobaciones. `chats-grupos.cjs`, 25 casos, bien (el 23 mira ahora el fondo de una fila y no el de la caja) |
| 2E1 (parte) | Jarvis al costado en todas las pantallas, con la charla de hoy | `jarvis-lugares.cjs`: 85 |
| Aspecto de Jarvis | Marco de bronce, nogal, bandejas hundidas, lente y papel, en un solo archivo (`jarvis-aparato.css`) | Capturas en PC y celular, de día y de noche |

## Falta

- **2A:** que `/api/asistente` y `/api/asistente/general` acepten el modelo elegido. La ruta sigue en 60 s: un modelo de primer nivel elegido a mano no tiene todavía los 240 s del plano. **Sin probar con un modelo real.**
- **2B:** los pedidos a la Oficina con vuelta esperan `crearPedido`, `leerPedidos` y `responderPedido` del lote 1A, que no existen en la rama; mientras, el pedido de código sigue por la Bandeja. La última acción confirmada ya va como contexto (título y estado, leídos de la base). Faltan las consultas de `conexiones.ts`.
- **2D, resto de 2E1 y 2E2:** conversación única y retiro de los chats viejos. 2E2 espera la 0746 aplicada.
- **Resto de 1-0** (fases, riesgo, revisión, bandejas, autonomía, orden): libre.

## Para saber

- **El próximo paso lo fija el estado.** Con un trámite pendiente (derivar, marcar captado) el modelo no elige: `pasosElegibles`.
- **Aspecto de Chats: en pausa (26/12, 14:52, pedido de Dirección).** El diseño de Conversaciones sale de la muestra 6M de Diseño; de acá queda la función de Jarvis. Lo hecho está guardado y se puede sacar entero: `src/components/chats/materiales-chats.css` y su `import` en `marco-chats.tsx`. Vistió los cuatro negocios, de día y de noche, sin perder filas (7 enteras en PC) y con contraste mínimo 4,57 en texto habilitado. Un revisor dijo «no se muestra»; se corrigieron sus cinco puntos y la segunda revisión se cortó por el límite de uso, **sin veredicto**. Capturas: `muestra-jarvis/chats-*.webp`.
- **Anotado, pide cambiar textos o comportamiento:** la hora de las burbujas sale con segundos; el buscador filtra recién con Enter; después de enviar, Jarvis avisa «Llegó algo nuevo» aunque el mensaje sea tuyo.
- **Falla del panel, anterior a esta rama:** al cambiar solo la consulta de la dirección (filtros de Contactos, Prospectos, Campañas y Agenda) a veces el servidor contesta y la pantalla no cambia hasta otro toque. En el laboratorio, 26 de 45 intentos; también en la rama común `a3935e2c`, sin Jarvis. En Bases no pasa. **La tomó Dirección (17:35):** la comprobó también en producción; es el React que trae Next 15.5 (facebook/react#36134) y lo corrige al compilar, en `next.config.mjs`. Llega por la rama común: no tocarla acá. `recorridos/filtros-navegan.cjs` se reemplaza por `recorridos/filtros.cjs`. Le pega a «Ver los N» si la campaña ya está abierta.
- **Segunda revisión del código (26/12, 18:30), sin fallas críticas.** Se corrigieron las cuatro que encontró: el nombre del chat o la ficha abierta podía salir en una búsqueda de internet; reenviar después de un corte corría todo de nuevo; `previa_campana` no encontraba nombres con paréntesis o guion bajo; y Salud dejaba de reconocer la falta de crédito en `/api/asistente`. «Detener» y lo que sigue son posteriores: todavía sin segundo revisor.
- **Claude no entra solo.** «Automático» no sale de Gemini, ni en lo difícil ni si falla, salvo que quien llama lo pida (`otrosProveedores`). En la tarjeta lo decide el interruptor «Si no puede leer, probar con el más capaz», apagado y guardado por navegador. La charla de siempre (`/api/jarvis/mensaje`) conserva su respaldo del 20/12, que no pasa por este interruptor.
- La tarjeta no trae el campo «Pedile algo» de la muestra: hasta el 2A no contestaría ahí mismo. Por ahora «Preguntarle más» abre Jarvis al costado.
- `/asistente` conserva la esfera anterior hasta el 2A.
- El servicio compatible queda apagado: no hay dónde anotar su gasto.
- Sin comprobar contra la API real: Gemini con búsqueda y herramientas juntas, y Gemini retomando pedidos de Claude. La tarjeta no usa ninguna de las dos.
- No se probó en un teléfono real.
- Se desvió del plano: las pruebas no se separaron en `etapa2-previas-*`, porque los lotes los lleva una sola sesión.
