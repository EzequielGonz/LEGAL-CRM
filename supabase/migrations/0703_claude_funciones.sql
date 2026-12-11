-- ---------------------------------------------------------------------
-- 0703 · Claude en el panel: más funciones del chat (11/12, ORDENES 19)
--
-- Pedido del dueño (11/12): «dale más funciones que sea parecido a claude real».
-- Sobre las tablas de la 0700 (no cambia ni borra datos; solo agrega columnas):
--
--  claude_chats
--    instrucciones  texto de sistema propio del chat (hasta 4.000 letras)
--    estilo         normal | conciso | explicativo
--    fijado_at      chat fijado arriba de la lista (null: no fijado)
--    busqueda_web   búsqueda web encendida en este chat (APAGADA por defecto)
--
--  claude_mensajes
--    adjuntos        metadatos de imágenes/PDF adjuntos (nombre, tipo, bytes)
--    adjuntos_datos  los archivos en base64 (para reenviarlos con el historial)
--    pensamiento     resumen del razonamiento, si la API lo devolvió
--    citas           fuentes de la búsqueda web (url y título)
--    herramientas    consultas de solo lectura que hizo en el panel (etiquetas, sin datos)
--    busquedas       cantidad de búsquedas web de la respuesta
--    reemplazado_at  el mensaje fue reemplazado al editar el último mensaje o
--                    al volver a generar la respuesta. Nada se borra: queda
--                    guardado con su fecha y la pantalla ya no lo muestra.
--
-- Índice de apoyo para la lista (fijados primero).
--
-- Repetible (add column if not exists / create index if not exists). Las tablas
-- ya tienen RLS y sin permisos para anon ni authenticated (0700); las columnas
-- nuevas heredan eso. Sin borrados: el disparador de la 0700 sigue vigente.
--
-- Reversión (sin perder datos): dejar las columnas sin uso; el código viejo las
-- ignora. Si hiciera falta quitarlas, primero copiar las tablas a un respaldo.
-- ---------------------------------------------------------------------
set lock_timeout = '5s';

alter table public.claude_chats
  add column if not exists instrucciones text check (instrucciones is null or char_length(instrucciones) <= 4000),
  add column if not exists estilo text not null default 'normal' check (estilo in ('normal', 'conciso', 'explicativo')),
  add column if not exists fijado_at timestamptz,
  add column if not exists busqueda_web boolean not null default false;

alter table public.claude_mensajes
  add column if not exists adjuntos jsonb,
  add column if not exists adjuntos_datos jsonb,
  add column if not exists pensamiento text check (pensamiento is null or char_length(pensamiento) <= 200000),
  add column if not exists citas jsonb,
  add column if not exists herramientas jsonb,
  add column if not exists busquedas integer not null default 0 check (busquedas >= 0),
  add column if not exists reemplazado_at timestamptz;

create index if not exists claude_chats_fijados_idx on public.claude_chats (fijado_at desc) where fijado_at is not null and archivado_at is null;
create index if not exists claude_mensajes_vigentes_idx on public.claude_mensajes (chat_id, created_at) where reemplazado_at is null;
