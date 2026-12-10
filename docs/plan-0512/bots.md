# Bots por rubro y entrenamiento · entrega del 05/12 (plan del 27/11, A5)

Rama `p5/bots`. Está **implementado y probado con pruebas unitarias**. Todavía **no se publicó ni se habilitó**: no se subió, no se desplegó y la migración 0675 **no se aplicó** en la base real.

**06/12 · segunda vuelta:** se corrigieron los 9 puntos de la revisión de Ingeniería. Están resumidos en «Correcciones del 06/12» (abajo) y ya incorporados en cada pantalla.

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
| Apagar o pausar (06/12) | — | Solo cambian la fila de `agent_assignments`, con la versión actual: **ya no reescriben la biblioteca** con una foto vieja. Volver a una versión anterior pasa únicamente al **activarla**. Todas las comprobaciones (perfil, versión que existe, publicada o ganadora de Comparar) se hacen **antes** de escribir nada. |
| `/biblioteca-agentes?perfil=X` | La página vieja. | **Redirige** a la pestaña del perfil (sin perfil: el último perfil usado, nunca Jurídico de oficio). La página vieja quedó archivada en `src/archivo/biblioteca-agentes-page.tsx.txt`. |

### 3. Pestaña «Comparar» (antes `/comparacion-agentes`, cerrada desde el 21/10)

| | Antes | Ahora |
|---|---|---|
| Qué hace | Nada: la ruta redirigía a Bot IA. | Elegís **dos versiones** (la que responde hoy, una versión de la biblioteca del rubro o una propuesta del entrenamiento) y **hasta 4 preguntas**. Las dos corren con **las mismas preguntas** en el simulador (herramientas simuladas: no escribe a nadie ni toca datos reales). |
| Resultado | — | Respuestas lado a lado y una frase clara: «Gana A», «Gana B» o «Empate», con cuántas respuestas quedaron retenidas, vacías o sin pregunta. Cada corrida **queda guardada en el rubro** (`model_comparisons`, «sin decidir») con su número. |
| Guardar el resultado (06/12) | Tres botones «Gana A / Gana B / Empate»: el navegador decía quién ganaba. | **Un solo botón**: «Guardar: gana A» (o «Guardar empate»), con el ganador que salió de los números. El servidor lo toma de la corrida guardada; si alguien manda otro ganador, lo rechaza. Debajo dice si sirve para el bot y por qué. |
| Cuándo habilita usar una versión sin publicar (06/12) | Cualquier «Gana» la habilitaba. | Solo si una versión de la biblioteca **le ganó al bot de hoy**, **sin respuestas retenidas** y con **3 preguntas o más** contestadas por las dos. Si no, se guarda igual pero no habilita. |
| Cambiar versiones o preguntas (06/12) | El resultado anterior quedaba en pantalla y se podía guardar con otras versiones elegidas. | Cambiar A, B o una pregunta **borra el resultado** de la pantalla; hay que volver a comparar. Las etiquetas salen de la corrida, no de los selectores. |
| «Hoy» y «Propuesta» (06/12) | «Hoy» era siempre el bot de base, aunque el perfil respondiera con una versión de la biblioteca. | «Hoy» es **lo que responde de verdad**: la versión de la biblioteca asignada al perfil (base + instrucciones y límites del derivado) o, si no hay, la base. La propuesta se suma **dentro** de esas instrucciones. |
| Tiempo (06/12) | Sin corte general: podía pasarse de los 60 s de la ruta. | Corte general a los **45 s**. Las preguntas que no llegaron a contestar las dos **no cuentan** y se avisa. |
| Cuidado | — | Rechaza preguntas con teléfonos, correos, enlaces, fechas o números de 3 cifras o más. Respeta el tope de gasto de Gemini. |
| `/comparacion-agentes?perfil=X` | Redirigía a Bot IA. | Redirige a la pestaña «Comparar» del perfil. |

### 4. Pestaña «Entrenamiento» (nuevo)

