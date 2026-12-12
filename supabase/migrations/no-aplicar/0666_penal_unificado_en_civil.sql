-- NO APLICAR: orden 18 del 10/12.
-- Movida a supabase/migrations/no-aplicar/ el 11/12 para que ningún «db push» ni la base de pruebas la tomen.
-- ============================================================================================
-- El dueño decidió el 10/12 que en Meta queda una sola línea (la de Civil) y que su agente responde
-- también lo penal, pero que Penal NO se unifica ni se archiva en la base: sus datos, su vista, su
-- agente y sus horarios siguen. Esta migración hacía justamente lo contrario (archivaba la línea, el
-- agente, los canales y los horarios de Penal y pasaba a Civil lo marcado Penal), así que no se aplica.
-- Queda en el repo sin borrar (regla 9: nada importante se borra) como registro de la idea del 27/11.
-- El saber penal del agente de Civil vive en el código (src/lib/juridico/rama-penal.ts), sin migración.
-- ============================================================================================
-- 0666 · Penal se une a Civil: una sola línea y un solo bot de Jurídico (orden del 27/11; plan A4, 05/12).
-- SIN APLICAR: la aplica el dueño. Repetible sin error, en una transacción.
-- Sin borrados: lo de Penal se ARCHIVA con motivo (queda guardado, apagado y fuera de las pantallas).
-- Sin permisos nuevos: solo columnas nuevas en tablas que ya tienen RLS.
--
-- Qué hace:
-- 1) Columnas archived_at / archived_reason en profile_lines, channels, ai_agents y availability_rules.
-- 2) Archiva la línea WHATSAPP_PENAL, el agente de Penal (el prompt queda guardado), los canales de
--    Penal y sus horarios: apagados, con fecha y motivo.
-- 3) Desactiva (no borra) las asignaciones de plantillas de la línea de Penal.
-- 4) Pasa a Civil lo vivo marcado Penal. Contactos e identidades solo si no chocan con uno de Civil
--    ya existente (único por área y teléfono / identidad); los que chocan quedan como están (se siguen
--    viendo en Jurídico) y se cuentan en el registro. Sus conversaciones y oportunidades se quedan con
--    ellos (no se separan de su contacto) y se anotan en el registro para unirlas a mano.
--    Bases: si una de Penal tiene el mismo archivo que una de Civil no archivada (índice único), se
--    archiva con motivo y pasa a Civil archivada; las demás pasan a Civil. Campañas, citas, bloqueos
--    de agenda, avisos y envíos de la landing pasan a Civil.
--    06/12 (revisión de Ingeniería): una identidad pasa a Civil solo si su contacto ya es de Civil (si
--    no, el próximo mensaje por Civil resolvería a un contacto de Penal y mezclaría áreas); las que
--    quedan se anotan con su contacto. Las conversaciones que pasan a Civil dejan el canal de Penal
--    (archivado, desconectado) y toman el canal de Civil del mismo tipo; si eso choca con el único
--    (contact_id, channel_id), se quedan como están y se anotan para unirlas a mano.
-- 5) Deja los conteos en ops_change_log. El valor 'penal' queda en el tipo area_type (datos viejos).
--
-- Al 05/12 (lectura de la base): 1 agente, 4 canales y 10 horarios de Penal; 0 conversaciones,
-- contactos, oportunidades, campañas o bases marcadas Penal. La línea WHATSAPP_PENAL ya estaba inactiva.
--
-- Reversión (manual):
--   update public.profile_lines   set active = true,  archived_at = null, archived_reason = null where credential_key = 'WHATSAPP_PENAL';
--   update public.ai_agents       set active = true,  archived_at = null, archived_reason = null where area = 'penal';
--   update public.availability_rules set active = true, archived_at = null, archived_reason = null where area = 'penal';
--   update public.channels        set archived_at = null, archived_reason = null where area = 'penal';
--   (los canales vuelven a conectarse desde Meta; las filas que pasaron a Civil están en ops_change_log,
--    acción 'penal_a_civil', con sus ids: se vuelven con un update area = 'penal' where id in (...).
--    Las bases archivadas por archivo repetido: update imported_bases set archived_at = null,
--    archived_note = null, area = 'penal' where id in (<bases_archivadas_por_archivo_repetido_en_civil>).
--    Las conversaciones que cambiaron de canal: por cada {id, canal_anterior} de
--    'conversaciones_pasadas_al_canal_de_civil', update conversations set channel_id = canal_anterior where id = id.)

