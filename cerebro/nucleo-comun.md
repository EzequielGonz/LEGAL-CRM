---
description: El Cerebro como núcleo común (orden 22, 11/12; reforzada 13/12: no es solo Jarvis, es todo con todo). Qué es, quién lee, quién escribe y cómo sumar una pieza nueva. Estado del trabajo y lo que falta.
actualizado: 2026-12-13
---

# Núcleo común del Cerebro (orden 22)

Pedido del dueño (11/12): «se necesita algún arnés para conectar memoria, cerebro, mapa, agentes, oficina, panel, todo… es como que no se conectaran ni se entendieran entre sí». Ante la propuesta de un núcleo común, contestó: «pero justamente esta es la función del cerebro… sí, hacelo».

## Orden del dueño (13/12): no es solo Jarvis, es TODO con TODO

Pedido textual: «el arnés que tenés conectado hoy es para que entiendas todo el panel y cada parte o pieza del panel se conecte con vos, para lograr que se entiendan todos de la mejor manera y entiendan todo también, el contexto e hilo completo. Solo Jarvis no: es una conexión de ABSOLUTAMENTE TODO el panel con todo el panel, literalmente todo. Tenés que usarlo vos, aprender todos los días mediante los datos que recopilás, los perfiles, Claude, resumen, todo tiene que estar conectado». Y, sobre esta misma hoja: «esta instrucción sería para el cerebro, no entiende muy bien, ayudate con la oficina, el edificio. Ejecutalo directo, no me preguntes ni me pidas permiso».

Lo que dice, en limpio, para que no haya dudas:

1. **No es un capricho de Jarvis.** El núcleo común de este archivo ya es la conexión de todo el panel (ver la tabla de abajo); esta orden lo confirma y lo deja escrito en una sola oración, sin vueltas, para que ningún agente futuro lo interprete como «algo que arma Jarvis solo».
2. **Cada pieza lo tiene que usar de verdad**, no solo tenerlo disponible: leer el núcleo antes de actuar y anotar en la bitácora al terminar. Comprobado contra la base el 13/12 (`cerebro_bitacora`, aplicada): escribieron en las últimas 36 h `agente` (13), `empresa` (13), `chat_claude` (8) y `oficina` (3). `jarvis` y `claude_code` están conectados en el código (ver la prueba de abajo) pero sin anotaciones recientes porque no se usaron en ese lapso: no es una desconexión, es falta de uso.
3. **«Los perfiles, Claude, resumen»** ya entran al núcleo por el bloque de cifras (`CIFRAS_SEMANA`, la misma fuente que arma los resúmenes de cada perfil en el panel) y por el bloque de lo aprendido (por rubro y general); el chat Claude y el agente ya arman su sistema con `contextoDelCerebro` (tabla de abajo). Lo que queda afuera a propósito, y por qué, está en el punto 5.
4. **Aprender todos los días** es el séptimo paso del latido del orquestador (`cerebro/orquestador.md`: mirar, recordar, decidir, frenos, ejecutar, **aprender**, contar), que compara lo tratado contra el grupo de control. Hoy corre, pero sin memoria propia entre latidos porque la migración `0711_cerebro_orquestador.sql` sigue sin aplicar (la aplican los dueños): sin ella, cada línea arranca en el escalón 0 y las órdenes del directorio no quedan en historia. Es el paso que falta para que el aprendizaje diario sea acumulado y no solo del momento.
5. **Qué queda afuera del núcleo, y por qué (para que nadie lo «conecte» sin querer):** los cuatro bots de WhatsApp (conversaciones con prospectos) no leen el núcleo del Cerebro ni anotan en su bitácora por cada mensaje — por volumen (cientos de mensajes por día) y porque mezclaría datos de negocio interno con el trato a un prospecto; cuando un bot falla o deriva, sí anota una vez bajo la pieza `panel` (`src/lib/ai-agent/agent.ts`). Las landings públicas tampoco leen el núcleo: son páginas de visitantes, no agentes.
6. **«Ayudate con la oficina, el edificio»**: cuando una pieza no sabe bien qué hacer con algo del núcleo (un pendiente ambiguo, una decisión que no le toca sola), la delega en la estructura que ya ejecuta — el Director, el directorio y el comité de auditoría del orquestador y la empresa autónoma (`cerebro/orquestador.md`, `cerebro/empresa-autonoma.md`) — en vez de inventar un camino nuevo. Esa estructura ya lee y anota en el mismo núcleo (pieza `empresa` y `oficina`), así que delegar ahí no rompe la conexión: la usa.
7. **Guardia en código, no solo en este documento:** `tests/unitarias/cerebro-nucleo-todo-conectado.test.ts` recorre, pieza por pieza, el archivo donde arma su contexto y el archivo donde anota, y falla si a alguna le falta uno de los dos o si se suma una pieza a `PIEZAS_BITACORA` sin mapearla ahí. Así esta orden no depende de que alguien se acuerde de leer este archivo: si una pieza se desconecta, la prueba lo frena antes del build.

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
