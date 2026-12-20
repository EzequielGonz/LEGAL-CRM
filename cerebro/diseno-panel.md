---
description: Guía única de diseño del panel (12/12). Manda sobre las 21 hojas de estilo viejas. Todo agente que toque la interfaz la sigue; las pruebas de `tests/unitarias/diseno-guardas.test.ts` la vigilan.
actualizado: 2026-12-19
---

# Guía única de diseño del panel

Pedido del dueño (12/12): «en todo el panel está mal hecho… los tamaños, colores, accesos directos, funciones, accesibilidad». Diagnóstico: 21 hojas de estilo encimadas (cada arreglo sumó una capa), 84 tamaños de letra puestos a mano, 518 colores sueltos en los componentes, 16 familias de letra declaradas y 319 `!important`. Esta guía es la base única; lo que no está acá no se inventa.

Gusto del dueño (DUENO.md): oscuro con dorado del 22/11, sobrio, premium «como un editor profesional». No: pasteles, fondo mesh, tipografías mezcladas, textos encimados, look «hecho por IA», numeritos decorativos.

## 1. Tipografía: una sola familia

- **Inter Tight** para todo (ya cargada en `layout.tsx`). Playfair y las serif quedan solo para el logotipo de cada marca, nunca en títulos ni textos del panel.
- Números siempre con `font-variant-numeric: tabular-nums`.
- Escala fija (base 16 px, razón 1,2), como variables `--t-*` en `src/app/motion.css` (`--t-cifra` en `retoque.css`, dentro del panel). Nada fuera de esta tabla:

| Token | Tamaño | Alto de línea | Uso |
|---|---|---|---|
| `--t-xs` | 12 px | 16 px | Notas al pie, marcas de hora. Nunca para leer párrafos |
| `--t-sm` | 14 px | 20 px | Texto de listas, tarjetas, etiquetas de campos |
| `--t-base` | 16 px | 24 px | Texto general, chats, formularios |
| `--t-lg` | 18 px | 26 px | Título de tarjeta o de bloque |
| `--t-xl` | 22 px | 28 px | Título de sección |
| `--t-2xl` | 28 px | 34 px | Título de pantalla (uno por pantalla) |
| `--t-cifra` | 32 px | 36 px | Cifra principal de un indicador |

Pesos: 400 texto, 500 etiquetas y botones, 600 títulos. Nada de 300 ni 800.

## 2. Color: tokens con significado

Los tokens `--e-*` ya existen todos, en claro y en oscuro, en `src/app/retoque.css` (bloque `html[data-modo] :is(.marco-panel, .sala-perfil, .cl-pagina)` y su versión `oscuro`); `tests/unitarias/diseno-panel.test.ts` mide su contraste. Además: `--e-control` (bordes de controles, ≥ 3:1), `--e-tinta-oro` (texto sobre oro) y `--e-curva`. Fuera del panel (pantalla de PIN) cada escena define sus propios `--e-*` con los mismos nombres. Los componentes usan solo estos nombres, nunca un `#hex` suelto:

| Token | Para qué |
|---|---|
| `--e-fondo` | Fondo de la página |
| `--e-superficie` | Tarjetas y paneles |
| `--e-superficie-2` | Tarjeta dentro de tarjeta, filas al pasar el mouse |
| `--e-borde` | Bordes y separadores (1 px) |
| `--e-texto` | Texto principal (contraste ≥ 7:1 sobre fondo) |
| `--e-texto-2` | Texto secundario (≥ 4,5:1) |
| `--e-oro` / `--e-oro-texto` | Acento: acción principal, selección, foco. Uno por zona, no decorar con oro |
| `--e-ok` / `--e-aviso` / `--e-error` / `--e-info` | Estados. Siempre con ícono o palabra, nunca solo color |
| Color de marca de cada perfil | Solo en el chip o la marca del perfil, nunca de fondo de pantalla |

Contraste mínimo AA: 4,5:1 texto, 3:1 bordes de controles y foco.

## 3. Espacios, anchos y grilla

- Escala de 4 px: 4, 8, 12, 16, 24, 32, 48, 64. Nada intermedio.
- Ancho del contenido: máximo 1280 px centrado. Una pantalla no deja media pantalla vacía: si hay poco contenido, la grilla se reparte (por ejemplo, los pisos de la Oficina a 2 columnas con la bitácora al lado, no debajo).
- Grilla de 12 columnas en escritorio, 4 en celular. Separación entre tarjetas: 16 px; dentro de la tarjeta: 16 px (24 en tarjetas grandes).
- Tarjetas: radio 12 px, borde 1 px `--e-borde`, sombra solo `--e-sombra` (una). Una tarjeta tiene título (`--t-lg`), contenido y, si hace falta, una sola acción principal.
- Carteles y avisos: un solo formato en todo el panel (ícono + una línea + acción), alto mínimo 44 px, ancho del contenedor; nunca flotando sueltos.

