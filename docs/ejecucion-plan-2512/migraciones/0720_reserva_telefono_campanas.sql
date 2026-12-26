-- 25/12 (etapa 1B, motor de envíos) · NO APLICADA. La aplica quien maneja las migraciones (orden del dueño).
--
-- 0720 · Un teléfono, un solo envío automático a la vez.
-- Una sola reserva para campañas, contactos 2 y 3, recontacto y segundo intento, por Meta y por Wasender. Las respuestas
-- del bot y lo que escribe una persona no pasan por acá.
--   * `envio_reservas` tiene una fila por teléfono normalizado: quién lo tomó y cuándo. No guarda el estado: se lee del
--     envío que la tomó, así que si no salió nada queda libre sola (vuelve a la cola, rechazado, frenado, cancelado).
--   * La reserva vence a los p_segundos. Un envío incierto (no se sabe si salió) la mantiene hasta que alguien lo
--     resuelva: campaña y seguimiento, desde su revisión; segundo intento y recontacto, cuando en ese chat escribe la
--     persona o alguien del equipo.
--   * El que pierde no se cierra: la campaña lo deja pendiente hasta `diferido_hasta`.
--   * `envio_estado_reservas` dice cómo está cada reserva sin cambiar nada. Es la única regla: la usan `envio_reservar`
--     y la vista previa de campañas («Antes de lanzar»).
--   * `campaign_finish_send` (0116): lo que se cierra «a revisar» sin haber empezado el envío tampoco suma un intento.
--   * Con p_limite, además cuenta el tope diario de la línea sumando lo que está saliendo en ese momento, para que dos
--     campañas a la vez no lo pasen.
--   * Candados: primero el de la línea y después el del teléfono, siempre en ese orden y solo dentro de esta función.
--     Se sueltan al terminar; no se cruzan con el del recontacto (0640), que va en otra transacción.
-- Límite conocido (previo a esta migración): un mismo número del interior cargado con y sin el «15» puede normalizarse
-- distinto y contar como dos teléfonos. Se resuelve aparte: el normalizador también lo usan las detenciones.
-- No toca ninguna fila al aplicarla: hasta que el código la llame, nada cambia. No mira los lotes viejos.
-- Repetible; sin borrados. Tabla con RLS; todo queda solo para la clave de servicio.
--
-- Revertir: drop function if exists public.envio_reservar(text, uuid, uuid, integer, uuid, text, integer, timestamptz);
--   drop function if exists public.envio_estado_reservas(text[], integer);
--   y volver a crear `campaign_claim_next` y `campaign_finish_send` como están en 0116. El código sigue andando como
--   antes. La tabla y la columna pueden quedar: sin la función no se usan.

set lock_timeout = '5s';

alter table public.campaign_contacts add column if not exists diferido_hasta timestamptz;

create table if not exists public.envio_reservas (
  telefono text primary key,
  origen text not null check (origen in ('campana', 'seguimiento', 'segundo_intento', 'recontacto')),
  -- campaign_contacts, followup_tasks, wasender_segundos_intentos o el mensaje del bot, según `origen`.
  referencia uuid not null,
  reservado_at timestamptz not null default clock_timestamp()
);
create index if not exists envio_reservas_referencia_idx on public.envio_reservas (referencia);
alter table public.envio_reservas enable row level security;
revoke all on public.envio_reservas from public, anon, authenticated;
grant select, insert, update on public.envio_reservas to service_role;

-- La cola de 0116, salteando a quien quedó diferido. Cumplida la espera va detrás de quienes nunca se difirieron (el que
-- se difirió hace más, primero): así muchos diferidos al frente no traban al resto. Sin diferidos, el orden no cambia.
create or replace function public.campaign_claim_next(p_campaign uuid, p_token uuid)
returns table (id uuid, contact_id uuid, full_name text, phone text, attempts integer)
language sql
set search_path = public
as $$
  with next as (
    select cc.id
      from public.campaign_contacts cc
     where cc.campaign_id = p_campaign and cc.status = 'pendiente'
       and (cc.diferido_hasta is null or cc.diferido_hasta <= now())
     order by (cc.diferido_hasta is not null), cc.diferido_hasta, cc.priority asc, cc.queued_at asc, cc.id
     limit 1
     for update skip locked
  ), upd as (
    update public.campaign_contacts cc
       set status = 'enviando', claim_token = p_token, claimed_at = now(),
           send_started_at = null, attempts = cc.attempts + 1
      from next
     where cc.id = next.id
    returning cc.id, cc.contact_id, cc.attempts
  )
  select upd.id, upd.contact_id, c.full_name, c.phone, upd.attempts
    from upd join public.contacts c on c.id = upd.contact_id;
