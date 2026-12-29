-- ---------------------------------------------------------------------
-- 0700 · Claude en el panel: chats, mensajes y gasto (11/12, ORDENES 19)
--
-- Pedido del dueño (11/12): «haceme un boton que diga claude al lado del de
-- cerebro, separalo de jarvis y todo eso, que sea igual a este claude, que
-- pueda elegir modelo, esfuerzo chat, todo igual, y que en jarvis pueda
-- integrarle tambien claude, activandolo con un boton, mismo en la oficina y
-- mismo en el cerebro».
--
-- Qué hace (solo agrega; no cambia ni borra datos):
--  1. claude_chats: los chats de la pantalla Claude (título, último modelo y
--     esfuerzo elegidos). Se archivan con fecha y motivo, nunca se borran.
--  2. claude_mensajes: los mensajes de cada chat (rol usuario o claude, texto,
--     modelo, esfuerzo, tokens y costo). Es un chat de los dueños: sin datos de
--     prospectos.
--  3. claude_gasto: una fila por llamada a Claude (chat, Jarvis, Oficina o
--     Cerebro) con tokens y costo en USD. Es la base del tope de Claude,
--     separado del de Gemini: agent_turn_logs (tope de Gemini) no se toca.
--  4. gasto_claude_resumen(p_desde_mes): el gasto del mes en USD, en una
--     consulta (solo la clave de servicio).
--
-- El tope (USD 100 por mes, aviso al 80 %, corte al 100 %) se configura en
-- system_settings con la clave 'presupuesto_claude' (si no está, valen los
-- valores por defecto del código; no hace falta cargarla).
--
-- Repetible (if not exists / create or replace). RLS activo, sin permisos para
-- anon ni authenticated; solo la clave de servicio. Sin borrados: un
-- disparador impide DELETE en las tres tablas.
--
-- Reversión (sin perder datos): dejar las tablas sin uso desde el panel (sacar
-- ANTHROPIC_API_KEY de Vercel apaga Claude en todos lados). Si hiciera falta
-- quitarlas, primero copiarlas a un respaldo (create table ... as select).
-- ---------------------------------------------------------------------
set lock_timeout = '5s';

-- 1) claude_chats ---------------------------------------------------------
create table if not exists public.claude_chats (
  id uuid primary key default gen_random_uuid(),
  titulo text not null default 'Chat nuevo' check (char_length(titulo) between 1 and 80),
  modelo text check (modelo is null or char_length(modelo) <= 100),
  esfuerzo text check (esfuerzo is null or esfuerzo in ('low', 'medium', 'high', 'xhigh', 'max')),
  archivado_at timestamptz,
  archivado_motivo text check (archivado_motivo is null or char_length(archivado_motivo) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists claude_chats_activos_idx on public.claude_chats (updated_at desc) where archivado_at is null;
create index if not exists claude_chats_archivados_idx on public.claude_chats (archivado_at desc) where archivado_at is not null;

alter table public.claude_chats enable row level security;
revoke all on public.claude_chats from anon, authenticated;
grant select, insert, update on public.claude_chats to service_role;

-- 2) claude_mensajes ------------------------------------------------------
create table if not exists public.claude_mensajes (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.claude_chats(id),
  rol text not null check (rol in ('usuario', 'claude')),
  texto text not null default '' check (char_length(texto) <= 400000),
  modelo text check (modelo is null or char_length(modelo) <= 100),
  esfuerzo text check (esfuerzo is null or esfuerzo in ('low', 'medium', 'high', 'xhigh', 'max')),
  estado text not null default 'ok' check (estado in ('ok', 'cortado', 'error')),
  tokens_entrada integer not null default 0 check (tokens_entrada >= 0),
  tokens_salida integer not null default 0 check (tokens_salida >= 0),
  costo_usd numeric(12, 6) not null default 0 check (costo_usd >= 0),
  error text check (error is null or char_length(error) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists claude_mensajes_chat_idx on public.claude_mensajes (chat_id, created_at);

alter table public.claude_mensajes enable row level security;
revoke all on public.claude_mensajes from anon, authenticated;
grant select, insert, update on public.claude_mensajes to service_role;

-- 3) claude_gasto ---------------------------------------------------------
create table if not exists public.claude_gasto (
  id uuid primary key default gen_random_uuid(),
  origen text not null check (origen in ('chat', 'jarvis', 'oficina', 'cerebro')),
  modelo text not null check (char_length(modelo) <= 100),
  chat_id uuid references public.claude_chats(id),
  llamadas integer not null default 1 check (llamadas >= 0),
  tokens_entrada integer not null default 0 check (tokens_entrada >= 0),
  tokens_salida integer not null default 0 check (tokens_salida >= 0),
  tokens_cache_escritura integer not null default 0 check (tokens_cache_escritura >= 0),
  tokens_cache_lectura integer not null default 0 check (tokens_cache_lectura >= 0),
  costo_usd numeric(12, 6) not null default 0 check (costo_usd >= 0),
  precio_estimado boolean not null default false,
  latencia_ms integer not null default 0 check (latencia_ms >= 0),
  resultado text not null default 'enviado' check (resultado in ('enviado', 'sin_texto', 'cortado', 'error')),
  error text check (error is null or char_length(error) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists claude_gasto_fecha_idx on public.claude_gasto (created_at desc);

alter table public.claude_gasto enable row level security;
revoke all on public.claude_gasto from anon, authenticated;
grant select, insert on public.claude_gasto to service_role;

-- Nada se borra: DELETE prohibido en las tres tablas.
create or replace function public.claude_sin_borrar() returns trigger
language plpgsql as $$
begin
  raise exception 'En Claude nada se borra: los chats se archivan con fecha y motivo (%).', tg_table_name;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['claude_chats', 'claude_mensajes', 'claude_gasto'] loop
    if not exists (select 1 from pg_trigger where tgname = t || '_sin_borrar') then
      execute format('create trigger %I before delete on public.%I for each statement execute function public.claude_sin_borrar()', t || '_sin_borrar', t);
    end if;
  end loop;
end;
$$;

revoke all on function public.claude_sin_borrar() from public, anon, authenticated;

-- 4) Gasto del mes --------------------------------------------------------
create or replace function public.gasto_claude_resumen(p_desde_mes timestamptz)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(costo_usd), 0)::numeric from public.claude_gasto where created_at >= p_desde_mes;
$$;

revoke all on function public.gasto_claude_resumen(timestamptz) from public, anon, authenticated;
grant execute on function public.gasto_claude_resumen(timestamptz) to service_role;
