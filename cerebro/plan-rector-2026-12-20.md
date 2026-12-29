# Plan rector · borrador para que lo confirmes (20/12)

Para armarlo solo se leyó: no se tocó código, base, producción ni la PC, y nada se miró en pantalla. Fuentes: `cerebro/OBJETIVO.md`, `ORDENES.md` (hasta la orden 31), tus mensajes del 20/12 (05:22 a 05:31), `cerebro/entendimiento-2026-12-20.md`, la relectura anterior (del 29/11 al 20/12, con los planes, el contraste con main y el contexto de Codex) y diez lecturas: chats de septiembre a noviembre, cerebro, traspasos y diseño, sesiones de Code, memoria de chat, catálogo de modelos de Codex, videos y laboratorio. **La lectura del laboratorio llegó cortada en su punto 5** («qué debería hacer»). Lo que no está en esas lecturas se marca como «sin dato».

## 1. El objetivo, en 5 líneas

1. Al entrar, el **inicio 3D** que hablamos (Lit Room): súper fluido y con nuestro estilo. Después, el panel y los botones **como están hoy**, pero bien diseñados: no genérico, **una sola capa**, rápido, **accesibilidad por sobre todo** y una función en cada botón.
2. Lo que depende de vos va **a un costado de cada perfil, con un tilde o una cruz**. Cuando algo falla, la solución está a mano. Cada cambio se pide **una sola vez**.
3. **Jarvis** con control real, **Oficina = Edificio** (un solo mundo) que funcione, y un **Cerebro** como el de una persona: está siempre detrás, aprende solo del panel y de afuera, y deja propuestas. Todo unido por la memoria y el arnés.
4. Un **chat de IA** visual con muchos modelos y el contexto total, **Claude Code** para editar el panel desde el panel y un **agente barato de Claude** opcional para Jarvis.
5. Captación, venta y derivación siguen **manuales**. En paralelo, y más adelante, una **empresa autónoma separada** con tu base, sin tus redes, que vaya del paso 1 hasta la plata en la cuenta.

## 2. Lo que pediste muchas veces y no se hizo

