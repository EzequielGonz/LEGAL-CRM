-- 0680 · Recordatorios por contacto (05/12, plan B2: «recordame llamar el martes 10 h»).
-- Se crean desde la ficha o el chat, se ven en «Hoy» el día que vencen y se marcan
-- hechos o se posponen. Cada recordatorio es de un perfil (rubro) y de un contacto de
-- ese perfil: el servidor lo comprueba al crearlo y al tocarlo.
--
-- Repetible sin error (if not exists). Sin borrados: un recordatorio que ya no sirve
-- se archiva con motivo. RLS activa y sin permisos para la clave pública: solo el
-- servidor (clave de servicio) lee y escribe.
--
-- Para revertir: no hace falta borrar nada; alcanza con no usar la tabla (la pantalla
-- deja de mostrarla si se revierte el código). Si se quiere sacar del todo, a mano y
-- con respaldo previo: alter table public.recordatorios rename to recordatorios_archivo_0680;

set lock_timeout = '5s';

create table if not exists public.recordatorios (
  id uuid primary key default gen_random_uuid(),
  rubro_id uuid not null references public.rubros(id),
  contact_id uuid not null references public.contacts(id),
  conversation_id uuid references public.conversations(id),
  -- Qué hay que hacer, en palabras de quien lo anotó («Llamar», «Mandar el presupuesto»).
  texto text not null check (char_length(btrim(texto)) between 1 and 200),
  vence_at timestamptz not null,
  estado text not null default 'pendiente',
  -- Cuántas veces se pospuso (para ver si algo se patea siempre).
  pospuesto_veces integer not null default 0 check (pospuesto_veces >= 0),
  hecho_at timestamptz,
  archivado_at timestamptz,
  motivo_archivo text,
  origen text not null default 'ficha',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recordatorios_estado_check check (estado in ('pendiente', 'hecho', 'archivado')),
  constraint recordatorios_origen_check check (origen in ('ficha', 'chat', 'hoy')),
  -- Un recordatorio hecho dice cuándo; uno archivado dice por qué.
  constraint recordatorios_hecho_con_fecha check (estado <> 'hecho' or hecho_at is not null),
  constraint recordatorios_archivo_con_motivo check (estado <> 'archivado' or (archivado_at is not null and coalesce(btrim(motivo_archivo), '') <> ''))
);

comment on table public.recordatorios is 'Recordatorios por contacto y perfil (0680). Se ven en Hoy el día que vencen. Solo servidor.';

-- «Hoy» pide los pendientes de un perfil que vencen hasta el fin del día.
create index if not exists recordatorios_rubro_pendientes_idx
  on public.recordatorios (rubro_id, vence_at)
  where estado = 'pendiente';
-- La ficha pide los de un contacto.
create index if not exists recordatorios_contacto_idx
  on public.recordatorios (contact_id, vence_at);

alter table public.recordatorios enable row level security;
revoke all on public.recordatorios from anon, authenticated;
