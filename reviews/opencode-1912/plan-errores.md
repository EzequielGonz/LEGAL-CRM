# Plan de arreglo: errores de Supabase que hoy se ignoran

Solo leí `/tmp/claude-0/s/941494316386/scratchpad/wt-mkt` (rama en d4c3992f). No edité nada y no toqué la base. Revisé contra el código los sitios ALTA de envíos, recontacto, seguimiento, Wasender y la plata de Marketing: las líneas coinciden.

## 1. Helper común

**No hay ninguno que sirva.** En `src/lib` no aparece `throwOnError`, `sinError`, `leerOLanzar` ni `registrarCambio`. Lo único parecido:
- `src/lib/redes/facebook-pagina.ts:107` tiene un `exigir(slug)` local que hace otra cosa.
- El patrón suelto `for (const r of [...]) if (r.error) throw r.error` (en `laboratorio/servicio.ts:123,360,533` y en `en-vivo.ts:40`).
- Ya existe `src/lib/base/falta-tabla.ts` con `esTablaFaltante()`, que reconoce 42P01 y PGRST205. Ojo: PostgREST nuevo responde PGRST205, no 42P01, así que el arreglo de `campanas.ts:349` tiene que usar esta función y no comparar contra 42P01.

**Propuesta: `src/lib/base/resultado.ts`**, al lado de `falta-tabla.ts`:

```ts
export class FallaDeBase extends Error { constructor(readonly contexto: string, readonly causa: { message?: string; code?: string }) { super(`${contexto}: ${causa.message ?? "error de la base"}`); this.name = "FallaDeBase"; } }
export function exigir<T>(r: { data: T; error: ErrorBase }, contexto: string): T        // lanza si error; null = sin fila
export function contar(r: { count: number | null; error: ErrorBase }, contexto: string): number   // nunca convierte una falla en 0
export function contarSiExiste(r, contexto): number   // tabla faltante (esTablaFaltante) cuenta 0; otra falla lanza
export async function anotar(q: PromiseLike<{ error: ErrorBase }>, contexto: string): Promise<boolean> // bitácoras: console.error, nunca lanza
```

**Por qué el helper y no `.throwOnError()`:** `.throwOnError()` existe en postgrest-js 2.116, la versión instalada. Pero:
- el error que lanza no dice qué se estaba leyendo;
- los clientes falsos que ya usan las pruebas (`{ from: () => ... }`) no lo implementan;
- no deja tratar aparte la tabla faltante.

**Qué hacer ante un error, según el tipo de consulta:**

| Tipo | Ante un error |
|---|---|
| Tope, freno, pausa o conteo | Se frena: «agotado», un motivo de freno, o no pasa la pausa. El detalle dice «no se pudo leer la base, se reintenta en el próximo latido». |
| Lectura que decide si el bot escribe | No se envía (`continue`, `return null` o `registrar('bloqueado')`). |
| Escritura que apaga el bot o cancela un envío | Lanzar, para que el llamador registre el error y se reintente. |
| Escritura después de pagar o de enviar | **Nunca lanzar dentro del `try` cuyo `catch` reencola.** Se reintenta el guardado una vez. Si sigue fallando, queda una marca que no se reintenta sola y un `console.error` con los ids. Nunca se devuelve éxito. Lo mejor es dejar la marca **antes** de pagar o enviar. |
| Leer para después escribir | Lanzar antes de escribir. |
| Bitácora (`ops_change_log`, `admin_notifications`, `opportunity_events`) | `anotar()`. |
| Pantalla o lista | Lanzar y responder 500, nunca una lista vacía. |

**Soporte de pruebas (tanda 0): `tests/unitarias/soporte/base-falsa.ts`.** No coincide con el glob `*.test.ts`, así que no corre como prueba suelta, y `tests/tsconfig.json` ya incluye `unitarias/**`. Trae dos piezas:
- `clienteFalso(reglas)`: un `from(tabla)` encadenable que devuelve `{ data, error, count }` según tabla y método. Sirve para las funciones que reciben `supabase` por parámetro.
- `fetchFalso(t, reglas)`: el mismo truco de `tests/unitarias/campanas-pausa-meta.test.ts:72-84`. Pone las variables de entorno y reemplaza `globalThis.fetch`, porque el cliente de `admin.ts` llama a `fetch` en el momento. Devuelve un 500 `{message, code}` para `/rest/v1/<tabla>` con el método elegido, y para los conteos el encabezado `content-range: */N`. Anota cada pedido, así se puede comprobar «no hubo POST» o «una sola llamada a Graph, Outscraper o Gemini».