| | Antes | Ahora |
|---|---|---|
| Qué hace | — | Cada lunes desde las 9 (Argentina) el panel arma **casos de evaluación con las charlas reales del rubro de la última semana, anonimizadas**, los corre contra la versión actual en el simulador y, si algo falla, deja una **propuesta de mejora** en «Pedidos de mejora» del perfil. |
| Lo que ves | — | Las últimas corridas: semana, cuántos casos y cuántos se descartaron, qué falló y la propuesta. Botones: **«Probar la propuesta»** (abre Comparar con hoy vs. propuesta), **«Aprobar»** (con PIN) y **«Descartar»**. También **«Correr ahora»**. |
| Qué nunca hace | — | **No cambia el bot sin aprobación.** No guarda nombres, teléfonos, correos, documentos, patentes, enlaces ni ids de conversaciones o contactos. Si después de anonimizar queda algo que parezca un dato, la conversación entera se descarta. No le escribe a nadie. |
| Al aprobar | — | Si el perfil responde con una versión de la biblioteca, se crea una versión nueva (con foto en el historial). Si no, se suman las instrucciones al bot de base con historial y «volver atrás». Queda anotado en `ops_change_log` y el pedido pasa a «resuelto». |
| Anonimización (06/12) | — | Más estricta: tapa nombres en minúscula después de «soy», «me llamo», «mi nombre es» (sin importar mayúsculas), nombres y apellidos sueltos con mayúscula aunque no sean del contacto («mi hijo [nombre] tuvo un choque»), **fechas** («nací el [fecha]») y **domicilios** («vivo en [domicilio]»). Se respeta una lista de palabras que no son nombres (marcas, prepagas, ciudades, modelos de auto, saludos). Si después queda una fecha o 3 dígitos seguidos (salvo planes o modelos como «OSDE 210» o «Peugeot 208»), o la charla está toda en mayúsculas, **se descarta entera**. |
| Contra qué bot corre (06/12) | La base común. | **El bot que responde hoy en el perfil** (asignación activa de la biblioteca), igual que «Hoy» en Comparar. |
| Si se traba (06/12) | Se reintentaba cada 10 minutos sin límite. | Corte general a los 45 s; cuenta **intentos por semana** y, después de 2 corridas trabadas, la fila pasa a «error» y no se reintenta hasta la semana siguiente (se puede correr a mano). |
| Apagarlo | — | Variable `ENTRENAMIENTO_SEMANAL=apagado` en Vercel, sin tocar la base. |

### 5. Pestaña «Laboratorio» y Laboratorio general (`/laboratorio`)

| | Antes | Ahora |
|---|---|---|
| `/laboratorio` | Una pantalla con el selector de los 4 perfiles y todo junto. | **Una tarjeta por perfil con cifras reales** de los últimos 7 días (charlas, derivación a persona; las dos versiones de conocimiento sumadas y las tasas pesadas por charlas) y un botón para entrar al Laboratorio de ese perfil. `/laboratorio?perfil=X` va directo a la pestaña. El detalle técnico sigue detrás de «Ver más». |
| Laboratorio del perfil | — | Vive en la pestaña «Laboratorio» de Bot IA, fijado al perfil: roles, simulador, ficha y pedidos solo del rubro. Los roles, bases y campañas llegan filtrados desde el servidor (`?vista=biblioteca&perfil=`). |
| Pedidos de mejora (06/12) | El navegador mandaba el nombre del perfil (`&nombre=`) y con él se leían pedidos viejos; el servidor traía los últimos 400 de todos y filtraba en memoria. | El nombre **lo arma el servidor** (nombres fijos del perfil + nombre de marca resuelto, si no choca con otro perfil). El filtro va **en la consulta** a la base. Si la 0675 no está aplicada, el pedido se guarda con el prefijo del perfil delante («[Marketing · bot «…»] …») y sigue apareciendo solo en su perfil. Lo mismo para el contador de «Cómo anda». |
| «Calidad del rol» | Marcaba «1 de 4» e «incompleto» a roles que ya respondían en bases y campañas. | Lo que ya está en la base del bot cuenta como cubierto (dice «en la base»). Un **rol en uso nunca figura como incompleto**: lo que falta aparece como sugerencia. Una promesa escrita en el rol no la tapa la base. |

### 6. Menú «Más» y Configuración

| | Antes | Ahora |
|---|---|---|
| «Biblioteca de agentes» y «Comparar agentes» en «Más» | Iban a las páginas sueltas. | Van directo a las pestañas del perfil en que estás. |
| Configuración → «Dónde se configuran los agentes» | Mandaba a «Comparación de agentes» (cerrada). | Manda a Bot IA y a su pestaña «Comparar». |

## Correcciones del 06/12 (revisión de Ingeniería)

