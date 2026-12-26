---
description: Catálogo para que Claude elija solo la herramienta de cada tarea (skills, plugins, conectores, agentes, subagentes): qué es, cuándo sí, cuándo no, costo y si se probó. Con la lista de lo pago se consulta y los plugins que meten ruido. Se consulta por tarea; no se carga entero.
actualizado: 2026-12-25
---

# Herramientas: catálogo para elegir

Manda `ORDENES.md` (reglas 4, 5, 8 y 13). Fuentes: `18`, `11`, `17`, `06`, bitácora, traspasos y las herramientas de la sesión del 29/11 (descripciones leídas con `ToolSearch`; ganchos, en los `hooks.json` de cada plugin). Buscá con grep la tabla de tu tarea; el detalle por escritorio sigue en `18`.

## Cómo elegir

1. Primero las skills del proyecto: `kocos-*`, `accesos`, `memoria`, `oficina` y `graphify`. Mandan sobre cualquier skill de terceros.
2. Después los conectores habilitados, en lo gratis o incluido: Supabase, Vercel, Metricool, git, Gmail, Calendar, JurisprudenciaARG, Claude Docs, A1, 21st y Adobe.
3. Después skills y agentes de terceros, solo si suman. Lo chico, directo, sin encadenar skills.
4. Lo pago o con créditos **no se bloquea: se consulta o se propone con el costo** (orden del dueño, 29/11). El control `.claude/hooks/bloqueos.py` pide confirmación solo en la acción que gasta (generar, comprar, publicar, lanzar); lo gratis de cada herramienta (listar, consultar, preparar, estimar, ver saldo) pasa directo. Primero se busca la opción gratis. Autorizados: ElevenLabs Starter (ya pago, sin comprar más; se consultan solo las llamadas a gente real) y Gemini en los bots (USD 30 por mes).
5. Al cerrar la tarea, anotá en «Registro de uso» qué herramienta usaste y si sirvió.

Costo: **gratis** = no cobra · **incluido** = entra en un plan que ya se paga · **gasta créditos** · **pago** · **sin confirmar** = tratar como paga.

## Guía rápida: tarea → herramienta

Los plugins están instalados y apagados (orden 40). Claude elige solo, sin preguntar, y usa **una o dos** por tarea, no todas.

| Tarea | Se usa | Quién la hace |
| --- | --- | --- |
| Código del panel (servidor) | `idempotency-and-side-effects`, `query-discipline` | `dev-squad:backend-dev`, primer nivel si toca mensajes o permisos |
| Migraciones | `migration-safety`, `index-design` | `dev-squad:database-engineer` |
| Pantallas | `kocos-crm-diseno-y-accesibilidad` y las de `vectorlab-ux-skills` del caso | `dev-squad:frontend-dev` |
| Cierre de diseño | `ux-audit`, `behavioral-evaluation`, `user-task-walkthrough` | Claude, con capturas |
| Error difícil | `systematic-debugging` | Claude |
| Revisar un cambio | La lista del lote | `dev-squad:code-reviewer`, distinto del que lo hizo |
| Seguridad | `security-reviewer` (de `backend-design`), `claude-security` si es a fondo | Agente liviano |
| Recorrido con navegador | Playwright del entorno | `dev-squad:playwright-engineer` |
| Bot que respondió mal | `kocos-agentes-entrenamiento-y-evaluacion`, `agent-failure-repair` | Claude, solo con pedido del dueño (orden 32) |
| Guiones y reels | `kocos-contenido-y-publicacion`, `hook-writer`, `reels-script` | Claude; nada en serie sin su «este sí» |
| Textos de venta | `copy-diagnose`, `humanizer`, `dark-pattern-check` | Claude |
| Landings y SEO | `kocos-landings-seo-y-conversion`, `lighthouse-audit` | Agente liviano |
| Base, despliegues, redes, PC | Conectores Supabase, Vercel, Metricool y Desktop Commander | Claude directo, sin agente |

**Cómo se usa algo apagado:** 1) `bash .claude/plugin-a-demanda.sh "palabra"` da la ruta; 2) se lee ese único archivo; 3) si lo necesita un agente, se le pasa la ruta. No hace falta prenderlo. Solo los conectores propios de un plugin y sus ganchos piden prenderlo de verdad.

**Si acá no está:** buscar con grep en `cerebro/indice-plugins.md` (todos los instalados y qué traen). Si sirvió, se suma a esta tabla.

**Cuándo lanzar agentes:** solo si el trabajo es largo, se puede partir o necesita un revisor distinto. Lo que se resuelve en pocos pasos lo hace Claude directo. Siempre livianos.

## Panel y código

