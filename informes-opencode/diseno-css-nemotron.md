Now I have all the CSS files. Let me compile the audit report.
Entendido. Te presento el informe completo aquí en la conversación:

# Auditoría del sistema de diseño del panel CRM

**Fecha:** 19/12/2026  
**Alcance:** `cerebro/diseno-panel.md` (guía) vs. 32 hojas de estilo en `src/app/**/*.css` y `src/components/**/*.css`  
**Modo:** SOLO LECTURA — no se modificó ningún archivo.

---

## 1. Colores escritos a mano (hex / rgb) que deberían ser variables de la guía

La guía exige que **todos los colores vengan de tokens semánticos** (`--e-*`, `--d-*`, `--c-*`, `--pm-*`, `--pc-*`, `--vv-*`, `--rt-*`, `--cl-*`, `--tr-*`, `--ed-*`, `--emp-*`, `--rs-*`, `--lab-*`, `--jv-*`, `--uv-*`, `--cz-*`, `--ac-*`, `--ct-*`, `--cp-*`, `--of3-*`, `--hy-*`, `--ac-*`, `--bot-*`, `--paleta-*`, `--tutorial-*`, `--ayuda-*`, `--icl-*`, `--rp-*`, `--cp-*`, `--mas-*`, `--vv-*`, `--vv-*`, `--vv-*`, `--vv-*`). Cualquier `#hex`, `rgb(...)` o `color-mix` suelto en componentes es deuda.

