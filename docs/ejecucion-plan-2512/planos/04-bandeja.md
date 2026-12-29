# Plano 04 · Bandeja de cinco grupos y atención

Etapa 4 del plan de Codex (páginas 15 y 26). Base revisada: rama `claude/epic-mendel-0i3lia`, commit `bd64c40`. Este plano **especifica**; no hay nada implementado. No se consultó la base ni producción.

## 0. En una pantalla

| Tema | Decisión |
|---|---|
| Orden | Captados, Prioritarios, Seguimiento, Todas, Incidencias. Fijo, igual en los cuatro negocios. No se personaliza |
| Dónde vive | En Chats: `/inbox` (Jurídico) y `/panel/<negocio>/chats`. Se suma `?grupo=`. No hay pantalla nueva |
| Con qué abre | Con Prioritarios si hay alguien; si no, con Captados. Así cualquier chat pendiente queda a dos toques |
| Cifra y lista | La cifra es el largo de la lista que devuelve el servidor. Nunca dos cuentas |
| «Espera respuesta» | Marca en la fila y filtro de Todas. No es una sección |
| Ventana cerrada | El saludo corto, su vista previa y los dos botones están en el chat, sin abrir un diálogo |
| Quién sigue | Se guarda con la plantilla y se aplica al enviar. Cuando la persona contesta no se vuelve a decidir |
| Base | Una sola migración (0734), para que un texto a mano no salga dos veces. La 0735 no hace falta |
| Bots | No se toca entrenamiento, versiones ni configuración |

**Nombre en el código:** `bandeja` ya es la «Bandeja para Claude» (`src/app/bandeja`, `src/components/bandeja`, `src/lib/bandeja-claude.ts`). Acá todo se llama `chats/grupos`.

## 1. Objetivo, en palabras del dueño

- Bandeja en este orden: «Captados, Prioritarios, Seguimiento, Todas, Incidencias», sin sección «Sin responder».
- Con la ventana cerrada, un saludo corto («Hola, [nombre], ¿cómo estás?») y elegir quién sigue.
- Hoy el panel es «demasiado cerrado, complicado y técnico, difícil de entender, demasiados pasos» (`OBJETIVO.md`).
- «Cualquier chat pendiente en dos acciones como máximo.»

## 2. Qué existe hoy

| Pieza | Dónde | Qué se hace |
|---|---|---|
| Lista con cuatro vistas: «Esperan tu respuesta», «Piden hablar con alguien», «Los atiende una persona», «Todas» | `src/components/inbox/conversation-list.tsx:79-85` | **Se reconstruye** el encabezado: cinco grupos. Las vistas pasan a filtros de Todas |
| Abre en «Esperan tu respuesta» (orden del 11/12) | `src/lib/inbox/vista-inicial.ts:6-23` | **Se reemplaza** por la decisión nueva |
| Lista, búsqueda, filtros, páginas y conteo con tope | `src/app/api/inbox/route.ts:41-235` | **Se conserva** entera: es el motor de Todas |
| Quienes esperan, sin repetir y con motivo | `src/lib/cifras/servidor.ts:39-101`, `src/lib/cifras/esperan.ts:69-94` | **Se conserva** y alimenta Prioritarios y el filtro |
| Captados del negocio, con prueba y derivación | `src/lib/captacion/lista.ts:94-137` | **Se reutiliza** la lectura |
| Recordatorios: solo se listan los de hoy y vencidos | `src/lib/recordatorios/servidor.ts:92-103` | **Se suma** una lectura de todos los pendientes |
| Seguimiento automático con conflictos | `src/lib/seguimiento/panel.ts:43-105` | **Se conserva** la pantalla; sus conflictos aparecen en el grupo |
| Incidencias, detenciones, retenidos y archivos | `src/app/incidencias/page.tsx:47-69` | **Se conserva tal cual** («Incidencias dejarlo tal cual», 19/11). El grupo las muestra y lleva ahí para resolver |
| Hilo, ficha al lado desde 1280 px, detalle completo en celular | `src/components/inbox/conversation-thread.tsx:362-572` | **Se conserva**; se ajustan anchos |
| Texto libre frenado con la ventana cerrada, comprobado en el servidor | `src/lib/chat/reapertura-servidor.ts:165-187`, `src/app/api/conversations/[id]/messages/route.ts:120-121` | **Se conserva** (es del 25/12, posterior al contraste) |
| Borrador por chat con aviso de envío dudoso | `src/lib/inbox/borrador-chat.ts:1-60` | **Se conserva** y se le suma la clave del intento |
| Reapertura con plantilla: motivo, línea, variables y vista previa, en un diálogo | `src/components/chat/reabrir-con-plantilla.tsx:51-300` | **Se simplifica**: en el chat va abierta; el diálogo queda para la ficha |
| Mandar una plantilla siempre deja el chat con una persona | `src/lib/chat/reapertura-servidor.ts:440-447` | **Se amplía** con la elección |
| Quién atiende: pastilla en la cabecera | `src/components/inbox/conversation-thread.tsx:382` | **Se conserva** y se suma a la fila |

**Cuatro lugares repiten la misma lista de trabajo:** Chats, `/conversaciones` («Activos»), `/hoy/responder` y Captados. Con los cinco grupos, los dos del medio redirigen (lote 4F).

## 3. La solución

### 3.1 Qué entra en cada grupo

`rubro_id` siempre es el del negocio abierto. Una persona puede estar en dos grupos (un captado que volvió a escribir): las cifras **no se suman** entre sí.

#### 1 · Captados

- **Consulta:** `opportunities` con `rubro_id` y `capture_state = 'captado'`, cruzada con `contacts`. No excluye derivados. Es la condición de `listarCaptados`, leída completa.
- **El criterio comercial lo decide el evento de captación, no esta lista** (`.claude/referencias/reglas-comunes.md` §3):

| Negocio | Está captado cuando |
|---|---|
| Estudio Jurídico VITA (Civil y Penal) | Aceptó el contacto del profesional |
| Kocos Marketing | Aceptó el siguiente paso. Solo pedir presupuesto lo deja en «Interesado» (27/11) y va a Prioritarios |
| Compara Tu Obra Social | Aceptó seguir con el asesor |
| Automotores Kocos | Aceptó el contacto del vendedor |

- **Orden:** dos tramos con título, «Por derivar» y «Derivados»; dentro de cada uno, lo más nuevo arriba.
- **La fila dice:** nombre, qué busca, «Captado hace 3 días» y su estado. Sin chat, abre la ficha.
- **Acción:** «Derivar» en los que faltan. Abre el chat con `?panel=derivar`; lo que hay en ese panel es del plano 05. Mientras no exista, abre la ficha de hoy.

#### 2 · Prioritarios

Unión sin repetir por persona (`claveDePersona`, `src/lib/cifras/esperan.ts:59`). Si hay varios motivos, gana el de menor nivel y los otros quedan como marca.

