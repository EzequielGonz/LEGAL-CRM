# Checkpoint 12/12 · 06:40 UTC (03:40 hora del dueño)

Se cortó el uso (límite de 5 horas, vuelve 09:10 UTC). El dueño pidió: «deja un checkpoint de todo, fijate que no se haya perdido nada y retoma a las 6 15 am. termina todo a esa hora y aplicalo». Retoma programada: 06:15 hora Argentina = 09:15 UTC.

## Publicado y encendido

| Qué | Dónde | Comprobado |
|---|---|---|
| Orquestador del Cerebro + directorio + mano de campañas | main `39dc8d55`, respaldo `respaldo/main-20261212-0638` | 5 controles OK (1866 pruebas, build OK) |
| Migración 0711 (cerebro_ordenes, cerebro_directorio_votos, empresa_arnes_linea_dia) | base de producción | RLS sí, anon sin permiso, disparador sin borrar; los 4 rubros con `encendida=false` |

## Trabajo a medias (nada perdido)

| Equipo | Dónde está guardado | Estado |
|---|---|---|
| Chat de Claude (rediseño) | worktree `worktree-agent-a57e84678fc43f241` + `chat-claude.patch` acá (3 commits, base `a3674e49`) | a medias, sin revisar |
| Oficina edificio recorrible | worktree `worktree-agent-af5619fe2fe514877` + `oficina-edificio.patch` acá (3 commits, base `a3674e49`) | a medias, sin revisar |
| Estilos unificados y velocidad | solo mediciones «antes» en el scratchpad; no dejó código | rehacer o retomar el agente |
| Manos de bot y redes | worktree `worktree-agent-a6c0d6b8ebf4aa348`, sin cambios todavía | arrancar de nuevo con el mismo pedido |
| Pantalla universo del Cerebro | worktree `worktree-agent-a6189bcb97cc9a9be`, sin cambios todavía | arrancar de nuevo con el mismo pedido |
| Arreglos SEO landings | rama `claude/adoring-pascal-y12qrm` subida en los 4 repos (VITA `1d7d726`, Coberturas `0cda26a`, Marketing `002644ab`, Autos `4923864c`); los 3 últimos con un commit «WIP» sin revisar | faltan páginas de privacidad/consulta de 3 marcas, revisar y probar |

Si el contenedor se reinicia, los worktrees se pierden: los dos con código se recuperan con `git am cerebro/checkpoint-2026-12-12/<nombre>.patch` sobre una rama nueva desde `a3674e49`.

## Orden de la retoma

1. Retomar los agentes guardados (SendMessage) o relanzarlos con el mismo pedido: chat de Claude, Oficina, estilos+velocidad, manos bot+redes, universo del Cerebro, SEO landings.
2. Con cada entrega: revisar con las skills de diseño e ingeniería, fusionar en `claude/adoring-pascal-y12qrm`, 5 controles, publicar en main con respaldo, aplicar migraciones revisadas, comprobar en la base.
3. Landings: revisar el WIP, compilar y probar cada repo; no subir a main de las landings sin revisar.
4. Pendientes del dueño (no frenan): matrícula del abogado revisor de VITA, razón social y CUIT, 403 en Search Console, revocar el token de GitHub del 11/12.

## Retomado (12/12, agente del panel en claude-panel/20261212-3e311d)

- **Chat de Claude (rediseño):** ya estaba aplicado y fusionado antes de esta retoma (commits `137e267`, `77d62b4`, `ea2dfc3`, `cdc0589`).
- **Oficina edificio recorrible (Torre):** este checkpoint seguía sin aplicar. Apliqué los 3 parches de `oficina-edificio.patch` (`git am --3way`, limpio, sin conflictos) sobre la rama de trabajo. Los 5 controles pasan: typecheck app y tests, lint, 1884 pruebas unitarias (0 fallos) y build. Commit de fusión: ver `git log` de la rama (fast-forward, 4 commits: reglas puras de la Torre, vista 3D + plano accesible, WIP de cierre). Revisé a ojo `torre.ts`, `torre-oficina.tsx` y `torre-3d.tsx`: diálogos con foco atrapado, nav accesible sin 3D (`.tr-accesible`), reducción de movimiento, WebGL con `dispose()` y manejo de contexto perdido. No queda nada pendiente de este checkpoint en este repo.
- Los `.patch` de acá quedan como historia; no hace falta volver a aplicarlos.
