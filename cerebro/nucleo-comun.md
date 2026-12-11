---
description: El Cerebro como núcleo común (orden 22, 11/12). Qué es, quién lee, quién escribe y cómo sumar una pieza nueva. Estado del trabajo y lo que falta.
actualizado: 2026-12-11
---

# Núcleo común del Cerebro (orden 22)

Pedido del dueño (11/12): «se necesita algún arnés para conectar memoria, cerebro, mapa, agentes, oficina, panel, todo… es como que no se conectaran ni se entendieran entre sí». Ante la propuesta de un núcleo común, contestó: «pero justamente esta es la función del cerebro… sí, hacelo».

## Qué es

Es una sola puerta para leer y otra para escribir, y todas las piezas usan las mismas:

- **Leer:** `contextoDelCerebro({ para, perfil, limite })` en `src/lib/cerebro/nucleo/contexto-servidor.ts`. Arma siempre los mismos bloques, en el mismo orden y con tope de largo:
  1. las órdenes (`ORDENES.md`);
  2. lo esencial del dueño (`cerebro/DUENO.md`);
  3. cada frente (`cerebro/AHORA.md`, resumido);
  4. lo aprendido (`cerebro_conocimiento`);
  5. lo que hizo cada uno (la bitácora común);
  6. las cifras de la semana por rubro;
  7. un puntero al mapa del código.
- **Escribir:** `anotarEnCerebro()` y `anotarAlTerminar()` en `src/lib/cerebro/nucleo/bitacora-servidor.ts`, sobre la tabla `cerebro_bitacora` (migración 0709). Cada fila guarda la pieza y su rol, el rubro, qué hizo, qué aprendió, qué quedó pendiente, una referencia y la fecha.
- **Qué entra y en qué orden** lo decide una función pura, `armarNucleo` en `src/lib/cerebro/nucleo/armar.ts`. Con `perfil`, entra solo ese rubro. Los datos personales se tapan y los renglones que parecen claves se sacan.
- Si falta un archivo o una tabla, o la base tarda, ese bloque no entra y el resto sigue.
- Tiene una caché de 60 s.

## Quién lee y quién escribe

| Pieza (`para`) | Lee el núcleo | Anota en la bitácora |
| --- | --- | --- |
| `jarvis` | sí: `sistemaJarvis` suma el núcleo (`asistente/motor.ts`); con «Este perfil», solo ese rubro | sí: cada respuesta con propuestas o borradores (`api/jarvis/mensaje`) |
| `chat_claude` | sí: el sistema del chat suma el núcleo (`api/claude/chat/route.ts`) | sí: cada respuesta que usó datos del panel |
| `agente` | sí: el núcleo va en el primer mensaje de la sesión (`mensajeInicial`), y tiene la herramienta `leer_cerebro` | sí: al abrir la sesión y con la herramienta `anotar_en_cerebro` (hace falta «Preparar agente» para la versión nueva) |
| `claude_code` | sí: el sistema suma el núcleo, con la bitácora cortada al inicio de la sesión y sin cifras (así no se pierde la caché del prompt) | sí: cada pedido que usó herramientas (rama y pasos) |
| `oficina` | sí: `contextoParaGemini` (ahora async) arranca con el núcleo, filtrado por el rubro de la tarea, y suma lo del cerebro que toca el pedido | sí: cada tarea que queda «lista» |
| `empresa` | sí: la producción con Gemini y la propuesta de código con Claude Code reciben el mismo contexto | sí: cada entrega («Para tu OK») |
| `panel` (decisiones del dueño) | — | sí: confirmar o descartar una propuesta (`api/asistente/acciones/[id]`) |

## Cómo sumar una pieza nueva

1. Sumá su nombre en `PIEZAS` y `ETIQUETA_PIEZA` (`bitacora.ts`), su tope en `LIMITE_POR_PIEZA` y su reparto en `REPARTO` (`armar.ts`). Sumalo también en el `check` de la tabla, con una migración nueva.
2. En la pieza, llamá a `await contextoDelCerebro({ para: "<pieza>", perfil })` y pegá el texto en su sistema o en su primer mensaje. No leas `ORDENES.md`, `DUENO.md` ni `AHORA.md` por tu lado.
3. Al terminar algo relevante, anotalo: `anotarAlTerminar({ pieza: "<pieza>", rol, rubro, queHizo, queAprendio, pendiente, referencia })`.

## Estado (11/12, rama `p7/nucleo`)

**Hecho, sin probar todavía:**

- `bitacora.ts`: tipos, validación, tapado y renglón (pura).
- `armar.ts`: orden, topes y compactado (pura).
- `bitacora-servidor.ts`: escribe y lee la bitácora; sin la tabla, avisa y sigue.
- `contexto-servidor.ts`: `contextoDelCerebro`.
- `herramientas.ts`: declaraciones de `leer_cerebro` y `anotar_en_cerebro`.
- `herramientas-servidor.ts`: ejecutor de las dos herramientas (`herramientaDelCerebro`).
- Migración `0709_cerebro_bitacora.sql` escrita, **sin aplicar**.
- `tsc` del proyecto pasa con todo lo nuevo.

**Falta:**

1. Pruebas en `tests/unitarias/cerebro-nucleo.test.ts`.
2. En `next.config.mjs`, sumar `./ORDENES.md` a todas las rutas y sumar `/api/claude/**` y `/api/claude-code/**`.
3. Conectar las piezas, con cambios chicos:
   - **Jarvis:** sumar el núcleo a `sistemaJarvis` en `src/lib/asistente/motor.ts` y anotar en `api/jarvis/mensaje` cuando hubo propuestas.
   - **Chat Claude:** sumar el núcleo al `sistema` en `api/claude/chat/route.ts` y anotar.
   - **Agente:** en `definicion.ts`, agregar `...HERRAMIENTAS_DEL_CEREBRO` y pasar el núcleo en `mensajeInicial`; en `herramientas-servidor.ts`, sumar los dos `case`.
   - **Claude Code:** sumar `contexto?` a `correrAgenteCode` y pasarlo desde la ruta.
   - **Oficina y empresa:** hacer `contextoParaGemini` async con el núcleo y agregar `await` en los dos lugares donde se llama; anotar las entregas.
4. Pantalla del Cerebro: bloque «Lo que hizo cada uno» (componente y CSS nuevos), revisado con `mcp__21st__check`.
5. Una línea en `cerebro/AHORA.md`.
6. Correr los 5 controles y hacer el commit.