| Nivel | Motivo que se lee | Condición exacta | Sale cuando |
|---|---|---|---|
| 1 | «Captado: volvió a escribir» | En la lista única por pedir persona, con `attention_reason = 'mensaje_posterior_captado'` | Alguien del equipo le contesta |
| 1 | El texto de `TRATAMIENTO_ATENCION`: «Pide hablar con una persona», «Consulta de precio…» | `soloPidieronPersona(lista)`: `requiere_humano`, sin perdidos ni detenciones y sin respuesta del equipo | Ídem |
| 1 | «Te contestó: lo atendés vos» | En la lista única por `te_escribio`, con `conversations.ai_enabled = false` | Le contestás o se lo pasás al asistente |
| 2 | «Nadie le contestó» | En la lista única por `te_escribio`, con el asistente encendido, cualquiera sea `attention_state`, y sin silencio a propósito | Hay respuesta |
| 3 | «¿Quedó captado? Decidilo vos» | Indicador `posible_captacion` | Se decide en la ficha |
| 3 | «Interesado: pidió presupuesto» o «Interesado: lo marcaste vos» | `interest_state = 'interesado'` con motivo `pidio_presupuesto` u `operador`, de los últimos 30 días, sin captar ni perder, sin mensaje del equipo posterior a `interest_at` y, en Marketing, `sale_stage` distinto de `presupuesto_enviado`, `cerrado` y `no_interesado` | Se le contesta, se capta, se pierde o pasan 30 días |
| 3 | «Te contestó hace 12 días» | Indicador `quedaron_sin_respuesta` con `ai_enabled = false`, hasta 30 días | Le contestás o pasan 30 días |

- **Orden:** nivel y, adentro, quien más esperó primero.
- **La fila dice:** el motivo y «hace 2 h». La antigüedad sale de `desde`.
- **Por qué no son todos los que «esperan»:** si el asistente vio el mensaje y calló a propósito, no es urgente. Queda en Todas con la marca «Espera respuesta». Ponerlos acá sería la sección «Sin responder» con otro nombre.
- **Silencio a propósito son dos casos.** El turno `sin_texto`, que ya reconoce `estadoDeRespuesta` (`src/lib/hoy/sin-respuesta.ts:67`), y el contestador automático, que se registra como `bloqueado` con un texto de `TEXTO_SIN_RESPUESTA` (`src/lib/ai-agent/agent.ts:308-329`, `src/lib/agentes/automaticos.ts:119`). El segundo hoy cuenta como «sin respuesta»: en Marketing llenaría el grupo. Se resuelve con una función propia, `calloAProposito`; **no se toca** `estadoDeRespuesta`, que decide los cierres automáticos.
- **Si no se pudieron leer los turnos,** el grupo da error. No se afirma que nadie contestó.
- **El tope de 7 días** es de `te_escribio` (`src/lib/indicadores.ts:73`). Pasado ese plazo la persona baja al nivel 3 en vez de desaparecer. Los que tenía el asistente siguen en Descartados › «Quedaron sin respuesta»; al pie del grupo va su enlace, sin sumarlos.
- **Los interesados que salieron de la revisión de captados** (`revision_captado`, `sin_prueba_de_llamada`) no entran: él ya los decidió. Siguen en Captados › Interesados.
- **Choque de nombre:** en Marketing, `/panel/marketing/prospectos` ya se llama «Prioritarios» (`src/lib/menu.ts:135`). Pasa a llamarse «Negocios a contactar»; el cambio de menú es del plano 03.

#### 3 · Seguimiento

Una fila por compromiso (una persona puede tener dos).

| Fuente | Condición | Responsable | Motivo | Acciones |
|---|---|---|---|---|
| `recordatorios` | `estado = 'pendiente'`, todas las fechas | Vos | `texto` | Hecho, Posponer, Archivar (`AccionesRecordatorio`, ya existe) |
| `appointments` | Áreas del negocio, `status` en `pendiente` o `confirmada` | Llamada o cita profesional: el profesional. Cita de la IA: el asistente | «Llamada a confirmar», «Llamada confirmada», «Cita» | Abrir la ficha, donde ya está «Llamada hecha», mover o cancelar |
| `followup_tasks` | `resolved_at` vacío y `status` en `conflicto`, `pendiente`, `a_revisar`, `fallida` | Vos | `status_reason` | Abrir el chat; «Resolver» lleva a Seguimiento del negocio |

- **Orden:** «Para resolver» (los conflictos, que piden decidir y no tienen una hora válida), Vencidos (el más viejo primero), Hoy, Próximos. La fecha de un conflicto es `scheduled_at` y, si está vacía, `updated_at`; se muestra como «desde», no como vencimiento.
- **Aparte y sin contar:** «El asistente tiene N programados», plegado, con enlace a la pantalla Seguimiento. No piden nada; mezclarlos taparía lo que sí.
- **Una cita vieja sin cerrar** cuenta como vencida hasta 30 días. Después sale del grupo y sigue en Citas.
- **Responsable no necesita columna:** sale de la fuente. La sesión no distingue a los dos dueños (`src/lib/acceso/session.ts:27-37`), así que «Vos» vale para ambos.

#### 4 · Todas

- La lista de hoy (`/api/inbox`), por último mensaje, con buscador y páginas de 40.
- **Filtros a la vista:** «Espera respuesta» y «Atendés vos»; en Jurídico, «Penal». El resto, en «Más filtros»: base, respondieron o no, canal, área y estado de atención, incluidos los detenidos.
- «Espera respuesta» solo: la lista única completa, por quien más esperó y **con quienes no tienen chat** (abren la ficha). Combinada con base, canal, área o respuesta: `/api/inbox?atencion=esperan` como hoy, que ya cruza esos filtros, y arriba el aviso de cuántos no tienen chat.
- **La marca y el filtro dicen lo mismo:** hasta 7 días, «Espera 2 días»; después, «Sin respuesta hace 12 días», que no entra en el filtro.
- No lleva cifra en la pestaña: el total ya está al pie.

#### 5 · Incidencias

Una fila por asunto, agrupadas por categoría y en este orden:

| Categoría | Fuente | Primer paso |
|---|---|---|
| Reclamos de personas | `incidences` abiertas del negocio | Abrir chat |
| Mensajes retenidos | `webhook_quarantine` sin revisar, con `filtroRetenidosDelPerfil` | Abrir el chat si el mensaje ya está guardado; si no, ver la evidencia. Reprocesar solo en Incidencias |
| Archivos sin guardar | `message_attachments` en `pendiente` o `error` | Abrir chat |
| Canal | Envíos `fallido` de las últimas 24 h, **juntados por causa** (`lineaError`), y errores de líneas por QR | Ver los chats de esa causa; «Qué hacer» con el texto de `explicarError` |
| Sistema | Fallas del asistente y audios sin pasar a texto, últimas 24 h | Ir a Salud |
| Detenciones | Vigentes | Es un registro: se muestra al final, con su número, **y no suma** |

- 90 envíos frenados por Meta con la misma causa son **un** asunto con «90 mensajes», no 90 filas.
- Los conflictos de seguimiento no se repiten acá: están en Seguimiento.
- Resolver, descartar y reprocesar siguen en `/incidencias`, con su nota obligatoria. La fila lleva a la pestaña justa y vuelve.
- El cartel de crisis sigue arriba de todo (`src/components/perfiles/marco-perfil.tsx:73-76`). Avisa sin cambiar el orden.

### 3.2 Direcciones

`?grupo=captados|prioritarios|seguimiento|todas|incidencias`. Función pura `leerDireccion(params)`:

| Llega | Se ve |
|---|---|
| Nada | El servidor elige: Prioritarios si su cifra es mayor que cero, si no Captados. Se escribe con `router.replace` |
| Nada, pero sin poder leer Prioritarios | Prioritarios con su aviso de error y «Reintentar». Nunca se salta callado |
| `atencion=esperan` | Todas, con «Espera respuesta» |
| `atencion=piden_persona` | Prioritarios, solo quienes pidieron una persona. Misma lista que cuenta el aviso de Hoy |
| `atencion=tomados` | Todas, con «Atendés vos» |
| `atencion=todas`, `requiere_humano`, `humano_en_curso`, `ia`, `detenidos` | Todas con ese filtro |
| `q`, `base`, `respuesta`, `area` o `canal` sin `grupo` | Todas con esos filtros |
| `grupo=incidencias&causa=<código>` | Los chats de esa causa de envío fallido |
| `grupo=captados&tramo=por-derivar` o `tramo=derivados` | Captados, solo ese tramo. La cifra de la pestaña sigue siendo la del grupo; arriba de la lista, «3 por derivar» y «Ver todos». Un tramo desconocido, o en otro grupo, se ignora |
| `/hoy/responder?perfil=X` | Redirige a Todas con «Espera respuesta» y conserva `volver` |
| `/conversaciones?perfil=X&grupo=captados` | Captados |
| `…grupo=posibles`, `escribieron` o `piden` | Prioritarios |
| `…grupo=agendaron` | Seguimiento |
| `…grupo=hablando` | Todas |
| `/conversaciones?perfil=X` | La regla de «Nada» |

**`?panel=ficha|derivar`** acompaña a un chat abierto o a la ficha suelta (`/ficha/ID`). El contrato lo fija 4-0:

- `leerPanel(params)` devuelve `"ficha"`, `"derivar"` o `null`, y `sinPanel(dirección)` lo saca.
- `<FichaSection … panelInicial={"derivar" | null} />`. 4-0 suma la propiedad, opcional y sin efecto; 4D la pasa desde el chat; 5B la implementa y la pasa también desde la ficha suelta.
- **Lo saca quien lo usó, después de abrir:** el chat, si era `ficha`; el panel de derivar, si era `derivar`. Así no se pierde si la ficha tarda en cargar.

**La cifra «Esperan» del inicio** no cambia de cuenta ni de enlace: `enlaceEsperan` sigue dando `/hoy/responder`, que ahora redirige. No hay que tocar sus once usos.

### 3.3 Servidor

`GET /api/chats/grupos`, con `requireSession` y `perfilActivoApi` como `/api/inbox`.

| Pedido | Devuelve |
|---|---|
| `?perfil=&conteos=1&penal=` | `{ perfil, conteos: { captados, prioritarios, seguimiento, incidencias }, proximos }`; cada conteo, número o `null` |
| `?perfil=&grupo=&tramo=&pagina=&q=&penal=1&motivo=&causa=` | `{ perfil, grupo, total, pagina, paginas, filas, sinLeer }` |
| `?perfil=&grupo=auto` | Lo mismo, con el grupo que eligió |
| `?perfil=&grupo=esperan` | La lista única completa, para el filtro de Todas |

```ts
// src/lib/chats/tipos.ts
export type GrupoChats = "captados" | "prioritarios" | "seguimiento" | "todas" | "incidencias";
export interface FilaGrupo {
  clave: string;                       // única en el grupo
  contactId: string | null;
  conversationId: string | null;       // null: la fila abre la ficha
  oportunidadId: string | null;
  nombre: string;
  detalle: string | null;              // último mensaje, texto del compromiso o evidencia
  motivo: string;
  tramo: string | null;                // "Por derivar", "Vencidos", "Mensajes retenidos"…
  desde: string | null;                // ISO: antigüedad
  vence: string | null;                // ISO: solo Seguimiento
  responsable: "vos" | "profesional" | "asistente" | null;
  atiende: "vos" | "asistente" | null;
  penal: boolean;
  cantidad: number | null;             // asuntos juntados por causa
  accion: { texto: string; href: string } | null;   // segunda acción, si la hay
  recordatorioId: string | null;
}
/** Una clave ausente es «no se pidió»; `null`, «no se pudo leer». */
export interface ResumenDeGrupos {
  perfil: SlugPerfil;
  captados?: { total: number; sinDerivar: number; sinDerivarMas24h: number; sinDerivarDesde: string | null } | null;
  prioritarios?: { total: number; desde: string | null; proximos: { clave: string; href: string }[] } | null;  // los 2 primeros
  seguimiento?: { total: number } | null;
  incidencias?: { total: number } | null;
}
```

- **`resumenDeGrupos(perfil, grupos)`** lee solo los grupos que se le piden. La portada del plano 03 pide Captados y Prioritarios, que guardan 20 s; `conteos=1` pide los cuatro. **Los dos usan esta función:** no hay otra cuenta.
- `sinDerivar` es el largo del tramo «Por derivar». Las 24 horas se cuentan desde `captured_at`; sin esa fecha, suma en `sinDerivar` y no en `sinDerivarMas24h`.
- `proximos` lleva la dirección del chat o, si no tiene, la de la ficha. Es lo que abre «Siguiente», también cuando el grupo a la vista es otro.

- **Una función por grupo** devuelve la lista completa. La cifra es `filas.length`; la página es un recorte.
- **Memoria:** Captados y Prioritarios guardan 20 s con `crearMemoriaCorta(…, { deCifras: true })`, que ya se vacía al responder, derivar o tomar un chat (`conOlvido`). Seguimiento e Incidencias **no guardan nada**: sus rutas (`recordatorios`, `revision`, `appointments`) no la vacían y una fila resuelta seguiría a la vista.
- **Cifra del grupo abierto:** sale siempre del `total` de su lista, no del conteo de cada minuto. Después de cualquier acción se piden los conteos de nuevo.
- **Topes con error, no con recorte:** más de 2.000 filas en un grupo devuelve `null` y la pestaña muestra «—».
- **Si falla una fuente** de Seguimiento o Incidencias, las otras se muestran, `sinLeer` nombra la que falta y la cifra queda en «—». Prioritarios necesita la lista única: sin ella, error y «Reintentar».
- Buscar dentro de un grupo se resuelve sobre la lista ya leída, por nombre o teléfono. El teléfono se compara en el servidor y no viaja en la fila.
- La respuesta repite `perfil`; la pantalla descarta la que no sea del negocio abierto.
- `/api/inbox` no se modifica.

**Costo:** Captados y Prioritarios leen decenas de filas con índices que ya existen (`0619`, `0681`, `0701`). Los conteos se piden al abrir, después de cada acción y cada 60 s. La lista usa el ritmo de hoy (15, 30 y 60 s, quieta con la pestaña oculta).

### 3.4 Pantalla

Patrón único: bandeja con detalle al lado. Sin tarjetas de cifras, sin gráficos.

```
Computadora (1280 px o más)
┌ Lista 320 ─────────────────┬ Chat ───────────────────────┬ Ficha 320 ───┐
│ [Buscar nombre o teléfono] │ Ana P.   Atendés vos [Ficha]│ Qué busca    │
│ Captados │Priorit. │Seguim.│ ─────────────────────────── │ Próxima acc. │
│    27    │  4  ◄   │   6   │  mensajes                   │ Derivar      │
│    Todas     │ Incidencias 2│                            │ Resultado    │
│ ── filas del grupo ─────── │ [Escribí un mensaje] Enviar │              │
└────────────────────────────┴─────────────────────────────┴──────────────┘
```

