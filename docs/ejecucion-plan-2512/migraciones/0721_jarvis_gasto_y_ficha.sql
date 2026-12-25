-- ---------------------------------------------------------------------
-- 0721 · Jarvis: gasto bien contado, reservas y ficha del pedido (Etapa 2, 25/12)
--
-- Plan del 23/12, página 19 (REL-8 a REL-11):
--   1. claude_gasto acepta el origen «bots»: hoy ese gasto no se puede guardar
--      y no cuenta para el tope de Claude. Suma rubro_id para medir por negocio.
--   2. gasto_gemini_resumen deja de sumar a Gemini los turnos que respondió
--      Claude, recién desde que hay un gasto de «bots» anotado en claude_gasto:
--      lo anterior sigue contado donde estaba y nada queda sin contar.
--   3. ia_reservas: el gasto se reserva antes de llamar al modelo y se concilia
--      después, con el costo real por negocio y tarea.
--   4. jarvis_pedidos: la ficha del pedido (objetivo entero, restricciones,
--      último paso confirmado y qué falta) para retomarlo con otro modelo.
--
-- No sube ningún tope ni toca bots, campañas ni envíos. El código anda igual sin
-- esta migración: reserva en memoria y no guarda la ficha.
--
-- Repetible sin error. RLS activado, sin permisos para anon ni authenticated.
-- Sin borrados: un disparador rechaza el DELETE.
-- Depende de 0310 (agent_turn_logs), 0638, 0700 y 0702.
--
-- Reversión (no borra datos): volver a crear gasto_gemini_resumen como está en
-- 0638 y revocar a service_role las dos funciones ia_*: el panel vuelve a
-- reservar en memoria. Las tablas quedan sin uso. El origen «bots» se deja: si
-- ya hay filas, volver al CHECK anterior falla.
-- ---------------------------------------------------------------------

set lock_timeout = '5s';

-- 1) claude_gasto: origen «bots» y negocio ----------------------------------
alter table public.claude_gasto add column if not exists rubro_id uuid references public.rubros(id);

alter table public.claude_gasto drop constraint if exists claude_gasto_origen_check;
alter table public.claude_gasto add constraint claude_gasto_origen_check
  check (origen in ('chat', 'jarvis', 'oficina', 'cerebro', 'code', 'bots'));

create index if not exists claude_gasto_rubro_fecha_idx on public.claude_gasto (rubro_id, created_at) where rubro_id is not null;

