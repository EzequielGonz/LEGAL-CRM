# Auditoría en navegador · Bases, campañas, líneas y Wasender

Producción (legal-crm-nine.vercel.app), solo lectura, 28/11 (hora de Argentina). Navegador real con el ayudante `nav.js`. Sin datos de personas.

## Qué se abrió
- Listas de campañas y de bases en los 4 rubros: vista simple, «Ver las otras», «Más opciones», filtros por método, archivadas, formulario «Preparar una campaña» (con «Personalizar» el ritmo), panel «Preparar con IA» y formulario «Cargar una base» (abiertos y cerrados sin enviar).
- Detalle de campañas: Jurídico (pausada por calidad, pausada por error 131048, borrador, Wasender pausada), Coberturas (pausada a mano, pausada por error de pago, finalizada), Autos (pausada), Marketing (pausada). En una: «Ver todas las cifras», «Ver ritmo y configuración completa», «Ver seguimiento en vivo» y los 6 filtros de destinatarios.
- Detalle de bases: Coberturas, Autos (2, con los 9 filtros en una) y Marketing; `/panel/marketing/extraer`.
- `/meta/lineas`, `/wasender` y `/wasender/plantillas` en los 4 rubros. `/redes` y sus 5 subrutas en Jurídico (solo anotado).
- 1440 y 1024 de ancho, teléfono (390) y tema claro (por el botón) en Jurídico.

## Qué no se cubrió
- Nada que escriba: lanzar, reanudar, pausar, archivar, guardar, «Pasar a entrenamiento», «Volver a comprobar con Meta», activar o desactivar líneas, conectar QR, crear o copiar plantillas, subir un archivo, mandar un mensaje a la IA.
- «Descargar archivo original» de una base (baja datos de personas).
- Una campaña «en curso»: no había ninguna enviando, así que el cartel «Campaña con fallas» no se pudo ver en pantalla (solo se leyó su regla en `src/lib/definiciones/campanas.ts:41-44`).
- `/telefono/<perfil>/campana`: `next.config.mjs:59-60` la manda a `/perfiles`; la pantalla no es alcanzable.
- Tema claro y 1024 solo en Jurídico; `/redes` solo en Jurídico.

## Hallazgos (por gravedad)

### Alto
1. **El rubro activo se cambia solo a Jurídico.** En Coberturas, Autos o Marketing, cualquier pantalla común (`/meta/lineas`, `/wasender`, Hoy, Salud) precarga el enlace «Cambiar el código» (`/configuracion`). El middleware trata esa precarga como una visita a Jurídico y escribe la cookie `perfil_activo=juridico` (`src/middleware.ts:52-68`). Después, `/wasender`, `/wasender/plantillas` o `/meta/lineas` sin `?perfil=` muestran y dejan operar las líneas y plantillas de Jurídico. Reproducido en Coberturas y en Autos.
2. **«Agendados» de la lista y «Cierres» del detalle no cuentan lo mismo y no son de la campaña.** La lista cuenta contactos en estado agendado (`src/lib/campaigns.ts:1140-1160`); el detalle, oportunidades captadas. Un borrador de Jurídico con 0 envíos muestra «Agendados 1» y «Cierres 1 de 0 que respondieron». Una finalizada de Coberturas muestra «Agendados 0» en la lista y «Cierres 2» adentro. En Coberturas, Autos y Marketing «Agendados» da siempre 0.
3. **El motivo de pausa queda viejo y contradice el bloqueo real.** Autos: la campaña dice «pausada por calidad baja» y, debajo, lo que falta es «Token inválido o vencido… cargarlo en Vercel»; el aviso de arriba también habla del token. Marketing: pausada «a mano» y debajo «línea desactivada» + token inválido, sin aviso arriba.

