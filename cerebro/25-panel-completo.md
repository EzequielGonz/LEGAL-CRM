---
description: Inventario de TODO el panel (pantallas, funciones, rutas de API, tablas, tareas programadas y variables por nombre), sacado del código real, para no releer el repo.
actualizado: 2026-11-29
---

# Panel completo: qué hay y dónde vive

Sacado del código de main al 29/11 (commit 39e4531, el mismo de origin/main). Cada fila cita su archivo; lo que no se pudo ver está en «Dudas».

Cifras: **104 `page.tsx`** (unos 20 son redirecciones o copias por perfil), **151 rutas de API** (`route.ts`) más 3 rutas de imágenes (`route.tsx`), **100 tablas creadas por las migraciones** (92 archivos, `0001` a `0652`) y la tabla `rubros`, que el código usa pero ninguna migración del repo crea.

## Pantallas

Jurídico vive en la raíz (`/campanas`, `/agentes`, `/inbox`...). Los otros tres, en `/panel/<perfil>/...` (`coberturas_medicas`, `agencia_0km`, `marketing`). Las pantallas comunes llevan `?perfil=`. Menú: 5 destinos (Hoy, Chats, Campañas, Resultados, Salud) y el panel «Más» (Contactos, Bot IA, Meta, Wasender, Redes, Ajustes). Fuente: `src/lib/menu.ts`, `perfil-ruta.ts`. Archivos abreviados: `A` = `src/app`, `C` = `src/components`.

