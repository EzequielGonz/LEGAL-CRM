# Auditoría de interfaz · noche del 11/12 (rama `p7/interfaz`)

Base: `94bf1499`. Auditoría vieja: `reviews/full-audit/A-interfaz.md` y `reviews/audit-plan-full.md` (versión `48a5931`). Cada paso tiene su commit en `p7/interfaz`, sin push. Producción se miró sin tocar nada que envíe, publique, prepare o gaste (capturas y axe en `/tmp/claude-0/s/878404469417/scratchpad/audit-interfaz/`).

> **Atención antes de unir (conflicto con `main`).** Mientras trabajaba, `main` recibió otra unificación de Claude (commits `a296e346` a `beb67143`, con `src/components/claude/menu-mas-claude.tsx`: selector «Agente / Chat» adentro de la caja, cada modo con su lista y su caja). Mi rama la hace distinto: una sola cáscara, una lista, un encabezado y el selector de modelo como única forma de elegir. `git merge-tree HEAD origin/main` da conflicto en 6 archivos: `src/app/claude-code/page.tsx`, `src/components/claude/agente/agente-claude.tsx`, `src/components/claude/chat-claude.tsx`, `src/components/claude/modos-claude.tsx`, `src/components/menu-perfil.tsx` y `src/components/perfiles/accesos-centrales.tsx`. Hay que elegir una de las dos versiones antes de unir. Los demás arreglos de esta rama no chocan.

## 1. Tabla de los críticos y del Top 10 viejos

| # | Hallazgo viejo | Estado hoy | Commit o motivo |
|---|---|---|---|
| C5 / 1 | Penal que entra por Civil no se ve ni se filtra (orden 18) | Se ve: insignia «Penal» en Chats y ficha. El filtro «Penal» de Chats todavía no las encuentra: filtra el servidor, `src/app/api/inbox/route.ts:94` (`query.eq("area", area)`) | Pendiente (archivo del agente del servidor). Regla pura lista: `expresionFiltroPenal` en `src/lib/juridico/filtro-penal.ts`, con prueba (`c38d5361`). Parche abajo |
| C5 / 3 | Textos «Penal archivado» | Arreglado antes de esta vuelta (`conversation-thread.tsx:379-381`, `reapertura.ts`, `reglas.ts:304`). Corregí «al línea» por «a la línea» en comentarios de `reapertura.ts`, `reglas.ts` y `ficha-section.tsx` | Arreglado (`9e6a8ac9`). Quedan comentarios iguales en archivos del servidor (`inbound.ts:331`, `ventana-24h.ts:10,38`, `reapertura-servidor.ts:122,129`, `api/conversations/[id]/messages/route.ts:105`): Pendiente (archivos de otro agente) |
| C6 / 2 | Ficha con claves crudas («RAMA penal», «URGENTE true») | Arreglado antes con `datosLegibles`. Faltaba: rótulos en mayúsculas y gris bajo, estado de la cita crudo, verde de «cumple criterios» de 3,3:1 | Arreglado (`9e6a8ac9`): `estadoCitaLegible` con prueba, grises `slate-600`, verde y rojo `700` |
| C10 / F1 | SVG con `dangerouslySetInnerHTML` (`creador-guiado.tsx:233`, `contenido-etapa3.tsx:243`) | Sigue. Riesgo bajo: el SVG lo arma el servidor en `src/lib/contenido/brief.ts` y escapa los textos | Pendiente (pasarlo a `<img>` rompe el logo externo; mejor sanear en el servidor) |
| 4 | Derivar: «Área: Civil» y «Rama: penal» | Arreglado antes (`src/lib/ficha.ts:107-116`, «Civil · consulta penal») | Arreglado (previo) |
| 5 | Pausa de campaña sin «Volver a la cola» | Arreglado antes: `ReintentarLimitados` dentro del grupo del error 131049 (`campaign-detail-view.tsx:238`) | Arreglado (previo) |
| 6 | Jarvis sin IA no dice que la pregunta quedó sin responder | No comprobado a fondo (`src/lib/jarvis/sin-ia.ts`, servidor) | Pendiente (archivo de otro agente) |
| 7 | 131049 explicado de dos maneras | `sin-ia.ts:208` dice «Meta frenó envíos para cuidar la calidad de la línea»; `textos/pantalla.ts` ya no lo explica aparte | Pendiente de revisión fina (servidor) |
| 8 | Aviso de crédito de Gemini solo en Hoy y Salud | Arreglado antes: aviso único arriba de todas las pantallas (`6166fb9a`). `src/components/salud/aviso-credito-ia.tsx` quedó sin uso | Arreglado (previo). Nota: componente sin uso |
| 9 | Menú plegado esconde todo el pie | Ahora quedan Cerebro y Claude como íconos; modo, tutorial, perfiles y Salir siguen al desplegar | Arreglado en parte (`8bb938e4`). Salir plegado: Pendiente (no tiene ícono) |
| 10 / A1 | Oficina sin teclado | Recorrido con Tab en producción: 28 controles, todos con foco visible, en orden (pisos, «Ver en 3D», Director, formulario, «Para repasar», Empresa, Bandeja). Lo 3D es de otro agente | Arreglado (previo), comprobado hoy |
| A2 | `outline: none` sin reemplazo | Revisado en el foco: los de Cerebro y Claude tienen reemplazo (`.cz-pant__cara`, borde de la caja, caja de texto) o no son tabulables (`tabIndex=-1`, lienzos). En todo `src`: 122 `outline none` contra 153 `focus-visible` | Pendiente fuera del foco (sin recorrer uno por uno) |
| A3 | `text-slate-400` (~2,6:1 en claro) | Corregido en la ficha. En el resto del panel sigue | Pendiente (barrido amplio) |
| — | `--d-acento-texto` en oscuro «≈ 3:1» | **No se reproduce**: en oscuro la escala se invierte (`tema-premium.css`); medido en producción: 217 194 140 en Jurídico (10,7:1 sobre la tarjeta) y 100 182 233 en Autos 0 km (8,4:1). En claro 128 101 44 (5,9:1) | Sin cambio de token. Prueba de regresión que lo vigila en los 4 perfiles y los 2 modos (`c38d5361`) |

