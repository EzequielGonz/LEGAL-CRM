# Oficina como edificio: escena y auditoría visual (11/12/2026)

Pedido del dueño: «la oficina quisiera hacerla un edificio, con un piso de landing y seo, otro del panel, otro de redes, otro del cerebro, otro de diseño y preferencias… con un director… y con ultra hd la oficina, sin errores de espaciado o tipografia barata dale una auditoria».

Rama `p6/edificio`. Esta parte cubre la **escena** y la **auditoría visual** de `/oficina`. El motor (`src/lib/oficina/empresa/` y `/api/oficina/empresa/*`) lo hace otro agente y no se tocó.

| Estado | Detalle |
|---|---|
| Especificado | Sí (pedido de arriba) |
| Implementado | Sí, en esta rama |
| Probado | Controles automáticos y capturas con un arnés local, con datos de prueba y sin sesión |
| Publicado / habilitado | No. Sin push y sin deploy |

## Qué cambió en la pantalla

**Antes:** una oficina de un solo piso «estilo videojuego». Tenía salas, recorrido a la altura de una persona, canal del equipo a la derecha y chat con cada agente.

**Ahora:** un edificio en corte, como una casa de muñecas sin techo, con seis pisos de arriba abajo:

| Piso | Área |
|---|---|
| 6 | Dirección (el Director, «Para tu OK», sala de reuniones) |
| 5 | Landing y SEO |
| 4 | Panel |
| 3 | Redes |
| 2 | Cerebro |
| 1 | Diseño y preferencias |

**El edificio:**
- Ascensor con cabina que sube y baja, y escalera.
- Mensajeros que llevan su carpeta hasta la bandeja «Para tu OK» de Dirección.

**Cómo se usa:**
- **A la izquierda, el directorio de pisos.** Cada piso es un botón con su número en un anillo de bronce, una frase («1 espera tu OK, 2 trabajan») y hasta cinco puntos de estado.
- **Al tocar un piso**, la cámara entra a ese piso:
  - los pisos de arriba se levantan y se ocultan;
  - aparecen los carteles de las salas y los nombres de los agentes.
- **Con el teclado:** ↑ y ↓ cambian de piso, Inicio y Fin van a los extremos, Esc vuelve. El foco acompaña al piso elegido.
- **Debajo**, el detalle del piso: salas, agentes con su rol, estado, tarea, gasto y «Pedile algo».
- **A la derecha:** Para tu OK, En marcha, Nueva tarea y Actividad.

**Datos:**
- Salen de `EstadoEmpresa`.
- Hasta que el motor publique `estadoEmpresa()`, `src/lib/oficina/edificio-datos.ts` los arma con las tareas reales. Ese archivo está marcado como **PROVISORIO** y trae los tres pasos para reemplazarlo.
- `EdificioOficina` ya acepta la prop `empresa`, así que el motor la enchufa sin tocar la escena.

## Antes y después, por zona

### Encabezado de `/oficina`

