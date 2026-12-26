# Revisión de los planos 03, 04 y 05 (25/12)

Tres revisores contrastaron los planos con el código. Cada punto se corrige en el plano que nombra, o se responde acá por qué no corresponde. Son planos: nada de esto está construido.

## derivacion

### derivacion 1 · bloquea

**Plano:** 05-derivacion-y-cierre.md · 3.4 Resultado, 3.6 Marketing y riesgo «Que registrar una venta le escriba al cliente»

**Problema:** Cerrar o perder un caso que YA estaba captado deja vivos los mensajes automáticos de su llamada. sinLlamada solo evita crear una llamada nueva cuando se capta en ese momento. En el recorrido normal la persona ya estaba captada y tiene programadas la pregunta del día y los recordatorios. Después de marcar Cerrado o Perdido, al cliente le puede llegar igual «¿qué día te llamamos?» o «mañana te llamamos». La afirmación «Confirmar un cierre no le manda nada al cliente» no se cumple en ese caso, y la prueba 18 solo cubre «sin captación previa».

**Prueba:** src/lib/captacion/index.ts:172-175 crea la llamada al captar. src/lib/citas/llamada.ts:293-330 (ejecutarTareaLlamada) solo mira si la cita sigue abierta, la hora, si el día está confirmado, si el contacto está detenido y el calendario: nunca lee derivation_state ni post_derivation_state. El plano no menciona cancelar cita_tareas ni appointments en ninguna función de 3.1 ni regla de 3.4.

**Arreglo propuesto:** En derivacion_resultado, al pasar a cerrado o perdido, cancelar en la misma transacción las cita_tareas programadas de tipo llamada_pregunta, recordatorio_dia_antes y recordatorio_1h, y cerrar la cita de llamada abierta con motivo, como ya hace captados_revisar en la 0670. Hacer que ejecutarTareaLlamada también lo compruebe antes de enviar. Sumar la prueba: captado con llamada programada, se cierra o se pierde, y salen cero mensajes. Definir además qué pasa con esos recordatorios al solo derivar.

### derivacion 2 · bloquea

**Plano:** 05-derivacion-y-cierre.md · 3.1 Datos · 0739, derivacion_ponerse_al_dia

**Problema:** La función que evita «dos verdades» solo compara si existe la fila vigente, no su contenido. Entre aplicar las migraciones y publicar el código, o después de volver atrás, el código viejo puede guardar «Operación concretada» en opportunities sobre un caso que ya tiene fila de la carga inicial. Esa fila queda en su estado viejo: la venta figura en Resultados pero no en Derivaciones, y la próxima acción pisa el espejo con el estado atrasado. Lo mismo pasa si el código viejo deshace y vuelve a derivar a otra persona: queda el destinatario anterior.

**Prueba:** Plano, 3.1: «Si la oportunidad figura derivada y no tiene fila vigente, la crea desde el espejo; si figura «no derivado» y la tiene, la cierra». No hay regla para «derivada y con fila vigente distinta». El código viejo escribe solo en opportunities: src/lib/captacion/index.ts:281-292 y src/app/api/oportunidades/[id]/route.ts:58-68. La prueba prevista en 5A deriva con el código viejo y carga el resultado con el nuevo, no al revés.

**Arreglo propuesto:** Agregar el tercer caso: si hay fila vigente y difiere del espejo en estado, fecha, motivo, fuente o destinatario, y el cambio del espejo es posterior, actualizar la fila (o cerrarla y abrir otra si cambió el destinatario) y dejarlo en el historial, sin crear cargos. Probar «resultado con código viejo sobre una fila ya migrada» y «vuelta atrás, cierre con el código viejo y nueva publicación». La consulta de conciliación tiene que detectar esa diferencia.

### derivacion 3 · bloquea

**Plano:** 05-derivacion-y-cierre.md · 3.6 Marketing · «Una segunda venta a la misma persona»

**Problema:** La regla exige saber si el caso se cerró por este presupuesto o por otro, pero ninguna tabla guarda qué presupuesto originó el cierre. Sin ese dato, la aprobación del segundo presupuesto cae en la regla 2 (segundo aviso del mismo cierre) y esa plata se pierde, o un reintento del primero ofrece «Sumar al importe» y se cuenta dos veces. Además, sumar pasa por cargo_importe, que «carga o corrige el importe»: no queda anotado que ese presupuesto ya se sumó, así que un doble clic o un reintento puede sumar de nuevo.

**Prueba:** Plano, 3.6: «Si ya estaba cerrado por **otro** presupuesto, no es un segundo aviso». Los campos de derivaciones, cargos y cobros listados en 3.1 no incluyen ningún identificador de marketing_budgets. La única clave de repetición de derivaciones es la de la fila creada; cargos no tiene ninguna.

**Arreglo propuesto:** Guardar cada presupuesto que compone el cargo con unicidad por presupuesto: por ejemplo una tabla cargo_presupuestos (budget_id único, cargo_id, importe, moneda), y sumar dentro de la misma transacción. Repetir el mismo presupuesto devuelve lo ya hecho. Impedir sumar si la moneda es distinta. Probar doble clic en «Sumar al importe» y reintento del primer presupuesto.

### derivacion 4 · ajuste

**Plano:** 05-derivacion-y-cierre.md · 3.6 Marketing · «El bot marca aprobado»

**Problema:** La doble aprobación es real y el plano la corrige en la vía manual, pero la del bot sigue eligiendo mal. El bot aprueba el presupuesto abierto más nuevo, aunque sea un pedido sin archivo ni monto, y no el que el cliente recibió. Con A enviado por $ 300.000 y B recién pedido, el bot marca B. La pantalla «Dijo que sí: confirmá el cierre» propondría entonces un importe vacío o el de otro presupuesto.

**Prueba:** src/lib/marketing/presupuestos.ts:189-207: filtra estado en (enviado, listo, pedido), ordena por pedido_at descendente y toma uno. Lo llama el bot en src/lib/ai-agent/agent.ts:1336 solo con contactId. pedirPresupuesto (mismo archivo) solo frena si hay uno en pedido o listo, así que A enviado y B pedido conviven. El plano dice «con el mismo botón» y «El bot no se toca».

**Arreglo propuesto:** Sin tocar el bot: en «confirmá el cierre», mostrar los presupuestos del contacto y hacer elegir cuál se cierra si hay más de uno o si el aprobado no tiene monto o no fue enviado. En aprobarPresupuesto, que es del servidor y no del entrenamiento, preferir el enviado antes que listo o pedido. Agregar la prueba con A enviado y B pedido.

### derivacion 5 · ajuste

**Plano:** 05-derivacion-y-cierre.md · 3.1 Datos · 0736 y 0737 (qué se copia de lo que existe)

**Problema:** La copia de studios no dice qué hacer con los inactivos. Se copian «todos» y el campo active no figura en el traspaso, así que un estudio dado de baja entraría como comprador ofrecible. Tampoco se traspasa contacts.assigned_studio_id: el plano retira ese campo de la edición y lo reemplaza por la derivación vigente, con lo que un contacto que hoy muestra «Derivado a: Estudio X» deja de mostrarlo si su oportunidad no está derivada o no tiene destinatario escrito.

**Prueba:** supabase/migrations/0001_init.sql:57-68: studios.active. src/app/(dashboard)/prospectos/[id]/page.tsx:38-43 hoy ofrece solo los de active = true, y :126-127 muestra «Derivado a: {contact.studios.name}». Plano, 3.1: «Copia **todos** los `studios`»; 3.7: «La columna vieja queda», sin traspaso.

