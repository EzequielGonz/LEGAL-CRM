# Chats y ficha · arreglos de la revisión de Ingeniería (06/12)

Rama `p5/chats-arreglos`, desde `de12918`. Corrige los 9 hallazgos de la revisión de Ingeniería sobre la entrega del 05/12 (`docs/plan-0512/chats.md`). Sin migraciones, sin envíos, sin tocar la base real ni producción.

| Estado | Qué |
|---|---|
| Especificado | Los 9 hallazgos de la revisión (1 importante, 2 medios, 5 bajos, 1 menor). |
| Implementado | Los 9, en 6 commits chicos en `p5/chats-arreglos`. |
| Probado | Tipos, lint y 1123 pruebas unitarias en verde. Franja del chat medida en un arnés local con el CSS real. |
| Publicado / habilitado | No. No se subió ni se desplegó: se integra y se corre `npm run build` al juntar las ramas. |

## Qué cambia, pantalla por pantalla

### 1. Chat de un prospecto (menú **Chats** → abrir una conversación de WhatsApp oficial con la ventana de 24 h cerrada)

| | Antes | Después |
|---|---|---|
| Franja en el celular | «Ventana de 24 horas cerrada: un texto libre puede no llegar» + botón, en dos renglones encima del campo. | Un renglón: «▸ Ventana de 24 h cerrada» + «Reabrir con plantilla» (sigue de 44 px de alto). El resto de la frase lo lee el lector de pantalla; al tocar el detalle se ve el aviso completo. En pantallas de 640 px o más, igual que antes. |
| Diálogo «Reabrir con plantilla»: aviso amarillo | Siempre decía «La ventana de 24 h está cerrada…», aunque el servidor contestara que estaba abierta. | Solo aparece cuando de verdad hace falta plantilla (o mientras carga). Si la ventana está abierta dice «no hace falta plantilla, escribile directo desde el chat»; si no hay canal, el motivo. |
| Diálogo: se corta la conexión | No avisaba nada: quedaba vacío o volvía a «Confirmar y enviar». | Al abrir: «No se pudieron traer las plantillas por un problema de conexión. Cerrá y probá de nuevo.» Al enviar: «No se pudo confirmar el envío por un problema de conexión. Antes de reintentar, mirá en el chat si la plantilla ya salió.» y el chat se actualiza solo para mostrar lo real. |
| Diálogo: vista previa | Se anunciaba al lector de pantalla en cada tecla. | Se lee al recorrer el diálogo, sin anuncios por tecla. |
| Variable {{1}} propuesta | Nombre completo de la base («Juan Carlos Pérez Gómez»). | Primer nombre, como el resto de los envíos («Juan»; «PÉREZ, JUAN» → «Juan»). Si no parece un nombre de persona (un negocio), va completo. Siempre editable. |
| Doble envío | Dos pedidos casi a la vez (dos pestañas, o el botón del chat y el de la ficha a 1280 px o más) podían mandar dos plantillas. | Sale una sola. Si se cruzan exacto no sale ninguna y aparece «Ya hay otro envío de plantilla en este chat (o salió uno hace menos de un minuto). Mirá el chat antes de volver a probar.» |
| Contacto detenido o plantilla dada de baja en Meta | No salía nada, pero el chat quedaba tomado por una persona y con el bot apagado. | No sale nada y el chat queda como estaba (el bot sigue). |

### 2. Ficha del prospecto (menú **Prospectos** → abrir un contacto, y la ficha dentro del chat con «Ver ficha»)

| | Antes | Después |
|---|---|---|
| «Datos del Excel» → «Otros datos» | Las columnas sin título del Excel (un segundo teléfono, una nota) no aparecían. | Aparecen como «Columna sin título 1», «Columna sin título 2»… con su valor. |
| Qué filas se leen | De la más vieja a la más nueva (hasta 10) y el rubro se filtraba después: con muchas filas o bases de otro rubro podía faltar lo más nuevo. | Igual que el bot: de la más nueva a la más vieja y solo bases del perfil del contacto, filtradas en la consulta (rubros separados). El barrio y el domicilio para compartir salen de la fila más vieja, como antes. |

### 3. Bot (respuestas automáticas, sin pantalla)

| | Antes | Después |
|---|---|---|
| Datos del Excel que recibe | Le llegaban «Fecha nac», «F. NAC.», «N° AFILIADO», «CREDENCIAL», «Titular», «Familiar a cargo» y teléfonos escritos dentro de «Observaciones». | No recibe fecha de nacimiento (en ninguna forma), afiliado, credencial, socio, legajo, expediente, titular, familiares ni referentes. En los textos libres se tapan los números de 7 dígitos o más (`[número]`) y los correos (`[correo]`). Las columnas sin título no le llegan. Lo de la zona, el caso, la obra social o el plan sigue llegando. |

## Hallazgo por hallazgo

