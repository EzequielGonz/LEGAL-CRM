# Guía de guiones para reels que retienen (motor v2)

Es para quien escribe los `reels[]` del plan diario. Manda `BRIEF.md` (formato, cierre y prohibidos) y `SERIES.md` (personajes y temas). Esta guía explica **cómo escribir para que la gente no pase de largo**, y qué hace el motor con cada campo.

## La regla de los 3 segundos

Se decide en el cuadro 1. El motor arranca la escena 1 ya en acción: no hay fundido, presentación ni logo (el logo aparece a los 2 s). Entonces:

- **La escena 1 es el dolor, no el tema.** Muestra el telegrama en la mano, la notificación de la ART, la prepaga que rechaza o el flete escondido. Nunca «Hoy te explico…».
- **El conflicto entra en las primeras 8 palabras** y la frase tiene como mucho 10 (unos 3 s de voz).
- **Imagen y voz dicen lo mismo:** si la voz dice «alta», en pantalla se ve el celular con «ALTA MÉDICA» (con `«…»` en `muestra`).

## Estructura que funciona (25 a 30 s, 8 o 9 escenas)

| # | Función | Plano que conviene | Ejemplo (VITA) |
|---|---|---|---|
| 1 | Gancho: el dolor en segunda persona | `objeto`, `chat` o `personaje` (primer plano) | «Te dieron el alta… y la rodilla te sigue doliendo.» |
| 2 | Identificación con el personaje fijo | `personaje` | «Y vos, como Ramiro, decís: no es nada.» |
| 3 | Escalada: qué pasa si no hace nada | `calle` o `personaje` | «Volvés a la moto con la rodilla hinchada.» |
| 4 | Corte de patrón (entre la escena 3 y la 6) | `impacto` (2 a 8 palabras) | «Pará. El alta no es una sentencia.» |
| 5 | Dato o paso concreto, verificable | `documento`, `objeto` o `chat` | «Si no estás de acuerdo, se puede revisar en la Comisión Médica.» |
| 6 | Contraste: lo malo contra lo bueno | `contraste` | «Callarte te deja sin tratamiento. Preguntar te da opciones.» |
| 7 | Alivio: cómo queda el personaje | `personaje` (`aliviado`) | «Antes de volver a trabajar con dolor, preguntá.» |
| 8 | Pregunta abierta (opcional, deja el lazo abierto) | `impacto` | «¿Y si pasa el día 20 y nadie llama?» |
| 9 | Cierre | `cierre` | «Escribinos ALTA al WhatsApp. Te decimos qué hacer.» |

Variantes que también sirven: **mito tachado** (impacto con el mito → contraste → dato), **lista en primera persona** (objeto o documento con 3 renglones que se tildan) y **cuenta regresiva** (reloj → impacto → paso).

## Controles automáticos (`validar_plan.py`)

El plan no se produce si no pasa. Los errores frenan; los avisos se muestran para mejorar el guion.

| Control | Error si… | Por qué |
|---|---|---|
| Escenas | no son 8 o 9 (cierre incluido) | Más escenas estiran el reel; menos, no da el ritmo |
| Duración estimada | sale de 25 a 30 s | Es la franja que más se ve completa en Reels |
| Gancho (escena 1) | más de 10 palabras o más de 3,3 s; arranca con «hola», «hoy te explico», «sabías que»…; nombra la marca; es `cierre` o `contraste`; no tiene `enfasis` o `muestra` | Se decide en 3 s y en el cuadro 0 |
| Cada escena | más de 14 palabras o más de 4,6 s; sin `enfasis` o con más de 3 | Algo tiene que cambiar cada 2 a 4 s |
| Corte de patrón | no hay `impacto` ni `contraste` entre las escenas 3 y 6 | Re-engancha a la mitad |
| Variedad | menos de 4 planos distintos | Dos planos repetidos parecen una diapositiva |
| `impacto` | más de 10 palabras (aviso desde 9) | Deja de ser un golpe |
| Cierre | no empieza con «Escribinos PALABRA al WhatsApp»; la frase final pasa de 8 palabras; la palabra no es una sola, en mayúsculas | Una acción, clara |
| Variantes de gancho | una variante pasa de 10 palabras; `ganchos_tipo` no va alineado con `ganchos` | La prueba de ganchos compara cosas comparables |
| Historias | ninguna de las 2 pide respuesta (`encuesta`, `pregunta` o `te-paso`, o trae `opciones`) | La historia vive de la respuesta |

Avisos (no frenan): mismo plano y mismo objeto en dos escenas seguidas; `impacto` de 9 o 10 palabras; la primera frase del texto de la publicación no repite el énfasis del gancho (la búsqueda de Instagram lee la voz de los primeros segundos y la primera frase).

**Cómo se estima la duración:** por escena, 0,187 s por palabra + 0,572 s por signo de puntuación + 0,41 s; la placa del cierre, 2 s. Medido en los 8 reels del 11/12 (error medio 0,3 s). Con la voz a +15 % salen unas 70 a 85 palabras en total.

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
- Dos escenas seguidas con el mismo plano y el mismo objeto.
- Frases largas con subordinadas: el subtítulo se parte en pedazos sin sentido.
- Un `impacto` de más de 8 palabras: deja de ser un golpe.
- Cifras, plazos o porcentajes sin fuente: van prohibidos. Un dato propio sale del CRM, agregado, y se cita en el texto de la publicación.
- Un cierre sin una razón para escribir: el paso 5 tiene que dejar algo útil.
