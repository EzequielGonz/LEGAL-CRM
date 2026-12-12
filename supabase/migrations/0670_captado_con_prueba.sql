-- ---------------------------------------------------------------------
-- 0670 · Captado con prueba, estado «Interesado» y revisión de captados
-- viejos (A6 del plan del 27/11, rama p5/captados).
--
-- Regla del dueño: captado es quien pidió o aceptó la llamada o que lo
-- contacte una persona (abogado, asesor, concesionaria o Kocos). En
-- Marketing, pedir presupuesto es «Interesado», no captado.
--
-- 1) capture_events: la prueba (cita textual del mensaje de la persona),
--    la base de la captación y la revocación con motivo. La captación deja
--    de ser irreversible: una revisión del dueño puede pasarla a Interesado
--    y deshacerlo. Nada se borra: el evento revocado queda guardado.
-- 2) opportunities: estado «Interesado» propio (sin tocar el CHECK de
--    capture_state): interest_state, interest_state_reason, interest_at.
-- 3) captados_revisiones: historial de lo que decidió el dueño en
--    «Revisar captados viejos», con «Deshacer».
-- 4) capture_register: ignora eventos revocados (si alguien vuelve a pedir
--    la llamada después de una revisión, se capta de nuevo) y guarda la
--    prueba (p_basis, p_call_quote) en el mismo insert del evento: una
--    captación nueva con prueba nunca queda con basis null.
-- 4b) Completa la prueba de las captaciones registradas con el código nuevo
--    antes de aplicar 0670 (quedó anotada en opportunity_events).
-- 5) captados_revisar / captados_deshacer: cambios atómicos por fila. Pasar a
--    Interesado suspende la llamada del captado (0653) y Deshacer la repone.
--    Un captado sin evento (antes de 0203, o de la limpieza del 13/11) se
--    puede revisar: se le crea el evento (actor 'sistema', sin prueba) y se
--    decide sobre ese. Si ya estaba derivado, sigue derivado y queda anotado.
--
-- ORDEN: aplicar 0670 ANTES de publicar el código de la rama p5/captados.
-- Si el código sale antes, capta igual (sin la prueba en el evento) y anota
-- la prueba aparte; al aplicar 0670 se completa sola (paso 4b).
--
-- Repetible (if not exists / create or replace). Con RLS, sin permisos para
-- la clave pública. Sin borrados de datos. SIN APLICAR: la aplica el dueño.
--
-- Reversión (manual; no se pierden datos de captación):
--   drop function if exists public.captados_deshacer(uuid, uuid, text);
--   drop function if exists public.captados_revisar(uuid, uuid, text, text);
--   drop function if exists public.capture_register(uuid, text, text, jsonb, text, text, text);
--   -- volver a crear capture_register(uuid, text, text, jsonb, text) con el cuerpo de 0203 y sus permisos;
--   -- solo si no hay eventos revocados:
--   drop index if exists public.capture_events_vigente_por_oportunidad;
--   alter table public.capture_events add constraint capture_events_opportunity_id_key unique (opportunity_id);
--   La tabla captados_revisiones y las columnas nuevas pueden quedar.
--
-- 11/12 (Dirección): todo el archivo va dentro de una transacción (begin … commit). Borra la firma vieja de
-- capture_register y la unicidad capture_events_opportunity_id_key y las vuelve a crear: si algo falla a mitad,
-- se deshace entero y la base queda como estaba (nunca sin la función ni sin la unicidad).
-- Comprobar después de aplicar:
--   select pg_get_function_identity_arguments(p.oid) from pg_proc p
--     where p.proname = 'capture_register' and p.pronamespace = 'public'::regnamespace;
--     -- una sola fila, con 7 argumentos (uuid, text, text, jsonb, text, text, text)
--   select indexdef from pg_indexes where schemaname = 'public' and indexname = 'capture_events_vigente_por_oportunidad';
--     -- CREATE UNIQUE INDEX … WHERE (revoked_at IS NULL)
-- ---------------------------------------------------------------------