### Parche pendiente para el agente del servidor (filtro «Penal»)

En `src/app/api/inbox/route.ts`, antes de `filtrar`:

```ts
import { esFiltroPenal, expresionFiltroPenal } from "@/lib/juridico/filtro-penal";
// ...
let exprPenal: string | null = null;
if (esFiltroPenal(area, areasPerfil)) {
  const { data: marcados } = await supabase.from("contacts").select("id").eq("qualification_data->>rama", "penal").limit(500);
  exprPenal = expresionFiltroPenal((marcados ?? []).map((c: { id: string }) => c.id));
}
// y en filtrar:
query = exprPenal ? query.or(exprPenal) : area && areasPerfil.includes(area) ? query.eq("area", area) : query.in("area", areasPerfil);
```

(Conviene filtrar también los contactos por el rubro Jurídico, como hace el resto de la ruta.)

## 2. Prioridad 1 del dueño: un solo botón de Claude, una sola pantalla

Pedido: «por qué pusiste 3 botones de claude, simplificalo en uno solo, hacelo simple, más ordenado, prolijo, así literal como esta aplicación».

| Antes | Ahora (rama `p7/interfaz`) | Commit |
|---|---|---|
| Menú del perfil: «Claude» y «Claude Code» | Solo «Claude» (y plegado, como ícono) | `9b470fa1`, `8bb938e4` |
| `/perfiles`: «Claude», «Claude Code» y «Claude Code web» | Solo «Claude» | `9b470fa1` |
| Ctrl+K: tres entradas | Una («Claude»), que también aparece buscando «code», «programador» o «agente» | `9b470fa1` |
| `/claude-code`: otra pantalla | Redirige a `/claude`. Los archivos quedan, con nota | `9b470fa1` |
| `/claude`: pestañas «Agente / Chat simple», dos listas, dos barras, dos cajas, enlace «Claude Code (anterior)» | Una sola pantalla: una lista con chats y sesiones del agente juntas, por fecha (las del agente con la etiqueta «Agente»); un encabezado con «⋯»; una caja con el modelo adentro | `5d2fc31d`, `782cbc1e` |

