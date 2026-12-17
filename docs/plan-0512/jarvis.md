# Jarvis único · entrega del 05/12

Rama `p5/jarvis`. Pedido: A2 + B3 + orden del dueño del 05/12. Hay un solo Jarvis, con dos alcances que se eligen a la vista. Responde cualquier pregunta, lee adjuntos, propone reabrir chats con plantilla y deja los cambios de código esperando el permiso del dueño. El «asistente general» se retiró de menús y textos: se archivó, no se borró.

Estado: **implementado y probado en la copia** (typecheck, lint y pruebas unitarias). **No está publicado ni habilitado.** Las migraciones 0685 y 0686 no se aplicaron a la base real.

## Qué cambia, pantalla por pantalla

### 1. Jarvis dentro de un perfil (la hoja que se abre con el orbe o con Ctrl+J)

| | Antes | Después |
|---|---|---|
| Arriba, debajo del nombre | Nada para elegir: Jarvis veía solo el perfil abierto | **«Qué mira Jarvis»**, con dos opciones: **«Este perfil · Kocos Marketing»** y **«Los cuatro perfiles»**. Debajo de cada una dice qué cambia. Se usan con el teclado (flechas) y el lector de pantalla las anuncia |
| Barra de abajo, donde se escribe | Texto y micrófono | Texto, **clip para adjuntar** (Excel, CSV, imágenes y PDF), micrófono y enviar. Los adjuntos se ven como etiquetas, cada una con su botón para quitarla |
| Preguntas que no son del panel | Respondía con lo que sabía | Igual, y si hace falta un dato de hoy, busca en Google **una vez por respuesta** y cita las fuentes. Si el gasto de IA no está libre, dice que esa respuesta necesitaría datos actuales y que ahora no puede buscarlos |
| «Reabrí el chat de Juan» | No podía | Arma la propuesta con la plantilla aprobada y la línea, y pregunta **«¿La envío?»**. No sale nada hasta que confirmás con la confirmación reforzada |
| «Cambiá cómo se ve tal pantalla» | Dejaba una propuesta. Al confirmarla, entraba directo a la cola de la Oficina | Arma la propuesta (**qué, por qué y qué archivos**) y la deja en la Bandeja como **«Espera tu permiso»**. Jarvis no toca código |
| Enlace del costado | «Jarvis general» | «Jarvis · los cuatro perfiles» |

Al cambiar de alcance en medio de una charla, Jarvis lo anota: «Ahora miro los cuatro perfiles…».

### 2. Menú «Más» de cada perfil

| | Antes | Después |
|---|---|---|
| Primer enlace de abajo | «Asistente general» (`/asistente?perfil=…`) | **«Jarvis · los cuatro perfiles»** (`/asistente`) |
| Bandeja para Claude | Contaba las tareas de **todos** los perfiles | Cuenta solo las de **este** perfil. Si hay un pedido de código, dice «1 espera tu permiso» |

### 3. Bandeja para Claude (`/bandeja?perfil=…`)

| | Antes | Después |
|---|---|---|
| Estados | Pendiente, En curso, En espera, Lista, Descartada | Se suma **«Espera tu permiso»** (violeta), arriba de todo |
| Aviso de arriba | Solo para lo que quedó en espera | Además: «Jarvis propone un cambio de código. Leé qué cambia, por qué y qué archivos toca…» |
| Cada pedido de código | — | Botón **«Aprobar»**. Al apretarlo pasa a «Pendiente» y entra a la cola de la Oficina. También se puede **descartar con motivo** |

### 4. Jarvis en pantalla completa (`/asistente`)

Es el mismo Jarvis con «Los cuatro perfiles». El texto de la charla vacía ahora menciona internet, imágenes y PDF, y una nota aclara cómo pasar a un solo perfil. `/asistente-general` y `/jarvis` redirigen acá.

### 5. Cerebro y Laboratorio del bot