- **Los cinco grupos, siempre a la vista y sin deslizar:** tres arriba (Captados, Prioritarios, Seguimiento) y dos abajo (Todas, Incidencias), que se leen en el orden pedido. Nombre completo de 14 px y cifra; cada celda, 44 px de alto como mínimo. Es **el mismo dibujo en computadora y en celular**: unos 100 px en 320 y 120 px de ancho por celda en 360. La fila de botones de hoy se desliza de costado y esconde lo del final.
- **Alto útil:** en Marketing, Coberturas y Autos el marco descuenta 17rem fijos (`src/app/panel/marketing/chats/layout.tsx:14`) y en una notebook deja muy poca lista. Pasa a ocupar el alto que sobra (`flex-1 min-h-0`; `.lienzo-contenido:has(.marco-inbox)` ya es una columna flexible, `panel-base.css:3224`). **Criterio: cinco filas enteras a 1366 × 768 en los cuatro negocios.**
- **En celular** la lista ocupa la pantalla y el chat la reemplaza.
- **Anchos:** hoy la lista mide 416 px desde 1280 y deja 374 px al chat en una notebook de 1366 con el menú abierto. Pasa a `xl:w-80 2xl:w-96`: quedan unos 470 px.
- **Fila:** nombre y hora; detalle en un renglón; motivo con antigüedad. Un ícono con texto oculto dice quién atiende. El color de acento marca solo la fila abierta.
- **La fila es un enlace** si tiene una sola acción. Con segunda acción («Derivar», «Hecho»), el enlace es el nombre con área extendida y el botón va aparte (guía §7).
- **Volver:** la dirección conserva grupo, filtros, búsqueda y página. `panel` se usa una vez y se quita: ni la lista ni «Volver» lo arrastran a otro chat. La posición de la lista se guarda por negocio y grupo en `sessionStorage` y se repone al volver, porque algunos navegadores la pierden cuando la lista se oculta en celular.
- **«Siguiente»** (barra del celular, plano 03): el marco de la lista lleva `data-accion-pantalla="Siguiente"` y `data-accion-href` con el primero de `proximos` que no sea el chat abierto. Sin prioritarios, no lleva la marca. `data-atajo-nuevo` no se usa acá: queda solo para crear.
- **Cambiar de negocio** vuelve a montar la lista (`key={perfil}`) y corta el pedido en curso.
- **Vacíos**, cada uno con su salida:

| Grupo | Texto |
|---|---|
| Captados | «Todavía no hay captados en este negocio. Cuando alguien acepte el contacto, aparece acá.» |
| Prioritarios | «Nadie te necesita ahora.» y «Ver Seguimiento» si hay algo; si no, «Ver Todas» |
| Seguimiento | «No tenés nada anotado. Desde un chat podés anotar un recordatorio.» |
| Todas con filtros | «No hay chats con estos filtros» y «Sacar filtros» |
| Incidencias | «No hay nada para resolver.» |

- **Teclado:** los grupos son enlaces con `aria-current`; Tab entra a la lista; Intro abre; en celular, abrir un chat lleva el foco a su título y volver lo devuelve a la fila.
- **Estilos:** solo clases con los `--e-*`. Ninguna hoja nueva.

### 3.5 Ventana de 24 horas cerrada

En la línea oficial, el editor de texto se reemplaza por esto, ya abierto:

```
Pasaron más de 24 horas desde su último mensaje.
WhatsApp solo deja mandar una plantilla aprobada. Si contesta, escribís libre.

Así le llega:  ┌ Hola Ana, ¿cómo estás? ┐
Sale por «VITA Civil».                    Otras plantillas ▾

[ Enviar y seguir yo ]   [ Enviar y que siga el asistente ]
```

- **«Otras plantillas»** despliega en el lugar la lista de hoy, con sus variables y la vista previa en vivo.
- **Botones:** los dos del mismo tamaño y uno al lado del otro; en celular, apilados. Primario: «Enviar y seguir yo», que es lo que pasa hoy. Si falta una variable, se dice cuál.
- **Al enviar no hay segundo diálogo:** la vista previa y el nombre del botón ya son la confirmación. El servidor sigue exigiendo `confirmar: true` y comprueba todo de nuevo.
- **El borrador de texto no se pierde:** queda plegado como «Tenés un texto guardado para cuando conteste».
- **Línea por QR, Instagram, Facebook y ventana sin comprobar:** como hoy.
- **La ficha** conserva el botón y el diálogo, con los dos botones nuevos adentro.

**Cuando todavía no hay saludo corto aprobado.** Es lo esperable hoy; no se pudo comprobar en Meta.

1. Se muestra la plantilla que ya eligió como «Reapertura» o, si no hay, la primera aprobada para reabrir, con su vista previa. Se puede enviar igual.
2. Abajo, una línea: «Todavía no hay un saludo corto aprobado. Ver la propuesta». Abre Plantillas en esa fila.
3. Sin ninguna plantilla aprobada: el motivo y el botón «Ir a Plantillas». Los botones de enviar no se muestran.

**Propuesta para que el dueño la mande a aprobar** (no se envía sola):

| Nombre | Texto | Categoría | Variable |
|---|---|---|---|
| `jur_saludo_corto`, `cob_saludo_corto`, `autos_saludo_corto`, `mkt_saludo_corto` | «Hola {{1}}, ¿cómo estás?» | MARKETING | `{{1}}`: primer nombre |
| Repuesto: los mismos con `_b` | «Hola {{1}}, ¿cómo estás? Te escribo de {{2}} para retomar tu consulta.» | MARKETING | `{{2}}`: marca del negocio (`perfil.marca`) |

- Se agregan a `PLANTILLAS_PROPUESTAS` con `proposito: "reapertura"`, sin botones.
- Las fuentes del repuesto se fijan por nombre: `["contacto.nombre", "perfil.marca"]`. Sin eso, la segunda variable se completa con el nombre de quien presenta (`fuentesPropuestas` en `src/lib/chat/reapertura.ts`).
- **Por qué el repuesto:** Meta rechaza textos con muchas variables para su largo ([revisión de plantillas](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-review/)). El corto queda en el límite de la regla práctica de Twilio, una variable cada tres palabras fijas ([Twilio](https://jp.twilio.com:443/docs/content/using-variables-with-content-api)). Ninguna empieza ni termina con variable.
- **Por qué MARKETING:** un saludo sin trámite de por medio no califica como aviso de servicio. Le aplica el freno 131049 de Meta (orden 23).
- Hoy «Enviar plantillas a Meta» manda **todas** las propuestas que falten del negocio (`src/components/plantillas/enviar-propuestas.tsx:33-57`). Se suma `nombres` opcional al pedido para mandar solo el saludo, con su confirmación.
- **Cuando esté aprobada** se elige sola en el chat: primero la que el dueño marcó para «Reapertura»; después, la que termina en `_saludo_corto` o `_saludo_corto_b`; después, el orden actual. No hay que configurar nada.

### 3.6 Quién sigue

**Una sola decisión, al enviar.** `conversations.ai_enabled` ya es lo único que mira la recepción para saber si contesta el asistente (`src/lib/inbound.ts:499-520`). La elección lo deja puesto; cuando llega la respuesta no se decide nada más.

| Elección | Qué hace el servidor | Cuando contesta |
|---|---|---|
| «Enviar y seguir yo» | Lo de hoy: `claim_manual_send` antes de Meta | El asistente espera. La persona sube a Prioritarios con «Te contestó: lo atendés vos» |
| «Enviar y que siga el asistente» | 1) `claim_manual_send`, para que nada salga encima. 2) Envía. 3) Solo con el sí de Meta: `cambiarAtencionDelChat(…, "ia")` y, si `attention_state` era `requiere_humano` o `humano_en_curso`, pasa a `ia`. 4) Mira si contestó en esos segundos (abajo) | Contesta el asistente con las compuertas de siempre |

