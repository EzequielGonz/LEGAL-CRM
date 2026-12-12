# DESIGN.md · Movimiento premium en todo el panel y el edificio de la Oficina

> **Estado (12/12/2026): implementado en CSS y un componente chico; probado con typecheck, lint y pruebas unitarias; sin publicar.** Rama `claude-panel/movimiento-aplicado-1212`. El dueño delegó la aprobación en Claude (no hace falta su «este sí»). Lo que quedó sin hacer está en el §11.
> **Ajuste del 12/12 (pedido del dueño):** duraciones cortas, **entre 120 y 240 ms** para todo lo que se ve del marco, las tarjetas, las filas, los menús, los diálogos y los avisos; una sola familia de movimiento (`--mv-*`); siempre con `prefers-reduced-motion`. La única excepción son los 480 ms de las barras y anillos que se llenan con un dato (§4.1).
> **Nivel de diseño:** L0 por procedimiento (no había DESIGN.md), pero el código ya tiene un lenguaje propio (22/11 → 11/12), así que se trata como **L1**: este archivo pasa a ser la fuente.
> **Profundidad: Evolución.** Se conserva el lenguaje del 22/11 y se le suma una gramática de movimiento. No es un rediseño («dejarlo tal cual está pero mejorarlo»).
> Mandan sobre cualquier skill: `ORDENES.md` y `cerebro/DUENO.md`.

---

## 1. Tema

**Sereno · preciso · relojería de oro**

Como un reloj caro: caja oscura, piezas doradas, siempre hay algo en marcha y cada movimiento tiene un motivo y su tiempo justo. La densidad se toma de «un editor profesional».

| Pasa el filtro | Lo rechaza el tema |
|---|---|
| Anillos que se dibujan como un dial | Rebotes grandes, efecto «gelatina» |
| Cifras que suben hasta el valor real | Cifras de adorno o inventadas |
| Entradas cortas que no frenan la lectura | Entradas largas que tapan el contenido |
| Un punto «en vivo» que respira cuando algo está en vivo | Manchas, nubes y círculos flotando |
| Un edificio que tipea solo cuando hay trabajo real | Figuras que tipean sin tarea |

**Diales**
- Creatividad: **equilibrada**.
- Densidad: **compacta** en listas y tablas, **equilibrada** en los tableros.
- Variación: **uniforme**, una sola gramática en todo el panel.
- Movimiento: **cinético contenido**, más que hoy pero dentro del presupuesto del §5.

---

## 2. Conservar · evolucionar · retirar

### Conservar

| Rasgo | Motivo |
|---|---|
| Fondo oscuro `#15171C`, dorado `--c-gold-*`, texto en oro 400 (más de 9:1) | Aprobado el 22/11 y el 11/12 |
| Anillos con relieve y medallón que se dibuja (`md-arco`, 900 ms) | Es el «dial» del tema y lo aprobó |
| Sombras en capas suaves (`--sh-1..4`, `--e-sombra`) | Aprobadas |
| Vidrio solo en la barra lateral, la hoja «Más», Jarvis y los modales | Aprobado con ese límite; el desenfoque cuesta |
| Bento (grilla de tarjetas) | Aprobado |
| Anillo 3D del Cerebro y esfera de puntos dorada | «Me encantan» |
| Maqueta 3D de la Oficina (losas oscuras, canto de bronce, vidrio) | «Me encantan»; crece en el §7 |
| Foco dorado de 2 px | Accesible y de marca |
| Píldora del menú que se desliza (`.menu-pildora`) | Ya funciona como indicador; se ajusta |
| Inter Tight y una sola palabra en Playfair itálica en los títulos de portada | Acento editorial; el límite está en «Evolucionar» |
| `@view-transition { navigation: auto; }` para las recargas completas | Funciona y no cuesta |

### Evolucionar

| Rasgo hoy | Pasa a | Motivo |
|---|---|---|
| Entradas solo en la primera carga, de 170 ms y sin cascada (`primera-carga.ts`) | Entradas en **cada** navegación: 240 ms para la página y 240 ms para cada tarjeta al entrar en pantalla (200 ms las filas), cascada corta con tope | Queja del 11/12: «sacaste animaciones, lo dejaste horrible» |
| Tokens de movimiento repartidos en cinco prefijos (`--d-`, `--m-`, `--pm-`, `--vv-`, `--e-`) | Un solo juego `--mv-*`; los viejos quedan como alias | Falla de oficio: cinco sistemas para lo mismo |
| Título palabra por palabra con `filter: blur(6px)` (`vv-palabra`, `of3-palabra`) | Solo `opacity` y `translate`, solo en títulos de portada, una vez por sesión | El desenfoque obliga a repintar (regla del §5) |
| Resorte `cubic-bezier(0.34, 1.56, 0.64, 1)` en tarjetas grandes (`vv-crece`) | Resorte contenido `(0.34, 1.2, 0.64, 1)`, solo en piezas chicas (aviso, insignia) | Un rebote grande se ve «de juego»; él pide sobrio |
| Esqueletos que mueven `background-position` | Brillo hecho con `translate` de un pseudo-elemento | Lo compone la GPU, no repinta |
| `EsferaCerebro` con `requestAnimationFrame` corriendo siempre | Pausa fuera de pantalla y con la pestaña oculta | «El panel sigue andando lentísimo» |
| Inclinación 3D de las tarjetas de Perfiles (`--rx/--ry`) | Solo con puntero fino, hasta 4°, nunca con «reducir movimiento» | Se conserva lo que gusta, con tope |
| Brillo del botón de ingreso cada 3,2 s (`.pin-boton`) | Una sola pasada cuando el botón se habilita | Bucle que no informa nada |
| Nombres de agentes «si entran» en la Oficina | Solo al pasar el puntero o al elegir (capa HTML) | Pedido de hoy; evita textos encimados |
| Playfair itálica en palabras sueltas | Una palabra como máximo por pantalla de portada (Perfiles, Jarvis, Ingreso, Oficina); nunca en tarjetas, tablas ni botones | Rechazo «tipografías mezcladas» |
| En el celular, los flotantes («Buscar», «Ver recorrido» y el orbe) quedan encima del contenido | Reservar abajo del contenido el alto de la barra flotante | Las capturas muestran filas tapadas en Laboratorio y Jarvis |

### Retirar