$$;

-- Igual que en 0116, salvo `attempts`: también se descuenta en «revisar» cuando no se llegó a llamar al proveedor.
create or replace function public.campaign_finish_send(
  p_campaign_contact uuid,
  p_token uuid,
  p_status text,
  p_message_id text default null,
  p_error text default null,
  p_uncertain boolean default false
)
returns boolean
language plpgsql
set search_path = public
as $$
begin
  if p_status not in ('enviado', 'fallo', 'opt_out', 'pendiente', 'revisar') then
    raise exception 'Resultado de envío no válido: %', p_status;
  end if;
  update public.campaign_contacts
     set status = p_status::public.campaign_contact_status,
         claim_token = null,
         claimed_at = case when p_status = 'pendiente' then null else claimed_at end,
         send_started_at = case when p_status = 'pendiente' then null else send_started_at end,
         -- "attempts" cuenta las llamadas reales al proveedor.
         attempts = case when p_status in ('pendiente', 'revisar') and send_started_at is null then greatest(attempts - 1, 0) else attempts end,
         sent_at = case when p_status = 'enviado' then now() else sent_at end,
         message_id = case when p_status = 'enviado' then p_message_id else message_id end,
         error = case when p_status = 'enviado' then null else coalesce(p_error, error) end,
         review_reason = case when p_status = 'revisar' then p_error else null end,
         send_uncertain = case when p_status = 'revisar' then p_uncertain else false end
   where id = p_campaign_contact and claim_token = p_token and status = 'enviando';
  return found;
end $$;

-- Cómo está la reserva de cada teléfono. Solo lee (`stable`: la base no le deja escribir).
--   estado: en_curso | salio | incierto | libre. libre_desde: cuándo vence sola (null: ya está libre o es incierto).
--   cortado: envío de campaña que quedó a medias hace rato; `envio_reservar` lo pasa a «revisar».
create or replace function public.envio_estado_reservas(p_telefonos text[], p_segundos integer default 600)
returns table (
  telefono text, origen text, referencia uuid, estado text, libre_desde timestamptz, cortado boolean,
  campana_id uuid, campana text, rubro_id uuid
)
language plpgsql
stable
set search_path = public
as $$
declare
  v_ttl interval := make_interval(secs => greatest(p_segundos, 0));
  v_h public.envio_reservas%rowtype;
  v_estado text; -- en_curso | salio | incierto | null (no salió nada)
  v_campana uuid;
  v_nombre text;
  v_rubro uuid;
  v_conv uuid;
  v_empezo timestamptz;
  v_cortado boolean;
