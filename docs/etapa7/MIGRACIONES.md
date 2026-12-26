# Etapa 7 · Migraciones

## 0700 · Claude en el panel (`supabase/migrations/0700_claude_chats.sql`)

- Crea `claude_chats` (chats de la pantalla Claude), `claude_mensajes` (mensajes de cada chat) y `claude_gasto` (una fila por llamada, con tokens y costo en USD).
- Crea la función `gasto_claude_resumen` (gasto del mes, solo clave de servicio).
- Es solo agregado: no cambia ni borra datos existentes. RLS activo, sin permisos para `anon` ni `authenticated`. Un disparador impide `DELETE` en las tres tablas.
- Repetible (`if not exists`, `create or replace`).
- Reversión sin perder datos: dejar de usar las tablas desde el código (quitar la clave de API de Claude en Vercel apaga Claude en todos lados). Si hiciera falta quitarlas, antes copiarlas a un respaldo.

## 0701 · Índices de velocidad de Hoy (`supabase/migrations/0701_indices_velocidad_hoy.sql`)

- Crea tres índices parciales concurrentes: `opportunities_caido_silencio_idx`, `opportunities_posible_captacion_idx` y `contacts_base_text_trgm_idx`.
- No borra ni cambia datos, y no agrega permisos.
- Se aplica sentencia por sentencia (`create index concurrently` no admite transacción), fuera del horario de campañas. Si una queda inválida, borrarla y volver a correrla.
- Reversión: `drop index concurrently if exists` de los tres índices. No afecta datos.


---

## Claude Code dentro del panel (rama p6/code)

### Etapa 7 · Migraciones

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


---

## Modo «Agente» de Claude (rama p6/agente)

## 0704_claude_agente.sql (no aplicada)

Depende de 0700 y 0702. Agrega:

- `claude_agente_config`: una sola fila (`clave = 'principal'`) con los IDs del agente, el entorno, la bóveda y la credencial en Anthropic, la versión del agente, las skills subidas, el modelo y el último error. No guarda claves.
- `claude_agente_sesiones`: cada sesión de Managed Agents con su sesión de Claude Code (rama), presupuesto y costo en centavos, preferencia Claude o Gemini y estado activa o archivada.
- `claude_agente_acciones`: cada pedido del agente que espera botón o que responde el servidor (comando o herramienta), con `evento_id` único para no responder dos veces.
- `claude_agente_sql_lectura(q text)`: corre una sola consulta `select`/`with` en una transacción de solo lectura, con tiempo máximo de 8 s y tope de 200 filas. Solo la clave de servicio puede ejecutarla.
- RLS activo, sin permisos para anon ni authenticated, DELETE prohibido con el disparador de 0700.

Repetible: `if not exists`, `create or replace` y los disparadores solo se crean si faltan.

### Aplicar

Lo hacen los dueños en el editor SQL de Supabase o con la CLI, después de 0702. Comprobar: `select count(*) from claude_agente_sesiones;` devuelve 0 y `select claude_agente_sql_lectura('select 1 as uno');` devuelve una fila.

### Revertir (sin perder datos)

Archivar el agente en la consola de Anthropic o sacar `ANTHROPIC_API_KEY` apaga el modo Agente; el Chat simple sigue igual. Las tablas pueden quedar sin uso. La función de lectura se puede quitar con `revoke execute` sin tocar datos.

## 0717_presupuestos_reserva_envio.sql (20/12, aplicada en producción)

Arregla el envío de presupuestos de Marketing que podía quedar trabado: la reserva del envío usaba `enviado_at` y, si el servidor se cortaba entre la reserva y el envío, el presupuesto no salía nunca más. Agrega:

- `marketing_budgets.envio_reservado_at`: la reserva del envío. `enviado_at` ahora se llena solo cuando el documento salió.
- Índice parcial `marketing_budgets_reserva_envio_idx` para que el latido encuentre las reservas vencidas (más de 15 minutos).
- Conversión de reservas viejas: un presupuesto «listo» con `enviado_at` lleno pasa la marca a `envio_reservado_at` (al 20/12 no había ninguno).

Repetible (`if not exists` y un `update` que solo toca filas «listo» con `enviado_at` lleno y sin reserva). Sin borrados; la tabla ya tiene RLS y bloqueo de borrado (0311).

### Aplicar

1. Aplicar 0717 **antes** de publicar el código que la usa (el código nuevo necesita la columna).
2. Con el despliegue nuevo en línea, volver a correr solo el `update` de 0717: cubre una reserva que el código viejo haya hecho entre la migración y la publicación.
3. Comprobar: `select count(*) from marketing_budgets where estado = 'listo' and enviado_at is not null;` devuelve 0.

### Revertir (sin perder datos)

Volver al código anterior en Vercel. La columna puede quedar sin uso; el código viejo no la lee.
