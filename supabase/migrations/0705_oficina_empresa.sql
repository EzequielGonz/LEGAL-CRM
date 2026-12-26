-- ---------------------------------------------------------------------
-- 0705 · La Oficina como empresa: pisos, roles, turnos, cola, cupos y registro (11/12)
--
-- Pedido del dueño (11/12): «la oficina quisiera hacerla un edificio, con un piso de landing y seo,
-- otro del panel, otro de redes, otro del cerebro, otro de diseño y preferencias… con muchos
-- agentes… autoasignándose tareas y mejorando constantemente, una empresa real, con un director».
--
-- Decisión del jurado: primero el control. Trabajo por turnos con cupo (latido cada 30 minutos de 8 a
-- 22 de Argentina), tope en USD por tarea antes de arrancar, corte duro al llegar al cupo, un revisor
-- distinto del que produce y todo lo que sale va a «Para tu OK» (bandeja_claude, estado «lista»).
--
-- Qué hace (solo agrega; no cambia ni borra datos de otras tablas):
--  1. oficina_empresa_config: una sola fila. Interruptor «Empresa encendida/apagada» (arranca
--     APAGADA), topes del mes de Gemini (USD 5 de 30) y de Claude (USD 30 de 100), tope por tarea y
--     tareas por turno. Los topes nunca pasan el total de cada proveedor.
--  2. oficina_empresa_pisos y oficina_empresa_roles: el organigrama (6 pisos, un jefe y de 3 a 5
--     roles por piso). Es el mismo catálogo que src/lib/oficina/empresa/organigrama.ts (una prueba
--     compara los dos).
--  3. oficina_empresa_turnos: cada latido o «Correr un turno ahora», con su resultado. Un índice
--     único impide dos turnos corriendo a la vez.
--  4. oficina_empresa_tareas: la cola del Director (qué, de qué rubro, a qué piso, quién produce,
--     quién revisa, por qué, presupuesto y gasto). El revisor nunca es el mismo que produce.
--  5. oficina_empresa_registro: la Bitácora del Director y el libro de gastos de la empresa
--     (cada llamada de IA con su costo y proveedor). El cupo del día y del mes sale de acá.
--  6. Funciones de solo lectura para el servidor: gasto de la empresa por proveedor (día y mes) y
--     gasto de Gemini del mes que no es de la Oficina (para pausarla si los bots ya usaron el 70 %).
--  7. Tarea programada (pg_cron) que llama a /api/oficina/empresa/latido cada 30 minutos en el
--     horario. Si la empresa está apagada, la ruta no hace nada.
--
-- Repetible (if not exists / create or replace / on conflict do nothing). RLS activo, sin permisos
-- para anon ni authenticated; solo la clave de servicio. Sin borrados: el disparador de 0700
-- (claude_sin_borrar) impide DELETE en todas las tablas nuevas. Lo que sobra se archiva con motivo.
-- Depende de 0700 (función claude_sin_borrar) y de 0652/0686 (columnas de bandeja_claude).
--
-- Reversión (sin perder datos): apagar el interruptor desde el panel, o
--   update public.oficina_empresa_config set encendida = false where id = 1;
-- y sacar la tarea programada:
--   select cron.unschedule('oficina-empresa-latido');
-- Las tablas quedan sin uso (no molestan).
-- ---------------------------------------------------------------------
set lock_timeout = '5s';

