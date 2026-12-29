CATALOGO DE MODELOS DE CODEX EN LA PC DEL DUENO (DESKTOP-18ERABB). Solo lectura: no se lanzo ninguna tarea de codex, no se escribio nada.

FUENTES LEIDAS
- `codex.exe --help`, `exec --help`, `debug --help`, versión de cliente 0.179.0.
- `C:\Users\kevin\.codex\config.toml`, con la clave del proveedor nvidia ocultada.
- `C:\Users\kevin\.codex\models_cache.json`, bajado el 20/12/2026 08:20 UTC. Trae 13 modelos. Es la fuente principal. Su contenido es lo que informa el propio Codex y no incluye precios.
- No existe `codex models`. El listado crudo sale con `codex debug models`, que no hizo falta correr.
- Una búsqueda web (standard) para contrastar nombres.

CONFIG DE CODEX EN LA PC
- Sin `model` ni `model_reasoning_effort` fijados en `config.toml`: se usa el que dicta el catálogo o el que se pase por flag.
- `approval_policy = "never"`, `sandbox_mode = "workspace-write"`, `[sandbox_workspace_write] network_access = true`, `[windows] sandbox = "elevated"`.
- Existe un proveedor `nvidia` (base_url integrate.api.nvidia.com/v1, wire_api responses).
- Hay un MCP `node_repl` que tiene `SKY_AUDIO_MODEL_ALLOWLIST = ["gpt-6.3-astra"]`. Es decir, solo Astra 6.3 maneja audio.
- `AGENTS.md` de `.codex` está vacío (0 bytes).
- Del checkpoint del 19/12 (`cerebro/checkpoint-2026-12-19-1150.md`, dato ya conocido por el repo): el arranque necesita `-c approval_policy=never -s danger-full-access`, porque el modo aislado de Windows rechaza todo.

TABLA DE MODELOS
(Costo relativo: el catálogo no trae precios. Es una inferencia por tamaño y descripción oficial. «Fast» = nivel de servicio prioritario que aparece en el catálogo con un texto de aumento de uso, ver nota más abajo.)

| Modelo (slug) | Visible | Para qué sirve (descripción oficial) | Esfuerzos que admite | Contexto | Costo relativo de cupo (inferido) |
|---|---|---|---|---|---|
| gpt-6.3-astra | sí (prio 1) | «Our most capable and intuitive model». Lo más capaz. Único con entrada de audio. Diseño, render, 3D, motion, razonamiento largo | low, medium, high, xhigh, max, ultra, persistent (default low) | 272k (máx 872k) | El más caro |
| gpt-6.2-astra | sí (2) | Generación anterior, «complex coding and professional work» | low…ultra (default low) | 272k | Caro |
| gpt-6.2-sol | sí (3) | «Fast, go-to model for coding and everyday work» | low…ultra (default low) | 500k | Medio. Candidato para código en general |
| gpt-reserve | oculto (4) | «Fast and affordable agentic coding model» | low…max (default medium) | 272k | Barato-medio |
| gpt-6.1-terra | sí (5) | «Efficient model that excels at visual understanding and computer use» | low…ultra (default low) | 500k | Medio-bajo |
| gpt-6.1-sol | sí (6) | Generación anterior, coding y trabajo diario | low…ultra | 500k | Medio |
| gpt-6-astra | sí (7) | Generación anterior, código complejo | low…ultra | 272k | Caro |
| gpt-6-sol | sí (8) | Legacy, coding y trabajo diario | low…ultra (default medium) | 272k | Medio |
| gpt-6-luna | sí (9) | «Fast and affordable model for easier tasks» | low…max (default medium). No tiene ultra | 272k | El más barato de los vigentes |
| gpt-5.6-sol | oculto (10) | Legacy. **Se retira el 23/12/2026**, migrar a gpt-6.2-sol | low…ultra | 272k | Medio |
| gpt-5.6-terra | oculto (11) | Legacy equilibrado para código con agentes. **Se retira el 23/12/2026**, migrar a gpt-6.1-terra | low…ultra | 272k | Medio-bajo |
| gpt-5.6-luna | sí (12) | Legacy rápido para tareas simples | low…max | 272k | Barato |
| codex-auto-review | oculto (13) | Modelo interno de revisión automática de aprobaciones. No es para usar | low…max | 272k | n/a |

Todos aceptan entrada de texto e imagen (Astra 6.3 suma audio) y todos tienen un nivel de servicio «Fast» (`service_tiers` id `priority`). En el catálogo, Astra 6.3, Astra 6.2, Sol 6.2, Sol 6.1 y los 5.6 dicen «increased usage». Los demás solo indican la velocidad (1.5x o 2x). Es el único dato de cupo que da el catálogo.

