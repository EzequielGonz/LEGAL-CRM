# Plano 05 · De captado a resultado y cobro

Etapa 4 del plan de Codex (páginas 16 y 26). Base revisada: rama `claude/epic-mendel-0i3lia`, commit `bd64c40`. Este plano **especifica**; no hay nada implementado. No se consultó la base ni producción. Sigue al plano 04.

Los números de línea son de ese commit y se van a correr cuando entren el taller y `claude/errores-confirmados-2512`: manda el nombre de la función o del bloque. Las migraciones van en `docs/ejecucion-plan-2512/migraciones/`, no en `supabase/`, hasta que el dueño dé el OK para aplicarlas (`LEEME.md` de esa carpeta). Las pruebas de integración ya las leen de ahí.

## 0. En una pantalla

| Tema | Decisión |
|---|---|
| Recorrido | Captado → elegís comprador (o «Atender personalmente») → se lo mandás vos → resultado → cobro |
| Toques para derivar | Cuatro: «Derivar», el comprador, «Abrir WhatsApp», «Ya se lo mandé» |
| Envío | Siempre a mano. El panel prepara el texto y abre el chat; nunca manda |
| Resultado | Cinco: sin actualización, recibido, en gestión, cerrado, perdido |
| Cobro | Nace solo con un cierre, una vez por cierre. Pactado, devengado y cobrado van separados |
| Una sola verdad | La derivación vigente. Fichas, Resultados, Oficina y Marketing leen lo mismo |
| Corregir | Siempre se puede; queda lo anterior, quién y cuándo |
| Base | Migraciones 0736 a 0739. Sin ellas, la ficha sigue derivando y anotando el resultado como hoy |
| Mensajes al cliente | Cerrar o perder un caso cancela la llamada y sus recordatorios |
| Plata | El panel anota. No mueve ni pide dinero |

## 1. Objetivo, en palabras del dueño

- Reenvía a mano el contacto, el interés y los datos necesarios a un comprador, y acuerda el importe con cada uno.
- Cobra solo cuando el comprador concreta: «si no avanza el cliente no cobro».
- «La captación, la venta y la derivación siempre son manuales» (`OBJETIVO.md`).
- Que sea ágil: hoy el panel tiene «demasiados pasos».

Esta decisión reemplaza «ventas cerradas… por ahora sin monto» del 21/11 (`cerebro/02-ordenes-vigentes.md:216`).

## 2. Qué existe hoy

| Pieza | Dónde | Qué se hace |
|---|---|---|
| Derivar y deshacer, con destinatario en texto libre | acciones `derivar` y `no_derivar`, `src/app/api/oportunidades/[id]/route.ts:49-83` | **Se conserva** la puerta; por dentro usa la función nueva |
| Siete resultados con fuente y motivo | `RESULTADOS_POSTERIORES`, `validarResultadoPosterior`, `src/lib/captacion/reglas.ts:105-190` | **Se conservan** en la base; en pantalla son cinco |
| La fecha del resultado se pisa en cada guardado | `registrarResultadoPosterior`, `src/lib/captacion/index.ts:285` | **Se corrige**, con o sin migraciones |
| Texto para compartir: nombre, barrio y teléfono; el resto, opcional y sin marcar | `buildShareText`, `optionalShareFields`, `src/lib/ficha.ts:80-145`, `src/components/ficha/ficha-actions.tsx:355-390` | **Se conserva** y pasa al panel de derivar. **Cambia una cosa:** se suma el tema en una etiqueta (3.3) |
| Historial que no se puede editar | `opportunity_events`, `supabase/migrations/0103…:196-216` | **Se conserva**: ahí queda cada paso |
| Compradores solo de Jurídico | `studios`, `supabase/migrations/0001_init.sql:57-68`; se eligen en `src/components/prospectos/contact-edit-form.tsx` | **Se unifica**: guarda a quién se derivó sin marcar la derivación |
| «Marcar derivado» desde el asistente | `ejecutarAccionChat`, `src/lib/asistente/chats.ts:182-197` | **Se conserva**, por la función nueva |
| Marketing deriva solo al mandar el presupuesto | `src/lib/marketing/derivar-presupuesto.ts:12-39` | **Se conserva**: queda como «Atender personalmente» |
| Resultados y embudo cuentan ventas por el resultado de la ficha | `supabase/migrations/0612_embudo_etapas.sql:53-58`, `src/lib/indicadores.ts:78` | **Se conserva** la cuenta |
| Llamada del captado y sus mensajes: pregunta del día, día antes y una hora antes | `crearLlamadaDeCaptado` y `ejecutarTareaLlamada`, `src/lib/citas/llamada.ts:68` y `:293` | **Se corrige**: hoy no miran la derivación ni su resultado y siguen saliendo con el caso cerrado (3.4) |
| Importe, cobrado, canal, evidencia | No existen (salvo `marketing_budgets.monto`) | **Se construye** |

**Tres cuentas de venta en Marketing**, que hoy dan distinto:

| Pantalla | Cuenta | Dónde |
|---|---|---|
| Circuitos | Presupuestos aprobados | `src/components/marketing/circuitos-marketing.tsx:67` |
| Estadísticas | Leads cerrados | `src/app/panel/marketing/estadisticas/page.tsx:40-60` |
| Resultados | Operación concretada | `src/lib/indicadores.ts:78` |

Queda una sola: la de Resultados (3.6).

## 3. La solución

### 3.1 Datos

Cuatro migraciones, repetibles, con RLS, sin permisos públicos y con `prevent_hard_delete()`.

**0736 · `compradores`**

| Campo | Para qué |
|---|---|
| `id`, `rubro_id` | Un comprador es de **un** negocio. Si compra en dos, son dos fichas |
| `nombre`, `contacto`, `telefono`, `email` | A quién se le manda |
| `zonas text[]`, `acepta text` | «AMBA», «accidentes con ART». Texto corto, sin catálogo |
| `disponible boolean`, `disponible_nota` | «De viaje hasta el 10» |
| `importe numeric(14,2)`, `moneda` (`ARS`, `USD`), `acuerdo_nota` | Lo acordado. Puede estar vacío |
| `estudio_origen_id` | Único; de qué `studios` vino |
| `archivado_at`, `archivado_motivo` | Nada se borra |

Clave única `(id, rubro_id)`, para que la base impida derivar a un comprador de otro negocio. Copia **todos** los `studios`, cada uno al negocio de su área (la misma tabla de `AREA_TO_RUBRO_ID`), con `on conflict (estudio_origen_id) do nothing`: correrla de nuevo suma los que falten. «Civil» o «Penal» pasa a `acepta`, porque los dos comparten negocio. **Los inactivos** (`active = false`) entran archivados, con el motivo «Estaba inactivo en Estudios»: no se ofrecen al derivar. `studios` queda como archivo.

**0737 · `derivaciones`**: una fila por cada vez que se le pasó alguien a alguien.

