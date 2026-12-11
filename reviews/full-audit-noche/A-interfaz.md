# Auditoría de interfaz · noche del 11/12 (rama `p7/interfaz`)

> **Estado: a medias (WIP).** El orquestador cortó la sesión. Este informe dice qué se comprobó, qué se arregló y qué queda, para que otro agente siga desde acá. Cada paso tiene su commit en `p7/interfaz` (sin push).

Base comprobada: `94bf1499` (rama `claude/adoring-pascal-y12qrm`). Auditoría vieja: `reviews/full-audit/A-interfaz.md` y `reviews/audit-plan-full.md` (versión `48a5931`).

## 1. Prioridad 1 del dueño: un solo botón de Claude

Pedido textual: «por qué pusiste 3 botones de claude, simplificalo en uno solo, hacelo simple, más ordenado, prolijo, así literal como esta aplicación».

| Paso | Estado |
|---|---|
| Un solo acceso «Claude» en el menú (`src/components/menu-perfil.tsx`, pie del menú: hoy «Claude» y «Claude Code») | ver tabla de avance abajo |
| Un solo acceso «Claude» en `/perfiles` (`src/components/perfiles/accesos-centrales.tsx` líneas 11-14: «Claude», «Claude Code», «Claude Code web») | ver tabla de avance abajo |
| `/claude-code` redirige a `/claude` sin borrar archivos | ver tabla de avance abajo |
| `/claude` como una sola experiencia (lista única, una caja, modelo y esfuerzo adentro, sin pestañas, agente por defecto, caída al chat con línea discreta, «Abrir en claude.ai/code» en «⋯») | **Pendiente** (diseño listo, abajo) |

### Diseño acordado para `/claude` (para quien siga)

Lo leído: `src/components/claude/modos-claude.tsx` (pestañas Agente / Chat simple y enlace «Claude Code (anterior)»), `src/components/claude/chat-claude.tsx` (1265 líneas, lista con búsqueda, Activos/Archivados, fijar, renombrar, archivar, exportar, instrucciones y estilo, adjuntos, pensar más, búsqueda web, conexiones, dictado, plantillas «/», atajos, costo por mensaje, `UsoClaude`) y `src/components/claude/agente/agente-claude.tsx` (740 líneas, lista de sesiones, barra con versión, «Actualizar agente», Claude/Gemini primero, costo, «Archivos cambiados», «Archivar», pasos «Lo que hizo», confirmar/denegar, propuestas, «Frenar», `PanelCambios` con diff y publicar, tarjeta «Preparar agente»).

1. **El chat es la cáscara.** `ChatClaude` pasa a ser la pantalla única: su lista lateral suma las sesiones del agente (`GET /api/claude/agente/sesiones`, y `?archivadas=1` para la pestaña Archivados) con una etiqueta chica «Agente». Unión y orden por fecha en una función pura nueva `src/lib/claude/conversaciones.ts` (`unirConversaciones(chats, sesiones)` → `{tipo, id, titulo, updated_at, fijado_at}`; después `agruparChats` de `src/lib/claude/grupos.ts`), con prueba en `tests/unitarias/claude-conversaciones.test.ts`.
2. **Quién trabaja, sin pestañas.** Función pura `decidirQuienTrabaja(estadoAgente)` en el mismo archivo: devuelve `{ trabaja: "agente" | "chat", motivo }`. Sin clave, sin migración 0704, sin `GITHUB_TOKEN_PANEL` o sin preparar → chat, con el motivo en una línea discreta debajo de la caja («El agente no está listo: … Responde el chat; lo preparás desde ⋯»). Conversación nueva con el agente listo → agente.
3. **Una caja.** El selector de modelo (adentro de la caja, como hoy en el chat) tiene arriba un grupo «Agente (ejecuta y pide confirmación)» con «Claude primero» y «Gemini primero» (si hay Gemini), y abajo «Solo charla» con los modelos del chat. Elegir un modelo de charla en una conversación nueva la vuelve chat; elegir «Agente» la vuelve agente. Esfuerzo: solo en charla. Adjuntar, Pensar más o Búsqueda web en una conversación nueva la pasan a charla con la línea «Con archivos responde el chat: el agente no recibe archivos».
4. **Agente embebido.** `AgenteClaude` recibe `embebido` (prop opcional, para que `modos-claude.tsx` siga compilando): sin lista propia ni barra; su caja usa las mismas clases que la del chat (`cl-caja`, `cl-herramientas`, `cl-enviar`, `cl-enviar-parar` para «Frenar»), el costo «USD x de y · mes N %» va en la línea de abajo de la caja, y avisa a la cáscara con `alCambiarSesion(sesion)` (título, costo, `code_sesion_id`). Si la cáscara le pasa el mismo id que ya tiene activo, no reconecta.
5. **Menú «⋯» de la pantalla.** Charla: Instrucciones y estilo, Exportar a Markdown, Archivar, Atajos del teclado. Agente: Archivos cambiados (abre `PanelCambios`: diff y publicar), Archivar, Actualizar agente. Siempre: Preparar agente (si falta; abre la tarjeta con el modelo), «Abrir en claude.ai/code ↗» (enlace externo, `rel="noopener noreferrer"`).
6. **Arriba:** queda la barra `.cl-arriba` con «← Panel» y «Claude», sin pestañas ni «Claude Code (anterior)». `src/app/claude/page.tsx` renderiza `ChatClaude` directo; `modos-claude.tsx` queda sin uso, con nota.