- **Si contesta mientras sale la plantilla.** Hoy la plantilla se guarda con la hora posterior a la respuesta de Meta: un mensaje que entró en el medio queda «antes» y nadie lo contesta. Entonces:
  - La hora de la plantilla se toma **antes** de llamar a Meta y se usa como `created_at` y `delivery_status_at`. Vale para las dos elecciones.
  - Se anota el instante en que se encendió el asistente. Si el último mensaje es de la persona y es **anterior** a ese instante, entró con el chat tomado: se llama a `rescatarConversacion(id, ahora, { minMin: 0, maxMin: 23 * 60 })`. Si es posterior, lo atiende la recepción y no se rescata.
  - Contra la doble contestación quedan las guardas que ya existen: la reserva `turn_rescue_at` (`src/lib/ai-agent/rescate.ts:113-120`) y la relectura antes de enviar, que frena si ya salió otra respuesta (`src/lib/ai-agent/agent.ts:902-904`).
- **Frenado por el entorno.** En la preview, el candado de la ola 1 contesta «No salió: estás en la preview». **No es un sí de Meta:** cuenta como «seguro que no salió», no enciende el asistente, no guarda la elección y el chat vuelve a como estaba. La pantalla muestra ese motivo.
- **Fallas:** si es seguro que no salió, el chat vuelve a como estaba (`devolverBot`, ya existe). Si no se sabe, queda con la persona. Si salió pero no se pudo devolver al asistente, se avisa: «Salió, pero el chat quedó con vos».
- **Se guarda** en `messages.metadata.quien_sigue` (`persona` o `asistente`) y en el registro `ops_change_log` de esa salida. Funciona sin migración.
- **Se ve** debajo de la plantilla en el hilo: «Elegiste: seguís vos» o «Elegiste: sigue el asistente».
- **Cuándo no se ofrece el asistente.** El botón queda visible, sin efecto y con el motivo al lado. Función pura `puedeSeguirElAsistente`:

| Motivo | Texto |
|---|---|
| Captado: lo posterior va siempre a una persona (`inbound.ts:450-480`). **Salvo Marketing con `sale_stage` en `presupuesto_pedido` o `presupuesto_enviado`**, donde el asistente sí contesta (`inbound.ts:424-427`) | «Ya está captado: sus mensajes los atendés vos» |
| Contacto detenido, reclamo o crisis abierta | «Este chat lo tiene que atender una persona» |
| Asistente apagado o sin configurar en el negocio | «El asistente de este negocio está apagado» |
| Pausa general de respuestas | «Las respuestas automáticas están en pausa» |
| La línea no responde con el asistente | «Por esta línea no contesta el asistente» |

  El GET trae el motivo; el POST lo vuelve a comprobar y, si cambió, no envía.

- **Si él escribe mientras atiende el asistente,** el asistente se pausa antes de que salga el mensaje (`src/lib/messaging.ts:186`). Ya funciona; se fija con una prueba.
- **Quién atiende, siempre a la vista:** pastilla en la cabecera, ícono en la fila y el interruptor en el editor. Un solo vocabulario: «Atendés vos» y «Atiende el asistente».

**Una excepción que hoy lo rompe, en Marketing.** Con un presupuesto listo, el próximo mensaje de la persona lo envía y enciende el asistente aunque el chat sea de una persona (`src/lib/inbound.ts:417-422`, `src/lib/marketing/presupuestos.ts:424-427`). Es una regla del 21/10; la decisión nueva la reemplaza en una parte:

- El presupuesto **sale igual**: él lo cargó para eso.
- El asistente **no se enciende si el chat lo tiene una persona**, haya sido antes o después de cargar el presupuesto. «Lo tiene una persona» es `ai_enabled = false` con `human_takeover_at` cargado. La pausa que pone la captación no carga esa hora (`src/lib/captacion/index.ts:338-350`): ese camino sigue como hoy y el asistente retoma la venta.
- Para que la hora diga la verdad, devolver el chat al asistente la **vacía** (`src/lib/atencion/chat.ts` y `toggle-ai`). Los otros caminos que encienden no se tocan: si quedara una hora vieja, el chat queda con la persona, que es el lado seguro.
- Se aplica adentro de `enviarDocumento`, por donde pasan el mensaje entrante, el botón, los programados y la recuperación, con una actualización condicionada: así tampoco pisa una toma hecha mientras salía el documento.
- No toca entrenamiento, prompts ni configuración (orden 32).

**Otro camino que enciende y no cambia:** al darse por perdido, el chat vuelve al asistente aunque estuviera tomado (`src/lib/opportunities.ts:209-216`, orden del 13/11). Se fija con una prueba para que nadie lo «arregle».

### 3.7 Que un mensaje a mano no salga dos veces

El borrador guardado ya avisa cuando un envío quedó en duda. Falta que el servidor lo impida.

1. El editor crea una clave por intento y la guarda con el borrador. Reintentar **el mismo texto y el mismo adjunto** usa la misma clave; cambiar algo crea otra.
2. El servidor valida el pedido, `revisarTextoLibre` y la detención (`manualContactCheck`), y **recién ahí** reserva la clave en `chat_envios_manuales`. Un rechazo previo no deja la clave trabada.
3. Si la clave ya existe:

| Estado | Qué hace |
|---|---|
| `enviado` | No manda. Responde que ya salió y el editor se limpia |
| `reservado` hace menos de 2 minutos | No manda: «Se está enviando» |
| `no_salio` | Se puede reintentar: pasa a `reservado` con una actualización condicionada, así solo uno gana |
| `dudoso`, o `reservado` más viejo | No manda: «No sabemos si salió. Mirá el chat». Ofrece «Mandar de nuevo», que crea otra clave |

**Qué deja cada resultado:**

| Resultado del envío | Estado |
|---|---|
| Salió, o salió y no se pudo guardar (`MensajeEnviadoSinRegistroError`) | `enviado` |
| Canal sin envío (`CanalSinEnvioError`), o rechazo de Meta con `certainNotSent` de `classifySendFailure` | `no_salio` |
| Frenado por el entorno (preview): la respuesta simulada de la ola 1 | `no_salio`, con «No salió: estás en la preview». Nunca `enviado` |
| Corte, tiempo agotado o cualquier otro error, incluida la falla al pausar el chat | `dudoso` |

