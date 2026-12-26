# Auditoría completa del panel · B: servidor

**Fecha:** 11/12/2026 · **Rama:** `claude/adoring-pascal-y12qrm` · **Alcance:** todo el lado del servidor del panel (171 rutas de `src/app/api`, 405 módulos de `src/lib`, 108 migraciones), no solo los cambios.
**Modo:** salud general del repo (`/audit-suite:full-audit`), con 5 miradas: backend, estructura, mantenimiento, producción y experiencia del desarrollador.
**Cómo se hizo:** se leyó el código y se buscó con `grep` en todo el repo. Cada hallazgo tiene archivo y línea comprobados. **No se tocó código, no se corrió nada contra la base ni contra Vercel y no se probó en la Preview**: lo de abajo es lectura estática.

> Las skills de audit-suite están pensadas para Tauri y Rust. Se aplicaron a Next.js + Supabase, como manda el proyecto (`CLAUDE.md` y `ORDENES.md` prevalecen sobre las skills de terceros).

## Resumen de veredictos

| Mirada | Veredicto | Críticos | Recomendaciones |
|---|---|---|---|
| 1. Ingeniero de backend | **APROBADO CON CAMBIOS** | 3 | 7 |
| 2. Ingeniero estructural | **APROBADO CON CAMBIOS** | 1 | 5 |
| 3. Mantenedor del repo | **APROBADO CON CAMBIOS** | 1 | 6 |
| 4. Preparado para producción | **APROBADO CON CAMBIOS** | 3 | 6 |
| 5. Experiencia del desarrollador | **APROBADO CON CAMBIOS** | 0 | 6 |

**Veredicto general: pedir cambios.** El núcleo de envíos está muy bien hecho: bloqueo por campaña, reserva atómica por destinatario y caso incierto que va a revisión y nunca se reenvía solo. Los problemas están en los bordes:
- el formulario público de las landings;
- llamadas a Gemini que se escapan del tope de USD 30;
- eventos de webhooks sin firma que se guardan sin límite;
- tipos de la base que quedaron congelados en la migración 0001.

### Críticos de todo el informe (8)

| # | Mirada | Archivo:línea | Problema | Gravedad |
|---|---|---|---|---|
| C1 | Backend | `src/lib/seguimiento/criterio-servidor.ts:92` | El seguimiento automático llama a Gemini por cada contacto desde el latido **sin pasar por el tope**, sin anotar el gasto en `agent_turn_logs` y sin tiempo máximo. | Crítico |
| C2 | Backend | `src/lib/marketing/analysis.ts:409` y `:489` | El análisis de negocios de Marketing (2 por latido, más la búsqueda en Google) llama a Gemini **sin tope y sin anotar el gasto**. | Alta |
| C3 | Backend / Prod. | `src/app/api/landing/route.ts:80` y `:93` | El formulario público se pega a un contacto **existente** por teléfono: agrega texto a sus notas y mete un mensaje «del prospecto» en su ficha. Cualquiera que sepa un número puede escribir en la ficha de otro. | Alta |
| C4 | Prod. | `src/lib/landing-seguimiento.ts:50-120` | El primer mensaje a un formulario **no respeta la franja horaria** ni el tope por persona. Sumado a C3, cualquiera hace salir plantillas pagas a cualquier número, a cualquier hora, con 5 por hora por IP. | Alta |
| C5 | Backend / Prod. | `src/lib/wasender/entrada.ts:398-411` | Un POST anónimo a `/api/webhooks/wasender` (línea inexistente o firma mala) guarda **el cuerpo entero** en `wasender_eventos`, sin límite de tamaño ni de cantidad. Se puede llenar la base desde afuera. | Alta |
| C6 | Prod. | `src/app/api/webhooks/whatsapp/route.ts:37-46`, `meta/route.ts:35-44` + `src/app/api/revision/retenidos/[id]/route.ts:33-40` | Los retenidos con firma mala o ausente guardan el JSON completo sin tope, y «Reprocesar» los procesa igual que uno legítimo: un mensaje falsificado entra al circuito del bot sin ninguna advertencia. | Alta |
| C7 | Estructura | `src/lib/supabase/database.types.ts:1` | Los tipos de la base son manuales y reflejan solo `0001_init.sql`. Quedaron 1.417 `as any` y 292 `from("tabla" as any)` sobre 41 tablas: TypeScript no ve los errores de columna. | Alta |
| C8 | Mantenimiento / Prod. | `.github/workflows/aplicar.yml` | El único flujo de CI no corre ni tipos ni pruebas. Además descomprime un zip subido al repo, borra archivos por nombre y hace `git push` con permiso de escritura. | Alta |

---

## 1. Ingeniero de backend: caminos de error y ciclo de vida de los recursos

**Veredicto: APROBADO CON CAMBIOS**

### Críticos

