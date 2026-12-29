-- 0717 · Marketing: reserva del envío del presupuesto en su propia columna (20/12).
-- Antes la reserva usaba enviado_at: si el servidor se cortaba entre la reserva y el envío, el presupuesto
-- quedaba «listo» con enviado_at lleno y no salía nunca más. Ahora enviado_at se llena solo cuando el
-- documento salió, y la reserva va en envio_reservado_at (una reserva de más de 15 minutos se revisa sola).
-- Repetible, sin borrados; la tabla ya tiene RLS y bloqueo de borrado (0311). La clave pública no gana permisos.
alter table public.marketing_budgets add column if not exists envio_reservado_at timestamptz;

comment on column public.marketing_budgets.envio_reservado_at is 'Cuándo un proceso tomó el envío del documento. Evita que salga dos veces; si queda colgada más de 15 minutos, se revisa y se retoma.';

-- Reservas viejas (código del 19/12): un presupuesto «listo» con enviado_at lleno es una reserva, no un envío.
-- Se pasa la marca a la columna nueva para que la revisión la encuentre (si el documento salió, queda enviado;
-- si no, vuelve a poder salir). Al 20/12 no había ninguna.
update public.marketing_budgets
   set envio_reservado_at = enviado_at,
       enviado_at = null,
       updated_at = now()
 where estado = 'listo'
   and enviado_at is not null
   and envio_reservado_at is null;

-- El latido busca las reservas vencidas cada minuto: índice chico, solo de las filas con reserva y sin enviar.
create index if not exists marketing_budgets_reserva_envio_idx
  on public.marketing_budgets (envio_reservado_at)
  where estado = 'listo' and enviado_at is null and envio_reservado_at is not null;
