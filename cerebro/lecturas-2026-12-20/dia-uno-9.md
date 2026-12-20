## Videos y referencias de diseño: dónde está cada uno (20/12, solo lectura)

No toqué el repo, la base ni las cuentas, y no entré a Instagram. En la PC solo listé carpetas y busqué texto, sin escribir nada. En Opera abrí el chat de Codex en una pestaña nueva (798953486) y recargué la pestaña 798953472, que es el mismo chat con otro link.

### 1. Qué pidió el dueño, con fecha y cuántas veces

| Fecha | Cita textual | Pedido |
|---|---|---|
| 12/12 01:10 | «claude code en el panel tiene que tener todo, mcp, conectores, skills, plugins TODO tiene que ser una locura [reel de Instagram DggkZO7NkgD] algo asi tiene que ser el claude code, sumandole gemini y todos sus modelos» | Reel 1 (Claude Code) |
| 12/12 01:32 | «tenemos que hacer que tenga todo como aca, como el video que te pase lo viste?» | Reel 1, 2.ª vez |
| 12/12 01:35 | Mandó la página guardada del reel: «pero cuando entras a claude code tiene que verse asi, podes ver?» | Reel 1, 3.ª vez |
| Chat de Codex (la página no muestra la fecha; es después de los PR #115 y #117) | Mandó `https://www.instagram.com/p/Dg2OBzjnQiI/?img_index=7…` con «podes ver este video?». Después: «pero por que cuando te pedi que lo hagas a ese nivel no lo hiciste? como tengo que decirtelo bien especificamente?» | Video 2 («Interview Scope») |
| Mismo chat | «no la dirección de dibujitos, sino mas la forma de un ui bien premium. el edificio de afuera parece muy un hotel…» · «por favor si podes llevar la jerarquia elegancia animacion 3d sentido realmente premium a todo el proyecto» | Nivel visual |
| 19/12 03:25 | Adjuntó Night Garden Path (.html). Sobre el artefacto Lit Room: «esto esta muy bueno para replicarlo para el inicio del panel, que clickees la pantalla y te sumerja en el codigo de inicio». Sobre el render: «con ese estilo e incluso mas realista me gustaria dejar el edificio y oficina» | Referencias 3 y 4 |
| 19/12 03:33 | «https://claude.ai/artifact/[clave tapada] ahi esta el enlace roto.» | Lit Room, otra vez |
| 19/12 ~13:05, y repetido dentro del prompt de las 13:08 | «…claramente que tome los videos que le envie de referencia y los que le enviaste vos, que te pase tambien.» | Usar los videos: 2 veces |
| 19/12 13:17 | «no no que haces» · «ese es mi instagram personal» | Prohibido entrar a su Instagram |
| 19/12 13:19 | «no tomes como referencia el feed actual de ninguna de las dos cuentas por que estan horribles» | Qué no usar como referencia |
| 20/12 05:22 | «aun mas visualmente habiendo pedido mil veces cambios puntuales visuales... dando referencias incluso.» · «4 te pase el link, me dijiste que los encontraste, me dijiste que estaba todo ok, encargate por favor.» | Usar los videos: 3.ª vez |
| 20/12, `cerebro/OBJETIVO.md` | «Los videos de referencia: el link ya se pasó; Claude se encarga.» | Usar los videos: 4.ª vez (documentado) |

**Conteo:**
- Que se usen los videos de referencia: 4 veces (19/12 dos veces, 20/12 y OBJETIVO).
- El reel de Claude Code: 3 veces, todas el 12/12.
- El video «Interview Scope» lo pasó una sola vez, en el chat de Codex.
- Las quejas por el nivel visual se repiten en el chat de Codex y el 20/12.

### 2. Lista de videos y referencias

| # | Qué es | Dónde está | ¿Accesible? | Qué muestra o para qué es |
|---|---|---|---|---|
| 1 | **«Interview Scope»**, de Kōda (@aimikoda). Es el video 7 del carrusel | Instagram, post `Dg2OBzjnQiI`, foto 7. Está en el chat de Codex `cx_6b2686ed…` (y en el duplicado `cx_6b265222…`), mensaje «podes ver este video?» | **No hay archivo en ninguna parte.** No se puede abrir por Instagram: es la sesión personal del dueño (regla 14 de `DUENO.md`). Original público probable: el post de X `https://x.com/aimikoda/status/2132230451372679647`, que dice que el video se hizo con GPT-6.3 Astra en ChatGPT. Lo encontré por búsqueda web y no lo abrí | Según Codex en su chat: una interfaz que analiza una entrevista con seguimiento facial, gráficos de voz, acercamientos automáticos y anotaciones animadas. Según la prensa, el análisis va sobre una entrevista a Dario Amodei y cierra con «Truthfulness: Inconclusive». Lo que el dueño quiere de este video está en el §3 |
| 2 | El resto del carrusel `Dg2OBzjnQiI` | Mismo post | No | La tarea de Codex dice que marca el nivel de render: mundos 3D de juego, simulaciones, batallas espaciales. Esa descripción sale de una lectura de Instagram del 19/12, previa al freno del dueño. No está verificada |
| 3 | **Reel de Claude Code** `DggkZO7NkgD` (cuenta rologod1) | Página guardada en `C:\Users\kevin\OneDrive\Escritorio\Todas las publicaciones  Instagram.html` (739 KB, 12/12). Captura en `cerebro/referencia-claude-inicio.jpg`. Lo que pide para `/claude`, escrito en `cerebro/diseno-claude-inicio.md` | La página guardada no trae ningún .mp4, solo la estructura de la página. La captura y el documento sí sirven | Una app que junta Claude, ChatGPT y Antigravity con un mismo contexto y memoria. Es la referencia del chat de IA y de Claude Code del panel. **No figura en las tareas de Codex** |
| 4 | **Lit Room** (artefacto de claude.ai) | `C:\Users\kevin\wt-inicio3d\.referencias\lit-room.html` (7,85 MB, completo, 19/12 18:30) y `lit-room-copia-parcial.html` (270 KB). El link original quedó tapado en `conversaciones` | Sí | Escritorio de noche, fotorrealista, para el **inicio 3D** |
| 5 | **Night Garden Path** | `C:\Users\kevin\Downloads\Night Garden Path (Copy).html` y `C:\Users\kevin\wt-oficina\.referencias\night-garden-path.html` (73.704 bytes cada uno) | Sí | Escena realista de noche en Three.js, para la **Oficina y el Edificio** |
| 6 | **Office Designer & Seating Planner** (artefacto `1bbc40d6`) | `C:\Users\kevin\wt-oficina\.referencias\office-designer\` con `index.html` y `app.js` (2,53 MB), más `office-designer.html` | Sí y **completo**. El traspaso decía que faltaba `app.js`: ya está | Plano de la Oficina, puestos y mobiliario |
| 7 | Exigencias de diseño escritas en el chat de Codex | Pestaña de Opera 798953486, «Cómo pedírmelo para conseguir ese nivel» | Sí. Ya están copiadas en `.codex-tarea.md` de las dos copias de Codex (líneas 37–47 y 39–47) | Codex como director creativo. Referencias: Linear, Apple, Stripe, Vercel y Awwwards. Método: primero una pantalla insignia, revisar capturas y grabaciones, iterar, y después extender |
| — | Videos locales | Downloads, Videos, Escritorio | Sí | **Ninguno es referencia de diseño.** Son de redes y personales: VITA_Accidentes_*_3D, «Black Yellow Lawyer…», «Historia para Instagram Estudio Jurídico…», el Lamborghini, `reel-antes-de-firmar.mp4`, los videos de WhatsApp y los del DNI |
| — | `C:\Users\kevin\referencias-codex` | — | **No existe.** `ig-video.js` nunca corrió y se borró el 19/12 | — |
| — | `docs/redes/analisis-2026-11-20/videos-que-rinden-*.md` | Repo | Sí | Unos 45 links de YouTube y TikTok de la competencia, para redes. No son referencia del panel |

### 3. Lo que el video «Interview Scope» tiene que aportar

Así lo dijo Codex en su chat, y está copiado en la tarea:
1. Dirección de arte integral: todo en un mismo universo visual.
2. Animaciones coreografiadas.
3. Profundidad espacial: escala, perspectiva y acercamientos.
4. Información viva.
5. Microinteracciones.
6. Jerarquía cinematográfica.

### 4. Qué falta conseguir o hacer

1. **El archivo del video «Interview Scope».** No hay copia en la PC ni en el repo. Hay tres caminos:
   - que el dueño baje el video 7 a una carpeta de la PC;
   - usar el original público de @aimikoda en X. Hay que confirmar que ese post es el mismo video antes de bajarlo, y bajarlo sin la sesión de Instagram;
   - seguir solo con la descripción de Codex.
2. **La lista de referencias que debía devolver Codex** (`codex-referencias-usadas.md`): no existe en `wt-inicio3d` ni en `wt-oficina`. La parte de la orden 25 que pide que Codex le pase a Claude los videos que usó sigue sin cumplirse.
3. **«Los videos que le enviaste vos»:** no hay ningún video que Claude le haya pasado a Codex. Lo único que le pasó son las páginas Lit Room, Night Garden y Office Designer.
4. **El reel de Claude Code (`DggkZO7NkgD`)** no está en ninguna tarea de diseño. Solo vive en `diseno-claude-inicio.md` y en la captura.
5. **Una contradicción para corregir:** `cerebro/entendimiento-2026-12-20.md` (pregunta 4) dice que «Codex nunca los vio». En su chat, Codex dijo «Sí, pude verlo. Es el séptimo video del carrusel». Las copias de Codex en la PC (CLI) solo tienen la descripción en texto.
6. **El resto del carrusel** (fotos 1–6 y 8 en adelante): la descripción de la tarea no está verificada.

### Herramientas y memoria

- Usé Bash y grep sobre el repo y el transcript `d27bff04…jsonl`, Opera (`list-tabs`, `go-to-page`, `tab-content-jq-search-query`), Desktop Commander (`list_directory` y `start_process` para listar y leer, sin escribir), `list_events` sobre `session_01FuLgnkMeR9Gi32UvHMK4cf` y una búsqueda web con Parallel.
- No leí notas de memoria. Apliqué la regla de no entrar a cuentas personales, que también está en `cerebro/DUENO.md` (regla 14) y en el índice de memoria (`feedback_cuentas_personales.md`).
- Para guardar en memoria: la referencia «Interview Scope» es de @aimikoda en X, probablemente el post `2132230451372679647`, hecha con GPT-6.3 Astra. Sale de la búsqueda web de hoy y no está verificada.
- Pendiente de anotar en el cerebro: Office Designer ya tiene `app.js` en la PC. Lo comprobé hoy con Desktop Commander.