# Etapa 4 · Chats: qué se probó y qué no (26/12)

| Estado | |
|---|---|
| Especificado | Sí: `../planos/04-bandeja.md` |
| Implementado | Sí, en `claude/bandeja-nueva-2512`, con lo publicado el 26/12 ya unido |
| Probado | Sí, en el laboratorio y con Meta simulado |
| Publicado | Sí, 26/12 07:21 (`bcf0fa74`). Comprobado sin sesión: ingreso, latido, campañas y ningún envío de más. **Las pantallas reales y sus tiempos no se vieron desde acá** |
| Habilitado | Sí: al publicarse es la pantalla de Chats de los cuatro negocios |
| Después de publicar | El arreglo de abajo está en la rama, probado y **sin publicar**: necesita el OK del dueño |

## Arreglo posterior, sin publicar: el presupuesto con una pregunta

| Antes | Ahora |
|---|---|
| Si alguien preguntaba algo con su presupuesto listo, salía el documento y la pregunta quedaba sin respuesta | Sale el documento y se contesta la pregunta, una vez cada cosa |
| Dos mensajes seguidos mientras salía el documento podían recibir dos respuestas | Contesta uno solo, que lee los dos |
| Si el modelo fallaba después del documento, el rescate no veía la pregunta | La rescata, sin repetir el documento |
| «Esperan respuesta», el formulario web y los retenidos tomaban ese documento por una respuesta del equipo | Solo cuenta lo que escribe el equipo |
| Con las respuestas en pausa o fuera de horario salía el documento y la pregunta no figuraba en ninguna lista | A los 10 minutos queda en Prioritarios: «Nadie le contestó: solo salió el presupuesto» |

Pruebas: `tests/integracion/presupuesto-y-pregunta.int.test.ts` (20 casos). Integración 505 de 505, unitarias 5.271 bien y 0 mal. Meta y el modelo, simulados.

## Pruebas de la etapa publicada

| Control | Resultado |
|---|---|
| Unitarias | 5.263 bien, 0 mal |
| Integración contra la base de pruebas | 485 de 485 |
| Tipos y estilo | Sin errores ni avisos |
| Armado de producción | Sin errores (`15a5e008`) |
| Los 25 casos, sobre el panel compilado | 25 de 25 en oscuro (1440×900, 1366×768, 390×844; algunos también en 360×640). En claro, en un armado anterior del mismo día: 6, 8, 20 y 25; el 23 mira los dos temas |

Capturas con datos inventados: `capturas/computadora.webp` y `capturas/celular.webp`.

Para repetir los 25 casos: `tests/laboratorio/LEEME.md`.

## Qué encontraron los casos y las revisiones, ya corregido

- «N captados sin derivar» del inicio abría todos los captados.
- En un celular de 360×640 con el teclado abierto se tapaban el campo y «Enviar».
- Un chat tomado en Instagram dejaba al asistente a cargo en WhatsApp al salir un presupuesto.
- Un presupuesto podía salir dos veces si el servidor se cortaba después de un aviso en duda.
- Un presupuesto salía con la ventana de WhatsApp cerrada si la persona escribía por Instagram.
- Un captado que pidió que no le escriban seguía con el botón «Derivar».
- Quien pidió una persona y cambiaba de canal podía recibir una respuesta del asistente.
- Con más de 5.000 personas activas en redes, Captados y Prioritarios daban error.

## Qué no se probó

- Meta, Instagram y las líneas por QR de verdad. La respuesta real del bot.
- Un celular de verdad y el teclado del iPhone. Un lector de pantalla.
- Mandar una foto o un archivo desde el chat contra el almacenamiento real.
- La 0734 en uso con mensajes reales. La versión de la API de datos de producción.

## Límites conocidos

- La esfera de Jarvis puede tapar un «Derivar» en el celular: se destapa deslizando.
- Si se apaga el asistente de WhatsApp porque Instagram está tomado, al devolver Instagram no vuelve solo: se enciende a mano.
- Si la persona escribe justo mientras se le devuelve el chat al asistente, puede tardar hasta 2 minutos en contestarle.
- Ese caso, y el del chat que atendés vos, están en Prioritarios pero no suman a «Esperan respuesta»: esa cifra sale de una marca que pone la base (`ultima_palabra`) y corregirla pide una migración.
- Si el chat está en pausa simple y la persona escribe otra vez mientras sale el presupuesto, el asistente no se enciende solo: queda en Prioritarios.

## Le toca a otros

| Dónde | Qué |
|---|---|
| Recepción (`inbound.ts`), después de leer la oportunidad | Sumar `if (opp.asistenteApagado) conversation.ai_enabled = false;`. Solo importa si la base falla al guardar la pausa |
| Seguimiento automático | Mira solo el chat de la oportunidad: quien escribió por dos canales puede recibirlo por el viejo hasta que vuelva a escribir |
| Plano 03 | Sacar las pestañas «Activos» e «Incidencias» |
| Plano 05 | La derivación dentro del chat |
