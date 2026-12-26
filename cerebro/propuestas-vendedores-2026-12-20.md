---
description: Propuestas de mejora para los vendedores (bots) de cada rubro sobre objeciones, calidez y entendimiento, sacadas de charlas reales. Solo propuestas (órdenes 32 y 33): nada se aplica solo.
actualizado: 2026-12-20
estado: propuesta, pendiente de decisión del dueño (tilde o cruz)
---

# Propuestas para los vendedores · 20/12/2026

**Qué es esto.** Es la ola 2.10 del plan rector, adelantada. Leí charlas reales de cada rubro y armé propuestas concretas para que cada bot maneje mejor las objeciones, suene más cálido y entienda mejor a la persona.

**Qué no es.** No se tocó entrenamiento, guion, versión, configuración ni la base (orden 32). Cada propuesta tiene una clave estable para cargarla en la columna de decisiones del dueño, donde solo queda anotado el tilde o la cruz. Aplicar una propuesta aprobada es un paso aparte, que se pide y se hace después (orden 33).

## Cómo se hizo

- **Fuente:** tablas `conversations` y `messages` de la base, solo consultas de lectura.
- **Ventanas por rubro** (cada rubro, por separado y con su propia ventana):

| Rubro | Ventana | Charlas con respuesta del prospecto |
|---|---|---|
| Jurídico civil (VITA) | últimos 30 días (21/11 al 20/12) | 210 |
| Jurídico penal | sin mensajes de prospectos en la base | 0, sin propuestas |
| Compara Tu Obra Social | últimos 30 días | 86 |
| Automotores Kocos (0 km) | 21/10 al 26/10 (en 30 días no hubo charlas) | 67 |
| Kocos Marketing | 21/10 al 06/11 (en 30 días no hubo charlas) | 271 |

- **Conteos:** primero por palabras clave y patrones, después revisados leyendo las charlas una por una. Son aproximados: sirven para ordenar por peso, no son una medición exacta.
- **Ejemplos:** van parafraseados y sin nombres, teléfonos, montos ni frases que permitan reconocer a nadie.
- **Lo que ya hace el bot** (según `cerebro/03-crm-y-bots.md`) no se propone de nuevo: decir la verdad si le preguntan si es IA, no dar precios, transcribir audios, el tono empático en casos graves y los recordatorios de seguimiento.
- **Impacto:** **Alto** recupera charlas que hoy se pierden o evita un daño a la marca. **Medio** mejora cómo se siente la charla y sube la respuesta. **Bajo** es prolijidad.

## Patrón que aparece en todos los rubros

Antes de ver cada rubro, hay un patrón común. Cuando la persona dice **«ahora no»**, el bot contesta solo «quedo a disposición» y no propone otro momento. Pasó en 16 de 17 charlas en Autos, 13 de 13 en Coberturas y 22 de 22 en Marketing. `cerebro/03-crm-y-bots.md` dice que en ese caso el bot «propone otro momento», así que lo escrito y lo que pasa no coinciden. Igual, cada rubro tiene **su propia** propuesta con su texto, para que se aprueben por separado.

---

## 1. Jurídico civil · VITA (210 charlas, 30 días)

