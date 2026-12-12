# Auditoría naksha:ux-audit del panel · 12/12/2026

Pedido del dueño: «usa /naksha:ux-audit y todas las skills de naksha que la mayoría te sirven». Alcance: Hoy, Chats,
Prospectos, Campañas, Plantillas, Bots, Métricas, Ajustes y el marco común. Quedan afuera /oficina, /claude y /cerebro,
que tienen su propio equipo. Sin datos personales: las capturas son locales, con datos de mentira.

## Cómo se adaptó

`naksha:ux-audit` audita un archivo de Figma contra un brief. Acá no hay Figma: el brief es `cerebro/diseno-panel.md`
más la orden 16 de `ORDENES.md` («panel que sirva, no decoración») y los gustos de `cerebro/DUENO.md`. Lo que se audita
es el código (componentes y hojas de estilo) y capturas locales hechas con Playwright contra una base de mentira.
Se completó con los criterios de `naksha:accessibility-audit`, `naksha:design-qa`, `naksha:lint-design`,
`naksha:dashboard-layout` y `naksha:data-viz-audit`, y con vectorlab-ux-skills (typography, colour-palette, motion,
empty-states, keyboard, icon-buttons). Se cruzó todo con `reviews/hallazgos-2026-12-12.md`.

## Resumen

| | Antes (1482d335) | Después (esta rama) |
|---|---|---|
| Requisitos cumplidos | 4 de 14 (29 %) | 11 de 14 (79 %) |
| Estado | ❌ FALLA | ⚠️ PARCIAL |

## Detalle

| # | Categoría | Requisito (de la guía o la orden) | Antes | Después | Notas |
|---|---|---|---|---|---|
| 1 | Función | Toda cifra, tarjeta o chip accionable lleva a la vista filtrada o resuelve ahí | ❌ | ✅ | Lista abajo. Quedan como dato (sin caja de botón) las cifras que no tienen lista. |
| 2 | Función | Nada decorativo con forma de botón | ❌ | ✅ | Las cajas de cifras sin enlace ya no reaccionan al mouse; las cifras sin lista de una campaña pierden la caja. |
| 3 | Función | Sin línea para enviar, no se ofrece «Responder» | ❌ | ✅ | PO-07: pasa a «Conectar una línea». |
| 4 | Tipografía | Una familia (Inter Tight); serif solo en el logotipo | ⚠️ | ✅ | En oscuro, `main h1` y `.cifra-premium` declaraban Playfair (pisado después); el cartel de Perfiles y el saludo de Jarvis eran serif itálica. Ahora todo Inter Tight. 16 → 6 declaraciones de familia. |
| 5 | Tipografía | Escala 12/14/16/18/22/28/32 | ❌ | ⚠️ | 77 `text-[13px]` y parecidos → clases de la escala (quedan 5, en archivo y fuera de alcance). En CSS, 69 tamaños sueltos (10,5 a 20 px) llevados a la escala; quedan tamaños de display (40/48 px) del cartel de Perfiles. |
| 6 | Tipografía | Pesos 400/500/600 | ❌ | ✅ | 650/700/750/800 → 600; 550 → 500; `font-bold` → `font-semibold`. |
| 7 | Color | Tokens; sin colores sueltos | ⚠️ | ⚠️ | 518 → 489 hex en componentes (ilustraciones sin uso archivadas). Los que quedan están casi todos en la Oficina y el Cerebro (fuera de alcance), en la lámpara dibujada y en `global-error.tsx` (que no puede usar las hojas globales). |
| 8 | Movimiento | 100–300 ms, ease-out, sin rebotes ni loops decorativos | ❌ | ✅ | `--vv-resorte` pasaba de largo (rebote): ahora ease-out sin rebote. Animaciones de 460–900 ms → 300 ms. Sin el brillo que cruzaba botones y cajas. Sin cifras que cuentan desde cero ni tarjetas que se inclinan con el cursor. |
| 9 | Accesibilidad | Foco visible en todo lo nuevo | ✅ | ✅ | Los enlaces nuevos tienen `:focus-visible` con el aro dorado. |
| 10 | Accesibilidad | Nada interactivo sin nombre accesible | ⚠️ | ✅ | PO-08: `ChipEstado` sin texto ya no se pinta. Las cifras-enlace de campaña tienen `aria-label` con la cifra. |
| 11 | Accesibilidad | Objetivos de 44 px; nada tapado | ⚠️ | ⚠️ | Pestañas: se detienen a 44 px de la flecha y la tira no se corre si la activa ya se ve (PO-09/PC-09). El «?» ya tocaba en 44 × 44 con su seudoelemento. Quedan los flotantes del celular (PC-05) y la burbuja de Jarvis sobre las listas (VITA-09). |
| 12 | Texto | Una línea donde alcanza; sin jerga interna | ⚠️ | ✅ | «falta aplicar la migración 0680» → «falta un cambio en la base»; resumen de Campañas repetido, fuera; párrafo de Campañas en una línea. Errores en inglés del proveedor de IA traducidos (VITA-07). |
| 13 | Estados | Error distinto de vacío | ❌ | ✅ | VITA-06: la lista de Chats dice «No se pudo cargar» con «Reintentar» en vez de «No hay conversaciones». |
| 14 | Velocidad | Menos JS de cliente y menos capas de estilo | ❌ | ✅ | Bot IA baja cada pestaña al abrirla; 17 → 12 hojas globales; 163 reglas sin uso archivadas; sin observadores de todo el DOM. |

