# Oficina · Empresa de agentes · Entrega del 11/12 (rama p6/empresa)

Pedido del dueño: «la oficina quisiera hacerla un edificio, con un piso de landing y seo, otro del panel, otro de redes, otro del cerebro, otro de diseño y preferencias, algo super completo con muchos agentes, pero que esten constantemente trabajando en el panel autoasignandose tareas y mejorando constantemente, una empresa real, con un director».

Esta rama es el **motor** de esa empresa. El edificio en 3D lo hace otra rama y lee `estadoEmpresa()`.

## Qué incluye

| Parte | Dónde | Qué hace |
| --- | --- | --- |
| Organigrama | `src/lib/oficina/empresa/organigrama.ts` | 6 pisos (Dirección, Landing y SEO, Panel, Redes, Cerebro, Diseño y preferencias), 28 roles con nombre de oficio y un jefe por piso. Cada rol usa un puesto que ya existía en `SECTORES`. |
| Presupuesto | `src/lib/oficina/empresa/presupuesto.ts` | Topes por mes (Gemini USD 5 de 30, Claude USD 30 de 100), cupo diario = mes / 30, aviso al 80 %, corte al 100 %, pausa si los bots usaron el 70 % de Gemini, tope por tarea estimado antes de arrancar, horario de 8 a 22. |
| Fuentes | `src/lib/oficina/empresa/fuentes.ts` | Lee candidatos reales: hallazgos de `reviews/`, Salud, tareas viejas de la Oficina, pendientes de Claude en `cerebro/08`, puntajes de landings, caída de formularios y errores de los agentes. |
| Director | `src/lib/oficina/empresa/director.ts` | Ordena por VITA → Marketing → Coberturas y Autos (lo de todo el panel, después, salvo lo grave), asigna a lo sumo N por turno, elige un productor y **un revisor distinto**, y escribe por qué. |
| Salidas | `src/lib/oficina/empresa/salidas.ts` | Todo va a «Para tu OK» (`bandeja_claude`, estado «lista», sin decisión). Lista cerrada de lo que puede hacer sin botón; cualquier otra cosa lo necesita. Cada entrega dice resumen, qué cambia, dónde se ve, costo y quién la revisó. |
| Turno | `src/lib/oficina/empresa/servidor.ts` | `correrTurno()` y `estadoEmpresa()`. Texto y análisis con Gemini (`llamarGemini`); código con el flujo de Claude Code del panel (rama `claude-panel/…`, nunca fusiona solo); revisión con la API de Claude, registrada en `claude_gasto` con origen `oficina`. |
| Agente de código | `src/lib/claude-code/agente.ts` | El ciclo del agente de Claude Code, sacado de la ruta para usarlo desde la empresa, con corte por USD en cada paso. La ruta de Claude Code lo usa igual que antes. |
| Rutas | `src/app/api/oficina/empresa/` | `GET/PATCH /api/oficina/empresa` (estado, interruptor y topes, con sesión) y `POST /api/oficina/empresa/latido` (con `CRON_SECRET` o sesión). |
| Pantalla | `src/components/oficina/empresa-tablero.tsx` y `src/app/oficina/empresa.css` | Tablero «Empresa» dentro de /oficina: Director, pisos y qué hace cada uno, cola, gasto del día y del mes contra el tope, entregas y «Bitácora del Director». Interruptor (arranca apagada) y «Correr un turno ahora». |
| Base | `supabase/migrations/0705_oficina_empresa.sql` | Ver `MIGRACIONES.md`. **No aplicada.** |
| Pruebas | `tests/unitarias/oficina-empresa.test.ts` | 20 pruebas: topes, pausa por los bots, cupo diario, prioridad por rubro, revisor distinto y «nada sale sin botón». |

## Para la escena 3D

`estadoEmpresa()` (en `servidor.ts`) devuelve un `EstadoEmpresa` (tipo en `tipos.ts`, versión 1): pisos con sus agentes y el estado visual de cada uno, la tarea en la que está cada uno, la cola, el gasto del día y del mes, las entregas en «Para tu OK» y la bitácora. Nunca tira error: sin migración devuelve el organigrama con un aviso.

## Archivos existentes que se tocaron

`src/app/api/claude-code/mensaje/route.ts` (usa el agente extraído), `src/lib/oficina/servidor.ts` (exporta `gemini()`), `src/middleware.ts` (el latido entra con su secreto), `next.config.mjs` (incluye `cerebro/` y `reviews/` en las rutas de la Oficina), `src/app/oficina/page.tsx` (suma la sección Empresa) y `src/lib/asistente/catalogo.ts` (las dos rutas nuevas quedan fuera del asistente, con su motivo).
