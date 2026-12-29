---
description: Plan aprobado por el dueño el 29/11/2026 para que el cerebro, la memoria y el mapa funcionen como un solo sistema vivo que arranca solo, aprende del dueño y no pierde el hilo. Lo aplica una sesión nueva de punta a punta.
estado: aplicado el 29/11/2026 (rama claude/charming-fermi-r5hues; ver traspaso-sesion-2026-11-29-cerebro-vivo.md)
---

# Plan: cerebro vivo

## Por qué

El dueño (29/11): «me pasa con absolutamente todo esto: perdés el hilo, hacés lo que querés, no me entendés, se termina haciendo cualquier cosa». Tiene cerebro, memoria y mapa, pero no alcanzan porque:

- Al arrancar se vuelcan 12 KB mezclados (`.claude/hooks/cerebro-al-arrancar.sh`) y lo importante queda tapado.
- Unos 10 plugins meten instrucciones propias en cada mensaje («usá esta skill antes de todo», «anotá tareas así») que compiten con las del dueño.
- Las órdenes nuevas quedan en el chat; cuando el chat se resume solo, se pierde el «cómo lo quiere».
- El cerebro es largo y está repartido; nada obliga a leer lo correcto en el momento correcto.
- Hay órdenes que chocaban («ejecutá sin consultar» frente a «preguntame antes»); ya se resolvió en `ORDENES.md`, regla 3.

Lo que pidió: que el cerebro sea **la base** y orqueste todo apenas se abre una sesión, junto con la memoria y el mapa; que tenga **mucho más contexto** («darle vida, como a vos»); que aprenda solo de él (comportamiento, expectativas, correcciones, contexto e historia); que Claude elija las herramientas sin que se las pidan; subagentes baratos solo donde no arriesguen calidad, y auditados siempre; sin gastar plata y cuidando el uso. **No** quiere carpetas nuevas por área: el resto del cerebro queda donde está y lo encuentra el mapa.

## Qué se construye

### 1. Núcleo que se carga solo (corto, siempre)

| Pieza | Qué tiene | Tamaño |
| --- | --- | --- |
| `ORDENES.md` (raíz) | Las 14 reglas aprobadas el 29/11 | Ya está. Máximo 20 líneas |
| `cerebro/DUENO.md` (nuevo) | Perfil vivo del dueño: quién es, cómo piensa y decide, qué espera, qué le molesta, cómo corrige, patrones de lenguaje («cuando dice X quiere decir Y»), sus gustos de diseño y contenido, y las correcciones que no se repiten | 1 o 2 pantallas |
| `cerebro/AHORA.md` (nuevo) | Una línea por frente (bots, panel, landings, redes, Oficina, Jarvis): estado verificado y qué sigue | 1 pantalla |
| `cerebro/HISTORIA.md` (nuevo) | Línea de tiempo del proyecto: hitos, decisiones, qué salió mal y por qué, desde el arranque | 2 o 3 pantallas |
| `cerebro/herramientas.md` (nuevo) | Catálogo: cada skill, plugin, conector y agente útil, qué es, cuándo sí, cuándo no, cuánto cuesta, si se probó y cómo anduvo. Lista aparte de los plugins que solo meten ruido | Lo necesario; se consulta, no se carga entero |

### 2. Cuándo se carga cada cosa (hooks del proyecto)

| Momento | Qué entra |
| --- | --- |
| Al abrir sesión y después de cada resumen automático (`SessionStart`, con y sin `compact`) | `ORDENES.md`, `DUENO.md` y `AHORA.md` completos; búsqueda en la memoria (Cognee) con el tema del primer mensaje si hay; aviso de que el mapa está listo y cómo consultarlo. Reemplaza el volcado actual de 12 KB |
| En cada mensaje (`UserPromptSubmit`) | `ORDENES.md` (ya está). Además, se guarda el mensaje del dueño **textual** en `cerebro/conversaciones/AAAA-MM-DD.md`, con teléfonos, mails, claves y tokens tapados automáticamente |
| Antes de cada resumen automático (`PreCompact`) | Se guardan los mensajes del dueño que falten, así nada se pierde |

### 3. Darle vida: llenar el cerebro con contexto real (fuentes en crudo primero)

Leer y destilar, de lo más crudo a lo más resumido:

1. Mensajes textuales del dueño: transcripciones de sesiones disponibles, `cerebro/chats/` (volcados de Code, Cowork y Claude común) e historiales subidos.
2. Cerebro actual: `02-ordenes-vigentes.md`, `12`, `13`, `14`, `bitacora.md`, traspasos, `README.md`.
3. Historia de git de todas las ramas (qué se hizo y cuándo) y `docs/ESTADO.md`, `docs/etapaN/`.
4. Base de Supabase en solo lectura, para el estado real (sin datos personales).
5. Metricool: qué se publicó y cómo rindió.
6. Los 4 repos de landings, para el contexto de cada marca.

Salidas: `DUENO.md`, `AHORA.md`, `HISTORIA.md` y `herramientas.md`, y se completan los huecos de los archivos existentes (sin borrar nada: lo viejo que choque se marca como reemplazado, con fecha).

### 4. Memoria y mapa sumados

- **Cognee:** cargar `ORDENES`, `DUENO`, `AHORA`, `HISTORIA`, `herramientas`, `02`, `14`, `marcas.md` y las decisiones. Verificar con 5 búsquedas de prueba que devuelvan lo correcto.
- **Graphify:** regenerar `cerebro/mapa-cerebro/` con lo nuevo. La regla: consultar el mapa antes de buscar con grep o leer archivos.

### 5. Aprender solo

