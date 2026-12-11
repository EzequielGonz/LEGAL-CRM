-- ---------------------------------------------------------------------
-- 0706 · Segunda barrera para la consulta SQL del agente Claude (11/12, auditoría de noche)
--
-- Problema (auditoría B, N1): la función claude_agente_sql_lectura (0704) solo revisaba que la
-- consulta empezara con select/with y no tuviera «;». La corre el servidor con la clave de
-- servicio, que puede leer vault.decrypted_secrets y tablas con claves (access_pin,
-- wasender_lineas…). El validador del servidor se podía esquivar con identificadores entre
-- comillas ("vault".x) o con funciones que corren SQL escrito en un texto (table_to_xml,
-- query_to_xml, ts_stat…).
--
-- Qué hace: reemplaza la función (misma firma, mismos permisos) agregando, antes de ejecutar,
-- las mismas prohibiciones que src/lib/claude/agente/reglas.ts (validarSqlLectura):
--   · esquemas internos (auth, vault, storage, net, cron, extensions…) y vistas del sistema con
--     datos sensibles (pg_authid, pg_shadow, pg_settings, pg_stat_activity, pg_largeobject…);
--   · tablas propias con claves (access_pin, push_subscriptions, search_console_connections,
--     wasender_lineas, claude_agente_config);
--   · funciones que corren SQL desde un texto y las peligrosas de siempre;
--   · identificadores o textos con escapes Unicode (U&"…").
-- Se revisa el texto entero, con las comillas dobles sacadas y sin borrar los textos entre
-- comillas simples (ahí se escondía el nombre de la tabla).
--
-- Repetible (create or replace). No crea tablas (no hay RLS nueva que activar), no borra nada y
-- no da permisos a anon ni authenticated. NO se aplicó: la aplican los dueños.
--
-- Más fuerte, para después: un rol propio sin bypassrls con grant select solo a las tablas de
-- trabajo, y «set local role» dentro de esta función.
--
-- Revertir: volver a correr la sección 4 de 0704_claude_agente.sql.
-- ---------------------------------------------------------------------

create or replace function public.claude_agente_sql_lectura(q text)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  consulta text := btrim(coalesce(q, ''));
  revisar text;
  filas jsonb;
begin
  -- Postgres rechaza cualquier escritura desde acá hasta el fin de la transacción.
  set local transaction_read_only = on;
  set local statement_timeout = '8s';
  consulta := regexp_replace(consulta, ';\s*$', '');
  if consulta = '' or char_length(consulta) > 8000 then
    raise exception 'Consulta vacía o demasiado larga.';
  end if;
  if position(';' in consulta) > 0 then
    raise exception 'Una sola consulta por vez.';
  end if;
  if consulta ~ '--' or consulta ~ '/\*' then
    raise exception 'Sin comentarios en la consulta.';
  end if;
  if consulta !~* '^\s*(select|with)\s' then
    raise exception 'Solo consultas de lectura (select o with).';
  end if;
  if consulta ~* '\mu&\s*["'']' then
    raise exception 'Sin identificadores ni textos con escapes Unicode.';
  end if;
  -- Sin comillas dobles y en minúsculas; los textos entre comillas simples quedan (se revisan también).
  revisar := lower(replace(consulta, '"', ''));
  if revisar ~ '\m(auth|vault|storage|supabase_functions|supabase_migrations|net|cron|pgsodium|extensions|graphql|graphql_public|realtime)\s*\.' then
    raise exception 'Esa parte de la base es interna (usuarios o claves): no se consulta.';
  end if;
  if revisar ~ '\mpg_(authid|shadow|user_mapping\w*|settings|file_settings|hba_file_rules|db_role_setting|stat_activity|stat_statements\w*|largeobject\w*)\M' then
    raise exception 'Esa parte de la base es interna: no se consulta.';
  end if;
  if revisar ~ '\m(claude_agente_config|access_pin|push_subscriptions|search_console_connections|wasender_lineas)\M' then
    raise exception 'Esa tabla guarda claves: no se consulta.';
  end if;
  if revisar ~ '\m(\w*_to_xml\w*|\w*xmlschema\w*|query_to_\w+|cursor_to_\w+|ts_stat|ts_rewrite|pg_sleep\w*|dblink\w*|pg_read_\w+|pg_ls_\w+|pg_stat_file|lo_\w+|pg_terminate_backend|pg_cancel_backend|set_config|current_setting|pg_reload_conf|txid_\w+|nextval|setval|claude_agente_sql_lectura)\s*\(' then
    raise exception 'Esa función no está permitida en la consulta.';
  end if;
  execute format('select coalesce(jsonb_agg(t), ''[]''::jsonb) from (select * from (%s) as sub limit 200) as t', consulta) into filas;
  return filas;
end;
$$;

revoke all on function public.claude_agente_sql_lectura(text) from public, anon, authenticated;
grant execute on function public.claude_agente_sql_lectura(text) to service_role;