| # | Archivo:línea | Qué falla | Arreglo |
|---|---|---|---|
| B1 (=C1) | `src/lib/seguimiento/criterio-servidor.ts:49-96`, llamada en `src/lib/seguimiento/motor.ts:620` y `:838` | `consultarCriterio` arma el prompt y llama a `generateContent` sin `chequearTopeGemini`, sin escribir `agent_turn_logs` (de ahí sale el gasto del tope, migración `0638`) y sin `AbortSignal`. Corre desde el latido por cada seguimiento. Con el tope del mes agotado, el seguimiento sigue gastando, y el gasto no se ve en Salud. | Antes de llamar: `chequearTopeGemini({ area })`; si bloquea, que salga la plantilla de respaldo, que ya existe (motor.ts:619). Después: anotar el uso en `agent_turn_logs` con su `uso`. Poner tiempo máximo (`httpOptions.timeout` o `Promise.race`). |
| B2 (=C2) | `src/lib/marketing/analysis.ts:409` (`investigarNegocio`, con `googleSearch`) y `:489` (`synthesizeWithAi`) | Lo dispara `runMarketingTick`, que analiza 2 negocios por latido (`src/lib/marketing/followups.ts:42`). No consulta el tope, no anota el gasto ni tiene tiempo máximo. La búsqueda con Google se cobra aparte. | Lo mismo que B1. Lo mejor es un único `llamarGemini({ uso, rubro, timeoutMs })` que todos usen (ver E1). |
| B3 (=C5) | `src/lib/wasender/entrada.ts:398-400` (línea desconocida) y `:404-411` (firma inválida); `registrarEvento` en `:41-56` | El evento sin autenticar se guarda con `payload: entrada.payload` completo. Del cuerpo se recorta `detalle` (1.000 caracteres), pero no el `payload`. El cuerpo crudo se lee entero en `src/app/api/webhooks/wasender/route.ts:17`. | Si la línea no existe o la firma no coincide, guardar solo el evento, el tamaño y un extracto de 2 KB, o un contador por hora. Que nunca se guarde el cuerpo completo de alguien que no se identificó. |

### Recomendaciones

| # | Archivo:línea | Por qué | Arreglo |
|---|---|---|---|
| B4 | `src/lib/presupuesto/servidor.ts:77-80` | Si no se puede leer el gasto, el tope queda **libre** («el bot sigue sin tope»). Es una decisión que está documentada, pero con la base caída varios minutos el gasto no tiene freno. | **Discutir con el dueño:** libre con un máximo de N turnos por minuto mientras no haya lectura, o usar el último valor en memoria aunque haya vencido. |
| B5 | `src/lib/meta/client.ts:26` | Instagram y Messenger: el token de la página va **en la URL** (`?access_token=`), la llamada no tiene tiempo máximo y el texto crudo del error de Meta sube en el `Error` (`:36`), que `mensajeVisible` muestra en el panel. | Token en el encabezado `Authorization: Bearer`, `signal: AbortSignal.timeout(...)` como en `src/lib/whatsapp/client.ts:77`, y error resumido. |
| B6 | `src/lib/seo/auditoria.ts:34` y `:47`; ruta `src/app/api/contenido/auditoria/route.ts:33-37` | La protección contra pedidos a direcciones internas (SSRF) mira solo el texto del host: un dominio que apunta a `127.0.0.1` o `169.254.169.254` pasa. Sin `LANDING_HOSTS` acepta cualquier dominio. Además `res.text()` (`:111`) baja todo el cuerpo antes de recortarlo. | Reusar `assertPublicHost` de `src/lib/marketing/web-analysis.ts:129-144`, que resuelve el DNS, y `readLimited` de `:146`. |
| B7 | `src/lib/marketing/web-analysis.ts:117-127` | La lista de IPv6 privadas no cubre `::ffff:7f00:1` (forma hexadecimal) ni `64:ff9b::/96`. Entre el `lookup` y el `fetch` hay una carrera de DNS (rebinding). | Normalizar con `net.BlockList` y fijar la IP resuelta en el pedido. |
| B8 | `src/app/api/revision/retenidos/[id]/route.ts:39`, `contenido/auditoria/route.ts:41`, `campaigns/[id]/route.ts:23`, `campaigns/[id]/archivo/route.ts:20` | Devuelven `err.message` crudo al panel, sin pasar por `mensajeVisible`, que filtra errores de la base (`src/lib/error-publico.ts:20`). | Usar `mensajeVisible(err, contexto)`. |
| B9 | 7 rutas: `notification-phones/route.ts:29`, `agents/[area]/route.ts:15`, `agent/process/route.ts:15`, `contacts/[id]/route.ts:30`, `contacts/[id]/appointments/route.ts:19`, `studios/route.ts:9`, `campaigns/route.ts:19` | `await request.json()` sin `.catch`: un cuerpo mal formado termina en 500 sin mensaje, en vez de 400. | `.catch(() => null)` y responder 400, como el resto de las rutas. |
| B10 | `src/app/api/conversations/[id]/messages/route.ts:100` | `bloqueoTextoLibre(...).catch(() => null)`: si falla la comprobación de la línea archivada, el texto libre sale igual (el control falla abierto). | Si la comprobación falla, devolver 503 y no enviar. |

