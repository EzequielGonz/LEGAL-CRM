-- 11/12 (Dirección) · ANTES DE APLICAR: con cero campañas enviando (ninguna en «enviando»). «supabase db push»
-- la corre dentro de una transacción y falla, y deja la cadena a medio aplicar: aplicarla A MANO, una sentencia por
-- vez, en el editor SQL de Supabase o con psql (sin begin). Después, registrarla en el historial para que el push
-- no la repita: «supabase migration repair --status applied 0682». Ver docs/plan-0512/integracion.md.
-- 0682 · Índice de fallidos por campaña y fecha (06/12, revisión de Ingeniería; antes estaba en 0681).
-- Lo usa el cartel «Campaña con fallas · X no salieron» de Hoy, que cuenta solo los fallidos de esa campaña en 24 h.
-- Solo agrega un índice; repetible (if not exists); no borra ni cambia datos.
--
-- CÓMO APLICARLA (importante):
--  - «create index concurrently» no bloquea las escrituras de public.messages (webhooks entrantes, respuestas del
--    bot, envíos de campañas), pero no puede correr dentro de una transacción.
--  - Correr esta sentencia SOLA en el editor SQL de Supabase (no junto con otras migraciones) o con psql.
--    Si «supabase db push» la rechaza con «cannot run inside a transaction block», aplicarla así, a mano.
--  - Mejor fuera del horario de campañas: el índice recorre toda la tabla y tarda más que uno común.
--  - Si se corta a mitad de camino queda un índice «invalid»: borrarlo con
--    «drop index concurrently if exists public.messages_campaign_fallidos_idx;» y volver a correr esta.
--
-- Para revertir: drop index concurrently if exists public.messages_campaign_fallidos_idx; (no afecta datos).

create index concurrently if not exists messages_campaign_fallidos_idx
  on public.messages ((metadata->>'campaign_id'), created_at)
  where direction = 'saliente' and delivery_status = 'fallido' and (metadata->>'campaign_id') is not null;
