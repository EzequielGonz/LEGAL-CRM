# Próxima tanda: líneas por QR y envíos (26/12)

No va en la publicación de esta noche. `proxima-tanda-2612.patch`: 42 commits. **Cerrada a cambios nuevos** (Dirección, 15:00): lo que sigue va en parches aparte, encima. Se aplica con `git am` sobre el corte de esta noche: `cee64d30` más, en este orden, `graves-de-lineas`, `turno-cedido`, `freno-automatico` y `freno-y-rescate`. Entra sin choques. Los dos archivos que tocan las dos tandas (`campaigns.ts` y `ai-agent/rescate.ts`) se cambian en tramos distintos.

**Estado (26/12, 15:00):** implementado y probado encima del corte de esta noche (`c1dfc91b`); nada publicado. 5.351 unitarias y 616 de integración sin fallas, con tipos, estilo y compilación bien. El último commit entró después: se repitieron tipos, compilación, sus unitarias y las 303 de citas y llamadas, sin fallas.

**Base de datos:** trae una migración, `0741_cifras_por_campana.sql`, solo como archivo. Sin aplicarla el panel anda igual y las cifras viejas siguen como hoy. Aplicarla necesita el OK del dueño.

**Revisión aparte:** encontró cuatro fallas, corregidas en el séptimo commit. Sus pruebas fallan con el código anterior.

1. El rescate mandaba el presupuesto a quien había dicho que no en un audio o en un mensaje anterior, o había reclamado. Con un audio que no se pudo oír, tampoco sale.
2. Por una línea sin «Agente», el rescate gastaba el pedido de texto. Ahora queda para una persona.
3. El aviso de teléfonos fijos mostraba cifras de Marketing en los otros negocios.
4. Si dos fichas tenían el mismo fijo, la segunda quedaba y la campaña igual le escribía.

**Sin cubrir:** en el modo prueba, si la función se corta justo en el medio, el segundo mensaje puede quedar sin contestar hasta el próximo latido.

## Líneas por QR (los cuatro de `lineas-qr-antes-de-reconectar-2612.md`)

| # | Cómo queda |
| --- | --- |
| 1 | Tras un corte, el presupuesto que quedó listo sale antes de que conteste el bot, también en el rescate de la línea oficial. Usa la misma función que la recepción (`presupuesto-al-escribir.ts`), con su reserva: no sale dos veces ni a quien dijo que no |
| 2 | Sin crédito de Gemini, los chats siguen a la vista |
| 3 | Cada latido devuelve un solo chat entre todas las líneas, primero el que más esperó |
| 4 | Modo prueba, dos mensajes seguidos: contesta el segundo turno. Queda sin cubrir un instante muy corto: que el segundo mensaje entre justo cuando el primero está terminando |

Además, quien estaba cerrado y escribe durante una pausa recibe respuesta o queda para una persona con aviso. Antes, si el chat figuraba «cerrado», no pasaba ninguna de las dos.

## Envíos

| Qué | Por qué |
| --- | --- |
| Si apagan la línea o le cambian la línea a la campaña después de reservar a la persona, no sale y vuelve a la cola con el motivo | Pedido de Codex: salía igual por la de antes |
| Los teléfonos que parecen fijos van al final de la cola, menos en Jurídico | En 60 días, en Marketing llegó el 47 % de esos y el 82 % del resto; en Coberturas, 51 % y 72 %; en Jurídico, 65 % y 71 % |
| «Antes de lanzar» avisa cuántos parecen fijos, muestra quiénes son y los aparta con un toque, en todos los negocios | Pasan a un borrador nuevo con la misma configuración: no se borra a nadie ni cuentan como fallas. Con la campaña en curso, primero hay que pausarla |
| La lista de campañas avisa «Sin línea activa» en vez de «Enviando» | Dos de Jurídico tienen 565 personas esperando por una línea apagada |
| El mensaje de campaña guarda por qué línea salió | Para seguir de dónde vino cada mensaje |

**Cómo se reconoce un fijo:** la primera cifra del número propio, después del código de área, es un 4 (`pareceFijo`, en `src/lib/phone.ts`). Es una pista, no una prueba: hay negocios con WhatsApp en el fijo. No sirve mirar si Google lo publica con el 9: casi todos vienen sin él y muchos igual tienen WhatsApp.

## Pantallas

Vistas en el laboratorio, en PC y en celular: la lista con «Sin línea activa», el aviso de fijos, la lista de quiénes son y el pase al borrador, con un enlace para abrirlo. Sin errores ni desborde. De paso se corrigió el botón principal de «No encontramos esta página» y de la pantalla de error: en oscuro tenía letras blancas sobre crema.

## Chats

En una notebook (1366 de ancho y unos 650 de alto con la barra del navegador), con la plantilla al pie quedaban 52 a 76 puntos para los mensajes y el último quedaba tapado. Ahora quedan 154, o 257 con el cuadro para escribir. Si leés más arriba, un mensaje nuevo no te mueve: aparece «Hay mensajes nuevos». Medido en el laboratorio en los cuatro negocios, con una plantilla simulada.

## Motor de campañas

| Qué | Cómo queda |
| --- | --- |
| Meta rechaza por el pago, la cuenta o la plantilla pausada | Es un problema de toda la campaña: espera 10, 30 y 60 minutos en vez de probar con toda la lista. La persona queda «a revisar», nadie vuelve solo a la cola y la campaña no se pausa |
| Campaña «en curso» que no puede mandar | La lista, la ficha y el seguimiento dicen por qué: línea apagada, pausa general, plantilla, espera por Meta o día sin envío. Antes decían «Enviando» |
| Lo que quedó trabado por el pago | Vuelve a la cola todo junto con un toque de una persona, por motivo. Hoy hay 768 trabadas por el pago (671 de Coberturas, 95 de Marketing y 2 de Jurídico) |

