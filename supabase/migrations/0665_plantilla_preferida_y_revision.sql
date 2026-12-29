-- 0665 · Plantillas por uso: elegida a mano, reapertura y revisión (05/12, plan A4).
-- SIN APLICAR: la aplica el dueño. Repetible sin error, en una transacción.
-- Sin borrados. Sin permisos nuevos: las tablas ya tienen RLS y la clave pública no las ve.
--
-- 1) template_assignments.preferida: la plantilla que se eligió a mano para un uso en una línea
--    (vista «Plantillas por uso»). Una sola por línea y uso. Nadie queda elegido al aplicar:
--    el motor sigue mandando la más nueva hasta que alguien elija (mismo comportamiento de hoy).
-- 2) Propósito nuevo «reapertura» (volver a escribir a mano con la ventana de 24 h vencida).
-- 3) whatsapp_templates.revision_motivo / revision_marcada_at: marca para revisar una plantilla
--    aprobada que promete algo que el rubro no promete. No se borra ni se bloquea: se avisa.
--    Se marca autos_base_fria_a («financiación y entrega rápida»; Autos no promete financiación,
--    cuotas, stock ni entrega).
-- 4) Función elegir_plantilla_preferida (06/12, revisión de Ingeniería): quitar la elegida anterior y
--    marcar la nueva en una sola transacción, con un candado por línea y uso. Así no queda la línea
--    sin elegida si algo falla a mitad de camino, y dos pedidos a la vez no chocan con el índice único.
--    Solo la usa el servidor (clave de servicio); sin permisos para anon ni authenticated.
--
-- Reversión (manual, sin borrar filas):
--   update public.template_assignments set preferida = false where preferida;
--   update public.whatsapp_templates set revision_motivo = null, revision_marcada_at = null
--    where name = 'autos_base_fria_a';
--   (las columnas, el índice y el valor «reapertura» del control pueden quedar: sin uso no cambian nada;
--    para volver al control anterior, desactivar antes las asignaciones de «reapertura».)
--   La función puede quedar: sin llamadas no cambia nada (el panel vuelve a hacerlo en dos pasos).

begin;

set local lock_timeout = '5s';

-- 1) Elegida a mano.
alter table public.template_assignments add column if not exists preferida boolean not null default false;
create unique index if not exists template_assignments_una_preferida
  on public.template_assignments (line_id, purpose)
  where active and preferida;

-- 2) Propósito «reapertura».
alter table public.template_assignments drop constraint if exists template_assignments_purpose_check;
alter table public.template_assignments add constraint template_assignments_purpose_check
  check (purpose in ('campana', 'seguimiento', 'seguimiento_3', 'recontacto', 'reapertura',
                     'reagendamiento', 'inicio_cita', 'aviso_interno', 'formulario'));

-- 3) Revisión.
alter table public.whatsapp_templates add column if not exists revision_motivo text;
alter table public.whatsapp_templates add column if not exists revision_marcada_at timestamptz;

with marcadas as (
  update public.whatsapp_templates
     set revision_motivo = 'Promete financiación y entrega rápida: Autos no promete financiación, cuotas, stock ni entrega (regla de captación). Revisala antes de volver a usarla.',
         revision_marcada_at = now()
   where name = 'autos_base_fria_a'
     and revision_motivo is null
  returning id, name, language
)
insert into public.ops_change_log (actor, action, target, before, after, note)
select 'migracion_0665', 'marcar_plantilla_revision', 'whatsapp_templates:' || id,
       jsonb_build_object('revision_motivo', null),
       jsonb_build_object('name', name, 'language', language),
       'Plan A4 (05/12): no se borra ni se bloquea, se avisa en la interfaz'
  from marcadas;

-- 4) Elegir en un solo paso.
create or replace function public.elegir_plantilla_preferida(p_line uuid, p_purpose text, p_assignment uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  antes uuid[];
begin
  -- Un pedido a la vez por línea y uso.
  perform pg_advisory_xact_lock(hashtext('elegir_plantilla_preferida:' || p_line::text || ':' || p_purpose));

  if p_assignment is not null and not exists (
       select 1 from public.template_assignments
        where id = p_assignment and line_id = p_line and purpose = p_purpose and active) then
    raise exception 'La asignación no es de esa línea y uso, o está desactivada' using errcode = 'P0002';
  end if;

  with u as (
    update public.template_assignments set preferida = false, updated_at = now()
     where line_id = p_line and purpose = p_purpose and preferida
       and (p_assignment is null or id <> p_assignment)
    returning id)
  select coalesce(array_agg(id), '{}') into antes from u;

  if p_assignment is not null then
    update public.template_assignments set preferida = true, updated_at = now()
     where id = p_assignment and not preferida;
  end if;

  return jsonb_build_object('antes', to_jsonb(antes), 'preferida', p_assignment);
end $$;

revoke all on function public.elegir_plantilla_preferida(uuid, text, uuid) from public;
revoke all on function public.elegir_plantilla_preferida(uuid, text, uuid) from anon;
revoke all on function public.elegir_plantilla_preferida(uuid, text, uuid) from authenticated;
grant execute on function public.elegir_plantilla_preferida(uuid, text, uuid) to service_role;

commit;
