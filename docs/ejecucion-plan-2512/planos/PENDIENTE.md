# Qué piden los planos 01, 02 y 08 y todavía no está

Contrastado el 25/12 a las 23 con `bd638c35`, leyendo el código. No se corrieron pruebas ni se consultó la base. **Nada de esto está publicado.** El detalle de cada lote está en su plano y los turnos, en `ORDEN.md`.

## Lo que falta, por valor para el dueño

Primero lo que ayuda a contestar y vender; después, lo que le saca trabajo de encima.

| # | Qué gana | Cómo está hoy | Lote | Espera a |
|---|---|---|---|---|
| 1 | **Jarvis adentro de cada chat:** resumen, próximo paso, respuesta lista para editar, recordatorio y derivar | El botón abre el Jarvis general con un texto, y solo con la ventana de 24 h abierta | 2F, 2H | 2-0, 2A y unir la bandeja nueva |
| 2 | **Aprobar en la Oficina hace algo:** todo lo aprobado deja un paso siguiente, y lo ya hecho se rescata sin pedirlo de nuevo | Aprobar guarda la decisión y nada más | 1E | 1C y 2-0 |
| 3 | **La Oficina no se frena si falta Claude** | Lo que hace Gemini espera un repaso que solo da Claude, y el turno de la empresa no abre sin su clave | 1-0, 1A, 1B, 1D, 1G, 1C, 1F | — |
| 4 | **Saber qué campaña, texto o publicación trae captados y cierres** | Se ve por campaña, con cuentas que se pueden pisar. La tabla de piezas no la llena nadie | 8-0, 8A, 8E | 8E, a 7U y 8C |
| 5 | **Jarvis en todo el panel,** al costado, sin bloquear la pantalla | Solo adentro de un negocio, y tapa lo de atrás | 2E1 | 2A a 2D |
| 6 | **Jarvis se acuerda** de las charlas de cada negocio | Se pierden al cerrar la pestaña | 2C, 2D, 2E1 | 2-0 |
| 7 | **Un pedido va a la Oficina y vuelve** a donde lo pediste: Probar, Pedir ajuste o Descartar | Solo pedidos de código, sin vuelta | 2B | 1A |
| 8 | **Preguntarle a Jarvis qué saldría de una campaña** | El cálculo ya está en Campañas; Jarvis no lo lee | 2B | 2-0 |
| 9 | **La Oficina en cuatro bandejas** con palabras claras y una ficha por pedido | Cinco colas técnicas | 1H | 1E y 1G |
| 10 | **Un solo chat con muchos modelos,** que diga quién contestó y avise si cambió | Cinco chats, dos proveedores, dos interruptores | 1B, 2A, 2D, 2E2 | — |
| 11 | **La respuesta aparece mientras se escribe** | Solo en el chat de Claude | 2A, 2D, 2E1 | 1B |
| 12 | **Tus gustos guardados** («Me gusta», «No va») y usados por todos | Se puede anotar a mano; no hay botones ni se separan de las reglas | 8B, 8E | 2-0 |
| 13 | **Una idea para probar por semana,** con cifras, para tildar o tachar | No existe | 8C | 8A y 1A |
| 14 | **Elegir qué hace sola la Oficina** según el riesgo | Hay cuatro permisos por negocio para el Cerebro; no hay niveles para los pedidos | 1G | 1A y 1B |
| 15 | **Cambios de código con cualquier proveedor,** una sola preview y publicación atada a la versión revisada y probada | Los hace el agente de Claude; el camino de publicación es el de antes | 1D, 1E | 1A y 1B |
| 16 | **La página de la Empresa autónoma dice qué existe y qué falta,** con los permisos en vivo | Texto fijo | 8D | — |

**Lo más corto para el punto 1:** 1-0 → 1B y 2-0 → 2C y 2A → 2F y 2H. No hace falta esperar a la Oficina ni a que Jarvis esté en todo el panel. Deja listo el servidor de los puntos 6 y 11, que se ven con la pantalla nueva (2D y 2E1).

## Lo que ya hizo la ola 1 y salió de los planos

| Pieza | Plano |
|---|---|
| Jarvis respeta lo que se le prohíbe, y lo muestra | 02 |
| El gasto se reserva antes de llamar y se corta en el límite del pedido | 01 y 02 |
| Si se corta un modelo, sigue el otro sin repetir lo guardado; «Seguir con este pedido» | 02 |
| «Antes de lanzar» en Campañas | 02 |
| Cuatro permisos separados por negocio; si no se pueden leer, frenan | 01 y 08 |
| Los cambios de versión de un bot son solo propuestas | 01 |
| La memoria guarda motivo, vigencia y a qué reemplaza, y no mezcla negocios | 08 |
| El mapa dice con qué versión del código se hizo | 07 |

Las migraciones 0721, 0722 y 0723 están escritas y sin aplicar. Sin ellas: la reserva de gasto vive en la memoria de cada servidor, la ficha del turno no se guarda, los permisos se ven pero no se cambian por separado, y las correcciones con motivo avisan que falta activarlas.

## Dónde el código resolvió distinto y se corrigió el plano

| Tema | Decía el plano | Queda |
|---|---|---|
| Reserva de gasto | Una tabla nueva con el costo | La de la ola 1 (`ia_reservas`), una sola para todos. Lo nuevo guarda solo qué se hacía y quién lo tenía |
| Doble envío a Jarvis | Un candado nuevo | La clave de la ficha del turno (`jarvis_pedidos`): alcanza con la 0721 |
| Relevo en Jarvis | Un bucle nuevo | Se amplía `correrConRelevo` a más proveedores |
| Proponer una decisión | Una función nueva | `proponerAlDueno`, que ya existe |
| Gustos | Columnas propias de motivo y archivo | Las de la 0723 |
| Prueba de un cambio de código | Un control | Dos: `verificar` e `integracion` |