| Clave | Problema observado | Ejemplo parafraseado | Propuesta concreta (texto de ejemplo) | Impacto |
|---|---|---|---|---|
| `juridico-origen-no-es-baja` | Una pregunta sobre de dónde salió el contacto se toma como pedido de baja. La misma frase de cierre («no tengo el detalle… ya registré tu pedido y no te vamos a volver a escribir») salió en **24 charlas**, siempre igual. En **al menos 5** la persona no había pedido la baja: había dado las gracias, mandado un audio, dicho que no entendía o preguntado cómo sabíamos de su accidente. Una de ellas tenía el caso pendiente. | Una persona cuya ART le había rechazado el reclamo pregunta cómo sabemos lo del accidente, y el bot le contesta que no la va a volver a escribir. Otra dice que el caso sigue pendiente, pregunta de dónde la conocemos y queda dada de baja. | Separar «¿de dónde sacaron mi número?» de «no me escriban». A la pregunta, contestar y seguir: «Te escribimos porque tu contacto nos llegó por una consulta sobre accidentes de trabajo. Si no fuiste vos o no te interesa, decímelo y no te escribimos más. Si sí, ¿tu caso sigue abierto?». La baja va solo si la persona la pide de forma clara. Variar la redacción para que no se lea como copiado. | Alto |
| `juridico-no-deje-consulta` | **Unas 15** de esas 24 bajas vienen de «yo no dejé ninguna consulta». La plantilla dice «nos dejaste una consulta» y la persona no lo recuerda, así que el primer mensaje genera desconfianza. | Alguien responde que nunca consultó nada y el bot se despide. | Cuando la persona dice que no consultó, el bot reconoce el error de redacción y abre: «Tenés razón, perdón: quizás no fuiste vos quien dejó el dato. Ayudamos a gente que tuvo un accidente o un problema en el trabajo a cobrar lo que le corresponde. ¿Te pasó algo así? Si no, te dejo tranquilo». Aparte, como sugerencia para la próxima plantilla (no se toca la actual): cambiar «nos dejaste una consulta» por «nos llegó tu contacto». | Alto |
| `juridico-segunda-opinion-concreta` | Ante «ya tengo abogado» (**unas 31 charlas**), el bot ofreció «segunda opinión» **44 veces**: 2 aceptaron (y 1 de esas fue un «dale, gracias» de cortesía que el bot tomó como sí), 18 no respondieron, y en 3 charlas se ofreció 2 o más veces. | Una persona dice que su abogado ya lleva el caso. El bot insiste con la segunda opinión, ella vuelve a decir que tiene abogados y recibe la oferta otra vez. | Una sola oferta, concreta y sin presión, y después cerrar con calidez: «Buenísimo que ya tengas quien te acompañe. Si en algún momento te ofrecen un acuerdo y querés saber si está bien, mandanos el número y lo miramos sin cargo. Te deseo que salga todo bien». No repetir la oferta en la misma charla. «Dale, gracias» no cuenta como aceptación: el bot pregunta «¿querés que lo revisemos?». | Alto |
| `juridico-menu-dias-respeta-momento` | El menú «¿qué día te queda mejor? 1. Lunes 2. Martes…» salió **7 veces**. En **4** la persona ya había dicho cuándo («mañana», «hoy a la tarde», un horario). En 1 se ignoró su pregunta sobre cómo cobran, y en 1 un caso urgente que pedía ese mismo sábado recibió el menú de días hábiles. | Alguien escribe «llamame mañana a la tarde» y le llega el menú de días numerados. | Si la persona ya dio un momento, se toma tal cual: «Perfecto, mañana a la tarde te llama un profesional. ¿A qué hora te queda mejor, entre las 15 y las 19?». Si hizo una pregunta (por ejemplo, cómo cobran), se contesta primero con lo permitido: «Trabajamos a resultado: no pagás nada por adelantado. El detalle te lo explica el profesional». Si el caso es urgente, se pasa a una persona en vez de mostrar el menú. | Alto |
| `juridico-ya-lo-resolvi-uniforme` | Ante «Ya lo resolví» (**28 respuestas**) el trato es despareja: 16 recibieron una repregunta para saber si alguien independiente revisó el arreglo (7 contestaron), 6 un cierre seco y 3 ninguna respuesta. | Una persona contesta que ya está resuelto y no recibe nada más. | Siempre lo mismo: felicitar, hacer una sola pregunta de valor y cerrar. «¡Qué bueno que se resolvió! Una sola cosa: si el arreglo fue con la ART, a veces queda plata sin cobrar. ¿Querés que lo revisemos sin cargo? Si no, te dejo tranquilo y te deseo lo mejor». Ninguna charla queda sin respuesta. | Medio |
| `juridico-presencial-o-escrito` | El bot ofreció «una llamada rápida de 5 minutos» **60 veces**. Cuando la persona prefiere ir en persona o dice que no quiere llamada (vistos 2 casos claros), el bot sigue empujando el teléfono. | Alguien dice que prefiere ir a la oficina y el bot vuelve a proponer la llamada. | Ofrecer tres caminos y respetar el que elija: «¿Cómo te queda más cómodo: que te llame un profesional, seguir por acá por escrito o venir a la oficina?». Si dice «no me llamen», no se vuelve a ofrecer la llamada en esa charla. | Medio |
| `juridico-no-repreguntar` | El bot vuelve a preguntar algo que la persona ya contestó (por ejemplo, si le dieron el alta), visto en **4 charlas**. | La persona ya dijo que sigue en tratamiento y dos mensajes después le preguntan lo mismo. | Antes de preguntar, el bot revisa lo ya dicho y lo usa: «Me contaste que seguís en tratamiento; eso es importante para el reclamo. ¿La ART te está pagando los días?». | Medio |
| `juridico-sin-duplicados` | El mismo mensaje del bot salió dos veces en **4 charlas**, y hubo dos mensajes seguidos en menos de 3 minutos en **11**. También se vieron cierres duplicados. Suena a máquina. | La persona recibe dos veces el mismo saludo de cierre. | Un solo mensaje por turno. Si la persona manda varios mensajes seguidos, el bot espera unos segundos y contesta todo junto. Que nunca salga dos veces el mismo texto en una charla. | Bajo |

