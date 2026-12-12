# Auditoría de noche · B · Servidor (11/12)

Rama `p7/servidor`. Base de comparación: la auditoría de la mañana sobre 48a5931 (`reviews/full-audit/B-servidor.md`).
Estado: **terminado**. Los 5 controles pasan:

| Control | Resultado |
|---|---|
| `npm run typecheck` | Pasa |
| Tipos de las pruebas | Pasa |
| `npm run lint` | Pasa |
| Pruebas unitarias | 1 750 de 1 750 |
| `npm run build` | Pasa |

**Veredicto general:** APROBADO CON CAMBIOS. Los críticos están arreglados en esta rama. Quedan:
- la migración 0706, escrita y sin aplicar;
- C11, tal como se pidió.

## Estado de los críticos viejos

| Crítico | Estado | Dónde |
|---|---|---|
| C1 · Gemini sin tope ni registro (seguimiento, marketing, limpieza) | Arreglado antes (718418e3, 8ef6dd65): todo pasa por `llamarGemini`. **Faltaba:** el tope dejaba pasar todo si no leía el gasto. Arreglado en esta rama (commit WIP): `decidirSinLectura`. | `src/lib/presupuesto/{reglas,servidor,llamada}.ts` |
| C2 · Primer mensaje a un formulario sin franja ni tope | Arreglado antes (7d42d119) | `src/lib/landing-seguimiento.ts` |
| C3 · Formulario pegado a un contacto existente y notas | Arreglado antes (a73c2a79) | `src/app/api/landing/route.ts` |
| C4 · Webhooks sin límite y «Reprocesar» sin aviso | Arreglado antes (82083573): 4 KB y confirmación «SIN FIRMA». Completado acá: como máximo 120 cuerpos sin firma por hora y por tabla (`debeGuardarSinFirma`), y «Reprocesar» ya no muestra el error crudo. | `src/lib/wasender/entrada.ts`, `src/lib/webhooks/security.ts` |
| Teléfonos en registros (`campaigns.ts`, `webhooks/security.ts`) | Arreglado antes (f9e13fab, 82083573) | — |
| C10 · SVG sin limpiar en `dangerouslySetInnerHTML` | Arreglado acá: `limpiarSvg` (lista blanca) antes de pintar | `src/lib/contenido/svg-seguro.ts`; `contenido-etapa3.tsx:244`, `creador-guiado.tsx:234` |
| C12 · CI sin tipos ni pruebas; falta `npm test` | Arreglado acá: `npm test`, `npm run test:tipos`, `npm run verificar`; flujo `Verificar` nuevo; `aplicar.yml` corre tipos y pruebas antes de subir y rechaza zips con rutas afuera | `package.json`, `.github/workflows/{verificar,aplicar}.yml` |
| C11 · Tipos de la base a mano y `as any` | Pendiente por pedido: plan abajo | — |

## Hecho en esta rama

1. **Tope de Gemini sin lectura (B4).** `chequearTopeGemini` ya no devuelve «libre» si falla la lectura:
   - con la última lectura buena (hasta 6 h, mismo mes) decide con ella;
   - sin lectura, lo de fondo espera;
   - lo que tiene a una persona esperando sigue con 10 llamadas por minuto por instancia.
   - Regla pura `decidirSinLectura` en `src/lib/presupuesto/reglas.ts`.
   - `llamarGemini` pasa el modo: «en vivo» si `uso === "conversacion"` o `enVivo: true`.
   - Marcadas «en vivo» las llamadas con una persona esperando: `ai-agent/agent.ts`, `api/jarvis/mensaje`, `jarvis/servidor.ts` (respuesta de Jarvis), `api/asistente` y `api/asistente/general`, `api/laboratorio/simular`, `api/agentes/probar-real`. El resto (Oficina, recontacto, cerebro, informes, experimento) queda «fondo».
   - Prueba: `tests/unitarias/presupuesto-sin-lectura.test.ts` (5 casos, pasan).