Ante la duda se elige `dudoso`: molesta con un toque más, pero no duplica. `messaging.ts` no se toca.

**Migración `docs/ejecucion-plan-2512/migraciones/0734_chat_envios_manuales.sql`.** Va en esa carpeta y no en `supabase/` hasta que el dueño dé el OK para aplicarla (`LEEME.md` de ahí); las pruebas de integración ya la leen. Repetible, con RLS, sin permisos públicos y sin borrados:

```sql
set lock_timeout = '5s';
create table if not exists public.chat_envios_manuales (
  id uuid primary key default gen_random_uuid(),
  rubro_id uuid not null references public.rubros(id),
  conversation_id uuid not null references public.conversations(id),
  clave text not null check (char_length(clave) between 16 and 80),
  estado text not null default 'reservado' check (estado in ('reservado','enviado','no_salio','dudoso')),
  message_id uuid references public.messages(id),
  creado_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now()
);
create unique index if not exists chat_envios_manuales_clave on public.chat_envios_manuales (conversation_id, clave);
alter table public.chat_envios_manuales enable row level security;
revoke all on public.chat_envios_manuales from anon, authenticated;
-- + disparador prevent_hard_delete() (0106), con el mismo bloque «si no existe» de la 0718
```

No guarda el texto ni el teléfono. **Sin la tabla aplicada**, `esTablaFaltante` devuelve al camino de hoy: envía y avisa si quedó en duda. Las plantillas conservan su reserva actual (`reservarEnvio`).

**Vuelta atrás:** revertir el código alcanza; la tabla queda sin uso.

### 3.8 Rubros separados

- El grupo se arma con el `rubro_id` del negocio pedido y sus áreas (`AREAS_DE_PERFIL`).
- Cada ruta del chat comprueba que la conversación sea del negocio indicado, en una sola función, `chatDelPerfil`.
- **El negocio viaja en el pedido, nunca se toma de la cookie:** con VITA en una pestaña y Marketing en otra, la cookie dice el último abierto y cortaría el trabajo. El hilo y el saludo lo mandan siempre, calculado del área del contacto (`perfilDeArea`). Mientras la ficha (plano 05) no lo mande, un pedido sin negocio sigue como hoy; el 05 lo suma y se vuelve obligatorio.
- Civil y Penal comparten grupos y línea; «Penal» es un filtro que sirve en los cinco.

## 4. Lotes

**4-0 va primero.** Con eso, 4A, 4B, 4C, 4D y 4E corren a la vez. 4F y 4G cierran. Ningún archivo está en dos lotes de este plano.

| Lote | Objetivo | Depende de | Tamaño |
|---|---|---|---|
| 4-0 Contrato | Tipos, direcciones, regla de quién sigue y negocio del chat | — | Chico |
| 4A Lectura | Los grupos en el servidor | 4-0 | Grande |
| 4B Lista | La pantalla de los cinco grupos | 4-0 | Grande |
| 4C Reapertura | Saludo corto y quién sigue | 4-0 y el entorno de la ola 1 | Mediano |
| 4D Hilo | Editor, clave de envío y volver | 4-0 y el entorno de la ola 1 | Mediano |
| 4E Presupuesto | Respetar el chat tomado | 4-0 y la recepción de la ola 1 integrada | Mediano |
| 4F Redirecciones | Direcciones viejas | 4A y 4B | Chico |
| 4G Recorridos | Navegador, PC y celular | Todos, y el laboratorio de la ola 1 | Mediano |

### Orden de construcción

Es el mismo en los planos 03, 04 y 05.

| Paso | Qué | Espera |
|---|---|---|
| 0 | Ola 1 integrada: recepción, Jarvis, entorno, velocidad, ingreso, cerebro-memoria y laboratorio | — |
| 1 | 4-0 y 5-0, a la vez | — |
| 2 | 4A, 4B, 4C, 4D, 4E y 5A, a la vez | 4C y 4D, entorno; 4E, recepción; 5A, Jarvis y la entrega de la sesión de errores |
| 3 | 5B, 5C, 5D, 5E, 5F y 4F, a la vez | 5B: 4C, 4D y 5A · 5C y 5D: 5A · 5E: 5A y 4E · 5F: 5A y 4A · 4F: 4A y 4B |
| 4 | 4G y después 5G. En paralelo, 3-0 | 3-0: 4-0, 4B y 4F |
| 5 | 3A y 3E, a la vez | 3A: 4A y 5D |
| 6 | 3C y 3D, a la vez | 3C: 3A · 3D: 3E y 5F |
| 7 | 3B | 3A, 3C, 3D y 3E |
| 8 | 3F | 3B, 3E, 5C y 5D |
| 9 | 3G | Todos |

### 4-0 · Contrato

- **Archivos:** `src/lib/chats/tipos.ts`, `src/lib/chats/direccion.ts`, `src/lib/chat/quien-sigue.ts`, `src/lib/chat/chat-del-perfil.ts`, `tests/unitarias/etapa4-contrato.test.ts` (nuevos), `src/components/ficha/ficha-section.tsx` (solo la propiedad `panelInicial`; después es de 5B) y `tests/unitarias/{cifras-revision-0612,rendimiento-1112-noche,reapertura-plantilla,hilo-ventana-atencion-2512,chats-y-ficha-2412}.test.ts`.
- **Hace:** los tipos de 3.3; `ORDEN_GRUPOS`; `leerDireccion` y `armarDireccion`, con `tramo`; `leerPanel` y `sinPanel`; `puedeSeguirElAsistente` y `leerQuienSigue`; y `chatDelPerfil(conversationId, perfil | null): Promise<{ ok: true } | { ok: false; status: 400 | 404 | 500; error: string }>`, que usan 4C y 4D.
- **Separa las pruebas cruzadas.** Esas cinco miran archivos de varios lotes a la vez. Sin cambiar qué comprueban, sus aserciones se mudan a `etapa4-previas-{lista,reapertura,hilo,ficha}.test.ts`, una por lote (la de la ficha es del plano 05, lote 5B); en el original queda lo que no toca nadie. Desde ahí cada lote ajusta solo la suya.
- **Prueba:** cada renglón de la tabla 3.2, incluidos los dos tramos, uno desconocido y un tramo en otro grupo; `panel` se lee y se saca sin perder el resto; el orden congelado; los cinco motivos y su precedencia; un valor desconocido de `quien_sigue` se rechaza; un chat de otro negocio da 404.

### 4A · Lectura

- **Archivos:** `src/lib/chats/captados.ts`, `prioritarios.ts`, `seguimiento.ts`, `incidencias.ts` y `servidor.ts` (nuevos, en `src/lib/chats/`), `src/app/api/chats/grupos/route.ts` (nuevo), `src/lib/hoy/colas.ts` (solo exportar `turnosDelBotDesde`), `src/lib/recordatorios/servidor.ts` (sumar `recordatoriosPendientesDelPerfil`), `src/lib/salud/fallas.ts` (sumar una lectura que devuelva `null` si falla, sin cambiar la actual), `tests/unitarias/etapa4-grupos-*.test.ts`, `tests/integracion/chats-grupos.int.test.ts` (nuevos).
- **Prueba:** cada condición de 3.1 por separado; sin repetidos; el silencio a propósito no entra a Prioritarios; 90 fallas iguales son un asunto; fuente caída da `null`, nunca cero. De integración: por cada negocio, `conteos` es igual al `total` y a la suma de las páginas; una fila de un negocio nunca sale en otro; contestar saca a la persona en la siguiente lectura.