| Área | Tu cita más clara | Veces · desde | Estado real (20/12) |
|---|---|---|---|
| **Inicio 3D** | «me encuentro con el inicio, el que hablamos, en 3d, super fluido, la animacion totalmente bien hecha y con nuestro estilo» (20/12) · «que clickees la pantalla y te sumerja en el codigo de inicio» (19/12) | 5 · desde el 27/11 («suma efectos 3d WOW en la entrada en vez de la lampara, lo mismo con los perfiles»). Después: 05/12, 19/12 dos veces y 20/12 | **No está en main.** El ingreso sigue con la «entrada 3D liviana» del 10/12. Solo existe en la rama `codex/inicio-3d`: 3 avances parciales, 11 archivos, unas 1.844 líneas, «sin chequeos». Ahí están los dos botones, «Panel» y «Empresa autónoma». Codex se cortó 3 veces, a los 9 minutos más o menos. Dejó una página de prueba **sin login** (`/iconos/prueba-inicio-local`). |
| **Diseño general** (premium, sobre lo que hay) | «necesito un rediseño estetico en todo el panel… premium, no una app de colegio… elegante, premium, caro» (27/11) · «aun mas visualmente habiendo pedido mil veces cambios puntuales visuales... dando referencias incluso» (20/12) | Al menos 10 desde el 06/10: 08/11, 09/11, 20/11, 22/11 (unas 6 veces), 27/11, 05/12, 11/12, 12/12, 19/12 y 20/12. El criterio de mejorar sin rehacer lo dijiste 3 veces (27/11, 29/11 y 12/12) y lo confirmaste el 20/12: «si, exactamente». El único estilo que aprobaste es el del 22/11 («ok ahora si me gusta mucho mas todo»), para «reversionarlo» (11/12). | **Parcial y sin mirar.** La tanda de diseño del 20/12 (`57a551f`) se publicó con pruebas de código solamente. Siguen sueltos más de 130 radios, 74 `rounded-2xl` y duraciones de 0,4 a 8 s. Hay 5 familias tipográficas (la guía pide Inter Tight). Bordes, logos y color de las tarjetas de perfil: sin cerrar. |
| **Una sola capa** | «haciendo todo 1 sola capa y no 30 capas superpuestas que afectan el rendimiento y carga del panel» (20/12) · «sin sumar capa capa capa capa» (12/12) | 2 explícitas (12/12 y 20/12), más «fondo quieto muy superpuesto» (12/12) y «ese fondo raro no» (22/11) | **No.** `layout.tsx` carga **12 hojas globales apiladas** (eran 17 hasta el 12/12; lo comprobé hoy en la rama de trabajo). `vivo.css` y `retoque.css` van «últimas» para pisar al resto. Hay unos 321 kB de CSS en `src/app`. Las guardas de diseño están al tope: 489 colores sueltos y 241 `!important`. |
| **Accesibilidad y sencillez** | «demasiado cerrado, complicado y tecnico, dificil de entender, demasiados pasos, demasiados limites» · «accesibilidad por sobre todo» (20/12) | Al menos 6 desde el 15/11 («no se ni como usarlo»). Después: 22/11, 05/12, 11/12, 12/12 y 20/12 | En main hay foco visible, letra mínima de 12 px, atajos y modo tutorial. **Nada se vio en pantalla.** Los 9 botones sin nombre accesible de `/laboratorio` siguen sin revisar. |
| **Velocidad** | «lentitud al cargar, no bajes animaciones ni efectos, acelera la pagina» (22/11) · «el panel sigue andando lentisimo» (11/12) | Al menos 8 desde el 14/11: 18/11, 22/11 dos veces, 27/11, 05/12, 11/12, 12/12 y 20/12 | **No resuelto.** Última medición, en producción el 12/12: Contactos 17 s, Oficina 9 s, Perfiles 7 s y Cerebro en celular 23 s. La rama de rendimiento del 11/12 (`p7/rendimiento`, migración 0707) quedó sin terminar. No hubo mediciones después. |
| **Cada botón con función** | «tocas una tarjeta y no hace nada… ese deberia ser el "acceso directo"» (12/12) · «funcionalidad en cada boton» (20/12) | Al menos 8 desde el 08/11 («No sirve, no te lleva a nada»). Después: 18/11, 22/11 («practicamente es todo decorativo»), 27/11, 05/12, 11/12 («Otra vez hasta perdió funciones»), 12/12 y 20/12 | **Parcial.** En main están «Piden hablar con alguien», «quién cerró y si se derivó» y los botones «con IA». Según el dossier del 12/12, Contactos perdió buscar, filtrar, abrir ficha, mover etapa, derivar, exportar y lote. El 11/12 se recuperaron 4 funciones en `p7/funciones`, una rama que no se subió. No se comprobó hoy. |
| **Decisiones del dueño con tilde o cruz** | «ves todo esto que depende de mi, deberia estar en un costado apenas entras a los perfiles del panel, yo tocar un tilde o una cruz y listo» (20/12) | 1 explícita (20/12). Antes: «la salud del sistema esta super escondida» (11/12), y tus pendientes se repiten desde el 22/11 (cambiar el código de ingreso, 3 veces) | **No existe.** Tus pendientes viven en documentos. |
| **Jarvis** | «tiene que ser el secretario completo del panel entero… mejorado nivel 1000» (22/11) · «el control real de jarvis» (20/12) | Al menos 6 desde el 22/11: dos ese día, 27/11, 05/12, 10/12 («jarvis anda pesimo») y 20/12 | Existe, con propuestas y confirmación. **No cumple la orden 19:** si Gemini no tiene saldo devuelve 503, y Claude entra solo si se prende a mano. Gemini dio 402 el 04/12 y el 19/12. |
| **Oficina y Edificio** | «POR FAVOR MEJORA MUCHO LA OFICINA, ANTES PODIAS ENTRAR, CAMINAR, BAJARON DEMASIADA CALIDAD EN TODO» (11/12) · «la oficina y el edificio tiene que ser igual» (20/12) | Al menos 8 desde el 22/11: 10/12, 11/12, 12/12 dos veces, 19/12 y 20/12 dos veces. El 20/12 a las 05:31 corregiste: «LITERALMENTE 1 millon de agentes no!!» | Main tiene la versión del 12/12: 166 agentes en el Edificio, 35 en la Oficina y la ciudad con los Ferrari. **Night Garden está solo en `codex/oficina-render`**: 17 archivos, sin chequeos. En esa rama Codex escondió el interruptor de Claude, cambió el vuelo de cámara sin prueba y dejó `/iconos/ensayo-oficina` sin login. La escena «Edificio ultra HD» del 11/12 probablemente no se monta. El disparo de la Oficina espera sus variables desde el 22/11, y sus tablas están en 0 filas desde el 19/12. Borde negro y mouse: sin confirmar. |
| **Cerebro que aprende solo** | «quiero un cerebro como el de una persona literalmente… que siempre este aprendiendo por su cuenta... tanto del panel como de afuera» (20/12) · «me encantan pero no es funcional» (27/11) | 8: 21/11, 22/11, 27/11, 29/11, 05/12, 11/12, 13/12 y 20/12 | El universo 3D está en main desde el 12/12. El núcleo común está a medias: la bitácora la escriben 4 archivos, y Hoy, Chats y Campañas no la usan. En la base, el 19/12, solo había ciclos automáticos. **Aprender solo, del panel y de afuera: no existe.** Los mapas de Graphify son del 11/12. |
| **Memoria y arnés** | «MUY IMPORTANTE EL ARNES, NO TE OLVIDES, SINO ES TODO DECORACION» (12/12) · «cada vez que se sume un cambio… ya sepas todo y entiendas todo sin explicarlo» (20/12) | Al menos 7 desde el 29/11 («perdés el hilo»). Después: 05/12, 11/12, 12/12 tres veces y 20/12 | **El arnés está pendiente** (paso 6 del plan de Codex). Lo único hecho es «Con IA» en `/perfiles`, que deja un borrador. Los documentos de estado están viejos: la tabla de `AHORA.md` es del 04/12, y `DUENO.md` y `25-panel` son del 29/11. Además se contradicen sobre las migraciones 0709, 0711 y 0712. La orden 31 se escribió recién. |
| **Chat de IA con muchos modelos y contexto total** | «un chat ia totalmente visual… con muchos modelos ia, no solo claude y gemini, que entienda a ultimo detalle y tenga el contexto total» (20/12) | Al menos 6 desde el 11/12: tres veces ese día, dos el 12/12 y una el 20/12 | Hay un solo botón, `/claude`, con modelo y esfuerzo, pero **solo Claude**. El contexto es parcial: sale del Cerebro. El 12/12 dijiste «sigue siendo muy malo», y no hubo cambios grandes después. El saldo de la API de Claude está sin confirmar. |
| **Claude Code desde el panel** | «claude code en el panel tiene que tener todo, mcp, conectores, skills, plugins TODO» (12/12) · «la idea es claude code para editar el panel desde el mismo panel» (20/12) | Al menos 5 desde el 11/12: dos veces ese día, tres el 12/12 (con el reel) y el 20/12 | `/claude-code` redirige a `/claude`. Hay un modo Agente «beta» que pide «Preparar agente» (11/12). Lo calificaste de «re basico» y **nunca se probó de punta a punta**. |
| **Agente barato de Claude para Jarvis** | «darle un agente mas barato de claude y poder elegir si usarlo o no para tareas sencillas» (20/12) | 2: 11/12 («si sumalo», como respaldo) y 20/12 | **No existe.** |
| **Laboratorio de bots** | «demasiado complicado… no se ni como usarlo» (15/11) · «el laboratorio de bots ni siquiera sirve, lo probaste?» (20/12) | Al menos 10 mensajes en 7 días desde el 15/11: 3 ese día, 2 el 20/11, 2 el 22/11, 27/11 («está re mal hecho»), 12/12 y 20/12 | **Inusable tal como está.** Tiene 7 pestañas y 9 secciones apiladas, y 4 sistemas sueltos para cambiar el bot. «Pedir mejora» no hace nada y no se puede editar un rol. El asistente que crea versiones está escondido en otro laboratorio. La batería usa casos inventados y Jarvis puede aplicar una versión sin pasarla. Nunca se probó de punta a punta. **Sí funciona:** el bot en vivo lee el laboratorio, y andan el simulador, la batería con costo, los roles y la ficha. |
| **Vendedores** | «mejoras en los vendedores» (20/12) | 1. Ninguna lectura tiene más detalle. | **Sin especificar.** No se sabe si te referís a los asesores que reciben los derivados o a los agentes. Lo más cercano en main es «quién cerró y si se derivó». |
| **Empresa autónoma separada** | «armar algo completamentamente autonomo que este separado de mis redes incluso… que ejecute desde el paso 1 hasta el dinero en mi cuenta… pero con mi base» (20/12) | Que funcione sola: 5 veces (22/11, 27/11, 05/12, 11/12 y 12/12). Separada y en paralelo: 1 vez (20/12, «a planearla mas a detalle en un futuro») | **Hoy existe lo contrario.** La empresa de agentes dentro del panel se prendió el 19/12 y manda recontactos y campañas reales por tus líneas y con tu base. La versión separada no existe. |