| Pantalla | Ruta | Para qué sirve | Qué se puede hacer | Archivo principal |
| --- | --- | --- | --- | --- |
| Ingreso | `/login` | Entrar con el código general | Escribir el código de 8 dígitos | `A/login/page.tsx` |
| Perfiles | `/perfiles` | Portada: elegir marca | Ver pendientes por perfil, entrar, editar nombre y logo | `A/perfiles/page.tsx` |
| Hoy | `/hoy?perfil=` | Tablero de acción | Ver a quién contestar o derivar, captados esperando, campañas enviando | `A/hoy/page.tsx` |
| Resumen de todo | `/resumen` | Los 4 perfiles en una pantalla | Ver anillos por perfil y abrir cada cifra | `A/resumen/page.tsx` |
| Resultados | `/resultados?perfil=` | Cada cifra de Hoy con nombre y apellido | Filtrar por período, abrir ficha o chat | `A/resultados/page.tsx` |
| Historial (Estadísticas) | `/estadisticas`, `/panel/<perfil>/estadisticas` | Cifras completas del perfil | Ver cifras y tasas | `A/(dashboard)/estadisticas/page.tsx` |
| Salud del sistema | `/salud?perfil=` | Qué frena el trabajo y quién lo resuelve | Ver latido, envíos fallidos, líneas, plantillas rechazadas, gasto de IA | `A/salud/page.tsx` |
| Chats (Activos y Todos) | `/conversaciones?perfil=`, `/inbox`, `/panel/<perfil>/chats` | Lo que vale la pena atender; lista completa | Ver Para cerrar, Hablando, Oportunidades reales; buscar, filtrar por canal | `A/conversaciones/page.tsx` |
| Chat | `/inbox/[id]`, `/panel/<perfil>/chats/[id]` | El hilo con la persona | Escribir, tomar o devolver al bot, foto o video, audio a texto | `A/(dashboard)/inbox/[id]/page.tsx` |
| Consultas directas (Marketing) | `/panel/marketing/consultas-directas` | Quien escribió por su cuenta | Ver fuente y calificación | `A/panel/marketing/consultas-directas/page.tsx` |
| Descartados | `/descartados?perfil=` | Caídos, perdidos, no contactar | Solo lectura por grupo | `A/descartados/page.tsx` |
| Incidencias | `/incidencias?perfil=` | Amenazas, quejas, detenciones, retenidos | Resolver con nota, levantar detención | `A/incidencias/page.tsx` |
| Movidos en la limpieza | `/limpieza?perfil=` | Lo que la limpieza reclasificó | Revisar y deshacer de a uno | `A/limpieza/page.tsx` |
| Oportunidades | `/oportunidades?perfil=&indicador=` | Lista de una cifra clickeable | Ordenar, paginar, abrir ficha | `A/oportunidades/page.tsx` |
| Contactos (Etapas) | `/contactos?perfil=` | Recorrido por etapas | Buscar, filtrar, acciones en lote, exportar CSV | `A/contactos/page.tsx` |
| Ficha | `/ficha/[id]`, `/prospectos/[id]` (Jurídico), `/panel/marketing/lead/[id]` | Todo de una persona | Captar, derivar, perder, agendar o mover cita, copiar o compartir texto, detener | `A/ficha/[id]/page.tsx` |
| Buscar en la base y Por base | `/prospectos` (Jurídico), `/prospectos-por-base` | Búsqueda con filtros; base fría agrupada por base | Filtrar, ver cifras por base | `A/(dashboard)/prospectos/page.tsx` |
| Prioritarios y Piden presupuesto (Marketing) | `/panel/marketing/prospectos`, `/presupuestos` | Negocios analizados; pedidos con plazo de 24 h | Prender el primer mensaje automático; programar envío | `A/panel/marketing/prospectos/page.tsx` |
| Citas | `/agenda`, `/panel/<perfil>/agenda` | Calendario y pendientes | Cancelar, mover, cambiar estado | `A/(dashboard)/agenda/page.tsx` |
| Seguimiento | `/seguimiento`, `/panel/<perfil>/seguimiento` | Contactos 2 y 3, caídos | Prender seguimiento automático, armar repesca | `A/(dashboard)/seguimiento/page.tsx` |
| Campañas | `/campanas`, `/campanas/[id]`, `/panel/<perfil>/campanas` | Envíos a una base y su embudo | Crear borrador, elegir línea, plantilla y ritmo; ver qué falta; lanzar, pausar, archivar | `A/(dashboard)/campanas/page.tsx` |
| Bases | `/bases`, `/bases/[id]` | Listas importadas | Importar Excel o CSV, archivar, preparar con IA | `A/(dashboard)/bases/page.tsx` |
| Extraer negocios y Búsquedas anteriores (Marketing) | `/panel/marketing/extraer`, `/captacion` | Buscar negocios en Google Maps | Pedir extracción con topes, bajar Excel | `A/panel/marketing/extraer/page.tsx` |
| Plantillas y perfil de WhatsApp (Meta y Wasender) | `/redes/plantillas`, `/wasender/plantillas`, `/redes/perfiles` | Mensajes aprobados por Meta; plantillas propias de Wasender, con variantes | Subir archivo, enviar a revisión, sincronizar, ver uso; crear y editar | `A/redes/plantillas/page.tsx` |
| Líneas (Meta y Wasender) | `/meta/lineas`, `/wasender` | Líneas de WhatsApp oficial y por QR | Registrar, editar, desactivar, verificar número; conectar QR, habilitar envío, bot, modo prueba | `A/meta/lineas/page.tsx` |
| Bot IA y Biblioteca de agentes | `/agentes`, `/panel/<perfil>/agentes`, `/biblioteca-agentes` | Quién responde y cómo; principal y cuatro derivados | Probar con datos ficticios, ver versiones, ficha del negocio | `A/(dashboard)/agentes/page.tsx` |
| Laboratorio de bots | `/laboratorio?perfil=` | Cómo anda el bot, roles, ficha | Simular 1 o 2 variantes, crear y archivar roles; detalle técnico en «Ver más» | `A/laboratorio/page.tsx` |
| Oficina de agentes | `/oficina` | Sectores de agentes en escena 3D | Dejar tarea, «Arrancar ahora», «Que lo haga Gemini», aprobar o descartar | `A/oficina/page.tsx` |
| Bandeja para Claude | `/bandeja?perfil=` | Tareas complejas para Claude | Dejar pedido, ver estados, descartar con motivo | `A/bandeja/page.tsx` |
| Cerebro del negocio | `/cerebro` | Centro de mando y memoria | Preguntar, enseñar, ordenar; ver pendientes y decisiones | `A/cerebro/page.tsx` |
| Jarvis (Asistente) | `/asistente` y modo Jarvis en el panel | Charla con el asistente de los 4 perfiles | Preguntar, subir planillas, armar bocetos, confirmar o rechazar propuestas | `A/asistente/page.tsx` |
| Redes (Accesos, Publicaciones, Publicidad) | `/redes/accesos`, `/redes`, `/redes/publicidad` | Accesos, calendario con Metricool, publicidad apagada | Guardar accesos, cancelar piezas | `A/redes/page.tsx` |
| Contenido | `/contenido?perfil=` | Piezas de redes, brief, auditoría | Crear piezas, editar brief, auditar landing | `A/contenido/page.tsx` |
| Ajustes | `/configuracion`, `/panel/<perfil>/configuracion` | Marca, líneas, horario, citas, audios, avisos, PIN | Cambiar ajustes y PIN, cerrar otras sesiones, avisos del navegador | `A/(dashboard)/configuracion/page.tsx` |
| Landing y Muestra de diseño | `/landing` (pública), `/diseno-muestra` | Agradecimiento del formulario; muestra visual | Solo se ven | `A/landing/page.tsx` |

