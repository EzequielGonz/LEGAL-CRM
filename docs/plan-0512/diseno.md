# Plan C · Retoque visual y entrada 3D (paquete «diseno», 10/12)

Rama `p5/diseno`, salida de `p5/integracion` (445831d). Retoque, no rediseño: mismas pantallas, mismos bloques y mismas animaciones. Cerebro y Oficina solo cambian de letra (la animación no se tocó). Para volver atrás todo el color alcanza con sacar `import "./retoque.css"` de `src/app/layout.tsx`.

Capturas en `docs/plan-0512/capturas/diseno/` (`antes-*` y `despues-*`; las de la revisión del 11/12, `despues-revision-*`).

> **Revisión de Ingeniería (11/12):** se corrigieron los nueve hallazgos. Resumen en «Arreglos de la revisión» al final; las tablas de abajo ya cuentan el estado nuevo.

## Qué cambia, pantalla por pantalla

### Ingreso (`/login`)

| | Antes | Después |
|---|---|---|
| Escena | Lámpara de pie con cordón a la izquierda | Cuatro placas del panel arriba de la tarjeta, **sin logos ni nombres de marcas** (formas doradas abstractas, decorativas); la primera vez en la sesión giran en 3D y se acomodan, y la tarjeta sube detrás |
| Duración | La lámpara quedaba siempre | 1,1 s (tope 2 s); una vez por sesión; se salta con un clic o cualquier tecla. El corte alcanza a todo lo que se mueve al entrar, también adentro de la tarjeta (escalonado del formulario, escena en capas, logo del panel, trazo y título palabra por palabra); al recargar en la misma sesión no se mueve nada |
| Menos movimiento | Lámpara quieta | Solo un fundido de 0,28 s |
| Cabecera de la tarjeta | Montañas violetas, cielo rosa y naranja, sol amarillo | Mismas montañas en azul noche, luna dorada suave |
| Título con modo claro | «Panel central» casi invisible (letra oscura sobre tarjeta oscura) | Letra clara siempre |
| Fondo | Oscuro | Oscuro siempre (con el modo oscuro había quedado claro al sacar la lámpara; corregido) |
| Estructura | Sin `<main>` | `<main>`; el PIN se puede escribir desde el primer instante |

Capturas: `antes-login-*.png` / `despues-login-*.png`, cuadros de la entrada `despues-entrada-3d-150ms.png`, `-450ms`, `-900ms`.

### Perfiles (`/perfiles`) · tarjeta de cada marca

| | Antes | Después |
|---|---|---|
| Banda de arriba | Fondo «mesh» de nubes de colores inventados (dorado con naranja, azul con violeta, verde con celeste, naranja con rosa) | Degradé con la paleta propia de la marca (de la más oscura a la segunda) y una línea fina del acento; letra que da AA |
| Logo | Placa negra para todos, anillo blanco grueso, tamaños ópticos distintos | Placa con el fondo que pide cada marca (VITA noche `#0E1218`, Coberturas verde oficial `#003D3B`, Autos `#000521`, Marketing `#1B1B1B`), anillo fino, los cuatro con la misma área óptica |
| Borde y sombra | Varias sombras y resplandor de color al pasar | Un borde fino y una sombra; al pasar, el borde toma el acento |
| Inclinación | Hasta el máximo y el logo giraba 3° | La mitad, el logo solo crece un 4 %; con menos movimiento, quieta |
| Entrada de las tarjetas | «Crecer» en cada visita | El mismo giro 3D liviano del ingreso, escalonado; una vez por sesión, se salta con clic o tecla; con menos movimiento, fundido de 0,28 s |
| Logos | SVG con una imagen de 128 px adentro | PNG de 320 px sacados de los originales de la guía (nítidos en pantallas de alta densidad) |
| Color elegido con el lápiz | Pisaba toda la escala y en oscuro dejaba letra clara sobre fondos claros | Pisa solo los tonos medios (botón, anillo); sirve en los dos modos |
| Bajada y «Cerrar sesión» | Gris 3,1–3,8:1 | Gris claro ≥ 4,5:1; «Cerrar sesión» vuelve a ponerse blanco al pasar el mouse o con foco |

Captura: `antes-arnes-*.png` / `despues-arnes-*.png` (parte de abajo).

### Cajas de color (Hoy, Laboratorio, Resultados, «Más», Chats)