begin;

set local lock_timeout = '5s';

-- 1) Columnas de archivo.
alter table public.profile_lines      add column if not exists archived_at timestamptz;
alter table public.profile_lines      add column if not exists archived_reason text;
alter table public.channels           add column if not exists archived_at timestamptz;
alter table public.channels           add column if not exists archived_reason text;
alter table public.ai_agents          add column if not exists archived_at timestamptz;
alter table public.ai_agents          add column if not exists archived_reason text;
alter table public.availability_rules add column if not exists archived_at timestamptz;
alter table public.availability_rules add column if not exists archived_reason text;

do $$
declare
  motivo constant text := '27/11: Penal unificado en Civil (una sola línea y un solo bot de Jurídico)';
  n_linea int; n_agente int; n_canales int; n_horarios int; n_asign int;
  ids_conv uuid[]; ids_opp uuid[]; ids_camp uuid[]; ids_bases uuid[]; ids_cont uuid[]; ids_ident uuid[];
  ids_conv_quedan uuid[]; ids_opp_quedan uuid[]; ids_bases_archivadas uuid[];
  ids_conv_canal uuid[]; ids_conv_canal_choque uuid[]; ident_quedan jsonb; conv_canal_antes jsonb;
  n_cont_choque int; n_ident_choque int;
  n_citas int := 0; n_bloqueos int := 0; n_avisos int := 0; n_landing int := 0;
