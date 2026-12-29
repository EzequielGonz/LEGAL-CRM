# Diagnóstico de redes, landings y medición · 05/12/2026

Escritorio Análisis de la Oficina. **Solo lectura:** no se publicó, programó, mandó ni cambió nada. Sin datos personales: todo son números agregados.

| Fuente | Qué se leyó | Cuándo |
| --- | --- | --- |
| Metricool (conector) | Instagram por día y por reel, Facebook por reel (VITA), lo programado de VITA | 05/12, período 05/11–04/12 |
| Supabase (SELECT agregados) | Origen de contactos y oportunidades, formularios de landings, identificadores de origen por rubro | 05/12 |
| Las 4 landings en vivo (curl) y sus repos | Home, robots, sitemap, metadatos, datos estructurados, enlaces a WhatsApp, peso | 05/12 |
| `docs/redes/` y `.claude/referencias/redes/` | Marcas, series, diagnóstico y estrategia del 20/11, calendario 25/11–04/12 | Solo lectura |
| Search Console | **No se pudo leer:** el conector instalado no tiene credenciales | — |

## 1. Lo más importante, en 5 líneas

1. **Las landings mandan gente a WhatsApp, pero el CRM no sabe que vino de la web.** Los mensajes que arma la web («Hola VITA Abogados, quiero hacer una consulta…») no traen la frase que el CRM busca para marcar el origen («vengo de la web de Estudio Jurídico VITA»). Resultado en la base: **0 contactos con origen web, Instagram o Facebook en toda la historia**, y 26 «orgánicos de WhatsApp» (13 en los últimos 30 días) sin origen.
2. **No hay ninguna medición encendida en las landings:** sin GA4, Tag Manager ni píxel de Meta. El código empuja eventos a `dataLayer`, pero nada los recoge. Formularios de las landings recibidos: **0** (tabla `landing_submissions` vacía).
3. **El formato nuevo de reels (desde el 20/11) multiplicó las vistas por reel en Instagram de 6 a 30 veces**, pero las cuentas siguen con 0 a 3 seguidores y casi sin interacción. Un solo reel de VITA explica más de la mitad de sus vistas del mes.
4. **Historias y posts del feed no rinden nada** (alcance promedio entre 0 y 0,7 por pieza) y se llevan la mayor parte del volumen.
5. **Desde el 08/12 no hay nada programado** (VITA tiene 8 piezas hasta el 07/12; comprobado hoy). Es la ventana para arrancar con una muestra buena, no con volumen.

## 2. Landings (las 4 en vivo, 05/12)

