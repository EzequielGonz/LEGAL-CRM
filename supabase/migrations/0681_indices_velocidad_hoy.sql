-- 11/12 (Dirección) · ANTES DE APLICAR: con cero campañas enviando (ninguna en «enviando»). «supabase db push»
-- la corre dentro de una transacción y falla, y deja la cadena a medio aplicar: aplicarla A MANO, una sentencia por
-- vez, en el editor SQL de Supabase o con psql (sin begin). Después, registrarla en el historial para que el push
-- no la repita: «supabase migration repair --status applied 0681». Ver docs/plan-0512/integracion.md.
-- 0681 · Índices para que «Hoy», Salud y Resultados respondan en menos de 3 s (05/12, plan A7).
-- Solo agrega índices; repetible (if not exists); no borra ni cambia datos.
--
-- 1) Cifras de la semana (Hoy y Resultados): captados y derivados por fecha dentro de un perfil.
--    Antes se recorrían todas las oportunidades del perfil para contar las de la semana.
-- 2) «Esperan respuesta»: la lista de quienes pidieron una persona, por perfil.
--
-- 06/12 (revisión de Ingeniería): el índice de fallidos por campaña sobre public.messages salió de acá y pasó a
-- 0682_indice_fallidos_campana.sql, con «create index concurrently» y fuera de una transacción: messages es una
-- tabla grande con escrituras de webhooks y envíos, y un índice común bloquearía esas escrituras mientras se arma.
--
-- Para revertir: drop index concurrently if exists <nombre>; (no afecta datos).
-- Nota: estos índices son sobre public.opportunities (miles de filas, pocas escrituras por minuto): un índice
-- común tarda segundos. lock_timeout solo limita la espera para tomar el bloqueo, no lo que dura después.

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