| Campo | Para qué |
|---|---|
| `rubro_id`, `opportunity_id`, `contact_id` | De quién |
| `destino` (`comprador`, `personal`), `comprador_id`, `destinatario` | A quién. `destinatario` guarda el nombre de ese momento y el texto libre de las viejas |
| `canal` (`whatsapp`, `telefono`, `email`, `en_persona`, `otro`), `enviado_at` | Por dónde y cuándo |
| `campos_compartidos text[]` | Qué datos viajaron: solo los nombres, **nunca** el texto ni el contenido |
| `importe_pactado`, `moneda` | Copia del acuerdo al derivar; cambiar el acuerdo después no toca lo ya derivado |
| `estado` (`sin_actualizacion`, `recibido`, `en_gestion`, `cerrado`, `perdido`), `estado_at` | Resultado |
| `ocurrido_el date` | Cuándo pasó de verdad. Se edita; no se pisa sola |
| `informado_por` (`comprador`, `vos`, `cliente`), `evidencia`, `motivo_perdida`, `nota` | Quién lo dijo y en qué se apoya |
| `estado_origen`, `motivo_origen` | El valor viejo exacto y su motivo, cuando la fila nace de lo que ya había |
| `espejo jsonb` | Lo último que se escribió o se leyó en `opportunities`, tal cual: derivado o no, destinatario, resultado, motivo, fuente, fecha y nota. Sirve para detectar cambios hechos por fuera |
| `vigente boolean`, `cierre_tipo` (`no_acepto`, `no_respondio`, `por_error`, `otro`), `cierre_nota` | Al reasignar o deshacer, la vieja deja de ser vigente y dice por qué |
| `clave`, `version` | Contra el doble clic y contra dos pestañas |

Índices únicos: `(opportunity_id) where vigente` y `(clave)`. Clave foránea compuesta `(comprador_id, rubro_id)`.

**0738 · `cargos` y `cobros`**

- `cargos`: `rubro_id`, `derivacion_id` **único**, `opportunity_id`, `comprador_id`, `importe` (puede faltar), `moneda`, `devengado_el`, `anulado_at`, `anulado_motivo`. Otro índice único, `(opportunity_id) where anulado_at is null`: un caso no puede deber dos veces aunque se haya reasignado.
- `cargo_presupuestos` (Marketing): `budget_id`, `cargo_id`, `rubro_id`, `importe > 0`, `moneda`, `anulado_at`. **Un presupuesto entra una sola vez:** índice único `(budget_id) where anulado_at is null`. La moneda es la del cargo. Al anular el cargo se anulan sus renglones.
- `cobros`: `cargo_id`, `importe > 0`, `pagado_el`, `medio`, `nota`, `clave` única, `anulado_at`, `anulado_motivo`.

**0739 · Funciones que hacen todo junto**

Cada una bloquea la oportunidad, cambia la derivación, refleja el resultado en `opportunities`, mueve el cargo y escribe el historial, en una sola transacción. Si algo falla, no queda nada a medias. Solo las ejecuta el servidor.

| Función | Hace |
|---|---|
| `derivacion_ponerse_al_dia` | Interna. Deja la fila vigente igual a lo que dice `opportunities` (abajo). **La llaman todas las demás, después de bloquear la oportunidad**, y también la carga inicial |
| `derivacion_registrar` | Crea la vigente y marca `derivado`. La misma `clave` devuelve la que ya está |
| `derivacion_reasignar` | Cierra la vigente con motivo y crea otra, sin resultado |
| `derivacion_deshacer` | Cierra la vigente; la oportunidad vuelve a «No derivado» y sin resultado. Si estaba cerrada, regla 8 de 3.4 |
| `derivacion_resultado` | Cambia el estado, con las reglas de 3.4 |
| `cargo_importe` | Carga o corrige el importe. Si el caso está cerrado y no tiene cargo, lo crea: es el camino de los cierres viejos |
| `cobro_registrar`, `cobro_anular` | Suman o anulan un cobro |
| `venta_por_presupuesto` | Marketing: cierra por un presupuesto o suma otro al cargo (3.6) |
| `llamada_suspender` | Interna. Cancela la llamada abierta y sus mensajes programados (3.4) |

**Ponerse al día.** Entre aplicar las migraciones y publicar el código, y también si se vuelve atrás, el código viejo escribe solo en `opportunities`. Las funciones nuevas escriben siempre las dos cosas juntas: por eso **toda diferencia es un cambio posterior hecho por fuera, y manda `opportunities`**.

| `opportunities` dice | La fila vigente | Qué hace |
|---|---|---|
| Derivado | No hay | La crea |
| No derivado | Hay | La cierra, `cierre_tipo = 'otro'` |
| Derivado, otro destinatario | Hay | Cierra esa y abre otra con el nuevo |
| Derivado, mismo destinatario, otro estado, motivo o fuente | Hay | La actualiza, con el valor viejo en `estado_origen` |
| Derivado, y cambió solo la fecha o la nota | Hay | Toma la nota; **no** mueve `ocurrido_el`, porque el código viejo pisa la fecha en cada guardado |

- **Se compara `opportunities` contra `espejo`, valor por valor, y no contra el estado traducido.** La traducción no es de ida y vuelta: «Recibido» escribe `contacto_previsto`, y ese mismo valor viejo se lee como «Sin actualización». Al terminar, `espejo` queda igual a `opportunities`.
- Cada caso queda en el historial como «Cambio hecho con la versión anterior del panel».
- **Nunca crea un cargo.** Un cierre hecho por fuera queda en «Falta el importe». Si el caso estaba cerrado y por fuera pasó a otro estado, anula el cargo; con cobros, no lo anula y sale en la conciliación como «Para revisar».
- La consulta de conciliación (3.5) busca estas mismas diferencias, para verlas sin esperar a que alguien toque el caso.

**Carga inicial.** Va **al final de la 0739**, cuando las funciones ya existen: recorre las oportunidades derivadas y llama a `derivacion_ponerse_al_dia`. Correrla otra vez no cambia nada.

- **No crea ningún cargo.** Una cerrada vieja queda «Cerrado · falta el importe».
- Guarda siempre el valor y el motivo de antes en `estado_origen` y `motivo_origen`.
- `contacto_previsto` viejo entra como «Sin actualización»: era el valor que venía puesto en el formulario y no prueba que lo hayan recibido.
- Derivada y además `capture_state = 'perdido'` sin resultado: entra como «Perdido», con su motivo.
- **Estudio elegido a mano** (`contacts.assigned_studio_id`): si el caso está derivado y no tiene destinatario escrito, se enlaza ese comprador. Si no está derivado, no se inventa una derivación: la ficha dice «Estudio anotado antes: X».

### 3.2 Compatibilidad con lo que ya lee

`opportunities.derivation_*` y `post_derivation_*` siguen existiendo como **espejo de la vigente**. Así Hoy, Resultados, embudo, Oficina y Jarvis no cambian.

| Estado nuevo | Se escribe en `post_derivation_state` | Los viejos se leen como |
|---|---|---|
| Sin actualización | vacío | vacío, `pendiente_actualizacion`, `contacto_previsto` |
| Recibido | `contacto_previsto` | (nada: el valor viejo no alcanza para afirmarlo) |
| En gestión | `contactado_por_profesional` | `contactado_por_profesional`, `avanzo`, `necesita_nueva_gestion` |
| Cerrado | `operacion_concretada` | `operacion_concretada` |
| Perdido | `no_avanzo` | `no_avanzo` |