**Cómo se elige quién trabaja.** El selector de modelo, adentro de la caja, tiene dos grupos: «Agente: hace los cambios y te pide confirmación» (Claude primero o Gemini primero) y «Charla: responde sin hacer cambios» (los modelos del chat). Una conversación nueva arranca con el agente. Si el agente no está listo (falta la clave, la migración 0704, el permiso de GitHub o prepararlo), responde la charla y una línea debajo de la caja dice por qué y, si corresponde, «lo preparás desde «⋯»». Al abrir la pantalla espera un instante a saber si el agente está listo, para no saltar de la charla al agente (`74fc2177`).

**Menú «⋯» de la pantalla.** Charla: Instrucciones y estilo, Exportar a Markdown, Archivar. Agente: Archivos cambiados (diff y publicar), Archivar. Siempre: Preparar o Actualizar agente (con el modelo), «Abrir en claude.ai/code ↗» y Atajos del teclado. Con teclado: el foco entra a la primera opción, flechas, Inicio, Fin y Esc vuelve al botón (`3f76dc88`).

**No se perdió nada.** Adjuntos (clip, arrastrar y pegar; desde la caja del agente, «Adjuntar» pasa a charla porque el agente no recibe archivos), pensar más, búsqueda web, conexiones, dictado, plantillas «/», fijar, renombrar, archivar y restaurar chats, exportar, instrucciones y estilo por chat, costo por mensaje y del mes, preparar y actualizar el agente, permitir o no, frenar, «Lo que hizo», propuestas, diff y publicar.

**Reglas puras con prueba:** `src/lib/claude/conversaciones.ts` (`decidirQuienTrabaja`, `lineaSinAgente`, `unirConversaciones`, `leerValorModelo`), `tests/unitarias/claude-conversaciones.test.ts`.

**Qué no se pudo probar:** la pantalla nueva en un navegador (necesita las claves de Supabase y de Anthropic; la Preview comparte base con producción). Compila, pasa lint y las pruebas; `mcp__21st__check` sin errores (una sugerencia: un `rgba` del hover, igual al resto de `.cl-menu`).

**Pendiente:** archivar una sesión del agente no tiene «Restaurar» (la API solo acepta `archivar: true`); el conflicto con `main` descrito arriba.

## 3. Producción en pantalla (axe-core 4, solo mirar)

| Pantalla | Resultado | Estado |
|---|---|---|
| Perfiles, Hoy, Chats, Claude (oscuro y claro, 1366 y 390) | Sin violaciones | — |
| Oficina | `color-contrast` ×4: `--dim` `#6b6879` sobre `#121219` (3,4:1) | Arreglado (`9e6a8ac9`): `#848194`, 4,9:1 |
| Cerebro claro | `color-contrast` ×6: ayuda de la barra `#a7a2b6` y `#ece9f5` sobre blanco; tecla `#cfcbe0`; «ok» `#059669` (3,6:1) | Arreglado (`9e6a8ac9`) |
| Cerebro | `label-content-name-mismatch` ×11 en las pantallas del anillo | Arreglado (`9e6a8ac9`): el nombre empieza con el texto visible |
| Oficina claro 390 | Error React #418 (desajuste de hidratación) | Pendiente (hay que reproducirlo en desarrollo; probable hora o fecha formateada distinto en servidor y navegador) |

## 4. Las cuatro miradas (audit-suite)

### 4.1 Diseño (`audit-as-design-eng`)

**Archivos revisados**

