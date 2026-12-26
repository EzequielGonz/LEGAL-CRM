-- 0724 · Cifras del perfil y de cada campaña con mucho menos trabajo (26/12).
--
-- En producción `profile_metrics` y `campaign_metrics` son las dos consultas que más tiempo le llevan a la base, y
-- cuando está ocupada pasan el límite de 8 s. Devuelven exactamente lo mismo que antes; cambia cómo lo calculan:
--   · profile_metrics: recorre un índice chico en vez de todas las fichas, y las cuenta agrupadas.
--   · campaign_metrics: cruzaba cada persona con cada detención del rubro; ahora son dos cruces directos, por persona
--     y por teléfono. Lee los destinatarios y los mensajes una sola vez, y se planifica según el tamaño de la campaña.
-- `detained_contact_ids` no se toca: la usan los frenos de envío.
--
-- Repetible. No cambia ni borra datos. El panel anda igual sin aplicarla.
-- Crear los índices frena las escrituras de cada tabla un instante. Aplicarla UNA SENTENCIA POR LLAMADA, sin campañas
-- enviando ni bases cargándose. Antes, comparar md5(prosrc) de las dos funciones: campaign_metrics
-- a260ea316db711c14c689e7de5e1ab02 y profile_metrics 2b52808bafc63a0cfca81435339e8e4a (si no coinciden, la vuelta atrás
-- no repone lo que hay). Contar antes y después los contactos sin fila en opportunities: tiene que dar lo mismo. Al
-- final, vacuum (analyze) de public.contacts y de public.opportunities, cada uno solo.
-- Vuelta atrás: vuelta-atras/0724_cifras_livianas.sql

set lock_timeout = '5s';

-- Primero contacts y después opportunities: el mismo orden en que se da de alta a una persona. Al revés se cruzaban con
-- una carga de base, y la persona podía quedar sin ficha.
create index if not exists contacts_rubro_persona_idx
  on public.contacts (rubro_id, id);

create index if not exists opportunities_cifras_idx
  on public.opportunities (rubro_id, contact_state, capture_state, followup_state, attention_state, derivation_state, review_required);