**Arreglo propuesto:** Mapear active = false a archivado, con motivo «Estaba inactivo en Estudios», o a no disponible. En la carga de derivaciones, si la oportunidad está derivada sin destinatario y el contacto tiene assigned_studio_id, enlazar ese comprador. Si no está derivada, no inventar la derivación, pero mantener visible el dato viejo como «Estudio anotado antes».

### derivacion 6 · ajuste

**Plano:** 05-derivacion-y-cierre.md · 3.1 y 3.2 (paso de siete resultados a cinco)

**Problema:** Se pierde información de los estados viejos en el traspaso. «Necesita nueva gestión» hoy obliga a cargar un motivo y pasa a «En gestión» junto con «Avanzó», aunque significa lo contrario: que alguien tiene que volver a actuar. El plano conserva el valor original solo para contacto_previsto. Para «Avanzó» y «Necesita nueva gestión» no dice que se guarde el valor ni el motivo, y en cuanto se escriba el espejo quedará contactado_por_profesional.

**Prueba:** src/lib/captacion/reglas.ts:187-190: no_avanzo y necesita_nueva_gestion exigen motivo. Plano, 3.2: «En gestión | `contactado_por_profesional` | `contactado_por_profesional`, `avanzo`, `necesita_nueva_gestion`». Plano, 3.1: «`contacto_previsto` viejo entra como «Sin actualización»… El valor original queda en `nota`», solo para ese valor. La tabla derivaciones solo tiene motivo_perdida.

**Arreglo propuesto:** En la carga inicial y en ponerse al día, guardar siempre el valor original y su motivo en nota o en una columna estado_origen. Para «Necesita nueva gestión», mostrar una marca «Necesita que hagas algo» con su motivo en lugar de dejarlo igual que un caso que avanza. Si hay post_derivation_contact_expected_at a futuro, seguir mostrándola.

### derivacion 7 · ajuste

**Plano:** 05-derivacion-y-cierre.md · 3.1 Datos · orden de 0737 y 0739

**Problema:** La carga inicial se describe dentro de la 0737, pero según el plano la hace derivacion_ponerse_al_dia, que recién se crea en la 0739. Aplicadas en orden, la 0737 llamaría a una función que no existe y fallaría.

**Prueba:** Plano, 3.1: «**Carga inicial:** cada oportunidad hoy derivada recibe su fila» está bajo la 0737. En la tabla de la 0739, sobre derivacion_ponerse_al_dia: «La llaman todas las demás… y también la carga inicial».

**Arreglo propuesto:** Mover la carga inicial al final de la 0739, después de crear las funciones, o crear derivacion_ponerse_al_dia en la 0737. Escribirlo en el plano y ensayar las cuatro en orden desde cero y dos veces.

### derivacion 8 · ajuste

**Plano:** 05-derivacion-y-cierre.md · 3.5 Compradores y cobros · línea de totales con período

**Problema:** Con un período elegido, los tres importes no cierran entre sí y el plano no define «Falta cobrar». Devengado usa la fecha del cierre y Cobrado la del pago. Un caso de $ 150.000 cerrado en noviembre y pagado en diciembre da en diciembre Devengado $ 0 y Cobrado $ 150.000: restarlos daría una deuda de -$ 150.000. El ejemplo del plano muestra justamente la resta.

**Prueba:** Plano, 3.5: «Devengado $ 450.000 · Cobrado $ 300.000 · Falta cobrar $ 150.000» y «El período usa la fecha del cierre para lo devengado y la del pago para lo cobrado, y lo dice». No hay ninguna definición de «Falta cobrar» por período.

**Arreglo propuesto:** Definir «Falta cobrar» como el saldo de los cargos no anulados menos sus cobros no anulados. Mostrarlo como saldo de hoy, sin período, o como saldo de los cargos cerrados en ese período contando todos sus cobros. Nunca calcularlo restando las otras dos cifras. Agregar la prueba de cierre en un mes y pago en el siguiente.

**Lo que se revisó:** Plano 05 completo, contra el commit 825d900, solo por lectura de código. No ejecuté pruebas ni consulté la base.

DOBLE APROBACIÓN DE PRESUPUESTOS: ES REAL.
1. src/app/api/marketing/presupuestos/route.ts:76-81 aprueba el presupuesto elegido por id y después llama a aprobarPresupuesto({contactId}) sin pasarle cuál fue.
2. src/lib/marketing/presupuestos.ts:189-207 busca el más nuevo del contacto en enviado, listo o pedido. El elegido ya figura aprobado, así que encuentra otro y también lo aprueba.
3. Dos abiertos a la vez son posibles: pedirPresupuesto solo frena si hay uno en pedido o listo, no si hay uno enviado. Caso: A enviado, el cliente pide B, se aprueba A a mano y B queda aprobado sin archivo ni monto.
4. Efecto extra: B sale de «abiertos» y ya no se puede cargar, porque cargarYEnviarPresupuesto exige pedido o listo.
Con un solo presupuesto abierto no pasa. El arreglo del plano (pasar cuál se aprobó) sirve para la vía manual; falta la del bot (ver hallazgo).

Citas comprobadas y correctas: acciones derivar y no_derivar; validarResultadoPosterior; registrarResultadoPosterior pisa la fecha; registrarCaptacion crea la llamada y es el único lugar que llama a crearLlamadaDeCaptado, así que sinLlamada alcanza para una captación nueva; restricción de fuentes en 0203; dimensión resultado_posterior ya admitida; prevent_hard_delete existe; indicadores derivado y venta; embudo 0612; estadoLlamada; las tres cuentas de venta de Marketing; studios y AREA_TO_RUBRO_ID; derivarPorPresupuesto no envía nada.

Mensajes: ni derivar ni guardar el resultado envían algo por sí mismos en el código actual. El riesgo son las tareas ya programadas (primer hallazgo).
Rubros: la clave compuesta (comprador_id, rubro_id) más la comprobación de rutas cubre el cruce entre negocios; no encontré una fuga demostrable en el diseño.
Migraciones: el plano pide RLS, repetibles, sin permisos públicos y sin borrados. Los números 0736 a 0739 están libres y no chocan con la 0734 y 0735 del plano 04.

**Sin revisar:** No comprobé la base real: cuántos derivados, estudios inactivos, llamadas abiertas o contactos con dos presupuestos abiertos hay hoy. No corrí pruebas ni escribí la que demuestra la doble aprobación. No verifiqué las listas de archivos por lote ni que ningún archivo se repita entre lotes o con los planos 03 y 04. No revisé a fondo el lado visual de la ficha, Resumen y Contactos, el uso de conOlvido en las rutas nuevas, ni la función SQL del embudo más allá de las líneas citadas. No comparé con las ramas del taller ni con claude/errores-confirmados-2512.

## inicio

### inicio 1 · bloquea

**Plano:** 03 · 3.7 Lateral: familia Oficina y «Más»

**Problema:** Claude, Cerebro y Laboratorio pierden su acceso directo dentro de un negocio en computadora. Hoy Cerebro y Claude están al pie del lateral y Oficina, en «Más». El plano los pasa a pestañas de la familia Oficina, que abre /oficina. Pero las pestañas solo se dibujan dentro del marco del negocio, y el plano deja a /oficina con su encabezado actual, que solo enlaza a Cerebro y a la Bandeja. Al tocar «Oficina» no se ve ninguna pestaña. A Claude queda llegar por Ctrl+K o por el lateral de otra pantalla. Laboratorio ni siquiera figura en Ctrl+K. En el celular, dentro de un negocio, tampoco se dice dónde quedan Agenda, Resultados y Oficina: salen de la barra y «Más» solo enumera lo técnico, Contactos, Campañas y favoritos.