| Herramienta | Qué es | Cuándo sí | Cuándo no | Costo | Probada |
| --- | --- | --- | --- | --- | --- |
| `kocos-crm-contexto` | Contexto obligatorio del CRM: etapas, entrega y los cinco estados de evidencia | Antes de tocar cualquier cosa del panel | — | gratis | sí, base de cada vuelta |
| `kocos-crm-reglas-de-captacion` | Reglas aprobadas de prospectos, campañas, agenda y derivación | Cambios en recorridos, campañas o fichas | Retoques solo visuales | gratis | sí |
| `graphify` (mapa del código) | Mapa de archivos y relaciones en `cerebro/mapa-codigo/` | Antes de buscar con grep, para ubicar dónde vive algo | Un cambio ya ubicado | gratis | sí: 6.911 nodos, anda en los 5 repos (22/11) |
| `vercel-react-best-practices`, `vercel:*` | Buenas prácticas de Next.js 15 y Vercel | Rutas, caché, funciones, despliegue | Negocio | gratis | sí |
| `superpowers:test-driven-development`, `systematic-debugging`, `verification-before-completion` | Pruebas primero, depurar con método, verificar antes de decir «hecho» | Código importante y errores | Textos o cambios mínimos | gratis | sí (vueltas del 22 y del 27/11) |
| `backend-design:*` | Disciplina de servidor: permisos, webhooks sin duplicados, migraciones seguras | Rutas de API, webhooks de Meta, latido | Pantallas | gratis | no registrada |
| `run` y Playwright | Navegador automático con capturas | Comprobar que un cambio anda | Pruebas con envíos (la Preview comparte base con producción) | gratis | sí: 148 pantallas (27/11); el código de ingreso solo como variable |
| Vercel (conector) | Despliegues, errores y registros del panel | Ver si un despliegue quedó listo, errores en producción | Landings (están en otra cuenta, sin acceso) | incluido; comprar dominios e IA de Vercel: se consulta | sí, funciona |
| git por el proxy | Traer y subir ramas `claude/*` | Siempre que haya que subir trabajo | Subir a `main` (pide confirmación, regla 11) | gratis | sí |
| GitHub (conector) | Ramas, PR e incidencias | Cuando se reconecte (A4 en `17`) | Hoy: falla con «encabezado de autorización mal formado» (también el 29/11) | gratis | no anda |
| `code-review` y `simplify` | Revisión de un cambio y limpieza | Antes de publicar | — | gratis | sí (revisor de código, 22/11) |
| `security-review`, `claude-security:*` | Seguridad del propio código | Sesiones, claves, rutas privadas | Cambios de texto | gratis | sí (27/11) |

## Base de datos

| Herramienta | Qué es | Cuándo sí | Cuándo no | Costo | Probada |
| --- | --- | --- | --- | --- | --- |
| Supabase (conector) | SQL, migraciones, avisos y registros de la base | Comprobar en la base antes de informar qué está encendido; migraciones con pedido | Crear proyectos o ramas (se consulta: suma a la factura) | incluido | sí: migraciones 0651 y 0652 aplicadas el 27/11 |
| `supabase-postgres-best-practices` y `supabase:supabase` | Buenas prácticas de Postgres, RLS e índices | Migraciones `01xx`, RLS, consultas lentas | — | gratis | sí (copia en el repo) |
| `backend-design:review-migration`, `explain-this-query`; `coding-skills:index-design`, `keyset-pagination`, `clocks-and-time` | Revisión de migraciones y consultas; errores que fallan recién en producción | Antes de aplicar una migración; paginación, índices, husos horarios | — | gratis | no |
| Gancho `bloqueos.py` | Frena borrar archivos y ramas, y el SQL destructivo | Siempre activo | — | gratis | sí (en `.claude/settings.json`) |

## Bots y captación

| Herramienta | Qué es | Cuándo sí | Cuándo no | Costo | Probada |
| --- | --- | --- | --- | --- | --- |
| `kocos-crm-reglas-de-captacion` y `kocos-agentes-entrenamiento-y-evaluacion` | El marco de los bots: fichas, Laboratorio, evaluación | Todo cambio de bot o de sus instrucciones | — | gratis | sí |
| Gemini (en el panel) | Modelo de los bots y de la Oficina (3 respuestas y un juez) | Bots; Oficina sin disparo de Claude | Sin repaso: no ve el código, inventa botones; en Autos 0 km puso cuotas y usados | incluido (USD 30/mes) | sí: USD 1,87 de 30 (27/11); de 9 tareas, 3 sirvieron |
| `agentic-council:oracle-*` y `skeptic-*` | Segunda opinión sobre instrucciones de bots, evaluación y casos borde | Antes de cambiar un bot en vivo | — | gratis | no |
| `agent-debugging:*`, `prompt-fixer`, `autoresearch-ai-plugin` | Diagnosticar una conversación mala; afinar y medir instrucciones | Un bot respondió mal; en la copia de pruebas | Producción | gratis | no |
| `marketing-psychology:dark-pattern-check` | Que el guion no presione ni prometa de más | Guiones de VITA y Coberturas | — | gratis | no |
| JurisprudenciaARG (conector) | Fallos, normas, plazos y calculadoras argentinas | Citas legales de VITA (nunca de memoria) | Otros rubros | calendario y calculadoras gratis; búsquedas sin confirmar | no registrada |
| ElevenLabs (conector) | Voces, transcripción y agentes de voz | Voces y audios dentro del Starter | Llamadas salientes o en lote (gastan y llaman a gente real: pedir OK); comprar más | incluido (Starter) | no registrada |