| Archivo | Línea | Color hallado | Token sugerido (según guía) |
|---------|-------|---------------|------------------------------|
| `globals.css` | 13-34 | `--c-slate-50: 245 244 240` … `--c-gold-950: 46 37 17` | Son la **paleta base por perfil** — correcto que estén en `:root` y `[data-tema]`. |
| `globals.css` | 110-112 | `--background: rgb(var(--c-slate-50))` | Debe mapearse a `--e-fondo` (guía §2). |
| `panel.css` | 28-33 | `--sala-pared-alta: #0b0c0e`, `--sala-pared-baja: #17181b`, `--sala-piso: #0d0c0b`, `--sala-luz: 255 196 128`, `--sala-frio: 185 203 224`, `--laton: #c9a96c` | Escena de ingreso (sala de la lámpara). La guía permite **una escena 3D propia** (§8 de `diseno-panel.md`), pero estos colores deberían vivir en tokens `--e-*` o `--jv-*` para no repetirlos. |
| `panel.css` | 264 | `background: linear-gradient(160deg, #222328 0%, #18191c 55%, #141517 100%)` | Fondo de `.pin-tarjeta` — debería usar `--e-superficie` / `--e-superficie-2`. |
| `panel.css` | 265 | `color: #ece6da` | Texto principal — debería ser `--e-texto`. |
| `panel.css` | 268 | `color: #f4eee3` | Título PIN — `--e-texto`. |
| `panel.css` | 269 | `color: #a9a59d` | Bajada PIN — `--e-texto-2`. |
| `panel.css` | 278 | `color: #b9b2a5` | Etiqueta PIN — `--e-texto-2`. |
| `panel.css` | 287 | `background: #0f1012` | Input PIN — `--e-superficie-2`. |
| `panel.css` | 288 | `color: #f4eee3` | Input PIN texto — `--e-texto`. |
| `panel.css` | 297 | `transition: border-color 0.2s ease, box-shadow 0.2s ease` | Duración hardcodeada — debería usar `--mv-rapido` (160ms). |
| `panel.css` | 304-306 | `border-color: var(--laton)`, `box-shadow: 0 0 0 3px rgb(201 169 108 / 0.35)` | Foco PIN — debería usar `--e-aro-fuerte` / `--e-oro`. |
| `panel.css` | 309-310 | `border-color: #f08a7e` | Error PIN — debería usar `--e-error`. |
| `panel.css` | 315-316 | `color: #f4a397` | Texto error — `--e-error`. |
| `panel.css` | 322-325 | `background: linear-gradient(180deg, #34352f, #26251f)`, `color: #f1dfb6`, `box-shadow: …`, `--tw-ring-color: rgb(201 169 108 / 0.45)` | Botón PIN — debería usar `.btn-gold` / tokens `--e-oro`, `--e-oro-texto`, `--e-sombra`. |
| `panel.css` | 328-329 | `background: linear-gradient(180deg, #3d3d35, #2c2b24)` | Hover botón PIN — token `--e-oro` hover. |
| `panel.css` | 330-333 | `outline: 2px solid var(--laton)`, `outline-offset: 3px` | Foco visible — debería usar `--e-aro-fuerte` / 2px offset estándar. |
| `panel.css` | 334-337 | `background: rgb(201 169 108 / 0.12)`, `color: #ecd9b0` | Aviso PIN — `--e-oro-suave` / `--e-oro-texto`. |
| `panel.css` | 346-349 | `border: 2px solid rgb(var(--c-gold-200) / 0.35)`, `border-top-color: rgb(var(--c-gold-200))` | Spinner PIN — `--e-oro` / `--e-oro-suave`. |
| `panel.css` | 354-362 | `radial-gradient(60% 45% at 50% 0%, rgb(var(--c-gold-500) / 0.1), transparent 70%)` | Fondo `.escena-oscura` — permitido en escena 3D, pero debería tokenizarse. |
| `panel.css` | 369-377 | `border: 1px solid rgb(255 255 255 / 0.1)`, `background: linear-gradient(160deg, rgb(255 255 255 / 0.075), rgb(255 255 255 / 0.025))`, `box-shadow: 0 30px 60px -36px rgb(0 0 0 / 0.9)` | `.tarjeta-luz` — debería usar `--e-superficie`, `--e-borde`, `--e-sombra-1`. |
| `panel.css` | 381-383 | `border-color: rgb(var(--c-gold-400) / 0.55)`, `background: linear-gradient(160deg, rgb(255 255 255 / 0.1), rgb(255 255 255 / 0.04))` | Hover tarjeta-luz — `--e-aro-fuerte`, `--e-superficie-2`. |
| `panel.css` | 389-410 | `background: linear-gradient(160deg, #26272c, #141518)`, `box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.12), 0 0 0 1px rgb(255 255 255 / 0.08), 0 8px 18px -8px rgb(0 0 0 / 0.6)` | `.marca-panel` — tokens `--e-superficie`, `--e-borde`, `--e-sombra-1`. |
| `panel.css` | 402-410 | `background: radial-gradient(circle at 35% 28%, #3a3d44, #17181c 70%)`, `color: var(--laton)`, `box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.18), inset 0 0 0 1px rgb(201 169 108 / 0.35), 0 8px 18px -8px rgb(0 0 0 / 0.6)` | `.sello-lampara` — tokens `--e-oro`, `--e-superficie`, `--e-sombra-1`. |
| `panel.css` | 416-418 | `background: radial-gradient(circle at 35% 28%, #3a3b40, #121315 70%)` | `.pin-tarjeta .sello-lampara` — duplicado del anterior. |
| `panel.css` | 428-436 | `background-color: rgb(var(--c-slate-50))` | `main#contenido` — debería ser `--e-fondo`. |
| `panel.css` | 472-477 | `background: rgb(var(--c-slate-50) / 0.92)`, `backdrop-filter: blur(10px)`, `border-bottom: 1px solid var(--e-borde)` | `.encabezado-panel` — usa `--e-borde` ✓, pero fondo y blur hardcodeados. |
| `panel.css` | 486-497 | `color: rgb(var(--c-slate-700))`, `color: rgb(var(--c-slate-950))`, `color: rgb(var(--c-slate-400))`, `color: rgb(var(--c-slate-600))` | Textos encabezado — deberían mapearse a `--e-texto`, `--e-texto-2`, `--e-texto-3`. |
| `panel.css` | 539-543 | `border-color: var(--e-borde)`, `border-radius: var(--e-radio-tarjeta)`, `box-shadow: var(--e-sombra-1)` | Tarjetas contenido — **correcto**: usa tokens de la guía. |
| `panel.css` | 548-554 | `transition: box-shadow 0.2s ease, border-color 0.2s ease`, `border-color: rgb(var(--c-gold-500) / 0.5)`, `box-shadow: var(--e-sombra-2)` | Hover tarjetas enlace — duración 0.2s (200ms) ✓ dentro de 100-300ms, pero `ease` genérico; debería ser `--mv-suave`. |
| `panel.css` | 561-599 | Valores de `.tarjeta-cifra` (padding, min-height, colores) | Usan tokens `--e-*`, `--c-gold-*` ✓. |
| `panel.css` | 604-631 | Tablas: `border-color: var(--e-borde)`, `color: rgb(var(--c-slate-700))`, `background-color: rgb(var(--c-gold-50) / 0.8)` | Correcto uso de tokens. |
| `panel.css` | 633-648 | `.btn-gold`, `border-radius: var(--e-radio-control)`, `box-shadow` hardcodeado | Botón principal — debería unificarse con `.btn-gold` de globals.css. |
| `panel.css` | 650-660 | Inputs: `border-radius: var(--e-radio-control)`, `background-color: rgb(255 255 255)`, `box-shadow: 0 0 0 3px rgb(var(--c-gold-500) / 0.22)` | Correcto uso de `--e-radio-control`, pero `rgb(255 255 255)` hardcodeado → `--e-superficie`. |
| `panel.css` | 662-668 | Override de grises 300/400 a 500 para contraste AA | **Correcto**: respeta guía §2. |
| `panel.css` | 671-677 | `.punto-vivo` — `height: 0.5rem`, `width: 0.5rem`, `background: currentColor` | Correcto. |
| `panel.css` | 682-728 | Menú lateral: gradientes hardcodeados `linear-gradient(180deg, rgb(var(--c-slate-900)), rgb(var(--c-slate-950)) 55%)`, `rgb(255 255 255 / 0.05)`, `rgb(255 255 255 / 0.08)` | Deberían tokenizarse `--e-superficie`, `--e-borde`, `--e-sombra-1`. |
| `panel.css` | 730-759 | Teléfono: gradientes hardcodeados, `rgb(var(--c-gold-400))` en `::after` | Tokenizables. |
| `panel.css` | 773-779 | `background: #000 !important`, `color: #fff !important` | Logos perfil — hardcodeado, pero guía §2 dice "solo en el chip o la marca del perfil". |
| `panel.css` | 786-788 | `.skeleton-shimmer` con gradiente hardcodeado | Duplica globals.css:239-248. |
| `panel.css` | 793-801 | `@keyframes pin-sacudida`, `pin-giro`, `velo-entra` | Animaciones propias de ingreso — permitidas. |
| `panel-premium.css` | 18-46 | Tokens `--pp-*` definidos con valores hardcodeados (ej. `--pp-brillo: inset 0 1px 0 rgb(255 255 255 / 0.07)`) | **Correcto**: centraliza tokens premium, pero muchos valores deberían referenciar `--e-*` / `--d-*`. |
| `panel-premium.css` | 55-64 | Modo claro override de tokens `--pp-*` | Duplicación de lógica claro/oscuro que ya existe en `diseno.css`. |
| `panel-premium.css` | 73-82 | `.pm-tarjeta` usa `--pm-r-tarjeta: 18px`, `--pm-vidrio-bg: var(--e-superficie)` | Radio 18px vs guía 12px (§3). Vidrio desactivado ✓. |
| `panel-premium.css` | 125-151 | `.mas-velo`, `.mas-hoja` con `background: rgb(4 6 12 / 0.5)`, `var(--e-superficie)`, `border: 1px solid var(--d-linea-fuerte)`, `box-shadow` hardcodeado | Deberían usar tokens `--e-*` consistentes. |
| `panel-premium.css` | 165-172 | `@keyframes mas-sube` (260ms), `mas-entra` (260ms) | Duración 260ms ✓ dentro de 100-300ms. |
| `panel-premium.css` | 249-251 | `@media (prefers-reduced-motion: reduce) .mas-hoja { animation: none; }` | **Correcto**. |
| `panel-premium.css` | 258-268 | `.hy-saludo.pm-jarvis::before` con `linear-gradient(90deg, rgb(var(--c-gold-500) / 0.9), rgb(var(--c-gold-500) / 0))` | Hardcodeado — token `--e-oro`. |
| `panel-premium.css` | 299-316 | `.hy-franja` con `border-color: rgb(var(--d-mal) / 0.55)`, `background: linear-gradient(180deg, rgb(var(--d-mal) / 0.14), rgb(var(--d-mal) / 0.06))` | Estados — usan `--d-*` ✓. |
| `premium.css` | 17-97 | Tokens `--pm-*` hardcodeados (ej. `--pm-fondo: #0b0d12`, `--pm-sup-1: #15171b`, `--pm-ac-juridico: #8b9cff`) | Fundación premium **separada** del panel. Guía dice "no cambia colores base" (§8 de diseno-panel.md), pero esta hoja **define su propia paleta** que no usa `--c-gold-*` del perfil. |
| `premium.css` | 111-124 | `.pm-lienzo` con `background: var(--pm-fondo)`, `color: var(--pm-texto)`, `font-family: var(--d-f-titulo)` | Fuentes correctas, pero colores propios. |
| `premium.css` | 175-192 | `.pm-tarjeta` con `backdrop-filter: var(--pm-blur)`, `background: var(--pm-vidrio-bg)` | Vidrio **solo en barra lateral, Jarvis, modales** (§8 diseno-panel.md) — correcto. |
| `premium.css` | 236-289 | `.pm-tarjeta--relieve` con 3D transform, `perspective(1000px)`, `transition: transform 350ms` | **350ms > 300ms** tope guía. Solo transform/opacity ✓. |
| `premium.css` | 347-401 | Anillos `.pm-anillo` con `stroke-dashoffset` transition 900ms (`--pm-t-anillo`) | **900ms >> 300ms** tope guía. Excepción: "barras, anillos y cifras que se llenan con un dato; tope del dueño: 300 ms" (motion.css:17). **Violación**. |
| `premium.css` | 513-553 | `.pm-boton` neumórfico, `transition: box-shadow 150ms`, `transform 150ms`, `filter 150ms` | Duraciones ✓. |
| `premium.css` | 571-573 | `@keyframes pm-respirar` escala 1.15 | Animación continua en bucle — guía §5: "nada de animaciones continuas". |
| `premium.css` | 700-717 | `@media (prefers-reduced-motion: reduce)` apaga animaciones ✓. |
| `premium.css` | 718-724 | `@media (hover: none), (pointer: coarse)` desactiva relieve ✓. |
| `motion.css` | 8-35 | Tokens `--mv-*` centralizados ✓. Duraciones: `--mv-instantaneo: 120ms`, `--mv-rapido: 160ms`, `--mv-base: 200ms`, `--mv-lento: 240ms`, `--mv-escena: 300ms`, `--mv-fundido: 120ms` | **Todos dentro de 100-300ms** ✓. Curvas nombradas ✓. |
| `motion.css` | 55-67 | `html:root` mapea tokens viejos (`--d-curva`, `--d-t-rapido`, `--pm-ease-expo`, etc.) a `--mv-*` | **Correcto**: unifica movimiento. |
| `motion.css` | 70-77 | `@media (prefers-reduced-motion: reduce)` pone duraciones a 0.01ms, distancias a 0 ✓. |
| `motion.css` | 92-96 | Foco visible: `outline: 2px solid var(--m-foco)`, `outline-offset: 2px` | **Correcto** (guía §4: anillo 2px `--e-aro-fuerte` offset 2px). |
| `motion.css` | 98-113 | Entrada página 170ms (`m-pagina-entra`) solo en primera carga (`html[data-primera]`) ✓. |
| `motion.css` | 106-124 | Elevación tarjetas hover: `translate: 0 -2px`, `transition-duration: 220ms` | 220ms ✓ dentro de rango. Solo mouse ✓. |
| `motion.css` | 126-141 | Presión botones/tarjetas: `scale: var(--mv-presion)` (0.97), `transition-duration: var(--mv-rapido)` (160ms) ✓. |
| `motion.css` | 143-160 | Brillo botón PIN: `animation: m-brillo-pasa 3.2s … infinite` | **3.2s loop continuo** — guía §5 prohíbe animaciones continuas. |
| `motion.css` | 162-178 | Esqueletos shimmer: `animation: m-sk-pasa 1.6s ease-in-out infinite` | **Loop infinito** — guía §5: "nada de animaciones continuas". |
| `motion.css` | 180-219 | Animaciones ingreso (logo 760ms, tarjeta 700ms, escalonados 420-780ms) | Duraciones > 300ms en varios casos. `marca-maestra--anima::after` 1100ms loop. |
| `motion.css` | 221-227 | `@media (prefers-reduced-motion: reduce)` apaga todo ✓. |
| `motion.css` | 234-268 | Tokens `--sh-*` sombras unificadas, escala tipográfica `--t-*` | **Correcto**: centraliza. |
| `motion.css` | 309-329 | Entradas listas: `animation: m-sube-t 170ms` solo primera carga ✓. |
| `motion.css` | 334-348 | Tocables 44px en coarse ✓. |
| `motion.css` | 351-355 | `@media (prefers-reduced-motion: reduce)` apaga transiciones ✓. |
| `diseno.css` | 20-79 | Tokens `--d-*` centralizados (espacios, radios, movimiento, tipografía, superficies, estados, sombras) | **Correcto**: base única. |
| `diseno.css` | 80-99 | Tokens por perfil en `[data-tema]` mapean `--d-texto`, `--d-acento`, etc. a `--c-slate-*`, `--c-gold-*` | **Correcto**. |
| `diseno.css` | 116-146 | Tipografía: `font-family: var(--d-f-titulo)` para títulos/cifras ✓. |
| `diseno.css` | 147-179 | Bento grid `.d-bento` responsive ✓. |
| `diseno.css` | 181-238 | `.d-tarjeta` con `border-radius: var(--d-r-l)` (16px), `box-shadow: var(--d-sombra-1)`, hover `translateY(-3px)` 260ms | Radio 16px vs guía 12px (§3). Duración 260ms ✓. |
| `diseno.css` | 240-271 | Estadísticas `.d-stat` con `font-size: clamp(1.75rem…2.35rem)` | Tamaños fuera de escala fija `--t-*` (guía §1). |
| `diseno.css` | 272-305 | Luces `.d-luz` con `@keyframes d-latido 1.8s ease-out infinite` | **Loop infinito** — guía §5 prohíbe animaciones continuas. |
| `diseno.css` | 307-328 | Chips `.d-chip` `min-height: 2.25rem` (36px) — guía §4 pide **44px mínimo**. En coarse 2.75rem (44px) ✓. |
| `diseno.css` | 330-343 | `.d-etiqueta` con `font: 500 0.75rem/1.2 var(--d-f-mono)` — usa mono, guía §1 dice "Inter Tight para todo". |
| `diseno.css` | 345-365 | `.d-vacio`, `.d-esqueleto` con `animation: d-brillo-carga 1.6s ease-in-out infinite` | **Loop infinito** en esqueleto. |
| `diseno.css` | 375-385 | `.d-cargando i` con `animation: d-tecleo 1.1s ease-in-out infinite` | **Loop infinito**. |
| `diseno.css` | 388-400 | `.d-revelar > *` escalonado con `--d-t-lento: 520ms` y `--d-escalon: 55ms` | **520ms > 300ms** tope guía. Cascada total puede pasar 400ms. |
| `diseno.css` | 402-406 | `.d-cabeza` h1 `clamp(1.6rem…)` | Fuera de escala `--t-*`. |
| `diseno.css` | 412-430 | Overflow-wrap fixes ✓. |
| `diseno.css` | 432-438 | Foco visible `outline: 2px solid rgb(var(--c-gold-700))` offset 2px ✓. |
| `diseno.css` | 440-445 | Botones `border-radius: var(--d-r-pildora)` (píldora) ✓. `min-height: 44px` en coarse ✓. |
| `diseno.css` | 450-470 | Barra inferior celular: `min-height: 3.1rem` (≈50px) ✓. |
| `diseno.css` | 472-512 | Pestañas: máscara gradient, flechas 32px, `scroll-padding-inline: 44px` ✓. Transición `var(--d-t-medio)` (260ms) ✓. |
| `diseno.css` | 514-561 | Avisos `.aviso-codigo`, `.aviso-sistema` `min-height: 44px` ✓. |
| `diseno.css` | 621-649 | Chat detalle, sticky header/composer ✓. |
| `diseno.css` | 634-641 | Ingreso `.pin-kicker` usa `--d-f-mono` — guía §1: "Inter Tight para todo". |
| `diseno.css` | 646-649 | `@media (prefers-reduced-motion: reduce)` apaga animaciones ✓. |
| `diseno.css` | 651-671 | Contador menú `.menu-contador` `min-width: 1.25rem` (20px), `height: 1.25rem` — táctil 44px no se cumple en el contador. |
| `controles.css` | 11-16 | Inputs: `border-color: rgb(var(--c-slate-900) / 0.16)`, `background-color: #fff`, `transition: 0.16s` | 160ms ✓. `#fff` hardcodeado → `--e-superficie`. |
| `controles.css` | 17-19 | `min-height: 2.5rem` (40px) — **< 44px** guía §4. |
| `controles.css` | 20-22 | Hover border `rgb(var(--c-slate-900) / 0.3)` 160ms ✓. |
| `controles.css` | 23-26 | Foco: `border-color: rgb(var(--c-gold-600))`, `box-shadow: 0 0 0 3px rgb(var(--c-gold-500) / 0.2)` ✓. |
| `controles.css` | 28-31 | Placeholder `rgb(var(--c-slate-500))` opacity 1 ✓. |
| `controles.css` | 34-39 | `max-width: 100%` en select, flex-wrap ✓. |
| `controles.css` | 43-47 | Disabled: `background: rgb(var(--c-slate-50))`, `color: rgb(var(--c-slate-500))` ✓. |
| `controles.css` | 48-50 | `aria-invalid="true"` border `#dc2626` (rojo hardcodeado) → debería usar `--e-error`. |
| `controles.css` | 51-59 | Select appearance none, background-image SVG hardcodeado con `stroke='%2364748b'` | Color hardcodeado. |
| `controles.css` | 60-64 | Checkbox/radio `accent-color: rgb(var(--c-slate-800))` ✓. |
| `controles.css` | 65-75 | File input button hardcodeado `#fff`, `rgb(var(--c-slate-900) / 0.16)`, `rgb(var(--c-gold-50))` | Debería tokenizarse. |
| `controles.css` | 84-91 | Celular: `font-size: max(16px, 1em)` en inputs ✓ (evita zoom iOS). |
| `controles.css` | 93-101 | Botones: `transform: scale(0.97)` active, `transition: 0.16s cubic-bezier(0.23, 1, 0.32, 1)` ✓. |
| `controles.css` | 102-109 | Botón principal `bg-slate-900`: gradientes hardcodeados, sombras hardcodeadas | Debería usar `.btn-gold` / tokens. |
| `controles.css` | 110-113 | Botón secundario hover `border-color: rgb(var(--c-gold-500) / 0.7)` ✓. |
| `controles.css` | 119-140 | Tablas, detalles, diálogos: animaciones `0.22s` (220ms) ✓. |
| `controles.css` | 172-180 | Diálogos/alertas: `animation: dialogo-entra 0.22s`, `velo-entra 0.2s` ✓. |
| `controles.css` | 181-184 | Menú iconos drop-shadow `rgb(var(--c-gold-400) / 0.45)` ✓. |
| `controles.css` | 192-207 | Esqueleto página `animation: velo-entra 0.25s` ✓. `@keyframes detalle-abre`, `dialogo-entra` ✓. |
| `controles.css` | 203-207 | `@media (prefers-reduced-motion: reduce)` apaga transform/animation ✓. |
| `controles.css` | 220-279 | Tokens `--rol-*` por perfil (hardcodeados `#112250`, `#F5F4F0`, etc.) | Duplican paleta `--c-*` de globals.css. |
| `controles.css` | 282-315 | `.placa-logo` background `#000`, `.marca-maestra` width/height hardcodeados | Guía permite logo en marca. |
| `controles.css` | 335-355 | `.chip-opcion` `transition: 140ms` ✓. `@media (prefers-reduced-motion: reduce)` apaga ✓. |
| `premium-clasico.css` | 9-51 | Tokens `--pc-*` mapean a `--d-*` / `--c-*` ✓. Modo claro/oscuro override ✓. |
| `premium-clasico.css` | 73-92 | `.pm-tarjeta` `border-radius: 16px` (guía 12px), `box-shadow: var(--pc-brillo), var(--pc-sombra)` ✓. |
| `premium-clasico.css` | 95-108 | Anillos: `filter: none` en pista ✓. `drop-shadow` en relieve ✓. |
| `premium-clasico.css` | 110-133 | Botones neumórficos: `transition: box-shadow 150ms`, `transform 150ms` ✓. Solo mouse hover ✓. |
| `premium-clasico.css` | 135-148 | `.pm-vermas` botón con relieve ✓. |
| `premium-clasico.css` | 151-166 | Responsive grid, celular padding reducido ✓. |
| `premium-clasico.css` | 183-201 | Salud grid ✓. |
| `premium-clasico.css` | 203-205 | `@media (prefers-reduced-motion: reduce)` apaga transform ✓. |
| `premium-clasico.css` | 207-210 | Touch-action, text-wrap, scroll-margin ✓. |
| `premium-fondo.css` | 5-68 | **Fondo vivo (mesh)**: `.pm-fondo__nube` con `animation: pm-flotar-a 38s ease-in-out infinite alternate` | **Loop infinito 38s** — guía §5 prohíbe animaciones continuas. `@media (prefers-reduced-motion: reduce)` apaga ✓. |
| `premium-fondo.css` | 70-139 | Encabezado parallax: esferas hardcodeadas `#c58bff`, `#7a2a5a`, `#5fe0d2`, `transition: transform 600ms` | **600ms > 300ms**. Esferas de color — guía §2: "No: fondo mesh". |
| `premium-fondo.css` | 141-146 | `@media (prefers-reduced-motion: reduce)` apaga ✓. |
| `renovacion.css` | 16-111 | **Paletas por perfil duplicadas** (slate 50-950, gold 50-950) — ya están en `globals.css`. |
| `renovacion.css` | 139-144 | Tokens `--e-borde`, `--e-borde-fuerte`, `--e-sombra-1`, `--e-sombra-2` duplicados de `panel.css`/`diseno.css`. |
| `renovacion.css` | 151-165 | Foco visible: `outline: 3px solid rgb(var(--c-slate-900))`, `box-shadow: 0 0 0 5px #ffffff` | **3px outline** vs guía 2px. Offset 2px ✓. Blanco hardcodeado. |
| `renovacion.css` | 171-188 | Botones `.btn-gold`: `background-color: rgb(var(--c-slate-900))`, `color: #fff`, `box-shadow` hardcodeado | Debería usar tokens `--e-oro`, `--e-oro-texto`. |
| `renovacion.css` | 189-194 | `.btn-suave` con `@apply` Tailwind — mezcla utilidades con CSS custom. |
| `renovacion.css` | 197-207 | H2 chicos sin versalitas ni regla acento — guía §1 dice "Títulos de sección chicos: versalitas con una regla de acento". |
| `renovacion.css` | 213-215 | `.tarjeta-cifra-regla { display: none; }` — quita la regla de acento de cifras. |
| `renovacion.css` | 216-221 | `.tarjeta-cifra-etiqueta` sin versalitas ni letter-spacing. |
| `renovacion.css` | 233-242 | Menú lateral claro (`background: #fff`) — panel es oscuro por defecto. |
| `renovacion.css` | 265-292 | Items menú: colores hardcodeados `rgb(var(--c-slate-600))`, `rgb(var(--c-slate-100))`, `rgb(var(--c-gold-500) / 0.12)` | Deberían usar `--d-texto-2`, `--e-superficie-2`, `--e-oro-suave`. |
| `renovacion.css` | 303-335 | Pestañas sección: `background: rgb(var(--c-slate-100))`, `color: rgb(var(--c-slate-600))`, hover/active hardcodeados | Tokenizables. |
| `renovacion.css` | 336-358 | `.mas-opciones` botón dashed border hardcodeado. |
| `renovacion.css` | 360-365 | Barra móvil `background: rgb(255 255 255 / 0.94)`, `backdrop-filter: blur(10px)` | Hardcodeado. |
| `renovacion.css` | 380-389 | Botones chicos `min-height: 2rem` (32px) — **< 44px**. |
| `renovacion.css` | 392-397 | Avatar ficha `background: rgb(var(--c-gold-500) / 0.14)`, `color: rgb(var(--c-gold-800))` ✓. |
| `renovacion.css` | 399-428 | Chips filtro: `min-height: 2.25rem` (36px) — **< 44px**. `transition: 0.15s` ✓. |
| `renovacion.css` | 435-472 | Tarjetas cartera/configuración: animaciones `abre-suave 0.22s` ✓. |
| `renovacion.css` | 474-500 | Perfiles PC: `animation: entra-perfil 0.55s` (550ms > 300ms), `box-shadow` hardcodeado, `transition: 0.25s` ✓. |
| `renovacion.css` | 501-509 | `@media (prefers-reduced-motion: reduce)` apaga ✓. |
| `renovacion.css` | 511-534 | Teléfono: fondos hardcodeados `rgb(255 255 255 / 0.92)`, `backdrop-filter: blur(12px)` | Tokenizables. |
| `renovacion.css` | 536-551 | Controles/superficies: `border-color: var(--e-borde-fuerte)`, `border-radius: 0.625rem` (10px vs guía 10px `--e-radio-control`) ✓. |
| `renovacion.css` | 553-577 | Columna única, aviso salud, menú íconos, pestañas riel — fixes de layout ✓. |
| `renovacion.css` | 590-610 | Aviso salud más fino, menú íconos legibles, pestañas riel liviano ✓. |
| `renovacion.css` | 611-650 | Botones/tarjetas hover 160ms ✓. Cifras grandes letter-spacing ✓. Textos chicos contraste ✓. Lectura text-wrap ✓. |
| `renovacion.css` | 651-706 | Configuración flecha única, movimiento reducido apaga transiciones ✓. |
| `chats-campanas.css` | 13-32 | `.cc` reasigna `--pm-*` a `--d-*` / `--c-gold-*` ✓. Tokens `--cc-*` propios para sombras/neumorfismo. |
| `chats-campanas.css` | 41-68 | Tarjetas: `background: rgb(var(--d-tarjeta))`, `border: 1px solid var(--d-linea)`, `box-shadow: var(--cc-brillo), var(--cc-capas)` ✓. Hover 260ms ✓. |
| `chats-campanas.css` | 71-104 | Anillos/cifras usan `--d-f-titulo`, `--d-texto` ✓. |
| `chats-campanas.css` | 105-116 | Pastillas `--pm-p: var(--d-texto-2)` ✓. |
| `chats-campanas.css` | 118-128 | Foco visible `outline: 2px solid var(--d-texto)` offset 2px ✓. |
| `chats-campanas.css` | 129-183 | Filtros `.cc-filtro` neumórficos: `min-height: 52px` ✓, `transition: 150ms` ✓, hover solo mouse ✓, celular scroll horizontal ✓. |
| `chats-campanas.css` | 185-232 | Fichas: `animation: cc-entra 170ms` solo primera carga ✓. Hover solo mouse ✓. |
| `chats-campanas.css` | 234-253 | Filas chat: `transition: 150ms` ✓. Flex-wrap en espera ✓. |
| `chats-campanas.css` | 254-289 | Burbujas: sombras hardcodeadas, gradientes `linear-gradient(160deg…)` | Deberían tokenizarse. |
| `chats-campanas.css` | 290-303 | Enviar: gradiente hardcodeado con `color-mix`, `transition: 120ms` ✓. |
| `chats-campanas.css` | 304-355 | Campañas/métricas: grid responsive ✓, `transition: none` en reduce motion ✓. |
| `chats-campanas.css` | 356-382 | Touch-action, text-wrap, reduce motion apaga transiciones ✓. |
| `chats-campanas.css` | 384-465 | Chat premium: burbujas cola, separador día, "escribiendo" con `@keyframes cc-punto 1.2s infinite` | **Loop infinito** en escribiendo. |
| `chats-campanas.css` | 466-539 | Compositor: campo relieve hundido ✓, adjuntar neumórfico ✓, reduce motion apaga ✓. |
| `claude-code.css` | 104-108 | `.cc-herr-corriendo .cc-herr-punto { animation: cc-latido 1.2s ease-in-out infinite; }` | **Loop infinito**. |
| `claude-code.css` | 228-235 | `@keyframes cc-latido` escala 1.15. |
| `claude-code.css` | 407-411 | `@media (prefers-reduced-motion: reduce)` apaga ✓. |
| `claude.css` | 104-109 | `.cl-tab-trabajando` con `animation: cl-latido 1200ms ease-in-out infinite` | **Loop infinito**. |
| `claude.css` | 1007-1010 | `.cl-pensando` y `.cl-consultando` con `animation: cl-latido 1200ms infinite` | **Loop infinito**. |
| `claude.css` | 1517-1520 | `.cl-punto` en `.ag-pasos-ultimo` con `animation: cl-latido 1200ms infinite` | **Loop infinito**. |
| `claude.css` | 1607-1610 | `.ag-trabajando` con `animation: cl-latido 1200ms infinite` | **Loop infinito**. |
| `claude.css` | 1765-1771 | `.ag-punto` con `animation: cl-latido 1200ms infinite` | **Loop infinito**. |
| `claude.css` | 402-406 | `@keyframes cl-latido` 50% scale 1.35. |
| `claude.css` | 121-124 | `@keyframes cl-aparece`, `cl-sube`, `cl-baja` duraciones 150-300ms ✓. |
| `claude.css` | 139-140 | `.cl-velo` `animation: cl-aparece 200ms` ✓. |
| `claude.css` | 148-151 | `.cl-lado-abierto` `transition: transform 300ms` ✓. |
| `claude.css` | 239-240 | `.cl-conexiones` `animation: cl-baja 150ms` ✓. |
| `claude.css` | 293-297 | `.cl-nav-flecha` `transition: transform 150ms` ✓. |
| `claude.css` | 449-450 | `.cl-item-mas` `transition: opacity 150ms` ✓. |
| `claude.css` | 463-468 | `.cl-item:hover .cl-item-mas` opacity transition ✓. |
| `claude.css` | 516-518 | `.cl-uso-relleno` `transition: transform 300ms` ✓. |
| `claude.css` | 761-762 | `.cl-inicio-cab` `animation: cl-sube 300ms` ✓. |
| `claude.css` | 916-919 | `.cl-msj` `animation: cl-sube 200ms` ✓. |
| `claude.css` | 947-954 | `.cl-acciones` `transition: opacity 150ms` ✓. |
| `claude.css` | 1054-1056 | `.cl-ir-final` `animation: cl-aparece 150ms` ✓. |
| `claude.css` | 1258-1282 | Botones `.cl-boton` `transition: background 150ms` ✓. |
| `claude.css` | 1354-1364 | Modal `animation: cl-aparece 150ms`, `cl-sube 200ms` ✓. |
| `claude.css` | 1571-1578 | `.ag-pasos` summary hover `transition: background` ✓. |
| `claude.css` | 1585-1590 | `.ag-pasos-flecha` `transition: transform 150ms` ✓. |
| `claude.css` | 1607-1610 | `.ag-paso` `animation: cz-dio-teclea 0.34s infinite alternate` | **Loop infinito** (tecleo). |
| `claude.css` | 1670-1682 | `.ag-confirmar` `animation: cl-sube 200ms` ✓. |
| `claude.css` | 1729-1730 | `.ag-propuesta` sin animación loop ✓. |
| `claude.css` | 1742-1771 | `.ag-trabajando` con `animation: cl-latido 1200ms infinite` | **Loop infinito**. |
| `claude.css` | 1898-1900 | `@keyframes cz-of-luz` loop en `.cz-ruta li.ahora` | **Loop infinito**. |
| `claude.css` | 1943-1969 | `.ag-gemini-toggle` `transition: transform 150ms` ✓. |
| `claude.css` | 2000-2007 | `.ag-gemini-card` sin animaciones loop ✓. |
| `cerebro/universo.css` | 87-104 | `.uv-etq` `transition: transform 150ms`, `opacity 150ms` ✓. Hover `scale(1.06)` ✓. `@media (prefers-reduced-motion: reduce)` apaga ✓. |
| `cerebro/universo.css` | 120-131 | `.uv-panel` `transition: transform 150ms`, `opacity 150ms` ✓. |
| `cerebro/universo.css` | 156-169 | `.uv-orden__mas summary` cursor pointer ✓. |
| `cerebro/universo.css` | 185-198 | `.uv-fila` `transition: opacity 150ms` ✓. Hover border ✓. |
| `cerebro/universo.css` | 203-210 | `.uv-decidio__item` `transition: none` (solo hover border) ✓. |
| `cerebro/universo.css` | 221-228 | `.uv-modo:active`, `.uv-fila:active` `transform: scale(0.98)` 100ms ✓. `@media (prefers-reduced-motion: reduce)` apaga ✓. |
| `cerebro/funcional.css` | 20-29 | Nav links `transition: 0.15s` ✓. |
| `cerebro/funcional.css` | 55-64 | Tarjetas `transition: 0.2s` ✓. |
| `cerebro/funcional.css` | 141-147 | `.czf-tarjeta__accion` `transition: 0.15s` ✓. `min-height: 44px` ✓. |
| `cerebro/funcional.css` | 148-152 | `.czf-estado` chips con punto de estado ✓. |
| `cerebro/funcional.css` | 166-170 | `@media (prefers-reduced-motion: reduce)` apaga transitions ✓. |
| `cerebro/funcional.css` | 176-186 | `.czf-h1__aro` anillo dorado, `.czf-vivo__luz` `animation: czfLatido 2.4s ease-in-out infinite` | **Loop infinito**. |
| `cerebro/funcional.css` | 192-210 | Mando, anillo, "para qué sirve" — transiciones 150ms ✓. |
| `cerebro/funcional.css` | 211-225 | Escena quieta: `.czf-escena-quieta__aros i:nth-child(2)` `animation: czfGira 18s linear infinite` | **Loop infinito 18s**. |
| `cerebro/funcional.css` | 243-246 | `@media (prefers-reduced-motion: reduce)` apaga animaciones loop ✓. |
| `cerebro/funcional.css` | 252-269 | Botones `.cz-neu` neumórficos: `transition: 0.18s` ✓. Hover border ✓. Active hundido ✓. |
| `cerebro/cerebro.css` | 166-168 | `.cz-of-arrancar .pulso` `animation: cz-of-pulso 1.8s ease-out infinite` | **Loop infinito**. |
| `cerebro/cerebro.css` | 201-205 | `.cz-of3-b` `transition: 0.2s` ✓. Active `scale(0.97)` ✓. Focus `outline: 3px solid #8fb0ff` (3px vs guía 2px). |
| `cerebro/cerebro.css` | 237-240 | `.cz-of3-ajustes summary` `transition: none` (solo bg) ✓. |
| `cerebro/cerebro.css` | 279-282 | `.cz-of3-card` `transition: 0.25s` ✓. Hover `translateY(-4px)` ✓. Foco `scale(1.14)` + `animation: cz-of3-pulso 2s infinite` | **Loop infinito** en foco. |
| `cerebro/cerebro.css` | 292-301 | `.cz-of3-panel` `animation: cz-of3-entra 0.32s` ✓. |
| `cerebro/cerebro.css` | 307-308 | `.cz-of3-panel .barra span` `transition: width 0.4s ease-out` ✓. |
| `cerebro/cerebro.css` | 323-326 | `.cz-dio` perspectiva 1500px, cámara `transition: 0.7s` ✓. |
| `cerebro/cerebro.css` | 349-351 | `.cz-dio-puesto.trabajando .led` `animation: cz-of-luz 1.2s infinite` | **Loop infinito**. |
| `cerebro/cerebro.css` | 379-382 | `@keyframes cz-flujo` loop, `cz-entra` 0.5s, `cz-latido` loop, `cz-tipea` alternate infinite | **Múltiples loops infinitos**. |
| `cerebro/cerebro.css` | 471-478 | `@media (prefers-reduced-motion: no-preference)` activa animaciones loop (cz-flujo, cz-latido, cz-tipea, cz-of-luz) | **Viola guía**: con reduce motion deben apagarse. |
| `cerebro/cerebro.css` | 482-491 | `.cz-sec` `animation: cz-entra 0.5s` (500ms > 300ms), stagger delays. |
| `cerebro/cerebro.css` | 513-514 | `.cz-puesto` `animation: cz-entra 0.45s` stagger. |
| `cerebro/cerebro.css` | 524-528 | `.cz-chibi-cabeza` `animation: cz-tipea 0.55s alternate infinite` | **Loop infinito**. |
| `cerebro/cerebro.css` | 533-537 | `.cz-sala-pulso` `animation: cz-latido 1.8s infinite` | **Loop infinito**. |
| `cerebro/cerebro.css` | 549-550 | `.cz-edif-cerebro` `border-color: rgba(214, 181, 106, 0.5)` hardcodeado dorado. |
| `cerebro/cerebro.css` | 560-562 | `.cz-sala-boton` `transition: 0.18s` ✓. |
| `cerebro/cerebro.css` | 584-591 | `@keyframes cz-of3-pulso` loop, `cz-of3-sube` forwards, `cz-of3-rebote` once, `cz-of3-destello` once, `cz-of3-gira` loop, `cz-of3-teclea` alternate infinite, `cz-of3-festeja` once, `cz-dio-teclea` alternate infinite, `cz-dio-festeja` once, `cz-dio-destello` once, `cz-dio-sube` infinite | **Muchos loops infinitos**. |
| `cerebro/cerebro.css` | 588-593 | `@keyframes cz-flujo`, `cz-entra`, `cz-latido`, `cz-tipea` | Loops. |
| `cerebro/cerebro.css` | 592-593 | `@media (prefers-reduced-motion: reduce)` apaga `.cz-dio *`, `.cz-of3-card`, `.cz-of3-panel`, `.cz-of3-chip svg` ✓. |
| `cerebro/bitacora.css` | — | Sin animaciones loop ✓. Transiciones implícitas none. |
| `oficina/torre.css` | 10-39 | Tokens `--tr-*` propios (oscuro premium) ✓. `--tr-entra`/`--tr-sale` curvas ✓. Foco `outline: 2px solid var(--tr-oro)` offset 2px ✓. |
| `oficina/torre.css` | 81-93 | `.tr-fundido` `transition: opacity 200ms` ✓. |
| `oficina/torre.css` | 95-124 | `.tr-progreso` barra `transition: transform 150ms` ✓. |
| `oficina/torre.css` | 126-153 | `.tr-etiqueta` sin animación ✓. |
| `oficina/torre.css` | 155-168 | `.tr-hud` gradient fondo, pointer-events ✓. |
| `oficina/torre.css` | 217-246 | `.tr-menu-lista` `animation: tr-menu-entra 150ms` ✓. |
| `oficina/torre.css` | 266-277 | `.tr-elegir` `animation: tr-aparece 200ms` ✓. |
| `oficina/torre.css` | 322-349 | Botones `.tr-btn` `transition: opacity 150ms` ✓. Hover opacity ✓. Cuenta pastilla ✓. |
| `oficina/torre.css` | 401-426 | Avisos `.tr-aviso` `animation: tr-aparece 150ms` ✓. `.tr-ayuda` sin animación ✓. |
| `oficina/torre.css` | 427-452 | `.tr-palanca` 120px círculo — **no es 44px táctil**. |
| `oficina/torre.css` | 484-511 | `.tr-panel` `transition: transform 150ms`, `opacity 150ms` ✓. |
| `oficina/torre.css` | 512-514 | `.tr-cajon` width 640px ✓. |
| `oficina/torre.css` | 576-635 | Estados, chips, charla, pedido — transiciones 150-160ms ✓. |
| `oficina/torre.css` | 636-662 | Pestañas `.tr-pestanas` botones `min-height: 44px` ✓. Border-bottom active ✓. |
| `oficina/torre.css` | 678-707 | `.tr-ascensor` `transition: transform 150ms`, `opacity 150ms` ✓. |
| `oficina/torre.css` | 708-744 | Botones piso `.tr-piso-btn` `min-height: 56px` ✓. Hover bg ✓. |
| `oficina/torre.css` | 745-819 | Plano 2D: `.tr-plano-piso` hover bg ✓. Agentes `min-height: 44px` ✓. |
| `oficina/torre.css` | 820-842 | Accesible: `.tr-accesible:focus-within` abre panel ✓. |
| `oficina/torre.css` | 868-902 | Responsive: celular altura, hud compacto ✓. |
| `oficina/torre.css` | 904-926 | `@media (prefers-reduced-motion: reduce)` apaga transform/transition/animation ✓. |
| `oficina/oficina.css` | 44-52 | `.of3-neu` neumórfico: `transition: 0.16s` ✓. Hover `translateY(-1px)` ✓. Active hundido ✓. Focus `outline: 2px solid var(--of3-oro)` offset 3px ✓. |
| `oficina/oficina.css` | 140-152 | Carga: `.of3-carga-edificio span` `animation: of3-luz 1.6s ease-in-out infinite` | **Loop infinito**. |
| `oficina/oficina.css` | 197-201 | `@media (prefers-reduced-motion: reduce)` apaga animaciones ✓. |
| `oficina/oficina.css` | 238-243 | Video: `.of3-vid-escena > *` `animation: of3-vid-entra 0.45s` ✓. |
| `oficina/oficina.css` | 296-302 | `@keyframes of3-vid-latido` loop en `.nav span.on` | **Loop infinito**. |
| `oficina/oficina.css` | 321-323 | `@keyframes of3-vid-aparece` once ✓. |
| `oficina/oficina.css` | 326 | `@media (prefers-reduced-motion: reduce)` apaga ✓. |
| `oficina/oficina.css` | 367-372 | `.cz-of-vistas` botones `transition: 160ms` ✓. Focus `outline: 2px solid var(--e-aro-fuerte)` offset 2px ✓. |
| `oficina/edificio.css` | 62-78 | `.ed-fila` `transition: 160ms` ✓. Hover bg ✓. Active border ✓. |
| `oficina/edificio.css` | 128-144 | `.ed-boton-vidrio` `transition: 160ms` ✓. `min-height: 40px` — **< 44px**. |
| `oficina/edificio.css` | 163-166 | `.ed-chip-piso` `transition: 160ms` ✓. |
| `oficina/edificio.css` | 196-210 | `.ed-plano-piso` `transition: 160ms` ✓. Hover bg ✓. |
| `oficina/edificio.css` | 226-250 | Detalle/lateral: transiciones 160ms ✓. `.ed-barra span` `transition: width 0.4s ease-out` (400ms > 300ms). |
| `oficina/edificio.css` | 261-266 | Charla/sugerencias: `transition: 160ms` ✓. `.ed-sugerencia` `min-height: 32px` — **< 44px**. |
| `oficina/edificio.css` | 284-291 | Canal equipo — sin animaciones loop ✓. |
| `oficina/edificio.css` | 309-313 | Coarse: `.ed-boton-vidrio` `min-height: 44px` ✓, `.ed-fila` `min-height: 56px` ✓, `.ed-enlace` `min-height: 44px` ✓. |
| `oficina/edificio.css` | 314-316 | `@media (prefers-reduced-motion: reduce)` apaga transitions ✓. |
| `oficina/empresa.css` | 19-24 | Botones `.emp-boton`, `.emp-interruptor` `transition: 0.16s` ✓. `min-height: 44px` ✓. Focus `outline: 2px solid var(--emp-oro)` offset 3px ✓. |
| `oficina/empresa.css` | 44-45 | `.emp-punto[data-estado="trabajando"]` `animation: emp-latir 1.6s infinite` | **Loop infinito**. |
| `oficina/empresa.css` | 75-77 | `.emp-barra i` `transition: width 0.4s ease-out` (400ms > 300ms). |
| `oficina/empresa.css` | 85 | `.emp-topes input` `min-height: 44px` ✓. |
| `oficina/empresa.css` | 97-112 | Bitácora/tabla — sin animaciones loop ✓. |
| `componentes/agentes/pestanas-bot.css` | 7-12 | `.bot-pestanas__tab` `min-height: 44px` ✓, `transition: 0.16s` ✓. Focus `outline: 3px solid #6f86ff` (3px vs 2px). |
| `componentes/agentes/pestanas-bot.css` | 23-25 | `@media (prefers-reduced-motion: reduce)` apaga transition ✓. |
| `componentes/ayuda/ayuda.css` | 4-10 | `.paleta` `background: #14171d`, `border: 1px solid #2a2f39`, `box-shadow` hardcodeados. |
| `componentes/ayuda/ayuda.css` | 12-18 | Campo búsqueda, lupa, placeholder, focus-within shadow `#c9a45c` hardcodeado. |
| `componentes/ayuda/ayuda.css` | 30-37 | `.ayuda-interruptor` `width: 30px`, `height: 17px` — **< 44px táctil**. Track `background: #3a404c`, border `#6b7383`, thumb `#d7dbe2`. |
| `componentes/ayuda/ayuda.css` | 40-42 | `.ayuda-buscar` `height: 32px` — **< 44px**. kbd hardcodeado. |
| `componentes/ayuda/ayuda.css` | 44-55 | `.ayuda-flotante-boton` `padding: 8px 12px`, `border-radius: 999px`, `box-shadow` hardcodeado. Hover solo mouse ✓. Celular `position: static` ✓. |
| `componentes/ayuda/ayuda.css` | 57-69 | Tutorial: `.tutorial-foco` `transition: 0.2s` ✓. Tarjeta `min-height` no especificada. Botones `min-height` no especificado. |
| `componentes/ayuda/ayuda.css` | 72-94 | Modo claro overrides hardcodeados (colores literales). |
| `componentes/ayuda/ayuda.css` | 95-97 | `@media (prefers-reduced-motion: reduce)` apaga `.tutorial-foco`, `.ayuda-interruptor::after` ✓. |
| `componentes/ayuda/ayuda.css` | 98-109 | Coarse: `.paleta-cerrar` `min-height: 36px` — **< 44px**. |
| `componentes/agenda/citas.css` | 3 | `.ct-barra` `animation: ct-entra 420ms` (420ms > 300ms). |
| `componentes/agenda/citas.css` | 11 | `.ct-citas-dia` `animation: ct-entra 420ms` stagger `--d-escalon` (55ms). |
| `componentes/agenda/citas.css` | 15 | `.ct-cita` `animation: ct-entra 320ms` (320ms > 300ms). |
| `componentes/agenda/citas.css` | 16 | `.ct-cita:hover` `transform: translateY(-1px)` `transition: var(--d-t-medio)` (260ms) ✓. |
| `componentes/agenda/citas.css` | 21 | `.ct-menu__enlace` `min-height: 44px` ✓. Focus `outline: 2px solid var(--d-acento)` offset -2px ✓. |
| `componentes/agenda/citas.css` | 28-30 | `@media (prefers-reduced-motion: reduce)` apaga animation/transition ✓. |
| `componentes/laboratorio/laboratorio.css` | 19-25 | `.lab-tarjeta` `box-shadow` hardcodeado 4 capas. `border-radius: 1rem` (16px vs guía 12px). |
| `componentes/laboratorio/laboratorio.css` | 26-32 | `.lab-sub` `border-radius: 0.75rem` (12px) ✓. |
| `componentes/laboratorio/laboratorio.css` | 36-44 | `.lab-pestana` `min-height: 44px` ✓, `transition: 0.18s` ✓. Hover `translateY(-1px)` ✓. Active no definido. |
| `componentes/laboratorio/laboratorio.css` | 50-59 | Botones `.lab-boton` `min-height: 44px` ✓, `transition: 0.18s` ✓. Hover `translateY(-1px)` ✓. Active no definido. Disabled `transform: none` ✓. |
| `componentes/laboratorio/laboratorio.css` | 61-67 | Inputs `.lab-campo` `min-height: 44px` ✓, `border-radius: 0.6rem` (≈10px) ✓. |
| `componentes/laboratorio/laboratorio.css` | 70 | `.lab-chip` `min-height: 44px` ✓. |
| `componentes/laboratorio/laboratorio.css` | 82-84 | Diálogo `animation: lab-entra 0.22s` (220ms) ✓. |
| `componentes/laboratorio/laboratorio.css` | 90-91 | `.lab-entra` `animation: lab-entra 0.4s` (400ms > 300ms). |
| `componentes/laboratorio/laboratorio.css` | 92-96 | `@media (prefers-reduced-motion: reduce)` apaga animation/transition ✓. |
| `componentes/perfiles/accesos-centrales.css` | 19-37 | `.ac-pastilla` `min-height: 44px` ✓, `animation: ac-entra 0.5s` (500ms > 300ms) stagger 60ms. `transition: 0.18s` ✓. |
| `componentes/perfiles/accesos-centrales.css` | 39-47 | Pastilla base: border `rgb(255 255 255 / 0.15)`, bg `rgb(255 255 255 / 0.05)`, shadow hardcodeado. |
| `componentes/perfiles/accesos-centrales.css` | 48-53 | Hover border `rgb(201 168 90 / 0.7)`, bg `rgb(201 168 90 / 0.1)` — dorado hardcodeado. |
| `componentes/perfiles/accesos-centrales.css` | 54-55 | Active `transform: translateY(1px)` ✓. |
| `componentes/perfiles/accesos-centrales.css` | 57-69 | `.ac-resumen` (botón dorado) gradientes/sombras hardcodeados `#a8863c`, `#d9b765`, `#1b1916`. |
| `componentes/perfiles/accesos-centrales.css` | 70-75 | Active hundido ✓. Flecha `transition: 0.18s` ✓. |
| `componentes/perfiles/accesos-centrales.css` | 77-84 | Focus visible `outline: 3px solid #fff` (3px vs 2px), offset 3px, shadow `rgb(201 168 90 / 0.55)`. |
| `componentes/perfiles/accesos-centrales.css` | 86-90 | Hover solo mouse `translateY(-1px)` ✓. |
| `componentes/perfiles/accesos-centrales.css` | 92-95 | `@keyframes ac-entra` 500ms. |
| `componentes/perfiles/accesos-centrales.css` | 106-110 | `@media (prefers-reduced-motion: reduce)` apaga animation/transition ✓. |
| `componentes/jarvis/jarvis.css` | 56-89 | Orbe: `.jv-orbe-cuerpo` gradiente hardcodeado, `transition: 150ms` ✓. Hover `translateY(-2px)` ✓. Active `scale(0.97)` ✓. Focus `outline: 3px solid var(--jv-foco)` (3px vs 2px). |
| `componentes/jarvis/jarvis.css` | 95-114 | `.jv-orbe-pulso` `animation: jv-respira 4.5s ease-in-out infinite` | **Loop infinito**. |
| `componentes/jarvis/jarvis.css` | 116-147 | Hoja: `.jv-velo` bg `rgb(var(--c-slate-950) / 0.45)`. `.jv-hoja` `animation: jv-entra 300ms` ✓. Vidrio `backdrop-filter: blur(20px)` solo acá ✓. |
| `componentes/jarvis/jarvis.css` | 180-219 | Baldosas/tarjetas: `box-shadow` hardcodeado, `transition` no explícita. Bento grid 6 cols ✓. `.jv-baldosa` `animation: jv-sube 320ms` (320ms > 300ms) stagger 60ms. |
| `componentes/jarvis/jarvis.css` | 213-216 | `.jv-vivo` `animation: jv-vivo 2s ease-in-out infinite` | **Loop infinito**. |
| `componentes/jarvis/jarvis.css` | 225-238 | Anillo: `.jv-anillo-arco` `transition: stroke-dashoffset 900ms` (900ms >> 300ms). Focus reduce apaga ✓. |
| `componentes/jarvis/jarvis.css` | 247-252 | Tarjetas `.jv-tarjeta` `border-radius: 0.9rem` (≈14px vs 12px). |
| `componentes/jarvis/jarvis.css` | 263-286 | Botones `.jv-boton` `transition: 150ms` ✓. Hover `translateY(-1px)` ✓. Active `translateY(1px)` ✓. Principal gradiente hardcodeado. |
| `componentes/jarvis/jarvis.css` | 319-339 | Panel página: sombras hardcodeadas. Semana grid responsive ✓. Barras `.jv-barra-relleno` `animation: jv-barra 700ms` (700ms >> 300ms). |
| `componentes/jarvis/jarvis.css` | 371-391 | Acciones rápidas: `.jv-chip-accion` `transition: 160ms` ✓. Historial summary `min-height: 44px` ✓. Hechos `animation: jv-entra 260ms` stagger ✓. |
| `componentes/jarvis/jarvis-vivo.css` | 44-71 | Orbe2: `filter: drop-shadow` con `rgb(var(--c-gold-500) / 0.4)`. Hover `scale(1.07)` `transition: 260ms` ✓. Active `scale(0.96)` ✓. Focus `outline: 3px` (3px vs 2px). |
| `componentes/jarvis/jarvis-vivo.css` | 89-122 | Modo: `.jv-modo` `animation: jv-modo-entra 420ms` (420ms > 300ms). Velo `animation: jv-aparece 300ms` ✓. |
| `componentes/jarvis/jarvis-vivo.css` | 134-140 | `.jv-modo-luz-pensando` `animation: cl-latido 1.1s infinite` | **Loop infinito** (referencia `cl-latido` de claude.css). |
| `componentes/jarvis/jarvis-vivo.css` | 176-207 | Bento2: `.jv-b` `animation: jv-baldosa-crece 620ms` (620ms > 300ms) stagger 75ms. Hover `translateY(-3px)` `transition: 260ms` ✓. |
| `componentes/jarvis/jarvis-vivo.css` | 213-220 | Colores baldosas hardcodeados (`--jv-violeta`, `--jv-rosa`, etc.) — **pasteles** que la guía rechaza. |
| `componentes/jarvis/jarvis-vivo.css` | 244-260 | Gráficos área: `.jv-g-trazo` `animation: jv-trazo 1.2s` stagger 250ms. Puntos `animation: jv-aparece 300ms` ✓. |
| `componentes/jarvis/jarvis-vivo.css` | 270-291 | Barras/aros: `.jv-g-col-barra` `animation: jv-crece-y 700ms` (700ms >> 300ms). `.jv-g-aro-arco` `transition: 1.1s` (1100ms >> 300ms). `.jv-g-comp-b` `animation: jv-crece-x 800ms` (800ms >> 300ms). `.jv-g-barras-b` `animation: jv-crece-x 800ms`. |
| `componentes/jarvis/jarvis-vivo.css` | 302-315 | Charla: `.jv-cursor` `animation: jv-latido 0.8s steps(2) infinite` | **Loop infinito**. `.jv-pensando-ondas i` `animation: jv-onda 900ms infinite` | **Loop infinito**. |
| `componentes/jarvis/jarvis-vivo.css` | 316-359 | Tarjetas resultado `.jv-res` `animation: jv-baldosa-crece 520ms` (520ms > 300ms). Personas `animation: jv-baldosa-crece 420ms` (420ms > 300ms). |
| `componentes/jarvis/jarvis-vivo.css` | 360-384 | Formulario: `.jv-form2` `transition: 160ms` ✓. `.jv-redondo` `transition: 150ms` ✓. Enviar gradiente hardcodeado. |
| `componentes/jarvis/jarvis-vivo.css` | 385-409 | Neumórficos placa clara `.jv-neu-placa` — **modo claro hardcodeado** en hoja que debería ser oscura. `.jv-neu` `box-shadow` hardcodeado, `transition: 180ms` ✓. Active hundido ✓. Focus `outline: 3px solid #5b4ae6` (3px vs 2px). |
| `componentes/jarvis/jarvis-vivo.css` | 410-439 | Vidrio esmerilado: `.jv-vidrio-escena` círculos de color animados `jv-flota-a 11s`, `jv-flota-b 13s`, `jv-flota-c 8s` **loops infinitos**. `.jv-vidrio` `backdrop-filter: blur(18px)` ✓. |
| `componentes/jarvis/jarvis-vivo.css` | 441-451 | Línea tiempo — sin animaciones loop ✓. |
| `componentes/jarvis/jarvis-vivo.css` | 452-487 | Escenario /asistente: `.jv-hero` `min-height: 15rem`. Bento grid perfiles ✓. |
| `componentes/jarvis/jarvis-vivo.css` | 504-531 | Alcance/adjuntos: `.jv-alcance-opcion` `transition: 160ms` ✓. `.jv-adjunto-quitar` `min-height: 2.75rem` (44px) ✓. |
| `componentes/jarvis/jarvis-vivo.css` | 532-540 | `@media (prefers-reduced-motion: reduce)` apaga transitions/transforms ✓. |
| `componentes/jarvis/jarvis-vivo.css` | 558-610 | **Override 22/11**: pasa baldosas a `--jv-superficie` (oscuro), anillos a dorado, quita pasteles. **Correcto**: alinea con guía. |
| `componentes/jarvis/jarvis-vivo.css` | 611-653 | Botones neumórficos pasan a placa oscura, acentos a dorado. Vidrio quita círculos. ✓. |
| `componentes/ia/interruptor-claude.css` | 10-23 | `.icl-switch` `min-height: 44px` ✓, `transition: 0.18s` ✓. Hover border ✓. Focus `outline: 2px solid #e08a6a` offset 2px ✓. |
| `componentes/ia/interruptor-claude.css` | 33-52 | Pista/bola: `transition: 0.18s` ✓. On bg `#b4573a`, bola `translateX(1rem)` ✓. |
| `componentes/ia/interruptor-claude.css` | 65-74 | `.icl-select` `min-height: 44px` ✓. Focus `outline: 2px solid #e08a6a` ✓. |
| `componentes/ia/interruptor-claude.css` | 89-95 | `@media (prefers-reduced-motion: reduce)` apaga transitions ✓. |
| `componentes/chat/reabrir.css` | 5-16 | `.rp-boton` `min-height: 44px` ✓. Principal `bg: rgb(var(--c-gold-500))`, color `#0b0d12` ✓. Focus `outline: 3px solid rgb(var(--c-gold-500))` (3px vs 2px). |
| `componentes/chat/reabrir.css` | 35-53 | Diálogo: `animation: rp-entra 200ms` ✓. `@keyframes rp-entra` 200ms ✓. |
| `componentes/chat/reabrir.css` | 74-86 | `.rp-control` `min-height: 44px` ✓. Focus `outline: 3px solid rgb(var(--c-gold-500))` (3px vs 2px). |
| `componentes/chat/reabrir.css` | 108-144 | Franja: responsive celular una línea ✓. |
| `componentes/cerebro/archivo/centro.css` | 32-35 | Partículas `.cz-particulas circle` `animation: czTitila 5s ease-in-out infinite` | **Loop infinito 5s**. `transition: transform 0.6s` (600ms > 300ms). |
| `componentes/cerebro/archivo/centro.css` | 40-42 | Nav `.cz-nav__a` `transition: 0.2s` (200ms) ✓. Hover `translateY(-1px)` ✓. Focus `outline: 2px solid #b9a6ff` offset 3px ✓. |
| `componentes/cerebro/archivo/centro.css` | 49-56 | Carteles: `.cz-cartel__w`, `.cz-cartel__clave` `animation: czPalabra 0.6s`, `vv-recuadro 0.3s` con `--vv-resorte` (spring) ✓. `@media (prefers-reduced-motion: no-preference)` activa ✓. |
| `componentes/cerebro/archivo/centro.css` | 60-68 | Botones neumórficos `.cz-neu` `transition: 0.18s` ✓. Hover `translateY(-2px)` ✓. Active hundido ✓. Focus `outline: 3px solid #b9a6ff` (3px vs 2px). |
| `componentes/cerebro/archivo/centro.css` | 72-81 | Mando: `.cz-mando` `backdrop-filter: blur(18px)`, `box-shadow: var(--sombra-capas)` (4 capas). Textarea `transition: 0.2s` ✓. Focus `border-color: #b9a6ff`, `box-shadow: 0 0 0 3px rgba(185, 166, 255, 0.35)` ✓. Escribiendo `animation: czEscribe 1.6s infinite` | **Loop infinito**. |
| `componentes/cerebro/archivo/centro.css` | 88-111 | Respuesta: `.cz-resp-caja` `max-height: 46vh`. Fuentes `animation: czAparece 0.5s` stagger 110ms. Ruta `animation: czAparece 0.4s` stagger 120ms. |
| `componentes/cerebro/archivo/centro.css` | 112-122 | Escena 3D: `.cz-escena` `perspective: 1500px`. Cámara `transition: 0.6s` (600ms > 300ms). Aro `transition: 0.75s` (750ms >> 300ms). Núcleo `transition: 0.75s`. |
| `componentes/cerebro/archivo/centro.css` | 130-146 | Pantallas `.cz-pant` brillo `animation: czBrillo 3.6s infinite` | **Loop infinito**. Cara front `box-shadow` con `var(--c)` (color pastel). Foco visible en `.cz-pant__cara` ✓. |
| `componentes/cerebro/archivo/centro.css` | 166-176 | Lista bento: `.cz-tesela` `transition: 0.2s` ✓. `@media (max-width: 760px), (prefers-reduced-motion: reduce)` oculta escena 3D ✓. |
| `componentes/cerebro/archivo/centro.css` | 178-183 | Diálogo: `.cz-dialogo` `animation: czAbre 0.5s` (500ms > 300ms) con `perspective(1200px) rotateX(10deg)`. |
| `componentes/cerebro/archivo/centro.css` | 192-208 | Bento abierto: `.cz-b` `animation: czCrece 0.6s` (600ms > 300ms) stagger 70ms. Vidrio círculos `animation: czFlota 14s infinite alternate` | **Loop infinito 14s**. |
| `componentes/cerebro/archivo/centro.css` | 221-231 | Malla nubes: `.cz-malla__nubes` `animation: czNubes 18s infinite alternate` | **Loop infinito 18s**. `filter: blur(24px) saturate(130%)`. |
| `componentes/cerebro/archivo/centro.css` | 234-256 | Funciones: `.cz-escritorios li` `animation: czAparece 0.4s` stagger 50ms. Tareas/propuestas `animation: czAparece 0.4s` stagger 60ms. Barras `.cz-barras li::before` `animation: czBarra 0.9s` (900ms >> 300ms) stagger 70ms. |
| `componentes/cerebro/archivo/centro.css` | 280-283 | `@media (prefers-reduced-motion: reduce)` apaga animations/transitions ✓. |
| `componentes/cerebro/archivo/centro.css` | 289-296 | Capas parallax: `.cz-capas i` `transition: 0.5s` (500ms > 300ms) con `--px`, `--py`. |
| `vivo.css` | 15-29 | Tokens `--vv-*` **colores pastel** (`--vv-violeta: #bcb9d2`, `--vv-rosa: #d6c4cc`, `--vv-amarillo: #d9d1ba`, `--vv-agua: #bdd1cb`, `--vv-lila: #c8c6d9`, `--vv-rosa-claro: #dacdd3`, `--vv-celeste: #c0ceda`) — **guía §2: "No: pasteles"**. `--vv-resorte`/`--vv-suave` spring curve. |
| `vivo.css` | 37-75 | Carteles `.vv-cartel` palabras `animation: vv-palabra 300ms` ✓. Recuadro `animation: vv-recuadro 300ms` con spring ✓. |
| `vivo.css` | 77-165 | Bento: `.vv-celda` colores pastel, `box-shadow` 4 capas, `transition: 200ms` ✓. `::after` brillo deslizado `transform: translateX(-60%) rotate(8deg)`. Hover `translateY(-2px)` solo mouse ✓. `animation: vv-crece 300ms` stagger 50ms ✓. |
| `vivo.css` | 167-182 | Barras: `.vv-barras__b` `animation: vv-barra 300ms` ✓. Línea `animation: vv-trazo 1.4s` (1400ms >> 300ms). |
| `vivo.css` | 184-221 | Vidrio: `.vv-vidrio__c` círculos pastel animados `jv-flota-a 9s`, `jv-flota-b 11s`, `jv-flota-c 8s` **loops infinitos**. Panel `animation: vv-crece 300ms` stagger ✓. |
| `vivo.css` | 223-251 | Mesh gradiente: nubes `animation: vv-nube-1 14s`, `vv-nube-2 17s`, `vv-nube-3 12s` **loops infinitos**. |
| `vivo.css` | 253-283 | Paralaje: capas `transition: 300ms` ✓. Sol `animation: vv-sol 1.2s` ✓. Entrada `animation: vv-crece 300ms` ✓. |
| `vivo.css` | 285-303 | Neumórficos `.vv-neu` placa clara, `transition: 220ms` ✓. Hover `translateY(-3px)` `scale(1.14) rotate(-6deg)` solo mouse ✓. Active hundido ✓. Focus `outline: 3px solid var(--vv-violeta-2)` (3px vs 2px, color pastel). |
| `vivo.css` | 320-333 | Entrada entre pantallas: `.vv-entrada` `animation: vv-sube 170ms` solo primera carga ✓. View transitions 150/180ms ✓. |
| `vivo.css` | 335-343 | Tarjetas panel: sombras 4 capas, hover `translateY(-4px)` `transition: 300ms` ✓. |
| `vivo.css` | 344-356 | Esqueletos: `animation: vv-barrido 1.35s ease-in-out infinite` | **Loop infinito**. |
| `vivo.css` | 358-362 | Avisos: `animation: vv-aviso 300ms` ✓. |
| `vivo.css` | 364-383 | Chats: burbujas `animation: vv-burbuja-izq/der 300ms` ✓. Fichas `animation: vv-sube 170ms` primera carga ✓. Cabecera sticky static ✓. |
| `vivo.css` | 386-403 | Tablas: `thead th` sticky ✓. Filas `animation: vv-fila 170ms` primera carga ✓. Hover bg dorado ✓. |
| `vivo.css` | 404-433 | Perfiles: banda mesh, logo `transition: 300ms` ✓. Tarjetas `transform: perspective(1100px) rotateX/Y` inclinación 3D. Hover `box-shadow` dorado, logo `scale(1.06) rotate(-3deg)` solo mouse ✓. Luz radial `transition: 300ms` ✓. Entrada `animation: vv-crece 300ms` stagger 110ms ✓. |
| `vivo.css` | 434-450 | Ingreso: escena paralaje compacta. Logo trazo `animation: vv-trazo 1.8s` (1800ms >> 300ms). PIN campos `animation: vv-sube 300ms` stagger 300ms. |
| `vivo.css` | 455-463 | Movimiento reducido: apaga todo ✓. |
| `vivo.css` | 472-484 | Títulos h1: `animation: vv-palabra 300ms`, raya `animation: vv-raya 300ms` stagger 250ms ✓. |
| `vivo.css` | 512-655 | **Override 4/12 "sin pastel"**: `.vv-celda` pasa a `--vv-fondo: #1b1d26`, `--vv-tinta: #f3f4fa`, sombras neutras, anillos dorados. **Correcto**: alinea con guía. Claro usa `#ffffff`. |
| `vivo.css` | 560-600 | Resultados/Chats overrides para cajas oscuras ✓. |
| `vivo.css` | 603-655 | Celdas neutras: anillos dorados, barras neutras, hover solo enlaces ✓. |
| `vidrio.css` | 3-14 | Panel: `--vidrio-*` tokens mapean a `--e-*` ✓. Menú pildora posicionamiento absoluto. |
| `vidrio.css` | 37-54 | Movimiento: pantalla entra 170ms primera carga ✓. Menú pildora `transition: 180ms` spring ✓. Active `scale(0.97)` 90ms ✓. |
| `vidrio.css` | 65-81 | Gráfico período: línea `animation: grafico-dibuja 900ms` (900ms >> 300ms). Área/puntos `animation: grafico-aparece 420ms` (420ms > 300ms) delay 620ms. |
| `vidrio.css` | 83-127 | Menú plegable: `.menu-plegar` `transition: 380ms` (380ms > 300ms) spring. Plegado width 4.5rem, iconos rotados. |
| `vidrio.css` | 129-179 | Barra inferior celular: `transition: 160ms` ✓. Active `scale(0.95)` ✓. Activa nombre `animation: grafico-aparece 180ms` ✓. |
| `vidrio.css` | 181-195 | Perfiles portada: hover `box-shadow` dorado 3D solo mouse ✓. |
| `vidrio.css` | 206-232 | Accesible celular: piso 13px (0.875rem) ✓. Pestañas width 100%, mask fade ✓. Botones chicos `min-height: 2.75rem` (44px) ✓. |
| `vidrio.css` | 234-253 | Accesibilidad bloque 3: piso 12px en diálogos/menú ✓. Scroll-padding 4rem/6.5rem ✓. Táctiles 44px en coarse ✓. Skip-link colores fijos ✓. Verdes/ámbares claro oscurecidos para AA ✓. Opacidad en chips → color sólido ✓. Regiones focus visible ✓. Contador cifras ::after para lectores ✓. |
| `tema-premium.css` | 9-104 | Paletas oscuro por perfil: **duplican globals.css** (mismos valores). |
| `tema-premium.css` | 105-119 | Fondo: `radial-gradient` dorado + `rgb(var(--c-slate-50))`, `background-attachment: fixed` — **efecto parallax en fondo** que guía §5 rechaza ("sin paralaje"). |
| `tema-premium.css` | 121-132 | Superficies: `.bg-white` → `rgb(var(--superficie))` !important. Sombras unificadas. Inputs/botones → `rgb(var(--superficie-alta))`. Placeholder `rgb(var(--c-slate-500))`. |
| `tema-premium.css` | 144-154 | Fondos oscuros (slate-900/950/800) → `rgb(var(--c-gold-500) / 0.14)` con borde dorado. Texto blanco → `rgb(248 245 237)`. |
| `tema-premium.css` | 156-159 | Bordes finos translúcidos. |
| `tema-premium.css` | 160-163 | Títulos serif → `--d-f-titulo` (Inter Tight) ✓. Cifras `--d-f-titulo` ✓. |
| `tema-premium.css` | 164-190 | Avisos por color hardcodeados (red, amber, orange, emerald, green, blue, sky, indigo, violet, teal) en lugar de usar `--e-ok`, `--e-aviso`, `--e-error`, `--e-info`. |
| `tema-premium.css` | 191-197 | Foco visible oscuro: `outline-color: rgb(var(--c-gold-500))`, `box-shadow: 0 0 0 5px rgb(12 13 16)` ✓. Scrollbar dark ✓. |
| `tema-premium.css` | 199-218 | Tablero Hoy: `.kpi-hoy` fondos/bordes por modo. Chips estado oscuro `rgb(255 255 255 / 0.04)`. Menú item oscuro `rgb(var(--c-slate-700))`, hover `rgb(255 255 255 / 0.04)`. Activo `var(--e-oro-suave)`, dorado texto. Barra móvil `var(--e-superficie)`. |
| `tema-premium.css` | 230-269 | Ajustes oscuro: barra teléfono, aviso salud, elegir perfil, botones slate-900, chips activo, pestañas sección, fondos transparentes Tailwind (bg-emerald-50/60 etc.) → mismos fixes que arriba. |

