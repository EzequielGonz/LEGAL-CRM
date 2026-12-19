# Verificación del informe de Nemotron (diseno-css-nemotron.md) contra wt-mkt

Solo lectura. Excluí oficina, torre, ciudad-3d, autos-3d y escenas 3D.

## Números

- Citas verificadas: unas 105. Son las de la lista de 15 arreglos (casi todas) y unas 35 más elegidas de las secciones 1 a 5.
- Ciertas y con efecto real: unas 66.
- Ciertas en el archivo, pero sin efecto real hoy: unas 14. Están neutralizadas por otra regla, viven en un archivo muerto o solo se ven en una pantalla de demo.
- Inventadas o mal citadas: unas 25.
- El informe dice que leyó 32 hojas, pero el repo tiene 41. Se saltó `retoque.css`, que es la última de la cascada (849 líneas) y donde viven los tokens `--e-*`. Los números de línea son aproximados (a menudo corridos entre 1 y 15 líneas).

## Lo inventado, mal citado o sin efecto real

- **Citas que no existen:**
  - `controles.css:388` y `:418`: el archivo tiene 356 líneas.
  - `edificio.css:142` y `oficina.css:140`: la línea dice otra cosa.
  - `claude.css:104-109`, `:1517-1520` y `:1898-1900`: no hay loop ahí. Los loops reales están en 654, 1008, 1027, 1612 y 1771.
- **Fuente monoespaciada:** el informe pide pasar `.lab-pestana`, `.bot-pestanas__tab` y `.cz-neu__ic` a Inter Tight, pero esas reglas no usan mono. Además `layout.tsx:35` ya mapea `--font-mono` a `--font-sans`, así que el pedido #7 no cambia nada visible.
- **"Reduce motion no respetado" (12 casos críticos):** es falso. `globals.css:274-285` apaga toda animación y transición con `*` y `!important`. Lo de `cerebro.css:471-478` está dentro de `no-preference`.
- **`premium.css:366`, anillo de 900 ms:** `motion.css:66` fuerza `--pm-t-anillo` a 300 ms.
- **`diseno.css:388-400`, revelado de 520 ms:** `motion.css` lo baja a 240 ms con escalón de 30 ms.
- **Citas de la guía que no existen:**
  - "Guía §5: nada de animaciones continuas": el §5 son atajos de teclado. La regla de loops está en `cerebro/DUENO.md:74`.
  - "Versalitas con regla de acento" (`renovacion.css:197-207`): no está en la guía.
  - "Guía permite escena propia §8": no está.
  - `estilo-2211.css`: no existe. Se fusionó en `retoque.css`, así que el arreglo #15 está obsoleto.
- **Descripción equivocada:** `renovacion.css:233-242` no es el menú lateral. Es `li.tarjeta-perfil` con fondo blanco.
- **Archivo muerto:** `src/components/cerebro/archivo/centro.css` no lo importa nadie (`LEEME.md` dice "no se usa"). Caen ahí:
  - los 11 pasteles;
  - los radios de 24 y 26 px (`:131`, `:193`, `:210`, `:222`);
  - los loops y las duraciones largas;
  - los foco 3px.
- **`pm-respirar` (`premium.css:571`):** solo lo usa un archivo `.sin-uso.css.txt` archivado.
- **`premium-fondo.css`** (mesh, parallax, loops de 38 a 56 s): solo se renderiza en `/diseno-muestra`.
- **Pasteles de `vivo.css:16-23` y `jarvis-vivo.css:33-39`:** `retoque.css:20-27` pisa los tokens de `vivo.css` con tonos oscuros. `.jv-circ` queda en `display:none` (`jarvis-vivo.css:653`). `TarjetaMesh` y `VidrioCirculos` solo los usa `src/archivo` (archivado).
- **Loops de `claude.css` (`cl-latido`):** son indicadores de "trabajando" o "pensando", o sea estado real. No tocar.
- **Piso táctil de 44 px:** los casos de 32 y 36 px (`ayuda.css:34` y `:40`, `renovacion.css:383` y `:404`, `diseno.css:312`) ya suben a 44 en táctil (`motion.css:335`, `diseno.css:328` y `:443`, `vidrio.css:258`). Queda solo con mouse.

## Hallazgos ciertos que valen la pena (por impacto)

