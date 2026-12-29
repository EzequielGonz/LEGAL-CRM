# Migración 0653

Aplicar `supabase/migrations/0653_llamada_captado.sql` (repetible sin error, sin borrados):

- `appointments`: columna `llamada_estado`, tipo «llamada» en `appointments_kind_check` e índice de una llamada abierta por oportunidad.
- `cita_tareas`: tipos `llamada_pregunta`, `recordatorio_dia_antes`, `recordatorio_1h` y origen `recordatorio_cita`.
- `messages`: origen `recordatorio_cita`.

Usa `lock_timeout` de 5 s; la restricción de `messages` se crea `not valid` y se valida aparte, sin frenar los mensajes entrantes.

Orden: primero la migración y después el código. Con el código nuevo sin la migración, el alta de la llamada falla, pero la captación igual se registra.

Revertir: volver a las restricciones anteriores (en `0203_etapa2_reglas_base.sql`) solo si no hay filas con los valores nuevos; si las hay, dejarlas (no se borra nada).
