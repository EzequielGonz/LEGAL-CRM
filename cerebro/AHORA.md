---
description: Una línea por frente con el estado verificado y qué sigue. Se carga entera al abrir cada sesión. Se actualiza al cerrar cada tarea y en cada lectura del negocio (más de 24 h).
actualizado: 2026-11-29
---

# Ahora: cada frente

Última lectura del negocio: 2026-11-29 02:26 (base de Supabase, solo lectura, auditada por Claude con 3 conteos propios; landings por código; redes por Metricool).

| Frente | Estado verificado (29/11) | Qué sigue |
| --- | --- | --- |
| Captación (los 4 rubros) | 15.198 contactos, 41 captados (Jurídico 26, Marketing 7, Coberturas 4, Autos 4). Sin campaña no entra nada: orgánico 0,14 %. En 30 días, 433 entrantes; 69 % de Jurídico | Decidir con el dueño qué hacer con Autos (0 entrantes en 30 días) y Marketing (0 desde el 06/11) |
| Avisos y derivación | Avisos de captación sin destinatario por decisión de los dueños (14/11): se enteran entrando al panel. Derivados 7 de 41 captados | Se configuran solo si los dueños lo piden |
| Bots | **5/12: Gemini sin crédito prepago desde el 4/12 a las 16:12 (error 402 en el registro de Vercel, seguía a las 21:17). Hasta que los dueños recarguen el saldo en AI Studio los bots y Jarvis no contestan; el bot pasa el chat a una persona al segundo intento fallido. Al 4/12 21:20 ningún entrante había quedado sin respuesta (los 3 del día entraron a las 11:35). El panel calcula USD 0,85 gastados en diciembre y unos USD 4 en noviembre: el tope de USD 30 no se tocó.** 5 activos (Civil, Penal, Coberturas, 0 km, Marketing), Gemini 3.8 Flash, conocimiento v2. En el 89,5 % de las charlas el prospecto nunca contesta. El validador frena 26,6 % de los turnos de Marketing (8 a 10 % en el resto) | Revisar el validador de Marketing; ver por qué los contestadores automáticos de negocios cuentan como respuesta |
| Líneas y envíos | Línea CIVIL bajó a calidad baja el 27/11. Marketing y Penal inactivas. Wasender: las 3 desconectadas. Los envíos fallan 22 a 39 % por día desde el 17/11 (sobre todo errores de Meta 131026 y 131049) | No lanzar ni pausar campañas (las lanzan los dueños). Proponer cómo bajar las fallas antes de la próxima tanda |
| Campañas | 23: ninguna corriendo (10 pausadas, 12 terminadas, 1 borrador). «Graves 2711» pausada con 144 de 205 enviados. Mejor plantilla: Marketing «apertura propuesta» (27,5 % responde); peores: base fría de Coberturas (0 a 1,6 %) y de Jurídico (5 %) | Dejar listas las próximas; las lanzan los dueños |
| Panel | **Informe de la auditoría entregado el 5/12** (`docs/oficina/2026-11-27-auditoria-web.md`, con Word; faltan sumarle las pruebas con clics, las de seguridad y la segunda opinión, que siguen corriendo): 298 hallazgos, 1 crítico y 31 graves; 27 de esos 32 arreglados en la rama `claude/great-meitner-w1idrk` (PR en borrador 86), con 1.023 pruebas y vistos en la vista previa. **Nada publicado.** Plan del 27/11 (`22-plan-panel-2711.md`): A2 y A4 hechas sin integrar; A3, A5 a A8, B, C y D pendientes | Revisión de los arreglos por otro modelo y OK de los dueños para publicar la tanda 0. Después: cifras de campaña (W021), Cerebro con datos vivos (W070), «Reabrir con plantilla» y usos de Gemini fuera del tope (K001). Recién después, el plan del 27/11 |
| Oficina | Publicada el 27/11: alcance libre, colas, Gemini con 3 respuestas y juez, contexto del cerebro y de los mapas | Pendiente del dueño: variables del disparo de Claude en Vercel; decidir si aprueba directo lo de Gemini |
| Jarvis | Rama de la fase A2 hecha el 27/11, sin integrar | Integrar con su revisión |
| Plata | Gemini: el panel mostraba USD 1,87 de 30 el 27/11; en la base solo 23 turnos guardan costo (USD 0,49), así que el aviso del 80 % no tiene con qué medir | Hacer que cada turno guarde su costo para que el aviso funcione |
| Landings | Las 4 mandan el formulario al CRM. Ninguna tiene GA4, GTM ni píxel cargados. Autos todavía dice «Agencia Kocos» en 6 archivos (título de la home y datos para Google). Ninguna muestra dirección ni horarios | Corregir el nombre en Autos; preparar la medición (las variables las carga el dueño) |
| Redes | Solo Instagram y Facebook. Reels de formato nuevo: unos 100 de alcance (techo de prueba de Meta); feed casi 0; 0 a 5 seguidores. El 29/11 el dueño rechazó los reels («genéricos, sin gancho, sin guion, sin alma… la voz es muy lenta») y pausó la fábrica; lo programado en Metricool hasta el 07/12 (55 a 57 piezas por marca) **sale**: «dejá salir lo de Metricool» | No producir. Primero preguntarle referencias que le gusten, presupuesto para probar y qué marca va primero; después, un reel modelo de VITA con guion aprobado por él |
| Cerebro | 29/11: en main (PR #84) y ajustado el mismo día según el dueño. Núcleo que arranca solo (esta hoja, `DUENO.md`, `ORDENES.md`), mensajes del dueño guardados en `conversaciones/`, controles que consultan (no prohíben), respaldo automático de main antes de subir y memoria que se recarga sola al abrir | Al abrir: destilar mensajes nuevos al perfil; si pasaron 24 h, nueva lectura del negocio |

Pendientes de los dueños: reconectar Wasender (QR), revisar el permiso de la línea de Marketing en Meta, cargar las variables del disparo de la Oficina y cambiar el código de ingreso, y decidir qué hacer con las 3 incidencias de amenaza legal abiertas en Jurídico.

Detalle: `07-estado-verificado.md` (foto del 20/11), `08-pendientes-y-plan.md` y `HISTORIA.md` › Aprendido del negocio.