**Prueba:** Plano 03:275 (Oficina abre /oficina; pestañas Oficina, Centro de trabajo, Cerebro, Claude, Laboratorio) y 3.7: «Oficina, Cerebro, Claude, Laboratorio… siguen con su encabezado y su «Volver» de hoy». Código: src/components/menu-perfil.tsx:278 y 285 (Cerebro y Claude al pie); PestanasSeccion solo se monta en src/components/perfiles/marco-perfil.tsx; src/app/oficina/page.tsx:41 y 46 (únicos enlaces: /cerebro y /bandeja); src/lib/paleta-busqueda.ts, pantallasGenerales, sin /laboratorio.

**Arreglo propuesto:** Hasta que esas pantallas usen el marco general, mostrar las cinco entradas de Oficina como submenú en el lateral o como tarjeta con sus vistas en «Más», en computadora y en celular. Escribir que en el celular «Más» lista todas las familias que no entran en la barra (Contactos, Campañas, Agenda, Resultados, Oficina). Sumar Laboratorio a pantallasGenerales. Agregar una prueba: toda pestaña visible del menú se alcanza desde el lateral o «Más» sin depender de la pantalla de destino.

### inicio 2 · bloquea

**Plano:** 03 · 3.7 Barra del celular en «Todos los negocios» y caso 6

**Problema:** No se cumplen las dos acciones hasta un chat pendiente desde las pantallas generales. En Todo lo pendiente y Centro de trabajo, que usan el marco general, el camino por la barra es «Chats», elegir negocio y la persona: tres toques. Desde Oficina es peor: su «Volver» lleva a Cerebro, de ahí a Perfiles, después la cifra y la persona: cuatro. El caso 6 solo exige dos toques en «cualquier pantalla del negocio», así que la prueba pasaría igual.

**Prueba:** Plano 03:296 «Chats pregunta de cuál, con los cuatro y su cifra: nunca entra solo a uno»; 03:253 (quiénes usan el marco general); 03:464 (caso 6). Código: src/app/oficina/page.tsx:41 «Volver a Cerebro»; src/components/cerebro/cerebro-vista.tsx, nav «Volver y accesos», enlace a /perfiles.

**Arreglo propuesto:** Que el selector de «Chats» en el marco general muestre directamente, agrupadas por negocio, las personas prioritarias (con nombre recién al abrirlo), o que «Siguiente» esté en todas las pantallas del marco general y abra el chat y no la lista. Para Oficina, Cerebro, Claude y Laboratorio, sumar un acceso de un toque a los pendientes o dejar escrita la excepción para que la decida el dueño. Ampliar el caso 6 a las pantallas generales.

### inicio 3 · bloquea

**Plano:** 03 · 3.3 Última tarea, 3.7 dock «Retomar» y 3.8

**Problema:** «Retomar» puede mostrar y abrir la tarea de otro negocio. La última tarea se guarda una sola vez por navegador, con su negocio adentro. El dock, que se ve dentro de un negocio, muestra «Retomar» si hay una última tarea, sin filtrar. Lo mismo pasa con el nivel 7 en el Inicio de cada negocio. Después de atender un chat de VITA, el panel de Marketing ofrecería ese chat. El plano resuelve la mezcla para los favoritos, pero no para «Retomar».

**Prueba:** Plano 03:286 «Hasta cuatro favoritos y «Retomar», si hay una última tarea»; 03:289 «Un favorito guarda la pantalla… así no se mezclan»; 3.11: ultimaTarea: { href; seccion; slug } | null (una sola). CLAUDE.md: «Cada rubro separado: nada de un perfil se ve ni se abre desde otro».

**Arreglo propuesto:** Guardar una última tarea por negocio. Dentro de un negocio, el dock y «Lo que sigue» usan solo la de ese slug; en «Todos los negocios» se ofrece la más nueva con su negocio escrito. Sumar la prueba en 3-0 (validarUltimaTarea recibe el slug activo) y en 3E.

### inicio 4 · bloquea

**Plano:** 03 y 04 · 3.4 «Dos pedidos al plano 04», 3.7 «Siguiente» y lote 3A

**Problema:** El plano 03 se apoya en tres piezas que el plano 04 no especifica: resumenDeGrupos(slug) en 4A, la dirección grupo=captados&tramo=por-derivar en 4-0 y la marca data-atajo-nuevo en la primera fila de Prioritarios en 4B. Quien ejecute el 04 tal como está escrito no las va a hacer. Entonces 3A no tiene de dónde leer, el enlace «3 sin derivar» (caso 27) abre los captados completos y «Siguiente» no aparece en Chats.

**Prueba:** Buscar «resumenDeGrupos», «por-derivar» y «data-atajo» en planos/04-bandeja.md no da resultados. La tabla 3.2 del 04 solo admite grupo=, causa= y los filtros viejos. El plano 03 los pide en 03:180 y 03:260, y 3A dice «Usa resumenDeGrupos de 4A».

**Arreglo propuesto:** Antes de arrancar 4-0, pasar los tres pedidos al plano 04: el renglón en la tabla 3.2 (4-0), la función con su firma y su prueba (4A) y la marca con data-atajo-nombre="Siguiente" (4B).

### inicio 5 · bloquea

**Plano:** 03 · 3.11 Contratos contra 3.3 Niveles

**Problema:** Con las entradas del contrato no se puede armar lo que piden los niveles. Nivel 1: el botón es «Abrir el chat», pero crisis trae solo un número por negocio, sin chat ni dirección. Nivel 4: hay que decir cuántos captados llevan más de 24 horas sin derivar, pero solo vienen el total sin derivar y la fecha del más viejo; con 10 sin derivar y uno de ayer no se sabe si son 1 o 10. Desempate: «primero quien espera hace más de 24 horas» necesita una fecha que crisis, propuestas y decisiones no traen. Es el contrato de 3-0, del que dependen todos los demás lotes.

**Prueba:** Plano 03:143 (nivel 1, «Abrir el chat») y 03:146 (nivel 4, «Cuántos»), contra 3.11: crisis: Record<SlugPerfil, number | null>; sinDerivar: number | null; sinDerivarDesde: string | null; propuestas: Record<SlugPerfil, number | null>; decisiones: number | null. Hoy el cartel tampoco abre un chat: lleva a /incidencias?perfil=…&tipo=crisis (src/components/perfiles/cartel-crisis.tsx).

**Arreglo propuesto:** Cambiar crisis a { cantidad, desde, href } | null, con el chat si es una sola persona y la lista de incidencias de crisis si son varias, y el texto del botón según el caso. Sumar sinDerivarMas24h, pedido también en resumenDeGrupos. Dar desde a propuestas y decisiones, o limitar el desempate de 24 horas a los niveles que tienen fecha.

### inicio 6 · ajuste

**Plano:** 03 · 3.5 Trabajo de hoy y /resumen

**Problema:** «Captados sin derivar» queda calculado en dos lados y puede verse con dos números en la misma pantalla. La fila del negocio lo toma de resumenDeGrupos. «Trabajo de hoy» y /resumen lo toman de filasParaHoy, que usa getProfileMetrics dentro de una memoria de 30 s, y abren otra dirección. El plano unifica solo «Esperan respuesta».

**Prueba:** Plano 03:188 «Un solo número para la gente que espera» (nada sobre sin derivar). Código: src/lib/resumen/servidor.ts (sinDerivar: p.accion.sin_derivar), src/lib/perfiles-stats.ts:109 (metrics.derivacion.no_derivado) con memoriaPerfiles de 30_000 ms, y src/lib/resumen/filas.ts, hrefsDePerfil (sinDerivar abre /oportunidades?…indicador=captado_sin_derivar). El mismo servidor.ts cuenta que esa memoria ya hizo diferir «Esperan» de su lista.

