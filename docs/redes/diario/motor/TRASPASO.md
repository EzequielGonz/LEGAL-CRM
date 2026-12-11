# Traspaso del motor de reels v2 (11/12)

Estado: **no está marcado como listo**. Eso lo decide el coordinador después de revisar las hojas.

## Cómo se corre

```bash
# un reel → <carpeta del plan>/salida/<id>.mp4, <id>-portada.jpg y salida/revision/<id>-hoja.jpg
python3 docs/redes/diario/motor/reel.py <plan.json> <id>            # --gancho N · --variantes · --sin-revision
# todos los reels del plan (4 núcleos: -j 3)
python3 docs/redes/diario/motor/lote_reels.py <plan.json> -j 3      # --marca vita · --solo id1,id2
# revisar un mp4 suelto
python3 docs/redes/diario/motor/revisar_reel.py <mp4> [--cajas <cajas.json>]
```

Prueba vigente: `docs/redes/diario/prueba/plan.json`. Son los 4 reels r2 del plan de producción del 11/12, copiados sin cambios (el plan original no se tocó). Autos suma un gancho alternativo: el ticket con el total que salta (`gancho_elegido: 1`). Las salidas van a `docs/redes/diario/prueba/salida/` y no se suben al repo.

Tiempos medidos: ~100 s por reel solo; 4 reels con `-j 3` entre 3 y 5 min. Para 8 reels por día, estimado ~8 a 10 min. Con 3D cuadro a cuadro serían ~0,85 s por cuadro (~9 a 10 min por reel), por eso se usan placas.

## Qué archivo hace cada cosa

| Archivo | Qué hace |
|---|---|
| `reel.py` | Lee el plan y genera la voz (edge-tts con el parche del proxy, en caché). Recorta silencios y arma la línea de tiempo. Mezcla la música, codifica y registra el gancho en `ganchos.json`. También parte el cierre: la frase final va al personaje y la placa queda con «Escribinos PALABRA al WhatsApp». |
| `lote_reels.py` | Lote con tope de paralelismo; deja el log en `salida/<id>.log`. |
| `revisar_reel.py` | Hace la hoja de contactos (un cuadro cada 0,5 s). Mide formato, peso, LUFS, pico y silencios. Revisa cajas de texto: área segura, textos encimados y subtítulo sobre texto de un objeto. Detecta **cuadros partidos** y avisa si la duración sale de 28 a 35 s. |
| `sonido.py` | Música por marca y efectos, sintetizados con numpy. |
| `reel/render.cjs`, `reel/reel.html` | Chromium sin pantalla (Playwright) que dibuja cada cuadro y lo pasa a ffmpeg. |
| `reel/motor.js` | Composición de cada cuadro. Arma escenas por `plano`, inserto de rodilla, subtítulos, logo, grado (incluida la noche), transiciones y loop. |
| `reel/objetos.js` | Objetos con texto adentro: celular, papel, ticket, calendario, credencial, monitor, lista, reloj, llave, lupa, sobre, sello. |
| `reel/pj.js`, `reel/personajes.js` | Personaje 2D con IK, expresiones por emoción (con dolor) y los 15 personajes fijos de las series. |
| `reel/m3d/` | Placas 3D de Buenos Aires con Three.js, en caché en `~/.cache/motor-reels/placas`. |
| `README.md`, `GUIONES.md` | Uso corto y guía de guion y ganchos. |

## Qué cambié en esta vuelta

1. **Sin placas de texto.**
   - `impacto` se resuelve con acción: el objeto entra de golpe con temblor y líneas de velocidad (sello sobre el papel, número que sube en un monitor, total del ticket que salta en rojo). Sin objeto, el personaje reacciona en primer plano.
   - `contraste` arma dos mini escenas del personaje (frío con ✗ y cálido con ✓) solo si el guion lo plantea; si no, va de personaje a objeto. Sin muestra partida, va como objeto.
2. **La cara sigue a `emocion`.** «Duele» o «hinchada» pasan a dolor y la sonrisa queda solo para `aliviado`.
3. **Duración:** pausas cortas en signos y 0,38 s entre escenas. La prueba da 27 a 33 s.
4. **Noche que se ve noche** (grado azul más luz cálida, salvo en la placa de cierre). El gancho de Autos es el ticket con el total que salta. Los textos de celular, chat, ticket y credencial son más grandes. Los objetos entran enteros arriba de la franja de subtítulos, así que no se pisan.
5. **`--variantes` probado de punta a punta** en Autos (g0 y g1 en `ganchos.json`). Además se corrigió un error de índice con `ganchos_tipo`, que ahora va alineado con `ganchos`.
6. **Pedidos del coordinador sobre vita:**
   - Cierre ≤ 2 s, con la frase final sobre Ramiro.
   - Inserto de la mano en la rodilla cuando el guion lo dice.
   - Transiciones de 6 cuadros, de una sola imagen por cuadro; `impacto` con corte seco.
   - Objetos siempre vivos: segundero, tildes con rebote y empuje de cámara de 3 %/s.
   - Un solo lugar por reel en interiores.
   - Detector de cuadros partidos.
   - Los textos del papel ya no copian la acotación de `muestra`.

## Lo que quedó flojo (para el equipo nuevo)

- **Último lote (11/12, ~04:20).** Las 4 hojas quedaron en `prueba/salida/revision/`, pero no las revisé a ojo después de las tres correcciones finales (transiciones de una sola imagen, inserto de la rodilla, fondo fijo). Duraciones: vita 27,8 s, autos 28,4 s, cob 30,3 s y mkt 32,5 s, todas a −14 LUFS y entre 5,6 y 6,6 MB. Con `-j 3` el lote tardó 4,6 min.
- **El detector de cuadros partidos es heurístico y hoy da falsos positivos.** En el último lote marcó 21 cuadros en autos y 3 en mkt. Miré tres (autos 1,3 s y 11,6 s, mkt 0,03 s) y no había cortes reales: eran el ticket saliendo de la impresora y el golpe del monitor (bordes rectos que se mueven). Por eso quedó como **aviso**, no como problema. Falta calibrarlo, por ejemplo comparando el color medio de los dos lados contra los cuadros vecinos.
- **El gesto de rodilla es un plano detalle** (mano sobre la rodilla, anillos de dolor), no el personaje entero agachado: el rig 2D no llega a la rodilla. Hay un intento de pose de pierna levantada en `pj.js` (`accion: 'rodilla'`) que no se usa; se puede borrar o terminar.
- **Duración de VITA r2:** con 10 escenas cortas da ~27,5 s, apenas abajo de 28. Se puede subir la pausa entre escenas o pedir guiones un poco más largos.
- **Objetos genéricos:** el plan pide cosas que el motor no tiene (radiografía, casco, termómetro, reloj sin agujas, contador «DÍA 1»), así que las resuelve con lo más cercano: papel con lupa, credencial o reloj. Para sumar uno nuevo, se agrega en `objetos.js` y en el despacho de `dibujarObjeto`.
- **El celular del personaje en primer plano** no deja leer la notificación del gancho de VITA («ALTA MÉDICA»). Habría que hacer un inserto del celular como el de la rodilla.
- **La placa de cierre es la misma para las 4 marcas.** Cambian el color y el logo, nada más.
- **El fondo de la cocina de Ramiro** usa la placa genérica de casa. No hay utilería por lugar (casco de reparto, ventanas de aberturas).
- **La música es sintetizada** y correcta, pero simple; se podría pasar a pistas CC0.
- `revisar_reel.py` no mira contraste de color ni legibilidad real de los textos chicos: eso sigue siendo a ojo.