### Análisis de los caminos de error

- **Rutas privadas:** las 171 llaman a `requireSession` (`src/lib/acceso/autorizacion.ts:54`), salvo `acceso/salir` (cierra la sesión, está bien así) y `landing` (pública a propósito). Las tareas programadas (`campaigns/tick:46`, `oficina/gemini-tanda:20`, `cerebro/informe-semanal:17`, `agentes/entrenamiento/latido` → `src/lib/agentes/entrenamiento-latido.ts:10`) comparan `CRON_SECRET` en tiempo constante y **solo por encabezado**. Bien.
- **Errores de la base:** 52 rutas usan `respuestaErrorInterno`, que anota el detalle en el servidor y muestra un texto genérico. Los errores propios del negocio (`AssignmentError`, `CanalSinEnvioError`, `ReaperturaError`…) se muestran con su texto y su código HTTP. Es un patrón correcto.
- **Dónde se pierde el error:**
  - 63 lecturas `const { data } = await …` en rutas ignoran el `error` de Supabase: una falla se ve como «vacío»;
  - 86 `.catch(() => null/false/[])` en `src/lib` y `src/app/api`. Muchos son a propósito (no romper al bot), pero ninguno deja rastro.
  - Solo hay un `catch {}` vacío (`src/lib/seo/auditoria.ts:106`).
- **Envíos de campaña** (`src/lib/campaigns.ts:600-636`): cada falla se clasifica en plantilla, cuenta, transitoria, contacto o incierta. Lo transitorio tiene tope `MAX_TRANSIENT_ATTEMPTS` (`:619`) y lo incierto va a revisión sin reenvío. **No hay reintentos infinitos.**

### Ciclo de vida de los recursos

| Recurso | Se toma en | Se libera en | Si hay error | Riesgo |
|---|---|---|---|---|
| Bloqueo por campaña | `campaigns.ts:163` `campaign_tick_lock` | `:180` en `finally` | Vence solo (`TICK_LOCK_SECONDS`) | Bajo |
| Reserva por destinatario | `campaign_claim_next` `:421` | `finishClaim` `:132` | `campaign_recover_stale` `:177`: sin marca vuelve a la cola, con marca va a revisión | Bajo |
| Reserva del primer mensaje del formulario | `landing-seguimiento.ts:104` (fila antes de llamar a Meta) | `:124` | Queda «fallido» y no se reintenta (`:131`) | Bajo |
| Temporizadores de `fetch` | `web-analysis.ts:181`, `seo/auditoria.ts:98` | `clearTimeout` en `finally` | Sí | Bajo |
| Llamadas a Gemini sin tiempo máximo | `criterio-servidor.ts:92`, `analysis.ts:409/489`, `limpieza/servidor.ts:209`, `agentes/servicio.ts:194` | Nunca: dependen del corte de 60 s de Vercel | Se corta el latido entero (ver P2) | **Alto** |
| Trabajo en segundo plano | `after()` en `agentes/entrenamiento/latido/route.ts:15` | Lo maneja Next | Se anota con `console.error` | Bajo |

### Lo bueno
- Envíos sin duplicados por diseño: bloqueo con token, reserva atómica, marca «enviando» antes de llamar al proveedor y recuperación que manda lo dudoso a revisión (`campaigns.ts:146-180`, `:549`).
- Mensajes entrantes sin duplicados con índice único (`0101_etapa1_acceso_y_seguridad.sql:137`) y captura del `23505` (`src/lib/inbound.ts:147`).
- Firma de Meta con HMAC en tiempo constante sobre el cuerpo crudo y varios secretos (`src/lib/webhooks/security.ts:20-32`). Wasender: un secreto por línea, guardado cifrado con AES-GCM (`src/lib/wasender/cifrado.ts`).
- PIN con `scrypt`, comparación en tiempo constante y bloqueo por origen tras 5 intentos (`src/lib/acceso/pin.ts:58-78`, `api/acceso/ingresar`).
- Campañas: la línea elegida se valida contra el rubro (`api/campaigns/route.ts:82-83`, `campaigns/[id]/route.ts:80`, `validarEleccionWasender`). No se mezclan líneas entre rubros.

---

## 2. Ingeniero estructural: dependencias y cruces de límites

**Veredicto: APROBADO CON CAMBIOS**

### Mapa de dependencias (lo esencial)