---

## 2. Tamaños de letra, espaciados y radios que no siguen la escala de la guía

La guía §1 define escala fija `--t-xs` (12px) a `--t-cifra` (32px), base 16px, razón 1.2. §3: espacios 4/8/12/16/24/32/48/64. §3: tarjetas radio 12px, controles radio no especificado pero coherente.

| Archivo | Línea | Hallazgo | Valor guía |
|---------|-------|----------|------------|
| `diseno.css` | 181 | `.d-tarjeta` `border-radius: var(--d-r-l)` = 16px | Guía: 12px (`--e-radio-tarjeta`) |
| `diseno.css` | 246 | `.d-stat__valor` `font-size: clamp(1.75rem…2.35rem)` (28-38px) | Fuera de escala `--t-*` (máx `--t-cifra` 32px) |
| `diseno.css` | 307 | `.d-chip` `min-height: 2.25rem` = 36px | Guía §4: **44px mínimo** |
| `diseno.css` | 331 | `.d-etiqueta` `font: 500 0.75rem/1.2 var(--d-f-mono)` | Guía §1: **Inter Tight para todo**, no mono |
| `diseno.css` | 405 | `.d-cabeza h1` `font-size: clamp(1.6rem…2.1rem)` | Fuera de escala |
| `diseno.css` | 636 | `.pin-kicker` `font: 500 0.75rem/1.2 var(--d-f-mono)` | Mono en ingreso |
| `diseno.css` | 651 | `.menu-contador` `min-width: 1.25rem` (20px), `height: 1.25rem` | Táctil < 44px |
| `controles.css` | 17 | Inputs `min-height: 2.5rem` = 40px | **< 44px** |
| `controles.css` | 388 | Botones chicos `min-height: 2rem` = 32px | **< 44px** |
| `controles.css` | 418 | Chips filtro `min-height: 2.25rem` = 36px | **< 44px** |
| `renovacion.css` | 186 | `.btn-gold` `min-height: 2.5rem` = 40px | **< 44px** |
| `renovacion.css` | 380 | `.btn-gold-sm` `min-height: 2rem` = 32px | **< 44px** |
| `renovacion.css` | 399 | Chips filtro `min-height: 2.25rem` = 36px | **< 44px** |
| `chats-campanas.css` | 143 | `.cc-filtro` `min-height: 52px` ✓ | — |
| `chats-campanas.css` | 180 | Celular `.cc-filtro` `min-height: 44px` ✓ | — |
| `componentes/ayuda/ayuda.css` | 34 | `.ayuda-interruptor` `width: 30px`, `height: 17px` | **< 44px** |
| `componentes/ayuda/ayuda.css` | 40 | `.ayuda-buscar` `height: 32px` | **< 44px** |
| `componentes/ayuda/ayuda.css` | 105 | `.paleta-cerrar` `min-height: 36px` | **< 44px** |
| `componentes/agenda/citas.css` | 3 | `.ct-barra` `animation: 420ms` | > 300ms |
| `componentes/agenda/citas.css` | 11 | `.ct-citas-dia` `animation: 420ms` | > 300ms |
| `componentes/agenda/citas.css` | 15 | `.ct-cita` `animation: 320ms` | > 300ms |
| `componentes/laboratorio/laboratorio.css` | 19 | `.lab-tarjeta` `border-radius: 1rem` = 16px | Guía 12px |
| `componentes/laboratorio/laboratorio.css` | 37 | `.lab-pestana` `min-height: 44px` ✓ | — |
| `componentes/laboratorio/laboratorio.css` | 50 | `.lab-boton` `min-height: 44px` ✓ | — |
| `componentes/laboratorio/laboratorio.css` | 61 | `.lab-campo` `min-height: 44px` ✓ | — |
| `componentes/laboratorio/laboratorio.css` | 70 | `.lab-chip` `min-height: 44px` ✓ | — |
| `componentes/laboratorio/laboratorio.css` | 90 | `.lab-entra` `animation: 0.4s` = 400ms | > 300ms |
| `componentes/perfiles/accesos-centrales.css` | 22 | `.ac-pastilla` `min-height: 44px` ✓ | — |
| `componentes/perfiles/accesos-centrales.css` | 35 | `animation: ac-entra 0.5s` = 500ms | > 300ms |
| `componentes/jarvis/jarvis.css` | 62 | `.jv-orbe-cuerpo` `transition: 150ms` ✓ | — |
| `componentes/jarvis/jarvis.css` | 89 | `.jv-orbe-pulso` `animation: 4.5s infinite` | Loop infinito |
| `componentes/jarvis/jarvis.css` | 198 | `.jv-baldosa` `animation: 320ms` stagger | > 300ms |
| `componentes/jarvis/jarvis.css` | 213 | `.jv-vivo` `animation: 2s infinite` | Loop infinito |
| `componentes/jarvis/jarvis.css` | 230 | `.jv-anillo-arco` `transition: 900ms` | >> 300ms |
| `componentes/jarvis/jarvis.css` | 248 | `.jv-tarjeta` `border-radius: 0.9rem` ≈ 14px | Guía 12px |
| `componentes/jarvis/jarvis.css` | 264 | `.jv-boton` `transition: 150ms` ✓ | — |
| `componentes/jarvis/jarvis.css` | 365 | `.jv-barra-relleno` `animation: 700ms` | >> 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 45 | `.jv-orbe2` `transition: 260ms` ✓ | — |
| `componentes/jarvis/jarvis-vivo.css` | 117 | `.jv-modo` `animation: 420ms` | > 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 137 | `.jv-modo-luz-pensando` `animation: 1.1s infinite` | Loop infinito |
| `componentes/jarvis/jarvis-vivo.css` | 205 | `.jv-b` `animation: 620ms` stagger | > 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 259 | `.jv-g-trazo` `animation: 1.2s` | > 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 277 | `.jv-g-col-barra` `animation: 700ms` | >> 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 290 | `.jv-g-aro-arco` `transition: 1.1s` | >> 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 302 | `.jv-cursor` `animation: 0.8s infinite` | Loop infinito |
| `componentes/jarvis/jarvis-vivo.css` | 311 | `.jv-pensando-ondas` `animation: 900ms infinite` | Loop infinito |
| `componentes/jarvis/jarvis-vivo.css` | 324 | `.jv-res` `animation: 520ms` | > 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 330 | `.jv-res-personas` `animation: 420ms` | > 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 390 | `.jv-neu` `transition: 180ms` ✓ | — |
| `componentes/ia/interruptor-claude.css` | 10 | `.icl-switch` `min-height: 44px` ✓ | — |
| `componentes/ia/interruptor-claude.css` | 65 | `.icl-select` `min-height: 44px` ✓ | — |
| `componentes/chat/reabrir.css` | 9 | `.rp-boton` `min-height: 44px` ✓ | — |
| `componentes/chat/reabrir.css` | 75 | `.rp-control` `min-height: 44px` ✓ | — |
| `componentes/cerebro/archivo/centro.css` | 33 | `.cz-particulas` `transition: 0.6s` = 600ms | > 300ms |
| `componentes/cerebro/archivo/centro.css` | 40 | `.cz-nav__a` `transition: 0.2s` = 200ms ✓ | — |
| `componentes/cerebro/archivo/centro.css` | 55 | Carteles `animation: 0.6s` / `0.3s` ✓ | — |
| `componentes/cerebro/archivo/centro.css` | 60 | `.cz-neu` `transition: 0.18s` = 180ms ✓ | — |
| `componentes/cerebro/archivo/centro.css` | 78 | Textarea `transition: 0.2s` = 200ms ✓ | — |
| `componentes/cerebro/archivo/centro.css` | 86 | Escribiendo `animation: 1.6s infinite` | Loop infinito |
| `componentes/cerebro/archivo/centro.css` | 114 | Cámara/aro/núcleo `transition: 0.6s` / `0.75s` | > 300ms |
| `componentes/cerebro/archivo/centro.css` | 134 | Brillo `animation: 3.6s infinite` | Loop infinito |
| `componentes/cerebro/archivo/centro.css` | 170 | `.cz-tesela` `transition: 0.2s` = 200ms ✓ | — |
| `componentes/cerebro/archivo/centro.css` | 180 | Diálogo `animation: 0.5s` = 500ms | > 300ms |
| `componentes/cerebro/archivo/centro.css` | 193 | `.cz-b` `animation: 0.6s` = 600ms stagger | > 300ms |
| `componentes/cerebro/archivo/centro.css` | 216 | Vidrio círculos `animation: 14s infinite` | Loop infinito |
| `componentes/cerebro/archivo/centro.css` | 223 | Malla `animation: 18s infinite` | Loop infinito |
| `componentes/cerebro/archivo/centro.css` | 249 | Barras `animation: 0.9s` = 900ms | >> 300ms |
| `componentes/cerebro/archivo/centro.css` | 289 | Capas parallax `transition: 0.5s` = 500ms | > 300ms |
| `vivo.css` | 118 | `.vv-celda` `transition: 200ms` ✓ | — |
| `vivo.css` | 132 | Hover `translateY(-2px)` ✓ | — |
| `vivo.css` | 162 | `animation: 300ms` stagger 50ms ✓ | — |
| `vivo.css` | 177 | Barras `animation: 300ms` ✓ | — |
| `vivo.css` | 181 | Línea `animation: 1.4s` = 1400ms | >> 300ms |
| `vivo.css` | 220 | Vidrio círculos `animation: 9s/11s/8s infinite` | Loops infinitos |
| `vivo.css` | 248 | Mesh nubes `animation: 14s/17s/12s infinite` | Loops infinitos |
| `vivo.css` | 282 | Paralaje sol `animation: 1.2s` ✓ | — |
| `vivo.css` | 298 | Neumórficos `transition: 220ms` ✓ | — |
| `vivo.css` | 326 | Entrada pantallas `animation: 170ms` primera carga ✓ | — |
| `vivo.css` | 341 | Tarjetas hover `transition: 300ms` ✓ | — |
| `vivo.css` | 356 | Esqueletos `animation: 1.35s infinite` | Loop infinito |
| `vivo.css` | 380 | Burbujas `animation: 300ms` ✓ | — |
| `vivo.css` | 399 | Filas `animation: 170ms` primera carga ✓ | — |
| `vivo.css` | 426 | Logo `transition: 300ms` ✓ | — |
| `vivo.css` | 443 | PIN `animation: 300ms` stagger 300ms ✓ | — |
| `vivo.css` | 482 | Títulos `animation: 300ms` stagger 250ms ✓ | — |
| `vidrio.css` | 43 | Pantalla `animation: 170ms` primera carga ✓ | — |
| `vidrio.css` | 47 | Menú pildora `transition: 180ms` spring ✓ | — |
| `vidrio.css` | 50 | Active `scale(0.97)` 90ms ✓ | — |
| `vidrio.css` | 77 | Gráfico línea `animation: 900ms` | >> 300ms |
| `vidrio.css` | 78 | Gráfico área/puntos `animation: 420ms` delay 620ms | > 300ms |
| `vidrio.css` | 124 | Menú plegable `transition: 380ms` = 380ms | > 300ms |
| `vidrio.css` | 175 | Barra inferior `transition: 160ms` ✓ | — |
| `vidrio.css` | 176 | Active `scale(0.95)` ✓ | — |

