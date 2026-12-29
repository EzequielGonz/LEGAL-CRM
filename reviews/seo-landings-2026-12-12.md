# SEO y conversión de las 4 landings · auditoría del código y plan de arreglos (12/12/2026)

**Objetivo:** que cada landing se pueda encontrar en Google y en las respuestas de IA, y que cada consulta que llegue por formulario o WhatsApp quede medida y atribuida a la web en el CRM.

**Tickets:** 8 críticos · 9 mejoras rápidas · 10 planificados (27 en total). VITA va primero en cada grupo.

**Resumen en tres líneas**

1. No encontré en el código nada que saque páginas del índice. El contenido sale del servidor, hay canonical absoluto, robots y sitemap correctos y 404 de verdad. La base técnica está bien.
2. El agujero grande es la medición. Ninguna de las 4 tiene GA4, GTM ni píxel, y los mensajes de WhatsApp no traen la frase que el CRM usa para reconocer que la consulta vino de la web. Hoy no se puede saber qué consulta trajo cada landing.
3. En VITA falta lo que Google pide a un sitio legal: un abogado revisor con matrícula y una dirección. Además, las 20 páginas de zonas están armadas con plantilla y corren el riesgo de ser leídas como páginas finas.

---

## 1. Qué se revisó y con qué versión

Solo se leyó el código. No se tocó ninguna landing ni se hizo ningún commit en sus repos.

| Marca | Repo | Versión revisada (= `origin/main`) |
|---|---|---|
| VITA Abogados (prioridad 1) | `estudio-juridico-vita-final` | `a993047` · 29/11 |
| Kocos Marketing (prioridad 2) | `agencia-kocos-mkt` | `0ee81561` · 29/11 |
| Compara Tu Obra Social | `coberturas-sociales-landing` | `a66b4de` · 29/11 |
| Automotores Kocos | `0km-kocos-agencia` | `cf26654` · 05/12 |

Las 4 usan la misma base: React Router en modo framework con `ssr: true`, publicadas en Vercel, con el helper `lib/seo.ts`, el contenido en `content/*.server.ts`, `robots.txt.ts`, `sitemap.xml.ts` y formularios que mandan al CRM por `lib/leads.ts`.

**Cómo leer cada dato:**

| Etiqueta | Qué quiere decir |
|---|---|
| **Observado** | Está en el código, con archivo y línea. |
| **A verificar** | Depende del sitio publicado, de Vercel o de Search Console, y no se pudo comprobar desde acá. |

**Qué no se verificó:**
- el sitio publicado;
- Search Console;
- PageSpeed;
- el 403 que Coberturas y Kocos devolvían a curl;
- si el script de Horizons se inyecta en producción.

## 2. Qué está bien (no tocar)

| Tema | Estado en las 4 |
|---|---|
| Contenido en el HTML del servidor (SSR) | Observado |
| Title, description, og y twitter por página con `seo()` | Observado. Ningún title pasa los 62 caracteres, ninguna description queda fuera del rango 110–165 y no hay descriptions repetidas (medido sobre los textos de `content/`). |
| Canonical absoluto armado desde `SITE_URL` (versión con www) | Observado |
| `robots.txt` | Bloquea todo en los dominios de vista previa de Horizons, deja entrar a los buscadores de IA (OAI-SearchBot, PerplexityBot, Claude-SearchBot, etc.), bloquea a los de entrenamiento y declara el sitemap. |
| `sitemap.xml` | Lista solo lo publicado; los borradores quedan afuera. |
| 404 reales en las rutas dinámicas (`data(null,{status:404})`) | Observado |
| Enlaces internos | Crucé los enlaces profundos del contenido (VITA 33, Kocos 24, Coberturas 32, Autos 26) contra las rutas definidas y **no encontré enlaces rotos**. El cruce es aproximado (por slug): no revisa si un enlace apunta a una página en borrador. |
| Marcas separadas | No hay mezcla de rubros. El portfolio de Kocos muestra VITA y Compara Tu Obra Social como trabajos hechos, y eso lo prevé el plan (`cerebro/05-landings-seo-google.md`). Autos usa «Automotores Kocos» y en ningún lado dice «Agencia Kocos». |
| Logo dentro de un enlace con `aria-label` y la imagen con `alt=""` | Correcto en las 4 |