| Archivo | Papel visual | Riesgo |
|---|---|---|
| `src/app/claude/claude.css` (1712 líneas, 33 hex, paleta propia `--cl-*`) | Pantalla única de Claude | Medio |
| `src/components/claude/chat-claude.tsx`, `agente/agente-claude.tsx` | Lista, encabezado, caja | Medio |
| `src/app/cerebro/cerebro.css`, `centro.css`, `funcional.css` (271, 135 y 8 hex) | Cerebro y base de la Oficina | Medio |
| `src/app/oficina/empresa.css` (68 hex, paleta propia `--emp-*`) y `src/components/oficina/empresa-tablero.tsx` | Tablero Empresa | Bajo |
| `src/app/estilo-2211.css` (0 hex, 24 usos de `--e-*`) | Referencia del estilo del 22/11 | — |

**Veredicto: APROBADO CON CAMBIOS**

**Críticos**

| # | Hallazgo | Archivo | Estado |
|---|---|---|---|
| D1 | Grises de texto bajo AA en Cerebro y Oficina (`--dim`, ayuda de la barra en claro, «ok» en claro) | `cerebro.css:9`, `centro.css`, `funcional.css` | Arreglado (`9e6a8ac9`) |
| D2 | Tres caminos visuales distintos para Claude (botones, pestañas, dos cajas) | menú, perfiles, `/claude` | Arreglado en esta rama (`782cbc1e`); ver conflicto con `main` |

**Recomendaciones**

| # | Hallazgo | Por qué | Estado |
|---|---|---|---|
| D3 | Paletas propias (`--cl-*`, `--emp-*`, hex del Cerebro) en vez de `--e-*` | Tres familias de dorado parecidas pero no iguales (`#c9a85a`, `#e9c677`, `rgb(var(--c-gold-500))`) | Pendiente (cambio amplio; conviene un paso solo de tokens) |
| D4 | Título de Empresa mezcla serif itálica recuadrada con sans (`.emp-titulo em`) | El dueño rechaza tipografías mezcladas; el mismo recurso está en el Cerebro | Pendiente (consulta al dueño: decidir para los dos) |
| D5 | `/claude` siempre oscura, aunque el panel esté en claro | Coherente con la aplicación de Claude, pero distinto del resto | Pendiente (decisión de diseño) |
| D6 | Objetivos táctiles de 28 y 40 px en los topes de Empresa | Mínimo 44 px | Arreglado (`4c57e5e8`) |

**Para más adelante:** unificar el dorado de `/claude` con `--e-oro`; quitar `!important` de `cerebro.css` (5) y `claude.css` (3).

**Cumplimiento del sistema de diseño:** las pantallas nuevas usan sus propias variables, no hex sueltos en los componentes; la fragmentación está en las hojas (paletas paralelas), no en el JSX.

**Visual State Coverage**

| Elemento | Hover | Focus | Activo | Deshabilitado | Cargando | Vacío | Error | Oscuro |
|---|---|---|---|---|---|---|---|---|
| Ítem de la lista de Claude (chat o agente) | Sí | Sí (`.cl :focus-visible`) | Sí (`aria-current` + fondo) | — | Sí («Preparando Claude…») | Sí («Todavía no hay conversaciones») | Sí (`avisoLista`) | Sí |
| Selector de modelo | — | Sí | — | Sí (mientras responde) | Sí («Cargando modelos…») | Sí («Sin modelos») | — | Sí |
| Caja del agente (mandar, frenar) | Sí | Sí | — | Sí | Sí («Mandando») | Sí (ideas para empezar) | Sí (banda roja) | Sí |
| Menú «⋯» | Sí | Sí (agregado) | — | Sí (Exportar sin mensajes) | — | — | — | Sí |
| Pantallas del anillo del Cerebro | Sí | Sí (anillo en la cara) | Sí (al frente) | — | Sí (cuenta animada) | Sí («sin dato») | — | Sí; claro corregido |
| Botones e interruptor de Empresa | Sí | Sí (dorado) | Sí (`aria-checked`) | Sí | Sí («Corriendo un turno…») | — | Sí (aviso) | Sí |

