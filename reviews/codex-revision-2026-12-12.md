# Revisión del CRM · 12/12/2026

Revisé el código de `src/lib/` y `src/app/api/` sobre `b8fe0bb`, fuera de las carpetas reservadas. Las líneas corresponden a la rama de pruebas después de separar las funciones puras. Usé lectura de código y comprobaciones locales con datos inventados. No consulté la base ni llamé a los servicios del CRM. Los hallazgos quedan pendientes de corrección.

**Sesión.** Revisé los 258 métodos exportados en 192 archivos de rutas, incluidas las llamadas indirectas. No encontré una ruta privada del panel sin `requireSession`. El ingreso, el cierre de sesión, el formulario público, los webhooks y las tareas programadas tienen otros recorridos. En las rutas de campañas sí encontré controles de rubro incompletos.

## Prioridad alta

### 1. Una selección manual puede sumar contactos de otro rubro

- `src/app/api/campaigns/route.ts:181-203`, `src/app/api/campaigns/plan/route.ts:49-65` y `src/lib/campaign-recipients.ts:96-106, 189-202`.
- Al elegir una base completa, la API compara su área con la campaña. Al elegir contactos sueltos, usa los identificadores recibidos. El área solo cambia la prioridad y la inserción vincula los identificadores sin comprobar el rubro. Una selección mezclada puede quedar en la cola de la campaña. Crear el borrador por sí solo no envía mensajes.
- **Cómo corregirlo.** Validá que todos los contactos únicos existan y pertenezcan al rubro del canal o de la campaña, tanto en la vista previa como antes de guardar. Si alguno no corresponde, rechazá el lote completo antes de escribir.

### 2. Editar o archivar una campaña omite el control del perfil de origen

- `src/app/api/campaigns/[id]/route.ts:15-21, 32-43, 138` y `src/lib/archive.ts:37-57`.
- Ambas operaciones comprueban la sesión, pero seleccionan la campaña únicamente por su identificador. La comprobación de línea en la edición solo vincula esa línea con la campaña. Archivar una campaña en curso también la pausa. La ruta de pausa explícita sí comprueba el perfil en `src/app/api/campaigns/[id]/pause/route.ts:17-26`.
- **Cómo corregirlo.** Reutilizá `perfilDelPedido` y `controlPerfilCampana` en ambas operaciones. Acotá también la escritura por área y comprobá que haya cambiado una fila.

### 3. Una lectura fallida puede habilitar un recontacto

- `src/lib/campaign-recipients.ts:110-123, 140-153`.
- La lectura de oportunidades ignora `error`. Si el contacto anterior consta solo en la oportunidad y falla esa lectura, la consulta de mensajes salientes puede devolver una lista vacía y el contacto queda elegible. Si falla la lectura de miembros de la campaña, también se infla la vista previa. El `upsert` evita repetir el par campaña-contacto, pero no impide incluirlo en otra campaña.
- **Cómo corregirlo.** Comprobá el error de cada tanda antes de calcular el plan. Si falta evidencia, frená la operación y ofrecé reintentar, como ya hace la consulta de mensajes salientes.

### 4. La edición de marca confirma un cambio parcial

- `src/app/api/perfiles/marca/route.ts:36-46, 60-64` y `src/lib/marca.ts:107-115`.
- Si falla la lectura de la paleta, `normalizarColores(undefined)` devuelve un objeto vacío. Guardar el acento puede reemplazar los otros colores. Además, se ignora el error al actualizar el nombre interno y se responde con éxito aunque esa segunda escritura falle.
- **Cómo corregirlo.** Frená la edición si falla la lectura previa. Guardá ambos cambios en una transacción y verificá las filas afectadas antes de confirmar. Si las operaciones siguen separadas, indicá qué parte quedó pendiente.

## Prioridad media

### 5. «Contactados» cuenta dos veces a quien recibió dos campañas

- `src/lib/hoy/periodos.ts:121-130` y `src/lib/resultados.ts:250-282`. La unidad que se muestra es la persona en `src/app/resultados/page.tsx:99`.
- El indicador cuenta filas de `campaign_contacts` y el detalle usa cada fila como una persona. Si una campaña llegó a A y B y otra a B, C y D, son cinco participaciones y cuatro personas. La unicidad por campaña y contacto permite que B figure en ambas. Esto afecta el acumulado y la tasa de respuesta, aunque el plan de destinatarios de A22 quite repetidos correctamente.
- **Cómo corregirlo.** Calculá las personas distintas por `contact_id` dentro del rubro y el período antes de paginar. Usá ese conjunto para el total y la lista. Conservá por separado el desglose por campaña, con una aparición por cada par de campaña y contacto.