## 3. Hallazgos por marca (resumen)

| Hallazgo | VITA | Kocos | Coberturas | Autos |
|---|---|---|---|---|
| Sin GA4, GTM ni píxel: `track()` deja los eventos en un `dataLayer` que nadie lee | ✗ | ✗ | ✗ | ✗ |
| El mensaje de WhatsApp no dice «los vi en la web» y el CRM no lo atribuye | ✗ | ✗ | ✗ | ✗ |
| Botones de WhatsApp sin `track()` | 7 | 0 | 0 | 3 |
| `<form>` sin `method`: si se envía antes de que cargue el JS, los datos viajan en la URL | ✗ | ✗ | ✗ | ✗ |
| Sin aviso ni página de privacidad (Ley 25.326) | ✗ | ✗ | ✗ | ✗ |
| Formulario largo | 6 campos obligatorios | — | unos 9 campos | muchos campos |
| Dirección vacía en el schema (`ADDRESS`) | ✗ | — | ✗ | ✗ |
| Revisor con matrícula vacío (sitio legal) | ✗ | n/a | n/a | n/a |
| Páginas de zonas hechas con plantilla, sin texto propio | 20 | a revisar | a revisar | a revisar |
| Fechas fijas (`D='2026-09-28'`) en lastmod y dateModified | ✗ | a revisar | a revisar | a revisar |
| `/redes/` (0,7–1,2 GB de jpg y mp4) se puede rastrear | 1,2 GB | 965 MB | 833 MB | 734 MB |
| Sin verificación de Bing (`VERIFICATION.bing` vacío) | ✗ | ✗ | ✗ | ✗ |
| Página de error en inglés | 500 | — | 404 y 500 | — |
| Sin `og:locale` ni `og:site_name` | ✗ | ✓ | ✗ | ✗ |

---

## 4. Plan de arreglos

**Criterio de los grupos.** No apareció ningún bloqueo de indexación confirmado, así que «Crítico» quiere decir acá alguna de estas tres cosas:
- impide medir o atribuir consultas;
- expone datos personales;
- pone en riesgo la confianza de Google en un tema de salud, plata o ley (YMYL), como VITA.

«Mejora rápida» es un cambio chico e independiente, de menos de un día de desarrollo. «Planificado» es todo lo demás.

**Esfuerzo (estimación provisoria, con el código a la vista):** S = menos de un día · M = de 1 a 3 días · L = más de 3 días o depende de terceros.

**Roles:** desarrollo · contenido · SEO · dueño (decide o aporta datos) · abogado revisor.

**Producción:** todo lo que se publique en las landings sigue `ORDENES.md`. Se sube con el pedido o el OK del dueño y con respaldo previo.

### 4.1 Críticos

| ID | Marca | Qué | Rol | Esfuerzo |
|---|---|---|---|---|
| T-1 | VITA | Encender la medición: GA4, eventos que ya existen, UTM y fbclid | desarrollo + SEO | M |
| T-2 | VITA | WhatsApp atribuible en el CRM y medido en todos los botones | desarrollo | S |
| T-3 | VITA | Formularios seguros (POST) con aviso de privacidad | desarrollo + dueño | S |
| T-4 | VITA | Abogado revisor con matrícula en guías y pilares | dueño + abogado + desarrollo | M |
| T-5 | Coberturas, Kocos | Comprobar que Google no recibe un 403 | SEO | S |
| T-6 | Kocos, Coberturas, Autos | La misma medición que T-1 | desarrollo + SEO | M |
| T-7 | Kocos, Coberturas, Autos | WhatsApp atribuible y medido, como T-2 | desarrollo | S |
| T-8 | Kocos, Coberturas, Autos | Formularios seguros con privacidad, como T-3 | desarrollo + dueño | S |

