# Etapa 7 · Entrega del 11/12

Qué incluye lo publicado en main el 11/12 (respaldo previo de main en cada subida).

| Versión main | Qué incluye |
| --- | --- |
| 6a1f34b3 | Diseño (arreglos), Oficina sin caídas, arreglos de VITA |
| db08c6e3 | Cerebro nuevo: tarjetas con cifras reales, 3D apagado por defecto |
| 0eededd0 | Claude en el panel (orden 19): pantalla /claude con modelo y esfuerzo, interruptor «Usar Claude» en Jarvis, Oficina y Cerebro, tope de USD 100 por mes con aviso al 80 % |
| ff773100 | Pantallas: Salud en el menú con contador, aviso único, Chats en «Esperan tu respuesta», Contactos en «Esperan a una persona»; velocidad de Hoy (conteos en paralelo y cachés) |

Base: migraciones 0700 (chats, mensajes y gasto de Claude, sin borrado) y 0701 (tres índices de velocidad de Hoy). Ver `MIGRACIONES.md`.

No incluye (en curso): Claude Code dentro del panel (orden 20), botón «Claude Code» y bloque de uso.

Documentación al día: `cerebro/07-estado-verificado.md` (sección 11/12) y `cerebro/08-pendientes-y-plan.md`.


---

## Claude Code dentro del panel (rama p6/code)

### Etapa 7 · Claude Code en el panel (11/12, ORDENES 20)

Pedido del dueño: «desde el mismo panel que pueda usarte como aca… y pueda editar absolutamente todo» · «esas dos, replica este mismo claude en el panel. literalmente».

Esta entrega cubre la parte B: el agente programador dentro del panel. El botón que abre claude.ai/code (parte A) y el bloque «Uso» (parte C) los hace otra copia; en `/claude-code` queda el lugar donde se monta `<UsoClaude />`.

## Qué incluye

| Dónde | Qué se ve |
|---|---|
| `/perfiles`, fila de accesos | Pastilla nueva «Claude Code» al lado de «Claude» |
| `/claude`, barra de arriba | Enlace «Claude Code en el panel» |
| `/claude-code` | Izquierda: sesiones (activas y descartadas). Centro: charla con el agente en streaming, con lo que va haciendo (leer, buscar, editar) y selector de modelo y esfuerzo. Derecha: «Cambios» con cada archivo tocado, su diff, las verificaciones del último commit y los botones «Publicar en main» y «Descartar» |
| Celular | Una columna: botón «Sesiones» abre la lista; selector «Charla / Cambios» |

## Cómo trabaja

- Cada sesión crea una rama nueva `claude-panel/AAAAMMDD-xxxxxx` desde main. Nunca escribe en main.
- Bucle propio sobre la API de mensajes de Claude con herramientas que usan la API de GitHub: listar, buscar archivos, leer, buscar texto, escribir, reemplazar texto, ver cambios y estado de verificaciones. Cada cambio es un commit en la rama.
- No hay herramienta para borrar archivos, ni para la base, ni para Vercel, ni para secretos: si se lo piden, responde que eso lo hacen los dueños.
- Rutas solo dentro del repo; archivos de claves bloqueados; los flujos de GitHub Actions y los controles de `.claude` no se escriben; no escribe textos que parecen claves.
- Modelos y precios salen de la API de modelos (sin identificadores en el código). El gasto se anota en `claude_gasto` con origen `code` y cuenta contra el tope de USD 100 por mes; el tope se revisa antes de cada paso.
- «Publicar»: dos pasos (resumen → escribir PUBLICAR). Crea la etiqueta `respaldo/main-AAAAMMDD-HHMM` en el main que vio el dueño y recién después fusiona la rama por la API. Si main se movió, pide volver a mirar; si hay conflicto, no toca nada.
- «Descartar»: archiva la sesión con motivo. La rama queda en GitHub.

## Variables que cargan los dueños en Vercel (nombres, sin valores)

- `ANTHROPIC_API_KEY` (ya existe).
- `GITHUB_TOKEN_PANEL` (nueva): token de grano fino de GitHub solo para el repo EzequielGonz/LEGAL-CRM. Sin él la pantalla avisa y no rompe.

### Cómo crear el token de GitHub

1. GitHub → foto de perfil → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.
2. Nombre: «panel claude code». Vencimiento: el que prefieran (90 días, por ejemplo).
3. Resource owner: EzequielGonz. Repository access: «Only select repositories» → LEGAL-CRM.
4. Permisos del repo: Contents: Read and write · Commit statuses: Read-only · Checks: Read-only · Metadata: Read-only (viene sola).
5. Generar, copiarlo y pegarlo en Vercel → Project → Settings → Environment Variables como `GITHUB_TOKEN_PANEL` (Production y Preview). Redeploy.
6. Si main tiene protección de rama que exige PR, la fusión por API va a fallar con un aviso claro; en ese caso se ajusta la regla o se fusiona desde GitHub.

## Archivos