QUÉ SIGNIFICAN LOS ESFUERZOS (textos del catálogo)
- low: respuestas rápidas con razonamiento ligero.
- medium: equilibrio para tareas del día.
- high: mayor profundidad para problemas complejos.
- xhigh: profundidad extra.
- max: profundidad máxima para lo más difícil.
- ultra: máximo razonamiento con delegación automática de tareas (reparte subagentes). Está en todos los modelos 6.x y 5.6 salvo Luna.
- persistent: «sigue trabajando en tareas largas». Solo Astra 6.3. En la búsqueda web figura como modo aparte del escritorio, con consumo de tokens bastante mayor.
- Ojo con la búsqueda web: las fuentes no confirman «ultra» y discrepan en nombres. Para Astra solo citan high, xhigh y max. El catálogo local de la PC sí lo trae, así que manda el catálogo local.

COMO SE ELIGE EN `codex exec`
Ruta del exe: `C:\Users\kevin\AppData\Local\OpenAI\Codex\bin\6345be12207e4cb0\codex.exe`
- Modelo: `-m <slug>` o `--model <slug>`.
- Esfuerzo: `-c model_reasoning_effort=<nivel>`. Es un override «deprecated» según el help, pero es lo que usa el repo y el help de exec lo nombra para el modo remoto.
- Nivel de servicio Fast: no hay flag propio en el help. No se probó.
- Otras flags útiles para el flujo del dueño: `-C <dir>` directorio de trabajo, `-s read-only|workspace-write|danger-full-access`, `-o <archivo>` guarda el último mensaje, `--json` eventos JSONL, `--output-schema <archivo>` fuerza forma de respuesta, `--ephemeral` no guarda sesión, `--worktree` copia de trabajo propia de git, `--skip-git-repo-check`, `--add-dir`, `-i` imágenes, `--subagents` / `--no-subagents`, `--ignore-user-config`.
- Comando que el repo ya usa y funciona (`cerebro/conversaciones/2026-12-19.md` línea 315): `codex.exe exec -m gpt-6.3-astra -c model_reasoning_effort=ultra -c approval_policy=never -s danger-full-access -C C:\Users\kevin\wt-inicio3d "<tarea>"`, con la salida a un `.log`.
- Plantilla para otros modelos: `codex.exe exec -m gpt-6.2-sol -c model_reasoning_effort=medium -c approval_policy=never -s danger-full-access -C <dir> -o <resultado.txt> "<tarea corta>"`.

LO QUE PIDIO EL DUENO SOBRE MODELOS (citas textuales con fecha, de `cerebro/conversaciones/` y `ORDENES.md`)
- 19/12: «todo lo que sea render o diseño se lo dejaria a 6.3 astra en ultra». La misma idea se repite varias veces ese día. Cuenta: 1 (render/diseño) más la pauta de esfuerzo en `ORDENES.md`.
- 12/12: «tiro el astra 3 a ultra de frente mal, pero no me hagas tareas larguisimas tampoco». Cuenta: 2.ª vez que pide cuidar el uso de Astra.
- 19/12 (orden 26 de `ORDENES.md`): muchos subagentes con tareas cortas, roles muy específicos y el modelo y esfuerzo justos, «mayores para criterio, menores para lo mecánico», en Claude, Codex, la Oficina y OpenCode.
- 19/12: «larga sub agentes, tuyos, de codex y open code, el esfuerzo y modelo que consideres para cada tarea» y «hace varios subagentes, con mayor o menor esfuerzo, mayor o menos modelo, usa codex tambien con la misma estrategia lanzando subagentes».
- 19/12: pidió usar OpenCode con modelos gratis (nemotron, deepseek) «para no agotar el uso tan rapido».
- 20/12 (orden 28): «tareas de codigo no las orquestes con 6.3 astra, ese modelo sirve mas que nada para diseño, no para tareas simples. esas tareas correlas con otro modelo, usa lo grande para lo grande y lo chico para lo chico».
- 20/12: «3 tenes un monton de modelos en codex aprende para que sirve cada uno y ejecutalo, la idea es como te dije, lanzar muchos subagentes con roles especificos y tareas cortas y asi lograr un excelente resultado, rapidez y menor gasto de consumo de uso». Es la misma orden que repite y que `OBJETIVO.md` recoge en «Cómo trabajar»: Codex para aprender qué sirve cada modelo, GPT-6.3 Astra solo para diseño.
- 19/12 (pauta de esfuerzo en `ORDENES.md`): «ultra» solo para lo más necesario (el render); la interfaz en medio; el cierre y los chequeos en bajo («no todos en ultra»).
- Conteo aproximado: el tema de «qué modelo para qué» aparece al menos 5 veces entre el 12/12 y el 20/12. Hasta hoy el catálogo por modelo no estaba hecho. Esta tabla lo cierra.

