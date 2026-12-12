-- ---------------------------------------------------------------------
-- 0704 · Agente Claude en el panel (Claude Managed Agents, 11/12, ORDENES 19 y 20)
--
-- Pedido del dueño: «que sea literalmente como este chat de todo que tenga
-- acceso a todo, y pueda hacer cambios… que sea igual q aca» · «hace todo vos
-- !!! sumale gemini, sumale todo… se tiene que poder ejecutar todo el
-- proyecto desde ahi, como aca».
--
-- Depende de 0700 (claude_gasto y la función claude_sin_borrar) y de 0702
-- (claude_code_sesiones: cada sesión del agente trabaja en su propia rama
-- claude-panel/… y se publica con el flujo de dos pasos que ya existe).
--
-- Qué hace (solo agrega; no cambia ni borra datos):
--  1. claude_agente_config: una fila («principal») con los IDs que devuelve
--     Anthropic al preparar el agente (agente y su versión, entorno, vault,
--     credencial y skills subidas). Ninguna clave: las claves viven solo en
--     las variables de Vercel y en el vault de Anthropic.
--  2. claude_agente_sesiones: una sesión del agente = una sesión de Managed
--     Agents + una sesión de Claude Code (su rama). Guarda el presupuesto en
--     centavos, el costo de lista que informa Anthropic y cuánto de ese costo
--     ya se anotó en claude_gasto (para no anotarlo dos veces).
--  3. claude_agente_acciones: cada herramienta que el agente pidió y que
--     responde el servidor o confirma el dueño con un botón. La fila es el
--     «candado»: el id del evento es único, así dos pestañas no ejecutan la
--     misma herramienta dos veces.
--  4. claude_agente_sql_lectura(q): SQL de solo lectura para el agente. Corre
--     en una transacción de solo lectura (Postgres rechaza cualquier escritura),
--     con tiempo máximo y hasta 200 filas. Solo la clave de servicio la puede
--     llamar; el servidor tapa los datos personales antes de mostrarlos.
--
-- Repetible (if not exists / create or replace). RLS activo, sin permisos
-- para anon ni authenticated; solo la clave de servicio. Sin borrados: el
-- disparador de 0700 impide DELETE en las tablas nuevas.
--
-- Reversión (sin perder datos): dejar las tablas sin uso (el modo Agente
-- muestra «falta preparar» y ofrece el Chat simple) y, si se quiere, quitar
-- la función con: revoke execute on function public.claude_agente_sql_lectura(text) from service_role;
-- ---------------------------------------------------------------------
set lock_timeout = '5s';

-- 1) claude_agente_config -------------------------------------------------
create table if not exists public.claude_agente_config (
  clave text primary key check (clave = 'principal'),
  agente_id text check (agente_id is null or char_length(agente_id) <= 120),
  agente_version integer check (agente_version is null or agente_version >= 1),
  entorno_id text check (entorno_id is null or char_length(entorno_id) <= 120),
  vault_id text check (vault_id is null or char_length(vault_id) <= 120),
  credencial_id text check (credencial_id is null or char_length(credencial_id) <= 120),
  skills jsonb not null default '{}'::jsonb check (jsonb_typeof(skills) = 'object'),
  modelo text check (modelo is null or char_length(modelo) <= 100),
  huella text check (huella is null or char_length(huella) <= 128),
  preparado_at timestamptz,
  ultimo_error text check (ultimo_error is null or char_length(ultimo_error) <= 500),
  updated_at timestamptz not null default now()
);

alter table public.claude_agente_config enable row level security;
revoke all on public.claude_agente_config from anon, authenticated;
grant select, insert, update on public.claude_agente_config to service_role;

