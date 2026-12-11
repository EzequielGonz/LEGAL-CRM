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