El recuadro del Cerebro se llama «Jarvis · los cuatro perfiles», en lugar de «Asistente del panel» y «Pedile algo». El chat del Laboratorio sigue igual a la vista, pero por dentro ahora habla con Jarvis.

## Cómo funciona por dentro

| Pieza | Archivo | Qué hace |
|---|---|---|
| Alcance (pura) | `src/lib/jarvis/alcance.ts` | `leerAlcance`, `perfilDeHerramienta` (desde «Este perfil» rechaza otro perfil; en «Los cuatro» exige uno válido), `filtrarAprendidoPorRubro`, `puedeBuscarEnInternet` (solo con el gasto «libre», una vez por turno) |
| Pedido de código (pura) | `src/lib/jarvis/pedido-codigo.ts` | Valida qué, por qué y archivos (rutas relativas, sin `..` y sin datos personales). Transiciones `espera_permiso → pendiente` (Aprobar) o `→ descartada` |
| Adjuntos (pura) | `src/lib/jarvis/adjuntos.ts` | Tipos aceptados, topes y `planillaATexto`: hasta 150 filas con teléfonos, nombres y correos tapados |
| Motor | `src/lib/asistente/motor.ts` | Un solo `conversarConJarvis(alcance, …)`. `conversarConAsistenteGeneral` queda como alias marcado `@deprecated` que llama a Jarvis con «Los cuatro perfiles» |
| Ruta | `src/app/api/jarvis/mensaje/route.ts` | `requireSession`, `leerAlcance` y otra vez `perfilCoincideConRuta`, tope compartido de gasto, `textos` e `imagenes` |
| Ruta vieja | `src/app/api/asistente/general/route.ts` | Ahora pasa por Jarvis y **respeta el tope de gasto**, que antes no chequeaba |
| Memoria del cerebro | `src/lib/cerebro/conocimiento-servidor.ts` | `preguntarAlCerebro(…, rubroId)`: desde un perfil, solo lo aprendido de ese rubro y lo general |
| Internet | `src/lib/jarvis/servidor.ts` (`buscarEnInternet`) | La misma búsqueda de Google de Gemini que ya usa Marketing (`investigarNegocio`). Orden: chequea el tope, pide permiso, busca y registra el gasto en `agent_turn_logs` |
| Reabrir | `src/lib/jarvis/reabrir-servidor.ts` | Propone con `contextoDeReapertura`. Al confirmar, vuelve a comprobar que el chat sea del perfil y usa `enviarReapertura`, el mismo envío de la pantalla del chat |
| Permisos | `permisos.ts`, `seguridad.ts`, `acciones.ts` | `reabrir_plantilla` es nivel «contacto» y sensible: el servidor exige `confirmar_envio` |
| Bandeja | `src/lib/bandeja-claude.ts`, `src/app/api/bandeja-claude/[id]/route.ts`, `src/components/bandeja/bandeja-claude.tsx` | Estado nuevo y acción `aprobar`, con un update condicional (`estado = espera_permiso` y el rubro del perfil) |
| Hoja | `src/components/jarvis/jarvis-hoja.tsx`, `jv-adjuntos.ts`, `jarvis-vivo.css` | Selector, adjuntos y estilos (oscuro, foco visible, `prefers-reduced-motion`) |

Prompt de Jarvis: versión **1.3** (`src/lib/jarvis/prompt.ts`). El prompt viejo del asistente general quedó archivado en `src/archivo/asistente-general/prompt-v1.ts`.

## Qué se probó y qué no

Probado en la copia, sin build:

- `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit`: sin errores.
- `npm run lint`: sin avisos.
- Pruebas unitarias: todas pasan (ver el resultado en el cierre). Pruebas nuevas:
  - `jarvis-alcance.test.ts`: alcance, filtro por rubro, memoria por rubro, permiso de internet, orden tope → búsqueda → gasto, herramientas con «perfil» y reabrir con confirmación reforzada.
  - `jarvis-pedido-codigo.test.ts`: validación, estados, que la Oficina no tome lo que espera permiso, la migración 0686 y que Aprobar sea condicional.
  - `jarvis-adjuntos.test.ts`: tipos, topes y enmascarado de planillas.
