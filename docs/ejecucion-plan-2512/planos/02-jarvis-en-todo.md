# Plano 02 · Jarvis en todo el panel

Etapas 2 y 6 del plan de Codex (páginas 17, 18, 19, 26 y 29). Base revisada: rama `claude/epic-mendel-0i3lia`, commit `cb1fc56`. Este plano **especifica**; no hay nada implementado. No se consultó la base ni producción.

Los números de línea son de ese commit: si se corrieron, manda el nombre de la función. Las migraciones van en `docs/ejecucion-plan-2512/migraciones/` hasta que el dueño dé el OK. Los planos 01 y 08 no estaban escritos al hacer este: lo que se les pide está en 3.9, con firma.

## 0. En una pantalla

| Tema | Decisión |
|---|---|
| Un solo lugar | Jarvis. El chat de Claude, el asistente de Campañas, el del Laboratorio y el del Cerebro pasan a ser **la misma conversación** |
| Dónde aparece | Panel al costado en cualquier pantalla, pantalla completa en `/asistente` y una tarjeta **adentro de cada chat** |
| Qué sabe | Negocio, pantalla, lo que tenés abierto y lo último que confirmaste. Se ve en una línea y se puede sacar |
| Modelos | «Automático» o el que elijas, de una sola lista. Dice quién contestó y avisa si cambió |
| Pedidos | Del chat a la Oficina sin repetir el contexto, y el resultado vuelve a donde lo pediste: Probar, Pedir ajuste o Descartar |
| Efectos | Jarvis prepara, vos confirmás y el servidor comprueba otra vez. Dentro del chat, el que manda el mensaje sos vos |
| Campañas | Solo lectura para explicar qué saldría. No se tocan |
| Bots | No se tocan (orden 32) |
| Base | Una migración, la 0746. Sin ella todo anda y el historial queda como hoy. La 0747 no se usa |
| Piezas | De 5 chats distintos a 1; de 5 hojas de estilo (3.842 líneas) a 1 |

## 1. Objetivo, en palabras del dueño

- «Un chat de IA totalmente visual, funcional, accesible, entendible y completo, **con muchos modelos**, no solo Claude y Gemini», «con el contexto total del panel y del proyecto» (`OBJETIVO.md`).
- «Tiene que ayudarme en todo el panel… como el asistente que está ahora pero mejorado nivel 1000» (22/11).
- «Que Jarvis pueda hacer TODO, preguntándome antes siempre» (22/11).
- «No quiero seguir acumulando capas, parches, funcionalidades inconexas ni regresiones» (orden 35).
- Hoy el panel es «demasiado cerrado, complicado y técnico, difícil de entender, demasiados pasos».

## 2. Qué existe hoy

### 2.1 Cinco chats para lo mismo

| Chat | Dónde | Motor | Historial | Qué se hace |
|---|---|---|---|---|
| Jarvis del negocio | `src/components/jarvis/jarvis-hoja.tsx` (630 líneas) | `/api/jarvis/mensaje` | Solo en la pestaña (`almacen.ts`: `leerCharla`, `sessionStorage`, 30 mensajes). **Se pierde al cerrar** | Base del nuevo |
| Jarvis de los cuatro | `src/components/asistente/chat-asistente-general.tsx` (758), en `/asistente`, Cerebro y Laboratorio | `/api/asistente/general` | En la base (`0634`), solo «general» y «laboratorio» | Se funde |
| Claude | `src/components/claude/chat-claude.tsx` (2.139), en `/claude` | `/api/claude/chat` | En la base (`0700`) | Se funde |
| Agente de Claude | `src/components/claude/agente/agente-claude.tsx` (1.020), adentro de `/claude` | `/api/claude/agente/**` | En la base (`0704`) | **Se conserva** como trabajo de código |
| Preparar campaña | `src/components/campanas/chat-campana.tsx` | `/api/asistente` con `modo: "campanas"` | No guarda | Se funde |

Además, `AsistentePanel` (`asistente-panel.tsx:164`) y `ModosClaude` ya no los dibuja nadie.

### 2.2 Qué se conserva, qué se simplifica y qué se reconstruye

