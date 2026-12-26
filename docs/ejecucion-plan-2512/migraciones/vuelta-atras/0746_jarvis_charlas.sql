-- Vuelta atrás de 0746_jarvis_charlas.sql: saca las dos funciones. El panel vuelve a guardar como antes.
-- No toca ningún dato. Las columnas, el índice y los controles ampliados quedan: el código viejo no ve las charlas
-- nuevas y no falla, y volver a los controles de la 0634 fallaría si ya hay charlas de un negocio.
-- Se puede correr más de una vez.
set lock_timeout = '3s';

drop function if exists public.jarvis_turno_abrir(jsonb);
drop function if exists public.jarvis_turno_cerrar(jsonb);

notify pgrst, 'reload schema';