begin;

set local lock_timeout = '5s';

-- 1) Prueba, base y revocación del evento de captación.
alter table public.capture_events
  add column if not exists call_quote text,
  add column if not exists basis text,
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_by text,
  add column if not exists revoked_reason text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'capture_events_basis_check') then
    alter table public.capture_events add constraint capture_events_basis_check
      check (basis is null or basis in ('cita_textual', 'operador', 'confirmado_dueno'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'capture_events_call_quote_len') then
    alter table public.capture_events add constraint capture_events_call_quote_len
      check (call_quote is null or length(call_quote) <= 600);
  end if;
end $$;

-- Un solo evento VIGENTE por oportunidad (antes: uno solo para siempre).
alter table public.capture_events drop constraint if exists capture_events_opportunity_id_key;
create unique index if not exists capture_events_vigente_por_oportunidad
  on public.capture_events (opportunity_id) where revoked_at is null;
create index if not exists capture_events_opportunity_idx
  on public.capture_events (opportunity_id, created_at desc);

-- 2) Estado «Interesado» (separado de la captación).
alter table public.opportunities
  add column if not exists interest_state text,
  add column if not exists interest_state_reason text,
  add column if not exists interest_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'opportunities_interest_state_check') then
    alter table public.opportunities add constraint opportunities_interest_state_check
      check (interest_state is null or interest_state = 'interesado');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'opportunities_interest_state_reason_check') then
    alter table public.opportunities add constraint opportunities_interest_state_reason_check
      check (interest_state_reason is null or interest_state_reason in ('pidio_presupuesto', 'revision_captado', 'sin_prueba_de_llamada', 'operador'));
  end if;
end $$;
create index if not exists opportunities_interesados_idx
  on public.opportunities (rubro_id, interest_at desc) where interest_state = 'interesado';

-- 3) Historial de la revisión de captados viejos.
create table if not exists public.captados_revisiones (
  id uuid primary key default gen_random_uuid(),
  rubro_id uuid not null references public.rubros(id),
  opportunity_id uuid not null references public.opportunities(id) on delete restrict,
  capture_event_id uuid not null references public.capture_events(id) on delete restrict,
  decision text not null check (decision in ('interesado', 'confirmado')),
  nota text check (nota is null or length(nota) <= 500),
  antes jsonb not null default '{}'::jsonb,
  created_by text not null default 'operador',
  created_at timestamptz not null default now(),
  deshecho_at timestamptz,
  deshecho_by text
);
create index if not exists captados_revisiones_rubro_idx on public.captados_revisiones (rubro_id, created_at desc);
-- Una sola decisión vigente por evento.
create unique index if not exists captados_revisiones_vigente
  on public.captados_revisiones (capture_event_id) where deshecho_at is null;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'captados_revisiones_no_delete') then
    create trigger captados_revisiones_no_delete before delete on public.captados_revisiones
      for each row execute function public.prevent_hard_delete();
  end if;
end $$;

-- 4) Registro atómico de la captación: ignora los eventos revocados y guarda la
--    prueba en el mismo insert. Se reemplaza la firma de 5 parámetros por una de 7
--    con los dos nuevos opcionales (las llamadas con 5 parámetros siguen andando);
--    se quita la vieja para que no haya dos funciones con el mismo nombre.
drop function if exists public.capture_register(uuid, text, text, jsonb, text);
create or replace function public.capture_register(
  p_opportunity uuid,
  p_actor text,
  p_evidence text,
  p_warnings jsonb default '[]'::jsonb,
  p_zone text default 'sin_confirmar',
  p_basis text default null,
  p_call_quote text default null
)
returns table (event_id uuid, created boolean)
language plpgsql
set search_path = public
as $$
declare
  v_opp public.opportunities%rowtype;
  v_event uuid;
  v_previos int;
  v_recipients jsonb;
  v_zone text := case when p_zone in ('amba', 'fuera', 'sin_confirmar') then p_zone else 'sin_confirmar' end;
  v_basis text := case when p_basis in ('cita_textual', 'operador') then p_basis else null end;
  v_quote text := nullif(left(btrim(coalesce(p_call_quote, '')), 600), '');
  r jsonb;
