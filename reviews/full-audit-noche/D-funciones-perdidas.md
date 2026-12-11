# D · Funciones perdidas del panel (auditoría de la noche, 11/12)

Queja del dueño (11/12 noche): «otra vez hasta perdió funciones». Rama `p7/funciones`.
Referencias: 22/11 aprobado = `f238025f`; esta mañana = `48a5931`. La copia de git es superficial:
no hay historia anterior al 22/11 (merge `ffb5c803`), así que «desde cuándo falta» se fecha solo desde el 22/11.

Estado: **EN CURSO (WIP)**. Columna «Qué hice»: `pendiente` = falta decidir o hacer.

## Tabla

| Función | Dónde estaba | Desde cuándo falta | Qué hice |
| --- | --- | --- | --- |
| Aviso «Gemini sin crédito» arriba de Hoy y Salud (`salud/aviso-credito-ia.tsx`) | `/hoy`, `/salud` | 11/12 (`6166fb9a`) | Reemplazado por el aviso único del sistema y el ítem `ia_credito` de Salud. No vuelve. |
| Aviso de mensajes retenidos (`salud/aviso-retenidos.tsx`) | `/hoy`, `/salud` | 11/12 (`6166fb9a`) | Reemplazado por el ítem `cuarentena` de Salud y el aviso único. No vuelve. |
| Franja del código de ingreso anterior (`acceso/aviso-codigo-anterior.tsx`) | Marco de cada perfil | 11/12 (`6166fb9a`) | Reemplazado por el ítem `codigo_ingreso` del aviso único y de Salud. No vuelve. |
| Botón Jarvis en el encabezado del celular y «Hablar con Jarvis» en Hoy | Menú del perfil, `/hoy` | 11/12 (`6166fb9a`) | Reemplazado a propósito por la burbuja de Jarvis, Ctrl+J y Buscar (pedido del dueño). No vuelve. |
| Frase viva del Cerebro («Esta semana salieron N mensajes…», `frasesDelCerebro`) | Cabecera del anillo del Cerebro | 11/12 (rediseño del Cerebro) | Reemplazado por las tarjetas «Lo que necesita tu atención» y «La semana». No vuelve. |
| Lámpara de ingreso (`acceso/lampara-ingreso.tsx`) | `/login` | 10/12 (`fa5cf216`) | Reemplazada por la entrada 3D liviana. No vuelve. |
| Fondo mesh de las tarjetas (`vivo/tarjeta-mesh.tsx`) | `/perfiles` | 10/12 (`672e120e`) | Rechazado por el dueño («ese fondo raro no»). No vuelve. |
| «En vivo por rubro» en `/perfiles` (`perfiles/en-vivo-rubros.tsx`) | `/perfiles` | 22/11 | Sacado a propósito por orden del dueño del 19/11 («sacarlo»); las tarjetas de cada perfil ya muestran la semana (escribieron, captados, citas, derivados). No vuelve. |
| Oficina vieja: preguntas rápidas a cada agente («¿Qué estás haciendo?», «¿Algún problema?», «¿Cuánto te falta?», «¿Qué sigue?»), sin gastar IA | `/oficina`, chat del agente (`cerebro/oficina-visual.tsx`) | 11/12 (`52a9b79a`, edificio nuevo) | **Volvió**: en el edificio, al tocar «Pedile algo» en cada agente. Lógica pura en `lib/oficina/chat-edificio.ts` (reusa `recorrido.ts`) con prueba; «¿Cuánto te falta?» ya no inventa un porcentaje. |
| Oficina vieja: «Abrir en Jarvis» y «Pedírselo a Jarvis» si falla el envío | Chat del agente | 11/12 (`52a9b79a`) | **Volvió**: al lado de «Mandar» en el pedido de cada agente; el enlace lleva el pedido precargado a `/asistente` (no se envía solo). |
| Oficina vieja: canal del equipo («quién dejó qué») | Panel derecho de `/oficina` | 11/12 (`52a9b79a`) | **Volvió**: bloque «Canal del equipo» en el lateral del edificio, debajo de «Actividad». Sale de los pasos reales de las tareas; sin mensajes inventados de café. |
| Oficina vieja: recorrido caminando en 3D (WASD) | Escena 3D de `/oficina` | 11/12 (`52a9b79a`) | Reemplazado por la navegación por pisos del edificio (flechas, directorio y corte). No se toca la escena 3D (`edificio-escena*`). No vuelve. |
| «Editar nombre y objetivo» de un bot de la biblioteca (`agentes/biblioteca-editor.tsx`) | `/biblioteca-agentes` | 05/12 (`6b9b4101`, la página pasó a la pestaña «Biblioteca» de Bot IA y el editor quedó afuera) | **Volvió**: botón «Editar nombre y objetivo» en cada bot de la pestaña «Biblioteca» de Bot IA (`biblioteca-perfil.tsx`), con el código de confirmación de la tarjeta. Guarda una versión nueva; no cambia la que responde hoy ni la publica. La ruta (`PATCH /api/agentes/biblioteca`) ya existía y no se tocó. |
| Huérfanos ya antes del 22/11: `entrada-cerebro`, `paneles-cerebro`, `recomendaciones-cerebro`, `asistente/resumen-semana`, `jarvis/jv-parte`, `derivar/caso-card`, `ui/refresco-automatico`, `oficina-3d`, `oficina-diorama`, `oficina-edificio-3d`, `oficina-sectores`, `ui/ilustraciones`, `ui/tarjeta-luz` | Sin uso ya el 22/11 | Antes del 22/11 | pendiente: revisar qué hacía cada uno y si algo útil no existe hoy con otro nombre |

## Verificado hasta ahora

- Los 21 componentes de la lista no los importa nadie (búsqueda de imports en `src/`). Falsos positivos descartados: `laboratorio-bot` (import dinámico), `agente-claude` (relativo), `premium/index.ts` (barril).
- El Cerebro de hoy conserva las 11 funciones del anillo (pendientes, Oficina, Jarvis, recomendaciones, aprendido, decisiones, semana, salud, laboratorio, mapa, Claude) en lista y en la vista animada.
- Hoy: cambió el encabezado (saludo chico) y cada fila tiene una sola acción; «Resolver acá» sigue (ahora es el botón principal de la fila).

## Pendiente para quien siga

1. ~~Revisar diffs `48a5931..HEAD`~~ Hecho: `/perfiles`, `/oficina`, `/asistente`, `/salud`, `accesos-centrales`, `selector-pc`, `encabezado-panel`, `marco-perfil`, `menu-perfil` y `prospectos` solo suman o reemplazan a propósito (ver tabla). El recorrido guiado sigue encontrando a Jarvis (cae en la burbuja `.jv-orbe2`). Ninguna página de las del 22/11 (`f238025f`) desapareció.
2. ~~Oficina: sumar canal del equipo y sugerencias del chat al edificio nuevo.~~ Hecho (commit «Oficina: vuelven…»).
3. ~~Decidir «En vivo por rubro»~~ (no vuelve: orden del 19/11). Falta: los huérfanos viejos.
4. Correr los 5 controles y commit.
