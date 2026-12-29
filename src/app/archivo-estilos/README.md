# Estilos archivados del panel (12/12/2026)

Vuelta de diseño del panel (orden 16: «panel que sirva, no decoración»; «sin sumar capa capa capa»).

## Hojas unidas (no se perdió nada)

De 17 hojas globales importadas en `src/app/layout.tsx` a 12. Cada hoja chica se pegó al final de la
que se importaba justo antes, con un encabezado «Antes «x.css»», así el orden de la cascada es el mismo.

| Hoja vieja | Ahora está al final de |
|---|---|
| `marca.css` | `controles.css` |
| `afinado.css` | `renovacion.css` |
| `tema-premium-ajustes.css` | `tema-premium.css` |
| `accesible.css` | `vidrio.css` |
| `estilo-2211.css` | `retoque.css` |

## Reglas sin uso (`*.sin-uso.css.txt`)

163 reglas o selectores cuyos selectores usan solo clases que ya no aparecen en ningún componente de `src/`
(se buscó también el armado dinámico de clases, como `pm-boton--${x}`). Se guardan tal cual, como texto
para que no se compilen. Si alguna hace falta, se copia de vuelta a su hoja.

Las hojas de /oficina, /claude y /cerebro (dentro de sus carpetas) no se tocaron.

## 19/12/2026 · diseño verificado (reviews/opencode-1912/diseno-verificado.md)

Reglas que rigen pero repetían o contradecían la guía. Cada bloque lleva su fecha, la hoja de origen y el
hallazgo. Se agregaron al final del archivo de su hoja (o en uno nuevo si la hoja no tenía).

| Hallazgo | Qué se archivó | Dónde |
|---|---|---|
| #1 paletas repetidas | Las cuatro paletas por perfil del 16/10 en `globals.css` y la «neutro» de `panel.css`: `renovacion.css` (claro) y `tema-premium.css` (oscuro) las tapaban con los mismos selectores. No cambia ningún color en pantalla. | `globals`, `panel` |
| #5 un solo shimmer | Los brillos de carga de `globals.css`, `panel.css`, `diseno.css`, `vivo.css`, `contactos.css` y `resumen.css`. Queda solo el de `motion.css` (`m-sk-pasa`), que ahora cubre también `.ct-esqueleto` y `.rs-esqueleto`. | `globals`, `panel`, `diseno`, `vivo`, `contactos`, `resumen` |
| #9 loop decorativo | El brillo que recorría el botón del PIN cada 3,2 s. | `motion` |
| Letra del gráfico ≥ 12 px | `.grafico-texto` (letras dentro del SVG): ahora son HTML (`.grafico-etiqueta`). | `vidrio` |
| #9 loop decorativo | El latido del punto del saludo en el parte del día de Jarvis (no indica trabajo en curso). | `jarvis` |
| Sin rebotes | El sobrepaso de 2 px de los avisos (`vv-aviso`). | `vivo` |
| #7 menú plegable | La transición del ancho de `#menu-perfil` (380 ms); la flecha queda con transform (agregado en la revisión de diseño). | `vidrio` |
| #11 color del foco | El color `--e-aro-fuerte` del anillo en claro dentro del panel: tapaba el foco de los componentes (en `/resumen` quedaba en 2,9:1). El anillo vuelve a `--m-foco` (agregado en la revisión de diseño). | `renovacion` |
