---
description: Punto de guardado del 11/12 01:20 (hora AR). Retoma programada a las 05:15 (hora AR) del mismo día.
actualizado: 2026-12-11
---

# Checkpoint 11/12 · 01:20 (hora AR)

Orden del dueño (11/12): «pone un checkpoint y retoma 5 15 am, en 4 hs. y termina las piezas y publica en metricool, actualiza todo otra vez y también actualiza las tareas». **Ese mensaje es su OK para programar en Metricool.**

## Hecho y subido (rama `claude/wizardly-fermi-7gul13`)

- Cerebro al día: ficha nueva `26-redes-motor-diario.md`, `AHORA.md`, `08`, `DUENO.md`, `19`, `20`, `herramientas.md`, bitácora y mapas de Graphify (del cerebro y del código, que ahora incluye el motor).
- Tarea programada `trig_019iarLojNacHU75En3DM4Qf` actualizada: lee `cerebro/26` y `docs/redes/diario/TAREA-DIARIA.md`, instala faster-whisper y no produce sin `motor/LISTO.md`. Corre a las 15:17 todos los días hasta el 23/12.
- Landings en main con respaldo: VITA (portada `daf6b94`; contraste `e812e95`), Autos (contraste `4a162b8e`), Kocos Marketing (menú `ee6ebab0`; título `bf26855c`) y SEO de las 4.
- Motor de estáticos listo. Motor de reels v2 entregado (detalle en `docs/redes/diario/motor/TRASPASO.md`).

## A medias

- **Motor de reels v3** (equipo en segundo plano). Corrige la lista de lo flojo:
  - fondos con modelos y cielos CC0 de Poly Haven (`motor/reel/assets-cc0/`, `m3d/ambientes.js`, `bajar_polyhaven.py`);
  - boca por sílabas y noche real;
  - reels de 25–30 s con 8–9 escenas;
  - gancho de Autos y texto mínimo legible;
  - subtítulos fuera de los objetos;
  - control de audio con faster-whisper;
  - detector de cuadros partidos calibrado;
  - objetos que faltan, placa de cierre por marca y música.

  Se frenó para el checkpoint. Su estado está en `TRASPASO.md`, sección «Checkpoint 11/12 01:20».

## Qué hacer al retomar (05:15 hora AR)

1. Leer `TRASPASO.md` y retomar al equipo del motor con un mensaje (si no responde, uno nuevo de primer nivel con el traspaso). Que termine lo pendiente y renderice los 8 reels del plan `docs/redes/diario/2026-12-11/plan.json`.
2. Revisar los 8 reels: `revisar_reel.py` con transcripción y las hojas a ojo. Si están a nivel, crear `docs/redes/diario/motor/LISTO.md`.
3. **Contenido del 11/12:** producir con `estaticos.py` los carruseles, posts e historias de las 4 marcas. Alojar con `publicar.py 2026-12-11` (respaldo de main de cada landing) y programar en Metricool **para hoy 11/12** lo que todavía esté a tiempo: reels 13:30 y 20:30; estáticos e historias en los horarios de `BRIEF.md`. Antes, `getScheduledPosts` para no duplicar. Guardar `programadas.json` e `INFORME.md`.
4. Volver a actualizar el cerebro (`AHORA`, `26`, bitácora y mapas), `motor/README.md` y la tarea programada si cambió algo. La tarea de las 15:17 hace el 12/12.
5. Commit y push de todo.
