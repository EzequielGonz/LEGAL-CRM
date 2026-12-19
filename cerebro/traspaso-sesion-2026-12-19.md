---
description: Traspaso completo de la sesión larga del 12/12 (cerrada el 19/12). Qué quedó publicado, qué está a medias, dónde está cada cosa y qué sigue, en orden. Leer después de ORDENES.md, DUENO.md y AHORA.md.
actualizado: 2026-12-19
---

# Traspaso · sesión del 12/12 (cierre 19/12)

## 1. Dónde está todo

| Qué | Dónde |
|---|---|
| Producción | main `2c46ccf1` (Vercel `dpl_3tsPforXQn12Dcqpj9MMTkm1UtdM`, READY). Incluye mi última publicación `5cb85b6c` y 4 commits posteriores (13/12 en adelante: orden 22 del Cerebro como núcleo con guardia en código, pausa de campañas solo con calidad roja de Meta, recepción firmada de Kocos Marketing y un cambio del Claude Code del panel). |
| Rama de trabajo | `claude/adoring-pascal-y12qrm`, al día con main |
| Últimos respaldos de main | `respaldo/main-20261212-1238` (antes de `5cb85b6c`), `-1021`, `-1015`, `-0940`, `-0646` y `-0638` |
| Supabase | `enhgkeqiqcuwafsedaza`. Migraciones 0711 a 0715 aplicadas y comprobadas |
| Vercel | proyecto `prj_liUp46HbkMc0lPlhX1hX5CVLwsYt`, equipo `team_DGPKq7VRI79P0koUBcsxu1IH` |
| Mensajes textuales del dueño | `cerebro/conversaciones/2026-12-12.md` y `2026-12-19.md` |
| Auditoría de Codex | `reviews/codex-auditoria-1212.md` (3 críticos ya arreglados; el resto, abajo en el punto 4) |
| Revisión de Codex | `reviews/codex-revision-2026-12-12.md` (los 12 hallazgos, arreglados en el PR #114) |
| Auditoría naksha del panel | `reviews/naksha-ux-audit-2026-12-12.md` |
| Auditoría SEO de las landings | `reviews/seo-landings-2026-12-12.md` (27 tickets) |
| Brief de la auditoría completa (10 lentes) | `/tmp/claude-0/s/878404469417/scratchpad/audit/BRIEF.md`. El scratchpad se puede perder; el contenido está resumido en el punto 4 |

## 2. Qué se publicó en esta sesión (todo en main)

| Frente | Estado |
|---|---|
| Orquestador del Cerebro, directorio de 3 jefes, mano de campañas (migración 0711) | Publicado |
| Manos de bot y de redes | Publicado. El bot vuelve atrás solo si los captados caen; redes publica como mucho 2 por día por red y marca, y los reels pasan por el comité |
| Chat Claude del panel con Gemini en equipo: modos «Claude + Gemini», «Pensar juntos» y «Solo Claude»; descargas Word y Excel; anotaciones con botón; 40 evaluaciones listas sin correr | Publicado. No se probó con la API real. Correr la muestra de 12 casos cuesta USD 1,53 |
| **Tope de Claude: USD 120 por mes** (antes 100), con aviso al 80 % | Publicado en el código, en ORDENES 19 y en DUENO. La base no tiene una fila `presupuesto_claude`: vale el valor por defecto |
| Diseño de todo el panel: 13 tarjetas que llevan a su pantalla, hojas de estilo de 17 a 12, una sola tipografía, Bot IA 30 kB más liviano | Publicado |
| Fondo con cielo (estrellas en oscuro, cielo de día en claro), jerarquía de botones y detalles de tipografía (PR #117 de Codex) | Publicado. **No lo vio nadie en pantalla** |
| Empresa autónoma: 201 cargos (166 Edificio, 35 Oficina), comité de 3 auditores, arnés obligatorio, Deshacer, ranking, departamentos de Redes y de Bots (migración 0712) | Publicado y en la base. Interruptores de los 4 rubros **apagados** (`empresa_arnes_rubro.encendida = false`) |
| La empresa en el edificio: 103 agentes en el Edificio y 29 en la Oficina | Publicado (`5cb85b6c`). Entran hasta llenar los escritorios; el resto queda en la lista. Para que entren todos hay que agrandar las plantas |
| Universo 3D del Cerebro + órganos que enlazan y muestran su estado real, «Quién sabe qué» (PR #116) | Publicado. No se vio con datos reales |
| Laboratorio de bots: batería por perfil, la versión nueva contra la actual, se aplica solo si gana, Penal dentro de Jurídico | Publicado. No se corrió ninguna batería real |
| Oficina y ciudad 3D (PR #115): sede, autos, despachos, estilos por piso, plaza con 3 guías | Publicado. **No se vio en pantalla** |
| Lo que el Claude del panel dejó cortado por tope: claves tapadas (Resend y 3 lugares), botón Permitir / No permitir, bots con Claude de respaldo ante 402, 429, 5xx o tiempo agotado de Gemini, Equipo Gemini dentro de /claude | Publicado |
| Pruebas de Codex (A07, A10, A22, A33, A34) y sus 12 arreglos (migraciones 0713 a 0715) | Publicado y en la base |
| 3 críticos de la auditoría de Codex | Arreglados: Gemini ya no recibe textos de las personas (`FUERA_DE_GEMINI`), el cupo de redes falla cerrado, las citas se filtran por rubro en Hoy y en la herramienta de captados |

Controles en el último cierre: typecheck, typecheck de pruebas, lint, 2.082 pruebas sin fallas y build OK.

## 3. Lo que quedó sin integrar a propósito

- `claude-panel/movimiento-aplicado-1212` (y `diseno-movimiento-1212`): pasada de movimiento del agente del panel, de 6 h antes. Choca en 13 archivos con la base de estilos nueva y con el PR #117. Lo nuevo la reemplazó. Sirve como referencia: tokens `--mv-*` y `DESIGN.md` con la gramática de movimiento y el plan del edificio con 1.001 agentes.
- `wip/oficina-escena-1212`: rama de trabajo de la escena. Ya está integrada en main vía el PR #115. Se puede archivar.
- Ramas `claude-panel/2026121*`: todo integrado salvo las dos de arriba.

## 4. Pendientes, en orden

1. **Ver en pantalla lo publicado** (orden nueva 13 de DUENO: a main solo va lo terminado, auditado y visto). Recorrer Hoy, Chats, Campañas, Claude, Cerebro, Oficina, Bot IA › Laboratorio y Ajustes, en oscuro y en claro, en PC y en celular. Corregir lo que se vea mal.
2. **Pasada visual con «nuestro motor»** (pedido del dueño): darle nuestro toque a todo lo visual que hizo Codex (fondo y botones, Oficina, Cerebro). Usar la guía `cerebro/diseno-panel.md`, vectorlab-ux-skills, naksha y la gramática de movimiento de `claude-panel/movimiento-aplicado-1212` como referencia. Sin pasteles, sin fondo mesh y sin capas encimadas.
3. **Auditoría completa de 10 lentes** (audit-suite:full-audit) sobre lo publicado desde `respaldo/main-20261212-1015`. Se lanzó y se cortó por el límite semanal. Escribir `reviews/audit-plan-full.md`.
4. **Resto de la auditoría de Codex**, sin arreglar todavía:
   - doble confirmación de la misma acción en `/api/claude/accion` (dos pestañas a la vez);
   - el comité no escribe `pieza_id` ni `chequeo_reel` para redes, así que los reels nunca salen;
   - `problemaDePieza` acepta un reel sin video;
   - el corte de 20 piezas antes de filtrar por red;
   - una respuesta de Metricool sin id vuelve la pieza a «lista» (riesgo de duplicar);
   - el error del dictamen no se verifica en `auditoria-servidor.ts`;
   - el límite global de 300 en `/api/agentes/evaluacion`;
   - la carrera de respuestas en `bateria-perfil.tsx`;
   - «Para tu OK» todavía en `edificio-oficina.tsx` y `edificio-pisos-3d.tsx`, si se usan.
5. **Empresa autónoma a medias:**
   - 4 de las 7 manos son solo enganche (plantillas, redes completa, bot y código);
   - nadie escribe el resultado contra el grupo de control, así que el ranking y la plata dicen «sin medir»;
   - el reparto de turnos por rendimiento no está conectado al latido;
   - los votos usan el modelo configurado, no Opus;
   - la Bandeja de Claude todavía lista los informes de la empresa (aprobar devuelve 409).
6. **Oficina:**
   - agrandar las plantas para que entren los 166 y los 35 (hoy 103 y 29);
   - revisar el borde negro, el mouse, los botones encimados, el aviso cortado y las sillas rosadas, que el dueño marcó y Codex dice haber hecho;
   - interiores de estilos distintos por área;
   - personajes variados;
   - Ferraris 458 roja y amarilla sin logos;
   - cartel GRUPO KOCOS y la costanera estilo Puerto Madero.
7. **Cerebro como centro de todo** (orden 22 y pedido del 12/12): «tiene que tener el control de todo, el arnés también ahí, en el mapa, la memoria, en Claude, Jarvis, el panel… todos tienen que enlazarse y conocerse». El PR #116 hizo el primer paso.
8. **Landings:** las ramas de trabajo están subidas en los 4 repos. Faltan los datos legales del dueño (razón social o titular, CUIT, domicilio, registro de la base, con quién comparten datos Coberturas y Autos, y la matrícula del abogado revisor de VITA) y el ID de GA4 de cada marca (`VITE_GA4_ID` en Vercel). Hay 27 tickets SEO.
9. **Evaluaciones del chat Claude:** correr la muestra de 12 casos (USD 1,53) cuando haya clave y OK.

## 5. Reglas nuevas de esta sesión (ya escritas en DUENO y ORDENES)

- Corrección 12: publicar sin pedir permiso. Corrección 13 (19/12): **solo lo terminado, auditado y visto**; lo que está a medias va a la rama.
- Tope de Claude: USD 120 por mes.
- Diseño: usar vectorlab-ux-skills, intuitive-software-design, naksha y ui-ux-pro-max. Movimiento de 100/150/200/300 ms, solo transform y opacity, con «reducir movimiento».
- Empresa (orden 21): independiente, con auditores, que gane plata medida en captados y ventas, siempre detrás del arnés.
- Codex/ChatGPT: el dueño tiene uso. Pasarle tareas cortas en prompts listos, con PR borrador hacia `claude/adoring-pascal-y12qrm`. El conector de GitHub de Codex ya está instalado.
- Límite semanal de Claude: se cortó el 12/12 (se renovaba el 17/12 a las 22 UTC). Cuidar el consumo: tareas chicas, pocos agentes y nada de lecturas grandes.

## 6. Cuidados

- La Preview comparte base y líneas con producción.
- Nada de claves ni datos de prospectos en archivos o chats.
- Rubros separados.
- No tocar la bio ni el botón de las redes.
- Nada se borra: se archiva.
- Antes de publicar: los 5 controles, la auditoría y verlo en local. Respaldo `respaldo/main-AAAAMMDD-HHMM` antes de subir a main.
- Si `tests/unitarias/hallazgos.test.ts` falla por `@electric-sql/pglite`, correr `npm install` (es dependencia de desarrollo nueva).
