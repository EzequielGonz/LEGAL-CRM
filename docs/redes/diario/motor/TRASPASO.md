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

## Checkpoint 11/12 01:20 (hora AR) · equipo nuevo

Sin commit. Sin render nuevo desde el reinicio. El código parsea entero (`node --check` en los módulos tocados y `py_compile` en `reel.py`) y las placas nuevas se probaron solas en Chromium (5 a 10 s por lugar). Lo que falta conectar queda inactivo, sin bandera: si no hay datos nuevos, el motor hace lo de antes.

### Hecho

| Punto | Qué quedó | Archivos |
|---|---|---|
| 1. Fondo 3D | Hay 25 modelos glTF y 5 HDRI de Poly Haven (CC0) en `reel/assets-cc0/`, unos 23 MB: texturas achicadas a 512 px JPEG, árboles descartados por pesados (46 a 214 MB). `LICENCIAS.md` y `registro.json` anotan la fuente de cada uno. Hay utilería por ambiente: oficina (estudio jurídico), casa (living), clínica, local (negocio) y taller (concesionaria con el auto tapado). El HDRI pone la luz de entorno. En la calle, los plátanos de bajo detalle se cambiaron por faroles reales y canteros. La clave de placa pasó a `-v5`, así que se rehacen solas. Si los recursos no cargan, vuelve el mundo hecho por código. | `reel/m3d/ambientes.js` (nuevo), `reel/m3d/mundo.js`, `reel/m3d/placas.js` (ahora async), `reel/motor.js` (clave v5 y `await`), `reel/render.cjs` (tipos .gltf/.bin/.hdr), `reel/vendor/GLTFLoader.js` y `RGBELoader.js` (de Three 0.171, con imports locales), `bajar_polyhaven.py` (nuevo) |
| 3. Noche (lado 3D) | Cielo casi negro, luna fría débil, ambiente azul bajo, niebla oscura, faroles cálidos puntuales y de noche más persianas que vidrieras. Probado en placa. | `reel/m3d/mundo.js` (MOMENTOS.noche, farola, vidrieras) |
| 2. Boca por sílabas (datos) | `reel.py` arma `tl['visemas']`, que son abertura, ancho y redondez por cuadro. Reparte las vocales dentro de cada palabra con los tiempos de WordBoundary: a, e, i, o y u; cierre en m/b/p, mordida en f/v y entrecierre en las demás consonantes. Modula con el volumen. | `reel.py` (`unidades`, `visemas`) |
| 2. Boca (dibujo) | `pj.js` dibuja la boca por visema: abierta ancha, estirada o redonda con labios. Toma `o.vis` y, si no viene, usa la boca vieja por volumen. | `reel/pj.js` |
| 8. «nada, Terror» (causa) | `compactar` asegura 0,28 s de pausa después de punto, ? o !, y la agrega en silencio si falta. Cada palabra arranca 20 ms antes y tiene fundidos de 8 ms, para no comerse consonantes ni dejar clics. | `reel.py` |
| Pendiente del traspaso | Se borró la pose de pierna «rodilla» que no se usaba (queda el inserto de rodilla). Se agrandó la cabeza (HS 1,24 → 1,42, cerca de 1:3,8 en cuerpo entero, según illustration-director). | `reel/pj.js` |

### A medias (archivo y qué falta)

- **Boca:** hecho el 11/12 (equipo personaje). `motor.js` pasa `vis` (visema del cuadro: abertura, ancho, redondez) a `PJ.dibujar` en `escPersonaje` y `escCalle` mientras dura la voz de la escena (`vozEn`/`visemaEn`); sin visemas vuelve al volumen. `pj.js` dibuja a/e/i abiertas con dientes, o/u redondas con labios, m/b/p cerradas y apretadas, f/v con dientes sobre el labio, y la mandíbula (y la barba) bajan con la abertura.
- **Noche (lado 2D):** hecho el 11/12. `noche()` en `motor.js`: multiply azul profundo, una luz práctica cálida y suave sobre el personaje para que se le lea la cara, viñeta, y una máscara de luces (cuadro en grises con contraste ×16) en screen con brillo, así solo vuelven lámparas y ventanas. La placa de cierre no se oscurece. En los planos de objeto (todo lo que no es `personaje` ni `calle`) va un pozo de luz cálida de la lámpara sobre el objeto, que se lee con contraste, y la noche azul queda alrededor. Mirado en `cob-1211-r2`.
- **Placas:** el cuadro de pared y las cajas del local se reacomodaron después de la última prueba, así que no se miraron de nuevo. Correr `node <scratch>/probar_placas.cjs` (o un reel) y revisar `mkt:local` y `autos:taller`.

