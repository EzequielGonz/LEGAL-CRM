# Plan C · Retoque visual y entrada 3D (paquete «diseno», 10/12)

Rama `p5/diseno`, salida de `p5/integracion` (445831d). Retoque, no rediseño: mismas pantallas, mismos bloques y mismas animaciones. Cerebro y Oficina solo cambian de letra (la animación no se tocó). Para volver atrás todo el color alcanza con sacar `import "./retoque.css"` de `src/app/layout.tsx`.

Capturas en `docs/plan-0512/capturas/diseno/` (`antes-*` y `despues-*`).

## Qué cambia, pantalla por pantalla

### Ingreso (`/login`)

| | Antes | Después |
|---|---|---|
| Escena | Lámpara de pie con cordón a la izquierda | Las cuatro placas de los perfiles arriba de la tarjeta; la primera vez en la sesión giran en 3D y se acomodan, y la tarjeta sube detrás |
| Duración | La lámpara quedaba siempre | 1,1 s (tope 2 s); una vez por sesión; se salta con un clic o cualquier tecla |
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
| Color elegido con el lápiz | Pisaba toda la escala y en oscuro dejaba letra clara sobre fondos claros | Pisa solo los tonos medios (botón, anillo); sirve en los dos modos |
| Bajada y «Cerrar sesión» | Gris 3,1–3,8:1 | Gris claro ≥ 4,5:1 |

Captura: `antes-arnes-*.png` / `despues-arnes-*.png` (parte de abajo).

### Cajas de color (Hoy, Laboratorio, Resultados, «Más», Chats)

| Lugar | Antes | Después |
|---|---|---|
| «Más» (menú del final) | Íconos en lila, rosa, arena, menta | Tonos profundos (índigo, vino, bronce, verde, azul noche) con letra clara y anillo dorado |
| Chats | Avatares pastel; fila abierta con borde violeta | Avatares en tono profundo con letra clara y anillo dorado; fila abierta en dorado |
| Cajas de cifras | Ya neutras desde el 4/12; los datos del tablero del Laboratorio iban en gris oscuro fijo sobre caja oscura | Leen la tinta de su caja |
| Títulos de cada pantalla | Raya dorado → rosa | Raya dorado → dorado |
| Barras y escena en capas de Hoy | Violeta | Dorado y azul noche |
| Seguimiento en oscuro | Ya corregido el 4/12; comprobado: 0 fallas en el arnés | Igual |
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
| Gris 400 en oscuro (los cuatro perfiles) | 3,2–3,7:1 | ≥ 4,6:1 |
| Gris 400 en claro (cada perfil con su tono) | 2,6–3,3:1 | ≥ 4,6:1 |
| Títulos sobre escenas oscuras con el modo claro (ingreso, perfiles, Jarvis) | 1,1:1 | ≥ 14:1 |
| Nota del vidrio de Hoy («2 urgentes») | 3,5:1 | ≥ 4,5:1 |
| Etiqueta de perfil de Jarvis | 2,9:1 | Blanca sobre placa oscura (no medida en pantalla: Jarvis pide sesión) |

Medición automática en el arnés (texto contra su fondo real, sin contar fondos con degradé): antes 4 fallas en oscuro y 4 en claro; después 0 y 0.

## Archivos

- Nuevos: `src/app/retoque.css`, `src/lib/tarjeta-perfil.ts`, `src/lib/entrada.ts`, `src/components/acceso/entrada-ingreso.tsx`, `public/logos/<perfil>-panel.png`, `tests/unitarias/retoque-visual-1012.test.ts`.
- Cambiados: `src/app/layout.tsx`, `src/app/cerebro/page.tsx`, `src/app/oficina/page.tsx`, `src/app/oficina/oficina.css`, `tailwind.config.ts`, `src/app/login/page.tsx`, `src/app/perfiles/page.tsx`, `src/components/perfiles/selector-pc.tsx`, `src/lib/acento.ts`, `src/lib/marca.ts`, `tests/unitarias/menu-y-marca.test.ts`.
- Archivados sin enlace (con comentario del motivo): `src/components/acceso/lampara-ingreso.tsx` (las piezas de `lampara-dibujo.tsx` siguen como fondo de Perfiles, Resumen y Laboratorio) y `src/components/vivo/tarjeta-mesh.tsx`. Los SVG viejos de `public/logos/` quedan.

## Qué se probó

| Prueba | Resultado |
|---|---|
| `npm run typecheck` y `tsc -p tests/tsconfig.json` | Sin errores |
| `npm run lint` | Sin avisos |
| Pruebas unitarias (todas) | 1430 de 1430 |
| Pruebas nuevas del retoque | Tokens profundos con letra ≥ 7:1, gris 400 AA en los dos modos y los cuatro perfiles, banda y placa de cada marca, acento de tarjeta, logos cuadrados y aceptados, entrada ≤ 2 s / una vez por sesión / teclas / fundido, ingreso sin lámpara, dos familias |
| Capturas con Playwright en local (puerto propio) | `/login` en oscuro, claro, celular 390 px y menos movimiento, antes y después |
| Entrada 3D en el navegador | Gira con movimiento; con menos movimiento solo `entrada-fundido`; Escape la corta al instante; el campo del PIN está desde el principio; al recargar la pestaña ya no se anima |
| Arnés con el CSS real (servidor local de la versión vieja y de la nueva) | Cajas, «Más», Chats, Seguimiento y las cuatro tarjetas, en oscuro y claro; contraste medido |

## Qué no se probó

- Las pantallas con sesión (Hoy, Chats, Perfiles, Laboratorio, Jarvis, Cerebro, Oficina) no se pudieron abrir en local: no hay variables de la base y solo `/login` es pública. Se reprodujeron sus bloques en el arnés con las mismas clases y el CSS real; falta mirarlas en la Preview.
- `npm run build` no se corrió (se corre al integrar).
- Safari y Firefox: solo Chrome.

## Migraciones

Ninguna. No hay nada que aplicar ni revertir en la base.

## Riesgos

- **Gris 400 más oscuro en claro y más claro en oscuro**: también se usa en bordes e íconos; quedan apenas más marcados.
- **Logo de VITA**: el panel sigue con la versión rellena que ya usaba, porque el grabado original de líneas (guía de marcas) no se lee debajo de 140 px. Si el dueño prefiere el grabado, se cambia en un archivo.
- **Placa de Coberturas en verde oficial `#003D3B`**: la guía la permite; si se prefiere blanco, es una línea de `retoque.css` y `PLACA_LOGO`.
- **Logos cargados desde Configuración** (enlaces externos) se siguen respetando; solo se ven con `object-fit: contain`.
- En modo claro, las cajas de estado (Seguimiento verde, avisos ámbar) siguen con su tinte claro: indican estado y dan AA; no se tocaron para no cambiar el significado.
- `retoque.css` va última y usa `!important` donde las hojas anteriores ya lo usaban; para volver atrás alcanza con sacar su import.

## Herramientas usadas

Mapa del repo y lectura de los documentos de diseño (`diseno-auditoria.md`, dossier de gustos), Playwright con Chrome para capturas, cuadros de la animación y medición de contraste, PIL para generar los logos desde los originales de la guía de marcas (solo lectura), pruebas con `node:test`. Sin nada pago.
