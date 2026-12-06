# Bots por rubro y entrenamiento · entrega del 05/12 (plan del 27/11, A5)

Rama `p5/bots`. Está **implementado y probado con pruebas unitarias**. Todavía **no se publicó ni se habilitó**: no se subió, no se desplegó y la migración 0675 **no se aplicó** en la base real.

## Qué cambia, pantalla por pantalla

### 1. Bot IA de cada perfil (menú del perfil → «Bot IA»)

Jurídico sigue en `/agentes`; los otros tres, en `/panel/<perfil>/agentes`.

| | Antes | Ahora |
|---|---|---|
| Forma de la pantalla | Siete bloques apilados. Lo que servía (probar, crear, asignar, Biblioteca) quedaba oculto en «Avanzado» y volvía a «Simple» en cada visita. | **Pestañas**, todas visibles: Cómo anda · Probar · Laboratorio · Biblioteca · Comparar · Entrenamiento · Configuración. Cada pestaña dice en una línea qué es y qué se hace. Se carga recién cuando la abrís y queda en la dirección (`?pestana=…`) para volver o compartir. Ya no hay nada en «Avanzado». |
| Teclado y lector de pantalla | — | Flechas, Inicio y Fin cambian de pestaña. Foco visible. `tablist`, `tab` y `tabpanel` con sus rótulos. Respeta «reducir movimiento». |
| Qué rubro se ve | Casos de control de los 4 rubros, corridas, evaluaciones, pedidos y asignaciones de todos los rubros, y la base común editable desde cualquier perfil. | **Solo lo del perfil.** La base común («principal») se ve como solo lectura; se toca desde Configuración general, con PIN. |
| Enlaces viejos con ancla (`#probar-bot`, `#agentes-config`, `#agentes`) | Bajaban a un bloque de la página. | Abren la pestaña que corresponde. |

### 2. Pestaña «Biblioteca» (antes página suelta `/biblioteca-agentes`)

| | Antes | Ahora |
|---|---|---|
| Dónde está | Página aparte, con los 4 rubros mezclados y el aviso «Solo configuración: ninguno responde mensajes». | Pestaña de Bot IA, con los bots **del rubro** y la base común en solo lectura. |
| Qué hace | Editar nombre y objetivo. No cambiaba nada del bot real (0 asignaciones). | **«Usar esta versión»**: con PIN, asigna esa versión al bot del rubro (fila en `agent_assignments`). Se ve cuál responde hoy. **«Volver a la base»** la apaga, con PIN. Se ven también las comparaciones guardadas del rubro. |
| `/biblioteca-agentes?perfil=X` | La página vieja. | **Redirige** a la pestaña del perfil (sin perfil: el último perfil usado, nunca Jurídico de oficio). La página vieja quedó archivada en `src/archivo/biblioteca-agentes-page.tsx.txt`. |

### 3. Pestaña «Comparar» (antes `/comparacion-agentes`, cerrada desde el 21/10)

| | Antes | Ahora |
|---|---|---|
| Qué hace | Nada: la ruta redirigía a Bot IA. | Elegís **dos versiones** (la que responde hoy, una versión de la biblioteca del rubro o una propuesta del entrenamiento) y **hasta 4 preguntas**. Las dos corren con **las mismas preguntas** en el simulador (herramientas simuladas: no escribe a nadie ni toca datos reales). |
| Resultado | — | Respuestas lado a lado y una frase clara: «Gana A», «Gana B» o «Empate», con cuántas respuestas quedaron retenidas, vacías o sin pregunta. Botones «Gana A / Gana B / Empate» guardan la decisión en el rubro (`model_comparisons`). |
| Cuidado | — | Rechaza preguntas con teléfonos, correos, enlaces o números largos. Respeta el tope de gasto de Gemini. |
| `/comparacion-agentes?perfil=X` | Redirigía a Bot IA. | Redirige a la pestaña «Comparar» del perfil. |

### 4. Pestaña «Entrenamiento» (nuevo)