#### T-1 · VITA · Encender la medición (GA4, eventos y origen de la visita)
- **De dónde sale:** no hay GA4, GTM, píxel ni Vercel Analytics en ningún archivo. `lib/track.ts:5-9` solo hace `w.dataLayer.push({ event, ...params })`.
- **Por qué importa:** los eventos `click_whatsapp` y los envíos de formulario se pierden. No se puede saber qué página, búsqueda o campaña trae consultas.
- **Dónde:** `apps/web/src/root.tsx` (head) y `lib/track.ts`. La rama `claude/happy-wozniak-ajfi1z` (VITA `de62efd`) ya tiene captura de UTM y «ref:», GA4 condicionado, `Disallow: /redes/` y fechas reales en el sitemap, pero no está en main.
- **Cambio:**
  - revisar esa rama y traer lo que sirva;
  - cargar GA4 con el ID de VITA que figura en `cerebro/05-landings-seo-google.md`, en forma diferida, solo en el dominio de producción y nunca en los de vista previa;
  - mandar a GA4 los eventos que ya existen;
  - guardar `utm_*` y `fbclid` en la sesión y pasarlos al formulario que va al CRM.
- **Depende de:** OK del dueño para publicar. Confirmar si GA4 ya tiene el flujo de datos creado.
- **Criterios de aceptación:**
  - el HTML de producción carga gtag con el ID de VITA y en las vistas previas no lo carga;
  - un clic en cualquier botón de WhatsApp y un envío de formulario aparecen en GA4 en Tiempo real;
  - una visita con `?utm_source=prueba` llega al CRM con ese origen en el registro de la consulta (probar en la Preview, que comparte base con producción: borrar la consulta de prueba no se puede, así que se archiva con motivo).
- **Cómo verificar después:** GA4 en Tiempo real, Tag Assistant y una consulta de prueba en el CRM.

#### T-2 · VITA · WhatsApp que el CRM reconozca y que se mida
- **De dónde sale:**
  - `constants/brand.ts:38`: el mensaje es «Hola VITA Abogados, quiero hacer una consulta sobre mi caso.». El CRM solo reconoce la web si el primer mensaje trae «los vi en la web» (`identificadorOrigen` en `LEGAL-CRM/src/lib/redes/ctas.ts`).
  - Botones sin `track()`: `components/floating-whatsapp.tsx`, `site-header.tsx`, `site-footer.tsx`, `home/workplace.tsx:35`, `home/final-cta.tsx:13`, `home/traffic.tsx:90` y `home/antes-de-firmar.tsx:41`. Revisar también el enlace de WhatsApp dentro de `home/contact.tsx`.
- **Por qué importa:** WhatsApp es el canal principal. Sin la frase, el CRM no atribuye la consulta a la web; sin `track()`, no hay forma de medir qué botón funciona.
- **Cambio:**
  - que el mensaje por defecto, y los mensajes armados con `whatsappUrl()`, incluyan «los vi en la web» de forma natural (por ejemplo, «Hola VITA Abogados, los vi en la web y quiero consultar por mi caso.»);
  - envolver cada botón con `track('click_whatsapp', { ubicacion })`.
- **Criterios de aceptación:**
  - todos los `href` a WhatsApp del HTML de la home y de un artículo traen la frase en el texto;
  - los 7 botones disparan el evento con su ubicación;
  - una prueba real abre un contacto en el CRM con origen «web».
- **Cómo verificar:** buscar `wa.me` en el código fuente de la página publicada, mirar el evento en GA4 (después de T-1) y hacer una prueba en el CRM.

#### T-3 · VITA · Formularios seguros y con aviso de privacidad
- **De dónde sale:** `components/home/contact.tsx:93` y `components/articulo/lead-form.tsx:133` usan `<form noValidate onSubmit={submit}>`, sin `method` ni `action`. Ningún repo tiene página ni aviso de privacidad.
- **Por qué importa:** si alguien envía antes de que cargue el JS, el navegador hace un GET y nombre, teléfono y email quedan en la URL, en el historial y en los registros. Además, pedir datos sin informar para qué se usan choca con la Ley 25.326 y le resta confianza a un estudio jurídico.
- **Cambio:**
  - `method="post"` y un `action` que no acepte GET (o que con GET responda sin procesar);
  - una línea bajo el botón con un enlace a una página `/privacidad` nueva (quién guarda los datos, para qué y cómo pedir que se borren). El texto lo valida el dueño.
- **Criterios de aceptación:**
  - con el JS desactivado, enviar el formulario no deja datos en la URL;
  - `/privacidad` responde 200, está enlazada desde los dos formularios y desde el pie, y entra en el sitemap.