```
Webhooks (meta, whatsapp, wasender) ──► lib/webhooks/process ──► lib/inbound ──► lib/ai-agent/agent (1.400 líneas)
                                                                                      │
          ┌───────────────────────────────────────────────────────────────────────────┤
          ▼                    ▼                     ▼                   ▼              ▼
   lib/marketing/*     lib/agentes/* (11)    lib/presupuesto     lib/citas      lib/juridico/rama-penal
          ▲
Latido (api/campaigns/tick, 20 etapas) ──► lib/campaigns (1.219) ──► lib/wasender/* · lib/whatsapp/client
          │                                     └──► lib/marketing/{outreach,leads,propuesta}   ◄── el motor general depende de un rubro
          ├──► lib/seguimiento/motor (987) ──► criterio-servidor ──► Gemini (sin tope)
          └──► lib/marketing/followups ──► analysis ──► Gemini (sin tope)
```

- No hay imports de `src/lib` hacia `src/app` ni hacia `src/components`: la dirección es correcta.
- No se encontró ningún ciclo entre `inbound`, `ai-agent/agent`, `messaging` y `campaigns`.

### Críticos

| # | Archivos | Impacto | Arreglo |
|---|---|---|---|
| E0 (=C7) | `src/lib/supabase/database.types.ts:1-3` («Tipos manuales que reflejan … 0001_init.sql») | El contrato entre el código y la base no existe para las ~100 migraciones posteriores. 1.417 `as any` en `src`, 292 `from("…" as any)` sobre 41 tablas. Un renombre de columna no lo detecta `tsc`: aparece en producción. | `npx supabase gen types typescript` (gratis) y pasar a tipos generados, módulo por módulo, empezando por `campaigns`, `inbound` y `wasender`. |

### Recomendaciones

| # | Qué | Por qué | Arreglo |
|---|---|---|---|
| E1 | 16 `new GoogleGenAI(...)` repartidos (`ai-agent/agent.ts:80`, `jarvis/servidor.ts:193`, `marketing/analysis.ts:385`, `seguimiento/criterio-servidor.ts:28`, `limpieza/servidor.ts:199`, `agentes/servicio.ts:192`…) | El tope, el registro del gasto y el tiempo máximo dependen de que cada autor se acuerde. B1 y B2 son justo los que se olvidaron. | Un solo punto de salida, `lib/ia/gemini.ts`, con `llamar({ uso, rubro, timeoutMs })` que chequee el tope, mida y anote. Prohibir `new GoogleGenAI` fuera de ahí (regla de lint). |
| E2 | `src/lib/campaigns.ts` importa `marketing/outreach`, `marketing/propuesta/servicio` y `marketing/leads`; hay 14 `area === "marketing"` en `src/lib` (`ai-agent/agent.ts`, `tools.ts`, `rescate.ts`, `inbound.ts`, `campaigns.ts`, `chat/reapertura.ts`, `citas/llamada.ts`, `navegacion.ts`) | El motor general conoce los detalles de un rubro. Cada rubro nuevo agrega otro `if`. | Ganchos por rubro: `ganchosDeRubro[area].alEnviar(...)`, `.alResponder(...)`. |
| E3 | `src/lib/ai-agent/agent.ts` (1.400 líneas, ~45 imports), `asistente/catalogo.ts` (1.337), `campaigns.ts` (1.219), `seguimiento/motor.ts` (987) | Son módulos que acumulan de todo: cualquier cambio toca un archivo enorme y aumenta el riesgo de choque entre agentes que trabajan en paralelo. | Separar: armado del prompt, bucle de herramientas, entrega del mensaje y efectos de cada rubro. |
| E4 | `src/app/api/campaigns/tick/route.ts:55-336` | Un solo archivo orquesta 20 etapas sin relación entre sí (campañas, plantillas, SEO, extracción, avisos, presupuesto). Las condiciones de tiempo (`Date.now() - inicio < 25_000`, `% 10 === 2`) están repetidas a mano. | Una tabla de etapas `{ nombre, cadaMin, presupuestoMs, correr }` y un bucle común. |
| E5 | 69 archivos sueltos en la raíz de `src/lib` (`acento.ts`, `ficha.ts`, `menu.ts`, `campaigns.ts` junto a `campanas/`…) | `campaigns.ts` y `campanas/` conviven; lo mismo pasa con `contacts.ts`, `contactos/` y `contacto/`. Cuesta encontrar dónde vive cada cosa. | Mover cada archivo a su carpeta de dominio cuando se lo toque. Sin migración masiva. |

### Cruces de límites

| Cruce | De → a | ¿Limpio? | Nota |
|---|---|---|---|
| Rubro → rubro (datos) | Jarvis «Este perfil» / «Los cuatro» | Sí | `src/lib/jarvis/alcance.ts:7-14`: cada herramienta dice su perfil. |
| Rubro → rubro (líneas) | Campaña → línea | Sí | Se valida `rubro_id` de la línea contra el área. |
| Autorización por rubro | Rutas con `[id]` | **No existe** | La sesión es un PIN compartido sin perfil (`src/lib/acceso/session.ts:28-38`). La separación de rubros es de interfaz (middleware `src/middleware.ts`), no de permisos. Es aceptable mientras haya un solo equipo con un solo PIN; si algún día hay usuarios por rubro, hace falta guardar el perfil en la sesión. |
| Panel (navegador) → Storage | `createClient()` en el navegador | Sí | Solo `uploadToSignedUrl` con enlaces firmados del servidor (`conversation-thread.tsx:184`, `import-flow.tsx:122`). |