| | Antes | Ahora |
|---|---|---|
| Qué hace | — | Cada lunes desde las 9 (Argentina) el panel arma **casos de evaluación con las charlas reales del rubro de la última semana, anonimizadas**, los corre contra la versión actual en el simulador y, si algo falla, deja una **propuesta de mejora** en «Pedidos de mejora» del perfil. |
| Lo que ves | — | Las últimas corridas: semana, cuántos casos y cuántos se descartaron, qué falló y la propuesta. Botones: **«Probar la propuesta»** (abre Comparar con hoy vs. propuesta), **«Aprobar»** (con PIN) y **«Descartar»**. También **«Correr ahora»**. |
| Qué nunca hace | — | **No cambia el bot sin aprobación.** No guarda nombres, teléfonos, correos, documentos, patentes, enlaces ni ids de conversaciones o contactos. Si después de anonimizar queda algo que parezca un dato, la conversación entera se descarta. No le escribe a nadie. |
| Al aprobar | — | Si el perfil responde con una versión de la biblioteca, se crea una versión nueva (con foto en el historial). Si no, se suman las instrucciones al bot de base con historial y «volver atrás». Queda anotado en `ops_change_log` y el pedido pasa a «resuelto». |
| Apagarlo | — | Variable `ENTRENAMIENTO_SEMANAL=apagado` en Vercel, sin tocar la base. |

### 5. Pestaña «Laboratorio» y Laboratorio general (`/laboratorio`)

| | Antes | Ahora |
|---|---|---|
| `/laboratorio` | Una pantalla con el selector de los 4 perfiles y todo junto. | **Una tarjeta por perfil con cifras reales** de los últimos 7 días (charlas, derivación a persona; las dos versiones de conocimiento sumadas y las tasas pesadas por charlas) y un botón para entrar al Laboratorio de ese perfil. `/laboratorio?perfil=X` va directo a la pestaña. El detalle técnico sigue detrás de «Ver más». |
| Laboratorio del perfil | — | Vive en la pestaña «Laboratorio» de Bot IA, fijado al perfil: roles, simulador, ficha y pedidos solo del rubro. Los roles, bases y campañas llegan filtrados desde el servidor (`?vista=biblioteca&perfil=`). |
| «Calidad del rol» | Marcaba «1 de 4» e «incompleto» a roles que ya respondían en bases y campañas. | Lo que ya está en la base del bot cuenta como cubierto (dice «en la base»). Un **rol en uso nunca figura como incompleto**: lo que falta aparece como sugerencia. Una promesa escrita en el rol no la tapa la base. |

### 6. Menú «Más» y Configuración

| | Antes | Ahora |
|---|---|---|
| «Biblioteca de agentes» y «Comparar agentes» en «Más» | Iban a las páginas sueltas. | Van directo a las pestañas del perfil en que estás. |
| Configuración → «Dónde se configuran los agentes» | Mandaba a «Comparación de agentes» (cerrada). | Manda a Bot IA y a su pestaña «Comparar». |

## Cómo funciona por dentro

- **Reglas puras** (con pruebas):
  - `src/lib/agentes/rubro.ts`: perfil válido, áreas del perfil, qué agente se ve y cuál se toca, filtro de corridas, resultados, casos de control y pedidos por rubro, direcciones de Bot IA.
  - `src/lib/agentes/entrenamiento-semanal.ts`: anonimización, armado de casos, semana ISO y cuándo toca correr, resumen y comparación de respuestas, propuesta y cómo se suma sin duplicarse.
  - `src/lib/laboratorio/calidad-rol.ts`: calidad del rol con la base del bot y el uso.
- **Servidor**:
  - `src/app/api/agentes/_comun.ts`: `soloDelPerfil` (toda ruta de `/api/agentes/*` pide el perfil; sin él, 400) y `agenteDelPerfil` (acción por id sobre un bot de otro rubro o la base común → 403).
  - Rutas filtradas o con comprobación: simulador, evaluación, pedidos, asignaciones, modelo, biblioteca, publicar, crear, corpus, resumen. Nuevas: `comparar`, `entrenamiento`, `entrenamiento/latido`.
  - `src/lib/agentes/entrenamiento-servidor.ts`: lee charlas del rubro (solo mensajes entrantes, en memoria), corre el simulador (`probarBotReal`, que nunca escribe datos reales), guarda la propuesta, aprobar y descartar.
- **Programación**: no hay `crons` en `vercel.json`; el latido existente (pg_cron → `/api/campaigns/tick` cada minuto) dispara los lunes, cada 10 minutos desde las 12 UTC, `/api/agentes/entrenamiento/latido` (protegido con `CRON_SECRET`). Corre **un rubro por vez** y una sola vez por rubro y semana (único `rubro_id + semana`).

## Qué se probó y qué no