create or replace function public.profile_metrics(p_rubro uuid)
returns jsonb
language sql
stable
set search_path to ''
as $function$
  with g as (
    select contact_state, capture_state, followup_state, attention_state, derivation_state, review_required, count(*) as n
      from public.opportunities
     where rubro_id = p_rubro
     group by contact_state, capture_state, followup_state, attention_state, derivation_state, review_required
  ),
  o as (
    select
      coalesce(sum(n), 0)::bigint as total,
      coalesce(sum(n) filter (where contact_state = 'sin_contactar'), 0)::bigint as sin_contactar,
      coalesce(sum(n) filter (where contact_state = 'contactado_sin_respuesta'), 0)::bigint as contactado_sin_respuesta,
      coalesce(sum(n) filter (where contact_state = 'respondio'), 0)::bigint as respondio,
      coalesce(sum(n) filter (where contact_state = 'error_contacto'), 0)::bigint as error_contacto,
      coalesce(sum(n) filter (where capture_state = 'nuevo'), 0)::bigint as nuevo,
      coalesce(sum(n) filter (where capture_state = 'en_conversacion'), 0)::bigint as en_conversacion,
      coalesce(sum(n) filter (where capture_state = 'en_seguimiento'), 0)::bigint as en_seguimiento,
      coalesce(sum(n) filter (where capture_state = 'captado'), 0)::bigint as captado,
      coalesce(sum(n) filter (where capture_state = 'perdido'), 0)::bigint as perdido,
      coalesce(sum(n) filter (where followup_state = 'activo'), 0)::bigint as f_activo,
      coalesce(sum(n) filter (where followup_state = 'completado'), 0)::bigint as f_completado,
      coalesce(sum(n) filter (where followup_state = 'caido'), 0)::bigint as f_caido,
      coalesce(sum(n) filter (where attention_state = 'ia'), 0)::bigint as a_ia,
      coalesce(sum(n) filter (where attention_state = 'requiere_humano'), 0)::bigint as a_requiere,
      coalesce(sum(n) filter (where attention_state = 'humano_en_curso'), 0)::bigint as a_humano,
      coalesce(sum(n) filter (where capture_state = 'captado' and derivation_state = 'derivado'), 0)::bigint as derivado,
      coalesce(sum(n) filter (where capture_state = 'captado' and derivation_state = 'no_derivado'), 0)::bigint as no_derivado,
      coalesce(sum(n) filter (where review_required), 0)::bigint as revision
    from g
  ),
  d as (
    select motive, count(*) n from public.contact_detentions
     where rubro_id = p_rubro and status = 'vigente' group by motive
  ),
  m as (
    select
      count(*) filter (where msg.direction = 'saliente') as enviados,
      count(*) filter (where msg.direction = 'entrante') as recibidos
    from public.contacts c
    join public.conversations cv on cv.contact_id = c.id
    join public.messages msg on msg.conversation_id = cv.id and msg.duplicate_of is null
    where c.rubro_id = p_rubro
  )
  select jsonb_build_object(
    'oportunidades', o.total,
    'contactos', (select count(*) from public.contacts where rubro_id = p_rubro),
    'contacto', jsonb_build_object('sin_contactar', o.sin_contactar, 'contactado_sin_respuesta', o.contactado_sin_respuesta, 'respondio', o.respondio, 'error_contacto', o.error_contacto),
    'captacion', jsonb_build_object('nuevo', o.nuevo, 'en_conversacion', o.en_conversacion, 'en_seguimiento', o.en_seguimiento, 'captado', o.captado, 'perdido', o.perdido),
    'seguimiento', jsonb_build_object('activo', o.f_activo, 'completado', o.f_completado, 'caido', o.f_caido),
    'atencion', jsonb_build_object('ia', o.a_ia, 'requiere_humano', o.a_requiere, 'humano_en_curso', o.a_humano),
    'derivacion', jsonb_build_object('derivado', o.derivado, 'no_derivado', o.no_derivado),
    'detenidos', coalesce((select sum(n) from d where motive <> 'motivo_no_confirmado'), 0)::bigint,
    'retenidos_revision', coalesce((select sum(n) from d where motive = 'motivo_no_confirmado'), 0)::bigint,
    'detenidos_por_motivo', coalesce((select jsonb_object_agg(motive, n) from d), '{}'::jsonb),
    'revision_pendiente', o.revision,
    'mensajes', jsonb_build_object('enviados', m.enviados, 'recibidos', m.recibidos),
    'citas', coalesce((select jsonb_object_agg(status, n) from (
      select a.status, count(*) n from public.appointments a
        join public.contacts c on c.id = a.contact_id
       where c.rubro_id = p_rubro group by a.status) y), '{}'::jsonb),
    'incidencias_abiertas', (select count(*) from public.incidences where rubro_id = p_rubro and status = 'abierta'),
    'calculado_en', now()
  )
  from o, m
$function$;

create or replace function public.campaign_metrics(p_campaign uuid)
returns jsonb
language plpgsql
stable
set search_path to ''
set plan_cache_mode to 'force_custom_plan' -- hay campañas de 10 y de más de 1.000: cada una con su plan
as $function$
declare
  v_ultimo timestamptz;
  v jsonb;
