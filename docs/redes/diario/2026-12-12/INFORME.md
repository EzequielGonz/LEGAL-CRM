# Informe 12/12/2026: contenido producido, SIN programar

> **BLOQUEO (11/12, 15:38 Buenos Aires): esta sesión no puede subir a GitHub.** El proxy de git rechaza el push a los 5 repos (403: «no está en el conjunto de repositorios autorizados de la sesión»), y en esta sesión no existe la herramienta `add_repo` para sumarlos. El conector de GitHub sí anda, pero solo sube texto: no puede subir los mp4 ni los png. Sin subir las piezas a main de las landings no hay URL pública, y Metricool no puede programar Instagram sin la imagen o el video. **Las 24 publicaciones del 12/12 quedan producidas y revisadas, pero NO programadas.** El conector de Metricool sí estaba disponible: el 12/12 no tiene nada programado, así que no hay duplicados.
>
> **Para destrabar (antes del 12/12 a las 09:30):** abrir una sesión con los 5 repos como fuentes, con permiso de push, y correr en `LEGAL-CRM` (rama `claude/wizardly-fermi-7gul13`):
> 1. `python3 docs/redes/diario/motor/lote_reels.py docs/redes/diario/2026-12-12/plan.json -j 3` (las piezas de esta sesión no quedan guardadas: el contenedor se borra; el plan ya está revisado y da los mismos reels en unos 10 min).
> 2. `for m in vita mkt cob autos; do python3 docs/redes/diario/motor/estaticos.py docs/redes/diario/2026-12-12/plan.json $m; done`
> 3. `python3 docs/redes/diario/publicar.py 2026-12-12`, y después `createScheduledPost` por cada entrada de `programar.json`. Las historias de las 09:30 quedan en el pasado si se hace después de esa hora: en ese caso se mueven a las 12:00.
>
> La tarea programada de mañana (P = 13/12) va a chocar con el mismo bloqueo si la sesión no trae los repos con push.

## Qué se hizo

| Paso | Estado |
|---|---|
| Arranque, 5 repos clonados, rama de trabajo | Hecho |
| Motor (`motor/LISTO.md`) | Existe. Prueba de humo con `vita-1211-r1`: 31,5 s, −14 LUFS, 0 problemas |
| Aprendizaje (Metricool) | Sin datos todavía: las piezas del 11/12 cumplen 48 h el 13/12. Anotado en `APRENDIZAJE.md` |
| Plan (`plan.json`) | 4 guionistas en paralelo (uno por marca) y 1 revisor independiente. `validar_plan.py`: OK |
| Normas | Verificadas con JurisprudenciaARG (Infoleg): ley 17.418 art. 46; ley 24.449 arts. 65 y 68; Res. SRT 298/2017 art. 3; ley 27.348 art. 1; ley 26.682 art. 10; ley 24.977 anexo arts. 39 y 42; Res. Gral. IGJ 8/2015 arts. 23.3, 24, 25.2.1 y 32 |
| Reels (8) | Producidos con `lote_reels.py -j 3`. Los 8 en OK: 0 problemas y 0 avisos, voz contra guion con un parecido de 0,93 a 0,98 y sin palabras faltantes |
| Estáticos (44 PNG) | Producidos con `estaticos.py`: OK en las 4 marcas |
| Revisión a ojo | Hojas de contactos de 4 reels y los 44 estáticos en hojas por marca. Ver correcciones abajo |
| Alojamiento | Copiado en `apps/web/public/redes/diario/2026-12-12/` de cada landing (local, 15 archivos por marca). **No subido** (bloqueo) |
| `programar.json` | Armado (24 entradas, con el primer comentario con el WhatsApp), pero no subido: se arma igual desde el plan al correr `publicar.py` |
| Metricool | `getScheduledPosts` del 12/12 de VITA: vacío. **Nada programado** (bloqueo) |

## Por marca

