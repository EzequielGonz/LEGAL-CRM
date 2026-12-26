-- ---------------------------------------------------------------------
-- 0716 · Una sola anotación por acción confirmada en el chat (19/12)
--
-- Auditoría de Codex 12/12: si dos pestañas confirmaban la misma acción
-- propuesta por Claude, o si fallaba la segunda escritura y el dueño
-- reintentaba, la bitácora del Cerebro recibía dos anotaciones iguales.
--
-- Desde el 19/12 el panel anota esas acciones con una referencia única por
-- chat, mensaje y acción («accion-chat:<chat>:<mensaje>:<acción>»). Este
-- índice único hace que la base rechace la segunda (error 23505); el panel
-- lo toma como «ya estaba anotada» y solo guarda el estado de la acción.
--
-- Solo mira las filas del chat con ese prefijo: las anotaciones viejas
-- («chat <id>») y las de otras piezas no cambian ni pueden chocar.
-- Requiere la 0709 (tabla cerebro_bitacora). Repetible sin error.
-- RLS: la tabla ya la tiene activa (0709); no se dan permisos nuevos.
--
-- Reversión (no borra datos): drop index if exists
--   public.cerebro_bitacora_accion_chat_unica;
-- ---------------------------------------------------------------------

set lock_timeout = '5s';

create unique index if not exists cerebro_bitacora_accion_chat_unica
  on public.cerebro_bitacora (referencia)
  where pieza = 'chat_claude' and referencia like 'accion-chat:%';
