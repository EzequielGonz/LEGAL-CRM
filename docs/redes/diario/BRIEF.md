# Producción diaria de redes · guía (10/12/2026)

Orden del dueño (ORDENES.md, regla 16): por rubro y por día, **2 reels, 1 carrusel, 1 post y 2 historias**. Se usa el motor propio y solo herramientas gratis. Una tarea diaria hace el contenido de ese día y lo programa en Metricool para el día siguiente, hasta el 23/12. No hay bocetos: lo que sale tiene que funcionar y verse bien. Objetivo: **clientes orgánicos ya**.

## Marcas

| Clave | Marca | Metricool brandId | Instagram | Landing (repo local) | Área del bot |
|---|---|---|---|---|---|
| vita | VITA Abogados (Civil y Penal) | 7549864 | @estudiojuridicovita | /home/user/estudio-juridico-vita-final | civil, penal |
| mkt | Kocos Marketing | 7242607 | @kocosmkt | /home/user/agencia-kocos-mkt | marketing |
| cob | Compara Tu Obra Social | 7549939 | @comparatuobrasocial | /home/user/coberturas-sociales-landing | coberturas_medicas |
| autos | Automotores Kocos (Autos Kocos) | 7552104 | @autoskocos | /home/user/0km-kocos-agencia | agencia_0km |

Nunca «Agencia Kocos» ni «ORVIAN». Los rubros no se mezclan.

## Por qué se rechazó lo anterior (29/11 y 10/12)

«Genéricos, no tienen gancho, no tienen guion… no tienen alma… la voz es muy lenta, hay errores». También rechazó los carruseles, posts e historias «super genéricos». Eso es lo que hay que evitar.

## Qué tiene que tener cada pieza

- **Reel (25 a 30 s, 8 o 9 escenas, 1080×1920, 30 fps; `validar_plan.py` lo controla, ver `motor/GUIONES.md`):**
  - Personaje animado y una situación concreta de Buenos Aires.
  - Conflicto o gancho en el **segundo 1**, con imagen y voz a la vez. Nada de presentaciones.
  - Un cambio visual cada 1,5 a 3 s; ninguna escena pasa de 4,6 s ni de 14 palabras.
  - Un corte de patrón (`impacto` o `contraste`) entre las escenas 3 y 6.
  - Subtítulos grandes sincronizados palabra por palabra.
  - Voz rioplatense ágil: edge-tts es-AR (Tomás o Elena), rate +12 % a +20 %.
  - Música de fondo baja y efectos de sonido en los cortes.
  - Logo fijo de la marca.
  - Final con giro útil y el cierre «Escribinos PALABRA al WhatsApp».
- **Carrusel (5 a 8 láminas, 1080×1350):**
  - La lámina 1 es un gancho que da ganas de deslizar.
  - Cada lámina deja una idea concreta: pasos, lista de control o error y solución.
  - La última lámina cierra con «Escribinos PALABRA al WhatsApp».
  - Diseño editorial de la marca, no plantilla.
- **Post (1080×1350):** una sola idea fuerte, para guardar o compartir: una lista de control, un «¿sabías que…?» con dato verificable o una frase de situación.
- **Historia (1080×1920):** pensada para que respondan: pregunta directa, «¿te pasó?», mito o verdad. Cierre «Respondé esta historia con PALABRA».

## Prohibido

- Caras reales o fotos de personas.
- Carteles en pantalla: «Situación ilustrativa», «no reemplaza una consulta» y «Voz generada con IA» van en el texto de la publicación, nunca dentro del video o la imagen.
- Cifras, precios, porcentajes o fallos inventados.
- Promesas de resultado.
- Decir que hay un botón en el perfil.
- Texto sobre fondo de color plano sin diseño, pasteles o tipografías mezcladas.
- Datos personales de prospectos.
- Repetir una pieza tal cual.

## Texto de la publicación

