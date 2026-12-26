-- 0653 · Llamada al captado y sus recordatorios (05/12, pedido del dueño, los 4 rubros).
-- Repetible sin error. Sin borrados. Sin permisos nuevos para la clave pública.
--
-- Al captar se crea una cita de tipo «llamada» (próximo día hábil a la mañana,
-- día a confirmar) y se programan tres tareas en cita_tareas: la pregunta del
-- día, el recordatorio del día antes y el de una hora antes. Los mensajes salen
-- con el origen nuevo «recordatorio_cita».
--
-- Para revertir: volver a las restricciones anteriores (los valores nuevos solo
-- existen si se usó la función); la columna llamada_estado puede quedar.

-- Sin esperas largas: si la tabla está ocupada, falla rápido y se reintenta.
set lock_timeout = '5s';

-- 1) Tipo de cita «llamada» y estado del día.
alter table public.appointments add column if not exists llamada_estado text;
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'appointments_kind_check') then
    alter table public.appointments drop constraint appointments_kind_check;
  end if;
  alter table public.appointments add constraint appointments_kind_check check (kind in ('ia', 'profesional', 'llamada'));
  if not exists (select 1 from pg_constraint where conname = 'appointments_llamada_estado_check') then
    alter table public.appointments add constraint appointments_llamada_estado_check
      check (llamada_estado is null or llamada_estado in ('a_confirmar', 'confirmado'));
  end if;
end $$;
-- Una sola llamada abierta por oportunidad.
create unique index if not exists appointments_llamada_abierta
  on public.appointments (opportunity_id)
  where kind = 'llamada' and status in ('pendiente', 'confirmada') and opportunity_id is not null;

-- 2) Tareas nuevas de cita.
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'cita_tareas_kind_check') then
    alter table public.cita_tareas drop constraint cita_tareas_kind_check;
  end if;
  alter table public.cita_tareas add constraint cita_tareas_kind_check check (kind in (
    'inicio_cita', 'reagendamiento', 'llamada_pregunta', 'recordatorio_dia_antes', 'recordatorio_1h'));
  if exists (select 1 from pg_constraint where conname = 'cita_tareas_origin_check') then
    alter table public.cita_tareas drop constraint cita_tareas_origin_check;
  end if;
  alter table public.cita_tareas add constraint cita_tareas_origin_check check (origin in (
    'inicio_cita', 'reagendamiento', 'recordatorio_cita'));
end $$;

-- 3) Origen de los mensajes.
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'messages_origin_check') then
    alter table public.messages drop constraint messages_origin_check;
  end if;
  alter table public.messages add constraint messages_origin_check check (origin is null or origin in (
    'respuesta_entrante', 'inicio_campana', 'seguimiento', 'reagendamiento',
    'inicio_cita', 'recuperacion', 'atencion_humana', 'recordatorio_cita')) not valid;
end $$;
-- messages es grande: la restricción se crea sin recorrerla y se valida aparte (sin bloquear escrituras).
alter table public.messages validate constraint messages_origin_check;
