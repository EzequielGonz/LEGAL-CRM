---
description: Guía única de diseño del panel (12/12, puesta al día 20/12 para la ola 1, orden 34). Manda sobre las hojas de estilo viejas. La siguen los 10 agentes de la mejora visual pantalla por pantalla y todo agente que toque la interfaz; `tests/unitarias/diseno-guardas.test.ts` y `diseno-panel.test.ts` la vigilan.
actualizado: 2026-12-20
---

# Guía única de diseño del panel

**Orden 34 (20/12), textual:** «HABLANDO DE LA MEJORA VISUAL COMPLETA, NO DE REHACERLO TAMPOCO, Y LAS CAPAS QUE HABLAMOS». Se **mejora lo que hay**: mismas pantallas, mismos bloques, mismos recorridos y mismas funciones. Base: el estilo del 22/11 reversionado («ok ahora sí me gusta mucho más todo»): oscuro, dorado, anillos con relieve, sombras suaves, borde fino. Más vida, prolijidad, accesibilidad y claridad.

**Reglas de la ola 1 para cada agente de pantalla**
- Hay **una sola hoja global**: `src/app/panel-base.css` (20/12, orden 34 «una sola capa»; las 12 hojas que se apilaban quedaron fundidas ahí, en el mismo orden, y archivadas en `docs/archivo-css/`). No se suma otra hoja global ni se toca `layout.tsx`. Tus estilos van en clases Tailwind del componente o en el CSS propio de la pantalla, siempre con los tokens de abajo; un arreglo de la base va a su sección de `panel-base.css`.
- Nada de fondos fijos nuevos, pseudo-elementos a pantalla completa, `backdrop-filter` apilado ni `<FondoVivo>` nuevo: el fondo del panel ya existe (una capa quieta en la sección 12 de `panel-base.css`: bruma de día, estrellas quietas de noche).
- Orden 32: no se tocan entrenamiento, prompts, versiones ni configuración de bots; tampoco lógica de envíos, campañas en curso, redes, base ni migraciones. Textos en rioplatense con voseo. Sin claves ni datos de prospectos.

## 1. Tokens (variables reales; nunca un `#hex` suelto)

Viven en `src/app/panel-base.css`, sección 12 (antes `retoque.css`: bloque `html[data-modo] :is(.marco-panel, .sala-perfil, .cl-pagina)` y su versión `oscuro`); los 4 que faltaban, al final de la sección 01 (antes `globals.css`, 20/12). Funcionan dentro del panel (`.marco-panel`), la sala del perfil y el chat de Claude. En Tailwind: `bg-[var(--e-superficie)]`, `text-[var(--e-texto-2)]`, `border-[var(--e-borde)]`.

| Para qué | Token | Claro · oscuro |
|---|---|---|
| Fondo de la página | `--e-fondo` | #e4edf3 · #0d1016 |
| Superficie 1: tarjetas y paneles | `--e-superficie` | #fff · #171b22 |
| Superficie 2: tarjeta dentro de tarjeta, fila al pasar, campo | `--e-superficie-2` | #f1f4f6 · #222832 |
| Superficie 3: elemento elevado o seleccionado dentro de la 2 | `--e-superficie-3` (nuevo) | mezcla de la 2 con el borde |
| Borde fino (1 px) y separadores | `--e-borde` | #ccd4da · #353c47 |
| Borde de controles (≥ 3:1) | `--e-control` | #68737d · #929eac |
| Dorado: relleno del botón primario, selección | `--e-oro` | uno por zona, nunca para decorar |
| Texto dorado (enlaces, activo) | `--e-oro-texto` | ≥ 4,5:1 |
| Texto sobre dorado | `--e-tinta-oro` | ≥ 7:1 sobre `--e-oro` |
| Fondo dorado suave (fila activa, pestaña elegida) | `--e-oro-suave` | |
| Anillo dorado fino (tarjeta destacada, medallón) | `--e-aro` | |
| Texto 1 (≥ 7:1) · Texto 2 (≥ 4,5:1) · Texto 3: pistas, marcas de hora (≥ 4,5:1) | `--e-texto` · `--e-texto-2` · `--e-texto-3` (nuevo) | |
| Estados: bien · aviso · error · información | `--e-ok` · `--e-aviso` · `--e-error` · `--e-info` | siempre con ícono o palabra |
| Foco (anillo de 2 px, separación 2 px) | `--e-foco` (nuevo, = `--e-aro-fuerte`) | ≥ 3:1 |
| Sombra nivel 1 (reposo) · nivel 2 (al pasar, menús, diálogos) | `--e-sombra` · `--e-sombra-alta` (nuevo) | En Tailwind: `[box-shadow:var(--e-sombra)]` (**no** `shadow-[var(…)]`: Tailwind lo toma como color) |
| Curva de la casa | `--e-curva` | |