RECOMENDACION POR TIPO DE TAREA
(Mi criterio a partir de las descripciones oficiales del catálogo y de las órdenes del dueño. Ninguno fue probado: ningún modelo se ejecutó.)

1. Código grande (refactor multi-archivo, integraciones, el arnés, el Cerebro, migraciones de lógica): `gpt-6.2-sol` con `high` (xhigh solo si traba). Es el «go-to para coding», tiene 500k de contexto (casi el doble que Astra) y no consume el cupo de Astra, que el dueño quiere reservar. Si hace falta máxima calidad en una pieza concreta: `gpt-6.2-astra` en `high`, no el 6.3.
2. Código chico y mecánico (renombres, tipos, textos, cambios de una línea, archivos sueltos): `gpt-6-luna` en `low` o `medium`. Es el más barato vigente. Alternativa: `gpt-6.2-sol` en `low`. OpenCode con modelos gratis (nemotron, kimi, glm, deepseek) queda para lo todavía más trivial.
3. Pruebas y chequeos (correr tests, typecheck, lint, leer logs, auditorías de bugs, revisión de diffs): `gpt-6-luna` en `medium` para lo mecánico. Para un verificador adversarial o una auditoría que exige criterio: `gpt-6.2-sol` en `high`. Para revisar UI viendo capturas: `gpt-6.1-terra` (descrito como fuerte en comprensión visual y uso de computadora).
4. Diseño y render 3D (inicio 3D «Lit Room», Oficina y Edificio «Night Garden Path», motor de publicaciones, motion): `gpt-6.3-astra`. Esfuerzo `ultra` solo para el render central; interfaz en `medio`/`high`; cierre y chequeos en `low`. Es lo que dijo el dueño y coincide con que Astra 6.3 es el único modelo con audio y el «más capaz». Tareas cortas, no larguísimas.
Regla general que aplica a todo: no lanzar tareas de código con Astra 6.3, usar el exe con `-c approval_policy=never -s danger-full-access`, partir en muchas tareas cortas con un rol por tarea y ejecutar cada una en su propia carpeta `-C`.

ALERTAS
- `gpt-5.6-sol` y `gpt-5.6-terra` se retiran el 23/12/2026 (3 días). No usarlos en scripts nuevos. Ya hay avisos de migración a `gpt-6.2-sol` y `gpt-6.1-terra`.
- `gpt-reserve` figura oculto pero es el «rápido y barato para código con agentes». Existe como slug usable con `-m` aunque no aparezca en el selector. No se probó si responde con esta cuenta.
- Varios modelos (`gpt-6-sol`, `gpt-6-luna`, `gpt-5.6-*`) marcan `daybreak_availability=enrollment_required`. Eso se refiere a un programa de acceso aparte (ciber), no a poder usarlos en `exec`. No se verificó que cada uno responda en la cuenta del dueño, porque no se corrió ninguna tarea.
- Costos y cupos exactos por modelo no están en el catálogo. Si se quiere un número, hay que mirarlo en la pantalla de uso de Codex. No se pudo comprobar.
- La búsqueda web habla de «Astra Pro» y discrepa en nombres. No se tomó como dato.

MEMORIA (para el pedido que decide qué guardar la sesión principal)
- Hecho nuevo útil para guardar: catálogo de modelos de Codex en la PC, caché en `C:\Users\kevin\.codex\models_cache.json` (13 modelos, cliente 0.179.0), y el retiro de `gpt-5.6-sol`/`gpt-5.6-terra` el 23/12/2026. Origen: lectura de la PC de hoy. Del índice de memoria visible no se leyó ninguna nota, y no se usó la memoria de chat.

ARCHIVOS RELEVANTES
- `/home/user/LEGAL-CRM/cerebro/OBJETIVO.md` (sección «Cómo trabajar»)
- `/home/user/LEGAL-CRM/ORDENES.md` (órdenes 26, 27, 28)
- `/home/user/LEGAL-CRM/cerebro/conversaciones/2026-12-12.md`, `2026-12-19.md`, `2026-12-20.md`
- `/home/user/LEGAL-CRM/cerebro/checkpoint-2026-12-19-1150.md`
- En la PC: `C:\Users\kevin\.codex\models_cache.json` y `C:\Users\kevin\.codex\config.toml`