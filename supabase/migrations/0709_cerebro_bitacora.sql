-- ---------------------------------------------------------------------
-- 0709 · Bitácora común del Cerebro (11/12, ORDENES 22)
--
-- Pedido del dueño (11/12): «se necesita algún arnés para conectar memoria,
-- cerebro, mapa, agentes, oficina, panel, todo… es como que no se conectaran
-- ni se entendieran entre sí». Respuesta: el Cerebro es el núcleo común.
--
-- Qué hace (solo agrega; no cambia ni borra datos):
--  1. cerebro_bitacora: una fila por cosa relevante que hizo una pieza
--     (Jarvis, chat Claude, agente, Claude Code, la Oficina, la empresa o el
--     panel cuando el dueño decide con un botón): quién (pieza y rol), rubro
--     (si es de uno solo), qué hizo, qué aprendió, qué quedó pendiente, una
--     referencia y la fecha. Todas las piezas la leen en su contexto
--     (src/lib/cerebro/nucleo/contexto-servidor.ts).
--
-- Sin datos de prospectos: el servidor tapa correos, teléfonos y documentos y
-- rechaza lo que parece una clave antes de guardar.
--
-- Repetible (if not exists). RLS activo, sin permisos para anon ni
-- authenticated; solo la clave de servicio, que solo lee y agrega (sin update).
-- Sin borrados: un disparador impide DELETE.
--
-- Mientras no se aplique, el código no rompe: avisa una vez en el registro y
-- sigue sin anotar.
--
-- Reversión (sin perder datos): dejar la tabla sin uso. Si hiciera falta
-- quitarla, primero copiarla a un respaldo (create table ... as select).
-- ---------------------------------------------------------------------

set lock_timeout = '5s';

create table if not exists public.cerebro_bitacora (
  id uuid primary key default gen_random_uuid(),
  pieza text not null check (pieza in ('jarvis', 'chat_claude', 'agente', 'claude_code', 'oficina', 'empresa', 'panel')),
  rol text check (rol is null or char_length(rol) <= 60),
  rubro_id uuid,
  que_hizo text not null check (char_length(que_hizo) between 1 and 600),
  que_aprendio text check (que_aprendio is null or char_length(que_aprendio) <= 600),
  pendiente text check (pendiente is null or char_length(pendiente) <= 400),
  referencia text check (referencia is null or char_length(referencia) <= 400),
  created_at timestamptz not null default now()
);

create index if not exists cerebro_bitacora_fecha_idx on public.cerebro_bitacora (created_at desc);
create index if not exists cerebro_bitacora_rubro_idx on public.cerebro_bitacora (rubro_id, created_at desc);

alter table public.cerebro_bitacora enable row level security;
revoke all on public.cerebro_bitacora from anon, authenticated;
grant select, insert on public.cerebro_bitacora to service_role;

create or replace function public.cerebro_bitacora_sin_borrar() returns trigger
language plpgsql as $$
begin
  raise exception 'En la bitácora del Cerebro nada se borra (%).', tg_table_name;
end;
$$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'cerebro_bitacora_sin_borrar') then
    create trigger cerebro_bitacora_sin_borrar before delete on public.cerebro_bitacora
      for each statement execute function public.cerebro_bitacora_sin_borrar();
  end if;
end;
$$;

revoke all on function public.cerebro_bitacora_sin_borrar() from public, anon, authenticated;