**Fuera de las tablas (para tener en cuenta en Jurídico):**

- **Número equivocado que trae el contacto correcto:** visto 2 veces. El bot solo agradeció. Podría pedir permiso para escribirle a esa persona.
- **Archivos e imágenes:** a una foto o un documento el bot contestó «no puedo escuchar audios ni abrir archivos» (2 veces), y una vez lo dijo frente a un audio, que sí se transcribe.
- **Silencios con la IA encendida:** 9 charlas abiertas tienen el último mensaje del prospecto sin respuesta.

Estos tres se pueden sumar como propuestas si el dueño quiere.

---

## 2. Compara Tu Obra Social (86 charlas, 30 días)

| Clave | Problema observado | Ejemplo parafraseado | Propuesta concreta (texto de ejemplo) | Impacto |
|---|---|---|---|---|
| `coberturas-ahora-no-propone-momento` | Ante «Ahora no», **13 de 13** recibieron solo «quedo a disposición», sin ninguna pregunta. | La persona toca «Ahora no» y la charla termina ahí. | Preguntar cuándo y anotarlo: «Dale, sin apuro. ¿Te escribo en unas semanas o preferís que lo retomemos el mes que viene? Así no te molesto antes». El seguimiento sale en la fecha que la persona eligió. | Alto |
| `coberturas-no-repetir-plantilla-tras-no` | **30 de 86** charlas recibieron 2 o más plantillas. **7 de 45** personas que ya habían dicho que no («lo tengo resuelto», «no necesito cambiar», «ahora no») recibieron otra después. Ninguna se mandó tras un pedido de baja, y eso está bien. | Alguien dice que ya tiene resuelta la cobertura y a los días le llega otra plantilla de campaña. | Propuesta de regla, a decidir: el que dijo «no» o «lo tengo resuelto» no recibe otra plantilla de campaña por un tiempo (por ejemplo, 60 días), y el que dijo «ahora no» la recibe solo en la fecha que eligió. El bot lo dice: «Anotado, no te vuelvo a escribir por esto». | Alto |
| `coberturas-nombre-de-pila` | El seguimiento automático «Hola [nombre y apellido completo], retomo lo de tu cobertura…» salió **6 veces**: 4 con nombre y apellido completos y 2 con nombres raros (emojis, un punto solo). Una de esas personas pidió la baja. | La persona recibe un saludo con su nombre completo de registro, como un aviso de cobranza. | Usar solo el nombre de pila. Si el nombre guardado no parece un nombre (emojis, signos, una sola letra), saludar sin nombre: «¡Hola! Te escribo por lo de tu cobertura médica…». | Medio |
| `coberturas-ya-tengo-uniforme` | Ante «ya tengo cobertura / la tengo por el trabajo» (**unas 15**), el bot a veces usa bien el argumento de pagar menos o derivar aportes, pero otras cierra seco, y **2 o 3** quedaron sin respuesta. | Alguien dice que tiene obra social por el trabajo y no recibe respuesta. | Siempre el mismo camino, corto: «¡Bien! Justamente por tener aportes del trabajo podés elegir a dónde van y a veces mejorar la cobertura sin pagar más. ¿Querés que te compare dos o tres opciones? Si no, te dejo tranquilo». Ninguna charla queda sin respuesta. | Medio |
| `coberturas-imagenes-y-archivos` | A una imagen o un PDF el bot contestó «no puedo escuchar audios ni abrir archivos» (**2 veces**), y una vez era una captura que justamente explicaba de dónde vino el contacto. Además, una sigla de obra social se leyó como el nombre de una persona. | Alguien manda una foto de su credencial y el bot le dice que no puede abrir archivos. | Mientras el bot no pueda leer imágenes: «Me llegó tu archivo, pero desde acá no lo puedo ver bien. ¿Me escribís en una línea qué obra social o prepaga tenés hoy?». Y si la persona nombra una sigla, el bot pregunta: «¿Esa es tu obra social actual?». | Medio |
| `coberturas-menu-dias-respeta-momento` | El menú de días salió **4 veces**, y en **2** la persona ya había dicho cuándo. | Alguien dice «a la tarde» y le llega el menú de lunes a viernes. | Tomar el momento que dio la persona: «Perfecto, hoy a la tarde te llama una asesora. ¿Te viene bien entre las 16 y las 18?». | Medio |
| `coberturas-llamada-o-escrito` | Se ofreció llamada **14 veces** (11 con respuesta). Cuando la persona prefiere escribir, el bot pasa bien a WhatsApp, pero lo hace solo después de un «no». | Una persona contesta «mejor por mensaje». | Ofrecer las dos cosas desde el principio: «¿Preferís que te llame una asesora o lo vemos por acá por escrito, a tu ritmo?». | Bajo |

