# Informe 21/12/2026: producido y revisado, SIN programar

> **BLOQUEO (20/12, 15:30 Buenos Aires): la tarea programada sigue sin poder subir a GitHub.** Es el mismo bloqueo del 11/12 y del 18/12:
> - El proxy de git rechaza el push a los 5 repos con un 403 («not in this session's authorized repository set»).
> - En esta sesión no existen `add_repo` ni `list_triggers`/`update_trigger`.
> - El conector de GitHub sube texto, pero no mp4 ni png.
>
> Sin las piezas en main de las landings no hay URL pública, y Metricool no programa Instagram sin imagen o video. **Las 24 publicaciones del 21/12 quedaron producidas y revisadas (8 reels en OK y 42 PNG en OK), pero NO programadas.** El conector de Metricool sí funciona: del 20 al 24/12 no hay nada programado en las 4 marcas, así que no hay duplicados.
>
> **Desde el 12/12 no se publicó nada.** Las únicas piezas publicadas siguen siendo las del 11/12. No hay carpeta del 20/12: la tarea del 19/12 no corrió o no dejó rastro.
>
> **Para destrabar (lo hace el dueño, una sola vez):** en claude.ai/code, en la configuración de la tarea programada «Redes: contenido diario de las 4 marcas», sumar como fuentes los 5 repos con permiso de escritura: `LEGAL-CRM`, `estudio-juridico-vita-final`, `coberturas-sociales-landing`, `0km-kocos-agencia` y `agencia-kocos-mkt`. Sin eso, las tareas del 21, 22 y 23/12 van a terminar igual.
>
> **Para publicar el 21/12 igual:** hace falta una sesión con los 5 repos y push, antes del lunes 21/12 a las 09:30; tarda unos 15 minutos. En `LEGAL-CRM`, rama `claude/wizardly-fermi-7gul13`:
> 1. `pip install edge-tts faster-whisper numpy pillow`
> 2. `python3 docs/redes/diario/motor/arreglos_pendientes.py`: aplica 2 arreglos del motor de hoy (ver abajo).
> 3. `python3 docs/redes/diario/motor/lote_reels.py docs/redes/diario/2026-12-21/plan.json -j 3`: el plan ya está revisado y da los mismos 8 reels.
> 4. `for m in vita mkt cob autos; do python3 docs/redes/diario/motor/estaticos.py docs/redes/diario/2026-12-21/plan.json $m; done`
> 5. `python3 docs/redes/diario/publicar.py 2026-12-21`. Después, `createScheduledPost` por cada entrada de `programar.json`. Si ya pasaron las 09:30, la historia de esa hora se mueve a las 12:00.

## Qué se hizo

| Paso | Estado |
|---|---|
| Fecha | 20/12, antes del 23/12: la tarea sigue activa |
| Arranque | 5 repos clonados y rama de trabajo. Se pueden leer; **no se puede subir** (403) |
| Motor (`motor/LISTO.md`) | Existe. Prueba de humo con `vita-1219-r1`: 26,9 s, −14 LUFS, 0 problemas |
| Aprendizaje (Metricool) | Sin piezas nuevas para medir. Los números de los reels del 11/12 no cambiaron. Anotado en `APRENDIZAJE.md` (20/12) |
| Plan (`plan.json`) | 4 guionistas en paralelo con el modelo de primer nivel, uno por marca, y 1 revisor independiente que hizo 9 cambios. `validar_plan.py`: OK |
| Normas | Verificadas con JurisprudenciaARG (Infoleg) por los guionistas y otra vez por el revisor (lista abajo) |
| Reels (8) | 8 en OK con 0 problemas y 0 avisos. Dan −14,0 LUFS, de 27 a 30 s, y la voz contra el guion da un parecido de 0,93 a 0,99, sin palabras faltantes. `mkt-1221-r2` salió primero en REV por una burbuja del chat que bajaba de la zona del objeto: se sacó esa burbuja y se volvió a hacer |
| Estáticos (42 PNG) | OK en las 4 marcas. Queda un solo aviso conocido: espacio vacío abajo en la lámina 3 de VITA, una lista de 3 renglones sobre fondo claro |
| Revisión a ojo | Las 8 hojas de contactos y las 4 hojas de estáticos. Correcciones abajo |
| `programar.json` | Armado con `publicar.py --sin-push`: 24 entradas (16 con primer comentario con el WhatsApp). Las URL apuntan a las landings, donde las piezas **no están**. No va en el commit: `publicar.py` lo arma igual |
| Metricool | `getScheduledPosts` del 20 al 24/12 en las 4 marcas: vacío. **Nada programado** (bloqueo) |

## Por marca (nada programado: 0 de 6 en cada una)

| Marca | Historia 09:30 | Carrusel 11:00 | Reel A 13:30 | Post 18:00 | Historia 19:30 | Reel B 20:30 |
|---|---|---|---|---|---|---|
| VITA | ¿Te dieron el alta en diciembre? · ALTA | Chocaste: ¿tu seguro o el del otro? · CHOQUE | Marta: «Te parten las vacaciones en pedacitos y vos firmás» · VACACIONES · error caro | ¿Te enfermaste en vacaciones? Esos días no se pierden · VACACIONES | ¿Te ofrecieron «arreglar» en vez de despedirte? (te-paso) · DESPIDO | Ramiro: «Abrís el dictamen y el porcentaje no te cierra» · ALTA · escena en curso |
| Kocos Marketing | ¿Tenés catálogo en WhatsApp? (encuesta) · ORDEN | 271 negocios: lo que vimos · AUTO | Sofi: «Tiene cinco chats abiertos y no entiende ninguno» · RESPUESTAS · escena en curso | Pedí la reseña cuando el cliente te dice gracias · GOOGLE | Mito: «un CRM es para empresas grandes» · CRM | Lucía: «Cerrás por fiestas y tu automático dice a la brevedad» · AUTO · error caro |
| Compara Tu Obra Social | ¿Pensás cambiar de cobertura en 2027? · CAMBIO | Antes de cambiarte: 7 preguntas · CAMBIO | Graciela: «Firmás la baja de la prepaga y tirás diez años» · 65 · error caro | Tu antigüedad también te cubre · 65 | Mito: «la prepaga más cara es la mejor» · COMPARAR | Paula: «¿Cómo que las vacunas del nene van aparte?» · PLAN · escena en curso |
| Automotores Kocos | ¿Qué priorizás? (encuesta) · CUOTA | Del «me interesa» a la llave · 0KM | Don Carlos: «Entregás tu auto y no está a tu nombre» · USADO · escena en curso | Compará coberturas, no solo la cuota · SEGURO | ¿Te costó vender tu usado? (te-paso) · USADO | Lean: «Vas a firmar sin saber qué incluye el precio» · LLAVE · error caro |

**Prueba de ganchos:** cada marca tiene un reel de escena en curso y uno de error caro, los dos tipos que ganaron el 11/12. Ninguno abre con un número.

**Cambios contra el calendario:**
- Tipos de gancho: los dos reels de Kocos Marketing, Compara Tu Obra Social r2, Automotores Kocos r1 y r2 y VITA r2 pasaron a escena en curso o error caro.
- Palabras de cierre: VITA r2 usa ALTA en lugar de ART, porque la voz lee mal «ART». Automotores Kocos r2 usa LLAVE en lugar de 0KM, porque «0KM» se dice y se transcribe mal.
- Automotores Kocos r1: va Don Carlos (el auto a nombre de la señora) en lugar de Norma.

## Normas verificadas (JurisprudenciaARG, Infoleg)

- **Ley de Contrato de Trabajo:**
  - Art. 154 (texto según ley 27.802): vacaciones fraccionadas solo de común acuerdo y en tramos de 7 días o más; aviso escrito con 30 días; la enfermedad informada interrumpe las vacaciones y el saldo se reprograma.
  - Art. 241 (texto según ley 27.802): el mutuo acuerdo vale por escritura pública o ante la autoridad judicial o administrativa, con el trabajador presente.
- **Ley 27.348, arts. 1 y 2:** Comisión Médica con patrocinio a cargo de la ART; revisión ante la Comisión Médica Central o recurso ante la justicia laboral; lo que no se recurre queda firme.
- **Ley 17.418, arts. 46, 116 y 118:** aviso del siniestro en 3 días; no reconocer responsabilidad sin el asegurador; citación en garantía.
- **Ley 24.449:**
  - Art. 65: detenerse, darse los datos y denunciar.
  - Art. 68: seguro obligatorio por daños a terceros.
- **Código Civil y Comercial:**
  - Arts. 457 y 470: asentimiento del cónyuge para vender un ganancial registrable, referido a ese acto.
  - Arts. 1758 y 1769: responden el dueño y el guardián, también en accidentes de tránsito.
- **Ley 26.682:**
  - Art. 7: PMO como mínimo en los planes médicos.
  - Art. 9: rescisión con aviso fehaciente de 30 días.
  - Art. 10: sin carencias para el PMO; preexistencias por declaración jurada.
  - Art. 12: sin aumento por edad pasados los 65 con 10 años de antigüedad.
  - Art. 30 bis (DNU 70/2023): la ley rige para los asociados voluntarios.
- **Decreto 515/2021, Anexo I, art. 20:** vacunas del calendario hasta los 3 años, al 100 %.
- **Ley 26.796, art. 1:** el Plan Materno Infantil está en el PMO.
- **Datos de Kocos Marketing:** solo los aprobados (271, 182, 109, 55 y 11), agregados y con su fuente.

## Correcciones de la revisión

**Revisor:**
- Autos r2: el gancho pasó de «Firmaste…» a «Vas a firmar sin saber qué incluye el precio», para que coincida con la escena.
- Cob r2:
  - El gancho pasó a lo que dice Paula en la escena.
  - «PMO» en la voz pasó a «Programa Médico Obligatorio».
  - «Todo plan» pasó a «todo plan médico», porque el art. 7 admite planes parciales.
- Cob, carrusel y h2: el aviso de baja «a la prepaga, por escrito y con constancia» y el mismo matiz del art. 7.
- Mkt r1: la lupa (objeto de Compara Tu Obra Social) pasó a ser un celular.

**A ojo:**
- Títulos de portada de los carruseles de VITA, Kocos Marketing y Compara Tu Obra Social acortados a 3 renglones.
- Post de VITA y historia h2 de VITA acortados.
- Numeración de las láminas de VITA y Compara Tu Obra Social alineada con las preguntas y los pasos.
- Mkt r2: se sacó la burbuja «¿Están?».

**Motor (2 arreglos, en `motor/arreglos_pendientes.py`, sin subir por el bloqueo):**
- Un folleto sin título salía con el encabezado «PLAN 0 KM» en un reel de Compara Tu Obra Social (rubros mezclados). Ahora dice «FOLLETO».
- La palabra «PREGUNTÁ» del encabezado salía cortada («PREGUNT») por la tilde final.

## Pendientes y dudas

- **Hoy se repite tema en el día:** VITA (vacaciones, reel A y post) y Compara Tu Obra Social (antigüedad, reel A y post), con ángulos distintos.
- **Doble cierre:** en los posts y en las historias con opciones, el cierre aparece dos veces, como el 12 y el 19/12.
- **Recordatorio:** los comentarios y mensajes de Instagram y Facebook todavía no les llegan a los bots. Los contestan los dueños a mano hasta que esté hecha la conexión.

## Herramientas

- Metricool: `getScheduledPosts`, `getAnalyticsAvailableMetrics` y `getAnalyticsDataByMetrics`.
- JurisprudenciaARG: `buscar_normas`, `buscar_articulos` y `ver_norma`.
- 5 subagentes de primer nivel: 4 guionistas y 1 revisor.
- Motor propio: edge-tts, Three.js, Chromium y ffmpeg.
- faster-whisper para la voz.
- Conector de GitHub para subir estos archivos de texto.
