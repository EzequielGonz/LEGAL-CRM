-- 0685 · Jarvis único (05/12): nuevo tipo de propuesta «reabrir_plantilla».
-- Jarvis puede PROPONER reabrir un chat cerrado (fuera de la ventana de 24 h)
-- con una plantilla aprobada. Nunca envía solo: queda como propuesta y al
-- confirmarla se pide la confirmación reforzada (nivel «contacto»: marcar que
-- se revisó a quién, cuántos y desde qué línea).
--
-- Reescribe el control de tipos con TODOS los actuales (los de 0633) más el
-- nuevo. Repetible sin error. No borra ni cambia datos. RLS sin cambios y sin
-- permisos para la clave pública.
--
-- Para volver atrás (sin borrar datos): primero descartar las propuestas
-- «reabrir_plantilla» sin decidir
--   update public.asistente_acciones set estado = 'descartada', decidida_at = now()
--   where tipo = 'reabrir_plantilla' and estado = 'propuesta';
-- y archivar (no borrar) las decididas; después volver a correr 0633.
set lock_timeout = '5s';

alter table public.asistente_acciones drop constraint if exists asistente_acciones_tipo_check;
alter table public.asistente_acciones
  add constraint asistente_acciones_tipo_check check (
    tipo in (
      'publicaciones', 'cambio_agente', 'pausar_campana', 'crear_campana', 'lanzar_campana',
      'asignar_linea_campana', 'asignar_agente', 'limite_campana', 'guardar_rol', 'asignar_rol_base',
      'responder_chat', 'tomar_chat', 'soltar_chat', 'marcar_captado', 'marcar_derivado',
      'operacion_panel', 'personalizar_menu',
      'plan_campanas',
      'version_bot_crear', 'version_bot_usar', 'version_bot_volver',
      'reabrir_plantilla'
    )
  );

revoke all on public.asistente_acciones from anon, authenticated;
