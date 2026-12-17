-- ---------------------------------------------------------------------
-- 0710 · Arnés de la empresa de agentes (12/12, ORDENES 11, 17 y 21)
--
-- Pedido del dueño (12/12): «que puedan correr campañas, recontactar, crear
-- plantillas, sumar mejoras al bot… que sean independientes y aprendan… por
-- eso es muy importante el arnés». Las reglas viven en código
-- (src/lib/oficina/empresa/arnes.ts); acá solo queda lo que el código lee y
-- anota.
--
-- Qué hace (solo agrega; no cambia ni borra datos):
--  1. empresa_arnes_rubro: un interruptor por rubro. La autonomía nace
--     APAGADA; la prenden los dueños (o Claude con su pedido), rubro por rubro.
--  2. empresa_arnes_linea: pausa por alarma de cada línea (hasta cuándo y
--     por qué). La escribe solo el arnés; el escalón se calcula del historial.
--  3. empresa_arnes_acciones: registro de cada acción hacia afuera que la
--     empresa intentó, con la decisión del arnés (salió o se frenó, y el
--     motivo). Es lo que mide el aprendizaje contra el grupo de control.
--
-- Sin datos de prospectos: se guardan conteos e ids de campaña, nunca
-- teléfonos ni nombres.
--
-- Repetible (if not exists). RLS activo, sin permisos para anon ni
-- authenticated; solo la clave de servicio. Sin borrados: disparador.
--
-- Reversión (sin perder datos): apagar los interruptores (encendida = false).
-- ---------------------------------------------------------------------

set lock_timeout = '5s';

create table if not exists public.empresa_arnes_rubro (
  rubro text primary key check (rubro in ('juridico', 'coberturas_medicas', 'agencia_0km', 'marketing')),
  encendida boolean not null default false,
  motivo text check (motivo is null or char_length(motivo) <= 300),
  updated_at timestamptz not null default now()
);

insert into public.empresa_arnes_rubro (rubro) values ('juridico'), ('coberturas_medicas'), ('agencia_0km'), ('marketing')
on conflict (rubro) do nothing;

create table if not exists public.empresa_arnes_linea (
  linea text primary key check (char_length(linea) between 1 and 120),
  rubro text not null check (rubro in ('juridico', 'coberturas_medicas', 'agencia_0km', 'marketing')),
  pausada_hasta timestamptz,
  motivo text check (motivo is null or char_length(motivo) <= 300),
  updated_at timestamptz not null default now()
);

create table if not exists public.empresa_arnes_acciones (
  id uuid primary key default gen_random_uuid(),
  accion text not null check (accion in ('lanzar_campana', 'recontactar', 'subir_plantilla', 'publicar_en_redes', 'cambiar_bot')),
  rubro text not null check (rubro in ('juridico', 'coberturas_medicas', 'agencia_0km', 'marketing')),
  rol text check (rol is null or char_length(rol) <= 60),
  linea text check (linea is null or char_length(linea) <= 120),
  permitida boolean not null,
  motivo text check (motivo is null or char_length(motivo) <= 400),
  cantidad integer check (cantidad is null or cantidad >= 0),
  omitidos jsonb,
  referencia text check (referencia is null or char_length(referencia) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists empresa_arnes_acciones_rubro_idx on public.empresa_arnes_acciones (rubro, created_at desc);
create index if not exists empresa_arnes_acciones_linea_idx on public.empresa_arnes_acciones (linea, created_at desc) where linea is not null;

alter table public.empresa_arnes_rubro enable row level security;
alter table public.empresa_arnes_linea enable row level security;
alter table public.empresa_arnes_acciones enable row level security;

revoke all on public.empresa_arnes_rubro, public.empresa_arnes_linea, public.empresa_arnes_acciones from anon, authenticated;

create or replace function public.empresa_arnes_sin_borrar() returns trigger language plpgsql as $$
begin
  raise exception 'El arnés no borra: se archiva o se apaga.';
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['empresa_arnes_rubro', 'empresa_arnes_linea', 'empresa_arnes_acciones'] loop
    if not exists (select 1 from pg_trigger where tgname = t || '_sin_borrar') then
      execute format('create trigger %I before delete on public.%I for each statement execute function public.empresa_arnes_sin_borrar()', t || '_sin_borrar', t);
    end if;
  end loop;
end;
$$;