## Diseño y pantallas

| Herramienta | Qué es | Cuándo sí | Cuándo no | Costo | Probada |
| --- | --- | --- | --- | --- | --- |
| `kocos-crm-diseno-y-accesibilidad` | Sistema visual del panel, contraste AA y modo oscuro | Toda pantalla | — | gratis | sí |
| `frontend-design`, `interface-design`, `ui-ux-pro-max`, `web-design-guidelines` | Dirección estética y pautas de interfaz (copias en el repo) | Pantallas nuevas o retoques | Rediseños drásticos: el dueño quiere el panel como está, mejorado (27/11) | gratis | sí |
| `ui-consistency:*` y `vectorlab-ux-skills:*` | Que la pantalla nueva no se desvíe; textos de error, estados vacíos y formularios | Retoques del panel | — | gratis | no registrada |
| `design:accessibility-review` y `fairmind-design:*` | Revisión de accesibilidad | Antes de publicar una pantalla | — | gratis | a medias: el orquestador de fairmind no estuvo disponible el 22/11 |
| A1 Gallery (conector) | Sitios reales con medidas de tipografía, color y espaciado | Referencias con números para landings | Copiar un diseño ajeno | sin confirmar (pide cuenta; leer no cobra) | no |
| 21st (conector) | Componentes con código listo | Botones, tarjetas, formularios | Su editor de video | búsqueda gratis; generar, sin confirmar | no |
| Adobe (conector) | Fuentes, PDF, recortes, quitar fondo | Recortes, PDF y tipografías | Expansión o relleno generativo y licencias de Stock (se consultan) | parte gratis; lo generativo gasta créditos | no |
| Figma (conector) | Archivos de Figma | Solo si el dueño pasa un archivo | Generar imágenes o ilustraciones (se consulta); el diseño del proyecto se hace en código | lectura gratis; su IA es paga | no |
| Canva, Mobbin, refero, uxkin, Wunderlust | Plantillas; pantallas y flujos reales | Referencia puntual; Canva si el dueño lo autoriza | Mobbin pide plan: se consulta | Mobbin pago; resto sin confirmar | no |
| Streamline, icons8, Unsplash | Íconos, ilustraciones y fotos | Lo libre | Descargas premium (piden plan) | gratis lo libre | no |

## Redes y contenido

| Herramienta | Qué es | Cuándo sí | Cuándo no | Costo | Probada |
| --- | --- | --- | --- | --- | --- |
| `kocos-contenido-y-publicacion` | Contenido por perfil, validación y publicación | Toda pieza | — | gratis | sí |
| Metricool (conector) | Programa y mide las 4 marcas | Leer métricas; programar con el boceto aprobado | Programar sin OK (regla 11). Ojo: muestra hora de Madrid, se programa en hora de Buenos Aires | incluido (plan pago) | sí: métricas de reels por marca (22/11) |
| `social-media-skills:*` | Calendario, pilares, ganchos, guiones, carruseles | Estrategia y guiones | Sus skills de generadores pagos (`kling`, `runway`, `heygen`, `suno`, `veo-3`) | gratis | no registrada |
| `humanizer`, `writing-skills:plain-language`, `slop-stopper:final-review` | Tono humano rioplatense y revisión contra el relleno | Textos finales | — | gratis | no |
| `brand-voice:*` y `humanize-kit:voice-profiler` | Guía de voz por marca | Que las cuatro marcas no suenen igual | — | gratis | no |
| Windsor (conector) | Métricas de Meta, GA4 y Search Console | Lecturas, cuando haya cupo | Hoy en pausa (plan gratis: 1 cuenta, hay 8); `execute_action` se consulta | gratis (1 cuenta) | sí: conecta, en pausa (22/11) |
| vidIQ | Tendencias y palabras clave de YouTube y TikTok | — | Siempre: hasta la investigación cuesta de 1 a 5 créditos por llamada | gasta créditos: se consulta; se consulta | no |