- Se ajustaron pruebas viejas que leían el código fuente: la versión del prompt, la firma del motor, las seis herramientas de Jarvis, el resumen de la Bandeja con el estado nuevo, el archivo de la migración de tipos (ahora 0685) y la ruta del componente archivado.

**No probado:**

- No se corrió `npm run build`: se corre al integrar.
- Nada contra la base real ni contra Gemini: no hay llamadas reales de búsqueda, de reapertura ni de inserción en la Bandeja.
- La interfaz no se vio en un navegador: falta mirar el selector y los adjuntos en el celular y en la computadora.
- La lectura de PDF y Excel depende del navegador (`createImageBitmap` y la librería de Excel que ya usa Bases).

## Migraciones

| Número | Archivo | Qué hace |
|---|---|---|
| 0685 | `supabase/migrations/0685_jarvis_reabrir_plantilla.sql` | Reescribe `asistente_acciones_tipo_check` con todos los tipos de 0633 más `reabrir_plantilla` |
| 0686 | `supabase/migrations/0686_bandeja_pedido_codigo.sql` | `bandeja_claude`: suma el estado `espera_permiso` y el origen `jarvis`, y las columnas `tipo_pedido`, `propuesta_codigo` y `aprobado_at`, con sus controles y un índice parcial. Mantiene RLS y sigue sin permisos para anon y authenticated |

**Cómo aplicar:** en orden, 0685 y después 0686, con el editor SQL de Supabase o con `supabase db push`. Las dos se pueden repetir sin error y no borran datos. **Primero las migraciones y después el código.** Si el código sale antes:
- `pedir_cambio_de_codigo` detecta que falta la 0686 y usa el camino de antes: una propuesta que se confirma y recién ahí entra a la Bandeja.
- Proponer reabrir con plantilla falla con un error claro hasta que esté la 0685, porque el control de tipos lo rechaza. No envía nada.

**Cómo revertir sin perder datos:**
- 0686:
  1. `update public.bandeja_claude set estado = 'descartada', motivo_descarte = 'Reversión de 0686', cerrada_at = now() where estado = 'espera_permiso';`
  2. Restablecer el control de estado de 0502 y el de origen de 0636.
  3. Las columnas nuevas pueden quedar.
- 0685:
  1. `update public.asistente_acciones set estado = 'descartada', decidida_at = now() where tipo = 'reabrir_plantilla' and estado = 'propuesta';`
  2. Volver a correr 0633.

## Riesgos

1. **La Preview comparte la base y las líneas con producción.** Confirmar una reapertura con plantilla en la Preview **le escribe a una persona real**.
2. **Gasto de IA.** Cada búsqueda en internet es una llamada más a Gemini. Está limitada a una por respuesta, solo con el gasto en «libre», y queda registrada en el mismo tope compartido de USD 30. La búsqueda de Google de Gemini puede tener un costo aparte según el plan de Google; el proyecto ya la usa en Marketing.
3. **Planillas.** Cambió el 06/12 (ver «Revisión de Ingeniería del 06/12»): ahora Jarvis ve conteos por categoría y 20 filas de ejemplo, sin columnas personales.
4. **Pantalla completa y Laboratorio.** Ahora usan el motor de Jarvis, con el bloque v1.3 encima del prompt de los cuatro perfiles. El comportamiento de campañas desde planillas no cambió, pero conviene una prueba a mano antes de publicar.
5. **Tarjetas en «Los cuatro perfiles».** Se arman por perfil y nunca se mezclan. Desde el 06/12 el estado del día (bento) solo aparece con «Este perfil».
6. **Oficina.** Lo que «espera tu permiso» no aparece en la Oficina: su cola sigue siendo `pendiente` o `en_espera`. Se ve y se aprueba en la Bandeja del perfil, y Jarvis deja el enlace.

## Revisión de Ingeniería del 06/12