| # | Archivo:línea actual | Problema | Arreglo |
|---|---|---|---|
| 1 | `globals.css:13-101`, `renovacion.css:17-131`, `tema-premium.css:10-98`, `panel.css:56-72` | Las paletas por perfil están definidas 3 o 4 veces con valores distintos. Ejemplo coberturas `--c-gold-500`: `127 200 67` en globals contra `79 148 108` en renovacion. 0 km: `33 150 224` contra `37 128 216`. Gana la que carga última: renovacion en claro, tema-premium en oscuro. Lo de globals es letra muerta y una fuente de desfasajes. | Dejar una sola definición, la que gana hoy en cada modo, y borrar el resto. Validar con capturas de los 4 perfiles. |
| 2 | `panel.css:20` (14 px), `diseno.css:46` (`--d-r-l` 16 px), `panel-premium.css:47` (18 px), `premium.css:66` (20 px), `vivo.css:109` (24 px, celdas vivas), `jarvis.css:198` (1rem) | La guía §3 pide 12 px de radio en tarjetas. `retoque.css` no lo corrige. | Fijar `--e-radio-tarjeta: 12px` y que `--d-r-l` y `--pm-r-tarjeta` apunten a ese token. Revisar con capturas. |
| 3 | `controles.css:17-18` | Inputs, selects y textareas miden 40 px. Ninguna regla `pointer: coarse` los sube a 44 (las existentes cubren botones y chips). | `@media (pointer: coarse){ :is(input,select,textarea){ min-height:44px } }`. |
| 4 | `ayuda.css:104-105` | `.paleta-cerrar` queda en 36 px justo dentro del bloque táctil. | Cambiar a `min-height: 44px`. |
| 5 | Shimmer de esqueleto: `globals.css:239-247` (2,5 s), `panel.css:786`, `motion.css:163-177` (1,6 s), `diseno.css:376`, `vivo.css:356` (1,35 s) | El mismo efecto está definido 5 veces con tiempos distintos. | Dejar solo el de `motion.css` y borrar los otros 4. |
| 6 | Duraciones de más de 300 ms que sí rigen: `citas.css:3`, `:11` y `:15` (420, 420 y 320 ms); `laboratorio.css:90` (400 ms); `accesos-centrales.css:35` (500 ms más escalón de 60 ms); `jarvis.css:231` (900 ms) y `:366` (700 ms); `jarvis-vivo.css:117`, `:205`, `:245-246`, `:259`, `:266`, `:324`, `:330`, `:391` (420 a 1100 ms); `vidrio.css:77-78` (900 ms más 420 ms con demora de 620 ms) | Rompen el tope de 300 ms del dueño. | Pasarlas a `--mv-*` (`--mv-escena` para barras, anillos y trazos). |
| 7 | `vidrio.css:125` | El menú plegable anima `width` durante 380 ms. Es una propiedad de layout y pasa el tope. | Animar con `transform` o bajar a 300 ms o menos. |
| 8 | `premium.css:252` | Relieve de tarjeta de 350 ms con curva con sobrepaso (`1.25`). Es un rebote, y el dueño dijo "sin rebotes". | Usar `--mv-llega` y 240 ms. |
| 9 | `motion.css:158` y `diseno.css:300` (`d-luz--late`, usado en `ui/diseno.tsx:128`) | Loops decorativos infinitos: brillo del botón de PIN cada 3,2 s y latido de la luz. DUENO dice "sin loops decorativos". | Quitarlos o dejarlos solo mientras hay una acción pendiente. |
| 10 | `panel.css:264-337` (unos 15 hex de la pantalla de PIN), `controles.css:49` (`#dc2626`), `:69` (`#fff`) | Colores sueltos, y `retoque.css` ya define `--e-error` y `--e-superficie`. Es el tope del test de guardas. | Pasarlos a `var(--e-*)`. Prioridad baja: la pantalla es aislada y coherente. |
| 11 | `renovacion.css:162-164` | En modo claro el foco es de 3 px, con `#fff` fijo, y la guía pide 2 px con `--e-aro-fuerte`. En oscuro lo pisa `tema-premium.css`. | Pasarlo a 2 px con el token. |
| 12 | `tema-premium.css:116` | `background-attachment: fixed` sobre el fondo de todo `[data-tema]` oscuro. Fuerza repintado en el scroll, sobre todo en celular. | Pasar a `scroll`, o poner el degradado en un `::before` fijo. |
| 13 | CSS sin uso para archivar según la regla "nada se borra": `vivo.css:195-197` y `:223-250` (vidrio y mesh, sin uso vivo), `premium.css:571`, `components/cerebro/archivo/centro.css` | Peso muerto en la cascada. | Mover a `archivo-estilos` como `.sin-uso.css.txt`. |

## Lo que Nemotron no vio

`retoque.css:628` tiene un loop decorativo de 96 s (`deriva-estelar`) sobre `.marco-panel` en modo oscuro. Está en `no-preference` y es muy lento, pero igual cae bajo "sin loops decorativos". Queda para decidir.

## Veredicto

Sirve como pista, pero no hay que ejecutar su lista de 15 arreglos tal cual. Los puntos 1, 2, 3, 4, 5 y 6 de la tabla son los que valen. Los arreglos de pasteles, mono, reduce motion y `centro.css` son falsos o ya están resueltos.