**Arreglo propuesto:** En 3A, que resumen/servidor.ts tome sinDerivar de la misma función que la portada y que hrefsDePerfil abra grupo=captados&tramo=por-derivar. Agregar a la prueba de cifra igual a lista la comparación entre fila del negocio, Trabajo de hoy y /resumen.

### inicio 7 · ajuste

**Plano:** 03 · 3.4 y 3.11 Costo

**Problema:** El costo está mal calculado. Dice «por negocio, dos conteos que ya tienen memoria de 20 s», pero resumenDeGrupos devuelve los cuatro. Según el plano 04, Seguimiento e Incidencias no guardan nada en memoria. La portada, que se consulta cada 60 s para cuatro negocios, leería esas dos listas completas de cada uno sin usarlas.

**Prueba:** Plano 03:180 «resumenDeGrupos(slug), con los cuatro conteos» contra 03:371 «dos conteos que ya tienen memoria de 20 s». Plano 04, 3.3: «Seguimiento e Incidencias no guardan nada».

**Arreglo propuesto:** Que la función reciba qué grupos se piden, por ejemplo resumenDeGrupos(slug, ["captados", "prioritarios"]), y que la portada pida solo esos dos.

### inicio 8 · ajuste

**Plano:** 03 · 2 (qué existe hoy) contra 3.2 Los cuatro negocios

**Problema:** El lápiz (nombre, logo y color) y el menú de tres puntos (cargar, revisar, pausar y reanudar campaña; programar publicaciones) figuran como «Se conserva», pero no tienen lugar en la pantalla nueva. Hoy se abren solo desde las tarjetas que se archivan. Cada fila nueva tiene nombre, alerta, cifras y hora, nada más. Se perdería sin aviso pausar una campaña desde la portada.

**Prueba:** Plano 03:42 («Se conserva») contra 03:129 («dos renglones de 44 px con zonas separadas… Arriba, el nombre y la alerta. Abajo, cada cifra… y la hora») y el dibujo de 3.2. MenuAcciones y EditarPerfil solo se usan en selector-pc.tsx:141 y 265 y en perfil-selector.tsx:439 y 484.

**Arreglo propuesto:** Definir su lugar: un botón de tres puntos de 44 px en el primer renglón, con «Editar negocio» adentro, y rehacer la cuenta de anchos a 360 px. Si se decide sacarlos de la portada, escribir desde dónde se hace cada acción.

### inicio 9 · ajuste

**Plano:** 03 · 3.7 «Más» y lote 3D

**Problema:** La Bandeja para Claude y «Mis pendientes» no aparecen en el diseño nuevo. Hoy «Más» trae la Bandeja del negocio con el aviso de tareas que esperan permiso, y /resumen permite anotar un pedido y abrir la Bandeja de cada negocio. La lista de «Más» no la incluye, y 3D deja en /resumen solo filtros, filas y propuestas. Quedaría Ctrl+K o el enlace general de Oficina y Cerebro, sin negocio y sin el aviso.

**Prueba:** Plano 3.7: ««Más» lleva lo técnico: Bot IA, WhatsApp oficial, WhatsApp por QR, Redes, Ajustes, recorrido, modo de color y Salir»; lote 3D: «filtros por negocio y urgencia, filas y propuestas». Código: src/components/menu-mas.tsx:167 (EntradaBandeja); src/components/resumen/resumen-vivo.tsx, sección rs-anotar «Mis pendientes», y línea 193.

**Arreglo propuesto:** Agregar «Bandeja para Claude», con su contador, a la lista de «Más», y decir en 3D que «Mis pendientes» se conserva en /resumen o a qué pantalla se muda.

### inicio 10 · ajuste

**Plano:** 03 · 3.7 Marco general en computadora

**Problema:** No está definido qué hace el lateral cuando no hay negocio elegido. El dibujo de computadora de Inicio lo muestra y el marco general usa «las mismas barras, sin negocio», pero casi todas las familias (Conversaciones, Contactos, Campañas, Agenda, Resultados) y Salud abren direcciones de un negocio. La función del menú exige uno. El plano solo resuelve «Chats» en la barra del celular. Sin regla, lo probable es que se use el último negocio y se entre a uno sin avisar.

**Prueba:** Plano 03:253 y dibujo «Computadora 1440 × 900» (columna Lateral). Código: src/lib/menu.ts, seccionesDePerfil(slug: SlugPerfil, …) y comun(slug, …), que arman cada dirección con el negocio.

**Arreglo propuesto:** Escribir en 3-0 el menú sin negocio: Inicio, Todo lo pendiente y la familia Oficina abren directo; las demás preguntan de cuál, igual que «Chats» en el celular. Sumarlo a la prueba etapa3-menu.

### inicio 11 · ajuste

**Plano:** 03 · 3.7 Accesos rápidos: favoritos

**Problema:** Un favorito de una pantalla que solo existe en Marketing no tiene destino en los otros tres negocios. Los favoritos se guardan por dispositivo, no por negocio, y «siempre abre en el negocio activo». Piden presupuesto, Consultas directas, Extraer negocios y Negocios a contactar existen solo en Marketing. En los demás, el dock tendría un acceso roto o que salta de negocio. Afecta también los dos accesos de Inicio, que salen de los dos primeros favoritos.

**Prueba:** Plano 03:289 «siempre abre en el negocio activo» y «Se guarda por dispositivo, en la cookie accesos-rapidos». Código: src/lib/menu.ts, pestañas bajo la condición mk (consultas-directas, prospectos, presupuestos, extraer), con rutas solo en src/app/panel/marketing/.

**Arreglo propuesto:** Usar mismaPantallaEn: si la pantalla no existe en el negocio activo, el favorito no se muestra ahí y ocupa su lugar el siguiente de fábrica. Agregar el caso a la prueba de favoritos.

### inicio 12 · ajuste

**Plano:** 03 · 3.7 Barra superior: la estrella

**Problema:** La estrella para elegir favoritos se ubica en la barra superior, pero no está en la tabla de zonas de esa barra ni en la cuenta de ancho del celular. Dentro de un negocio el celular ya lleva búsqueda, Jarvis y Salud, que son los tres íconos que el plano dice que entran a 360 px. Con la estrella serían cuatro. Los favoritos también se usan en el celular (arriba en «Más»), y no se dice cómo se eligen ahí.

**Prueba:** Plano 03:288 «Se eligen con la estrella de cada pantalla en la barra superior»; tabla de zonas en 03:241-248, sin estrella; «A 360 px entran el negocio y tres íconos de 44»; «con los favoritos arriba» en «Más».

**Arreglo propuesto:** Sumar la estrella a la tabla, solo en computadora, con nombre accesible y aria-pressed. En el celular, elegir favoritos desde «Más» → «Editar accesos».

### inicio 13 · ajuste

**Plano:** 03 · 3.7 Acción de la pantalla y lote 3G, contra cerebro/diseno-panel.md

**Problema:** Ctrl+Mayús+O cambia de significado sin que se actualice la guía. La guía dice que es «nuevo» en todo el panel. El plano usa la misma marca data-atajo-nuevo para «Siguiente» en Chats, así que ese atajo abriría el próximo chat pendiente. La guía también fija «G y H» para ir a «Hoy», que pasa a llamarse Inicio. 3G solo pide corregir la línea 109, la de la barra del celular.