| # | Punto | Qué se hizo |
|---|---|---|
| 1 (alta) | Comparar confiaba en el navegador | La corrida se guarda «sin decidir» y devuelve su número; «decidir» acepta solo ese número y el servidor saca ganador, retenidas y preguntas de lo guardado. Rechaza otro ganador. Habilita solo contra «hoy», sin retenidas y con 3 preguntas. La pantalla borra el resultado al cambiar A, B o preguntas. |
| 2 (alta) | La anonimización dejaba nombres, fechas y domicilios | Reglas nuevas en `src/lib/agentes/anonimizar.ts` (ver pestaña Entrenamiento). Pruebas con los casos del revisor. |
| 3 (media) | «Hoy», «propuesta» y el entrenamiento usaban la base y no la asignación en vivo | Usan `asignacionActiva(areaPrincipal(perfil))`: base + instrucciones y límites del derivado; la propuesta va dentro de esas instrucciones. |
| 4 (media) | Asignaciones restauraban fotos al apagar o pausar | Restaurar solo con «activa»; apagar y pausar solo tocan `agent_assignments` con la versión actual; todas las comprobaciones antes de escribir. |
| 5 (media) | Pedidos usaban el `nombre` del navegador | El servidor arma los prefijos (`nombresDelPerfil` + marca validada contra los otros perfiles). |
| 6 (baja) | Pedidos filtrados en memoria | Filtro en la consulta (`rubro_id.eq.X` o sin rubro y con prefijo), con respaldo solo por prefijo si falta la columna. En pedidos y en el resumen. |
| 7 (baja) | El respaldo sin 0675 no llevaba prefijo | Se antepone `[Nombre del perfil · bot «clave»] `. Prueba de que se ve en su perfil y en ningún otro. |
| 8 (baja) | Latido sin corte ni límite de reintentos | Corte general de 45 s (las preguntas pendientes se cortan) y columna `intentos`: con 2 trabadas, «error». |
| 9 (baja) | Ajuste y corpus POST siguen globales | Se documenta abajo por qué (no se agregó PIN ni perfil en esta vuelta). |

### Rutas que siguen siendo globales, y por qué

| Ruta | Qué hace | Por qué es global |
|---|---|---|
| `GET/POST /api/agentes/ajuste` | Prepara y autoriza el **ajuste fino del principal** (la base común de los cuatro perfiles) en Vertex. | El principal es uno solo y compartido: no pertenece a ningún perfil. Autorizar pide **PIN y un límite de gasto**; hoy no se usa (no hay trabajos de ajuste). |
| `POST /api/agentes/corpus` · `sembrar` | Siembra módulos, casos de control y el corpus piloto. | Son **semillas fijas del código**, de los cuatro rubros a la vez, sin datos de prospectos; sembrar es repetible y no borra. |
| `POST /api/agentes/corpus` · `exportar` | Devuelve el JSONL validado de un conjunto y partición. | El conjunto de entrenamiento es del principal (común). No sube nada a ningún proveedor. |

La lectura del corpus (`GET`) y la revisión de un caso (`PATCH`) sí van por perfil. Agregar perfil o PIN a estas tres acciones queda como opción para cuando el ajuste fino se use.

## Cómo funciona por dentro

