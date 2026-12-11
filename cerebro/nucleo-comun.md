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

## En la pantalla

En el Cerebro (`/cerebro`), entre «Lo que necesita tu atención» y «Todas las funciones», está el bloque «Lo que hizo cada uno». Muestra las últimas 10 anotaciones de la bitácora: quién fue (la pieza, su rol y el rubro), la hora, qué hizo, qué aprendió y qué quedó pendiente.

- Si falta aplicar la 0709, el bloque lo avisa.
- El componente es `src/components/cerebro/bitacora-comun.tsx` y su estilo está en `src/app/cerebro/bitacora.css`.

## Agente Claude: herramientas propias

- `leer_cerebro`: el mismo núcleo, para un rubro o para los cuatro.
- `anotar_en_cerebro`: escribe en la bitácora.

Las dos están declaradas en `src/lib/cerebro/nucleo/herramientas.ts` y se ejecutan en `herramientas-servidor.ts` de la misma carpeta. La definición del agente cambió, así que el dueño tiene que tocar «Preparar agente» para que se cree la versión nueva.

## Detalles que importan

- **Rubros separados:**
  - Con `perfil`, se sacan los renglones que nombran otro rubro, tanto de los `.md` como de lo aprendido y de la bitácora.
  - Lo aprendido y la bitácora de otros rubros no entran.
  - De las cifras, solo entra la de ese perfil.
- **Sin datos personales:** todo pasa por `taparDatosPersonales`. Si una anotación parece traer una clave, no se guarda.
- **Sin romper:** si falta la tabla o la base tarda más de 3 o 4 s, el bloque no entra y el aviso aparece una sola vez en el registro.
- **Claude Code** recibe el núcleo con la bitácora cortada en la hora en que empezó la sesión (`hasta`) y sin cifras. Así su sistema no cambia entre mensajes y no se pierde la caché del prompt.
- **La empresa** entra a la bitácora por su `anotar()`: cada vez que registra una entrega en su propio registro, también la anota acá.

## Estado (11/12, rama `p7/nucleo`)

**Especificado e implementado:**

- Núcleo puro: `armar.ts` y `bitacora.ts`.
- Servidor: `contexto-servidor.ts` y `bitacora-servidor.ts`.
- Herramientas del agente.
- Las seis piezas, más las decisiones del dueño, conectadas para leer y anotar.
- El bloque de la pantalla.
- `ORDENES.md` agregado al build en `next.config.mjs`.

**Probado:** 14 pruebas unitarias en `tests/unitarias/cerebro-nucleo.test.ts` y los 5 controles.

**Sin probar:**

- Una corrida real contra la base: la 0709 no está aplicada, así que hoy las anotaciones solo avisan.
- El agente con la versión nueva, que espera «Preparar agente».
- Que el texto le sirva de verdad a cada modelo.

**Sin publicar ni habilitar.** Para habilitarlo hay que aplicar la 0709 (la aplican los dueños) y después tocar «Preparar agente».
