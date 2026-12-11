# Etapa 7 · Migraciones

## 0702_claude_code.sql (no aplicada)

Depende de 0700. Solo agrega:

- `claude_code_sesiones` (rama, commit base, modelo, esfuerzo, estado activa/publicada/archivada, respaldo y fusión).
- `claude_code_mensajes` (texto, resumen de herramientas usadas, tokens y costo).
- `claude_gasto.code_sesion_id` (opcional) y el CHECK de `origen` con `code` además de los cuatro de antes (se reemplaza el CHECK; ninguna fila cambia).
- RLS activo, sin permisos para anon ni authenticated, solo la clave de servicio; DELETE prohibido con el disparador de 0700.

Repetible: `if not exists`, `drop constraint if exists` + `add constraint`.

### Aplicar

Lo hacen los dueños, en el editor SQL de Supabase o con la CLI, después de 0700. Comprobar después: `select count(*) from claude_code_sesiones;` devuelve 0 y un `insert` en `claude_gasto` con origen `code` se acepta.

### Revertir (sin perder datos)

Sacar `GITHUB_TOKEN_PANEL` de Vercel apaga el agente. Las tablas pueden quedar sin uso. El CHECK de origen puede volver a los cuatro valores solo si no hay filas con origen `code`.
