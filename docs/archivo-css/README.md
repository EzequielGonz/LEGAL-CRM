# Hojas globales archivadas (20/12/2026 · «una sola capa»)

Plan rector 1.10 a 1.13. Pedido del dueño: «haciendo todo 1 sola capa y no 30 capas superpuestas que afectan el
rendimiento y carga del panel» (20/12) y «sin sumar capa capa capa» (12/12).

`src/app/layout.tsx` cargaba 12 hojas globales apiladas. Ahora carga una sola: `src/app/panel-base.css`, con las
12 hojas como secciones 01 a 12 **en el mismo orden de cascada** (cada sección dice de qué hoja viene) y una
sección 13 nueva. Las hojas originales quedan acá, tal cual estaban antes de fundirlas (orden 9: nada se borra).

## Qué se sacó al fundir (todo guardado en `reglas-pisadas-2026-12-20.css.txt`)

| Qué | Cuánto | Por qué no cambia la pantalla |
|---|---|---|
| Declaraciones pisadas | 135 (7 con `!important`) | Más abajo, el mismo selector y el mismo contexto (o sin `@media`) repetían la propiedad con igual o mayor importancia: nunca llegaban a la pantalla. No se sacó nada cuando la de abajo usaba algo que un navegador viejo podría descartar (dvh, color-mix, oklch, prefijos) ni cuando su lista de selectores tenía uno riesgoso (`:has`, `::-webkit-…`). |
| Reglas que quedaron vacías | 37 | Todas sus declaraciones estaban pisadas. |
| Regla sin pantalla | 1 | `.escena-oscura:not(.sala-perfil)::before`: las tres vistas con `.escena-oscura` llevan `.sala-perfil`. |

## Qué se cambió sin cambiar el aspecto

- **Duraciones a `--mv-*`** (36): 120, 160, 200, 240 y 300 ms pasan a `--mv-instantaneo`, `--mv-rapido`, `--mv-base`,
  `--mv-lento` y `--mv-escena`. Solo la duración, nunca la demora; fuera de «reducir movimiento» y sin `!important`.
  Con «reducir movimiento» la base ya deja todo en 0,01 ms, así que tampoco cambia ahí.
- **Vidrio sin apilar** (sección 13): un vidrio dentro de otro no vuelve a desenfocar.
- **Fondo**: queda uno solo, el de la sección 12 (color del marco más una capa fija quieta de bruma o estrellas,
  con su deriva lenta de noche, que la prueba `diseno-panel` protege). No hay otra capa fija de fondo en la cascada.

## Guardas (tests/unitarias/diseno-guardas.test.ts)

| Guarda | Antes | Ahora |
|---|---|---|
| `!important` en las hojas | 241 | 234 |
| Colores sueltos en las hojas (nueva) | 312 | 281 |
| Hojas globales en `layout.tsx` (nueva) | 12 | 1 |

Las pruebas que miraban una hoja ahora miran su sección con `seccionCss("<hoja>")`
(`tests/unitarias/apoyo-hoja-panel.ts`).

Otras hojas de `src/app` (`chats-campanas`, `mas-premium`, `premium-clasico`, `premium-fondo`) las importa cada
componente y no se tocaron. Las reglas sin uso del 12/12 siguen en `src/app/archivo-estilos/`.
