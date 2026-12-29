---
description: Tablero priorizado. Quién lo hace (Claude / Responsable / Cowork), estado y bloqueo. Lo terminado baja a «Hecho» con fecha y estado de evidencia.
actualizado: 20/11/2026 06:15
---

# Pendientes y plan

Prioridad: **P0** hoy · **P1** esta semana · **P2** antes del 01/12 · **P3** después.

## 16/12 — Marketing: por qué no sale nada (ruta de envío investigada, sin tocar campañas)

Pregunta del dueño (sesión cortada «cómo quedó la ruta de envío de mensajes de marketing, qui…»): se retomó en otra sesión, sin nada a medias en la rama (0 archivos, 0 commits del 16/12). Esto es lo que se comprobó en la base, en solo lectura.

**Cómo es hoy la ruta:** una campaña de Marketing manda por Meta (línea «MARKETING», conectada) o por Wasender (línea «LINEA - KOCOS MARKETING», hoy desconectada). El motor (`tickCampaign`) es el mismo de los 4 rubros (ritmo, lotes, horario, frenos). La diferencia de Marketing es a quién le toca el mensaje: la campaña especial **«Prospección automática Marketing»** (nunca se activó: no existe en la base) elige el lead mejor calificado ya analizado por Gemini y arma el gancho; cualquier otra campaña de Marketing (bases cargadas, «Ejecutar base») reparte en orden de carga, **sin analizar ni armar gancho**.

**El problema real, confirmado:** la campaña «13/12/2026 - 14/12/2026» (Meta, línea MARKETING) quedó con la plantilla **mkt_propuesta_pdf** (la de apertura con PDF personalizado, exige análisis listo). Como es una campaña de base cargada (no la automática), sus contactos casi nunca tienen análisis: de 173, 159 nunca se analizaron y solo 14 están listos. Cada intento sin análisis falla con «El análisis del negocio no está listo» (19 fallos antes de que alguien la pausara). El dueño (u otro agente) ya la pausó hoy 19:44 con motivo «analisis», confirmando el diagnóstico de este lado.

**Por qué pasa:** choca la orden 15 (04/12: *todo* el primer mensaje de Marketing sale con PDF personalizado) con el código vigente, que solo arma ese PDF en la campaña automática. Una campaña suelta con la plantilla PDF no tiene forma de cumplir la orden: sus contactos nunca pasan por el análisis. La alternativa documentada en el código (16/10, `marketing/outreach.ts`) era usar una plantilla genérica sin gancho para estas campañas — pero esa decisión es anterior a la orden 15 y no se actualizó.

**Qué falta decidir (no se tocó nada, ninguna de las dos es chica):**
| Opción | Qué implica |
| --- | --- |
| A. Analizar antes de cargar | Que «Ejecutar base» (y cualquier alta manual) dispare el análisis de Gemini de cada contacto antes de sumarlo a una campaña con plantilla PDF; cuesta Gemini y tiempo por base. |
| B. Volver a la plantilla genérica | Campañas de base cargada usan `mkt_prospeccion_a` (sin gancho ni PDF) y el PDF personalizado queda solo para la prospección automática (activarla aparte). Más simple, pero no cumple la orden 15 para estas campañas. |

Mientras tanto: la campaña «13/12/2026 - 14/12/2026» sigue pausada (no se reanudó); los 14 leads con análisis listo no se tocaron. Hallazgo aparte, menor: la plantilla aprobada `mkt_propuesta_pdf` tiene una coma de más en el saludo («Soy , {{1}} de Kocos Marketing») — se corrige en Meta Business, no en código, y pide nueva aprobación.

**Actualización 16/12 (misma vuelta):** el dueño eligió la opción B, como estaba históricamente: primero la apertura genérica (sin análisis), el análisis recién cuando acepta escuchar la propuesta (lo hace el bot con `analizar_negocio` dentro del chat — eso ya estaba andando, no se tocó). Quedó la propuesta **5da84d4c** para pasar la campaña «13/12/2026 - 14/12/2026» de la plantilla `mkt_propuesta_pdf` a `mkt_prospeccion_a` (misma línea MARKETING). No envía nada; espera el botón del dueño. Los 19-20 destinatarios que ya fallaron con «análisis no listo» quedan en «fallo» (no se reintentan solos): si se quieren reactivar hace falta una acción aparte. Reanudar la campaña (lanzarla) sigue siendo decisión del dueño.

## 11/12 — pendientes en orden (manda sobre lo de abajo)

