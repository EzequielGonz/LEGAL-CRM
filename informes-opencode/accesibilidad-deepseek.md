I'll audit accessibility across `src/components` and `src/app`. Let me start by mapping the files.
Auditoría hecha en modo solo lectura (no modifiqué archivos ni corrí git). Revisé `src/components` y `src/app` salvo las escenas 3D (`escena-3d.tsx`, `torre-3d.tsx`, `ciudad-3d.tsx`, `autos-3d.tsx`, `oficina-3d.tsx`, `oficina-edificio-3d.tsx`, `oficina-reel-3d.tsx`, `edificio-pisos-3d.tsx`, `universo-escena.tsx`).

## Categorías sin hallazgos

| Categoría | Resultado |
|---|---|
| Imágenes sin `alt` | Ninguna: todos los `<img>` de `src/components` y `src/app` tienen `alt` (con `alt=""` en decorativas). |
| Campos sin etiqueta | Ninguno confirmado: todos los inputs/selects/textarea están asociados por `<label>` envolvente, `htmlFor`/`id` dinámico o `aria-label` (p. ej. `src/app/landing/page.tsx:96,105`). |
| Botones/íconos sin nombre accesible | Ninguno confirmado: los botones con solo ícono o carácter tienen `aria-label` o texto visible; los botones `‹ ›` de `src/components/perfiles/encabezado-panel.tsx:141,144` están `tabIndex={-1} aria-hidden="true"` con alternativa por Tab en las pestañas. |
| `outline:none` en contenedores de diálogo | Aceptables porque el foco se dibuja en el control o hay reemplazo: `src/components/ayuda/ayuda.css:11,16` (reemplazo en `.paleta-campo:focus-within` línea 17), `src/components/laboratorio/laboratorio.css:85` (contenedor), `src/app/cerebro/cerebro.css:403` (contenedor `tabIndex={-1}`), `src/components/cerebro/archivo/centro.css:137` (reemplazo en `.cz-pant__cara` línea 138), `src/components/jarvis/jarvis-vivo.css:106` (contenedor, foco en línea 122). |

## Tabla de hallazgos

### 1. Foco visible ausente o débil (WCAG 2.4.7 AA / 1.4.11 AA)

| archivo:línea | problema | criterio WCAG | arreglo sugerido |
|---|---|---|---|
| `src/app/contactos/contactos.css:92` | `.ct-resultados button:focus-visible` fija `outline: none` y solo cambia el fondo (mismo cambio que `:hover`); sin anillo ni cambio de contraste claro. | 2.4.7, 1.4.11 | Sacar `outline: none` o agregar `outline: 2px solid var(--d-acento); outline-offset: 2px` (como `.ct-anillo:focus-visible` en línea 20). |
| `src/app/claude/claude.css:1131-1133` | `.cl-texto:focus-visible { outline: none }`; el único reemplazo es el cambio de `border-color` del contenedor `.cl-caja:focus-within` (línea 1115-1117), sin anillo y con contraste bajo. | 2.4.7, 1.4.11 | Dejar el `outline` global o agregar `box-shadow: 0 0 0 3px var(--cl-acento)` al contenedor en `:focus-within`. |
| `src/components/agentes/informe-mejoras.tsx:297` | Input con `outline-none` y solo `focus:border-slate-300` (borde transparente → gris muy claro), indicador de foco casi imperceptible. | 2.4.7, 1.4.11 | Quitar `outline-none` o usar `focus-visible:ring-2 focus-visible:ring-slate-500` / `focus-gold`. |
| `src/app/landing/page.tsx:101,111,120,129` | Inputs del formulario público con `outline-none focus:border-slate-500`; el foco solo cambia el borde de `slate-300` a `slate-500`. | 2.4.7, 1.4.11 | Quitar `outline-none` o agregar anillo (`focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2`). |

### 2. Elementos clicables que no son botón ni enlace (WCAG 2.1.1 A / 4.1.2 A)