### Lo bueno
- La regla «funciones puras en `src/lib` + pruebas» se cumple en los dominios nuevos: `*/reglas.ts` sin red ni reloj, con su contraparte `*-servidor.ts`.
- La separación por rubro en Jarvis está bien pensada y documentada.

---

## 3. Mantenedor del repo: convenciones y reutilización

**Veredicto: APROBADO CON CAMBIOS**

### Críticos

| # | Archivo | Convención que rompe | Arreglo |
|---|---|---|---|
| M1 (=C8) | `.github/workflows/aplicar.yml` | «Verificar de verdad: typecheck, pruebas y build» (`cerebro/00-arranque-para-agentes.md` §3). No hay ningún flujo que lo haga. El que existe hace `unzip -o` de un zip a la raíz, `rm -f` de nombres sueltos, `git add -A` y `git push` con `contents: write`: un zip con rutas `../` o archivos de más termina en la rama sin revisión. | Archivar ese flujo (moverlo a `docs/` con su motivo; no borrarlo) y crear `verificar.yml`, que es gratis en GitHub Actions: `npm ci`, `typecheck`, `tsc -p tests`, `lint`, pruebas unitarias. |

### Recomendaciones

| # | Qué | Por qué | Arreglo |
|---|---|---|---|
| M2 | La verificación de `CRON_SECRET` está copiada 4 veces: `campaigns/tick/route.ts:46`, `oficina/gemini-tanda/route.ts:20`, `cerebro/informe-semanal/route.ts:17`, `src/lib/agentes/entrenamiento-latido.ts:10` | Un arreglo en una copia no llega a las otras. | `src/lib/acceso/cron.ts` con `autorizadoPorCron(request)`. |
| M3 | La hora argentina se calcula a mano en 24 lugares: `3 * 3_600_000` y `3 * 60 * 60 * 1000` en `agenda.ts:50`, `contacto/reglas.ts:25`, `horario.ts:14`, `recordatorios/reglas.ts:7`, `hora-ar.ts:7`, `hoy/periodos.ts:24`, `wasender/ritmo-humano.ts:99,104`, `campaigns.ts:215`… | Tres módulos de hora (`hora-ar.ts`, `horario.ts`, `horario-atencion.ts`) y además copias sueltas. | Una sola constante y las funciones de `hora-ar.ts`. |
| M4 | Dos ejemplos de variables: `env.example` y `.env.example` (este último no trae `CRON_SECRET`) | Hay dos fuentes y no coinciden. | Dejar uno solo y archivar el otro. |
| M5 | 27 `eslint-disable`, `@ts-ignore` o `@ts-expect-error` en `src` | La mayoría se van a poder sacar con los tipos generados (E0). | Revisarlos después de E0. |
| M6 | Solo 3 `console.log`/`console.info` (bien), pero no hay registro estructurado: todo es `console.error("[x] …", err)` | Cuesta filtrar en los registros de Vercel por rubro o por etapa. | Un `registrar(nivel, area, evento, datos)` mínimo, sin datos personales (ver P5). |
| M7 | Hay variables documentadas que el código no usa: `FACEBOOK_CIVIL_PAGE_ID`, `INSTAGRAM_*_BUSINESS_ID`, `WHATSAPP_*_WABA_ID`, `WHATSAPP_PENAL_ACCESS_TOKEN`, `LANDING_WHATSAPP_TEMPLATE`, `NEXT_PUBLIC_APP_URL` | Confunden al configurar Vercel. | Marcarlas como «sin uso desde…» en el ejemplo. |

### Lista de convenciones

| Convención (del proyecto) | Estado | Nota |
|---|---|---|
| Rutas privadas con `requireSession` | ✅ | 169 de 171; las 2 restantes son públicas a propósito. |
| Reglas de negocio puras con pruebas | ✅ | 186 archivos en `tests/unitarias`. |
| Español rioplatense en textos y comentarios | ✅ | Salvo «Body inválido» (ver X2). |
| Migraciones repetibles, con RLS, sin borrados | ✅ | RLS activa en todas las tablas, incluidas las de bucles dinámicos (`0300:334`, `0310:185`, `0311:112`). Sin `delete`, `truncate` ni `drop table`. La única mención a `grant … to anon` es un comentario (`0202:23`). La 0666 está separada en `no-aplicar/`, como pide la orden 18. |
| Claves fuera del repo | ✅ | No se encontraron claves escritas en `src`. |
| Datos personales fuera de los registros | ⚠️ | Ver P5. |
| Tipos de la base al día | ❌ | Ver E0. |
| CI que verifique | ❌ | Ver M1. |

