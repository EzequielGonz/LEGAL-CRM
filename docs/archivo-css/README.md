# Hojas globales archivadas (20/12/2026 · «una sola capa»)

Orden 34 del dueño y plan rector 1.10 a 1.13: «haciendo todo 1 sola capa y no 30 capas superpuestas que afectan el
rendimiento y carga del panel» (20/12) y «sin sumar capa capa capa» (12/12).

`src/app/layout.tsx` cargaba 12 hojas globales apiladas. Ahora carga una sola: `src/app/panel-base.css`, con las 12 como
secciones 01 a 12 **en el mismo orden de cascada** (cada sección dice de qué hoja viene) y una sección 13 nueva. Las hojas
originales quedan acá tal cual estaban en la rama integrada (`claude/laughing-gates-d39826`, c1e49633), ya con la guía
1.0a y los tokens nuevos de `globals.css` (orden 9: nada se borra).

Se rehízo sobre la rama integrada: el avance de `ola1/una-capa` (3697fdef) salió de `main` antes de las 10 pantallas
`visual-*` y de la guía 1.0a. De ese avance se trajeron las pruebas adaptadas (`tests/unitarias/apoyo-hoja-panel.ts`) y la
idea de la sección 13; la fusión se volvió a hacer con un guion que se puede repetir.

## Archivos

| Archivo | Qué es |
|---|---|
| `globals.css` … `retoque.css` | Las 12 hojas originales, sin tocar. |
| `fundir.mjs` | El guion que hizo la fusión (pega las 12 en orden y saca lo pisado). Registro: `panel-base.css` ya es la fuente y se edita a mano. |
| `reglas-pisadas-2026-12-20.css.txt` | Lo que sacó la fusión, cada línea con su sección y la línea que la pisaba. |
| `fondo-estrellado-2026-12-20.css.txt` | La deriva infinita de las estrellas de noche, sacada por la guía (las estrellas quedan, quietas). |
| `tailwind-animaciones-2026-12-20.txt` | `fade-in-up`, `shimmer`, `float` y `glow` de `tailwind.config.ts` (ninguna pantalla las usaba). |
| `verificar-selectores.mjs` | La comprobación sin capturas (abajo). |

## Qué sacó la fusión sin cambiar la pantalla

| Qué | Cuánto | Por qué no cambia la pantalla |
|---|---|---|
| Declaraciones pisadas | 123 | Más abajo, el mismo selector dentro de las mismas reglas @ repetía la propiedad con igual o mayor importancia: nunca llegaban a la pantalla. No se sacó nada cuando la de abajo usa algo que un navegador viejo podría descartar (dvh, color-mix, oklch, prefijos, `text-wrap`, `backdrop-filter`…), ni nada dentro de `@keyframes`. |
| Reglas y bloques que quedaron vacíos | 33 | Todas sus declaraciones estaban pisadas. |

## Qué se cambió a propósito (guía única, `cerebro/diseno-panel.md` §5, §9 y §11)

- `--mv-instantaneo` 120 → 100 ms y `--mv-rapido` 160 → 150 ms (la escala 100 · 150 · 200 · 300).
- `--e-radio-control` 10 → 8 px.
- 58 duraciones sueltas de transiciones y animaciones (120, 160, 200, 240 y 300 ms) usan `--mv-instantaneo`, `--mv-rapido`,
  `--mv-base`, `--mv-lento` y `--mv-escena`. Solo la duración, nunca la demora; nada dentro de «reducir movimiento» ni con
  `!important`. Con «reducir movimiento» esas variables ya bajan a un fundido corto o a 0.
- De noche las estrellas quedan quietas: sin la deriva infinita de 96 s (guía §5). El plan rector 2.3 pide «estrellas en oscuro,
  cielo en claro», así que la capa sigue; de día, la bruma quieta. (Revisión: la primera versión había sacado también las estrellas.)
- Sección 13: un vidrio dentro de otro vidrio no vuelve a desenfocar (casi el mismo aspecto y menos trabajo para la placa de video).
- Fuera de la hoja: `<Cifra>` cuenta en 300 ms por defecto (antes 900); los comentarios de `vivo/cartel.tsx` ya no hablan de
  itálica serif (la hoja ya la pintaba en Inter Tight); `tailwind.config.ts` sin animaciones infinitas ni la de 500 ms.

## Cómo se comprobó sin capturas

`node docs/archivo-css/verificar-selectores.mjs` (sale con 1 si algo se perdió):

- Clases: 629 en las 12 hojas, 502 usadas en `src/` (tsx y ts), **0 perdidas** en `panel-base.css`.
- Selectores: 1395 de 1395; el único que falta es el de la deriva de noche, sacado a propósito.
- Demoras: las 6 que la primera versión había pasado a `--mv-*` (120 y 240 ms) volvieron a su valor literal; las de 120 ms
  habrían bajado a 100.
- Propiedades ganadoras: para cada selector, contexto y propiedad, el valor que gana es el mismo en las 4243, salvo los cambios a
  propósito de la lista de arriba. Una duración pasada a `--mv-*` solo se acepta si, con la escala vieja (120 · 160 · 200 · 240 ·
  300 ms), la declaración queda idéntica y sus demoras siguen escritas igual.

## Guardas (`tests/unitarias/diseno-guardas.test.ts`, solo hacia abajo)

| Guarda | Antes | Ahora |
|---|---|---|
| `!important` en las hojas de `src/app` | 241 | 234 |
| Colores sueltos en las hojas (nueva) | 312 | 284 |
| Colores sueltos en `.tsx` | 489 | 484 |
| Hojas globales en `layout.tsx` (nueva) | 12 | 1 |

Las pruebas que miraban una hoja ahora miran su sección con `seccionCss("<hoja>")` (`tests/unitarias/apoyo-hoja-panel.ts`).

Otras hojas de `src/app` (`chats-campanas`, `mas-premium`, `premium-clasico`, `premium-fondo`) las importa cada componente y
no se tocaron. Las reglas sin uso del 12/12 siguen en `src/app/archivo-estilos/`.