-- 1) Configuración (una sola fila) ---------------------------------------
create table if not exists public.oficina_empresa_config (
  id smallint primary key default 1 check (id = 1),
  encendida boolean not null default false,
  gemini_mensual_usd numeric(10, 4) not null default 5 check (gemini_mensual_usd >= 0 and gemini_mensual_usd <= 30),
  claude_mensual_usd numeric(10, 4) not null default 30 check (claude_mensual_usd >= 0 and claude_mensual_usd <= 100),
  tope_tarea_usd numeric(10, 4) not null default 0.40 check (tope_tarea_usd > 0 and tope_tarea_usd <= 2),
  tareas_por_turno smallint not null default 2 check (tareas_por_turno between 1 and 5),
  actualizado_por text check (actualizado_por is null or char_length(actualizado_por) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.oficina_empresa_config (id) values (1) on conflict (id) do nothing;

-- 2) Pisos y roles --------------------------------------------------------
create table if not exists public.oficina_empresa_pisos (
  id text primary key check (id in ('direccion', 'landing_seo', 'panel', 'redes', 'cerebro', 'diseno')),
  numero smallint not null check (numero between 1 and 20),
  nombre text not null check (char_length(nombre) between 1 and 60),
  area text not null check (area in ('direccion', 'analisis', 'redes', 'diseno', 'seo', 'bots', 'ingenieria', 'asistente')),
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.oficina_empresa_roles (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,40}$'),
  piso_id text not null references public.oficina_empresa_pisos (id),
  oficio text not null check (char_length(oficio) between 1 and 60),
  area text not null check (area in ('direccion', 'analisis', 'redes', 'diseno', 'seo', 'bots', 'ingenieria', 'asistente')),
  puesto text not null check (char_length(puesto) between 1 and 40),
  jefe boolean not null default false,
  revisa boolean not null default false,
  produce text[] not null default '{}' check (produce <@ array['texto', 'analisis', 'codigo']::text[]),
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists oficina_empresa_roles_un_jefe_idx on public.oficina_empresa_roles (piso_id) where jefe;

insert into public.oficina_empresa_pisos (id, numero, nombre, area) values
  ('landing_seo', 1, 'Landing y SEO', 'seo'),
  ('panel', 2, 'Panel', 'ingenieria'),
  ('redes', 3, 'Redes', 'redes'),
  ('cerebro', 4, 'Cerebro', 'analisis'),
  ('diseno', 5, 'Diseño y preferencias', 'diseno'),
  ('direccion', 6, 'Dirección', 'direccion')
on conflict (id) do nothing;

insert into public.oficina_empresa_roles (id, piso_id, oficio, area, puesto, jefe, revisa, produce) values
  ('seo-tecnico', 'landing_seo', 'SEO técnico', 'seo', 'auditor-seo', true, true, array['analisis', 'codigo']),
  ('redactor-landings', 'landing_seo', 'Redactor de landings', 'seo', 'redactor-seo', false, false, array['texto']),
  ('conversion', 'landing_seo', 'Especialista en conversión', 'seo', 'conversion', false, false, array['analisis', 'texto']),
  ('competencia', 'landing_seo', 'Analista de competencia', 'seo', 'competencia', false, false, array['analisis']),
  ('visibilidad-ia', 'landing_seo', 'Visibilidad en IA', 'seo', 'ia-visibilidad', false, false, array['analisis', 'texto']),
  ('lider-tecnico', 'panel', 'Líder técnico', 'ingenieria', 'revisor', true, true, array['codigo']),
  ('front-end', 'panel', 'Front-end', 'ingenieria', 'desarrollador', false, false, array['codigo']),
  ('qa', 'panel', 'QA', 'ingenieria', 'pruebas', false, false, array['codigo', 'analisis']),
  ('seguridad', 'panel', 'Seguridad', 'ingenieria', 'seguridad', false, true, array['analisis', 'codigo']),
  ('guardia-errores', 'panel', 'Guardia de errores', 'ingenieria', 'guardia', false, false, array['analisis']),
  ('jefe-redes', 'redes', 'Jefe de redes', 'redes', 'estratega-contenido', true, true, array['texto', 'analisis']),
  ('community', 'redes', 'Community manager', 'redes', 'redactor-voz', false, false, array['texto']),
  ('guionista', 'redes', 'Guionista', 'redes', 'guionista', false, false, array['texto']),
  ('analista-redes', 'redes', 'Analista de redes', 'redes', 'analista-redes', false, false, array['analisis']),
  ('curador-memoria', 'cerebro', 'Curador de memoria', 'direccion', 'memoria', true, true, array['texto']),
  ('analista-datos', 'cerebro', 'Analista de datos', 'analisis', 'datos', false, false, array['analisis']),
  ('redactor-informes', 'cerebro', 'Redactor de informes', 'analisis', 'informes', false, false, array['texto']),
  ('vigia-cifras', 'cerebro', 'Vigía de cifras', 'analisis', 'alertas', false, false, array['analisis']),
  ('bibliotecario', 'cerebro', 'Bibliotecario', 'bots', 'conocimiento', false, false, array['texto']),
  ('director-arte', 'diseno', 'Director de arte', 'diseno', 'interfaz', true, true, array['analisis', 'codigo']),
  ('investigador-diseno', 'diseno', 'Investigador de diseño', 'diseno', 'investigador', false, false, array['analisis']),
  ('accesibilidad', 'diseno', 'Accesibilidad', 'diseno', 'accesibilidad', false, true, array['analisis', 'codigo']),
  ('maquetador', 'diseno', 'Maquetador', 'diseno', 'maquetador', false, false, array['codigo']),
  ('guardian-preferencias', 'diseno', 'Guardián de tus preferencias', 'asistente', 'jarvis', false, false, array['texto', 'analisis']),
  ('director', 'direccion', 'Director', 'direccion', 'director', true, true, array[]::text[]),
  ('estratega', 'direccion', 'Estratega', 'direccion', 'estratega', false, false, array['analisis', 'texto']),
  ('abogado-diablo', 'direccion', 'Abogado del diablo', 'direccion', 'abogado-diablo', false, true, array[]::text[]),
  ('control-calidad', 'direccion', 'Control de calidad', 'direccion', 'control', false, true, array[]::text[])
on conflict (id) do nothing;

-- 3) Turnos -----------------------------------------------------------------
create table if not exists public.oficina_empresa_turnos (
  id uuid primary key default gen_random_uuid(),
  origen text not null check (origen in ('cron', 'panel')),
  estado text not null default 'corriendo' check (estado in ('corriendo', 'terminado', 'salteado', 'cortado', 'error')),
  motivo text check (motivo is null or char_length(motivo) <= 600),
  asignadas smallint not null default 0 check (asignadas >= 0),
  entregadas smallint not null default 0 check (entregadas >= 0),
  gasto_gemini_usd numeric(12, 6) not null default 0 check (gasto_gemini_usd >= 0),
  gasto_claude_usd numeric(12, 6) not null default 0 check (gasto_claude_usd >= 0),
  inicio_at timestamptz not null default now(),
  fin_at timestamptz,
  created_at timestamptz not null default now()
);

-- Un solo turno corriendo a la vez (el servidor cierra los colgados antes de abrir uno nuevo).
create unique index if not exists oficina_empresa_turnos_uno_corriendo_idx on public.oficina_empresa_turnos (estado) where estado = 'corriendo';
create index if not exists oficina_empresa_turnos_recientes_idx on public.oficina_empresa_turnos (inicio_at desc);

-- 4) Cola de tareas -----------------------------------------------------------
create table if not exists public.oficina_empresa_tareas (
  id uuid primary key default gen_random_uuid(),
  clave text not null check (char_length(clave) between 1 and 200),
  fuente text not null check (fuente in ('salud', 'errores', 'auditoria', 'oficina', 'metricas', 'pendientes')),
  titulo text not null check (char_length(titulo) between 1 and 160),
  detalle text not null default '' check (char_length(detalle) <= 1500),
  referencia text check (referencia is null or char_length(referencia) <= 300),
  rubro text check (rubro is null or rubro in ('juridico', 'coberturas_medicas', 'agencia_0km', 'marketing')),
  piso_id text not null references public.oficina_empresa_pisos (id),
  tipo text not null check (tipo in ('texto', 'analisis', 'codigo')),
  gravedad smallint not null default 2 check (gravedad between 1 and 3),
  orden smallint not null default 0,
  productor_rol text not null references public.oficina_empresa_roles (id),
  revisor_rol text not null references public.oficina_empresa_roles (id),
  porque text not null default '' check (char_length(porque) <= 1200),
  presupuesto_usd numeric(12, 6) not null default 0 check (presupuesto_usd >= 0),
  tope_usd numeric(12, 6) not null default 0 check (tope_usd >= 0),
  estado text not null default 'en_cola' check (estado in ('en_cola', 'produciendo', 'revisando', 'entregada', 'trabada', 'archivada')),
  gasto_gemini_usd numeric(12, 6) not null default 0 check (gasto_gemini_usd >= 0),
  gasto_claude_usd numeric(12, 6) not null default 0 check (gasto_claude_usd >= 0),
  intentos smallint not null default 0 check (intentos >= 0),
  nota_revision text check (nota_revision is null or char_length(nota_revision) <= 800),
  motivo text check (motivo is null or char_length(motivo) <= 600),
  bandeja_id uuid references public.bandeja_claude (id),
  code_sesion_id uuid,
  rama text check (rama is null or rama ~ '^claude-panel/[0-9]{8}-[a-z0-9]{4,12}$'),
  turno_id uuid references public.oficina_empresa_turnos (id),
  tomada_at timestamptz,
  entregada_at timestamptz,
  archivado_at timestamptz,
  archivado_motivo text check (archivado_motivo is null or char_length(archivado_motivo) <= 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Un revisor distinto del que produce (decisión del jurado).
  constraint oficina_empresa_tareas_revisor_distinto check (revisor_rol <> productor_rol),
  -- Lo archivado lleva motivo.
  constraint oficina_empresa_tareas_archivo_con_motivo check (estado <> 'archivada' or (archivado_at is not null and archivado_motivo is not null))
);

-- La misma tarea no se repite mientras no se archive.
create unique index if not exists oficina_empresa_tareas_clave_idx on public.oficina_empresa_tareas (clave) where archivado_at is null;
create index if not exists oficina_empresa_tareas_activas_idx on public.oficina_empresa_tareas (estado, orden, created_at) where estado in ('en_cola', 'produciendo', 'revisando', 'trabada');
create index if not exists oficina_empresa_tareas_recientes_idx on public.oficina_empresa_tareas (updated_at desc);
create index if not exists oficina_empresa_tareas_bandeja_idx on public.oficina_empresa_tareas (bandeja_id) where bandeja_id is not null;

-- 5) Registro: Bitácora del Director y libro de gastos ---------------------------
create table if not exists public.oficina_empresa_registro (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('decision', 'asignacion', 'produccion', 'revision', 'entrega', 'aviso', 'corte', 'pausa', 'turno', 'config', 'error', 'archivo')),
  texto text not null check (char_length(texto) between 1 and 1200),
  proveedor text check (proveedor is null or proveedor in ('gemini', 'claude')),
  costo_usd numeric(12, 6) not null default 0 check (costo_usd >= 0),
  tarea_id uuid references public.oficina_empresa_tareas (id),
  turno_id uuid references public.oficina_empresa_turnos (id),
  created_at timestamptz not null default now(),
  -- El gasto lleva proveedor (así el cupo de cada uno sale de acá).
  constraint oficina_empresa_registro_gasto_con_proveedor check (costo_usd = 0 or proveedor is not null)
);

