# Rendimiento medido en el navegador · producción · 29/11 (01:20 a 02:30 UTC)

Solo lectura. Chromium real contra https://legal-crm-nine.vercel.app, versión `dpl_F787k8RaEkLxaDTRa9QbSnZHDBCy` (rama main). Los tiempos son **de red del servidor** (pedido enviado → primer byte, y fin de la respuesta), no del dibujo: la máquina de prueba estaba cargada. Sin datos de personas.

## Contexto

- Qué se midió: las 104 `page.tsx`, resueltas a 226 cargas (4 rubros, ids sacados de las listas). Tabla completa en `tabla-completa.md` (misma carpeta), ordenada por lo más lento.
- Base de comparación: mediana de primer byte 248 ms, mediana de HTML completo 621 ms, percentil 90 de HTML completo 2,3 s, mediana de JS 181 KB comprimido (≈570 KB real), mediana 43 pedidos por pantalla.
- Entorno: borde de Vercel `cle1`, funciones en `gru1`, base en `sa-east-1` (misma región: bien).

## La duda abierta: por qué Hoy y Salud «tardan 12 a 16 s»

**No es la página. Es un solo pedido: `GET /api/jarvis/parte`.**

| Rubro | HTML de Hoy completo | `/api/jarvis/parte` (espera del servidor) | Sale a los | La pantalla queda quieta a los |
|---|---|---|---|---|
| Autos 0 km | 0,6 s | 9,4 s | 2,0 s | 11,5 s |
| Coberturas | 0,9 s | 9,3 s | 2,0 s | 11,4 s |
| Jurídico | 2,2 s | 10,1 s | 2,0 s | 12,2 s |
| Marketing | 2,7 s | 9,6 s | 2,0 s | 11,7 s |

- 24 muestras en total (pasadas 0 y 1, repetición, pestaña nueva y teléfono): entre 9,2 y 10,2 s, siempre.
- No es de Hoy ni de Salud en particular: lo dispara **la primera pantalla de un perfil que se abra** (en la repetición saltó en Agentes y en Bases). Salud lo mostró en la pasada 0 porque fue la primera pantalla de ese perfil en esa pestaña.
- Vuelve a dispararse: en cada pestaña nueva (comprobado 2 de 2), en cada cambio de perfil (comprobado) y pasados 10 minutos.
- Dónde nace: `src/components/jarvis/jarvis.tsx:117-131` (pedido en la 121, 1,2 s después de montar; montado en `src/components/perfiles/marco-perfil.tsx:78`) → `src/app/api/jarvis/parte/route.ts:26` → `src/lib/jarvis/servidor.ts:180-183` (espera a Gemini con tope de 9 s).
- Por qué siempre son ~9,5 s: Gemini casi nunca llega. Registros de Vercel de los últimos 45 min: 50+ «No se pudo redactar el parte… tiempo agotado». En la base (`agent_turn_logs`, últimos 8 días): solo 19 partes redactados, con latencia media de 8,1 a 8,7 s y máxima de 8,97 s. O sea: cuando sale bien tarda 8,5 s y cuando sale mal tarda 9 s y devuelve el mismo texto por reglas que se podía dar al instante.
- Qué ve la persona: la pantalla se puede usar desde el segundo 1 a 3 (pintado principal de Hoy medido en 1,9 a 2,9 s con la máquina cargada). Lo que llega tarde es el parte de Jarvis, y el navegador figura «cargando» 11 a 12 s.

## Tabla: lo más lento (una muestra por fila; ver nota de repetición)

| # | Rubro | Ruta | Primer byte | HTML completo | Pedido más lento | ¿Se repitió? |
|---|---|---|---|---|---|---|
| 1 | Jurídico | /agentes | 0,2 s | 20,5 s | agentes/roles 4,6 s; dos 503 | No: 0,37 s y 0,39 s después |
| 2 | Marketing | /telefono → /perfiles | 0,3 s | 13,5 s | perfiles/estado 1,7 s | No: 0,7 a 0,9 s en otras 20 cargas; 9,0 s una vez más |
| 3 | Autos | /panel/agencia_0km/bases (pasada 0) | 0,65 s | 12,0 s | - | No: 0,44 s y 0,41 s después |
| 4 | Jurídico | /bases | 0,5 s | 10,3 s | - | No: 0,86 s y 1,35 s |
| 5 | los 4 | /hoy (primera pantalla del perfil) | 0,2 s | 0,6 a 2,7 s | **jarvis/parte 9,3 a 10,1 s** | **Sí, 24 de 24** |
| 6 | Jurídico | /inbox/:id | 0,2 s | 4,9 s | inbox 8,5 s | No: 0,4 s |
| 7 | Jurídico | /inbox | 0,2 s | 5,0 s | inbox 7,5 s | No: 0,4 a 0,5 s |
| 8 | Jurídico | /seguimiento | 0,2 s | 6,6 s | - | No: 0,45 s |
| 9 | Jurídico | /prospectos | 0,8 s | 5,9 s | - | No: 0,6 a 0,8 s |
| 10 | Jurídico | /campanas | 0,3 s | 4,9 s | - | No: 0,6 a 1,2 s |
| 11 | Jurídico | /estadisticas | 0,2 s | 4,4 s | - | No: 0,4 a 0,8 s |
| 12 | Marketing | /panel/marketing/prospectos | 0,3 s | 1,6 / 3,9 / 1,4 s | - | Sí: es la más pesada (880 KB de HTML, 4.789 nodos) |
| 13 | Autos | /panel/agencia_0km/campanas | 0,3 s | 3,1 / 2,4 / 0,6 s | - | A medias |
| 14 | Coberturas | /laboratorio | 0,2 s | 0,2 s | perfiles/laboratorio 2,7 s (11 pedidos /api) | Una muestra |
| 15 | los 4 | /perfiles | 0,3 s | 0,7 a 2,5 s | perfiles/estado 0,5 a 1,8 s (4,2 s una vez) | Sí |

