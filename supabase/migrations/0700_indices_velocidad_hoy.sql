-- 11/12 (velocidad de la primera entrada) · ANTES DE APLICAR: igual que la 0699. «supabase db push» la corre dentro
-- de una transacción y «create index concurrently» falla ahí: aplicarla A MANO, una sentencia por vez, en el editor
-- SQL de Supabase o con psql (sin begin), mejor fuera del horario de campañas. Después, registrarla en el historial
-- para que el push no la repita: «supabase migration repair --status applied 0700».
--
-- 0700 · Tres índices parciales para las listas y los conteos que se piden en cada primera entrada (Hoy, Chats,
-- Recuperar, Casos cerrados y el parte de Jarvis). Repetible (if not exists); no borra ni cambia datos; sin permisos
-- nuevos (la RLS no cambia y la clave pública sigue sin acceso).
--
-- Medido en producción el 11/12 (EXPLAIN ANALYZE de solo lectura, Jurídico, 14.044 oportunidades):
--
-- 1) opportunities_caido_silencio_idx: la lista de «Caídos» (destino de /recuperar → /descartados?grupo=caidos) filtra
--    followup_state = 'caido' y ordena por last_inbound_at desc. Hoy usa opportunities_rubro_capture_idx: lee y
--    descarta 13.700 filas para quedarse con 65 (362 ms con la base ocupada). Con este índice parcial (329 filas en
--    toda la tabla) la lista y su conteo salen del índice.
--
-- 2) opportunities_posible_captacion_idx: el conteo «Posible captación a revisar» (Hoy, Chats y Jarvis, en cada
--    entrada) filtra posible_captacion = true: hoy hay 0 filas así, pero el plan recorre 13.765 filas del rubro.
--    En pg_stat_statements: 918 llamadas, 70 ms de media y un máximo de 6,4 s. El índice parcial queda casi vacío.
--
-- 3) contacts_base_text_trgm_idx: la búsqueda de Chats (/api/inbox?q=) busca con ilike en nombre, teléfono y
--    base_text (texto de las columnas importadas). Nombre y teléfono ya tienen índice trigram; base_text no, así que
--    la búsqueda recorre las 5.670 conversaciones del perfil y el contacto de cada una (287 ms en el EXPLAIN; en
--    pg_stat_statements 365 ms de media y hasta 4,2 s). Con los tres índices trigram la base puede resolver el «or»
--    con un BitmapOr desde contactos. Hipótesis a confirmar con EXPLAIN (ANALYZE, BUFFERS) después de crearlo; si
--    el plan no lo usa, se puede borrar sin efecto en los datos. Necesita la extensión pg_trgm (ya está: la usan
--    contacts_nombre_trgm_idx y contacts_telefono_trgm_idx).
--
-- CÓMO APLICARLA:
--  - Correr CADA «create index concurrently» SOLA (no bloquea webhooks, bot ni envíos, pero no admite transacción).
--  - Si una se corta a mitad de camino queda un índice «invalid»: borrarlo con su «drop index concurrently» de abajo
--    y volver a correr la sentencia.
--
-- Para revertir (no afecta datos):
--   drop index concurrently if exists public.opportunities_caido_silencio_idx;
--   drop index concurrently if exists public.opportunities_posible_captacion_idx;
--   drop index concurrently if exists public.contacts_base_text_trgm_idx;

set lock_timeout = '5s';

create index concurrently if not exists opportunities_caido_silencio_idx
  on public.opportunities (rubro_id, last_inbound_at desc nulls last)
  where followup_state = 'caido';

create index concurrently if not exists opportunities_posible_captacion_idx
  on public.opportunities (rubro_id)
  where posible_captacion;

create index concurrently if not exists contacts_base_text_trgm_idx
  on public.contacts using gin (base_text gin_trgm_ops);