| Pieza | Dónde | Qué se hace |
|---|---|---|
| Alcance «Este perfil» o «Los cuatro», comprobado en el servidor | `src/lib/jarvis/alcance.ts`: `leerAlcance`, `perfilDeHerramienta` | **Se conserva** |
| Pantalla y negocio por la dirección | `src/lib/jarvis/pantallas.ts`: `pantallaDeRuta` | **Se conserva** y se suma el objeto |
| Más de 30 herramientas de consulta y propuesta | `src/lib/asistente/herramientas.ts`, `src/lib/jarvis/herramientas.ts:10` | **Se conservan** |
| Propuestas con «¿Lo hago?», nivel recalculado al confirmar | `src/app/api/asistente/acciones/[id]/route.ts`, `permisos.ts` | **Se conserva** intacto |
| Respuesta por reglas cuando no hay IA | `src/lib/jarvis/sin-ia.ts` | **Se conserva** |
| Dos bucles de herramientas, uno por proveedor | `motor.ts`: `bucleConHerramientas`; `src/lib/claude/bucle.ts` | **Se simplifica:** una forma común y un tercero para otros proveedores |
| Dos interruptores: «Usar Claude» y «Agente barato» | `src/components/ia/**` | **Se reemplazan** por un selector |
| Botón «con IA» del chat: abre Jarvis con un texto | `src/components/inbox/ayuda-chat.tsx` | **Se reconstruye:** contesta ahí mismo |
| Pedido de código a la Oficina | `src/lib/jarvis/pedido-codigo-servidor.ts`: `dejarPedidoDeCodigo` | **Se amplía:** cualquier pedido, con origen y vuelta |
| Esfera dibujada en canvas, con el color del negocio | `src/components/jarvis/jv-orbe-vivo.tsx` | **Se conserva**; deja de moverse cuando no pasa nada |
| Dictado y lectura en voz alta del navegador, sin costo | `jarvis-hoja.tsx`: `crearReconocedor`; `jv-voz.tsx` | **Se conserva** |
| Imágenes, PDF y planillas con datos tapados | `src/lib/jarvis/adjuntos.ts` | **Se conserva** |

### 2.3 Ya arreglado desde el contraste

El contraste del 24/12 marcaba pedidos cortados en silencio, borradores que se pisaban y el pedido de código duplicado (JAR-1, 2, 3 y 7, REL-7). **En esta base ya están resueltos** (`largo.ts`, `traspaso.ts`: `claveDe`, `recorrido.ts`: `pedidoParaJarvis`, `motor.ts`: `pedidos`). La negación, las restricciones, el gasto por turno y el relevo son de la ola 1 (`jarvis-nucleo`): acá se usan, no se rehacen.

### 2.4 Lo que falta y nadie tenía anotado

- **El Jarvis del negocio olvida todo al cerrar la pestaña.** El de los cuatro no.
- **`abrirAsistente` no hace nada fuera del marco de un negocio:** el que escucha es `<Jarvis>` y solo lo monta `marco-perfil.tsx:94`.
- **Jarvis abierto deja el panel inerte** (diálogo modal). No se puede «seguir trabajando», que es lo que pide la página 17.
- **La respuesta llega toda junta.** Solo el chat de Claude la muestra mientras se escribe.
- **La esfera late siempre,** aunque no haga nada; la guía del 12/12 pide no tener movimientos decorativos.

## 3. La solución

### 3.1 Qué se funde y a dónde va cada dirección

| Dirección o entrada | Queda |
|---|---|
| Ctrl+J, botón de la barra, «Pedile a Jarvis» | Panel al costado, en la misma pantalla |
| `/asistente` | Pantalla completa. Sin `perfil`, los cuatro; con `?perfil=`, ese negocio |
| `/claude` | Redirige a `/asistente?modelo=claude`. Con el fragmento `#borrador-central`, que el navegador conserva, Jarvis toma el borrador con su negocio |
| `/claude-code`, `/asistente-general`, `/jarvis` | Redirigen a `/asistente` (las dos últimas ya lo hacen, `next.config.mjs:88-89`) |
| `/asistente?pedido=…` | Sigue. El texto queda escrito y no se manda solo |
| `/asistente?charla=<origen>:<id>` | Abre esa conversación. `origen`: `jarvis`, `claude` o `agente` |
| Jarvis del Cerebro y del Laboratorio | El mismo componente en chico, con su contexto. `ChatAsistenteGeneral` queda como envoltura con las mismas propiedades: esas pantallas no se tocan |
| «Preparar campaña» | El mismo componente con `modo="campanas"` |
| `/api/asistente`, `/api/asistente/general` | Siguen y llaman al motor único. `/api/claude/chat` queda para volver atrás, sin que ninguna pantalla lo use |

**Las conversaciones viejas de Claude no se copian ni se pierden:** aparecen en la misma lista y se leen enteras. Al escribir en una, sigue como conversación de Jarvis: lleva un resumen y los últimos mensajes, y arriba dice «Sigue de una charla del 14/12» con su enlace.

**Lo que ya hacía bien el chat de Claude pasa a Jarvis:** respuesta mientras se escribe, detener, copiar, editar y reenviar, volver a generar, formato y código, plantillas, buscar entre charlas, fijar, archivar, bajar en Word o Excel, instrucciones de la charla y uso del mes. **Se retira de la vista:** las pestañas adentro del chat, el selector «Claude + Gemini / Pensar juntos / Solo Claude» (lo reemplaza «Automático») y la barra lateral propia con perfiles.

