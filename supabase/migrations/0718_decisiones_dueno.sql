-- ---------------------------------------------------------------------
-- 0718 · Decisiones del dueño con tilde o cruz (Ola 1, pista B, 20/12)
--
-- Pedido del dueño (20/12): «ves todo esto que depende de mi, deberia estar
-- en un costado apenas entras a los perfiles del panel, yo tocar un tilde o
-- una cruz y listo, que se guarde esa decision y ya esta».
--
-- Una fila por asunto de un perfil (o «general», lo que se ve en todos):
--   · tipo «requiere_dueno»: algo que solo resuelve el dueño (una clave que
--     falta, un saldo, una reconexión, amenazas legales, avisos de pago).
--     Los detecta el panel en cada carga; acá solo queda lo que él decidió.
--   · tipo «propuesta»: una mejora sugerida (Cerebro, vendedores). Aprobarla
--     NO aplica nada sola (orden 32): solo queda registrada.
-- `firma` guarda cómo estaba el asunto al decidir: si cambia (otra amenaza,
-- otro aviso de pago), el panel lo vuelve a mostrar como nuevo.
-- Nunca guarda claves ni datos de prospectos: solo títulos y detalles cortos.
--
-- Repetible sin error. RLS activado y sin permisos para anon ni
-- authenticated: solo la clave de servicio del servidor la lee y escribe.
-- No se borra: `prevent_hard_delete()` (0106) rechaza el DELETE. Cada nueva
-- decisión sobre el mismo asunto guarda la anterior en `historial`.
--
-- Reversión (no borra datos): ver docs/etapa-ola1/MIGRACIONES.md.
-- ---------------------------------------------------------------------

set lock_timeout = '5s';

create table if not exists public.decisiones_dueno (
  id uuid primary key default gen_random_uuid(),
  perfil text not null
    check (perfil in ('general', 'juridico', 'coberturas_medicas', 'agencia_0km', 'marketing')),
  clave text not null check (char_length(clave) between 1 and 120),
  tipo text not null check (tipo in ('requiere_dueno', 'propuesta')),
  titulo text not null check (char_length(titulo) between 1 and 200),
  detalle text check (detalle is null or char_length(detalle) <= 600),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  firma text check (firma is null or char_length(firma) <= 200),
  origen text not null default 'panel' check (char_length(origen) between 1 and 60),
  decidido_at timestamptz,
  decidido_por text check (decidido_por is null or char_length(decidido_por) <= 60),
  historial jsonb not null default '[]'::jsonb,
  creado_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now(),
  constraint decisiones_dueno_decidida check ((estado = 'pendiente') = (decidido_at is null))
);

-- Un solo asunto por perfil y clave: el panel hace upsert y no duplica.
create unique index if not exists decisiones_dueno_perfil_clave
  on public.decisiones_dueno (perfil, clave);
create index if not exists decisiones_dueno_pendientes
  on public.decisiones_dueno (perfil, estado, creado_at desc);

alter table public.decisiones_dueno enable row level security;
revoke all on public.decisiones_dueno from anon, authenticated;

-- Al volver a decidir un asunto, la decisión anterior pasa al historial
-- (las últimas 50). Así un tilde nuevo no pisa sin dejar rastro.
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
               'firma', old.firma))
        ) with ordinality as t(e, n)
        order by n desc
        limit 50
      ) ultimas
    );
  end if;
  return new;
end $function$;
revoke all on function public.decisiones_dueno_historial() from public, anon, authenticated;

-- Revisión ola 1: la comprobación mira el disparador de ESTA tabla. Si se revirtió (renombrada a
-- decisiones_dueno_archivada, que se queda con su disparador) y se vuelve a crear, la nueva también lo lleva.
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'decisiones_dueno_historial'
                 and tgrelid = 'public.decisiones_dueno'::regclass) then
    create trigger decisiones_dueno_historial before update on public.decisiones_dueno
      for each row execute function public.decisiones_dueno_historial();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'decisiones_dueno_no_delete'
                 and tgrelid = 'public.decisiones_dueno'::regclass) then
    create trigger decisiones_dueno_no_delete before delete on public.decisiones_dueno
      for each row execute function public.prevent_hard_delete();
  end if;
end $$;
