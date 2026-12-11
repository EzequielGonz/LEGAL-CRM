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