| Rasgo | Dónde | Motivo |
|---|---|---|
| Restos de pastel: íconos de `.mas-grilla`, avatares pastel del chat, subrayado del h1 que termina en `--vv-rosa`, píldora amarilla `cc-dia`, y del Cerebro el rosa `#ff4f9a`, el lavanda `#d9d4ff` y `--lima` | `vivo.css`, `chats-campanas.css`, `cerebro/centro.css`, `cerebro/cerebro.css` | Rechazo: «infantiles y de colegio» |
| Malla y nubes: `vv-nube-*`, `.cz-malla__nubes`, `jv-nube-*` | `vivo.css`, `cerebro/centro.css`, Jarvis | Rechazo: «ese fondo raro no» |
| Círculos que flotan detrás del vidrio: `vv-flota-*`, `jv-flota-*`, `czFlota` | `vivo.css`, `jarvis-vivo.css`, `cerebro/centro.css` | Se mueven sin función y con desenfoque caro, en bucle |
| 70 partículas, cada una con su propia animación CSS (`czTitila`) | `cerebro/centro.css` | Hoy se midieron entre 77 y 83 animaciones vivas en el Cerebro |
| Manchas de fondo `mancha-a/b` (código muerto) | `vidrio.css` | Ya no se usan; eran pintura con desenfoque |
| Neumorfismo claro `.vv-neu-placa` y cielo violeta `.vv-paralaje` | `vivo.css` | Marca de época 2020 y violeta «hecho por IA» |
| Aviso «↓ BAJÁ PARA ENTRAR» | `HeroCerebro` | Señal de plantilla, no informa nada |

---

## 3. Animaciones que se sacaron desde el 08/12 (git) y cuáles vuelven

| Commit | Qué se sacó | ¿Vuelve? | Cómo |
|---|---|---|---|
| `487a7f8b` (11/12, revisión Emil n.º 10) | Entrada de página de 380 ms en cada navegación | **Sí** | R1: 240 ms en cada navegación, sin trabar clics |
| `487a7f8b` | Listas de 420 ms en cascada de 50 ms (hasta 300 ms) | **Sí** | R2 en filas: 200 ms, paso de 20 ms, tope de 7 filas |
| `487a7f8b` | Menú lateral `vv-menu` de 560 ms en cascada de 50 ms | **Sí, una vez por sesión** | El menú no cambia entre pantallas: 240 ms, paso de 25 ms |
| `487a7f8b` | `.vv-entrada`, `.escena-capa` y `.cc` de 640 ms en cascada de 70 ms (22 px) | **Sí** | R2 en tarjetas: 240 ms, 8 px, paso de 40 ms, al entrar en pantalla |
| `487a7f8b` | View Transitions de 220 y 420 ms | **Sí** | R11: sale en 150 ms, entra en 240 ms |
| `487a7f8b` | `.cc-ficha` de 560 ms en cascada de 60 ms | **Sí** | R2 en tarjetas |
| `487a7f8b` | Filas de tablas, de la cartera y de «Para decidir»: 460 ms en cascada de 40 ms | **Sí** | R2 en filas |
| `487a7f8b` | `pantalla-entra` (vidrio) de 320 ms en cada navegación | **Sí, dentro de R1** | R1 |
| `487a7f8b` | Cascada `fila-entra` en Hoy y Resultados (300 ms, paso de 35 ms) | **Sí** | R2 en filas |
| `487a7f8b` | `mas-entra` de 0,5 s en cascada de 60 ms (hoja «Más») | **Sí** | R2 en tarjetas; la hoja entra con R9 |
| `487a7f8b` | `cc-entra` (chats y campañas) de 320 ms con paso de 45 ms | **Sí** | R2 |
| `487a7f8b` | `.placa-logo` con `m-velo` de 400 ms | **Sí, solo en Ingreso y Perfiles** | Una vez por sesión |
| `e0768dc5` | `cc-fila` de 480 ms con paso de 45 ms; `cc-entra` de 280 ms con paso de 30 ms | **Sí** | R2 en filas |
| `a330f7ed` (Emil n.º 11) | Manchas de fondo en bucle (44 s, 56 s y 38 s) | **No** | Costo continuo. El fondo queda quieto, con el brillo dorado fijo |
| `d538a731` (Emil n.º 1) | Malla animada de Jarvis (`jv-nube-*`) | **No** | Rechazo: «ese fondo raro no» |
| `14b8fd96` | Bento pastel `B` / `VidrioCirculos` del Cerebro | **No** | Es pastel. El anillo 3D ya volvió encendido (`7f7457c9`, `fca4a643`) |
| `52a9b79a` | Neumorfismo, cajas con serif y violeta en la Oficina | **No** | Lo reemplazó el edificio |
| `8bbf49a6` | Lámpara del ingreso | **No** | Queda la entrada 3D del ingreso |

---

## 4. Gramática de movimiento

### 4.1 Tokens

Van en `src/app/movimiento.css`, que se importa al final de `src/app/layout.tsx` (después de `estilo-2211.css`). Es la única hoja que decide tiempos y curvas: las hojas viejas siguen existiendo, pero esa hoja las pisa y sus tokens (`--d-`, `--m-`, `--pm-`, `--vv-`) apuntan a estos.

```css
:root {
  /* Duraciones: todo lo de la interfaz queda entre 120 y 240 ms */
  --mv-instantaneo: 120ms;  /* presión, color al pasar, check, foco */
  --mv-rapido: 160ms;       /* elevación, salidas, cartelitos */
  --mv-base: 200ms;         /* filas, pestañas, menús, avisos */
  --mv-lento: 240ms;        /* entrada de página, tarjetas, diálogos, cajones */
  --mv-escena: 480ms;       /* única excepción: barras, anillos y cifras que se llenan con un dato */
  --mv-fundido: 120ms;      /* lo único que queda con «reducir movimiento» */

  /* Curvas: una sola familia, suaves y sin rebote grande */
  --mv-llega: cubic-bezier(0.16, 1, 0.3, 1);      /* entrar: frena al llegar */
  --mv-suave: cubic-bezier(0.2, 0.8, 0.2, 1);     /* elevación y presión */
  --mv-recorre: cubic-bezier(0.65, 0, 0.35, 1);   /* ir de A a B en pantalla: indicador */
  --mv-se-va: cubic-bezier(0.4, 0, 1, 1);         /* salir: acelera al irse */
  --mv-resorte: cubic-bezier(0.34, 1.2, 0.64, 1); /* solo piezas chicas (aviso, insignia) */
  /* La curva lineal se usa solo en el brillo de los esqueletos, los giros y el progreso constante. */

  /* Distancias */
  --mv-micro: 2px;    /* elevación */
  --mv-corta: 6px;    /* filas, burbujas, avisos, entrada de página */
  --mv-media: 8px;    /* tarjetas y secciones */

  /* Escalas */
  --mv-presion: 0.97;           /* botones */
  --mv-presion-tarjeta: 0.985;  /* tarjetas */
  --mv-desde-modal: 0.96;       /* modal al entrar */

  /* Escalonado: la cascada completa dura menos de 400 ms */
  --mv-paso: 40ms;       /* tarjetas, tope de 5 */
  --mv-paso-fila: 20ms;  /* filas y menú, tope de 7 */
  --mv-paso-barra: 60ms; /* barras y anillos en grupo */
}
```

**Alias.** Los tokens viejos quedan apuntando a estos, y donde ya había cifra se usa la misma para no cambiar lo que funciona:
- `--d-curva`, `--vv-suave` y `--pm-ease-expo` pasan a `--mv-llega`;
- `--m-ease-suave` y `--d-curva-suave` pasan a `--mv-suave`;
- `--d-t-rapido` y `--pm-t-rapido` pasan a `--mv-rapido`;
- `--vv-resorte` pasa a `--mv-resorte`.