- **«Necesita nueva gestión» no se pierde.** Significa que alguien tiene que volver a actuar, lo contrario de «Avanzó». Mientras `estado_origen` diga eso, el caso muestra «En gestión · Necesita que hagas algo» con su motivo, y Derivaciones lo filtra. Se va al cargar el próximo resultado; el valor viejo queda en el historial.
- **`opportunities` conserva el valor viejo** hasta ese próximo resultado: ponerse al día no lo reescribe.
- **Quién informó** también se traduce, porque la base solo admite los valores viejos (`0203…:77-79`): comprador es `profesional`, vos es `operador`, cliente es `prospecto`.
- **Fecha:** `post_derivation_at` es el mediodía de Argentina de `ocurrido_el` o, si todavía no llegó, este momento. Así un cierre cargado a las 9 cuenta hoy: los períodos cortan en la hora actual (`src/lib/hoy/periodos.ts:32-40`). No se aceptan fechas futuras. Corregir la nota o la evidencia **no** mueve la venta de semana.
- **`derived_at` conserva la primera vez.** Reasignar cambia solo el destinatario; la fecha nueva vive en `derivaciones.enviado_at`. Si no, reasignar en diciembre sacaría gente de «Derivados» de noviembre.
- **«Llamada hecha»** (`estadoLlamada`, `src/lib/captacion/lista-reglas.ts:52-70`): «En gestión» la da por hecha, como hoy; «Recibido», no.
- `post_derivation_contact_expected_at` queda en `opportunities` y no se pide más: para eso está el recordatorio. Si tiene una fecha futura, la ficha sigue diciendo «Contacto previsto: 12/12».
- **Historial:** cargos y cobros se anotan con la dimensión `resultado_posterior`, que ya existe, y el tipo en `detail`. No se toca la restricción de `opportunity_events`.

**Sin las migraciones aplicadas** (`esTablaFaltante`, `faltaFuncionRpc`): derivar guarda el destinatario en texto y el resultado va a `opportunities`, como hoy. La única diferencia es que la fecha ya no se pisa. Compradores y Cobros dicen «Falta activar esta parte» en vez de mostrar ceros.

### 3.3 Derivar

En la ficha, al lado del chat. En celular, encima. Se abre con «Derivar» o con `?panel=derivar` (plano 04).

```
Derivar a Ana P.
Captada hace 2 días por WhatsApp · Laboral · Lanús

¿A quién?
 ● Estudio Norte     AMBA · accidentes ART     $ 150.000
 ○ Dra. Prueba       AMBA                      a acordar
 ○ Atender personalmente
   No disponible: Estudio Sur (de viaje hasta el 10)

Qué se le manda                          [Cambiar datos]
┌──────────────────────────────────────────────┐
│ Nombre: Ana P.  Teléfono: …  Zona: Lanús     │  editable
│ Consulta: laboral                            │
└──────────────────────────────────────────────┘
[ Copiar ]  [ Abrir WhatsApp ]

Importe acordado  [ 150.000 ] ARS     ☐ Recordarme en 7 días
[ Ya se lo mandé ]
```

- **Compradores:** solo los del negocio, sin archivados, por nombre, con su zona, qué acepta y sus números: «12 entregados · 3 cerrados». Los no disponibles, al final y sin poder elegirlos. Ninguno viene elegido: elige él.
- **Ficha mínima**, siempre arriba: nombre o identificación, canal, qué busca, fecha y próxima acción.
- **Datos imprescindibles por negocio.** Lo que falta se dice («Falta: zona»), pero **no frena**. Lo que va siempre es una etiqueta corta de una lista cerrada; **todo texto escrito por la persona viene sin marcar**:

| Negocio | Se manda siempre, si está | Se ofrece sin marcar |
|---|---|---|
| Estudio Jurídico VITA | Nombre, teléfono, barrio y tema: «Laboral», «Tránsito», «Familia», «Consulta penal»… | El detalle del hecho, lesiones, fechas, ART u obra social, domicilio, DNI, etapa penal |
| Compara Tu Obra Social | Nombre, teléfono, barrio y «Para sí» o «Grupo familiar» | Edades, cobertura actual y todo lo de salud, con el rótulo «Dato de salud» |
| Automotores Kocos | Nombre, teléfono, barrio y tipo de auto | Modelo exacto, usado en parte de pago, forma de pago, domicilio |
| Kocos Marketing | Negocio, contacto y servicio | Detalle del pedido, presupuesto conversado, sitio y redes |

  Sin tema reconocido, no se inventa: va sin etiqueta y se avisa.
- **Nunca se ofrecen** la conversación, las notas internas ni el origen de los datos (regla actual de `src/lib/ficha.ts:80-84`).
- **«Abrir WhatsApp»** abre el chat del comprador con el texto escrito; mandar es de él. Sin teléfono cargado, queda «Copiar». El texto no se guarda ni se registra.
- **«Ya se lo mandé»** es lo que registra. Copiar o abrir WhatsApp no marca nada (regla vigente). Al volver a la pestaña después de abrir WhatsApp, el foco va a ese botón. Si el celular recargó la página, se recuperan comprador, canal y clave (`sessionStorage`); el texto no se guarda y se arma de nuevo.
- **Canal:** queda WhatsApp si lo abrió desde ahí; si no, un selector con los cinco.
- **«Atender personalmente»:** sin texto para mandar; queda a su nombre. En Kocos Marketing es la primera opción, porque el trabajo lo hacen ellos.
- **Sin compradores cargados:** «Cargá el primero» en el mismo lugar, con nombre y teléfono. El resto, después.
- **«Recordarme en 7 días»**, sin marcar de fábrica, crea un recordatorio común («Preguntarle a Estudio Norte por Ana P.»), que aparece en Seguimiento.
- **La llamada, al solo derivar.** El captado ya puede tener una llamada con sus mensajes. Derivar no la da por hecha ni perdida:

| Situación | Qué pasa |
|---|---|
| Día **confirmado** por la persona | Sigue, con sus dos recordatorios. El día y la hora se suman al texto que se manda, para que el comprador la haga, y el panel lo muestra: «Llamada confirmada: martes 10 h» |
| Día **a confirmar**, a un comprador | Se cancelan la llamada y sus mensajes: el día lo arregla el comprador. Si no, al cliente le llegaría «¿qué día te llamamos?» de alguien que ya no lo va a llamar |
| «Atender personalmente» | No cambia nada |
| Reasignar | Lo mismo, según el nuevo destino |
| Deshacer la derivación | Lo cancelado no se reactiva solo; la ficha ofrece «Agendar la llamada» |

- **Reasignar:** mismo panel, con un motivo: «No lo aceptó», «No respondió», «Lo cargué mal» u «Otro». El caso queda con el nuevo, sin resultado; el anterior se ve en el historial. No se puede si está cerrado: primero se corrige el resultado.
- **«Cerrar como perdido»** no se muestra en un caso derivado. Ahí se anota «No avanzó». Si llega por otra puerta (`perder`), el servidor lo guarda así, con motivo `otro` y el texto en la nota, y valen las reglas 3 y 4.

### 3.4 Resultado

Cinco botones y nada más hasta elegir uno.

