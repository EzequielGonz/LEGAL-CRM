# Etapa 4 · Chats: qué se probó y qué no (26/12)

| Estado | |
|---|---|
| Especificado | Sí: `../planos/04-bandeja.md` |
| Implementado | Sí, en `claude/bandeja-nueva-2512`, con lo publicado el 26/12 ya unido |
| Probado | Sí, en el laboratorio y con Meta simulado |
| Publicado | **No** |
| Habilitado | **No** |

## Pruebas

| Control | Resultado |
|---|---|
| Unitarias | 5.251 bien, 0 mal |
| Integración contra la base de pruebas | 485 de 485 |
| Tipos y estilo | Sin errores ni avisos |
| Armado de producción | Sin errores (`5547588e`) |
| Los 25 casos, sobre el panel compilado | 25 de 25 en oscuro (1440×900, 1366×768, 390×844; algunos también en 360×640). En claro: 6, 8, 20 y 25; el 23 mira los dos temas |

Los últimos tres ajustes (`presupuestos.ts`, `opportunities.ts` y `freno.ts`) son posteriores a ese armado: los cubren las unitarias y la integración.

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
- La 0734 en la base real y la versión de la API de datos de producción.

## Límites conocidos

- La esfera de Jarvis puede tapar un «Derivar» en el celular: se destapa deslizando.
- Si se apaga el asistente de WhatsApp porque Instagram está tomado, al devolver Instagram no vuelve solo: se enciende a mano.
- Si la persona escribe justo mientras se le devuelve el chat al asistente, puede tardar hasta 2 minutos en contestarle.

## Le toca a otros

| Dónde | Qué |
|---|---|
| Turno del bot (`agent.ts`) | Si al escribir la persona sale su presupuesto, el bot toma el documento como respuesta y no contesta lo que dijo. Ya pasaba antes de esta etapa |
| Recepción (`inbound.ts`), después de leer la oportunidad | Sumar `if (opp.asistenteApagado) conversation.ai_enabled = false;`. Solo importa si la base falla al guardar la pausa |
| Seguimiento automático | Mira solo el chat de la oportunidad: quien escribió por dos canales puede recibirlo por el viejo hasta que vuelva a escribir |
| Plano 03 | Sacar las pestañas «Activos» e «Incidencias» |
| Plano 05 | La derivación dentro del chat |
