# Informe 19/12/2026: producido y revisado, SIN programar

> **BLOQUEO (18/12, 15:30 Buenos Aires): la tarea programada sigue sin poder subir a GitHub.** Es el mismo bloqueo del 11/12. El proxy de git rechaza el push a los 5 repos con un 403: «not in this session's authorized repository set». En esta sesión no existen `add_repo` ni `list_triggers`/`update_trigger`. El conector de GitHub sube texto, pero no mp4 ni png. Sin las piezas en main de las landings no hay URL pública, y Metricool no programa Instagram sin imagen o video. **Las 24 publicaciones del 19/12 quedaron producidas y revisadas (8 reels en OK y 44 PNG en OK), pero NO programadas.** El conector de Metricool sí está: del 18 al 24/12 no hay nada programado en las 4 marcas, así que no hay duplicados.
>
> **Desde el 12/12 no se publicó nada.** Del 13 al 17/12 no hay registro de que la tarea haya corrido: no hay carpetas ni commits en la rama. Las últimas piezas publicadas son las del 11/12.
>
> **Para destrabar (lo hace el dueño, una sola vez):** en la configuración de la tarea programada «Redes: contenido diario de las 4 marcas», en claude.ai/code, sumar como fuentes los 5 repos con permiso de escritura: `LEGAL-CRM`, `estudio-juridico-vita-final`, `coberturas-sociales-landing`, `0km-kocos-agencia` y `agencia-kocos-mkt`. Sin eso, todos los días va a pasar lo mismo.
>
> **Para publicar el 19/12 igual** (una sesión con los 5 repos y push, antes del sábado a las 09:30; tarda unos 15 min), en `LEGAL-CRM`, rama `claude/wizardly-fermi-7gul13`:
> 1. `pip install edge-tts faster-whisper numpy pillow`
> 2. `python3 docs/redes/diario/motor/lote_reels.py docs/redes/diario/2026-12-19/plan.json -j 3`: el plan ya está revisado y da los mismos 8 reels.
> 3. `for m in vita mkt cob autos; do python3 docs/redes/diario/motor/estaticos.py docs/redes/diario/2026-12-19/plan.json $m; done`
> 4. `python3 docs/redes/diario/publicar.py 2026-12-19`. Después, `createScheduledPost` por cada entrada de `programar.json`. Si ya pasaron las 09:30, las historias de esa hora se mueven a las 12:00.

## Qué se hizo

| Paso | Estado |
|---|---|
| Fecha | 18/12, antes del 23/12: la tarea sigue activa |
| Arranque, 5 repos clonados, rama de trabajo | Hecho. Se pueden leer; **no se puede subir** (403) |
| Motor (`motor/LISTO.md`) | Existe. Prueba de humo con `vita-1212-r1`: 26,3 s, −14 LUFS, 0 problemas |
| Aprendizaje (Metricool) | Reels y posts del feed del 11/12 medidos con números reales. Anotado en `APRENDIZAJE.md` (18/12) |
| Plan (`plan.json`) | 4 guionistas en paralelo, uno por marca, con el modelo de primer nivel, y 1 revisor independiente que cambió 6 ganchos o etiquetas. `validar_plan.py`: OK, sin avisos |
| Normas | Verificadas con JurisprudenciaARG (Infoleg) por los guionistas y otra vez por el revisor: CP arts. 172 y 173 inc. 16; ley 24.557 arts. 8 y 14; ley 27.348 arts. 1 y 2; ley 24.449 arts. 40, 65 y 68; ley 17.418 art. 46; ley 23.660 arts. 9 y 10; ley 26.682 art. 1; Res. Gral. IGJ 8/2015 arts. 16.1.1, 16.1.2, 16.2.1 y 42 |
| Reels (8) | `lote_reels.py -j 3`: los 8 en OK, con 0 problemas y 0 avisos. −14,0 a −14,1 LUFS y de 5,4 a 6,0 MB. La voz contra el guion da un parecido de 0,92 a 1,00, sin palabras faltantes |
| Estáticos (44 PNG) | `estaticos.py`: OK en las 4 marcas |
| Revisión a ojo | Las 8 hojas de contactos y las 4 hojas de celular de estáticos. Correcciones abajo |
| Alojamiento | Copiado en `apps/web/public/redes/diario/2026-12-19/` de cada landing, solo en local. **No subido** (bloqueo) |
| `programar.json` | Armado con `publicar.py --sin-push`: 24 entradas, 16 con el primer comentario con el WhatsApp. No va en este commit, porque se vuelve a armar igual al correr `publicar.py` |
| Metricool | `getScheduledPosts` del 18 al 24/12 en las 4 marcas: vacío. **Nada programado** (bloqueo) |

## Por marca (nada programado: 0 de 6 en cada una)