### 6. Un error al leer las campañas se muestra como cero contactos

- `src/lib/hoy/periodos.ts:112-130` y `src/lib/resultados.ts:251-264`.
- Si falla la primera consulta, `camps` queda vacío y se devuelve cero o una lista vacía. El control de errores de `cuenta` nunca llega a ejecutarse en ese caso. Las consultas de detalle y de origen también descartan sus errores.
- **Cómo corregirlo.** Revisá los errores antes de interpretar las filas. Devolvé `null` para una cifra desconocida y un error recuperable para la lista. Reservá el cero para una consulta exitosa.

### 7. «Respondieron» corta la lista antes de agrupar por chat

- `src/lib/resultados.ts:119-120, 285-305, 325-330`.
- Se toman hasta 3.000 mensajes y recién después se busca el último de cada conversación. Un chat con muchos mensajes puede dejar fuera a otros del mismo período. La pantalla presenta la cantidad de chats restantes como total. A partir del chat 601 tampoco se consulta la oportunidad de la página, aunque exista.
- **Cómo corregirlo.** Agrupá primero por conversación dentro del período, contá ese conjunto y después paginalo. Cargá las oportunidades de los identificadores de la página aunque la muestra del desglose tenga un tope.

### 8. La paleta de búsqueda anuncia cero coincidencias cuando falla la consulta

- `src/lib/paleta-busqueda.ts:264-267` y su uso en `src/components/ayuda/paleta-busqueda.tsx:87-94, 211-222`.
- Si falla la búsqueda remota y tampoco hay opciones locales, se muestran juntos el aviso de error y «No encontré nada». El lector de pantalla también anuncia la ausencia de resultados. Es un recorrido distinto de la lista de Contactos cubierta por A07.
- **Cómo corregirlo.** Pasá el estado de error al anuncio y suprimí el mensaje de lista vacía mientras haya un fallo. Conservá las acciones locales disponibles y ofrecé reintentar.

### 9. Un fallo al abrir el historial se convierte en un chat vacío

- `src/lib/chat-mensajes.ts:24-31` y `src/app/api/conversations/[id]/messages/route.ts:52-72`.
- La carga inicial usa `data ?? []` sin comprobar el error. En las actualizaciones posteriores se controla la consulta principal, pero se ignora el error de la lectura de estados y audios. En ambos casos se pierde la diferencia entre ausencia de datos y lectura fallida.
- **Cómo corregirlo.** Tipá el resultado de la consulta en lugar de usar `any`. Propagá el fallo inicial y marcá como parcial la actualización fallida para conservar el último estado conocido y reintentarlo.

### 10. Al quitar el logo vuelve a mostrarse el anterior

- `src/app/api/perfiles/marca/route.ts:57-64` y `src/components/perfiles/perfil-selector.tsx:135`.
- Al elegir quitar el logo, se escribe `null`. El operador `??` interpreta ese valor como ausente y la respuesta devuelve el logo previo. El selector vuelve a mostrarlo al procesar el éxito.
- **Cómo corregirlo.** Devolvé el valor que quedó guardado o distinguí la ausencia de la propiedad de un `null` explícito.

### 11. La validación de perfiles acepta propiedades heredadas

- `src/app/api/agentes/roles/route.ts:19-28, 46-49` y `src/app/api/agentes/probar-real/route.ts:22-25`.
- La expresión `v in RUBRO_IDS` acepta nombres heredados. Comprobé en memoria que `constructor` pasa esa condición y que `esSlugPerfil` lo rechaza. La conversión a `RubroSlug` oculta que el valor posterior puede ser una función en lugar de un identificador o una lista de áreas.
- **Cómo corregirlo.** Usá `esSlugPerfil` de `src/lib/marca.ts:74-76` antes de indexar esas tablas. Respondé con 400 si el perfil no es uno de los cuatro admitidos.

### 12. Un resultado válido se confunde con un tiempo agotado

- `src/lib/concurrencia.ts:25, 38-51`.
- `mapConTope` admite resultados genéricos, pero compara la respuesta con el texto que usa el temporizador. Reproduje el problema con una tarea local que devuelve de inmediato la palabra «tiempo». Se llamó a `sinTiempo` con `tiempo_agotado` y se perdió el resultado.
- **Cómo corregirlo.** Usá una marca única con `Symbol()` o dos resultados discriminados para separar la tarea del temporizador sin forzar el tipo con `as R`.