El resto (unas 200 cargas) termina el HTML en menos de 2 s. Fila por fila en `tabla-completa.md`.

## Hallazgos por impacto

### [Alto] El parte de Jarvis deja toda primera pantalla «cargando» 9 a 10 s y casi nunca trae la redacción con IA
- Evidencia: lo de arriba (24 de 24 muestras; registros de Vercel; 19 aciertos en 8 días).
- Causa: se llama a Gemini en la carga, con espera de 9 s, sin guardar los fallos.
- Arreglo: devolver enseguida el texto por reglas. Si se quiere IA, generarla una vez por perfil y franja (mañana/tarde) fuera de la carga y guardarla; guardar también los fallos 10 min; cortar la llamada de verdad (`abortSignal`).
- Mejora esperada: 9 a 10 s menos de «cargando» en la primera pantalla de cada perfil y pestaña. Se comprueba con la misma medición: `jarvis/parte` < 1 s.

### [Alto] Hay ratos de 2 a 3 minutos en que todo lo que lee la base tarda 5 a 20 s
- Evidencia: Jurídico, 10 de las 16 pantallas de su panel entre 4 y 20 s, en el mismo rato (y dos 503 en `/api/agentes/informes` y `/api/agentes/biblioteca`); las mismas pantallas 25 minutos después: 0,4 a 1,4 s. Además: Autos › Bases 12,0 s una vez (después 0,4 s), `/perfiles` 13,5 s y 9,0 s, `/api/inbox` 7,8 s una vez en Coberturas.
- En la base (`pg_stat_statements`): las mismas funciones tienen media baja y máximos enormes: `profile_metrics` 252 ms de media y 7,9 s de máximo; `campaign_metrics` 155 ms y 7,4 s; `base_quality` 64 ms y 2,5 s. Eso es la base atorada por ratos, no una pantalla mal hecha.
- Causa: **sin comprobar**. Candidatos: la carga propia de esta auditoría (varios navegadores a la vez), los sondeos de la portada (hallazgo siguiente) y las tareas por minuto. No pude separar cuál.
- Qué medir: duración p95/p99 por ruta en Vercel y uso de CPU y conexiones de Supabase en un día normal, sin auditoría corriendo.

### [Medio] La portada de Perfiles consulta cada 20 s el pedido más caro de la base
- Evidencia: con la pestaña quieta, `GET /api/perfiles/estado?cifras=1` 3 veces por minuto, 0,5 a 1,1 s cada una (4,2 s una vez). Cada llamada corre `profile_metrics` para los 4 perfiles y `campaign_metrics` por campaña. En la base son los dos primeros consumidores desde el 7/9: `profile_metrics` 38.836 llamadas y 9.804 s; `campaign_metrics` 32.467 llamadas y 5.031 s.
- Dónde: `src/components/perfiles/perfil-selector.tsx:16` y `:252` → `src/app/api/perfiles/estado/route.ts:17-21` → `src/lib/perfiles-stats.ts:73` y `src/lib/cartera-servidor.ts:198`.
- Arreglo: guardar el resultado 30 a 60 s en el servidor (una sola cuenta para todas las pestañas) y bajar el sondeo a 60 s; pedir las cifras pesadas solo al entrar.
- No comprobé qué parte de esas 38.836 llamadas viene de la portada y qué parte de otras pantallas.

### [Medio] La portada de Perfiles cambia sola el «último perfil usado» (mezcla de rubros)
- Qué hice: fijé el perfil en Autos, abrí `/perfiles`, esperé 7 s y abrí una dirección sin perfil (`/recuperar`). Esperaba Autos. Terminó en `…?perfil=marketing`. Repetido 3 de 3 (arrancando en Autos, Coberturas y Jurídico: siempre termina en Marketing).
- Causa: la portada precarga los enlaces de las 4 tarjetas, y el middleware graba la cookie del perfil también en las precargas. Gana la última.
- Dónde: `src/middleware.ts:65-69`.
- Arreglo: no grabar la cookie si el pedido trae `next-router-prefetch` o `purpose: prefetch`.
- De paso, la portada hace 17 precargas y 72 pedidos, el máximo de todo el panel.

