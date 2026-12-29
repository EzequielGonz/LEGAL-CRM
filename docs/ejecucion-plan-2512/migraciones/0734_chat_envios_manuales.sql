-- 25/12 (etapa 4, lote 4D) · APLICADA en la base real el 26/12 06:44, con el OK del dueño (ver LEEME.md).
--
-- 0734 · Un mensaje escrito a mano no sale dos veces.
-- El editor del chat manda una clave por intento. El servidor la reserva acá antes de enviar: con la misma clave, solo
-- un pedido manda, aunque haya doble clic, corte de red o reintento.
--   * Una fila por chat y clave. `estado` dice cómo terminó; un «reservado» de más de 2 minutos se lee como «dudoso».
--   * No guarda el texto, el adjunto ni el teléfono.
-- Hasta que se aplique, el código sigue como antes: manda y avisa si quedó en duda (`esTablaFaltante`).
-- Repetible, con RLS, sin permisos públicos y sin borrados: `prevent_hard_delete()` (0106) rechaza el DELETE.
--
-- Revertir: alcanza con volver atrás el código; la tabla queda sin uso.

set lock_timeout = '5s';

create table if not exists public.chat_envios_manuales (
  id uuid primary key default gen_random_uuid(),
  rubro_id uuid not null references public.rubros(id),
  conversation_id uuid not null references public.conversations(id),
  clave text not null check (char_length(clave) between 16 and 80),
  estado text not null default 'reservado' check (estado in ('reservado', 'enviado', 'no_salio', 'dudoso')),
  message_id uuid references public.messages(id),
  creado_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now()
);

-- Lo que hace que gane uno solo.
create unique index if not exists chat_envios_manuales_clave
  on public.chat_envios_manuales (conversation_id, clave);

alter table public.chat_envios_manuales enable row level security;
revoke all on public.chat_envios_manuales from anon, authenticated;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'chat_envios_manuales_no_delete'
                 and tgrelid = 'public.chat_envios_manuales'::regclass) then
    create trigger chat_envios_manuales_no_delete before delete on public.chat_envios_manuales
      for each row execute function public.prevent_hard_delete();
  end if;
end $$;