**Prueba:** cerebro/diseno-panel.md:107 «Ctrl+Mayús+O nuevo (data-atajo-nuevo…) · G y H, C, P, O para ir a Hoy…»; src/lib/atajos.ts:8 «Nuevo: lo que marca la pantalla con data-atajo-nuevo»; plano 03:260 y pedido de 3G sobre diseno-panel.md:109.

**Arreglo propuesto:** Usar otra marca para «Siguiente», por ejemplo data-accion-pantalla, y dejar data-atajo-nuevo para crear. Si se prefiere una sola, pedir en 3G el cambio de la línea 107 y en 3E el del texto de la ayuda de atajos.

### inicio 14 · ajuste

**Plano:** 03 · 3.2 Primera pantalla

**Problema:** El dibujo de Inicio no tiene título de pantalla, y la guía exige un <h1> por pantalla de 28/34. La portada actual lo tiene. El plano dice que cambia el título a «Inicio», pero no aparece en el dibujo ni en la suma de alturas, que ya llega a 782 de 844. Con un título visible y la banda de entorno de preview (28) no entran los cuatro negocios.

**Prueba:** Plano, dibujo de 3.2: de la barra (56) se pasa a «LO QUE SIGUE» (124), total 782; «En preview, la banda de entorno suma 28». cerebro/diseno-panel.md:50 y :126 («Un <h1>…»). Hoy: src/app/perfiles/page.tsx, h1 «¿Con qué perfil trabajás?».

**Arreglo propuesto:** Decidirlo en el plano: un <h1> «Inicio» visible solo para lector de pantalla en el celular y visible en computadora, o sumarlo a la cuenta de alturas. Agregar a la prueba de 3B que haya un solo <h1>.

### inicio 15 · ajuste

**Plano:** 03 · 3.5 Resultados

**Problema:** No se dice de qué función salen las cifras de la tabla Resultados ni quién hace esa lectura. La lista de destino usa leerResultados y las cifras de hoy salen de resumenCifras, que son consultas distintas. Para «Respondieron» eso ya da números distintos, y el plano solo pide aclararlo en la lista. 3B tiene el componente, pero ni 3A ni 3B nombran la función o la ruta. Es la única cifra de Inicio sin origen escrito, y la condición de la etapa es que toda cifra abra su selección exacta.

**Prueba:** Plano 3.5 (tabla con «Abre», sin origen) y 03:371 «Resultados se pide aparte y después»; no existe src/app/api/resultados. Código: src/lib/cartera-servidor.ts:185 (resumenCifras, con personasQueEscribieron) contra src/lib/resultados.ts:147 (leerResultados, con resultados_respondieron, una fila por conversación).

**Arreglo propuesto:** Asignar a 3A una función única de conteo por negocio y período que comparta las condiciones de leerResultados, y que devuelva personas y conversaciones en Respondieron. Agregar la prueba de cifra igual a total para las tres columnas.

**Lo que se revisó:** Leí entero docs/ejecucion-plan-2512/planos/03-inicio-y-navegacion.md y lo contrasté con el código actual: src/lib/menu.ts, src/lib/personalizacion/menu.ts, menu-perfil.tsx, menu-mas.tsx, encabezado-panel.tsx, marco-perfil.tsx, src/app/perfiles/page.tsx, selector-pc.tsx, accesos-centrales.tsx, cartel-crisis.tsx, perfil-accesos.ts, perfiles-stats.ts, api/perfiles/estado, resumen (página, vista, filas y servidor), src/lib/resultados.ts, cartera-servidor.ts, paleta-busqueda.ts, atajos.ts, ayuda-global.tsx, las redirecciones de next.config.mjs, y las páginas de oficina, laboratorio, telefono y derivar. También cerebro/diseno-panel.md y las secciones del plano 04 que el 03 usa (3.1, 3.2, 3.3 y lotes). Entre bd64c40 y HEAD, en src solo cambió src/lib/jarvis/pantallas.ts, así que las líneas citadas valen. Las citas que comprobé coinciden con el código: /derivar, registro de avisos en telefono/layout, orden por sort_order, cartel de crisis que calla si falla, menú y barra actuales, redirecciones del teléfono.

**Sin revisar:** No abrí por dentro: tablero-hoy.tsx y resumen-hoy.ts, lista-decisiones.tsx, tutorial/{pasos,reglas}.ts, las reglas de panel-base.css, el detalle de las pruebas que 3-0 quiere separar, las rutas de Marketing una por una, ni las funciones motivosDeParo e itemsDelPerfil. No comprobé si hay archivos repetidos entre los lotes de los planos 03, 04 y 05. No medí alturas ni tiempos y no corrí pruebas. No consulté la base ni producción.

## cruce

### cruce 1 · bloquea

**Plano:** 03 y 04 · 03 §3.4 y lote 3A · 04 §3.2, §3.3, lotes 4-0 y 4A

**Problema:** El plano 03 depende de dos contratos que el plano 04 no ofrece: la dirección `grupo=captados&tramo=por-derivar` y la función `resumenDeGrupos(slug)` (cuatro conteos, `sinDerivar` y desde cuándo espera el más viejo). El 04 no los pone en la tabla de direcciones, ni en los parámetros de `/api/chats/grupos`, ni en lo que hacen 4-0 y 4A. Si se construye como está, 3A no tiene de dónde leer y «3 sin derivar» no abre sus 3 filas (caso 27 del plano 03).

**Prueba:** 03-inicio-y-navegacion.md:180 «Dos pedidos al plano 04. A 4-0: que `leerDireccion` acepte `grupo=captados&tramo=por-derivar`. A 4A: que exporte `resumenDeGrupos(slug)`». En 04-bandeja.md, `resumenDeGrupos` y `sinDerivar` no aparecen, y `tramo` solo está en :67 y :180, como título y campo de la fila. El pedido de la API en 04:165 es `?perfil=&grupo=&pagina=&q=&penal=1&motivo=&causa=`, sin tramo.

**Arreglo propuesto:** En el plano 04: sumar a §3.2 el renglón `grupo=captados&tramo=por-derivar` (y `derivados`); sumar `tramo=` al pedido de §3.3; escribir en `tipos.ts` la forma de `ResumenDeGrupos`, y poner `resumenDeGrupos(slug)` en lo que hace 4A, usada también por `conteos=1`. Agregar los dos casos a las pruebas de 4-0 y 4A.

### cruce 2 · bloquea

**Plano:** 04 y 05 · 04 lote 4C · 05 lote 5B

**Problema:** 5B le pasa `perfil` a `ReabrirConPlantilla`, pero 4C, dueño del componente, dice que ese contrato no cambia y no incluye `perfil`. Hoy el componente no acepta esa propiedad, así que 5B no compila. Además, el paso que vuelve obligatorio el negocio en las rutas del chat depende de esto, y la tabla de 5B no espera a 4C.

**Prueba:** 04-bandeja.md:415 «`<ReabrirConPlantilla conversationId variante="ficha" />` no cambia». 05-derivacion-y-cierre.md:314 «Pasa `perfil` a `ReabrirConPlantilla`». src/components/chat/reabrir-con-plantilla.tsx:52-65: solo acepta conversationId, variante y onEnviado. Tabla de lotes del 05: 5B depende de «5-0 y 4-0; se prueba con 5A y 4D».

**Arreglo propuesto:** En 4C, cambiar el contrato a `<ReabrirConPlantilla conversationId perfil? variante="ficha" />` y mandar `perfil` en el GET y el POST de la plantilla. En la tabla del 05, sumar 4C a las dependencias de 5B.

### cruce 3 · bloquea

**Plano:** 04 y 05 · 04 §3.4 y lote 4D · 05 §3.3, §3.7 y lotes 5B y 5F

