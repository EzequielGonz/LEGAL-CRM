# Auditoría de noche · B · Servidor (11/12)

Rama `p7/servidor`. Base de comparación: la auditoría de la mañana sobre 48a5931 (`reviews/full-audit/B-servidor.md`).
Estado: **a medias** (el orquestador cortó la sesión). Este informe dice qué quedó hecho y qué sigue, para que otro agente continúe.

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

**N1 · La consulta SQL del agente Claude se puede saltear** (`src/lib/claude/agente/reglas.ts:233-260` y la función `claude_agente_sql_lectura` de 0704, aplicada en producción):
- los identificadores entre comillas (`"vault".decrypted_secrets`) esquivan el filtro de esquemas;
- funciones que ejecutan SQL desde un texto (`table_to_xml('vault.decrypted_secrets',…)`, `query_to_xml`, `ts_stat`, `ts_rewrite`) esquivan todo, porque los textos se borran antes de revisar;
- la función corre con la clave de servicio, que puede leer `vault.decrypted_secrets` y `public.access_pin` (comprobado con SELECT de lectura);
- el tapado es por nombre de columna, y un alias lo esquiva.

Plan (pendiente):
- validador: sacar comillas dobles, revisar esquemas y tablas sensibles sobre el texto entero (con literales), prohibir `*_to_xml*`, `*xmlschema*`, `query_to_*`, `cursor_to_*`, `ts_stat`, `ts_rewrite`, `U&"…"`, `pg_settings`, `pg_stat_activity`, `pg_largeobject`;
- tablas bloqueadas: `access_pin`, `push_subscriptions`, `search_console_connections`, `wasender_lineas`, `claude_agente_config`;
- tapar columnas secretas (`esColumnaSecreta`: pin_hash, secret, api_key, p256dh, auth, refresh_token, cifrad*, credencial*, claim/ack/lock_token);
- migración `0706` (sin aplicar) con las mismas barreras en la función de la base.
- Más fuerte, para después: un rol `claude_lectura` con `grant select` sin las tablas sensibles y `set local role` dentro de la función.

## Pendiente (en orden)

2. N1: validador, tapado, prueba y migración 0706.
6. Baratas:
   - `marketing/analysis.ts:413` sin el identificador de modelo escrito (usar `identificadorModelo()`);
   - `herramientas-servidor.ts` sin devolver el error crudo de la base al agente;
   - un `autorizadoPorCron` común para las 4 copias del control de CRON_SECRET.
7. Correr las cuatro miradas (`audit-suite:*`) y completar este informe con sus secciones.
8. Los 5 controles.

## C11 · plan corto (sin rehacer)

1. `supabase gen types typescript` a `src/lib/supabase/tipos-base.ts`.
2. Pasar módulo por módulo: campañas, entrada, Wasender.
3. Después, una regla de lint que prohíba `as any` en `.from(...)`.
