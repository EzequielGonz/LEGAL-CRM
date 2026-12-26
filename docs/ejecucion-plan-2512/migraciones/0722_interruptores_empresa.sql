-- 25/12 (etapa 2, controles de la Oficina y de la Empresa) · NO APLICADA. La aplica quien maneja las migraciones
-- (orden del dueño).
--
-- 0722 · Interruptores separados por rubro y un solo latido del Cerebro a la vez.
--  1. empresa_arnes_rubro suma cuatro interruptores: supervision, propuestas, salidas y publicacion. Nacen en NULL
--     («sin tocar»): cada uno sigue valiendo lo mismo que hoy (los tres que actúan heredan `encendida`; la supervisión
--     sigue prendida). Esta migración NO prende ni apaga nada.
--     salidas y publicacion pueden tener fecha de vencimiento.
--  2. cerebro_latidos: una fila por latido. La clave `franja` deja que un solo reloj corra cada media hora aunque
--     llamen dos, y el índice parcial no deja que haya dos latidos en marcha.
--
-- Sin datos de personas. Repetible (if not exists). RLS activo, sin permisos para anon ni authenticated. Sin borrados.
--
-- Revertir (no borra datos): no hace falta tocar la base. Con las columnas en NULL todo vuelve a depender de
--   `encendida`:  update public.empresa_arnes_rubro set supervision = null, propuestas = null, salidas = null,
--                 publicacion = null, salidas_vence_at = null, publicacion_vence_at = null;
--   Ojo: antes de hacerlo, mirar `encendida` de cada rubro, porque vuelve a mandar.
--   Para el candado:  alter table public.cerebro_latidos rename to cerebro_latidos_archivada;  (el código sigue sin ella).

set lock_timeout = '5s';

alter table public.empresa_arnes_rubro add column if not exists supervision boolean;
alter table public.empresa_arnes_rubro add column if not exists propuestas boolean;
alter table public.empresa_arnes_rubro add column if not exists salidas boolean;
alter table public.empresa_arnes_rubro add column if not exists publicacion boolean;
alter table public.empresa_arnes_rubro add column if not exists salidas_vence_at timestamptz;
alter table public.empresa_arnes_rubro add column if not exists publicacion_vence_at timestamptz;

comment on column public.empresa_arnes_rubro.supervision is 'NULL = sin tocar (prendida). false = el Cerebro no mira el rubro.';
comment on column public.empresa_arnes_rubro.propuestas is 'NULL = hereda encendida. Plantillas y versiones del bot: solo propuestas.';
comment on column public.empresa_arnes_rubro.salidas is 'NULL = hereda encendida. Campañas y recontactos que lanza el Cerebro.';
comment on column public.empresa_arnes_rubro.publicacion is 'NULL = hereda encendida. Publicaciones que programa el Cerebro.';

create table if not exists public.cerebro_latidos (
  id uuid primary key default gen_random_uuid(),
  franja text not null check (char_length(franja) between 1 and 80),
  origen text not null check (origen in ('cron', 'panel')),
  inicio_at timestamptz not null default now(),
  fin_at timestamptz,
  nota text check (nota is null or char_length(nota) <= 300)
);

create unique index if not exists cerebro_latidos_franja_uq on public.cerebro_latidos (franja);
create unique index if not exists cerebro_latidos_en_marcha_uq on public.cerebro_latidos ((true)) where fin_at is null;

alter table public.empresa_arnes_rubro enable row level security;
alter table public.cerebro_latidos enable row level security;
revoke all on public.empresa_arnes_rubro, public.cerebro_latidos from anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'cerebro_latidos_sin_borrar' and tgrelid = 'public.cerebro_latidos'::regclass) then
    create trigger cerebro_latidos_sin_borrar before delete on public.cerebro_latidos
      for each statement execute function public.empresa_arnes_sin_borrar();
  end if;
end;
$$;