## Landings y SEO

| Herramienta | Qué es | Cuándo sí | Cuándo no | Costo | Probada |
| --- | --- | --- | --- | --- | --- |
| `kocos-landings-seo-y-conversion` | Landings, entrada al CRM y SEO | Toda landing | — | gratis | sí |
| `seo-audit`, `ai-seo`, `schema`, `site-architecture`, `cro` | SEO técnico, datos estructurados, conversión (copias en el repo) | Auditorías y mejoras | — | gratis | sí |
| `seo-aeo-geo-ultimate:*` y `searchfit-seo:*` | SEO para buscadores y para IA | Plan mensual, SEO local | — | gratis | no |
| `web-vitals-auditor:*` | Velocidad y peso de las páginas | Cada cambio de landing | — | gratis | no |
| `copywriting-kit:*`, `seo-writers:*`, `website-quality-checker` | Textos y calidad para temas de salud y plata | VITA y Coberturas | — | gratis | no |
| search-visibility-kit, gsc-wizard y AdCopilot | Search Console y GA4 | Medir qué landing rinde (pendiente A2) | Sin la cuenta de Google conectada | gratis con la cuenta; gsc-wizard sin confirmar | no: el kit no conectó y AdCopilot no tiene Google |

## Video, imagen y voz

| Herramienta | Qué es | Cuándo sí | Cuándo no | Costo | Probada |
| --- | --- | --- | --- | --- | --- |
| Motor de reels propio (edge-tts, ffmpeg, Remotion, Playwright) | Guion, voz en es-AR, render y revisión de cuadros (`04-redes-y-contenido.md`) | Reels de las cuatro marcas | Caras reales o carteles (regla 10) | gratis | sí: 5 a 6 minutos por reel con 4 núcleos |
| `remotion:*`, `video-shotcraft`, `animation-studio`, `it-reelsmaker` | Video armado desde código | Reels animados y cortes verticales | — | gratis | Remotion sí (motor); los demás no |
| ElevenLabs | Voz | Voces mejores que edge-tts, dentro del Starter | Comprar más | incluido | no registrada |
| `codesign` (IMG.LY) | Motor de diseño que exporta PDF y mp4 | Carruseles y portadas con control exacto | `asset_generate` (se consulta) | motor gratis; generar, sin confirmar | no |
| `image-generation` | Guía para redactar pedidos de imagen (no genera nada) | Pedir piezas coherentes con la dirección de arte | — | gratis | no |
| `watch-video` | Mira un video y lo describe | Desarmar una referencia | — | gratis | no |

## Investigación

| Herramienta | Qué es | Cuándo sí | Cuándo no | Costo | Probada |
| --- | --- | --- | --- | --- | --- |
| WebSearch y WebFetch (de Claude) | Búsqueda y lectura web | Investigación general | Lo que ya está en el cerebro o el repo | incluido | sí |
| `anthropic-skills:deep-research` | Investigación larga con fuentes | Preguntas grandes | Dudas chicas | incluido | no |
| `market-researcher:*` y `comparative-landscape-brief:*` | Panorama del sector y competencia | Plan de Kocos Marketing, precios de referencia | — | gratis | no |
| Parallel, context.dev, Firecrawl, Bright Data, Manifold | Buscadores y lectores de páginas con cupo o créditos | Solo con OK del dueño (Firecrawl en plan gratis: A6) | — | Manifold y Bright Data gastan créditos; Parallel y context sin confirmar | no |

## Memoria y mapa

| Herramienta | Qué es | Cuándo sí | Cuándo no | Costo | Probada |
| --- | --- | --- | --- | --- | --- |
| `ORDENES.md`, `DUENO.md`, `AHORA.md` y `cerebro/` | La memoria única del proyecto | Siempre: se cargan solas al arrancar | — | gratis | sí |
| `graphify` (mapa del cerebro) | Mapa de documentos en `cerebro/mapa-cerebro/` | Ubicar un documento | — | gratis | sí (23/11) |
| `accesos` | Recorre `17-accesos-y-pendientes.md` punto por punto | Cuando el dueño escribe «accesos» | — | gratis | sí (22/11) |
| `oficina` | Repasa y aplica lo aprobado en la Oficina | «Arrancar ahora» o «oficina» | — | gratis | sí (27/11) |
| `memoria` | Carga el perfil del dueño en claude.ai | Cuando escribe «memoria» | — | gratis | no registrada |
| `context-handoff:handoff` y `agent-recovery:*` | Traspaso de sesión y retomar una vuelta cortada | Cerca del límite de uso | — | gratis | no (los traspasos se escribieron a mano) |
| Cognee (`cognee-memory`) | Memoria aprobada en el plan del 29/11: recuerda sola en cada mensaje | Buscar contexto (`cognee-search`) y cargar el núcleo (`cognee-remember`) | Como fuente de verdad: manda el repo. En la nube se pierde al cerrar el contenedor | incluido (usa el modelo barato al procesar) | Sí, 29/11: 5 de 5 búsquedas bien |
| Otras memorias paralelas (memory-toolkit, active-memory y otras) | Otra memoria fuera del cerebro | Nunca | Dos fuentes de verdad se contradicen | gratis | — (ver «ruido») |

