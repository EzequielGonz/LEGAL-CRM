# Auditoría de rendimiento (Next.js y Vercel) · lectura de código · 28/11

Rama `integracion/rediseno-2211`. Solo lectura. No repite los 54 + 20 hallazgos de los informes del 27/11.
Ordenado por ganancia estimada. Las ganancias son estimaciones hasta medirlas en producción; lo único medido es lo que se indica como «registros de Vercel» (lectura de registros de las últimas 24 h) y los tamaños del build local.

## Causa principal de los 12 a 16 s de Hoy y Salud

No es la página: es un pedido que el navegador dispara solo, 1,2 s después de montar, en **todas** las pantallas de un perfil.

### 1. Jarvis llama a Gemini al cargar cada pantalla y espera 9 s a que falle · ALTO
- `src/components/jarvis/jarvis.tsx:104-131` (pedido en la 121) → `src/app/api/jarvis/parte/route.ts:26` → `src/lib/jarvis/servidor.ts:170-195`.
- Qué pasa: `Jarvis` está montado en `MarcoPerfil` (todas las pantallas del perfil). Al montar pide `/api/jarvis/parte`, que lee 8 cifras y después llama a Gemini con un tope de 9 s (`servidor.ts:180-183`). El pedido queda abierto todo ese tiempo, así que la pantalla «no termina de cargar».
- Medido (registros de Vercel, producción, últimas 24 h): 154 errores en `/api/jarvis/parte`, todos «No se pudo redactar el parte… tiempo agotado». Entre el inicio del pedido y el error pasan ~9,7 s. 1,2 s de espera + ~1 s de cifras + 9 s de Gemini + la carga de la página = los 12 a 16 s observados.
- Por qué se repite siempre:
  - La memoria del servidor (`_cacheParte`, `servidor.ts:173-175`) solo guarda los aciertos y la clave incluye la hora, las charlas en curso y los contactos nuevos desde la última visita: con una campaña enviando (Autos y Coberturas) la clave cambia en cada carga. Un fallo nunca se guarda: el siguiente pedido vuelve a esperar 9 s.
  - En el navegador se guarda 10 min en `sessionStorage` (por pestaña y por perfil, `almacen.ts:108-124`): cada pestaña nueva y cada perfil nuevo vuelve a pedir.
- Caso: abrir Hoy de Autos 0 km en una pestaña nueva → a los 1,2 s sale el pedido → 9,7 s colgado → responde el texto por reglas (el mismo que se podía mostrar al instante).
- Arreglo: devolver enseguida el texto por reglas y no llamar a Gemini en la carga. Si se quiere la redacción con IA: una vez por perfil y por franja (mañana/tarde), guardada en la base o con `unstable_cache` con clave `perfil|día|franja`; guardar también los fallos 10 min; `thinkingConfig` mínimo y `maxOutputTokens` chico; `abortSignal` real.
- Ganancia estimada: 9 a 10 s menos de «cargando» en toda pantalla de perfil, y ~150 llamadas a Gemini menos por día. Para comparar después: duración de `GET /api/jarvis/parte` y cantidad de «tiempo agotado» por día.

### 2. Los cortes por tiempo no cancelan la llamada a Gemini: el gasto no se registra · ALTO (plata, tope de USD 30)
- `src/lib/jarvis/servidor.ts:180-187`, `src/lib/oficina/servidor.ts:104-111` y `:262-270`, `src/lib/ai-agent/reintento.ts:40-49`.
- Qué pasa: se usa `Promise.race` contra un temporizador, sin `abortSignal`. La llamada a Gemini sigue viva y, si termina, Google la cobra, pero el gasto solo se anota cuando la respuesta llega a tiempo (`registrarGastoJarvis` está después del `race`). En el bot (`reintento.ts`) además se lanza una segunda llamada: se pagan dos y se anota una.
- Caso: los 154 cortes diarios del punto 1 → hasta 154 llamadas por día que el tope de USD 30 no ve. No pude comprobar cuántas llega a cobrar Google (depende de si la respuesta termina después del corte): hay que cruzarlo con la facturación.
- Arreglo: pasar `config.abortSignal` (ya se hace en `audios/transcribir.ts:46`) y, al cortar, anotar un turno con el costo estimado de la entrada.

## Servidor: Hoy