Arreglos de los ocho puntos que marcó la revisión. No hay migraciones nuevas.

### Qué cambia, pantalla por pantalla

**Jarvis en el perfil (botón de Jarvis abajo a la derecha, en cualquier pantalla del perfil)**

| Dónde | Antes | Ahora |
|---|---|---|
| Adjuntar una planilla (clip junto al cuadro de texto) | Jarvis recibía hasta 150 filas con nombres a medias, y el resto de las columnas (domicilio, DNI, notas) en claro | Jarvis recibe los encabezados, la lista de columnas personales que no se muestran, conteos por categoría (por ejemplo «Córdoba (3)») y 20 filas de ejemplo. Nombre, apellido, DNI, CUIL, domicilio, correo, observaciones, diagnóstico y texto libre salen como «•••». El nombre completo queda «María G.» |
| Adjuntar imágenes y PDF | Cada archivo tenía su tope, pero juntos podían pasar el límite del servidor y se perdían sin aviso | Entre imágenes y PDF el tope es 3 MB por mensaje. Si te pasás, avisa en el momento cuál quedó afuera. Si el servidor descarta alguno igual, Jarvis te lo dice en la respuesta |
| X para quitar un adjunto | Botón chico, difícil de tocar en el celular | Botón de 44 px |
| Selector «Este perfil / Los cuatro perfiles» | Una sola charla para los dos: lo de los cuatro perfiles quedaba en el historial del perfil | Cada opción tiene su propia charla. Al cambiar, aparece la charla de esa opción y un aviso que lo dice |
| Estado del día (bento) | Se veía también con «Los cuatro perfiles», con datos de un solo perfil | Solo con «Este perfil». Con «Los cuatro perfiles» aparece la nota «El estado del día es de cada perfil. Para verlo, elegí «Este perfil».» |
| Borrador que deja Jarvis | «Abrir los chats» llevaba siempre al perfil abierto | Lleva a los chats del perfil del borrador |

**Jarvis en pantalla completa (menú lateral → Asistente), el Cerebro y el Laboratorio**

| Dónde | Antes | Ahora |
|---|---|---|
| Respuesta con borrador o tarjeta | Jarvis decía «Borrador listo» y no se veía nada | Aparece la tarjeta (barras, personas o checklist) y el borrador con «Copiar» y «Abrir los chats». No se envía nada solo |
| Qué pantalla le dice a Jarvis | Siempre «asistente», aunque estuvieras en el Cerebro o el Laboratorio | La pantalla real (el Laboratorio cuenta como «agentes») |
| Adjuntos | Mismo problema de tope que en la hoja | Mismo arreglo: 3 MB entre imágenes y PDF, con aviso |
| Bases creadas desde acá | Rótulo «Creada desde el asistente general» | Rótulo «Creada desde Jarvis (los cuatro perfiles)». Las bases con el rótulo viejo se siguen pudiendo adoptar |

**Por dentro (no se ve en pantalla)**

- Cada búsqueda en internet de Jarvis anota en el gasto un cargo fijo de USD 0,035 (lo que cobra Google por búsqueda con Gemini), expresado en tokens equivalentes. Así cuenta para el tope compartido sin migración.
- El servidor rechaza buscar en internet frases con datos de personas (teléfonos, correos, DNI), aunque el navegador no lo haya frenado.
- La memoria del cerebro que lee Jarvis se filtra por rubro: desde un perfil no ve secciones ni líneas que hablan de otro rubro, ni conversaciones ni chats.

### Qué se probó y qué no

| Qué | Estado |
|---|---|
| `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit` | Pasan |
| `npm run lint` | Sin avisos ni errores |
| Pruebas unitarias completas | 1146 de 1146 pasan |
| Pruebas nuevas | Planillas sin columnas personales y con conteos; «Apellido y nombre»; tope de 3 MB; descartados; charla por alcance; filtro por rubro; consulta de búsqueda segura; cargo fijo igual a `costoEstimadoUsd`; pantalla real; botón de 44 px; rótulo nuevo y viejo |
| Prueba en el navegador | No se hizo |
| `npm run build` | No se corrió (pedido expreso) |
| Llamada real a Gemini o a Google | No se hizo |