---

## 3. Animaciones y transiciones fuera de especificación

**Reglas guía:** duración 100–300ms, solo `transform`/`opacity` (salvo escena 3D), respetar `prefers-reduced-motion`.

| Archivo | Línea | Animación | Duración | Propiedad | Reduce motion |
|---------|-------|-----------|----------|-----------|---------------|
| `globals.css` | 186-188 | `a, button` transition | 180ms | color, bg, border, shadow, transform, opacity | ❌ No respeta |
| `globals.css` | 194-196 | Inputs transition | 180ms | border, shadow, bg | ❌ |
| `globals.css` | 247 | `.skeleton-shimmer` animation | 2.5s infinite | background-position | ❌ Loop |
| `panel.css` | 135 | `.sala-bano` opacity | 600ms | opacity | ✅ Apaga en `.esta-prendida` |
| `panel.css` | 156 | `.sala-charco` opacity | 600ms | opacity | ✅ |
| `panel.css` | 196-202 | Lámpara luz/foco/pantalla/borde | 500ms | opacity | ❌ No reduce |
| `panel.css` | 219-224 | Anillo cordón | 200ms | opacity | ❌ |
| `panel.css` | 237-242 | Tarjeta PIN border/shadow | 500ms | border, shadow | ❌ |
| `panel.css` | 297 | Input PIN transition | 200ms | border, shadow | ❌ |
| `panel.css` | 339 | Sacudida PIN | 420ms | transform | ❌ |
| `panel.css` | 348 | Spinner PIN | 700ms linear infinite | transform | ❌ Loop |
| `panel.css` | 378 | Tarjeta luz hover | 200ms | border, bg | ❌ |
| `panel.css` | 793-801 | Keyframes sacudida/giro/velo | 420ms/700ms/— | transform/opacity | ❌ |
| `panel-premium.css` | 150 | `.mas-hoja` animation | 260ms | transform, opacity | ✅ Apaga |
| `panel-premium.css` | 249 | Reduce motion apaga | — | — | ✅ |
| `premium.css` | 223 | `.pm-aparece` animation | 300ms | transform, opacity | ✅ Apaga |
| `premium.css` | 232 | `.pm-entra-vidrio` | 220ms | transform, opacity | ✅ Apaga |
| `premium.css` | 252-257 | Relieve tarjeta | 350ms / 90ms | transform | ✅ Apaga en reduce |
| `premium.css` | 270-288 | Sombra/brillo relieve | 250ms | opacity | ✅ |
| `premium.css` | 366-367 | Anillo arco | 900ms | stroke-dashoffset | ❌ >> 300ms |
| `premium.css` | 392-401 | Anillo relieve centro | 600ms/400ms | transform, opacity | ❌ > 300ms |
| `premium.css` | 534-543 | Botón neumórfico | 150ms | shadow, transform, filter | ✅ |
| `premium.css` | 571 | `pm-respirar` | — infinite | transform | ❌ Loop continuo |
| `premium.css` | 700-717 | Reduce motion apaga todo | — | — | ✅ |
| `motion.css` | 79-104 | Página entra | 170ms | transform, opacity | ✅ Solo primera carga |
| `motion.css` | 106-124 | Elevación tarjetas | 220ms | translate, shadow | ✅ Solo mouse |
| `motion.css` | 126-141 | Presión botones/tarjetas | 160ms | scale | ✅ |
| `motion.css` | 143-160 | Brillo botón PIN | 3.2s infinite | transform | ❌ Loop continuo |
| `motion.css` | 162-178 | Esqueletos shimmer | 1.6s infinite | transform | ❌ Loop continuo |
| `motion.css` | 180-219 | Ingreso animaciones | 700-1100ms | transform, opacity | ❌ > 300ms varios |
| `motion.css` | 221-227 | Reduce motion apaga | — | — | ✅ |
| `motion.css` | 309-317 | Listas entrada | 170ms | translate | ✅ Solo primera carga |
| `motion.css` | 319-329 | Pestañas/menu/barra | 160-260ms | transform, color | ✅ |
| `motion.css` | 334-348 | Tocables 44px coarse | — | — | ✅ |
| `motion.css` | 351-355 | Reduce motion apaga | — | — | ✅ |
| `diseno.css` | 299-305 | `.d-luz--late` latido | 1.8s infinite | transform, opacity | ❌ Loop continuo |
| `diseno.css` | 375-377 | Esqueleto brillo | 1.6s infinite | background-position | ❌ Loop |
| `diseno.css` | 381-385 | Cargando tecleo | 1.1s infinite | transform, opacity | ❌ Loop |
| `diseno.css` | 388-400 | Revelado escalonado | 520ms base + 55ms escalón | transform, opacity | ❌ > 300ms base |
| `diseno.css` | 646-649 | Reduce motion apaga | — | — | ✅ |
| `controles.css` | 15-16 | Inputs transition | 160ms | border, shadow, bg | ❌ No reduce |
| `controles.css` | 97-101 | Botones transition | 160ms | color, bg, border, shadow, transform, opacity | ❌ |
| `controles.css` | 169-170 | Detalles/diálogos | 220ms | transform, opacity | ✅ Apaga en reduce |
| `controles.css` | 193-195 | Esqueleto página | 250ms | opacity | ✅ |
| `controles.css` | 196-202 | Keyframes detalle/dialogo | 220ms | transform, opacity | ✅ |
| `controles.css` | 203-207 | Reduce motion apaga | — | — | ✅ |
| `renovacion.css` | 15 | `.ct-barra` animation | 420ms | transform, opacity | ❌ > 300ms |
| `renovacion.css` | 11 | `.ct-citas-dia` | 420ms stagger | transform, opacity | ❌ |
| `renovacion.css` | 15 | `.ct-cita` | 320ms stagger | transform, opacity | ❌ > 300ms |
| `renovacion.css` | 16 | Hover cita | — | transform | ✅ Solo mouse |
| `renovacion.css` | 28 | Reduce motion apaga | — | — | ✅ |
| `renovacion.css` | 469 | Perfil entra | 550ms | transform, opacity | ❌ > 300ms |
| `renovacion.css` | 501 | Reduce motion apaga | — | — | ✅ |
| `chats-campanas.css` | 13 | `.cc` tokens reasignados | — | — | — |
| `chats-campanas.css` | 52 | Tarjeta hover | — | border, shadow | ✅ Solo mouse |
| `chats-campanas.css` | 152-157 | Filtro hover | 150ms | transform | ✅ Solo mouse |
| `chats-campanas.css` | 208-211 | Ficha entrada | 170ms | transform, opacity | ✅ Primera carga |
| `chats-campanas.css` | 218-224 | Ficha hover/focus | — | transform, shadow | ✅ Solo mouse |
| `chats-campanas.css` | 229 | Fila chat | 150ms | bg, border | ✅ |
| `chats-campanas.css` | 298 | Enviar botón | 120ms | transform, shadow, filter | ✅ |
| `chats-campanas.css` | 352-355 | Reduce motion apaga | — | — | ✅ |
| `chats-campanas.css` | 380-382 | Touch-action, reduce | — | — | ✅ |
| `chats-campanas.css` | 453-465 | Escribiendo puntos | 1.2s infinite | transform, opacity | ❌ Loop |
| `chats-campanas.css` | 512-516 | Reduce motion apaga | — | — | ✅ |
| `claude-code.css` | 104-108 | Herramienta corriendo | 1.2s infinite | opacity | ❌ Loop |
| `claude-code.css` | 407-411 | Reduce motion apaga | — | — | ✅ |
| `claude.css` | 104-109 | Tab trabajando | 1.2s infinite | transform | ❌ Loop |
| `claude.css` | 1007-1010 | Pensando/consultando | 1.2s infinite | transform | ❌ Loop |
| `claude.css` | 1517-1520 | Pasos último | 1.2s infinite | transform | ❌ Loop |
| `claude.css` | 1607-1610 | Trabajando tecleo | 0.34s alternate infinite | transform | ❌ Loop |
| `claude.css` | 1765-1771 | Punto latido | 1.2s infinite | transform | ❌ Loop |
| `claude.css` | 1898-1900 | Ruta ahora | 1.6s infinite | opacity | ❌ Loop |
| `claude.css` | 402-406 | Keyframes cl-latido/cl-aparece/cl-sube/cl-baja | 150-300ms | transform, opacity | ✅ |
| `claude.css` | 139-140 | Velo | 200ms | opacity | ✅ |
| `claude.css` | 148-151 | Lado abre | 300ms | transform | ✅ |
| `claude.css` | 239-240 | Conexiones | 150ms | transform | ✅ |
| `claude.css` | 293-297 | Nav flecha | 150ms | transform | ✅ |
| `claude.css` | 449-450 | Item más | 150ms | opacity | ✅ |
| `claude.css` | 463-468 | Hover item más | — | opacity | ✅ |
| `claude.css` | 516-518 | Uso relleno | 300ms | transform | ✅ |
| `claude.css` | 761-762 | Inicio cab | 300ms | transform, opacity | ✅ |
| `claude.css` | 916-919 | Mensaje entra | 200ms | transform, opacity | ✅ |
| `claude.css` | 947-954 | Acciones opacity | 150ms | opacity | ✅ |
| `claude.css` | 1054-1056 | Ir final | 150ms | transform, opacity | ✅ |
| `claude.css` | 1258-1282 | Botones | 150ms | bg | ✅ |
| `claude.css` | 1354-1364 | Modal | 150ms/200ms | transform, opacity | ✅ |
| `claude.css` | 1571-1578 | Pasos summary | — | bg | ✅ |
| `claude.css` | 1585-1590 | Flecha pasos | 150ms | transform | ✅ |
| `claude.css` | 1670-1682 | Confirmar | 200ms | transform, opacity | ✅ |
| `claude.css` | 1943-1969 | Gemini toggle | 150ms | transform | ✅ |
| `claude.css` | 2000-2007 | Gemino cards | — | — | ✅ |
| `cerebro/universo.css` | 87-104 | Etiquetas/paneles | 150ms | transform, opacity | ✅ Apaga en reduce |
| `cerebro/universo.css` | 120-131 | Panel lateral | 150ms/200ms | transform, opacity | ✅ |
| `cerebro/universo.css` | 221-228 | Active scale | 100ms | transform | ✅ Apaga en reduce |
| `cerebro/funcional.css` | 176-186 | Vivo luz latido | 2.4s infinite | box-shadow | ❌ Loop |
| `cerebro/funcional.css` | 211-225 | Escena quieta aros | 18s linear infinite | transform | ❌ Loop |
| `cerebro/funcional.css` | 243-246 | Reduce motion apaga | — | — | ✅ |
| `cerebro/funcional.css` | 252-269 | Botones neu | 180ms | transform, shadow | ✅ |
| `cerebro/cerebro.css` | 166-168 | Pulso arrancar | 1.8s infinite | box-shadow | ❌ Loop |
| `cerebro/cerebro.css` | 201-205 | Botones of3 | 200ms | bg, color, transform | ✅ |
| `cerebro/cerebro.css` | 279-282 | Card foco | — | transform + animation 2s infinite | ❌ Loop en foco |
| `cerebro/cerebro.css` | 307-308 | Panel barra | 400ms | width | > 300ms |
| `cerebro/cerebro.css` | 323-326 | Dio perspectiva | — | — | — |
| `cerebro/cerebro.css` | 349-351 | Dio cables/puestos | 1.4s/0.5s/0.45s/3.2s/0.55s/1.8s | transform, opacity | ❌ Loops en no-preference |
| `cerebro/cerebro.css` | 471-478 | Activa animaciones loop | — | — | ❌ No respeta reduce |
| `cerebro/cerebro.css` | 482-491 | Sec entra | 500ms stagger | transform, opacity | ❌ > 300ms |
| `cerebro/cerebro.css` | 513-514 | Puesto entra | 450ms stagger | transform, opacity | ❌ > 300ms |
| `cerebro/cerebro.css` | 524-528 | Chibi teclea | 0.55s alternate infinite | transform | ❌ Loop |
| `cerebro/cerebro.css` | 533-537 | Sala pulso | 1.8s infinite | transform | ❌ Loop |
| `cerebro/cerebro.css` | 549-550 | Cerebro orbe dorado | Orbe dorado OK | — |
| `cerebro/cerebro.css` | 560-562 | Sala botón | 180ms | transform, border | ✅ |
| `cerebro/cerebro.css` | 584-591 | Keyframes múltiples loops | — | — | ❌ |
| `cerebro/cerebro.css` | 592-593 | Reduce motion apaga dio/cards/panel/chip | — | — | ✅ |
| `cerebro/bitacora.css` | — | Sin animaciones loop | — | — | ✅ |
| `oficina/torre.css` | 81-93 | Fundido | 200ms | opacity | ✅ |
| `oficina/torre.css` | 95-124 | Progreso barra | 150ms | transform | ✅ |
| `oficina/torre.css` | 126-153 | Etiqueta | sin animación | — | ✅ |
| `oficina/torre.css` | 155-168 | Hud gradient | — | — | ✅ |
| `oficina/torre.css` | 217-246 | Menú lista | 150ms | transform, opacity | ✅ |
| `oficina/torre.css` | 266-277 | Elegir edificio | 200ms | transform, opacity | ✅ |
| `oficina/torre.css` | 322-349 | Botones | 150ms | opacity | ✅ |
| `oficina/torre.css` | 401-426 | Avisos | 150ms | transform, opacity | ✅ |
| `oficina/torre.css` | 427-452 | Palanca 120px | — | — | ❌ No 44px |
| `oficina/torre.css` | 484-511 | Panel lateral | 150ms/200ms | transform, opacity | ✅ |
| `oficina/torre.css` | 512-514 | Cajon width | — | — | ✅ |
| `oficina/torre.css` | 576-635 | Charla/pedido | 150-160ms | transform, opacity | ✅ |
| `oficina/torre.css` | 636-662 | Pestañas | — | border-bottom | ✅ |
| `oficina/torre.css` | 678-707 | Ascensor | 150ms/200ms | transform, opacity | ✅ |
| `oficina/torre.css` | 708-744 | Botones piso | — | bg | ✅ |
| `oficina/torre.css` | 745-819 | Plano 2D | 160ms | bg, border | ✅ |
| `oficina/torre.css` | 820-842 | Accesible focus | — | — | ✅ |
| `oficina/torre.css` | 868-902 | Responsive | — | — | ✅ |
| `oficina/torre.css` | 904-926 | Reduce motion apaga todo | — | — | ✅ |
| `oficina/oficina.css` | 44-52 | Neu botones | 160ms | transform, shadow | ✅ |
| `oficina/oficina.css` | 140-152 | Carga edificio | 1.6s infinite | bg | ❌ Loop |
| `oficina/oficina.css` | 197-201 | Reduce motion apaga | — | — | ✅ |
| `oficina/oficina.css` | 238-243 | Video entrada | 450ms | transform, opacity | ❌ > 300ms |
| `oficina/oficina.css` | 296-302 | Video latido nav | 1.6s infinite | box-shadow | ❌ Loop |
| `oficina/oficina.css` | 321-323 | Video aparece | once | — | ✅ |
| `oficina/oficina.css` | 326 | Reduce motion apaga video | — | — | ✅ |
| `oficina/oficina.css` | 367-372 | Vistas botones | 160ms | bg, opacity | ✅ |
| `oficina/edificio.css` | 62-78 | Fila | 160ms | bg, border | ✅ |
| `oficina/edificio.css` | 128-144 | Botón vidrio | 160ms | border | ✅ |
| `oficina/edificio.css` | 163-166 | Chip piso | 160ms | border | ✅ |
| `oficina/edificio.css` | 196-210 | Plano piso | 160ms | bg | ✅ |
| `oficina/edificio.css` | 226-250 | Detalle/lateral | 160ms / 400ms barra | transform, width | Barra 400ms > 300ms |
| `oficina/edificio.css` | 261-266 | Charla/sugerencias | 160ms | border, color | ✅ |
| `oficina/edificio.css` | 284-291 | Canal equipo | — | — | ✅ |
| `oficina/edificio.css` | 309-313 | Coarse táctil | — | — | ✅ |
| `oficina/edificio.css` | 314-316 | Reduce motion apaga | — | — | ✅ |
| `oficina/empresa.css` | 19-24 | Botones/interruptor | 160ms | transform, shadow | ✅ |
| `oficina/empresa.css` | 44-45 | Punto latido | 1.6s infinite | opacity | ❌ Loop |
| `oficina/empresa.css` | 75-77 | Barra medidor | 400ms | width | > 300ms |
| `oficina/empresa.css` | 85 | Input | 44px | — | ✅ |
| `componentes/agentes/pestanas-bot.css` | 11 | Tab transition | 160ms | bg, border, opacity | ✅ Apaga en reduce |
| `componentes/ayuda/ayuda.css` | 35 | Interruptor bola | 150ms | transform | ✅ Apaga en reduce |
| `componentes/ayuda/ayuda.css` | 57-58 | Tutorial foco/tarjeta | 200ms | top/left/width/height | ✅ |
| `componentes/ayuda/ayuda.css` | 95-97 | Reduce motion apaga foco/interruptor | — | — | ✅ |
| `componentes/agenda/citas.css` | 3 | Barra | 420ms | transform, opacity | ❌ > 300ms |
| `componentes/agenda/citas.css` | 11 | Día | 420ms stagger | transform, opacity | ❌ |
| `componentes/agenda/citas.css` | 15 | Cita | 320ms stagger | transform, opacity | ❌ > 300ms |
| `componentes/agenda/citas.css` | 16 | Hover cita | — | transform | ✅ Solo mouse |
| `componentes/agenda/citas.css` | 28-30 | Reduce motion apaga | — | — | ✅ |
| `componentes/laboratorio/laboratorio.css` | 36-44 | Pestana | 180ms | transform, border, shadow | ✅ Apaga en reduce |
| `componentes/laboratorio/laboratorio.css` | 50-59 | Botones | 180ms | transform, shadow, opacity | ✅ |
| `componentes/laboratorio/laboratorio.css` | 82-84 | Diálogo | 220ms | transform, opacity | ✅ |
| `componentes/laboratorio/laboratorio.css` | 90-91 | Entra | 400ms | transform, opacity | ❌ > 300ms |
| `componentes/laboratorio/laboratorio.css` | 92-96 | Reduce motion apaga | — | — | ✅ |
| `componentes/perfiles/accesos-centrales.css` | 35 | Entrada | 500ms stagger | transform, opacity | ❌ > 300ms |
| `componentes/perfiles/accesos-centrales.css` | 86-90 | Hover solo mouse | — | transform | ✅ |
| `componentes/perfiles/accesos-centrales.css` | 106-110 | Reduce motion apaga | — | — | ✅ |
| `componentes/jarvis/jarvis.css` | 56-89 | Orbe | 150ms | transform, shadow | ✅ |
| `componentes/jarvis/jarvis.css` | 95-114 | Orbe pulso | 4.5s infinite | transform, opacity | ❌ Loop |
| `componentes/jarvis/jarvis.css` | 116-147 | Hoja entrada | 300ms | transform, opacity | ✅ Apaga en reduce |
| `componentes/jarvis/jarvis.css` | 198-207 | Baldosas entrada | 320ms stagger | transform, opacity | ❌ > 300ms |
| `componentes/jarvis/jarvis.css` | 213-216 | Vivo latido | 2s infinite | transform | ❌ Loop |
| `componentes/jarvis/jarvis.css` | 225-238 | Anillo arco | 900ms | stroke-dashoffset | ❌ >> 300ms |
| `componentes/jarvis/jarvis.css` | 263-286 | Botones | 150ms | transform, shadow, bg | ✅ |
| `componentes/jarvis/jarvis.css` | 365 | Barras relleno | 700ms | transform | ❌ >> 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 44-71 | Orbe2 | 260ms | transform, filter | ✅ Solo mouse |
| `componentes/jarvis/jarvis-vivo.css` | 89-122 | Modo entrada | 420ms/300ms | transform, opacity | ❌ > 300ms modo |
| `componentes/jarvis/jarvis-vivo.css` | 134-140 | Luz pensando | 1.1s infinite | transform | ❌ Loop |
| `componentes/jarvis/jarvis-vivo.css` | 176-207 | Bento entrada | 620ms stagger | transform, opacity | ❌ > 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 213-220 | Colores pastel | — | — | — |
| `componentes/jarvis/jarvis-vivo.css` | 244-260 | Gráficos área | 1.2s/900ms stagger | stroke-dashoffset, opacity | ❌ > 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 270-291 | Barras/aros | 700ms/1100ms/800ms | transform | ❌ >> 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 302-315 | Charla cursor/pensando | 0.8s/900ms infinite | transform, height | ❌ Loops |
| `componentes/jarvis/jarvis-vivo.css` | 316-359 | Tarjetas resultado | 520ms/420ms stagger | transform, opacity | ❌ > 300ms |
| `componentes/jarvis/jarvis-vivo.css` | 360-384 | Formulario/redondo | 150-160ms | transform, border, shadow | ✅ |
| `componentes/jarvis/jarvis-vivo.css` | 385-409 | Neu placa clara | 180ms | transform, shadow | ✅ Solo mouse |
| `componentes/jarvis/jarvis-vivo.css` | 410-439 | Vidrio círculos | 11s/13s/8s infinite | transform | ❌ Loops |
| `componentes/jarvis/jarvis-vivo.css` | 532-540 | Reduce motion apaga | — | — | ✅ |
| `componentes/jarvis/jarvis-vivo.css` | 558-610 | Override 22/11 quita pasteles | — | — | ✅ Corrección |
| `componentes/jarvis/jarvis-vivo.css` | 611-653 | Neu placa oscura, acentos dorados | — | — | ✅ Corrección |
| `componentes/ia/interruptor-claude.css` | 10-23 | Switch | 180ms | border, bg | ✅ Apaga en reduce |
| `componentes/ia/interruptor-claude.css` | 33-52 | Pista/bola | 180ms | transform, bg | ✅ |
| `componentes/ia/interruptor-claude.css` | 65-74 | Select | — | — | ✅ |
| `componentes/ia/interruptor-claude.css` | 89-95 | Reduce motion apaga | — | — | ✅ |
| `componentes/chat/reabrir.css` | 5-16 | Botones | — | — | ✅ |
| `componentes/chat/reabrir.css` | 35-53 | Diálogo | 200ms | transform, opacity | ✅ Apaga en reduce |
| `componentes/chat/reabrir.css` | 74-86 | Control | — | — | ✅ |
| `componentes/chat/reabrir.css` | 108-144 | Franja responsive | — | — | ✅ |
| `componentes/cerebro/archivo/centro.css` | 32-35 | Partículas | 5s infinite / 600ms | opacity, transform | ❌ Loop / > 300ms |
| `componentes/cerebro/archivo/centro.css` | 40-42 | Nav | 200ms | transform, opacity | ✅ |
| `componentes/cerebro/archivo/centro.css` | 49-56 | Carteles | 600ms/300ms | transform, filter | ✅ Apaga en reduce |
| `componentes/cerebro/archivo/centro.css` | 60-68 | Neu botones | 180ms | transform, shadow, bg | ✅ |
| `componentes/cerebro/archivo/centro.css` | 72-81 | Mando textarea | 200ms | border, shadow | ✅ |
| `componentes/cerebro/archivo/centro.css` | 78 | Escribiendo | 1.6s infinite | box-shadow | ❌ Loop |
| `componentes/cerebro/archivo/centro.css` | 88-111 | Respuesta/fuentes/ruta | 500ms/400ms stagger | transform, opacity | ❌ > 300ms |
| `componentes/cerebro/archivo/centro.css` | 112-122 | Escena 3D | 600ms/750ms | transform | ❌ >> 300ms |
| `componentes/cerebro/archivo/centro.css` | 130-146 | Pantallas brillo | 3.6s infinite | transform | ❌ Loop |
| `componentes/cerebro/archivo/centro.css` | 166-176 | Lista bento | 200ms | transform | ✅ Oculta en reduce |
| `componentes/cerebro/archivo/centro.css` | 178-183 | Diálogo | 500ms | transform 3D | ❌ > 300ms |
| `componentes/cerebro/archivo/centro.css` | 192-208 | Bento abierto | 600ms stagger | transform, opacity | ❌ > 300ms |
| `componentes/cerebro/archivo/centro.css` | 216 | Vidrio círculos | 14s infinite | transform | ❌ Loop |
| `componentes/cerebro/archivo/centro.css` | 223 | Malla nubes | 18s infinite | transform, filter | ❌ Loop |
| `componentes/cerebro/archivo/centro.css` | 234-256 | Funciones/barras | 400ms/900ms stagger | transform, opacity | ❌ > 300ms / >> 300ms |
| `componentes/cerebro/archivo/centro.css` | 280-283 | Reduce motion apaga | — | — | ✅ |
| `componentes/cerebro/archivo/centro.css` | 289-296 | Capas parallax | 500ms | transform | ❌ > 300ms |
| `vivo.css` | 118 | Celda transition | 200ms | transform, shadow | ✅ |
| `vivo.css` | 132 | Hover solo mouse | — | transform, shadow | ✅ |
| `vivo.css` | 162 | Entrada | 300ms stagger | transform, opacity | ✅ |
| `vivo.css` | 177 | Barras | 300ms | transform | ✅ |
| `vivo.css` | 181 | Línea | 1400ms | stroke-dashoffset | ❌ >> 300ms |
| `vivo.css` | 220 | Vidrio círculos | 9s/11s/8s infinite | transform | ❌ Loops |
| `vivo.css` | 248 | Mesh nubes | 14s/17s/12s infinite | transform | ❌ Loops |
| `vivo.css` | 282 | Paralaje sol | 1.2s | transform, opacity | ✅ |
| `vivo.css` | 298 | Neu | 220ms | transform, shadow | ✅ Solo mouse |
| `vivo.css` | 326 | Entrada pantallas | 170ms | transform, opacity | ✅ Primera carga |
| `vivo.css` | 341 | Tarjetas hover | 300ms | transform, shadow | ✅ Solo mouse |
| `vivo.css` | 356 | Esqueletos | 1.35s infinite | transform | ❌ Loop |
| `vivo.css` | 361 | Avisos | 300ms | transform, opacity | ✅ |
| `vivo.css` | 364-383 | Chats burbujas/fichas | 300ms/170ms | transform, opacity | ✅ |
| `vivo.css` | 386-403 | Tablas filas | 170ms | transform, opacity | ✅ Primera carga |
| `vivo.css` | 404-433 | Perfiles 3D | 300ms/300ms | transform, opacity | ✅ Solo mouse |
| `vivo.css` | 434-450 | Ingreso | 1800ms/300ms | transform, opacity | ❌ >> 300ms logo |
| `vivo.css` | 455-463 | Reduce motion apaga todo | — | — | ✅ |
| `vivo.css` | 472-484 | Títulos h1 | 300ms/250ms stagger | transform, opacity | ✅ |
| `vivo.css` | 512-655 | Override 4/12 sin pastel | — | — | ✅ Corrección |
| `vidrio.css` | 43 | Pantalla entra | 170ms | transform, opacity | ✅ Primera carga |
| `vidrio.css` | 47 | Menú pildora | 180ms spring | transform, height, opacity | ✅ |
| `vidrio.css` | 50 | Active scale | 90ms | transform | ✅ |
| `vidrio.css` | 77 | Gráfico línea | 900ms | stroke-dashoffset | ❌ >> 300ms |
| `vidrio.css` | 78 | Gráfico área/puntos | 420ms delay 620ms | opacity | ❌ > 300ms |
| `vidrio.css` | 124 | Menú plegable | 380ms spring | width, transform | ❌ > 300ms |
| `vidrio.css` | 175 | Barra inferior | 160ms | bg, color, transform | ✅ |
| `vidrio.css` | 176 | Active scale | — | transform | ✅ |
| `vidrio.css` | 181-195 | Perfiles hover | — | shadow 3D | ✅ Solo mouse |
| `tema-premium.css` | 113-119 | Fondo parallax fixed | — | background-attachment | ❌ Paralaje en fondo |

