# Auditoría en navegador · Coberturas médicas y Autos 0 km

Producción, 28/11/2026 (madrugada, hora de Argentina). Solo lectura: no se envió, guardó, lanzó, pausó ni archivó nada. Sin datos de personas en este informe.

## Qué se abrió

En los dos rubros (`coberturas_medicas` y `agencia_0km`), a 1440×900, y las principales también a 1024×768 y en modo claro:

- `/panel/<rubro>` (redirige a `/hoy?perfil=`), con «ver todo».
- `agenda` (semana, día, canceladas, diálogo «Nueva cita», «Otros pendientes» y su pestaña Seguimientos).
- `agentes` (Bot IA completo, «Más opciones», «Nuevo rol», «Editar», «Informes anteriores», «Pedir un cambio al bot»).
- `bases` (lista, archivadas, formulario de carga abierto y cancelado) y **todas** las bases (4 + 2), con filtros y las dos vistas.
- `campanas` (lista, filtros por método, archivadas, «Preparar una campaña», «Preparar con IA» abiertos sin enviar) y 2 campañas por rubro (ritmo, cifras, filtros de destinatarios, «Seguimiento en vivo»).
- `casos-cerrados` (redirige a Activos), `chats` (filtros, «Más filtros», búsqueda vacía, página 2) y un chat por rubro.
- `configuracion` con todos los grupos abiertos y el buscador.
- `estadisticas` con todas las cifras y las 5 listas de oportunidades que enlaza.
- `seguimiento` con sus cuatro secciones y «Ajustes del seguimiento».
- Cruces entre rubros por dirección (chat, base y campaña del otro rubro; ids inexistentes).

Sin errores de JS, de consola ni respuestas 4xx/5xx en las rutas de la zona (el único 404 fue una subruta inventada a propósito).

## Sin comprobar (requieren escribir)

Probar el bot real, generar informe, guardar ficha o rol, sumar propuestas al bot, enviar un mensaje, tomar el chat, marcar captado/derivado/perdido, reanudar o lanzar, pasar a entrenamiento, guardar ajustes, archivar/recuperar, agendar cita, reintentar/descartar un seguimiento, apagar el seguimiento, subir un archivo, mandar un pedido a la IA de campañas, «Volver a comprobar con Meta» y «Leer plantillas de Meta».

## Comparación entre los dos rubros

Las dos secciones son la misma herramienta: mismas pantallas, pestañas y botones. No hay nada que una tenga y la otra no; las diferencias vienen de los datos (Autos tiene la línea caída, una base y una campaña de prueba archivadas, y `hello_world` asignada). Los textos que se cuelan en los dos son de Jurídico: «profesional» y «Fase 2».

## Hallazgos

### Altos

1. **Autos · la plantilla aprobada promete «financiación y entrega rápida».** `autos_base_fria_a` es la plantilla de la campaña pausada con 1.265 pendientes; se lee en el detalle de la campaña y en Ajustes. `src/lib/plantillas/propuestas.ts:54`.
2. **Autos · Activos dice «Nadie te está esperando. Todo contestado» con gente esperando.** En la misma pantalla hay 3 tarjetas «Espera a una persona» y un grupo «Oportunidades reales 1»; Hoy dice «Una persona te espera» (desde hace más de un mes). `src/components/cartera/vista-cartera.tsx:136` y `:205` (cuenta solo «te escribieron»).
3. **Cuántos esperan: cinco números distintos con casi las mismas palabras.** Autos: Activos 0, Hoy 1, filtro de chats 2, Estadísticas 4, Jarvis 4. Coberturas: 1, 1, 2, 2, 2.
4. **Autos · Bot IA dice «El agente responde los mensajes que entran», en verde**, mientras la franja de arriba dice que la línea «no recibe ni contesta mensajes». `src/components/agentes/agentes-perfil-view.tsx:71` (solo mira si el agente está activo).
5. **Autos · Ajustes muestra el WhatsApp como «Conectado» y «2 de 4 canales conectados»** con el token rechazado por Meta («Application has been deleted», código 190). «Conectado» significa «variables cargadas». `src/components/configuracion/configuracion-perfil.tsx:27-30` y `:62`.
6. **El chat no se puede usar a 1024 de ancho (los dos rubros).** La columna de la conversación queda de ~160 px y el hilo de ~40 px de alto; las etiquetas se salen.

### Medios