### Medio
4. **Motivo de pausa con jerga cuando viene de un error de Meta.** «Error 131048 · Límite por spam. Pausar campañas, revisar…» y «Error 131042 · Problema de pago… Meta Business Suite → Configuración del negocio → Pagos». Empieza por el código, usa infinitivos, dice «Pausar campañas» a una campaña ya pausada y mezcla «WhatsApp Manager» con «Administrador de WhatsApp». Sale de `src/lib/envios/explicacion.ts:70` pegado tal cual (`src/lib/textos/pantalla.ts:35`).
5. **Detalle de campaña pausada con textos de borrador.** «Pausada — no envía nada hasta que la lances y lo confirmes» (`campaign-detail-view.tsx:151`) y «Falta antes de lanzar» (`campaign-controls.tsx:193`); el motivo de la pausa aparece dos veces en la misma pantalla.
6. **La lista «Listo» marca ✓ cosas que no están listas.** «✓ Línea que envía: CIVIL» con la línea bloqueada por calidad; «✓ Línea: Wasender…» con la línea archivada (solo mira que exista, `campaign-detail-view.tsx:163-169`).
7. **Error de React (#418) al abrir el detalle de campaña con la hora de Argentina.** El selector «Usar una base ya cargada» arma la fecha sin zona horaria (`csv-uploader.tsx:39`): el servidor escribe 25/11 y el navegador 24/11. Con hora UTC no falla pero muestra un día de más respecto de la lista de Bases. 3 veces en 3 detalles.
8. **«Ver ritmo y configuración completa» no muestra el ritmo.** Lleva a un bloque sin segundos entre mensajes, lote ni pausa; eso solo se ve en «Seguimiento en vivo».
9. **Tres nombres para un mismo número y un mismo nombre para dos números.** Lista «Enviados 116», detalle «Con envío 116», seguimiento en vivo «Enviados 93» (son los sin respuesta).
10. **Borrador / Preparada / «Dejar lista».** La tarjeta dice «Borrador», el texto «Preparada», el resumen «1 preparada» y el botón «Dejar lista», con la plantilla sin elegir.
11. **Se repite todo en la lista de campañas.** Aro grande con la respuesta de la primera campaña + la misma tarjeta abajo; chips «0 enviando · 1 preparada · 4 pausadas» + bloque «Ahora» con lo mismo; cada tarjeta trae dos aros y al lado los mismos números.
12. **El aviso de calidad nombra una sola campaña pausada** cuando hay dos por el mismo motivo, y su enlace «Revisar la calidad en el Administrador de WhatsApp…» lleva a la lista de campañas (`src/lib/salud/reglas.ts:215-222`).
13. **`/meta/lineas` en jerga técnica a la vista:** «variables cargadas», «faltan variables en la configuración privada», «Prefijo de credenciales», «PREFIJO_PHONE_NUMBER_ID y PREFIJO_ACCESS_TOKEN». «Calidad baja» va en gris chico al lado de una pastilla verde «Conectada», y arriba un cartel verde «El perfil tiene lo necesario para contactar».
14. **«Calidad» de una base difícil de leer.** «desconocido 82,6 %», «Denominador: contactos de la base que respondieron», «teléfonos normalizados con baja confianza»; «4 con teléfono detenido» y «17 detenidos» en la misma pantalla.
15. **Botones que tocan los cuatro rubros desde uno:** «Copiar las plantillas de Meta (los cuatro perfiles)» en `/wasender/plantillas` y «Descargar todas» / carga por archivo en `/redes/plantillas`. Sin comprobar: requiere acción.

### Bajo
16. Plurales: «Ver las otras 1 campañas», «1 filas», «1 contactos nuevos», «1 requieren corrección», «coincide con las 1 filas».
17. Números con y sin punto de miles según la pantalla (1.439 / 1439).
18. «Aprobada (APPROVED)» con inglés y doble paréntesis.
19. Campaña finalizada con «Lanzar campaña…» (apagado) y «Pasar a entrenamiento» (activo).
20. En Autos se puede elegir la plantilla de muestra `hello_world (en_US)` para una campaña.
21. Marketing: base recién extraída dice «Base importada antes del diagnóstico por fila»; «Extraer negocios» habla de un botón «Ejecutar base» que no existe (es «Generar base») y nombra al proveedor.
22. Bases de Marketing: 52 en una lista sin buscador; el título repite la fecha que ya está en el renglón.
23. Fila de configuración del detalle desalineada (Método / Línea / Máximo por día a distinta altura) a 1440 y 1024.
24. La burbuja de Jarvis tapa la etiqueta del área en la lista de bases; fila «Ver las otras…» con dos flechas.
25. Detalle de base: cartel verde «Base guardada. No se envió ningún mensaje» fijo para siempre.
26. La primera carga deja la red ocupada ~10 s por `/api/jarvis/parte`; las pantallas de la zona responden en 0,3–0,9 s.
27. Dos precargas dieron 503 una vez (`/resultados?perfil=juridico`, `/perfiles`). Visto una vez.

### /redes (solo anotado, lo trabaja otra sesión)
- Jerga de servidor a la vista: «METRICOOL_USER_TOKEN… Vercel», «blogId», «FACEBOOK_CIVIL_PAGE_ID», «Token: cargado».
- El formulario del perfil de WhatsApp está repetido en `/redes/perfiles` y `/redes/whatsapp`.

## Sin errores
Ninguna pantalla de la zona dio 4xx/5xx propio, pantalla en blanco ni desborde horizontal a 1440, 1024 o 390. Los contadores de filtros (método, estados de destinatarios, filtros de base) coinciden con las listas.

## Herramientas
Playwright con `nav.js`; skill `kocos-crm-contexto`; lectura del código para ubicar cada hallazgo.