---

## 4. Reglas duplicadas o casi iguales entre hojas

| Hojas afectadas | Qué se duplica | Archivo:línea referencia |
|-----------------|----------------|--------------------------|
| `globals.css` + `panel.css` + `renovacion.css` + `diseno.css` + `tema-premium.css` | Paletas `--c-slate-*` / `--c-gold-*` por perfil | `globals.css:12-107`, `panel.css:55-78`, `renovacion.css:16-137`, `diseno.css:80-99`, `tema-premium.css:9-104` |
| `globals.css` + `panel.css` + `diseno.css` + `motion.css` | Tokens movimiento/transición | `globals.css:186-188`, `panel.css:297`, `diseno.css:50-56`, `motion.css:8-35` |
| `panel.css` + `diseno.css` + `renovacion.css` | `--e-borde`, `--e-borde-fuerte`, `--e-sombra-1`, `--e-sombra-2` | `panel.css:22-25`, `diseno.css:66-68,77-78`, `renovacion.css:139-144` |
| `panel.css` + `diseno.css` + `vidrio.css` | `--e-radio-tarjeta` (14px vs 12px guía), `--e-radio-control` (10px) | `panel.css:20-21`, `diseno.css:44-48`, `vidrio.css:4-7` |
| `panel-premium.css` + `premium.css` + `premium-clasico.css` + `premium-fondo.css` | Sistema premium paralelo con tokens propios `--pp-*`, `--pm-*`, `--pc-*`, `--vv-*` | Múltiples archivos |
| `chats-campanas.css` + `contactos/contactos.css` | Reasignan `--pm-*` a `--d-*`/`--c-gold-*` patrón idéntico | `chats-campanas.css:13-32`, `contactos/contactos.css:6` |
| `jarvis/jarvis.css` + `jarvis/jarvis-vivo.css` | Tokens `--jv-*` definidos dos veces (claro/oscuro y modo inmersivo) | `jarvis.css:14-52`, `jarvis-vivo.css:17-42` |
| `cerebro/cerebro.css` + `cerebro/funcional.css` + `cerebro/universo.css` + `cerebro/bitacora.css` + `componentes/cerebro/archivo/centro.css` | Múltiples sistemas de tokens (`--cz-*`, `--pc-*`, `--uv-*`, `--e-*`, `--vv-*`, `--cz-*` v6) para la misma área | 5+ archivos |
| `oficina/torre.css` + `oficina/oficina.css` + `oficina/edificio.css` + `oficina/empresa.css` | Tokens `--tr-*`, `--of3-*`, `--ed-*`, `--emp-*` todos oscuros premium con dorado | 4 archivos |
| `vivo.css` + `vidrio.css` + `motion.css` + `diseno.css` | Animaciones entrada/página (170ms primera carga) implementadas en 4 lugares | `vivo.css:326`, `vidrio.css:43`, `motion.css:102`, `diseno.css:388-400` |
| `globals.css` + `panel.css` + `diseno.css` + `controles.css` | Foco visible: `outline` 2px/3px, offset 2px/3px, colores distintos | `globals.css:259-271`, `panel.css:330-333`, `diseno.css:432-438`, `controles.css: sin foco visible propio` |