create index if not exists oficina_empresa_registro_recientes_idx on public.oficina_empresa_registro (created_at desc);
create index if not exists oficina_empresa_registro_gasto_idx on public.oficina_empresa_registro (created_at) where costo_usd > 0;

-- RLS, permisos y sin borrados ---------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['oficina_empresa_config', 'oficina_empresa_pisos', 'oficina_empresa_roles', 'oficina_empresa_turnos', 'oficina_empresa_tareas', 'oficina_empresa_registro'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to service_role', t);
    if not exists (select 1 from pg_trigger where tgname = t || '_sin_borrar') then
      execute format('create trigger %I before delete on public.%I for each statement execute function public.claude_sin_borrar()', t || '_sin_borrar', t);
    end if;
  end loop;
end;
$$;

-- 6) Gasto (solo lectura, para el servidor) --------------------------------------
-- Gasto de la empresa por proveedor: hoy y en el mes (desde las fechas que manda el servidor, en hora de Argentina).
create or replace function public.oficina_empresa_gasto(p_desde_dia timestamptz, p_desde_mes timestamptz)
returns table (proveedor text, dia_usd numeric, mes_usd numeric)
language sql
stable
security definer
set search_path = public
as $$
  select r.proveedor,
         coalesce(sum(r.costo_usd) filter (where r.created_at >= p_desde_dia), 0)::numeric,
         coalesce(sum(r.costo_usd), 0)::numeric
    from public.oficina_empresa_registro r
   where r.created_at >= least(p_desde_dia, p_desde_mes)
     and r.costo_usd > 0
     and r.proveedor is not null
   group by r.proveedor;
