-- Volumen parecido al de producción (26/12), con datos inventados. Para medir consultas, no para mirar pantallas.
--   LAB_DB=crm_volumen LAB_DIR=/var/lib/crm-lab-volumen bash tests/laboratorio/levantar.sh base
--   psql … -d crm_volumen -v ON_ERROR_STOP=1 -f tests/laboratorio/sembrar-volumen.sql
-- Completa hasta: contactos y oportunidades 25.917, chats 15.151, mensajes 21.232, destinatarios 24.429, eventos 43.622.
-- Supuestos (no se conocen los de producción): reparto entre negocios, 70 campañas y 2.400 detenciones vigentes.
\set ON_ERROR_STOP on
do $$ begin
  if current_database() <> 'crm_volumen' then raise exception 'Solo en crm_volumen (ahora: %)', current_database(); end if;
  if (select count(*) from public.contacts) > 5000 then raise exception 'El volumen ya está sembrado.'; end if;
end $$;
begin;
set local session_replication_role = replica; -- sin disparadores ni controles: solo volumen
select setseed(0.2612);

create temp table n_c on commit drop as
select gen_random_uuid() id, gen_random_uuid() opp, gen_random_uuid() conv, g,
       case when g % 100 < 48 then 'civil' when g % 100 < 58 then 'penal' when g % 100 < 78 then 'marketing' when g % 100 < 92 then 'coberturas_medicas' else 'agencia_0km' end area,
       now() - random() * interval '75 days' alta, random() r, random() q
  from generate_series(1, 25917 - (select count(*) from public.contacts)) g;
alter table n_c add rubro uuid;
update n_c set rubro = (select id from public.rubros where slug = case when area in ('civil', 'penal') then 'juridico' else area end);
create index on n_c (g);

insert into public.contacts (id, area, full_name, phone, source, status, rubro_id, created_at, updated_at, qualification_data, base_text)
select id, area::area_type, 'Persona Inventada ' || g, '54911' || lpad((60000000 + g)::text, 8, '0'), 'base_de_datos',
       case when r < .1 then 'en_conversacion' else 'nuevo' end::conversation_status, rubro, alta, alta,
       jsonb_build_object('origen', 'volumen', 'nota', repeat('x', 60)), 'dato inventado ' || repeat('base ', 12) from n_c;

insert into public.conversations (id, contact_id, channel_id, area, status, ai_enabled, last_message_at, created_at)
select conv, n.id, (select id from public.channels c where c.area = n.area::area_type and c.type = 'whatsapp' limit 1), area::area_type,
       case when r < .1 then 'en_conversacion' else 'nuevo' end::conversation_status, r > .02, alta + interval '1 day', alta
  from n_c n where g <= 15151 - (select count(*) from public.conversations);

insert into public.opportunities (id, rubro_id, area, contact_id, conversation_id, origin_source, contact_state, capture_state, captured_at, followup_state, attention_state, derivation_state, review_required, created_at, updated_at, last_inbound_at, interest_reason)
select opp, rubro, area::area_type, n.id, case when exists (select 1 from public.conversations c where c.id = n.conv) then n.conv end, 'base_de_datos',
       case when g > 15151 then 'sin_contactar' when r < .1 then 'respondio' when r < .93 then 'contactado_sin_respuesta' else 'error_contacto' end,
       case when g > 15151 then 'nuevo' when r < .012 then 'captado' when r < .1 then 'en_conversacion' when r < .3 then 'en_seguimiento' when r < .36 then 'perdido' else 'nuevo' end,
       case when g <= 15151 and r < .012 then alta + interval '1 day' end,
       case when g <= 15151 and r < .05 then 'activo' when g <= 15151 and r < .09 then 'caido' else 'ninguno' end,
       case when r < .01 then 'requiere_humano' else 'ia' end, case when g <= 15151 and r < .006 then 'derivado' else 'no_derivado' end,
       q < .01, alta, alta + interval '1 day', case when r < .1 then alta + interval '1 day' end, repeat('motivo inventado ', 6) from n_c n;

