# Traspaso al agente Claude del panel · 12/12

El dueño pidió seguir desde la API del panel para no gastar el uso de Claude Code en la nube. Este archivo es la lista de tareas, en orden. Antes de empezar: leé `ORDENES.md`, `cerebro/DUENO.md` y `cerebro/AHORA.md`.

**Reglas para el agente del panel**
- Modelo Sonnet. Una tarea por sesión, en su propia rama `claude-panel/…`.
- Antes de publicar: los 5 controles (`CLAUDE.md`, sección Comandos) y respaldo de main.
- Lo que toque la base, Vercel o GitHub pide el botón del dueño.
- Al terminar cada tarea, anotá en la bitácora del Cerebro qué hiciste.
- Nada de datos de prospectos ni claves en archivos o chats.

## Ya publicado (no repetir)
- Arnés del Cerebro: todas las piezas anotan en la bitácora; los bots mandan el acuse ante la falla final; la sesión tiene gracia ante la base lenta; micrófono habilitado; corte del modelo a 30 s. Commit «Arnés del Cerebro…» del 12/12.

## Tareas en orden

| # | Tarea | Dónde | Detalle |
|---|---|---|---|
| 1 | **Bots con Claude de respaldo** (autorizado 12/12, orden 19) | `src/lib/ai-agent/agent.ts` (`llamarModelo`, ~línea 420), `src/lib/ia/motor.ts` | Ante 402, 429, 5xx o tiempo agotado de Gemini, repetir el turno con Claude Sonnet: mismas instrucciones, `functionDeclarations` pasadas al formato de herramientas de Anthropic y `chequearTopeClaude` antes de llamar. Anotar el gasto con origen «bots». Pruebas unitarias del pasaje de herramientas |
| 2 | **Sumar la rama del agente y seguridad** | rama `claude-panel/agente-seguridad-1212` | Tiene el botón Permitir/No permitir para conectores, los conectores en el repo, herramientas sin repetir y `taparClaves` (último commit a mitad, sin revisar). Revisar, correr los controles, sumar y volver a «Preparar agente» |
| 3 | Tapar claves en todo lo que se guarda | `src/app/api/claude/chat/route.ts`, `src/lib/claude/servidor.ts`, `claude-code`, asistente, bandeja, bitácora | Aplicar `taparClaves` (sumar patrones de Meta `EAA…`, Resend `re_…`, `sb_secret_`, AWS y PEM) |
| 4 | Respuesta vacía de Gemini | `src/lib/ai-agent/agent.ts` (`modeloGemini`), `respuesta-vacia.ts` | Guardar `finishReason` y `blockReason`; reintentar en el mismo turno con un empujón; si el contacto está detenido, tratarlo como silencio |
| 5 | Cancelar de verdad la llamada a Gemini al cortar | `src/lib/ai-agent/reintento.ts` | `abortSignal` de @google/genai |
| 6 | Tope sin lectura no es «tope del mes» | `src/lib/presupuesto/reglas.ts`, `servidor.ts`, `agent.ts` | Estado propio «sin_medir»: el bot sigue respondiendo |
| 7 | Cerebro y Oficina lentos (6–10 s) | `src/app/cerebro/page.tsx`, `src/app/oficina/page.tsx` | Lecturas de `.md` y del índice en caché; bloques de la base con Suspense |
| 8 | Chats: «Más filtros» tapado en escritorio | `src/app/chats-campanas.css:533-545` | `flex-wrap: wrap` desde md |
| 9 | Botones flotantes tapan cifras en el celular | ayuda flotante y orbe de Jarvis | Juntar en uno o subirlos sobre la barra |
| 10 | «Lo que pasó» en Hoy | `src/app/hoy` | Últimas 5 líneas de la bitácora con enlace al Cerebro |
| 11 | Guía de movimiento | rama `claude-panel/diseno-movimiento-1212` (`DESIGN.md`) | Borrador; aplicar primero en una pantalla de muestra y esperar el «este sí» del dueño |

Detalle completo de los 127 hallazgos confirmados (evidencia, impacto, arreglo y archivos): `reviews/hallazgos-2026-12-12.md`. Las tareas de arriba son las principales; el resto de los hallazgos de código también se arreglan, salvo los que dependen del dueño (líneas, tokens de Meta, revisar retenidos) o necesitan la base (se anotan como pendientes para Claude Code).