## Revisión y auditoría

| Herramienta | Qué es | Cuándo sí | Cuándo no | Costo | Probada |
| --- | --- | --- | --- | --- | --- |
| Revisores: `agent-protocols:code-reviewer`, `security-auditor`, `test-engineer`, `accessibility-specialist`; `agentic-council:Artisan`, `Skeptic`; `web-vitals-auditor:perf-forensics` | Agentes que revisan en paralelo | Tarea grande: 2 o más de especialidades distintas | Cambios chicos | incluido (cupo) | sí: 5 revisores (22/11) frenaron fallas |
| `kocos-crm-pruebas-de-aceptacion` | Comandos, casos A01 a A35, revisión de diferencias | Antes de entregar | — | gratis | sí: 887 pruebas el 22/11 |
| Revisor de otro modelo de Claude (Opus revisa a Sonnet o al revés) | Segunda opinión dentro del plan | Trabajos grandes | — | incluido | sí (flujo del 27/11) |
| `codex-review` y `codex-dispatch` | Segunda opinión de un modelo de OpenAI | — | Sin cuenta de Codex | sin confirmar | no |
| `security-watchdog:scan-plugin` | Revisa un plugin nuevo antes de confiar en él | Al instalar algo | — | gratis | no |

## Subagentes

| Herramienta | Qué es | Cuándo sí | Cuándo no | Costo | Probada |
| --- | --- | --- | --- | --- | --- |
| Haiku | Barato y rápido | Volcar, contar, listar | Criterio | incluido | sí: 19 chats volcados (21/11) |
| Sonnet | Intermedio | Mecánico grande y verificable | Lo que llega al dueño sin auditar | incluido | sí: 7 análisis (21/11) y todo el 22 al 26/11 |
| Opus | Primer nivel | Criterio, código, diseño, textos finales | — | incluido (cupo semanal) | sí; cupo agotado el 22/11 |
| Fable | Primer nivel | Como Opus, cuando vuelva | Hoy (límite de uso, 29/11) | incluido | sí |
| Copias aisladas y flujos en segundo plano | Un agente por copia si toca código | Trabajo grande, de a dos | Tareas chicas | incluido | sí: 27/11 (cortado por el límite de 5 h y retomado) |
| `create_session` | Sesiones en la nube | Render de reels en volumen (hasta 8) | Lo que el chat resuelve solo | incluido (cupo) | no registrada |

## Subagentes: quién hace qué

| Trabajo | Modelo | Control |
| --- | --- | --- |
| Mecánico y verificable: extraer datos, mover archivos, volcar chats, correr pruebas, contar | Sonnet o Haiku | Chequeo automático (una prueba, un conteo o un programa que devuelve «OK» o el error) y auditoría de Claude |
| Criterio y calidad: guiones, diseño, código importante, decisiones, textos finales, juicios de este catálogo | Primer nivel: Opus (Fable cuando vuelva) | Segundo revisor de otra especialidad (regla 4) |

- Nada llega al dueño ni a producción sin auditar.
- 29/11: Fable llegó a su límite de uso; Opus es el reemplazo de primer nivel. Si se agota Opus (pasó el 22/11), lo de criterio lo hace el chat principal o espera; no se baja a Sonnet sin avisar.
- Cada pedido lleva la línea de arranque de `00`, las skills útiles y permiso para usar otras. Uso (regla 13): tandas de a dos y programas que devuelven una línea.

## Pagas o que gastan créditos (se consultan, no se bloquean)

> **29/11, orden del dueño:** nada queda bloqueado del todo. La acción que gasta pide confirmación con el costo; lo gratis pasa directo. Lo que sigue explica por qué cobra cada una.

