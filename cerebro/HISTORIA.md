---
description: Línea de tiempo del CRM multirubro (VITA Abogados, Compara Tu Obra Social, Automotores Kocos y Kocos Marketing) desde el primer commit del 07/09/2026. Hitos, decisiones, qué salió mal y por qué. Fuentes: git de todas las ramas, docs/, bitácora, traspasos y chats volcados.
actualizado: 2026-11-29
---

# Historia del proyecto

Fechas tomadas de git y de los documentos. «Aprox.» quiere decir que la fuente no da el día exacto. Sin claves, teléfonos, mails ni datos de prospectos.

**Huecos sin fuente propia:** 07/09–27/09 y 30/09–12/10 (solo títulos de commits); 26/10–31/10 (solo lo que quedó en la base); 02/11–08/11 y 16/11–19/11 (un chat por período); 23/11–26/11 (casi sin actividad). De Claude común se copiaron 8 de 31 chats; 16 chats de Code fuera de «CRM COMPLETO» no se leen por orden del dueño.

## Línea de tiempo

| Fecha | Qué pasó | Por qué importa |
| --- | --- | --- |
| 07/09 | Primer commit del panel. En septiembre el código se sube a mano desde la web de GitHub, archivo por archivo | Arranque. Claude todavía no escribía en el repo |
| 10/09–16/09 | Admisión por WhatsApp, bases por planilla, campañas con límites y franja horaria | Nace el motor de campañas que sigue hoy |
| 23/09–24/09 | Perfiles por rubro y panel de Autos 0 km con extracción de negocios de Google | El CRM pasa de jurídico a multirubro |
| 28/09–30/09 | Chat de SEO para las 4 webs (guías, schema, sitemaps) | Primera capa de las landings; el 21/11 se vio que quedó probada solo en simulado |
| 07/10–13/10 | Flujo de GitHub que aplica paquetes ZIP; Etapas 1, 2 y 3 entregadas como paquetes desde Cowork, todo apagado (pausa general, agentes y seguimiento) | Mucho especificado y poco encendido |
| 15/10–16/10 | Claude queda habilitado para escribir; el `git push` falla con 403 y se usa el conector. 16/10: primeros PR fusionados (comparación de agentes A/B/C, Marketing, diseño «lámpara») | Claude publica directo, sin intermediario |
| 17/10–19/10 | 33 plantillas enviadas a Meta desde el panel, reorganización, asistente IA, Bandeja para Claude. 19/10: «nada de ZIP» | Se fija la forma de trabajo: implementar, probar, publicar |
| 20/10 | Gemini en los bots con tope de USD 30 por mes | Único gasto fijo autorizado |
| 21/10–25/10 | Bots en todas las líneas, presupuestos programados y la gran vuelta del bot del 24/10: contestadores, recontacto, «ahora no», hora de 24 h. 25/10: conocimiento v1/v2 | Base del bot actual |
| 26/10–27/10 | Meta baja la calidad de la línea de Autos y frena campañas de Jurídico; una de Coberturas cae por error de pago de Meta (dato de la base, sin chat) | Empieza el problema de entregas |
| 01/11–03/11 | Adjuntar PDF en el chat; el dueño propone Wasender porque Meta cobra cada envío | Cambio de canal |
| 06/11 | La línea de Marketing deja de recibir («sin acceso al número»); se detecta recién el 20/11 | Salud decía «en orden» |
| 08/11 | Panel caído: Vercel desactivado por pago pendiente; lo pagó el dueño | Dependencia de un pago manual |
| 09/11–10/11 | Web de VITA rediseñada; 600 publicaciones programadas en Metricool (10–24/11); Wasender integrado en 3 etapas sin tocar Meta | Redes en volumen y segundo canal de envío |
| 12/11–15/11 | Auditoría «como dueño»; seguimiento automático encendido (12/11); rubros separados, nada se borra, audios, Next 15.5 (13/11); ritmo humano de Wasender (14/11); crisis, enojo, precios y código de 8 números (15/11) | La vuelta más grande de reglas de negocio |
| 17/11 | Meta y Wasender separados y elegibles por campaña | Se corrige la mezcla de canales |
| 20/11 | Nace el cerebro (`cerebro/`) y el arranque automático; «única restricción: pagos»; nombre Kocos Marketing. La verificación encuentra una campaña sin envíos y 26 % de fallas en Jurídico | Primera memoria compartida entre sesiones |
| 21/11 | Chats de Claude común, Cowork y Code volcados; el dueño responde 55 preguntas (es hombre, son dos dueños); análisis completo: falla de las 72 h, rubros mezclados en pantallas; `/cerebro` dentro del panel | El cerebro se corrige con la realidad |
| 22/11 | Oficina de agentes, regla número uno de arranque, rediseño publicado, Jarvis y Oficina 3D, en seis vueltas. Se encuentra el código de acceso escrito en archivos y se retira | Mucho visible, poca función |
| 23/11–25/11 | Mapa de documentos con Graphify; análisis de 16 reels de referencia | Poca actividad registrada |
| 27/11 | Recorrido propio de 148 pantallas; muestra de diseño rechazada; plan por tandas aprobado; Oficina publicada; auditoría con 54 fallas y dos tandas de arreglos. Las campañas de Civil se pausan solas por calidad baja | Se pasa de rediseñar a arreglar |
| 27/11–28/11 | Fábrica de reels: 20 por día (5 por marca), programación hasta el 07/12 | Volumen antes que calidad |
| 29/11 | El dueño rechaza los reels y pausa la fábrica; el modelo Fable queda sin cupo hasta el 03/12 y lo reemplaza Opus; se aprueba `ORDENES.md` (14 reglas) y el plan del cerebro vivo (PR #83) | Se ataca el problema de fondo |

## Decisiones que marcaron el rumbo

| Fecha | Decisión | Motivo | Sigue vigente |
| --- | --- | --- | --- |
| 13/10 aprox. | Todo apagado: pausa general, agentes y seguimiento | No tocar prospectos sin revisión | No: el 15/11 el dueño aclaró que no hay pausa general |
| 15/10 y 19/10 | Claude implementa, prueba y publica directo; nada de ZIP | Los paquetes demoraban y se perdían | Sí, con «dale» para lo grande y confirmación para subir a main (reglas 3 y 11) |
| 20/10 | Gemini en los bots, USD 30 por mes | Costo controlado | Sí (regla 8) |
| 10/11–14/11 | Solo Wasender, Meta al margen | Meta cobra cada envío | Reemplazada el 17/11: los dos separados y elegibles |
| 13/11 | Cada rubro separado | Se mezclaban chats y contactos | Sí |
| 13/11 | Nada se borra: se archiva o pasa a borrador | Poder volver atrás | Sí (regla 9) |
| 13/11 | Incidencia es solo amenaza legal o queja de un captado | Se mezclaban enojos con reclamos | Sí |
| 14/11 | Solo el modelo principal; otro para lo muy simple | Calidad | Reemplazada el 29/11: el barato hace lo mecánico, siempre auditado (regla 4) |
| 15/11 | El bot nunca da precios; crisis con líneas de ayuda | Riesgo legal y de trato | Sí |
| 15/11, confirmada 20/11 | Campañas y publicidad las lanzan los dueños | Control del gasto y de la reputación | Sí |
| 20/11 | Kocos Marketing; Autos como «Automotores Kocos» o «Autos Kocos» | Los nombres chocaban | Sí. «ORVIAN» y «Agencia Kocos» descartados |
| 20/11 | No tocar bio ni botón; reels animados sin caras | Criterio del dueño | Sí. El ritmo en volumen quedó en pausa el 29/11 |
| 22/11 | Regla número uno: todo agente lee el arranque | Los subagentes trabajaban sin contexto | Sí, por debajo de `ORDENES.md` |
| 27/11 | El panel se conserva: retoque, no rediseño | Rechazó la muestra drástica | Sí |
| 27/11 | Penal se une a Civil (queda la línea de Civil) | La línea Penal estaba inactiva | Sí |
| 29/11 | `ORDENES.md` manda sobre todo, incluidas skills y plugins | Órdenes perdidas e instrucciones que competían | Sí |

## Qué salió mal y por qué

| Qué | Causa | Qué se cambió |
| --- | --- | --- |
| Se dijo «implementado y probado» de lo que solo estaba especificado (13/10) y «verificado» de lo que solo se desplegó (PR #16) | Mezclar estados | Cada informe distingue especificado, implementado, probado, publicado y habilitado |
| El recontacto no salía (24/10) | El motor revisaba siempre los chats más viejos | Arreglado en el PR #71 |
| Contacto a las 72 h: cero enviados (21/11) | Error en la regla: con objetivo igual al tope, siempre vencía | Arreglado y publicado el 22/11, encendido solo en Jurídico |
| Tres perfiles semanas sin enviar o recibir | Calidad baja y permisos de Meta, error de pago; Salud no lo avisaba | Antes de decir «encendido» se mira la base y las líneas en vivo |
| Rubros mezclados en pantallas | La separación era de pantalla, no de permisos | Orden del 13/11 y arreglos del 22/11 |
| Código de acceso escrito en el cerebro y en una prueba (22/11) | Restos de un comando pegado y un ejemplo viejo | Retirado de main; grep antes de cada commit. Cambiar el código sigue pendiente del dueño |
| Afirmar sin mirar: «hay algo programado» (08/11), «el CRM usa solo Meta» (17/11), tratarlo en femenino | Confiar en la memoria o en documentos viejos | Comprobar en la base o el código; trato en masculino desde el 21/11 |
| Rediseños rechazados: «todo decoración» (22/11), muestra «grafito y latón» (27/11) | Se publicó sin mirar en pantalla y se propuso sin releer lo aprobado | Capturas antes de informar; el panel se conserva |
| Gemini inventó botones y ofreció cuotas en Autos (27/11); Claude inventó una regla de datos sensibles | Gemini no ve el código ni las pantallas; decidir lo no dicho | Todo lo de Gemini pasa por repaso; ante la duda, buscar en el cerebro o preguntar |
| Reels rechazados (29/11): genéricos, sin gancho ni historia, voz lenta, errores | 20 por día antes que calidad, guiones de plantilla, una sola escena por marca, control mirando 3 cuadros | Fábrica en pausa; primero un reel modelo de VITA con guion aprobado (regla 6) |
| Cortes por límite de uso (14/11, 20–21/11, 29/11) | Trabajos largos en segundo plano, muchos agentes a la vez | Punto de control antes de lanzar; un agente por vez |
| **Problema de fondo (29/11): Claude pierde el hilo y hace lo que quiere** | Las órdenes quedaban en el chat y se perdían al resumirse; el arranque volcaba 12 KB mezclados; unos 10 plugins metían instrucciones que competían; el cerebro era largo y repartido; había órdenes que chocaban («ejecutá sin consultar» frente a «preguntame antes») | `ORDENES.md` en cada mensaje; núcleo corto que arranca solo (órdenes, perfil del dueño, estado); mensajes del dueño guardados textuales con datos tapados; bloqueos por código para pagar, borrar y subir a main |

## Aprendido del negocio

Última lectura: 29/11/2026 02:26 (Buenos Aires). Base de Supabase en solo lectura, conteos agregados sin datos personales, auditada por Claude con conteos propios; landings por su código; redes por Metricool. Se repite al abrir una sesión si pasaron más de 24 h.

### Captación y bots (base)

| Patrón | Número que lo respalda |
| --- | --- |
| Sin campaña no entra nada | 22 orgánicos de 15.198 contactos (0,14 %); 10 de los últimos 30 días con cero entrantes |
| Jurídico es el único rubro que se mueve | 69 % de los entrantes y 63 % de los captados (26 de 41); dos campañas del 26 y 27/11 dejaron 156 entrantes y 10 captados |
| Autos y Marketing están mudos | Autos: 0 entrantes en 30 días. Marketing: 0 desde el 06/11, con la línea inactiva |
| Uno de cada cuatro envíos falla desde el 17/11 | 22 a 39 % por día; 64 % de las fallas son el error 131026 de Meta y 25 % el 131049 (límite de mensajes de marketing por persona) |
| Los captados no le avisan a nadie | 41 de 41 avisos «sin destinatario»; derivados solo 7 de 41 |
| Responder no es captar | Captados sobre los que respondieron: Jurídico 9,1 %, Autos 6 %, Coberturas 4,3 %, Marketing 2,6 % |
| Marketing responde mucho y cierra poco | 22,7 % responde (el más alto), pero unos 60 de sus 93 perdidos son contestadores automáticos de otros negocios |
| Plantillas de base fría: rinden muy distinto | Mejores: Marketing «apertura propuesta» 27,5 % y «contacto_frio_vita» 16 %. Peores: base fría de Coberturas 0 a 1,6 %, de Jurídico 5,3 a 5,5 %, recupero de Autos 1,5 % |
| El validador frena de más a Marketing (corregido 04/12) | No era el validador: el 26,9 % de turnos sin contestar son, sobre todo, contestadores automáticos de otros negocios. El validador retiene 1,1 % |
| La mayoría de las charlas nunca arranca | 89,5 % sin respuesta del prospecto; las que responden duran 4 a 5,6 mensajes |
| Horario útil: 9 a 18 | 68 % de los entrantes caen en esa franja; lunes, jueves y viernes son los más estables |
| Motivos de pérdida más comunes | Ya tiene abogado, necesidad resuelta, pidió no ser contactado |

Lo que no se pudo medir: gasto real de Gemini (solo 23 turnos guardan costo: USD 0,49), de dónde llega cada contacto (origen vacío en el 96 %) y en qué paso abandonan fuera de Jurídico (el campo está vacío).

### Landings (código de las 4 webs)

| Patrón | Detalle |
| --- | --- |
| Las 4 mandan el formulario al CRM | Al webhook del panel, una por perfil |
| No miden nada todavía | Sin GA4, GTM ni píxel; solo se empujan los eventos `click_whatsapp`, `click_llamar` (Marketing no lo tiene) y `lead_enviado`, con nombres distintos de los que dice `05-landings-seo-google.md` |
| Nombre viejo en Autos | «Agencia Kocos» en 6 archivos, entre ellos el título de la home y los datos para Google |
| Faltan datos de confianza | Ninguna muestra dirección ni horarios; las verificaciones de Google y Bing están vacías; Coberturas tiene un «próximamente» en las preguntas frecuentes |
| VITA promete más de lo que muestra | `01-negocio-y-marcas.md` lista despidos, liquidación, aguinaldo y penal, pero la web no tiene esas páginas |

### Redes (Metricool, últimos 30 días)

| Patrón | Número que lo respalda |
| --- | --- |
| El formato pesa más que el tema | Reels nuevos en Instagram (lista con tildes, «Comentá X», voz): alcance promedio 68 a 102 por marca; los viejos del mismo período, 2 a 6. Mismo tema: «Choque: nunca digas esto» sacó 1.398 y su versión vieja, 0 |
| Techo de prueba de Meta | Casi todo cae entre 100 y 165 de alcance; 1 de unos 385 reels lo superó. Las cuentas tienen 0 a 5 seguidores: no hay base propia |
| Ganchos que rinden | Advertencia o prohibición («nunca digas esto», «antes de firmar, esperá»), un objeto cotidiano concreto (recibo, cartilla, ticket del 0 km) y detalles precisos («domingo, 11:40») |
| Temas que no rinden | Promociones y «link en la bio» (2), descuentos del recibo (5), reintegros (4), aviso de cuota (1) |
| Retención va con alcance | Los que andan: 53 a 66 % de vista y 5 a 10 s; el récord de VITA, 15,1 s |
| Facebook es otro mundo | Autos saca unas 135 vistas por reel; los reels nuevos de tarde y noche del 21 y 22/11 dieron 0 vistas en Facebook en VITA, Kocos Marketing y Compara |
| Feed y conversación casi nulos | Feed: 0 a 3 de alcance por pieza. Reels: 0 comentarios, 5 guardados y 2 envíos en 30 días entre las 4 marcas |
| Horarios | Instagram no da dato propio; 13:50 aparece en el top de las 4 marcas, pero mezclado con el formato nuevo |
| Solo Instagram y Facebook | No hay TikTok ni YouTube conectados |

Lo que no se pudo ver: 90 días, curva de retención, historias (dan 0) y consultas reales que vinieron de redes.