**Fuera de las tablas (para tener en cuenta en Coberturas):**

- **Silencios:** 10 charlas abiertas tienen el último mensaje del prospecto sin respuesta, entre ellas una consulta sobre sanatorios puntuales en dos ciudades.
- **Origen del número:** 1 charla con «¿de dónde sacaste mi número?» terminó en la frase de baja, el mismo problema que en Jurídico.

---

## 3. Automotores Kocos · 0 km (67 charlas, 21/10 al 26/10)

| Clave | Problema observado | Ejemplo parafraseado | Propuesta concreta (texto de ejemplo) | Impacto |
|---|---|---|---|---|
| `autos-quiero-ver-da-info` | Ante «Sí, quiero ver» o «pasame info», **6 de 6** recibieron otra pregunta («¿qué modelo o tipo de auto tenés en mente?») en vez de información, y **unas 5** dejaron de responder ahí. | La persona toca «Sí, quiero ver» y le preguntan qué auto busca. | Dar primero algo concreto y después una sola pregunta corta: «¡Genial! Hoy tenemos 0 km con anticipo y cuotas fijas, y también tomamos tu usado como parte de pago. Para mandarte lo que te sirve: ¿buscás algo chico para ciudad, un SUV o una pick-up?». Sin precios, como ya está definido. | Alto |
| `autos-ahora-no-propone-momento` | Ante «Ahora no», **16 de 17** recibieron «quedo a disposición para cuando quieras retomarlo», sin ninguna pregunta. La única variante que preguntó fecha funcionó mejor. | La persona toca «Ahora no» y la charla se apaga. | Usar siempre la variante que ya funcionó: «Dale, ningún problema. ¿Para cuándo pensás cambiar el auto? Así te aviso cuando haya algo que te sirva y no antes». | Alto |
| `autos-no-insistir-tras-no-firme` | Ante «No, gracias», el bot insiste con asesor y financiación. En una charla la persona tuvo que repetirlo en mayúsculas. | Alguien dice que no, el bot vuelve a ofrecer, y la persona repite el no, enojada. | Una sola pregunta suave como máximo, y nunca después de un no firme o repetido: «Entendido, no te escribo más por esto. ¡Que andes bien!». | Alto |
| `autos-por-aca-mejor` | Hubo prospectos calientes que dieron detalles (SUV, usado como parte de pago, cuotas, «por acá mejor») y la charla terminó con su mensaje sin respuesta o pasada a una persona sin aviso. | Alguien detalla qué quiere y pide seguir por WhatsApp, y no recibe nada más. | Cuando el prospecto da datos concretos, el bot confirma y dice qué pasa ahora: «Perfecto, anoto: SUV, tu usado como parte de pago y en cuotas. Lo seguimos por acá. Un asesor te escribe hoy con opciones». Si hay que pasar la charla a una persona, se avisa al prospecto y la charla no queda sin respuesta. | Alto |
| `autos-ya-compre-felicita-y-referido` | Ante «Ya compré» (**3 o 4**), el bot ofrece un asesor «para comparar», que no tiene sentido, y 1 quedó sin respuesta. | Alguien cuenta que ya compró el auto y le ofrecen comparar. | Felicitar y cerrar dejando la puerta abierta: «¡Felicitaciones por el auto nuevo! Que lo disfrutes. Si alguien cercano está buscando, acá estamos». | Medio |
| `autos-reacciones-no-son-audio` | «No puedo escuchar audios ni abrir archivos» salió en **8 charlas**: 4 frente a audios (que sí se transcriben), 2 frente a una reacción o sticker y 1 frente a una imagen. | Una persona pone un pulgar arriba y recibe que el bot no puede escuchar audios. | Una reacción o un sticker no se contesta, o se toma como un sí suave: «¡Buenísimo! Entonces te cuento…». La frase de «no puedo» queda solo para archivos que de verdad no se pueden leer, con un pedido concreto: «¿Me escribís en una línea qué querías mostrarme?». | Medio |
| `autos-plan-ahorro-desconfianza` | Frente a la desconfianza en los planes de ahorro («te dicen que entregan en la cuota 4 y es mentira»), el bot da una respuesta genérica. | Alguien cuenta una mala experiencia con un plan y recibe un texto general. | Validar lo que siente y aclarar la diferencia sin prometer de más: «Te entiendo, hay mucha gente que tuvo esa experiencia. Por eso te cuento claro: la adjudicación por sorteo o licitación no tiene fecha asegurada. Si necesitás el auto ya, conviene la compra financiada. ¿Te cuento las dos opciones?». | Medio |