**Reglas que valen para todo**
- Solo se animan `transform` (como propiedades sueltas: `translate`, `scale`, `rotate`) y `opacity`. La única excepción es el trazo de los anillos SVG (`stroke-dashoffset`).
- Al llegar se usa `--mv-llega`. Al irse, `--mv-se-va`, con más o menos el 60 % de la duración de la entrada. Al moverse dentro de la pantalla, `--mv-recorre`.
- Nada arranca desde `scale(0)`. Nada viaja más de 8 px (los cajones son la excepción: entran desde su borde).
- Las entradas usan `animation-fill-mode: backwards`: no queda ningún transform pegado y no se rompen `sticky` ni `fixed`.
- Toda cascada tiene tope. Desde la séptima tarjeta o la novena fila, todo entra junto con la última pieza de la cascada.
- Ningún clic espera a que termine una animación: todo responde desde el primer cuadro.

### 4.2 Recetas

**R1 · Entrada de página**
- Cuándo: en cada navegación, no solo en la primera.
- Qué se mueve: solo el contenido principal, no el marco. Va de `opacity 0` a `1` y de `translate 0 var(--mv-corta)` a `0`.
- Tiempo: `--mv-lento` con `--mv-llega`.
- Con «reducir movimiento»: un fundido de 120 ms.
- Notas:
  - La barra lateral, el encabezado y la barra inferior no se animan al navegar.
  - `html[data-primera]` queda solo para el medallón y el título de las portadas.

**R2 · Aparece al entrar en pantalla (secciones, tarjetas y filas)**
- Un solo `IntersectionObserver` para todo el panel. Observa los `[data-aparece]` con umbral 0,15 y marca cada elemento una sola vez por navegación.
- Lo que ya está a la vista al montar entra con R1 más la cascada. Lo que está más abajo entra cuando aparece en pantalla.
- Tarjetas: 240 ms, 8 px, paso de 40 ms, tope de 5.
- Filas: 200 ms, 6 px, paso de 20 ms, tope de 7.
- Si no hay JS, o si el observador no respondió en 1,5 s, todo queda visible (`@media (scripting: none)` y un temporizador de rescate).

```css
.mv-js [data-aparece]:not([data-visto]) { opacity: 0; }
[data-aparece][data-visto] {
  animation: mv-aparece var(--mv-lento) var(--mv-llega) calc(min(var(--i, 0), 5) * var(--mv-paso)) backwards;
}
[data-aparece="fila"][data-visto] {
  animation: mv-aparece-fila var(--mv-base) var(--mv-llega) calc(min(var(--i, 0), 7) * var(--mv-paso-fila)) backwards;
}
@keyframes mv-aparece { from { opacity: 0; translate: 0 var(--mv-media); } }
@keyframes mv-aparece-fila { from { opacity: 0; translate: 0 var(--mv-corta); } }
```

**R3 · Elevación y presión**
- Tarjetas:
  - Al pasar el puntero suben `translate: 0 -2px` y se ve una sombra más alta. La sombra está en un `::after` y se anima su opacidad, nunca `box-shadow`. Duración `--mv-rapido` con `--mv-suave`.
  - Al presionar: `scale: .985` en `--mv-instantaneo`.
- Botones:
  - Al pasar el puntero cambia el tono (150 ms). El botón primario hace además una sola pasada de brillo.
  - Al presionar: `scale: .97` en 100 ms, y vuelve con `--mv-llega`.
- Filas: al pasar el puntero cambia el fondo y aparece a la izquierda una línea dorada de 2 px que crece con `scaleY`.
- La elevación solo se activa con `(hover: hover) and (pointer: fine)`. En pantallas táctiles queda solo la presión.

**R4 · Contador hasta la cifra real**
- Componente `<Cifra valor>`.
  - El servidor pinta la cifra final: no hay saltos y el lector de pantalla la lee bien.
  - El cliente anima unos dígitos aparte, con `aria-hidden`. Arrancan desde la última cifra vista en la sesión, o desde 0 la primera vez.
- Dura `--mv-escena` (480 ms) con salida suave y arranca cuando la cifra entra en pantalla.
- Usa `font-variant-numeric: tabular-nums` con el ancho reservado, así el CLS queda en 0.
- Casos especiales:
  - Si la cifra no cambió desde la última vez que se vio, no cuenta.
  - Si no hay dato, muestra «—» y no anima.
  - Nunca cuenta hasta un número que no salga de la base. Nunca se usa en «numeritos sueltos» sin rótulo.
- Con «reducir movimiento»: aparece directamente la cifra final.

**R5 · Barras y anillos que se llenan**
- Barras:
  - El servidor manda el valor final en `transform: scaleX(var(--v))`, con el origen a la izquierda.
  - Entran con `@keyframes mv-llena { from { transform: scaleX(0); } }` en `--mv-escena`.
  - Si hay varias, salen con un paso de 60 ms entre una y otra.
- Anillos: `stroke-dashoffset` va de vacío al valor en 480 ms (`--mv-escena`), con el mismo patrón que `md-arco`, que conserva sus 900 ms aprobados. Es la única excepción a «solo transform y opacity».
- Semántica: `role="progressbar"` o `<meter>`, con el valor real desde el primer cuadro.

**R6 · Punto «en vivo» que respira**
- Aparece solo cuando algo está realmente en vivo: una línea conectada, un agente trabajando o un envío en curso. Siempre lleva el texto al lado («En vivo», «Ahora»).
- La respiración es un `::after` que va de `scale 1` a `2.6` y de `opacity .55` a `0`, en bucle de 2,4 s. Hay como mucho uno por tarjeta.
- Se pausa con la pestaña oculta y queda quieto con «reducir movimiento».

**R7 · Esqueleto con brillo**
- Aparece solo si la carga tarda más de 300 ms, y una vez que aparece se queda al menos 300 ms para no parpadear.
- Tiene la misma forma y el mismo alto que lo que reemplaza, así el CLS queda en 0.
- El brillo es un `::after` con un degradé que se traslada de `-100%` a `100%` en 1,6 s, con curva lineal.
- Cada pantalla de la lista tiene su `loading.tsx` con esqueleto. Hoy les falta a Perfiles, Hoy, Contactos, Laboratorio, Cerebro, Oficina, Jarvis y Claude.
- Con «reducir movimiento»: sin brillo, fondo quieto.

**R8 · Indicador de pestañas que se desliza**
- Hay un solo elemento por grupo: un subrayado de 2 px o una píldora. Se mueve con `transform: translateX(var(--x)) scaleX(var(--w))`, y las medidas salen de `ResizeObserver`.
- El movimiento dura `--mv-base` con `--mv-recorre`. El primer pintado no tiene transición.
- Con el teclado, las flechas mueven el foco y el indicador, y la pestaña activa lleva `aria-selected`.
- Se usa en:
  - las pestañas de cada pantalla y las píldoras de filtro;
  - el menú lateral (`.menu-pildora`, ya sin resorte);
  - la barra inferior del celular;
  - el riel de pisos del edificio, en vertical.