## 4. Controles

- Altura mínima tocable 44 px (36 px solo en tablas densas de escritorio).
- Botón principal (oro, uno por zona), secundario (borde), terciario (texto). Íconos con nombre accesible.
- Foco visible siempre: anillo de 2 px `--e-aro-fuerte` con separación de 2 px. Prohibido `outline: none` sin reemplazo. (Revisión 19/12: hoy el anillo que se ve es `--m-foco` de `motion.css`, oro 600 del perfil en claro sobre halo blanco y oro 400 en oscuro, de 2 px y con más de 3:1; pasar todo el panel a `--e-aro-fuerte` cambia el color del anillo en Coberturas, Autos y Marketing y queda para decidir.)
- Estados obligatorios de cada componente: normal, hover, foco, presionado, deshabilitado, cargando, vacío y error.

## 5. Atajos de teclado (los mismos en todas las pantallas)

| Atajo | Qué hace |
|---|---|
| Ctrl+K (⌘K) | Buscar y saltar a cualquier lado |
| Ctrl+J (⌘J) | Jarvis |
| Ctrl+Mayús+O (⌘⇧O) | Nuevo (chat, campaña, cita o tarea, según la pantalla) |
| G y después H, C, P, O | Ir a Hoy, Chats, Contactos (prospectos) u Oficina |
| ? | Ver todos los atajos |
| Esc | Cerrar el diálogo o panel abierto |

Cada atajo se muestra en el botón o en el tooltip (`Ctrl K`). Ningún atajo pisa la escritura en un campo.

- **No Ctrl+N (19/12):** Chrome se lo guarda para abrir una ventana nueva y la página no lo puede tomar. «Nuevo» es Ctrl+Mayús+O, el mismo «chat nuevo» del chat de Claude.
- **Dónde está:** la tabla y la lógica, en `src/lib/atajos.ts` (con pruebas); el que escucha el teclado, en `src/components/ayuda/atajos-globales.tsx`, montado en `AyudaGlobal`. H, C y P van al perfil que está en pantalla (rubros separados, como Ctrl+K); sin perfil, solo O. En la Oficina las letras sueltas no son atajos (se usan para moverse por la escena 3D).
- **«Nuevo» de cada pantalla:** el botón o formulario lleva `data-atajo-nuevo` (`="campo"` lleva el foco al primer campo) y `aria-keyshortcuts`. Hoy: Campañas («Preparar una campaña»), Citas («Nueva cita») y Bandeja («Nueva tarea»); el chat de Claude atiende el suyo.

## 6. Accesibilidad (se prueba, no se supone)

- Todo se usa con teclado, en orden lógico; los diálogos atrapan el foco y lo devuelven al cerrar.
- Textos e íconos con nombre accesible; los avisos importantes con `role="status"` o `alert`.
- «Reducir movimiento» respetado (ver `DESIGN.md` para el movimiento).
- Zoom al 200 % sin cortar contenido; nada de texto dentro de imágenes.

## 7. Celular

- Barra de abajo con 4 accesos y «Más»: Hoy, Chats, Contactos y Campañas (19/12). Resultados pasa a «Más» en el celular (es para revisar el período, no de trabajo diario, y Hoy ya resume el día); Salud va arriba, con su contador. Lo arma `barraCelular` en `src/lib/menu.ts`. Nada flotante que tape cifras (los botones de ayuda van dentro de «Más»).
- Una columna; tablas pasan a tarjetas; respetar las zonas seguras del teléfono.

## 8. Cómo se aplica y se vigila (el arnés de diseño)

1. Los tokens `--e-*` viven en `src/app/retoque.css`, la última hoja de la cascada (el 12/12 `estilo-2211.css` se unió ahí y ya no existe). Las demás hojas se vacían de a una: lo útil pasa a la base y lo que sobra **se archiva, no se borra**, en `src/app/archivo-estilos/<hoja>.sin-uso.css.txt` con fecha y motivo (como el 12/12 y el 19/12).
2. `tests/unitarias/diseno-guardas.test.ts` cuenta tamaños a mano, colores sueltos, `outline: none`, familias de letra e `!important`. **No pueden subir**; cada vez que bajan, se baja el tope.
3. Esta guía entra en el contexto del Cerebro de todos los agentes que tocan la interfaz (Claude Code, agente del panel, Oficina).
4. Cada pantalla se revisa con capturas de escritorio y celular antes de publicar.
