-- Vuelta atrás de 0724_cifras_livianas.sql: repone las dos funciones tal como estaban y saca los índices nuevos.
-- No toca ningún dato. Se puede correr más de una vez.
-- UNA SENTENCIA POR LLAMADA. Con las dos funciones ya se volvió atrás: los índices no molestan y se pueden sacar después,
-- con calma y sin campañas enviando (sacarlos frena la tabla entera un instante).
set lock_timeout = '3s';

CREATE OR REPLACE FUNCTION public.campaign_metrics(p_campaign uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with camp as (
    select c.id, c.area, c.last_sent_at from public.campaigns c where c.id = p_campaign
  ),
  cc as (
    select x.* from public.campaign_contacts x where x.campaign_id = p_campaign
  ),
  o as (
    select distinct on (op.contact_id) op.contact_id, op.capture_state, op.followup_state, op.contact_state
      from public.opportunities op
      join cc on cc.contact_id = op.contact_id
     order by op.contact_id, (op.campaign_id = p_campaign) desc nulls last, op.created_at desc
  ),
  conv as (
    select cv.id, cv.contact_id from public.conversations cv
      join cc on cc.contact_id = cv.contact_id
  ),
  salientes as (
    select count(*) n from public.messages m
     where m.direction = 'saliente' and m.duplicate_of is null
       and m.metadata->>'campaign_id' = p_campaign::text
  ),
  entrantes as (
    select count(*) n from public.messages m
      join conv on conv.id = m.conversation_id
      join cc on cc.contact_id = conv.contact_id
     where m.direction = 'entrante' and m.duplicate_of is null
       and cc.sent_at is not null and m.created_at >= cc.sent_at
  ),
  resp as (
    select count(*) n from cc
     where cc.status in ('respondio', 'opt_out') and (cc.sent_at is not null or cc.responded_at is not null)
        or cc.responded_at is not null
        or (cc.sent_at is not null and exists (
              select 1 from public.conversations cv
                join public.messages m on m.conversation_id = cv.id
               where cv.contact_id = cc.contact_id and m.direction = 'entrante'
                 and m.duplicate_of is null and m.created_at >= cc.sent_at))
  ),
  -- Salió: Meta lo aceptó (tiene envío registrado). Un detenido que no se
  -- envió no cuenta; tampoco lo que está en envío o a revisar.
  env as (
    select count(*) n from cc
     where cc.status::text in ('enviado', 'entregado', 'leido', 'respondio')
        or (cc.status::text = 'opt_out' and cc.sent_at is not null)
  )
  select case when not exists (select 1 from camp) then null else jsonb_build_object(
    'prospectos', (select count(*) from cc),
    'pendientes', (select count(*) from cc where status::text = 'pendiente'),
    'en_envio', (select count(*) from cc where status::text = 'enviando'),
    'a_revisar', (select count(*) from cc where status::text = 'revisar'),
    'enviados', (select n from env),
    'entregados', (select count(*) from cc where status::text in ('entregado', 'leido', 'respondio')),
    'leidos', (select count(*) from cc where status::text in ('leido', 'respondio')),
    'fallidos', (select count(*) from cc where status::text = 'fallo'),
    'mensajes_enviados', (select n from salientes),
    'respuestas', (select n from entrantes),
    'personas_responden', (select n from resp),
    'sin_respuesta', greatest((select n from env) - (select n from resp), 0),
    'en_seguimiento', (select count(*) from o where followup_state = 'activo'),
    'caidos', (select count(*) from o where followup_state = 'caido'),
    'cierres', (select count(*) from o where capture_state = 'captado'),
    'detenidos', (select count(*) from public.detained_contact_ids(array(select contact_id from cc)) dd
                  where dd.motive <> 'motivo_no_confirmado'),
    'actualizado', greatest((select last_sent_at from camp), (select max(sent_at) from cc), (select max(responded_at) from cc)),
    'calculado_en', now()
  ) end
$function$
;
CREATE OR REPLACE FUNCTION public.profile_metrics(p_rubro uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with o as (
    select
      count(*) as total,
      count(*) filter (where contact_state = 'sin_contactar') as sin_contactar,
      count(*) filter (where contact_state = 'contactado_sin_respuesta') as contactado_sin_respuesta,
      count(*) filter (where contact_state = 'respondio') as respondio,
      count(*) filter (where contact_state = 'error_contacto') as error_contacto,
      count(*) filter (where capture_state = 'nuevo') as nuevo,
      count(*) filter (where capture_state = 'en_conversacion') as en_conversacion,
      count(*) filter (where capture_state = 'en_seguimiento') as en_seguimiento,
      count(*) filter (where capture_state = 'captado') as captado,
      count(*) filter (where capture_state = 'perdido') as perdido,
      count(*) filter (where followup_state = 'activo') as f_activo,
      count(*) filter (where followup_state = 'completado') as f_completado,
      count(*) filter (where followup_state = 'caido') as f_caido,
      count(*) filter (where attention_state = 'ia') as a_ia,
      count(*) filter (where attention_state = 'requiere_humano') as a_requiere,
      count(*) filter (where attention_state = 'humano_en_curso') as a_humano,
      count(*) filter (where capture_state = 'captado' and derivation_state = 'derivado') as derivado,
      count(*) filter (where capture_state = 'captado' and derivation_state = 'no_derivado') as no_derivado,
      count(*) filter (where review_required) as revision
    from public.opportunities where rubro_id = p_rubro
  ),
  d as (
    select motive, count(*) n from public.contact_detentions
     where rubro_id = p_rubro and status = 'vigente' group by motive
  ),
  m as (
    select
      count(*) filter (where msg.direction = 'saliente') as enviados,
      count(*) filter (where msg.direction = 'entrante') as recibidos
    from public.messages msg
    where msg.duplicate_of is null
      and msg.conversation_id in (
        select cv.id from public.conversations cv
          join public.contacts c on c.id = cv.contact_id
         where c.rubro_id = p_rubro
      )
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
$function$
;

drop index if exists public.opportunities_cifras_idx;
drop index if exists public.contacts_rubro_persona_idx;
