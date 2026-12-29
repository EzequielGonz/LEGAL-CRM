# Integración «b» · 11/12

Rama `p5/integracion`, copia `/home/user/p5/integracion`, desde `445831d` (cierre de la integración «a»). Sin push, sin main, sin tocar la base real y sin mensajes a personas.

## Qué entró

Veredictos recibidos: `menus` → integrar, `diseno` → corregir. Ninguno era «no integrar», así que entraron los dos, en el orden pedido. Antes de fusionar se comprobó que las dos copias (`/home/user/p5/menus` y `/home/user/p5/diseno`) no tenían cambios sin commitear.

| Orden | Rama (commit) | Commit de fusión | Conflictos y cómo se resolvieron | Después de la fusión |
|---|---|---|---|---|
| 1 | `p5/menus` (eee9ece) | `3219ff5` | Ninguno. | TC ok · TC de pruebas ok · unitarias 1434/1434 |
| 2 | `p5/diseno` (ef6a621) | `d58caaf` | Ninguno textual. Git sumó solo los dos archivos que tocaban los dos paquetes: `src/app/layout.tsx` (queda el `import "./retoque.css"`, las dos fuentes unificadas con `FUENTES_UNIFICADAS` y además `<AyudaGlobal />` de menús) y `tests/unitarias/menu-y-marca.test.ts` (logos `*-panel.png` de diseño + cambios de menús). Revisado a mano: quedan las dos partes. | TC ok · TC de pruebas ok · unitarias 1446/1446 |

Al final:

- `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit`: sin errores.
- Pruebas unitarias: **1446 de 1446**.
- `npm run lint`: sin avisos ni errores.
- `npm run build`: terminó bien (salida 0). Es el primer build con el cambio de `next/font` (Playfair con itálica) y de Tailwind del retoque; los dos paquetes lo dejaban para la integración.

### Cruce que conviene mirar en pantalla

- La paleta Ctrl+K y el tutorial de menús (`src/components/ayuda/ayuda.css`) usan `var(--font-mono)` en las teclas y rótulos chicos. Con el retoque, `--font-mono` apunta ahora a Inter Tight (JetBrains Mono quedó archivada), así que esas teclas se ven en Inter Tight y no en monoespaciada. Es coherente con la decisión de diseño de dos familias; no se cambió nada.
- `retoque.css` va última en `layout.tsx`, después de las hojas de menús; si pisa algún estilo de la paleta o del tutorial se ve recién en el navegador.

## Qué no entró

Entraron las dos ramas. Sobre los veredictos:

- `diseno` tiene veredicto «corregir». Su documento (`docs/plan-0512/diseno.md`, «Arreglos de la revisión de Ingeniería (11/12)») dice que los nueve hallazgos se corrigieron en `ef6a621`, que es el commit fusionado. En esta vuelta no se volvió a revisar cada arreglo: queda para quien haga la revisión de los arreglos. `hallazgos-0612.json` no trae entradas de `menus` ni `diseno`.
- Quedan abiertas las decisiones y pendientes que anota diseño: si el ingreso público muestra las cuatro marcas (hoy placas abstractas, decisión del dueño) y la mirada en la Preview con sesión.
- Siguen pendientes los hallazgos de la integración «a» (ver `INTEGRACION-a.md`).

## Migraciones

Una sola nueva, sin choque de número:

| # | Archivo | Paquete | Nota |
|---|---|---|---|
| 13 | `0695_busqueda_paleta.sql` | menus | **Opcional**: el código funciona sin ella. `pg_trgm` e índices GIN de trigramas en `contacts.full_name` y `contacts.phone`. `create index concurrently`: cada sentencia sola, fuera de una transacción, con cero campañas enviando. Se revierte con `drop index concurrently` (detalle en `menus.md`, sección 5). |

Va después de las doce de la integración «a». No está aplicada en la base real; se aplica con el OK de los dueños. Diseño no trae migraciones.

## Qué no se probó

- Navegador: no se abrió el panel integrado. Falta ver juntos la barra nueva de menús, la paleta Ctrl+K, el tutorial y el retoque (claro y oscuro, cuatro perfiles), y la entrada de `/login` y Perfiles.
- `/api/buscar` contra una base: solo sus reglas puras.
- Pruebas de integración con PostgREST (`tests/integracion/correr.sh`) y la migración 0695 sobre una base descartable.
- Nada se abrió en la Preview ni contra la base real.

## Herramientas usadas

git (fusiones `--no-ff`), `tsc`, `node:test` vía `tsx`, `next lint` y `next build`. Sin nada pago.
