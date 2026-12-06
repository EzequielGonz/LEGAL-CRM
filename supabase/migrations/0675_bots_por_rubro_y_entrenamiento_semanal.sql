-- 0675 · Bots por rubro, comparar versiones y entrenamiento semanal (05/12, plan A5).
-- SIN APLICAR: la aplica el dueño. Repetible sin error, en una transacción.
-- Sin borrados. RLS encendida y sin permisos para anon ni authenticated (solo el servidor, con la clave de servicio).
--
-- 1) agent_requests.rubro_id / origen / propuesta: cada pedido de mejora sabe de qué rubro es
--    (antes solo por el texto «[Rubro · »), quién lo dejó (operador o revisión semanal) y, si es
--    de la revisión semanal, el bloque propuesto para aprobar. Las filas viejas quedan con
--    rubro_id null y la pantalla las sigue reconociendo por el prefijo del texto.
-- 2) model_comparisons.rubro_id: cada comparación de «Comparar» queda en su rubro.
-- 3) bot_entrenamiento_semanal: una corrida por rubro y semana (único rubro_id + semana).
--    Guarda casos YA ANONIMIZADOS (sin nombres, teléfonos ni datos), el resumen de las respuestas
--    del simulador, la propuesta y su estado. Nunca cambia el bot: aprobar es otro paso, con PIN.
--    intentos (06/12): cuántas veces se arrancó en la semana; con 2 trabadas queda en error.
--
-- Reversión (manual, sin borrar filas):
--   Las columnas nuevas pueden quedar: sin uso no cambian nada. Para apagar el entrenamiento semanal
--   sin tocar la base, alcanza con la variable ENTRENAMIENTO_SEMANAL=apagado en Vercel.
--   Si hiciera falta sacar la tabla: alter table public.bot_entrenamiento_semanal rename to
--   bot_entrenamiento_semanal_archivada_0675; (no se borra).

begin;

set local lock_timeout = '5s';

-- 1) Pedidos de mejora por rubro.
alter table public.agent_requests add column if not exists rubro_id uuid references public.rubros(id);
alter table public.agent_requests add column if not exists origen text not null default 'operador';
alter table public.agent_requests add column if not exists propuesta jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'agent_requests_origen_check') then
    alter table public.agent_requests add constraint agent_requests_origen_check
      check (origen in ('operador', 'entrenamiento_semanal', 'comparacion'));
  end if;
end $$;
create index if not exists agent_requests_rubro_idx on public.agent_requests (rubro_id, created_at desc);

-- Pedidos viejos con el prefijo de un rubro: se completa rubro_id (sin tocar el texto).
update public.agent_requests set rubro_id = '11111111-1111-1111-1111-111111111111'
 where rubro_id is null and (pedido like '[Jurídico · %' or pedido like '[Juridico · %' or pedido like '[VITA · %');
update public.agent_requests set rubro_id = '33333333-3333-3333-3333-333333333333'
 where rubro_id is null and (pedido like '[Coberturas médicas · %' or pedido like '[Coberturas · %');
update public.agent_requests set rubro_id = '22222222-2222-2222-2222-222222222222'
 where rubro_id is null and (pedido like '[Autos 0 km · %' or pedido like '[Agencia 0 km · %');
update public.agent_requests set rubro_id = '44444444-4444-4444-4444-444444444444'
 where rubro_id is null and pedido like '[Marketing · %';

-- 2) Comparaciones por rubro.
alter table public.model_comparisons add column if not exists rubro_id uuid references public.rubros(id);
create index if not exists model_comparisons_rubro_idx on public.model_comparisons (rubro_id, created_at desc);

-- 3) Entrenamiento semanal.
create table if not exists public.bot_entrenamiento_semanal (
  id uuid primary key default gen_random_uuid(),
  rubro_id uuid not null references public.rubros(id),
  semana text not null check (semana ~ '^[0-9]{4}-W[0-9]{2}$'),
  -- [{ "id": "S1", "mensajes": ["…"] }] ya anonimizados; nunca ids de contactos ni conversaciones.
  casos jsonb not null default '[]'::jsonb,
  descartadas integer not null default 0,
  -- [{ "id": "S1", "respuestas": [...], "resumen": {...} }]
  resultados jsonb not null default '[]'::jsonb,
  propuesta text,
  motivos text[] not null default '{}',
  estado text not null default 'corriendo'
    check (estado in ('corriendo', 'sin_casos', 'sin_cambios', 'propuesta', 'aprobada', 'descartada', 'error')),
  pedido_id uuid references public.agent_requests(id),
  error text,
  -- 06/12: intentos de la semana; después de 2 corridas trabadas la fila pasa a error y no se reintenta.
  intentos integer not null default 0,
  aprobada_por text,
  aprobada_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (rubro_id, semana)
);

-- Repetible si la tabla ya existía sin la columna.
alter table public.bot_entrenamiento_semanal add column if not exists intentos integer not null default 0;

alter table public.bot_entrenamiento_semanal enable row level security;
revoke all on public.bot_entrenamiento_semanal from anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'bot_entrenamiento_semanal_no_delete') then
    create trigger bot_entrenamiento_semanal_no_delete before delete on public.bot_entrenamiento_semanal
      for each row execute function public.prevent_hard_delete();
  end if;
end $$;

commit;
