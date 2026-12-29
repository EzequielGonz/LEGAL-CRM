# Migraciones · paquete «cifras» (no aplicadas)

Ninguna borra datos. Todas son repetibles, con RLS donde hay tabla nueva y sin permisos para la clave pública.

## Orden

1. `0680_recordatorios.sql` y `0681_indices_velocidad_hoy.sql` (editor SQL de Supabase o `supabase db push`).
2. `0682_indice_fallidos_campana.sql` **sola**, fuera de una transacción y fuera del horario de campañas.
3. Publicar el código.

Si el código sale antes, nada se rompe: los recordatorios figuran «No se pudieron leer» y el cartel de campaña tarda más.

## Detalle

| Archivo | Qué hace | Aplicar | Revertir |
|---|---|---|---|
| `0680_recordatorios.sql` | Tabla `recordatorios` con perfil, contacto, chat, texto, vencimiento, estado y archivado con motivo; dos índices; RLS activa | Repetible (`if not exists`) | Sin borrar: `alter table public.recordatorios rename to recordatorios_archivo_0680;` (a mano, con respaldo) |
| `0681_indices_velocidad_hoy.sql` | Tres índices parciales sobre `opportunities` (captados por fecha, derivados por fecha, «pidieron una persona»). `lock_timeout` de 5 s | Repetible. Tabla chica: segundos | `drop index concurrently if exists public.<nombre>;` |
| `0682_indice_fallidos_campana.sql` | Un índice parcial sobre `messages` (fallidos por campaña y fecha) con `create index concurrently`, para no frenar los webhooks ni los envíos mientras se arma | `concurrently` no corre dentro de una transacción: pegarla sola en el editor SQL o con `psql`. Si `db push` falla por eso, correrla a mano | `drop index concurrently if exists public.messages_campaign_fallidos_idx;` |

## Si 0682 queda a medias

Si se corta, Postgres deja el índice marcado como inválido. Se ve con:

```sql
select indexrelid::regclass from pg_index where not indisvalid;
```

Se saca con `drop index concurrently if exists public.messages_campaign_fallidos_idx;` y se vuelve a correr 0682.
