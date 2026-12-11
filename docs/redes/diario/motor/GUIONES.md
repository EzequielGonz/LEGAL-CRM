# Guía de guiones para reels que retienen (motor v2)

Es para quien escribe los `reels[]` del plan diario. Manda `BRIEF.md` (formato, cierre y prohibidos) y `SERIES.md` (personajes y temas). Esta guía explica **cómo escribir para que la gente no pase de largo**, y qué hace el motor con cada campo.

## La regla de los 3 segundos

Se decide en el cuadro 1. El motor arranca la escena 1 ya en acción: no hay fundido, presentación ni logo (el logo aparece a los 2 s). Entonces:

- **La escena 1 es el dolor, no el tema.** Muestra el telegrama en la mano, la notificación de la ART, la prepaga que rechaza o el flete escondido. Nunca «Hoy te explico…».
- **El conflicto entra en las primeras 8 palabras** y la frase tiene como mucho 12.
- **Imagen y voz dicen lo mismo:** si la voz dice «alta», en pantalla se ve el celular con «ALTA MÉDICA» (con `«…»` en `muestra`).

## Estructura que funciona (20 a 30 s, 7 a 9 escenas)

| # | Función | Plano que conviene | Ejemplo (VITA) |
|---|---|---|---|
| 1 | Gancho: el dolor en segunda persona | `objeto`, `chat` o `personaje` (primer plano) | «Te dieron el alta… y la rodilla te sigue doliendo.» |
| 2 | Identificación con el personaje fijo | `personaje` | «Y vos, como Ramiro, decís: no es nada.» |
| 3 | Escalada: qué pasa si no hace nada | `calle` o `personaje` | «Volvés a la moto con la rodilla hinchada.» |
| 4 | Corte de patrón | `impacto` (2 a 6 palabras) | «Pará. El alta no es una sentencia.» |
| 5 | Dato o paso concreto, verificable | `documento`, `objeto` o `chat` | «Si no estás de acuerdo, se puede revisar en la Comisión Médica.» |
| 6 | Contraste: lo malo contra lo bueno | `contraste` | «Callarte te deja sin tratamiento. Preguntar te da opciones.» |
| 7 | Alivio: cómo queda el personaje | `personaje` (`aliviado`) | «Antes de volver a trabajar con dolor, preguntá.» |
| 8 | Cierre | `cierre` | «Escribinos ALTA al WhatsApp.» |

Variantes que también sirven: **mito tachado** (impacto con el mito → contraste → dato), **lista en primera persona** (objeto o documento con 3 renglones que se tildan) y **cuenta regresiva** (reloj → impacto → paso).

## Ganchos por marca

| Marca | Tipo | Sí | No |
|---|---|---|---|
| VITA | Situación | «Te llegó un telegrama y no sabés si firmar.» | «Hoy hablamos del despido.» |
| VITA | Orden | «No firmes nada hasta leer esto.» | «Importante: información legal.» |
| Kocos Marketing | Dato propio | «De 271 negocios, 182 contestaron con un automático.» | «El marketing digital es clave.» |
| Kocos Marketing | Escena | «Te escribieron a las nueve. Son las once.» | «¿Querés más clientes?» |
| Compara Tu Obra Social | Escena | «Tres de la mañana. Tu hija con fiebre.» | «Elegí la mejor prepaga.» |
| Compara Tu Obra Social | Pregunta | «¿Tu cartilla es de este año?» | «¿Sabías que existen cartillas?» |
| Automotores Kocos | Contradicción | «Ese no es el precio que vas a pagar.» | «¡Ofertas imperdibles en 0 km!» |
| Automotores Kocos | Escena | «Te dijeron cuota 4. Ya vas por la 20.» | «Conocé nuestros planes.» |

## Prueba de ganchos (2 reels por marca por día)

Cada reel puede traer `"ganchos": [...]`, alternativas para la escena 1 (una frase, o una escena completa con `plano`, `muestra` y `enfasis`), y `"ganchos_tipo"` (`situación`, `pregunta`, `orden`, `dato`, `contradicción`), uno por cada entrada de `ganchos` (el tipo del gancho original va en `tipo_gancho`). Con `--gancho N` el motor usa esa variante y con `--variantes` las renderiza todas. Cada render queda anotado en `salida/ganchos.json` (pieza, gancho usado, texto y tipo). Los 2 reels del día llevan **tipos de gancho distintos**; a las 48 h se mira quién pasa los 3 s y se repite el ganador con variaciones.

## Cómo escribir cada campo para el motor

- **`dice`:** frases de 4 a 12 palabras, una idea por escena. La voz va a +15 % a +20 % y el motor recorta los silencios, así que no hacen falta pausas: el ritmo lo dan los puntos. Los subtítulos salen de este texto, palabra por palabra.
- **`enfasis`:** de 1 a 3 palabras que estén **tal cual** en `dice`. En el subtítulo y en el `impacto` salen en el color de la marca, con subrayado.
- **`muestra`:** lo que se ve. Lo que va entre `«…»` aparece escrito dentro de la escena:
  - `objeto` celular: las notificaciones.
  - `documento` y `ticket`: los renglones (el que tiene el énfasis se resalta).
  - `chat`: las burbujas, alternando entre el que escribe y el que responde.
  - `contraste`: «malo» · «bueno».
  Sin comillas, `contraste` parte la frase de `dice` en el punto.
- **`objeto`:** `celular`, `telegrama`, `recibo`, `contrato`, `formulario`, `folleto`, `cartilla`, `ticket`, `reloj`, `llave`, `auto`, `lupa`, `local`, `sobre` o `documento` (con `titulo` opcional).
- **`emocion`:** `preocupado`, `enojado`, `sorprendido`, `aliviado` o `neutro`. Cambia la cara, el gesto y los efectos. En `neutro` y `aliviado` el personaje hace su gesto propio (Ramiro le quita importancia con la mano; Lucía graba un audio; Lean calcula en el celular).
- **`personaje`:** empezá con el nombre de la serie (Ramiro, Marta, Nico, Don Héctor, Lucía, Sofi, Agus, Graciela, Tomás, Vale, Paula, Lean, Norma, Don Carlos, Juli). Así sale siempre igual, con su ropa y su objeto. Con otro nombre, el motor lo arma por edad, género y oficio.
- **`lugar`:** el fondo 3D sale de acá. Usá palabras como calle, vereda, oficina, casa, clínica, local o concesionaria, y «de noche» si es de noche.
- **Cierre:** la última escena es `cierre` y dice «Escribinos PALABRA al WhatsApp.». Si falta, el motor la agrega.

## Errores que hacen pasar de largo

- Empezar por la marca, por «hola» o por el tema en abstracto.
- Dos escenas seguidas con el mismo plano.
- Frases largas con subordinadas: el subtítulo se parte en pedazos sin sentido.
- Un `impacto` de más de 8 palabras: deja de ser un golpe.
- Cifras, plazos o porcentajes sin fuente: van prohibidos. Un dato propio sale del CRM, agregado, y se cita en el texto de la publicación.
- Un cierre sin una razón para escribir: el paso 5 tiene que dejar algo útil.
