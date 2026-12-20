---
description: Motor propio y gratis de redes (reels, carruseles, posts e historias), producción diaria del 11/12 al 23/12, revisión, alojamiento y Metricool. Reemplaza al motor de historias del 20/11 (archivado en 04).
actualizado: 2026-12-11
fuentes: ORDENES.md (reglas 16 y 17), docs/redes/diario/ (BRIEF, TAREA-DIARIA, SERIES, CALENDARIO, motor/README, motor/TRASPASO, motor/GUIONES, motor/ESTATICOS), conversaciones del 10 y 11/12
---

# Redes: motor diario (10–11/12)

## Qué pidió el dueño (10/12)

- Por marca y por día: **2 reels** (13:30 y 20:30), 1 carrusel, 1 post y 2 historias. 32 piezas por día entre las 4 marcas.
- Motor **propio y gratis**, mejorado al máximo (animación, 3D, guion, retención) **antes** de producir. Sin bocetos ni consultas: Claude decide y revisa.
- Una tarea programada por día hace el contenido y lo programa en Metricool para el día siguiente, hasta el 23/12.
- Rechazado: reels «básicos» (los del 28/11: sin gancho, sin guion, sin alma, voz lenta) y carruseles, posts o historias genéricos. Sin caras reales ni carteles.

## Dónde está todo (`docs/redes/diario/`)

| Archivo | Qué es |
|---|---|
| `BRIEF.md` | Guía de producción: marcas, cierre, horarios, prohibidos, datos propios aprobados y reglas de animación y retención (de las guías de naksha) |
| `TAREA-DIARIA.md` | Paso a paso de la tarea programada (fuente de verdad: la tarea lo lee cada día de la rama) |
| `SERIES.md` | Protagonista fijo por marca con capítulos: Ramiro (VITA), Lucía (Kocos Marketing), Paula (Compara Tu Obra Social), Lean (Automotores Kocos) |
| `CALENDARIO.md` | Temas del 11 al 24/12, sin repetir |
| `AAAA-MM-DD/plan.json` | Plan del día (formato en BRIEF). `validar_plan.py` lo controla |
| `motor/` | Motor de reels y de estáticos (ver abajo) |
| `publicar.py` | Aloja las piezas en `apps/web/public/redes/diario/<fecha>/` de cada landing (con respaldo de main), espera las URL en 200 y arma `programar.json` con el primer comentario con el enlace de WhatsApp |
| `prueba/`, `prueba-estaticos/` | Planes de prueba; sus salidas no se suben |

## Motor de reels

- **Base:** Playwright + Chromium sin placa de video, Three.js 0.171 (placas 3D en caché), personaje 2D articulado con emociones, voz edge-tts es-AR (Tomás o Elena, +15–20 %, silencios recortados), música y efectos sintetizados, mezcla a −14 LUFS, 1080×1920 a 30 fps, H.264 + AAC.
- **Comandos:**
  - `python3 docs/redes/diario/motor/reel.py <plan.json> <id>` (`--gancho N`, `--variantes`, `--sin-revision`)
  - `python3 docs/redes/diario/motor/lote_reels.py <plan.json> -j 3` (`--marca`, `--solo`)
  - `python3 docs/redes/diario/motor/revisar_reel.py <mp4>`
- **Tiempos:** ~100–155 s por reel; 8 reels con `-j 3` en ~8–10 min. 3D cuadro a cuadro: ~9–10 min por reel, por eso se usan placas.
- **Revisión automática:** hoja de contactos (un cuadro cada 0,5 s), formato, peso, LUFS, pico, silencios, zonas seguras, textos encimados, subtítulo sobre objeto, cuadros partidos (en calibración) y duración de 28 a 35 s. En curso (equipo v3): transcripción con faster-whisper comparada con el guion, control cuadro por cuadro de las transiciones y tamaño mínimo de letra.
- **Estado al 11/12 05:45:** motor dado por listo (`motor/LISTO.md`). Los 8 reels del 11/12 pasaron la revisión y salieron programados. Lo pendiente de la v3 sigue en `motor/TRASPASO.md` y no frena la producción.
- **Estado al 11/12 04:15:** v2 entregada (sin carteles, cara según la emoción, cierre de 2 s como máximo con la frase final del personaje, transiciones de 6 cuadros, un lugar por reel, noche azul, objetos vivos, `--variantes` probado). **No está listo** (`motor/LISTO.md` no existe). El equipo v3 corrige: fondos con modelos y cielos CC0 de Poly Haven (en `motor/reel/assets-cc0/`), boca por sílabas, noche real, 8–9 escenas de 25–30 s, gancho de Autos (presupuesto que se estira), texto mínimo legible, subtítulos fuera de los objetos, audio verificado por transcripción, objetos que faltan (radiografía, casco, termómetro), notificación «ALTA MÉDICA» legible, placa de cierre por marca y mejor música.
- **Detalle técnico:** `motor/README.md`, `motor/TRASPASO.md`, `motor/GUIONES.md`.