7. Detalle de campaña (Autos): «✓ Línea que envía» con la línea sin token; dos renglones más abajo «Falta antes de lanzar». `src/components/campanas/campaign-detail-view.tsx:164`.
8. Estadísticas: «Error de contacto 0» con al menos 266 envíos fallidos en las campañas de Coberturas y 115 en Autos; «Atención humana en curso 0» con 24 y 7 chats en «Los atiende una persona». `src/lib/indicadores.ts:53` y `:65`.
9. Chat a 1440×900: para escribir hay que bajar la página (el botón Enviar queda en y=898 en Coberturas y 942 en Autos, con 900 de alto); el hilo visible queda de ~400 px.
10. Chat de Autos: el cuadro de escritura y «Enviar» están habilitados, sin aviso, con la línea caída, el último mensaje «No entregado» (cuenta bloqueada) y la ventana de 24 h cerrada hace un mes. Qué pasa al enviar: sin comprobar.
11. Coberturas · base «oss»: la planilla tiene 1.004 columnas, 998 se llaman `__EMPTY_n` (tabla de 115.670 px de ancho). «obrasociaal» tiene 2. `src/lib/bases/parse-file.ts:38`.
12. Textos de Jurídico en los dos rubros: «Pasalos al profesional» (Activos, `src/lib/cartera.ts:42`), «falta derivarlo al profesional» (chat, `src/lib/inicio.ts:58`), «incluidas las de Fase 2 con la IA» (Citas, `src/components/agenda/pagina-citas.tsx:22`).
13. Autos · el informe de mejoras del bot pone como «Lo que funciona» que confirma «opciones de crédito solo con DNI» y la toma de usados; el rol «0 km asesoramiento» pide preguntar por financiación y usado; en un chat el bot escribió «varias alternativas de pago y financiación» (esto último, visto una vez).
14. Autos · `hello_world` (inglés, de prueba) está asignada como «Primer contacto de campaña» y se ofrece al preparar una campaña.
15. «Seguimiento en vivo» de una campaña pausada: «Los envíos siguen solos en segundo plano», «Próximo en la fila», lote y ritmo; además muestra 383 arriba y «Enviados 320». `src/components/campanas/campaign-live-modal.tsx:398`.
16. Coberturas · Citas › Otros pendientes muestra 30 seguimientos, 3 «activo · Contacto 2 programado»; la pantalla Seguimiento dice «Contactos programados 0».
17. Jerga técnica e inglés en Ajustes y Campañas: «cargarlo en Vercel», `WHATSAPP_AGENCIA_0KM_*`, `VAPID_PUBLIC_KEY`, «Aprobada (APPROVED)», «MARKETING/UTILITY», «gemini_api», «Etapa 2 (bloque 2.2)», «pregunta 34», «campaigns-tick».
18. Avisos web: «faltan VAPID…», «por ahora solo avisos de prueba; los de cierre llegan con la Etapa 2». Función anunciada que no anda. `src/components/configuracion/push-settings-section.tsx:17`.
19. Bot IA › Más opciones: un «Agente … · v1 · Preparado · Sin asignación: no responde» con cinco botones, al lado de «Configuración que responde hoy». Dos sistemas para lo mismo. `src/components/agentes/agentes-etapa3.tsx:103`.
20. Lento: `/api/jarvis/parte` tarda ~9,2 s en responder en Hoy (los dos rubros, medido dos veces); la página no queda quieta hasta los 12–13 s.
21. Cruce: un chat de Coberturas pedido con la dirección de Autos redirige sin aviso al perfil de Coberturas y lo abre. Bases y campañas del otro rubro dan «No encontramos esta página».
22. «Contactos» de una base significa tres cosas: 2.171 (al elegirla en una campaña), 1.762 (lista y Bot IA), 1.891 (Calidad de la base).
23. Activos y Hoy siguen con las cajas pastel que el dueño rechazó el 27/11.

### Bajos

24. Autos · la franja de arriba cambió de «Un problema frena la operación… token» a «Un punto para revisar… no se pudo comprobar» (visto una vez).
25. Seguimiento: «pasa a «Para recuperar»» (se retiró el 13/11; `src/lib/seguimiento/criterio.ts:97`); «Valor objetivo entre contactos»; estado «(limpieza del 13/11)».
26. Seguimiento en oscuro: la tarjeta «El seguimiento funciona solo» tiene texto claro sobre fondo gris verdoso claro, cuesta leer. En claro se lee bien.
27. Una misma pantalla con tres nombres: Estadísticas / Historial / Resultados; Bot IA / Agentes IA / Asistente; PIN / código de ingreso; Citas / Contactos / Más.
28. Campaña finalizada: muestra «Lanzar campaña…» (apagado), entrenamiento, y todo el formulario. En las pausadas el motivo de la pausa aparece dos veces. El formulario de método, línea, días y máximo queda desalineado.
29. El primer mensaje de campaña se ve en el chat como «[Plantilla de campaña "…": nombre] Primer contacto automático a …» en vez del texto enviado. `src/lib/campaigns.ts:663`.
30. «Abrir el chat» dentro del chat vuelve a cargar la misma pantalla. `src/components/ficha/ficha-actions.tsx:180`.
31. Plurales y mayúsculas: «Ver las otras 1 campañas», «1 eventos retenidos», «1 filas · 1 contactos nuevos», «Semana Del 23 Nov Al 29 Nov».
32. Restos de prueba a la vista: base «vita» de 1 fila en Autos, excepción archivada «prueba del asistente», calidad de bases con 84–100 % «desconocido».
33. Menú Más: enlaces repetidos (Contactos y Etapas; WhatsApp oficial y Líneas de Meta; Wasender y Líneas de Wasender; Redes y Accesos).
34. La burbuja de Jarvis pisa en parte «No escribirle más…» (1440) y «Tomar el chat» (1024).

## Falsos positivos descartados

- «Cargar una base» parecía no abrir: era mi selector; abre el formulario.
- La hora de «Actualizado» es de Argentina, está bien.
- El modo claro funciona con el botón del panel (no sigue la preferencia del navegador).

## Herramientas

Playwright con el ayudante `nav.js`, lectura de capturas, grep sobre el código para ubicar el origen. Leídos `cerebro/00` y `02` y las reglas de captación del proyecto. No hizo falta ningún conector.