- **Cómo verificar:** probar con el JS desactivado en DevTools y pedir `/privacidad` con curl.

#### T-4 · VITA · Abogado revisor con matrícula en guías y pilares
- **De dónde sale:** `constants/brand.ts:58` tiene `REVIEWER = { name: '', matricula: '' }`. Por eso `lib/schema.ts` usa la firma como autora del Article. El README-SEO del repo pide revisión legal.
- **Por qué importa:** son páginas legales (YMYL). Sin un profesional identificado que firme o revise, Google y las respuestas de IA tienen menos motivos para confiar en ellas.
- **Cambio:**
  - completar nombre y matrícula, con el dato y el permiso del dueño;
  - mostrar «Revisado por … · Matrícula …» y la fecha de revisión en cada guía;
  - en el schema, `reviewedBy` o `author` como Person con `hasCredential`.
- **Depende de:** que el dueño pase el dato. No se inventa.
- **Criterios de aceptación:**
  - cada página de `/accidentes-de-transito/*` y `/accidentes-laborales/*` muestra el revisor en el HTML del servidor;
  - el JSON-LD del Article tiene un Person con nombre y matrícula;
  - el Rich Results Test no da errores.
- **Cómo verificar:** ver el código fuente de 3 guías de cada pilar y pasarlas por el Rich Results Test.

#### T-5 · Coberturas y Kocos · Comprobar que Google no recibe un 403 (A verificar)
- **De dónde sale:** `cerebro/05-landings-seo-google.md` anota que las dos devolvían 403 a curl (posible firewall). En el código no hay nada que bloquee bots.
- **Por qué importa:** si al rastreador de Google le llega un 403, las páginas quedan fuera del índice. Es el único posible bloqueo de indexación que apareció.
- **Cambio:** investigar.
  - En Search Console, «Inspeccionar URL» → «Probar URL publicada» sobre la home y 2 guías de cada sitio.
  - Si da 403, revisar el firewall o la protección de Vercel del proyecto (otra cuenta: lo hace el dueño o quien tenga acceso).
- **Criterio de salida:** la prueba en vivo devuelve 200 en las 6 URL, o queda identificada la regla que bloquea.
- **Cómo verificar:** el informe de cobertura de Search Console, que no muestre «Bloqueada (403)».

#### T-6 · Kocos, Coberturas y Autos · La misma medición que T-1
- **Dónde:** `root.tsx` y `lib/track.ts` de cada repo, con el ID de GA4 de cada marca (en `cerebro/05`). Cada marca va a su propia propiedad de GA4: nada compartido.
- **Cambio, aceptación y verificación:** los mismos de T-1, por marca.
- **Depende de:** T-1 hecho y revisado en VITA, para copiar el patrón.

#### T-7 · Kocos, Coberturas y Autos · WhatsApp atribuible y medido
- **De dónde sale:**
  - mensajes sin «los vi en la web»: Coberturas `constants/brand.ts:25`, Autos `constants/brand.ts:28` y Kocos (en sus botones);
  - Autos tiene botones sin `track()` en `components/home/site-header.tsx:17` y `components/home/precio-final.tsx:41`;
  - Coberturas y Kocos ya miden sus botones (`WhatsAppAction` y `whatsapp-float.tsx`).
- **Cambio, aceptación y verificación:** los mismos de T-2, por marca. Cada contacto de prueba tiene que caer en el perfil del CRM que corresponde, sin cruzarse con otros rubros.

#### T-8 · Kocos, Coberturas y Autos · Formularios seguros con privacidad
- **Dónde:**
  - Kocos: `components/home/contact.tsx:30` y `components/articulo/lead-form.tsx:57`;
  - Coberturas: `components/home/contact-form.tsx:38` y `components/articulo/lead-form.tsx:101`;
  - Autos: `components/home/lead-form.tsx:35` y `components/articulo/lead-form.tsx:82`.
- **Cambio, aceptación y verificación:** los mismos de T-3. Coberturas maneja datos de salud del grupo familiar, así que el aviso tiene que nombrarlos.
- **Autos:** el formulario del usado (`components/home/usado.tsx:37`) usa `preventDefault()` y no envía nada. Confirmar que es solo una calculadora y no un formulario de contacto.

