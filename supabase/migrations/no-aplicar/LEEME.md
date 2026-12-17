# Migraciones que no se aplican solas

Esta carpeta guarda migraciones que **no** tiene que correr `supabase db push` (que solo lee `supabase/migrations/*.sql`). No se borraron: quedan acá hasta que se cumpla su condición.

| Archivo | Condición para aplicarla | Cómo |
|---|---|---|
| `0666_penal_unificado_en_civil.sql` | OK escrito del dueño de que el número de Penal está redirigido o desconectado en Meta. | Después de 0665, el archivo entero en el editor SQL de Supabase (va dentro de su transacción). Al terminar, revisar `ops_change_log`. Después, `supabase migration repair --status applied 0666`. |

11/12 · Dirección (integración p5).
