-- 0681 · Índices para que «Hoy», Salud y Resultados respondan en menos de 3 s (05/12, plan A7).
-- Solo agrega índices; repetible (if not exists); no borra ni cambia datos.
--
-- 1) Cifras de la semana (Hoy y Resultados): captados y derivados por fecha dentro de un perfil.
--    Antes se recorrían todas las oportunidades del perfil para contar las de la semana.
-- 2) Fallidos de una campaña en 24 h (el cartel «Campaña con fallas» de Hoy cuenta solo los suyos):
--    se apoya en el índice por campaña de 0609 y suma la fecha.
-- 3) «Esperan respuesta»: la lista de quienes pidieron una persona, por perfil.
--
-- Para revertir: drop index concurrently if exists <nombre>; (no afecta datos).
-- Nota: create index sin concurrently bloquea escrituras de la tabla mientras se crea; con
-- las tablas actuales tarda segundos. Si crece, crear a mano con «concurrently» fuera de una transacción.

set lock_timeout = '5s';

create index if not exists opportunities_rubro_captured_at_idx
  on public.opportunities (rubro_id, captured_at)
  where capture_state = 'captado';

create index if not exists opportunities_rubro_derived_at_idx
  on public.opportunities (rubro_id, derived_at)
  where derivation_state = 'derivado';

create index if not exists opportunities_rubro_requiere_humano_idx
  on public.opportunities (rubro_id, last_inbound_at)
  where attention_state = 'requiere_humano';

create index if not exists messages_campaign_fallidos_idx
  on public.messages ((metadata->>'campaign_id'), created_at)
  where direction = 'saliente' and delivery_status = 'fallido' and (metadata->>'campaign_id') is not null;