**Problema:** Nadie define cómo llega `?panel=derivar` hasta el panel de derivar. En el chat, 4D abre la ficha y `panel` se usa una vez y se quita, pero no dice qué le pasa a `FichaSection` (5B) para que abra el panel. En la ficha suelta es peor: Contactos y Resumen (5F) abren la ficha con `?panel=derivar`, pero esa página no lee `panel` y ningún lote la tiene asignada. El botón «Derivar» llevaría a la ficha sin abrir nada.

**Prueba:** 05-derivacion-y-cierre.md:262 «abre la ficha con `?panel=derivar`». src/components/contactos/tabla-contactos.tsx:112 enlaza a `/ficha/ID`. src/app/ficha/[id]/page.tsx: `searchParams` solo tiene `volver` y dibuja `<FichaSection contactId={contact.id} />`. Ese archivo no figura en ningún lote de los tres planos. 04-bandeja.md:421 solo dice «`?panel=ficha|derivar` abre la ficha». `FichaSection` (ficha-section.tsx:54-66) no tiene propiedad para esto.

**Arreglo propuesto:** Escribir el contrato en 4-0, por ejemplo `<FichaSection … panelInicial="derivar" | null />`: 4D se lo pasa desde el chat y 5B lo implementa. Sumar `src/app/ficha/[id]/page.tsx` a los archivos de 5B para que lea `panel`. Quien quita el parámetro lo hace después de que el panel se abrió. Sumar 4D a las dependencias de 5B.

### cruce 4 · bloquea

**Plano:** 03 · §3.8 y lotes 3A, 3B y 3C

**Problema:** 3C necesita piezas de lotes que no espera, y una arma un círculo. El Inicio del negocio muestra «Lo que sigue de ese negocio», que necesita los datos de `src/lib/portada/servidor.ts` (3A) y el componente `lo-que-sigue` (3B). Pero 3C depende solo de 3-0 y corre junto con 3A, y 3B espera a 3C.

**Prueba:** 03-inicio-y-navegacion.md §3.8: «Lo que sigue **de ese negocio**, con la misma función y sin los otros tres». Tabla de lotes: «3C … depende de 3-0» y «3B … depende de 3A, 3C, 3E». :415 pone `lo-que-sigue` en `src/components/portada/**` de 3B; :422 (archivos de 3C) no trae ningún componente nuevo.

**Arreglo propuesto:** Pasar `src/components/portada/lo-que-sigue.tsx` a 3C (o a 3-0) y sacarlo de 3B, que lo reutiliza. Sumar 3A a las dependencias de 3C. El orden queda 3A → 3C → 3B, sin círculo.

### cruce 5 · ajuste

**Plano:** 03 · §3.7 (marco general) y lotes 3D y 3E

**Problema:** «Todo lo pendiente» (`/resumen`, de 3D) tiene que usar el marco general, que crea 3E. La tabla los pone a correr a la vez y 3D no espera a 3E.

**Prueba:** 03-inicio-y-navegacion.md §3.7: «Marco general (`src/components/navegacion/marco-general.tsx`)… Lo usan Inicio, Todo lo pendiente y Centro de trabajo». Tabla: 3D depende de «3-0 y cerebro-memoria de la ola 1». :375 «3A, 3C, 3D y 3E corren juntos».

**Arreglo propuesto:** Sumar 3E a las dependencias de 3D, o dejar fijadas en 3-0 las propiedades de `MarcoGeneral` e integrar 3E antes que 3D.

### cruce 6 · ajuste

**Plano:** 03 · §3.5, §3.6 y lotes 3B y 3D

**Problema:** 3B permite elegir 3 o 6 filas en «Depende de vos», pero ese componente es de 3D, que solo ofrece tres y «Ver todas». Además, 3B no espera a 3D aunque dibuja su columna.

**Prueba:** 03 §3.6: «Depende de vos | Sí | Sí | 3 o 6 filas». Lote 3D: «Decisiones muestra tres y «Ver todas (N)»». 3B depende de «3A, 3C, 3E e ingreso de la ola 1». src/components/decisiones/columna-decisiones.tsx: `ColumnaDecisiones` solo recibe `slug`, y se usa en src/app/perfiles/page.tsx:77.

**Arreglo propuesto:** En 3D, sumar la propiedad `filas: 3 | 6` a `ColumnaDecisiones` y `ListaDecisiones`. En la tabla, sumar 3D a las dependencias de 3B.

### cruce 7 · ajuste

**Plano:** 03 y 04 · 03 §3.7 (acción de la pantalla) · 04 lote 4B

**Problema:** El plano 03 le pide a 4B que marque la primera fila de Prioritarios para que «Siguiente» funcione en la barra del celular. El plano 04 no lo recoge. Sin esa marca, en Chats la barra muestra «Buscar».

**Prueba:** 03-inicio-y-navegacion.md §3.7: «**Se le pide a 4B** que ponga la marca en su primera fila de Prioritarios». `data-atajo` no aparece en 04-bandeja.md.

**Arreglo propuesto:** Sumar a 4B: la primera fila de Prioritarios lleva `data-atajo-nuevo` y `data-atajo-nombre="Siguiente"`, con una prueba. Definir también de dónde sale el próximo prioritario cuando el grupo abierto es otro, porque ahí esa fila no está dibujada.

### cruce 8 · ajuste

**Plano:** 03 y 05 · 03 §3.5 · 05 lote 5D

**Problema:** El plano 03 le pide a 5D que la lista de Resultados aclare «12 personas, 14 conversaciones», porque la cifra cuenta personas y la lista conversaciones. 5D no lo toma, así que la cifra y su lista se verían distintas sin explicación.

**Prueba:** 03-inicio-y-navegacion.md:209 «`src/lib/resultados.ts` es del lote 5D: se le pide». En 05, el lote 5D toca ese archivo solo para «quién y a quién» y ninguna prueba habla de personas y conversaciones.

**Arreglo propuesto:** Sumar a 5D: el encabezado de `ver=respondieron` dice las dos cantidades, con su caso en `resultados.test.ts`.

### cruce 9 · ajuste

**Plano:** 03 y 05 · 03 §3.5 (Resultados) y lote 3F · 05 lote 5A

**Problema:** La columna «Cerrados» de la portada queda para «cuando esté el plano 05», pero ningún lote la agrega. 3B no espera al 05, y 3F, que es la segunda pasada, no tiene el componente entre sus archivos. El 05 tampoco nombra la función que sería esa «lectura única».

**Prueba:** 03-inicio-y-navegacion.md:206 «**Cerrados** se suma cuando esté el plano 05, desde su lectura única». Archivos de 3F: menu.ts, tutorial, panel-base.css, paleta-busqueda.ts y dos pruebas, sin `resultados-semana`. En 05, `lectura.ts` figura en 5A sin ninguna función con nombre.

**Arreglo propuesto:** Sumar `src/components/portada/resultados-semana.tsx` y su prueba a 3F, y que 5A declare la función exportada con los cerrados por negocio y período.

### cruce 10 · ajuste

**Plano:** 05 · Lotes 5-0, 5A, 5B, 5C y 5D

**Problema:** 5B, 5C y 5D corren a la vez que 5A, pero el plano no fija qué reciben ni qué devuelven sus rutas y lecturas. Hay tabla de rutas y métodos, sin tipos de respuesta ni nombres de funciones de `lectura.ts` y `compradores-servidor.ts`. Cada equipo inventaría el suyo.

**Prueba:** Tabla de lotes del 05: 5C y 5D dependen solo de «5-0; se prueba con 5A». §3.9 solo lista ruta y métodos. El plano 05 no tiene ningún bloque de tipos; el 03 y el 04 tienen uno cada uno (03 §3.11, 04 §3.3).