| archivo:línea | problema | criterio WCAG | arreglo sugerido |
|---|---|---|---|
| `src/components/cerebro/oficina-diorama.tsx:91` | `<div className="cz-dio-puesto" onClick={() => alElegir(p.area)}>` sin `role`, `tabIndex` ni `onKeyDown`; no se puede activar con teclado ni anuncia que es operable. | 2.1.1, 4.1.2 | Convertirlo en `<button type="button">` (o agregar `role="button" tabIndex={0}` + Enter/Espacio) y `aria-pressed`/`aria-label` con el nombre del puesto. |
| `src/components/oficina/edificio-oficina.tsx:456` | `PlanoCorte` (contenedor `aria-hidden="true"` en línea 451) usa `<div onClick={() => alElegir(...)}>` por piso; seleccionar piso desde el plano es solo con mouse. Existe alternativa en el directorio (botones `.ed-fila`, líneas 276-280), pero el plano clickeable queda fuera del teclado. | 2.1.1, 4.1.2 | Hacer los pisos del plano `<button>` con `aria-label` y foco, o dejar el plano puramente decorativo sin `onClick` si el directorio ya cubre la función. |
| `src/components/cerebro/oficina-edificio-css.tsx:66` | `<svg onClick={() => alElegirSala(null)}>` dentro de `<div aria-hidden="true">` (línea 65); deseleccionar la sala haciendo clic en el plano no tiene equivalente por teclado en ese control. | 2.1.1, 4.1.2 | Sacar el `aria-hidden` y envolver en un `<button>` con `aria-label="Volver al edificio"`, o exponer un botón visible "Volver" con el mismo `onClick`. |
| `src/components/oficina/torre-oficina.tsx:483-494` | Palanca `div.tr-palanca` con `aria-hidden="true"` y solo `onPointerDown/Move/Up`; rotar la vista de la torre no tiene control por teclado (la navegación accesible de edificios/pisos está en líneas 1032-1103, pero la palanca no tiene equivalente). | 2.1.1 | Convertirla en un `<button>`/slider con flechas (`role="slider"`, `aria-valuetext`, `onKeyDown` con flechas) o marcarla decorativa y ofrecer botones "Girar izquierda/derecha". |

### 3. Diálogos: manejo de foco y Escape (WCAG 2.4.3 A / 2.1.2 A / 2.1.1 A)

| archivo:línea | problema | criterio WCAG | arreglo sugerido |
|---|---|---|---|
| `src/components/claude/chat-claude.tsx:1902` | Modal de ayuda con `role="dialog" aria-modal="true"` y `autoFocus` en "Cerrar" (línea 1916), pero sin trampa de foco ni `tabIndex={-1}`; Escape se maneja global (líneas 394-395) y el foco puede salir del modal hacia el chat de fondo. | 2.4.3, 2.1.2 | Usar `useDialogo` (como el resto de los modales) o `<dialog>` con `showModal()`, o agregar manejo de Tab que ciclee dentro de `.cl-modal` y devuelva el foco al disparador al cerrar. |

### 4. Encabezados de tabla sin `scope` (WCAG 1.3.1 A)

| archivo:línea | problema | criterio WCAG | arreglo sugerido |
|---|---|---|---|
| `src/app/(dashboard)/prospectos/page.tsx:223-230` | 8 `<th>` sin `scope="col"`. | 1.3.1 | Agregar `scope="col"` a cada `<th>` (y `scope="row"` si hay celdas de encabezado de fila). |
| `src/components/bases/spreadsheet-preview.tsx:33,35` | `<th>` sin `scope`. | 1.3.1 | `scope="col"` en ambos. |
| `src/components/bases/base-raw-grid.tsx:55,56,58` | `<th>` sin `scope` (incluye el `<th key={col}>` dinámico). | 1.3.1 | `scope="col"` en los tres. |
| `src/components/bases/base-rows-table.tsx:311,314-318` | 6 `<th>` sin `scope`. | 1.3.1 | `scope="col"`; la primera columna con checkbox puede quedar como `<td>`/`<th scope="col">` con texto oculto. |
| `src/components/agenda/agenda-supervision.tsx:194-197` | 4 `<th>` sin `scope`. | 1.3.1 | `scope="col"`. |
| `src/components/campanas/campaign-detail-view.tsx:289-293` | 5 `<th>` sin `scope`. | 1.3.1 | `scope="col"`. |
| `src/components/agentes/agentes-etapa3.tsx:305-309` | 5 `<th>` sin `scope`. | 1.3.1 | `scope="col"`. |
| `src/components/marketing/lead-list.tsx:47-52` | 6 `<th>` sin `scope` (uno condicional en línea 51). | 1.3.1 | `scope="col"` en todos. |

### 5. Texto menor a 12 px (regla de `cerebro/diseno-panel.md`; riesgo 1.4.4 AA)

