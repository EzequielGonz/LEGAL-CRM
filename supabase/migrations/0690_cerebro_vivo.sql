-- ---------------------------------------------------------------------
-- 0690 · Cerebro vivo: pendientes, preguntas e informes en la base (06/12)
--
-- Pedido del dueño (05/12): «La animación del Cerebro no se toca: lo que
-- falta es que funcione». Hasta hoy los pendientes, las preguntas abiertas y
-- las alertas eran texto fijo del 21-22/11. Esta migración los pasa a la base
-- para que «marcar hecho», «responder» y «delegar» queden guardados, y suma
-- dónde guardar lo que el Cerebro aprende solo cada semana.
--
-- Qué hace (solo agrega; no cambia ni borra datos):
--  1. cerebro_pendientes: lo que depende de los dueños, las preguntas abiertas
--     y las ideas para más adelante. Estado abierto / hecho / delegado /
--     archivado; respuesta; la tarea de la Oficina a la que se delegó (y el
--     grupo, si se delegó «los 4 por separado»); la regla de lo aprendido
--     que dejó la respuesta (conocimiento_id), para archivarla si se
--     deshace (revisión de Ingeniería del 06/12).
--     Rubro opcional (null = para todos) y alcance jsonb cuando se delega.
--  2. cerebro_informes: el informe semanal del panel (velocidad, bots,
--     captados por rubro), SOLO cifras agregadas, sin datos de personas. Se
--     agrega, nunca se pisa: uno por semana y versión.
--  3. cerebro_preguntas: registro de lo que se le preguntó al Cerebro, la
--     respuesta y de qué fuentes salió (para ver qué se pregunta y mejorar).
--  4. agent_turn_logs.uso admite 'cerebro' (misma técnica que la 0652: se
--     conservan todos los valores que ya tenga la restricción).
--  5. Carga inicial: los pendientes y preguntas del 21/11 que estaban fijos en
--     el código, marcados con origen 'memoria 21/11' (una sola vez).
--
-- Repetible (if not exists / on conflict do nothing). RLS activo, sin permisos
-- para anon ni authenticated; solo la clave de servicio. Sin borrados: un
-- disparador impide DELETE en las tres tablas (se archiva con estado o fecha).
--
-- Reversión (sin perder datos): ver docs/plan-0512/cerebro.md. Resumen:
-- copiar las tablas a un respaldo (create table ... as select) y dejarlas sin
-- uso desde el panel; el valor 'cerebro' del uso se deja (no estorba).
-- ---------------------------------------------------------------------
set lock_timeout = '5s';

-- 1) cerebro_pendientes -------------------------------------------------
create table if not exists public.cerebro_pendientes (
  id uuid primary key default gen_random_uuid(),
  columna text not null check (columna in ('duenos', 'pregunta', 'despues')),
  texto text not null check (char_length(texto) between 3 and 300),
  rubro_id uuid,
  urgente boolean not null default false,
  estado text not null default 'abierto' check (estado in ('abierto', 'hecho', 'delegado', 'archivado')),
  respuesta text check (respuesta is null or char_length(respuesta) <= 2000),
  alcance jsonb check (alcance is null or jsonb_typeof(alcance) = 'object'),
  delegado_bandeja_id uuid references public.bandeja_claude(id),
  delegado_grupo_id uuid,
  conocimiento_id uuid references public.cerebro_conocimiento(id),
  origen text not null default 'panel' check (char_length(origen) <= 60),
  clave_origen text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cerrado_at timestamptz
);

-- Por si una versión anterior de esta migración ya creó la tabla sin estas columnas.
alter table public.cerebro_pendientes add column if not exists delegado_grupo_id uuid;
alter table public.cerebro_pendientes add column if not exists conocimiento_id uuid references public.cerebro_conocimiento(id);

create index if not exists cerebro_pendientes_abiertos_idx
  on public.cerebro_pendientes (columna, created_at)
  where estado = 'abierto';
create index if not exists cerebro_pendientes_rubro_idx
  on public.cerebro_pendientes (rubro_id)
  where estado = 'abierto';

alter table public.cerebro_pendientes enable row level security;
revoke all on public.cerebro_pendientes from anon, authenticated;
grant select, insert, update on public.cerebro_pendientes to service_role;

-- 2) cerebro_informes ---------------------------------------------------
create table if not exists public.cerebro_informes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'semanal' check (tipo in ('semanal')),
  semana date not null,
  version smallint not null default 1 check (version between 1 and 50),
  titulo text not null check (char_length(titulo) between 3 and 160),
  texto text not null check (char_length(texto) between 5 and 8000),
  cifras jsonb not null default '{}'::jsonb check (jsonb_typeof(cifras) = 'object'),
  origen text not null default 'cron' check (origen in ('cron', 'panel')),
  created_at timestamptz not null default now(),
  unique (tipo, semana, version)
);

create index if not exists cerebro_informes_recientes_idx on public.cerebro_informes (semana desc);

alter table public.cerebro_informes enable row level security;
revoke all on public.cerebro_informes from anon, authenticated;
grant select, insert on public.cerebro_informes to service_role;