begin
  for v_h in select r.* from public.envio_reservas r where r.telefono = any(p_telefonos) loop
    v_estado := null; v_campana := null; v_nombre := null; v_rubro := null; v_conv := null; v_empezo := null; v_cortado := false;

    if v_h.origen = 'campana' then
      select cc.campaign_id, k.name, c.rubro_id, cc.send_started_at,
             case
               when cc.status::text = 'enviando' and v_h.reservado_at >= cc.claimed_at then 'en_curso'
               when cc.status::text in ('enviado', 'entregado', 'leido', 'respondio')
                 or (cc.status::text = 'opt_out' and cc.sent_at is not null) then 'salio'
               when cc.status::text = 'revisar' and cc.send_uncertain then 'incierto'
             end
        into v_campana, v_nombre, v_rubro, v_empezo, v_estado
        from public.campaign_contacts cc
        join public.campaigns k on k.id = cc.campaign_id
        join public.contacts c on c.id = cc.contact_id
       where cc.id = v_h.referencia;
      -- Cortado hace rato: sin marca de inicio no se llamó a nadie; con marca, a los 10 minutos es incierto.
      if v_estado = 'en_curso' and v_h.reservado_at <= clock_timestamp() - v_ttl then
        if v_empezo is null then
          v_estado := null;
        elsif v_h.reservado_at <= clock_timestamp() - interval '10 minutes' then
          v_estado := 'incierto';
          v_cortado := true;
        end if;
      end if;
    elsif v_h.origen = 'seguimiento' then
      select case
               when t.status = 'enviando' and v_h.reservado_at >= t.claimed_at then 'en_curso'
               when t.status = 'enviada' then 'salio'
               when t.status = 'a_revisar' then 'incierto'
             end
        into v_estado from public.followup_tasks t where t.id = v_h.referencia;
    elsif v_h.origen = 'segundo_intento' then
      select case
               when w.status = 'enviando' then 'en_curso'
               -- Con `sent_at`, salió seguro aunque no se haya podido guardar en el chat.
               when w.status = 'enviado' or (w.status = 'a_revisar' and w.sent_at is not null) then 'salio'
               -- «Sin verificar»: quedó a revisar sin que se llamara a nadie.
               when w.status = 'a_revisar' and coalesce(w.error, '') not like 'Sin verificar%' then 'incierto'
             end, w.conversation_id
        into v_estado, v_conv from public.wasender_segundos_intentos w where w.id = v_h.referencia;
    else
      select case
               when m.metadata->>'recontacto_estado' = 'en_curso' then 'en_curso'
               when m.metadata->>'recontacto_estado' = 'hecho' then 'salio'
               when m.metadata->>'recontacto_incierto' = 'true' then 'incierto'
             end, m.conversation_id
        into v_estado, v_conv from public.messages m where m.id = v_h.referencia;
    end if;

    -- Estos se reservan justo antes de llamar al proveedor: si quedó a medias, no se sabe si salió.
    if v_estado = 'en_curso' and v_h.origen <> 'campana' and v_h.reservado_at <= clock_timestamp() - v_ttl then
      v_estado := 'incierto';
    end if;
    -- Segundo intento y recontacto no tienen revisión propia: se resuelve cuando en el chat escribe alguien.
    if v_estado = 'incierto' and v_conv is not null and exists (
      select 1 from public.messages m
       where m.conversation_id = v_conv and m.created_at > v_h.reservado_at
         and (m.direction = 'entrante' or m.sender_type::text = 'admin')
    ) then
      v_estado := null;
    end if;
    -- Lo que salió ocupa hasta que vence la reserva.
    if v_estado = 'salio' and v_h.reservado_at <= clock_timestamp() - v_ttl then
      v_estado := null;
    end if;

    telefono := v_h.telefono;
    origen := v_h.origen;
    referencia := v_h.referencia;
    estado := coalesce(v_estado, 'libre');
    libre_desde := case when v_estado in ('en_curso', 'salio') then v_h.reservado_at + v_ttl end;
    cortado := v_cortado;
    campana_id := v_campana;
    campana := v_nombre;
    rubro_id := v_rubro;
    return next;
  end loop;
end $$;

revoke all on function public.envio_estado_reservas(text[], integer) from public, anon, authenticated;
grant execute on function public.envio_estado_reservas(text[], integer) to service_role;