2. **Webhooks sin firma, cantidad (C4).** `debeGuardarSinFirma` en `src/lib/webhooks/cuerpo-limitado.ts`; lo usan `wasender/entrada.ts` (`registrarSinFirma`) y `webhooks/security.ts` (`quarantineWebhook`). Cuentan con los índices que ya existen (`wasender_eventos_resultado_idx`, `webhook_quarantine_pending_idx`). Pasado el tope, solo queda una línea en el registro del servidor, sin cuerpo ni teléfono. Prueba en `webhooks-cuerpo-sin-firma.test.ts`.
3. **Reprocesar (B8).** `api/revision/retenidos/[id]` devuelve `mensajeVisible(err)`, no el mensaje crudo.
4. **Formulario y teléfonos (C2, C3, P5).** Comprobados en el código actual: `franjaDelPrimerMensaje` y `frenaPorTope` en `landing-seguimiento.ts:60,111`; `planFormulario` no escribe notas ni mensajes a un contacto existente (`landing-lead.ts:128-136`); `taparTelefono` en `campaigns.ts:639`; `security.ts` registra solo motivo y bytes.

5. **SVG (C10).** `limpiarSvg` en `src/lib/contenido/svg-seguro.ts`: lista blanca de etiquetas y atributos de dibujo; saca `script`, `style`, `foreignObject`, `iframe`, comentarios, `on…`, `style=`, `url()` hacia afuera, entidades numéricas; `href` solo `#id` (y en `<image>` también `https://` o `data:image/...;base64`); más de 300 KB no se pinta. Lo usan los dos componentes (único cambio en `src/components`). El diseño propio (`disenoSvg`) sale idéntico. Prueba: `tests/unitarias/svg-seguro.test.ts` (14 ataques).

6. **CI (C12).** `verificar.yml`: en pull requests y subidas a main (sin cambios solo de documentos), `npm ci`, tipos de la app, tipos de las pruebas, lint y `npm test`. Permiso solo de lectura, cancela corridas viejas, 15 min máximo. No compila (lo hace Vercel). `aplicar.yml` (se mantiene): control de rutas del zip y tipos más pruebas antes del push. Arreglada de paso una prueba de texto de Jarvis que miraba la llamada vieja al tope.

## Crítico nuevo encontrado (código nuevo desde 48a5931)

**N1 · La consulta SQL del agente Claude se podía saltear.** Arreglado (commit de este paso), migración 0706 escrita y **no aplicada**.

| Cómo se esquivaba | Arreglo |
|---|---|
| Identificadores entre comillas (`"vault".decrypted_secrets`) | Se sacan las comillas dobles antes de revisar |
| Funciones que corren SQL escrito en un texto (`table_to_xml('vault.…')`, `query_to_xml`, `ts_stat`, `ts_rewrite`), porque los textos se borraban antes de revisar | Se prohíben esas funciones y los esquemas y tablas se revisan sobre el texto entero |
| `U&"\0076ault"` | Se rechazan los escapes Unicode |
| Tablas propias con claves (`access_pin`, `push_subscriptions`, `search_console_connections`, `wasender_lineas`) | Bloqueadas |
| Vistas del sistema (`pg_settings`, `pg_stat_activity`, `pg_largeobject`) | Bloqueadas |
| Columnas secretas con otro nombre | `esColumnaSecreta` las tapa |
| El error de la base repetía valores (un teléfono en «invalid input») | Ahora se tapa con `taparTexto` |

Lo que se comprobó en la base, solo con SELECT:
- la clave de servicio puede leer `vault.decrypted_secrets` (hoy vacío) y `public.access_pin`;
- `claude_agente_sql_lectura` está aplicada en producción sin estas barreras;
- las expresiones de 0706 funcionan en Postgres 17 (se probaron con un SELECT de solo expresiones).