| Dato | VITA | Kocos Marketing | Compara Tu Obra Social | Automotores Kocos |
| --- | --- | --- | --- | --- |
| Responde | 200 (también a Googlebot) | 200 | 200 (el 403 del 20/11 ya no está) | 200 |
| Stack | React Router 8 + React 19 + Vite 7 + Tailwind, SSR, Vercel (otra cuenta) | igual | igual | igual |
| Peso de la home | HTML 32 KB, ~117 KB de JS precargado, ~90 KB de CSS | HTML 49 KB, ~119 KB | HTML 37 KB, ~118 KB | HTML 30 KB, ~118 KB |
| Velocidad estimada | Buena: respuesta en 0,3–0,4 s desde acá; Lighthouse móvil 97–100 en la medición de fines de noviembre (no se volvió a correr) | igual | igual | igual |
| Título | «Abogados de accidentes de tránsito y laborales» | «Agencia de marketing digital y desarrollo web» | «Prepagas y obras sociales en CABA y GBA» | «Autos 0km en CABA: financiación y plan de ahorro» (ya dice Automotores Kocos) |
| H1 | 1 · «¿Tuviste un accidente de tránsito o un accidente laboral?» | 1 · «Web, redes y WhatsApp en un mismo sistema» | 1 · «Compará prepagas y obras sociales con un asesor» | 1 · «Comprá tu 0 km con tu usado, en cuotas o de contado» |
| Canonical, descripción, imagen para compartir | Sí | Sí | Sí | Sí |
| Datos estructurados en la home | LegalService + WebSite + zonas | ProfessionalService + WebSite | InsuranceAgency + WebSite + zonas | AutoDealer + WebSite + zonas |
| URL en el sitemap | 65 (tránsito 33, laboral 28, guías 3) | 47 (servicios 13, rubros 13, agencia 10, guías 10) | 67 (prepagas 52, obras sociales 10, guías 4) | 80 (0 km 61, financiación 9, guías 9) |
| Fecha en el sitemap | 28/09 en 64 de 65 | 30/09 en 46 de 47 | 28/09 en 66 de 67 | 29/09 en 79 de 80 |
| Enlaces a WhatsApp en la home | 11 (6 textos distintos) | 5 (4 textos) | 14 (11 textos) | 9 (5 textos) |
| Frase de origen que reconoce el CRM | **No** | Solo en 1 de 4 textos parecida («vi la web»), **no coincide** | **No** | **No** |
| GA4 / Tag Manager / píxel | No / No / No | No / No / No | No / No / No | No / No / No |
| Robots | Deja entrar a buscadores y buscadores de IA; bloquea a los que entrenan modelos | igual | igual | igual |
| Penal en VITA | Sin páginas (laboral sí, 28) | — | — | — |

**Lectura:** la base técnica de SEO está bien hecha y es liviana. Lo que falta no es velocidad ni código: es **medir y atribuir**, fechas reales en el sitemap y señales de confianza (dirección, horarios, quién revisa los textos en VITA, reseñas).

## 3. Redes: qué se publicó y qué rindió (Instagram, 05/11–04/12)

| Marca | Seguidores IG | Reels | Vistas de reels | Vistas por reel 05–19/11 → 20/11–04/12 | Interacciones / compartidos / guardados | Historias (alcance promedio) | Posts del feed (alcance promedio) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| VITA | 3 | 106 | 2.609 | 6,7 → **41,8** | 51 / 1 / 3 | 174 (0) | 68 (0,7) |
| Kocos Marketing | 0 | 100 | 3.097 | 2,2 → **43,3** | 21 / 1 / 1 | 153 (0) | 55 (0,2) |
| Compara Tu Obra Social | 0 | 120 | 2.064 | 1,0 → **29,6** | 12 / 0 / 0 | 181 (0) | 69 (0,03) |
| Automotores Kocos | 0 | 118 | 2.142 | 1,7 → **31,2** | 11 / 0 / 1 | 178 (0) | 69 (0,04) |

**Facebook (VITA, reels del 20/11 al 04/12):** casi todos entre 190 y 247 vistas, con 1 a 6 s de vista promedio. Es el techo de prueba de Meta: reparte a unas 200 personas y corta, porque nadie se queda. Las otras marcas, según la lectura del 29/11: Autos unas 135 por reel; VITA, Kocos y Compara con reels en 0.

**Qué funcionó (comprobado):**
- El reel de VITA del 21/11 («Choque: nunca digas esto», según la lectura del 29/11): **1.580 vistas, 15,1 s de vista promedio, 74 % pasó los 3 segundos**, 3 guardados. Es el único que rompió el techo.
- Los demás reels con vistas: 4 de VITA entre 82 y 164 vistas, con 2 a 10,6 s de vista y entre 26 % y 88 % de salida en los primeros 3 s.
- Lo que tiene en común lo que anduvo: advertencia o prohibición en el segundo 1, un objeto o momento concreto, una sola idea (patrón ya anotado en `HISTORIA.md`).

**Qué no funcionó:** la mayoría de los reels de VITA de este período tuvo entre 0 y 5 vistas, con 77 % a 100 % de salida en los 3 primeros segundos; historias y feed, cero; conversación casi nula (2 envíos y 5 guardados entre las 4 marcas).

**Reels aprobados y rechazados:**

