-- 11/12 (Dirección) · ANTES DE APLICAR: con cero campañas enviando (ninguna en «enviando»). «supabase db push»
-- la corre dentro de una transacción y falla, y deja la cadena a medio aplicar: aplicarla A MANO, una sentencia por
-- vez, en el editor SQL de Supabase o con psql (sin begin). Después, registrarla en el historial para que el push
-- no la repita: «supabase migration repair --status applied 0695». Ver docs/plan-0512/integracion.md.
-- 0695 · pg_trgm: comprobar primero en qué esquema está la extensión:
--   select n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pg_trgm';
-- Si dice «public», cambiar «extensions.gin_trgm_ops» por «public.gin_trgm_ops» en los índices (el «create
-- extension … with schema extensions» no la mueve si ya existe en public).
-- 0695 · Búsqueda Ctrl+K (B1, 10/12): índices de trigramas para buscar contactos por nombre o teléfono.
-- OPCIONAL: el código funciona igual sin esta migración (la paleta busca con «ilike» acotado por rubro y con
-- tope de 10 filas). Sirve para que la búsqueda siga rápida cuando la tabla de contactos crece.
-- Repetible (if not exists); no borra ni cambia datos; no toca la RLS ni da permisos a la clave pública.
--
-- Qué hace:
--  1) Habilita la extensión pg_trgm en el esquema «extensions» (en Supabase ya viene disponible).
--  2) contacts_nombre_trgm_idx y contacts_telefono_trgm_idx: índices GIN que aceleran «ilike '%texto%'»
--     sobre contacts.full_name y contacts.phone (los usan /api/buscar y el buscador de Contactos).
--
-- CÓMO APLICARLA:
--  - «create index concurrently» no bloquea las escrituras, pero no corre dentro de una transacción: correr
--    CADA sentencia SOLA en el editor SQL de Supabase o con psql.
--  - Con cero campañas enviando y fuera del horario de campañas (leer antes: select count(*) from campaigns
--    where status = 'en_curso';).
--  - Comprobar antes y después con EXPLAIN (ANALYZE, BUFFERS) de una búsqueda por nombre; si el plan no usa el
--    índice, se puede revertir sin efecto en los datos.
--  - Si una se corta a mitad de camino queda un índice «invalid»: borrarlo con el «drop index concurrently» de
--    abajo y volver a correr la sentencia.
--
-- Para revertir (no afecta datos; la extensión se deja, no molesta):
--   drop index concurrently if exists public.contacts_nombre_trgm_idx;
--   drop index concurrently if exists public.contacts_telefono_trgm_idx;

set lock_timeout = '5s';
create extension if not exists pg_trgm with schema extensions;

create index concurrently if not exists contacts_nombre_trgm_idx
  on public.contacts using gin (full_name extensions.gin_trgm_ops);

create index concurrently if not exists contacts_telefono_trgm_idx
  on public.contacts using gin (phone extensions.gin_trgm_ops);