### Migraciones

Ninguna nueva. Siguen las 0685 y 0686 de la entrega del 05/12, con el mismo orden para aplicar y revertir. El cargo fijo de la búsqueda se guarda como tokens en `agent_turn_logs`, que ya existe.

### Riesgos

1. **Costo de la búsqueda.** USD 0,035 es una estimación conservadora del precio de Google. Si el plan cobra distinto, se cambia `COSTO_BUSQUEDA_GOOGLE_USD`.
2. **Filtro por rubro.** Usa palabras clave (VITA, penal, prepaga, 0 km, marketing…). Una línea general que nombre otro rubro puede quedar afuera desde un perfil. Es preferible a que se vea de más.
3. **Charla vieja en el navegador.** La charla guardada antes del cambio con la clave del perfil puede tener mezcla de las dos opciones hasta que se borre la charla o se cierre la pestaña.
4. **20 filas de ejemplo.** Falta que los dueños confirmen si alcanzan. Se cambia en `MAX_FILAS_TEXTO`.
5. **La Preview comparte la base y las líneas con producción.** Sigue valiendo lo de arriba.

## Herramientas usadas

Lectura de código y del cerebro (Bash y Read), edición en la copia aislada, typecheck, lint y las pruebas unitarias del proyecto. No se usó nada pago, no se aplicaron migraciones, no se desplegó y no se mandaron mensajes.

## Arreglos de la integración (06/12)

| Gravedad | Qué estaba mal | Qué quedó |
|---|---|---|
| Media | En «Los cuatro perfiles» un pedido de código para todo el panel quedaba en la Bandeja de un solo rubro. | Con perfil «todos» (o sin perfil) queda sin rubro, como «Todo el panel», y se aprueba desde la **Oficina** en el bloque nuevo «Cambios de código que esperan tu permiso», con el mismo botón «Aprobar». |
| Media | La Bandeja no mostraba la propuesta (qué, por qué, archivos) ni cuándo se aprobó. | La tarjeta violeta muestra qué cambia, por qué, pantalla, archivos y cómo se comprueba antes de «Aprobar», y «Aprobado el …» después. Sin la 0686 se lee como antes. |
| Baja | Fechas de nacimiento en claro ante Gemini; el servidor confiaba en el navegador. | Columnas de nacimiento o edad salen solo como rango («30 a 39», «menor de 18»). El servidor vuelve a tapar correos, teléfonos y documentos de todo texto adjunto. |
| Baja | En «Los cuatro», `consultar_cerebro` leía `conversaciones/` y `chats/`. | Esas carpetas no entran nunca. |
| Baja | La búsqueda en internet podía llevar un nombre de contacto. | Se bloquea si nombra a una persona que devolvieron las herramientas en el mismo turno. |
| Baja | «Aprobar» validaba con una constante (decorativo). | Lee el estado actual, valida y la actualización sigue condicional; si alguien lo aprobó recién, 409 claro. |
| Nit | Varios `role="status"` fijos por borrador. | Solo el aviso «Copiado» es región viva. |
| Nit | El alcance se guardaba global. | Se guarda por perfil (`jarvis:alcance:<perfil>`). |
| Nit | En «Los cuatro» el prompt ofrecía campañas desde planillas que esa vista no manda. | El prompt lo aclara y deriva a Bases del perfil. |
| Nit | «la responsable». | «el dueño». |
| Nit | Costo fijo de la búsqueda (USD 0,035) sin fuente. | **Valor a revisar**: comentario con la página oficial de precios de Gemini («Grounding with Google Search»); no se pudo confirmar sin red. |

Pruebas: `tests/unitarias/arreglos-jarvis-0612.test.ts` (8) y `jarvis-revision-0612.test.ts` actualizada.