---

## 4. Kocos Marketing (271 charlas, 21/10 al 06/11)

| Clave | Problema observado | Ejemplo parafraseado | Propuesta concreta (texto de ejemplo) | Impacto |
|---|---|---|---|---|
| `marketing-valor-sin-pedir-permiso` | El bot pide permiso en vez de dar valor. «¿Tenés cinco minutos…?» salió **54 veces** con solo **12 respuestas**. Ofreció llamada o cinco minutos **106 veces** y tuvo 18 respuestas. **168** charlas abiertas terminan en un mensaje del bot, **104** de ellas con una pregunta. | El dueño de un local recibe «¿tendrán cinco minutos para que les cuente?» y no contesta. | Dar el valor en el primer mensaje, adaptado al rubro del negocio, y cerrar con una pregunta de sí o no: «Vi que trabajan con [rubro]. A negocios así los ayudamos a que les escriban más clientes por WhatsApp desde Instagram y Google, sin que tengan que estar encima. ¿Hoy les llegan consultas por redes o casi todo es por recomendación?». Sin pedir llamada hasta que haya interés. | Alto |
| `marketing-contame-entrega-propuesta` | Ante «Sí, cuéntenme» o «contame», **15 de 15** recibieron otra pregunta en vez de la propuesta. | La persona dice «dale, contame» y le preguntan qué hace su negocio. | Cuando piden que les cuenten, se cuenta en 3 líneas y después se pregunta: «Te cuento corto: 1) armamos y movemos sus redes con contenido propio, 2) hacemos que esas visitas terminen en consultas por WhatsApp, 3) les mostramos cada mes cuántos clientes llegaron. ¿Qué les sirve más hoy: más consultas o mejores redes?». | Alto |
| `marketing-no-dejar-sin-respuesta` | Hay prospectos con interés que quedaron sin respuesta con la IA encendida: pedidos de seguir por acá, comentarios sobre sus redes o sobre un sistema nuevo. | Alguien escribe «dale, pasame por acá por favor» y no recibe nada. | Regla de calidez: ninguna charla con interés queda con el último mensaje del prospecto sin respuesta. Si el bot no sabe qué decir, al menos confirma y deriva: «¡Genial! Te lo paso por acá. Un especialista del equipo te escribe hoy con una propuesta para tu negocio». | Alto |
| `marketing-intermediario-mensaje-reenviable` | Los intermediarios (empleados, recepción) no reciben nada útil. Ante «le paso a la jefa», no hay un mensaje para reenviar. Ante «lo derivo al área», no hay seguimiento. Cuando compartieron el contacto de marketing, el bot se despidió. | Un empleado dice que le va a pasar el mensaje a la dueña, y el bot solo agradece. | Darle al intermediario un texto corto para reenviar: «¡Gracias! Si querés, reenviale esto: "Hola, soy de Kocos Marketing. Ayudamos a negocios como el tuyo a conseguir más consultas por WhatsApp desde redes. ¿Te interesa que te cuente en 3 líneas?"». Si comparten un contacto, preguntar: «¿Puedo escribirle de tu parte?». | Alto |
| `marketing-contestadores-silencio` | Muchas respuestas son contestadores automáticos de negocios, y el bot charla con ellos: escribe «menú», elige opciones numeradas, responde dos contestadores seguidos (**18 veces**) y repite mensajes idénticos (**4**). | Un negocio contesta con un menú automático y el bot elige «la opción 5». | Detectar los contestadores automáticos (menús numerados, «gracias por comunicarte», horarios de atención) y no contestarlos. La charla queda en espera hasta que escriba una persona, y como mucho se manda un solo mensaje: «Cuando puedan, me gustaría hablar con quien lleva las redes. ¡Gracias!». | Medio |
| `marketing-ahora-no-propone-momento` | Ante «Ahora no», **22 de 22** recibieron «quedo a disposición» sin ningún momento propuesto. Una respuesta prometió «te escribo en unos días» y no quedó registrado. | La persona toca «Ahora no» y no hay más contacto. | Preguntar el momento y cumplirlo: «Dale. ¿Te escribo después de las fiestas o el mes que viene? Así te agarro con más tiempo». La fecha elegida queda anotada para el seguimiento. | Medio |
| `marketing-no-prometer-lo-que-no-hace` | El bot promete acciones que nadie hace: cuando le pasaron el teléfono del área de ventas, dijo «nos comunicamos con Ventas», y nadie llamó. | El negocio da otro número y el bot promete llamar. | Prometer solo lo que existe: «Gracias por el dato. ¿Te parece si le escribo por WhatsApp de tu parte?», y la charla pasa a la bandeja humana con ese contacto. Nada de «nos comunicamos» sin que alguien lo tenga asignado. | Medio |
| `marketing-reacciones-no-son-audio` | Un 👍 recibió «no puedo escuchar audios ni abrir archivos» (**4** frente a reacciones o stickers, de 9 veces en total). | La persona pone un pulgar arriba y el bot dice que no puede escuchar audios. | Tomar la reacción como un sí suave y seguir: «¡Buenísimo! Te cuento en tres líneas…». | Bajo |