### [Medio] Oficina: 1,5 MB de JS y 115 KB cada 30 s
- Evidencia: `/oficina` baja 434 KB de JS comprimido (1.500 KB real) contra 181 KB de la mediana, y 529 KB de HTML. Con la pestaña quieta, `GET /api/oficina` 2 veces por minuto, ~115 KB comprimidos cada una.
- Dónde: `src/components/cerebro/oficina.tsx:87-104`, `src/app/api/oficina/route.ts:17-19`; el peso de JS es la escena 3D (`three`).
- Arreglo: que el sondeo devuelva solo lo que cambió (o un sello de versión), y cargar la escena 3D recién cuando se ve.

### [Medio] Marketing › Prospectos manda 880 KB de HTML y 4.789 nodos
- Evidencia: tres muestras de 1,4 a 3,9 s; es la pantalla más pesada del panel. Trae hasta 300 filas de una vez.
- Dónde: `src/app/panel/marketing/prospectos/page.tsx:29`.
- Arreglo: paginar de a 50.
- Parecidas: `/bases/:id` (470 KB, 3.363 nodos), `/prospectos-por-base` (485 KB, 2.567 nodos), `/cerebro` (624 KB de HTML).

### [Bajo] Bases pide la calidad de cada base por separado
- Evidencia: una consulta `base_quality` por base (Marketing tiene 47). Hoy tarda 0,7 a 0,8 s; es la pantalla que más sufre cuando la base está atorada (12,0 s y 10,3 s).
- Dónde: `src/components/bases/bases-list-view.tsx:35-37`.
- Arreglo: una sola consulta que devuelva la calidad de todas.

### [Bajo] `/telefono` y sus tres pantallas llevan siempre a Perfiles
- Qué hice: abrí `/telefono`, `/telefono/<rubro>/campana`, `/clientes` y `/estadisticas` en escritorio y con teléfono emulado, en 4 rubros. Todas terminan en `/perfiles`. Son cuatro `page.tsx` que no se ven nunca.

## Sondeos con la pestaña quieta 60 s (34 pantallas en Coberturas, 18 en los otros tres)

| Pantalla | Pedido | Cada | Peso por vez | Espera del servidor |
|---|---|---|---|---|
| Chat abierto | `conversations/:id/messages?after` | 5 s | 0,3 KB | 0,2 a 0,7 s (2,2 s una vez) |
| Lista de chats (4 rubros) | `inbox?sin_total` | 15 s | 3 KB | 0,3 a 0,5 s (1,5 s y 7,8 s una vez) |
| Lista de chats | `inbox` (con total) | 60 s | 3 KB | 0,4 a 1,0 s |
| Perfiles | `perfiles/estado?cifras=1` | 20 s | 2 KB | 0,5 a 1,1 s |
| Oficina | `oficina` | ~26 s | 115 KB | 0,4 a 0,7 s |
| Todas las demás (Hoy, Salud, Resultados, Campañas y su detalle, Bases, Agentes, Agenda, Redes…) | ninguno | - | - | - |

Hoy, Salud y el detalle de campaña no se actualizan solos: no es un problema de rendimiento, pero quien los deja abiertos ve datos viejos.

## Lo que está sano
- Base y funciones en la misma región.
- El HTML llega por partes: el primer byte está en 0,2 a 0,3 s en casi todo.
- Ningún 4xx/5xx en la pasada salvo los dos 503 del rato lento. Un solo error de JS: React #418 en `/cerebro` (una vez).
- Los sondeos frenan con la pestaña oculta (lo dice el código; no lo probé).
- JS parejo: 118 a 209 KB comprimidos en todas las pantallas menos Oficina.

## Plan de verificación
- [ ] Repetir `01-rutas.js` después del arreglo de Jarvis: `jarvis/parte` < 1 s y «quieta» < 4 s en Hoy.
- [ ] Repetir `05-cookie.js`: la cookie no cambia al pasar por `/perfiles`.
- [ ] Un día sin auditoría: p95 y p99 por ruta en Vercel, y CPU de la base, para saber si los ratos lentos son habituales.

## Cobertura
- Abierto: las 104 `page.tsx`, en los 4 rubros donde aplica (226 cargas), más 19 pantallas repetidas 2 veces, teléfono emulado en 2 rubros y `/login` sin sesión.
- No cubierto: pantallas con la pestaña oculta; el peso de imágenes y fuentes; el modal de campaña en vivo (sondea cada 4 s según el código, abrirlo es tocar una campaña); tiempos de dibujo (la máquina estaba cargada); un día entero de uso real.