**R9 · Cajones y modales**
- Modal:
  - Entra desde `opacity 0`, `translate 0 8px` y `scale .96` en `--mv-base` con `--mv-llega`.
  - Sale en `--mv-rapido` con `--mv-se-va`.
  - Es un `<dialog>` con `@starting-style` y `transition-behavior: allow-discrete`, con `@keyframes` de respaldo.
- Cajón lateral:
  - Entra desde `translate 100%` a `0` en `--mv-lento`. En el celular es una hoja que sube desde abajo.
  - El velo de fondo aparece con un cambio de opacidad en `--mv-base`.
- Accesibilidad: el foco queda atrapado adentro, Esc cierra y el foco vuelve al botón que abrió.
- El scroll se bloquea sin que la página salte (`scrollbar-gutter: stable`).

**R10 · Avisos**
- Entran desde `translate 0 6px` y `scale .98` en `--mv-base` con `--mv-resorte`. Salen hacia el costado en `--mv-rapido`.
- Se ven como mucho 3 a la vez, apilados con transform y sin empujar el contenido.
- Posición: en escritorio, abajo a la derecha. En el celular, arriba de la barra inferior y sin tapar el contenido.
- Duración: 5 s los informativos, 8 s los errores. Si tienen un botón de acción, quedan fijos. Se pausan con el puntero encima o con el foco.
- Semántica: `role="status"`; los errores llevan `role="alert"`.
- Insignias que cambian (por ejemplo «Para tu OK» o el «2» de Salud): hacen un salto de `scale .85` a `1` con `--mv-resorte`, una sola vez por cada cambio.

**R11 · Cambio entre pantallas**
- **Paso A (sin riesgo):**
  - Cada ruta tiene su `loading.tsx` y el contenido entra con R1 al montar.
  - Si la navegación tarda más de 150 ms, aparece arriba del contenido un hilo dorado de 2 px que avisa que arrancó (`useLinkStatus`, Next 15.3 o posterior). Crece hasta el 80 % con `--mv-llega`, después se completa y se apaga en 150 ms.
- **Paso B (View Transitions dentro del mismo documento, en los navegadores que las tienen):**
  - `view-transition-name: contenido` va solo en el `main`, así el marco no parpadea.
  - La pantalla que sale se va en 150 ms con `--mv-se-va`. La que entra llega en 240 ms con `--mv-llega` y 6 px.
  - Se envuelve solo el cambio inmediato (de la pantalla actual al esqueleto), nunca la espera del servidor: mientras dura una transición, la pantalla no responde.
  - Se prueba primero en la Preview, detrás de una bandera. Si el INP sube o algo falla, queda el Paso A.
  - La bandera experimental de Next no se activa en producción sin probarla.
- Recargas completas: se conserva `@view-transition { navigation: auto; }`.
- Con «reducir movimiento»: el cambio de pantalla no tiene animación.

**R12 · Foco**
- `:focus-visible` muestra un contorno dorado de 2 px (`--m-foco`). La separación «encaja» de 4 px a 2 px en `--mv-instantaneo`.
- El anillo de foco tiene contraste de 3:1 o más contra el fondo y contra lo que tiene al lado.
- La cabecera fija nunca lo tapa (`scroll-margin-top`) y nunca se oculta al pasar el puntero.

### 4.3 «Reducir movimiento» y pestaña oculta (para todo el panel)

```css
@media (prefers-reduced-motion: reduce) {
  :root {
    --mv-micro: 0px; --mv-corta: 0px; --mv-media: 0px;
    --mv-presion: 1; --mv-presion-tarjeta: 1; --mv-desde-modal: 1;
    --mv-base: var(--mv-fundido); --mv-lento: var(--mv-fundido); --mv-escena: 0ms;
    --mv-paso: 0ms; --mv-paso-fila: 0ms; --mv-paso-barra: 0ms;
  }
  .mv-bucle, .mv-bucle::after { animation: none !important; }
}
/* Un script de 6 líneas marca la página cuando la pestaña no se ve (visibilitychange). */
html[data-oculto] *, html[data-oculto] *::before, html[data-oculto] *::after { animation-play-state: paused !important; }
```

Los lienzos (esfera del Cerebro, edificio de la Oficina y orbe de Jarvis) escuchan la misma señal y además un `IntersectionObserver` propio.

---

## 5. Presupuesto de rendimiento y accesibilidad

| Regla | Tope medible |
|---|---|
| Qué se anima | Solo transform y opacity, más el trazo de los anillos SVG. Ningún keyframe nuevo puede usar width, height, top, left, margin, padding, filter, box-shadow ni background-position. En el hover y el foco se permite una *transición* corta de color, borde o sombra en piezas chicas (no mueve nada del layout); nunca en keyframes ni en bucle |
| Saltos de diseño | CLS de 0,00 en las 12 pantallas, en escritorio y en celular |
| Respuesta al tocar | Señal visual en 100 ms o menos (presión, esqueleto o hilo de navegación). INP de 200 ms o menos (p75) |
| Duración | Hasta 240 ms por pieza de interfaz; los 480 ms de escena quedan solo para anillos, cifras y barras que se llenan con un dato (el medallón `md-arco`, ya aprobado, conserva sus 900 ms). Una cascada completa dura menos de 400 ms |
| Bucles | Como mucho 4 por pantalla, y solo de esta lista: punto en vivo, orbe de Jarvis, Cerebro (esfera y anillo), edificio 3D y esqueleto mientras carga. Hoy se midieron 77 a 83 animaciones vivas en el Cerebro y 51 en Jarvis |
| Pestaña oculta | Ninguna animación corriendo, ningún cuadro de `requestAnimationFrame` ni de WebGL |
| Fuera de pantalla | Los lienzos (Cerebro, Oficina y orbe) se pausan cuando se ve menos del 10 % |
| Aparecer al hacer scroll | Un solo `IntersectionObserver` compartido; nunca se escucha el evento `scroll` |
| Peso | JS de movimiento de 4 kB gz o menos (observador, `<Cifra>`, indicador y marcador de visibilidad). El CSS global crece como mucho 4 kB gz netos, porque se borra lo retirado. Ninguna librería nueva |
| `will-change` | Solo mientras dura la animación; nunca fijo en listas |
| «Reducir movimiento» | Todo quieto o con fundidos de hasta 120 ms. Cifras y barras en su valor final. El 3D queda quieto y la cámara corta en vez de volar |
| Accesibilidad | Contraste AA: el texto 4,5:1 o más y el anillo de foco 3:1 o más. Nada depende solo del color: siempre hay texto o ícono al lado. El lector de pantalla lee la cifra final una sola vez. Los títulos que entran palabra por palabra tienen el texto accesible una sola vez (hoy Jarvis lo duplica) |
| Carga real | El movimiento no arregla un servidor lento. Medido hoy en producción (una pasada, puede incluir arranques en frío): en escritorio, Contactos 17 s, Oficina 9 s y Perfiles 7 s; en el celular, el Cerebro 23 s y Salud más de 45 s. R7 y R11 dan respuesta inmediata; acelerar el servidor es otro frente |

