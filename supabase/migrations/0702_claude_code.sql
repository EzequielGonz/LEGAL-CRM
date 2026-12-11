-- ---------------------------------------------------------------------
-- 0702 · Claude Code en el panel: sesiones del agente programador (11/12, ORDENES 20)
--
-- Pedido del dueño (11/12): «desde el mismo panel que pueda usarte como aca…
-- y pueda editar absolutamente todo» · «esas dos, replica este mismo claude en
-- el panel. literalmente.»
--
-- Depende de 0700 (claude_chats, claude_gasto y la función claude_sin_borrar).
--
-- Qué hace (solo agrega; no cambia ni borra datos):
--  1. claude_code_sesiones: una sesión del agente programador = una rama nueva
--     del repo (claude-panel/AAAAMMDD-xxxx). Guarda la rama, el commit de main
--     de donde salió, el modelo y esfuerzo elegidos y, si se publicó, el
--     respaldo de main y el commit de la fusión. «Descartar» la archiva (la
--     rama queda en GitHub); nada se borra.
--  2. claude_code_mensajes: los mensajes de cada sesión (pedido del dueño,
--     respuesta del agente, resumen de las herramientas que usó, tokens, costo).
--     Sin datos de prospectos: es trabajo sobre el código.
--  3. claude_gasto: el origen 'code' se suma a los permitidos (el CHECK se
--     vuelve a crear con los cinco valores; ninguna fila cambia) y una columna
--     opcional code_sesion_id. El gasto del agente cuenta contra el mismo tope
--     de USD 100 por mes de Claude.
--
-- Repetible (if not exists / create or replace / drop constraint if exists).
-- RLS activo, sin permisos para anon ni authenticated; solo la clave de
-- servicio. Sin borrados: el mismo disparador de 0700 impide DELETE.
--
-- Reversión (sin perder datos): dejar las tablas sin uso (sacar
-- GITHUB_TOKEN_PANEL de Vercel apaga el agente). El CHECK de origen puede
-- volver a los cuatro valores solo si no hay filas con origen 'code'.
-- ---------------------------------------------------------------------
set lock_timeout = '5s';

-- 1) claude_code_sesiones -------------------------------------------------
create table if not exists public.claude_code_sesiones (
  id uuid primary key default gen_random_uuid(),
  titulo text not null default 'Sesión nueva' check (char_length(titulo) between 1 and 80),
  rama text not null check (rama ~ '^claude-panel/[0-9]{8}-[a-z0-9]{4,12}$'),
  base_sha text check (base_sha is null or base_sha ~ '^[0-9a-f]{40}$'),
  modelo text check (modelo is null or char_length(modelo) <= 100),
  esfuerzo text check (esfuerzo is null or esfuerzo in ('low', 'medium', 'high', 'xhigh', 'max')),
  estado text not null default 'activa' check (estado in ('activa', 'publicada', 'archivada')),
  respaldo_ref text check (respaldo_ref is null or char_length(respaldo_ref) <= 120),
  merge_sha text check (merge_sha is null or merge_sha ~ '^[0-9a-f]{40}$'),
  publicada_at timestamptz,
  archivado_at timestamptz,
  archivado_motivo text check (archivado_motivo is null or char_length(archivado_motivo) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists claude_code_sesiones_rama_idx on public.claude_code_sesiones (rama);
create index if not exists claude_code_sesiones_activas_idx on public.claude_code_sesiones (updated_at desc) where archivado_at is null;
create index if not exists claude_code_sesiones_archivadas_idx on public.claude_code_sesiones (archivado_at desc) where archivado_at is not null;

alter table public.claude_code_sesiones enable row level security;
revoke all on public.claude_code_sesiones from anon, authenticated;
grant select, insert, update on public.claude_code_sesiones to service_role;

-- 2) claude_code_mensajes -------------------------------------------------
create table if not exists public.claude_code_mensajes (
  id uuid primary key default gen_random_uuid(),
  sesion_id uuid not null references public.claude_code_sesiones(id),
  rol text not null check (rol in ('usuario', 'claude')),
  texto text not null default '' check (char_length(texto) <= 400000),
  herramientas jsonb not null default '[]'::jsonb check (jsonb_typeof(herramientas) = 'array'),
  modelo text check (modelo is null or char_length(modelo) <= 100),
  esfuerzo text check (esfuerzo is null or esfuerzo in ('low', 'medium', 'high', 'xhigh', 'max')),
  estado text not null default 'ok' check (estado in ('ok', 'cortado', 'error')),
  tokens_entrada integer not null default 0 check (tokens_entrada >= 0),
  tokens_salida integer not null default 0 check (tokens_salida >= 0),
  costo_usd numeric(12, 6) not null default 0 check (costo_usd >= 0),
  error text check (error is null or char_length(error) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists claude_code_mensajes_sesion_idx on public.claude_code_mensajes (sesion_id, created_at);

alter table public.claude_code_mensajes enable row level security;
revoke all on public.claude_code_mensajes from anon, authenticated;
grant select, insert, update on public.claude_code_mensajes to service_role;

-- 3) claude_gasto: origen 'code' y sesión ---------------------------------
alter table public.claude_gasto add column if not exists code_sesion_id uuid references public.claude_code_sesiones(id);

-- El CHECK de 0700 se llama claude_gasto_origen_check (nombre automático de
-- Postgres). Se reemplaza por uno con los cinco orígenes: las filas viejas
-- (chat, jarvis, oficina, cerebro) siguen valiendo.
alter table public.claude_gasto drop constraint if exists claude_gasto_origen_check;
alter table public.claude_gasto add constraint claude_gasto_origen_check check (origen in ('chat', 'jarvis', 'oficina', 'cerebro', 'code'));

create index if not exists claude_gasto_code_sesion_idx on public.claude_gasto (code_sesion_id) where code_sesion_id is not null;

-- Nada se borra: DELETE prohibido en las tablas nuevas (función de 0700).
do $$
declare
  t text;
begin
  foreach t in array array['claude_code_sesiones', 'claude_code_mensajes'] loop
    if not exists (select 1 from pg_trigger where tgname = t || '_sin_borrar') then
      execute format('create trigger %I before delete on public.%I for each statement execute function public.claude_sin_borrar()', t || '_sin_borrar', t);
    end if;
  end loop;
end;
$$;