| Elige | Se pide |
|---|---|
| Recibido, En gestión | Nada. Se guarda con un toque |
| Cerrado | Cuándo (hoy por defecto), importe (el pactado por defecto) y quién lo informó. «En qué se apoya» es opcional: «me mandó el convenio firmado» |
| Perdido | El motivo, de la lista que ya existe |
| Sin actualización | Nada. Vuelve atrás algo cargado de más |

**Reglas, en el servidor:**

1. **Cerrar** crea el cargo, o reactiva el que estaba anulado. Si no hay importe, se cierra igual y queda «Falta el importe»; no suma hasta cargarlo.
2. **Segundo aviso del mismo cierre:** no crea otro cargo. Se agrega al historial y la pantalla dice «Ya estaba cerrado el 12/12». Si el importe o la moneda son distintos, muestra los dos y pregunta cuál vale.
3. **Perdido** no crea cargo. Si estaba cerrado, anula el cargo con motivo.
4. **Corregir un cierre que ya tiene cobros** no se puede hasta anular esos cobros. Lo explica y lleva ahí. Así no queda plata cobrada sin cierre.
5. **El importe** no baja de lo ya cobrado, y la moneda no cambia si hay cobros.
6. **Dos pestañas:** si la versión cambió y se pide otro estado, no pisa: «Esto cambió recién. Así está ahora».
7. Cada cambio deja en el historial antes, después, quién informó, evidencia y fecha.
8. **Deshacer una derivación cerrada** anula el cargo con motivo en la misma operación. Con cobros, no deja: regla 4.
9. **Cerrar o perder corta los mensajes al cliente.** En la misma transacción, `llamada_suspender` cancela las `cita_tareas` programadas (`llamada_pregunta`, `recordatorio_dia_antes`, `recordatorio_1h`) y la cita de llamada abierta, con motivo «Caso cerrado» o «Caso perdido», como ya hace la 0670 al revisar un captado. Qué se canceló queda en el historial. Corregir después el resultado no las reactiva.

**Segundo control, antes de enviar.** `ejecutarTareaLlamada` vuelve a mirar el caso justo antes de mandar: si está derivado con `operacion_concretada` o `no_avanzo`, o la captación está perdida, cancela y no envía. Cubre la tarea que ya estaba tomada cuando se cerró el caso, y también el panel **sin las migraciones**, donde el resultado se guarda como hoy. Si no puede leer el caso, no envía y queda «a revisar».

La sesión de errores está haciendo lo mismo para «perdido», todavía sin entregar. 5A parte de su entrega, no la repite, y suma «cerrado» y el caso de solo derivar.

**En qué orden se miran,** con la fila ya bloqueada: primero la misma `clave` (devuelve lo hecho); después «piden cerrado y ya está cerrado» (segundo aviso, **sin mirar la versión**); recién ahí, versión vieja con otro estado (rechazo). Un pedido sin versión, como los del asistente, vale como la última, y queda en el historial.

### 3.5 Compradores y cobros

Dos pantallas dentro de **Resultados**, por negocio.

**Compradores** (`/resultados/compradores?perfil=`): lista con nombre, zonas, qué acepta, disponible o no, importe acordado, entregados, aceptados, rechazados, cerrados, perdidos y saldo. Alta con nombre y teléfono; lo demás se completa cuando haga falta. Archivar pide motivo y no se puede con saldo pendiente sin confirmarlo. Al entrar a uno: sus casos y sus cobros.

| Número | Qué cuenta |
|---|---|
| Entregados | Lo que se le pasó, menos lo cargado por error |
| Aceptados | Pasó por recibido, en gestión o cerrado |
| Rechazados | Reasignado con «No lo aceptó» |

**Derivaciones** (`/resultados/derivaciones?perfil=`): un caso por fila, con persona, a quién, hace cuánto, estado, pactado y cobrado. Filtros por estado, comprador y período. Arriba, una línea:

> Diciembre: Derivados 12 · Cerrados 3 · Perdidos 2 · Sin novedades 5 · Devengado $ 450.000 · Cobrado $ 300.000
>
> **Falta cobrar hoy: $ 220.000**

- Cada número **filtra la misma lista** y coincide con ella.
- **Pesos y dólares nunca se suman.** Si hay de los dos, van en dos renglones.
- El período usa la fecha del cierre para lo devengado y la del pago para lo cobrado, y lo dice. Por eso no se restan: un caso cerrado en noviembre y pagado en diciembre da en diciembre devengado 0 y cobrado $ 150.000.
- **«Falta cobrar» es el saldo de hoy:** cargos no anulados menos sus cobros no anulados, de toda la historia. No cambia con el período, va en su propio renglón y abre los casos con saldo. Sale de `saldoDeHoy`, nunca de restar otras dos cifras.
- **Registrar un cobro:** importe (lo que falta, por defecto), fecha y medio. Se acepta parcial; más de lo que falta, no. Anular pide motivo.
- **«Derivados»** cuenta las derivaciones vigentes; las que después se perdieron siguen, en «Perdidos». El indicador viejo exige además que siga captado (`src/lib/indicadores.ts:60`): por eso `perder` en un derivado ya no toca la captación.
- **Todo en «Falta cobrar»** sale de cargos con cierre. Un caso sin cierre no aparece con plata.

**Conciliación:** también busca las diferencias de «ponerse al día» (3.1). Una prueba de integración y una consulta de control comparan, por negocio, cerrados de `derivaciones`, espejo en `opportunities` y cargos no anulados. «Cerrado sin cargo» no es un descuadre: es «Falta el importe» y se completa desde el caso.

### 3.6 Marketing: una sola venta

**Venta es un caso cerrado por una persona.** Lo demás tiene otro nombre.

| Hoy | Queda |
|---|---|
| Mandar el presupuesto marca «derivado» a «Equipo de Marketing» | Igual, como «Atender personalmente» |
| Marcar aprobado a mano en Presupuestos | Pregunta «¿Lo cerramos por $ 300.000?». Con el sí: capta si faltaba (con esa evidencia, y lo avisa: «Pasa a contar como captado»), deriva como personal y cierra, con el monto y la moneda del presupuesto |
| El bot marca aprobado o cerrado | No cuenta como venta. Aparece «Dijo que sí: confirmá el cierre» en Derivaciones. **El bot no se toca** |
| Circuitos: «presupuestos aprobados» | «Presupuestos aprobados», con ese nombre, y al lado «Ventas confirmadas» de la cuenta única |
| Estadísticas: leads cerrados | «Ventas confirmadas», de la cuenta única |

**Confirmar un cierre no le manda nada al cliente.** Hoy captar crea la llamada y programa sus mensajes por WhatsApp (`registrarCaptacion` llama a `crearLlamadaDeCaptado`, `src/lib/captacion/index.ts:172-180`): a quien acaba de comprar le llegaría «¿qué día te llamamos?». Se suma la opción `sinLlamada: true` y este camino la usa siempre. Las demás captaciones quedan igual.

**Cuál presupuesto se cierra.** «Confirmá el cierre» usa el aprobado solo si es el único del contacto, se envió y tiene monto. Si no, muestra los que hay, con fecha, detalle y monto, y hace elegir. Uno sin monto pide el importe; ninguno viene elegido.

**Una segunda venta a la misma persona.** Cada caso admite un cargo, y `cargo_presupuestos` dice qué presupuestos lo componen. `venta_por_presupuesto`, en una sola transacción:

| Situación | Qué hace |
|---|---|
| El presupuesto ya está en el cargo | Devuelve lo hecho. Un doble clic o un reintento no suma de nuevo |
| El caso no está cerrado | Cierra y anota ese presupuesto |
| Está cerrado por otro presupuesto | No es un segundo aviso: «Esta persona ya tiene una venta cerrada por $ X». Ofrece «Sumar al importe» o «No registrar» |
| Suma en otra moneda | No deja: «Ese cierre está en dólares». Pesos y dólares no se juntan |
| Al cargo le falta el importe | Primero pide completarlo; si no, el segundo monto parecería el total |

El importe del cargo es la cifra que vale; los renglones dicen de dónde salió. Corregirlo a mano con `cargo_importe` no cambia los renglones. Un presupuesto sin oportunidad la crea antes con `ensureOpportunity`.

**Falla que se corrige de paso.** Al aprobar uno a mano, el código busca después el presupuesto abierto más nuevo de esa persona y también lo aprueba (`src/app/api/marketing/presupuestos/route.ts:71-81`, `aprobarPresupuesto` en `src/lib/marketing/presupuestos.ts:189`). Dos abiertos conviven: `pedirPresupuesto` solo frena si hay uno pedido o listo, no uno enviado. Se ve en el código; primero se escribe la prueba que lo demuestre.

- **A mano:** la ruta le pasa cuál se aprobó (`budgetId`) y no se busca otro.
- **Desde el bot,** que llama sin decir cuál: `aprobarPresupuesto` prefiere el **enviado** más nuevo y recién después uno listo o pedido. Es una función del servidor: `src/lib/ai-agent/agent.ts`, el entrenamiento y la configuración no cambian.

### 3.7 Otras puertas

Todas terminan en `src/lib/derivaciones/servidor.ts`:

- La ficha y la ruta `oportunidades/[id]` (acciones `derivar`, `no_derivar`, `resultado_posterior`), que conservan sus nombres.
- «Marcar derivado» del asistente: si el destinatario coincide con **un** comprador, lo enlaza; si no, queda el texto.
- El resultado desde el asistente: traduce los siete valores a los cinco.
- «Cargar un estudio» del asistente (`estudio_agregar` en `src/lib/asistente/catalogo.ts`) pasa a cargar un comprador. Si no, diría «queda disponible» y no aparecería nunca.
- «Derivar» en el Resumen (`src/components/resumen/lista-en-lugar.tsx`) y en Contactos (`src/components/contactos/tabla-contactos.tsx`) abre la ficha (`/ficha/ID?panel=derivar`) con el panel ya abierto, en vez de pedir un texto suelto. Hoy esa página no lee `panel`: la completa 5B con el contrato de 4-0. «Derivado» sale de las acciones en lote: cada caso tiene su comprador y su importe.
- «Derivar a estudio jurídico» en la edición del contacto se retira: era una segunda verdad. En su lugar, «Derivado a…» sale de la derivación vigente; sin ella, «Estudio anotado antes: X». La columna vieja queda.
- «Estudios jurídicos» en Ajustes pasa a ser un enlace a Compradores.

### 3.8 Lugar preparado para el comprador, sin construir

`derivacion_resultado` ya recibe quién informó (`comprador`), evidencia y versión, y resuelve el segundo aviso. Cuando existan los celulares y Evolution, el mensaje del comprador llegará a esa misma función como **propuesta para confirmar**. No se hace ahora ninguna pantalla, cola ni conexión.

### 3.9 Rutas

| Ruta | Métodos |
|---|---|
| `/api/compradores` | GET lista del negocio, POST alta |
| `/api/compradores/[id]` | PATCH editar, disponibilidad y archivar |
| `/api/derivaciones` | GET con filtros, POST derivar |
| `/api/derivaciones/[id]` | PATCH `{ accion: "reasignar" \| "deshacer" \| "resultado" \| "importe", version, clave, … }` |
| `/api/cobros` | POST registrar |
| `/api/cobros/[id]` | PATCH anular |

Todas con `requireSession`, negocio explícito en el pedido y comprobación de que caso, comprador y cargo sean de ese negocio. Las que cambian algo usan `conOlvido`.

### 3.10 Contratos

Van en `src/lib/derivaciones/tipos.ts`, en 5-0, para que 5B, 5C y 5D trabajen con lo mismo que 5A. Fechas en ISO; `null` es «no se pudo leer» en una cifra y «sin cargar» en un dato.

```ts
export type Moneda = "ARS" | "USD";
export type Estado = "sin_actualizacion" | "recibido" | "en_gestion" | "cerrado" | "perdido";
export type Canal = "whatsapp" | "telefono" | "email" | "en_persona" | "otro";
export type Informo = "comprador" | "vos" | "cliente";
export type MotivoReasignar = "no_acepto" | "no_respondio" | "por_error" | "otro";
export type PorMoneda = Record<Moneda, number>;          // en centavos

export interface Comprador {
  id: string; perfil: SlugPerfil; nombre: string; contacto: string | null; telefono: string | null; email: string | null;
  zonas: string[]; acepta: string | null; disponible: boolean; disponibleNota: string | null;
  importe: number | null; moneda: Moneda; acuerdoNota: string | null;
  archivado: { en: string; motivo: string | null } | null;
  numeros: { entregados: number; aceptados: number; rechazados: number; cerrados: number; perdidos: number; saldo: PorMoneda } | null;
}
export interface Cobro { id: string; importe: number; pagadoEl: string; medio: string | null; nota: string | null; anulado: { en: string; motivo: string } | null }
export interface Cargo { id: string; importe: number | null; moneda: Moneda; devengadoEl: string; anulado: { en: string; motivo: string } | null; cobros: Cobro[]; saldo: number | null }
export interface Derivacion {
  id: string; perfil: SlugPerfil; oportunidadId: string; contactId: string; persona: string; version: number; vigente: boolean;
  destino: "comprador" | "personal"; compradorId: string | null; destinatario: string; canal: Canal | null; enviadoAt: string;
  importePactado: number | null; moneda: Moneda;
  estado: Estado; ocurridoEl: string | null; informadoPor: Informo | null; evidencia: string | null; motivoPerdida: string | null; nota: string | null;
  pideAccion: { motivo: string | null } | null;           // «Necesita que hagas algo»
  cierre: { tipo: MotivoReasignar; nota: string | null } | null;
  cargo: Cargo | null;
}
export interface Totales {
  derivados: number; cerrados: number; perdidos: number; sinNovedades: number;
  devengado: PorMoneda; cobrado: PorMoneda;               // del período
  faltaCobrarHoy: PorMoneda;                              // sin período
}

/** Toda respuesta: 200 con su cuerpo, o un error de esta forma. */
export type CodigoError = "datos" | "otro_negocio" | "no_existe" | "cambio_recien" | "tiene_cobros" | "ya_cerrado" | "otra_moneda" | "falta_importe" | "falta_activar" | "error";
export interface Fallo { error: string; codigo: CodigoError; actual?: Derivacion }
```