**Detalle del veredicto:** fidelidad de tokens CONCERNS (D3) · estados PASS · oscuro y claro PASS (después de D1) · animación PASS (`prefers-reduced-motion` en las tres hojas) · consistencia CONCERNS (D3, D4).

### 4.2 Experiencia de uso (`audit-as-ux-eng`)

**User Journey Map (pantalla única de Claude)**

| Paso | Qué pasa | Estado |
|---|---|---|
| 1. Menú o `/perfiles` → «Claude» | Un solo botón; se abre en una pestaña nueva | OK |
| 2. Carga | «Preparando Claude…» un instante; después, agente (o charla con el motivo) | OK (antes saltaba) |
| 3. Conversación nueva | Saludo, ideas para empezar; el modelo dice «Agente · …» | OK |
| 4. Mandar | La sesión aparece arriba de la lista con «Agente»; pasos en vivo, «Lo que hizo» plegado | OK |
| 5. Confirmación | Tarjeta «espera tu botón» con Permitir / No; el estado dice «Espera tu confirmación (N)» | OK |
| 6. Frenar | Botón ■ «Frenar al agente» al lado de mandar | OK |
| 7. Ver cambios | «⋯ › Archivos cambiados»; en pantallas anchas, columna a la derecha | WARN (en pantallas medianas está solo en el menú) |
| 8. Charla sin cambios | Elegir un modelo de «Charla» o adjuntar | OK |
| 9. Archivar | «⋯ › Archivar» o «···» en la lista | WARN (sesión del agente: sin «Restaurar») |
| 10. Agente no listo | Línea debajo de la caja con el motivo y dónde se arregla | OK |

**Veredicto: APROBADO CON CAMBIOS**

**Críticos**

| # | Hallazgo | Paso | Estado |
|---|---|---|---|
| U1 | Tres entradas a Claude y dos modos con pestañas | 1 | Arreglado (`9b470fa1`, `782cbc1e`) |
| U2 | El filtro «Penal» no encuentra las penales que entraron por Civil (orden 18) | Chats | Pendiente (servidor; parche en §1) |

**Recomendaciones**

| # | Hallazgo | Estado |
|---|---|---|
| U3 | Sesiones del agente archivadas sin «Restaurar» (los chats sí lo tienen) | Pendiente (la API solo acepta `archivar: true`) |
| U4 | «Correr un turno ahora» (Empresa) no muestra cuánto puede gastar el turno | Pendiente (el presupuesto lo fija el Director en el servidor) |
| U5 | Al abrir `/claude` saltaba de la charla al agente | Arreglado (`74fc2177`) |
| U6 | Ficha: estado de la cita con la clave cruda | Arreglado (`9e6a8ac9`) |

**Consistencia:** los menús «···» de la lista y «⋯» del encabezado funcionan igual en chats y sesiones; la caja del agente usa las mismas clases, botones redondos y línea de costo que la charla.

**Detalle:** descubrimiento PASS · flujo completo PASS · recuperación de errores CONCERNS (U3) · estado y respuesta PASS · consistencia PASS.

### 4.3 Front-end (`audit-as-frontend-eng`)

**Archivos revisados**

| Archivo | Papel | Riesgo |
|---|---|---|
| `src/components/claude/chat-claude.tsx` (≈1700 líneas) | Cáscara única: lista, encabezado, charla, caja | Alto (archivo grande) |
| `src/components/claude/agente/agente-claude.tsx` | Agente embebido (SSE, pasos, confirmaciones, cambios) | Medio |
| `src/lib/claude/conversaciones.ts` | Reglas puras | Bajo |
| `src/components/cerebro/centro-cerebro.tsx`, `src/components/oficina/empresa-tablero.tsx` | Anillo y tablero | Bajo |

**Veredicto: APROBADO CON CAMBIOS**

**Críticos:** ninguno nuevo. El conflicto con `main` (§ inicio) es de integración, no de código.

**Recomendaciones**