| Lugar | Antes | Después |
|---|---|---|
| «Más» (menú del final) | Íconos en lila, rosa, arena, menta | Tonos profundos (índigo, vino, bronce, verde, azul noche) con letra clara y anillo dorado |
| Chats | Avatares pastel; fila abierta con borde violeta | Avatares en tono profundo con letra clara y anillo dorado; fila abierta en dorado |
| Cajas de cifras | Ya neutras desde el 4/12; los datos del tablero del Laboratorio iban en gris oscuro fijo sobre caja oscura | Leen la tinta de su caja |
| Títulos de cada pantalla | Raya dorado → rosa | Raya dorado → dorado |
| Barras y escena en capas de Hoy | Violeta | Dorado y azul noche |
| Seguimiento (`FollowupPanel`, `/seguimiento` y `/panel/*/seguimiento`) | Ya corregido el 4/12 en oscuro | **No verificado en la pantalla real.** En el arnés con el marcado completo de `FollowupPanel` (caja de estado verde y ámbar, cifras, ruta, listas, aviso de error), los cuatro perfiles y el CSS real: 0 fallas de contraste en claro y 0 en oscuro (256 textos medidos). No se cambió ninguna regla porque no apareció la falla; falta mirarlo en la Preview con sesión, en claro y oscuro |
| Insignia de Marketing en oscuro | Lila claro | Naranja de la marca, tenue |

### Tipografía (todo el panel)

| Antes | Después |
|---|---|
| Cinco familias: Inter Tight, Playfair Display, JetBrains Mono, Instrument Serif y las propias de Cerebro y Oficina | Dos: Inter Tight (texto) y Playfair Display (títulos de entrada y palabras recuadradas), cargadas una sola vez con `next/font` |
| Tailwind pedía `'Inter'` y `'Playfair Display'` por nombre (no coincidían con lo cargado y caían a Georgia) | Usa las variables de `next/font` |
| Rótulos «mono» | Misma letra del panel con cifras tabulares |

### Contrastes AA

| Qué | Antes | Después |
|---|---|---|
| Gris 400 en oscuro (los cuatro perfiles) | 3,2–3,7:1 | 4,5–5,3:1 (lo mínimo AA); el 500 sube un escalón (5,3 → 7,4:1) para que 400 y 500 se sigan distinguiendo |
| Gris 400 en claro (cada perfil con su tono) | 2,6–3,3:1 | ≥ 4,6:1 |
| Gris 400 en «neutro» (teléfono, ingreso), en los dos modos | 2,7–3,3:1 | ≥ 4,9:1 (5,2:1 medido) |
| Títulos sobre escenas oscuras con el modo claro (ingreso, perfiles, Jarvis) | 1,1:1 | ≥ 14:1 |
| Nota del vidrio de Hoy («2 urgentes») | 3,5:1 | ≥ 4,5:1 |
| Etiqueta de perfil de Jarvis | 2,9:1 | Blanca sobre placa oscura (no medida en pantalla: Jarvis pide sesión) |

Medición automática en el arnés (texto contra su fondo real, sin contar fondos con degradé): antes 4 fallas en oscuro y 4 en claro; después 0 y 0. Arnés de la revisión (Seguimiento, neutro y «Cerrar sesión»): 0 y 0.

## Archivos

- Nuevos: `src/app/retoque.css`, `src/lib/tarjeta-perfil.ts`, `src/lib/entrada.ts`, `src/components/acceso/entrada-ingreso.tsx`, `src/components/acceso/usar-entrada.ts`, `src/components/perfiles/entrada-perfiles.tsx`, `public/logos/<perfil>-panel.png` (320 px), `tests/unitarias/retoque-visual-1012.test.ts`.
- Cambiados: `src/app/layout.tsx`, `src/app/cerebro/page.tsx`, `src/app/oficina/page.tsx`, `src/app/oficina/oficina.css`, `tailwind.config.ts`, `src/app/login/page.tsx`, `src/app/perfiles/page.tsx`, `src/components/perfiles/selector-pc.tsx`, `src/lib/acento.ts`, `src/lib/marca.ts` (logo oficial para las piezas), `tests/unitarias/menu-y-marca.test.ts`.
- Archivados sin enlace (con comentario del motivo): `src/components/acceso/lampara-ingreso.tsx` (las piezas de `lampara-dibujo.tsx` siguen como fondo de Perfiles, Resumen y Laboratorio) y `src/components/vivo/tarjeta-mesh.tsx`. Los SVG viejos de `public/logos/` quedan.