create or replace function public.envio_reservar(
  p_origen text,
  p_referencia uuid,
  p_contacto uuid,
  p_segundos integer default 600,
  p_linea uuid default null,
  p_proveedor text default null,
  p_limite integer default null,
  p_desde timestamptz default null
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_tel text;
  v_rubro uuid;
  v_ttl interval := make_interval(secs => greatest(p_segundos, 0));
  v_e record; -- cómo está la reserva de otro, según envio_estado_reservas
  v_hoy integer;
  v_espera integer;
begin
  select coalesce(public.normalize_phone_ar(c.phone), nullif(regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g'), '')), c.rubro_id
    into v_tel, v_rubro
    from public.contacts c where c.id = p_contacto;

  -- Tope diario de la línea: lo que salió hoy más lo que está saliendo ahora (con reserva vigente).
  if p_linea is not null and p_limite is not null and p_desde is not null then
    perform pg_advisory_xact_lock(hashtextextended('envio_linea:' || p_linea::text, 0));
    select count(*) into v_hoy
      from public.campaign_contacts cc
      join public.campaigns k on k.id = cc.campaign_id
     where (case when p_proveedor = 'wasender' then k.wasender_line_id else k.line_id end) = p_linea
       and ((cc.status::text in ('enviado', 'entregado', 'leido', 'respondio', 'opt_out') and cc.sent_at >= p_desde)
         or (cc.status::text = 'enviando' and cc.id <> p_referencia and exists (
               select 1 from public.envio_reservas r
                where r.origen = 'campana' and r.referencia = cc.id
                  and r.reservado_at >= cc.claimed_at and r.reservado_at > clock_timestamp() - v_ttl)));
    if p_proveedor = 'wasender' then
      v_hoy := v_hoy + (
        select count(*) from public.wasender_segundos_intentos w
         where w.linea_id = p_linea and w.id <> p_referencia
           and (w.sent_at >= p_desde
             or (w.status = 'enviando' and exists (
                   select 1 from public.envio_reservas r
                    where r.origen = 'segundo_intento' and r.referencia = w.id and r.reservado_at > clock_timestamp() - v_ttl))));
    end if;
    if v_hoy >= p_limite then return jsonb_build_object('resultado', 'tope_linea'); end if;
  end if;

  if v_tel is null then return jsonb_build_object('resultado', 'ok'); end if;

  -- Candado por teléfono hasta el final de la transacción: el segundo espera y ve lo que dejó el primero.
  perform pg_advisory_xact_lock(hashtextextended('envio_telefono:' || v_tel, 0));
  select e.* into v_e from public.envio_estado_reservas(array[v_tel], p_segundos) e;

  if found and (v_e.origen, v_e.referencia) is distinct from (p_origen, p_referencia) then
    -- El envío de campaña cortado pasa a «revisar» (como en 0116, que solo corre en campañas en curso: con la otra
    -- pausada quedaba «enviando» sin forma de resolverlo).
    if v_e.cortado then
      update public.campaign_contacts
         set status = 'revisar', claim_token = null, send_uncertain = true,
             review_reason = 'La ejecución se cortó después de empezar el envío: no se sabe si el mensaje salió. No se reenvía solo.'
       where id = v_e.referencia and status::text = 'enviando';
    end if;

    if v_e.estado <> 'libre' then
      v_espera := case
        when v_e.estado = 'incierto' then greatest(p_segundos, 60)
        else greatest(ceil(extract(epoch from v_e.libre_desde - clock_timestamp()))::integer, 60)
      end;
      if p_origen = 'campana' then
        update public.campaign_contacts set diferido_hasta = now() + make_interval(secs => v_espera) where id = p_referencia;
      end if;
      return jsonb_build_object(
        'resultado', 'conflicto',
        'origen', v_e.origen,
        'misma_campana', coalesce(v_e.campana_id = (select campaign_id from public.campaign_contacts where id = p_referencia), false),
        -- El nombre de la otra campaña solo se dice dentro del mismo perfil.
        'campana', case when v_e.rubro_id = v_rubro then v_e.campana end,
        'incierto', v_e.estado = 'incierto',
        'espera_segundos', v_espera);
    end if;
  end if;

  insert into public.envio_reservas (telefono, origen, referencia, reservado_at)
  values (v_tel, p_origen, p_referencia, clock_timestamp())
  on conflict (telefono) do update
    set origen = excluded.origen, referencia = excluded.referencia, reservado_at = excluded.reservado_at;
  return jsonb_build_object('resultado', 'ok');
end $$;

revoke all on function public.envio_reservar(text, uuid, uuid, integer, uuid, text, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.envio_reservar(text, uuid, uuid, integer, uuid, text, integer, timestamptz) to service_role;