$$;

-- Tokens de Gemini del mes que NO son de la Oficina (bots y el resto del panel): los bots tienen prioridad.
create or replace function public.oficina_empresa_gemini_no_oficina(p_desde_mes timestamptz)
returns table (tokens_entrada bigint, tokens_salida bigint)
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(l.tokens_entrada), 0)::bigint,
         coalesce(sum(l.tokens_salida + l.tokens_razonamiento), 0)::bigint
    from public.agent_turn_logs l
   where l.created_at >= p_desde_mes
     and l.uso is distinct from 'oficina';
$$;

revoke all on function public.oficina_empresa_gasto(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.oficina_empresa_gemini_no_oficina(timestamptz) from public, anon, authenticated;
grant execute on function public.oficina_empresa_gasto(timestamptz, timestamptz) to service_role;
grant execute on function public.oficina_empresa_gemini_no_oficina(timestamptz) to service_role;

-- 7) Latido de la empresa (pg_cron) -----------------------------------------------
-- Cada 30 minutos entre las 11:00 y las 01:30 UTC (8:00 a 22:30 de Argentina). La ruta solo trabaja
-- de 8 a 22 y con la empresa encendida; si no, contesta sin hacer nada (no gasta).
do $$
declare
  v_url constant text := 'https://legal-crm-nine.vercel.app/api/oficina/empresa/latido';
  v_comando text;
begin
  if to_regclass('cron.job') is null then
    raise notice '0705: pg_cron no está habilitado; no se programa el latido de la empresa.';
    return;
  end if;
  if to_regnamespace('net') is null then
    raise notice '0705: pg_net no está habilitado; no se programa el latido de la empresa.';
    return;
  end if;
  if to_regclass('vault.decrypted_secrets') is null then
    raise notice '0705: Vault no está habilitado; no se programa el latido de la empresa.';
    return;
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'crm_cron_secret') then
    raise notice '0705: falta el secreto «crm_cron_secret» en Vault; no se programa el latido de la empresa.';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'oficina-empresa-latido' and username <> current_user) then
    raise notice '0705: el job oficina-empresa-latido es de otro usuario; no se toca (aplicar como ese usuario).';
    return;
  end if;

  v_comando := format(
    $cmd$select net.http_post(
      url := %L,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'crm_cron_secret' limit 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 290000
    );$cmd$,
    v_url
  );

  perform cron.schedule('oficina-empresa-latido', '*/30 0-1,11-23 * * *', v_comando);
  raise notice '0705: job oficina-empresa-latido definido (cada 30 minutos, de 8 a 22 de Argentina; la empresa arranca apagada).';
end $$;