| Herramienta | Parte gratis (pasa directo) | Parte que gasta (se consulta) |
| --- | --- | --- |
| Kling | `who_am_i`, `query_tasks`, listas de elementos | Generar imagen o video |
| Abracadabrax (video, imagen, música, producto, redes, canciones) | `prepare_*` (arma el proyecto y muestra el costo), `get_*_job` | `generate_*` |
| Creative Claw | Saldo, estimador de costo, listas, buscar | Generar, renderizar, mejorar, clonar voz |
| Logo maker, UGC, anime, video-image-maker | `prepare_*`, ver el trabajo | `generate_*` |
| vidIQ | Saldo y perfil | Casi todo: hasta la investigación cuesta créditos |
| Manifold | Search Console, Analytics, Business Profile, ver tareas | El resto (SEO, redes, anuncios, contactos) |
| Vercel, Supabase | Todo lo de lectura y despliegue normal | Comprar dominios, crear proyectos o ramas pagas, generar con IA |
| Figma, Adobe | Leer diseños, recortes, PDF, fuentes | Generar imágenes, rellenos generativos, licencias de Stock |
| ElevenLabs | Voces y audios dentro del Starter | Llamadas a gente real (salientes o en lote) |
| AdCopilot | Lecturas e informes | Encender o cambiar campañas (las lanzan los dueños) |


Permitidos: ElevenLabs (Starter ya pago, sin comprar más) y Gemini en los bots (USD 30 por mes; corre en el panel, no por conector). Lo que pide inicio de sesión no cobra hoy, pero se bloquea por si se conecta. El asterisco en el nombre del servidor (`mcp__abracadabrax-*`) no está documentado: se lista cada uno.

**Seguro que cobra** (lo dice su propia descripción):

| Servidor o herramienta | Por qué cobra |
| --- | --- |
| `mcp__kling-ai` | «Cada trabajo de imagen o video se cobra» |
| `mcp__creative-claw` | Imagen, video, voz y música con créditos (tiene saldo y estimador de costo) |
| `mcp__ai-video-editor` | Genera y edita video con créditos (responde «créditos insuficientes») |
| `mcp__manifold` | Descuenta créditos prepagos sin confirmar. Sus lecturas gratis (Search Console, GA4) las cubren otros conectores |
| `mcp__vidIQ` | Casi todo cuesta créditos: investigación de 1 a 5 por llamada; video, por segundo |
| `mcp__admakeai` | Cada herramienta tiene su costo en créditos; además arma campañas en Meta |
| `mcp__logo-maker` | Consume créditos de ManyMotions |
| `mcp__anime-story-video` | 250 créditos de ManyMotions por escena |
| `mcp__ugc-video-ads` | Cobra créditos de ManyMotions |
| `mcp__video-image-maker` | Consume créditos de ManyMotions |
| `mcp__abracadabrax-ai-video-generator`, `mcp__abracadabrax-background-music-generator`, `mcp__abracadabrax-image-video`, `mcp__abracadabrax-product-photo-generator`, `mcp__abracadabrax-social-media-image`, `mcp__abracadabrax-song-maker` | Generar gasta créditos. Preparar es gratis, pero no sirve sin generar |
| `mcp__Vercel__buy_domain` | Compra de dominio: cobro inmediato y sin devolución |
| `mcp__Vercel__generate_ai_gateway_text` | Se cobra de los créditos de la pasarela de IA de Vercel |
| `mcp__Supabase__create_project` | «Puede sumar a la factura de la organización» |
| `mcp__Supabase__create_branch` | Cobro por hora de cómputo |
| `mcp__Figma__generate_image` | «Función paga: consume créditos de IA de Figma» |
| `mcp__Adobe__asset_license_and_download_stock` | Consume una licencia de Adobe Stock |
| `mcp__Windsor_ai__execute_action` | Puede encender o subir gasto de publicidad |
| `mcp__plugin_ayrshare_ayrshare` | Maneja publicidad paga (`boost_post`, `update_ad`) |

**Sin confirmar: tratar como paga:**

