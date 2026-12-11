# Etapa 7 · Migraciones

## 0700 · Claude en el panel (`supabase/migrations/0700_claude_chats.sql`)

- Crea `claude_chats` (chats de la pantalla Claude), `claude_mensajes` (mensajes de cada chat) y `claude_gasto` (una fila por llamada, con tokens y costo en USD).
- Crea la función `gasto_claude_resumen` (gasto del mes, solo clave de servicio).
- Es solo agregado: no cambia ni borra datos existentes. RLS activo, sin permisos para `anon` ni `authenticated`. Un disparador impide `DELETE` en las tres tablas.
- Repetible (`if not exists`, `create or replace`).
- Reversión sin perder datos: dejar de usar las tablas desde el código (quitar la clave de API de Claude en Vercel apaga Claude en todos lados). Si hiciera falta quitarlas, antes copiarlas a un respaldo.

## 0701 · Índices de velocidad de Hoy (`supabase/migrations/0701_indices_velocidad_hoy.sql`)

- Crea tres índices parciales concurrentes: `opportunities_caido_silencio_idx`, `opportunities_posible_captacion_idx` y `contacts_base_text_trgm_idx`.
- No borra ni cambia datos, y no agrega permisos.
- Se aplica sentencia por sentencia (`create index concurrently` no admite transacción), fuera del horario de campañas. Si una queda inválida, borrarla y volver a correrla.
- Reversión: `drop index concurrently if exists` de los tres índices. No afecta datos.


---

## Claude Code dentro del panel (rama p6/code)

### Etapa 7 · Migraciones

## 0702_claude_code.sql (no aplicada)

Depende de 0700. Solo agrega:

- `claude_code_sesiones` (rama, commit base, modelo, esfuerzo, estado activa/publicada/archivada, respaldo y fusión).
- `claude_code_mensajes` (texto, resumen de herramientas usadas, tokens y costo).
- `claude_gasto.code_sesion_id` (opcional) y el CHECK de `origen` con `code` además de los cuatro de antes (se reemplaza el CHECK; ninguna fila cambia).
- RLS activo, sin permisos para anon ni authenticated, solo la clave de servicio; DELETE prohibido con el disparador de 0700.

Repetible: `if not exists`, `drop constraint if exists` + `add constraint`.

### Aplicar

Lo hacen los dueños, en el editor SQL de Supabase o con la CLI, después de 0700. Comprobar después: `select count(*) from claude_code_sesiones;` devuelve 0 y un `insert` en `claude_gasto` con origen `code` se acepta.

### Revertir (sin perder datos)

Sacar `GITHUB_TOKEN_PANEL` de Vercel apaga el agente. Las tablas pueden quedar sin uso. El CHECK de origen puede volver a los cuatro valores solo si no hay filas con origen `code`.