**De la lista pedida, NO existen como pantalla propia:**

- **Plantillas**: no hay una sola; son dos (Meta y Wasender) y una sección dentro de Ajustes.
- **Captados**: no hay pantalla; se ven en Contactos, Resultados y la ficha. `/casos-cerrados` redirige a la lista de Contactos (`src/lib/cartera.ts`).
- **Derivar**: `/derivar` solo redirige a `/perfiles`. Derivar se hace en la ficha. `CasoCard` (`C/derivar/caso-card.tsx`) abre `wa.me` con el texto armado, pero ninguna pantalla lo usa.
- **Teléfono**: `/telefono*` redirige a `/perfiles` (`next.config.mjs`); quedan 4 archivos sin salida (`A/telefono/**`).

Redirecciones: `/` e `/inicio` a Perfiles; `/panel/<perfil>` a Hoy; `/revision` a Incidencias; `/recuperar` a Descartados (Caídos); `/comparacion-agentes` a Bot IA; `/conversacion/[id]` al chat.

## Perfiles (rubros)

| Perfil | Slug | Dónde vive | Quién responde |
| --- | --- | --- | --- |
| Estudio Jurídico VITA (Civil y Penal) | `juridico` | Raíz del sitio | Agentes `civil` y `penal` |
| Compara tu Obra Social | `coberturas_medicas` | `/panel/coberturas_medicas/...` | `coberturas_medicas` |
| Automotores Kocos (Autos 0 km) | `agencia_0km` | `/panel/agencia_0km/...` | `agencia_0km` |
| Kocos Marketing | `marketing` | `/panel/marketing/...` | `marketing` |

Cómo se separan (`src/lib/rubros.ts`, `marca.ts`, `perfil-ruta.ts`, `menu.ts`, `src/middleware.ts`):

- Cuatro identificadores fijos de rubro; cada contacto, base, campaña y oportunidad guarda su `rubro_id` o `area` (`civil` y `penal` = Jurídico).
- Cada perfil toma nombre, logo y paleta de `marca.ts` (la fila `brand_briefs` lo pisa); el tema va en `data-tema`.
- El perfil activo sale de `?perfil=` o de la ruta, no del último usado. El middleware lleva una pantalla de Jurídico pedida desde otro perfil a su equivalente en ese perfil.
- Cada perfil puede renombrar, ocultar y reordenar su menú (`src/lib/personalizacion/menu.ts`).

Qué ve cada uno: mismo menú en los cuatro. **Marketing** suma Consultas directas, Prioritarios, Piden presupuesto, Extraer negocios y Búsquedas anteriores. **Jurídico** suma «Buscar en la base» y su ficha en `/prospectos/[id]`. Cerebro, Oficina, Jarvis, Resumen y Perfiles son de todo el panel.

## Funciones por dentro