### 3.2 Qué está mirando

Una línea arriba de la caja, siempre a la vista: **«Mirando: Marketing · campaña Dentistas zona norte ✕»**. La ✕ saca el objeto y deja el negocio.

| Dato | De dónde sale | Quién lo comprueba |
|---|---|---|
| Negocio y alcance | Como hoy | `leerAlcance` |
| Pantalla | `pantallaDeRuta` | Es un rótulo |
| Objeto abierto | `objetoDeRuta(ruta)`: chat, ficha o campaña con identificador. O el que manda el botón que lo abrió | `resolverObjeto(alcance, objeto)` lo lee en la base y mira que sea de ese negocio **antes** de llamar al modelo. Si no lo es, 404 y no se lee nada |
| Última acción | El identificador de la última propuesta que confirmaste, o el último pedido | El servidor lee su título y su estado. El navegador no manda el texto |

- **Al modelo van el tipo, el nombre y el estado del objeto, no su contenido.** Si hace falta el chat, usa `buscar_chat`, que ya filtra por negocio.
- **Cambiar de pantalla con Jarvis abierto** cambia la línea para el próximo mensaje. Lo ya mandado y los pedidos ya creados conservan el suyo.
- **Un chat abierto por identificador puede ser de otro negocio** que el último visitado: manda el negocio del chat, no la cookie.
- **«Los cuatro» solo si se elige.** Un objeto abierto no amplía el alcance.
- **Si hay más de una posible** («la campaña»), pregunta con los nombres en botones antes de leer datos de personas.

### 3.3 Dónde se ve

| Lugar | Computadora | Celular |
|---|---|---|
| Al costado | Desde 1280 px: columna derecha de 380 px, **sin bloquear el resto**. Por debajo, hoja encima con foco adentro | Pantalla entera. Arriba, «Volver a Chats», con el nombre de donde estabas |
| Completa | Lista de conversaciones 280 px, charla centrada, «En marcha» 300 px | Charla; la lista y «En marcha» se abren con dos botones |
| En un chat | Tarjeta arriba del cuadro de escribir | Lo mismo, plegable, hasta media pantalla |

- **Volver en el celular:** la pantalla de abajo no se desmonta. El botón «atrás» del teléfono cierra Jarvis antes de salir de la pantalla. Vuelven la posición, los filtros y el foco.
- **Si Jarvis lleva a otra pantalla** desde el celular, se pliega y queda «Seguir con Jarvis» en la barra de abajo mientras haya una respuesta o un pedido abierto.
- **El teclado no tapa «Enviar»:** la caja usa el alto visible, como la barra del plano 03.
- **Con un chat abierto en una notebook** la columna tapa la ficha, nunca el cuadro de escribir.
- **Vacío:** tres preguntas de esa pantalla (`sugerenciasDe`) y nada más. El tablero de la semana, las acciones y «lo que confirmaste hoy» quedan en la pantalla completa: hoy ocupan el primer alto y la charla empieza abajo.

**La esfera muestra lo que pasa de verdad.** Quieta en reposo; se mueve solo al escuchar, pensar o leer en voz alta. El número son las cosas que esperan tu decisión más los pedidos para probar. Al lado, el estado en palabras: «Leyendo la campaña», «Contestó por reglas: sin IA». Con movimiento reducido, un cuadro fijo. Una sola esfera por pantalla. En el modo ligero del plano 06 se dibuja quieta; las funciones no cambian.

**Voz:** el dictado y la lectura que ya existen. Lo dictado queda escrito para revisar; nunca se manda solo. Si el navegador no tiene voz, el botón no aparece.

**Accesibilidad:** la charla es un `role="log"` que anuncia la respuesta entera al terminar, no letra por letra; Intro envía y Mayús+Intro baja de línea; Esc cierra y el foco vuelve; botones de 44 px en celular; textos de 14 px, nada menor a 12.

### 3.4 Modelos

Un botón en la caja: **«Automático ▾»**. Abre una lista agrupada por proveedor.

| Cada renglón dice | Ejemplo |
|---|---|
| Nombre y para qué conviene | «Rápido y barato», «Piensa más, tarda más» |
| Si se puede usar ahora, y si no, por qué | «Sin saldo hasta el 1/1», «Falta cargar la clave» |
| Gasto del mes contra su tope | «USD 41 de 120» |
| Qué admite | Imágenes, PDF, herramientas del panel |