### Personaje y animación (11/12, equipo personaje)

- `reel/pj.js` v3, todo en función del tiempo (sin estado): transición suave de expresión desde la emoción anterior (`o.emoPrev`), parpadeos irregulares (a veces dobles) y uno al cambiar de emoción, mirada por sacadas (mira a cámara al hablar y al objeto en silencio), respiración según la emoción con suspiro al llegar al alivio, compás del habla (`o.acento`: las palabras de énfasis levantan cejas, asientan la cabeza y golpean la mano), gestos con anticipación, arco y rebote, pelo y cola que siguen a la cabeza con retraso, estirar y encoger medido en el salto de sorpresa, sombra de contacto, peso en una pierna, contorno propio, manos con pulgar (normal, abierta, puño), brazos que se afinan, pliegues de ropa, párpado inferior y arrugas de expresión. Proporción de cabeza igual (HS 1,42).
- Acciones nuevas que salen del guion (`accionDe` en `motor.js`): `escribe`, `para`, `encoge`, `muestra`, además de `cabeza` y `rodilla`.
- El gesto `audio` ahora lleva el celular al costado de la boca, que antes la tapaba.
- Inserto de la rodilla (`insertoRodilla`) rehecho: pierna sentada con muslo, rodilla y canilla de jean (costura, pliegues, luz), sombra en el piso y mano con dedos y pulgar que la frota. Falta: caminata con apoyo de talón; manos que agarran el objeto con dedos por delante.

### No empezado

- 4. Guiones del 11/12 a 8–9 escenas de 25–30 s. Autos r1 iba a pasar a «vereda de Ciudadela, de noche» para cumplir con el ambiente por marca.
- 5. Gancho de Autos con el presupuesto que se estira renglón por renglón (en `objetos.js` `ticket` y `motor.js` `escObjeto`).
- 6. Letra mínima de 40 px efectivos en burbujas y papeles, y su control. Plan: `texto()` de `objetos.js` registra el tamaño × la escala de la transformación, y `revisar_reel.py` falla si baja de 40.
- 7. Objeto en el 55 % de arriba (`LIMITE` a 1056 y `cy` a ~633 en planos de objeto), con el subtítulo en la franja de 288 a 1536 y su control en la revisión.
- 8. faster-whisper en `revisar_reel.py`: decodificar con ffmpeg a 16 kHz mono f32, usar `small`/`cpu`/`int8` y fallar si falta una palabra clave (énfasis y palabra del cierre). Probar la pronunciación de «Escribinos».
- 9. Probar `--gancho N` y `--variantes` de punta a punta.
- 10. Control cuadro a cuadro de transiciones y calibración del detector de cuadros partidos, para distinguir un corte mezclado de un movimiento rápido comparando el color medio de cada lado con los vecinos. Después la revisión tiene que fallar (`sys.exit(1)`). Además hay que cambiar el barrido diagonal de `escContraste`, que mezcla dos escenas en un cuadro, por un corte limpio.
- Del coordinador: objetos radiografía, casco y termómetro; inserto del celular con «ALTA MÉDICA» legible en el gancho de VITA; placa de cierre propia por marca; música con más capas o pistas CC0; revisar a ojo las 4 hojas finales.
- Render de los 8 reels, revisión y actualización de `README.md`.

## Checkpoint 11/12 · equipo de revisión, retención y estáticos

### Hecho y probado
- **`revisar_reel.py`**
  - **Voz contra guion (faster-whisper `small`/cpu/int8, audio por ffmpeg a 16 kHz como array):** falla si no se oye una palabra de énfasis o la palabra del cierre. Tolera errores del transcriptor con plegado fonético («Ainaldo» = aguinaldo). Si la palabra se oye fuera de su escena, solo da aviso. El parecido general se mide por palabras, sin `autojunk`: con letras daba 0,08 a 0,24 falsos; con palabras, los 7 aprobados medidos dan de 0,89 a 0,98.
  - **Cuadros partidos recalibrados** (vecinos de 2 a 8 cuadros) y separados en dos tipos:
    - *partido* (dos escenas quietas en un mismo cuadro) es problema;
    - *barrido* (la costura viaja: el diagonal de `escContraste`) es aviso, y falla con `REVISION_BARRIDO=falla` cuando el otro equipo lo cambie por corte limpio.
  - **Resultados del detector:**
    - 8 aprobados y 4 de prueba: 0 partidos. Los 5 barridos conocidos (autos-r2 15,5 s; cob-r1 20,5 s; mkt-r1 15,2 s; mkt-r2 13,6 s; vita-r1 12,8 s) quedan como aviso.
    - 4 videos sintéticos: detecta 7 de 12 partidos, sin falsos. No ve los cortes entre escenas con el mismo fondo.
    - Tarda unos 5 s por reel.
  - **Franjas y letra:**
    - subtítulo fuera de y 288–1536, problema;
    - texto de objeto debajo de y 1056 (salvo portada), problema;
    - campo opcional `"px"` por caja en `cajas.json` (tamaño efectivo en px del video final = fuente × escala); menos de 40 es problema;
    - sin `px` o sin `cajas.json`, no falla.
    - **Formato para el equipo de objetos:** `{cuadro: [{tipo, x, y, w, h, texto, px}]}`.
  - Duración: aviso fuera de 24 a 31,5 s.
  - Sale con 1 si hay problemas; `--no-cortar` lo deja en 0.
