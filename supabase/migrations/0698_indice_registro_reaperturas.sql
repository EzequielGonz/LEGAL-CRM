-- 0698 · Índice del registro de operaciones para el freno de doble envío de plantillas (arreglos de la integración, 06/12).
-- Cada reapertura con plantilla deja una o dos filas en ops_change_log y, antes de llamar a Meta, lee las reservas
-- del mismo chat (target = 'conversations:<id>', action y at del último minuto). La tabla es el registro de toda la
-- operación y crece sin borrados: sin índice, esa lectura se vuelve lenta con el tiempo.
-- Repetible (if not exists); no borra ni cambia datos; sin permisos nuevos (la RLS sigue igual y la clave pública
-- sigue sin acceso a la tabla).
--
-- CÓMO APLICARLA: «create index concurrently» no bloquea escrituras pero no corre dentro de una transacción:
-- correrla sola en el editor SQL de Supabase o con psql, mejor con cero campañas enviando. Si se corta a mitad de
-- camino queda un índice «invalid»: borrarlo con la sentencia de abajo y volver a correrla.
--
-- Para revertir (no afecta datos):
--   drop index concurrently if exists public.idx_ops_change_log_target_at;

set lock_timeout = '5s';

create index concurrently if not exists idx_ops_change_log_target_at
  on public.ops_change_log (target, at desc);