| Marca | Historia 09:30 | Carrusel 11:00 | Reel A 13:30 | Post 18:00 | Historia 19:30 | Reel B 20:30 |
|---|---|---|---|---|---|---|
| VITA | ¿Viajás en auto estas fiestas? (encuesta) · SEGURO | Chocaste en la ruta, lejos de casa · CHOQUE | Don Héctor: «Soy del banco, pasame el código» · ESTAFA · escena en curso | El código del SMS no se comparte. Con nadie. · ESTAFA | Mito: «si el otro se fue, no hay nada que hacer» · DAÑOS | Ramiro: «Te pusieron un porcentaje y lo aceptás sin leerlo» · ALTA · error caro |
| Kocos Marketing | Sábado: ¿contestás el WhatsApp del negocio? (encuesta) · AUTO | Enero se prepara en diciembre · CHECKLIST | Agus: «Pasás la consulta a medias y el cliente se va» · ORDEN · error caro | ¿Qué es un CRM? En una línea · CRM | Mito: «si tengo Instagram, no necesito web» · WEB | Lucía: «Vino por Google. Encontró la persiana baja» · GOOGLE · escena en curso |
| Compara Tu Obra Social | ¿Te quedaste sin trabajo este año? (encuesta) · CORTE | Te quedaste sin trabajo. ¿Y tu obra social? · CORTE | Tomás: «Te despidieron y das por perdida la obra social» · CORTE · error caro | La ley de prepagas es la 26.682 · PLAN | Mito: «si me despiden, pierdo la obra social al otro día» · CORTE | Paula: «Noche de feriado y el nene vuela de fiebre» · CARTILLA · escena en curso |
| Automotores Kocos | ¿Plan o crédito? (encuesta) · PLAN | Los papeles del 0 km · RETIRO | Juli: «Te dan la llave del 0 km sin la cédula» · RETIRO · escena en curso | ¿Cuándo sortea tu grupo? · SORTEO | Mito: «con el plan siempre pagás menos» · PLAN | Lean: «Chocaste el auto nuevo y el seguro no lo cubre» · SEGURO · error caro |

Prueba de ganchos del día: cada marca tiene un reel de **escena en curso** y uno de **error caro**, los dos tipos que ganaron el 11/12. «Dato que sorprende» perdió en las dos marcas donde se probó y no se usa como gancho.

## Correcciones de la revisión

- **Revisor:** reescribió los ganchos de vita-r2 (antes era un consejo abstracto; ahora se ve la mano que firma «CONFORME» sobre el dictamen), mkt-r1 (pasó de contradicción a error caro), cob-r1 (pasó de pregunta a error caro: Tomás está por tirar la credencial) y autos-r1 (el «falta un papel» era vago; ahora se ve «CÉDULA ✗»). En cob-r2, «arde de fiebre» pasó a «vuela de fiebre». En el post de autos se sacó la cita «Anexo A», que estaba mal ubicada.
- **A ojo:** en el carrusel de VITA, la lámina 5 mostraba un «4» después de un «1» (las láminas del medio no van numeradas): ahora es «2». En la encuesta de cob-h1, la opción «Tengo miedo» pasó a «Le pasó a alguien».

## Pendientes y dudas

- **autos-1219-r1 (motor):** en la lista de Juli se tilda «CÉDULA ×» junto con lo demás. El motor tilda todos los renglones aunque el guion diga que falta uno. Es chico, pero contradice la escena: queda para `motor/TRASPASO.md`.
- **Ramiro** es «repartidor en moto». La ley 27.802 (título XII) trata como independientes a los repartidores de plataformas, que podrían no tener ART. Conviene dejar escrito en `SERIES.md` que Ramiro trabaja en relación de dependencia.
- **VITA r2** cierra con ALTA y no con ART, porque la voz lee mal «ART» y ALTA ya está en el bot.
- En los posts y en las historias con opciones, el cierre aparece dos veces: una en el cuerpo, porque el validador lo exige, y otra en la franja que agrega el motor. Pasaba igual el 12/12.
- **Los posts del feed casi no tienen alcance** (de 0 a 3 personas el 11/12, contra unas 100 por reel). Si sigue así, conviene volcar el esfuerzo en los reels.
- **Recordatorio:** los comentarios y mensajes de Instagram y Facebook todavía no les llegan a los bots. Los contestan los dueños a mano hasta que esté hecha la conexión.

## Herramientas

Metricool (`getScheduledPosts`, `getAnalyticsAvailableMetrics` y `getAnalyticsDataByMetrics`), JurisprudenciaARG (`buscar_normas`, `buscar_articulos` y `ver_norma`), 5 subagentes de primer nivel (4 guionistas y 1 revisor), motor propio (edge-tts, Three.js, Chromium y ffmpeg), faster-whisper para la voz y el conector de GitHub para subir estos archivos de texto.