| Marca | Historia 09:30 | Carrusel 11:00 | Reel A 13:30 | Post 18:00 | Historia 19:30 | Reel B 20:30 | Programadas |
|---|---|---|---|---|---|---|---|
| VITA | ¿Arreglaste un choque «de palabra»? · CULPA | No muevas el auto: fotos, datos, testigos · CHOQUE | Nico: aviso al seguro en 3 días · SEGURO · escena en curso | El otro no tiene seguro · DAÑOS | La moto también va asegurada · SEGURO | Ramiro cap. 2: 20 días y no llaman · ALTA · pregunta que duele | 0 de 6 (bloqueo) |
| Kocos Marketing | ¿Mensaje de ausencia? · AUTO | Ficha de Google antes de fin de año · GOOGLE | Sofi: «¿en qué te ayudo?» · RESPUESTAS · contradicción | «Consultanos» no es un precio · RESPUESTAS | ¿Domingo y contestaste el martes? · SEGUIR | Lucía cap. 2: horario real · AUTO · escena en curso | 0 de 6 (bloqueo) |
| Compara Tu Obra Social | ¿La guardia no te atendía? · CARTILLA | Antes de viajar: 6 cosas · VIAJE | Vale: la obra social del monotributo · MONO · escena en curso | Tu credencial en el celular · CARTILLA | Mito: enfermedad previa · PLAN | Paula cap. 2: la cartilla del año pasado · CARTILLA · error caro | 0 de 6 (bloqueo) |
| Automotores Kocos | ¿Auto en la cuota dos? · SORTEO | Plan de ahorro: 6 preguntas · PLAN | Norma: la cuota sigue al auto · CUOTA · error caro | Presupuesto renglón por renglón · LLAVE | ¿Un 0 km en enero? · ENERO | Lean cap. 2: el anticipo · CUOTA · pregunta que duele | 0 de 6 (bloqueo) |

## Correcciones hechas en la revisión

- **vita-1212-r2:** la voz leía «ART» como la palabra «art». En la voz pasó a «la aseguradora»; en el texto de la publicación sigue «ART». Se sacó un «ayer» que contradecía «pasaron veinte días». Se sumó al texto que ante la Comisión Médica se va con patrocinio letrado (ley 27.348 art. 1). El golpe «Error.» se transcribía «¡Terror!» y saturaba el pico: pasó a «Pará.», y en la nueva producción da 0 problemas.
- **vita-1212-r1:** en el texto, «lo que no queda escrito no existe» pasó a «después cuesta probarlo» (un testigo también prueba).
- **autos-1212-r1:** la rescisión del plan se simplificaba de más: ahora habla de la penalidad por renuncia o rescisión (IGJ 8/2015 art. 25.2.1), sin porcentajes.
- **autos-1212-r2:** gancho nuevo dirigido a quien mira («¿Dejás un anticipo sin saber si se devuelve?»), y «de palabra no vale» pasó a «de palabra no se prueba».
- **mkt-1212-c:** los títulos repetían el número que el diseño ya muestra en grande («1. Horarios…»). Se sacaron.

## Pendientes y dudas

- Para `motor/TRASPASO.md` (no se subió: el conector solo manda archivos chicos), dos pendientes:
  - Pico de −0,4 dBFS en vita-1212-r2 con el golpe «Error.»: mirar el limitador.
  - vita-1212-r2: al entrar el documento, su título se superpone con el renglón resaltado durante 0,5 s (10,0–10,5 s). Después queda limpio.
- Kocos Marketing: el revisor marcó como mejorables (no como errores) los ganchos de los dos reels. Se mide el 14/12.
- Automotores Kocos: los dos reels cierran con CUOTA.
- **Recordatorio:** los comentarios y mensajes de Instagram y Facebook todavía no les llegan a los bots. Los contestan los dueños a mano hasta que esté hecha la conexión.

## Herramientas

Metricool (`getScheduledPosts`), JurisprudenciaARG (`buscar_articulos`, `ver_norma`), GitHub (conector, para subir estos archivos de texto), 5 subagentes de primer nivel (4 guionistas y 1 revisor), motor propio (edge-tts, Three.js, Chromium y ffmpeg) y faster-whisper para la voz.