## Motor de estáticos (carruseles, posts, historias)

- `python3 docs/redes/diario/motor/estaticos.py <plan.json> [marca]`: 5–8 s por marca. Sale con código 2 si un texto no entra.
- Revisión automática de desbordes, encimados y contraste. Portadas de 3 renglones como máximo, la web de la marca en el cierre e historias sin espacio vacío abajo.
- **Estado:** listo y revisado (10/12).

## Reglas de contenido (resumen; manda BRIEF.md)

- Cierre: «Escribinos PALABRA al WhatsApp». En historias: «Respondé esta historia o escribinos PALABRA al WhatsApp». El cierre viejo «Comentá o mandanos…» está prohibido y el validador lo rechaza.
- Los 2 reels del día son una prueba de ganchos: a las 48 h el perdedor se archiva y el ganador se repite con variaciones.
- Kocos Marketing puede usar sus datos propios agregados (271 negocios que contestaron, 182 con mensaje automático, 109 «a la brevedad», 55 sin horario), sin nombres. Aprobado el 10/12.
- Colores y letras: `.claude/referencias/redes/kit/tokens.json`. El dorado de VITA sobre claro solo va de adorno.
- Lo jurídico se verifica con JurisprudenciaARG. Sin cifras inventadas.

## Tarea programada

- «Redes: contenido diario de las 4 marcas», todos los días a las 15:17 (Buenos Aires), del 11 al 23/12. Después se apaga sola.
- Conectores: Metricool, GitHub, ElevenLabs, Vercel, Supabase y JurisprudenciaARG.
- Sigue `TAREA-DIARIA.md` de la rama `claude/wizardly-fermi-7gul13`. Sin `motor/LISTO.md` no produce nada y lo anota en el informe del día.
- Metricool, brandIds: VITA 7549864, Kocos Marketing 7242607, Compara Tu Obra Social 7549939, Automotores Kocos 7552104. Se programa en hora de Buenos Aires.

## Límites conocidos

- Los comentarios y los mensajes de Instagram y Facebook **no les llegan a los bots** (el CRM solo recibe WhatsApp). Los contestan los dueños a mano hasta que se conecte Meta (pasos en la conversación del 10/12; el código espera a que termine la sesión del panel).
- Sin placa de video en la nube. La PC del dueño (DESKTOP-18ERABB) no se pudo conectar por Remote Control: la carpeta figura como «no disponible».
- ElevenLabs casi sin crédito hasta ~23/12: la voz va con edge-tts.

## 11/12: Vercel y la verificación

Desde la máquina de la nube las landings devuelven el control de seguridad de Vercel (403), incluso `robots.txt`. Desde un servidor externo (Firecrawl) responden 200 y Metricool copia los archivos sin problema. `publicar.py` ahora, ante un 403, comprueba la URL desde afuera.

## 11/12, mañana: mejora con tres equipos

| Equipo | Estado | Qué trae |
|---|---|---|
| Personaje y animación | Sumado (`26dee00`, `f93a811`, `68b621f`) | Boca por sílabas (visemas), noche real con luz cálida sobre los objetos, personaje con oficio de animación (anticipación, arcos, pelo y ropa que siguen, parpadeo variable, mirada), rodilla rehecha |
| Revisión, retención y estáticos | Sumado (`86bf90a`) | Revisión con voz contra guion (faster-whisper), detector de cuadros partidos calibrado, franjas y letra mínima; reel con problemas sale `REV` y no se publica. `validar_plan.py` exige 8–9 escenas, 25–30 s, gancho de 10 palabras y corte de patrón. Estáticos con mano en la portada, ilustración por lámina, historias con encuesta y sin huecos |
| Escenas, objetos y música | Sumado (`059c8a2`, `8c0a518`) | Radiografía con lupa, casco, termómetro, celular con «ALTA MÉDICA» en el gancho de VITA, presupuesto que sale de la impresora renglón por renglón en Autos, letra mínima 40 px registrada, objeto arriba y subtítulo abajo, corte limpio en vez de barrido, placa de cierre por marca de 2 s, sonidos sincronizados y música en capas hecha por código (−14 LUFS, música 14 dB bajo la voz) |

Cada reel tarda ~25 s más por la transcripción.

Prueba de humo del motor completo (11/12 10:30): `vita-1211-r1`, 31,5 s, −14 LUFS, revisión con voz: 0 problemas y 0 avisos.

## 11/12, tarea de las 15:17 (P = 12/12): producido, sin programar

