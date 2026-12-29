-- 0686 · Jarvis único (05/12): pedidos de cambio de código con permiso.
--
-- Jarvis nunca modifica código. Cuando hace falta programar algo, arma la
-- propuesta (qué, por qué y qué archivos) y la deja en la Bandeja para Claude
-- con el estado nuevo «espera_permiso». La Oficina NO la toma (su cola sigue
-- siendo estado in ('pendiente', 'en_espera')). Solo cuando el dueño aprieta
-- «Aprobar» pasa a «pendiente» y entra a la cola.
--
-- Cambios (todos repetibles, sin borrar ni cambiar datos):
--   1. estado admite 'espera_permiso' (se reescribe el control con todos los
--      estados actuales más el nuevo).
--   2. origen admite 'jarvis'.
--   3. Columnas nuevas: tipo_pedido ('codigo' o null), propuesta_codigo
--      (jsonb: que, por_que, archivos, pantalla, como_se_comprueba) y
--      aprobado_at.
-- RLS sin cambios; sin permisos para anon ni authenticated (solo el servidor,
-- con la clave de servicio). El disparador que impide borrar (0502) sigue.
--
-- Para volver atrás (sin borrar datos): primero pasar lo que espera permiso a
-- descartada con motivo
--   update public.bandeja_claude set estado = 'descartada',
--     motivo_descarte = 'Reversión de 0686', cerrada_at = now()
--   where estado = 'espera_permiso';
-- y después restablecer los controles de 0502 y 0636. Las columnas nuevas se
-- dejan (no molestan) o se archivan aparte.
set lock_timeout = '5s';

alter table public.bandeja_claude add column if not exists tipo_pedido text;
alter table public.bandeja_claude add column if not exists propuesta_codigo jsonb;
alter table public.bandeja_claude add column if not exists aprobado_at timestamptz;

-- El control de estado nació en línea en 0502 (nombre automático,
-- normalmente bandeja_claude_estado_check). Por si quedó con otro nombre, se
-- reemplaza cualquier control de estado viejo que no admita el nuevo.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.bandeja_claude'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%en_curso%'
      and pg_get_constraintdef(oid) not like '%espera_permiso%'
  loop
    execute format('alter table public.bandeja_claude drop constraint %I', c.conname);
  end loop;
end;
$$;
alter table public.bandeja_claude drop constraint if exists bandeja_claude_estado_check;
alter table public.bandeja_claude
  add constraint bandeja_claude_estado_check
  check (estado in ('espera_permiso', 'pendiente', 'en_curso', 'en_espera', 'lista', 'descartada'));

alter table public.bandeja_claude drop constraint if exists bandeja_claude_origen_valido;
alter table public.bandeja_claude
  add constraint bandeja_claude_origen_valido
  check (origen in ('bandeja', 'cerebro', 'oficina', 'asistente', 'claude', 'jarvis'));

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bandeja_claude_tipo_pedido_valido') then
    alter table public.bandeja_claude add constraint bandeja_claude_tipo_pedido_valido
      check (tipo_pedido is null or tipo_pedido = 'codigo');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'bandeja_claude_propuesta_codigo_objeto') then
    alter table public.bandeja_claude add constraint bandeja_claude_propuesta_codigo_objeto
      check (propuesta_codigo is null or jsonb_typeof(propuesta_codigo) = 'object');
  end if;
end;
$$;

create index if not exists bandeja_claude_espera_permiso_idx
  on public.bandeja_claude (created_at)
  where estado = 'espera_permiso';

alter table public.bandeja_claude enable row level security;
revoke all on public.bandeja_claude from anon, authenticated;
