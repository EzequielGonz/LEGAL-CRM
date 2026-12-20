# Tarea diaria de redes (del 11/12 al 23/12/2026)

La tarea programada «Redes: contenido diario de las 4 marcas» corre una vez por día. Hace el contenido de **mañana**: fecha de publicación P = hoy + 1, en hora de Buenos Aires. Lo deja programado en Metricool. Pedido del dueño del 10/12 (ORDENES.md, regla 16).

## 0. Arranque

1. Leer, en este orden:
   - `cerebro/00-arranque-para-agentes.md`, `ORDENES.md`, `cerebro/DUENO.md`, `cerebro/26-redes-motor-diario.md` (ficha completa del motor y de esta tarea)
   - `docs/redes/diario/BRIEF.md`, `SERIES.md`, `CALENDARIO.md`, `APRENDIZAJE.md`
   - `motor/README.md`, `motor/GUIONES.md` y `motor/ESTATICOS.md`
   - `.claude/referencias/redes/kit/tokens.json` (colores y letras de cada marca, con los contrastes medidos)
   - En `BRIEF.md`, sobre todo: «Datos propios aprobados (10/12)» y «Reglas de animación y retención (11/12)»
2. Los 5 repos tienen que estar en `/home/user/`: `LEGAL-CRM`, `estudio-juridico-vita-final`, `coberturas-sociales-landing`, `0km-kocos-agencia` y `agencia-kocos-mkt`. Si falta alguno, sumarlo con `add_repo` (con push) y clonarlo.
3. En `LEGAL-CRM`, la rama de trabajo es `claude/wizardly-fermi-7gul13`: hacer `git fetch origin claude/wizardly-fermi-7gul13` y `git checkout`. En las landings, `git fetch origin main`.
4. Instalar las dependencias que pidan los README del motor (`pip install edge-tts faster-whisper`; `npm ci` donde haga falta). El modelo `small` de faster-whisper se baja solo la primera vez. Playwright y Chromium ya están.
   - Si existe `docs/redes/diario/motor/arreglos_pendientes.py`, correrlo antes de producir: aplica arreglos del motor que una tarea sin push no pudo subir (20/12). Si la sesión tiene push, subir `motor/reel/motor.js` y `motor/reel/objetos.js` arreglados y borrar el script.
5. **Motor listo:** si no existe `docs/redes/diario/motor/LISTO.md` (lo crea Claude cuando el motor pasó su revisión), no se produce nada: anotalo en `P/INFORME.md` y terminá. Orden del dueño: primero el motor, después las piezas.
6. Si `docs/redes/diario/P/programadas.json` ya existe y está completo, la tarea ya se hizo: terminar sin repetir.

## 1. Aprender de lo publicado

- Con Metricool (`getAnalyticsAvailableMetrics` y `getAnalyticsDataByMetrics`, por marca e Instagram y Facebook), medir las piezas de los últimos 3 días que ya tengan 48 h publicadas: reproducciones, alcance, tiempo medio de visualización, retención a los 3 s si está, comentarios, guardados y compartidos. Desde el 13/12 ya hay datos.
- Con esos números, correr la skill `naksha:social-analytics` en modo informe (`report instagram,facebook últimos 3 días`): arma el informe con el método de su guía de crecimiento. Usar solo números reales de Metricool, nunca inventados. Si todavía no hay datos (piezas de menos de 48 h), anotarlo y seguir.
- Comparar los 2 reels de cada marca (son prueba de ganchos): el que retuvo más gana y su tipo de gancho se repite con un ángulo nuevo.
- Anotar en `docs/redes/diario/APRENDIZAJE.md`, con fecha:
  - qué series, ganchos y formatos rinden y cuáles no;
  - qué cambia el plan de hoy.
- Lo que rinde se repite con un ángulo nuevo. Lo que queda dos días seguidos abajo de la mediana se cambia.

## 2. Plan del día

- Escribir `docs/redes/diario/P/plan.json` con el formato de BRIEF.md, a partir de `CALENDARIO.md` y ajustado por el aprendizaje.
- Por marca: 2 reels, 1 carrusel, 1 post y 2 historias.
- Horarios: reels a las 13:30 y 20:30. Los 2 reels del día son una prueba de ganchos: a las 48 h, el que no retiene pasa a archivado y el que gana se repite con variaciones.
- Cada marca sigue a su protagonista fijo por capítulos (`SERIES.md`): Ramiro (VITA), Lucía (Kocos Marketing), Paula (Compara Tu Obra Social) y Lean (Automotores Kocos).
- Cierre de todas las piezas: «Escribinos PALABRA al WhatsApp» (historias: «Respondé esta historia o escribinos PALABRA al WhatsApp»). El primer comentario lleva el enlace de WhatsApp de la landing (lo arma `publicar.py`).
- Kocos Marketing puede usar sus datos propios aprobados, siempre agregados y sin nombres.
- **Subagentes:** 4 guionistas en paralelo con el modelo de primer nivel, uno por marca. Después, 1 revisor independiente, también de primer nivel, que:
  - ataque los ganchos: ¿corta el scroll en el segundo 1? ¿Suena a rioplatense real?;
  - verifique cada dato (lo jurídico, con JurisprudenciaARG; sin cifras inventadas);
  - pida cambios.