-- 2) claude_agente_sesiones -----------------------------------------------
create table if not exists public.claude_agente_sesiones (
  id uuid primary key default gen_random_uuid(),
  ma_sesion_id text not null check (char_length(ma_sesion_id) between 4 and 120),
  code_sesion_id uuid references public.claude_code_sesiones(id),
  titulo text not null default 'Sesión nueva' check (char_length(titulo) between 1 and 80),
  modelo text check (modelo is null or char_length(modelo) <= 100),
  preferencia text not null default 'claude' check (preferencia in ('claude', 'gemini')),
  estado text not null default 'activa' check (estado in ('activa', 'archivada')),
  presupuesto_centavos integer not null default 0 check (presupuesto_centavos >= 0),
  costo_centavos integer not null default 0 check (costo_centavos >= 0),
  anotado_centavos integer not null default 0 check (anotado_centavos >= 0),
  ultimo_evento_id text check (ultimo_evento_id is null or char_length(ultimo_evento_id) <= 120),
  archivado_at timestamptz,
  archivado_motivo text check (archivado_motivo is null or char_length(archivado_motivo) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists claude_agente_sesiones_ma_idx on public.claude_agente_sesiones (ma_sesion_id);
create index if not exists claude_agente_sesiones_activas_idx on public.claude_agente_sesiones (updated_at desc) where archivado_at is null;

alter table public.claude_agente_sesiones enable row level security;
revoke all on public.claude_agente_sesiones from anon, authenticated;
grant select, insert, update on public.claude_agente_sesiones to service_role;

-- 3) claude_agente_acciones -----------------------------------------------
create table if not exists public.claude_agente_acciones (
  id uuid primary key default gen_random_uuid(),
  sesion_id uuid not null references public.claude_agente_sesiones(id),
  evento_id text not null check (char_length(evento_id) between 4 and 120),
  tipo text not null check (tipo in ('comando', 'herramienta')),
  nombre text not null check (char_length(nombre) between 1 and 80),
  resumen text not null default '' check (char_length(resumen) <= 2000),
  motivo text check (motivo is null or char_length(motivo) <= 300),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'permitida', 'denegada', 'ejecutando', 'hecha', 'error')),
  resultado jsonb,
  decidida_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists claude_agente_acciones_evento_idx on public.claude_agente_acciones (evento_id);
create index if not exists claude_agente_acciones_pendientes_idx on public.claude_agente_acciones (sesion_id, created_at) where estado = 'pendiente';

alter table public.claude_agente_acciones enable row level security;
revoke all on public.claude_agente_acciones from anon, authenticated;
grant select, insert, update on public.claude_agente_acciones to service_role;

-- 4) SQL de solo lectura ---------------------------------------------------
create or replace function public.claude_agente_sql_lectura(q text)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  consulta text := btrim(coalesce(q, ''));
  filas jsonb;
begin
  -- Postgres rechaza cualquier escritura desde acá hasta el fin de la transacción.
  set local transaction_read_only = on;
  set local statement_timeout = '8s';
  consulta := regexp_replace(consulta, ';\s*$', '');
  if consulta = '' or char_length(consulta) > 8000 then
    raise exception 'Consulta vacía o demasiado larga.';
  end if;
  if position(';' in consulta) > 0 then
    raise exception 'Una sola consulta por vez.';
  end if;
  if consulta !~* '^\s*(select|with)\s' then
    raise exception 'Solo consultas de lectura (select o with).';
  end if;
  execute format('select coalesce(jsonb_agg(t), ''[]''::jsonb) from (select * from (%s) as sub limit 200) as t', consulta) into filas;
  return filas;
end;
$$;

revoke all on function public.claude_agente_sql_lectura(text) from public, anon, authenticated;
grant execute on function public.claude_agente_sql_lectura(text) to service_role;

-- Nada se borra: DELETE prohibido en las tablas nuevas (función de 0700).
do $$
declare
  t text;
begin
  foreach t in array array['claude_agente_config', 'claude_agente_sesiones', 'claude_agente_acciones'] loop
    if not exists (select 1 from pg_trigger where tgname = t || '_sin_borrar') then
      execute format('create trigger %I before delete on public.%I for each statement execute function public.claude_sin_borrar()', t || '_sin_borrar', t);
    end if;
  end loop;
end;
$$;