### Oportunidades de reutilizar código
- `assertPublicHost` y `readLimited` (`marketing/web-analysis.ts:129-165`) → auditoría SEO (B6).
- `mensajeVisible` (`error-publico.ts:20`) → las 4 rutas de B8.
- `frenaPorTope` (`contacto/tope.ts`) y el control de franja que ya usan campañas y seguimiento → primer mensaje del formulario (C4).

### Lo bueno
- Cada etapa queda documentada en `docs/etapaN/` y cada archivo explica en su encabezado qué hace, desde cuándo y por qué.
- Los mensajes y comentarios tienen fecha y motivo: se entiende la historia sin abrir git.

---

## 4. Preparado para producción: modos de falla y variables de entorno

**Veredicto: APROBADO CON CAMBIOS**

### Críticos

| # | Archivo:línea | Falla en producción | Arreglo |
|---|---|---|---|
| P1 (=C3+C4) | `src/app/api/landing/route.ts:30` (5 por hora por IP), `:66-82` (se pega al contacto existente y agrega notas), `:88-96` (mensaje «prospecto»); `src/lib/landing-seguimiento.ts:50-120` | El formulario es público, CORS no frena a `curl` y no hay captcha. Con IPs rotativas se puede: (a) escribir texto en la ficha de un cliente real sabiendo su teléfono; (b) hacer salir la plantilla `form_recibido_*` a cualquier número, a cualquier hora (no se mira la franja) y sin el tope por persona. Eso gasta plata y baja la calidad de la línea en Meta. | (1) No pegar a un contacto que ya existe: crear una consulta aparte y avisar. (2) Franja horaria y `frenaPorTope` antes de `sendWhatsAppTemplate`. (3) Un desafío gratis (Cloudflare Turnstile tiene plan gratis; **consultar antes**) o campo trampa + tope por teléfono por día. |
| P2 | `src/app/api/campaigns/tick/route.ts:32` (`maxDuration = 60`) con etapas sin control de tiempo: `plantillas` (:80), `seguimiento` (:91), `calidad` (:177), `marketing` (:189), `tareas_servidor` (:200-214) | Las etapas de seguimiento y marketing llaman a Gemini sin tiempo máximo (B1, B2). Si Gemini tarda, Vercel corta la función a los 60 s: `registrarLatido` (:330) no corre, Salud ve un hueco sin causa y las etapas de después (formularios, presupuestos, avisos) se saltean hasta que no haya demoras. | Tiempo máximo por etapa y por llamada; que las etapas con IA tengan su `presupuestoMs`, como ya tiene `recontacto` (:103). |
| P3 (=C6) | `src/lib/webhooks/security.ts:53-62`; `api/revision/retenidos/[id]/route.ts:33-40` | Cualquiera puede llenar `webhook_quarantine` (JSON completo, sin tope). Quien revisa ve el retenido y, si toca «Reprocesar», un mensaje falsificado entra como real: crea el contacto, despierta al bot y puede gastar Gemini y enviar. | Guardar los de `firma_invalida`/`firma_ausente` recortados (≤100 KB del total) y con un límite por hora. En la pantalla, si el motivo es la firma, mostrar «No vino de Meta: no se recomienda reprocesar» y pedir una confirmación aparte. |

### Recomendaciones

| # | Qué | Arreglo |
|---|---|---|
| P4 | No hay chequeo de variables al arrancar: si falta `CRON_SECRET`, el latido responde 401 en silencio; si falta `SESSION_SECRET`, se firma con la clave de servicio (`src/lib/acceso/session.ts:67-70`). | Una pantalla o etapa de Salud «Configuración» que liste las variables obligatorias que faltan, sin mostrar valores. |
| P5 | Datos personales en registros: el teléfono de cada envío de campaña (`src/lib/campaigns.ts:643-646`, junto con la respuesta de Meta, que trae `wa_id`), y el retenido completo con cuerpos y teléfonos cuando falla el guardado (`src/lib/webhooks/security.ts:67`, hasta 20.000 caracteres). | Registrar solo el `id` del destinatario y del mensaje; en el retenido, solo el motivo y el tamaño. |
| P6 | `src/lib/meta/client.ts:26`: Instagram y Messenger sin tiempo máximo y con el token en la URL (ver B5). | Igual que B5. |
| P7 | `META_VERIFY_TOKEN` y `WHATSAPP_VERIFY_TOKEN` se comparan con `===` (`webhooks/meta/route.ts:19`, `webhooks/whatsapp/route.ts:19`). Es de bajo riesgo: solo habilita la suscripción. | `timingSafeEqual`, por coherencia. |
| P8 | `src/app/api/campaigns/tick/route.ts:341`: GET también corre el latido entero (para cron gratis). | Ok con secreto por encabezado; dejar anotado que GET tiene efectos. |
| P9 | Tope de Gemini que falla abierto (B4). | Decisión del dueño. |

### Modos de falla