Archivos:
- `src/lib/claude/agente/reglas.ts` (`validarSqlLectura`, `esColumnaSecreta`, `taparFilas`);
- `src/lib/claude/agente/herramientas-servidor.ts`;
- `supabase/migrations/0706_claude_agente_sql_barrera.sql`;
- la prueba, en `claude-agente.test.ts`.

**Pendiente (motivo: necesita decisión y aplicar en la base):** un rol propio sin `bypassrls`, con `grant select` solo a las tablas de trabajo y `set local role` dentro de la función. Es la barrera de verdad; los filtros por texto son de defensa en profundidad.

**Riesgo que queda (anotado):** el agente lee mensajes de prospectos y páginas web, y eso puede traer instrucciones escondidas. Con `web_fetch` limitado a sitios de documentación y la red del entorno limitada, sacar datos para afuera es difícil, pero no imposible: se podría hacer con un commit a GitHub, y GitHub está permitido. Lo que lo frena:
- las filas llegan tapadas;
- `bash` pide confirmación;
- todo PR pasa por el dueño.

Otras miradas al código nuevo:
- **Rutas nuevas** (`api/claude/**`, `api/oficina/empresa/**`): todas llaman a `requireSession`. El latido de la empresa y `gemini-tanda` aceptan además CRON_SECRET, comparado con `timingSafeEqual`. Las únicas rutas públicas son `landing`, `acceso/*` y los webhooks, que van con firma.
- **Marketing:** `analysis.ts:413` tenía el identificador de un modelo escrito en el código. Ahora usa `identificadorModelo()`. Arreglado.

## Mirada 1 · Ingeniería de backend (`audit-suite:audit-as-backend-eng`)

La skill piensa en Tauri y Rust. Acá se aplicó a las rutas de Next.js (`src/app/api/**`), a `src/lib/**` del lado del servidor y a Supabase.

**Resumen:** el código nuevo (chat Claude, agente, Claude Code, empresa de la Oficina) está bien armado:
- toda ruta privada llama a `requireSession`;
- los topes frenan si no se puede medir el gasto;
- un índice único impide dos turnos de la empresa a la vez.

Los huecos eran del lado de las barreras: el SQL del agente y el tope de Gemini.

### Archivos revisados

| Archivo | Rol | Riesgo |
|---|---|---|
| `src/lib/presupuesto/{reglas,servidor,llamada}.ts` | Tope y registro de gasto de Gemini y Claude | Alto (plata) |
| `src/lib/claude/agente/{reglas,herramientas-servidor,definicion,sesion}.ts` | Agente con herramientas propias, SQL, GitHub | Alto (datos y claves) |
| `supabase/migrations/0704_claude_agente.sql` | Función `claude_agente_sql_lectura` | Alto |
| `src/app/api/claude/**` (chat, agente, sesiones, confirmar) | Rutas del chat y del agente | Medio |
| `src/lib/claude-code/{ejecutor,herramientas}.ts` | Claude Code sobre el repo | Medio |
| `src/lib/oficina/empresa/{servidor,presupuesto,salidas}.ts`, `src/app/api/oficina/empresa/**`, `0705` | Empresa de agentes, latido, cupos | Medio |
| `src/lib/wasender/entrada.ts`, `src/lib/webhooks/*.ts`, `api/revision/retenidos/[id]` | Webhooks y retenidos | Medio |
| `src/app/api/landing/route.ts`, `src/lib/landing-{lead,seguimiento}.ts` | Formulario público | Medio |
| `src/lib/marketing/analysis.ts`, `src/lib/campaigns.ts` | Gemini con búsqueda, envíos | Medio |

### Veredicto: APROBADO CON CAMBIOS (los cambios ya están en esta rama, salvo los marcados «Pendiente»)

### Críticos