| # | Qué | Quién | Estado |
| --- | --- | --- | --- |
| 1 | Claude Code dentro del panel (orden 20): botón «Claude Code» y bloque de uso | Claude | En curso |
| 2 | Repasar la orden f8b94b9c (botón para subir el tope de la Oficina con autorización) | Claude | Sin repasar |
| 3 | Consejos de 20 (Coberturas, Autos, SEO Marketing, muestras Marketing): 10 borradores sin repasar | Claude | Pendiente |
| 4 | Artefactos | Claude | Pendiente |
| 5 | Landings con investigación | Claude | Pendiente |
| 6 | Jurado | Claude | Pendiente |
| 7 | Revisión senior | Claude | Pendiente |
| 8 | Repetir la auditoría completa | Claude | Pendiente |
| 9 | Migración 0691: cargar el secreto del cron en Vault | Dueño (OK) · Claude aplica | Pendiente |
| 10 | Muestras de contenido VITA | Dueño («este sí») | Pendiente |
| 11 | Reanudar la campaña «3000D Base Fría» (Coberturas) | Dueño | Pendiente (la pausó Claude a pedido del dueño) |
| 12 | Cambiar el código de ingreso al panel | Dueño elige · Claude prepara | Pendiente |
| 13 | Rotar el secreto del cron | Dueño decide · Claude verifica | Pendiente |
| 14 | ~~Publicar Cerebro, pantallas, diseño y arreglos de VITA~~ | Claude | **Hecho 11/12** (6a1f34b3, db08c6e3, ff773100) |
| 15 | ~~Claude en el panel (orden 19)~~ · ~~migraciones 0700 y 0701~~ · ~~clave de API cargada y comprobada~~ | Claude | **Hecho 11/12** (0eededd0; base y Vercel comprobadas) |
| 16 | ~~Oficina: 9 entregas aprobadas, resto cerrado con motivo~~ | Dueño · Claude | **Hecho 11/12** (nada borrado) |

## 29/11 — lo que dejó el cerebro vivo (manda sobre lo de abajo)

| # | Qué | Quién |
| --- | --- | --- |
| 29a | ~~Piezas programadas en Metricool hasta el 07/12~~ decidido por el dueño el 29/11: salen («dejá salir lo de Metricool»); no se tocan | — |
| 29b | ~~Freno de superstack~~ apagado por proyecto el 29/11. Desactivar (opcional) los demás plugins que meten instrucciones y compiten con `ORDENES.md` (lista en `herramientas.md` › «Plugins que solo meten ruido») | Dueño (configuración de plugins) |
| 29c | ~~Destinatarios de avisos~~: sin destinatario por decisión de los dueños (14/11); solo si lo piden | — |
| 29d | Corregir «Agencia Kocos» en 6 archivos de la landing de Autos | Claude (con OK para publicar) |
| 29e | Guardar el costo de cada turno de Gemini para que funcione el aviso del 80 % | Claude |
| 29f | ~~Revisar el validador de Marketing~~ Hecho 04/12: el 26,6 % eran contestadores automáticos, no el validador (retiene 1,1 %); arreglo de 2 falsas alarmas en el PR #87 | Claude |

## P0 — hoy (20/11)

| # | Qué | Quién | Nota |
| --- | --- | --- | --- |
| 1 | **Producir y programar el cronograma doble**: hoy solo hay 6 piezas nuevas; del 25/11 en adelante VITA, Coberturas y Autos no tienen nada. Producir con 24–48 h de ventaja, repartiendo render en sesiones paralelas | Claude | Pedido completo en `.ai-context/prompt-retomar-redes-2011.md`. Arreglar antes «Lo que dijo la Corte» en `contenido.py` |
| 2 | Confirmar que «Campaña Graves 1911» arranca a las 08:00 y mirar la tasa de entrega (26 % de fallas la semana pasada) | Claude (mira) | No lanzar ni pausar: si se ve mal, avisar al dueño |
| 3 | Revisar la incidencia de amenaza legal abierta del 18/11 (Jurídico) | Responsable | Claude puede resumirla sin datos personales |
| 3a | **Clave secreta de Supabase expuesta en el chat del 07/09** (la reporta el chat «Contexto completo»; sin verificar). Cambiarla en Supabase y actualizarla en las variables de Vercel | Responsable decide y cambia · Claude verifica que todo siga andando | |
| 3b | **Línea de Meta de Marketing «Sin acceso al número»**: el bot de Marketing no recibe ni contesta. Revisar token/permiso del número en Meta Business y, si hace falta, renovar la variable en Vercel | Responsable (Meta Business) + Claude (variable y verificación) | Prompt para Cowork listo a pedido |

## P1 — esta semana