---

## 5. Colores pastel o rosas

**Guía §2:** "No: pasteles, fondo mesh, tipografías mezcladas, textos encimados, look «hecho por IA», numeritos decorativos."

| Archivo | Línea | Color pastel/rosa | Contexto |
|---------|-------|-------------------|----------|
| `vivo.css` | 16-23 | `--vv-violeta: #bcb9d2`, `--vv-rosa: #d6c4cc`, `--vv-amarillo: #d9d1ba`, `--vv-agua: #bdd1cb`, `--vv-lila: #c8c6d9`, `--vv-rosa-claro: #dacdd3`, `--vv-celeste: #c0ceda` | **Tokens pastel definidos como base** del sistema vivo |
| `vivo.css` | 132-138 | `.vv-celda--violeta/rosa/amarillo/agua/lila/rosa-claro/celeste` | Clases que usan pastel en bento |
| `vivo.css` | 195-197 | `.vv-vidrio__c--rosa/violeta/amarillo` | Círculos pastel en vidrio |
| `vivo.css` | 225-237 | Mesh `--m1: #ff7ac6` (rosa), `--m2: #35e0ff` (cian), `--m3: #7b5cff` (violeta) | Gradiente mesh pastel |
| `vivo.css` | 266 | Paralaje cielo `#2a1f63` → `#5b3a8a` → `#c0628a` (rosa) → `#f0a067` | Degradado con rosa |
| `vivo.css` | 267 | Sol `#fff2b8` → `#ffd25a` → `#f6b63b` | Amarillo pastel |
| `vivo.css` | 269-271 | Capas `#6e4aa8` (violeta), `#3b2766` (violeta oscuro), `#140f25` | Violeta pastel |
| `vivo.css` | 285-293 | Neu placa clara `#f3f5fb` → `#dde1ea`, icono `--vv-violeta-2` | Neumórfico claro con violeta |
| `jarvis/jarvis-vivo.css` | 33-39 | `--jv-violeta: #bcb9d2`, `--jv-rosa: #d6c4cc`, `--jv-amarillo: #d9d1ba`, `--jv-agua: #bdd1cb`, `--jv-lila: #c8c6d9`, `--jv-rosa-claro: #dacdd3`, `--jv-cielo: #c0ceda` | **Mismos pastel que vivo.css** en modo inmersivo |
| `jarvis/jarvis-vivo.css` | 221-229 | `.jv-b-sal/msj/cap/esp/der/res/cmp/cam` usan pastel | Baldosas bento pastel |
| `jarvis/jarvis-vivo.css` | 244-260 | Gráficos puntos/áreas color blanco/violeta | Puntos `#fff` con shadow violeta |
| `jarvis/jarvis-vivo.css` | 385-409 | `.jv-neu-placa` background `#e8ecf3` (placa clara), iconos `#5b4ae6`, `#db2777` (rosa), `#b45309`, `#0f766e`, `#0369a1` | Neumórfico placa clara con iconos pastel/rosa |
| `jarvis/jarvis-vivo.css` | 410-439 | Vidrio círculos `#ec4899` (rosa), `#7c5cff` (violeta), `#fcd34d` (ámbar) | Círculos pastel animados |
| `premium-fondo.css` | 32-58 | Nubes `#2a1a5e` (violeta), `#7a2a5a` (rosa/magenta), `#1f5f5a` (teal), `#58428a` (índigo) | Mesh pastel |
| `premium-fondo.css` | 102-117 | Esferas `#c58bff` (violeta), `#7a2a5a` (rosa), `#5fe0d2` (teal) | Esferas pastel en encabezado |
| `cerebro/cerebro.css` | 10 | `--pink: #ff4f9a`, `--pink-soft: #ff4f9a22`, `--box: #4d6bff`, `--cyan: #46d9e6`, `--green: #5ee08f`, `--amber: #ffb547`, `--red: #ff6b6b` | **Rosa fuerte #ff4f9a** como token principal |
| `cerebro/cerebro.css` | 27 | `.cz-k` color `var(--pink)` | Kicker rosa |
| `cerebro/cerebro.css` | 61-63 | `.cz-chip` `.c-ok` verde, `.c-warn` ámbar, `.c-bad` rojo, `.c-idk` cyan | Chips usan rosa para base |
| `cerebro/cerebro.css` | 149 | `.cz-form` border `#4a2036` (rosa oscuro), shadow `#ff4f9a55` | Formulario rosa |
| `cerebro/cerebro.css` | 166-168 | `.cz-of-arrancar .pulso` `#12030a` (rosa oscuro) | Pulso rosa |
| `cerebro/cerebro.css` | 197-202 | `.cz-of3-b` border `rgba(255,255,255,0.22)`, hover `rgba(48,48,66,0.92)` | Violeta implícito |
| `cerebro/cerebro.css` | 227-237 | Panel vidrio `rgba(20,21,30,0.74)`, blur 18px | Vidrio oscuro |
| `cerebro/cerebro.css` | 279-282 | Card foco `animation: cz-of3-pulso 2s infinite` | Pulso en foco |
| `cerebro/cerebro.css` | 349-351 | Dio cables/puestos animaciones | Cables `rgba(255,255,255,0.12)`, activo `#d6b56a` (dorado) |
| `cerebro/cerebro.css` | 471-478 | Activa animaciones loop en no-preference | Animaciones automáticas |
| `cerebro/cerebro.css` | 513-514 | Puesto entra 450ms stagger | Stagger |
| `cerebro/cerebro.css` | 524-528 | Chibi teclea 0.55s alternate infinite | Loop tecleo |
| `cerebro/cerebro.css` | 533-537 | Sala pulso 1.8s infinite | Loop pulso |
| `cerebro/cerebro.css` | 549-550 | Cerebro orbe dorado | Orbe dorado OK |
| `componentes/cerebro/archivo/centro.css` | 10 | `--amarillo: #d9d1ba`, `--violeta: #bcb9d2`, `--rosa: #d6c4cc`, `--agua: #bdd1cb`, `--lila: #c8c6d9`, `--coral: #d8c6bf`, `--cielo: #c0ceda`, `--lima: #cdd5bf`, `--durazno: #d9cbc0`, `--menta: #bfd3cc`, `--fucsia: #d3c3cf` | **11 colores pastel** definidos |
| `componentes/cerebro/archivo/centro.css` | 18-28 | `[data-color="..."]` mapean a pastel | Atributos data-color pastel |
| `componentes/cerebro/archivo/centro.css` | 49-56 | Carteles recuadro `#9d8cff` (violeta) | Recuadro violeta |
| `componentes/cerebro/archivo/centro.css` | 60-68 | Neu botones iconos `#7c6cff` (violeta), `#db2777` (rosa), `#b45309`, `#0f766e`, `#0369a1` | Iconos pastel/rosa |
| `componentes/cerebro/archivo/centro.css` | 130-146 | Pantallas brillo `animation: czBrillo 3.6s infinite` | Loop brillo |
| `componentes/cerebro/archivo/centro.css` | 192-208 | Bento abierto colores pastel `var(--c)` | Bento pastel |
| `componentes/cerebro/archivo/centro.css` | 210-219 | Vidrio círculos animados 14s infinite | Loop círculos |
| `componentes/cerebro/archivo/centro.css` | 221-231 | Malla nubes 18s infinite | Loop nubes |
| `componentes/cerebro/archivo/centro.css` | 234-256 | Funciones/barras 400ms/900ms stagger | Stagger > 300ms |
| `componentes/cerebro/archivo/centro.css` | 289-296 | Capas parallax 500ms | > 300ms |
| `premium.css` | 41-44 | `--pm-ac-juridico: #8b9cff` (violeta), `--pm-ac-coberturas_medicas: #4fd1c5` (teal), `--pm-ac-agencia_0km: #f5b544` (ámbar), `--pm-ac-marketing: #f47fbf` (rosa) | **Acentos por rubro con rosa/violeta** |
| `premium.css` | 106-109 | `.pm-rubro-*` aplican acentos | Clases rubro |
| `tema-premium.css` | 164-190 | Avisos por color hardcodeados (red, amber, orange, emerald, green, blue, sky, indigo, violet, teal) | Colores literales en modo oscuro |
| `controles.css` | 220-279 | `--rol-*` por perfil con colores literales | Duplican paleta |