**Arreglo propuesto:** Agregar en 5-0, dentro de `src/lib/derivaciones/tipos.ts`, los tipos de pedido y respuesta de las seis rutas y las firmas de las lecturas. Si no, hacer que 5B, 5C y 5D esperen a 5A.

### cruce 11 · ajuste

**Plano:** 03 y 04 · 03 §3.4 y §3.11 (Costo) · 04 §3.3 (Memoria)

**Problema:** El costo que declara el plano 03 no coincide con lo que pide. Dice que por negocio son dos conteos con memoria de 20 segundos, pero pide `resumenDeGrupos` con los cuatro. Seguimiento e Incidencias no guardan nada, así que la portada los volvería a leer completos por cuatro negocios cada 60 segundos, y `NegocioInicio` ni siquiera los usa.

**Prueba:** 03:180 «con los cuatro conteos». 03 §3.11 «por negocio, dos conteos que ya tienen memoria de 20 s». 04 §3.3 «Seguimiento e Incidencias **no guardan nada**». `NegocioInicio` solo tiene captados, sinDerivar y prioritarios.

**Arreglo propuesto:** Que `resumenDeGrupos(slug, grupos)` reciba qué grupos leer: la portada pide solo Captados y Prioritarios, y `conteos=1` pide los cuatro.

### cruce 12 · ajuste

**Plano:** 04 y ola 1 · 04 lotes 4C y 4D · ola-1.js, lote entorno

**Problema:** El equipo `entorno` va a hacer que en la preview los envíos devuelvan una respuesta simulada desde `messaging.ts` y `src/lib/whatsapp`. 4C enciende el asistente «solo con el sí de Meta» y 4D clasifica cada resultado, pero ninguno contempla ese caso ni espera a `entorno`. Tomada como éxito, la respuesta simulada encendería el asistente o marcaría `enviado` algo que no salió, y la preview comparte base con producción.

**Prueba:** ola-1.js, lote entorno: «Cada bloqueo devuelve una respuesta simulada clara («No salió: estás en la preview»)… nunca se muestra como enviado». La tabla de resultados de 04 §3.7 no tiene ese renglón. En la tabla de lotes del 04, 4C y 4D dependen solo de 4-0. 04-bandeja.md:472 manda a mirar cosas en la preview «con envíos frenados».

**Arreglo propuesto:** Sumar `entorno` de la ola 1 como dependencia de 4C y 4D. En §3.7, agregar «Frenado por el entorno → `no_salio`»; en §3.6, que un envío frenado cuente como «seguro que no salió» y el chat vuelva a como estaba. Una prueba para cada uno.

### cruce 13 · ajuste

**Plano:** 03 · Lote 3D

**Problema:** 3D rehace `/resumen` y su hoja `resumen.css`, pero la prueba `resumen-en-lugar-2412`, que exige reglas exactas de esa hoja, no es de ningún lote. Si el marco general saca la escena oscura, como en la portada, la prueba falla y nadie tiene permiso para ajustarla. También mira `lista-en-lugar.tsx`, de 5F.

**Prueba:** tests/unitarias/resumen-en-lugar-2412.test.ts:46-49 exige `html[data-modo] .sala-perfil .rs .rs-btn--suave` en `src/app/resumen/resumen.css`; :12 lee `lista-en-lugar.tsx`. La prueba no figura en los lotes de ninguno de los tres planos.

**Arreglo propuesto:** Sumar `resumen-en-lugar-2412` a los archivos de 3D. Si 5F necesita tocarla, que lo haga antes: 5F ya va antes que 3D en el orden de construcción.

### cruce 14 · ajuste

**Plano:** ola 1 · flujos/ola-1.js, lote jarvis-nucleo

**Problema:** El pedido se contradice: en los archivos prohíbe tocar `pantallas.ts` y `alcance.ts`, y en los puntos ordena alinearlos. Ese arreglo, además, ya está integrado en la rama. El equipo puede pisar trabajo hecho o informar el punto como pendiente.

**Prueba:** ola-1.js, lote jarvis-nucleo, archivos: «menos pantallas.ts y alcance.ts, que los está arreglando Codex: el hallazgo 0C-01 es suyo, no lo toques». Puntos: «(Hallazgo de Codex 0C-01)… alineá src/lib/jarvis/pantallas.ts y alcance.ts». cerebro/ejecucion-plan-codex.md:25: «Hecho en la rama (25/12)». src/lib/jarvis/pantallas.ts:10 ya importa `perfilDeRuta` de `@/lib/perfil-ruta`.

**Arreglo propuesto:** Sacar el punto 0C-01 de los puntos del lote jarvis-nucleo y dejar solo la exclusión de los dos archivos.

**Lo que se revisó:** Crucé los lotes de los planos 03, 04 y 05 entre sí y con los 11 equipos de docs/ejecucion-plan-2512/flujos/ola-1.js. Comparé las listas de archivos con un script y cotejé las secciones de solución, lotes y riesgos. Los puntos dudosos los miré en el código.

ARCHIVOS COMPARTIDOS ENTRE LOTES
- Ningún archivo listado queda en dos lotes que corran a la vez. Los compartidos ya tienen orden:
  - 3-0 → 3F: menu.ts, tutorial/pasos.ts, tutorial/reglas.ts y etapa3-menu.
  - 3E → 3F: panel-base.css y paleta-busqueda.ts.
  - 4A → 5F: src/lib/chats/captados.ts.
  - 4E → 5E: marketing/presupuestos.ts y ventas-marketing-falla-base.
  - Pruebas: 4B y 4F → 3-0, que espera a los dos.
- Con la ola 1, todos los cruces de archivo tienen espera declarada o heredada:
  - velocidad → 3A, 3B y 3E.
  - cerebro-memoria → 3D (components/decisiones).
  - ingreso → 3E (logout-button) y 3B.
  - recepcion → 4E (inbound.ts).
  - jarvis-nucleo → 5A (catalogo.ts) y 5F (asistente/chats.ts, a través de 5A).
  - laboratorio-recorridos → 4G, 5G y 3G.
- Entre los 11 equipos de la ola 1 no vi dos con el mismo archivo.