---

## 6. Plan por pantalla

| Pantalla | Qué se mueve (pieza → receta) | Qué hay que arreglar según la captura |
|---|---|---|
| **Marco (todas)** | Píldora del menú lateral y de la barra inferior → R8 (sin resorte) · íconos del menú → R3 presión · insignia de Salud → pop R10 cuando cambia · hilo de navegación → R11 · Ctrl+K → R9 · orbe de Jarvis → bucle lento de 4,5 s, pausado con la pestaña oculta · avisos → R10 | Los flotantes tapan contenido en el celular: reservar su alto abajo |
| **Perfiles** | Medallón «P» → `md-arco` 900 ms, una vez por sesión · título → palabra por palabra sin desenfoque, una vez por sesión · 4 tarjetas de perfil → R2 en tarjetas (paso de 50 ms) + inclinación de hasta 4° + R3 · cifras «Esta semana» → R4 · barra de la campaña → R5 · «Entrar al panel» → R3 con una pasada de brillo | No tiene `loading.tsx`: 7 s sin señal |
| **Hoy** | Aviso de retenidos → baja 6 px en 240 ms, sin parpadeo · filas de «Para decidir» → R2 en filas · Responder y Derivar → R3 · las 5 tarjetas «Esta semana» → R2 en tarjetas + R4 · «Ver más» → el alto cambia de una vez y el contenido entra con fundido y 6 px | No tiene `loading.tsx`: 6 s sin señal |
| **Chats** | Pestañas Chats, Activos, Descartados e Incidencias → R8 · lista → R7 en vez de «Cargando…» y después R2 en filas · al abrir una conversación entran las últimas 6 burbujas con paso de 30 ms, cada una desde su lado (6 px); las nuevas entran solas en 240 ms · «escribiendo…» → tres puntos solo mientras alguien escribe · «Seleccioná una conversación» → fundido de 240 ms | El texto «Cargando…» seguía a los 3,5 s |
| **Contactos / Prospectos** | Subpestañas y píldoras de filtro → R8 · «El recorrido», con sus 8 anillos → R7 mientras carga y después R5 + R4 con paso de 60 ms · tabla → R7 en filas y después R2 en filas (tope de 8) · al buscar, los resultados cambian con un fundido de 150 ms, sin repetir la cascada · filtros → R12 | En escritorio los anillos seguían vacíos a los 3,5 s; Contactos tardó 17 s |
| **Campañas** | Anillo grande (porcentaje de respuesta) → R5 + R4 · «Una campaña enviando ahora» → R6 con «Ahora» · tarjetas de campaña → R2 + anillos chicos con R5 + cifras con R4 · filtros Todas, Meta y Wasender → R8 · «Preparar una campaña» → R3 y abre un cajón con R9 | — |
| **Bot IA / Laboratorio** | 4 tarjetas de bots → R2 + R4 en «charlas atendidas» · «Configuración de base» → R2 en filas · «Ver el detalle técnico» → fundido · dentro de cada laboratorio, pestañas de versiones con R8 y comparación lado a lado con R2 | En el celular los flotantes tapan la tarjeta. El Bot IA de «Más» no se capturó |
| **Cerebro** | Anillo 3D y esfera → se conservan, pausados fuera de pantalla y con la pestaña oculta · cifra central → R4 · «En vivo» → R6 · Preguntale, Enseñale y Ordenale → R8 · respuesta → R2 · se quitan las 70 partículas con animación propia, el rosa, el lavanda y el lima | En el celular tardó 23 s; tiene entre 77 y 83 animaciones vivas |
| **Oficina** | Título → una vez por sesión · interruptor «Usar Claude» → la perilla se mueve en 150 ms · riel de pisos → R8 en vertical · paso del plano CSS al 3D → fundido de 420 ms (ya existe) · cifras de estado → R4 · «Para tu OK» → pop R10 · el edificio, en el §7 | 9 s en escritorio. Sin GPU (navegador de prueba) entra en modo liviano, así que el 3D no se pudo ver |
| **Jarvis** | Orbe → respira cada 4,5 s, pausado con la pestaña oculta o fuera de pantalla · título → una vez por sesión · bento → R2 (paso de 50 ms) · total de mensajes y demás cifras → R4 · barras por rubro → R5 con paso de 60 ms · anillo de Derivados → R5 · «Ahora mismo» → R6 · chat → burbujas con R2 · se quitan los círculos flotantes | El lector de pantalla lee dos veces el texto del título; el orbe tapa filas en el celular |
| **Claude** | Lista de conversaciones → R2 en filas · «Preparando Claude…» → R7 con la forma del chat · sugerencias → R2 en tarjetas + R3 · caja para escribir → R12, y el botón de enviar → R3 · respuesta en curso → cada bloque nuevo entra con un fundido de 150 ms, sin cursor parpadeando en bucle · barra de uso del mes → R5, con el monto en texto | — |
| **Salud** | Problemas → R2, sin latido de alarma: el rojo ya avisa · medidor de servicios → R5 + R4 · «Para revisar» → R2 en filas · botones → R3 · «Se actualiza cada vez que entrás» → R6 mientras revisa | En el celular no cargó en 45 s |
| **Ingreso** | Tarjeta → entra desde `scale .98` con fundido de 240 ms, una vez · medallón y luna → la entrada 3D que ya existe · los 4 íconos de arriba → R2 con paso de 50 ms · campo del código → R12 · error → sacudida horizontal de 4 px, dos veces en 240 ms (`pin-sacudida`), más el texto del error; con «reducir movimiento», solo el texto · «Ingresar» → una pasada de brillo al habilitarse, R3 al presionar y un giro dentro del botón mientras carga | — |

---

## 7. EDIFICIO

### 7.1 De 28 a 1.001 agentes: el plantel

**Hoy**
- El motor tiene 28 roles en 6 pisos (`empresa/organigrama.ts`, migración 0705).
- Con la empresa apagada, la escena muestra los 43 puestos de la Oficina (`sectores.ts`).

**Fórmula: especialidad × ala × turno, más el Director**
- **50 especialidades.** Son los 42 puestos que ya existen en `SECTORES` (todos menos «Orquestador», que es el Director) más 8 nuevas, cada una con un motivo real.
- **5 alas:**
  - VITA (Jurídico: Civil y Penal);
  - Kocos Marketing;
  - Compara Tu Obra Social (Coberturas);
  - Automotores Kocos (0 km);
  - Panel común, para lo que no es de un rubro.