| Pieza | Estado |
| --- | --- |
| Textos de VITA y Coberturas (10/11), kit de perfil y destacadas (20/11) | Aprobados |
| Boceto VITA «Antes de firmar» (reel + carrusel de 7 láminas) | Publicado el 20/11; no consta un «este sí» del dueño como modelo |
| Fábrica de reels del 27–28/11 (20 por día) | **Rechazada el 29/11**: «genéricos, sin gancho, sin guion, sin alma… la voz es muy lenta, hay errores». Fábrica en pausa |
| Reel modelo de VITA con guion aprobado | **No existe todavía** |

**Programado:** VITA, 8 piezas pendientes entre el 06 y el 07/12 (historias, posts y carruseles; ningún reel). Desde el 08/12, nada en las 4 marcas (las otras 3 marcas no se volvieron a consultar hoy; dato del 04/12). Los textos programados de VITA cierran con «Escribinos por WhatsApp.» sin enlace: es un paso que la persona no puede dar desde el post.

## 4. Medición: qué hay conectado

| Herramienta | Estado comprobado |
| --- | --- |
| Metricool | Conectado: 4 marcas, Instagram y Facebook, con la misma cuenta publicitaria de Meta asociada a las 4 |
| CRM (origen del contacto) | Funciona, pero **las landings no mandan la frase que reconoce** (ver punto 1). Fuentes en la base: base importada 14.782, Google Maps 1.714, WhatsApp orgánico 26; web, Instagram y Facebook: 0 |
| Formularios de las landings | Llegan al CRM por código; **0 recibidos** |
| `content_results` (resultados por pieza en el panel) | Vacía: el panel no guarda métricas de redes |
| Search Console | Las 4 verificadas por DNS (20/11). Sin lectura desde acá: el conector no tiene credenciales. Último dato: 0 a 2 impresiones en 90 días (24/10) |
| GA4 | Hay 4 IDs creados (`05-landings-seo-google.md`), ninguno instalado |
| Píxel de Meta, Tag Manager, Vercel Analytics de las landings | No |
| TikTok, YouTube Shorts, Perfil de Empresa de Google | No hay cuentas (kits listos en `docs/redes/google/`) |

## 5. Propuestas (como dueño que quiere facturar)

Ordenadas por plata que destraban sobre costo. Ninguna lanza campañas, publica ni gasta.