ARCHIVOS POR LOTE (los principales)
- 4-0: chats/tipos, chats/direccion, chat/quien-sigue, chat/chat-del-perfil y 5 pruebas cruzadas.
- 4A: lib/chats/*, api/chats/grupos, hoy/colas, recordatorios/servidor, salud/fallas.
- 4B: conversation-list, components/chats, layout y page de las 4 listas, vista-inicial.
- 4C: reabrir-con-plantilla, saludo-en-el-chat, chat/reapertura*, ruta plantilla, propuestas.
- 4D: conversation-thread, hilo-chat, 4 páginas de chat abierto, ruta messages, envio-unico*, migración 0734.
- 4E: marketing/presupuestos, inbound, atencion/chat, toggle-ai.
- 4F: hoy/responder, conversaciones, archivo/chats.
- 5-0: derivaciones/tipos, reglas y resumen.
- 5A: migraciones 0736 a 0739, servidor y rutas de compradores, derivaciones y cobros, oportunidades/[id], captacion/index y lista, asistente/catalogo.
- 5B: components/ficha y paneles de derivar, resultado e historial.
- 5C: resultados/compradores, configuracion, contact-edit-form, prospectos/[id].
- 5D: resultados/derivaciones, resultados/page, lib/resultados, contactos/captados.
- 5E: presupuestos, circuitos y estadísticas de Marketing.
- 5F: asistente/chats, chats/captados, lista-en-lugar, lista-reglas, tabla-contactos, contactos/consulta.
- 3-0: lib/portada puro, menu, tutorial, menu-video y pruebas cruzadas.
- 3A: portada/servidor, perfiles-stats, api/perfiles/estado, resumen/filas y servidor, cartel-crisis.
- 3B: app/perfiles, centro-de-trabajo, components/portada, telefono/page.
- 3C: hoy/page, components/inicio, hoy/resumen-hoy.
- 3D: app/resumen, resumen-vivo, components/decisiones.
- 3E: components/navegacion, menús, marcos, ayuda, panel-base.css, derivar/page.
- 3F: segunda pasada de menú y estilos.
- 4G, 5G y 3G: recorridos y documentos.

MIGRACIONES
- Sin números repetidos. La última en el repo es la 0719.
- Ola 1: 0720 a 0724. Plano 04: 0734 (la 0735 queda en reserva). Plano 05: 0736 a 0739. Plano 03: ninguna (la 0740 queda libre).

DEPENDENCIAS CIRCULARES
- En las tablas de lotes no hay ninguna. Aparece una al mirar las piezas: 3C necesita el componente «lo que sigue», que es de 3B, y 3B espera a 3C.

ORDEN DE CONSTRUCCIÓN QUE RESULTA (con los arreglos de abajo)
0. Integrar la ola 1. Como mínimo: recepcion antes de 4E; jarvis-nucleo antes de 5A; entorno antes de 4C y 4D; velocidad, ingreso, entorno y cerebro-memoria antes de los lotes del plano 03 que los piden; laboratorio antes de 4G, 5G y 3G.
1. 4-0 (con tramo y el contrato de ?panel=) y 5-0, a la vez.
2. 4A, 4B, 4C, 4D, 4E y 5A, a la vez.
3. 5B (después de 4C y 4D), 5C y 5D; 5E (después de 5A y 4E); 5F (después de 5A y 4A); 4F (después de 4A y 4B). Todos a la vez.
4. 4G y después 5G. En paralelo, 3-0, que solo espera 4-0, 4B y 4F.
5. 3A y 3E, a la vez.
6. 3C (después de 3A) y 3D (después de 3E), a la vez.
7. 3B (después de 3A, 3C, 3D y 3E).
8. 3F (después de 3B, 3E, 5C y 5D).
9. 3G.

**Sin revisar:** - El contenido de los planos 01, 02, 06 y 07: no existen en la carpeta de planos. El cruce con Jarvis (burbuja), Oficina e identidad queda pendiente. De ellos solo miré los números de migración reservados en planos.js, que no se pisan.
- El trabajo en curso de los equipos de la ola 1: crucé lo que ola-1.js les asigna, no su código, que no está en este árbol.
- Las pruebas de tests/integracion que lean archivos de varios lotes: solo pasé el script por tests/unitarias. Ese script detecta rutas src/ escritas en la prueba, no importaciones con @/.
- La viabilidad técnica interna de cada lote (consultas, SQL, estilos) y los números de línea citados: eran de otra revisión.
- No corrí pruebas, tipos ni el panel.

## Respuesta (25/12)

Los puntos se comprobaron en el código o en los planos antes de corregir. Se tocaron solo documentos.

| Punto | Qué se hizo | Dónde quedó |
|---|---|---|
| derivacion 1 | Aplicado. Cerrar o perder cancela la llamada y sus mensajes; se vuelve a mirar antes de enviar; escrito qué pasa al solo derivar | 05: 3.3, 3.4 regla 9, 5A |
| derivacion 2 | Aplicado, con un cambio: se compara contra lo último que se escribió (`espejo`), no contra el estado traducido, porque la traducción no es de ida y vuelta. No hace falta comparar fechas | 05: 3.1 |
| derivacion 3 | Aplicado: `cargo_presupuestos` y `venta_por_presupuesto`. El índice único es sobre los no anulados, para poder corregir un cierre y volver a cargarlo | 05: 3.1, 3.6 |
| derivacion 4 | Aplicado en `aprobarPresupuesto`; `agent.ts` y el entrenamiento no cambian | 05: 3.6 |
| derivacion 5 y 6 | Aplicados: inactivos archivados, estudio anotado, valor viejo y «Necesita que hagas algo» | 05: 3.1, 3.2 |
| derivacion 7 | Aplicado: la carga inicial va al final de la 0739 | 05: 3.1 |
| derivacion 8 | Aplicado: «Falta cobrar hoy», en renglón propio | 05: 3.5 |
| inicio 1 y 10 | Aplicados: Oficina se despliega en el lateral, «Más» lista todas las familias y hay menú sin negocio | 03: 3.7 |
| inicio 2 | Aplicado: hoja de pendientes en el marco general y botón «Pendientes» en Oficina, Cerebro, Claude, Laboratorio y Jarvis. No queda excepción para el dueño | 03: 3.7, caso 6b |
| inicio 3 | Aplicado: una última tarea por negocio | 03: 3.3, 3.7, 3.11 |
| inicio 4, cruce 1 y 7 | Aplicados en el 04: tramo, `resumenDeGrupos` y la marca de «Siguiente», con `data-accion-pantalla` | 04: 3.2, 3.3, 3.4 |
| inicio 5 | Aplicado: crisis con fecha y dirección, `sinDerivarMas24h` y desempate de 24 horas solo donde hay fecha | 03: 3.3, 3.11 |
| inicio 6, 7 y cruce 11 | Aplicados: un solo «sin derivar» y se leen solo dos grupos | 03: 3.4, 3.5; 04: 3.3 |
| inicio 8 y 9 | Aplicados: tres puntos con «Editar negocio», Bandeja para Claude y «Mis pendientes» | 03: 3.2, 3.7, 3D |
| inicio 11, 12, 13 y 14 | Aplicados: favorito que no existe, estrella, marca propia y un solo `<h1>` | 03: 3.2, 3.7 |
| inicio 15 y cruce 8 | Aplicados: `contarResultados` en 5D, con las condiciones de la lista | 05: 5D; 03: 3.5 |
| cruce 2 y 3 | Aplicados: `perfil` en `ReabrirConPlantilla`, contrato de `?panel=` y `/ficha/[id]` en 5B. La propiedad `panelInicial` la agrega 4-0 sin efecto, para que 4D compile antes que 5B | 04: 3.2, 4-0, 4C; 05: 5B |
| cruce 4, 5 y 6 | Aplicados: `lo-que-sigue` en 3C y las esperas corregidas | 03: 4 |
| cruce 9 | **Aplicado de otra forma.** «Cerrados» no espera a 3F ni necesita otra función: es la vista `ventas` que ya existe, sale de `opportunities` y el 05 la mantiene al día. Con el orden de construcción, 3B ya la puede mostrar | 03: 3.5; 05: 5D |
| cruce 10 | Aplicado: tipos, rutas y firmas en 5-0 | 05: 3.10 |
| cruce 12 | Aplicado: lo frenado por el entorno es `no_salio` y no enciende el asistente | 04: 3.6, 3.7 |
| cruce 13 | Aplicado: la prueba es de 3D, después de 5F | 03: 3D |
| cruce 14 | No es de estos planos: lo ve la sesión que dirige | — |

**Orden de construcción:** el de «cruce», igual en los tres planos. Se escribieron dos esperas más, que ya se cumplen en ese orden: 3A espera a 5D (por `contarResultados`) y 3D espera a 5F.

**Sin comprobar:** no se corrieron pruebas ni navegador y no se consultó la base. Falta ver el código real de `entorno` y la entrega de la sesión de errores.
