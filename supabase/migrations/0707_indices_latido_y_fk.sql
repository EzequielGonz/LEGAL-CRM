-- 11/12 noche (auditoría C de rendimiento) · NO APLICADA. ANTES DE APLICAR: igual que la 0701. «supabase db push»
-- la corre dentro de una transacción y «create index concurrently» falla ahí: aplicarla A MANO, una sentencia por
-- vez, en el editor SQL de Supabase o con psql (sin begin), mejor fuera del horario de campañas. Después,
-- registrarla en el historial para que el push no la repita: «supabase migration repair --status applied 0707».
--
-- 0707 · Tres índices. Repetible (if not exists); no borra ni cambia datos; no crea funciones ni da permisos nuevos
-- (la RLS no cambia; anon y authenticated siguen sin acceso a estas tablas).
--
-- Medido en producción el 11/12 (pg_stat_statements y EXPLAIN ANALYZE de solo lectura):
--
-- 1) contacts_landing_reciente_idx: el latido de campañas corre cada minuto «formularios de la landing de las
--    últimas 48 h» (source = 'landing', created_at entre dos fechas, phone no nulo, orden por created_at).
--    Hoy no hay índice que sirva: recorre los 21.095 contactos (Seq Scan, 28,6 ms en el EXPLAIN; en
--    pg_stat_statements 72.469 llamadas, 80 ms de media, máximo 7,97 s, 5.766 s de base acumulados) para
--    devolver 0 filas. Con el índice parcial (hoy vacío) la consulta pasa a un Index Scan de menos de 0,1 ms.
--    Antes:   Seq Scan on contacts  (rows=0) · Filter: source = 'landing' AND phone IS NOT NULL AND created_at ...
--    Después (esperado): Index Scan using contacts_landing_reciente_idx on contacts (rows=0)
--
-- 2) recordatorios_conversation_id_idx y 3) campaigns_wasender_plantilla_id_idx: claves foráneas sin índice que
--    marca get_advisors (performance) y que el panel usa para buscar por conversación (recordatorios del chat) y
--    al revisar plantillas de Wasender de una campaña. Tablas chicas: el beneficio es que un borrado o cambio en
--    la tabla madre no recorra la hija entera y que la búsqueda por conversación no dependa del tamaño.
--
-- Lo que NO se hace acá (y por qué):
--  - El índice duplicado opportunities_rubro_derivados_idx = opportunities_rubro_derived_at_idx NO se borra: los
--    dueños no autorizaron borrar (nada se borra sin su OK).
--  - profile_metrics y el conteo de campaign_contacts por área ya usan índices: el EXPLAIN mostró todas las
--    páginas en memoria (shared hit) pero tiempos 50 a 100 veces más altos de lo normal. La base está corta de CPU;
--    la receta es bajar la cantidad de consultas (lo hace el código de esta vuelta), no más índices.
--
-- CÓMO APLICARLA:
--  - Correr CADA «create index concurrently» SOLA (no bloquea webhooks, bot ni envíos, pero no admite transacción).
--  - Si una se corta a mitad de camino queda un índice «invalid»: borrarlo con su «drop index concurrently» de abajo
--    y volver a correr la sentencia.
--  - Comprobar después: explain analyze del pedido de la landing debe decir «Index Scan using
--    contacts_landing_reciente_idx».
--
-- Para revertir (no afecta datos):
--   drop index concurrently if exists public.contacts_landing_reciente_idx;
--   drop index concurrently if exists public.recordatorios_conversation_id_idx;
--   drop index concurrently if exists public.campaigns_wasender_plantilla_id_idx;

set lock_timeout = '5s';

create index concurrently if not exists contacts_landing_reciente_idx
  on public.contacts (created_at)
  where source = 'landing' and phone is not null;

create index concurrently if not exists recordatorios_conversation_id_idx
  on public.recordatorios (conversation_id);

create index concurrently if not exists campaigns_wasender_plantilla_id_idx
  on public.campaigns (wasender_plantilla_id);