| # | Gravedad | Archivo | Arreglo |
|---|---|---|---|
| 1 | Importante | `src/lib/bases/datos-excel.ts` | `esDatoIdentificatorio` suma `nac`, `fnac`, `afiliad…`, `credencial`, `nro`/`n`/`num`, `socio`, `carnet`, `legajo`, `expediente`, `titular`, `familiar`, `conyug…`, `hijo/a`, `madre`, `padre`, `responsable`, `referente`, `tutor`, `apoderad…`, `beneficiari…`. `taparDatosEnTexto` (pura) tapa en el valor números de 7+ dígitos (con espacios o guiones entre medio) y correos, antes de recortar. Pruebas con «Fecha nac», «F. NAC.», «N° AFILIADO», «CREDENCIAL», «Titular», «Familiar a cargo» y un teléfono dentro de «Observaciones». |
| 2 | Media | `src/lib/bases/datos-excel.ts` | `datosDelExcel` ya no saltea `__EMPTY…`: clave `columna_sin_titulo_N`, rótulo «Columna sin título N» (`__EMPTY` = 1, `__EMPTY_1` = 2) y grupo «Otros datos». El bot las excluye (`esClaveSinTitulo`). Se ajustó la prueba que daba por buena la exclusión. |
| 3 | Media | `src/components/chat/reabrir-con-plantilla.tsx` | `catch` en `abrir()` y `enviar()` con `setError`; al enviar se llama a `onEnviado("", { incierto: true })` (o `router.refresh()`) para traer el estado real. En el hilo, con `incierto` no se apaga el agente en pantalla. |
| 4 | Baja | `src/lib/chat/reapertura-servidor.ts` | Reserva antes de llamar a Meta, sin migración: se agrega una fila `reabrir_con_plantilla_reserva` en `ops_change_log` (solo id del chat, plantilla y línea) y se leen las del chat. `ganaLaReserva` (pura): si hay otra reserva del último minuto no liberada, no sale. Como cada pedido escribe antes de leer, dos pedidos a la vez nunca salen los dos (como mucho uno; si se cruzan exacto, ninguno). Se libera (fila `…_liberada`, nada se borra) solo cuando es seguro que no salió nada; si Meta aceptó y falló el guardado, la reserva sigue frenando el minuto. Se mantiene el control anterior por mensajes guardados. |
| 5 | Baja | `src/lib/chat/reapertura-servidor.ts` | `manualContactCheck` y `confirmTemplateLive` van antes de `claim_manual_send`; la detención se repite después de tomar el chat (carrera), como en `sendOutboundMessage`. |
| 6 | Baja | `src/components/ficha/ficha-section.tsx` | Nueva `filasDeBaseDelRubro` en `src/lib/bases/filas-del-contacto.ts`, usada por la ficha (cliente de la sesión) y por el bot (`leerFilasDeBase(contactId, área)`): `imported_bases!inner(name, area)` + `.in("imported_bases.area", areasDelPerfil(área))`, orden descendente, tope 10. Si esa consulta falla, lee sin el filtro y filtra en memoria. Barrio y domicilio con `filasExcel.at(-1)`. El contacto se lee una sola vez (`Promise.resolve`). |
| 7 | Baja | `src/components/chat/reabrir-con-plantilla.tsx` | Aviso amarillo solo con `cargando \|\| ctx?.modo === "plantilla"`; `aria-describedby` apunta al texto que corresponde a cada caso; sin `aria-live` en la burbuja. |
| 8 | Baja | `conversation-thread.tsx`, `reabrir.css` | Franja en una línea debajo de 640 px (`flex-nowrap`, texto corto, botón compacto de 44 px). Medición en arnés (ver abajo). |
| 9 | Menor | `src/lib/chat/reapertura.ts` | `nombrePropuesto` usa `primerNombre` de `src/lib/wasender/ritmo.ts` (el de los seguimientos y campañas); si devuelve vacío, el nombre completo con la capitalización de antes. |

## Qué se probó y qué no

**Probado (en la copia `p5/chats-arreglos`):**

- `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit`: sin errores.
- `npm run lint`: sin advertencias ni errores.
- Pruebas unitarias: **1123 de 1123 en verde** (la de A29/Search Console también pasó esta vez). Nuevas o ajustadas:
  - `tests/unitarias/datos-excel.test.ts`: columnas sin título a la vista; al bot no van nacimiento, afiliado, credencial, titular ni familiares; números y correos tapados en texto libre; los números cortos (año, km, edad) quedan.
  - `tests/unitarias/filas-del-contacto.test.ts` (nuevo): áreas del perfil; la consulta filtra el rubro, ordena de la más nueva a la más vieja y tiene tope 10; si el filtro falla, lee sin él y filtra igual; sin área no consulta.
  - `tests/unitarias/reapertura-plantilla.test.ts`: primer nombre; `ganaLaReserva` (sola, con otra antes o después, liberada, vencida, reloj adelantado, sin fecha); orden del servidor (detención, plantilla viva y reserva antes de tomar el chat; detención repetida después; liberación solo si es seguro que no salió); diálogo con `catch`, aviso condicionado y sin `aria-live`.
  - `tests/unitarias/ventana-24h.test.ts`: texto nuevo de la franja.