El color de cada rubro va solo en su chip, su logo o su insignia, nunca de fondo de pantalla. Las paletas `slate-*` y `gold-*` de Tailwind siguen andando, pero en lo que toques pasá a `--e-*`.

## 2. Tipografía: una sola familia, cinco tamaños

**Inter Tight** para todo (`font-sans`, cargada en `layout.tsx`). Playfair (`font-serif`) solo en el logotipo de cada marca: ni títulos, ni carteles, ni palabras en itálica serif. Cifras con `tabular-nums`.

| Uso | Tamaño / línea | Tailwind o token | Peso |
|---|---|---|---|
| Notas, marcas de hora, rótulos | 12 / 16 | `text-xs` · `--t-xs` | 500 |
| Listas, tarjetas, botones, etiquetas de campo | 14 / 20 | `text-sm` · `--t-sm` | 400 · 500 |
| Texto general, chats, formularios | 16 / 24 | `text-base` · `--t-base` | 400 |
| Título de tarjeta o de sección | 18 / 26 | `text-lg` · `--t-lg` | 600 |
| Título de pantalla (uno solo, el `<h1>`) | 28 / 34 | `<h1>` dentro de `main#contenido` o `CabezaPantalla` (el estilo ya está) | 600 |

- Cifras grandes: 32 px con `<Cifra tamano="l">` o `.cifra-premium` (`--t-cifra`). Solo números.
- Pesos 400, 500 y 600; nada de 300, 700 ni 800. Prohibido `text-[13px]` y parecidos (guarda). `--t-xl` y `--t-3xl` no se usan en nada nuevo.
- Textos que no se encimen: `min-w-0` y `truncate` o `break-words` en filas; nada de alto fijo con texto adentro; probar con el nombre más largo y al 200 % de zoom.

## 3. Espacios, radios y superficies

- **Escala de 4:** 4, 8, 12, 16, 24, 32, 48, 64 (Tailwind 1, 2, 3, 4, 6, 8, 12, 16). Nada de 5, 7, 10 ni medidas a mano.
- Separación entre tarjetas 16 (`gap-4`); relleno de tarjeta 16, o 24 en tarjetas grandes (`p-4`, `p-6`); contenido de hasta 1280 px centrado.
- **Radios:** tarjetas 12 px (`rounded-xl`, `--e-radio-tarjeta`); controles 8 px (`rounded-lg`); píldoras y chips 999 px (`rounded-full`). Nada de 14, 16, 22 ni 24.
- **Tarjeta:** `bg-[var(--e-superficie)]`, borde 1 px `--e-borde`, `--e-sombra`, título `text-lg` 600, contenido y como mucho una acción principal. El relieve del 22/11 (anillo `--e-aro`, `pm-tarjeta--relieve`, `Medallon`) se usa en la tarjeta que importa, no en todas.
- **Avisos:** un solo formato (ícono + una línea + acción), alto mínimo 44 px, ancho del contenedor; `.d-aviso` o el cartel de la pantalla. Nunca flotando.

## 4. Botones: jerarquía clara (uno primario por zona)

Usá `<Boton>` de `@/components/premium` (o `clasesBoton(variante, tamano)` cuando necesitás el elemento nativo). El contrato visual está en la sección 12 de `panel-base.css` (antes `retoque.css`, § «Una familia de acciones»).

| Nivel | Cómo | Se ve | Para |
|---|---|---|---|
| Primario | `variante="primario"` (`.pm-boton--primario`; viejo: `.btn-gold`) | Relleno `--e-oro`, letra `--e-tinta-oro` | La acción principal de la zona. Uno solo |
| Secundario | sin variante (`.pm-boton`; viejo: `.btn-suave`) | Superficie, borde `--e-control` | Acciones comunes |
| Fantasma | `variante="fantasma"` | Sin borde ni fondo | Terciarias, barras de herramientas, «Ver más» |
| Peligro | `variante="peligro"` | Borde y texto `--e-error` | Archivar, detener. Siempre con `pedirConfirmacion` |
| Ícono | `variante="icono" etiqueta="…"` | 44 × 44, sin borde | Siempre con nombre accesible |