- **Exporta** `resumenDeGrupos(perfil, grupos)` (3.3), que usan `conteos=1` y el lote 3A. **Prueba:** pedir dos grupos no lee los otros dos; `sinDerivar` es igual al total de `tramo=por-derivar`; con 10 sin derivar y uno solo de ayer, `sinDerivarMas24h` es 1; una fuente caída da `null` en su grupo y no toca al otro.

### 4B · Lista

- **Archivos:** `src/components/inbox/conversation-list.tsx`, `src/components/chats/**` (nuevo), los cuatro `layout.tsx` y `page.tsx` de la lista (`src/app/(dashboard)/inbox/` y `src/app/panel/{marketing,coberturas_medicas,agencia_0km}/chats/`), `src/lib/inbox/vista-inicial.ts`, `src/app/chats-campanas.css` (solo si sobra algo del encabezado viejo), `tests/unitarias/etapa4-lista.test.ts` (nuevo), `etapa4-previas-lista`, `pantallas-1112`, `hoy-piden-persona-1912`, `linea-unica-juridico` y `diseno-emil-1112` (estas, `.test.ts` en `tests/unitarias/`).
- **Hace:** 3.4. En `vista-inicial.ts` queda `esVistaDeLaListaUnica`, que usa la API, y sale `ATENCION_INICIAL`. `conversation-list.tsx` queda como contenedor y el dibujo se parte en `grupos.tsx`, `fila.tsx`, `lista-grupo.tsx` y `filtros-todas.tsx`.
- **Prueba:** los cinco grupos en orden en los cuatro negocios; `null` se ve «—»; respuesta de otro negocio descartada; ninguna fila con un botón dentro de un enlace; `tramo=por-derivar` muestra esas filas y solo esas; la marca «Siguiente» apunta al primer prioritario aunque el grupo abierto sea Captados, saltea el chat abierto y no está si no hay nadie. Las pruebas viejas que miran el texto del archivo se pasan a mirar la conducta nueva, **sin sacar ninguna**. `diseno-guardas` no sube.
- **Cuidado:** `chats-campanas.css` la importan también las pantallas de campañas (ola 1). Esa hoja no se achica en este lote si toca algo de ellas.

### 4C · Reapertura y quién sigue

- **Archivos:** `src/components/chat/reabrir-con-plantilla.tsx`, `src/components/chat/reabrir.css`, `src/components/chat/saludo-en-el-chat.tsx` (nuevo), `src/lib/chat/reapertura.ts`, `src/lib/chat/reapertura-servidor.ts`, `src/app/api/conversations/[id]/plantilla/route.ts`, `src/lib/plantillas/propuestas.ts`, `src/app/api/plantillas/enviar-a-meta/route.ts`, `src/components/plantillas/enviar-propuestas.tsx`, `tests/unitarias/etapa4-quien-sigue.test.ts` (nuevo), `etapa4-previas-reapertura`, `reapertura-orden` y `arreglos-0612-plantillas-integracion` (`.test.ts` en `tests/unitarias/`).
- **Contrato con 4D:** `<SaludoEnElChat conversationId perfil alEnviar={({ quienSigue, incierto }) => …} />`.
- **Contrato con la ficha:** `<ReabrirConPlantilla conversationId perfil? variante="ficha" />`. Se suma `perfil`, opcional, y viaja en el GET y en el POST de la plantilla. Sin él, como hoy; lo pasa 5B. `ficha-actions.tsx` es del plano 05.
- **Prueba (con Meta simulada):** frenado por el entorno, el asistente no se enciende, no queda elección guardada y el chat sigue como estaba; con `perfil` de otro negocio, 404; seguir yo deja el asistente apagado; seguir el asistente lo enciende **solo** después del sí de Meta; si Meta rechaza, queda como estaba; si se corta, queda con la persona; captado no deja elegir asistente aunque el pedido venga armado a mano, y en Marketing con presupuesto pedido sí; dos clics mandan una; la elección queda en el mensaje; la respuesta que entra **antes** de guardar la plantilla y la que entra **justo después** de encender reciben una sola contestación; `{{2}}` del repuesto sale con la marca. Las comprobaciones de orden del 06/12 siguen valiendo.

### 4D · Hilo y envío a mano

- **Archivos:** `src/components/inbox/conversation-thread.tsx`, `src/components/inbox/hilo-chat.tsx`, las cuatro páginas del chat abierto (`src/app/(dashboard)/inbox/[id]/page.tsx` y `src/app/panel/{marketing,coberturas_medicas,agencia_0km}/chats/[id]/page.tsx`), `src/lib/inbox/borrador-chat.ts`, `src/app/api/conversations/[id]/messages/route.ts`, `src/lib/chat/envio-unico.ts`, `src/lib/chat/envio-unico-servidor.ts` (nuevos), `docs/ejecucion-plan-2512/migraciones/0734_chat_envios_manuales.sql` (nuevo), `tests/unitarias/etapa4-envio-unico.test.ts`, `tests/integracion/chat-envio-unico.int.test.ts` (nuevos), `etapa4-previas-hilo`, `borrador-chat`, `ventana-24h`, `chat-marco`, `hilo-comportamiento-2512` y `canal-sin-envio` (`.test.ts` en `tests/unitarias/`), y de integración `intervencion-humana` y `estados-entrega`.
- **Hace:** muestra `SaludoEnElChat` cuando la ventana está cerrada; `?panel=ficha|derivar` abre la ficha (en celular, encima) y le pasa `panelInicial`; 3.7; el rótulo de quién siguió; foco al abrir y volver en celular.
- **Prueba:** frenado por el entorno queda `no_salio` y el texto sigue en el editor; dos pestañas con negocios distintos siguen leyendo, escribiendo y mandando plantillas, cada una en el suyo; misma clave en paralelo manda una; `no_salio` reintenta; vieja reservada no manda sola; sin la tabla, conducta de hoy; escribir con el asistente encendido lo apaga antes de enviar. La migración corre dos veces en base limpia sin error y rechaza el borrado.

### 4E · Presupuesto y chat tomado

- **Archivos:** `src/lib/marketing/presupuestos.ts`, `src/lib/inbound.ts` (solo el bloque de Marketing, 417 a 428), `src/lib/atencion/chat.ts`, `src/app/api/conversations/[id]/toggle-ai/route.ts`, `tests/unitarias/etapa4-presupuesto-chat-tomado.test.ts` (nuevo), `ventas-marketing-falla-base`, `presupuesto-reserva-envio`, `toggle-ai-rubro` y `bot-se-calla-falla-base` (`.test.ts` en `tests/unitarias/`).
- **Hace:** `entregarPresupuestoPendiente` devuelve `{ entregado, sigueElAsistente }`. El texto del botón de Presupuestos dice con quién quedó el chat.
- **Prueba:** tomado antes o después de cargar el presupuesto, sale y sigue la persona; tomado mientras salía el documento, ídem; pausado por la captación, sigue el asistente; tomado, devuelto y pausado por la captación, sigue el asistente; dado por perdido, vuelve al asistente.
- **Cuidado:** `inbound.ts` es de la recepción de la ola 1. No se empieza hasta que esté integrada.

