# Laboratorio aislado

El panel entero en la máquina, con base local y datos inventados. No conoce Supabase, Meta, Gemini, Anthropic, Metricool ni Vercel: no puede mandar mensajes, publicar ni gastar.

En este orden (`bash tests/laboratorio/levantar.sh …`, o todo junto con `todo`):

| Paso | Qué hace |
|---|---|
| `base` | Recrea la base de laboratorio con las migraciones del repo y siembra contactos inventados |
| `api` | PostgREST y un «Supabase» de mentira (queda corriendo) |
| `compilar` | Compila el panel; solo baja las tipografías. Necesita `api` andando |
| `panel` | Panel en http://localhost:3100 (queda corriendo). Entrá con «localhost»: con 127.0.0.1 el control de rubro nunca compara la página |
| `salidas` | Comprueba que hubo cero intentos de salida |
| `tareas` | Comprueba que la base no tiene nada programado |

- Recorrido: `node tests/laboratorio/recorrer.cjs <carpeta> [filtro]`. Comparar dos: `node tests/laboratorio/comparar.cjs <antes>/informe.json <después>/informe.json`.
- Los 25 casos de Chats: `LAB_PIN=… node tests/laboratorio/recorridos/chats-grupos.cjs <carpeta> [tanda o número]` (`LAB_TEMA=claro`, `LAB_VISTA=cel`). Necesita la base sembrada en el día con `sembrar.sql` y `sembrar-chats.sql`; deja `informe.json` y las capturas de lo que falle.
- Ensayo de vuelta atrás: `bash tests/laboratorio/ensayo-retorno.sh preparar` y después sin argumento.
- Reloj corrido: `LAB_RELOJ=8h` (o `1d`, `-30m`) delante de `panel`.
- Cómo se levanta, qué garantiza y qué no: `docs/ejecucion-plan-2512/etapa0/LABORATORIO.md`.