1. Gancho.
2. Dos o tres líneas de valor.
3. «Escribinos PALABRA al WhatsApp.» (historias: «Respondé esta historia o escribinos PALABRA al WhatsApp.») Y una línea con el sitio de la marca (estudiojuridicovita.com · kocosmkt.com · comparatuobrasocial.com · autoskocos.com). El cierre viejo «Comentá o mandanos…» quedó prohibido el 10/12 y el validador lo rechaza.
4. Aclaración: «Situación ilustrativa.» En VITA suma «Información general: no reemplaza una consulta.» En reels con voz sintética: «Voz generada con IA.»
5. De 3 a 5 hashtags de la marca y la zona.

## Horarios (America/Argentina/Buenos_Aires)

| Pieza | Horario |
|---|---|
| Reels | 13:30 y 20:30 |
| Carrusel | 11:00 |
| Post | 18:00 |
| Historias | 09:30 y 19:30 |

Metricool: reels con `instagramData {type: REEL, showReelOnFeed: true, isAiGenerated: true}`, `facebookData {type: REEL}` y `videoThumbnailUrl`. Historias: STORY en IG y FB.

## Formato del plan diario: `docs/redes/diario/AAAA-MM-DD/plan.json`

La fecha es la de **publicación**.

```json
{
  "fecha": "2026-12-11",
  "marcas": {
    "vita": {
      "reels": [{
        "id": "vita-1211-r1", "hora": "13:30", "serie": "…", "palabra": "DESPIDO",
        "voz": "es-AR-TomasNeural", "velocidad": "+16%",
        "personaje": "…", "lugar": "…",
        "escenas": [
          {"dice": "frase hablada (corta)", "plano": "personaje|objeto|chat|documento|calle|contraste|impacto|cierre",
           "objeto": "telegrama|celular|recibo|llave|contrato|auto|local|…", "emocion": "preocupado|enojado|aliviado|sorprendido|neutro",
           "muestra": "detalle libre de lo que se ve", "enfasis": ["palabra"]}
        ],
        "texto_publicacion": "…", "hashtags": ["#…"]
      }],
      "carrusel": {"id": "vita-1211-c", "hora": "11:00", "palabra": "…",
                   "laminas": [{"titulo": "…", "cuerpo": "…", "recurso": "lista|paso|contraste|dato|cierre"}],
                   "texto_publicacion": "…", "hashtags": []},
      "post": {"id": "vita-1211-p", "hora": "18:00", "palabra": "…", "titulo": "…", "cuerpo": "…", "recurso": "…",
               "texto_publicacion": "…", "hashtags": []},
      "historias": [{"id": "vita-1211-h1", "hora": "09:30", "palabra": "…", "tipo": "pregunta|mito|te-paso|dato",
                     "titulo": "…", "cuerpo": "…"}]
    }
  }
}
```

## Salida de los motores

`docs/redes/diario/AAAA-MM-DD/salida/<id>.mp4`, `<id>-portada.jpg` y `<id>.png` (los carruseles, `<id>-1.png` … `<id>-N.png`). Esta carpeta no se sube al repo del CRM, solo a las landings.

## Alojar y programar

- Copiar a `apps/web/public/redes/diario/AAAA-MM-DD/` de la landing de cada marca.
- Antes de subir a main, guardar un respaldo `respaldo/main-AAAAMMDD-HHMM`. Después commit y push a main.
- Esperar a que la URL responda 200 en el dominio.
- Antes de programar, consultar lo ya programado con `getScheduledPosts` para no duplicar.

## Revisión antes de programar (obligatoria)

- Video: cuadros cada 0,5 s y hoja de contactos. Revisar que no haya nada cortado ni texto encimado, que el audio no sature y que la voz coincida con los subtítulos.
- Imágenes: revisarlas a tamaño completo y a ~390 px. Ortografía rioplatense.
- Si algo falla, se corrige o la pieza no sale.

## Dato clave (10/12)

Los comentarios y los mensajes de Instagram y Facebook **no les llegan a los bots**: el CRM solo recibe WhatsApp (comprobado en la base, `contact_identities`). Hasta conectarlos, alguien tiene que responder a mano desde la bandeja de Meta o de Metricool. Por eso el cierre invita también a mandar mensaje y el texto de la publicación lleva el sitio con el WhatsApp.