## Qué se probó

| Prueba | Resultado |
|---|---|
| `npm run typecheck` y `tsc -p tests/tsconfig.json` | Sin errores |
| `npm run lint` | Sin avisos |
| Pruebas unitarias (todas) | 1430 de 1430 (10/12); 1434 de 1434 después de la revisión (11/12) |
| Pruebas nuevas del retoque | Tokens profundos con letra ≥ 7:1, gris 400 AA en los dos modos y los cuatro perfiles, banda y placa de cada marca, acento de tarjeta, logos cuadrados y aceptados, entrada ≤ 2 s / una vez por sesión / teclas / fundido, ingreso sin lámpara, dos familias |
| Capturas con Playwright en local (puerto propio) | `/login` en oscuro, claro, celular 390 px y menos movimiento, antes y después |
| Entrada 3D en el navegador | Gira con movimiento; con menos movimiento solo `entrada-fundido`; Escape la corta al instante; el campo del PIN está desde el principio; al recargar la pestaña ya no se anima |
| Arnés con el CSS real (servidor local de la versión vieja y de la nueva) | Cajas, «Más», Chats, Seguimiento y las cuatro tarjetas, en oscuro y claro; contraste medido |
| Revisión 11/12 en el navegador (`/login`, Chrome) | Antes del clic corrían 14 animaciones de entrada (placas, tarjeta, escena, sol, logo, brillo, trazo, título palabra por palabra, escalonado del formulario); después de un clic, 0 (solo quedan las transiciones del paralaje que sigue al mouse y del foco del campo); con Escape, 0; al recargar en la misma sesión, 0. Las placas no tienen imágenes y la lista está `aria-hidden` |
| Revisión 11/12, arnés | `FollowupPanel` completo × 4 perfiles, neutro y «Cerrar sesión», claro y oscuro: 0 fallas; gris 400/500 en oscuro 5,3 y 7,4:1; neutro 5,2:1; «Cerrar sesión» pasa a blanco al pasar el mouse. Entrada de Perfiles: 4 tarjetas con `entrada-perfil` escalonada (0/110/220/330 ms), `entrada-fundido` con menos movimiento y nada con la marca de vista |

## Qué no se probó

- Las pantallas con sesión (Hoy, Chats, Perfiles, Seguimiento, Laboratorio, Jarvis, Cerebro, Oficina) no se pudieron abrir en local: no hay variables de la base y solo `/login` es pública. Se reprodujeron sus bloques en el arnés con las mismas clases y el CSS real; falta mirarlas en la Preview (que comparte base con producción: solo mirar, sin tocar datos).
- **Seguimiento (punto 1 del pedido): no verificado en la pantalla real.** El arnés no encontró la falla; no se da por cumplido hasta verlo en la Preview con sesión, en claro y oscuro. Si falla, se corrige en `retoque.css` con el selector de `FollowupPanel`.
- `npm run build` no se corrió (se corre al integrar).
- Safari y Firefox: solo Chrome.

## Migraciones

Ninguna. No hay nada que aplicar ni revertir en la base.

## Riesgos

- **Gris 500 más claro en oscuro** (150 145 130 → 164 159 144): todo el texto secundario en oscuro se lee un poco más claro; el 400 baja a lo mínimo AA (138 133 119) y queda un escalón visible entre los dos. Los bordes que usan el 400 (afinado.css, hover de botones blancos) quedan como estaban el 10/12, apenas más suaves.
- **Gris 400 de neutro igual en los dos modos**: neutro usa siempre su escala clara (también con el modo oscuro), así que el arreglo es uno solo.
- **Logos a 320 px**: sacados de los originales de la guía (de 207 a 400 px de dibujo); Marketing tiene el dibujo más chico (207 px) y se agranda 1,24 veces en el lienzo de 320. VITA sigue con la versión engrosada para que se lea chico (ver abajo).

- **Gris 400 más oscuro en claro y más claro en oscuro**: también se usa en bordes e íconos; quedan apenas más marcados.
- **Logo de VITA**: el panel sigue con la versión rellena que ya usaba, porque el grabado original de líneas (guía de marcas) no se lee debajo de 140 px. Si el dueño prefiere el grabado, se cambia en un archivo.
- **Placa de Coberturas en verde oficial `#003D3B`**: la guía la permite; si se prefiere blanco, es una línea de `retoque.css` y `PLACA_LOGO`.
- **Logos cargados desde Configuración** (enlaces externos) se siguen respetando; solo se ven con `object-fit: contain`.
- En modo claro, las cajas de estado (Seguimiento verde, avisos ámbar) siguen con su tinte claro: indican estado y dan AA; no se tocaron para no cambiar el significado.
- `retoque.css` va última y usa `!important` donde las hojas anteriores ya lo usaban; para volver atrás alcanza con sacar su import.