create temp table n_camp on commit drop as
select gen_random_uuid() id, i, (array['civil','civil','civil','penal','marketing','marketing','coberturas_medicas','agencia_0km'])[1 + i % 8] area from generate_series(1, 70) i;
insert into public.campaigns (id, area, name, channel_id, status, created_at, last_sent_at)
select id, area::area_type, 'Campaña inventada ' || i, (select c.id from public.channels c where c.area = n.area::area_type and c.type = 'whatsapp' limit 1), 'finalizada', now() - i * interval '1 day', now() - i * interval '1 day'
  from n_camp n;

-- Destinatarios: cada campaña toma gente de su negocio; las hay de 60 y de más de 1.000.
insert into public.campaign_contacts (campaign_id, contact_id, status, sent_at, responded_at, queued_at)
select camp, id, case when r < .1 then 'respondio' when r < .8 then 'entregado' when r < .9 then 'leido' when r < .95 then 'fallo' else 'pendiente' end::campaign_contact_status,
       case when r < .9 then alta end, case when r < .08 then alta + interval '3 hours' end, alta
  from (select c.id camp, p.id, p.r, p.alta, row_number() over (order by random()) o
          from n_camp c
          cross join lateral (select n.id, n.r, n.alta from n_c n where n.area = c.area and n.g <= 15500 order by md5(n.g::text || c.i) limit case when c.i % 9 = 0 then 1400 when c.i % 3 = 0 then 520 else 260 end) p) x
 where o <= 24429 - (select count(*) from public.campaign_contacts)
on conflict do nothing;

insert into public.messages (conversation_id, sender_type, direction, body, metadata, created_at, message_type, delivery_status, origin)
select n.conv, 'agente_ia', 'saliente', 'Mensaje inventado de campaña. ' || repeat('Texto de relleno. ', 12),
       jsonb_build_object('campaign_id', (select cc.campaign_id from public.campaign_contacts cc where cc.contact_id = n.id limit 1), 'relleno', repeat('m', 260)),
       n.alta, 'plantilla', 'entregado', 'inicio_campana'
  from n_c n where exists (select 1 from public.conversations c where c.id = n.conv);
insert into public.messages (conversation_id, sender_type, direction, body, metadata, created_at, message_type)
select conv, case when k % 2 = 0 then 'agente_ia' else 'prospecto' end::message_sender_type, case when k % 2 = 0 then 'saliente' else 'entrante' end::message_direction,
       'Respuesta inventada ' || k || repeat(' relleno', 10), jsonb_build_object('relleno', repeat('m', 120)), alta + k * interval '20 minutes', 'texto'
  from (select n.conv, n.alta, k, row_number() over (order by n.g, k) o from n_c n cross join generate_series(1, 6) k
         where n.r < .1 and exists (select 1 from public.conversations c where c.id = n.conv)) x
 where o <= greatest(0, 21232 - (select count(*) from public.messages));

insert into public.opportunity_events (opportunity_id, at, actor, dimension, from_value, to_value, reason, detail)
select n.opp, n.alta + k * interval '1 hour', 'sistema', (array['contacto','captacion','atencion'])[k], null, case when k = 3 then 'requiere_humano' else 'x' end, 'Motivo inventado ' || repeat('r', 40), jsonb_build_object('relleno', repeat('e', 80))
  from n_c n cross join generate_series(1, 3) k order by random()
 limit greatest(0, 43622 - (select count(*) from public.opportunity_events));

-- Detenciones: la mitad por persona y la mitad solo por teléfono (como quedan las bajas importadas).
insert into public.contact_detentions (rubro_id, contact_id, phone_normalized, motive, source, status, created_at)
select rubro, case when g % 2 = 0 then id end, public.normalize_phone_ar('54911' || lpad((60000000 + g)::text, 8, '0')),
       case when g % 7 = 0 then 'motivo_no_confirmado' else 'no_contacto' end, 'importacion', 'vigente', alta
  from n_c order by md5(g::text) limit greatest(0, 2400 - (select count(*) from public.contact_detentions));
commit;
vacuum (analyze);