- **Cada rubro separado.** Cada ala solo ve y toca lo suyo. El Panel común solo toca lo que es de todo el panel.
- **4 turnos de 6 h**, en hora de Buenos Aires: madrugada (0 a 6), mañana (6 a 12), tarde (12 a 18) y noche (18 a 24).
- **Total:** 50 × 5 × 4 = 1.000, más el Director general = **1.001**.
- **Los 28 roles de hoy** pasan a ser las especialidades del mismo nombre. El jefe de cada piso existe en cada ala y en cada turno, como jefe de su grupo.

| Piso (de arriba abajo) | Especialidades que ya existen (puesto de `SECTORES`) | Nuevas | Agentes |
|---|---|---|---|
| 6 · Dirección | Estratega, Abogado del diablo, Recepción, Control de calidad, Agenda, Parte del día, Enlace con Claude (7) | — | 140 + Director = **141** |
| 5 · Landing y SEO | SEO técnico, Redactor de landings, Especialista en conversión, Analista de competencia, Visibilidad en IA (5) | — | **100** |
| 4 · Panel | Líder técnico, Front-end, QA, Seguridad, Guardia de errores, Técnico de líneas, Ingeniero de prompts, Evaluador de bots, Plantillas de Meta, Revisor de charlas (10) | Auditor de rendimiento · Revisor de privacidad | **240** |
| 3 · Redes | Jefe de redes, Guionista, Community manager, Diseñador de piezas, Animador y render, Analista de redes, Programador de posteos, Analista de campañas, Analista de medios (9) | Cumplimiento publicitario · Voz y locución | **220** |
| 2 · Cerebro | Curador de memoria, Analista de datos, Redactor de informes, Vigía de cifras, Bibliotecario (5) | Verificador de datos · Archivista | **140** |
| 1 · Diseño y preferencias | Director de arte, Investigador de diseño, Animación, Accesibilidad, Maquetador, Guardián de tus preferencias (6) | Corrector de estilo · Auditor visual | **160** |
| **Total** | **42** | **8** | **1.001** |

| Especialidad nueva | Piso | Qué hace | De qué orden o queja sale |
|---|---|---|---|
| Auditor de rendimiento | Panel | Mide cada pantalla y propone arreglos de velocidad | «el panel sigue andando lentísimo» (11/12) |
| Revisor de privacidad | Panel | Controla que ningún documento, prueba o captura lleve datos de prospectos | Regla de oficio del proyecto |
| Cumplimiento publicitario | Redes | Deja cada campaña lista y en regla para que la lancen los dueños | «Las campañas las lanzan los dueños» (20/11) |
| Voz y locución | Redes | Lee el guion en voz rioplatense, a ritmo natural | «la voz es muy lenta» (29/11) |
| Verificador de datos | Cerebro | Compara cada cifra de una entrega con la base antes de que llegue a «Para tu OK» | «Antes de informar, se comprueba en la base»; rechazo de cifras inventadas |
| Archivista | Cerebro | Archiva con motivo en lugar de borrar | «Nada se borra» |
| Corrector de estilo | Diseño y preferencias | Revisa voseo, ortografía, espaciado y tipografía | «sin errores de espaciado ni tipografía» (11/12) |
| Auditor visual | Diseño y preferencias | Hace capturas de antes y después y marca dónde cambió | «mostrándome el menú donde cambia» (05/12) |

### 7.2 El gasto no sube

- **Los topes quedan iguales** (`presupuesto.ts`):
  - Gemini, USD 5 por mes; Claude, USD 30 por mes;
  - USD 0,40 por tarea;
  - 2 tareas nuevas por latido (como mucho 5);
  - una cola de hasta 3 latidos;
  - corte al 100 % del cupo diario y aviso al 80 %;
  - pausa si los bots ya gastaron el 70 % de Gemini.
- **El gasto depende de cuántas tareas asigna el Director, no de cuántos agentes hay.** Con 1.001 agentes se asignan las mismas 2 tareas por latido (o menos).
- **Estados, todos reales:**
  - **Trabajando**: tiene una tarea y la está haciendo;
  - **Revisando**;
  - **Esperando tu OK**;
  - **En guardia**: está en turno pero sin tarea. No gasta;
  - **Fuera de turno**: no gasta.
- **Qué se ve en un momento cualquiera:**
  - unos 250 agentes en turno;
  - «Trabajando» y «Revisando» son, como mucho, las tareas que hay en la cola (con los topes de hoy, 6 o menos);
  - el resto, en guardia o fuera de turno;
  - el edificio lo dice en texto, por ejemplo: «En turno 250 · Trabajando 2 · Revisando 1 · Para tu OK 3».
- **Con la empresa apagada** (así arranca, ORDENES 21):
  - el plantel se ve completo y sin anillos, con el texto «Empresa apagada»;
  - solo se mueve lo ambiental: el día y la noche y los ascensores vacíos.

### 7.3 Cambios en el motor (para que cada figura sea un rol real)

1. **`src/lib/oficina/empresa/plantel.ts`** (función pura):
   - arma `PLANTEL` a partir de `ESPECIALIDADES × ALAS × TURNOS`, más el Director;
   - cada agente tiene un id estable `piso.ala.especialidad.turno`, por ejemplo `panel.vita.front-end.tarde`;
   - `turnoActual(fecha)` calcula el turno en hora de Buenos Aires.
2. **Las 8 especialidades nuevas se suman a `SECTORES`**, que sigue siendo el único catálogo: no hay dos listas.
3. **Migración `07xx_plantel`** con el catálogo de 1.001 filas:
   - se puede correr de nuevo sin error, tiene RLS, no da permisos a la clave pública y no borra nada;
   - una prueba compara el catálogo con la función, como hoy con la 0705.
4. **Director:** elige la instancia que corresponde a la especialidad, al ala del rubro del candidato y al turno actual. Si no hay nadie en turno, toma la del turno siguiente. El tope por latido no cambia.
5. **`estadoEmpresa()`** manda solo lo que cambia: hasta 50 agentes activos, con su estado y el título de su tarea. El cliente arma el plantel con la misma función pura, así que cada consulta no suma peso.
6. **`EstadoAgente`** suma `en_guardia` y `fuera_de_turno`, que reemplazan a `en_pausa`. Cada estado tiene su color, su ícono y su texto.

### 7.4 Escena

Es una evolución de la maqueta actual. Se conservan la cámara, el corte tipo casa de muñecas y la separación de pisos al enfocar.