- Migración: `supabase/migrations/0702_claude_code.sql` (ver `MIGRACIONES.md`).
- Reglas puras: `src/lib/claude-code/{rutas,ramas,diff,herramientas,publicar,sistema}.ts`.
- Servidor: `src/lib/claude-code/{ejecutor,servidor}.ts`, `src/lib/github/repo.ts`.
- Rutas: `src/app/api/claude-code/{estado,mensaje,sesiones,sesiones/[id],sesiones/[id]/cambios,sesiones/[id]/publicar}`.
- Pantalla: `src/app/claude-code/`, `src/components/claude-code/`.


---

## Modo «Agente» en la pantalla Claude (rama p6/agente)

Pedido del dueño (11/12, ORDENES 19 y 20): «que sea literalmente como este chat de todo que tenga acceso a todo, y pueda hacer cambios, no solo lectura, que ejecute que haga todo todo, que sea igual q aca» · «hace todo vos !!! sumale gemini, sumale todo».

### Qué se ve

| Dónde | Antes | Ahora |
|---|---|---|
| `/claude`, arriba | Un solo chat | Dos pestañas: **Agente** (se abre por defecto) y **Chat simple** (el de siempre). Recuerda la última elegida |
| `/claude`, Agente sin preparar | — | Tarjeta «Falta preparar el agente» con el modelo (Opus más nuevo por defecto) y el botón **Preparar agente**; si falta una clave o la migración, lo dice y ofrece «Usar el Chat simple» |
| `/claude`, Agente listo | — | Izquierda: sesiones con su costo. Centro: barra con versión y modelo, «Actualizar agente», «Claude primero / Gemini primero», costo «USD x de y · mes N %», «Archivos cambiados» y «Archivar»; charla con los pasos plegados en «Lo que hizo» (comandos, ediciones con su diff, lecturas, herramientas); tarjetas «Permitir / No»; propuestas del panel con su tarjeta de siempre; «Frenar». Derecha (pantalla ancha): archivos cambiados y «Publicar en main» de Claude Code |
| `/claude`, Chat simple | Subtítulo «solo lectura… para eso está Jarvis» | Una línea con lo que hace y que para cambios está el modo Agente; saludo con la letra del panel (no serif); modelo por defecto equilibrado (Sonnet más nuevo) |

### Cómo trabaja

- **Motor:** Claude Managed Agents (beta). Anthropic corre el bucle y presta un contenedor por sesión con bash, archivos, skills y web.
- **Repo:** cada sesión crea su rama `claude-panel/…` (la misma de Claude Code) y la monta en el contenedor con el token de GitHub inyectado por el proxy de Anthropic (no queda en el contenedor, ni en el código, ni en la base). El agente corre `npm ci`, los 5 controles y el build, hace commit y push a su rama y abre el PR con la herramienta `abrir_pr`.
- **Publicar en main:** solo con el botón de Claude Code (escribir PUBLICAR, respaldo `respaldo/main-…`). El agente no puede: `git push` a main, forzado o borrando, `gh pr merge` y `vercel --prod` se bloquean.
- **Panel:** todas las herramientas de Jarvis «todos» (lectura y propuestas), con `perfil` obligatorio por herramienta, sin mezclar rubros. Lo que cambia algo sale como propuesta con la tarjeta y los niveles de siempre (un clic, confirmación reforzada o código). Campañas: «La lanzan los dueños».
- **SQL de solo lectura:** `consultar_base_sql` con una función de la base en transacción de solo lectura, tope de filas y columnas personales tapadas. Escribir, solo con las herramientas del panel o migraciones en el repo.
- **Gemini:** `consultar_gemini` (tope de USD 30) y la opción «Gemini primero».
- **Skills:** las 10 del proyecto (se suben al preparar) y docx, xlsx, pptx y pdf de Anthropic.
- **Confirmación con botón:** bash pasa por el clasificador `clasificarComando`. Lo común corre solo. La base, los mensajes a personas, las campañas, borrar y gastar esperan «Permitir / No». Mostrar claves o publicar en main por fuera del botón se bloquea.
- **Gasto:** cada sesión tiene presupuesto en dólares (USD 5 por defecto, nunca más de lo que queda del mes). El costo informado por Anthropic se suma a `claude_gasto` (aviso al 80 % y corte al 100 % de los USD 100).
- **Claves y datos:** toda salida pasa por el tapado de claves y por el de datos personales de prospectos.

### Configuración

Nada en Vercel por ahora: usa `ANTHROPIC_API_KEY`, `GITHUB_TOKEN_PANEL`, `GEMINI_API_KEY` y Supabase, que ya están. Opcionales: `CLAUDE_AGENTE_USD_SESION` (presupuesto por sesión), `CLAUDE_AGENTE_HOSTS_EXTRA` (más sitios para la red del contenedor) y `CLAUDE_AGENT_ID` / `CLAUDE_ENVIRONMENT_ID` / `CLAUDE_VAULT_ID` (si se prefiere fijar los IDs en vez de guardarlos en la base).

Pasos: aplicar 0704 (`MIGRACIONES.md`) y tocar **Preparar agente** una vez.