### 3. «Atención humana» pierde a quienes más esperaron y trae hasta 1000 mensajes con texto en cada carga · ALTO
- `src/lib/hoy/colas.ts:80` y `:94`.
- Qué pasa: para saber cuál fue el último mensaje de hasta 150 chats, se piden los mensajes de 21 días de todos juntos, del más nuevo al más viejo, con `limit(1500)`. Supabase corta en 1000 filas. Si esos chats suman más de 1000 mensajes, los chats cuyo último mensaje es más viejo se quedan sin ninguno y `chatsQueEsperan` los descarta (`colas.ts:48-49`). Además `limit(150)` ordenado por el más reciente deja afuera a los más viejos cuando hay más de 150.
- Caso: Coberturas con campaña, 150 chats con «te escribieron» y 8 mensajes de promedio (1200) → quien escribió hace 5 días y nadie contestó no aparece en Hoy ni en Chats › «Esperan» (`src/app/api/inbox/route.ts:93`, usa la misma función). Sin aviso. No pude comprobar el volumen real: depende de los datos.
- Arreglo: usar la función de la base que ya existe, `conversation_last_messages(p_ids)` (la usa `api/inbox/route.ts:107`): una fila por chat, sin tope ni textos de más. Para el corte de 150, ordenar por el más viejo o avisar «hay más».
- Ganancia: correcto + una consulta de ~1000 filas menos por carga de Hoy.

### 4. Hoy arma todo en cadena detrás de un solo esqueleto · MEDIO
- `src/app/hoy/page.tsx:69` y `:86`; `src/components/inicio/tablero-hoy.tsx:123`, `:149`, `:167`, `:183`, `:184`; `src/lib/hoy/colas.ts:76/85/93/103`; `src/lib/hoy/periodos.ts:113/117`.
- Qué pasa: `CuerpoHoy` hace 2 tandas y recién después se monta `TableroHoy`, que hace 5 esperas seguidas más (tanda de 9 → estado de la línea en Meta → cifras de campaña → pausa general → agentes). Dentro de la tanda, `colasDeHoy` son 4 esperas seguidas y `cifrasDePeriodo` 2. Total: 9 a 11 esperas en serie y nada se ve hasta la última (un solo `Suspense`, `page.tsx:46`).
- La base y las funciones están en la misma región (São Paulo), así que cada espera cuesta poco; lo que pesa es que la cadena incluye una consulta a Meta con tope de 7 s (`tablero-hoy.tsx:149`, `estado-linea.ts:128`) cuya falla no se guarda (`estado-linea.ts:113`): con Meta lento, cada carga de Hoy espera 7 s enteros.
- Caso: Meta tarda o no responde → Hoy muestra el esqueleto 7 s más en cada entrada, aunque las colas ya estén leídas.
- Arreglo: arrancar juntas la pausa, los agentes, las líneas y las cifras de campaña (no dependen entre sí); leer el estado de la línea de lo que ya guarda el latido (`leerEstadoCalidad`) en vez de preguntar a Meta en la carga; un `Suspense` para las colas y otro para los chips.
- Ganancia estimada: 0,3 a 1 s normal; hasta 7 s cuando Meta está lento. Sin medir.

### 5. Cuentas de la semana que recorren mensajes en cada carga, sin memoria · MEDIO (sin confirmar el peso)
- `src/lib/hoy/periodos.ts:122` («respondieron»: conteo exacto de conversaciones unidas a mensajes) y `:126-128` (`embudo_etapa` tres veces; la rama «oportunidad» filtra `opportunity_events` por fecha y esa tabla solo tiene índice por `(opportunity_id, at)`, `0103…sql:208`).
- Caso: perfil con campaña y miles de mensajes en la semana → cada entrada a Hoy recalcula los tres anillos desde cero.
- Arreglo: `unstable_cache` de 60 s por perfil para `cifrasDePeriodo` (son las mismas cifras de Resultados) e índice por `at` en `opportunity_events`. Hay que mirar el plan en la base antes de afirmar la ganancia.
- `periodos.ts:113-120`: manda en la dirección todas las campañas del área, también las archivadas; con unos cientos la dirección se pasa de largo, la consulta falla y «contactados» queda vacío sin aviso. Sin confirmar (depende de cuántas campañas haya).

## Servidor: Salud

### 6. Salud pregunta a Meta por las líneas de los cuatro rubros, en serie, y sin memoria · MEDIO
- `src/lib/salud/index.ts:69`, `:129-138`, `:145`; `src/app/salud/page.tsx:27`.
- Qué pasa: primera tanda (10 consultas) → después líneas + Meta para todas las líneas activas de todos los perfiles (tope 7 s) → después el gasto de Gemini. Tres esperas seguidas y todo el contenido espera a la más lenta. Hoy usa la versión con memoria de un minuto (`saludResumida`); Salud no.
- Caso: una línea de otro rubro con Meta lento → Salud de Autos tarda 7 s más.
- Arreglo: pedir líneas+Meta y presupuesto junto con la primera tanda; consultar a Meta solo las líneas del perfil que se mira, o usar lo guardado por el latido con un botón «comprobar ahora».
- Ganancia estimada: 0,5 a 7 s según Meta. Sin medir.

## Sondeos del navegador