- **«Automático» es el valor por defecto.** Una cuenta o un estado se contesta leyendo el panel; resumir y redactar, con el modelo rápido; un análisis difícil, con uno de primer nivel. La elección es la del registro del plano 01: acá no hay otra regla.
- **La lista sale del registro.** Sumar un proveedor no cambia ninguna pantalla.
- **La elección se guarda por conversación** y el último usado queda para la próxima. Reemplaza las galletas `ia_claude_*` y la del agente barato, que se leen una vez para no perder la preferencia.
- **Cada respuesta dice quién contestó:** «Modelo rápido · 4 s · USD 0,002».
- **Si cambia el proveedor, se avisa ahí mismo:** «Se quedó sin saldo el que elegiste. Siguió otro, desde el mismo punto». También cuando falla el barato, que hoy cambia sin decirlo. Si vos elegiste uno a mano, el relevo no sube a uno más caro: pregunta.
- **Si no queda ninguno,** contesta por reglas con las cifras y su hora, y ofrece «Dejarlo pendiente», que crea el pedido.

**Quién puede leer datos de personas.** El registro dice por proveedor si puede. **Por defecto, no.** Hoy lo tienen Gemini y Claude. A uno sin ese permiso no se le ofrecen `buscar_chat`, `listar_captados`, las propuestas sobre una persona ni la tarjeta del chat, y su historial va con los datos tapados. Si la pregunta los necesita, lo dice y propone otro modelo.

**Qué hay de verdad hoy.** En el código están conectados Gemini y Claude, y Vertex como camino opcional de los bots. Cualquier otro entra **apagado** hasta que el dueño cargue la clave y lo autorice.

| Proveedor | ¿Cupo gratis comprobado? |
|---|---|
| Gemini | No. El panel lo cuenta con un tope de USD 30 al mes; la búsqueda en internet puede cobrarse aparte (`cerebro/22-plan-panel-2711.md:57`) |
| Claude | No es gratis: sale del crédito mensual, con tope de USD 120 (orden 19) |
| Modelos gratis de OpenCode | Existen, pero corren en la PC del dueño y el 25/12 estaban sin cupo. No sirven como motor de respuesta del panel |
| Otros compatibles | No se comprobó ninguno. No se promete |

**Cómo se suma uno.** Hay tres formas de hablar con un modelo: la de Gemini, la de Claude y la «compatible», que usan muchos proveedores. Las dos primeras existen. La tercera es un archivo nuevo, `bucle-compatible.ts`, probado con respuestas simuladas. Dirección, clave y precio los da el registro.

### 3.5 El motor

**Un turno es una sola ejecución.** El navegador crea un `turnoId` por mensaje. Doble clic, recarga o reintento con el mismo `turnoId` devuelve lo ya hecho.

1. Se comprueban sesión, alcance, objeto, largo y restricciones (ola 1).
2. Se guarda tu mensaje con su `turnoId`. Si ya estaba: con respuesta, se devuelve esa; sin respuesta y reciente, «Se está respondiendo»; sin respuesta y viejo, «Se cortó» y un botón «Probar de nuevo», que crea otro turno.
3. Se reserva el gasto y se elige el modelo (ola 1 y plano 01).
4. Corren las herramientas, con las reglas de hoy.
5. Se guarda la respuesta con sus tarjetas, propuestas y modelo.

**Respuesta mientras se escribe.** Si el pedido lleva `Accept: application/x-ndjson`, la ruta manda una línea por evento; si no, contesta como hoy, así nada de lo que ya la usa se rompe.

```ts
// src/lib/jarvis/turno.ts
export type EventoTurno =
  | { tipo: "inicio"; charlaId: string | null; turnoId: string; modelo: ModeloUsado }
  | { tipo: "paso"; texto: string }                       // «Leyendo la campaña»
  | { tipo: "texto"; agrega: string }
  | { tipo: "cambio_de_modelo"; de: ModeloUsado; a: ModeloUsado | null; motivo: string }
  | { tipo: "tarjeta"; tarjeta: TarjetaJarvis }
  | { tipo: "propuesta"; propuesta: Propuesta }
  | { tipo: "pedido"; pedido: PedidoVisto }
  | { tipo: "fin"; respuesta: RespuestaTurno }
  | { tipo: "error"; error: string; reintentable: boolean };
export interface ModeloUsado { id: string; nombre: string; proveedor: string }
export interface RespuestaTurno {
  texto: string; propuestas: Propuesta[]; borradores: BorradorVista[]; enlaces: { href: string; texto: string }[];
  tarjetas: TarjetaJarvis[]; pedidos: PedidoVisto[]; modelo: ModeloUsado | null; aviso: string | null;
  sinIA: boolean; leidoA: string; costoUsd: number | null;
}
```