| Pieza | Hoy | Pasa a |
|---|---|---|
| Losa de cada piso | 24 × 10 m | 60 × 14 m, como una «sala de operaciones»: 5 alas de 10,4 m separadas por mamparas de vidrio |
| Puestos | Mesas sueltas (hasta 16 por piso) | Bancadas de nogal oscuro con canto de bronce, hasta 3 por ala y 20 puestos por bancada. Cuatro puestos seguidos son una especialidad (sus 4 turnos) |
| Núcleos | Ascensor y escalera a la derecha | Dos núcleos: a la derecha, ascensor y escalera (como hoy); a la izquierda, un segundo ascensor y una sala de reuniones vidriada en cada piso |
| Dirección | Despacho, «Para tu OK» y reuniones | Despacho del Director, bandeja «Para tu OK» con la pila real de carpetas y una sala de reuniones grande con mesa oval |
| Mobiliario | Mesa, cajonera, monitor y silla | Se suma una lámpara lineal sobre cada bancada. El monitor muestra el estado: pantalla dorada si trabaja, tenue en guardia y apagada fuera de turno |
| Vidrio | Mamparas | Fachada y mamparas con material transparente estándar y reflejos del entorno. El vidrio físico (con transmisión) solo en calidad alta y solo en el piso enfocado |
| Luces | Sol y entorno | Sol o luna según la hora real; detrás del lienzo, un cielo en degradé hecho con CSS, que no carga la GPU; lámparas emisivas que suben de noche; ninguna luz puntual por lámpara |
| Reflejos | Entorno generado (`RoomEnvironment`) | Igual, más un piso reflectante en Dirección, solo en calidad alta y con Dirección enfocada |

### 7.5 Animaciones

Lo que muestra trabajo sale del motor. Lo ambiental no afirma nada.

| Animación | Qué la dispara | Cómo se hace | Costo |
|---|---|---|---|
| Tipear | Un agente «Trabajando» | Los brazos se mueven en el shader de vértices, con una fase distinta por figura | 0 de CPU |
| Leer y revisar | Un agente «Revisando» | Cabeza inclinada y barrido en la pantalla | Shader |
| Respirar y micro-gestos | Estar en turno (en guardia o trabajando) | Shader, con una amplitud del 1 % | 0 de CPU; es ambiental |
| Caminar a revisar | Una tarea pasa de producción a revisión | El revisor va por el pasillo hasta el puesto del productor y vuelve (hasta 12 s) | Hasta 16 caminantes, en una malla aparte |
| Mensajero a «Para tu OK» | Una entrega queda lista (`salidas.ts`) | Del puesto al pasillo, al ascensor y a Dirección, donde deja la carpeta; la insignia suma 1 (R10) | Hasta 5 a la vez |
| Ascensores | Los viajes de los mensajeros; sin viajes, un ciclo lento con la cabina vacía | Una cabina por núcleo | 0 |
| Reunión de turno | Cada latido real del Director | Los jefes de piso del turno van a la sala de Dirección, se quedan 20 s y vuelven | Hasta 6 caminantes |
| Relevo | Las 0, 6, 12 y 18 h | Una ola por ala: se encienden los anillos del turno que entra (paso de 40 ms, hasta 1,2 s) y se apagan los del que sale | Un valor del shader |
| Día y noche | La hora real | Color e inclinación del sol, cielo y lámparas, actualizados cada 60 s | 0 |
| Cámara | Elegir un piso, un ala o un agente | Vuelo en `--mv-escena` con `--mv-recorre`; con «reducir movimiento», corte directo | Ya existe |

**Nunca:** tipear sin tarea, caminar sin un hecho real que lo explique, ni mandar un mensajero sin entrega.

### 7.6 Mil figuras sin que se trabe

- **Una `THREE.InstancedMesh` por pieza** (cuerpo, cabeza, brazos, silla, monitor, bancada y lámpara), con 1.001 copias y el color de cada figura en `instanceColor`.
  - Reemplaza los `<Instances>` de drei, donde hoy cada agente es un componente React con su propio `useFrame` (`PuestoAgente`). Eso no escala a mil.
- **Un solo `useFrame` por escena.**
  - Solo se recalculan las matrices de los caminantes (hasta 16).
  - Tipeo, respiración y relevo van en el shader (`onBeforeCompile`, con un atributo `aFase` y un uniforme `uTiempo`).
- **Nivel de detalle según la distancia:**

| Nivel | Cuándo | Figura | Puesto | Sombras |
|---|---|---|---|---|
| Lejos | Vista general (6 pisos) | Una píldora de una sola malla (unos 48 triángulos) | Bancada y monitores fusionados por ala | Ninguna; la sombra de contacto está pintada en la losa |
| Medio | Un piso enfocado | Cuerpo y cabeza (unos 220 triángulos) | Silla y monitor | Solo del sol, mapa de 1024 |
| Cerca | Un ala enfocada o un agente elegido (hasta 60 figuras) | Figura con brazos que tipea (unos 600 triángulos) | Todo, con lámpara | Suaves, mapa de 2048 en calidad alta |

- **Calidad adaptativa.** `PerformanceMonitor` con margen para no oscilar: baja de a un escalón y sube de a uno. Los escalones, en orden:
  1. resolución (`dpr`) de 2 → 1,5 → 1,25 → 1;
  2. sombras suaves → duras → sin sombras;
  3. nivel de detalle un escalón más simple;
  4. micro-gestos apagados;
  5. 30 cuadros por segundo;
  6. modo liviano: el plano CSS que ya existe, con las mismas cifras.
- **Arranque:** `elegirModoInicial`, que ya existe. En el celular arranca en calidad baja y con un piso por vez.
- **Elegir con el puntero:** no se tiran rayos contra 1.001 figuras. El rayo corta el plano del piso y la grilla da el puesto con una cuenta directa, en menos de 1 ms.
- **Pausa:** el `frameloop` se detiene cuando:
  - la pestaña está oculta;
  - se ve menos del 10 % del lienzo;
  - hay pausa manual;
  - está activo «reducir movimiento».
  Al volver, las posiciones salen del reloj real, así que nada salta.
- **Presupuesto:**
  - llamadas de dibujo: hasta 40 en la vista general, 80 con un piso y 120 con un ala;
  - triángulos: hasta 300 mil en la vista general y 600 mil de cerca;
  - CPU: hasta 4 ms por cuadro (p95);
  - cuadros por segundo: 55 o más en un escritorio medio y 30 o más en un celular medio;
  - memoria de GPU: hasta 150 MB;
  - el archivo del 3D crece como mucho 40 kB gz, sin librerías nuevas.

### 7.7 Carteles y accesibilidad

- **Nada de texto dentro del lienzo.** Los carteles son HTML (`Html` de drei) y aparecen solo para:
  - la figura bajo el puntero o la elegida (una sola, o dos si estás comparando);
  - el ala o la sala bajo el puntero;
  - el piso bajo el puntero, en la vista general;
  - la insignia de «Para tu OK», que es una cifra real.
- **Qué dice el cartel de un agente:**
  - oficio, ala y turno;
  - estado, con texto, ícono y color;
  - la tarea real, o «Sin tarea (en guardia)»;
  - «Vuelve a las 12:00» si está fuera de turno.
- **Afuera del lienzo:**
  - un riel de pisos que se maneja con el teclado (flechas y Enter);
  - una lista que se filtra por piso, ala, turno y estado, y que equivale al 3D para los lectores de pantalla.