- Alto 44 px (36 solo en tablas densas de computadora, `tamano="sm"`). Mientras trabaja: `cargando` (pone `aria-busy` y el giro). Deshabilitado: dice por qué (`title` o texto al lado).
- Prohibido que todos los botones se vean iguales o que haya dos dorados en la misma zona.

## 5. Movimiento: 100 · 150 · 200 · 300 ms

- Solo `transform` y `opacity`. Entrar con *ease-out*, salir con *ease-in*. Sin rebotes, sin loops decorativos (ni `animate-float`, `animate-glow` o `animate-fade-in-up` de Tailwind, que dura 500 ms).
- 100 ms presión y foco · 150 ms al pasar y salidas · 200 ms filas, pestañas, menús · 300 ms tope: diálogos, cajones, barras, anillos y cifras que se llenan. Tailwind: `transition-transform duration-150 ease-out`. En CSS: `--mv-instantaneo`, `--mv-rapido`, `--mv-base`, `--mv-escena` y curvas `--mv-llega` (entra) y `--mv-se-va` (sale), en la sección 10 de `panel-base.css` (antes `motion.css`).
- **Reducir movimiento, siempre:** `motion-reduce:transition-none motion-reduce:transform-none` en Tailwind o `@media (prefers-reduced-motion: reduce)` en CSS; queda a lo sumo un fundido.
- **WOW solo si ayuda a trabajar:** la entrada al perfil, cifras que cuentan una vez al aparecer (`<Cifra>` con `duracionMs={300}`), una tarjeta que se eleva 2 px al pasar porque abre algo. Nada que lata o se mueva solo mientras se lee.

## 6. Estados que toda pantalla tiene

| Estado | Cómo | Regla |
|---|---|---|
| Cargando | `loading.tsx` con `EsqueletoPagina`, o `Esqueleto` y `Cargando` de `@/components/ui/diseno` | Con la forma real del contenido: la pantalla no salta al llegar |
| Vacío | `<Vacio titulo texto accion>` | Qué pasa, por qué y una acción para salir. «Sin dato» (—) no es cero |
| Error | Aviso con `role="alert"`: qué falló en una línea + «Reintentar» o la solución | Sin códigos técnicos sueltos ni rojo a pantalla completa |
| Con datos | La pantalla normal | Primero lo que pide acción |

Cada componente, además: normal, al pasar, foco, presionado, deshabilitado y cargando.

## 7. Tarjetas que son accesos directos

- Si una tarjeta parece clickeable, **lleva a su destino**: toda la tarjeta es un enlace (`<Tarjeta href etiquetaEnlace="Ver los 12 captados de hoy">` de `@/components/ui/diseno`, o `<Link>`), y la cifra abre la lista del mismo conjunto que cuenta.
- Si no abre nada, no se eleva, no cambia el cursor y no tiene flecha.
- Nada de botones dentro de una tarjeta-enlace; si hace falta una segunda acción, la tarjeta no es enlace y tiene sus botones.

## 8. Accesibilidad por sobre todo

Contraste AA (4,5:1 texto, 3:1 bordes de control y foco) · foco visible siempre (`focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]`; prohibido `outline-none` sin reemplazo) · 44 px en todo lo tocable · nombre accesible en íconos y campos (`<label>`, `aria-label`) · todo con teclado en orden lógico, diálogos que atrapan y devuelven el foco, Esc cierra · avisos con `role="status"` o `alert` · zoom al 200 % sin cortar · estados nunca solo por color.

**Atajos (los mismos en todo el panel, `src/lib/atajos.ts`):** Ctrl+K buscar · Ctrl+J Jarvis · Ctrl+Mayús+O nuevo (`data-atajo-nuevo` y `aria-keyshortcuts` en el botón) · G y H, C, P, O para ir a Hoy, Chats, Contactos, Oficina · ? ayuda · Esc cerrar. Ninguno pisa la escritura en un campo; nada de Ctrl+N.

**Celular:** barra de abajo con Hoy, Chats, Contactos, Campañas y «Más» (`barraCelular` en `src/lib/menu.ts`); una columna; tablas a tarjetas; nada flotante que tape cifras; zonas seguras.

## 9. Gusto del dueño (DUENO.md)