| Escenario | Qué falla | Impacto | Recuperación | ¿Cubierto? |
|---|---|---|---|---|
| Se corta la función a mitad de un envío | Reserva marcada «enviando» | Ninguno (no se repite) | `campaign_recover_stale` → revisión | ✅ |
| Meta devuelve error temporal | Envío | Demora | Vuelve a la cola, máx. `MAX_TRANSIENT_ATTEMPTS` | ✅ |
| Meta acepta pero no se guarda el resultado | Fila | Ninguno | Queda reservada → revisión (`campaigns.ts:650-655`) | ✅ |
| Se cae una línea de Wasender | Campañas de la línea | Se pausan y avisan | Volver a vincular la línea a mano | ✅ (`wasender/entrada.ts:427-446`) |
| Calidad baja en Meta / error 131049 | Campañas | Se pausan solas | Reanudar a mano | ✅ |
| Base caída al validar la sesión | Panel | 503 con reintento, sin perder la sesión | Automática | ✅ |
| Base caída al leer el gasto de IA | Tope | **Sin freno de gasto** | — | ⚠️ B4 |
| Gemini lento en el seguimiento o en marketing | Latido entero | Etapas salteadas, hueco en Salud | Próximo latido | ❌ P2 |
| POST masivo anónimo a los webhooks | Base | Crecen `wasender_eventos` y `webhook_quarantine` | Limpieza manual | ❌ C5/C6 |
| Formulario de landing abusado | Plantillas pagas, calidad de la línea | Gasto y riesgo de bloqueo | — | ❌ P1 |

### Variables de entorno

| Tema | Estado |
|---|---|
| Usadas y **no** documentadas en `env.example` (41) | `ACCESS_PIN`, `ACCESS_PIN_RESET`, `SESSION_SECRET`, `WASENDER_CLAVE_CIFRADO`, `WASENDER_PAT`, `WASENDER_HABILITADO`, `VAPID_*`, `OUTSCRAPER_API_KEY`, `GSC_*`, `GCP_*`, `METRICOOL_*`, `LANDING_HOSTS`, `LANDING_ORIGINS`, `META_APP_SECRETS`, `ADMIN_WHATSAPP_PHONES`, `OFICINA_DISPARO_*`, `LABORATORIO_*`, `PANEL_PUBLIC_URL`, `SEARCH_CONSOLE_ENABLED`, `ENTRENAMIENTO_SEMANAL`, `VERCEL_AUTOMATION_BYPASS_SECRET`… Varias aparecen en `docs/` y `cerebro/`, pero no en el ejemplo. |
| Variables con nombre armado en tiempo de ejecución | `process.env[\`${clave}_PHONE_NUMBER_ID\`]` (`lineas/numero/route.ts:26`, `redes/whatsapp-perfil.ts:58`), `FACEBOOK_${AREA}_PAGE_ACCESS_TOKEN` (`meta/client.ts:7`): no se pueden listar con una búsqueda; hace falta una tabla en la documentación. |
| Dev y producción | Cookies `secure` solo en producción (`session.ts:225`); la Preview recibe mensajes solo si `entornoPuedeRecibirMensajes` (`rutas/comprobar.ts:63`). Ojo: la Preview comparte la base. |

### Lo bueno
- Pausa general en todas las etapas que envían, detenciones y tope de 3 mensajes automáticos por persona en seguimiento (`seguimiento/motor.ts:653`, `:844`).
- Latido con registro por etapa, hueco y aviso al volver (`tick/route.ts:61-64`, `:325-332`).
- Reserva antes de llamar a Meta en el primer mensaje del formulario (`landing-seguimiento.ts:100-115`), que evita la repetición cada minuto.

---

## 5. Experiencia del desarrollador: mensajes de error y recorrido

**Veredicto: APROBADO CON CAMBIOS**

### Recomendaciones

| # | Qué | Por qué | Arreglo |
|---|---|---|---|
| X1 | No hay `npm test` (`package.json:5-12`): las pruebas se corren con `npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json --test tests/unitarias/*.test.ts` | Lo primero que prueba un desarrollador o un agente es `npm test`. | Agregar `"test"`, `"test:tipos"` y `"verificar"` (tipos + lint + pruebas). |
| X2 | El mismo error escrito de varias formas: «Perfil no válido.» (38), «Perfil no válido» (19), «Perfil inválido.» (16); «Acción inválida» / «Acción no válida.» / «Acción desconocida.»; «Body inválido» en `bases/route.ts:44`, `marketing/scraping/route.ts:23`, `marketing/scraping/queue/route.ts:19` (jerga en inglés) | Es inconsistente y cuesta buscarlo. | Constantes en `error-publico.ts` (`ERR_PERFIL`, `ERR_ACCION`, `ERR_PEDIDO`) con texto que diga qué hacer: «Elegí un perfil del menú de arriba». |
| X3 | Errores sin código estable: la mayoría devuelve solo `{ error: texto }` | La interfaz y las pruebas dependen del texto. | Sumar `code` (ya lo hacen `canal_sin_envio`, `sesion_*` y `linea_archivada`). |
| X4 | Variables: el ejemplo no alcanza para levantar el panel (ver P4) | El primer arranque falla en lugares lejanos («Falta la clave de cifrado de Wasender…» recién al usar una línea). | Completar `env.example` con una línea de comentario por variable (obligatoria/opcional, para qué). |
| X5 | Tipos manuales (E0): el autocompletado no conoce las columnas nuevas | Hay que leer la migración para saber qué campos tiene una tabla. | Tipos generados. |
| X6 | Documentación repartida: `README.md` (55 líneas), `docs/` (44 entradas), `cerebro/` (56), `CONTEXTO_ACTUAL_CRM.md` | Cuesta saber por dónde empezar. Lo mitiga `CLAUDE.md` con «Leer primero». | Que `README.md` tenga 10 líneas de «levantar en local» con los comandos de `tests/README.md`. |