### 4.2 Mejoras rápidas

| ID | Marca | Qué | Rol | Esfuerzo |
|---|---|---|---|---|
| T-9 | VITA, Coberturas | Páginas de error en español, con title y noindex | desarrollo | S |
| T-10 | Las 4 | Sacar `/redes/` del rastreo | desarrollo | S |
| T-11 | VITA, Coberturas, Autos | `og:locale` y `og:site_name` | desarrollo | S |
| T-12 | VITA | Favicon cuadrado y liviano | desarrollo / diseño | S |
| T-13 | Las 4 | Verificar los 4 sitios en Bing Webmaster | SEO + dueño | S |
| T-14 | Autos | Corregir el «..» en las descripciones de segmentos | desarrollo | S |
| T-15 | Autos | Sacar «precio» de los títulos de modelos sin precio | contenido + dueño | S |
| T-16 | Kocos | Texto alternativo en las capturas del portfolio | contenido | S |
| T-17 | VITA | Sumar penal y civil al schema solo si hay páginas de eso | dueño | S |

#### T-9 · VITA y Coberturas · Páginas de error en español, con title y noindex
- **Dónde:**
  - VITA `root.tsx:91-92`: «Oops!» y «An unexpected error occurred.» en el error 500; el 404 ya está en español;
  - Coberturas `root.tsx:106-114`: 404 y 500 en inglés, con «The requested page could not be found.».
- **Cambio:** textos en rioplatense con un botón a la home y otro a WhatsApp, `<title>` propio y `noindex` en el ErrorBoundary.
- **Aceptación:** pedir una URL que no existe devuelve 404 con title y textos en español y `<meta name="robots" content="noindex">`.
- **Verificar:** `curl -I` y el código fuente de `/esto-no-existe` en las dos.

#### T-10 · Las 4 · Sacar `/redes/` del rastreo
- **Dónde:** `routes/robots.txt.ts` de cada repo. `public/redes` pesa 1,2 GB en VITA, 965 MB en Kocos, 833 MB en Coberturas y 734 MB en Autos.
- **Por qué:** son piezas de redes (jpg y mp4) que no son páginas. Si se rastrean, gastan visitas del bot y pueden aparecer en Google Imágenes fuera de contexto. La rama de medición de VITA ya trae este cambio.
- **Cambio:** agregar `Disallow: /redes/` al bloque `User-agent: *` en producción.
- **Aceptación:** `/robots.txt` de producción contiene `Disallow: /redes/` y sigue declarando el sitemap.
- **Verificar:** curl a `/robots.txt` y el probador de robots de Search Console.
- **Ojo:** este cambio no saca los archivos del deploy. Moverlos fuera de `public/` es otra decisión (ver T-25).

#### T-11 · VITA, Coberturas y Autos · `og:locale` y `og:site_name`
- **Dónde:** `lib/seo.ts` de cada repo. Kocos ya los tiene, así que sirve de modelo.
- **Cambio:** `og:locale = es_AR`, `og:site_name` con el nombre de la marca y `og:image:alt`.
- **Aceptación:** las 3 etiquetas están en el HTML del servidor de la home y de una guía.
- **Verificar:** código fuente y el depurador de compartidos de Facebook.

#### T-12 · VITA · Favicon cuadrado y liviano
- **Dónde:** `root.tsx:36` usa `LOGO_URL`, es decir `/logo-marca.png` (266×358, 103 KB, no es cuadrado).
- **Cambio:** generar `favicon.ico` y `icon.png` cuadrados (48×48 y 192×192, pocos KB) a partir del isotipo, sin modificar el logo.
- **Aceptación:** `<link rel="icon">` apunta a un archivo cuadrado de menos de 10 KB.
- **Verificar:** el código fuente y el resultado de búsqueda de la marca cuando Google lo actualice. No hay fecha para eso.