La tanda 0 se cierra con `tests/unitarias/base-resultado.test.ts`: `exigir`, `contar` y `contarSiExiste` con PGRST205 frente a XX000, y que `anotar` no lance.

## 2. Tandas (como mucho 8 archivos de código cada una)

### T1 · Envíos: topes y frenos de línea
**ALTA**
- `src/lib/wasender/campanas.ts:319, 341, 349, 395, 417`
- `src/lib/campaigns.ts:260, 337`
- `src/lib/seguimiento/segundo-intento-motor.ts:188, 208`
- `src/lib/profiles.ts:165`
- `src/lib/messaging.ts:250`

**MEDIA que se suman**
- `campaigns.ts:178, 422, 621, 622, 663, 667, 763, 789`
- `segundo-intento-motor.ts:227`
- `src/lib/whatsapp/calidad-servidor.ts:72`
- `src/lib/wasender/equivalencias.ts:67, 91`
- `src/lib/cerebro/manos/campanas-servidor.ts:184` (la pausa por calidad roja)

**Arreglos**
- `cupoDeLinea`: ante un error devuelve `agotado: true` con el detalle «no se pudo leer».
- `frenoDeLinea`: ante un error devuelve un motivo de freno.
- En `tickLocked`: sacar `enviadosHoyDeLineaMeta(s, lineId, desde)` y `enviadosHoyDeCampana(s, campaignId, desde)` con `contar()`. Ante `FallaDeBase`, devolver `not_running` antes de reservar destinatario.
- `pasoLaPausa`: exportarla y que devuelva `false` ante un error.
- En el segundo intento, sacar `cerrarSegundoIntento(s, id, datos)`: reintenta una vez y, si sigue fallando, devuelve `false`, deja `console.error` y la línea queda en `lineasUsadas`.
- `messaging.ts:250`: reintentar el guardado una vez y, si sigue fallando, lanzar un error que lleve el `externalId`.

**Pruebas en `tests/unitarias/envios-falla-base.test.ts`**
- El cupo queda agotado si falla la lectura de `campaigns` o el conteo de `campaign_contacts`.
- Los segundos intentos cuentan 0 con PGRST205 y agotan el cupo con XX000.
- El freno frena con cada una de las 3 lecturas fallando.
- Las dos funciones de conteo de Meta lanzan ante un error. Más una guarda de texto (el mismo estilo de `campanas-pausa-meta.test.ts:95`) que compruebe que `tickLocked` las llama antes de reservar.
- `pasoLaPausa` devuelve `false` ante un error.
- `cerrarSegundoIntento` reintenta y, si vuelve a fallar, devuelve `false`.
- `campaignReadiness` con 500 en `wasender_lineas` deja un pendiente en `missing`.
- `sendOutboundMessage` con dos 500 en POST `messages` falla con el `externalId` y hace **un solo** envío a Graph o Wasender.
- Calidad: con 500 en `profile_lines` no se avanza `at`.

### T2 · Plata de Marketing (Outscraper y Gemini)
**ALTA**
- `src/lib/marketing/extraer.ts:45, 133`
- `src/lib/marketing/scrape-jobs.ts:82`
- `src/lib/marketing/analysis.ts:661`

**MEDIA que se suman**
- `extraer.ts:109, 139, 149, 176`
- `scrape-jobs.ts:35, 100`
- `analysis.ts:688`
- `src/lib/marketing/propuesta/servicio.ts:81`
- `src/lib/marketing/import-scrape.ts:157`