| Ruta | Pedido | Respuesta |
|---|---|---|
| GET `/api/compradores` | `?perfil=&archivados=1` | `{ perfil, compradores: Comprador[] }` |
| POST `/api/compradores` | `{ perfil, clave, nombre, telefono, …opcionales }` | `{ comprador }` |
| PATCH `/api/compradores/[id]` | `{ perfil, …campos }` o `{ perfil, accion: "archivar" \| "recuperar", motivo, confirmarSaldo? }` | `{ comprador }` |
| GET `/api/derivaciones` | `?perfil=&estado=&comprador=&periodo=&conSaldo=1&pideAccion=1&pagina=&oportunidad=` | `{ perfil, filas: Derivacion[], total, pagina, paginas, totales: Totales \| null }`. Con `oportunidad`, la vigente y las anteriores |
| POST `/api/derivaciones` | `{ perfil, clave, oportunidadId, destino, compradorId?, canal, camposCompartidos, importe?, moneda?, recordar? }` | `{ derivacion, repetido: boolean, llamada: "sigue" \| "cancelada" \| "no_habia" }` |
| PATCH `/api/derivaciones/[id]` | `{ perfil, clave, version, accion, … }`. `resultado`: `{ estado, ocurridoEl?, informadoPor?, evidencia?, motivo?, nota?, importe?, moneda? }`. `reasignar`: lo de derivar más `{ motivo, nota? }`. `deshacer`: `{ motivo }`. `importe`: `{ importe, moneda }` | `{ derivacion, repetido, segundoAviso?: { cerradoEl, registrado, avisado } }` |
| POST `/api/cobros` | `{ perfil, clave, cargoId, importe, pagadoEl, medio?, nota? }` | `{ cargo, repetido }` |
| PATCH `/api/cobros/[id]` | `{ perfil, accion: "anular", motivo }` | `{ cargo }` |

**Importe y moneda van juntos,** como quedó en 5-0 (`src/lib/derivaciones/tipos.ts`):

- En `resultado`, si va `importe`, `moneda` es obligatoria. Sin mandarlo vale el último del cargo y, si no hay, el pactado; `null` es «todavía no se sabe». En `importe` van siempre los dos.
- `ocurridoEl` va solo si él eligió la fecha: al cerrar, sin ella vale hoy; en un caso ya cerrado, mandarla la corrige.
- `segundoAviso`: `cerradoEl` puede ser `null`; `registrado` y `avisado` son `{ importe, moneda }` o `null`. `registrado` es lo que ya estaba (`null` si falta el importe). `avisado` viene solo si es distinto, y ahí la pantalla pregunta cuál vale.
- Solo `PorMoneda` va en centavos. Los importes sueltos van en pesos o dólares, con dos decimales como máximo.

**Lecturas en el servidor,** con estas firmas fijadas en 5-0 y escritas en 5A:

```ts
export type Lectura<T> = { ok: true; datos: T } | { ok: false; motivo: "falta_activar" | "error" };
// compradores-servidor.ts
leerCompradores(perfil, { archivados? }): Promise<Lectura<Comprador[]>>
// lectura.ts
leerDerivaciones(perfil, filtros): Promise<Lectura<{ filas: Derivacion[]; total: number }>>
leerDeOportunidad(perfil, oportunidadId): Promise<Lectura<{ vigente: Derivacion | null; anteriores: Derivacion[]; estudioAnotado: string | null }>>
leerTotales(perfil, periodo): Promise<Lectura<Totales>>
saldoDeHoy(perfil, compradorId?): Promise<Lectura<PorMoneda>>
```

Sin las migraciones, las rutas y las lecturas contestan `falta_activar`. Así la pantalla distingue «falta activar esta parte» de una falla, y ninguna muestra un cero.

## 4. Lotes

Ningún archivo está en dos lotes de este plano. Las esperas al plano 04 y a la ola 1 están en la tabla.

| Lote | Objetivo | Depende de | Tamaño |
|---|---|---|---|
| 5-0 Reglas | Tipos y reglas puras | — | Chico |
| 5A Base | Migraciones, funciones y servidor | 5-0, Jarvis de la ola 1 y la entrega de la sesión de errores | Grande |
| 5B Ficha | Derivar, resultado e historial | 5A, 4C y 4D | Grande |
| 5C Compradores | Pantalla y retiro de «estudios» | 5A | Mediano |
| 5D Derivaciones | Vista, cobros, conciliación y conteos de Resultados | 5A | Mediano |
| 5E Marketing | Una sola venta | 5A y 4E | Mediano |
| 5F Otras puertas | Asistente, Resumen, Contactos y grupos de Chats | 5A y 4A | Mediano |
| 5G Recorridos | Navegador y documentos | Todos y 4G | Mediano |

### Orden de construcción

Es el mismo en los planos 03, 04 y 05.

| Paso | Qué | Espera |
|---|---|---|
| 0 | Ola 1 integrada: recepción, Jarvis, entorno, velocidad, ingreso, cerebro-memoria y laboratorio | — |
| 1 | 4-0 y 5-0, a la vez | — |
| 2 | 4A, 4B, 4C, 4D, 4E y 5A, a la vez | 4C y 4D, entorno; 4E, recepción; 5A, Jarvis y la entrega de la sesión de errores |
| 3 | 5B, 5C, 5D, 5E, 5F y 4F, a la vez | 5B: 4C, 4D y 5A · 5C y 5D: 5A · 5E: 5A y 4E · 5F: 5A y 4A · 4F: 4A y 4B |
| 4 | 4G y después 5G. En paralelo, 3-0 | 3-0: 4-0, 4B y 4F |
| 5 | 3A y 3E, a la vez | 3A: 4A y 5D |
| 6 | 3C y 3D, a la vez | 3C: 3A · 3D: 3E y 5F |
| 7 | 3B | 3A, 3C, 3D y 3E |
| 8 | 3F | 3B, 3E, 5C y 5D |
| 9 | 3G | Todos |

### 5-0 · Reglas

- **Archivos:** `src/lib/derivaciones/tipos.ts`, `reglas.ts` y `resumen.ts`, `tests/unitarias/etapa4-derivaciones-reglas.test.ts` (nuevos) y `tests/unitarias/resumen-lista-verdad-2512.test.ts`.
- **Parte esa prueba en tres,** sin cambiar qué comprueba, porque mira archivos de tres lotes: `etapa4-previas-derivar-{ruta,ficha,resumen}.test.ts`, para 5A, 5B y 5F.
- **Hace:** todos los tipos y firmas de 3.10; los cinco estados y su traducción ida y vuelta; qué transición se permite; saldo por moneda en centavos enteros; datos por negocio; orden de compradores; texto del resumen, apoyado en `src/lib/ficha.ts` sin cambiarlo.
- **Prueba:** la tabla 3.2 completa en los dos sentidos; las ocho reglas de 3.4 y su orden; pesos y dólares separados; ningún texto libre, dato de salud ni etapa penal viene marcado.

### 5A · Base y servidor