| # | Problema | Archivo | Qué pasa | Estado |
|---|---|---|---|---|
| B-C1 | La consulta SQL del agente se esquiva | `claude/agente/reglas.ts`, `0704` | Lectura de `vault` y de tablas con claves | Arreglado (9826cd5f) + 0706 sin aplicar |
| B-C2 | El tope de Gemini dejaba pasar todo sin lectura | `presupuesto/servidor.ts` | Con la base caída, gasto sin límite | Arreglado (6325e22f, 7c5d3ee4) |
| B-C3 | Cuerpos sin firma sin tope de cantidad | `wasender/entrada.ts`, `webhooks/security.ts` | Llenar la base con POST anónimos | Arreglado (d7b1af2a) |

### Recomendaciones

| # | Problema | Archivo | Estado |
|---|---|---|---|
| B-R1 | El error de la base llegaba crudo al agente (puede repetir un teléfono) | `herramientas-servidor.ts:88` | Arreglado (9826cd5f) |
| B-R2 | «Reprocesar» mostraba `err.message` crudo | `retenidos/[id]/route.ts:60` | Arreglado (d7b1af2a) |
| B-R3 | Cuatro copias del control de CRON_SECRET (latido de la empresa, `gemini-tanda`, entrenamiento, informe semanal) | rutas | Pendiente: hoy todas comparan bien (`timingSafeEqual`); unificarlas es mantenimiento, sin riesgo |
| B-R4 | Rol propio de solo lectura para el agente | `0706` siguiente | Pendiente: necesita decisión y aplicar en la base |
| B-R5 | Identificadores de modelo escritos como valor por defecto | `api/agentes/ajuste/route.ts:31`, `experimento/acciones.ts:242` | Pendiente: son valores por defecto de variables de ajuste fino; pasarlos a `modelo.ts` en otra vuelta |

### Análisis de los caminos de error

**Tope de Gemini.** La lectura de la base falla y `leerGastoGemini` lanza. Entonces `chequearTopeGemini` (en el `catch`):
- antes: devolvía «libre» y la IA seguía sin tope;
- ahora: decide con la última lectura buena o frena lo de fondo;
- en vivo: siguen 10 llamadas por minuto.

El registro dice cuál de los tres caminos tomó, sin datos de personas.

**`llamarGemini`.**
- Un error del proveedor se anota como «error» en `agent_turn_logs` y se vuelve a lanzar.
- Si el registro falla, se anota `[gasto-sin-registrar]` y la tarea no se corta. Riesgo aceptado: ese gasto no suma al tope.

**SQL del agente.**
- El validador devuelve un texto claro.
- La base, con 0706, repite las barreras.
- Un error de Postgres vuelve al agente tapado y recortado a 300 caracteres.

**Empresa de la Oficina.** Si no lee el gasto o el gasto de los bots (`leerGeminiNoOficinaUsd`, que da null), no trabaja. Queda en la bitácora con el motivo (`pausaPorBots`). Bien.

**Chat Claude.** Los `catch {}` de `chat/route.ts:170,342,353` son de cierre del flujo (el navegador ya se fue) y del título. Correctos.

**Webhooks.**
- Si el guardado del retenido falla, se registran solo el motivo y los bytes, y la respuesta a Meta o Wasender sigue siendo 200, para que no reintenten en bucle.
- Si falla el conteo por hora (null), se guarda igual, recortado a 4 KB.

### Ciclo de vida de recursos

| Recurso | Se abre en | Se cierra en | En error | Riesgo |
|---|---|---|---|---|
| Llamada a Gemini | `llamarGemini` → `conTiempoMaximo` | Corta con `AbortSignal` al vencer | Anota y relanza | Bajo |
| Memoria del tope (`_cache`, `_sinMedir`) | Módulo de `presupuesto/servidor.ts` | Se reemplaza en cada lectura buena; `_sinMedir` se poda por minuto | — | Bajo (por instancia: con N instancias, el límite en vivo es N×10/min) |
| Turno de la empresa | Fila `corriendo` en `oficina_empresa_turnos` | Se cierra al terminar; los colgados los cierra el siguiente | Índice único: no hay dos a la vez | Bajo |
| Sesión del agente | `claude/agente/sesion.ts` | Se archiva con motivo (nada se borra) | `.catch(() => null)` al archivar en Anthropic | Bajo (queda viva del otro lado hasta que vence) |
| Flujo del chat (stream) | `chat/route.ts` | `control.close()` en `finally` | `cerrado = true` si el navegador se fue | Bajo |