**Cuidado con estos tres.** El recuperador de `scrape-jobs.ts:20-26` reencola los trabajos «ejecutando» con `attempts < MAX`, y `extraer.ts:84-88` recupera las extracciones «ejecutando». Lanzar dentro del `try` vuelve a pagar la búsqueda. Lo que hay que hacer:
- Antes de pagar, dejar la marca con los campos que ya existen, sin migración: `progreso.en_curso` en la extracción y `result.buscando_desde` en el trabajo.
- Que el recuperador **no repita** lo que tiene esa marca: lo pasa a hechas «(sin confirmar)» o a error visible.
- Después de pagar, reintentar el guardado una vez.
- `usadosHoy` lanza, y `crearExtraccion` no sigue sin saber cuánto se usó.

**Pruebas en `tests/unitarias/marketing-gasto-falla-base.test.ts`** (todas con `fetchFalso`)
- `usadosHoy` falla y `crearExtraccion` no hace POST.
- `avanzarExtraccion`: el PATCH con la marca de zona en curso sale antes del pedido a Outscraper. Con un 500 en el guardado no devuelve «nuevos» y una segunda vuelta no vuelve a llamar a Outscraper.
- `runNextScrapeJob`: con un 500 al marcar «listo» no devuelve éxito y el trabajo no pasa a «pendiente».
- `analyzeLead`: con dos 500 devuelve `null`, el lead queda en `error` y hubo una sola llamada a Gemini.
- `hasRunnableScrapeJob` devuelve `false` si falla el conteo de la cola.

### T3 · Webhook y momentos en que el bot tiene que callarse
**ALTA**
- `src/lib/wasender/entrada.ts:102, 314, 435`
- `src/lib/captacion/index.ts:328, 339`
- `src/lib/asistente/chats.ts:151`
- `src/app/api/oportunidades/[id]/route.ts:128`
- `src/lib/agentes/reabrir-ahora-no.ts:50`
- `src/lib/ai-agent/agent.ts:702, 892, 1010`
- `src/lib/ai-agent/rescate.ts:84`

**MEDIA que se suman**
- `entrada.ts:48, 126, 190, 192, 196, 209, 236, 238, 255, 258, 374, 387`
- `src/lib/inbound.ts:247, 263, 297`
- `chats.ts:47, 59, 157`
- `oportunidades/[id]/route.ts:89, 139`

**Arreglos**
- Las escrituras que apagan la IA lanzan. El webhook las registra como `error` y Wasender reintenta.
- `registrarEvento` revisa `error`: hoy el `try` no atrapa nada porque Supabase no lanza.
- En `agent.ts` sacar `estadoAntesDeResponder(s, conv, inicioTurno, ultimoEntranteVisto)`, que devuelve `"sale" | "otra_respuesta" | "otro_entrante" | "sin_lectura"`.
- En la ruta, sacar `cambiarAtencionDelChat(s, convId, modo)` a `src/lib` para que lance, y la ruta responde 500.

**Pruebas en `tests/unitarias/bot-se-calla-falla-base.test.ts`**
- `procesarWebhook` recibe `deps.supabase`, así que va con `clienteFalso`: mensaje del celular, ida y vuelta del modo prueba y evento de sesión con falla en el update. Cada uno da resultado `error` y queda el evento.
- `solicitarAtencion` con PATCH 500 falla.
- `tomar_chat` falla con «No se pudo tomar el chat».
- `cambiarAtencionDelChat` falla.
- `reabrirAhoraNo` con GET `messages` 500 da `omitidos: 1` y no hay PATCH.
- `estadoAntesDeResponder` da `sin_lectura`, más una guarda de texto de que solo se envía con `"sale"`.
- `rescatarConversacion` con HEAD 500 en `agent_turn_logs` devuelve `null` y no llama a Gemini.
- El update de `pauseWithFinalAck` y el de la cita duplicada fallan y no se devuelve «se acaba de ocupar».

### T4 · Seguimiento y recontacto automáticos
**ALTA**
- `src/lib/recontacto/motor.ts:77, 217, 287`
- `src/lib/seguimiento/caidos-motor.ts:72`
- `src/lib/seguimiento/criterio-servidor.ts:62, 70`
- `src/lib/plantillas/auto-asignar.ts:23`