begin
  -- 2) Archivar.
  update public.profile_lines
     set active = false, archived_at = coalesce(archived_at, now()), archived_reason = coalesce(archived_reason, motivo)
   where (area::text = 'penal' or credential_key = 'WHATSAPP_PENAL') and archived_at is null;
  get diagnostics n_linea = row_count;

  update public.ai_agents
     set active = false, archived_at = coalesce(archived_at, now()), archived_reason = coalesce(archived_reason, motivo)
   where area::text = 'penal' and archived_at is null;
  get diagnostics n_agente = row_count;

  update public.channels
     set is_connected = false, archived_at = coalesce(archived_at, now()), archived_reason = coalesce(archived_reason, motivo)
   where area::text = 'penal' and archived_at is null;
  get diagnostics n_canales = row_count;

  update public.availability_rules
     set active = false, archived_at = coalesce(archived_at, now()), archived_reason = coalesce(archived_reason, motivo)
   where area::text = 'penal' and archived_at is null;
  get diagnostics n_horarios = row_count;

  -- 3) Asignaciones de plantillas de la línea de Penal: desactivadas, no borradas.
  update public.template_assignments ta
     set active = false, deactivated_at = coalesce(ta.deactivated_at, now()),
         note = coalesce(ta.note || ' · ', '') || motivo
    from public.profile_lines pl
   where pl.id = ta.line_id and pl.credential_key = 'WHATSAPP_PENAL' and ta.active;
  get diagnostics n_asign = row_count;

  -- 4) Lo vivo pasa a Civil. Primero los contactos: lo que cuelga de un contacto que queda en Penal
  --    (por choque de teléfono) se queda con él, para que conversación, oportunidad y contacto no
  --    queden en áreas distintas (06/12, revisión de Ingeniería).

  -- Contactos: solo si no hay ya uno de Civil con el mismo teléfono.
  with u as (
    update public.contacts c set area = 'civil'
     where c.area::text = 'penal'
       and (c.phone is null or not exists (
             select 1 from public.contacts x where x.area = 'civil' and x.phone = c.phone))
    returning c.id)
  select coalesce(array_agg(id), '{}') into ids_cont from u;
  select count(*) into n_cont_choque from public.contacts where area::text = 'penal';

  -- Identidades: solo si su contacto ya es de Civil (06/12) y no hay ya una de Civil con el mismo
  -- canal y usuario.
  with u as (
    update public.contact_identities i set area = 'civil'
     where i.area::text = 'penal'
       and exists (select 1 from public.contacts c where c.id = i.contact_id and c.area = 'civil')
       and not exists (
             select 1 from public.contact_identities x
              where x.area = 'civil' and x.channel_type = i.channel_type and x.external_user_id = i.external_user_id)
    returning i.id)
  select coalesce(array_agg(id), '{}') into ids_ident from u;
  select count(*) into n_ident_choque from public.contact_identities where area::text = 'penal';
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'contact_id', i.contact_id)), '[]'::jsonb)
    into ident_quedan from public.contact_identities i where i.area::text = 'penal';

  -- Conversaciones y oportunidades: pasan con su contacto. Las de un contacto que quedó en Penal
  -- no se mueven (se anotan en el registro para unirlas a mano).
  with u as (
    update public.conversations v set area = 'civil'
     where v.area::text = 'penal'
       and not exists (select 1 from public.contacts c where c.id = v.contact_id and c.area::text = 'penal')
    returning v.id)
  select coalesce(array_agg(id), '{}') into ids_conv from u;
  select coalesce(array_agg(id), '{}') into ids_conv_quedan from public.conversations where area::text = 'penal';

  -- Conversaciones de Civil que siguen colgadas de un canal de Penal (archivado y desconectado): pasan
  -- al canal de Civil del mismo tipo. Si ya hay una conversación del mismo contacto en ese canal
  -- (único contact_id, channel_id), no se toca y se anota para unirla a mano (06/12).
  with destino as (
    select v.id, v.contact_id, v.channel_id as anterior,
           (select ch2.id from public.channels ch2
             where ch2.area = 'civil' and ch2.type = ch.type and ch2.archived_at is null
             order by ch2.created_at limit 1) as nuevo
      from public.conversations v
      join public.channels ch on ch.id = v.channel_id
     where v.area = 'civil' and ch.area::text = 'penal'
  ), elegidas as (
    select d.*, row_number() over (partition by d.contact_id, d.nuevo order by d.id) as n
      from destino d
     where d.nuevo is not null
       and not exists (select 1 from public.conversations x where x.contact_id = d.contact_id and x.channel_id = d.nuevo)
  ), u as (
    update public.conversations v set channel_id = e.nuevo
      from elegidas e
     where v.id = e.id and e.n = 1
    returning v.id, e.anterior)
  select coalesce(array_agg(id), '{}'),
         coalesce(jsonb_agg(jsonb_build_object('id', id, 'canal_anterior', anterior)), '[]'::jsonb)
    into ids_conv_canal, conv_canal_antes from u;
  select coalesce(array_agg(v.id), '{}') into ids_conv_canal_choque
    from public.conversations v join public.channels ch on ch.id = v.channel_id
   where v.area = 'civil' and ch.area::text = 'penal';

  with u as (
    update public.opportunities o set area = 'civil'
     where o.area::text = 'penal'
       and not exists (select 1 from public.contacts c where c.id = o.contact_id and c.area::text = 'penal')
    returning o.id)
  select coalesce(array_agg(id), '{}') into ids_opp from u;
  select coalesce(array_agg(id), '{}') into ids_opp_quedan from public.opportunities where area::text = 'penal';

  with u as (update public.campaigns set area = 'civil' where area::text = 'penal' returning id)
  select coalesce(array_agg(id), '{}') into ids_camp from u;

  -- Bases: el índice único (area, file_fingerprint) de las no archivadas haría fallar todo si una
  -- base de Penal tiene el mismo archivo que una de Civil. Esas se archivan con motivo (no se
  -- borran: es el mismo archivo que ya está en Civil) y después pasan a Civil sin chocar.
  with u as (
    update public.imported_bases b
       set archived_at = now(),
           archived_note = coalesce(b.archived_note || ' · ', '') || motivo || ': mismo archivo que una base de Civil'
     where b.area::text = 'penal' and b.archived_at is null and b.file_fingerprint is not null
       and exists (select 1 from public.imported_bases x
                    where x.area = 'civil' and x.file_fingerprint = b.file_fingerprint and x.archived_at is null)
    returning b.id)
  select coalesce(array_agg(id), '{}') into ids_bases_archivadas from u;

  with u as (
    update public.imported_bases b set area = 'civil'
     where b.area::text = 'penal'
       and (b.archived_at is not null or b.file_fingerprint is null or not exists (
             select 1 from public.imported_bases x
              where x.area = 'civil' and x.file_fingerprint = b.file_fingerprint and x.archived_at is null))
    returning b.id)
  select coalesce(array_agg(id), '{}') into ids_bases from u;

  if to_regclass('public.appointments') is not null then
    update public.appointments set area = 'civil' where area::text = 'penal';
    get diagnostics n_citas = row_count;
  end if;
  if to_regclass('public.availability_blocks') is not null then
    update public.availability_blocks set area = 'civil' where area::text = 'penal';
    get diagnostics n_bloqueos = row_count;
  end if;
  if to_regclass('public.admin_notifications') is not null then
    update public.admin_notifications set area = 'civil' where area::text = 'penal';
    get diagnostics n_avisos = row_count;
  end if;
  if to_regclass('public.landing_submissions') is not null then
    update public.landing_submissions set area = 'civil' where area::text = 'penal';
    get diagnostics n_landing = row_count;
  end if;

  -- 5) Registro (solo si hubo algo que hacer: repetir la migración no duplica entradas vacías).
  if n_linea + n_agente + n_canales + n_horarios + n_asign + cardinality(ids_conv) + cardinality(ids_opp)
     + cardinality(ids_camp) + cardinality(ids_bases) + cardinality(ids_cont) + cardinality(ids_ident)
     + cardinality(ids_bases_archivadas) + cardinality(ids_conv_canal)
     + n_citas + n_bloqueos + n_avisos + n_landing > 0 then
    insert into public.ops_change_log (actor, action, target, before, after, note)
    values ('migracion_0666', 'penal_a_civil', 'area:penal',
            jsonb_build_object('area', 'penal'),
            jsonb_build_object(
              'archivadas', jsonb_build_object('lineas', n_linea, 'agentes', n_agente, 'canales', n_canales, 'horarios', n_horarios),
              'asignaciones_desactivadas', n_asign,
              'conversaciones', to_jsonb(ids_conv), 'oportunidades', to_jsonb(ids_opp),
              'campanas', to_jsonb(ids_camp), 'bases', to_jsonb(ids_bases),
              'contactos', to_jsonb(ids_cont), 'identidades', to_jsonb(ids_ident),
              'citas', n_citas, 'bloqueos', n_bloqueos, 'avisos', n_avisos, 'landing', n_landing,
              'contactos_que_quedan_en_penal_por_choque', n_cont_choque,
              'identidades_que_quedan_en_penal_por_choque', n_ident_choque,
              'bases_archivadas_por_archivo_repetido_en_civil', to_jsonb(ids_bases_archivadas),
              'conversaciones_que_quedan_en_penal_con_su_contacto', to_jsonb(ids_conv_quedan),
              'oportunidades_que_quedan_en_penal_con_su_contacto', to_jsonb(ids_opp_quedan),
              'identidades_que_quedan_en_penal_con_su_contacto', ident_quedan,
              'conversaciones_pasadas_al_canal_de_civil', conv_canal_antes,
              'conversaciones_con_canal_de_penal_para_unir_a_mano', to_jsonb(ids_conv_canal_choque)),
            motivo);
  end if;
end $$;

commit;