## Revisión de 5 mentes (10/12, 16-minds: INFJ, ENTP, ENTJ, ISTP, ESTP)

Puntaje del plan: 4 a 5 de 10. Coinciden en:
1. **El embudo estaba cortado:** el cierre manda a WhatsApp (donde está el bot), «Escribinos PALABRA al WhatsApp». `publicar.py` agrega un primer comentario con el enlace de WhatsApp que publica cada landing.
2. **Gancho = escena de dolor en el segundo 1** (el telegrama en la mano, la prepaga que rechaza, el flete escondido), conflicto en las primeras 8 palabras, sin logo ni presentación al inicio, voz a 1,15–1,2x con silencios recortados, corte cada ~1,5 s.
3. **Personaje fijo por marca con historia por capítulos:** la gente vuelve por la historia.
4. **Los 2 reels del día son una prueba de ganchos:** cada uno con un tipo de gancho distinto y registrado; a las 48 h se mide quién pasa los 3 s, el que pierde se archiva y el que gana se repite con variaciones.
5. **Metas:** al 24/12, que al menos el 40 % siga mirando pasados los 3 s y más de 6 s de visualización promedio. Al 10/01, conversaciones de WhatsApp con origen «reel» en el CRM.
6. Todos recomendaron bajar a 1 reel por marca por día. El dueño decidió 2 por día (10/12), usados como prueba de ganchos A/B.

## Datos propios aprobados (10/12)

El dueño aprobó publicar los datos agregados de la base de Kocos Marketing (de 271 negocios que contestaron, 182 con mensaje automático, 109 con «a la brevedad», 55 sin horario). Siempre agregados, sin nombres ni datos de ningún negocio.

## Reglas de animación y retención (11/12, de las guías de naksha: video, animación e ilustración)

| Regla | Cómo se aplica en el motor |
|---|---|
| El primer cuadro engancha sin sonido | El cuadro 0 ya muestra el conflicto (objeto o gesto), nunca el logo ni un fondo vacío |
| Interrupción en los primeros 3 s | Arranque a mitad de frase o con un cambio visual brusco (acercamiento de cámara, objeto que cae) |
| Anticipación y rebote | Todo objeto que entra hace un pequeño retroceso antes y se pasa un 10–15 % al llegar antes de asentarse |
| Frenado más largo que arranque | Curva estándar cubic-bezier(0.4, 0, 0.2, 1): 30–40 % acelera, 60–70 % frena |
| Un protagonista por vez | Primero se anima el objeto central; lo demás lo sigue. Nunca dos cosas importantes moviéndose a la vez |
| Movimiento en arco | Lo que se traslada en diagonal hace una curva, no una línea recta |
| Sombra de contacto | Personajes y objetos llevan una sombra plana debajo (30–40 % de opacidad) para que no floten |
| Proporción del personaje | Cabeza y cuerpo entre 1:2,5 y 1:3: cercano sin ser infantil |
| Composición | El foco va en los tercios de la pantalla, no siempre en el centro |
| Subtítulos | Dentro del 60 % central de la altura (fuera del 15 % de arriba y del 20 % de abajo, donde tapa la interfaz de Instagram); máximo 6–8 palabras por renglón; la palabra clave queda en pantalla al menos 1 s |
| Ritmo de 30 s | Gancho 0–4 s · problema 4–10 s · solución 10–24 s · cierre al WhatsApp 24–30 s |
| Ningún cuadro partido | La revisión automática (`motor/revisar_reel.py`) rechaza cuadros con dos escenas quietas mezcladas; el barrido diagonal de `contraste` da aviso hasta que se cambie por corte limpio (con `REVISION_BARRIDO=falla` rechaza) |
| La voz dice lo que dice el guion | La revisión transcribe el audio (faster-whisper) y rechaza si no se oye una palabra de énfasis o la palabra del cierre |
| Letra y franjas | La revisión rechaza subtítulos fuera de la franja central, textos de objeto debajo del 55 % de arriba y letra de menos de 40 px efectivos (si `cajas.json` trae el tamaño) |
