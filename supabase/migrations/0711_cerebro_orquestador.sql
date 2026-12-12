-- ---------------------------------------------------------------------
-- 0711 · Orquestador del Cerebro (12/12, ORDENES 11, 17, 21 y 22)
--
-- Pedido del dueño (12/12): «sumamos el cerebro que tenemos, el mapa, jarvis,
-- claude, graphify, oficina, agentes y agentes de mucha mayor jerarquía para
-- tomar decisiones… que esta empresa pueda mejorar el motor gráfico,
-- landings, redes, captación, todo». Las reglas viven en código
-- (src/lib/cerebro/orquestador.ts); acá solo queda lo que el latido lee y
-- anota.
--
-- Qué hace (solo agrega; no cambia ni borra datos):
--  1. cerebro_ordenes: cada orden que el Cerebro decidió en un latido (qué,
--     para qué órgano, de qué rubro, por qué, cuánto cuesta, quién la aprobó
--     y cómo terminó). La clave es única: la misma orden no se decide dos
--     veces (el motor genera una por rubro y día).
--  2. cerebro_directorio_votos: el voto de cada jefe del directorio
--     (captación, marca y tecnología) en las órdenes grandes, con su porqué.
--  3. empresa_arnes_linea_dia: historia diaria de cada línea (calidad,
--     envíos de la empresa, 131049 y bajas). De acá sale el escalón con
--     escalonDeLinea; sin esta tabla toda línea queda en el escalón 0.
--
-- Sin datos de prospectos: conteos, ids de campaña y de línea; nunca
-- teléfonos ni nombres.
--
-- Repetible (if not exists). RLS activo, sin permisos para anon ni
-- authenticated; solo la clave de servicio. Sin borrados: disparador (usa
-- la función de 0710).
--
-- Reversión (sin perder datos): no hace falta tocar nada; el latido sigue
-- funcionando sin estas tablas (no recuerda órdenes ni guarda votos).
-- ---------------------------------------------------------------------

set lock_timeout = '5s';

create table if not exists public.cerebro_ordenes (
  id uuid primary key default gen_random_uuid(),
  clave text not null check (char_length(clave) between 1 and 200),
  tipo text not null check (tipo in ('recontactar', 'lanzar_campana', 'subir_plantilla', 'publicar_en_redes', 'cambiar_bot', 'trabajo_rol', 'codigo')),
  organo text not null check (organo in ('rol_empresa', 'motor_campanas', 'plantilla_meta', 'redes', 'version_bot', 'agente_codigo')),
  rubro text check (rubro is null or rubro in ('juridico', 'coberturas_medicas', 'agencia_0km', 'marketing')),
  rango smallint not null default 3 check (rango between 0 and 9),
  gravedad smallint not null default 2 check (gravedad between 1 and 3),
  titulo text not null check (char_length(titulo) between 1 and 200),
  motivo text check (motivo is null or char_length(motivo) <= 1500),
  costo_ia_usd numeric(10, 4) not null default 0 check (costo_ia_usd >= 0),
  envios integer not null default 0 check (envios >= 0),
  necesita_directorio boolean not null default false,
  quien text not null check (quien in ('cerebro', 'directorio')),
  estado text not null check (estado in ('aprobada', 'rechazada', 'ejecutada', 'sin_efecto', 'fallida')),
  resultado text check (resultado is null or char_length(resultado) <= 1500),
  referencia text check (referencia is null or char_length(referencia) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists cerebro_ordenes_clave_uq on public.cerebro_ordenes (clave);
create index if not exists cerebro_ordenes_fecha_idx on public.cerebro_ordenes (created_at desc);
create index if not exists cerebro_ordenes_rubro_idx on public.cerebro_ordenes (rubro, created_at desc) where rubro is not null;

create table if not exists public.cerebro_directorio_votos (
  id uuid primary key default gen_random_uuid(),
  orden_id uuid not null references public.cerebro_ordenes (id),
  miembro text not null check (miembro in ('jefe-captacion', 'jefe-marca', 'jefe-tecnologia')),
  a_favor boolean not null,
  porque text check (porque is null or char_length(porque) <= 400),
  created_at timestamptz not null default now()
);

create unique index if not exists cerebro_directorio_votos_uq on public.cerebro_directorio_votos (orden_id, miembro);

create table if not exists public.empresa_arnes_linea_dia (
  linea text not null check (char_length(linea) between 1 and 120),
  dia date not null,
  rubro text not null check (rubro in ('juridico', 'coberturas_medicas', 'agencia_0km', 'marketing')),
  calidad text check (calidad is null or calidad in ('verde', 'amarilla', 'roja')),
  enviados integer not null default 0 check (enviados >= 0),
  con131049 integer not null default 0 check (con131049 >= 0),
  bajas integer not null default 0 check (bajas >= 0),
  updated_at timestamptz not null default now(),
  primary key (linea, dia)
);

alter table public.cerebro_ordenes enable row level security;
alter table public.cerebro_directorio_votos enable row level security;
alter table public.empresa_arnes_linea_dia enable row level security;

revoke all on public.cerebro_ordenes, public.cerebro_directorio_votos, public.empresa_arnes_linea_dia from anon, authenticated;

-- La función de 0710; se vuelve a declarar por si esta migración se aplica sola.
create or replace function public.empresa_arnes_sin_borrar() returns trigger language plpgsql as $$
begin
  raise exception 'El arnés no borra: se archiva o se apaga.';
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['cerebro_ordenes', 'cerebro_directorio_votos', 'empresa_arnes_linea_dia'] loop
    if not exists (select 1 from pg_trigger where tgname = t || '_sin_borrar') then
      execute format('create trigger %I before delete on public.%I for each statement execute function public.empresa_arnes_sin_borrar()', t || '_sin_borrar', t);
    end if;
  end loop;
end;
$$;
