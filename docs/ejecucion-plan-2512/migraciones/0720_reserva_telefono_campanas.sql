-- 25/12 (etapa 1B, motor de campañas) · NO APLICADA. La aplica quien maneja las migraciones (orden del dueño).
--
-- 0720 · Un teléfono, una sola campaña a la vez.
-- La reserva de 0116 es por fila: dos campañas pueden tomar al mismo tiempo el mismo número. Esta función agrega un
-- segundo paso: con un candado por teléfono normalizado, una sola fila lo reserva y la otra recibe «conflicto».
--   * Vale entre todas las campañas, también entre Civil y Penal, que comparten línea y pueden tener dos fichas de la
--     misma persona. El nombre de la otra campaña solo se devuelve si es del mismo perfil.
--   * La reserva vence sola a los p_segundos. Un envío incierto (no se sabe si salió) la mantiene hasta que alguien lo
--     resuelva. Lo que seguro no salió (pendiente, rechazado, frenado) no la ocupa.
--   * Si el envío que ocupa el teléfono se cortó hace más de 10 minutos, pasa a «revisar» para que alguien lo resuelva.
-- No reemplaza ninguna función existente ni toca datos al aplicarla: hasta que el código la llame, nada cambia. Las filas anteriores
-- quedan sin teléfono reservado, así que ningún lote viejo bloquea ni se reactiva.
-- Repetible; sin borrados. campaign_contacts ya tiene RLS; la función queda solo para la clave de servicio.
--
-- Revertir: drop function if exists public.campaign_reserve_phone(uuid, uuid, integer);
--   El código sigue andando como antes. Las dos columnas y el índice pueden quedar: sin la función no se usan.

set lock_timeout = '5s';

alter table public.campaign_contacts add column if not exists telefono_reservado text;
alter table public.campaign_contacts add column if not exists telefono_reservado_at timestamptz;

create index if not exists campaign_contacts_telefono_reservado_idx
  on public.campaign_contacts (telefono_reservado) where telefono_reservado is not null;

create or replace function public.campaign_reserve_phone(p_campaign_contact uuid, p_token uuid, p_segundos integer default 600)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_campana uuid;
  v_rubro uuid;
  v_tel text;
  v_otra record;
  v_desde timestamptz := clock_timestamp() - make_interval(secs => greatest(p_segundos, 0));
begin
  -- Solo quien tiene la reserva de la fila, y antes de empezar el envío.
  select cc.campaign_id, c.rubro_id,
         coalesce(public.normalize_phone_ar(c.phone), nullif(regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g'), ''))
    into v_campana, v_rubro, v_tel
    from public.campaign_contacts cc
    join public.contacts c on c.id = cc.contact_id
   where cc.id = p_campaign_contact and cc.claim_token = p_token
     and cc.status::text = 'enviando' and cc.send_started_at is null
     for update of cc;
  if not found then return jsonb_build_object('resultado', 'reserva_perdida'); end if;
  if v_tel is null then return jsonb_build_object('resultado', 'ok'); end if;

  -- Candado por teléfono hasta el final de la transacción: el segundo espera y ve lo que dejó el primero.
  perform pg_advisory_xact_lock(hashtextextended('campana_telefono:' || v_tel, 0));

  -- Un envío de este mismo teléfono que se cortó a mitad de camino pasa a «revisar», igual que en campaign_recover_stale
  -- (0116). Aquella solo corre en campañas en curso: con la otra pausada, la fila quedaba «enviando» sin forma de
  -- resolverla y el teléfono trabado para siempre. No vuelve a la cola ni envía nada.
  update public.campaign_contacts
     set status = 'revisar', claim_token = null, send_uncertain = true,
         review_reason = 'La ejecución se cortó después de empezar el envío: no se sabe si el mensaje salió. No se reenvía solo.'
   where telefono_reservado = v_tel and id <> p_campaign_contact
     and status::text = 'enviando' and send_started_at is not null
     and telefono_reservado_at >= claimed_at
     and telefono_reservado_at <= least(v_desde, clock_timestamp() - interval '10 minutes');

  select cc.campaign_id, k.name, c.rubro_id,
         (cc.status::text = 'revisar' or (cc.status::text = 'enviando' and cc.telefono_reservado_at <= v_desde)) as incierto
    into v_otra
    from public.campaign_contacts cc
    join public.contacts c on c.id = cc.contact_id
    join public.campaigns k on k.id = cc.campaign_id
   where cc.telefono_reservado = v_tel
     and cc.id <> p_campaign_contact
     and (
       -- En envío ahora (la marca es de esta reserva, no de un intento anterior). Si ya empezó el envío, no vence.
       (cc.status::text = 'enviando' and cc.telefono_reservado_at >= cc.claimed_at
         and (cc.send_started_at is not null or cc.telefono_reservado_at > v_desde))
       -- Salió recién.
       or (cc.telefono_reservado_at > v_desde
           and (cc.status::text in ('enviado', 'entregado', 'leido', 'respondio')
                or (cc.status::text = 'opt_out' and cc.sent_at is not null)))
       -- No se sabe si salió: ocupa hasta que una persona lo resuelva.
       or (cc.status::text = 'revisar' and cc.send_uncertain)
     )
   order by incierto desc, cc.telefono_reservado_at desc
   limit 1;

  if found then
    update public.campaign_contacts set telefono_reservado = null, telefono_reservado_at = null where id = p_campaign_contact;
    return jsonb_build_object(
      'resultado', 'conflicto',
      'misma_campana', v_otra.campaign_id = v_campana,
      'campana', case when v_otra.rubro_id = v_rubro then v_otra.name end,
      'incierto', v_otra.incierto);
  end if;

  update public.campaign_contacts
     set telefono_reservado = v_tel, telefono_reservado_at = clock_timestamp()
   where id = p_campaign_contact;
  return jsonb_build_object('resultado', 'ok');
end $$;

revoke all on function public.campaign_reserve_phone(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.campaign_reserve_phone(uuid, uuid, integer) to service_role;