| # | Propuesta | Costo | Impacto esperado (supuestos) | Primer paso |
| --- | --- | --- | --- | --- |
| 1 | **Que el CRM sepa qué vino de la web:** sumar la frase de origen del rubro a los textos de WhatsApp de las 4 landings («… (vengo de la web de Estudio Jurídico VITA)») | 0 USD · ~1 h de código y prueba | Hoy cada consulta web queda «sin origen». Con el arreglo se ve por primera vez cuántas consultas trae cada landing y qué página. Supuesto: si los 13 orgánicos del último mes vinieron en parte de la web, se ven desde el día 1 | PR en los 4 repos (con respaldo de main) y prueba con un mensaje real a la línea; o, alternativa sin tocar las webs, sumar los textos actuales como identificadores del rubro en el panel (cambio en la base: con OK del dueño) |
| 2 | **Encender la medición** en las landings: GA4 con los IDs que ya existen, píxel de Meta sin pauta (solo mide y arma públicos) y los eventos que el código ya emite | 0 USD · el código está a medio hacer en la rama `claude/happy-wozniak-ajfi1z` (VITA probada) | Saber visitas, clics a WhatsApp y de qué red vienen. Sin esto, cualquier publicidad futura de los dueños sale a ciegas | Terminar y probar la rama en las otras 3; el dueño carga las variables en la cuenta de Vercel de las landings |
| 3 | **Sitemap con fecha real y enviarlo** en Search Console y Bing, más IndexNow | 0 USD · 1 h | Google ve contenido «viejo» (septiembre) en 259 URL. Supuesto: con fechas reales y envío, las páginas internas empiezan a indexarse en 2 a 4 semanas | Cambiar `sitemap.xml.ts` para usar la fecha real de cada página; el dueño envía los 4 sitemaps (o le da acceso de lectura al conector) |
| 4 | **Un reel modelo de VITA** calcado de la anatomía del que anduvo (prohibición en el segundo 1, un objeto concreto, una idea, 15–20 s, cierre «Comentá PALABRA») + **un carrusel y una historia** de muestra | 0 USD con el motor propio y la voz ya paga (ElevenLabs Starter) | Meta: superar 3 s de vista promedio y romper el techo de 200 en Facebook. Supuesto: 1 de cada 4 reels bien hechos se acerca al récord (1.580); no es promesa | Guion escrito para que el dueño lo apruebe antes de producir. Nada en serie sin su «este sí» |
| 5 | **Menos volumen, más reels buenos:** dejar de producir historias y posts de feed que hoy dan 0 y concentrar en 1 reel bueno por día y marca | 0 USD, ahorra horas | Mismo esfuerzo, más vistas por pieza. Supuesto: el alcance viene del reel, no de la cantidad (datos de las secciones 3 y del 20/11) | Que el dueño elija el ritmo después de ver la muestra |
| 6 | **Cierres que se puedan hacer:** cambiar «Escribinos por WhatsApp.» por «Comentá PALABRA» o «Respondé esta historia con PALABRA» y responder a mano | 0 USD | Hoy el paso siguiente no existe en el post. Cada palabra clave atribuye la consulta a la pieza en el CRM | Aplicarlo desde la muestra del punto 4 (lo ya programado no se toca sin OK) |
| 7 | **TikTok y YouTube Shorts** con los mismos reels | 0 USD · los dueños crean las cuentas (correo y teléfono propios) | Reparten por interés, no por seguidores: la mejor salida para cuentas con 0 seguidores. Supuesto, sin dato propio todavía | Cuando exista el reel modelo aprobado, crear las cuentas de VITA primero |
| 8 | **Perfil de Empresa de Google** para VITA y Autos, si atienden en persona | 0 USD | Aparecer en Maps y en búsquedas locales («abogado accidente de tránsito CABA»). Sin dato propio | El dueño confirma si atienden en persona; el kit está en `docs/redes/google/` |
| 9 | **Kocos Marketing: las otras 3 marcas como casos** en la landing (sin cifras inventadas) | 0 USD · 1 tarde | Prueba de que el sistema anda, sin prometer resultados. Ticket alto: una sola venta paga el trabajo | Borrador de la sección de casos para el OK del dueño |
| 10 | **Empujón pago al reel que rompa el techo** (solo si los dueños lo autorizan y lo lanzan) | A definir por los dueños; referencia: USD 3–5 por día durante 7 días | Sin seguidores, lo orgánico tarda. Con el píxel y la frase de origen funcionando (puntos 1 y 2), se puede medir cuántas consultas trae cada peso. Antes de eso, no conviene | Nada hasta tener 1, 2 y un reel aprobado |

## 6. Lo que no se pudo ver

- Search Console (impresiones, búsquedas, páginas indexadas): conector sin credenciales.
- Visitas a las landings: no hay medición instalada.
- Bio, botón de WhatsApp y bandeja de mensajes de Instagram y Facebook: no se tocan ni se leen desde acá.
- Lighthouse actual: no se volvió a correr; el 97–100 es de fines de noviembre.
- Lo programado de Kocos, Compara y Autos hoy: se usó el dato del 04/12.
- Qué reel exacto es cada fila de Metricool: se cruzó el récord con la lectura del 29/11; el resto va por fecha.

## 7. Herramientas usadas

Metricool y Supabase (solo lectura), curl a las 4 landings, lectura de los 4 repos y del cerebro. El conector de Search Console (`search-visibility-kit`) se probó y no tiene credenciales. No se gastó nada.