- **Reglas puras** (con pruebas):
  - `src/lib/agentes/rubro.ts`: perfil válido, áreas del perfil, qué agente se ve y cuál se toca, filtro de corridas, resultados, casos de control y pedidos por rubro, direcciones de Bot IA.
  - `src/lib/agentes/anonimizar.ts` (06/12): anonimización, `quedanDatos` y descarte de charlas en mayúsculas.
  - `src/lib/agentes/entrenamiento-semanal.ts`: armado de casos, semana ISO y cuándo toca correr, qué hacer con una corrida trabada (`queHacerConCorrida`), decisión de Comparar (`decisionDeComparacion`), resumen y comparación de respuestas, propuesta y cómo se suma sin duplicarse.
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
| Pruebas unitarias (`tests/unitarias/*.test.ts`) | **1150 de 1150 OK** (06/12). Las de la segunda vuelta están en `tests/unitarias/bots-revision-0612.test.ts`: los 5 casos de anonimización del revisor, presentaciones en minúscula, fechas con palabras, «OSDE 210» y «Peugeot 208» se conservan, descarte por fecha, 3 dígitos o mayúsculas, latido (correr, nada, cerrar tras 2 intentos), decisión de Comparar (solo contra hoy, sin retenidas, 3 preguntas), comprobaciones de asignación, nombre de marca que no choca, filtro de la consulta, prefijo del respaldo visible solo en su perfil y que la ruta de pedidos ya no lea `nombre`. Las de la primera vuelta, Las nuevas están en `tests/unitarias/bots-rubro-0512.test.ts`: perfil válido, áreas, qué bot se ve y se toca, filtros por rubro, casos de control por perfil, pedidos viejos y nuevos, anonimización (correos, enlaces, teléfonos, documentos, patentes, números, nombres conocidos, presentaciones, sin tapar «soy jubilado»), descarte de charlas con datos, máximo de casos, semana ISO y horario, resumen y comparación, propuesta sin duplicar, calidad del rol, tablero, redirecciones y que toda ruta de `/api/agentes` compruebe el perfil. |
| `npm run build` | **No se corrió** (se corre al integrar, según el pedido). |
| Pantallas en el navegador | **No se recorrieron**: no hay servidor con base en esta copia. |
| Migración 0675 | **No se aplicó** en ninguna base. Se revisó que sea repetible y sin borrados (06/12: suma `intentos` con `add column if not exists`). |
| Comparar con Gemini y el corte de 45 s | **No se corrió**: necesita la base y la clave. Probado solo con reglas puras. |
| Entrenamiento con charlas reales y Gemini | **No se corrió**: necesita la base y la clave de Gemini. Sin la migración, la pestaña avisa «Falta aplicar la migración 0675». |

## Migraciones

`supabase/migrations/0675_bots_por_rubro_y_entrenamiento_semanal.sql` (repetible, en una transacción, sin borrados):

1. `agent_requests`: columnas `rubro_id`, `origen` (`operador`, `entrenamiento_semanal`, `comparacion`) y `propuesta`. Completa `rubro_id` de los pedidos viejos por el prefijo del texto (`[Jurídico · …`), sin tocar el texto.
2. `model_comparisons`: columna `rubro_id`.
3. Tabla nueva `bot_entrenamiento_semanal` (una corrida por rubro y semana), con RLS encendida, sin permisos para `anon` ni `authenticated` y con el disparador que impide borrar filas. 06/12: columna `intentos integer not null default 0` (en la tabla y con `alter table … add column if not exists`, por si ya existía).

**Aplicar** (la aplica el dueño o con su OK): correr el archivo en el editor SQL de Supabase o con `supabase db push`. Se puede correr dos veces sin error.

**Revertir** (sin borrar):
- Apagar el entrenamiento: `ENTRENAMIENTO_SEMANAL=apagado` en Vercel.
- Las columnas nuevas pueden quedar: sin uso no cambian nada.
- Si hiciera falta sacar la tabla de la vista: `alter table public.bot_entrenamiento_semanal rename to bot_entrenamiento_semanal_archivada_0675;`.
- Una propuesta aprobada se deshace con «volver atrás» (bot de base) o asignando la versión anterior en Biblioteca.

## Riesgos

- **Preview y producción comparten base**: «Usar esta versión» en la Biblioteca cambia qué responde en las charlas reales del rubro. Pide PIN.
- **Gasto de Gemini**: cada corrida semanal hace hasta 6 casos × 3 mensajes por rubro, y Comparar hasta 4 preguntas × 2 versiones. Usa el tope compartido de USD 30 por mes; si se pasa, no corre y lo dice.
- **Anonimización por reglas** (06/12, más estricta): tapa formatos argentinos de teléfono, DNI, CUIT, patentes, correos, enlaces, fechas, domicilios, nombres del contacto, presentaciones en cualquier mayúscula y palabras con mayúscula que no abren la oración. Riesgo restante: un nombre en minúscula que no venga después de una presentación ni esté en la lista de nombres frecuentes. Riesgo contrario: **tapa de más** (una marca o ciudad que no esté en la lista blanca sale como «[nombre]»), lo que empeora un poco el caso pero no filtra datos. Se descarta la charla entera si queda una fecha, 3 dígitos o todo en mayúsculas, y solo se guardan los mensajes de la persona, nunca ids.
- **Comparar habilita menos**: con 1 o 2 preguntas, o contra «propuesta» u otra versión de la biblioteca, se guarda pero no habilita usar la versión. Hay que compararla contra «Hoy» con 3 preguntas o más.
- **«Hoy» cambió de significado**: en un perfil que ya responde con una versión de la biblioteca, «Hoy» y el entrenamiento semanal usan esa versión, no la base. Si alguien la asigna entre una comparación y su confirmación, la comparación vieja sigue diciendo contra qué corrió.
- **El latido dispara otra llamada** a `/api/agentes/entrenamiento/latido`. Si `CRON_SECRET` no está, no corre (sin error). Si un lunes falla, lo reintenta cada 10 minutos ese día; si el lunes entero falla, se puede correr a mano desde la pestaña.
- **Pedidos viejos sin prefijo** quedan sin `rubro_id` y no se muestran en ningún perfil (se prefirió no mostrar antes que mezclar).
- La propuesta semanal queda en **«Pedidos de mejora» del perfil**, no en la Bandeja de Claude (`bandeja_claude`), para que nadie la ejecute sin la aprobación con PIN.