| Función | Qué hace | Dónde vive |
| --- | --- | --- |
| Bots | 5 agentes (`civil`, `penal`, `coberturas_medicas`, `agencia_0km`, `marketing`) en `ai_agents`. Modelo Gemini: `gemini-3.8-flash` o lo que diga `GEMINI_MODEL` | `src/lib/agentes/modelo.ts`, `src/lib/ai-agent/agent.ts` |
| Cómo responden | Instrucciones por capas (reglas, ficha del negocio, rol, conocimiento) y llamada a Gemini con herramientas; cada turno queda en `agent_turn_logs`. Herramientas: calificar, agendar, escalar a una persona, detener, captar; en Marketing, presupuesto y venta | `src/lib/ai-agent/prompt.ts`, `tools.ts` |
| Reglas fijas | Crisis, enojo y amenaza, cierre tras captar, bot para quien escribe solo; un mensaje sin respuesta se reintenta una vez (`rescate.ts`). Son código, no dependen del modelo | `src/lib/agentes/crisis-y-enojo.ts`, `cierre-captacion.ts`, `entrante.ts` |
| Roles | Comportamiento guardado (nombre, objetivo, tono) que se carga a una base o campaña y se suma al agente | `src/lib/agentes/roles.ts`, tabla `agent_roles` |
| Versiones | v1 = el bot como estaba; v2 en adelante suma temas y fichas por turno, sin mezclar rubros. Biblioteca: principal y cuatro derivados | `src/lib/conocimiento/seleccion.ts`, `src/lib/agentes/biblioteca.ts` |
| Ficha, informe de mejoras y gasto | Datos reales por rubro que se suman al bot; informe que lee chats reales y propone fichas o roles; tope de USD 30 por mes con aviso al 80 % | `src/lib/agentes/ficha-negocio.ts`, `informe-mejoras.ts`, `src/lib/presupuesto/*` |
| Webhook de Meta | Verifica la firma `X-Hub-Signature-256`; lo que no se puede ubicar queda retenido para decidir en Incidencias | `A/api/webhooks/{whatsapp,meta}/route.ts`, `src/lib/webhooks/*` |
| Webhook de Wasender | Mensajes, estados, ecos y mensajes escritos desde el celular (deja el chat tomado) | `A/api/webhooks/wasender/route.ts`, `src/lib/wasender/entrada.ts` |
| Derivación manual por WhatsApp | La hace una persona: «Marcar como derivado» (solo si está captado; guarda fecha y destinatario) o «No derivar» (pide motivo). El texto se arma en la ficha y se copia o comparte; compartir no cambia estado | `A/api/oportunidades/[id]/route.ts`, `src/lib/ficha.ts`, `C/ficha/ficha-actions.tsx` |
| Captación y detención | Captado = evento único con evidencia. «No contactar» vale por perfil y teléfono, en toda campaña o línea; se levanta con motivo | `src/lib/captacion/index.ts`, `src/lib/detention.ts` |
| Recontacto | Si hubo interés y dejó de responder, el bot escribe de nuevo con texto libre dentro de 24 h y, después, con plantilla de Meta | `src/lib/recontacto/motor.ts`, `src/lib/seguimiento/recontacto-plantilla.ts` |
| Seguimiento y caídos | Contacto 2 a las 72 h; sin respuesta en 24 h pasa a Caídos; segundo intento; descarte automático de lo claramente negativo | `src/lib/seguimiento/*`, `src/lib/hoy/descartes-motor.ts` |
| Horarios | Lo que inicia la empresa: lunes a sábado 8 a 21 h Argentina, domingos no; se revalida antes de enviar | `src/lib/horario.ts`, `src/lib/contacto/reglas.ts` |
| Plantillas de Meta | Lee el catálogo, asigna por perfil, línea y propósito, envía a revisión (sin mandar mensajes), asigna sola al aprobarse | `src/lib/plantillas/*` |
| Campañas | Motor «a pasos»: cada latido avanza un mensaje por campaña si toca por su ritmo; controla la plantilla antes de lanzar y de cada envío; pausa con motivo; archiva, no borra | `src/lib/campaigns.ts` |
| Bases y Wasender | Importa Excel o CSV por lotes con calidad y duplicados; Wasender: líneas por QR (nacen apagadas, en modo prueba), plantillas con variantes, ritmo humano | `src/lib/bases/import.ts`, `src/lib/wasender/*` |
| Marketing | Extrae negocios (Outscraper, con topes), analiza la web, primer mensaje automático, «Pide presupuesto» | `src/lib/marketing/*` |
| Laboratorio | Simulador con 1 o 2 variantes y roles; bot de base editable con historial; pruebas A/B; «probar el bot real» por el camino del bot en vivo | `src/lib/laboratorio/*`, `ai-agent/probar-real.ts` |
| Oficina de agentes | 8 sectores (Dirección, Análisis, Redes y contenido, Diseño y animación, SEO y landings, Bots y captación, Ingeniería, Asistente personal); la tarea tiene alcance (un rubro, varios, los 4). Gemini ordena dentro del tope de gasto; «Arrancar ahora» despierta a Claude; «Que lo haga Gemini» corre en modo arena | `src/lib/oficina/*`, `src/lib/alcance.ts`, `A/api/oficina/*` |
| Cerebro del panel | Lee los `cerebro/**/*.md` del despliegue y responde con su fuente; guarda lo enseñado en `cerebro_conocimiento` (rechaza datos personales y claves; nada se borra) | `src/lib/cerebro/*` |
| Jarvis y Asistente | Charla con Gemini que ve el panel y la memoria. Nada se ejecuta solo: queda como propuesta hasta el «Sí» (de un clic a código de acceso, según el riesgo). Parte del día sin gastar IA, charlas guardadas | `src/lib/jarvis/*`, `src/lib/asistente/*` |
| Estadísticas, salud y avisos | Cada indicador se define una vez (contador y lista usan la misma consulta). Salud registra cada latido, fallas, líneas caídas y calidad baja (pausa campañas) y avisa por celular y avisos web | `src/lib/indicadores.ts`, `src/lib/salud/*`, `src/lib/push.ts` |
| Redes y contenido | Publica con Metricool, cola de publicación, política por canal, auditoría de landings | `src/lib/redes/*`, `contenido/*`, `seo/*` |
| Sesión y permisos | Un solo código general, sin cuentas ni permisos por rubro. Cookie firmada: vence a los 7 días sin uso y a los 30 en total; 5 intentos desde un origen pausan 15 minutos. El middleware corta lo que no tiene sesión y cada ruta lo vuelve a comprobar (`requireSession`); lo delicado pide el código otra vez y queda en `access_events`. Pausa general: interruptor global que frena respuestas del bot y campañas | `src/middleware.ts`, `src/lib/acceso/*`, `src/lib/automation-pause.ts` |

