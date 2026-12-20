# Ola 1 · Migraciones

## 0718 · Decisiones del dueño (`supabase/migrations/0718_decisiones_dueno.sql`)

**Estado:** escrita y probada en el código. **No está aplicada en la base.** Mientras no se aplique, la columna «Depende de vos» de `/perfiles` y del perfil abierto (`/hoy?perfil=…`) se oculta sola y el panel no se rompe.

### Qué crea

| Objeto | Para qué |
|---|---|
| Tabla `public.decisiones_dueno` | Una fila por asunto (perfil o «general» + clave): tipo `requiere_dueno` o `propuesta`, título, detalle corto, estado `pendiente`/`aprobada`/`rechazada`, `firma`, `origen`, `decidido_at`, `decidido_por`, `historial`, `creado_at`, `actualizado_at`. |
| Índice único `decisiones_dueno_perfil_clave (perfil, clave)` | No duplicar un asunto; la pantalla guarda con upsert sobre ese par. |
| Índice `decisiones_dueno_pendientes` | Leer rápido lo pendiente. |
| RLS activado y `revoke all` a `anon` y `authenticated` | Solo el servidor, con la clave de servicio, la lee y escribe. |
| Función y disparador `decisiones_dueno_historial` | Al volver a decidir, la decisión anterior pasa a `historial` (últimas 50). |
| Disparador `decisiones_dueno_no_delete` (`prevent_hard_delete()`, de la 0106) | Nada se borra. |

Nunca guarda claves ni datos de prospectos. Una propuesta aprobada no aplica nada (orden 32): solo queda registrada.

### Aplicar

1. Requisito: la función `public.prevent_hard_delete()` (migración 0106) ya existe en la base.
2. Aplicar el archivo tal cual (editor SQL de Supabase o `apply_migration` con el nombre `0718_decisiones_dueno`). Es repetible: correrlo dos veces no da error.
3. Comprobar:

```sql
select relrowsecurity from pg_class where relname = 'decisiones_dueno';            -- true
select has_table_privilege('anon', 'public.decisiones_dueno', 'select');            -- false
select tgname from pg_trigger where tgrelid = 'public.decisiones_dueno'::regclass;  -- historial y no_delete
```

4. Abrir `/perfiles`: la columna aparece (vacía si no hay nada que decidir).

### Revertir (sin borrar datos)

La columna se oculta sola si la tabla no está. Para dejar de usarla sin perder lo decidido, se renombra en vez de borrarla:

```sql
drop trigger if exists decisiones_dueno_historial on public.decisiones_dueno;
drop function if exists public.decisiones_dueno_historial();
alter table if exists public.decisiones_dueno rename to decisiones_dueno_archivada;
-- Los nombres de índice son de todo el esquema: si quedaran con el nombre de siempre, una 0718 corrida
-- de nuevo crearía la tabla nueva SIN su índice único (lo saltea «if not exists») y el guardado fallaría.
alter index if exists public.decisiones_dueno_perfil_clave rename to decisiones_dueno_archivada_perfil_clave;
alter index if exists public.decisiones_dueno_pendientes rename to decisiones_dueno_archivada_pendientes;
```

El disparador `decisiones_dueno_no_delete` queda puesto sobre la tabla archivada. Para volver con lo decidido: renombrar la tabla y sus dos índices a los nombres de antes (`decisiones_dueno`, `decisiones_dueno_perfil_clave`, `decisiones_dueno_pendientes`) y correr de nuevo la 0718 (vuelve a crear la función y el disparador del historial). Si en cambio se corre la 0718 sin renombrar nada, crea una tabla nueva vacía con sus índices y disparadores, y la archivada queda aparte.