**MEDIA que se suman**
- `recontacto/motor.ts:82, 102, 275, 394`
- `src/lib/seguimiento/motor.ts:241, 516, 717`
- `src/lib/seguimiento/panel.ts:146, 159, 314`
- `src/lib/seguimiento/recontacto-plantilla-servidor.ts:27`
- `src/lib/plantillas/index.ts:381` (más las bitácoras 394, 416, 436, 557 con `anotar`)

**Arreglos**
- La config de recontacto falla cerrada: lanza y no escribe los valores por defecto.
- Sacar `contextoRecontacto(s, contactId)`, que lanza. El lazo marca «esperando» y sigue con el próximo.

**Pruebas en `tests/unitarias/seguimiento-falla-base.test.ts`**
- `leerConfigRecontactoCompleta` con GET 500 falla y no hay upsert.
- `contextoRecontacto` lanza.
- `aplicarCaida` es exportada y recibe `supabase`, así que va con `clienteFalso`: si falla `followup_tasks`, falla.
- `consultarCriterio` con 500 en `contacts` devuelve `null` y no llama a Gemini.
- `autoAsignarLinea` con GET `template_assignments` 500 deja un error y no hace POST.
- Apagar el seguimiento con la cancelación fallando: lanza, no anota «0 canceladas».

### T5 · Ventas de Marketing y presupuestos
**ALTA**
- `src/lib/marketing/leads.ts:70, 253`
- `src/lib/marketing/presupuestos.ts:69, 89, 228, 285, 312, 470`
- `src/app/api/marketing/presupuestos/route.ts:74`

**MEDIA que se suman**
- `leads.ts:139, 181, 184, 186, 242, 251, 263, 272`
- `presupuestos.ts:105, 123, 156, 164, 169, 230, 249, 401, 449`
- `src/lib/marketing/outreach.ts:56`
- `src/lib/marketing/ejecutar-base.ts:34, 36, 43, 58`
- `src/lib/notify-marketing.ts:25, 26, 103, 135`
- `src/lib/notify.ts:46, 47, 116, 151, 217, 248`

**Arreglos**
- `leadDe` desaparece y se usa `getLeadByContact` corregido, que lanza.
- En `presupuestos.ts:228`, «marcar antes de enviar». `estado` tiene un CHECK sin «enviando» (migración 0311:75), así que no hay que inventar un estado. Alcanza con reservar con `enviado_at` (`.is("enviado_at", null)`) antes de mandar el documento, limpiarlo en el `catch`, y que `entregarPresupuestoPendiente` filtre por `enviado_at` nulo.
- En `notify.ts` sacar `notification!.id`: si el alta falló, el aviso sale igual y no se intenta actualizar la fila.

**Pruebas**
- `getLeadByContact`: 500 falla, `[]` devuelve `null`.
- `registrarVenta` con PATCH 500 falla.
- El cierre «aprobado» falla si no se guarda la conversación.
- Con un 500 en el update final, una segunda entrega no reenvía: una sola llamada a Graph.
- Guardar el archivo, programar y reprogramar lanzan `PresupuestoError`.
- `notify` con POST `admin_notifications` 500 no da TypeError y manda un solo aviso.

### T6 · Cerebro, Oficina y Redes
**ALTA**
- `src/lib/oficina/empresa/servidor.ts:609, 681`
- `src/lib/cerebro/manos/bot-servidor.ts:39, 46`
- `src/lib/cerebro/manos/linea-servidor.ts:129`
- `src/lib/cerebro/manos/redes-servidor.ts:266`
- `src/lib/redes/programar.ts:97`
- `src/app/api/redes/piezas/[id]/route.ts:29`

**MEDIA que se suman**
- `oficina/empresa/servidor.ts:253, 259, 475, 568, 584, 589, 691, 701, 714, 725, 730, 741, 749, 760, 765, 886, 925`
- `src/lib/oficina/empresa/auditoria-servidor.ts:47, 121, 125, 139, 149`
- `bot-servidor.ts:157`
- `linea-servidor.ts:228` (solo tragar el caso de tabla faltante)
- `redes-servidor.ts:267, 274`
- `src/lib/cerebro/orquestador-servidor.ts:246, 293`