---

## Las 3 de mayor impacto (para mirar primero)

1. **`marketing-valor-sin-pedir-permiso`**: 54 pedidos de «¿tenés cinco minutos?» con 12 respuestas, y 15 de 15 «contame» contestados con otra pregunta (esto va de la mano con `marketing-contame-entrega-propuesta`). Marketing es el rubro que mejor responde, así que es el arreglo que más charlas puede recuperar.
2. **`juridico-origen-no-es-baja`** (junto con `juridico-no-deje-consulta`): 24 bajas con la misma frase, al menos 5 de ellas a personas que no la habían pedido, una con el caso pendiente. VITA es la prioridad 1.
3. **«Ahora no» sin proponer momento**, una clave por rubro (`autos-ahora-no-propone-momento`, `coberturas-ahora-no-propone-momento`, `marketing-ahora-no-propone-momento`): 16/17, 13/13 y 22/22. Contradice lo que dice `cerebro/03-crm-y-bots.md`.

## Límites y próximos pasos

- Autos y Marketing usan ventanas de octubre y noviembre porque no hubo charlas en los últimos 30 días. Si se reactivan, conviene repetir la lectura.
- Penal no tiene charlas con prospectos: no hay propuestas.
- Las propuestas que tocan envíos de plantillas o seguimientos (`coberturas-no-repetir-plantilla-tras-no`, la fecha de «ahora no») cambian reglas de envío además del texto del bot: se deciden aparte.
- Para cargarlas: una fila por clave en la columna de decisiones del dueño (tilde o cruz). Lo aprobado se aplica después, por pedido y con su prueba, nunca solo.