| archivo:línea | problema | criterio WCAG | arreglo sugerido |
|---|---|---|---|
| `src/app/oficina/oficina.css:57,59,82,88,96,102,106,116,127,135,136,147,162,171` | Tamaños de 9.5 px a 11.8 px (el más chico en línea 116: 9.5 px; línea 82: 9.6 px). | 1.4.4 (legibilidad) / regla de diseño ≥12 px | Subir todos a `0.75rem` (12 px) como mínimo; usar `clamp()` si hace falta compactar. |
| `src/app/cerebro/cerebro.css:27,47,61,70,101,114,120,127,151,197,213,214,240,336,437,451,495,524,554,604,610,612,615,617,628,629,634,640,651,653,658,678,702,708,711` | 10 px a 11.8 px (p. ej. 678: 10 px; 120/629/640: 0.66/0.64 rem; 213/214: 11 px). Varias reglas son de overlays DOM de la Oficina 3D. | 1.4.4 / regla de diseño | Llevar a ≥12 px (0.75rem); revisar especialmente chips y etiquetas de la escena. |
| `src/components/cerebro/archivo/centro.css:44,84,101,128,140,164,186,202,229,231,306,307` | 10.9 px a 11.5 px. | 1.4.4 / regla de diseño | Subir a `0.75rem`. |
| `src/components/jarvis/jarvis-vivo.css:85,174,187,208,230,253,261,280,481,498,507,519,524` | 10.2 px a 11.8 px (261: 0.64rem; 85/253/481/524: 0.68rem). | 1.4.4 / regla de diseño | Subir a `0.75rem`. |
| `src/components/ayuda/ayuda.css:18,22,32,41,61` | 10 px (`kbd` línea 41) y 11 px. | 1.4.4 / regla de diseño | Subir a `0.75rem`; el `kbd` a 12 px. |
| `src/app/claude-code/claude-code.css:30,52,234` | 11.2 px y 11.5 px. | 1.4.4 / regla de diseño | Subir a `0.75rem`. |
| `src/app/cerebro/funcional.css:208` | 0.72rem (11.5 px). | 1.4.4 / regla de diseño | Subir a `0.75rem`. |
| `src/app/oficina/empresa.css:10,64,91` | 10.6 px y 11.2 px. | 1.4.4 / regla de diseño | Subir a `0.75rem`. |
| `src/app/resumen/resumen.css:107` | `.rs-nivel` 0.6875rem (11 px). | 1.4.4 / regla de diseño | Subir a `0.75rem`. |
| `src/app/premium.css:313,424` | `.pm-cifra__sufijo` con `0.5em` y `.pm-anillo__sufijo` con `0.45em`: según el tamaño del padre pueden quedar en ~8 px o menos (p. ej. `.pm-cifra--s` con 16 px → 8 px). | 1.4.4 / regla de diseño | Usar tamaño fijo mínimo `12px` o `max(12px, 0.5em)`. |
| `src/components/resultados/grafico-periodo.tsx:66,80,96` | Textos SVG con `fontSize="11"`. | 1.4.4 (legibilidad) | Subir a `fontSize="12"` (o más) en los tres. |

## Top 10 más graves

1. **`src/app/contactos/contactos.css:92`** — el foco de los botones de resultados se borra con `outline: none` y solo cambia el fondo: con teclado no se ve dónde estás. (2.4.7 / 1.4.11)
2. **`src/app/claude/claude.css:1131-1133`** — el campo de escritura del chat Claude queda sin anillo de foco; solo cambia el borde del contenedor. (2.4.7 / 1.4.11)
3. **`src/components/agentes/informe-mejoras.tsx:297`** — input editable con `outline-none` y un cambio de borde casi imperceptible. (2.4.7 / 1.4.11)
4. **`src/app/landing/page.tsx:101,111,120,129`** — formulario público con `outline-none` y solo cambio de borde: los cuatro campos quedan sin foco claro para quien navega con teclado. (2.4.7 / 1.4.11)
5. **`src/components/cerebro/oficina-diorama.tsx:91`** — puesto de la oficina clickeable en un `<div>` sin teclado ni semántica. (2.1.1 / 4.1.2)
6. **`src/components/oficina/edificio-oficina.tsx:456`** — pisos clickeables en `<div>` dentro de un plano `aria-hidden`; la selección por teclado solo existe en el directorio aparte. (2.1.1 / 4.1.2)
7. **`src/components/cerebro/oficina-edificio-css.tsx:66`** — `<svg onClick>` dentro de `aria-hidden` para deseleccionar sala: acción solo con puntero. (2.1.1 / 4.1.2)
8. **`src/components/oficina/torre-oficina.tsx:483-494`** — palanca de rotación solo con eventos de puntero y `aria-hidden`, sin equivalente de teclado. (2.1.1)
9. **`src/components/claude/chat-claude.tsx:1902`** — modal de ayuda sin trampa de foco ni `tabIndex={-1}`; el foco puede escaparse al chat de fondo. (2.4.3 / 2.1.2)
10. **Encabezados `<th>` sin `scope`** en 8 tablas (`prospectos/page.tsx:223-230`, `base-rows-table.tsx:311,314-318`, `base-raw-grid.tsx:55,56,58`, `spreadsheet-preview.tsx:33,35`, `agenda-supervision.tsx:194-197`, `campaign-detail-view.tsx:289-293`, `agentes-etapa3.tsx:305-309`, `lead-list.tsx:47-52`): los lectores de pantalla no asocian columnas y celdas. (1.3.1)

**Mención transversal:** el texto por debajo de 12 px aparece en 12 archivos CSS/TSX (peores casos: `src/app/oficina/oficina.css:116` con 9.5 px y `src/app/cerebro/cerebro.css:678` con 10 px). Conviene barrerlo junto con los arreglos de foco para no dejar deuda de legibilidad.
