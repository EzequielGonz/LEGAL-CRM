-- ---------------------------------------------------------------------
-- 0723 · Memoria que aprende de resultados verificables (25/12, etapa 2 del plan)
--
-- Qué hace (solo agrega; no cambia ni borra filas):
--  1. cerebro_conocimiento: motivo, evidencia, vigencia, responsable, clase
--     (dato, conversación, recomendación o regla aprobada), alcance (sesión,
--     negocio o común) y a qué anotación reemplaza. Las filas que ya estaban
--     quedan igual: el panel deduce su clase y su alcance.
--  2. cerebro_corregir_conocimiento(): guarda la corrección y archiva la
--     anterior en un solo paso, con el motivo a la vista. Si un pendiente
--     apuntaba a la anterior, pasa a apuntar a la nueva.
--  3. decisiones_dueno: motivo y vigencia; el historial los conserva.
--
-- Repetible sin error. RLS activado y sin permisos para la clave pública.
-- Nada se borra: un disparador rechaza el DELETE también en el conocimiento.
-- Mientras no se aplique, el panel sigue leyendo y guardando como antes, y
-- avisa si se le pide algo que necesita estas columnas.
--
-- Reversión (sin perder datos): dejar las columnas sin uso. Si hiciera falta,
-- `drop function public.cerebro_corregir_conocimiento(...)` y volver a crear
-- `decisiones_dueno_historial()` tal como está en la 0718.
-- ---------------------------------------------------------------------

set lock_timeout = '5s';

-- 1) Conocimiento -------------------------------------------------------
alter table public.cerebro_conocimiento add column if not exists motivo text;
alter table public.cerebro_conocimiento add column if not exists evidencia text;
alter table public.cerebro_conocimiento add column if not exists responsable text;
alter table public.cerebro_conocimiento add column if not exists vigente_hasta timestamptz;
alter table public.cerebro_conocimiento add column if not exists clase text;
alter table public.cerebro_conocimiento add column if not exists alcance text;
alter table public.cerebro_conocimiento add column if not exists sesion text;
alter table public.cerebro_conocimiento add column if not exists reemplaza_id uuid references public.cerebro_conocimiento(id);
alter table public.cerebro_conocimiento add column if not exists motivo_archivo text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cerebro_conocimiento_textos_0723'
                 and conrelid = 'public.cerebro_conocimiento'::regclass) then
    alter table public.cerebro_conocimiento add constraint cerebro_conocimiento_textos_0723 check (
      coalesce(char_length(motivo), 0) <= 400
      and coalesce(char_length(evidencia), 0) <= 500
      and coalesce(char_length(responsable), 0) <= 60
      and coalesce(char_length(sesion), 0) <= 80
      and coalesce(char_length(motivo_archivo), 0) <= 400);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cerebro_conocimiento_clase_0723'
                 and conrelid = 'public.cerebro_conocimiento'::regclass) then
    -- Una conversación nunca sale de su sesión.
    alter table public.cerebro_conocimiento add constraint cerebro_conocimiento_clase_0723 check (
      clase is null
      or (clase = 'conversacion' and alcance is not null and alcance = 'sesion')
      or clase in ('dato', 'recomendacion', 'regla_aprobada'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cerebro_conocimiento_alcance_0723'
                 and conrelid = 'public.cerebro_conocimiento'::regclass) then
    alter table public.cerebro_conocimiento add constraint cerebro_conocimiento_alcance_0723 check (
      alcance is null
      or (alcance = 'comun' and rubro_id is null)
      or (alcance = 'negocio' and rubro_id is not null)
      or (alcance = 'sesion' and sesion is not null and vigente_hasta is not null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cerebro_conocimiento_reemplazo_0723'
                 and conrelid = 'public.cerebro_conocimiento'::regclass) then
    -- Quien reemplaza dice por qué, y nadie se reemplaza a sí mismo.
    alter table public.cerebro_conocimiento add constraint cerebro_conocimiento_reemplazo_0723 check (
      reemplaza_id is null or (reemplaza_id <> id and motivo is not null));
  end if;
end $$;

-- Cada anotación se reemplaza una sola vez: la siguiente corrección va sobre la nueva.
create unique index if not exists cerebro_conocimiento_reemplaza_uk
  on public.cerebro_conocimiento (reemplaza_id) where reemplaza_id is not null;

alter table public.cerebro_conocimiento enable row level security;
revoke all on public.cerebro_conocimiento from anon, authenticated;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'cerebro_conocimiento_no_delete'
                 and tgrelid = 'public.cerebro_conocimiento'::regclass) then
    create trigger cerebro_conocimiento_no_delete before delete on public.cerebro_conocimiento
      for each row execute function public.prevent_hard_delete();
  end if;
end $$;

-- 2) Corregir en un solo paso -------------------------------------------
create or replace function public.cerebro_corregir_conocimiento(
  p_id uuid,
  p_rubro_id uuid,
  p_tipo text,
  p_titulo text,
  p_contenido text,
  p_fuente text,
  p_motivo text,
  p_evidencia text default null,
  p_responsable text default null,
  p_vigente_hasta timestamptz default null,
  p_clase text default null
) returns setof public.cerebro_conocimiento
language plpgsql
set search_path to ''
as $function$
declare
  v_vieja public.cerebro_conocimiento;
  v_nueva public.cerebro_conocimiento;
