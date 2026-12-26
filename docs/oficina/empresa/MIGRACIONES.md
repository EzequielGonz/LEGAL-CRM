# Oficina · Empresa de agentes · Migraciones

## 0705_oficina_empresa.sql (no aplicada)

Depende de 0700 (función `claude_sin_borrar`), de 0652 y 0686 (columnas de `bandeja_claude`) y de `agent_turn_logs`. Solo agrega:

- `oficina_empresa_config`: una sola fila. Empresa **apagada**, Gemini USD 5 por mes (máximo 30), Claude USD 30 por mes (máximo 100), tope por tarea USD 0,40 y 2 tareas por turno.
- `oficina_empresa_pisos` y `oficina_empresa_roles`: los 6 pisos y los 28 roles, iguales a los del código (una prueba lo compara).
- `oficina_empresa_turnos`: un turno por latido. Un índice único impide dos turnos corriendo a la vez.
- `oficina_empresa_tareas`: la cola. Revisor distinto del productor, archivar lleva motivo, la rama solo puede ser `claude-panel/…` y la misma tarea no se repite mientras no se archive.
- `oficina_empresa_registro`: la Bitácora del Director y el libro de gastos. Todo gasto lleva proveedor.
- Funciones `oficina_empresa_gasto` (gasto del día y del mes por proveedor) y `oficina_empresa_gemini_no_oficina` (tokens de Gemini del mes que no son de la Oficina), solo para la clave de servicio.
- RLS en las cinco tablas, sin permisos para `anon` ni `authenticated`, y el disparador que impide borrar (`claude_sin_borrar`) en todas.
- Tarea programada `oficina-empresa-latido` en pg_cron: cada 30 minutos de 8 a 22 de Argentina, con el secreto `crm_cron_secret` de Vault (no queda escrito). Si falta pg_cron, pg_net, Vault o el secreto, no programa nada y avisa.

Repetible: `if not exists`, `create or replace` y `on conflict do nothing`.

### Comprobado en una base local de prueba (11/12)

En un PostgreSQL 16 de la máquina de trabajo, con todas las migraciones del repo en orden y la 0705 aplicada **dos veces** sin error: 6 pisos, 28 roles, configuración apagada con USD 5 y 30, RLS en las cinco tablas, ningún permiso para `anon` ni `authenticated`, 6 disparadores contra el borrado. Se rechazan: revisor igual al productor, borrar, dos turnos corriendo, archivar sin motivo, gasto sin proveedor y una rama que no sea del panel. La base local no tiene pg_cron, así que la tarea programada no se probó.

### Aplicar

Lo hacen los dueños, en el editor SQL de Supabase, después de 0700, 0652 y 0686. El secreto `crm_cron_secret` ya tiene que estar en Vault (es el mismo del latido de campañas, 0639).

Comprobar después:

```sql
select encendida, gemini_mensual_usd, claude_mensual_usd from oficina_empresa_config;  -- f | 5 | 30
select count(*) from oficina_empresa_roles;                                          -- 28
select jobname, schedule from cron.job where jobname = 'oficina-empresa-latido';     -- */30 0-1,11-23 * * *
```

### Revertir (sin perder datos)

1. Apagar la empresa con el interruptor de /oficina (o `update oficina_empresa_config set encendida = false;`). Apagada, el latido contesta sin gastar.
2. Quitar la tarea programada: `select cron.unschedule('oficina-empresa-latido');`
3. Las tablas quedan como registro. Si hiciera falta quitarlas, antes copiarlas a un respaldo.