- **Detener** corta la llamada y guarda lo escrito como «cortado». Lo que ya quedó como propuesta sigue, a la vista.
- **Si cambia el modelo a mitad,** el texto parcial se descarta de la pantalla con el aviso y el nuevo arranca de la ficha del turno. Si ya hubo una propuesta o un pedido, no se repite (regla de la ola 1).
- **Plazo:** 55 s por defecto y 240 s con un modelo de primer nivel elegido a mano. La ruta pasa a `maxDuration = 300`, como la del chat de Claude.
- **El historial** manda los últimos 10 mensajes. Los anteriores largos conservan **principio y final**: hoy se recortan a 1.200 desde el principio (`sin-ia.ts`: `historialLiviano`) y la restricción del final se pierde en la vuelta siguiente.
- **Una sola fuente de cifras:** las herramientas leen lo mismo que las pantallas y toda tarjeta con números lleva período, hora y enlace. Lo que no se pudo leer es «—», nunca cero.

### 3.6 El recorrido de la página 17

Pregunta: «¿Por qué dice 490 si después no salen? Revisalo. Yo me ocupo de las campañas».

| Paso | Qué hace Jarvis | Qué se ve |
|---|---|---|
| **Entender** | Toma la campaña abierta. Guarda «yo me ocupo de las campañas» como restricción (ola 1) | «Mirando: campaña X» y «No voy a tocar campañas» |
| **Investigar** | Llama a `previa_campana`, que usa **el mismo cálculo** de «Antes de lanzar» (ola 1, `campanas-previa`) | Tarjeta: 490 cargados, 205 saldrían, 285 frenados por motivo; hora y «Ver los 285» |
| **Preparar** | Con «Prepará la corrección», arma la ficha del pedido y la muestra antes de crearla | Objetivo, qué queda afuera, cómo se prueba, quién lo hace, gasto estimado. «Crear el pedido» |
| **Seguir** | El pedido trabaja en la Oficina. No hay que volver a explicar nada | En la charla y en «En marcha»: quién, en qué paso, qué lo frena |
| **Cerrar** | El resultado vuelve a la charla y a la pantalla donde nació | «Probar», «Pedir ajuste», «Descartar» |

**`previa_campana` (JAR-9), solo lectura.** Datos: `campana` opcional; sin ella, la abierta. Si hay varias con ese nombre, devuelve los nombres y no lee personas. Devuelve los grupos con su motivo y su hora. Los totales no se recalculan en Jarvis.

- **Cómo se nombra:** «frenados por el control actual», nunca «no van a salir»: el motor mira otra vez al enviar.
- **Los 285 suman los motivos de esa lista.** Si solo se pregunta por el tope de tres sin respuesta, la cifra es la de ese motivo y se llama así.
- **«Ver los 285»** abre el detalle de la campaña con `?previa=<motivo>`. Si la lista cambió desde el cálculo, la pantalla dice «Cambió: ahora son 281».
- **Si no se pudo calcular:** «No pude calcularlo ahora» y el botón para reintentar. Ningún número.

**El pedido.** Es la ficha del plano 01; Jarvis no tiene tabla propia.

- **El contexto queda congelado** al crearlo: negocio, pantalla, objeto y charla. Navegar no lo cambia.
- **Lo creás vos** con un botón. Si tu mensaje ya fue la orden («abrí un pedido para…»), se crea y se dice. Si trabaja solo o espera permiso lo decide el plano 01 según el riesgo.
- **La clave sale del `turnoId`:** dos toques, un pedido.
- **«Probar»** abre la prueba que dejó el pedido: una dirección del panel o la versión de prueba. Si no hay, dice qué mirar.
- **«Pedir ajuste»** abre una caja ahí mismo; el texto va al **mismo** pedido, con lo anterior.
- **«Descartar»** pide el motivo en una línea. Nada se borra.
- **«Publicar» no existe en Jarvis.** Aparece en la Oficina solo si el entorno y el permiso lo admiten.
- **Volver al origen:** «Volver a la campaña X». Si el objeto se archivó, lleva a su lista y lo dice.
- **Avisa sin interrumpir:** el número de la esfera y una línea en la charla. Se consulta cada 60 s con la pestaña visible y solo si hay pedidos abiertos. No manda notificaciones al teléfono.

### 3.7 Jarvis adentro de cada chat

El botón «Borrador con IA» pasa a llamarse **«Jarvis»** y abre una tarjeta en el lugar. **No abre el chat general.**

```
Jarvis · leyó hasta las 14:32                         [Releer] [✕]
Pide asesoría por un despido. Ya dijo zona y fecha.
Pidió que lo llamen: «si, llamame mañana a la tarde»
Falta: confirmar el horario

Próximo paso:  Responder
┌ Hola Ana, ¿te sirve mañana a las 16? ────────────────┐  editable
└──────────────────────────────────────────────────────┘
[ Pasarla al cuadro ]   [ Recordarme ]   Más ▾
```