| # | Hallazgo | Por qué | Estado |
|---|---|---|---|
| F1 | `chat-claude.tsx` es un archivo de ≈1700 líneas con ≈45 estados | Difícil de mantener; cualquier cambio vuelve a dibujar la lista y la caja | Pendiente (partir en `ListaConversaciones`, `MenuMas`, `CajaCharla`) |
| F2 | El objeto `embebido` se arma en cada render de la cáscara | El agente se vuelve a dibujar cuando cambia la lista o la búsqueda | Pendiente (bajo impacto; el canal SSE vive en una ref y no se corta) |
| F3 | `cargarSesiones` sin cancelación al alternar Activos y Archivados rápido | Puede ganar la respuesta vieja | Pendiente (mismo patrón que la lista de chats) |
| F4 | Error React #418 en Oficina claro 390 | Desajuste de hidratación | Pendiente (reproducir en desarrollo) |
| F5 | `any` en el parseo del SSE y en el dictado (`window as any`) | Tipos débiles en datos de afuera | Pendiente (validar con un esquema) |
| F6 | SVG con `dangerouslySetInnerHTML` en Contenido | Ver §1 | Pendiente |

**Render Path Analysis.** El agente embebido guarda su estado (pasos, parciales, propuestas, canal SSE) adentro: el texto que llega en vivo solo vuelve a dibujar al agente, no la lista ni el encabezado. La cáscara se vuelve a dibujar cuando cambia la sesión activa (`alSesion`, una vez por sesión y cuando cambia costo o estado), cuando se recarga la lista o cuando se escribe en la búsqueda (con espera de 250 ms). El agente sigue la sesión elegida con un efecto que compara ids (no reconecta si es la misma) y avisa la activa con un efecto sobre `activa`. Las devoluciones de llamada largas (`conectar`, `cargarSesiones`) leen la cáscara desde una ref, así que no quedan viejas.

**Type Safety.** `typecheck` y las pruebas de tipos pasan. Tipos exportados del agente (`EstadoAgente`, `Sesion`) reusados por la cáscara; el selector usa un tipo discriminado (`EleccionModelo`). Huecos: `any` del SSE (F5).

**Detalle:** arquitectura CONCERNS (F1) · estado PASS · tipos PASS · render PASS · bundle PASS (la pantalla ya cargaba el chat y el agente juntos).

### 4.4 Accesibilidad (`audit-as-a11y-eng`)

**Archivos revisados:** los de 4.1 a 4.3, más `axe-prod.json` y un recorrido con Tab en producción por `/oficina` y `/claude`.

**Veredicto: APROBADO CON CAMBIOS**

**Críticos**

| # | Hallazgo | WCAG | Estado |
|---|---|---|---|
| A1 | Contraste de textos en Oficina y Cerebro | 1.4.3 | Arreglado (`9e6a8ac9`) |
| A2 | Nombre accesible que no contiene el texto visible (anillo del Cerebro) | 2.5.3 | Arreglado (`9e6a8ac9`) |
| A3 | Menús con `role="menu"` sin flechas ni foco al abrir | 2.1.1, 4.1.2 | Arreglado en `/claude` (`3f76dc88`) |

**Recomendaciones**

| # | Hallazgo | WCAG | Estado |
|---|---|---|---|
| A4 | Ayuda de atajos (`/claude`): sin trampa de foco ni vuelta al botón al cerrar | 2.4.3 | Pendiente |
| A5 | La charla entera es `aria-live`: el lector puede leer cada pedacito del texto en vivo | 4.1.3 | Pendiente (anunciar solo al terminar) |
| A6 | Interruptor de Empresa: su nombre cambia con el estado («encendida» o «apagada») además de `aria-checked` | 4.1.2 | Pendiente (bajo impacto; el cambio rompía 2.5.3, se revirtió) |
| A7 | `text-slate-400` sobre blanco en el resto del panel | 1.4.3 | Pendiente |

**Keyboard Navigation Walkthrough**