## Herramientas usadas

Mapa del repo y lectura de los documentos de diseño (`diseno-auditoria.md`, dossier de gustos), Playwright con Chrome para capturas, cuadros de la animación y medición de contraste, PIL para generar los logos desde los originales de la guía de marcas (solo lectura), pruebas con `node:test`. Sin nada pago. Revisión del 11/12: mismo Playwright con Chrome (corte de la entrada en `/login`, arnés de `FollowupPanel`, neutro, «Cerrar sesión» y entrada de Perfiles) y PIL para reexportar los logos a 320 px.

## Arreglos de la revisión de Ingeniería (11/12)

| # | Hallazgo | Arreglo |
|---|---|---|
| 1 | Adentro de la tarjeta del PIN todo seguía animándose en cada visita y no se cortaba con clic ni tecla | Con la entrada vista o saltada, `retoque.css` corta todas las piezas de entrada del ingreso (lista `PIEZAS_ENTRADA` en `src/lib/entrada.ts`, la prueba compara las dos). No se cortan el error, la sacudida, la salida ni la rueda de carga. Comprobado en Chrome: 14 animaciones antes del clic, 0 después |
| 2 | Gris 400 de «neutro» seguía en 3,3:1 sobre blanco | `html [data-tema="neutro"] { --c-slate-400: 98 106 118; }` (5,2–5,5:1). Además el gris del modo oscuro ya no pisa a neutro (le ponía un gris de oscuro sobre fondo claro) |
| 3 | El ingreso público mostraba los logos y nombres de las cuatro marcas | Placas abstractas del panel, sin marca, `aria-hidden`. **Decisión del dueño pendiente** (abajo) |
| 4 | Seguimiento dado por cumplido con un arnés | Marcado como no verificado; arnés con el marcado completo de `FollowupPanel`: 0 fallas. Falta la Preview con sesión |
| 5 | «Cerrar sesión» sin respuesta al pasar el mouse | `.escena-oscura .escena-gris:is(:hover, :focus-visible) { color: #fff !important; }` |
| 6 | Gris 400 y 500 casi iguales en oscuro | 400 a lo mínimo AA (138 133 119) y 500 un escalón arriba (164 159 144); contraste entre los dos 1,4:1 |
| 7 | Comentario del catch al revés | Dice lo que hace: «sin sessionStorage no se anima» (ahora en `usar-entrada.ts`, compartido) |
| 8 | Perfiles sin entrada 3D (orden del 27/11) | Las tarjetas entran con el mismo giro 3D liviano, una vez por sesión, se salta con clic o tecla, fundido con menos movimiento (`EntradaPerfiles`) |
| 9 | Logos PNG de 160 px y Contenido podía tomar el del panel | PNG de 320 px desde los originales; `logoPiezas` ya no usa el PNG del panel: logo de la landing → el de Configuración → el oficial (`logoOficialDe`) |
| — | `npm run build` sin correr | Sigue sin correrse acá (orden del paquete: se corre al integrar). Cambian `next/font` (Playfair con itálica) y Tailwind: correrlo antes de subir |

## Pendientes

- **Decisión del dueño: ¿el ingreso muestra las cuatro marcas?** Hoy no (placas abstractas), porque `/login` es pública y mostrar VITA junto a Automotores y Kocos Marketing los vincula ante cualquiera. Si el dueño quiere las marcas, se vuelve a `LogoPerfil` en `entrada-ingreso.tsx` (los estilos de la placa con fondo de cada marca siguen en `retoque.css`).
- Mirar en la Preview con sesión, en claro y oscuro: Seguimiento (`/seguimiento` y `/panel/*/seguimiento`), Hoy, Chats, Perfiles (entrada nueva y «Cerrar sesión»), Laboratorio y Jarvis.
- `npm run build` al integrar.
- La botonera «Ingresar» conserva su brillo que pasa cada 3,2 s (ya estaba; no es de la entrada). Si se quiere el ingreso totalmente quieto después de la entrada, es una línea en `motion.css`.