- La leyenda de estados siempre lleva texto.

### 7.8 Fases

En cada fase: capturas de antes y después, mediciones y los 5 controles.

| Fase | Qué se entrega | Qué se ve |
|---|---|---|
| E1 · Plantel | `plantel.ts`, las 8 especialidades nuevas, la migración, el Director por ala y turno, los estados nuevos y sus pruebas | La lista y las cifras del edificio con los 1.001 |
| E2 · Escena | Losas anchas, alas, bancadas con `InstancedMesh`, niveles lejos y medio, elección por grilla, carteles al pasar el puntero y pausas | El edificio lleno |
| E3 · Vida | Shader de tipeo y respiración, caminantes, mensajeros, ascensores, reunión de turno, relevo y día y noche | El edificio trabajando |
| E4 · Detalle | Nivel cerca, vidrio físico y reflejos en calidad alta, lámparas, sala de reuniones y ajuste de la calidad adaptativa | La terminación premium |

---

## 8. Orden de trabajo para el movimiento del panel

1. **M1 · Base.**
   - `movimiento.css` con los tokens, los alias y los bloques de «reducir movimiento» y pestaña oculta.
   - El observador único y los componentes `<Cifra>` y del indicador de pestañas.
2. **M2 · Respuesta inmediata.** `loading.tsx` con esqueleto en las 8 pantallas que no lo tienen, más el hilo de navegación (R7 y R11, paso A).
3. **M3 · Recetas por pantalla**, según el §6. Primero el marco, Hoy, Contactos y Chats; después el resto.
4. **M4 · Retirar** lo de la tabla de «Retirar» y borrar los keyframes muertos.
5. **M5 · View Transitions** dentro del mismo documento: Preview, detrás de una bandera y con medición.

---

## 9. Criterios de aceptación medibles

**Movimiento en el panel**
1. Las 12 pantallas animan al entrar en cada navegación, no solo en la primera: `document.getAnimations().length > 0` a los 100 ms de navegar.
2. Ninguna pieza de entrada dura más de 240 ms. La cascada completa de una pantalla termina antes de los 400 ms. Las únicas que duran más (480 ms) son las barras y los anillos que se llenan con un dato; el medallón aprobado conserva sus 900 ms.
3. A los 600 ms, las animaciones vivas que quedan por pantalla son 4 o menos, y todas de la lista blanca del §5. Hoy hay entre 77 y 83 en el Cerebro y 51 en Jarvis.
4. Con la pestaña oculta: ninguna animación con `playState` en curso, y ningún cuadro de `requestAnimationFrame` en el Cerebro y la Oficina durante 2 s (medido con un contador).
5. Con `prefers-reduced-motion: reduce`: ninguna transformación animada, solo fundidos de hasta 120 ms. Las cifras y las barras aparecen en su valor final y el 3D queda quieto.
6. CLS de 0,00 en las 12 pantallas, en escritorio (1440 × 900) y en celular (390 × 844), medido con web-vitals en Playwright.
7. INP p75 de 200 ms o menos en pestañas, botones y filas.
8. Al tocar un enlace del panel, una señal visual (esqueleto o hilo dorado) aparece en 100 ms o menos en las 12 pantallas.
9. Control automático sobre el CSS: ningún keyframe nuevo anima width, height, top, left, margin, padding, filter, box-shadow ni background-position. La única excepción es el trazo de los anillos SVG.
10. `<Cifra>`: el valor que termina en pantalla es igual al de la base (prueba unitaria y comparación en la pantalla). Sin dato, muestra «—» y no anima.
11. Recorriendo con Tab las 12 pantallas, el 100 % de los elementos interactivos muestran el foco, y el anillo tiene contraste de 3:1 o más.
12. El texto tiene contraste AA (4,5:1 o más) en su estado final. Ningún estado se comunica solo con color.
13. Una búsqueda en el CSS activo no encuentra `#ff4f9a`, `#d9d4ff`, `--lima`, `--vv-rosa`, `.vv-neu-placa`, `vv-nube`, `jv-nube`, `czTitila` ni `czFlota`.
14. El CSS global crece como mucho 4 kB gz netos y el JS de movimiento suma 4 kB gz o menos. No se agregan dependencias.
15. En el celular, ninguna barra flotante tapa contenido: se comprueba en las capturas de Laboratorio, Jarvis, Hoy y Contactos.

**Edificio**

16. `PLANTEL.length === 1001`. Los ids son únicos. Cada agente usa un puesto de `SECTORES`. Una prueba compara la función con la migración.
17. El gasto no cambia: con 1.001 agentes, el Director asigna por latido como mucho `tareasPorTurno` tareas, y el costo estimado por latido es el mismo que con 28 (prueba unitaria con los topes de `presupuesto.ts`).
18. La pantalla dice la verdad. Con un estado de prueba de N trabajando, hay exactamente N figuras tipeando. Sin tareas, ninguna tipea. Con la empresa apagada, no hay anillos encendidos.
19. Las 1.001 figuras andan a 55 cuadros por segundo o más en un escritorio medio (vista general) y a 30 o más en un celular medio (calidad baja).
   - La CPU usa hasta 4 ms por cuadro (p95).
   - Las llamadas de dibujo no pasan de 40, 80 y 120 (vista general, un piso, un ala).
   - La primera imagen 3D aparece hasta 2,5 s después de que la página queda libre.
20. No hay ningún texto dentro del lienzo. A la vez se ven como mucho 2 carteles HTML, más la insignia de «Para tu OK», y aparecen hasta 100 ms después de pasar el puntero.
21. Con la pestaña oculta o el lienzo fuera de pantalla, `gl.info.render.frame` no cambia durante 2 s.
22. El riel de pisos y la lista de agentes se manejan con el teclado, y la lista muestra los mismos agentes y estados que el 3D.

---

## 10. Fuentes de este documento

- **Código leído:**
  - CSS: `layout.tsx` (17 hojas globales, `estilo-2211.css` al final), `estilo-2211.css`, `motion.css`, `vivo.css`, `premium.css`, `panel-premium.css`, `mas-premium.css`.
  - Cerebro: `escena-cerebro.tsx`, `centro-cerebro.tsx`, `vista-animada.tsx` y sus CSS.
  - Oficina: `edificio-oficina.tsx`, `edificio-pisos-3d.tsx`, `edificio*.ts`, `empresa/organigrama.ts`, `empresa/presupuesto.ts`, `empresa/director.ts`, `sectores.ts`.
- **Historia:** `git log -p --since=2026-12-08` sobre `*.css` y `*.tsx`.
- **Producción (solo mirar, sin clics que manden, guarden, borren ni gasten):**
  - 13 capturas de escritorio y 12 de celular en `/tmp/claude-0/s/878404469417/scratchpad/diseno/antes/` (Salud no cargó en el celular). Algunas tienen datos de prospectos: no salen de esa carpeta.
  - Los tiempos de carga y el conteo de animaciones salen de esa misma pasada.