- **`reel.py` (solo la llamada a la revisión) y `lote_reels.py`:** una revisión con problemas ya no rompe el reel. El mp4 queda, el log dice «REVISIÓN CON PROBLEMAS» y el reel sale con 3; el lote lo marca `REV` (distinto de `ERR`).
- **`validar_plan.py`:**
  - controles de retención: 8 o 9 escenas, 25 a 30 s estimados, gancho de 10 palabras o 3,3 s como máximo sin saludo ni marca, escenas de 14 palabras o 4,6 s como máximo, corte de patrón en las escenas 3 a 6, al menos 4 planos, cierre y palabra, variantes de gancho alineadas, una historia por marca que pida respuesta;
  - avisos que no frenan;
  - la duración se estima con lo medido en los 8 reels (error medio de 0,3 s).
  - El plan del 11/12 da errores con las reglas nuevas, como se esperaba (10 escenas, 30 a 35 s).
  - `prueba/retencion/plan.json`: copia con fecha 30/12 y `vita-1230-r2` reescrito en 9 escenas y 27,7 s, con 2 variantes de gancho. Ese reel pasa.
- **Documentos:** GUIONES.md (sección «Controles automáticos»), BRIEF.md y TAREA-DIARIA.md actualizados.
- **Estáticos (`estaticos.py`, `recursos-estaticos/objetos.py`, `render.cjs`):**
  - la escena de portada suma una mano que toca el objeto principal, con ondas;
  - paso: ilustración frente al número;
  - dato sin cifra, lista corta y frase/post: escena grande y texto que crece (`crece()`, data-crecer);
  - el carrusel no repite ilustración (`objetos.candidatos` + `USADOS`);
  - historias con encuesta A/B/C: toma `opciones` del plan o las saca de «¿A, B o C?»; te-paso y mito llevan sus dos respuestas; con encuesta, el cierre va en una línea;
  - «Mito.» de Marketing en claro, con contraste;
  - `render.cjs` avisa «Espacio muerto» cuando una franja vacía pasa del 22 % del alto.
  - Resultado: plan 11/12 sin avisos en las 4 marcas (antes, 12 avisos de espacio muerto y 1 de contraste); prueba-estaticos con 2 avisos de espacio muerto.

### A medias
- **Revisión con whisper sobre los 8 aprobados:** corrida con el parecido viejo; el nuevo se recalculó a mano sobre 7. Falta una corrida completa de los 8 (vita-1211-r2 sin revisar):
  `bash /tmp/claude-0/s/529144586413/scratchpad/rev_todos.sh` (usa symlinks en scratchpad/rev8 y tl/cajas en scratchpad/aprobados).
  Falta también la prueba negativa: un tl con un énfasis que no se dice tiene que fallar.
- **Ítem 9, `--gancho N` y `--variantes` de punta a punta:** no se corrió. Paso siguiente exacto:
  `python3 docs/redes/diario/motor/reel.py docs/redes/diario/prueba/retencion/plan.json vita-1230-r2 --variantes`
  Después mirar `prueba/retencion/salida/ganchos.json` (3 entradas g0–g2) y `salida/revision/vita-1230-r2-g*-revision.json`; luego `--gancho 2` solo.
- **Estáticos:** la portada con poco cuerpo todavía puede dar «espacio muerto» (vita-prueba-c-1, cob-prueba-c-3). Falta la pasada con `naksha:design-critique` y `slop-patterns`.
- **APRENDIZAJE.md** (método de medición con Metricool): no empezado.
## Equipo escenas, objetos, cierre y música · 11/12

Trabajo en paralelo con los equipos de personaje y de revisión: no se tocaron `pj.js`, `escPersonaje`, `escCalle`, `grado()`, los visemas, `revisar_reel.py` ni `estaticos.py`.