## Rutas de API

Todas piden sesión salvo las públicas del middleware (`/api/acceso/ingresar`, `/api/webhooks/*`, `/api/campaigns/tick`, `/api/landing`; cada una con su verificación). Métodos sacados de las funciones exportadas. `*` agrupa rutas hermanas.

| Ruta | Método | Para qué |
| --- | --- | --- |
| `/api/acceso/{ingresar,pin,salir,cerrar-otras,pausa,tareas-servidor}` | POST (tareas-servidor también GET) | Ingresar, cambiar código, salir, cerrar otras sesiones, pausa general, ejecutor de tareas |
| `/api/adjuntos/*`, `/api/audios/*` | GET, POST | Abrir y guardar originales; audio a texto e interruptor de audios |
| `/api/agenda/*`, `/api/calendario*` | POST, GET, PATCH | Horarios de atención, huecos libres y excepciones del calendario |
| `/api/appointments/[id]` (+`/cancel`, `/mover`), `/api/contacts/[id]/appointments` | POST | Cambiar, cancelar, mover y agendar citas |
| `/api/agent/process`, `/api/agents/[area]` | POST | Disparar un turno del bot; entrada por área civil o penal |
| `/api/agentes/*` | GET, POST, PATCH | Ajuste, asignaciones, biblioteca, conocimiento, corpus, crear, evaluación, ficha, informes, modelo, pedidos, probar-real, publicar, roles, simulador |
| `/api/asistente`, `/api/asistente/general*`, `/acciones/[id]*`, `/charlas*` | GET, POST, PATCH, DELETE | Asistente del perfil y general, confirmar o deshacer propuestas, charlas guardadas |
| `/api/bandeja-claude*` | GET, POST, PATCH | Dejar y descartar tareas para Claude |
| `/api/bases*` | POST, DELETE | Importar base, URL firmada de subida, archivar (el DELETE archiva) |
| `/api/campaigns*` | POST, PATCH, DELETE, GET | Crear (borrador), editar, lanzar, pausar, preparación, estado, archivar, agregar base, destinatarios, importar, plan |
| `/api/campaigns/tick` | POST, GET | **Latido**: avanza campañas y todas las tareas automáticas (protegida con `CRON_SECRET`) |
| `/api/contenido*` | GET, POST, PUT, PATCH | Panorama, auditoría, brief, piezas, política por canal |
| `/api/conversations/[id]/*`, `/api/contactos/*`, `/api/contacts/[id]` | GET, POST, PATCH | Mensajes, subir foto o video, prender o apagar la IA (apagarla es tomar el chat); buscar y exportar CSV; marcar derivado |
| `/api/jarvis/*`, `/api/cerebro/*`, `/api/laboratorio/*`, `/api/hoy/descartar`, `/api/inbox`, `/api/resumen/lista` | GET, POST, PATCH | Jarvis (charla, parte, tablero), cerebro (preguntar, enseñar), laboratorio (historial, simulador), cerrar descartes de Hoy, lista del Inbox, quiénes hay detrás de una cifra |
| `/api/landing`, `/api/limpieza`, `/api/lineas/numero`, `/api/studios` | POST, GET | Formulario de landings (pública), reclasificación por tandas, números que informa Meta, alta de un estudio |
| `/api/marketing/*` | POST, GET, DELETE | Auto-outreach, ejecutar base, extraer, presupuestos, scraping, cola nacional, Excel |
| `/api/notification-phones*`, `/api/profile/phone`, `/api/push/*` | GET, POST, DELETE | Destinatarios de avisos y dispositivos con avisos web |
| `/api/oficina*` | GET, POST, PATCH | Estado y tareas, «Que lo haga Gemini», «Arrancar ahora» |
| `/api/oportunidades/[id]` | POST | Derivar, no derivar, captar, perder, atención humana, seguimiento, resultado posterior, zona |
| `/api/perfiles/*` | GET, POST, PATCH | Perfil y líneas, atención 24 h, conocimiento, estado, laboratorio, marca |
| `/api/plantillas/*` | GET, POST | Archivo, asignaciones, enviar a Meta, opciones, propuestas CSV, sincronizar |
| `/api/recontacto`, `/api/seguimiento/*` | GET, POST, PATCH | Recontacto dentro de 24 h, seguimiento automático, repesca, tareas |
| `/api/redes/*`, `/api/seo/search-console/*` | GET, POST, PUT, DELETE | Accesos, Metricool, Facebook, Instagram, publicidad, WhatsApp, piezas; Search Console |
| `/api/revision/*` | GET, POST | «Ahora no», detenciones, incidencias, retenidos |
| `/api/wasender/*` | GET, POST, PATCH | Líneas por QR y plantillas de Wasender |
| `/api/webhooks/{whatsapp,meta,wasender}` | GET, POST | Webhooks de Meta y Wasender (públicas, firma verificada) |
| `/marca/[archivo]`, `/piezas/[id]/[archivo]`, `/redes-pieza/[archivo]` | GET | Imágenes: íconos de marca, piezas de contenido y plan de redes (fuera de `/api`) |

