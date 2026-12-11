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
2. **Línea de tiempo:** escenas en orden, con un cambio de cámara cada ~1,5 s que cae en el arranque de una palabra. Las transiciones dependen del plano que entra.
3. **Sonido:** música de marca sintetizada que baja cuando habla la voz, y efectos en cada corte, golpe, sello, burbuja y énfasis. La mezcla se normaliza a −14 LUFS con pico real de −1,5 dB.
4. **Imagen:** Chromium sin pantalla dibuja cada cuadro en Canvas 2D (`reel/motor.js`).
   - Fondos de Buenos Aires en 3D con Three.js (`reel/m3d/`), renderizados una vez como placas y guardados en `~/.cache/motor-reels/placas`.
   - Personajes fijos por serie (`reel/personajes.js`, `reel/pj.js`).
   - Objetos (`reel/objetos.js`), subtítulos palabra por palabra, logo desde el segundo 2, grado de color, grano y viñeta.
   - Cierre «Escribinos PALABRA al WhatsApp» y loop: el final barre hacia el cuadro 1.
   - El cuadro `i` se dibuja en el tiempo `i/30`, sin desfase con la voz.
5. **Codificación:** x264 en dos pasadas, con el bitrate calculado para caer entre 4 y 8 MB, más la portada.
6. **Revisión** (`revisar_reel.py`), en `salida/revision/<id>-hoja.jpg` y `<id>-revision.json`:
   - hoja de contactos con un cuadro cada 0,5 s;
   - formato, peso y sonoridad;
   - saturación y silencios de más de 1,2 s;
   - textos fuera del área segura y textos encimados, con las cajas que registra cada cuadro.
7. **Registro de ganchos:** cada render se anota en `salida/ganchos.json`.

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