| Punto | Qué quedó | Dónde |
|---|---|---|
| Objetos nuevos | Radiografía de rodilla en negatoscopio (con el pulso en la articulación), casco de reparto, termómetro de vidrio sin números. La lupa ahora agranda de verdad lo que tiene abajo (papel o radiografía). | `reel/objetos.js` (`radiografia`, `casco`, `termometro`, `lupaSobre`, despacho de `dibujarObjeto`) |
| Inserto del celular | En una escena de personaje con celular y una notificación citada («…»), la primera toma es el celular en la mano con la notificación grande (VITA: «ALTA MÉDICA» legible al segundo 1). El celular vibra y suena. | `reel/motor.js` (`quiereInserto`, `insertoCelular`, despacho en `escena`), `reel.py` (`inserto_t`) |
| Ticket que se estira | La impresora está abajo y el papel crece hacia arriba renglón por renglón, con la cámara que lo sigue; el total salta al final con «?» (sin montos). En las escenas siguientes solo se imprimen los renglones nuevos. Cada renglón tiene su sonido de impresora. | `objetos.js` (`ticket`, `altoTicket`), `motor.js` (`renglones`, `escObjeto`), `reel.py` (`renglones_t`) |
| Letra mínima | `texto()` sube la letra hasta 40 px efectivos (escala de reposo del objeto), suma un renglón o recorta con «…» si no entra. Las cajas de texto llevan el campo `px` con el tamaño efectivo en pantalla, para que la revisión lo controle. Burbujas del chat con el mismo mínimo. | `objetos.js`, `base.js` (`registrar`/`registrarCtx` con `px` opcional), `motor.js` (`escChat`) |
| 55 % de arriba | En los planos de objeto el objeto vive entre y = 250 y 1056 (`LIM_OBJ`, `CY_OBJ` = 640) y el fundido de abajo arranca en 1076: el subtítulo (1265–1395) no lo pisa. El papel tiene el alto de sus renglones reales, así entra más grande. | `motor.js` (`escObjeto`), `objetos.js` (`altoPapel`) |
| Contraste | El barrido diagonal se cambió por un corte limpio en la frase, con empujón de cámara y un destello corto: nunca dos escenas en un cuadro. El sonido del corte cae en el mismo instante. | `motor.js` (`escContraste`), `reel.py` (`corte_t`) |
| Cierre por marca | Placa propia, 2 s como máximo: VITA editorial (azul noche, marco dorado que se dibuja, Playfair); Kocos Marketing con bandas naranjas y la palabra como sticker; Compara Tu Obra Social con tarjeta clara redondeada; Automotores Kocos con franjas de velocidad y paralelogramo eléctrico. Si la voz del cierre sigue, vuelve la historia con un botón chico «PALABRA al WhatsApp» arriba. | `motor.js` (`placaCierre`, `escCierre`, `chipCierre`, `finPlaca`), `reel.py` (`fin_placa`) |
| Música | Síntesis propia en capas y estéreo: pad con coro, arpegio en ping-pong con eco, bajo, batería con swing y dinámica, campanas FM de contramelodía, reverb por convolución. Hueco en 1–4 kHz para la voz, corte con barrido antes de cada impacto, resolución en la tónica en el cierre. Si falla, vuelve la música de antes. `MOTOR_STEMS=1` guarda voz y música por separado para medir. | `sonido.py` (`musica2`, `musica_loop2`), `reel.py` (`mezclar`) |
| Placas | Taller: el auto tapado (parecía garaje) se cambió por un 0 km de código, laqueado en el azul de la marca, sobre plataforma con aro de luz, piso pulido y tiras de luz en el techo. Local: el cuadro ya no queda detrás de la estantería, piso de tono medio, mostrador más chico y aberturas de aluminio apoyadas contra la pared. Clave `-v6` solo para local y taller. | `m3d/mundo.js` (`auto0km`, `setInterior`), `m3d/ambientes.js`, `motor.js` (clave) |

**A medias y paso siguiente (equipo escenas):**
- Música: con ganancia .32 y achique .72 queda, medida con los stems (`MOTOR_STEMS=1`), 9 a 10 dB bajo la voz en integrado y una mediana de −14 a −15 dB mientras se habla; final −14,0 LUFS, picos −1,3 a −1,5 dBFS (lote 11/12 13:23 UTC, ya con el trabajo del equipo de personaje sumado).
- Casco y termómetro existen en `objetos.js`, pero ningún plano de objeto del plan de prueba los pide. Hoy solo aparecen en escenas de personaje.
- `base.js` guarda `px` (tamaño efectivo de letra) en cada caja registrada: falta que `revisar_reel.py` (otro equipo) marque las menores de 40.
- La heurística de «cuadro partido» de la revisión avisa en los cuadros del ticket (impresora arriba de fondo liso). Es un falso aviso: conviene que la revisión excluya ese plano.
- La mano del inserto del celular se puede afinar (dedos).