## Pendientes honestos

- Recorrer las pantallas con datos reales después de aplicar la 0675 (con el OK del dueño).
- `/api/agentes/ajuste` y `POST /api/agentes/corpus` (sembrar, exportar) siguen globales (ver «Rutas que siguen siendo globales»). Sumarles perfil o PIN es opcional.
- Probar Comparar y el entrenamiento con Gemini y el corte de 45 s en la Preview, después de aplicar la 0675 (con el OK del dueño: la Preview comparte base con producción).
- Las propuestas son por reglas (qué falló: respuestas retenidas, vacías, largas o sin pregunta). Una redacción de la propuesta con Gemini puede sumarse después, dentro del tope.

## Herramientas usadas

06/12: Bash y lectura del código; criterios de `kocos-agentes-entrenamiento-y-evaluacion` y `kocos-crm-reglas-de-captacion`. Sin conectores ni nada pago.

- Bash, lectura del código y de `cerebro/biblioteca/analisis-2026-11-27/bots.md`.
- Criterios de las skills del repo: `kocos-crm-reglas-de-captacion` (rubros separados, nada se envía), `kocos-agentes-entrenamiento-y-evaluacion` (casos, evaluación y aprobación), `kocos-crm-diseno-y-accesibilidad` (pestañas accesibles), `supabase-postgres-best-practices` (migración repetible con RLS).
- Sin conectores ni nada pago. No se tocó la base, Vercel ni main.

## Arreglos de la integración (06/12)

Revisión de Ingeniería de `p5/bots`, resuelta en la rama `p5/integracion`.

| Dónde (menú) | Antes | Después |
|---|---|---|
| **Entrenamiento semanal** (la propuesta que llega a Bandeja) | El texto anonimizado dejaba ver nombres sueltos («Yamila. Quiero info…», «hola, yamila acá»). | Esos nombres salen como «[nombre]»; los saludos y las palabras comunes quedan. |
| **Perfil → Bot IA → Comparar** | Ganar una comparación alcanzaba para activar una versión. | Además tiene que haber pasado la evaluación del perfil (sin fallas graves y nota comercial 14 o más). Si falta, el panel lo dice: «Ganó la comparación, pero para activarla falta la evaluación». |
| **Perfil → Bot IA → Laboratorio** | Volver atrás, copiar un rol o cortar una prueba A/B no miraban de qué perfil era. | Si la aplicación, el rol o la prueba son de otro perfil: «Eso es de otro perfil: no se cruzan rubros» (403). |
| **Bot IA → Entrenamiento semanal → «Correr ahora»** | Pisaba la corrida anterior de la semana; dos clics corrían dos veces; si no se creaba el pedido en Bandeja, nadie se enteraba. | La corrida anterior queda guardada en el registro antes de volver a correr; el segundo clic dice «Ya está corriendo»; sin pedido, la corrida queda en «error» con el motivo y la propuesta guardada. Una semana aprobada no se vuelve a correr. |
| **Configuración (Jurídico)** | Los enlaces a Bot IA y Comparar estaban escritos a mano. | Usan el mismo armado que el resto (`enlaceBotIa`). Esa Configuración es la de Jurídico. |

Sin migraciones nuevas: la corrida anterior se guarda en `ops_change_log` (acción `archivar_corrida_semanal_bot`).

Queda pendiente (baja): un endpoint por perfil con las versiones habilitadas para elegir en Comparar.
