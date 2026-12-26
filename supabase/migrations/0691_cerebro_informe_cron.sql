-- ---------------------------------------------------------------------
-- 0691 · El Cerebro aprende solo: informe semanal por pg_cron (06/12)
--
-- Pedido del dueño (05/12): que el Cerebro sume a su memoria, cada semana y
-- sin pisar lo anterior, un informe del panel (velocidad, bots y captados
-- por rubro, solo cifras agregadas). La ruta /api/cerebro/informe-semanal
-- arma el informe y lo agrega a cerebro_informes (migración 0690).
--
-- Mismo patrón que el latido (0639):
--  - Los lunes a las 12:07 UTC (9:07 de Argentina) llama a la ruta con pg_net.
--  - El secreto NO está en este archivo: se lee en cada corrida desde Vault
--    («crm_cron_secret», el mismo del latido).
--  - Si falta pg_cron, pg_net, Vault o el secreto, no hace nada y avisa con
--    un NOTICE. Si el job ya existe, cron.schedule lo actualiza en el lugar.
--  - Necesita la 0690 aplicada antes (si no, la ruta contesta 503 y no guarda).
--
-- Reversión: select cron.unschedule('cerebro-informe-semanal'); (no borra
-- ningún informe guardado).
-- ---------------------------------------------------------------------
set lock_timeout = '5s';

do $$
declare
  v_url constant text := 'https://legal-crm-nine.vercel.app/api/cerebro/informe-semanal';
  v_comando text;
begin
  if to_regclass('cron.job') is null then
    raise notice '0691: pg_cron no está habilitado; no se programa el informe semanal.';
    return;
  end if;
  if to_regnamespace('net') is null then
    raise notice '0691: pg_net no está habilitado; no se programa el informe semanal.';
    return;
  end if;
  if to_regclass('vault.decrypted_secrets') is null then
    raise notice '0691: Vault no está habilitado; no se programa el informe semanal.';
    return;
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'crm_cron_secret') then
    raise notice '0691: falta el secreto «crm_cron_secret» en Vault; no se programa el informe semanal.';
    return;
  end if;
  if to_regclass('public.cerebro_informes') is null then
    raise notice '0691: falta aplicar la 0690 (cerebro_informes); no se programa el informe semanal.';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'cerebro-informe-semanal' and username <> current_user) then
    raise notice '0691: el job cerebro-informe-semanal es de otro usuario; no se toca (aplicar como ese usuario).';
    return;
  end if;

  v_comando := format(
    $cmd$select net.http_post(
      url := %L,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'crm_cron_secret' limit 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 110000
    );$cmd$,
    v_url
  );

  perform cron.schedule('cerebro-informe-semanal', '7 12 * * 1', v_comando);
  raise notice '0691: job cerebro-informe-semanal definido (lunes 12:07 UTC, secreto desde Vault).';
end $$;