### Detalle del veredicto
- Manejo de errores: BIEN (después de los arreglos).
- Concurrencia: BIEN. Turnos con índice único; reserva antes de la llamada a Meta en el formulario; el límite en vivo es por instancia (anotado).
- Recursos: BIEN.
- Contratos entre capas (los tipos de la base hechos a mano): A REVISAR (C11, pendiente).
- Archivos: no aplica (no se escriben archivos del servidor; `aplicar.yml` ahora rechaza rutas fuera del zip).

## Mirada 2 · Preparación para producción (`audit-suite:audit-as-prod-readiness`)

**Resumen:** lo que sale a producción con esta rama son barreras nuevas, no funciones nuevas. Qué puede romperse:
- con la base caída, el tope ahora frena lo de fondo: es a propósito;
- un SQL legítimo del agente que nombre una tabla con claves ahora se rechaza;
- más de 120 eventos sin firma por hora se cuentan pero no se guardan.

### Archivos revisados
Los mismos de la mirada 1, más:
- `src/lib/meta/client.ts`;
- `.github/workflows/*.yml`;
- `.env.example` y `env.example`;
- `package.json`.

### Veredicto: APROBADO CON CAMBIOS

### Críticos

| # | Problema | Qué pasa en producción | Estado |
|---|---|---|---|
| P-C1 | Tope de Gemini abierto con la base caída | Gasto sin límite durante una caída de Supabase | Arreglado (6325e22f) |
| P-C2 | Agente con lectura de `vault` y de claves | Una instrucción escondida en un mensaje o una página podría pedir claves | Arreglado en el servidor (9826cd5f). En la base, cuando se aplique 0706 |

### Recomendaciones

| # | Problema | Por qué | Estado |
|---|---|---|---|
| P-R1 | `sendMetaMessage` sin tiempo máximo (`meta/client.ts:26`) | Un Meta colgado retiene la función hasta 300 s | Arreglado: 30 s y error recortado a 500 caracteres (commit de este paso) |
| P-R2 | Token de Meta en la URL (`?access_token=`) | Puede quedar en registros intermedios | Pendiente: pasar a encabezado no se puede probar sin mandar mensajes reales (prohibido acá) |
| P-R3 | Sin control de variables de entorno al arrancar | Una variable faltante aparece recién al usarse | Pendiente: lista de variables obligatorias por función en `src/lib/entorno.ts`, a la vista en Salud |
| P-R4 | El límite en vivo sin lectura es por instancia | Con muchas instancias pasan N×10 por minuto | Aceptado: solo durante una caída de la base, y la última lectura buena se usa primero |
| P-R5 | Migración 0706 sin aplicar | Hasta aplicarla, solo frena el validador del servidor | Pendiente: la aplican los dueños; la reversión está escrita en el encabezado |

### Análisis de los modos de falla