| | Antes | Después |
|---|---|---|
| Píldora | Amarilla llena (#f2c531), mono en MAYÚSCULAS con 0.14em de espaciado. El dossier de diseño la rechaza: «fuera la píldora amarilla». | Bronce delineado, sans 12 px, sin mayúsculas |
| «trabajando» | Serif itálica recuadrada: tipografía mezclada en el título | Misma sans del título, con el recuadro |
| Bajada | La cita «Cerebro» iba en serif itálica a 1.08em | Misma letra que el párrafo |
| Texto de la bajada | Hablaba de caminar y del Cerebro, que ya no aplican | Explica el edificio, el Director y «Para tu OK» |

### Tipografía y escala

- **Antes:** tamaños sueltos en `oficina.css`: 0.68, 0.72, 0.74, 0.76, 0.78, 0.8, 0.84, 0.86, 0.88, 1.05 y 1.1rem. Algunos rótulos iban en mono con mayúsculas (`.of3-bloque h5`, `.of3-vid-tag`), varios textos quedaban por debajo de 12 px y `.of3-vid-maq .nuevo em` usaba un `system-ui` suelto.
- **Después:**
  - En las reglas que siguen en uso, todo pasa a la escala 12 / 13 / 14 / 16 px y una sola familia. Los `clamp` arrancan en 12 px como mínimo.
  - La vista nueva (`edificio.css`) usa solo 12 / 13 / 14 / 16 / 20 px y la sans del panel.

### Espaciado

- **Antes:**
  - Márgenes en px sueltos (6, 10, 14 y 18 px) en alcance, bloque, ranking, tablero, detalle y pasos.
  - `cerebro.css` da `padding-block: 72px 8px` a toda `.cz section`, y eso dejaba **huecos de 72 px** arriba de cada tarjeta de la oficina.
- **Después:**
  - Todo con `--d-e1…--d-e12`.
  - Las secciones del edificio anulan ese padding, y las tarjetas llevan el suyo (20 × 24 px; 16 px en el teléfono).

### Color

- **Antes:** el violeta (#7c5cf0 / #9b6bff) aparecía en los botones elegidos del selector y en la barra de carga. Rompía el oscuro dorado del 22/11.
- **Después:** dorado del panel.
- Los colores de estado se usan solo en puntos y anillos, nunca en el texto:
  - Trabajando: #e9c677
  - Revisando: #8fb4ff
  - Esperando tu OK: #6fd3a3
  - En pausa: #7a7589

### Contraste

Medido con la fórmula de WCAG:

| Texto | Sobre la tarjeta | Sobre la escena |
|---|---|---|
| Texto principal | 16,3:1 | 17,4:1 |
| Texto secundario | 8,5:1 | 9:1 |
| Texto terciario | 6,2:1 | 6,6:1 |
| Dorado | 11,4:1 | 12,1:1 |
| Número oscuro sobre la pastilla dorada | 11,1:1 | — |

Todo pasa AA.

### Texto dentro de la escena 3D

- **Antes:** había carteles pintados dentro del lienzo con `fillText` sobre `CanvasTexture` («CAPTACIÓN» y los nombres de las salas, en `oficina-reel-mundo.tsx`). Ese texto se pixela al acercar y no se lee con el lector de pantalla.
- **Después:** **ningún texto en el lienzo**. Los carteles de piso, de sala y los nombres son capa HTML (`Html` de drei) con la tipografía del panel. El lienzo queda `aria-hidden`; la información está en el directorio y en el detalle.

### Textos encimados o cortados

- **Antes**, en la primera versión del edificio, las capturas mostraron:
  - dos nombres encimados en el piso Panel;
  - carteles de sala encimados en 390 px;
  - los pisos de arriba tapando el elegido;
  - los puntos del directorio saltando de línea;
  - los botones de la barra en dos filas en el teléfono.
- **Después** se hicieron estos cambios:
  - Puestos en dos filas desde 2 agentes, con el ancho de cada sala según sus columnas.
  - Los nombres se muestran solo si la separación en pantalla es de al menos 116 px. Si no entran, se muestran solo el Director y el agente elegido.
  - Los carteles de sala se muestran solo si caben.
  - Los pisos de arriba se levantan 18 unidades y se ocultan.
  - El directorio mide 320 px, con hasta 5 puntos.
  - Los textos de la barra son más cortos: «Pausar» y «Ver corte».
- **Medición final** con el arnés (cajas que se tocan, por vista):

| Vista | Carteles de piso | Nombres | Salas | Desborde horizontal |
|---|---|---|---|---|
| 1440 general | 0 de 6 | — | — | 0 px |
| 1440 Landing y SEO | — | 0 de 5 | 0 de 2 | 0 px |
| 1440 Panel | — | 0 de 7 | 0 de 3 | 0 px |
| 1440 Dirección | — | 0 de 5 | 0 de 3 | 0 px |
| 390 general | 0 de 6 | — | — | 0 px |
| 390 pisos | — | 0 (solo el Director en Dirección) | 0 de 2 | 0 px |

### Ultra HD

| | Antes | Después |
|---|---|---|
| Nitidez | `dpr={[1, 1.5]}` | `dpr={[1, 2]}`; en calidad baja `[1, 1.5]`; baja a `[1, 1.25]` solo si `PerformanceMonitor` detecta caída |
| Render | — | Antialias, ACES con exposición 1.05 y entorno `RoomEnvironment` (PMREM, intensidad 0.55) |
| Luces y sombras | — | Hemisferio, luz principal con `shadows="soft"`, relleno y contraluz |
| Materiales | — | Losas, muros, mamparas de vidrio con perfil de bronce y canto de bronce en cada piso |
| Muebles | — | Instanciados: un solo dibujo por tipo de mueble |
| Escena quieta | — | `frameloop="demand"`: no gasta batería |

### Carga y peso

**Antes:**
- La página precargaba 8 modelos GLB con el HTML, aunque la escena nunca se pidiera.
- El JS inicial de `/oficina` era de 158 kB (28,3 kB propios).

**Después:**
- Sin GLB: el edificio se arma con geometría simple e instancias.
- La escena se pide con `requestIdleCallback` (tope de 1,5 s), después de pintar.
- Hasta que llega, se ve el corte del edificio dibujado en CSS, con la misma información. Ese corte también es el respaldo sin WebGL o con una GPU por software, y se puede elegir con «Ver corte».
- **JS inicial de `/oficina`: 156 kB (26,8 kB propios), −1,3 % contra main.** El tope era +10 %.

### Movimiento

- Con «reducir movimiento» del sistema, la escena arranca quieta: el botón dice «Animar», la cámara corta sin viaje y las transiciones CSS se apagan.
- «Pausar» y «Animar» lo dejan elegir a mano.
- Los mensajeros y el ascensor solo se mueven con la animación prendida.

### Accesibilidad y teclado

- Los pisos son botones con `aria-pressed` y una etiqueta completa: «Piso 4, Panel. 1 espera tu OK, 3 trabajan.».
- Cada cambio de piso se anuncia en `aria-live`.
- El foco se ve con un contorno dorado de 2 px.
- En pantallas táctiles, los objetivos miden 44 px o más.
- El piso abierto queda en la dirección (`?sector=`) y se conserva al recargar.

## Qué ya no trae la vista nueva

| De la vista anterior | En el edificio |
|---|---|
| Recorrido a la altura de una persona (WASD o arrastrar) | Entrar a cada piso con la cámara |
| Canal del equipo en vivo | Actividad, a la derecha |
| Chat de cada agente, con sugerencias | «Pedile algo» en cada agente: manda la tarea a su piso por el mismo camino. Las sugerencias ya armadas no están |

Los archivos viejos (`oficina-visual.tsx`, `oficina-reel-3d.tsx`, `oficina-reel-mundo.tsx`, `recorrido.ts`) quedan en el repo sin borrar. Ya no se importan desde `/oficina`.

## Revisión gratuita de 21st (`check`)

| Archivo | Errores | Avisos | Sugerencias |
|---|---|---|---|
| `edificio.css` | 0 | 0 | 19 |
| `edificio-oficina.tsx` (directorio, barra, fila de agente y pedido) | 0 | 0 | 0 |
| `edificio-pisos-3d.tsx` (carteles HTML) | 0 | 0 | 0 |
| Reglas cambiadas de `oficina.css` | 0 | 0 | 3 |

- Las 22 sugerencias son todas «color fijo en vez de token». Son los mismos tonos del modo oscuro de `diseno.css` (`--d-texto`, `--d-tarjeta`, `--d-linea`…).
- Van definidos localmente porque la Oficina es siempre oscura, aunque el panel esté en modo claro. Usar `--d-texto` ahí daría texto oscuro sobre la escena oscura. Queda anotado en el encabezado de `edificio.css`.

## Controles

| Control | Resultado |
|---|---|
| `npm run typecheck` | Pasa |
| `npx tsc -p tests/tsconfig.json --noEmit` | Pasa |
| `npm run lint` | Sin avisos |
| Pruebas unitarias | 1712 de 1712 en verde, 2 archivos nuevos: `oficina-edificio-pisos.test.ts` (orden, numeración y alturas de los pisos, planta, salas, puestos, separación, ascensor, mensajeros, cámara por piso, teclado) y `oficina-edificio-datos.test.ts` |
| `npm run build` | Pasa. `/oficina` 26,8 kB y 156 kB iniciales |

## Capturas

- Están en `/tmp/claude-0/s/878404469417/scratchpad/edificio/`: `1440-*` y `390-*`, a 2× de densidad.
- Hay seis vistas por tamaño: primera pintura, general, pisos Landing y SEO, Panel y Dirección, página entera y corte CSS. Se suma `1440-5-reducir-movimiento-redes.png`.

**Cómo se tomaron:** sin sesión, con un arnés local fuera del repo.
- Monta `EdificioOficina` con datos de prueba sintéticos (ningún dato real) y el CSS compilado del build.
- El 3D se dibujó con SwiftShader, que es una GPU por software, forzando `?calidad=media`.

## Qué no se pudo ver

- `/oficina` real con sesión. No se entró al panel: el código de ingreso no se guarda en archivos y la Preview comparte la base con producción.
- La escena con una GPU real: los tiempos (3D listo en unos 4 s a 1440 y 2,3 s a 390) son con GPU por software. En un equipo normal debería ser más rápido.
- Los datos del motor (`estadoEmpresa()`), que todavía no existe. Se probó con el adaptador provisorio y con los datos de prueba.
- El modo claro del panel: `/oficina` fuerza el oscuro.