### Mensajes de error

| Caso | Mensaje actual | Lo que necesita quien lo lee | Sugerido |
|---|---|---|---|
| Sesión vencida | «Sesión requerida. Ingresá con el PIN del panel.» | Ok | — (bien) |
| Base caída al validar la sesión | «No se pudo comprobar la sesión… no hace falta ingresar de nuevo.» | Ok | — (muy bien) |
| Error de la base | «No se pudo completar la operación. Probá de nuevo en un momento.» | Saber que se registró | Sumar un identificador corto para buscarlo en los registros: «(ref. a1b2)». |
| Cuerpo mal formado (B9) | 500 genérico | Que el pedido está mal | «El pedido llegó incompleto o mal armado.» (400) |
| Auditoría SEO falla | «No se pudo auditar: fetch failed» | Qué pasó | «No pudimos abrir la página (no respondió en 10 s o el dominio no existe).» |
| Wasender sin clave | «Falta la clave de cifrado de Wasender (WASENDER_CLAVE_CIFRADO) en la configuración privada del servidor.» | Ok | — (muy bien: dice qué y dónde) |

### Recorrido del desarrollador
- **Primer uso:** `npm ci` y `npm run dev` andan, pero sin la lista completa de variables el panel se rompe por partes. Las pruebas están muy bien explicadas en `tests/README.md`, aunque sin un script de npm.
- **Uso diario:** encabezados con fecha y motivo en cada archivo, funciones puras con pruebas y mensajes en criollo. La fricción viene de los `as any` (no hay autocompletado de la base) y de los archivos de más de 1.000 líneas.
- **Uso avanzado:** el latido, Salud y los registros por etapa permiten diagnosticar sin entrar a Vercel. Falta un registro estructurado (M6).

### Lo bueno
- Los mensajes de sesión, PIN y Wasender son ejemplares: dicen qué pasó, si hay que hacer algo y dónde.
- `respuestaErrorInterno` y `mensajeVisible` separan bien lo que se muestra de lo que se anota.

---

## Orden sugerido de arreglos

1. **C1 + C2 + E1:** todo Gemini pasa por un único punto con tope, registro del gasto y tiempo máximo. Es lo que protege los USD 30.
2. **C3 + C4:** formulario público. No pegarse a contactos existentes; franja horaria y tope antes del primer mensaje.
3. **C5 + C6:** guardar recortado y con límite lo que llega sin firma; advertencia al reprocesar.
4. **C8 + X1:** CI que verifique y `npm test`.
5. **C7:** tipos generados de la base (gradual).

## Qué se especificó, implementó, probó y publicó

| Estado | Detalle |
|---|---|
| Especificado | Auditoría de 5 miradas sobre todo el servidor (pedido del coordinador, a partir de `/audit-suite:full-audit`). |
| Implementado | Solo este informe. **No se cambió código.** |
| Probado | No se corrieron typecheck, pruebas ni build: lectura estática con `grep` y lectura de archivos. |
| Publicado / habilitado | Nada. Commit local de este archivo, sin push. |
| No se pudo ver | Estado real en la base (qué migraciones están aplicadas, tamaño de `wasender_eventos` y `webhook_quarantine`), variables cargadas en Vercel, frecuencia real del latido. |

**Órdenes de `ORDENES.md` cumplidas:**
- 4: lo de criterio lo hizo el modelo de primer nivel.
- 8: los arreglos propuestos son gratis; Turnstile se marca «consultar antes».
- 9: se propone archivar, nunca borrar.
- 12: no hay datos de prospectos en este informe.
- 14: este cuadro.

**Herramientas usadas:**
- skills `audit-suite:audit-as-backend-eng`, `audit-as-structural-eng`, `audit-as-repo-maintainer`, `audit-as-prod-readiness` y `audit-as-dx-eng`, adaptadas de Tauri a Next.js;
- `grep`, `find` y `comm` para medir.

No se usaron conectores (Supabase y Vercel quedaron sin consultar a propósito: la revisión era de solo lectura de código).