-- 2) El gasto de Gemini no incluye lo que respondió Claude -------------------
create or replace function public.gasto_gemini_resumen(p_desde_dia timestamptz, p_desde_mes timestamptz)
returns table (
  rubro_id uuid,
  tokens_entrada_dia bigint,
  tokens_salida_dia bigint,
  tokens_entrada_mes bigint,
  tokens_salida_mes bigint,
  turnos_topeados_dia bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with corte as (
    select min(g.created_at) as desde from public.claude_gasto g where g.origen = 'bots'
  )
  select
    l.rubro_id,
    coalesce(sum(l.tokens_entrada) filter (where l.created_at >= p_desde_dia), 0)::bigint,
    coalesce(sum(l.tokens_salida + l.tokens_razonamiento) filter (where l.created_at >= p_desde_dia), 0)::bigint,
    coalesce(sum(l.tokens_entrada), 0)::bigint,
    coalesce(sum(l.tokens_salida + l.tokens_razonamiento), 0)::bigint,
    count(*) filter (where l.created_at >= p_desde_dia and l.error like 'tope_gasto%')::bigint
  from public.agent_turn_logs l
  cross join corte c
  where l.created_at >= least(p_desde_dia, p_desde_mes)
    and not (coalesce(l.modelo_respuesta, '') like 'claude%' and c.desde is not null and l.created_at >= c.desde)
  group by l.rubro_id;
$$;

revoke all on function public.gasto_gemini_resumen(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.gasto_gemini_resumen(timestamptz, timestamptz) to service_role;

-- 3) Reservas de gasto ------------------------------------------------------
create table if not exists public.ia_reservas (
  id uuid primary key,
  proveedor text not null check (proveedor in ('gemini', 'claude')),
  origen text not null check (char_length(origen) between 1 and 40),
  rubro_id uuid references public.rubros(id),
  usd_reservado numeric(12, 6) not null check (usd_reservado >= 0),
  -- null con conciliada_at lleno: terminó sin saberse el costo.
  usd_real numeric(12, 6) check (usd_real is null or usd_real >= 0),
  vence_at timestamptz not null,
  conciliada_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists ia_reservas_vivas_idx on public.ia_reservas (proveedor, vence_at) where conciliada_at is null;
create index if not exists ia_reservas_rubro_idx on public.ia_reservas (rubro_id, created_at) where rubro_id is not null;

alter table public.ia_reservas enable row level security;
revoke all on public.ia_reservas from anon, authenticated;
grant select, insert, update on public.ia_reservas to service_role;

-- Reserva en un solo paso: con el candado, dos pedidos a la vez no pasan del tope.
-- Una reserva que nadie cerró deja de contar a los 10 minutos.
create or replace function public.ia_reservar_gasto(
  p_id uuid, p_proveedor text, p_origen text, p_rubro_id uuid,
  p_usd numeric, p_gastado_usd numeric, p_tope_usd numeric, p_desde_mes timestamptz
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gastado numeric := greatest(coalesce(p_gastado_usd, 0), 0);
  v_reservado numeric;
begin
  if p_id is null or p_usd is null or p_usd < 0 then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext('ia_reservas:' || p_proveedor));
  if exists (select 1 from public.ia_reservas where id = p_id) then
    return true;
  end if;
  if p_tope_usd is not null then
    if p_proveedor = 'claude' then
      -- El gasto recién anotado cuenta aunque quien pide tenga una lectura vieja.
      select greatest(v_gastado, coalesce(sum(costo_usd), 0)) into v_gastado
        from public.claude_gasto where created_at >= p_desde_mes;
    end if;
    select coalesce(sum(usd_reservado), 0) into v_reservado
      from public.ia_reservas
     where proveedor = p_proveedor and conciliada_at is null and vence_at > now();
    if v_gastado + v_reservado + p_usd > p_tope_usd then
      return false;
    end if;
  end if;
  insert into public.ia_reservas (id, proveedor, origen, rubro_id, usd_reservado, vence_at)
  values (p_id, p_proveedor, left(p_origen, 40), p_rubro_id, p_usd, now() + interval '10 minutes');
  return true;
end;
$$;

create or replace function public.ia_conciliar_gasto(p_id uuid, p_real_usd numeric)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.ia_reservas
     set conciliada_at = now(), usd_real = case when p_real_usd >= 0 then p_real_usd end
   where id = p_id and conciliada_at is null;
  return found;
end;
$$;

revoke all on function public.ia_reservar_gasto(uuid, text, text, uuid, numeric, numeric, numeric, timestamptz) from public, anon, authenticated;
revoke all on function public.ia_conciliar_gasto(uuid, numeric) from public, anon, authenticated;
grant execute on function public.ia_reservar_gasto(uuid, text, text, uuid, numeric, numeric, numeric, timestamptz) to service_role;
grant execute on function public.ia_conciliar_gasto(uuid, numeric) to service_role;

-- 4) Ficha del pedido a Jarvis ----------------------------------------------
create table if not exists public.jarvis_pedidos (
  id uuid primary key,
  -- null = «Los cuatro perfiles».
  rubro_id uuid references public.rubros(id),
  objetivo text not null check (char_length(objetivo) between 1 and 4000),
  restricciones jsonb not null default '[]'::jsonb check (jsonb_typeof(restricciones) = 'array'),
  estado text not null default 'en_curso' check (estado in ('en_curso', 'pendiente', 'conciliar', 'terminado')),
  -- Propuestas y pedidos ya guardados, por identificador.
  referencias jsonb not null default '{}'::jsonb check (jsonb_typeof(referencias) = 'object'),
  -- Qué proveedor respondió o falló en cada intento, y por qué.
  intentos jsonb not null default '[]'::jsonb check (jsonb_typeof(intentos) = 'array'),
  limite_usd numeric(12, 6) check (limite_usd is null or limite_usd >= 0),
  ultimo_paso text check (ultimo_paso is null or char_length(ultimo_paso) <= 500),
  siguiente text check (siguiente is null or char_length(siguiente) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jarvis_pedidos_abiertos_idx on public.jarvis_pedidos (rubro_id, updated_at desc) where estado in ('pendiente', 'conciliar');

alter table public.jarvis_pedidos enable row level security;
revoke all on public.jarvis_pedidos from anon, authenticated;
grant select, insert, update on public.jarvis_pedidos to service_role;

-- Nada se borra (función de 0700).
do $$
declare
  t text;
begin
  foreach t in array array['ia_reservas', 'jarvis_pedidos'] loop
    if not exists (select 1 from pg_trigger where tgname = t || '_sin_borrar') then
      execute format('create trigger %I before delete on public.%I for each statement execute function public.claude_sin_borrar()', t || '_sin_borrar', t);
    end if;
  end loop;
end;
$$;

notify pgrst, 'reload schema';