- **Solo cuando lo tocás.** No lee chats en segundo plano ni gasta sin que lo pidas. Un toque, una llamada.
- **«Pasarla al cuadro»** la deja en el editor de siempre. **Mandar es tuyo,** con las protecciones del plano 04. Si había algo escrito, lo suma abajo; no lo pisa.
- **Las frases entre comillas son textuales.** El servidor comprueba que estén en un mensaje de esa persona; si no, esa señal se descarta. Tocarla lleva al mensaje.
- **Si llega un mensaje nuevo,** dice «Llegó algo nuevo» y «Releer». La respuesta sugerida queda sin botón hasta releer.

**El próximo paso lo limita el código, no el modelo.** `pasosPermitidos(estado)` arma la lista y el modelo solo elige de ahí. Se mira en este orden:

| Situación | Pasos | Texto o acción |
|---|---|---|
| Detenido, reclamo o pidió que no le escriban | No escribir | Dice el motivo. Sin respuesta sugerida |
| Ventana de 24 h cerrada | Retomar con plantilla · Recordarme | «Ver el saludo» lleva a la tarjeta del plano 04, con su elección de quién sigue. Sin texto libre |
| Captado y sin derivar | Derivar · Responder | «Derivar» abre el panel del plano 05 |
| Derivado | Responder · Recordarme | — |
| Aceptó que lo contacten, con su frase, y no está captado | Marcar captado · Responder | Abre la ficha, donde se marca con la evidencia. Pedir precio solo no alcanza |
| El último mensaje es nuestro | Esperar · Recordarme | Sin respuesta sugerida, salvo que la pidas |
| Lo demás | Responder · Recordarme · Pasarlo a una persona | — |

- **«Resumen para derivar»** está en «Más»: motivo, horario acordado y qué falta. Es una nota para vos, se copia. **No entra solo** en lo que se le manda al comprador, que tiene su lista cerrada (plano 05, 3.3).
- **«Recordarme»** usa el recordatorio de hoy, con la frase ya escrita y editable. Se guarda al tocar «Anotar».
- **La respuesta sugerida** sigue las reglas de `TAREAS_CHAT`: sin precios ni promesas, corta, en voseo. No usa ni cambia el entrenamiento del bot.
- **Sin IA,** la tarjeta igual dice estado, ventana, paso permitido, saludo y recordatorio, y avisa: «No pude leer la charla ahora».
- **No se guarda la lectura.** Vive en la pestaña, atada al último mensaje. Es un resumen de una persona: no hace falta otra copia en la base.
- **«Preguntarle más»,** en «Más», abre Jarvis al costado con ese chat como objeto.
- **En la ficha** el mismo botón muestra lo mismo; sin cuadro de escribir, «Copiar» en lugar de «Pasarla al cuadro».

### 3.8 Historial y base

- **Una lista** con Jarvis, Claude y trabajos de código, por fecha. Filtros: negocio y «Con pedidos». Se busca por título y texto.
- **Separado por alcance:** dentro de un negocio se ven las de ese negocio. Las de «Los cuatro» y las viejas de Claude, que no tienen negocio, solo en la pantalla completa sin negocio.
- **Archivar con vuelta atrás.** Nada se borra.
- Los datos de contacto y las claves se tapan antes de guardar (`taparDatosPersonales`, `taparClaves`). Hoy solo se tapan las claves.

**Migración `0746_jarvis_charlas.sql`.** Amplía las dos tablas de la 0634: no crea ninguna.

| Tabla | Cambio |
|---|---|
| `asistente_charlas` | `ambito` admite `perfil`; el control pasa a «`general` sin negocio, los otros con negocio». Columnas `objeto_tipo` (`chat`, `ficha`, `campana`), `objeto_id`, `modelo`, `instrucciones`, `fijada_at`, `sigue_de` (texto `claude:<id>`) |
| `asistente_charla_mensajes` | Columnas `turno_id uuid`, `estado` (`ok`, `cortado`, `error`), `reemplazado_at` y `extra jsonb` (modelo, aviso, tarjetas, pedidos, contexto, hasta 256 KB). El texto admite 100.000 caracteres (hoy 8.000) |
| Índices | Único `(charla_id, turno_id, rol)` con `turno_id` no nulo; lista por `(ambito, perfil, updated_at desc)` ya existe |
| Funciones | `jarvis_turno_abrir(p jsonb)`: crea la charla si falta, guarda el mensaje y dice si el turno ya estaba. `jarvis_turno_cerrar(p jsonb)`: guarda la respuesta. Las dos bloquean la charla y comprueban ámbito y negocio |

