-- 20/12 (ola 1, pista «Velocidad del servidor») · NO APLICADA. La aplica quien maneja las migraciones (orden del dueño).
--
-- 0719 · Un índice para la lista de Contactos en su orden por defecto («Actividad más reciente»).
-- Repetible (if not exists); no borra ni cambia datos; sin permisos nuevos (la RLS no cambia y la clave pública sigue
-- sin acceso). Sin «concurrently» para que corra dentro de la transacción de «supabase db push»: la tabla tiene unas
-- 23 mil filas y el índice se arma en menos de un segundo (bloquea solo escrituras en opportunities ese rato;
-- mejor fuera del horario de campañas).
--
-- Medido en producción el 20/12 (EXPLAIN ANALYZE de solo lectura, Jurídico, 15.676 oportunidades):
--   La lista pide `order by updated_at desc nulls last, id asc limit 50` (src/lib/contactos/servidor.ts). El índice
--   existente opportunities_rubro_updated_idx es (rubro_id, updated_at desc), o sea NULLS FIRST: no sirve para ese
--   orden, y la base recorre todo el rubro, lo une con contactos y ordena (Seq Scan + Hash Join + Sort, 199 ms con la
--   base tranquila; varias veces más con la base ocupada). updated_at es NOT NULL, así que «nulls last» no cambia
--   ninguna fila: con un índice en el mismo orden exacto la página sale del índice.
--   Después de crearlo, confirmar con EXPLAIN (ANALYZE, BUFFERS) que la lista usa el índice; si no lo usa, se puede
--   borrar sin efecto en los datos.
--
-- Revertir: drop index if exists public.opportunities_rubro_updated_lista_idx;

create index if not exists opportunities_rubro_updated_lista_idx
  on public.opportunities (rubro_id, updated_at desc nulls last, id);