begin
  if coalesce(char_length(btrim(p_motivo)), 0) < 5 then
    raise exception 'falta_motivo' using errcode = 'P0001';
  end if;
  select * into v_vieja from public.cerebro_conocimiento where id = p_id for update;
  -- Otro negocio no se nombra: para quien pregunta, no existe.
  if not found or (v_vieja.rubro_id is not null and v_vieja.rubro_id is distinct from p_rubro_id) then
    raise exception 'no_encontrada' using errcode = 'P0001';
  end if;
  if v_vieja.archivada_at is not null then
    raise exception 'ya_archivada' using errcode = 'P0001';
  end if;

  insert into public.cerebro_conocimiento
    (rubro_id, tipo, titulo, contenido, fuente, creado_por, motivo, evidencia, responsable,
     vigente_hasta, clase, alcance, sesion, reemplaza_id)
  values
    (v_vieja.rubro_id, p_tipo, p_titulo, p_contenido, p_fuente, 'operador', btrim(p_motivo), p_evidencia,
     p_responsable, coalesce(p_vigente_hasta, case when v_vieja.alcance = 'sesion' then v_vieja.vigente_hasta end),
     p_clase, coalesce(v_vieja.alcance, case when v_vieja.rubro_id is null then 'comun' else 'negocio' end),
     v_vieja.sesion, v_vieja.id)
  returning * into v_nueva;

  update public.cerebro_conocimiento
     set archivada_at = now(), motivo_archivo = btrim(p_motivo)
   where id = v_vieja.id;

  -- «Deshacer» la respuesta de un pendiente archiva la regla corregida, no la vieja.
  update public.cerebro_pendientes set conocimiento_id = v_nueva.id where conocimiento_id = v_vieja.id;

  return next v_nueva;
end $function$;

revoke all on function public.cerebro_corregir_conocimiento(uuid, uuid, text, text, text, text, text, text, text, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.cerebro_corregir_conocimiento(uuid, uuid, text, text, text, text, text, text, text, timestamptz, text)
  to service_role;

-- 3) Decisiones del dueño -----------------------------------------------
alter table public.decisiones_dueno add column if not exists motivo text;
alter table public.decisiones_dueno add column if not exists vigente_hasta timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'decisiones_dueno_motivo_0723'
                 and conrelid = 'public.decisiones_dueno'::regclass) then
    alter table public.decisiones_dueno add constraint decisiones_dueno_motivo_0723
      check (motivo is null or char_length(motivo) <= 400);
  end if;
end $$;

-- Igual que en la 0718, más el motivo y la vigencia de la decisión que queda atrás.
create or replace function public.decisiones_dueno_historial()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  new.actualizado_at := now();
  if old.estado <> 'pendiente' and new.decidido_at is distinct from old.decidido_at then
    new.historial := (
      select coalesce(jsonb_agg(e order by n), '[]'::jsonb)
      from (
        select e, n
        from jsonb_array_elements(
          coalesce(old.historial, '[]'::jsonb)
          || jsonb_build_array(jsonb_build_object(
               'estado', old.estado,
               'decidido_at', old.decidido_at,
               'decidido_por', old.decidido_por,
               'firma', old.firma,
               'motivo', old.motivo,
               'vigente_hasta', old.vigente_hasta))
        ) with ordinality as t(e, n)
        order by n desc
        limit 50
      ) ultimas
    );
  end if;
  return new;
end $function$;
revoke all on function public.decisiones_dueno_historial() from public, anon, authenticated;