#### T-13 · Las 4 · Verificar los sitios en Bing Webmaster
- **Dónde:** `VERIFICATION.bing` vacío en VITA (`constants/brand.ts:61`), Kocos (`constants/site.ts:35`), Coberturas (`constants/brand.ts:38`) y Autos (`constants/brand.ts:44`).
- **Por qué:** Bing alimenta a varios asistentes de IA. Se puede importar desde Search Console y es gratis.
- **Cambio:** verificar por DNS o por importación desde Search Console. Si se usa la meta, cargar el valor en `VERIFICATION.bing`.
- **Aceptación:** los 4 sitios aparecen verificados en Bing Webmaster con su sitemap enviado.

#### T-14 · Autos · Corregir el «..» en las descripciones de segmentos
- **Dónde:** `content/cero-km.server.ts:169`: `` recortar(`${s.intro.split('. ')[0]}. Compará…`) ``. Si la intro tiene una sola oración que ya termina en punto, queda «..» (pasa, por ejemplo, en autos chicos: «…accesibles..»).
- **Cambio:** sacarle el punto final a la primera oración antes de concatenar.
- **Aceptación:** ninguna description del sitemap de Autos contiene «..». Se comprueba con un script que recorra todas las páginas de segmentos.
- **Verificar:** curl a cada URL de `/0km/*` y grep de `\.\.` en el `<meta name="description">`.

#### T-15 · Autos · Sacar «precio» de los títulos de modelos que no muestran precio
- **Por qué:** el title promete un precio que la página no muestra. Quien busca precio vuelve a Google, y eso además confunde a las respuestas de IA.
- **Cambio:** cambiar «precio» por lo que la página sí ofrece («cotización», «versiones y financiación»). La otra opción, mostrar un precio de referencia con fecha y fuente, la decide el dueño.
- **Aceptación:** ningún title de modelo promete algo que el cuerpo no muestre.

#### T-16 · Kocos · Texto alternativo en las capturas del portfolio
- **Dónde:** `components/home/portfolio.tsx`. Las capturas de 1280×2578 tienen `alt=""`, pero son contenido, no decoración.
- **Cambio:** un alt que describa el trabajo (por ejemplo, «Landing de VITA Abogados: portada con consulta por WhatsApp»). Revisar también que tengan `width`/`height` y un formato liviano (webp/avif).
- **Aceptación:** cada captura tiene un alt no vacío y dimensiones declaradas.

#### T-17 · VITA · Penal y civil en el schema, solo si hay páginas de eso (decisión)
- **De dónde sale:** `lib/schema.ts`, en `knowsAbout`, no incluye penal ni civil general. El CRM maneja Civil y Penal, pero la landing hoy trata solo accidentes de tránsito y laborales.
- **Cambio:** no agregar esas áreas al schema mientras la web no tenga páginas sobre ellas. Si el dueño quiere captarlas desde la web, esto pasa a ser contenido planificado.
- **Aceptación:** el dueño decide y queda anotado en `cerebro/`.

### 4.3 Planificados

| ID | Marca | Qué | Rol | Esfuerzo |
|---|---|---|---|---|
| T-18 | VITA | 20 zonas de AMBA: texto propio o consolidar | contenido + abogado + SEO | L |
| T-19 | VITA | Fechas reales de publicación y actualización | desarrollo | M |
| T-20 | VITA, Coberturas, Autos | Dirección y Perfil de Empresa de Google (investigación) | dueño + SEO | M |
| T-21 | VITA | Formulario corto (3 campos) | desarrollo + dueño | M |
| T-22 | VITA | Peso de three.js y gsap en la home: medir y decidir | desarrollo | M |
| T-23 | Kocos, Coberturas, Autos | Zonas y fechas: la misma revisión de T-18 y T-19 | contenido + desarrollo | L |
| T-24 | Coberturas, Autos | Formularios cortos, como T-21 | desarrollo + dueño | M |
| T-25 | Kocos, Autos | Higiene de los repos: `node_modules`, `dist` y `.env` versionados | desarrollo | M |
| T-26 | Las 4 | `llms.txt` armado desde el contenido | desarrollo | M |
| T-27 | Las 4 + Kocos | Script de Horizons en producción y precios publicados en Kocos (investigación y decisión) | desarrollo + dueño | S |

#### T-18 · VITA · Zonas de AMBA: texto propio o consolidar
- **De dónde sale:**
  - 20 páginas de zona armadas con la misma plantilla y ninguna con `extra`;
  - las preguntas se repiten en todas;
  - hay 18 provincias en borrador.
