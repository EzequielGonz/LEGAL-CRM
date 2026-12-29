-- 11/12 (Dirección) · ANTES DE APLICAR: con cero campañas enviando (ninguna en «enviando»). «supabase db push»
-- la corre dentro de una transacción y falla, y deja la cadena a medio aplicar: aplicarla A MANO, una sentencia por
-- vez, en el editor SQL de Supabase o con psql (sin begin). Después, registrarla en el historial para que el push
-- no la repita: «supabase migration repair --status applied 0699». Ver docs/plan-0512/integracion.md.
-- 0699 · Índices de los urgentes del 10/12 (lentitud del panel y freno por Meta 131049).
-- Agrega dos índices y una columna nula (campaigns.reanudada_at); repetible (if not exists); no borra ni cambia datos. Sin permisos nuevos: la RLS de las
-- tablas no cambia y la clave pública sigue sin acceso.
--
-- 1) messages_conv_direccion_vigentes_idx: `profile_metrics(p_rubro)` cuenta los mensajes enviados y recibidos
--    del perfil (`messages` por conversation_id, sin duplicados, separados por direction). Se llamaba unas 45 mil
--    veces con 276 ms de media y a veces vencía. Con este índice parcial y «cubriente» (conversation_id + direction,
--    solo filas con duplicate_of nulo) el conteo puede salir del índice sin leer la tabla. Además el código ahora
--    guarda las cifras 60 s (src/lib/metrics.ts), así que la función se llama muchas menos veces.
--    Hipótesis a confirmar en la base con EXPLAIN (ANALYZE, BUFFERS) select public.profile_metrics('<rubro>');
--    antes y después: si el plan no lo usa, se puede revertir sin efecto en los datos.
--
-- 2) campaign_contacts_campana_intentos_idx: el freno por Meta 131049 (src/lib/envios/freno-131049.ts) lee en
--    cada latido los últimos 40 intentos de la campaña (sent_at no nulo, del más nuevo al más viejo).
--
-- 3) campaigns.reanudada_at (columna nueva, nula, sin valor por defecto): la deja el panel al lanzar o reanudar.
--    El freno por 131049 cuenta solo los intentos posteriores (y de las últimas 48 h). Sin esta columna el código
--    funciona igual, con la ventana de 48 h sola. Va primero y aparte: es un cambio instantáneo de catálogo.
--
-- CÓMO APLICARLA (importante):
--  - «create index concurrently» no bloquea las escrituras (webhooks, bot, envíos de campañas), pero no puede
--    correr dentro de una transacción. Correr CADA sentencia SOLA en el editor SQL de Supabase o con psql.
--    Si «supabase db push» la rechaza con «cannot run inside a transaction block», aplicarla a mano así.
--  - Mejor fuera del horario de campañas y con cero campañas enviando.
--  - Si una se corta a mitad de camino queda un índice «invalid»: borrarlo con el «drop index concurrently» de
--    abajo y volver a correr la sentencia.
--
-- Para revertir (no afecta datos; la columna se deja: el código la tolera y no se borra nada):
--   drop index concurrently if exists public.messages_conv_direccion_vigentes_idx;
--   drop index concurrently if exists public.campaign_contacts_campana_intentos_idx;

set lock_timeout = '5s';
alter table public.campaigns add column if not exists reanudada_at timestamptz;
comment on column public.campaigns.reanudada_at is 'Última vez que se lanzó o reanudó desde el panel (freno por Meta 131049, 10/12).';

create index concurrently if not exists messages_conv_direccion_vigentes_idx
  on public.messages (conversation_id, direction)
  where duplicate_of is null;

create index concurrently if not exists campaign_contacts_campana_intentos_idx
  on public.campaign_contacts (campaign_id, sent_at desc)
  where sent_at is not null;