## Datos

Nombres de `create table` en `supabase/migrations/`.

| Tabla(s) | Para qué |
| --- | --- |
| `rubros` | Los cuatro rubros (no la crea el repo; ver Dudas) |
| `contacts`, `contact_identities`, `conversations`, `messages`, `message_attachments`, `message_status_events` | Personas, chats, mensajes, adjuntos y estados de entrega |
| `opportunities`, `opportunity_events` | Cada consulta, con estados que coexisten (captación, derivación, seguimiento), e historial |
| `capture_events`, `capture_notices`, `contact_detentions`, `contact_calendar_exceptions`, `incidences`, `webhook_quarantine` | Captaciones con evidencia, detenciones, excepciones de calendario, incidencias y mensajes retenidos |
| `channels`, `profile_lines`, `studios`, `admin_*`, `brand_briefs`, `personalizacion_perfil` | Canales, líneas por perfil, estudios, avisos, marca y menú a medida |
| `imported_bases`, `imported_base_rows`, `campaigns`, `campaign_contacts` | Bases y campañas con sus destinatarios |
| `followup_tasks`, `wasender_segundos_intentos`, `limpieza_movimientos`, `appointments`, `availability_*`, `cita_tareas` | Seguimiento, segundos intentos, limpieza, citas y disponibilidad |
| `whatsapp_templates`, `whatsapp_template_syncs`, `template_assignments`, `template_evaluations`, `wasender_lineas`, `wasender_plantillas`, `wasender_eventos` | Plantillas de Meta y líneas y plantillas de Wasender |
| `ai_agents`, `ai_agent_prompt_history`, `agent_turn_logs`, `agent_library*`, `agent_assignments`, `agent_roles`, `agent_modules`, `agent_requests`, `agent_incidents` | Bots, historial de instrucciones, turnos, biblioteca, asignaciones, roles, módulos y pedidos de mejora |
| `bot_knowledge_*`, `bot_informes_mejora` | Conocimiento por versiones e informes de mejora |
| `bot_lab_*`, `agent_experiment*`, `model_comparisons`, `training_*`, `eval_*`, `simulation_*`, `tuning_jobs` | Laboratorio, comparación de agentes (cerrada en pantalla el 21/10), entrenamiento y simulaciones sintéticas |
| `asistente_*`, `bandeja_claude`, `oficina_arranques`, `cerebro_conocimiento` | Propuestas y charlas del asistente, tareas para Claude, arranques de la Oficina, lo aprendido |
| `content_*`, `landing_*`, `search_console_connections` | Contenido de redes, auditorías y formularios de landings, Search Console |
| `marketing_*` (leads, events, budgets, extracciones, scrape_jobs) | Marketing |
| `access_pin`, `access_events`, `access_origin_limits`, `push_subscriptions`, `push_deliveries` | Código general, eventos de acceso, límite de intentos y avisos web |
| `system_settings`, `ops_change_log`, `etapa1_reconciliacion` | Ajustes (pausa, último latido, tope de gasto, tareas del servidor), registro de cambios, reconciliación |