**Arreglos**
- `marcar()` lanza ante un error y devuelve `false` solo con 0 filas. El cierre de la entrega (líneas 880 y 1011) revisa el booleano.
- Si Metricool aceptó pero no se pudo guardar, la pieza queda «incierta» con el id de Metricool en el motivo.

**Pruebas**
- `marcar`: con error lanza, con 0 filas devuelve `false`.
- La candidata del bot sale `null` o lanza si falla la lectura.
- Las detenciones lanzan.
- `programar` con Metricool bien y PATCH 500 deja «incierta», no «programada», y un reintento no vuelve a llamar a Metricool.
- La ruta de piezas con PATCH 500 responde 500, no `ok: true`.

### T7 · Agenda, citas, oportunidades, asistente y laboratorio
**ALTA**
- `src/lib/agenda.ts:32`
- `src/lib/citas/index.ts:196`
- `src/lib/citas/llamada.ts:262`
- `src/lib/opportunities.ts:81`
- `src/lib/laboratorio/servicio.ts:305`
- `src/lib/asistente/general-servidor.ts:594`
- `src/lib/asistente/motor.ts:366`

**MEDIA que se suman**
- `src/app/api/appointments/[id]/mover/route.ts:36` (doble turno)
- `general-servidor.ts:151, 163, 232, 236, 411, 676`
- `motor.ts:268, 300, 304`

**Pruebas** (con `fetchFalso`)
- `getAvailableSlots` falla, así no se ofrece un horario ocupado.
- `ensureOpportunity` con GET 500 falla y no hace POST.
- `aplicarVersionAPerfil` falla antes del rpc.
- Una tarea de cita con 500 en `capture_state` queda «a revisar» sin envío.
- El asistente general no hace POST a `/api/campaigns` si falló la búsqueda previa.
- `proponer_pausa_campana` devuelve «No pude leer las campañas».

### T8 · Agentes: datos personales
- `src/lib/agentes/entrenamiento-servidor.ts:81` y `src/lib/agentes/informe-mejoras.ts:96`: **propongo tratarlas como ALTA** por la regla de datos personales de CLAUDE.md. Sin nombres para enmascarar no se manda nada a Gemini ni se guarda.
- Se suman `entrenamiento-servidor.ts:184, 220, 244, 271, 273, 279, 291, 349, 350, 359, 360, 361, 370, 371, 406, 408, 441`.
- Pruebas: con `contacts` fallando no hay llamada a Gemini ni alta en el corpus; aprobar con el snapshot fallando lanza.
- Si se prefiere, se puede adelantar a la par de T2.

### T9 y siguientes · Bitácoras y pantallas (el resto de las MEDIA)
Repartir de a 8 archivos por área:
- Rutas de `src/app/api/*` con `ops_change_log` u `opportunity_events` → `anotar()`.
- Lecturas que alimentan una escritura (`contenido/brief:26,60`, `redes/publicidad:11`, `perfiles/[id]/lineas:44`, `cerebro/pendientes:90`) → `exigir()`.
- `src/lib/wasender/lineas.ts`, `plantillas-servidor.ts`, `salud.ts`.
- `src/lib/asistente/acciones.ts` y `operaciones.ts`.
- `src/lib/plantillas/pedido-meta.ts:37`: **no** es solo bitácora, repite el pedido a Meta, así que tiene que lanzar.
- `src/lib/chat/reapertura-servidor.ts:309, 362, 439`.
- `src/lib/jarvis/servidor.ts`, `src/lib/claude/conexiones-servidor.ts`, `src/app/api/inbox/route.ts`.

## 3. Cierre de cada tanda
Correr `npm run typecheck && npx tsc -p tests/tsconfig.json --noEmit`, `npm run lint` y las pruebas unitarias. Las pruebas de `diseno-guardas` no cambian. Ninguna tanda pide migración: las marcas usan columnas que ya existen (`progreso`, `result`, `enviado_at`).

Usé solo lectura con Bash y Grep, sin skills, plugins ni conectores. Tomé el patrón de `fetch` falso de `tests/unitarias/campanas-pausa-meta.test.ts`. No hay nada nuevo para guardar en memoria.