| Escenario | Qué falla | Efecto | Recuperación | ¿Cubierto? |
|---|---|---|---|---|
| Supabase caído o lento | Lectura del gasto | Lo de fondo espera, el bot responde hasta 10/min, la empresa no trabaja | Sola, al volver la base | Sí |
| Gemini sin crédito (402) | Las llamadas | `geminiFrenadoPorCredito`: no reintenta en bucle | Sola, a los 15 min | Sí |
| Meta colgado | El envío | Antes la función quedaba colgada; ahora corta a los 30 s y queda como error | El reintento de la campaña | Sí |
| Lluvia de POST sin firma | Webhooks | Hasta 120 por hora se guardan recortados; el resto, solo una línea en el registro | — | Sí |
| El agente pide SQL de claves | Su herramienta | Rechazado con el motivo | — | Sí (servidor); en la base con 0706 |
| Una pieza con SVG manipulado en la base | La pantalla de Contenido | Se pinta limpia (sin scripts) | — | Sí |
| Un cambio rompe tipos o pruebas | El deploy | Antes llegaba a main; ahora `Verificar` lo marca en el PR | Corregir antes de unir | Sí (desde que corra en GitHub) |
| Turno de la empresa colgado | El latido | Índice único; el siguiente cierra los colgados | Sola | Sí |

### Lista del entorno

| Tema | Local | Producción | ¿Diferencia? |
|---|---|---|---|
| Base | La misma (la Preview comparte base y líneas con producción) | Supabase | Sí, conocida: probar en Preview tiene efectos reales |
| Red | Libre | Vercel + Meta, Wasender, Gemini, Anthropic | No |
| Permisos | Clave de servicio en el servidor | Igual; RLS en las 117 tablas públicas | No |
| Configuración | `.env.example` y `env.example` duplicados (difieren en comentarios y orden) | Variables de Vercel | Pendiente: dejar uno y archivar el otro |
| Salida del build | `next build` | Vercel | No (el build pasa) |
| Tareas programadas | — | pg_cron + secreto en Vault (0705) | El latido no se programa si falta el secreto (avisa) |

### Detalle del veredicto
- Flujo de punta a punta: BIEN.
- Recuperación de errores: BIEN.
- Integridad de datos: BIEN. Nada se borra; los retenidos quedan recortados y marcados.
- Paridad de entornos: A REVISAR (Preview comparte la base; duplicado de ejemplos de entorno).
- Observabilidad: BIEN. Registros con prefijo (`[presupuesto]`, `[gasto-sin-registrar]`, `[webhook]`), sin teléfonos.

## Mirada 3 · Mantenimiento del repo (`audit-suite:audit-as-repo-maintainer`)

**Resumen.** Desde 48a5931 cambiaron 350 archivos (+31 226 / −2 885). Las convenciones del proyecto se respetan:
- reglas puras en `src/lib` con prueba;
- migraciones numeradas y repetibles;
- textos en rioplatense.

Las deudas son viejas: tipos de la base a mano, 1 389 `as any` en `src/**/*.ts` y 29 supresiones (`eslint-disable`, `@ts-…`).

### Archivos revisados
- `package.json`, `.github/workflows/**`, `.env.example` y `env.example`;
- `tests/unitarias/*` (los que tocan presupuesto, webhooks, agente, Jarvis y SVG);
- los archivos nuevos de esta rama.

### Veredicto: APROBADO CON CAMBIOS

### Críticos

| # | Problema | Convención | Estado |
|---|---|---|---|
| R-C1 | Tipos de la base escritos a mano y `as any` en cada `.from()` (C11) | Tipos estrictos | Pendiente por pedido: plan en «C11 · plan corto» |

### Recomendaciones

| # | Problema | Estado |
|---|---|---|
| R-R1 | Copia anidada `.github/workflows/.github/workflows/aplicar.yml` (nunca corría y confunde) | Arreglado: archivada en `docs/archivo/flujos/` (commit de este paso) |
| R-R2 | Dos ejemplos de entorno (`.env.example` y `env.example`) que ya difieren | Pendiente: decidir cuál queda y archivar el otro (no se borra sin decidir cuál usan los dueños) |
| R-R3 | Pruebas que leen el código como texto (`readFileSync` + regex) se rompen con cambios de forma | Pendiente: sirven de candado; se ajustó una (Jarvis). Preferir probar la función pura cuando exista |
| R-R4 | Cuatro copias del control de CRON_SECRET | Pendiente (ver B-R3) |