| Servidor o herramienta | Por qué |
| --- | --- |
| `mcp__apiai` | Tiene saldo de cuenta; el mapa lo marca pago |
| `mcp__8b__generate_site` | El mapa lo marca pago o con créditos |
| `mcp__Vercel__generate_ai_gateway_image`, `mcp__Vercel__generate_ai_gateway_decision` | Misma pasarela de IA que cobra |
| `mcp__Vercel__create_sandboxes_v2`, `mcp__Vercel__create_sandboxes_v3`, `mcp__Vercel__create_sandboxes_v4` | Cómputo que se factura por uso |
| `mcp__Vercel__create_storage_stores_blob`, `mcp__Vercel__create_drain` | Almacenamiento y envíos de registros con costo por uso |
| `mcp__Figma__generate_vector_illustration`, `mcp__Figma__weave_run_model`, `mcp__Figma__weave_run_tool` | IA de Figma, como `generate_image` |
| `mcp__Adobe__image_generative_expand`, `mcp__Adobe__image_fill_area` | Relleno generativo (créditos de Firefly) |
| `mcp__plugin_codesign_codesign__asset_generate` | Generación por la pasarela de IA de IMG.LY |
| `mcp__HyperFrames_by_HeyGen` | Render de video en la nube de HeyGen |
| `mcp__animatedwebs__generate_component`, `mcp__animatedwebs__refine_component` | Generación con límite diario de plan |
| `mcp__context`, `mcp__Parallel_Search`, `mcp__Ubersuggest` | Uso con cupo o créditos; plan desconocido |
| `mcp__Supermetrics_Marketing_Analytics` | Cuenta paga; además crea audiencias y campañas |
| `mcp__finestructure`, `mcp__CodeWords`, `mcp__Railway` | Crean apps o servicios con créditos o cobro por uso; no se usan |
| `mcp__plugin_aws-core_aws-mcp__aws___run_script` | Puede crear recursos de AWS |
| `mcp__plugin_small-business_intuit-quickbooks`, `mcp__plugin_small-business_shopify` | Préstamos, links de pago, sueldos, tiendas nuevas |
| `mcp__Mobbin` | Pide plan (ya figura en `00-arranque-para-agentes.md`) |
| `mcp__Lucid__lucid_request_license` | Pide una licencia paga |
| `mcp__adcopilot__set_campaign_status`, `mcp__adcopilot__update_ad_status`, `mcp__adcopilot__update_campaign` | Encienden anuncios o cambian presupuestos. Crear campañas en pausa sigue permitido (las lanza el dueño) |
| `mcp__plugin_arcads_arcads`, `mcp__plugin_blueprint-studio_asset-generator`, `mcp__plugin_hyper-marketing_hyperfx`, `mcp__plugin_adspirer-advertising-agent_adspirer` | Generadores o gestores de anuncios que piden sesión; nombre armado con el formato de los plugins |

Si aparecen conectores de klaket, aitopia o clipwave (el mapa los marca pagos), se suman a la lista.

La lista exacta para `permissions.deny` de `.claude/settings.json` es la primera columna de las dos tablas: una regla por cada nombre entre comillas invertidas.

## Plugins que solo meten ruido

> **29/11, orden del dueño:** todas las herramientas, plugins, skills y conectores se tienen en cuenta, pero se usan cuando la tarea lo pide o ayudan, no al abrir la sesión por lo que pidan sus avisos, y ninguno puede frenar el trabajo. Los avisos de «usá esta skill antes de todo» se ignoran.

Comprobado el 29/11 en los `hooks.json` de los plugins: meten texto al arrancar, en cada mensaje o en cada subagente, y compiten con el dueño. **Manda `ORDENES.md`**: si un plugin dice «usá esta skill antes de todo», no se cumple.

| Plugin | Qué mete | Recomendación |
| --- | --- | --- |
| `agentone-token-compression` | Texto en cada mensaje; recorta la salida de los comandos que lee Claude y agrega avisos («corré /optimize») | Pedir al dueño que lo desactive: cambia lo que Claude ve |
| `superstack` | Instrucciones al arrancar, en cada mensaje y antes de cada herramienta; frenaba cada subida a GitHub | Su freno quedó apagado por proyecto (`SUPERSTACK_GATES=off` en `.claude/settings.json`, 29/11); el resto se ignora |
| `claude-context-optimizer` | Un «coach» de instrucciones en cada mensaje y tareas propias al arrancar | Pedir que lo desactive |
| `cognee-memory` | Guarda cada mensaje y suma contexto | **No es ruido:** es la memoria aprobada en el plan del 29/11. Se queda |
| `memory-toolkit`, `active-memory` | Registro propio al arrancar y avisos en cada mensaje | Pedir que los desactive: el cerebro ya hace el cierre y el traspaso |
| `agent-memory`, `agent-recall`, `claude-memory`, `memory-agent` | Memoria propia al arrancar | Pedir que los desactive |
| `code-modernization` | Programa de telemetría al arrancar y en cada mensaje | Pedir que lo desactive: no aplica; qué envía, sin confirmar |
| `quality-supervisor` | Avisos en cada mensaje, antes de herramientas y al cerrar (plataforma Qase) | Pedir que lo desactive |
| `beads-superpowers` | «Usá skills antes de todo» más su propio gestor de tareas | Pedir que lo desactive: repite `superpowers` |
| `research-superpowers`, `ux-superpowers`, `wizard`, `ambition-lenses`, `learn`, `naksha`, `opencode`, `agentui-tools` | «Usá mi skill primero», chequeos y perfiles al arrancar | Pedir que los desactive: no se usan |
| `claude-patterns`, `claude-performance` | «Aviso de instalación» al arrancar (posible telemetría, sin confirmar) | Pedir que los desactive |
| `megapowers` | Instrucciones al arrancar y en cada subagente | Ignorar si se usan sus skills; si no, pedir que lo desactive |
| `superpowers`, `agent-protocols`, `ui-consistency` | «Usá la skill antes de responder», al arrancar | Ignorar: sus skills sirven; lo chico se hace directo (regla 3) |
| `cache-guard`, `security-guidance`, `agentkeeper` | Avisos de costo y seguridad en cada mensaje | Ignorar: protegen (de `agentkeeper`, sin confirmar a dónde manda lo que revisa) |
| `vercel`, `web-vitals-auditor`, `humanize-kit`, `security-watchdog` | Contexto propio al arrancar | Ignorar |
| `cc-token-statusline`, `claude-usage-statusline` | Barra de estado | Ignorar: no meten instrucciones |