## Crear una campaña

Se ve quiénes entran antes de crearla, nace con el mismo tope por día en las tres entradas y avisa si quedó a medias.

## Cifras

Cada respuesta y cada captado se le cuentan a la última campaña que le escribió antes, no a todas. En la base real las campañas suman 66 captados y las personas captadas son 57; con la regla nueva da 57. Las respuestas pasan de 1.181 a 1.059. Las de antes se corrigen recién con la 0741.

## Bases y contactos

| Qué | Cómo queda |
| --- | --- |
| Archivo con celular y teléfono | Gana el celular; «Número» queda para el final, porque suele ser la altura de la calle |
| Teléfono imposible | No entra como bueno y la fila dice qué le pasa: le falta o le sobra una cifra, o la planilla lo recortó |
| Archivo sin títulos | No se pierde la primera persona; los títulos se buscan hasta la fila diez y avisa qué tomó |
| Persona que ya estaba | Se le completa el nombre, el email o la localidad que faltaba. No pisa datos, no toca la ficha si alguien la cambió recién, y con otro nombre no completa nada |
| Teléfono corregido en la ficha | El número viejo ya no identifica a esa persona en una carga. Si escribe desde el viejo, sigue en su chat y se le contesta ahí. Hoy no hay nadie en ese caso |
| A quien no le llegó el mensaje | No cuenta como contactado al armar otra campaña |

Lo hizo un agente aparte. El Taller releyó el cambio completo: no sale nada a la red, no borra y busca siempre dentro del mismo negocio.

## El freno por spam

Lo publica Velocidad con `freno-automatico-2612.patch`. `freno-por-spam-taller-2612.patch` es la versión del Taller y queda **solo como referencia, no se aplica**.

## Contactos, pausa y Bases (último commit)

| Qué | Cómo queda |
| --- | --- |
| Buscar a alguien al abrir Contactos | Busca en todos. Antes buscaba solo entre los que esperan y decía «Nadie coincide» |
| Buscar un teléfono con 0, con 15 o con +54 sin el 9 | Lo encuentra, en Contactos y en Chats |
| Pausar una campaña terminada, un borrador o una ya pausada | No la cambia y dice por qué. Antes se perdía el motivo del freno por spam |
| Pausar justo cuando está terminando | Gana la pausa |
| La base no contesta al abrir Bases | Lo dice y ofrece volver a intentar. Antes decía «Todavía no importaste ninguna base» |

## Captación, citas y ficha

| Qué | Cómo queda |
| --- | --- |
| Ficha de Coberturas, Autos y Marketing | Muestra lo que la persona escribió en la web, de dónde vino y qué falta. Se corrigen ahí nombre, teléfono y notas |
| Teléfono mal escrito en la web | Hoy dice qué escribió y la ficha deja corregirlo |
| Pregunta o recordatorio por un canal que no manda nada | Queda para una persona con el motivo. Antes figuraba «enviada» |
| Recordatorio de la llamada | No sale con el día sin confirmar, ni si lo que contestó puede cambiar el día, ni si alguien del equipo ya le escribió o cargó un resultado. Una pregunta o «dale, nos vemos el lunes» no lo frenan |
| Acepta en dos mensajes seguidos | Recibe la respuesta |

Quedan sin corregir las preguntas viejas que ya figuran enviadas sin haber salido.

## Líneas y retenidos

| Qué | Cómo queda |
| --- | --- |
| Lo que retiene una línea por QR | Se lee en Incidencias y una persona lo pasa a un chat o lo descarta. Si la clave no coincide sale marcado «Sin verificar», nunca entra solo, y el bot no contesta |
| Pausa de envíos | Se siguen vigilando las líneas y contestando. No sale nada que inicie la empresa y tampoco corre lo que gasta: extraer negocios, agentes y entrenamiento |
| Reprocesar un retenido que vuelve a fallar | Avisa y queda el mismo, con su negocio |
| Alta por QR que falla | El motivo queda a la vista |
| Volver a vincular un número | Empieza de nuevo el calentamiento |
| Números de líneas y de avisos | Se guardan con código de país, sin 0 ni 15, y no se repiten |

La revisión del Taller encontró tres cosas y las corrigió: un aviso sin verificar armado a propósito rompía la pantalla de Incidencias, la pausa dejaba correr tareas que gastan, y cualquier comentario le sacaba el recordatorio a una llamada confirmada.

Ficha, Hoy e Incidencias se vieron en el laboratorio, en PC y en celular, sin errores ni desborde.

## Qué no se comprobó

Nada con Meta ni con Wasender de verdad, ni con una base de miles de filas en producción. Las líneas por QR siguen desconectadas.

## Con una base igual a la de producción (26/12, 15:00)

Las 21 pruebas de integración nuevas o cambiadas, sin la 0720 a la 0723 ni la 0741: 149 casos bien. Fallan cinco que ya dependían de la reserva de teléfonos (0720): cuatro de la previa y la del envío incierto. Las dos de cifras necesitan la 0741.

Encima va `proxima-tanda-pruebas-2612.patch`, que cambia **solo dos pruebas**: la del latido en pausa fallaba si corría justo en punto o a la media, y las dos de cifras ahora avisan que falta la 0741 en vez de fallar.

**Orden para aplicar:** `proxima-tanda` → `proxima-tanda-pruebas` → `silencio-ante-contestador` → `contestadores-ajuste` → `lote-05a-en-curso`. Comprobado a las 15:20: entran los cinco sin choques, con tipos bien.