### Lista de convenciones

| Convención | Estado | Notas |
|---|---|---|
| Lugar de los archivos | Bien | `svg-seguro.ts` en `src/lib/contenido`; reglas en `reglas.ts` de cada módulo |
| Nombres | Bien | En español, como el resto del módulo |
| Exportaciones centrales | No aplica | El proyecto importa directo del archivo |
| Orden de imports | Bien | Lo controla `next lint` |
| Tipos importados con `type` | Bien | `type ModoTope`, `type LecturaGuardada` |
| Alias `@/` | Bien | — |
| Código muerto | Bien | Se sacó la constante `LIBRE`, que ya no se usa; la copia anidada quedó archivada |
| Registros con prefijo | Bien | `[presupuesto]`, `[webhook]`, `[wasender]` (el proyecto usa `console.*` con prefijo, sin logger) |
| Sin supresiones nuevas | Bien | Ninguna nueva en esta rama |
| Migraciones (numeradas, repetibles, sin borrar, RLS) | Bien | 0706: `create or replace`, sin tablas nuevas, sin permisos para la clave pública |

### Reutilización
- `limpiarSvg` reutiliza la idea de `escapar` de `brief.ts`, pero va aparte, porque limpia SVG ajenos.
- `decidirSinLectura` reutiliza `evaluarPresupuesto` y `mesAr`.
- `debeGuardarSinFirma` vive junto a `limitarCuerpoSinFirma`.
- `taparTexto` ya existía y se reutilizó para el error de la base.

### Detalle del veredicto
- Organización: BIEN.
- Nombres: BIEN.
- Imports: BIEN.
- Reutilización: BIEN.
- Lint y tipos: A REVISAR (deuda vieja de `as any`; nada nuevo).

## Mirada 4 · Experiencia del desarrollador (`audit-suite:audit-as-dx-eng`)

**Resumen.** El que trabaja en el repo (persona o agente) antes no tenía `npm test` ni un control automático en los PR. Ahora tiene:
- `npm test`, `npm run test:tipos`, `npm run verificar` y el flujo `Verificar`;
- los errores de las rutas, en general, ya dicen qué pasó sin filtrar datos de la base (`mensajeVisible`).

### Archivos revisados
- `package.json`, `tests/tsconfig.json`, `.github/workflows/*`;
- `src/lib/error-publico.ts`;
- las rutas con `request.json()`;
- los textos de error del agente, del tope y de los webhooks.

### Veredicto: APROBADO CON CAMBIOS

### Críticos

| # | Problema | Efecto | Estado |
|---|---|---|---|
| X-C1 | Sin `npm test` ni CI con tipos y pruebas (C12) | Los errores llegaban a main y se veían en producción | Arreglado (32370cbd) |

### Recomendaciones

| # | Problema | Estado |
|---|---|---|
| X-R1 | 7 rutas con `await request.json()` sin protección (B9): un JSON roto daba un 500 sin explicación | Arreglado: 400 «El pedido no trae un JSON válido.» (`notification-phones`, `agents/[area]`, `agent/process`, `contacts/[id]`, `contacts/[id]/appointments`, `studios`, `campaigns`) |
| X-R2 | Para correr las pruebas había que copiar un comando largo de `CLAUDE.md` | Arreglado: `npm test` |
| X-R3 | `CLAUDE.md` todavía muestra los comandos largos | Pendiente: `CLAUDE.md` es del dueño; sumar `npm test` y `npm run verificar` en la próxima vuelta de memoria |
| X-R4 | Textos de error con formas distintas entre rutas viejas (X2 de la mañana) | Pendiente: migrar de a poco a `respuestaErrorInterno` y `mensajeVisible` |

### Auditoría de mensajes de error