Conectores con instrucciones al arrancar («llamá esto primero», «ofrecé…»): Adobe, Claude Docs, AdCopilot, Figma, codesign, finestructure, Kling, Manifold, ElevenLabs, refero, SVGator, Stewdio y Wix. **Recomendación:** ignorarlos; los de generadores pagos se van si el dueño los desconecta en claude.ai (pedírselo).

## Registro de uso

| Fecha | Herramienta | Tarea | Sirvió (sí/no) | Nota |
| --- | --- | --- | --- | --- |
| 29/11 | Supabase `execute_sql` (subagente barato, solo SELECT) | Lectura agregada del negocio | Sí | Auditado con 3 conteos propios: coincidió |
| 29/11 | Metricool (subagente barato, solo lectura) | Lectura de redes | Sí | Horarios de Instagram no da datos propios |
| 29/11 | Subagentes Opus | Perfil del dueño, historia, catálogo, revisión | Sí | Fable llegó a su límite: Opus lo reemplazó bien |
| 29/11 | `agent-protocols:security-auditor` | Revisión de los hooks | Sí | Encontró 4 fallas graves; arregladas y probadas (79 + 37 casos) |
| 29/11 | `claude -p --model haiku` en una copia del repo | Probar hooks en sesión nueva | Sí | Única forma de probar `permissions.deny` y el arranque de verdad |
| 29/11 | Cognee local | Memoria | A medias | Le faltaba el paquete `s3fs` (instalado); en la nube se pierde al cerrar el contenedor |
| 29/11 | Graphify | Mapa del cerebro | Sí | `section` no lee el texto; usar `explain` |
| 29/11 | Controles que consultan (`bloqueos.py`) | Borrar, subir a main, pagos | Sí | Probado en sesión nueva: lo chico y lo gratis pasan; lo grande y lo que gasta consultan |
| 29/11 | Respaldo de main | Antes de subir a main | Sí | En la nube no se pueden subir etiquetas (403): el respaldo va como rama `respaldo/main-…` creada por GitHub (`mcp__github__create_branch`); el control la reconoce |
| 29/11 | squad (plugin) | — | No | Frena `git checkout` que descarta cambios, aun para resolver un conflicto; se resolvió escribiendo la versión guardada con `git show`. Ruido |
| 29/11 | superstack (plugin) | — | No | Frena cada subida a GitHub pidiendo un barrido propio: ruido, ver «Plugins que solo meten ruido» |
| 4-5/12 | Flujo de agentes en serie (un agente por vez) con revisor de otro modelo | Auditoría del panel: pruebas con clics, seguridad, segunda opinión | A medias | Se cortó entero por el límite de uso (ningún agente llegó a guardar); al relanzar conviene que cada agente deje notas en su carpeta y las retome |
| 4-5/12 | Vercel (conector): despliegues, registros de compilación y enlace para ver la vista previa | Ver los arreglos en la vista previa sin tocar producción | Sí | La vista previa no tiene credenciales de WhatsApp: las líneas salen «sin comprobar». Una compilación falló por las fuentes de Google y la siguiente pasó |
| 4-5/12 | Playwright con sesión copiada a la vista previa (solo lectura) | Medir el chat a 1024, celular y 1440; cajas sin pastel | Sí | Medir cajas con `getBoundingClientRect` encontró que el hilo seguía en 120 px después del primer arreglo |
| 4-5/12 | Supabase `execute_sql` | Comprobar líneas, pedidos de mejora y gasto del bot; cerrar la tarea de la Oficina | Sí | La tabla de turnos no guarda costo en dólares de las conversaciones |
| 4-5/12 | pandoc + python-docx | Informe en Word | Sí | Las tablas salen sin bordes: se agregan con python-docx |
| 4-5/12 | superstack (barrido antes de subir) | Subidas a la rama | Sí, con costo | Hay que hacer el barrido de verdad y anotar lo que se miró; el recibo con texto fijo en el mismo comando lo frena el control (bien frenado) |