-- 3) cerebro_preguntas --------------------------------------------------
create table if not exists public.cerebro_preguntas (
  id uuid primary key default gen_random_uuid(),
  pregunta text not null check (char_length(pregunta) between 3 and 300),
  respuesta text check (respuesta is null or char_length(respuesta) <= 6000),
  fuentes jsonb not null default '[]'::jsonb check (jsonb_typeof(fuentes) = 'array'),
  con_ia boolean not null default false,
  costo_usd numeric(10, 6) not null default 0 check (costo_usd >= 0),
  rubro_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists cerebro_preguntas_recientes_idx on public.cerebro_preguntas (created_at desc);

alter table public.cerebro_preguntas enable row level security;
revoke all on public.cerebro_preguntas from anon, authenticated;
grant select, insert on public.cerebro_preguntas to service_role;

-- Nada se borra: DELETE prohibido en las tres tablas.
create or replace function public.cerebro_sin_borrar() returns trigger
language plpgsql as $$
begin
  raise exception 'En el Cerebro nada se borra: archivá con estado o fecha (%).', tg_table_name;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['cerebro_pendientes', 'cerebro_informes', 'cerebro_preguntas'] loop
    if not exists (select 1 from pg_trigger where tgname = t || '_sin_borrar') then
      execute format('create trigger %I before delete on public.%I for each statement execute function public.cerebro_sin_borrar()', t || '_sin_borrar', t);
    end if;
  end loop;
end;
$$;

revoke all on function public.cerebro_sin_borrar() from public, anon, authenticated;

-- 4) agent_turn_logs.uso admite 'cerebro' -------------------------------
do $$
declare
  v_nombre text;
  v_def text;
  v_valores text[];
  v_lista text;
begin
  if to_regclass('public.agent_turn_logs') is null then
    raise notice '0690: no existe agent_turn_logs; no se toca el uso.';
    return;
  end if;

  select c.conname, pg_get_constraintdef(c.oid) into v_nombre, v_def
    from pg_constraint c
   where c.conrelid = 'public.agent_turn_logs'::regclass
     and c.contype = 'c'
     and pg_get_constraintdef(c.oid) ~* '\muso\M'
   limit 1;

  if v_def is not null and v_def ilike '%''cerebro''%' then
    return; -- ya está
  end if;

  v_valores := array['conversacion', 'analisis', 'evaluacion_plantillas', 'recontacto', 'oficina'];
  if v_def is not null then
    select coalesce(array_agg(distinct m[1]), array[]::text[]) into v_valores
      from regexp_matches(v_def, '''([a-z_]+)''', 'g') as m;
    v_valores := array(select distinct unnest(v_valores || array['conversacion', 'analisis', 'evaluacion_plantillas', 'recontacto']));
  end if;
  v_valores := array(select distinct unnest(v_valores || array['cerebro']) order by 1);

  select string_agg(quote_literal(x), ', ') into v_lista from unnest(v_valores) as x;

  if v_nombre is not null then
    execute format('alter table public.agent_turn_logs drop constraint %I', v_nombre);
  end if;
  execute format('alter table public.agent_turn_logs add constraint agent_turn_logs_uso_check check (uso in (%s))', v_lista);
end;
$$;

-- 5) Carga inicial (una sola vez: clave_origen única) -------------------
insert into public.cerebro_pendientes (columna, texto, rubro_id, urgente, origen, clave_origen) values
  ('duenos', 'Pasar LEGAL-CRM a privado en GitHub', null, true, 'memoria 21/11', 'm2111-d1'),
  ('duenos', 'Vincular el número de Marketing en Meta', '44444444-4444-4444-4444-444444444444', true, 'memoria 21/11', 'm2111-d2'),
  ('duenos', 'Conectar los chips: 4 VITA, 4 Marketing, 3 Coberturas y 2 0 km', null, true, 'memoria 21/11', 'm2111-d3'),
  ('duenos', 'Abrir TikTok y YouTube', null, false, 'memoria 21/11', 'm2111-d4'),
  ('duenos', 'Pasar referencias de reels que les gusten', null, false, 'memoria 21/11', 'm2111-d5'),
  ('duenos', 'Dar acceso a Search Console y Analytics, cuando quieran', null, false, 'memoria 21/11', 'm2111-d6'),
  ('pregunta', 'El pase automático a créditos pagos de Claude: ¿sigue activado? ¿Con qué tope por mes?', null, true, 'memoria 21/11', 'm2111-p1'),
  ('pregunta', 'Al versionar piezas de redes: ¿cambios reales, o «para que Meta no detecte duplicados»?', null, false, 'memoria 21/11', 'm2111-p2'),
  ('pregunta', '¿Qué hace hoy «Derivar»? ¿Le llega algo al profesional?', null, false, 'memoria 21/11', 'm2111-p3'),
  ('pregunta', '¿El bot sigue presentándose como «Nancy» y «Leonardo Gonzalez»?', null, false, 'memoria 21/11', 'm2111-p4'),
  ('despues', 'Avisos de captado: a quién y por dónde', null, false, 'memoria 21/11', 'm2111-a1'),
  ('despues', 'Respuesta automática a comentarios con palabra clave', null, false, 'memoria 21/11', 'm2111-a2'),
  ('despues', 'Registrar ventas cerradas de otra forma', null, false, 'memoria 21/11', 'm2111-a3'),
  ('despues', 'Gestor propio de teléfonos con IP por número y reconexión automática', null, false, 'memoria 21/11', 'm2111-a4'),
  ('despues', 'Publicidad paga y píxel de Meta', null, false, 'memoria 21/11', 'm2111-a5'),
  ('despues', 'Ajustes del panel del 19/11 (archivar prospectos): siguen sin publicar', '11111111-1111-1111-1111-111111111111', false, 'memoria 21/11', 'm2111-a6')
on conflict (clave_origen) do nothing;