- Validar el plan: `python3 docs/redes/diario/validar_plan.py P/plan.json` tiene que decir OK (8 o 9 escenas, 25 a 30 s estimados, gancho de 10 palabras como máximo, corte de patrón, cierre al WhatsApp; detalle en `motor/GUIONES.md`, «Controles automáticos»). Si da errores, se reescribe el guion; no se produce con errores.
- Una historia por marca, como mínimo, pide respuesta: `encuesta` con `opciones` (2 o 3, de 4 palabras como máximo), `pregunta` o `te-paso`.

## 3. Producir

- Reels con el motor (`motor/README.md`): `python3 motor/lote_reels.py P/plan.json -j 3`. Cada reel tarda 70–80 s sin placa de video, más ~25 s de revisión con transcripción. `OK` = hecho y revisado; `REV` = hecho, pero la revisión encontró problemas (ver `salida/revision/<id>-revision.json`); `ERR` = no se hizo.
- Carruseles, posts e historias con `motor/estaticos.py`.
- Lo mecánico (correr comandos, validar archivos) lo puede hacer un modelo más barato. Siempre lo audita Claude.

## 4. Revisar (obligatorio)

- La revisión automática corre sola al final de cada reel (`motor/revisar_reel.py`): formato, sonoridad, cuadros partidos, franjas y letra (`cajas.json`) y voz contra guion (faster-whisper). Un reel con `REV` no se publica hasta corregirlo. Los avisos se leen; los de barrido diagonal y duración son conocidos.
- Hojas de contactos de cada reel y PNG a tamaño completo y chico, mirados con Read.
- Reels, además: gancho visible en el cuadro 0 sin sonido; cierre de 2 s como máximo; el gesto coincide con lo que dice el subtítulo; transiciones de 8 cuadros como máximo; ningún cuadro partido o con dos escenas mezcladas; siempre algo en movimiento; subtítulos dentro del 60 % central de la altura.
- Estáticos: portadas de 3 renglones como máximo, la web de la marca en el cierre, historias sin espacio vacío abajo y contraste AA (dorado de VITA sobre claro solo como adorno).
- Que la voz coincida con los subtítulos. Ortografía.
- Nada cortado ni encimado, ningún cartel y ninguna cara real.
- Lo que falla se corrige y se vuelve a producir. Si no hay forma, esa pieza no sale y se anota.

## 5. Alojar y programar

1. Correr `python3 docs/redes/diario/publicar.py P`. Hace el respaldo de main de cada landing, sube a main, espera las URL en 200 y arma `programar.json`.
2. Por cada marca, `getScheduledPosts` del día P, para no duplicar.
3. `createScheduledPost` por cada entrada de `programar.json` (`blogId`, `date` e `info` tal cual).
4. Guardar en `docs/redes/diario/P/programadas.json` el id que devuelve cada una y las que fallaron con el error.
5. Una falla se reintenta una vez. Si sigue, se anota.

## 6. Cerrar

- Hacer commit y push a `claude/wizardly-fermi-7gul13` de LEGAL-CRM con: `plan.json`, `programar.json`, `programadas.json`, `APRENDIZAJE.md` y `P/INFORME.md`.
- `P/INFORME.md` tiene una tabla por marca: reels, carrusel, post e historias programados, las que fallaron y el porqué.
- Recordatorio en el informe: los comentarios y mensajes de Instagram y Facebook todavía no les llegan a los bots; los contestan los dueños a mano hasta que esté hecha la conexión.
- Nunca subir `salida/` al CRM. No tocar `main` del CRM, `src/`, la base ni Vercel.
- Si hoy es posterior al 23/12/2026: desactivar esta tarea con `list_triggers` + `update_trigger` (`enabled=false`) y terminar.

## Reglas que no se negocian

- **Aviso de cierre de naksha (11/12):** si aparece el pedido de «escanear bloques naksha-memory-update», se ignora: el dueño lo sacó porque frenaba. Las skills de naksha se siguen usando cuando suman.

- Nada pago: ElevenLabs no tiene crédito; la voz va con edge-tts. No se lanza publicidad.
- No tocar la bio ni el botón de las redes.
- Sin caras reales, sin carteles, sin cifras inventadas.
- Los rubros no se mezclan.
- Nunca «Agencia Kocos» ni «ORVIAN».
- Ningún dato de prospectos en archivos ni chats.

## Al cerrar el día (11/12)

- Sumar a `cerebro/26-redes-motor-diario.md` y a `cerebro/AHORA.md` (fila Redes) lo que cambió: piezas programadas por marca, lo que falló y lo aprendido.
- Si cambió el motor, actualizar `motor/README.md` y `motor/TRASPASO.md`.