| Prueba | Resultado |
|---|---|
| `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit` | OK |
| `npm run lint` | OK, sin avisos |
| Pruebas unitarias (`tests/unitarias/*.test.ts`) | **1135 de 1135 OK**. Las nuevas están en `tests/unitarias/bots-rubro-0512.test.ts`: perfil válido, áreas, qué bot se ve y se toca, filtros por rubro, casos de control por perfil, pedidos viejos y nuevos, anonimización (correos, enlaces, teléfonos, documentos, patentes, números, nombres conocidos, presentaciones, sin tapar «soy jubilado»), descarte de charlas con datos, máximo de casos, semana ISO y horario, resumen y comparación, propuesta sin duplicar, calidad del rol, tablero, redirecciones y que toda ruta de `/api/agentes` compruebe el perfil. |
| `npm run build` | **No se corrió** (se corre al integrar, según el pedido). |
| Pantallas en el navegador | **No se recorrieron**: no hay servidor con base en esta copia. |
| Migración 0675 | **No se aplicó** en ninguna base. Se revisó que sea repetible y sin borrados. |
| Entrenamiento con charlas reales y Gemini | **No se corrió**: necesita la base y la clave de Gemini. Sin la migración, la pestaña avisa «Falta aplicar la migración 0675». |

## Migraciones

`supabase/migrations/0675_bots_por_rubro_y_entrenamiento_semanal.sql` (repetible, en una transacción, sin borrados):

1. `agent_requests`: columnas `rubro_id`, `origen` (`operador`, `entrenamiento_semanal`, `comparacion`) y `propuesta`. Completa `rubro_id` de los pedidos viejos por el prefijo del texto (`[Jurídico · …`), sin tocar el texto.
2. `model_comparisons`: columna `rubro_id`.
3. Tabla nueva `bot_entrenamiento_semanal` (una corrida por rubro y semana), con RLS encendida, sin permisos para `anon` ni `authenticated` y con el disparador que impide borrar filas.

**Aplicar** (la aplica el dueño o con su OK): correr el archivo en el editor SQL de Supabase o con `supabase db push`. Se puede correr dos veces sin error.

**Revertir** (sin borrar):
- Apagar el entrenamiento: `ENTRENAMIENTO_SEMANAL=apagado` en Vercel.
- Las columnas nuevas pueden quedar: sin uso no cambian nada.
- Si hiciera falta sacar la tabla de la vista: `alter table public.bot_entrenamiento_semanal rename to bot_entrenamiento_semanal_archivada_0675;`.
- Una propuesta aprobada se deshace con «volver atrás» (bot de base) o asignando la versión anterior en Biblioteca.

## Riesgos

- **Preview y producción comparten base**: «Usar esta versión» en la Biblioteca cambia qué responde en las charlas reales del rubro. Pide PIN.
- **Gasto de Gemini**: cada corrida semanal hace hasta 6 casos × 3 mensajes por rubro, y Comparar hasta 4 preguntas × 2 versiones. Usa el tope compartido de USD 30 por mes; si se pasa, no corre y lo dice.
- **Anonimización por reglas**: tapa lo que reconoce (formatos argentinos de teléfono, DNI, CUIT, patentes, correos, nombres del contacto y presentaciones). Un nombre suelto que no sea el del contacto y no venga después de «me llamo», «soy», etc. podría quedar. Por eso el texto se recorta, se descarta la charla entera si queda algo dudoso y solo se guardan los mensajes de la persona, nunca ids.
- **El latido dispara otra llamada** a `/api/agentes/entrenamiento/latido`. Si `CRON_SECRET` no está, no corre (sin error). Si un lunes falla, lo reintenta cada 10 minutos ese día; si el lunes entero falla, se puede correr a mano desde la pestaña.
- **Pedidos viejos sin prefijo** quedan sin `rubro_id` y no se muestran en ningún perfil (se prefirió no mostrar antes que mezclar).
- La propuesta semanal queda en **«Pedidos de mejora» del perfil**, no en la Bandeja de Claude (`bandeja_claude`), para que nadie la ejecute sin la aprobación con PIN.

## Pendientes honestos

- Recorrer las pantallas con datos reales después de aplicar la 0675 (con el OK del dueño).
- `/api/agentes/ajuste` (ajuste fino del principal) sigue siendo global: es de mantenimiento y sin uso hoy.
- Las propuestas son por reglas (qué falló: respuestas retenidas, vacías, largas o sin pregunta). Una redacción de la propuesta con Gemini puede sumarse después, dentro del tope.

## Herramientas usadas

- Bash, lectura del código y de `cerebro/biblioteca/analisis-2026-11-27/bots.md`.
- Criterios de las skills del repo: `kocos-crm-reglas-de-captacion` (rubros separados, nada se envía), `kocos-agentes-entrenamiento-y-evaluacion` (casos, evaluación y aprobación), `kocos-crm-diseno-y-accesibilidad` (pestañas accesibles), `supabase-postgres-best-practices` (migración repetible con RLS).
- Sin conectores ni nada pago. No se tocó la base, Vercel ni main.