begin
  if p_actor not in ('ia', 'operador', 'sistema') then raise exception 'actor inválido'; end if;
  if p_evidence is null or length(btrim(p_evidence)) = 0 then raise exception 'La captación necesita evidencia'; end if;

  select * into v_opp from public.opportunities where id = p_opportunity for update;
  if not found then raise exception 'Oportunidad inexistente'; end if;

  select ce.id into v_event from public.capture_events ce where ce.opportunity_id = p_opportunity and ce.revoked_at is null;
  if v_event is not null then
    return query select v_event, false;
    return;
  end if;

  -- Si hubo una captación revocada, el evento nuevo lleva otra clave.
  select count(*) into v_previos from public.capture_events ce where ce.opportunity_id = p_opportunity;

  insert into public.capture_events (event_key, rubro_id, opportunity_id, contact_id, conversation_id, actor, evidence, warnings, location_zone, basis, call_quote)
  values ('captacion:' || p_opportunity::text || case when v_previos > 0 then ':' || (v_previos + 1)::text else '' end,
          v_opp.rubro_id, v_opp.id, v_opp.contact_id, v_opp.conversation_id,
          p_actor, left(btrim(p_evidence), 2000), coalesce(p_warnings, '[]'::jsonb), v_zone, v_basis, v_quote)
  returning id into v_event;

  update public.opportunities
     set capture_state = 'captado',
         captured_at = coalesce(captured_at, now()),
         capture_reason = null,
         capture_warnings = coalesce(p_warnings, '[]'::jsonb),
         location_zone = v_zone,
         updated_at = now()
   where id = p_opportunity;

  insert into public.opportunity_events (opportunity_id, actor, dimension, from_value, to_value, reason, detail)
  values (p_opportunity, p_actor, 'captacion', v_opp.capture_state, 'captado', left(btrim(p_evidence), 500),
          jsonb_build_object('evento', v_event, 'advertencias', coalesce(p_warnings, '[]'::jsonb), 'zona', v_zone));

  update public.followup_tasks
     set status = 'cancelada', status_reason = 'captado', resolved_at = now(), resolved_by = 'sistema', updated_at = now()
   where opportunity_id = p_opportunity and status in ('programada', 'pendiente', 'conflicto');
  update public.cita_tareas
     set status = 'cancelada', status_reason = 'captado', updated_at = now()
   where opportunity_id = p_opportunity and kind = 'reagendamiento' and status = 'programada';

  select coalesce(capture_notice_recipients, '[]'::jsonb) into v_recipients from public.rubros where id = v_opp.rubro_id;
  if jsonb_typeof(v_recipients) <> 'array' or jsonb_array_length(v_recipients) = 0 then
    insert into public.capture_notices (capture_event_id, rubro_id, recipient_key, recipient_label, status)
    values (v_event, v_opp.rubro_id, 'sin_destinatario', null, 'sin_destinatario')
    on conflict (capture_event_id, recipient_key) do nothing;
  else
    for r in select * from jsonb_array_elements(v_recipients) loop
      if coalesce(r->>'clave', '') <> '' then
        insert into public.capture_notices (capture_event_id, rubro_id, recipient_key, recipient_label, status)
        values (v_event, v_opp.rubro_id, r->>'clave', r->>'nombre', 'pendiente')
        on conflict (capture_event_id, recipient_key) do nothing;
      end if;
    end loop;
  end if;

  return query select v_event, true;
end;
$$;

