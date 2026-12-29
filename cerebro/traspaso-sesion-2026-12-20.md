---
description: Traspaso de la sesión del 20/12. Qué se paró, qué se leyó, el objetivo final del dueño y el plan rector para ejecutar en la sesión nueva.
actualizado: 2026-12-20
---

# Traspaso 20/12 · objetivo final y plan rector

Rama de trabajo: `claude/laughing-gates-d39826` (borrador PR 118). Main publicado: `57a551f` (respaldo `respaldo/main-20261220-0345`). **No se vuelve nada atrás** (dueño, 20/12).

## Leer en este orden (todo está en el repo)

1. `ORDENES.md` (órdenes 28 a 31 son de hoy).
2. `cerebro/OBJETIVO.md` — el objetivo final en palabras del dueño. Manda sobre todo plan.
3. `cerebro/plan-rector-2026-12-20.md` — lo pedido muchas veces y no hecho (con citas y cuántas veces), referencias visuales y dónde están, reparto de modelos (Claude, Codex por modelo, Gemini, OpenCode), olas 0 a 5 con tareas cortas, riesgos y lo que depende del dueño.
4. `cerebro/entendimiento-2026-12-20.md` — el último punto, el plan de 8 pasos con su estado real, lo que se dio por hecho y no está, qué contexto viejo tenía Codex.
5. `cerebro/lecturas-2026-12-20/` — informes completos de las lecturas: chats desde el 28/09, documentos del cerebro, traspasos, sesiones de Code, memoria de chat, catálogo de modelos de Codex, videos, laboratorio de bots, sesiones de Codex, chat de Claude del panel, Jarvis, Oficina y Cerebro (base).
6. `cerebro/conversaciones/2026-12-20.md` — los mensajes textuales del dueño de hoy.

## Lo que pasó hoy

- Madrugada: se publicaron en main T0–T9, órdenes 23 y 24 y la tanda de diseño (`1d67d8c`, `57a551f`) **sin mirar pantallas**. El dueño: «no hay nada bien hecho en el panel ni mejoraron cosas que vos mismo mencionaste».
- Bug de presupuestos (reserva colgada): arreglado en la rama (`d2cb59e` a `7fe19ff`, migración `0717_presupuestos_reserva_envio.sql`), con 3 auditorías de subagentes y 5 controles en verde (2.372 pruebas). **Sin publicar y 0717 sin aplicar**: se publica en la ola 1 con lo demás, tras el «dale» del dueño.
- 04:46: el dueño frenó todo (orden 28). Codex frenado: tarea de Windows `codex-retoma-20-12-0445` **desactivada**, procesos cortados. WIP de Codex subido en `codex/inicio-3d` (`dadce687`) y `codex/oficina-render` (`33d45fe0`), sin chequeos; tienen páginas `/iconos/…` sin login que no pueden llegar a main.
- Se releyó todo y el dueño dio el objetivo final (`OBJETIVO.md`, órdenes 29 a 31).
- La Oficina tiene una tarea pedida (bandeja `0810f801`, Gemini): tabla de pedidos repetidos del dueño en Jarvis y el chat del panel, como segunda opinión.

## Reglas nuevas de hoy (resumen)

- **Orden 34 (lo primero):** mejora visual completa de TODAS las pantallas del panel, sobre lo que hay y sin rehacer, más una sola capa (fundir las 12 hojas). Va en la ola 1 junto al inicio 3D; no es solo el render de Codex.

- GPT-6.3 Astra **solo diseño y render**; el código con otros modelos (Codex: gpt-6.2-sol para código grande, gpt-6-luna para lo chico, gpt-6.1-terra para revisar interfaz; ver el catálogo). Lo grande para lo grande, lo chico para lo chico. Muchos subagentes con roles específicos y tareas cortas.
- Diseño: mejorar lo que hay (estilo del 22/11 reversionado), **una sola capa**, accesibilidad por sobre todo, cada botón con función, rápido.
- Decisiones del dueño **a un costado de los perfiles, con tilde o cruz**.
- Siempre al día: cada mensaje, cambio o decisión se vuelca en el momento a `OBJETIVO.md`, `ORDENES.md` y `AHORA.md`; a Codex, la Oficina y los subagentes se les pasa siempre lo último.
- «Un millón de agentes» es figurado: muchísimos agentes muy específicos, con tope de gasto.
- No hace falta mandarle capturas al dueño; alcanza con leer todo y entender. Igual, antes de decir «mejorado», se comprueba.
- Las migraciones las maneja Claude. No se paga nada sin autorización (lo único autorizado: Gemini en los bots, USD 30/mes).

## Lo que falta contestar al dueño (del plan rector)

1. ¿Confirma el plan rector? Hasta entonces no se ejecuta (orden 28).
2. La empresa de agentes que hoy manda recontactos y campañas por sus líneas: ¿sigue o se frena?
3. «Mejoras en los vendedores»: ¿qué quiere que mejore?