- En el momento: cada corrección, preferencia o enojo va a `DUENO.md` o a `ORDENES.md`, con commit.
- Al abrir la sesión siguiente: si hay mensajes nuevos en `cerebro/conversaciones/`, se leen y se propone qué sumar a `DUENO.md` (comportamiento, expectativas, patrones). Esto es trabajo de criterio: lo hace el modelo de primer nivel, y Claude audita antes de guardar.
- Al cerrar cada tarea: 3 líneas (bien, mal, regla nueva) y se actualiza `herramientas.md` si una herramienta sirvió o no.

### 5b. Aprender del panel, del negocio y de todo (pedido del dueño, 29/11)

No solo de los mensajes del dueño: también de cómo funciona el negocio de verdad.

| Fuente | Qué se aprende | Cómo |
| --- | --- | --- |
| Panel y base (Supabase, solo lectura, sin datos personales) | Captados por rubro y por día, derivaciones, cierres y pérdidas, qué respuestas del bot funcionan y cuáles cortan la charla, incidencias, de dónde llegan los clientes | Números agregados y patrones, nunca nombres ni teléfonos |
| Bots (conversaciones y Laboratorio) | Qué preguntas hacen los prospectos, en qué paso abandonan, qué tono convierte | Patrones agregados, sin datos personales |
| Redes (Metricool) | Qué ganchos, temas, horarios y formatos rinden por marca (retención a 3 s, envíos, guardados, consultas) | Métricas con fecha |
| Landings y Vercel | Errores, visitas y conversiones | Logs y métricas |
| Git y trabajo hecho | Qué se construyó, qué falló, qué se rehizo y por qué | Historia y bitácora |

- **Cuándo:** al abrir una sesión, si pasaron más de 24 horas desde la última lectura (sin controles periódicos, regla 13). Lo hace un subagente barato porque es mecánico (consultar y agregar números); Claude audita y saca las conclusiones.
- **Dónde queda:** el estado va a `AHORA.md`; los patrones y lecciones («Coberturas capta más los lunes», «este gancho rindió», «el bot pierde gente en tal paso») van a una sección «Aprendido del negocio» en `HISTORIA.md` y a la memoria.
- Coincide con la orden vigente de que el cerebro aprenda del panel (`02-ordenes-vigentes.md`).

**Alcance (dueño, 29/11): «TODO del panel, TODO de mí, TODO tiene que saber TODO».** Además de los números:

- **El panel entero:** cada pantalla y función de los 4 perfiles (Hoy, Chats, Captados, Campañas, Plantillas, Bots y Laboratorio, Oficina, Cerebro, Jarvis, Estadísticas, Configuración y lo que haya), cómo se usa, qué hace por dentro (del código y del mapa), su configuración (roles y versiones de los bots, plantillas, campañas, líneas), qué está encendido y qué no, y qué se pidió cambiar y por qué.
- **El dueño entero:** todo lo que dijo, decidió, corrigió y le molestó, desde el primer chat disponible, más lo que se aprende de cada mensaje nuevo.
- **El negocio entero:** las 4 marcas, sus servicios, públicos, tonos, límites, contactos públicos y resultados.
- **Único límite:** los datos personales de los prospectos (nombres, teléfonos, conversaciones identificables) no se guardan en archivos ni en la memoria (regla 12). El cerebro sabe los patrones, no las personas.

### 6. Bloqueos por código (cero real)

- **Herramientas pagas:** `permissions.deny` en `.claude/settings.json` para las que cobran (generadores de video e imagen pagos, créditos de vidIQ, Manifold, Kling, etc.). Se arma la lista desde el catálogo. ElevenLabs queda permitido (Starter ya pago).
- **Borrar:** hook `PreToolUse` que niega `rm`, `git rm` y similares sobre archivos versionados (se archiva con `git mv` a `archivo/`).
- **Subir a main:** `git push` a `main` pide confirmación.

### 7. Subagentes

| Trabajo | Quién | Control |
| --- | --- | --- |
| Mecánico y verificable: extraer datos, mover archivos, cargar Cognee, correr pruebas | Modelo barato (Sonnet o Haiku) | Chequeo automático, más revisión de Claude |
| Criterio: `DUENO.md`, `HISTORIA.md`, juicios del catálogo, textos finales | Modelo de primer nivel | Claude, más un segundo revisor |

## Cómo se aplica

1. Rama nueva desde `main` (para no pisar a la otra sesión, que trabaja en el CRM). Traer de `claude/brave-hawking-nzsr60` estos archivos: `ORDENES.md`, `.claude/hooks/ordenes-vivas.sh`, `.claude/settings.json`, `.claude/hooks/cerebro-al-arrancar.sh`, `CLAUDE.md`, `cerebro/00-arranque-para-agentes.md` y este plan.
2. Pasos 3 y 4 (contenido), con subagentes según la tabla del punto 7.
3. Pasos 2, 5 y 6 (hooks y bloqueos). Probar cada hook con una entrada simulada y validar el JSON con `jq`.
4. **Prueba de sesión nueva:** correr los hooks como si arrancara una sesión y comprobar que lo que entra es corto (núcleo de menos de 15 KB), correcto y en este orden: hoja, perfil, ahora. Probar que los bloqueos bloqueen.
5. Revisión por dos revisores de especialidades distintas.
6. PR chico a `main` (el dueño ya dijo «sí, pasalas a main»). El merge publica en Vercel: no cambia el código del panel.
7. Informe al dueño según la regla 14, más qué órdenes se cumplieron.

## Hecho cuando

- Una sesión nueva arranca y, sin que el dueño explique nada, sabe quién es, qué manda, dónde está cada frente y qué sigue.
- Las 5 búsquedas de prueba en la memoria devuelven lo correcto.
- Los 3 bloqueos funcionan en una prueba.
- Los mensajes del dueño quedan guardados textuales y sin datos sensibles.
- Todo está en `main`.