| Aprobado | Rechazado |
|---|---|
| Panel clásico con detalle fino del 22/11: «ahora sí me gusta mucho más todo» | Pasteles: «re contra infantiles y de colegio» |
| Oscuro, tonos profundos, dorado sobrio | Colores «como un juego» |
| Anillos con relieve y sombras suaves, borde fino | Fondo mesh («ese fondo raro no») y fondos quietos encimados |
| Premium, «como un editor profesional» | Genérico, «muy hecho por IA», numeritos decorativos |
| Oficina 3D y la animación del Cerebro (que además funcionen) | Tipografías mezcladas y textos encimados |
| Efectos WOW que ayudan a trabajar: entrada al perfil, cifras que se animan | Todos los botones iguales; caras reales |

## 10. Checklist de cierre por pantalla (las 10 líneas)

1. Misma pantalla, mismos bloques y mismas funciones: se mejoró, no se rehízo; nada de lógica de datos, bots ni envíos tocado.
2. Solo tokens `--e-*`: cero `#hex` nuevos, cero `text-[Npx]`, ninguna hoja global ni `layout.tsx` editados.
3. Un `<h1>` y los cinco tamaños; Inter Tight sola; pesos 400, 500 y 600; ningún texto encimado con el nombre más largo ni al 200 %.
4. Un solo botón primario por zona; secundario, fantasma y peligro bien usados; todo lo tocable de 44 px.
5. Tarjetas de radio 12, borde fino, sombra de nivel 1; las que parecen clickeables abren su destino.
6. Movimiento de 100 a 300 ms, solo `transform` y `opacity`, y quieto con «reducir movimiento».
7. Cargando, vacío y error resueltos con `EsqueletoPagina`, `Vacio` y un aviso con solución.
8. Teclado de punta a punta, foco visible con `--e-foco`, nombres accesibles y contraste AA en claro y oscuro.
9. Probada en 375 px y en computadora, en claro y en oscuro, y en los cuatro perfiles.
10. `npm run typecheck`, `npm run lint` y las pruebas unitarias en verde (`diseno-guardas` no sube); recorrido de la tarea principal hecho con `intuitive-software-design:user-task-walkthrough`.

## 11. Cómo se vigila (arnés de diseño)

- `tests/unitarias/diseno-guardas.test.ts` cuenta tamaños a mano, colores sueltos, `outline: none`, familias de letra e `!important`: no pueden subir; cuando bajan, se baja el tope en la misma entrega.
- `tests/unitarias/diseno-panel.test.ts` mide el contraste de los `--e-*` en los dos modos.
- Las hojas que se vacían no se borran: se archivan en `src/app/archivo-estilos/<hoja>.sin-uso.css.txt` con fecha y motivo.
- **Una sola capa (1.10 a 1.13, aplicada el 20/12):** `--mv-instantaneo` 100 ms y `--mv-rapido` 150 ms; `--e-radio-control` 8 px; `<Cifra>` cuenta en 300 ms por defecto; los carteles (`vivo/cartel.tsx`) van en Inter Tight sin itálica serif; `animate-float`, `animate-glow`, `animate-shimmer` y `animate-fade-in-up` salieron de `tailwind.config.ts`; de noche las estrellas quedan quietas, sin deriva. `diseno-guardas` también vigila que `layout.tsx` cargue una sola hoja. Cómo comprobar que la fusión no perdió nada: `node docs/archivo-css/verificar-selectores.mjs`.
- **Pasada 1.0l (20/12, tipografía y textos encimados):** todo `truncate` o `line-clamp` lleva `title` con el texto entero (50 arreglados); las hojas de pantalla (Cerebro, Oficina, Jarvis, Resumen, Ayuda, Captados, Citas y otras) quedaron en la escala 12 · 14 · 16 · 18 y sin letra menor a 12 px (221 tamaños y 19 pesos 700/800 llevados a la escala); el Cerebro ya no apunta `--cz-serif` a Playfair; cifras comparadas con `tabular-nums` en métricas, contadores de WhatsApp y la cuenta de Jarvis. `diseno-guardas` vigila los cinco topes (`TOPES_TIPOGRAFIA`).
- **Revisión de la pasada 1.0l (20/12):** el redondeo al paso más cercano había achicado a 12 px textos que la §2 pide en 14: los botones de Ajustes del Cerebro 3D (`.cz-ed-ajustes button`), la casilla, el campo y el botón «cerrar» de la confirmación de Jarvis (`.jv-check`, `.jv-campo`, `.jv-cerrar-parte`) y los mensajes del canal de la Oficina (`.of3-canal li p`); volvieron a 14. La bajada del asistente lleva `title` también con el aspecto Jarvis, donde `.jv-sub` la corta con puntos suspensivos.