**Otros abiertos que no entran en las áreas:**
- El bug de presupuestos: está arreglado en la rama, con la migración 0717, pero no se publicó.
- El seguimiento de captados con cita y recordatorios («ESTO ES PARA TODOS LOS RUBROS», 05/12): sin verificar.
- Reabrir una conversación con plantilla dentro del chat (27/11 y 05/12): sin verificar.
- **Fuera de este plan, por orden tuya:**
  - redes, en pausa desde el 19/12;
  - las landings, donde el SEO se hace sin tocar el diseño (6 mensajes entre el 28 y el 30/09) y la medición sigue pendiente.

## 3. Referencias visuales y dónde están

| Referencia | Para qué | Dónde está | Estado |
|---|---|---|---|
| **Lit Room** (artefacto de claude.ai, 19/12) | Inicio 3D: escritorio, monitor encendido y la cámara que entra al código | PC: `…\wt-inicio3d\.referencias\lit-room.html` (7,85 MB, completa) y una copia parcial de 270 KB | Sirve. Una lectura anterior la daba por recortada; la de videos, que es más nueva, la encontró completa. |
| **Night Garden Path** (HTML con Three.js, 19/12) | Oficina y Edificio, «incluso mas realista» | PC: en Descargas y en `…\wt-oficina\.referencias\night-garden-path.html` | Sirve |
| **Office Designer** (artefacto `1bbc40d6`) | Plano, puestos y mobiliario de la Oficina | PC: `…\wt-oficina\.referencias\office-designer\` (`index.html` y `app.js`, 2,5 MB) | Completo |
| **«Interview Scope»**, de @aimikoda (video 7 del carrusel de Instagram `Dg2OBzjnQiI`) | Nivel visual: dirección de arte integral, animaciones coreografiadas, profundidad espacial, información viva, microinteracciones y jerarquía de cine | Solo en el chat de Codex (`cx_6b2686ed…`). Original público probable en X (post `2132230451372679647`), sin verificar | **No hay archivo en ningún lado** |
| Resto del carrusel `Dg2OBzjnQiI` | Nivel de render: mundos 3D, simulaciones | Instagram | Descripción sin verificar |
| Reel `DggkZO7NkgD` (lo pasaste 3 veces el 12/12) | Chat de IA y Claude Code del panel: una app que une Claude, ChatGPT y Antigravity | Captura en `cerebro/referencia-claude-inicio.jpg`, más `cerebro/diseno-claude-inicio.md` | No está en ninguna tarea de diseño |
| Reels del 21 y 22/11: `Dero3H8FGxI` (esfera de partículas, para el Cerebro), `Df_jVF6tEfn` («The Zoetrope»), `Df_FX4uxE7t` (galería 3D curva), `Df93dArgY10` (bento y vidrio: los componentes sí, **el fondo no**), `DfJiHrmipzE` y `Df2metRMxRX` («asi quiero que sea la oficina») | Panel, Cerebro y Oficina | Solo los enlaces, en el cerebro (dossier 23) | No hay archivos. Tu Instagram personal no se toca. |
| Estilo aprobado el 22/11 | Base del panel: oscuro, dorado, anillos con relieve, sombras suaves y borde fino | En el código y en `DUENO.md` | Hay que reversionarlo, no rehacerlo |
| Oficina del 22/11, que se recorría caminando | Calidad que hay que recuperar | Historial del código | Se perdió el 12/12 |
| Puerto Madero con el cartel «grupo kocos», el lago y dos Ferrari 458 (12/12) | Exterior del Edificio | Ya está en main | Está |
| Rol de Codex: Linear, Apple, Stripe, Vercel y Awwwards. Brief del 22/11: Stripe, Vercel, Pipedrive, HubSpot, Close, Superhuman, Linear, Polar, Attio y Folk | Criterio premium | `.codex-tarea.md` y el brief del cerebro | Está |
| **Rechazadas** | No usar | — | Pasteles, fondo mesh, colores «como un juego», muestra grafito y latón, la lámpara de la entrada, el selector Simple/Avanzado, la arena con neón y el feed actual de IG y FB («estan horribles») |

**Qué falta de los videos:**
1. **No hay ningún archivo de «Interview Scope».** Como dijiste «encargate», propongo bajar la copia pública de X sin usar tu sesión, comparándola primero con el original. Si no se puede, se sigue con la descripción de 6 puntos que ya tiene la tarea.
2. **Codex nunca escribió `codex-referencias-usadas.md`.** La orden 25 le pedía pasarle a Claude los videos que usó, y eso sigue sin cumplirse.
3. **«Los videos que le enviaste vos» no existen.** Claude solo le pasó las páginas de Lit Room, Night Garden y Office Designer.
4. **El reel `DggkZO7NkgD` no está en ninguna tarea.**
5. **Hay una contradicción que corregir.** El documento del 20/12 dice que «Codex nunca los vio», pero en su chat Codex dijo «Sí, pude verlo». Lo que pasa es que las corridas desde la PC arrancan sin ese chat, así que solo tienen la descripción.

## 4. Reparto de modelos

**Claude**

| Rol | Modelo | Esfuerzo | Qué hace |
|---|---|---|---|
| Director | Opus 5.5 | alto | Plan de cada ola, reparto, integración en la rama única e informe |
| Auditor final y verificador adversarial (orden 4) | Opus 5.5 | alto (muy alto solo en seguridad y migraciones) | Revisa cada entrega antes de integrarla |
| Migraciones y seguridad (las maneja Claude, orden 29) | Opus 5.5 | alto | Migraciones repetibles, con RLS y sin borrados; rutas privadas con `requireSession` |
| Lógica con criterio (arnés, Cerebro, decisiones del dueño, laboratorio) | Opus 5.5 | medio | Diseño de la lógica y el código delicado |
| Pantallas y componentes | Sonnet | medio | Conectar botones, componentes, accesibilidad |
| Arreglos de un archivo | Sonnet | bajo | Un arreglo por tarea |
| Mecánico: conteos, inventarios, reemplazos, documentos de estado | Haiku 5.5 | bajo | Tareas verificables |
| Correr chequeos y avisar en una línea | Haiku 5.5 | bajo | Tipos, lint, build, pruebas, guardas, medición de carga, revisión automática de accesibilidad |

**Codex**, según el catálogo de tu PC. Ningún modelo se probó todavía con tu cuenta.

| Tipo de tarea | Modelo | Esfuerzo |
|---|---|---|
| Render 3D central: escena Lit Room, mundo Night Garden | **gpt-6.3-astra** | ultra, **solo en tareas muy cortas** (una toma por tarea). Si vuelve a cortarse a los 9 minutos, muy alto (xhigh). |
| Diseño visual de pantallas, movimiento y efectos WOW | gpt-6.3-astra | medio (alto solo en la pantalla insignia) |
| Código grande: fundir el CSS en una capa, cambios en muchos archivos, rutas | gpt-6.2-sol | alto |
| Código chico y mecánico | gpt-6-luna | bajo o medio |
| Revisar la interfaz mirando la pantalla, por dentro | gpt-6.1-terra | medio |
| Una pieza de código que pida la máxima calidad | gpt-6.2-astra | alto |
| **No usar** | gpt-5.6-sol y gpt-5.6-terra (se retiran el 23/12), codex-auto-review (es interno), gpt-reserve (oculto y sin probar) | — |

- **Astra no toca código, chequeos ni pruebas** (orden 28).
- Cada tarea de Codex corre en su carpeta y en una rama hija de la rama única con vista previa.

**Gemini, OpenCode y la Oficina**

| Quién | Para qué | Condición |
|---|---|---|
| Gemini | El motor de Jarvis, tareas livianas de la Oficina (12/12) y una segunda opinión de auditoría (como la del 16/12) | Depende del saldo: dio 402 |
| OpenCode (gratis) | Solo texto y lecturas triviales, siempre auditadas | Fuera del camino crítico. El 19/12 Nemotron dio 2 respuestas útiles de 22, DeepSeek y MiMo no tenían cupo, y Kimi y GLM no respondieron. El TOP10 de la arena quedó sin cerrar. |
| Oficina del panel | Apoyo, si funciona | Hoy no tiene disparo y sus tablas están vacías: no frena nada |

## 5. Orden de ejecución en olas cortas

**Ola 0 · Preparar** (no toca pantallas)

| # | Tarea | Rol | Modelo · esfuerzo | Se entrega | Auditoría |
|---|---|---|---|---|---|
| 0.1 | Rama única con vista previa (la corrección que hiciste en el chat de Codex) | Mecánico | Haiku · bajo | Rama `ola-1` y la dirección de la vista previa | Build en verde |
| 0.2 | Reescribir las 2 tareas de Codex con lo último: `OBJETIVO.md`, órdenes 26 a 31, plan de 8 pasos, «mejorar lo que hay» (se saca «replantear integralmente»), todas las referencias, prohibido tocar código y lógica, nada bajo `/iconos/` | Director | Opus · medio | 2 archivos `.codex-tarea.md` nuevos | Opus los cruza contra `OBJETIVO.md` y `ORDENES.md` |
| 0.3 | Prueba de humo: una orden de una línea a cada modelo de Codex | Mecánico | Haiku · bajo | Tabla de cuáles responden | — |
| 0.4 | Mirar, sin tocar, en Vercel, la base y los registros: clave de Marketing, saldo de Gemini y de la API de Claude, Wasender, migraciones 0709, 0711, 0712 y 0717 | Lectura | Haiku · bajo | Tabla del estado real | Opus |
| 0.5 | Conseguir «Interview Scope» (ver punto 3) | Lectura | Sonnet · bajo | El archivo o la descripción, y `codex-referencias-usadas.md` | Opus |
| 0.6 | Poner al día `AHORA.md`, `07-estado`, la línea vieja de `DUENO.md` que dice «Astra en todo» y la orden 20 («Codex no») | Mecánico | Haiku · bajo | Documentos al día | Opus los revisa contra `ORDENES.md` |

**Ola 1 · Lo más visible y más pedido: mejora visual completa de TODO el panel + una sola capa + inicio 3D** (orden 34)

> El centro de esta ola es la **mejora visual completa de todas las pantallas** y la **sola capa**, no solo el render de Codex. Se mejora sobre lo que hay, no se rehace. Las tareas E y C arrancan el primer día, en paralelo con A.

| # | Tarea | Rol | Modelo · esfuerzo | Se entrega | Auditoría |
|---|---|---|---|---|---|
| **E. Mejora visual completa, pantalla por pantalla** (una tarea por pantalla, en paralelo; base: estilo del 22/11 reversionado, una tipografía, tonos profundos, sombras suaves, jerarquía de botones, motion 100–300 ms) | | | | | |
| 1.0a | Guía visual única al día (`cerebro/diseno-panel.md`): tokens, tipografía, radios, sombras, motion, estados vacíos y de carga | Criterio | Opus · alto; Astra · alto (propuesta visual) | Guía corta con ejemplos aprobados y rechazados | Terra revisa, Opus decide |
| 1.0b | Perfiles (tarjetas, logos, bordes, color por rubro, barra de decisiones al costado) | Diseño y pantalla | Astra · medio (diseño); Sonnet · medio (código) | Pantalla mejorada | Guardas + revisión de accesibilidad + Opus |
| 1.0c | Hoy (pantalla insignia) | ídem | ídem | ídem | ídem |
| 1.0d | Chats y conversación | ídem | ídem | ídem | ídem |
| 1.0e | Contactos (con sus funciones de vuelta) | ídem | ídem | ídem | ídem |
| 1.0f | Campañas y Presupuestos | ídem | ídem | ídem | ídem |
| 1.0g | Resultados | ídem | ídem | ídem | ídem |
| 1.0h | Cerebro (universo) y memoria | ídem | ídem | ídem | ídem |
| 1.0i | Oficina = Edificio y Jarvis (pantalla; el render 3D va en A y ola 3) | ídem | ídem | ídem | ídem |
| 1.0j | Chat de IA (botón de Claude) | ídem | ídem | ídem | ídem |
| 1.0k | Laboratorio (solo pantalla, orden 32), Salud, Ajustes y Empresa | ídem | ídem | ídem | ídem |
| 1.0l | Pasada final de tipografía y textos encimados en todo el panel | Mecánico | Haiku · bajo (detecta); Luna · bajo (arregla) | Cero errores de texto | Guardas |


| # | Tarea | Rol | Modelo · esfuerzo | Se entrega | Auditoría |
|---|---|---|---|---|---|
| **A. Inicio 3D** | | | | | |
| 1.1 | Auditar lo que dejó Codex en `codex/inicio-3d`: qué se rescata, y sacar `/iconos/prueba-inicio-local` | Auditor | Opus · medio | Lista de qué queda y qué se va | — |
| 1.2 | Escena Lit Room con nuestro estilo (oscuro y dorado del 22/11) | Render | Astra · ultra, corta | Escena en la rama | Terra la mira por dentro, después Opus |
| 1.3 | Vuelo de cámara al tocar el monitor y entrada al panel | Render | Astra · alto | La animación | Prueba que mida la duración |
| 1.4 | Botones «Panel» y «Empresa autónoma», y saltear con clic o Esc | Código chico | Luna · medio | Botones con teclado y foco | Prueba unitaria |
| 1.5 | Carga liviana: el 3D baja recién al entrar, hay versión sin 3D si pediste menos movimiento, y el celular carga liviano | Código grande | Sol 6.2 · alto | Inicio que no frena el panel | Haiku mide la carga antes y después |
| 1.6 | Pruebas, tipos, lint y build | Chequeos | Haiku · bajo | «OK» o el error | — |
| **B. Barra de decisiones del dueño** | | | | | |
| 1.7 | Tabla de decisiones: migración nueva, repetible, con RLS y sin borrados | Migraciones | Opus · alto | Migración y su vuelta atrás | Opus adversarial |
| 1.8 | Detectores por perfil, cada rubro solo ve lo suyo: clave de Marketing (firmas inválidas), saldo de Gemini, Wasender caído, amenazas legales abiertas, avisos de pago de Meta, código de ingreso pendiente | Lógica | Sonnet · medio | Funciones puras en `src/lib/`, con pruebas | Opus |
| 1.9 | Columna al costado de cada perfil: tilde o cruz, la decisión se guarda y el panel vuelve a comprobar solo. Nunca pide claves en pantalla. | Pantalla | Sonnet · medio | Componente accesible | Revisión automática de accesibilidad; Opus revisa la seguridad |
| **C. Una sola capa y velocidad** (arranca el día 1, junto con E: las pantallas se mejoran ya sobre la capa única) | | | | | |
| 1.10 | Inventario de las 12 hojas: colores, `!important`, radios, tipografías y duplicados | Mecánico | Haiku · bajo | Tabla | — |
| 1.11 | Plan de una sola capa: tokens únicos y estilos por componente, sin perder animaciones | Criterio | Opus · alto | Plan corto | — |
| 1.12 | Fundir las hojas por grupos, una tarea por grupo, en paralelo | Código grande | Sol 6.2 · alto | Menos hojas, los mismos estilos | Las guardas tienen que **bajar** sus topes; build |
| 1.13 | Reemplazos: colores a tokens, radios a 12 px, duraciones a `--mv-*` | Mecánico | Luna · bajo | Cambios chicos | Guardas |
| 1.14 | Velocidad del servidor en Hoy, Contactos, Chats, Perfiles, Oficina y Cerebro. Retomar `p7/rendimiento` y los pendientes de la auditoría del 11/12. | Criterio y código | Opus · medio (diagnóstico); Sonnet · medio (arreglos) | Tiempos antes y después, por pantalla | Haiku mide, Opus revisa |
| **D. Laboratorio de bots** — **ORDEN 32: NO se toca el entrenamiento actual ni la configuración de los bots.** Solo pantalla y botones rotos; nada que cambie lo que el bot usa hoy. Las tareas 1.15 a 1.17 se revisan con esta orden antes de ejecutar: se saca todo lo que aplique versiones, cambie prompts o configuración. | | | | | |
| 1.15 | Arreglos de lógica: Jarvis no aplica versiones sin batería, «Usar si ganó» aparece solo si ganó, el tope se cobra en el modo correcto, candados y lecturas por perfil, «Qué cambió» completo | Lógica | Sonnet · medio, uno por tarea | Arreglos con pruebas | Opus |
| 1.16 | Una sola pantalla por perfil, en 3 pasos: «Probá el bot» (charla de varios mensajes), «Pedí el cambio en palabras» (lo arma el asistente que hoy está escondido) y una batería con charlas reales anonimizadas, que aplica si gana y permite volver atrás. Lo duplicado se archiva. El bot de base no cambia si no lo pedís (15/11). | Flujo y pantalla | Opus · medio (flujo); Sonnet · medio (pantalla) | Laboratorio usable | Haiku lo prueba de punta a punta en local, con base de mentira |
| 1.17 | Botones para editar un rol y para el rol general (las acciones ya existen) | Pantalla | Luna · medio | Botones conectados | Pruebas |
| **Cierre** | | | | | |
| 1.18 | Cazadores de bugs por grupo de archivos, verificador adversarial, respaldo de main, publicación (orden 27, una vez que confirmes este plan) e informe corto | Auditoría | Sonnet · medio (cazadores); Opus · alto (verificador) | Main con respaldo y documentos al día (orden 31) | — |

**Ola 2 · Cada botón, funciones y accesibilidad a fondo** (lo visual de cada pantalla ya salió en la ola 1, E)

| # | Tarea | Modelo · esfuerzo | Auditoría |
|---|---|---|---|
| 2.1 | Inventario de botones y tarjetas que no hacen nada o llevan a otro lado: una pantalla por tarea (Hoy, Chats, Contactos, Campañas, Perfiles, Resultados, Ajustes) | Haiku · bajo | Sonnet clasifica |
| 2.2 | Devolverle a Contactos sus funciones (revisando `p7/funciones`) y hacer que las tarjetas sean accesos directos | Sonnet · medio | Pruebas y Opus |
| 2.3 | Pantalla insignia, Hoy, con el estilo del 22/11 reversionado: una sola tipografía, tonos profundos, sombras suaves, fondo sutil (estrellas en oscuro, cielo en claro) y botones con jerarquía | Astra · alto (diseño); Sol 6.2 · medio (código) | Terra y guardas |
| 2.4 | Llevar ese estilo a las otras pantallas, una por tarea, más las tarjetas de perfil (bordes, logos y color) | Astra · medio; Luna · bajo | Guardas |
| 2.5 | Efectos WOW que ayuden a trabajar (entrada al perfil, cifras que se animan), respetando a quien pide menos movimiento | Astra · medio | Opus |
| 2.6 | Accesibilidad: revisión automática, teclado, contraste AA, botones de 44 px y nombres accesibles | Haiku · bajo (corre); Sonnet · bajo (arregla) | — |
| 2.7 | Errores a la vista con su solución rápida | Sonnet · medio | Opus |
| 2.8 | Jarvis: Claude de respaldo automático (orden 19) y el interruptor «agente barato» (Haiku), dentro del tope | Sonnet · medio | Opus revisa costo y tope |
| 2.9 | Bug de presupuestos, seguimiento de captados con recordatorios y reabrir con plantilla en el chat | Sonnet · medio | Pruebas |
| 2.10 | Vendedores | Según lo que respondas | — |

**Ola 3 · Oficina = Edificio**

| # | Tarea | Modelo · esfuerzo |
|---|---|---|
| 3.1 | Auditar `codex/oficina-render`: el interruptor de Claude vuelve a la vista, el vuelo de cámara se cubre con prueba y se saca `/iconos/ensayo-oficina` | Opus · medio; Luna · bajo |
| 3.2 | Un solo mundo estilo Night Garden, más realista: que se pueda volver a entrar y caminar, y arreglar el borde negro y el mouse | Astra · ultra en el render central, alto en el resto |
| 3.3 | Interiores distintos por área y personajes variados | Astra · medio |
| 3.4 | Que funcione: tareas reales, hablar con cada agente, agentes muy específicos (sin cifras literales) | Opus · medio; Sonnet · medio |
| 3.5 | Departamento de Bots conectado al laboratorio nuevo | Sonnet · medio |
| 3.6 | Carga liviana del 3D en PC y celular | Sol 6.2 · alto |

**Ola 4 · Cerebro, memoria y arnés**

| # | Tarea | Modelo · esfuerzo |
|---|---|---|
| 4.1 | Arnés: Hoy, Chats, Campañas, Jarvis, Claude y la Oficina leen el contexto del Cerebro y anotan qué hicieron | Opus · alto (diseño); Sonnet · medio |
| 4.2 | Cerebro que aprende solo, del panel cada día y de afuera (webs, sitios, negocios). Deja propuestas en la columna de decisiones: «envía la señal», no ejecuta. | Opus · alto; Gemini para las lecturas baratas |
| 4.3 | Siempre al día (orden 31): al cerrar cada tarea se actualizan solos `AHORA.md`, `07-estado` y los mapas de Graphify | Haiku · bajo |
| 4.4 | Universo del Cerebro con funciones, no solo animación | Astra · medio; Sonnet · medio |
| 4.5 | Resolver los documentos que se contradicen (0709, 0711, 0712), comparándolos con la base | Haiku · bajo; Opus |

**Ola 5 · Chat de IA y Claude Code**

| # | Tarea | Modelo · esfuerzo |
|---|---|---|
| 5.1 | Chat único y visual con selector de modelos: Claude y Gemini, y los demás según lo que autorices pagar | Sonnet · medio |
| 5.2 | Contexto total, desde el Cerebro y el arnés | Opus · medio |
| 5.3 | Claude Code desde el panel: edita en una rama aparte, muestra los cambios y publica con un botón, con respaldo. Probarlo de punta a punta. | Opus · alto |
| 5.4 | Diseño según el reel `DggkZO7NkgD` | Astra · medio |

**Después · Empresa autónoma separada:** solo se planea en detalle con vos. Va con tu base, sin tus redes, del paso 1 hasta la plata en la cuenta. Necesita líneas, cuentas y cobro propios.

## 6. Riesgos y lo que no se puede hacer sin vos

**Depende de vos.** Esto va a la columna de tilde o cruz.

| Qué | Por qué |
|---|---|
| Clave de Marketing en Vercel | Hay 95 eventos de firma inválida y Marketing no recibe mensajes. El 19/12 dijiste que la cargaste: se comprueba en la ola 0. |
| Saldo de Gemini | Error 402. Lo autorizado son USD 30 por mes. |
| Saldo de la API de Claude | Tope de USD 120 por mes. Saldo sin confirmar. |
| Reconectar Wasender de Civil y Marketing | Lo escanea tu celular |
| 3 amenazas legales en Jurídico y 2 avisos de pago de Meta | Decisión tuya |
| Cambiar el código de ingreso | Pendiente desde el 22/11 (3 veces) |
| Rotar claves y pasar el repo a privado | Pendiente de seguridad |
| Variables del disparo de la Oficina | Pendiente desde el 22/11 |
| Secreto `crm_cron_secret` en Vault (migración 0691) | Pendiente desde el 11/12 |
| Más modelos en el chat (otros proveedores) | Es un pago: se consulta con su costo |
| Pack 3D pago para la Oficina | El 22/11 se dijo que hacía falta para llegar al nivel del reel. Se consulta. |
| Líneas, cuentas y cobro de la empresa separada | Pago y datos tuyos |

**Riesgos**
- **El cupo de Codex.** El ultra gastó el cupo en 9 minutos tres veces seguidas, por eso las tareas van muy cortas. Además, ningún modelo se probó con tu cuenta (de ahí la prueba de humo, 0.3).
- **La vista previa comparte base y líneas con producción.** Todo lo que se pruebe ahí tiene efectos reales.
- **Las páginas `/iconos/` de Codex no piden login.** No pueden llegar a main.
- **La empresa de agentes de hoy manda por tus líneas.** Choca con «captación y venta siempre manual» y con la idea de una empresa separada.
- **Documentos viejos.** Si no se actualizan en la ola 0, se repite lo de «te quedaste 2 meses atrás».
- **La barra del celular** se publicó con Resultados en «Más» sin consultarte.
- **«Un millón de agentes» no es literal** (05:31): se suman agentes específicos con tope de gasto.

**Lo que asumimos, salvo que digas otra cosa**
1. El diseño se mejora sobre lo que hay, con el estilo del 22/11. Es tu «si, exactamente» del 20/12.
2. Por ahora, el botón «Empresa autónoma» del inicio lleva a la Oficina.
3. Cada ola se publica en main con auditoría y respaldo, sin mandarte capturas. Un auditor abre las pantallas en local solo para que nada se rompa.
4. El render va en ultra solo en la escena central.
5. Se va de la ola 1 a la 5 en orden. La empresa separada solo se planea.

**Lo único que hace falta que contestes**
1. ¿Confirmás este plan? Hasta entonces no se ejecuta nada (orden 28).
2. La empresa de agentes que hoy manda recontactos y campañas por tus líneas: ¿sigue así o se frena?
3. «Mejoras en los vendedores»: ¿qué querés que mejore?

