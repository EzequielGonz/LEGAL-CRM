-- 0667 · Conversaciones de Civil sin línea registrada: se les pone la línea de Civil (05/12, plan A4).
-- SIN APLICAR: la aplica el dueño. OPCIONAL y separada de la 0666 para poder saltearla.
-- Repetible sin error. Sin borrados. Sin permisos nuevos.
--
-- Al 05/12 hay 1.696 conversaciones de Civil sin line_id. De ellas, 86 son de Wasender (tienen
-- wasender_line_id) y NO se tocan: Meta y Wasender van separados. Las otras 1.610 son del canal de
-- WhatsApp de Civil, el mismo de la línea WHATSAPP_CIVIL: se les carga esa línea para que la
-- bandeja y los envíos sepan por dónde salen.
--
-- Reversión (manual): los ids quedan en ops_change_log (acción 'civil_line_id'):
--   update public.conversations set line_id = null where id in (<ids del registro>);

begin;

set local lock_timeout = '5s';

do $$
declare
  linea uuid;
  canal uuid;
  ids uuid[];
begin
  select id, channel_id into linea, canal
    from public.profile_lines
   where credential_key = 'WHATSAPP_CIVIL' and active
   order by created_at
   limit 1;
  if linea is null or canal is null then
    raise notice '0667: no hay línea WHATSAPP_CIVIL activa con canal: no se hace nada';
    return;
  end if;

  with u as (
    update public.conversations c
       set line_id = linea
     where c.area = 'civil'
       and c.line_id is null
       and c.wasender_line_id is null
       and c.channel_id = canal
    returning c.id)
  select coalesce(array_agg(id), '{}') into ids from u;

  if cardinality(ids) > 0 then
    insert into public.ops_change_log (actor, action, target, before, after, note)
    values ('migracion_0667', 'civil_line_id', 'profile_lines:' || linea,
            jsonb_build_object('line_id', null),
            jsonb_build_object('line_id', linea, 'conversaciones', to_jsonb(ids)),
            'Plan A4 (05/12): conversaciones de Meta de Civil sin línea registrada');
  end if;
end $$;

commit;