Repetible, `lock_timeout` de 5 s, RLS como está, sin permisos para `anon` ni `authenticated`, funciones solo para `service_role` y los disparadores que prohíben borrar siguen. Los controles que se reemplazan se quitan y se crean con nombre fijo en el mismo bloque, como hizo la 0686.

**Sin la migración:** el negocio guarda la charla en la pestaña, «Los cuatro» y Laboratorio en la base, como hoy. El doble clic lo frena el botón deshabilitado y el pedido lo frena su clave. Se detecta con el error de columna o función faltante, una vez, y se recuerda 10 minutos.

**Volver atrás:** el código viejo solo busca `general` y `laboratorio`; no ve las nuevas y no falla.

### 3.9 Lo que se le pide a otros lotes

Si 1-0 pone otros nombres, mandan los suyos: se adaptan en **un** archivo cada uno (`modelos-servidor.ts` y `pedido-servidor.ts`).

| A | Qué | Firma |
|---|---|---|
| 1-0 | Lista para elegir | `opcionesDeModelo(uso: "conversacion"): Promise<OpcionElegible[]>`, con `{ id, nombre, proveedor, forma: "gemini" \| "claude" \| "compatible", nota, admite: { imagenes, pdf, herramientas }, leePersonas: boolean, disponible: boolean, motivo: string \| null, gasto: { usadoUsd, topeUsd } \| null }` |
| 1-0 | Elegir y relevar | `elegirModelo({ uso, dificultad: "dato" \| "liviana" \| "dificil", pedidoId?: string \| null, elegidoAMano: string \| null, leePersonas: boolean, excluidos: string[], restanteMs: number }): Promise<{ ok: true; opcion: OpcionElegible; reservaId: string } \| { ok: false; motivo: string }>` y `cerrarReserva(reservaId, { costoUsd: number \| null, resultado: "ok" \| "error" \| "cortado" }): Promise<void>` |
| 1-0 | Conexión del compatible, solo en el servidor | `conexionDe(id): { url: string; clave: string; modelo: string } \| null` |
| 1-0 | Crear un pedido | `crearPedido(e: PedidoNuevo): Promise<{ ok: true; pedido: PedidoVisto; repetido: boolean } \| { ok: false; codigo: "datos" \| "otro_negocio" \| "falta_activar" \| "error"; error: string }>` |
| 1-0 | Leer y contestar | `leerPedidos({ perfil: SlugPerfil \| null, ids?: string[], charlaId?: string }): Promise<PedidoVisto[] \| null>` y `responderPedido(id, perfil, { clave, accion: "ajuste" \| "descartar", texto }): Promise<{ ok: true; pedido: PedidoVisto } \| { ok: false; error: string }>` |
| 01 | Sacar de la Oficina el interruptor «Usar Claude» y usar la lista única | Después de eso se archivan `interruptor-claude.tsx` y su hoja |
| Ola 1, `campanas-previa` | Lectura del cálculo | `leerPreviaDeCampana({ campanaId, perfil }): Promise<{ total, elegibles, dudosos, excluidos: { motivo: string; etiqueta: string; cantidad: number }[], calculadoAt: string, huella: string } \| null>`. Si la exporta con otro nombre, se usa esa |
| 4D | El chat abierto usa la tarjeta | `<AyudaChat perfil id accion="responder" estado={{ ventanaCerrada, ultimoMensajeId }} alUsarTexto={(t: string) => void} alIrAlMensaje={(id: string) => void} alVerSaludo={() => void} />`. La muestra también con la ventana cerrada. `alUsarTexto` suma al borrador, no lo reemplaza |
| 3E | Un solo Jarvis en los dos marcos | `<Jarvis slug={slug \| null} nombrePerfil sinBurbuja />`. Con `null` abre «Los cuatro». El número del botón sale de `useAvisosJarvis()` |
| 3E y 3-0 | Menú | «Claude» sale de la familia Oficina si el dueño confirma la decisión 1. Hasta entonces abre `/claude`, que redirige |
| 08 o 07 | Cerebro | Cambiar el formulario `HablarConClaude` por `<BotonAsistente>`: hoy es otra caja que deja pedidos en la Bandeja |