- **Por qué importa:** si las páginas solo cambian el nombre del lugar, Google puede tratarlas como páginas puerta o finas, y eso puede pesar sobre la calidad de todo el sitio.
- **Cambio:** por zona, una de dos:
  - sumar información local verificable y útil (juzgados o mediación que corresponden, cómo se tramita en ese lugar, preguntas propias), revisada por el abogado;
  - o consolidar en una página por departamento judicial y redirigir con 301 las que se saquen (nada se borra: queda el redirect).

  Las provincias siguen en borrador hasta que tengan el mismo nivel.
- **Depende de:** T-4 (el revisor).
- **Criterios de aceptación:**
  - cada zona que quede publicada tiene al menos un bloque de contenido que no se repite en otra zona y está revisado por el abogado;
  - las que se consolidan responden 301 a su página nueva y salen del sitemap.
- **Cómo verificar:** comparar el texto entre zonas con un script (porcentaje de texto compartido), revisar el sitemap y, si hay acceso, el informe de páginas de Search Console.

#### T-19 · VITA · Fechas reales de publicación y actualización
- **De dónde sale:** `const D = '2026-09-28'` en `content/guias.server.ts:3`, `laboral.server.ts:3`, `oficios-provincias.server.ts:7` y el resto de los contenidos. Por eso `lastmod` y `dateModified` son iguales en todo el sitio y nunca cambian.
- **Cambio:** que cada página tenga `published` y `updated` propios (a mano en el contenido, o tomados de git al compilar). La rama de medición trae una parte de esto.
- **Aceptación:**
  - el `lastmod` del sitemap cambia solo en las páginas que se editaron;
  - el `dateModified` del JSON-LD coincide con la fecha que se muestra en la página.

#### T-20 · VITA, Coberturas y Autos · Dirección y Perfil de Empresa de Google (investigación)
- **De dónde sale:** `ADDRESS` vacío en VITA (`constants/brand.ts:46`), Coberturas (`:35`) y Autos (`:38`). El LegalService de VITA no tiene `address`, `geo` ni `openingHours`.
- **Pregunta para el dueño:** ¿cada marca tiene una oficina que atienda al público?
  - **Sí:** cargar la misma dirección en `ADDRESS`, en el pie y en el Perfil de Empresa de Google (nombre, dirección y teléfono idénticos en los tres lugares).
  - **No:** dejarla como negocio que atiende por zona (`areaServed`, que ya está) y no inventar una dirección.
- **Aceptación:** la decisión queda anotada en `cerebro/`. Si hay dirección, el JSON-LD la incluye y coincide con el Perfil de Empresa.

#### T-21 · VITA · Formulario corto (3 campos)
- **De dónde sale:** `home/contact.tsx` pide 6 campos obligatorios (nombre, apellido, teléfono, email, tipo y descripción). El formulario de 3 campos figura como pendiente en el cerebro.
- **Cambio:** nombre, WhatsApp y tipo de caso. El resto se pide en la conversación. Antes de cambiar, confirmar con el CRM qué campos necesita (`/api/landing?perfil=…`).
- **Aceptación:** el formulario tiene 3 campos y llega al CRM con perfil, origen y página.
- **Seguimiento (opcional):** comparar la tasa de envío antes y después en GA4 (requiere T-1). Es una observación, no un resultado prometido.

#### T-22 · VITA · Peso de three.js y gsap en la home: medir y decidir
- **De dónde sale:**
  - `components/home/sello.tsx` carga three.js y la medalla 3D con la primera interacción;
  - `components/home/movimiento.tsx` carga gsap, ScrollTrigger, SplitText y DrawSVG.
- **Cambio (investigación):** medir la home en PageSpeed Insights, en celular, con datos de campo si los hay. Si INP o LCP salen mal, cargar gsap y three solo cuando su sección entra en pantalla, o reemplazar efectos por CSS.
- **Criterio de salida:** un informe con LCP, INP y CLS de la home y la decisión que se tomó. No se toca nada sin medir antes.