-- 4b) Captaciones registradas con el código nuevo antes de aplicar 0670: la prueba
--     quedó anotada en opportunity_events (to_value 'prueba'). Se completa una sola
--     vez y solo donde basis sigue vacío (repetible).
update public.capture_events ce
   set basis = x.basis,
       call_quote = coalesce(ce.call_quote, x.cita)
  from (
    select distinct on (oe.detail->>'evento')
           (oe.detail->>'evento')::uuid as evento,
           oe.opportunity_id,
           oe.detail->'prueba'->>'basis' as basis,
           nullif(left(btrim(coalesce(oe.detail->'prueba'->>'cita', '')), 600), '') as cita
      from public.opportunity_events oe
     where oe.dimension = 'captacion'
       and oe.to_value = 'prueba'
       and oe.detail->>'evento' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       and oe.detail->'prueba'->>'basis' in ('cita_textual', 'operador')
     order by oe.detail->>'evento', oe.at desc
  ) x
 where ce.id = x.evento
   and ce.opportunity_id = x.opportunity_id
   and ce.basis is null;

-- 5a) El dueño decide sobre un captado viejo: «confirmado» o «interesado».
--     Si el captado no tiene evento (antes de 0203 o de la limpieza del 13/11), se le
--     crea uno (actor 'sistema', sin prueba, evidencia = el motivo que quedó anotado)
--     y se decide sobre ese, así Deshacer funciona igual.
create or replace function public.captados_revisar(
  p_opportunity uuid,
  p_rubro uuid,
  p_decision text,
  p_nota text default null
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_opp public.opportunities%rowtype;
  v_ev public.capture_events%rowtype;
  v_rev uuid;
  v_nota text := nullif(left(btrim(coalesce(p_nota, '')), 500), '');
  v_tareas jsonb := '[]'::jsonb;
  v_citas jsonb := '[]'::jsonb;
  v_creado boolean := false;
  v_previos int;
begin
  if p_decision not in ('interesado', 'confirmado') then raise exception 'Decisión no válida'; end if;
  select * into v_opp from public.opportunities where id = p_opportunity for update;
  if not found then raise exception 'Oportunidad inexistente'; end if;
  -- Rubros separados: nunca se toca una persona de otro perfil.
  if v_opp.rubro_id is distinct from p_rubro then raise exception 'La persona es de otro perfil'; end if;
  if v_opp.capture_state <> 'captado' then raise exception 'Ya no está captada'; end if;
  select * into v_ev from public.capture_events where opportunity_id = p_opportunity and revoked_at is null for update;
  if not found then
    if v_opp.contact_id is null then raise exception 'No hay captación vigente'; end if;
    select count(*) into v_previos from public.capture_events where opportunity_id = p_opportunity;
    insert into public.capture_events (event_key, rubro_id, opportunity_id, contact_id, conversation_id, actor, evidence, warnings, location_zone, created_at)
    values ('captacion:' || p_opportunity::text || ':revision' || case when v_previos > 0 then ':' || (v_previos + 1)::text else '' end,
            v_opp.rubro_id, v_opp.id, v_opp.contact_id, v_opp.conversation_id, 'sistema',
            left(coalesce(nullif(btrim(v_opp.capture_reason), ''), 'Captado antes de la regla de la prueba: no quedó evento de captación'), 2000),
            coalesce(v_opp.capture_warnings, '[]'::jsonb),
            case when v_opp.location_zone in ('amba', 'fuera', 'sin_confirmar') then v_opp.location_zone else 'sin_confirmar' end,
            coalesce(v_opp.captured_at, now()))
    returning * into v_ev;
    v_creado := true;
  end if;
  if exists (select 1 from public.captados_revisiones where capture_event_id = v_ev.id and deshecho_at is null) then
    raise exception 'Ya se revisó';
  end if;

  insert into public.captados_revisiones (rubro_id, opportunity_id, capture_event_id, decision, nota, antes)
  values (v_opp.rubro_id, v_opp.id, v_ev.id, p_decision, v_nota, jsonb_build_object(
    'capture_state', v_opp.capture_state,
    'captured_at', v_opp.captured_at,
    'interest_state', v_opp.interest_state,
    'interest_state_reason', v_opp.interest_state_reason,
    'interest_at', v_opp.interest_at,
    'basis', v_ev.basis,
    'derivation_state', v_opp.derivation_state,
    'evento_creado_en_revision', v_creado))
  returning id into v_rev;

  if p_decision = 'confirmado' then
    update public.capture_events set basis = 'confirmado_dueno' where id = v_ev.id;
    insert into public.opportunity_events (opportunity_id, actor, dimension, from_value, to_value, reason, detail)
    values (v_opp.id, 'operador', 'revision', 'captado', 'captado_confirmado',
            coalesce(v_nota, 'Revisión: el dueño confirmó que pidió o aceptó la llamada'),
            jsonb_build_object('revision', v_rev, 'evento', v_ev.id));
  else
    update public.capture_events
       set revoked_at = now(), revoked_by = 'operador',
           revoked_reason = coalesce(v_nota, 'Revisión: no pidió ni aceptó la llamada')
     where id = v_ev.id;
    -- La llamada del captado (0653) se suspende: sin captado no se le manda la pregunta del
    -- día ni los recordatorios. Queda anotado qué se suspendió para poder deshacerlo.
    select coalesce(jsonb_agg(id), '[]'::jsonb) into v_tareas from public.cita_tareas
     where opportunity_id = v_opp.id and status = 'programada'
       and kind in ('llamada_pregunta', 'recordatorio_dia_antes', 'recordatorio_1h');
    update public.cita_tareas
       set status = 'cancelada', status_reason = 'revision_interesado', updated_at = now()
     where id in (select (jsonb_array_elements_text(v_tareas))::uuid);
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'status', status)), '[]'::jsonb) into v_citas
      from public.appointments
     where opportunity_id = v_opp.id and kind = 'llamada' and status in ('pendiente', 'confirmada');
    update public.appointments set status = 'cancelada'
     where id in (select (x->>'id')::uuid from jsonb_array_elements(v_citas) x);
    update public.captados_revisiones
       set antes = antes || jsonb_build_object('tareas_suspendidas', v_tareas, 'citas_suspendidas', v_citas)
     where id = v_rev;
    update public.opportunities
       set capture_state = 'en_conversacion',
           captured_at = null,
           interest_state = 'interesado',
           interest_state_reason = 'revision_captado',
           interest_at = coalesce(interest_at, now()),
           updated_at = now()
     where id = v_opp.id;
    insert into public.opportunity_events (opportunity_id, actor, dimension, from_value, to_value, reason, detail)
    values (v_opp.id, 'operador', 'captacion', 'captado', 'en_conversacion',
            coalesce(v_nota, 'Revisión: pasa a Interesado (no pidió ni aceptó la llamada)'),
            jsonb_build_object('revision', v_rev, 'evento_revocado', v_ev.id));
    -- Si ya se le había pasado al profesional, eso pasó de verdad: sigue derivado y queda anotado.
    -- Deja de contar en «Derivados» (que cuenta solo captados); Deshacer lo vuelve a contar.
    if v_opp.derivation_state = 'derivado' then
      insert into public.opportunity_events (opportunity_id, actor, dimension, from_value, to_value, reason, detail)
      values (v_opp.id, 'operador', 'derivacion', 'derivado', 'derivado',
              'Revisión: pasó a Interesado ya derivado. Sigue marcado como derivado, pero no cuenta en «Derivados» mientras no sea captado',
              jsonb_build_object('revision', v_rev));
    end if;
  end if;
  return v_rev;