| Paso | Acción | Foco esperado | Anuncio | ¿Lo hace? |
|---|---|---|---|---|
| 1 | Tab en `/claude` | «← Panel» | «← Panel, enlace» | Sí |
| 2 | Tab | Lista: «Conversación nueva», buscar, Activos/Archivados, ítems | «Título, Agente, botón» | Sí |
| 3 | Tab en un ítem | «Opciones de «…»» | «menú contraído» | Sí |
| 4 | Enter en «⋯» del encabezado | Primera opción del menú | «Archivos cambiados, elemento de menú» | Sí (`3f76dc88`) |
| 5 | Flechas / Inicio / Fin | Opciones del menú | Cada opción | Sí |
| 6 | Esc | Vuelve al botón «Más opciones» | «Más opciones, menú contraído» | Sí |
| 7 | Tab hasta la caja | Texto, «Adjuntar», modelo, mandar | «Pedido para el agente», «Modelo: quién responde» | Sí |
| 8 | Enter con texto | Se queda en la caja | «Trabajando…» (estado) | Sí |
| 9 | Tab en `/oficina` (producción) | Cerebro, Bandeja, «Usar Claude», 7 pisos, «Ver en 3D», Director, formulario, «Para repasar», Empresa, Bandeja | Nombres completos con conteos | Sí, 28 controles con foco visible |

**ARIA Checklist**

| Elemento | Rol | Nombre | Estados | Teclado | Notas |
|---|---|---|---|---|---|
| Lista de Claude | `aside` | «Conversaciones de Claude» | — | Tab | Grupos con `section` + `h2` |
| Ítem activo | `button` | Título + «Agente» | `aria-current` | Enter | — |
| «Más opciones» | `button` | «Más opciones» | `aria-haspopup`, `aria-expanded` | Enter, Esc | — |
| Menú | `menu` / `menuitem` | «Opciones de la conversación» | — | Flechas, Inicio, Fin | Enlace externo con aviso de pestaña nueva |
| Modelo | `select` con `optgroup` | «Modelo: quién responde» | `disabled` | Nativo | — |
| Frenar | `button` | «Frenar al agente» | — | Enter | Ícono ■ |
| Charla del agente | `log` | — | `aria-busy` | — | `aria-live` polite |
| Confirmación | `group` | Título del pedido | «Lo permitiste» / «no» | Tab | — |
| Pantallas del anillo (Cerebro) | `button` | Empieza con el texto visible | Al frente / no | Flechas (roving) | Corregido |
| Interruptor de Empresa | `switch` | Texto visible | `aria-checked` | Espacio | A6 |

**Detalle:** lector de pantalla PASS · teclado PASS · foco CONCERNS (A4) · contraste PASS en el foco, CONCERNS en el resto (A7) · movimiento PASS.

## 5. Veredicto

**APROBADO CON CAMBIOS.** Lo crítico de la interfaz que se podía tocar desde acá está arreglado. Queda: el filtro «Penal» en el servidor (parche listo), elegir entre esta unificación de Claude y la que ya está en `main`, y los pendientes marcados arriba.

## 6. Commits de esta rama

`dce1c6b8` informe inicial · `9b470fa1` un solo acceso a Claude · `5d2fc31d` reglas puras de la pantalla única · `782cbc1e` pantalla única de Claude · `c38d5361` filtro «Penal» puro y prueba de contraste · `9e6a8ac9` ficha legible y contraste en Cerebro y Oficina · `8bb938e4` menú plegado · `4c57e5e8` Empresa, objetivos de 44 px · `74fc2177` carga sin salto · `3f76dc88` menús con teclado · y el de este informe.

## 7. Herramientas

Skills: `audit-suite:audit-as-design-eng`, `audit-as-ux-eng`, `audit-as-frontend-eng`, `audit-as-a11y-eng`. `ui-ux-pro-max` (búsqueda `--domain ux`: alternativa a arrastrar, que acá es el botón «Adjuntar», y rótulo de cada campo, que en la caja es un rótulo para lector de pantalla como en la aplicación de Claude). `mcp__21st__check` (gratis). Playwright con la sesión guardada y axe-core 4 (solo mirar). `git merge-tree` para medir el choque con `main`.