| # | Qué | Quién |
| --- | --- | --- |
| 4 | ~~Integrar a `main` las ramas de documentos: cerebro (`admiring-euler`), redes (`happy-wozniak`, PR #77), contexto en Word (`festive-goldberg`) y **rescatar los 18 commits de `gracious-volta`** (herramientas de reels y registro de lo programado)~~ **hecho 20/11 (`66c457b`)** | Claude |
| 4b | Arreglar la prueba rota en main (`asistente-catalogo.test.ts`: sumar `asistente/charlas` al catálogo o a `FUERA_DEL_CATALOGO`) | Claude |
| 5 | Publicar los ajustes del panel del 19/11 (rama `claude/pensive-galileo-d6ephy`): renumerar su migración de Archivar a **0635**, revisar el `drop trigger`, integrar con main, typecheck/lint/pruebas/build, aplicar migración, publicar y recorrer | Claude |
| 5b | Integrar el aviso por correo de formularios (PR #40 `landings-conexion`, 1 conflicto) — queda apagado hasta cargar la clave de Resend | Claude |
| 5c | ~~Poner al día los documentos viejos que contradicen lo vigente (`kocos-crm-contexto`, `reglas-comunes` §2 y §9, `CONTEXTO_ACTUAL_CRM.md`, `docs/ESTADO.md`): aviso arriba que remite al cerebro~~ (hecho 20/11) | Claude |
| 6 | Bug del seguimiento en `conflicto` (`src/lib/contacto/reglas.ts`) + cerrar seguimiento al pasar a perdido o captado; resolver las 10 tareas trabadas | Claude |
| 7 | Terminar la medición: rama de medición en Coberturas, Autos y Kocos (VITA ya probada), aplicar y probar el parche del CRM (`origen-redes.ts`), documentar en `docs/redes/MEDICION-2026-11-20.md`, integrar a main | Claude |
| 8 | Poner las etiquetas GA4 (IDs existentes) y píxel por variable de entorno en Vercel de las landings | Claude prepara · Responsable carga variables (otra cuenta de Vercel) |
| 9 | Cargar sitemaps y pedir indexación en Search Console; Bing Webmaster (importar desde Search Console) e IndexNow | Cowork/Responsable con prompt de Claude |
| 10 | Probar un WhatsApp entrante a los números de Autos y Marketing (sin tráfico hace 25 y 14 días) y ver respuesta del bot; ver un audio real | Responsable manda · Claude verifica en la base |
| 11 | Reconectar Wasender (QR) | Responsable |
| 12 | Cargar destinatarios de avisos por perfil (6 captaciones sin aviso) | Responsable decide · Claude configura |
| 13 | Revisar el 26 % de fallas en Jurídico: base, plantilla, calidad | Claude analiza y propone |
| 14 | Revisar 403 a robots en Coberturas y Kocos (que no bloquee a Googlebot ni a Metricool) | Claude |
| 14b | ~~Volcar chats~~ **hecho 21/11**: 6 de Code (carpeta «CRM COMPLETO»), 8 de Claude común y 5 de Cowork. Falta revisar los resúmenes a fondo y confirmar los hallazgos de `13-lo-aprendido-de-los-chats.md` | Claude | |
| 15 | Bugs del recorrido del panel (20/11), en orden: **(a)** Salud no revisa el acceso de las líneas de Meta (Marketing dice «4 en orden» sin acceso); **(b)** Wasender muestra «Día 7 de calentamiento: puede enviar 40» con la sesión cerrada hace días; **(c)** detalle de chat con estados contradictorios («Cerrado (ganado)» + «Requiere atención humana»), encabezado cortado al abrir y «Más opciones» tapando donde se escribe; **(d)** PENAL rotulada «PENAL · Civil» y ofrecida como «asignar» en los otros 3 perfiles (rompe «rubros separados»); **(e)** nombres internos en pantalla (`WHATSAPP_*`, motivos «ad», «domingo»); **(f)** Salud: «4 retenidos» vs «sin cuarentena», encabezado «Hoy», plurales «(s)»; **(g)** Contactos Jurídico suma 7.921 vs título 7.852; «En seguimiento 5» vs «Programados 14»; **(h)** Hoy muestra la campaña «enviando» 0/182 mientras Salud dice 17 fallidos en 24 h; **(i)** celular: aviso del PIN enorme, pestañas cortadas sin señal de deslizar, aviso de Wasender truncado, íconos sin texto; **(j)** contraste 1,91:1 en «Tareas para Claude»; **(k)** Perfiles: nombres truncados en «En vivo» (se quita con la rama del 19/11) y Autos muestra «Última base: vita · 1 cargados» (base de prueba) | Claude |

## P2 — antes del 01/12

| # | Qué | Quién |
| --- | --- | --- |
| 16 | Informe del 01/12 (Metricool + CRM) contra las metas | Claude |
| 17 | Excel del cronograma por rubro y día con el conteo programado | Claude |
| 18 | Contraste del azul en Autos; planos irreales en Coberturas, Autos y Kocos; 34 historias con solo título; ~90 historias base | Claude |
| 19 | Abrir TikTok y YouTube (dentro de 10 días desde el 20/11) y conectarlos a Metricool | Responsable/Cowork con prompt de Claude |
| 20 | Schema: VITA con laboral y penal, teléfonos +549, teléfono en Marketing, nombres unificados | Claude (tras decisión de nombres) |
| 21 | Páginas por serie y por temporada en las 4 landings | Claude |
| 22 | Perfil de Empresa de VITA y Autos | Cowork con prompt (necesita dirección y horarios) |
| 23 | Cambiar el código de ingreso al de 8 números | Claude prepara · Responsable elige |
| 24 | Chat de Marketing trabado en «Tomar por humano» sin pasar a «Enviar presupuesto» (adjuntar PDF ya está en producción desde el PR #75: verificar que se use) | Claude |
| 25 | Supabase: mover `pg_net` fuera de `public`; protección de contraseñas filtradas | Claude |

## P3 — después

- Bloques D, E y F que queden del Plan 4 (pantallas, seguridad, diseño). Penal dentro de la línea de Civil con roles separados.
- Las 6 líneas de WhatsApp (pasarela propia) — necesita autorizar pago.
- Revisar diseño en pantalla, sobre todo «Todos los chats».
- Logos vectoriales; títulos nuevos de las landings; formularios de 3 campos; WhatsApp en el hero de Marketing; quitar «Próximamente».
- Pauta paga cuando pegue un reel (pago).
- AutosMix y boceto inmobiliaria (otros proyectos).

## Hecho

| Fecha | Qué | Estado |
| --- | --- | --- |
| 20/11 | Destacadas armadas en los 4 rubros (responsable) | habilitado |
| 20/11 | Cerebro del proyecto creado (`cerebro/`), cruce Fase 1 ↔ Fase 2, estado verificado | implementado en rama `claude/admiring-euler-ctf4sg` |
| 20/11 | Comprobado: Search Console verificada por DNS en las 4 webs | comprobado |
| 20/11 | Integrados a `main` el cerebro, redes (`happy-wozniak`, PR #77), contexto (`festive-goldberg`) y los 18 commits de `gracious-volta`; sin cambios de código; typecheck, lint y build en verde | publicado (`66c457b`) |
| 20/11 | Hook de arranque que carga el cerebro en cada sesión | publicado en main |
| 20/11 | 51 preguntas para entender el negocio (`12-preguntas-para-entender.md` + Word) | entregado |
| 11/12 | Diseño y arreglos de VITA (6a1f34b3), Cerebro nuevo (db08c6e3), Claude en el panel (0eededd0), pantallas y velocidad (ff773100): todas publicadas con respaldo de main | publicado, READY en Vercel |
| 11/12 | Migraciones 0700 (Claude) y 0701 (índices de Hoy) aplicadas; 13 de 14 del plan | aplicado y comprobado en la base |
| 11/12 | Clave de API de Claude cargada en Vercel; 13 modelos listados y gasto USD 0 al comprobar | comprobado |

## Propuesta 21/11 · Cerebro como software aparte conectado al panel por API (sin aplicar)

Pedido del dueño: el cerebro dentro del panel, con bandeja para hablar con Claude y aprendizaje desde el panel. Presentado como propuesta; el panel no se toca.
- Piezas: memoria propia (tablas `cerebro_*` separadas en Supabase) · API (consultar, aprender, bandeja) con clave solo en Vercel · aprendizaje diario en solo lectura sobre la base del panel · dos modos de chat: rápido (Gemini, o Claude API con costo y autorización) y profundo (bandeja tomada por una sesión de Claude Code, sin costo extra; base existente: `/bandeja` y `/asistente`) · sección «Cerebro» con el estilo del panel.
- Etapas: 1) memoria + API cargadas con `cerebro/` · 2) aprendizaje diario · 3) chat y bandeja · 4) conexión al panel. Cada etapa con autorización.
- Decidir: dónde se publica (proyecto aparte en Vercel o funciones de Supabase; revisar costo) y modelo del chat rápido.
- Oportunidad: reutilizable como producto de ticket alto para Kocos Marketing.