- **Archivos:** `docs/ejecucion-plan-2512/migraciones/{0736_compradores,0737_derivaciones,0738_cargos_y_cobros,0739_derivaciones_funciones}.sql`, `src/lib/citas/llamada.ts` (el segundo control antes de enviar), `src/lib/derivaciones/servidor.ts`, `compradores-servidor.ts` y `lectura.ts`, `src/app/api/{compradores,derivaciones,cobros}/**` (nuevos), `src/app/api/oportunidades/[id]/route.ts`, `src/lib/captacion/index.ts` (`registrarResultadoPosterior` y la opción `sinLlamada` de `registrarCaptacion`), `src/lib/captacion/lista.ts` (sumar a quién, estado e importe a `FilaCaptado`), `src/lib/asistente/catalogo.ts` (rutas nuevas, `estudio_agregar` y el texto de `persona_perder`), `tests/integracion/derivaciones.int.test.ts`, `tests/unitarias/etapa4-derivaciones-servidor.test.ts` (nuevos), `tests/integracion/captacion-y-atencion.int.test.ts`, `etapa4-previas-derivar-ruta`, `asistente-catalogo` y `captados-lista-llamadores` (`.test.ts` en `tests/unitarias/`).
- **Cuidado:** `asistente-catalogo` exige que toda ruta que escribe esté en el catálogo o en `FUERA_DEL_CATALOGO`. Por eso `catalogo.ts` va en este lote.
- **Prueba de mensajes:** captado con llamada programada que se cierra, y otro que se pierde: cero mensajes; lo mismo con la tarea ya tomada; al solo derivar, cada renglón de la tabla de 3.3.
- **Prueba de ponerse al día:** cada renglón de 3.1; **resultado con el código viejo sobre una fila ya migrada**; vuelta atrás, cierre con el código viejo y nueva publicación; otro destinatario con el código viejo; un «Recibido» nuevo no se toma como diferencia; ninguno crea un cargo y el estado viejo nunca pisa al nuevo.
- **Prueba de la carga inicial:** las cuatro migraciones en orden, desde cero y dos veces; un estudio inactivo no se ofrece; `assigned_studio_id` enlaza solo si está derivado sin destinatario; «Necesita nueva gestión» conserva su motivo.
- **Prueba:** derivar dos veces a la vez deja una; derivar a un comprador de otro negocio lo rechaza **la base**; dos avisos del mismo cierre, un cargo; reasignar y cerrar con el segundo, un cargo; cobro parcial y saldo; corregir la nota no mueve la fecha; una falla en el medio no deja nada escrito; borrar está prohibido; las cuatro migraciones corren dos veces en una base con derivados viejos y no crean cargos; sin migraciones, la ficha sigue derivando; **derivar con el código viejo sobre la base migrada** y cargar el resultado con el nuevo deja una sola derivación; un cierre viejo consigue su cargo al ponerle importe; deshacer un cierre anula el cargo, y con cobros no deja; un cierre cargado a las 9 cuenta en «Esta semana»; reasignar no cambia los derivados del mes pasado.

### 5B · Ficha

- **Archivos:** `src/components/ficha/ficha-section.tsx` (después de 4-0), `src/app/ficha/[id]/page.tsx`, `src/components/ficha/ficha-actions.tsx`, `src/components/ficha/resultado-posterior-form.tsx` (se archiva en `src/archivo/ficha/`), `src/components/derivaciones/panel-derivar.tsx`, `panel-resultado.tsx` e `historial-derivacion.tsx` (nuevos), `tests/unitarias/etapa4-ficha-derivar.test.ts` (nuevo), `etapa4-previas-ficha`, `etapa4-previas-derivar-ficha`, `ficha-barrio`, `marca-penal-vista` y `aceptacion-busqueda-guardado` (`.test.ts` en `tests/unitarias/`).
- **Hace:** 3.3 y 3.4, también en la ficha compacta del chat, que hoy no muestra el resultado. Implementa `panelInicial`, y `src/app/ficha/[id]/page.tsx` lee `panel` y lo pasa. Pasa `perfil` a `ReabrirConPlantilla` (lo admite desde 4C) y con eso el negocio queda obligatorio en las rutas del chat (plano 04, 3.8): ese último cambio de la ruta lo integra quien dirige.
- **Cuidado:** `reapertura-plantilla`, `chats-y-ficha-2412` y `cifras-revision-0612` miran estos archivos. Las parte el lote 4-0 y deja lo de la ficha en `etapa4-previas-ficha`.
- **Prueba:** `?panel=derivar` abre el panel desde el chat y desde `/ficha/ID`, y recién ahí sale de la dirección; recargar no lo reabre; el foco entra al panel y vuelve al botón; copiar no registra; cuatro toques en celular; motivo de cada botón apagado.

### 5C · Compradores

- **Archivos:** `src/app/resultados/compradores/**`, `src/components/compradores/**` (nuevos), `src/app/(dashboard)/configuracion/page.tsx`, `src/components/configuracion/studio-form.tsx` (se archiva), `src/components/prospectos/contact-edit-form.tsx`, `src/app/(dashboard)/prospectos/[id]/page.tsx`, `tests/unitarias/etapa4-compradores.test.ts` (nuevo).
- **No toca** `/api/studios` ni `assigned_studio_id`: siguen respondiendo para lo viejo.
- **Prueba:** un contacto con estudio anotado y sin derivar dice «Estudio anotado antes»; alta con dos datos; los de un negocio no se ven en otro; archivado no aparece al derivar y sí en sus casos.

### 5D · Derivaciones y cobros

- **Archivos:** `src/app/resultados/derivaciones/**`, `src/components/derivaciones/lista-derivaciones.tsx`, `resumen-derivaciones.tsx` y `registrar-cobro.tsx` (nuevos), `src/app/resultados/page.tsx` (accesos), `src/lib/resultados.ts` (quién y a quién, y los conteos de abajo), `src/app/contactos/captados/page.tsx` (estado y destinatario), `tests/unitarias/etapa4-derivaciones-vista.test.ts` (nuevo), `tests/unitarias/resultados.test.ts`.
- **Conteos para la portada (plano 03):** exporta `contarResultados({ perfil, periodo })`, con las **mismas condiciones** que `leerResultados`: `{ respondieron: { personas, conversaciones }, captados, derivados, cerrados }`, cada uno número o `null`. `cerrados` es la vista `ventas`, que sale de `opportunities`: anda con o sin migraciones.
- **«Respondieron»** cuenta personas y lista conversaciones: el encabezado de la lista dice «12 personas, 14 conversaciones».
- **Prueba:** cada conteo es igual al total de su lista; una persona con dos chats da 1 persona y 2 conversaciones; cierre en noviembre y pago en diciembre: «Falta cobrar hoy» no cambia con el período ni da negativo; cada cifra igual a su lista filtrada; `null` es «—»; «Falta el importe» lleva a completarlo.

### 5E · Marketing

- **Archivos:** `src/lib/marketing/derivar-presupuesto.ts`, `src/lib/marketing/presupuestos.ts` (después de 4E), `src/app/api/marketing/presupuestos/route.ts`, `src/app/panel/marketing/presupuestos/page.tsx`, `src/components/marketing/confirmar-cierre.tsx` (nuevo), `src/components/marketing/circuitos-marketing.tsx`, `src/app/panel/marketing/estadisticas/page.tsx`, `tests/unitarias/etapa4-venta-unica.test.ts` (nuevo), `tests/unitarias/ventas-marketing-falla-base.test.ts` (después de 4E).
- **Prueba:** doble clic en «Sumar al importe» suma una vez; reintentar el primer presupuesto devuelve lo hecho; sumar en otra moneda no deja; con A enviado por $ 300.000 y B recién pedido, el bot marca A y B sigue abierto; si el aprobado no tiene monto, hace elegir; las tres pantallas dan el mismo número; un aprobado del bot no suma; con dos presupuestos abiertos se aprueba uno; mandar el presupuesto dos veces deja una derivación; confirmar un cierre sin captación previa deja **cero** filas nuevas en `appointments` y `cita_tareas`; un segundo presupuesto no pisa la primera venta.