| Situación | Antes | Ahora |
|---|---|---|
| El agente pide SQL de una tabla con claves | Se ejecutaba | «Esa parte de la base es interna (usuarios o claves): no se consulta.» |
| El agente usa `table_to_xml` y similares | Se ejecutaba | «Esa función no está permitida en la consulta.» |
| La base rechaza el SQL del agente | Mensaje crudo (podía traer un teléfono) | «La base no aceptó la consulta: …» con datos tapados |
| No se puede medir el gasto (tarea de fondo) | Seguía sin tope | «No pude medir el gasto de Gemini: las tareas de fondo esperan hasta poder medirlo.» |
| No se puede medir el gasto (en vivo, después de 10/min) | Seguía sin tope | «No pude medir el gasto de Gemini y ya pasaron 10 respuestas sin medir en este minuto.» |
| «Reprocesar» falla | `No se pudo reprocesar: <error crudo de la base>` | `No se pudo reprocesar: <mensaje visible>`; el detalle queda en el registro |
| Cuerpo JSON roto en 7 rutas | 500 sin texto | 400 «El pedido no trae un JSON válido.» |
| El zip de `aplicar.yml` trae rutas fuera de la carpeta | Se descomprimía | «El zip trae rutas fuera de la carpeta: no se aplica.» |
| Error genérico | «No se pudo completar la operación. Probá de nuevo en un momento.» | Igual: correcto para la pantalla; el detalle va al registro con contexto (`[api] <ruta>`) |

### Recorrido del desarrollador
- **Primera vez:** `npm ci`, `npm run dev`; `npm run verificar` corre todo menos el build.
- **Todos los días:** `npm test` (unas 1 750 pruebas en segundos); en un PR, `Verificar` marca tipos, lint o pruebas rotos.
- **Fricción que queda:**
  - las pruebas que leen el código como texto fallan con cambios de forma (pasó con Jarvis en esta rama);
  - `npm test` baja `tsx` con `npx` la primera vez.

### Detalle del veredicto
- Calidad de los errores: BIEN.
- Valores por defecto: BIEN (por defecto, «fondo», el modo seguro).
- Teclado: no aplica (servidor).
- Descubrir funciones: A REVISAR (falta sumar los scripts nuevos a `CLAUDE.md`).
- Integración con el flujo de trabajo: BIEN.

## Pendiente (con motivo)

| Tema | Motivo |
|---|---|
| Aplicar 0706 (segunda barrera del SQL del agente) | Se aplica en producción: la aplican los dueños |
| Rol propio de solo lectura para el agente (barrera de verdad) | Necesita decisión y una migración con permisos |
| C11: tipos de la base y `as any` | Pedido: solo plan |
| Token de Meta en la URL | Pasarlo a encabezado no se puede probar sin mandar mensajes reales |
| Control de variables de entorno al arrancar | Cambio más grande (pantalla de Salud) |
| Unificar los 4 controles de CRON_SECRET | Mantenimiento sin riesgo; hoy todos comparan bien |
| Dos ejemplos de entorno | Decidir cuál queda antes de archivar el otro |
| Identificadores de modelo como valor por defecto (`api/agentes/ajuste/route.ts:31`, `experimento/acciones.ts:242`) | Llevarlos a `agentes/modelo.ts` en otra vuelta |
| `npm test` y `npm run verificar` en `CLAUDE.md` | Archivo del dueño: próxima vuelta de memoria |

## Qué no se pudo probar
- La migración 0706 no se aplicó. Solo se probaron sus expresiones con un SELECT.
- `Verificar` y `aplicar.yml` no corrieron en GitHub (no hay push).
- No hubo llamadas reales a Gemini, Meta ni Wasender, ni webhooks reales.
- El tope sin lectura se probó con la regla pura, no con la base caída.

## C11 · plan corto (sin rehacer)

1. `supabase gen types typescript` a `src/lib/supabase/tipos-base.ts`.
2. Pasar módulo por módulo: campañas, entrada, Wasender.
3. Después, una regla de lint que prohíba `as any` en `.from(...)`.