## Accesos directos nuevos (antes eran tarjetas muertas)

| Pantalla | Qué se toca | Adónde lleva ahora |
|---|---|---|
| Hoy | Chip «Línea X · calidad …» | Líneas del perfil (`/meta/lineas?perfil=`) |
| Hoy | Cada motivo de paro (pausa general, línea, Wasender, campaña pausada, agente apagado) | Configuración › Pausa general, Líneas, Wasender, la campaña o Bot IA › Configuración |
| Hoy | Franja amarilla de una línea o de un freno | La línea o el freno (antes, siempre a Salud) |
| Hoy | «Responder a N» sin línea | «Conectar una línea» → Líneas |
| Campaña (detalle) | Prospectos, Pendientes, Con envío, Respondieron | Destinatarios filtrados (`?estado=…#destinatarios`) |
| Campaña (detalle) | «N envíos fallidos», «N a revisar» | Destinatarios fallidos / a revisar |
| Campañas (lista) | «Enviados», «Respondieron», «N fallaron» de cada tarjeta | La campaña con la lista filtrada |
| Campañas (lista) | Título «Respuesta de «X»» | La campaña, con quienes respondieron |
| Campañas (lista) | Pastillas «N enviando ahora», «N preparadas», «N pausadas» | La campaña si es una; si son varias, la lista |
| Chats / Prospectos | Cajas «Para cerrar» y «Con interés real» | El grupo filtrado de la lista |
| Salud | Tarjeta «Para revisar» | La lista de lo que hay que revisar |
| Perfiles | Llegada sin perfil activo | Dice qué pantalla se pedía y lleva ahí con el perfil elegido (PC-11) |

## Hallazgos de `hallazgos-2026-12-12.md` resueltos en esta rama

VITA-05, VITA-06, VITA-07, VITA-10, PO-05, PO-06, PO-07, PO-08, PO-09, PC-09, PC-10, PC-11. VITA-04 y SE-07 ya estaban
arreglados en la base (el detalle de campaña usa `last_message_at`). Parciales: VITA-09 (el «?» ya medía 44 px de toque;
falta la burbuja de Jarvis y el desborde de 6 px de /hoy, que no se reprodujo con datos de mentira), PC-12 (los botones sin
nombre de /laboratorio son de la pestaña de laboratorio y no se tocaron).

## Lo que queda

- PC-05 y VITA-09: en el celular, los botones flotantes de ayuda y el orbe de Jarvis siguen pudiendo tapar la última fila.
- Bots y Métricas no se pudieron capturar con la base de mentira (las funciones de la base devuelven otra forma y la
  pantalla cae en su error). Se revisaron solo en el código.
- La lámpara dibujada (28 colores sueltos) y `global-error.tsx` (5) quedan como están.
