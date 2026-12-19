# Migraciones · órdenes 23 y 24 (19/12)

No hay migraciones. El límite de 2 reintentos se cuenta con `campaign_contacts.attempts`, que ya existe (0116). La etapa usa tablas que ya existen: `campaign_contacts`, `campaigns` (`proveedor` de 0602) y `ops_change_log`. El conteo por perfil usa `empresa_arnes_acciones` (0710); sin esa tabla, cuenta solo lo que salió y lo que espera.

Para volver atrás, se revierte el commit. Las filas que ya volvieron a la cola quedan en «pendiente» con la nota «Vuelto a la cola solo a los 4 días…»; el error de Meta sigue dentro de la nota y en el historial. No hay nada que deshacer en la base.
