---
name: kocos-crm-contexto
description: Puntero al contexto vigente del CRM multirubro (VITA, Compara Tu Obra Social, Automotores Kocos y Kocos Marketing). Leer antes de cualquier cambio, revisión, prueba o informe en este repositorio. El detalle vive en ORDENES.md y cerebro/, no acá.
---

# Contexto del CRM multirubro: dónde está lo vigente

Esta skill ya no guarda el contexto: se quedaba vieja. Lo vigente está en estos archivos, en este orden:

1. `ORDENES.md` (órdenes vivas de los dueños; mandan sobre todo lo demás).
2. `cerebro/DUENO.md` (perfil del dueño) y `cerebro/AHORA.md` (estado de cada frente).
3. `cerebro/README.md` (índice), `cerebro/02-ordenes-vigentes.md`, `cerebro/07-estado-verificado.md` (qué está encendido) y `cerebro/08-pendientes-y-plan.md`.
4. Reglas de negocio: `.claude/referencias/reglas-comunes.md`. Casos de aceptación: `.claude/referencias/casos-de-aceptacion.md`.

## Lo que no cambia

- Cuatro rubros separados: VITA (Civil y Penal unificados), Compara Tu Obra Social, Automotores Kocos y Kocos Marketing. Nunca «Agencia Kocos» ni «ORVIAN».
- Panel en Next.js, Supabase y la API oficial de Meta, publicado en Vercel.
- No se paga nada sin autorización expresa. Nada se borra: se archiva. Claves y datos de prospectos, nunca en chats ni archivos.
- Informes con los cinco estados: especificado, implementado, probado, publicado y habilitado, con la versión comprobada.

El texto anterior de esta skill (etapas de octubre, entrega por ZIP, pausa general) quedó reemplazado y se conserva como historia en `HISTORIA-2026-10.md`.