## 2. Críticos y Top 10 viejos: estado comprobado sobre `94bf1499`

| # | Hallazgo viejo | Estado hoy | Dónde |
|---|---|---|---|
| 1 | Penal por la línea de Civil no se ve ni se filtra | **Se ve** (insignia `PenalBadge`, `etiqueta_penal` en la API). **El filtro «Penal» de Chats no las encuentra**: el filtro es del servidor, `src/app/api/inbox/route.ts:94` (`query.eq("area", area)`), archivo de otro agente | Pendiente (archivo del agente servidor) |
| 2 | Ficha con claves crudas «RAMA penal», «URGENTE true» | Arreglado antes de esta vuelta con `datosLegibles` (`src/lib/juridico/marca-penal-vista.ts`), `prospectos/[id]/page.tsx:109`. Queda: el `dt` en mayúsculas con `text-slate-400` (contraste bajo en claro) y el estado de los turnos crudo (`a.status`) | Pendiente (barato) |
| 3 | Textos «Penal archivado» | Arreglado antes: `conversation-thread.tsx:379-381`, `reapertura.ts` (motivo), `reglas.ts:304`. Quedan errores de tipeo en comentarios «al línea de Penal» (`reapertura.ts:40,50`, `reglas.ts:303`, `ventana-24h.ts:10,38`, `ficha-section.tsx:137`) y «(archivado)» en un comentario de `linea-unica.ts:67` | Pendiente (solo comentarios) |
| 4 | Derivar: «Área: Civil» + «Rama: penal» | Arreglado antes en `src/lib/ficha.ts:107-116` («Civil · consulta penal») | Arreglado (previo) |
| 5 | Aviso de pausa de campaña sin enlace a «Volver a la cola» | Sin comprobar | Pendiente |
| 6 | Jarvis sin IA no dice que la pregunta quedó sin responder | Sin comprobar | Pendiente |
| 7 | 131049 explicado de dos maneras | Sin comprobar | Pendiente |
| 8 | Aviso de crédito de Gemini solo en Hoy y Salud | Sin comprobar | Pendiente |
| 9 | Menú plegado esconde tutorial, modo y Salir (`vidrio.css` `.menu-pie {display:none}`) | Sin comprobar | Pendiente |
| 10 | Oficina sin teclado | `oficina-diorama.tsx` ya no se usa; `/oficina` usa listas accesibles como fuente de verdad y el plano SVG con `aria-hidden`. Lo 3D es de otro agente | Pendiente (falta prueba con teclado en pantalla) |
| F1 | SVG con `dangerouslySetInnerHTML` | Sin comprobar | Pendiente |
| A2 | `outline: none` sin reemplazo | Sin recorrer | Pendiente |
| — | `--d-acento-texto` en oscuro ≈ 3,4:1 (oro 700 `128,101,44` sobre `18,18,25`) | Plan: en el bloque oscuro de `src/app/diseno.css`, `--d-acento-texto: rgb(var(--c-gold-400))` (≈ 9,2:1 en VITA; 0 km ≈ 6,7:1), con función pura de contraste y prueba | Ver tabla de avance |

## 3. Producción en pantalla (solo mirar)

Capturas y axe-core 4 en `/tmp/claude-0/s/878404469417/scratchpad/audit-interfaz/` (perfiles, hoy, chats, claude, cerebro y oficina; oscuro y claro; 1366 y 390 px). Sin datos de prospectos en este informe.

| Pantalla | axe |
|---|---|
| Perfiles, Hoy, Chats, Claude | sin violaciones en los 4 casos |
| Oficina (todas) | `color-contrast` ×4: `small` del pie y `footer > .cz-in > p` en `#6b6879` sobre `#121219` (3,44:1) y sobre `#07070a` (3,71:1) |
| Cerebro claro 1366 | `color-contrast` ×6: texto `#a7a2b6` sobre blanco (2,47:1), `b` `#ece9f5` sobre blanco (1,19:1), `.cz-mando__tecla` `#cfcbe0` (1,58:1), `.czf-estado[data-estado="ok"]` `#059669` sobre `#f8f9fc` (3,57:1) |
| Cerebro 1366 (oscuro y claro) | `label-content-name-mismatch` ×11: botones `.cz-pant` con `aria-label` que no contiene el texto visible |
| Oficina claro 390 | error React #418 (desajuste de hidratación) en consola |

## 4. Las cuatro miradas (audit-suite)

No se llegaron a correr (`audit-as-design-eng`, `audit-as-ux-eng`, `audit-as-frontend-eng`, `audit-as-a11y-eng`). **Pendiente.**

## 5. Tabla de avance (se actualiza en cada commit)

| Paso | Estado | Commit |
|---|---|---|
| Informe inicial con lo comprobado | Hecho | `dce1c6b8` |
| Un solo acceso «Claude» en el menú, en `/perfiles` y en Ctrl+K; `/claude-code` redirige a `/claude` (archivos conservados, con nota) | Hecho | ver `git log` («Claude: un solo acceso…») |