begin
  select c.last_sent_at into v_ultimo from public.campaigns c where c.id = p_campaign;
  if not found then return null; end if;

  with cc as materialized (
    select x.contact_id, x.status::text as status, x.sent_at, x.responded_at
      from public.campaign_contacts x where x.campaign_id = p_campaign
  ),
  -- Lo que escribió cada persona desde que le salió el envío.
  escribio as materialized (
    select cc.contact_id, count(*) as n
      from cc
      join public.conversations cv on cv.contact_id = cc.contact_id
      join public.messages m on m.conversation_id = cv.id
     where cc.sent_at is not null and m.direction = 'entrante' and m.duplicate_of is null and m.created_at >= cc.sent_at
     group by cc.contact_id
  ),
  -- «Salió»: Meta lo aceptó (tiene envío registrado). Un detenido que no se envió no cuenta; tampoco lo que está
  -- en envío o a revisar.
  t as (
    select count(*) as prospectos,
           count(*) filter (where cc.status = 'pendiente') as pendientes,
           count(*) filter (where cc.status = 'enviando') as en_envio,
           count(*) filter (where cc.status = 'revisar') as a_revisar,
           count(*) filter (where cc.status in ('enviado', 'entregado', 'leido', 'respondio') or (cc.status = 'opt_out' and cc.sent_at is not null)) as enviados,
           count(*) filter (where cc.status in ('entregado', 'leido', 'respondio')) as entregados,
           count(*) filter (where cc.status in ('leido', 'respondio')) as leidos,
           count(*) filter (where cc.status = 'fallo') as fallidos,
           count(*) filter (where (cc.status in ('respondio', 'opt_out') and cc.sent_at is not null) or cc.responded_at is not null or e.contact_id is not null) as responden,
           coalesce(sum(e.n), 0)::bigint as respuestas,
           max(cc.sent_at) as ultimo_envio,
           max(cc.responded_at) as ultima_respuesta
      from cc left join escribio e on e.contact_id = cc.contact_id
  ),
  o as (
    select distinct on (op.contact_id) op.contact_id, op.capture_state, op.followup_state
      from public.opportunities op
      join cc on cc.contact_id = op.contact_id
     order by op.contact_id, (op.campaign_id = p_campaign) desc nulls last, op.created_at desc
  ),
  s as (
    select count(*) filter (where followup_state = 'activo') as en_seguimiento,
           count(*) filter (where followup_state = 'caido') as caidos,
           count(*) filter (where capture_state = 'captado') as cierres
      from o
  ),
  -- La misma regla que `detained_contact_ids`: por persona o por teléfono, dentro de su rubro; manda la que bloquea y,
  -- si empatan, la más vieja.
  gente as materialized (
    select c.id, c.rubro_id, public.normalize_phone_ar(c.phone) as telefono
      from public.contacts c join cc on cc.contact_id = c.id
  ),
  detencion as (
    select distinct on (x.id) x.id, x.motive
      from (
        select g.id, d.motive, d.minor_reported, d.created_at
          from gente g join public.contact_detentions d on d.contact_id = g.id and d.rubro_id = g.rubro_id and d.status = 'vigente'
        union all
        select g.id, d.motive, d.minor_reported, d.created_at
          from gente g join public.contact_detentions d on d.phone_normalized = g.telefono and d.rubro_id = g.rubro_id and d.status = 'vigente'
      ) x
     order by x.id, (x.motive = 'no_contacto' or x.minor_reported) desc, x.created_at
  )
  select jsonb_build_object(
    'prospectos', t.prospectos,
    'pendientes', t.pendientes,
    'en_envio', t.en_envio,
    'a_revisar', t.a_revisar,
    'enviados', t.enviados,
    'entregados', t.entregados,
    'leidos', t.leidos,
    'fallidos', t.fallidos,
    'mensajes_enviados', (select count(*) from public.messages m
                           where m.direction = 'saliente' and m.duplicate_of is null
                             and m.metadata->>'campaign_id' = p_campaign::text),
    'respuestas', t.respuestas,
    'personas_responden', t.responden,
    'sin_respuesta', greatest(t.enviados - t.responden, 0),
    'en_seguimiento', s.en_seguimiento,
    'caidos', s.caidos,
    'cierres', s.cierres,
    'detenidos', (select count(*) from detencion where motive <> 'motivo_no_confirmado'),
    'actualizado', greatest(v_ultimo, t.ultimo_envio, t.ultima_respuesta),
    'calculado_en', now()
  ) into v
  from t, s;
  return v;
end
$function$;