```ts
// src/lib/jarvis/contexto.ts
export type ObjetoJarvis = { tipo: "chat" | "ficha" | "campana"; id: string };
export interface OrigenPedido { perfil: SlugPerfil | null; ruta: string; pantalla: PantallaId; objeto: ObjetoJarvis | null; etiqueta: string; charlaId: string | null; turnoId: string }
// src/lib/jarvis/pedido.ts
export interface PedidoNuevo {
  clave: string; perfil: SlugPerfil | null; titulo: string; objetivo: string; pedidoTextual: string;
  exclusiones: string[]; pruebaEsperada: string; evidencia: { texto: string; leidoA: string; enlace: string | null }[];
  archivosProbables: string[]; topeUsd: number | null; origen: OrigenPedido;
}
export interface PedidoVisto {
  id: string; titulo: string;
  estado: "espera_permiso" | "en_cola" | "trabajando" | "trabado" | "para_probar" | "terminado" | "descartado";
  quien: string | null; paso: string | null; freno: string | null; siguiente: string | null;
  gasto: { usadoUsd: number; topeUsd: number | null } | null;
  prueba: { href: string | null; queMirar: string } | null; resultado: string | null;
  origen: OrigenPedido | null; actualizadoAt: string;
}
// src/lib/asistente/eventos.ts — las llamadas de hoy, con solo el texto, siguen andando
export interface AperturaJarvis { texto: string | null; objeto: ObjetoJarvis | null; perfil: SlugPerfil | null }
export function abrirAsistente(texto?: string, opciones?: { objeto?: ObjetoJarvis; perfil?: SlugPerfil }): void;
```

El objetivo y el texto del pedido pasan por `pareceDatoPersonal`: a la Oficina va «el chat de este negocio» con su identificador, nunca el nombre ni el teléfono.

### 3.10 Rutas

| Ruta | Qué hace |
|---|---|
| POST `/api/jarvis/mensaje` | La de hoy más `turnoId`, `charlaId`, `objeto`, `ultimaAccionId`, `modelo` y `modo`. Con el encabezado, por partes |
| GET `/api/jarvis/modelos` | La lista para elegir, sin claves ni direcciones |
| GET `/api/jarvis/charlas`, `/api/jarvis/charlas/[id]` | Lista unida y una conversación, `?perfil=` y `origen=`. PATCH: título, instrucciones, fijar, archivar y recuperar |
| POST `/api/jarvis/chat/[id]` | La lectura de un chat: `{ perfil, turnoId, tarea: "leer" \| "derivar" }` → `LecturaChat` |
| GET `/api/jarvis/pedidos`, POST `/api/jarvis/pedidos`, POST `/api/jarvis/pedidos/[id]` | Pasan por las funciones de 1-0 |

Todas con `requireSession`, negocio en el pedido y `Cache-Control: no-store`. Un identificador de otro negocio da 404, sin decir que existe.

```ts
// src/lib/jarvis/lectura-chat.ts
export type Paso = "no_escribir" | "plantilla" | "derivar" | "marcar_captado" | "responder" | "esperar" | "recordar" | "pasar_a_persona";
export interface Cita { texto: string; mensajeId: string }
export interface LecturaChat {
  hastaMensajeId: string; leidoA: string; modelo: ModeloUsado | null; aviso: string | null;
  resumen: string | null; senales: { que: string; cita: Cita }[]; falta: string[];
  pasos: Paso[]; paso: Paso; porQue: string;
  respuesta: string | null; notaParaDerivar: string | null; fraseRecordatorio: string | null;
}
export function pasosPermitidos(e: EstadoDelChat): Paso[];                      // nunca vacío
export function validarLectura(crudo: unknown, mensajes: MensajeLeido[], e: EstadoDelChat): LecturaChat;
```

## 4. Lotes

**2-0 va primero y es corto.** Después, 2A, 2B, 2C, 2D y 2F corren a la vez. 2E junta todo y 2G cierra. Ningún archivo está en dos lotes que corran juntos.

| Lote | Objetivo | Depende de | Tamaño |
|---|---|---|---|
| 2-0 Contrato | Tipos, funciones puras y pruebas separadas | Ola 1 integrada | Chico |
| 2A Motor y modelos | Un turno, muchos modelos, respuesta por partes | 2-0 y 1-0 | Grande |
| 2B Contexto y herramientas | Objeto, campañas y pedidos | 2-0 y 1-0 | Mediano |
| 2C Historial | La 0746 y la lista unida | 2-0 | Mediano |
| 2D Conversación | El componente único y su hoja | 2-0 | Grande |
| 2F Jarvis en el chat | La tarjeta de cada conversación | 2-0 y 4-0 | Mediano |
| 2E Lugares | Costado, pantalla completa y redirecciones | 2A, 2B, 2C y 2D | Grande |
| 2G Recorridos | Navegador, PC y celular, y los 40 pedidos | Todos | Mediano |

**Con los otros planos.** 2-0 va junto con 4-0 y 5-0, **antes** del paso 2 de esos planos, porque separa una prueba (`diseno-emil-1112`) que después ajusta 4B. Los demás pueden correr en paralelo con los planos 04 y 05. 3E espera a 2E para sacar la burbuja; si 3E va antes, la burbuja sigue. 4D puede ir antes o después de 2F: las propiedades nuevas son opcionales desde 2-0.