- **Bloqueo:** la sesión programada no trae los repos con permiso de push. El proxy de git responde 403 en los 5 repos y la herramienta `add_repo` no existe en esa sesión. El conector de GitHub sube texto, pero no mp4 ni png. Sin las piezas en las landings, Metricool no puede programar. **Arreglo:** la tarea programada tiene que tener los 5 repos como fuentes, con push. Pasos para destrabar en `docs/redes/diario/2026-12-12/INFORME.md`.
- **Hecho:** plan del 12/12 (4 guionistas y 1 revisor, normas verificadas con JurisprudenciaARG), 8 reels en OK (voz contra guion con un parecido de 0,93 a 0,98) y 44 estáticos en OK, todos revisados a ojo. `programar.json` listo con 24 entradas. Las piezas no quedan guardadas porque el contenedor se borra: se vuelven a producir desde el plan en unos 10 minutos.
- **Aprendido:**
  - edge-tts lee «ART» como la palabra «art»: en la voz se dice «la aseguradora» (o «la A-R-T»), y en el texto queda ART.
  - «Error.» sola, como golpe, la transcripción la oye «¡Terror!»: es mejor «Pará.» u «Ojo.».
  - En los carruseles, los títulos no llevan «1.», porque el diseño ya pone el número grande.
  - La Res. SRT 298/2017 art. 3 deja iniciar el trámite «personalmente», pero la ley 27.348 art. 1 exige patrocinio letrado ante la Comisión Médica: se aclaran las dos cosas.
- **Validador para una sola marca** (útil para los guionistas): una copia de `validar_plan.py` que recorre `tuple(d['marcas'])` en vez de las 4 marcas fijas.

## 18/12, tarea de las 15:17 (P = 19/12): producido, sin programar (mismo bloqueo)

- **Bloqueo igual al del 11/12:** el proxy de git da 403 en los 5 repos y no están `add_repo` ni `list_triggers`. Del 13 al 17/12 no hay rastro de la tarea. **Desde el 12/12 no se publica nada.** Lo destraba el dueño: sumar los 5 repos con escritura como fuentes de la tarea programada. Pasos en `docs/redes/diario/2026-12-19/INFORME.md`.
- **Hecho:** plan del 19/12 (4 guionistas y 1 revisor, normas verificadas con JurisprudenciaARG), 8 reels en OK (voz contra guion con un parecido de 0,92 a 1,00) y 44 estáticos en OK, todos mirados a ojo.
- **Primer aprendizaje con números** (reels del 11/12):
  - Ganan «escena en curso» y «error caro». VITA: 67 % pasa los 3 s y 9,2 s de promedio. Kocos Marketing: 64 % y 8,2 s.
  - «Dato que sorprende» perdió las dos veces (10 % y 38 %): ya no se abre un reel con un número.
  - Posts del feed: de 0 a 3 personas de alcance.
- **Capítulos:** el público solo vio el 1 de cada protagonista. Desde el 19/12 el reel del capítulo no dice el número.
- **Motor:** al tildar una lista, tilda también el renglón que el guion marca con «×» (autos-1219-r1).

## 20/12, tarea de las 15:17 (P = 21/12): producido, sin programar (mismo bloqueo)

- **Bloqueo igual al del 11 y del 18/12:** el proxy de git da 403 en los 5 repos y no hay `add_repo`. No hay carpeta del 20/12. **Desde el 12/12 no se publica nada.** Lo destraba el dueño: sumar los 5 repos con escritura como fuentes de la tarea programada. Pasos en `docs/redes/diario/2026-12-21/INFORME.md`.
- **Hecho:**
  - Plan del 21/12: 4 guionistas y 1 revisor, 9 cambios del revisor y normas verificadas con JurisprudenciaARG.
  - 8 reels en OK: la voz contra el guion da un parecido de 0,93 a 0,99.
  - 42 estáticos en OK, todos mirados a ojo.
  - `programar.json` armado con 24 entradas (no se sube: `publicar.py` lo vuelve a armar).
  - Metricool: no hay nada programado del 20 al 24/12.
- **Aprendizaje:** sin datos nuevos, porque no hubo publicaciones después del 11/12.
- **Motor, 2 arreglos sin subir** (en `motor/arreglos_pendientes.py`; `TAREA-DIARIA.md` pide correrlo al arrancar):
  - El folleto sin título decía «PLAN 0 KM» en cualquier marca: ahora dice «FOLLETO».
  - `tituloDe` cortaba las palabras con tilde final («PREGUNTÁ» → «PREGUNT»).
- **Aprendido:**
  - La voz lee mal «PMO» y «0KM», igual que «ART»: en la voz va «Programa Médico Obligatorio» y la palabra de cierre es LLAVE.
  - Los títulos de portada de 7 a 9 palabras no entran en 3 renglones: conviene un máximo de unas 6 palabras.
  - Las láminas «paso» se numeran solas: si el carrusel promete «7 preguntas», hay que poner `numero` a mano.