### 5F · Otras puertas

- **Archivos:** `src/lib/asistente/chats.ts`, `src/lib/chats/captados.ts` (después de 4A: «Derivado a Estudio Norte · En gestión»), `src/components/resumen/lista-en-lugar.tsx`, `src/lib/resumen/lista-reglas.ts`, `src/components/contactos/tabla-contactos.tsx`, `src/lib/contactos/consulta.ts`, `tests/unitarias/etapa4-otras-puertas.test.ts` (nuevo), `etapa4-previas-derivar-resumen` y `contactos-y-citas` (`.test.ts` en `tests/unitarias/`).
- **Prueba:** derivar y cerrar desde el asistente deja lo mismo que desde la ficha; en Contactos y Resumen «Derivar» lleva al panel y ya no hay derivación en lote.

### 5G · Recorridos

- **Archivos:** `tests/laboratorio/recorridos/derivacion.cjs`, `tests/laboratorio/sembrar-derivaciones.sql` (nuevos) y la sección de este plano en `docs/ejecucion-plan-2512/etapa4/` (después de 4G).
- **Pide a quien dirige** actualizar dos reglas escritas que este plano cambia: `cerebro/02-ordenes-vigentes.md` («por ahora sin monto») y `.claude/referencias/reglas-comunes.md` (los siete resultados).

## 5. Pruebas de aceptación

| # | Caso | Se acepta si |
|---|---|---|
| 1 | Un cliente de ensayo recorre captado, derivado, recibido, en gestión, cerrado y cobrado | Cada paso se ve en la ficha, en Derivaciones y en Captados, con el mismo dato |
| 2 | Derivar desde el celular, con la página recargada al volver de WhatsApp | Cuatro toques; sigue elegido el comprador; Meta y WhatsApp simulados no reciben ningún envío del panel |
| 3 | Reasignar | El nuevo queda sin resultado; el anterior sigue en el historial con su motivo |
| 4 | Dos avisos del mismo cierre, a la vez y separados | Un cargo; el segundo aviso figura en el historial |
| 5 | Caso perdido | No aparece ningún importe devengado |
| 6 | Cobro parcial de $ 50.000 sobre $ 150.000 | Falta cobrar $ 100.000 en la ficha, en el comprador y en la vista |
| 7 | Corregir cerrado a perdido, sin cobros | El cargo queda anulado con motivo; se ve quién y cuándo |
| 8 | Lo mismo, con un cobro | No deja; explica qué hacer primero |
| 9 | Corregir la nota de un cierre del mes pasado | La venta sigue en el mes pasado |
| 10 | Cierre sin importe | Se guarda; dice «Falta el importe» y no suma |
| 11 | Un caso en pesos y otro en dólares | Dos renglones; nunca un total mezclado |
| 12 | Marketing: aprobado a mano y aprobado por el bot | Suma solo el primero, igual en las tres pantallas |
| 13 | Los cuatro negocios | Compradores, casos y cobros de uno no aparecen en otro, ni pidiéndolos por su dirección |
| 14 | Resumen con datos de salud o penales | No van salvo que él los marque |
| 15 | Sin migraciones | Se deriva y se anota el resultado como hoy; Compradores y Cobros lo dicen |
| 16 | Corte de red al registrar y reintento | Una derivación y un cobro |
| 17 | Deshacer un caso cerrado, sin cobros y con uno | Sin cobros, el cargo queda anulado; con cobros, no deja y explica |
| 18 | Confirmar un cierre de Marketing sin captación previa | Al cliente no le sale ningún mensaje ni queda uno programado |
| 19 | Captado con llamada programada: se cierra, y otro se pierde | Cero mensajes al cliente, también si la tarea ya estaba tomada |
| 20 | Se deriva con el día confirmado, y otro con el día a confirmar | El primero conserva sus recordatorios y el comprador recibe el día; al segundo no le llega la pregunta |
| 21 | Cerrado en noviembre, pagado en diciembre | «Falta cobrar hoy» da 0 en los dos meses; nunca un negativo |
| 22 | Aprobar dos presupuestos de la misma persona, con doble clic en cada uno | Un cargo con los dos importes, una sola vez cada uno |
| 23 | Cierre con el código viejo sobre un caso ya migrado | Derivaciones y Resultados dicen lo mismo; sin cargo y con «Falta el importe» |
| 24 | «Derivar» desde Contactos y desde Resumen | La ficha abre con el panel abierto |
| 25 | Solo teclado, zoom 200 %, celular con teclado abierto | Todo alcanzable; importes sin cortar |

**Condición para avanzar:** «Un cliente de ensayo recorre cada estado. Si no cierra, no aparece un cobro»: casos 1 y 5.

## 6. Riesgos y vuelta atrás

| Riesgo | Qué lo cubre |
|---|---|
| Que cargar sea burocracia y vuelva a quedar afuera | Solo el comprador es obligatorio; todo lo demás tiene valor puesto o es opcional |
| Dos verdades entre la derivación y la oportunidad | Se escriben juntas en la base; cada función se pone al día antes de actuar; hay control de conciliación |
| Datos sensibles en el texto que se manda | Lista corta por defecto y vista previa editable; el texto no se guarda |
| Que registrar una venta le escriba al cliente | `sinLlamada` si se capta en ese momento; si ya estaba captado, se cancelan la llamada y sus mensajes, y se vuelve a mirar antes de enviar. Queda un margen de segundos si el mensaje ya estaba saliendo |
| Sumar dos veces la misma venta | Cada presupuesto entra una sola vez, y lo impide la base |
| Mover ventas viejas de período | La carga inicial conserva la fecha que ya tenían |
| Migración sobre datos reales | Se ensaya antes en la base del laboratorio con derivados viejos. Aplicarla en producción necesita el OK del dueño |

**Vuelta atrás:** revertir el código deja la ficha de hoy andando sobre `opportunities`, que siempre estuvo al día. Las tablas nuevas quedan guardadas.

## 7. Decisiones del dueño

Ninguna frena.

| # | Decisión | Recomendación y valor por defecto |
|---|---|---|
| 1 | Cerrar sin importe | Se permite y queda marcado, para no perder el dato |
| 2 | Prueba del cierre | Opcional. Obligarla suma un paso y haría que no se cargue |
| 3 | Los importes acordados con cada comprador | Los carga él; vacío dice «a acordar» |

**Ya decidido, no se pregunta:** derivación a mano con comprador elegido e importe acordado, se cobra solo por cierre, un perdido no se cobra, «Atender personalmente» existe y que el comprador informe desde su chat queda para después.

## 8. Qué no entra

Envío automático al comprador · reparto automático · Evolution y celulares · facturación, links de pago o movimientos de dinero · panel para compradores · cambios en los bots.