end;
$$;

-- 5b) Deshacer una decisión de la revisión (vuelve todo a como estaba).
create or replace function public.captados_deshacer(
  p_revision uuid,
  p_rubro uuid,
  p_actor text default 'operador'
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_rev public.captados_revisiones%rowtype;
  v_opp public.opportunities%rowtype;
begin
  select * into v_rev from public.captados_revisiones where id = p_revision for update;
  if not found then raise exception 'Revisión inexistente'; end if;
  if v_rev.rubro_id is distinct from p_rubro then raise exception 'La revisión es de otro perfil'; end if;
  if v_rev.deshecho_at is not null then raise exception 'Ya se deshizo'; end if;
  select * into v_opp from public.opportunities where id = v_rev.opportunity_id for update;

  if v_rev.decision = 'confirmado' then
    update public.capture_events set basis = v_rev.antes->>'basis' where id = v_rev.capture_event_id;
    insert into public.opportunity_events (opportunity_id, actor, dimension, from_value, to_value, reason, detail)
    values (v_opp.id, coalesce(p_actor, 'operador'), 'revision', 'captado_confirmado', 'captado', 'Deshacer: vuelve a «captado viejo a revisar»',
            jsonb_build_object('revision', v_rev.id));
  else
    if v_opp.capture_state not in ('en_conversacion', 'en_seguimiento') then
      raise exception 'La persona cambió de estado después de la revisión: revisala a mano';
    end if;
    if exists (select 1 from public.capture_events where opportunity_id = v_opp.id and revoked_at is null) then
      raise exception 'La persona ya volvió a captarse';
    end if;
    update public.capture_events set revoked_at = null, revoked_by = null, revoked_reason = null where id = v_rev.capture_event_id;
    -- Vuelve la llamada suspendida (si no hay otra abierta) y solo los avisos que todavía no vencieron.
    update public.appointments a
       set status = (x->>'status')::appointment_status
      from jsonb_array_elements(coalesce(v_rev.antes->'citas_suspendidas', '[]'::jsonb)) x
     where a.id = (x->>'id')::uuid and a.status = 'cancelada'
       and not exists (select 1 from public.appointments o
                        where o.opportunity_id = v_opp.id and o.kind = 'llamada'
                          and o.status in ('pendiente', 'confirmada') and o.id <> a.id);
    update public.cita_tareas
       set status = 'programada', status_reason = null, updated_at = now()
     where id in (select (jsonb_array_elements_text(coalesce(v_rev.antes->'tareas_suspendidas', '[]'::jsonb)))::uuid)
       and status = 'cancelada' and status_reason = 'revision_interesado' and scheduled_at > now();
    update public.opportunities
       set capture_state = coalesce(v_rev.antes->>'capture_state', 'captado'),
           captured_at = (v_rev.antes->>'captured_at')::timestamptz,
           interest_state = v_rev.antes->>'interest_state',
           interest_state_reason = v_rev.antes->>'interest_state_reason',
           interest_at = (v_rev.antes->>'interest_at')::timestamptz,
           updated_at = now()
     where id = v_opp.id;
    insert into public.opportunity_events (opportunity_id, actor, dimension, from_value, to_value, reason, detail)
    values (v_opp.id, coalesce(p_actor, 'operador'), 'captacion', v_opp.capture_state, 'captado', 'Deshacer: vuelve a captado',
            jsonb_build_object('revision', v_rev.id, 'evento', v_rev.capture_event_id));
  end if;

  update public.captados_revisiones set deshecho_at = now(), deshecho_by = coalesce(p_actor, 'operador') where id = v_rev.id;
  return v_rev.id;
end;
$$;

-- 6) Permisos: solo la clave de servicio (servidor, después del PIN).
alter table public.captados_revisiones enable row level security;
revoke all on public.captados_revisiones from anon, authenticated;
grant select, insert, update on public.captados_revisiones to service_role;
revoke all on function public.capture_register(uuid, text, text, jsonb, text, text, text) from public, anon, authenticated;
grant execute on function public.capture_register(uuid, text, text, jsonb, text, text, text) to service_role;
revoke all on function public.captados_revisar(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.captados_revisar(uuid, uuid, text, text) to service_role;
revoke all on function public.captados_deshacer(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.captados_deshacer(uuid, uuid, text) to service_role;

commit;