## Tareas programadas y configuración

**`vercel.json`** solo fija la región (`gru1`); **no define crons**. El latido lo dispara la base: la migración `0639_latido_pg_cron.sql` crea el job `campaigns-tick` de pg_cron, que cada minuto llama a `/api/campaigns/tick` (plazo 55 s) y lee el secreto de Supabase Vault, nunca del repo.

Cada latido (`A/api/campaigns/tick/route.ts`): campañas; seguimiento, caídos y descartes; recontactos; turnos perdidos; citas y piezas vencidas (si el ejecutor de tareas está prendido); calidad de líneas; plantillas a Meta; Marketing (extracción, presupuestos); formularios de landings; gasto de Gemini; registro y avisos de falla.

**Variables de entorno, por nombre** (de `env.example`; sin valores). Base: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. IA: `GEMINI_API_KEY`, `GEMINI_MODEL`. WhatsApp Meta: `WHATSAPP_{CIVIL,PENAL}_{PHONE_NUMBER_ID,ACCESS_TOKEN,WABA_ID}`, `WHATSAPP_VERIFY_TOKEN`. Instagram y Facebook: `META_APP_ID`, `META_APP_SECRET`, `META_VERIFY_TOKEN`, `FACEBOOK_{CIVIL,PENAL}_PAGE_ID`, `FACEBOOK_{CIVIL,PENAL}_PAGE_ACCESS_TOKEN`, `INSTAGRAM_{CIVIL,PENAL}_BUSINESS_ID`. Otras: `LANDING_WHATSAPP_TEMPLATE`, `ADMIN_WHATSAPP_PHONE`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`.

Nombres que el código lee y **no figuran en `env.example`** (búsqueda de `process.env.` en `src/`): `ACCESS_PIN`, `ACCESS_PIN_RESET`, `SESSION_SECRET`, `ADMIN_WHATSAPP_PHONES`, `META_APP_SECRETS`, `LANDING_HOSTS`, `LANDING_ORIGINS`, `LABORATORIO_MODELOS`, `GCP_PROJECT_ID`, `GCP_REGION`, `GCP_BUCKET`, `GCP_TUNING_BASE_MODEL`, `OUTSCRAPER_API_KEY`, `OFICINA_DISPARO_URL`, `OFICINA_DISPARO_TOKEN`, `OFICINA_DISPARO_BETA`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `VERCEL_ENV`, `VERCEL_PROJECT_PRODUCTION_URL`. Las líneas de los otros tres perfiles usan `WHATSAPP_<AREA>_*`, que se arma en código.

## Dudas

1. **Versión leída.** Commit `39e4531`, que es el último de `main` en GitHub al 29/11 (la copia local de `main` estaba vieja; no cambia nada).
2. **Qué está encendido.** El código dice qué existe, no qué está activo (pg_cron, ejecutor de tareas, Wasender); comprobarlo en la base.
3. **Tabla `rubros`.** El código la consulta y `src/lib/rubros.ts` cita una migración «add_rubros_multirubro», pero ninguna de las 92 del repo la crea; no se vio su estructura.
4. **Código sin salida.** `/telefono/*` y `CasoCard` no tienen uso; no se sabe si se borran o se reactivan.
5. **Docs atrasados.** `cerebro/03-crm-y-bots.md` dice que no hay pantalla Laboratorio; hoy existe `/laboratorio`. Manda el código.
6. **Operaciones del Asistente.** `03` habla de 77; no se contaron sin ejecutar el código. Tampoco se confirmó si «Compartir…» de la ficha abre WhatsApp como `CasoCard`.
7. **Otras Configuraciones.** Se leyó la de Jurídico; las otras tres se suponen iguales por la estructura de carpetas.
