---
description: Una línea por frente con el estado verificado y qué sigue. Se carga entera al abrir cada sesión. Se actualiza al cerrar cada tarea y en cada lectura del negocio (más de 24 h).
actualizado: 2026-11-29
---

# Ahora: cada frente

Última lectura del negocio: 2026-11-29 02:26 (base de Supabase, solo lectura, auditada por Claude con 3 conteos propios; landings por código; redes por Metricool).

| Frente | Estado verificado (29/11) | Qué sigue |
| --- | --- | --- |
| Captación (los 4 rubros) | 15.198 contactos, 41 captados (Jurídico 26, Marketing 7, Coberturas 4, Autos 4). Sin campaña no entra nada: orgánico 0,14 %. En 30 días, 433 entrantes; 69 % de Jurídico | Decidir con el dueño qué hacer con Autos (0 entrantes en 30 días) y Marketing (0 desde el 06/11) |
| Avisos y derivación | Los 41 avisos de captación quedaron «sin destinatario»: no le llegó aviso a nadie. Derivados 7 de 41 | El dueño carga los destinatarios por perfil; Claude configura y prueba |
| Bots | 5 activos (Civil, Penal, Coberturas, 0 km, Marketing), Gemini 3.8 Flash, conocimiento v2. 89,5 % de las charlas nunca recibe respuesta. El validador frena 26,6 % de los turnos de Marketing (8 a 10 % en el resto) | Revisar el validador de Marketing; ver por qué los contestadores automáticos de negocios cuentan como respuesta |
| Líneas y envíos | Línea CIVIL bajó a calidad baja el 27/11. Marketing y Penal inactivas. Wasender: las 3 desconectadas. Los envíos fallan 22 a 39 % por día desde el 17/11 (sobre todo errores de Meta 131026 y 131049) | No lanzar ni pausar campañas (las lanzan los dueños). Proponer cómo bajar las fallas antes de la próxima tanda |
| Campañas | 23: ninguna corriendo (10 pausadas, 12 terminadas, 1 borrador). «Graves 2711» pausada con 144 de 205 enviados. Mejor plantilla: Marketing «apertura propuesta» (27,5 % responde); peores: base fría de Coberturas (0 a 1,6 %) y de Jurídico (5 %) | Dejar listas las próximas; las lanzan los dueños |
| Panel | Plan del 27/11 (`22-plan-panel-2711.md`): Oficina y auditoría publicadas; quedaron fases A3, A5 a A8, B, C y D sin integrar (ver `traspaso-sesion-2026-11-27-ejecucion.md`) | Retomar el plan donde quedó; inventario completo en `25-panel-completo.md` |
| Oficina | Publicada el 27/11: alcance libre, colas, Gemini con 3 respuestas y juez, contexto del cerebro y de los mapas | Pendiente del dueño: variables del disparo de Claude en Vercel; decidir si aprueba directo lo de Gemini |
| Jarvis | Rama de la fase A2 hecha el 27/11, sin integrar | Integrar con su revisión |
| Plata | Gemini: USD 0,49 medibles (solo 23 turnos traen costo); no se puede comprobar el tope de USD 30 ni el aviso del 80 % | Hacer que cada turno guarde su costo para que el aviso funcione |
| Landings | Las 4 mandan el formulario al CRM. Ninguna tiene GA4, GTM ni píxel cargados. Autos todavía dice «Agencia Kocos» en 6 archivos (título de la home y schema). Ninguna muestra dirección ni horarios | Corregir el nombre en Autos; preparar la medición (las variables las carga el dueño) |
| Redes | Solo Instagram y Facebook. Reels de formato nuevo: unos 100 de alcance (techo de prueba de Meta); feed casi 0; 0 a 5 seguidores. **Fábrica de reels en pausa desde el 29/11, pero en Metricool siguen programadas 55 a 57 piezas por marca hasta el 07/12** | Que el dueño diga si esas piezas salen o pasan a borrador (no se tocan sin su orden). Después: reel modelo de VITA con guion aprobado |
| Cerebro | 29/11: núcleo que arranca solo (esta hoja, `DUENO.md`, `ORDENES.md`), mensajes del dueño guardados en `conversaciones/`, bloqueos por código | Al abrir: destilar mensajes nuevos al perfil; si pasaron 24 h, nueva lectura del negocio |

Pendientes de los dueños: cargar destinatarios de avisos, reconectar Wasender (QR), revisar el permiso de la línea de Marketing en Meta, cargar las variables del disparo de la Oficina y cambiar el código de ingreso, y decidir qué hacer con las 3 incidencias de amenaza legal abiertas en Jurídico.

Detalle: `07-estado-verificado.md` (foto del 20/11), `08-pendientes-y-plan.md` y `HISTORIA.md` › Aprendido del negocio.