- **Franja del chat en pantalla (arnés local, no el panel):** página de prueba con el CSS real de `reabrir.css`, los tokens del modo oscuro y el armado del inbox (menú de 256 px, lista `lg:w-64`, compositor con agente, franja y campo), abierta en Chrome sin interfaz:
  - 1024×768: el hilo mide **512 px** de ancho (más de los 480 pedidos); la franja, 62 px.
  - 390×844: la franja queda en **un renglón de 54 px**; el texto corto no se recorta; el área de mensajes queda en unos 470 px de alto.
  - Capturas: `docs/plan-0512/capturas/chats-arreglos-franja-1024x768.png` y `…-390x844.png` (sin datos de nadie).

**No probado:**

- El panel real en Preview con sesión: no hay código de ingreso disponible para esta copia (no se guarda en archivos). Antes de publicar conviene mirar `/inbox/<chat con ventana cerrada>` a 1024×768 y 390×844 **sin enviar nada**. La fuente real del panel y la barra superior del celular pueden cambiar unos píxeles respecto del arnés.
- El envío real de una plantilla y la carrera de dos pedidos contra la base: no se mandó nada (regla). La lógica de la reserva está probada como función pura y el orden, sobre el código.
- La consulta con `imported_bases!inner` y `.in("imported_bases.area", …)` contra la base real: probada con un cliente falso. Si la base la rechazara, el código vuelve a la lectura anterior y filtra en memoria, así que la ficha y el bot no se quedan sin datos.
- `npm run build`: no se corrió (se corre al integrar).

## Migraciones

Ninguna. La reserva usa la tabla de registro que ya existe (`ops_change_log`, solo agregar filas, con RLS y sin permisos para la clave pública). No hay nada que aplicar ni revertir en la base. Para volver atrás el código: revertir los commits de la rama `p5/chats-arreglos` (o no integrarla).

## Riesgos y cosas a mirar

- **Reserva:** si dos pedidos se cruzan en el mismo instante, no sale ninguno y la persona ve el aviso; vuelve a tocar y sale. Si Meta falla con resultado incierto (tiempo agotado), la reserva frena un minuto: es a propósito, porque la plantilla pudo haber salido.
- **Registro:** cada reapertura agrega 1 o 2 filas más a `ops_change_log` (reserva y, si hace falta, liberación). La lectura busca por `target` y `action` de los últimos 2 minutos; si esa tabla crece mucho, conviene un índice por `(target, at)` en una migración futura (pendiente, sin número asignado).
- **Bot más callado con el Excel:** al sacar más columnas y tapar números largos, el bot recibe menos datos. Un número largo que no era personal (por ejemplo un monto sin puntos de 7 cifras) también queda como `[número]`. Los montos con puntos («1.500.000») no se tapan.
- **Primer nombre:** con nombres compuestos se propone solo el primero («María» de «María José»). Es editable en el diálogo.
- **Columnas sin título en la ficha:** se ven con su número de columna; si una base trae basura en esas columnas, también se ve (la orden es no esconder nada).

## Herramientas que se usaron

- Skills del repo como guía: `kocos-crm-reglas-de-captacion` (rubros separados, datos personales), `kocos-crm-diseno-y-accesibilidad` (44 px, lector de pantalla, sin anuncios por tecla), `kocos-crm-pruebas-de-aceptacion`, `vercel-react-best-practices` (una sola lectura del contacto, lecturas en paralelo) y `supabase-postgres-best-practices` (filtro en la consulta con `!inner`).
- Chrome sin interfaz para medir la franja en el arnés.
- Sin conectores ni servicios pagos.

## Arreglos de la integración (06/12)

| Gravedad | Qué estaba mal | Qué quedó |
|---|---|---|
| Importante | El bot recibía DNI y teléfonos con puntos, la columna «Doc» y nombres de terceros («Hermano», «Pareja»…). | Se tapan números con punto, barra, espacio o guion; «doc» y parentescos o vínculos (hermano, abuela, pareja, concubino, nieto, sobrino, tío, suegro, cuñado, empleado, empleador, vecino…) cuentan como identificatorios. Pruebas con datos inventados. |
| Media | Después de un envío dudoso de plantilla el chat mostraba el bot encendido aunque estuviera apagado. | Ante un 502 posterior a tomar el chat o un corte, el hilo vuelve a leer el estado real del bot del servidor (`?bot=1` devuelve `ai_enabled`). |
| Baja | Si después de tomar el chat no salía nada, el bot quedaba apagado. | Se guarda cómo estaba antes y se devuelve si la segunda comprobación de detención falla o Meta seguro no lo mandó (solo si nadie lo tocó desde la toma). |
| Baja | La lectura de reservas en `ops_change_log` no tenía índice. | Migración **0698** (`idx_ops_change_log_target_at`), sin aplicar. |
| Menor | «TALLER DEMO SRL» → «Taller Demo Srl». | «Taller Demo SRL», «Autos del Sur SA». |
| Baja | Sin build ni Preview. | **Pendiente**: build al integrar y mirar en Preview (sin enviar) una ficha con filas de Excel y un chat con la ventana cerrada a 1024×768 y 390×844. |