### 4F · Direcciones viejas

- **Archivos:** `src/app/hoy/responder/page.tsx`, `src/app/conversaciones/page.tsx`, `src/archivo/chats/**` y `tests/unitarias/etapa4-redirecciones.test.ts` (nuevos), `tests/unitarias/cifras-unicas.test.ts` (pide que la página lea la lista; ahora la lee el grupo). `src/app/conversaciones/loading.tsx` no se toca.
- **Hace:** redirige según 3.2 conservando `perfil` y `volver`. Lo que se retira se archiva en `src/archivo/chats/`.
- **Pide al plano 03, dueño de `src/lib/menu.ts`:** sacar las pestañas «Activos» e «Incidencias» de Chats y renombrar «Prioritarios» de Marketing. Hasta entonces las pestañas siguen y redirigen: nada se rompe.

### 4G · Recorridos

- **Archivos:** `tests/laboratorio/recorridos/chats-grupos.cjs`, `tests/laboratorio/sembrar-chats.sql`, `docs/ejecucion-plan-2512/etapa4/{ENTREGA,INFORME,MIGRACIONES}.md` (nuevos). Los documentos se comparten con el plano 05: cada uno escribe su sección, este primero.
- **Hace:** los casos de la sección 5, en 1440 × 900, 1366 × 768 y 390 × 844. Los datos nuevos son inventados.

## 5. Pruebas de aceptación

| # | Caso | Se acepta si |
|---|---|---|
| 1 | Los cuatro negocios, uno por uno | Mismo orden de grupos; cada cifra es igual a la cantidad de filas |
| 2 | En el laboratorio se cambia un dato: una persona pide hablar con alguien | Cifra y fila de Prioritarios cambian juntas; al contestarle, bajan juntas |
| 3 | Un captado ya derivado | Sigue en Captados, en «Derivados» |
| 4 | Un captado derivado vuelve a escribir | Está en Captados y, además, en Prioritarios con su motivo |
| 5 | Desde el inicio y desde el menú, en celular | Se llega a un chat pendiente en dos toques |
| 6 | Filtro Penal y búsqueda, abrir un chat, escribir sin enviar, ver la ficha, volver, reabrir | Siguen grupo, filtros, página, posición y texto |
| 7 | Con un chat de VITA abierto y borrador, pasar a Compara Tu Obra Social | Ni filas, ni filtros, ni borrador de VITA; tampoco con la respuesta anterior demorada 5 s |
| 8 | Ventana cerrada en la línea oficial | No se puede escribir libre; hay motivo, vista previa y solo plantillas de esa línea y ese negocio |
| 9 | «Enviar y seguir yo» y llega respuesta | El asistente no contesta; la persona sube a Prioritarios |
| 10 | «Enviar y que siga el asistente» y llega respuesta | Contesta el asistente una sola vez |
| 11 | La respuesta llega durante el envío del caso 10 | Una sola contestación, no cero ni dos |
| 12 | Captado con ventana cerrada | El botón del asistente dice por qué no se puede |
| 13 | Él escribe mientras atiende el asistente | El asistente se pausa y no sale otra respuesta encima |
| 14 | Presupuesto pendiente en un chat tomado | Sale el documento y el chat sigue siendo suyo |
| 15 | Doble clic, corte de red y reintento | Meta simulada recibe un solo mensaje |
| 16 | Mensaje retenido que ya está guardado | Lo primero es «Abrir chat»; no se ofrece reprocesar |
| 17 | Se cae la lectura de una fuente | «—» y aviso con «Reintentar»; nunca cero ni «no hay nada» |
| 18 | Las direcciones viejas de 3.2 | Llegan a la vista correcta con el mismo negocio |
| 19 | Solo teclado | Se llega a los cinco grupos, una fila y Enviar; foco siempre visible |
| 20 | Celular con teclado abierto, zoom 200 % y nombre de 60 letras | Enviar visible; nada tapado ni cortado; sin desplazamiento de costado |
| 21 | Alguien contestó hace 8 días en un chat tuyo | Sigue en Prioritarios, al final, con su antigüedad |
| 22 | Notebook de 1366 × 768 | Cinco filas enteras a la vista en los cuatro negocios |
| 23 | Movimiento reducido, claro y oscuro | Mismas acciones y contraste AA |
| 24 | «3 sin derivar» desde el inicio | La lista muestra esas 3 y solo esas |
| 25 | En la preview, mandar un texto y una plantilla con «que siga el asistente» | Dice que no salió; no queda como enviado y el asistente no se enciende |

**Condición para avanzar** (página 25): un cliente de ensayo recorre los grupos y la atención completa. La parte de derivación, cierre y cobro se comprueba con el plano 05.

**Lo que el laboratorio no puede probar:** la aprobación real del saludo en Meta y el teclado de un iPhone. Quedan para mirar en la preview, con envíos frenados.

## 6. Riesgos y vuelta atrás

| Riesgo | Qué lo cubre |
|---|---|
| Que el asistente conteste cuando no debe | Se enciende solo con el sí de Meta y pasa por las compuertas de siempre. Ante la duda queda con la persona |
| Que nadie conteste por elegir asistente en un captado | No se ofrece y el servidor lo rechaza |
| Prioritarios se llena de casos viejos | Van en el nivel 3, al final, y salen al contestar, al decidir o a los 30 días |
| Dos pantallas de lo mismo durante la transición | Captados completo, Seguimiento e Incidencias quedan como lugar para resolver; el grupo solo enlaza. Los planos 03 y 05 cierran el menú |
| La preview comparte base con producción | Lo frenado por el entorno nunca se guarda como enviado ni cambia quién atiende |
| La lista tarda más | Los grupos se leen con memoria de 20 s. Si en el laboratorio un grupo pasa de 800 ms con 16.000 contactos, se mide la consulta y recién ahí se usa la 0735 para un índice |
| Pruebas viejas atadas al texto del código | Se listan por lote y se reescriben; no se borra ninguna |

**Vuelta atrás:** cada lote es un commit. Revertir 4B y 4F devuelve la lista anterior y las direcciones siguen. Revertir 4C vuelve a «siempre sigo yo». La 0734 no se deshace.

## 7. Decisiones del dueño

Una sola, y no frena.

| Decisión | Recomendación y valor por defecto |
|---|---|
| ¿Con qué abre Chats? | Con Prioritarios si hay alguien; si no, Captados. El orden no cambia |

**Algo que solo puede hacer él, cuando quiera:** mandar a aprobar los saludos en Meta, desde Plantillas, con un botón. Mientras tanto se usa la plantilla de reapertura que haya.

**Ya decidido, no se pregunta:** el orden de los grupos, que no haya «Sin responder», que los captados derivados sigan visibles, que quien tomó el chat lo mantenga aunque salga un presupuesto, que Civil y Penal compartan línea y que las campañas las maneje él.

## 8. Qué no entra

Derivación, compradores y cobro (plano 05) · menú, dock, barra del celular e inicio (03) · identidad por negocio y modos (06) · Jarvis dentro del chat (02) · mandar mensajes automáticos nuevos · Evolution y celulares.
