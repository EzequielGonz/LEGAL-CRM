# Motor de reels v2

Arma reels de 1080×1920 a 30 fps (H.264 + AAC, de 4 a 8 MB) desde el `plan.json` diario (formato en `../BRIEF.md`; guía de guion en `GUIONES.md`). Todo es gratis: edge-tts, Three.js, Chromium y ffmpeg.

## Uso

```bash
# un reel → <carpeta del plan>/salida/<id>.mp4 y <id>-portada.jpg (+ revisión automática)
python3 docs/redes/diario/motor/reel.py docs/redes/diario/2026-12-12/plan.json vita-1212-r1
#   --gancho N    usa la variante N de "ganchos" (0 = la escena 1 del plan)
#   --variantes   renderiza todas las variantes como <id>-gN.mp4
# todos los reels del plan, con tope de paralelismo (4 núcleos: -j 3)
python3 docs/redes/diario/motor/lote_reels.py docs/redes/diario/2026-12-12/plan.json -j 3
# revisar un mp4 suelto
python3 docs/redes/diario/motor/revisar_reel.py salida/<id>.mp4
```

Requisitos: `pip install edge-tts numpy pillow`, ffmpeg y Playwright con Chromium. La voz usa el proxy (`HTTPS_PROXY` y el certificado `/root/.ccr/ca-bundle.crt`), con el parche en `reel.py`.

## Qué hace, paso a paso

1. **Voz:** con edge-tts (es-AR Tomás o Elena), a la velocidad del plan entre +15 % y +20 %. Se pide una escena por llamada, todas en paralelo y con caché en `~/.cache/motor-reels/tts`. Los silencios se recortan sobre el audio y los tiempos de cada palabra (WordBoundary) quedan atados al audio final.
2. **Línea de tiempo:** escenas en orden, con un cambio de cámara cada ~1,5 s que cae en el arranque de una palabra. Pausa corta en cada signo y un golpe de 0,38 s entre escenas: con 8 a 10 escenas el reel cae entre 27 y 35 s.
   - Transiciones de 6 cuadros y de una sola imagen por cuadro (nunca dos planos superpuestos ni un cuadro partido). El `impacto` entra con corte seco.
   - El cierre se parte: la frase final va sobre el personaje y la placa «Escribinos PALABRA al WhatsApp» dura menos de 2 s.
3. **Sonido:** música de marca sintetizada que baja cuando habla la voz, y efectos en cada corte, golpe, sello, burbuja y énfasis. La mezcla se normaliza a −14 LUFS con pico real de −1,5 dB.
4. **Imagen:** Chromium sin pantalla dibuja cada cuadro en Canvas 2D (`reel/motor.js`).
   - Fondos de Buenos Aires en 3D con Three.js (`reel/m3d/`), renderizados una vez como placas y guardados en `~/.cache/motor-reels/placas`.
   - Personajes fijos por serie (`reel/personajes.js`, `reel/pj.js`).
   - Un solo lugar por reel: en interiores cambia el encuadre, no el sitio.
   - Sin carteles: el texto grande vive dentro de un objeto (celular, papel, ticket, calendario, monitor, credencial, lista) o en el subtítulo. Los objetos entran enteros entre el logo y la franja de subtítulos, con empuje de cámara de 3 % por segundo.
   - `impacto`: el objeto de la escena entra de golpe (sello, número que sube, total que salta); sin objeto, el personaje reacciona en primer plano. `contraste`: dos mini escenas (mal y bien) si el guion lo plantea; si no, personaje y objeto.
   - La cara sigue el campo `emocion` (y «duele», «hinchada» pasan a dolor); la sonrisa queda para `aliviado`. Si la escena dice «se toca la rodilla», entra un plano detalle de la mano en la rodilla.
   - De noche, grado azul con la luz cálida del lugar.
   - Subtítulos palabra por palabra (también en impacto y contraste), logo desde el segundo 2, grado de color, grano y viñeta.
   - Cierre «Escribinos PALABRA al WhatsApp» y loop: el final barre hacia el cuadro 1.
   - El cuadro `i` se dibuja en el tiempo `i/30`, sin desfase con la voz.
5. **Codificación:** x264 en dos pasadas, con el bitrate calculado para caer entre 4 y 8 MB, más la portada.
6. **Revisión** (`revisar_reel.py`), en `salida/revision/<id>-hoja.jpg` y `<id>-revision.json`:
   - hoja de contactos con un cuadro cada 0,5 s;
   - formato, peso y sonoridad;
   - saturación y silencios de más de 1,2 s;
   - textos fuera del área segura, textos encimados y subtítulo sobre el texto de un objeto, con las cajas que registra cada cuadro;
   - cuadros partidos (una costura recta de lado a lado que dura 1 a 3 cuadros);
   - aviso si la duración sale de 28 a 35 s.
7. **Registro de ganchos:** cada render se anota en `salida/ganchos.json`. `ganchos_tipo` va alineado con `ganchos`; el tipo del gancho original sale de `tipo_gancho`; `gancho_elegido` fija la variante por defecto.

## Tiempos medidos (esta máquina: 4 núcleos, 15 GB, sin GPU)

| Qué | Tiempo |
|---|---|
| 1 reel de ~21 s, solo | 70 a 80 s |
| 4 reels con `-j 3` | 3,3 min |
| 8 reels por día (2 por marca), estimado con `-j 3` | ~7 min |
| 3D cuadro a cuadro (sin placas), solo el fondo | 0,85 s por cuadro: ~9 a 10 min por reel |

El 3D cuadro a cuadro no entra en el tiempo de producción. Por eso se renderiza en placas una sola vez (~6 s por lugar) y la cámara se mueve en 2D sobre ellas.

## Archivos

`reel.py` (comando de un reel), `lote_reels.py` (lote), `revisar_reel.py` (revisión), `sonido.py` (síntesis de música y efectos), `reel/` (render: `render.cjs`, `reel.html`, `motor.js`, `pj.js`, `personajes.js`, `objetos.js`, `m3d/`, `vendor/` con Three.js 0.171 bajo licencia MIT, `fuentes/` con fuentes OFL y `logos/`). Las pruebas y salidas no se suben al repo del CRM.