### 7. Chats con el filtro «Esperan»: unas 9 consultas cada 15 s por pestaña, sin freno si se enciman · MEDIO
- `src/components/inbox/conversation-list.tsx:100-106`; `src/app/api/inbox/route.ts:91-103`.
- Qué pasa: cada 15 s se vuelve a correr `colasDeHoy` entera (punto 3: hasta 1000 mensajes), más los captados, más la lista. El `setInterval` no mira si el pedido anterior terminó.
- Caso: dos pestañas en «Esperan» con campaña en curso → ~70 consultas por minuto, y si una vuelta tarda más de 15 s se apilan.
- Arreglo: no lanzar otra vuelta si hay una en curso; arreglar el punto 3; memoria de 15 s en el servidor para esa lista.
- Los demás sondeos (Perfiles, En vivo, hilo del chat, Oficina) ya paran con la pestaña oculta. El de Perfiles ya está informado.

## Vercel

### 8. Rutas que llaman a Gemini o a Meta sin `maxDuration` · MEDIO (sin confirmar el valor por defecto del proyecto)
- `src/app/api/agent/process/route.ts` (turno completo del bot: hasta 2 llamadas de 20 s + herramientas + envío), `src/app/api/oficina/route.ts:43` (triaje con Gemini, 12 s), `src/app/api/conversations/[id]/messages/route.ts` (POST: envío por Meta o Wasender), `src/app/api/recontacto/route.ts`, `src/app/api/oficina/arrancar/route.ts`.
- Caso: si el proyecto tiene el tope por defecto corto (10 o 15 s), «reintentar turno» se corta a mitad: el mensaje puede haber salido y el turno no quedar registrado. Con Fluid Compute el tope por defecto es 300 s y no pasa. No lo pude ver desde el código.
- Arreglo: `export const maxDuration = 60` en esas rutas.

### 9. `region=cle1` en los registros · SIN CONFIRMAR
- `vercel.json` fija `gru1`, pero varios registros de `/api/jarvis/parte` dicen `region=cle1`. Puede ser la región del borde que recibió el pedido (los revisores automáticos) y no la de ejecución. Si fuera la de ejecución, cada consulta a la base cruzaría el continente. Conviene mirarlo en el panel de Vercel.

## Tamaño de los paquetes (build local del 27/11)
- Hoy: 129 KB de JS comprimido (424 KB sin comprimir), CSS 58 KB comprimido en 6 archivos. Salud igual. Cerebro 171 KB. La escena 3D (three, ~700 KB) se carga aparte, solo en Cerebro/Oficina. **No hay un problema de paquetes**: no explica los 12 s.
- Menor: 285 KB de CSS sin comprimir en 6 archivos que frenan el primer dibujo, y 4 familias tipográficas precargadas en todas las pantallas (Playfair solo se usa en el ingreso). Ganancia chica.

## Otros, de paso

### 10. El aviso de la Bandeja dentro de un perfil cuenta tareas de todos los rubros · BAJO (mezcla rubros)
- `src/components/menu-mas.tsx:98`: pide `/api/bandeja-claude?resumen=1` sin `perfil`, y la ruta sin perfil devuelve todo (`api/bandeja-claude/route.ts:27-29`). El enlace sí lleva al perfil.
- Caso: en «Más» de Marketing dice «3 abiertas» por tareas de Jurídico; al entrar a la Bandeja de Marketing hay 0.
- Arreglo: agregar `&perfil=${slug}`.

### 11. Wasender: la espera al azar va después de mirar el horario · BAJO
- `src/lib/campaigns.ts:286` (control de horario) y `:380` (duerme hasta 20 s y envía sin volver a mirar).
- Caso: tres o más campañas de la misma línea corren en serie; la tercera arranca ~20:59:50, pasa el control, duerme y envía a las 21:00:10. Raro, pero es un envío fuera de horario.
- Arreglo: volver a comprobar el horario después de la espera.

### 12. La memoria del parte crece sin límite · BAJO
- `src/lib/jarvis/servidor.ts:167`: `Map` con una clave por combinación de cifras; nunca se limpia. Se va con el punto 1.

### 13. Si no se puede leer el gasto, Gemini queda sin tope · BAJO (plata)
- `src/lib/presupuesto/servidor.ts:79-82`: ante un error devuelve «libre». Caso: la función `gasto_gemini_resumen` falla → todas las llamadas pasan sin tope mientras dure. Arreglo: usar el último gasto leído y, sin dato, frenar lo que no es el bot.

### 14. Salud no comprueba la sesión en la página · BAJO
- `src/app/salud/page.tsx:21`: no llama a `requirePageSession` (la convención del proyecto lo pide). Hoy la protege el middleware; es solo la segunda barrera.

## Qué no revisé
- No medí tiempos de las consultas en la base (no toqué la base): los puntos 4, 5 y 6 son estimaciones.
- No recorrí `src/app/redes` ni `docs/redes`.
- No revisé a fondo Resultados, Cerebro, Perfiles ni el hilo del chat: ya están en el informe del 27/11.
- No corrí typecheck, lint ni pruebas: no cambié código.