#### T-23 · Kocos, Coberturas y Autos · Zonas y fechas
- **Cambio:** repetir en cada marca la revisión de T-18 (zonas de plantilla) y T-19 (fechas fijas), primero contando cuántas páginas de zona publicadas tiene cada una.
- **Depende de:** cerrar T-18 y T-19 en VITA y usar ese criterio.

#### T-24 · Coberturas y Autos · Formularios cortos
- **De dónde sale:** Coberturas pide unos 9 campos (nombre, apellido, teléfono, email, búsqueda, destinatario, personas, cobertura actual y detalle). Autos también pide muchos.
- **Cambio:** lo mismo que T-21, con los campos que el CRM necesita para cada perfil.

#### T-25 · Kocos y Autos · Higiene de los repos (investigación)
- **De dónde sale:**
  - Kocos versiona `node_modules` (35.302 archivos), `dist/` y `apps/web/.env`;
  - Autos versiona `apps/web/.env`;
  - los `.env` solo tienen comentarios, sin claves (se miraron solo los nombres).
- **Por qué:** builds más lentos, riesgo de publicar una versión vieja desde `dist/` y riesgo de que algún día se suba una clave.
- **Cambio:** confirmar que Vercel compila desde las fuentes. Después, `.gitignore` y `git rm --cached`. Evaluar sacar también `public/redes` del deploy. Nada se borra de la historia.
- **Aceptación:** `git ls-files` no lista `node_modules`, `dist` ni `.env`, y el deploy de la Preview sigue andando.

#### T-26 · Las 4 · `llms.txt` armado desde el contenido
- **De dónde sale:**
  - `public/llms.txt` es un archivo fijo en las 4;
  - en Autos, las descripciones están cortadas en la mitad de una palabra;
  - cuando cambia el contenido, el archivo queda viejo.
- **Cambio:** una ruta `llms.txt.ts` que lo arme desde `sitemapEntries()`, con el title y la description completos de cada página publicada.
- **Aceptación:**
  - `/llms.txt` lista las mismas URL que el sitemap;
  - ninguna línea queda cortada a mitad de palabra.

#### T-27 · Las 4 y Kocos · Dos investigaciones cortas
- **Script de Horizons:** `horizons-preview-scripts.tsx` hace `import('virtual:horizons-runtime')` en producción y puede inyectar un banner. Revisar el código fuente publicado de cada home. Si aparece algo de Horizons, sacarlo del build de producción.
- **Precios en Kocos:** `components/home/plans.tsx` publica «Desde $299.000 / $499.000 / $699.000». El diagnóstico del 09/11 los marcó como freno. No es un error técnico: lo decide el dueño.
- **Criterio de salida:** las dos respuestas anotadas en `cerebro/`.

---

## 5. Qué no hacer ahora

| No hacer | Por qué |
|---|---|
| Reescribir titles o descriptions | Ya están dentro de los rangos y no se repiten. El problema está en la medición y en la confianza, no en los textos. |
| Publicar las 18 provincias en borrador o sumar zonas nuevas | Agrandaría el problema de T-18 antes de resolverlo. |
| Agregar FAQPage a la home de VITA | La home no muestra preguntas, y el schema tiene que reflejar lo que se ve. Primero, un bloque de preguntas visible, si el dueño lo quiere. |
| Sumar más schema (reseñas, puntajes, `aggregateRating`) | Sin reseñas reales y verificables es riesgoso. Antes van el revisor y la dirección. |
| Pagar herramientas de SEO | Todo lo de este plan se hace con Search Console, PageSpeed, Bing Webmaster y GA4, que son gratis. |

## 6. Herramientas usadas en esta auditoría

- Lectura del cerebro: `ORDENES.md`, `cerebro/00-arranque-para-agentes.md`, `cerebro/DUENO.md` y `cerebro/05-landings-seo-google.md`.
- Skills: `seo-audit:technical-seo-code-audit` (con sus guías de chequeo y formato de hallazgos) y `seo-audit:seo-fix-plan`.
- Lectura de código con grep y bash en los 4 repos, en modo solo lectura.
- Un script en Python para medir el largo y las repeticiones de titles y descriptions.
- Un cruce aproximado de enlaces internos contra las rutas definidas. Se intentó compilar el contenido con esbuild y no se pudo: el `node_modules` versionado es de Windows.