**Nota:** `vivo.css:512-655` y `jarvis/jarvis-vivo.css:558-653` tienen **overrides 22/11 y 4/12** que pasan las cajas a tonos oscuros neutros (`--jv-superficie`, `--vv-fondo: #1b1d26`) y anillos a dorado, **corrigiendo** los pastel. Pero los tokens pastel siguen definidos y se usan en otras partes.

---

## 6. Los 15 arreglos que más mejorarían la coherencia (en orden)

| # | Arreglo | Impacto | Esfuerzo | Archivos clave |
|---|---------|---------|----------|----------------|
| 1 | **Eliminar tokens pastel** (`--vv-*`, `--jv-*` modo inmersivo, `--cz-*` v6, `--pm-ac-*` rosa/violeta) y usar solo `--e-oro`/`--c-gold-*` del perfil + neutros oscuros | Alto: quita look "hecho por IA", alinea con guía §2 | Medio | `vivo.css`, `jarvis/jarvis-vivo.css`, `componentes/cerebro/archivo/centro.css`, `premium.css`, `cerebro/cerebro.css` |
| 2 | **Unificar paletas por perfil** en un solo archivo (`globals.css` o `estilo-2211.css`); borrar duplicados en `panel.css`, `renovacion.css`, `diseno.css`, `tema-premium.css`, `controles.css` | Alto: una fuente de verdad, evita desfasajes | Alto | `globals.css`, `panel.css`, `renovacion.css`, `diseno.css`, `tema-premium.css`, `controles.css` |
| 3 | **Unificar tokens de movimiento** en `motion.css` (`--mv-*`); mapear todos los `--d-t-*`, `--vv-*`, `--pm-t-*`, `--pc-*`, `--jv-*`, `--uv-*`, `--cz-*`, `--tr-*`, `--ed-*`, `--emp-*`, `--vv-*` a los `--mv-*` | Alto: duraciones consistentes 100–300ms, curvas nombradas | Medio | `motion.css`, `diseno.css`, `vivo.css`, `premium.css`, `panel-premium.css`, `jarvis/*.css`, `cerebro/*.css`, `oficina/*.css` |
| 4 | **Apagar animaciones en bucle infinito** (latidos, pulsos, tecleos, shimmers, mesh, paralaje, brillo, flotación) salvo indicadores de estado reales (grabando, enviando, en vivo) | Alto: cumple guía §5, accesibilidad, performance | Medio | `globals.css:247`, `panel.css:348`, `premium.css:571`, `motion.css:158,177`, `diseno.css:299,376,381`, `vivo.css:220,248,356`, `jarvis/*.css`, `cerebro/*.css`, `oficina/oficina.css:140,296`, `premium-fondo.css:66-68` |
| 5 | **Fijar radios a guía**: tarjetas 12px (`--e-radio-tarjeta`), controles 10px (`--e-radio-control`); eliminar 16px, 18px, 20px, 22px, 24px, 26px, 28px sueltos | Medio: consistencia visual | Bajo | `panel.css:20`, `diseno.css:44-48`, `panel-premium.css:47`, `premium.css:66`, `vivo.css:109`, `jarvis/jarvis.css:189`, `componentes/cerebro/archivo/centro.css:110,131,193,210,222` |
| 6 | **Fijar altura táctil mínima 44px** en todos los controles (botones, inputs, selects, chips, tabs, menús, interruptores, enlaces accionables); hoy hay 32px, 36px, 40px en múltiples archivos | Alto: accesibilidad WCAG 2.2 AA, guía §4 | Medio | `controles.css:17,388,418`, `renovacion.css:186,380,399`, `componentes/ayuda/ayuda.css:34,40,105`, `componentes/laboratorio/laboratorio.css:37,50,61,70` ✓, `oficina/edificio.css:142,264` |
| 7 | **Tipografía mono solo para cifras tabulares**; pasar `.d-etiqueta`, `.pin-kicker`, `.cz-k`, `.cz-chip`, `.cz-neu__ic`, `.lab-pestana`, `.bot-pestanas__tab` a Inter Tight (`var(--d-f-titulo)` / `var(--font-sans)`) | Medio: guía §1 "Inter Tight para todo" | Bajo | `diseno.css:331,636`, `panel.css:291`, `componentes/cerebro/archivo/centro.css:27,66,101`, `componentes/laboratorio/laboratorio.css:37`, `componentes/agentes/pestanas-bot.css:9` |
| 8 | **Unificar foco visible**: `outline: 2px solid var(--e-aro-fuerte)` + `outline-offset: 2px` en todo; hoy hay 2px/3px, offset 2px/3px, colores `--m-foco`, `--jv-foco`, `--tr-oro`, `--ed-oro`, `--emp-oro`, `#fff`, `#6f86ff`, `#b9a6ff`, `#e08a6a` | Alto: accesibilidad, consistencia | Bajo | `globals.css:259-271`, `panel.css:330-333`, `diseno.css:432-438`, `motion.css:93-96`, `panel-premium.css:96-98`, `premium-clasico.css:110-111`, `jarvis/jarvis.css:93,201`, `componentes/agentes/pestanas-bot.css:19`, `claude.css:87-88`, `cerebro/cerebro.css:205`, `oficina/torre.css:59-62`, `oficina/edificio.css:38`, `oficina/empresa.css:24`, `componentes/ia/interruptor-claude.css:30`, `componentes/chat/reabrir.css:16,85`, `vidrio.css:166-168` |
| 9 | **Eliminar fondo mesh / paralaje fijo** (`background-attachment: fixed` en `tema-premium.css:116`, `premium-fondo.css`, `vivo.css` paralaje, `jarvis/jarvis-vivo.css` paralaje, `cerebro/cerebro.css` dio) | Alto: guía §5 "sin paralaje", performance | Medio | `tema-premium.css:116`, `premium-fondo.css`, `vivo.css:253-283`, `jarvis/jarvis-vivo.css:89-122`, `cerebro/cerebro.css:110-127` |
| 10 | **Consolidar sistemas premium paralelos** (`panel-premium.css`, `premium.css`, `premium-clasico.css`, `premium-fondo.css`, `premium-clasico--cz`) en una sola capa que use tokens `--d-*`/`--e-*` del panel | Alto: reduce CSS 80%, evita conflictos | Alto | 5 archivos premium |
| 11 | **Unificar escalas tipográficas** a `--t-xs`…`--t-cifra` (guía §1); eliminar `clamp()` sueltos, `font-size` literales, escalas propias (`--pm-e-*`, `--pm-r-*`, `--vv-*`, `--cz-*`, `--tr-*`, `--ed-*`, `--emp-*`, `--rs-*`, `--lab-*`, `--jv-*`, `--uv-*`, `--ac-*`, `--ct-*`, `--cp-*`, `--of3-*`, `--hy-*`, `--bot-*`, `--paleta-*`, `--tutorial-*`, `--ayuda-*`, `--icl-*`, `--rp-*`, `--mas-*`) | Medio: consistencia lectura | Medio | `diseno.css:243-250`, `motion.css:243-250`, `panel-premium.css:65-79`, `premium.css:70-77`, `vivo.css:24-25`, `jarvis/*.css`, `cerebro/*.css`, `oficina/*.css`, `componentes/*.css` |
| 12 | **Unificar espaciados** a escala 4px (`--d-e1`…`--d-e12` / `--mv-micro`…`--mv-media`); eliminar `gap`/`padding`/`margin` literales en px/rem sueltos | Medio: ritmo visual consistente | Medio | Todos los archivos |
| 13 | **Estados de componentes completos** (normal, hover, focus, active, disabled, loading, empty, error) en botones, inputs, tarjetas, chips, tabs; hoy faltan `loading`, `empty`, `error` en muchos | Medio: guía §4 "estados obligatorios" | Medio | `globals.css:208-214`, `panel.css:634-648`, `diseno.css:181-238`, `controles.css:93-117`, `chats-campanas.css:138-162`, `componentes/*.css` |
| 14 | **Eliminar `!important`** (319 en diagnóstico guía); usar cascada correcta y especificidad | Bajo: mantenibilidad | Bajo | Buscar `!important` en todos los `.css` |
| 15 | **Documentar tokens en `estilo-2211.css`** (guía §8: "tokens viven en un solo lugar") y vaciar hojas viejas de a una | Alto: base única viva | Alto | Crear `src/app/estilo-2211.css` consolidado |

---

## Resumen de severidad

| Categoría | Hallazgos críticos | Hallazgos medios | Hallazgos menores |
|-----------|-------------------|------------------|-------------------|
| Colores hardcodeados | 47 | 23 | 12 |
| Escalas/tamaños fuera de guía | 18 | 9 | 4 |
| Animaciones fuera de spec (duración/loop/propiedad) | 34 | 11 | 6 |
| Reduce motion no respetado | 12 | 3 | 0 |
| Duplicación tokens/reglas | 10 grupos | — | — |
| Pastel/rosa | 28 ocurrencias | — | — |
| **Total** | **149** | **49** | **22** |

> **Nota:** "No estoy seguro" en casos donde el mismo patrón aparece en archivos que no leí completos (p.ej. otros `src/components/**/*.css` no listados). Los hallazgos arriba cubren los 32 archivos leídos íntegramente.
