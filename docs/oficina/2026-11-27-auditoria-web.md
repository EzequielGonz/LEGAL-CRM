# Auditoría completa del panel · informe final

Pedido de los dueños (27/11): usar el panel entero como si fuera propio, en los cuatro rubros, y encontrar todo lo que falla, confunde o está mal diseñado. Se hizo en producción, sin lanzar campañas ni escribirle a nadie. Este informe se cerró el 5/12.

## Avisos del 5/12

| Aviso | Estado |
| --- | --- |
| **Gemini sin crédito** | **Resuelto.** Se agotó el 4/12 a las 16:12 y volvió a responder el 4/12 a las 23:01. Quedó sin respuesta 1 sola charla (Coberturas), que era spam. |
| **Contacto de la marca** | **Resuelto.** La prueba de formularios lo había dejado solo con WhatsApp en Autos, Marketing y Coberturas. Se recargó desde las landings: las 4 marcas tienen correo, Facebook, horario, Instagram, teléfono y WhatsApp. El arreglo del guardado está publicado (`d732608`): ya se puede apretar Guardar en «Marca del perfil». |
| **Llave de solo mirar** | **Pendiente (dueños).** El panel rechaza la llave que manda el entorno de Claude: desde ahí no se puede mirar ninguna pantalla privada. Hay que igualar la del entorno con la variable `PANEL_LLAVE_CAPTURA` de Vercel. |

## En una página

- **298 hallazgos confirmados**: 217 mirando el panel en el navegador y 81 leyendo el código. Cada uno lo revisó un segundo agente de otro modelo, que intentó desmentirlo; los dudosos y los falsos quedaron afuera. Aparte están los hallazgos de las dos pruebas con clics del 4 y 5/12, que no entran en los 298: 18 de Jarvis y Cerebro (15 confirmados por el revisor) y 16 de formularios (todavía sin revisar).
- **1 crítico y 31 graves.** De esos 32, **27 ya están arreglados en la rama de trabajo** (con prueba automática; falta publicarlos). En total hay 35 hallazgos arreglados.
- **Publicado solo el arreglo del contacto de la marca** (5/12, versión `d732608`, probado con servidor simulado). El resto no está publicado. Los arreglos están en la rama `claude/great-meitner-w1idrk` (PR en borrador 86) y se pueden ver en la vista previa.
- **Lo más importante que encontramos:** (1) pantallas que dicen que algo anda cuando no anda (canal «Conectado» sin línea, «todo contestado» con gente esperando, Salud «en orden» con seguimientos trabados); (2) el mismo número con valores distintos según la pantalla; (3) fallas que el sistema se guardaba sin avisar; (4) el chat no se podía usar a 1024 px ni en el celular; (5) el rubro activo cambiaba solo.
- **Falta decidir (dueños):** 9 puntos, al final del informe.
- **Quedó sin hacer:** la prueba con clics de Chats y ficha (bloqueada el 5/12: la llave de solo mirar del entorno de Claude no coincide con la de producción) y la segunda opinión de diseño.

## Cifras

| Parte | Crítico | Grave | Medio | Menor | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Navegador (11 zonas) | 1 | 21 | 90 | 105 | 217 |
| Código (5 capas) | 0 | 10 | 33 | 38 | 81 |
| **Total** | **1** | **31** | **123** | **143** | **298** |

Además, en la revisión quedaron 35 dudosos (27 de navegador y 8 de código) y 4 falsos, que no se cuentan.

**Por zona**

| Zona | Crítico | Grave | Medio | Menor | Total | Arreglados |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Entrada, Perfiles, Resumen y Hoy |  | 3 | 6 | 9 | 18 | 4 |
| Jurídico |  |  | 9 | 12 | 21 | 1 |
| Coberturas y Autos |  | 3 | 15 | 12 | 30 | 4 |
| Marketing | 1 | 3 | 9 | 9 | 22 | 2 |
| Chats y ficha |  | 1 | 10 | 6 | 17 | 2 |
| Bases, campañas y líneas |  | 2 | 8 | 14 | 24 | 1 |
| Bots y Laboratorio |  | 2 | 13 | 11 | 26 | 2 |
| Cerebro, Oficina y Salud |  | 3 | 9 | 6 | 18 | 3 |
| Accesibilidad y modo claro |  | 2 | 4 | 13 | 19 | 2 |
| Celular |  | 1 | 5 | 9 | 15 | 2 |
| Velocidad (medida) |  | 1 | 2 | 4 | 7 | 2 |
| Código: WhatsApp y avisos de Meta |  | 2 | 4 | 8 | 14 | 2 |
| Código: fallas que no avisan |  | 6 | 12 | 8 | 26 | 6 |
| Código: base de datos |  |  | 5 | 5 | 10 |  |
| Código: velocidad |  | 1 | 3 | 7 | 11 | 1 |
| Código: bots e IA |  | 1 | 9 | 10 | 20 | 1 |

**Por rubro** (un hallazgo puede tocar a más de uno)

| Rubro | Crítico y graves | Medio | Menor | Total |
| --- | ---: | ---: | ---: | ---: |
| Jurídico | 5 | 22 | 26 | 53 |
| Marketing | 7 | 18 | 15 | 40 |
| Coberturas | 5 | 19 | 16 | 40 |
| Autos | 6 | 23 | 15 | 44 |
| Los cuatro o común | 19 | 75 | 88 | 182 |

## Lo urgente: el crítico y los graves

| N.º | Dónde | Qué pasa | Estado |
| --- | --- | --- | --- |
| W174 | Marketing | **CRÍTICO.** Marketing no tiene línea de WhatsApp que funcione, pero la interfaz dice que el bot atiende y el canal está conectado | Arreglado en la rama: «Conectado» solo con una línea activa y confirmada por Meta; Salud marca en rojo el perfil sin línea |
| W021 | Bases, campañas y líneas | «Agendados» (lista) y «Cierres» (detalle) cuentan cosas distintas y no son de la campaña | Pendiente |
| W070 | Cerebro, Oficina y Salud | El Cerebro es un cartel: pendientes, recomendaciones y alertas son texto fijo del 21-22/11 | Pendiente |
| K011 | Código: WhatsApp y avisos de Meta | Formularios de landing: la plantilla puede salir repetida cada minuto y fuera de horario | Arreglado en la rama: El primer mensaje al formulario de la web se reserva antes de salir: no se repite |
| K012 | Código: WhatsApp y avisos de Meta | Chats por Wasender: el bot se apaga solo después de un recontacto o de un «ahora no» | Arreglado en la rama: El recontacto por Wasender ya no apaga el bot del chat |
| K025 | Código: fallas que no avisan | El latido se anota «bien» aunque fallen sus etapas | Arreglado en la rama: El latido anota qué etapa falló y una fila rota no frena el seguimiento |
| K026 | Código: fallas que no avisan | Una sola candidata rota frena todo el seguimiento | Arreglado en la rama: El latido anota qué etapa falló y una fila rota no frena el seguimiento |
| K029 | Código: fallas que no avisan | El gasto del bot puede dejar de contarse sin ningún aviso | Arreglado en parte: Si el gasto de un turno no se pudo guardar, queda registrado (falta mostrarlo en Salud) |
| K032 | Código: fallas que no avisan | Formularios de la web: el primer mensaje puede repetirse | Arreglado en la rama: El primer mensaje al formulario de la web se reserva antes de salir: no se repite |
| K034 | Código: fallas que no avisan | Responder a mano en una conversación de formulario dice «enviado» y no manda nada | Arreglado en la rama: Responder a mano en un chat sin WhatsApp avisa que no se puede, en vez de decir «enviado» |
| K035 | Código: fallas que no avisan | Entrantes de Wasender que fallan quedan en una tabla que nadie lee | Arreglado en la rama: Los entrantes por QR que fallan se ven en Salud |
| K051 | Código: velocidad | Jarvis llama a Gemini al cargar cada pantalla de perfil y espera 9 s a que falle: causa principal de los 12 a 16 s | Arreglado en la rama: El parte de Jarvis sale al instante, sin esperar a Gemini en cada pantalla |
| K062 | Código: bots e IA | Respuesta vacía de Gemini: la persona queda sin respuesta y nadie se entera | Arreglado en la rama: Si el modelo devuelve vacío, reintenta y, si sigue, pide una persona |
| W004 | Accesibilidad y modo claro | Seguimiento en modo oscuro: cuadro claro con letra clara | Arreglado en la rama: Salud dice lo que falla arriba y la barra de todas las pantallas ve las líneas por QR |
| W006 | Accesibilidad y modo claro | Cajitas en colores pastel (lila, rosa, menta, arena, celeste) en todo el panel | Arreglado en parte: Cajas de cifras sin pastel en Hoy, Laboratorio, Resultados y Chats (faltan Jarvis, «Más», avatares y Cerebro) |
| W020 | Bases, campañas y líneas | El rubro activo se cambia solo a Jurídico y /wasender muestra las líneas de Jurídico desde otro rubro | Arreglado en la rama: El perfil activo ya no cambia solo por las precargas |
| W048 | Bots y Laboratorio | «Calidad del rol» marca como incompletos los roles que están en uso | Arreglado en la rama: «Calidad del rol» pasa a «Qué dice el texto del rol» y aclara que no lee la base ni la ficha |
| W049 | Bots y Laboratorio | «Pedir mejora» de un rol queda anotado donde nadie lo ve | Arreglado en la rama: Los pedidos de mejora se ven en el Laboratorio, por rubro, y se pueden cerrar |
| W071 | Cerebro, Oficina y Salud | La barra de salud y la tarjeta Salud del Cerebro no ven las líneas de Wasender caídas | Arreglado en la rama: Salud dice lo que falla arriba y la barra de todas las pantallas ve las líneas por QR |
| W074 | Cerebro, Oficina y Salud | Salud dice «Lo demás está en orden» con 16 seguimientos que no salieron | Arreglado en la rama: Salud dice lo que falla arriba y la barra de todas las pantallas ve las líneas por QR |
| W091 | Chats y ficha | No existe «reabrir con plantilla» ni aviso de ventana de 24 h cerrada | Arreglado en parte: Aviso de ventana de 24 horas cerrada (falta el botón «Reabrir con plantilla») |
| W105 | Coberturas y Autos | Autos: la plantilla aprobada de campaña promete «financiación y entrega rápida» | Decisión de los dueños |
| W106 | Coberturas y Autos | Autos: Activos dice «Nadie te está esperando. Todo contestado» con personas esperando | Arreglado en la rama: El anillo de Activos ya no dice «todo contestado» con gente esperando |
| W110 | Coberturas y Autos | El chat no se puede usar a 1024 de ancho | Arreglado en la rama: El chat se puede leer y contestar a 1024 px y en el celular; la ficha se abre con un botón |
| W135 | Entrada, Perfiles, Resumen y Hoy | «Esperan respuesta» da un número distinto según la pantalla | Arreglado en la rama: «Esperan respuesta» cuenta lo mismo en Resumen, Hoy y su lista; los frenos no se cuentan como líneas |
| W136 | Entrada, Perfiles, Resumen y Hoy | En Resumen, «Responder a N personas» abre una lista con menos personas | Arreglado en la rama: «Esperan respuesta» cuenta lo mismo en Resumen, Hoy y su lista; los frenos no se cuentan como líneas |
| W137 | Entrada, Perfiles, Resumen y Hoy | El estado de Marketing se contradice entre Resumen, Hoy y Salud | Arreglado en la rama: «Esperan respuesta» cuenta lo mismo en Resumen, Hoy y su lista; los frenos no se cuentan como líneas |
| W175 | Marketing | Hay personas esperando respuesta hace 21 a 31 días y cinco pantallas dan cinco números distintos | Arreglado en la rama: El anillo de Activos ya no dice «todo contestado» con gente esperando |
| W176 | Marketing | Regla del dueño sin aplicar: quien pide presupuesto sigue contando como captado, no como «Interesado» | Decisión de los dueños |
| W177 | Marketing | La interfaz no refleja que el bot deba intentar siempre la llamada | Decisión de los dueños |
| W198 | Velocidad (medida) | Pasar por la portada de Perfiles cambia solo el «último perfil usado» a Marketing | Arreglado en la rama: El perfil activo ya no cambia solo por las precargas |
| W203 | Celular | En el celular el chat se lee por una ventana de 173 px | Arreglado en la rama: El chat se puede leer y contestar a 1024 px y en el celular; la ficha se abre con un botón |

Quedan **2 graves sin arreglar**: W021 («Agendados» (lista) y «Cierres» (detalle) cuentan cosas distintas y no…); W070 (El Cerebro es un cartel: pendientes, recomendaciones y alertas son tex…).

## Por tema

| Tema | Crítico y graves | Medio | Menor | Total | Arreglados |
| --- | ---: | ---: | ---: | ---: | ---: |
| Datos de personas a la vista |  | 2 |  | 2 |  |
| Reglas de los dueños sin aplicar | 3 | 2 |  | 5 |  |
| El rubro se cambia solo o se mezclan rubros | 1 | 8 | 1 | 10 | 4 |
| Líneas y canales: la pantalla dice que anda y no anda | 4 | 10 | 6 | 20 | 6 |
| Números que no coinciden entre pantallas | 4 | 12 | 8 | 24 | 3 |
| Diseño: colores, contraste y modo claro | 2 | 9 | 13 | 24 | 2 |
| Celular | 1 | 3 | 12 | 16 | 1 |
| Velocidad | 2 | 7 | 13 | 22 | 5 |
| Chats y ficha | 6 | 13 | 15 | 34 | 6 |
| Bots, Laboratorio e IA | 3 | 17 | 10 | 30 | 3 |
| Cerebro, Oficina, Salud y Jarvis | 3 | 6 | 11 | 20 | 2 |
| Campañas, bases y seguimiento | 1 | 23 | 19 | 43 | 1 |
| Menús, nombres y enlaces |  | 4 | 9 | 13 |  |
| Textos: jerga, inglés y descuidos | 1 | 4 | 14 | 19 | 1 |
| Fallas que no avisan (código y base) | 1 | 3 | 12 | 16 | 1 |

**Datos de personas a la vista** (2)

- W082 · Medio · El Cerebro muestra el nombre y el mensaje de un prospecto de Jurídico desde cualquier rubro
- W160 · Medio · El aviso global muestra el nombre de un prospecto y una clave interna

**Reglas de los dueños sin aplicar** (5)

- W105 · Grave · Autos: la plantilla aprobada de campaña promete «financiación y entrega rápida» — *decisión de los dueños*
- W176 · Grave · Regla del dueño sin aplicar: quien pide presupuesto sigue contando como captado, no como «Interesado» — *decisión de los dueños*
- W177 · Grave · La interfaz no refleja que el bot deba intentar siempre la llamada — *decisión de los dueños*
- W143 · Medio · «Más» conserva lo que la orden del 27/11 mandó sacar o mover
- W154 · Medio · Penal sigue apareciendo como segunda línea a medio configurar

**El rubro se cambia solo o se mezclan rubros** (10)

- W020 · Grave · El rubro activo se cambia solo a Jurídico y /wasender muestra las líneas de Jurídico desde otro rubro — *arreglado en la rama*
- W033 · Medio · Botones que tocan los cuatro rubros desde un solo rubro
- W053 · Medio · El Laboratorio no sigue al perfil activo
- W054 · Medio · En «Probar conversación» de un rubro aparecen los casos de control de los otros tres
- W060 · Medio · La Biblioteca nombra una «pausa general» que ya no existe y mezcla el historial de los 4 rubros
- W088 · Medio · El rubro activo cambia solo por las precargas de enlaces — *arreglado en la rama*
- …y 4 más, en el anexo.

**Líneas y canales: la pantalla dice que anda y no anda** (20)

- W174 · Crítico · Marketing no tiene línea de WhatsApp que funcione, pero la interfaz dice que el bot atiende y el canal está conectado — *arreglado en la rama*
- K012 · Grave · Chats por Wasender: el bot se apaga solo después de un recontacto o de un «ahora no» — *arreglado en la rama*
- K035 · Grave · Entrantes de Wasender que fallan quedan en una tabla que nadie lee — *arreglado en la rama*
- W071 · Grave · La barra de salud y la tarjeta Salud del Cerebro no ven las líneas de Wasender caídas — *arreglado en la rama*
- K013 · Medio · Seguimiento por Wasender saltea límite diario, calentamiento, freno y ritmo de la línea
- K014 · Medio · Varias campañas en la misma línea de Wasender multiplican el ritmo
- …y 14 más, en el anexo.

**Números que no coinciden entre pantallas** (24)

- W021 · Grave · «Agendados» (lista) y «Cierres» (detalle) cuentan cosas distintas y no son de la campaña
- W135 · Grave · «Esperan respuesta» da un número distinto según la pantalla — *arreglado en la rama*
- W136 · Grave · En Resumen, «Responder a N personas» abre una lista con menos personas — *arreglado en la rama*
- W175 · Grave · Hay personas esperando respuesta hace 21 a 31 días y cinco pantallas dan cinco números distintos — *arreglado en la rama*
- K003 · Medio · Límites mayores a 1000 filas que la API corta en silencio: exportación, Resultados y cifras del asistente
- W051 · Medio · Las cifras del bot no coinciden entre Bot IA y Laboratorio
- …y 18 más, en el anexo.

**Celular** (16)

- W203 · Grave · En el celular el chat se lee por una ventana de 173 px — *arreglado en la rama*
- W204 · Medio · Una pantalla entera de avisos antes del chat o la ficha
- W207 · Medio · La flecha «‹» tapa el nombre de la pestaña activa
- W211 · Medio · Botones y enlaces de menos de 44 px
- K004 · Menor · Los avisos al teléfono quedan atados a un solo rubro
- K050 · Menor · El teléfono del destinatario va al registro del servidor
- …y 10 más, en el anexo.

**Velocidad** (22)

- K051 · Grave · Jarvis llama a Gemini al cargar cada pantalla de perfil y espera 9 s a que falle: causa principal de los 12 a 16 s — *arreglado en la rama*
- W198 · Grave · Pasar por la portada de Perfiles cambia solo el «último perfil usado» a Marketing — *arreglado en la rama*
- K052 · Medio · Los cortes por tiempo no cancelan la llamada a Gemini y ese gasto no se registra contra el tope de USD 30
- K053 · Medio · Hoy arma todo en cadena (9 a 11 esperas seguidas) detrás de un solo esqueleto, con una consulta a Meta de hasta 7 s en el medio
- K054 · Medio · Salud pregunta a Meta por las líneas de los cuatro rubros, en serie y sin memoria
- W121 · Medio · Lento: el parte de Jarvis tarda unos 9 segundos en Hoy
- …y 16 más, en el anexo.

**Chats y ficha** (34)

- K011 · Grave · Formularios de landing: la plantilla puede salir repetida cada minuto y fuera de horario — *arreglado en la rama*
- K025 · Grave · El latido se anota «bien» aunque fallen sus etapas — *arreglado en la rama*
- K034 · Grave · Responder a mano en una conversación de formulario dice «enviado» y no manda nada — *arreglado en la rama*
- W049 · Grave · «Pedir mejora» de un rol queda anotado donde nadie lo ve — *arreglado en la rama*
- W091 · Grave · No existe «reabrir con plantilla» ni aviso de ventana de 24 h cerrada — *arreglado en parte*
- W110 · Grave · El chat no se puede usar a 1024 de ancho — *arreglado en la rama*
- …y 28 más, en el anexo.

**Bots, Laboratorio e IA** (30)

- K029 · Grave · El gasto del bot puede dejar de contarse sin ningún aviso — *arreglado en parte*
- K062 · Grave · Respuesta vacía de Gemini: la persona queda sin respuesta y nadie se entera — *arreglado en la rama*
- W048 · Grave · «Calidad del rol» marca como incompletos los roles que están en uso — *arreglado en la rama*
- K001 · Medio · Cuatro usos automáticos de Gemini no chequean el tope ni registran el gasto
- K030 · Medio · Gemini en producción fuera del tope y fuera de la cuenta
- K041 · Medio · Otros controles que se abren al fallar la lectura
- …y 24 más, en el anexo.

**Cerebro, Oficina, Salud y Jarvis** (20)

- W070 · Grave · El Cerebro es un cartel: pendientes, recomendaciones y alertas son texto fijo del 21-22/11
- W074 · Grave · Salud dice «Lo demás está en orden» con 16 seguimientos que no salieron — *arreglado en la rama*
- W137 · Grave · El estado de Marketing se contradice entre Resumen, Hoy y Salud — *arreglado en la rama*
- K031 · Medio · Salud y los avisos de falla cuentan un error de lectura como cero
- W073 · Medio · Oficina: la única tarea abierta lleva 34 h trabada con la barra de avance llena
- W075 · Medio · Acciones sugeridas de Salud que no llevan al lugar donde se resuelve
- …y 14 más, en el anexo.

**Campañas, bases y seguimiento** (43)

- K026 · Grave · Una sola candidata rota frena todo el seguimiento — *arreglado en la rama*
- K007 · Medio · La base de pruebas de integración no se puede crear desde la migración 0500
- K015 · Medio · Segundo intento ignora que la campaña esté pausada o archivada
- K016 · Medio · Segundo intento: sale tarde o no sale cuando hay volumen
- K028 · Medio · Los topes de envío se abren cuando falla la cuenta
- K036 · Medio · «Campaña iniciada» aunque no arrancó
- …y 37 más, en el anexo.

**Menús, nombres y enlaces** (13)

- W047 · Medio · Dos selectores de rubro en la misma pantalla que no se siguen
- W090 · Medio · A 1440×900 el campo para escribir queda fuera de la pantalla
- W144 · Medio · Resultados: «0 de 1» cuando no hubo contactados
- W150 · Medio · Entrar directo a la lista de Hoy no baja hasta ella
- W068 · Menor · Direcciones que dan 404
- W097 · Menor · «Más opciones ▾» no es un menú
- …y 7 más, en el anexo.

**Textos: jerga, inglés y descuidos** (19)

- W106 · Grave · Autos: Activos dice «Nadie te está esperando. Todo contestado» con personas esperando — *arreglado en la rama*
- W023 · Medio · Motivo de pausa con jerga cuando viene de un error de Meta
- W096 · Medio · Jerga y claves internas a la vista
- W115 · Medio · Textos de Jurídico en Coberturas y Autos: «profesional» y «Fase 2»
- W188 · Medio · Jerga técnica e inglés a la vista en Marketing
- W014 · Menor · Textos grises chicos entre 3,4 y 4,4:1 en varias pantallas
- …y 13 más, en el anexo.

**Fallas que no avisan (código y base)** (16)

- K032 · Grave · Formularios de la web: el primer mensaje puede repetirse — *arreglado en la rama*
- K006 · Medio · Detalle reservado (queda en el informe privado)
- K033 · Medio · Formulario de la web que se pierde y responde «ok»
- K045 · Medio · Formularios que dicen «listo» sin mirar la respuesta
- K002 · Menor · Si faltan las migraciones 0638 o 0652, el tope queda apagado sin aviso
- K008 · Menor · Volver a correr la 0640 cambia datos y reactiva lo apagado
- …y 10 más, en el anexo.

## Pruebas con clics

Además de mirar, se probó haciendo clic de verdad, con cosas de prueba llamadas «PRUEBA AUDITORÍA 27/11» que al final quedaron descartadas o archivadas.

| Recorrido | Estado | Resultado |
| --- | --- | --- |
| Oficina (19 acciones) | Terminado | Valida bien vacíos, datos personales y dobles clics. Fallas: pedir cambios no le llega a Gemini (la versión nueva ignora el cambio); «Arrancar ahora» no muestra ningún mensaje si el formulario está plegado; la oficina no muestra a nadie trabajando cuando lo hace Gemini; el resultado sale con símbolos de formato sin interpretar. |
| Laboratorio y Bot IA (19 hallazgos) | Terminado | La evaluación y la prueba de «Bot IA» responden con un guion fijo y dicen «Simulación guardada»; el selector «Rol de cada base» cambia el bot en vivo sin confirmar; «Pedir mejora» no le llegaba a nadie (arreglado en la rama); dos clics lanzan dos simulaciones; «Probar el bot real» no mira el tope de gasto. |
| Jarvis y Cerebro (18 hallazgos) | Terminado y revisado por otro agente | Ver abajo. Lo más grave: **Gemini sin crédito prepago** desde el 4/12. |
| Formularios, filtros y controles (16 hallazgos, 20 partes) | Terminado y **revisado por otro agente el 5/12**: 15 confirmados, 2 falsos, 3 dudosos | Ver abajo. Lo más grave: guardar la marca pisaba datos de contacto (arreglado y publicado el 5/12). |
| Chats y ficha (acciones internas) | **Bloqueada el 5/12** | El panel rechaza la llave de solo mirar que manda el entorno de Claude («Llave de captura inválida», 401 en todas las pantallas privadas). Ver abajo. |

El detalle de Oficina y Laboratorio está en `docs/oficina/auditoria-web/datos/informe-acc-oficina.md` e `informe-acc-laboratorio.md`.

### Jarvis y Cerebro (probado con clics en producción el 4/12; revisado por otro agente contra el código)

Se probó todo por la pantalla, con 17 guiones y un tope de 15 preguntas con IA. 18 hallazgos: el revisor confirmó 15, descartó 2 y dejó 1 en duda.

| Qué | Resultado | Gravedad |
| --- | --- | --- |
| **La IA se quedó sin crédito y el panel no avisa** | 8 de 15 preguntas a Jarvis fallaron en 1 segundo con «Probá de nuevo». Causa en el registro de Vercel: Gemini devuelve 402, saldo prepago agotado. Seguía así el 5/12 a las 00:17 UTC. **Arreglado en la rama** el cartel (Salud en rojo, Jarvis lo dice). Recargar el saldo les toca a los dueños. | Crítico |
| El asistente general dio mal la mejor campaña de Autos | Dijo una con 2 respuestas; el panel muestra otra con 63 sobre 383. Causa probable: la cuenta se corta en 1.000 filas (mismo problema que K003). | Grave |
| El Cerebro dice «memoria al 21/11» y sus pendientes son texto fijo | Confirmado en el código: fecha, alertas, pendientes y «Recomienda» son constantes. Es el W070. | Grave |
| «Captados esta semana» da un número distinto en cada pantalla | Jurídico, el mismo día: 2, 3 y 6. Hay tres definiciones de «semana» (7 días al minuto, semana de calendario, 7 días de calendario). | Medio |
| El asistente general muestra símbolos de formato y nombres internos | Se ven `###`, `**` y nombres de herramientas; además escribe el nombre completo de los prospectos. | Medio |
| Jarvis tarda entre 6 y 32 segundos | El texto llega todo junto al final; no dice qué está haciendo. | Medio |
| El buscador del Cerebro no entiende preguntas y mezcla documentos viejos | Busca por palabras sueltas, sin fecha ni «vigente / reemplazado». | Medio |
| El Cerebro no aprende solo | Solo guarda lo que alguien le escribe en «Enseñale» (había 1 nota). Jarvis sí usa lo aprendido. | Medio |
| El Mapa es una lista fija | Los barrios no abren nada y el buscador no encuentra «jarvis». | Menor |
| Con la conexión cortada, Jarvis muestra «Failed to fetch» | En inglés y sin botón para reintentar (la pregunta no se pierde). | Menor |
| Listas y contadores del Cerebro no se actualizan solos | Hay que recargar para ver el pedido o la nota nueva. | Menor |
| El servidor recorta la pregunta a 4.000 caracteres sin avisar | El campo deja escribir más; se pierde el final. | Menor |
| El buscador corta a 300 caracteres sin avisar | Sin contador. | Menor |
| El pedido a Claude lleva la fecha en formato técnico | Y en hora de Londres. | Menor |
| Textos menores | «1 cosas aprendidas»; al pegar una clave con números el aviso habla de teléfonos. | Menor |
| Un error interno al cargar /cerebro, una sola vez | No se pudo repetir. En duda. | Menor |

Descartados por el revisor: «Decisiones dice 31 y muestra 19» (las 12 que faltaban son «Reglas de fondo», sin fecha) y «no se puede quitar una charla» (se quita desde «Charlas anteriores» en la cabecera).

Anduvo bien: ningún botón manda dos veces, las validaciones frenan vacíos y datos personales, Jarvis lateral no inventa, no mezcla rubros y dice de dónde saca el dato.

Lo que el revisor agregó para mirar: el asistente general no pasa por el tope de gasto ni parece anotar lo que gasta (K001); no hay límite de pedidos por sesión; el historial de charlas guarda nombres completos.

Quedó de la prueba: una charla en «Charlas anteriores» del asistente (nombra prospectos); se puede quitar desde la cabecera. Notas, pedido y propuesta de prueba quedaron archivados o descartados.

No se pudo probar: Jarvis lateral con respuesta buena en Coberturas y Autos (sin crédito), la voz, adjuntar archivos, «Ordenale» y «Arrancar» (gastan IA).

### Formularios, filtros y controles (probado con clics en producción el 5/12; revisado por otro agente contra el código el 5/12)

16 guiones por la pantalla. Lo que escribe en la base se probó con el servidor simulado, salvo el guardado de la marca.

**Efecto de la prueba en producción.** Para probar «Guardar marca del perfil» se guardó «sin cambios» en Autos, Marketing y Coberturas (5/12, 00:30 UTC). Ese guardado no era neutro: el servidor armaba el contacto de la marca de cero con WhatsApp, web y dirección. Comprobado en la base: esos tres rubros tienen hoy solo WhatsApp en el contacto; Jurídico, que no se guardó, tiene además correo, Facebook, horario, Instagram y teléfono. **No se pudo saber qué tenían antes**: el registro de cambios no guarda ese dato. Si tenían correo, redes u horario cargados, se perdieron y hay que volver a cargarlos o recuperarlos de una copia de la base anterior a esa hora. El fallo quedó **arreglado en la rama** (ahora conserva lo que el formulario no muestra).

| Qué | Resultado | Gravedad |
| --- | --- | --- |
| «Guardar marca del perfil» borra el contacto que el formulario no muestra | Explicado arriba. **Arreglado en la rama.** | Grave |
| El rubro activo cambia solo | Al abrir pantallas comunes sin rubro en la dirección, aparece Jurídico. El arreglo del 4/12 ya está en la rama; falta publicarlo. | Grave |
| La pausa general solo acepta un PIN de 6 números | El panel pide pasar a un código de 8; con 8 no se podría pausar. | Grave |
| Exportar a CSV entrega 1.000 filas de 11.581 y no avisa | Con filtro (329) sale completo. Mismo corte de 1.000 que K003. | Medio |
| «+ Agregar número» y «+ Agregar estudio» se cierran como si hubieran guardado cuando el servidor falla | Sin mensaje. | Medio |
| «Quitar» un número de aviso lo saca al primer clic | Sin confirmar; choca con «nada se borra». | Medio |
| El importador no lee un CSV de Excel en español | Con punto y coma y acentos de Windows no encuentra la columna de teléfono. | Medio |
| Nueva campaña: un nombre de solo espacios pasa y el ritmo no tiene tope | No se creó nada. | Medio |
| La lista de chats muestra «0 conversaciones» cuando falló la consulta | Sin aviso ni botón de reintentar. | Medio |
| Pantallas que tardan más de 10 segundos | La mayoría tarda entre 3,3 y 6,5 s. | Medio |
| Teléfono del administrador: errores genéricos y sin validar | Hoy ese campo está vacío en producción. | Menor |
| Paginado fuera de rango muestra textos falsos | «Página 99999 de 1», «No hay prospectos todavía». | Menor |
| Importador, nueva cita, cambiar PIN y textos | Obligatorios sin marcar, errores en inglés, «nuevo» y «repetir» sin comparar, «1 movimientos». | Menor |

Anduvo bien: el doble clic no duplica, los rubros no se mezclan (0 contactos o chats compartidos entre Jurídico y los otros tres), las validaciones de cita, nota y marca son claras, y las acciones en lote piden confirmación.

No se creó nada: ni campañas, ni citas, ni bases, ni notas. Mensajes a personas: 0.

No se probó (por riesgo o por límite): confirmar acciones en lote, guardar una base, crear una cita, tocar líneas, plantillas, voz, pausa real y cambio de PIN real.

**Revisión de otro agente (5/12, leyendo el código publicado y el de la rama).** Las 13 filas son 20 partes: **15 confirmadas, 2 falsas y 3 dudosas**. De las 15 confirmadas, en producción hoy queda arreglada 1 (la marca); en la rama, 2 (la marca y el rubro activo).

| Parte | Veredicto | Nota |
| --- | --- | --- |
| Guardar marca borra el contacto | Confirmado | Arreglado y publicado el 5/12 (`d732608`). |
| El rubro activo cambia solo | Confirmado | Arreglado en la rama; en producción sigue. |
| Pausa general solo acepta PIN de 6 | Confirmado | Es solo de pantalla: el servidor acepta 6 u 8. Grave cuando el PIN pase a 8. |
| CSV entrega 1.000 filas sin avisar | Confirmado por código | Pide hasta 2.000 en una sola consulta y el aviso de corte va en una cabecera que nadie lee: no puede mostrarse nunca. Las cifras no se midieron de nuevo. |
| «+ Agregar número» y «+ Agregar estudio» se cierran aunque falle | Confirmado (los dos) | No miran la respuesta del servidor. |
| «Quitar» número sin confirmar | Confirmado en parte | No pide confirmación, pero no borra: archiva con fecha y motivo. No hay pantalla para reactivarlo. **Baja a menor.** |
| Importador no encuentra «Teléfono» con acentos de Windows | Confirmado | Lee el archivo como UTF-8; sin tilde o con «Celular» anda. |
| Importador no lee punto y coma | Dudoso | La librería detecta el separador sola; la causa real parece ser el acento. |
| Campaña: nombre de solo espacios | Confirmado | **Baja a menor.** |
| Campaña: ritmo sin tope | Confirmado | Tampoco se comprueba mínimo ≤ máximo. En líneas por QR lo frena el cupo de la línea. |
| Chats muestra «0 conversaciones» si falla la consulta | Confirmado | Sin mensaje ni botón; reintenta solo por intervalo. |
| Pantallas de más de 10 s | Dudoso | No se puede comprobar leyendo. |
| Teléfono del administrador: error genérico | Confirmado | El servidor manda el motivo y la pantalla no lo muestra. |
| Teléfono del administrador: sin validar | **Falso** | El servidor valida formato y largo. |
| Paginado fuera de rango | Confirmado | |
| Importador: obligatorios sin marcar | Confirmado | El botón queda apagado sin decir por qué. |
| Errores en inglés | Dudoso | Hay base en el importador; en «Nueva cita» no se encontró ninguno. |
| Cambiar PIN: no compara «nuevo» y «repetir» | **Falso** | El servidor compara y la pantalla muestra el error. |
| «1 movimientos» | Confirmado | |

Hallazgos nuevos de la revisión (leídos en el código, no vistos en pantalla):

| Qué | Gravedad propuesta |
| --- | --- |
| Números de aviso: el servidor guarda cualquier texto como teléfono. Con el cierre sin mirar la respuesta, un número mal escrito queda como destino de avisos sin error. | Medio |
| Estudios: el servidor no valida nombre ni área, y un cuerpo inválido hace fallar la ruta. | Medio |
| «Guardar» puede quedar trabado en esos dos formularios si se corta la conexión; «Quitar» tampoco avisa si falla. | Menor |
| Teléfono del administrador: guardar el campo vacío borra el número y dice «guardado», sin confirmar. Es el teléfono principal de avisos. | Medio |

**Prueba del arreglo de la marca con servidor simulado (5/12).** La app en la versión publicada (`d732608`) contra una base falsa en memoria: 13 de 13 comprobaciones pasan (guardar sin cambios conserva los 6 datos; cambiar o vaciar el WhatsApp toca solo ese dato; marca sin contacto o inexistente no rompe; un rubro no toca a otro; sin sesión o con sesión alterada rechaza). En la base real, los valores de contacto de las 4 marcas son texto y cortos, así que el primer guardado real no pierde nada. No se probó el formulario con clics en un navegador ni contra la base real. Detalles que dejó la prueba, ninguno alcanzable desde el formulario de hoy:

| Qué | Gravedad propuesta |
| --- | --- |
| Si otro programa llama al guardado sin mandar el contacto, borra el WhatsApp guardado. | Menor |
| Valores de contacto que no sean texto se pierden al guardar y los de más de 200 caracteres se cortan. Hoy no hay ninguno así. | Menor |
| El resto de la ficha de marca (servicios, público) se reemplaza entero en cada guardado. | Menor |
| Leer y guardar no es un solo paso: dos guardados simultáneos del mismo rubro pueden pisarse. | Menor |
| Un cuerpo que no es JSON contesta «Perfil no válido.». | Menor |

**Prueba automática inestable (5/12).** «A29/Search Console… firma alterada» (`tests/unitarias/reglas-base-captacion.test.ts`) falla al azar en 1 de cada 8 corridas, también sin ningún cambio. No tapa un error del panel, pero puede frenar una publicación sin motivo. Menor.

### Chats y ficha (5/12: no se pudo probar con clics)

Todas las pantallas privadas de producción contestan «Llave de captura inválida» (401) a los pedidos que salen del entorno de Claude, también con una sesión iniciada con el código. Motivo: el entorno agrega a cada pedido la llave de solo mirar, y el panel, apenas la ve, deja de lado la sesión y valida solo la llave; la que llega no coincide con la variable `PANEL_LLAVE_CAPTURA` de Vercel. No se intentó esquivarlo. Escrituras hechas: 0. **Hace falta (dueños):** igualar la llave del entorno de Claude con la de Vercel. Quedó listo el guion con el corte de escrituras (`docs/oficina/auditoria-web/flujo-chats-ficha.js`) y las notas en `docs/oficina/auditoria-web/datos/prueba-clics-chats-ficha.md`.

Mientras tanto, leído en el código (comprobado por Claude; no visto en pantalla):

| Qué | Gravedad propuesta |
| --- | --- |
| Chat, casilla «Agente IA activo»: cambia en pantalla al instante y no mira la respuesta. Si el pedido falla, la pantalla dice «Responde una persona» y el bot sigue activo (o al revés). | Grave |
| Ficha editable de Jurídico: no mira la respuesta del servidor; muestra «Guardado» aunque haya fallado. | Grave |
| «Cancelar» cita: un clic, sin confirmar y sin aviso si falla. | Medio |

Bien resueltos en el código: «Devolver al bot» pide confirmación; las acciones de la ficha muestran el error y frenan el doble clic; agendar cita muestra el error.

## Detalles de diseño

Pedido expreso de los dueños: un apartado propio para el diseño. Lo que más pesa:

- **Colores pastel.** Las cajas de cifras usaban lila, rosa, menta, arena y celeste. En la rama ya pasaron a la superficie neutra del panel, con el color del rubro solo en el anillo y en la barra más alta (Hoy, Laboratorio, Resultados y resumen de Chats; visto en la vista previa en modo oscuro y claro). **Falta** el mismo cambio en el panel de Jarvis, en los íconos de «Más», en los avatares del chat y en el Cerebro (ahí solo color: las animaciones no se tocan).
- **Chat.** A 1024 px la conversación quedaba en una columna de 160 px, y en el celular se leía por una ventana de 173 px con dos desplazamientos. En la rama: columna de 480 px a 1024, un solo desplazamiento, ficha plegable con «Ver ficha», cabecera opaca y el botón de Jarvis sin tapar «Enviar».
- **Modo claro.** Títulos que no se leen en Perfiles, botón principal de Coberturas y Autos sin contraste suficiente, bajadas grises. Pendiente.
- **Celular.** Objetivos táctiles de menos de 44 px, pestaña activa poco visible, la app instalada arranca en Perfiles. Pendiente.

Son 46 hallazgos de diseño, modo claro, accesibilidad y celular.

| N.º | Gravedad | Dónde | Detalle | Estado |
| --- | --- | --- | --- | --- |
| W004 | Grave | Accesibilidad y modo claro | Seguimiento en modo oscuro: cuadro claro con letra clara | Arreglado en la rama |
| W006 | Grave | Accesibilidad y modo claro | Cajitas en colores pastel (lila, rosa, menta, arena, celeste) en todo el panel | Arreglado en parte |
| W203 | Grave | Celular | En el celular el chat se lee por una ventana de 173 px | Arreglado en la rama |
| K027 | Medio | Código: fallas que no avisan | Si no se leen las campañas activas, no se envía nada y no queda rastro | Pendiente |
| W001 | Medio | Accesibilidad y modo claro | /perfiles en modo claro: el título principal no se lee | Pendiente |
| W003 | Medio | Accesibilidad y modo claro | /asistente en modo claro: el título «Charlas recientes» no se lee | Pendiente |
| W007 | Medio | Accesibilidad y modo claro | Modo claro en Coberturas y Autos: el botón principal no llega al contraste mínimo | Pendiente |
| W008 | Medio | Accesibilidad y modo claro | Líneas de Meta: la línea inactiva se atenúa entera, con su aviso y su botón | Pendiente |
| W065 | Medio | Bots y Laboratorio | Cajas pastel en el tablero del Laboratorio y en Jarvis; el Laboratorio no se parece a Bot IA | Pendiente |
| W084 | Medio | Cerebro, Oficina y Salud | Oficina a 1024 y en teléfono: la barra de salas pisa el panel y los carteles se enciman | Pendiente |
| W100 | Medio | Chats y ficha | Tarjetas pastel en Chats | Pendiente |
| W124 | Medio | Coberturas y Autos | Activos y Hoy siguen con las cajas pastel que el dueño rechazó | Pendiente |
| W127 | Medio | Coberturas y Autos | Seguimiento en modo oscuro: tarjeta de arriba con poco contraste | Pendiente |
| W204 | Medio | Celular | Una pantalla entera de avisos antes del chat o la ficha | Pendiente |
| W207 | Medio | Celular | La flecha «‹» tapa el nombre de la pestaña activa | Pendiente |
| W211 | Medio | Celular | Botones y enlaces de menos de 44 px | Pendiente |
| K004 | Menor | Código: base de datos | Los avisos al teléfono quedan atados a un solo rubro | Pendiente |
| K050 | Menor | Código: fallas que no avisan | El teléfono del destinatario va al registro del servidor | Pendiente |
| W002 | Menor | Accesibilidad y modo claro | /resumen en modo claro: el antetítulo queda invisible | Pendiente |
| W005 | Menor | Accesibilidad y modo claro | Siete pantallas no tienen modo claro aunque el botón diga que está activado | Pendiente |
| W009 | Menor | Accesibilidad y modo claro | Hoy: «N urgentes, primero» sobre el vidrio de colores no llega a AA | Pendiente |
| W010 | Menor | Accesibilidad y modo claro | /perfiles: la bajada de cada tarjeta de perfil tiene bajo contraste | Pendiente |
| W011 | Menor | Accesibilidad y modo claro | Laboratorio: pestañas de perfil mal armadas para lector de pantalla | Pendiente |
| W012 | Menor | Accesibilidad y modo claro | Contactos: 26 casillas de selección con rol inválido | Pendiente |
| W013 | Menor | Accesibilidad y modo claro | Jarvis: etiqueta de perfil blanca sobre rosa, muy chica | Pendiente |
| W014 | Menor | Accesibilidad y modo claro | Textos grises chicos entre 3,4 y 4,4:1 en varias pantallas | Pendiente |
| W015 | Menor | Accesibilidad y modo claro | Salto de encabezados en Bases y en Líneas de Meta | Pendiente |
| W016 | Menor | Accesibilidad y modo claro | /login sin región principal; aviso de error sin comprobar | Pendiente |
| W017 | Menor | Accesibilidad y modo claro | El panel no respeta la preferencia de color del sistema | Pendiente |
| W018 | Menor | Accesibilidad y modo claro | Foco dorado poco contrastado sobre superficies claras del modo oscuro | Pendiente |
| W019 | Menor | Accesibilidad y modo claro | Animaciones de fondo que no paran, sin pausa propia | Pendiente |
| W041 | Menor | Bases, campañas y líneas | Detalles visuales menores | Pendiente |
| W042 | Menor | Bases, campañas y líneas | La pantalla de campaña para teléfono no es alcanzable | Pendiente |
| W079 | Menor | Cerebro, Oficina y Salud | Texto encimado: la esfera de contactos sobre las tarjetas de atrás | Pendiente |
| W086 | Menor | Cerebro, Oficina y Salud | Cerebro y Oficina ignoran el modo claro | Pendiente |
| W104 | Menor | Chats y ficha | Detalles de pulido | Pendiente |
| W148 | Menor | Entrada, Perfiles, Resumen y Hoy | A 1024 las filas de las colas de Hoy quedan apretadas | Pendiente |
| W208 | Menor | Celular | El orbe de Jarvis tapa texto y botones | Pendiente |
| W209 | Menor | Celular | Dentro de Jarvis, las sugerencias se enciman con las tarjetas | Pendiente |
| W210 | Menor | Celular | Oficina: carteles del mapa encimados y fila de salas cortada | Pendiente |
| W212 | Menor | Celular | Detalle de campaña de 10.000 a 15.000 px de alto | Pendiente |
| W213 | Menor | Celular | Laboratorio: los campos hacen zoom en iPhone | Pendiente |
| W214 | Menor | Celular | Barra de abajo con nombres a 10,5 px y pegados | Pendiente |
| W215 | Menor | Celular | /telefono lleva siempre a /perfiles y la app instalada arranca ahí | Pendiente |
| W216 | Menor | Celular | «43 agentes en línea» junto a «0 trabajando» y «Claude: sin conectar» | Pendiente |
| W217 | Menor | Celular | El fondo se sigue moviendo con el menú «Más» abierto | Pendiente |

## Segunda opinión de diseño (naksha)

**No se hizo.** Se cortó dos veces por el límite de uso (4/12 y 5/12). Queda pendiente.

## Seguridad

Las dos revisiones se hicieron el 5/12 leyendo el código (lo publicado y la rama); no se probó nada contra el panel real. **El detalle no se sube al repositorio, que es público:** está en un informe privado entregado a los dueños el 5/12.

| Revisión | Crítico | Grave | Medio | Menor |
| --- | --- | --- | --- | --- |
| Sesión y permisos | 0 | 3 | 6 | 3 |
| Separación entre rubros | 0 | 0 | 2 | 4 |

Ninguno está arreglado todavía. El orden de arreglo y lo que no se revisó figuran en el informe privado. Siguen aparte los cinco hallazgos reservados de la auditoría (K006, K009, K022, K074, K079).

## Cruce con las auditorías anteriores (54 del panel y 20 del Laboratorio, 27/11)

| Pendiente anotado el 27/11 | Qué encontró esta auditoría |
| --- | --- |
| Hoy y Salud tardan 12 segundos (causa sin confirmar) | **Causa confirmada y arreglada en la rama:** el parte de Jarvis esperaba 9 a 10 s a Gemini en cada pantalla (K051, W196). |
| Perfiles: unas 50 consultas cada 20 segundos | Sigue: W197 (medio). |
| Meta: la memoria del estado de las líneas no sirve entre arranques | Sigue: K054 (Salud le pregunta a Meta por las cuatro líneas, en serie). |
| Resultados: hasta 3000 filas para un resumen | Sigue y es peor: la API corta en 1000 sin avisar (K003). |
| Lista vacía cuando en realidad falló la lectura | Sigue: K044. En la rama se corrigió en el anillo de Activos y en los formularios de la web. |
| El mismo estado con varios nombres; valores internos sin traducir | Siguen: W128, W166, W173, W096, W187, W036. |
| Hoy: cifras repetidas y cartel de campaña que suma todo el perfil | La franja de Hoy contaba frenos como «líneas con problema»: arreglado (W137). El resto, pendiente. |
| Cerebro: salud sin caché; botón «Pausar movimiento» | La Salud del Cerebro ahora es la misma lectura que la barra y la pantalla de Salud (W071). El resto, pendiente. |
| Contrastes ya conocidos | Siguen en modo claro: W001, W007, W010. |
| Laboratorio: «Pedir mejora» es decoración | **Arreglado en la rama** (W049). |
| Laboratorio: «Calidad del rol» no aplica nada | Marcaba incompletos roles en uso: **corregido el texto en la rama** (W048). |
| Laboratorio: publicar o pausar un agente dice que cambia el bot y no lo cambia | Sigue: W045 (medio). |
| Laboratorio: «Cómo anda el bot» queda fijo en «pocos datos» | Sigue: W056 (medio). |

Ninguno de los arreglos publicados el 27/11 (turnos en hora argentina, pausar campaña, derivar, citas, extracciones) reapareció entre los 298 hallazgos. Se buscó por tema; no se volvieron a probar uno por uno.

## Comprobado en la base (4/12, solo lectura)

| Qué | Resultado |
| --- | --- |
| Migraciones del repo | Todas aplicadas (hasta la 0652). |
| Campañas | 1 en curso, 10 pausadas, 13 finalizadas, 1 borrador. No se tocó ninguna. |
| Datos | 16.522 contactos, 7.192 conversaciones, 10.364 mensajes. |
| Detenciones vigentes | 314 (Jurídico 203, Coberturas 59, Marketing 31, Autos 21). |
| Gasto del bot | Noviembre: 415 turnos, 6,0 millones de tokens de entrada y 0,5 de salida. Diciembre (4 días): 149 turnos. La tabla no guarda el costo en dólares de las conversaciones (solo el de la Oficina); el tope se calcula por tokens. |
| Líneas de Marketing | Dos apagadas (17/10 y 25/11) y una activa desde el 30/11. La línea por QR está desconectada desde el 15/11. |
| Línea por QR de Jurídico | Desconectada desde el 2/12, con una campaña frenada por eso. |
| Cosas de prueba de la auditoría | 5 tareas descartadas, 2 roles archivados y 2 pedidos de mejora descartados (el 4/12). Nada borrado. |

## Qué no se pudo ver

- **Nada que mande mensajes:** lanzar o reanudar campañas, enviar por chat, plantillas a Meta, recontactos. Se leyó el código y se miró la pantalla, sin ejecutar.
- **El lado de Meta y de Wasender** (administrador de WhatsApp, panel de Wasender) y los valores de las variables de Vercel.
- **Un celular real:** se usó el navegador en modo iPhone 13.
- **La escena 3D de la Oficina** no respondió a clics en el navegador de prueba (sin placa de video); se probó el plano liviano.
- **«Conectado» en verde en la vista previa:** la vista previa no tiene las credenciales de WhatsApp, así que ahí todas las líneas salen «sin comprobar». Ese caso está cubierto por las pruebas automáticas, no visto en pantalla.
- **La prueba con clics de Chats y ficha:** bloqueada el 5/12 por la llave de solo mirar (ver «Pruebas con clics»). **La segunda opinión de diseño:** todavía no se hizo (depende de la misma llave). **Las revisiones de seguridad** fueron solo de lectura de código.
- **De la prueba de formularios** quedaron 3 partes dudosas que no se pueden cerrar leyendo (tiempos de carga, punto y coma del importador, errores en inglés) y las cifras del CSV no se volvieron a medir.
- **Los tres arreglos del 5/12** (IA sin crédito, línea de campañas, contacto de la marca) tienen prueba automática pero no se vieron en la vista previa.
- **Si la campaña en curso siguió enviando el 5/12 con la IA sin crédito:** no se volvió a mirar después de las 21:20 del 4/12.
- **La revisión de los arreglos por otro modelo (5/12) fue leyendo el código**, sin correr el panel: no vio las pantallas ni midió tiempos.

## Estado de los arreglos

| Etapa | Estado |
| --- | --- |
| Especificado | Sí: cada arreglo responde a un hallazgo numerado. |
| Implementado | Sí, en la rama `claude/great-meitner-w1idrk` (PR en borrador 86). |
| Probado | 1.035 pruebas automáticas pasan; tipos, lint y compilación bien. Visto en la vista previa: Configuración, Hoy, Resumen, Salud, chat a 1024, celular y 1440, cajas en oscuro y claro. |
| Publicado | **Solo el arreglo del contacto de la marca** (5/12): se publicó como `d732608`, con respaldo del main anterior en la rama `respaldo/main-20261205-135919`. El resto de la rama no está publicado. |
| Habilitado | No aplica hasta publicar. Ninguna migración nueva: no cambia la base. |

**Aviso sobre las publicaciones.** Una compilación de la vista previa falló el 4/12 porque Google Fonts devolvió una dirección sin extensión; la siguiente pasó sin cambios. No es de estos arreglos, pero puede frenar una publicación a producción: conviene servir las fuentes desde el repo.

## Revisión de los arreglos por otro modelo (5/12)

Otro modelo leyó los 20 cambios de la rama uno por uno, buscando el caso que los rompe. **Ninguno bloquea la publicación. Tres conviene corregirlos antes de publicar** y uno necesita una decisión. No hay cambios en la base. Claude comprobó en el código los tres primeros.

| Qué | Problema | Qué hacer |
| --- | --- | --- |
| Respuesta vacía del bot (`0684c630`) | Cuando el bot deriva por un error de plantilla, de archivo o de envío incierto (seis motivos), la regla es que se calle y siga activo. Con el arreglo, ese silencio se toma como «pedir una persona»: pausa el chat y crea una tarea de atención. **Cambia la atención.** | Tratar ese silencio como intencional y sumar la prueba. |
| Estado de canales (`2e8db6be`) | El aviso rojo «no tiene una línea de WhatsApp activa» solo mira las líneas oficiales. Un rubro que funcionara solo con línea por QR lo vería en rojo sin motivo. Hoy no pasa: los 4 rubros tienen una línea oficial activa (comprobado en la base el 5/12). | Contar también las líneas por QR conectadas. |
| Laboratorio, pedidos de mejora (`da49efcd`) | El servidor devuelve los pedidos de los 4 rubros y recién la pantalla filtra; al cambiar un pedido no comprueba de qué rubro es. Ya era así en lo publicado: el arreglo no lo empeora, pero deja la separación en manos de la pantalla. | Filtrar por rubro en el servidor. |
| Primer mensaje del formulario (`748297f1`) | Si Meta falla un instante, ese primer mensaje queda «fallido» y no se reintenta: la persona no lo recibe. Si el proceso se corta justo antes de enviar, queda «enviando» para siempre. **Cambia envíos.** | **Decisión de los dueños:** aceptar sin reintento, o sumar reintento con tope. |

Otros dos cambios tocan envíos y están bien: el seguimiento ahora sale aunque falle la programación del día (la base vuelve a comprobar si la persona respondió o está detenida), y Jarvis gasta menos IA. El resto (16 cambios) puede publicarse tal cual; solo tienen observaciones menores, anotadas en `cerebro/traspaso-sesion-2026-12-05-auditoria.md`.

## Plan de arreglos por tandas

| Tanda | Qué entra | Cuándo |
| --- | --- | --- |
| 0 | Lo ya arreglado en la rama: 27 de los 32 más urgentes, el crítico incluido, más tres arreglos del 5/12: cartel de «IA sin crédito», «Línea que envía» de campañas y el guardado de la marca que pisaba el contacto. Falta: revisión de otro modelo y el OK de los dueños para publicar. | Ya |
| 1 | Los graves que quedan: cifras de campaña iguales en lista y detalle (W021) y Cerebro con datos vivos en vez de texto fijo (W070). Más: botón «Reabrir con plantilla», usos de Gemini que hoy no cuentan para el tope (K001) y cortes en 1000 filas (K003). | Siguiente |
| 2 | Números y estados: el resto del tema «números que no coinciden» y «la pantalla dice que anda y no anda» (por ejemplo W111: tilde verde en una línea sin acceso). | Después |
| 3 | Diseño: pastel que falta, modo claro, celular. Con capturas de antes y después para que los dueños elijan. | Después |
| 4 | Textos, menús y nombres: una sola palabra por cosa, sin inglés ni claves internas. | Después |
| 5 | Código medio y menor: velocidad, fallas que no avisan, base. | Al final |

## Decisiones que les tocan a los dueños

| N.º | Tema | Qué hay que decidir | Recomendación |
| --- | --- | --- | --- |
| 0 | **Gemini sin crédito** | El saldo prepago se agotó el 4/12 a las 16:12: los bots, Jarvis y el seguimiento de campañas no contestan. Hay 1 campaña en curso. | Recargar el saldo en AI Studio. Si no se puede pronto, decidir si se pausa la campaña. |
| 0 bis | **Contacto de la marca** | La prueba de formularios guardó la marca en Autos, Marketing y Coberturas y hoy esos rubros solo tienen WhatsApp en el contacto. No se sabe qué había antes. | Revisar en Configuración si falta correo, redes u horario y volver a cargarlos, o autorizar a recuperarlos de una copia de la base anterior al 5/12 00:30 UTC. |
| 1 | Publicar la tanda 0 | ¿Se publica lo arreglado cuando pase la revisión? | Sí, en un horario sin campaña enviando. |
| 2 | Autos (W105) | La plantilla aprobada dice «financiación y entrega rápida» y tiene 1.265 destinatarios pendientes en una campaña pausada. | Reescribirla sin financiación ni entrega antes de reanudar. |
| 3 | Marketing (W176) | Quien pide presupuesto sigue contando como captado; la orden del 27/11 dice «Interesado». Hay 7 captados para recalcular. | Aplicar la orden y recalcular. |
| 4 | Marketing (W177) | El bot promete el presupuesto en vez de proponer primero la llamada. | Cambiar la instrucción y probarla en «Probar el bot real». |
| 5 | Formularios de la web | El primer mensaje sale a los 5 minutos a cualquier hora. | Respetar el horario de 8 a 21 y, fuera de hora, mandarlo a las 8. |
| 6 | Líneas | Marketing tiene dos líneas viejas apagadas y la línea por QR desconectada desde el 15/11; Jurídico, la suya por QR desde el 2/12. | Archivar las dos viejas y volver a vincular los QR. |
| 7 | Código de ingreso | El panel pide cambiarlo por uno de 8 números, y el actual se compartió por chat. | Cambiarlo. |

## Anexo: los 298 hallazgos

Ordenados por gravedad. El detalle de cada uno (qué se hizo, qué se esperaba, qué pasó y cómo arreglarlo) está en `docs/oficina/auditoria-web/datos/`.

| N.º | Gravedad | Dónde | Hallazgo | Estado |
| --- | --- | --- | --- | --- |
| W174 | Crítico | Marketing | Marketing no tiene línea de WhatsApp que funcione, pero la interfaz dice que el bot atiende y el canal está conectado | Arreglado en la rama |
| K011 | Grave | Código: WhatsApp y avisos de Meta | Formularios de landing: la plantilla puede salir repetida cada minuto y fuera de horario | Arreglado en la rama |
| K012 | Grave | Código: WhatsApp y avisos de Meta | Chats por Wasender: el bot se apaga solo después de un recontacto o de un «ahora no» | Arreglado en la rama |
| K025 | Grave | Código: fallas que no avisan | El latido se anota «bien» aunque fallen sus etapas | Arreglado en la rama |
| K026 | Grave | Código: fallas que no avisan | Una sola candidata rota frena todo el seguimiento | Arreglado en la rama |
| K029 | Grave | Código: fallas que no avisan | El gasto del bot puede dejar de contarse sin ningún aviso | Arreglado en parte |
| K032 | Grave | Código: fallas que no avisan | Formularios de la web: el primer mensaje puede repetirse | Arreglado en la rama |
| K034 | Grave | Código: fallas que no avisan | Responder a mano en una conversación de formulario dice «enviado» y no manda nada | Arreglado en la rama |
| K035 | Grave | Código: fallas que no avisan | Entrantes de Wasender que fallan quedan en una tabla que nadie lee | Arreglado en la rama |
| K051 | Grave | Código: velocidad | Jarvis llama a Gemini al cargar cada pantalla de perfil y espera 9 s a que falle: causa principal de los 12 a 16 s | Arreglado en la rama |
| K062 | Grave | Código: bots e IA | Respuesta vacía de Gemini: la persona queda sin respuesta y nadie se entera | Arreglado en la rama |
| W004 | Grave | Accesibilidad y modo claro | Seguimiento en modo oscuro: cuadro claro con letra clara | Arreglado en la rama |
| W006 | Grave | Accesibilidad y modo claro | Cajitas en colores pastel (lila, rosa, menta, arena, celeste) en todo el panel | Arreglado en parte |
| W020 | Grave | Bases, campañas y líneas | El rubro activo se cambia solo a Jurídico y /wasender muestra las líneas de Jurídico desde otro rubro | Arreglado en la rama |
| W021 | Grave | Bases, campañas y líneas | «Agendados» (lista) y «Cierres» (detalle) cuentan cosas distintas y no son de la campaña | Pendiente |
| W048 | Grave | Bots y Laboratorio | «Calidad del rol» marca como incompletos los roles que están en uso | Arreglado en la rama |
| W049 | Grave | Bots y Laboratorio | «Pedir mejora» de un rol queda anotado donde nadie lo ve | Arreglado en la rama |
| W070 | Grave | Cerebro, Oficina y Salud | El Cerebro es un cartel: pendientes, recomendaciones y alertas son texto fijo del 21-22/11 | Pendiente |
| W071 | Grave | Cerebro, Oficina y Salud | La barra de salud y la tarjeta Salud del Cerebro no ven las líneas de Wasender caídas | Arreglado en la rama |
| W074 | Grave | Cerebro, Oficina y Salud | Salud dice «Lo demás está en orden» con 16 seguimientos que no salieron | Arreglado en la rama |
| W091 | Grave | Chats y ficha | No existe «reabrir con plantilla» ni aviso de ventana de 24 h cerrada | Arreglado en parte |
| W105 | Grave | Coberturas y Autos | Autos: la plantilla aprobada de campaña promete «financiación y entrega rápida» | Decisión de los dueños |
| W106 | Grave | Coberturas y Autos | Autos: Activos dice «Nadie te está esperando. Todo contestado» con personas esperando | Arreglado en la rama |
| W110 | Grave | Coberturas y Autos | El chat no se puede usar a 1024 de ancho | Arreglado en la rama |
| W135 | Grave | Entrada, Perfiles, Resumen y Hoy | «Esperan respuesta» da un número distinto según la pantalla | Arreglado en la rama |
| W136 | Grave | Entrada, Perfiles, Resumen y Hoy | En Resumen, «Responder a N personas» abre una lista con menos personas | Arreglado en la rama |
| W137 | Grave | Entrada, Perfiles, Resumen y Hoy | El estado de Marketing se contradice entre Resumen, Hoy y Salud | Arreglado en la rama |
| W175 | Grave | Marketing | Hay personas esperando respuesta hace 21 a 31 días y cinco pantallas dan cinco números distintos | Arreglado en la rama |
| W176 | Grave | Marketing | Regla del dueño sin aplicar: quien pide presupuesto sigue contando como captado, no como «Interesado» | Decisión de los dueños |
| W177 | Grave | Marketing | La interfaz no refleja que el bot deba intentar siempre la llamada | Decisión de los dueños |
| W198 | Grave | Velocidad (medida) | Pasar por la portada de Perfiles cambia solo el «último perfil usado» a Marketing | Arreglado en la rama |
| W203 | Grave | Celular | En el celular el chat se lee por una ventana de 173 px | Arreglado en la rama |
| K001 | Medio | Código: base de datos | Cuatro usos automáticos de Gemini no chequean el tope ni registran el gasto | Pendiente |
| K003 | Medio | Código: base de datos | Límites mayores a 1000 filas que la API corta en silencio: exportación, Resultados y cifras del asistente | Pendiente |
| K005 | Medio | Código: base de datos | La vista «Detenidos» de Chats lee las detenciones de todos los rubros y se rompe al crecer | Pendiente |
| K006 | Medio | Código: base de datos | Detalle reservado (queda en el informe privado) | Pendiente |
| K007 | Medio | Código: base de datos | La base de pruebas de integración no se puede crear desde la migración 0500 | Pendiente |
| K013 | Medio | Código: WhatsApp y avisos de Meta | Seguimiento por Wasender saltea límite diario, calentamiento, freno y ritmo de la línea | Pendiente |
| K014 | Medio | Código: WhatsApp y avisos de Meta | Varias campañas en la misma línea de Wasender multiplican el ritmo | Pendiente |
| K015 | Medio | Código: WhatsApp y avisos de Meta | Segundo intento ignora que la campaña esté pausada o archivada | Pendiente |
| K016 | Medio | Código: WhatsApp y avisos de Meta | Segundo intento: sale tarde o no sale cuando hay volumen | Pendiente |
| K027 | Medio | Código: fallas que no avisan | Si no se leen las campañas activas, no se envía nada y no queda rastro | Pendiente |
| K028 | Medio | Código: fallas que no avisan | Los topes de envío se abren cuando falla la cuenta | Pendiente |
| K030 | Medio | Código: fallas que no avisan | Gemini en producción fuera del tope y fuera de la cuenta | Pendiente |
| K031 | Medio | Código: fallas que no avisan | Salud y los avisos de falla cuentan un error de lectura como cero | Pendiente |
| K033 | Medio | Código: fallas que no avisan | Formulario de la web que se pierde y responde «ok» | Pendiente |
| K036 | Medio | Código: fallas que no avisan | «Campaña iniciada» aunque no arrancó | Pendiente |
| K038 | Medio | Código: fallas que no avisan | Un error pasajero deja a un destinatario como baja o tope para siempre | Pendiente |
| K039 | Medio | Código: fallas que no avisan | Mensaje enviado que no queda en el chat | Pendiente |
| K040 | Medio | Código: fallas que no avisan | El bloqueo duro se abre para envíos manuales | Pendiente |
| K041 | Medio | Código: fallas que no avisan | Otros controles que se abren al fallar la lectura | Pendiente |
| K043 | Medio | Código: fallas que no avisan | Importar una base: resumen con ceros que no son ciertos | Pendiente |
| K045 | Medio | Código: fallas que no avisan | Formularios que dicen «listo» sin mirar la respuesta | Pendiente |
| K052 | Medio | Código: velocidad | Los cortes por tiempo no cancelan la llamada a Gemini y ese gasto no se registra contra el tope de USD 30 | Pendiente |
| K053 | Medio | Código: velocidad | Hoy arma todo en cadena (9 a 11 esperas seguidas) detrás de un solo esqueleto, con una consulta a Meta de hasta 7 s en el medio | Pendiente |
| K054 | Medio | Código: velocidad | Salud pregunta a Meta por las líneas de los cuatro rubros, en serie y sin memoria | Pendiente |
| K063 | Medio | Código: bots e IA | El turno del bot no tiene plazo total y el webhook corta a los 60 s | Pendiente |
| K064 | Medio | Código: bots e IA | analizar_negocio gasta en Outscraper y en Gemini con búsqueda, sin tope ni registro, y lo dispara el prospecto | Pendiente |
| K065 | Medio | Código: bots e IA | Llamadas a Gemini que no cuentan para el tope de USD 30 ni lo consultan | Pendiente |
| K066 | Medio | Código: bots e IA | presupuesto_aprobado y registrar_resultado_marketing cierran una venta solo con la palabra del modelo | Pendiente |
| K067 | Medio | Código: bots e IA | Una excepción dentro de una herramienta se anota como «falla del modelo» y el rescate repite todo | Pendiente |
| K070 | Medio | Código: bots e IA | evaluar_calificacion pisa las notas que el equipo escribió en la ficha | Pendiente |
| K071 | Medio | Código: bots e IA | Texto del prospecto termina dentro de las instrucciones de sistema | Pendiente |
| K072 | Medio | Código: bots e IA | Con el tope del mes alcanzado, el bot manda un cierre que no corresponde y queda apagado en ese chat | Pendiente |
| K073 | Medio | Código: bots e IA | El validador retiene confirmaciones que el propio guion pide, y la persona queda en silencio | Pendiente |
| W001 | Medio | Accesibilidad y modo claro | /perfiles en modo claro: el título principal no se lee | Pendiente |
| W003 | Medio | Accesibilidad y modo claro | /asistente en modo claro: el título «Charlas recientes» no se lee | Pendiente |
| W007 | Medio | Accesibilidad y modo claro | Modo claro en Coberturas y Autos: el botón principal no llega al contraste mínimo | Pendiente |
| W008 | Medio | Accesibilidad y modo claro | Líneas de Meta: la línea inactiva se atenúa entera, con su aviso y su botón | Pendiente |
| W022 | Medio | Bases, campañas y líneas | El motivo de pausa queda viejo y contradice lo que hoy frena la campaña | Pendiente |
| W023 | Medio | Bases, campañas y líneas | Motivo de pausa con jerga cuando viene de un error de Meta | Pendiente |
| W024 | Medio | Bases, campañas y líneas | Campaña pausada con textos de borrador y el motivo repetido | Pendiente |
| W025 | Medio | Bases, campañas y líneas | La lista «Listo» marca con tilde una línea que no puede enviar | Pendiente |
| W026 | Medio | Bases, campañas y líneas | Error de React al abrir el detalle de campaña con la hora de Argentina (fechas de bases corridas un día) | Pendiente |
| W030 | Medio | Bases, campañas y líneas | El aviso de calidad nombra una sola campaña y su enlace no lleva a revisar nada | Pendiente |
| W031 | Medio | Bases, campañas y líneas | /meta/lineas habla en jerga técnica y esconde la calidad baja | Pendiente |
| W033 | Medio | Bases, campañas y líneas | Botones que tocan los cuatro rubros desde un solo rubro | Pendiente |
| W044 | Medio | Bots y Laboratorio | El Laboratorio que cambia al bot real está escondido detrás de «Ver el detalle técnico» | Pendiente |
| W045 | Medio | Bots y Laboratorio | «Publicar un agente» no cambia quién responde | Pendiente |
| W047 | Medio | Bots y Laboratorio | Dos selectores de rubro en la misma pantalla que no se siguen | Pendiente |
| W050 | Medio | Bots y Laboratorio | El simulador simple de Jurídico prueba siempre el bot Civil | Pendiente |
| W051 | Medio | Bots y Laboratorio | Las cifras del bot no coinciden entre Bot IA y Laboratorio | Pendiente |
| W052 | Medio | Bots y Laboratorio | El selector de modelo tiene unas 40 opciones con nombres repetidos | Pendiente |
| W053 | Medio | Bots y Laboratorio | El Laboratorio no sigue al perfil activo | Pendiente |
| W054 | Medio | Bots y Laboratorio | En «Probar conversación» de un rubro aparecen los casos de control de los otros tres | Pendiente |
| W055 | Medio | Bots y Laboratorio | Todo está duplicado entre Laboratorio y Bot IA | Pendiente |
| W056 | Medio | Bots y Laboratorio | La frase «Todavía hay pocas charlas con alguna de las dos versiones» sale siempre | Pendiente |
| W060 | Medio | Bots y Laboratorio | La Biblioteca nombra una «pausa general» que ya no existe y mezcla el historial de los 4 rubros | Pendiente |
| W062 | Medio | Bots y Laboratorio | Jarvis: el total de mensajes de la semana no coincide con sus propias partes | Pendiente |
| W065 | Medio | Bots y Laboratorio | Cajas pastel en el tablero del Laboratorio y en Jarvis; el Laboratorio no se parece a Bot IA | Pendiente |
| W072 | Medio | Cerebro, Oficina y Salud | Oficina: «43 agentes en línea» y «hablá con cada agente» son decorado | Pendiente |
| W073 | Medio | Cerebro, Oficina y Salud | Oficina: la única tarea abierta lleva 34 h trabada con la barra de avance llena | Pendiente |
| W075 | Medio | Cerebro, Oficina y Salud | Acciones sugeridas de Salud que no llevan al lugar donde se resuelve | Pendiente |
| W076 | Medio | Cerebro, Oficina y Salud | «Mensajes entrantes: en orden» es de todo el sistema y aparece en verde en un rubro que no recibe | Pendiente |
| W078 | Medio | Cerebro, Oficina y Salud | Contadores del Cerebro que no coinciden con lo que abren | Pendiente |
| W080 | Medio | Cerebro, Oficina y Salud | Pendientes: cinco preguntas para los dueños sin dónde contestarlas | Pendiente |
| W082 | Medio | Cerebro, Oficina y Salud | El Cerebro muestra el nombre y el mensaje de un prospecto de Jurídico desde cualquier rubro | Pendiente |
| W083 | Medio | Cerebro, Oficina y Salud | Resultados de la Oficina con markdown crudo y jerga técnica | Pendiente |
| W084 | Medio | Cerebro, Oficina y Salud | Oficina a 1024 y en teléfono: la barra de salas pisa el panel y los carteles se enciman | Pendiente |
| W088 | Medio | Chats y ficha | El rubro activo cambia solo por las precargas de enlaces | Arreglado en la rama |
| W089 | Medio | Chats y ficha | A 1024 px el chat queda inutilizable | Pendiente |
| W090 | Medio | Chats y ficha | A 1440×900 el campo para escribir queda fuera de la pantalla | Pendiente |
| W092 | Medio | Chats y ficha | La ficha no tiene las columnas del Excel ni los datos del contacto; Jurídico tiene dos fichas distintas | Pendiente |
| W093 | Medio | Chats y ficha | Las etapas de Contactos no suman y la lista no coincide con el anillo | Pendiente |
| W094 | Medio | Chats y ficha | Oportunidades repite Contactos y llama «oportunidad» a toda la base | Pendiente |
| W095 | Medio | Chats y ficha | Tres vocabularios de estado en el mismo chat | Pendiente |
| W096 | Medio | Chats y ficha | Jerga y claves internas a la vista | Pendiente |
| W098 | Medio | Chats y ficha | El globo de Jarvis tapa controles | Pendiente |
| W100 | Medio | Chats y ficha | Tarjetas pastel en Chats | Pendiente |
| W107 | Medio | Coberturas y Autos | «Cuántos esperan»: cinco números distintos con casi las mismas palabras | Pendiente |
| W108 | Medio | Coberturas y Autos | Autos: Bot IA dice en verde «El agente responde los mensajes que entran» con la línea caída | Pendiente |
| W109 | Medio | Coberturas y Autos | Autos: Ajustes muestra el WhatsApp como «Conectado» y «2 de 4 canales conectados» con el token rechazado | Arreglado en la rama |
| W111 | Medio | Coberturas y Autos | Detalle de campaña marca «✓ Línea que envía» con la línea sin token | Arreglado en la rama |
| W112 | Medio | Coberturas y Autos | Estadísticas: «Error de contacto 0» y «Atención humana en curso 0» no coinciden con campañas ni con chats | Pendiente |
| W113 | Medio | Coberturas y Autos | Chat a 1440x900: para escribir hay que bajar la página | Pendiente |
| W114 | Medio | Coberturas y Autos | Coberturas: la base «oss» muestra 998 columnas llamadas __EMPTY | Pendiente |
| W115 | Medio | Coberturas y Autos | Textos de Jurídico en Coberturas y Autos: «profesional» y «Fase 2» | Pendiente |
| W116 | Medio | Coberturas y Autos | «Seguimiento en vivo» de una campaña pausada dice que los envíos siguen solos | Pendiente |
| W117 | Medio | Coberturas y Autos | Coberturas: Citas muestra 3 seguimientos «programados» y Seguimiento dice 0 | Pendiente |
| W118 | Medio | Coberturas y Autos | Jerga técnica e inglés en Ajustes y Campañas | Pendiente |
| W121 | Medio | Coberturas y Autos | Lento: el parte de Jarvis tarda unos 9 segundos en Hoy | Pendiente |
| W122 | Medio | Coberturas y Autos | Un chat de otro rubro se abre cambiando de perfil sin avisar | Pendiente |
| W124 | Medio | Coberturas y Autos | Activos y Hoy siguen con las cajas pastel que el dueño rechazó | Pendiente |
| W127 | Medio | Coberturas y Autos | Seguimiento en modo oscuro: tarjeta de arriba con poco contraste | Pendiente |
| W138 | Medio | Entrada, Perfiles, Resumen y Hoy | «Comparar agentes» del menú Más no existe | Pendiente |
| W139 | Medio | Entrada, Perfiles, Resumen y Hoy | Hoy: decoración arriba, cifras repetidas y el trabajo escondido | Pendiente |
| W143 | Medio | Entrada, Perfiles, Resumen y Hoy | «Más» conserva lo que la orden del 27/11 mandó sacar o mover | Pendiente |
| W144 | Medio | Entrada, Perfiles, Resumen y Hoy | Resultados: «0 de 1» cuando no hubo contactados | Pendiente |
| W146 | Medio | Entrada, Perfiles, Resumen y Hoy | El parte de Jarvis tarda más de 9 segundos al entrar a cada perfil | Arreglado en la rama |
| W150 | Medio | Entrada, Perfiles, Resumen y Hoy | Entrar directo a la lista de Hoy no baja hasta ella | Pendiente |
| W153 | Medio | Jurídico | El perfil activo cambia solo a Jurídico por una precarga, sin clic | Arreglado en la rama |
| W154 | Medio | Jurídico | Penal sigue apareciendo como segunda línea a medio configurar | Pendiente |
| W155 | Medio | Jurídico | El mismo indicador da números distintos según la pantalla | Pendiente |
| W156 | Medio | Jurídico | «Agendados» en Campañas no son citas | Pendiente |
| W157 | Medio | Jurídico | A 1024 de ancho la conversación no se puede leer | Pendiente |
| W158 | Medio | Jurídico | Campaña pausada con textos de borrador y tilde verde en la línea que la bloquea | Pendiente |
| W159 | Medio | Jurídico | La base cuenta como contactados los envíos fallidos | Pendiente |
| W160 | Medio | Jurídico | El aviso global muestra el nombre de un prospecto y una clave interna | Pendiente |
| W161 | Medio | Jurídico | El chat no muestra el texto real del primer mensaje de campaña | Pendiente |
| W178 | Medio | Marketing | Presupuestos enviados hace más de un mes siguen como «Abiertos» y la antigüedad sale en horas | Pendiente |
| W179 | Medio | Marketing | Seguimiento muestra «Soltados 50» cuando son 168 | Pendiente |
| W181 | Medio | Marketing | Prioritarios corta en 300 filas sin avisar ni paginar | Pendiente |
| W182 | Medio | Marketing | Prioritarios dice que alta y media «reciben el primer mensaje» con el envío automático apagado | Pendiente |
| W183 | Medio | Marketing | Pantalla vieja «Captación — Google Maps» sin enlace pero activa, con casilla de envío automático | Pendiente |
| W184 | Medio | Marketing | Detalle de campaña: «Cierres 4» contra «0 proyectos aprobados» y «Agendados 0» | Pendiente |
| W187 | Medio | Marketing | Ficha del prospecto con claves técnicas, inglés y «null» | Pendiente |
| W188 | Medio | Marketing | Jerga técnica e inglés a la vista en Marketing | Pendiente |
| W192 | Medio | Marketing | Presupuesto «Listo (espera que la persona escriba)» muestra igual el formulario de carga | Pendiente |
| W196 | Medio | Velocidad (medida) | Hoy y Salud «tardan 12 a 16 s» por un solo pedido: el parte de Jarvis espera 9 a 10 s a Gemini | Arreglado en la rama |
| W197 | Medio | Velocidad (medida) | La portada de Perfiles consulta cada 20 s el pedido más caro de la base | Pendiente |
| W204 | Medio | Celular | Una pantalla entera de avisos antes del chat o la ficha | Pendiente |
| W205 | Medio | Celular | El último perfil usado se pisa con Jurídico por una precarga | Arreglado en la rama |
| W206 | Medio | Celular | Hoy y Jarvis dicen cifras distintas de gente esperando | Pendiente |
| W207 | Medio | Celular | La flecha «‹» tapa el nombre de la pestaña activa | Pendiente |
| W211 | Medio | Celular | Botones y enlaces de menos de 44 px | Pendiente |
| K002 | Menor | Código: base de datos | Si faltan las migraciones 0638 o 0652, el tope queda apagado sin aviso | Pendiente |
| K004 | Menor | Código: base de datos | Los avisos al teléfono quedan atados a un solo rubro | Pendiente |
| K008 | Menor | Código: base de datos | Volver a correr la 0640 cambia datos y reactiva lo apagado | Pendiente |
| K009 | Menor | Código: base de datos | Detalle reservado (queda en el informe privado) | Pendiente |
| K010 | Menor | Código: base de datos | El esquema base y un depósito no están en supabase/migrations | Pendiente |
| K017 | Menor | Código: WhatsApp y avisos de Meta | Envíos que quedan «pendientes» en una campaña ya finalizada | Pendiente |
| K018 | Menor | Código: WhatsApp y avisos de Meta | Seguimientos «pendientes» trabados tapan a los de otros rubros | Pendiente |
| K019 | Menor | Código: WhatsApp y avisos de Meta | El error 131048 (límite por spam) no pausa la campaña cuando llega al enviar | Pendiente |
| K020 | Menor | Código: WhatsApp y avisos de Meta | Instagram y Messenger: envío sin tiempo máximo y con la credencial en la dirección | Pendiente |
| K021 | Menor | Código: WhatsApp y avisos de Meta | Calidad baja en Meta no bloquea relanzar ni el seguimiento común | Pendiente |
| K022 | Menor | Código: WhatsApp y avisos de Meta | Detalle reservado (queda en el informe privado) | Pendiente |
| K023 | Menor | Código: WhatsApp y avisos de Meta | Estados de entrega que fallan al guardarse se pierden | Pendiente |
| K024 | Menor | Código: WhatsApp y avisos de Meta | El horario se mide al empezar el paso, no al enviar | Pendiente |
| K037 | Menor | Código: fallas que no avisan | Si no se guarda el ritmo, el próximo envío sale al minuto | Pendiente |
| K042 | Menor | Código: fallas que no avisan | El calendario de excepciones se ignora si no se puede leer | Pendiente |
| K044 | Menor | Código: fallas que no avisan | Pantallas que muestran vacío o cero cuando falló la lectura | Pendiente |
| K046 | Menor | Código: fallas que no avisan | Oficina: arranque que puede repetirse y mensajes que no dicen la causa | Pendiente |
| K047 | Menor | Código: fallas que no avisan | Limpieza: una detención que falla se traga | Pendiente |
| K048 | Menor | Código: fallas que no avisan | Citas: cierre de tarea sin comprobar | Pendiente |
| K049 | Menor | Código: fallas que no avisan | El archivo original de la base puede no subirse sin avisar | Pendiente |
| K050 | Menor | Código: fallas que no avisan | El teléfono del destinatario va al registro del servidor | Pendiente |
| K055 | Menor | Código: velocidad | Los tres anillos de la semana recorren mensajes y eventos en cada carga de Hoy, sin memoria | Pendiente |
| K056 | Menor | Código: velocidad | Chats con el filtro «Esperan»: unas 9 consultas cada 15 s por pestaña, sin freno si se enciman | Pendiente |
| K057 | Menor | Código: velocidad | El aviso de la Bandeja dentro de un perfil cuenta tareas de todos los rubros | Pendiente |
| K058 | Menor | Código: velocidad | Wasender: la espera al azar va después de mirar el horario y puede enviar pasadas las 21 | Pendiente |
| K059 | Menor | Código: velocidad | Si no se puede leer el gasto, Gemini queda sin tope | Pendiente |
| K060 | Menor | Código: velocidad | La memoria del parte de Jarvis crece sin límite | Pendiente |
| K061 | Menor | Código: velocidad | Salud no comprueba la sesión en la página | Pendiente |
| K068 | Menor | Código: bots e IA | Los cortes por tiempo no cancelan la llamada: se cobra y no se cuenta | Pendiente |
| K069 | Menor | Código: bots e IA | Ninguna llamada fija maxOutputTokens ni nivel de razonamiento | Pendiente |
| K074 | Menor | Código: bots e IA | Detalle reservado (queda en el informe privado) | Pendiente |
| K075 | Menor | Código: bots e IA | registrarTurno no mira el error del insert | Pendiente |
| K076 | Menor | Código: bots e IA | Herramientas que no coinciden con su manejador | Pendiente |
| K077 | Menor | Código: bots e IA | El asistente y Jarvis contestan «Listo.» cuando el modelo no devolvió texto | Pendiente |
| K078 | Menor | Código: bots e IA | El bucle del asistente no tiene plazo ni reintento | Pendiente |
| K079 | Menor | Código: bots e IA | Detalle reservado (queda en el informe privado) | Pendiente |
| K080 | Menor | Código: bots e IA | El cerebro que leen Jarvis y Gemini no se filtra por rubro | Pendiente |
| K081 | Menor | Código: bots e IA | Plantillas buscadas solo por nombre | Pendiente |
| W002 | Menor | Accesibilidad y modo claro | /resumen en modo claro: el antetítulo queda invisible | Pendiente |
| W005 | Menor | Accesibilidad y modo claro | Siete pantallas no tienen modo claro aunque el botón diga que está activado | Pendiente |
| W009 | Menor | Accesibilidad y modo claro | Hoy: «N urgentes, primero» sobre el vidrio de colores no llega a AA | Pendiente |
| W010 | Menor | Accesibilidad y modo claro | /perfiles: la bajada de cada tarjeta de perfil tiene bajo contraste | Pendiente |
| W011 | Menor | Accesibilidad y modo claro | Laboratorio: pestañas de perfil mal armadas para lector de pantalla | Pendiente |
| W012 | Menor | Accesibilidad y modo claro | Contactos: 26 casillas de selección con rol inválido | Pendiente |
| W013 | Menor | Accesibilidad y modo claro | Jarvis: etiqueta de perfil blanca sobre rosa, muy chica | Pendiente |
| W014 | Menor | Accesibilidad y modo claro | Textos grises chicos entre 3,4 y 4,4:1 en varias pantallas | Pendiente |
| W015 | Menor | Accesibilidad y modo claro | Salto de encabezados en Bases y en Líneas de Meta | Pendiente |
| W016 | Menor | Accesibilidad y modo claro | /login sin región principal; aviso de error sin comprobar | Pendiente |
| W017 | Menor | Accesibilidad y modo claro | El panel no respeta la preferencia de color del sistema | Pendiente |
| W018 | Menor | Accesibilidad y modo claro | Foco dorado poco contrastado sobre superficies claras del modo oscuro | Pendiente |
| W019 | Menor | Accesibilidad y modo claro | Animaciones de fondo que no paran, sin pausa propia | Pendiente |
| W027 | Menor | Bases, campañas y líneas | «Enviados» significa tres cosas según la pantalla | Pendiente |
| W028 | Menor | Bases, campañas y líneas | Borrador, Preparada y «Dejar lista» para el mismo estado | Pendiente |
| W029 | Menor | Bases, campañas y líneas | La lista de campañas repite la misma información tres veces | Pendiente |
| W032 | Menor | Bases, campañas y líneas | La «calidad» de una base no se entiende | Pendiente |
| W034 | Menor | Bases, campañas y líneas | Plurales mal en contadores | Pendiente |
| W035 | Menor | Bases, campañas y líneas | Números con y sin punto de miles según la pantalla | Pendiente |
| W036 | Menor | Bases, campañas y líneas | «Aprobada (APPROVED)» en inglés y con doble paréntesis | Pendiente |
| W037 | Menor | Bases, campañas y líneas | Campaña finalizada con botones de lanzar y de entrenamiento | Pendiente |
| W038 | Menor | Bases, campañas y líneas | Se puede elegir la plantilla de muestra en inglés para una campaña | Pendiente |
| W039 | Menor | Bases, campañas y líneas | Lista de bases de Marketing larga y sin buscador | Pendiente |
| W040 | Menor | Bases, campañas y líneas | Fila de configuración del detalle desalineada | Pendiente |
| W041 | Menor | Bases, campañas y líneas | Detalles visuales menores | Pendiente |
| W042 | Menor | Bases, campañas y líneas | La pantalla de campaña para teléfono no es alcanzable | Pendiente |
| W043 | Menor | Bases, campañas y líneas | /redes: jerga de servidor a la vista y formulario repetido (solo anotado) | Pendiente |
| W046 | Menor | Bots y Laboratorio | El «Agente principal», común a los 4 rubros, se ofrece para publicar o pausar desde la pestaña de cualquier rubro | Pendiente |
| W057 | Menor | Bots y Laboratorio | «Otros proveedores de IA» está sin conectar y muestra el nombre de una variable del servidor | Pendiente |
| W058 | Menor | Bots y Laboratorio | «Comparar dos roles» casi no tiene qué comparar | Pendiente |
| W059 | Menor | Bots y Laboratorio | «Usar en una campaña» ofrece campañas finalizadas | Pendiente |
| W061 | Menor | Bots y Laboratorio | Jarvis general tiene una propuesta pendiente de mandar un mensaje real, sin fecha | Pendiente |
| W063 | Menor | Bots y Laboratorio | «Roles por base» de Marketing lista 47 bases, cada una con su selector | Pendiente |
| W064 | Menor | Bots y Laboratorio | El último informe de mejoras de Marketing es del 14/11 y sus números no cierran | Pendiente |
| W066 | Menor | Bots y Laboratorio | Jerga técnica a la vista | Pendiente |
| W067 | Menor | Bots y Laboratorio | Si falla la red, el error sale en inglés | Pendiente |
| W068 | Menor | Bots y Laboratorio | Direcciones que dan 404 | Pendiente |
| W069 | Menor | Bots y Laboratorio | Error de concordancia en el saludo de Jarvis | Pendiente |
| W077 | Menor | Cerebro, Oficina y Salud | «Retenido por seguridad» cuando el motivo real es que el modelo no respondió | Pendiente |
| W079 | Menor | Cerebro, Oficina y Salud | Texto encimado: la esfera de contactos sobre las tarjetas de atrás | Pendiente |
| W081 | Menor | Cerebro, Oficina y Salud | «Mapa del código»: no hay mapa, hay una lista en jerga y media pantalla vacía | Pendiente |
| W085 | Menor | Cerebro, Oficina y Salud | El parte de Jarvis tarda unos 9 segundos en cada pantalla con marco | Arreglado en la rama |
| W086 | Menor | Cerebro, Oficina y Salud | Cerebro y Oficina ignoran el modo claro | Pendiente |
| W087 | Menor | Cerebro, Oficina y Salud | Restos de pruebas y textos que se contradicen | Pendiente |
| W097 | Menor | Chats y ficha | «Más opciones ▾» no es un menú | Pendiente |
| W099 | Menor | Chats y ficha | Captado con seguimiento automático activo | Pendiente |
| W101 | Menor | Chats y ficha | /derivar ya no deriva: lleva a la portada de perfiles | Pendiente |
| W102 | Menor | Chats y ficha | «Abrir el chat» / «Responder» dentro del chat lleva al mismo chat | Pendiente |
| W103 | Menor | Chats y ficha | El parte de Jarvis tarda unos 10 s | Pendiente |
| W104 | Menor | Chats y ficha | Detalles de pulido | Pendiente |
| W119 | Menor | Coberturas y Autos | Avisos web: sección entera sin funcionar, con «llegan con la Etapa 2» | Pendiente |
| W120 | Menor | Coberturas y Autos | Bot IA › Más opciones: un segundo agente «Preparado» que «no responde» | Pendiente |
| W123 | Menor | Coberturas y Autos | «Contactos» de una base significa tres números distintos | Pendiente |
| W125 | Menor | Coberturas y Autos | Autos: la franja de aviso cambia de diagnóstico entre una carga y otra | Pendiente |
| W126 | Menor | Coberturas y Autos | Seguimiento: textos viejos o internos | Pendiente |
| W128 | Menor | Coberturas y Autos | Una misma pantalla con varios nombres | Pendiente |
| W129 | Menor | Coberturas y Autos | Detalle de campaña: botones que no aplican, motivo repetido y formulario desalineado | Pendiente |
| W130 | Menor | Coberturas y Autos | El primer mensaje de campaña se ve en el chat como un rótulo interno | Pendiente |
| W131 | Menor | Coberturas y Autos | «Abrir el chat» dentro del chat vuelve a cargar la misma pantalla | Pendiente |
| W132 | Menor | Coberturas y Autos | Plurales y mayúsculas | Pendiente |
| W133 | Menor | Coberturas y Autos | Restos de prueba a la vista | Pendiente |
| W134 | Menor | Coberturas y Autos | Menú Más: enlaces repetidos | Pendiente |
| W140 | Menor | Entrada, Perfiles, Resumen y Hoy | «Ver las 24 personas» de Captados lleva a la otra lista | Pendiente |
| W141 | Menor | Entrada, Perfiles, Resumen y Hoy | La esfera de Jarvis tapa texto de la caja «Captados» | Pendiente |
| W142 | Menor | Entrada, Perfiles, Resumen y Hoy | Los chips de pendientes de Perfiles no se pueden tocar | Pendiente |
| W145 | Menor | Entrada, Perfiles, Resumen y Hoy | Hoy: «Escribieron 4 de 0 contactados» | Pendiente |
| W147 | Menor | Entrada, Perfiles, Resumen y Hoy | «Atención humana» incluye a quien solo mandó una reacción o un gracias | Pendiente |
| W148 | Menor | Entrada, Perfiles, Resumen y Hoy | A 1024 las filas de las colas de Hoy quedan apretadas | Pendiente |
| W149 | Menor | Entrada, Perfiles, Resumen y Hoy | Login: sigue la lámpara y dice «PIN» | Pendiente |
| W151 | Menor | Entrada, Perfiles, Resumen y Hoy | Un ?perfil inválido muestra Jurídico sin avisar | Pendiente |
| W152 | Menor | Entrada, Perfiles, Resumen y Hoy | «Derivar» abre la ficha, y los captados de Jurídico abren otra pantalla que los demás | Pendiente |
| W162 | Menor | Jurídico | El botón flotante de Jarvis tapa texto y botones | Pendiente |
| W163 | Menor | Jurídico | Jerga técnica a la vista | Pendiente |
| W164 | Menor | Jurídico | Seguimiento promete un paso que en Jurídico no corre | Pendiente |
| W165 | Menor | Jurídico | «Derivar a estudio jurídico» no tiene a quién derivar y no lo dice | Pendiente |
| W166 | Menor | Jurídico | La misma pantalla tiene nombres distintos en menú, miga, título y pestaña | Pendiente |
| W167 | Menor | Jurídico | La planilla de la base muestra datos sensibles sin enmascarar | Pendiente |
| W168 | Menor | Jurídico | /casos-cerrados muestra «Activos › Para cerrar» | Pendiente |
| W169 | Menor | Jurídico | El buscador de Configuración solo mira títulos | Pendiente |
| W170 | Menor | Jurídico | Plurales, fechas y números sin cuidar | Pendiente |
| W171 | Menor | Jurídico | Bases repetidas sin marca y mensaje de «guardada» fijo | Pendiente |
| W172 | Menor | Jurídico | Detalle de campaña desalineado y anillos que repiten cifras | Pendiente |
| W173 | Menor | Jurídico | Un borrador tiene tres nombres | Pendiente |
| W180 | Menor | Marketing | En Citas, los 168 seguimientos soltados figuran como «pendientes» | Pendiente |
| W185 | Menor | Marketing | Tres totales de conversaciones distintos sin explicación | Pendiente |
| W186 | Menor | Marketing | «Casos cerrados» abre Chats → Activos | Pendiente |
| W189 | Menor | Marketing | Plurales mal armados con 1 | Pendiente |
| W190 | Menor | Marketing | Fechas con mayúsculas de más en Citas | Pendiente |
| W191 | Menor | Marketing | Títulos, pestañas y migas que no coinciden | Pendiente |
| W193 | Menor | Marketing | Bases: 47 tarjetas sin buscador ni agrupado | Pendiente |
| W194 | Menor | Marketing | A 1024 la tabla de Prioritarios corta la última columna | Pendiente |
| W195 | Menor | Marketing | Chats sin nombre muestran el número y mensajes automáticos como último mensaje | Pendiente |
| W199 | Menor | Velocidad (medida) | Oficina baja 1,5 MB de JS y vuelve a pedir 115 KB cada 30 s | Pendiente |
| W200 | Menor | Velocidad (medida) | Marketing › Prospectos manda 880 KB de HTML y 4.789 nodos de una vez | Pendiente |
| W201 | Menor | Velocidad (medida) | Bases pide la calidad de cada base con una consulta separada | Pendiente |
| W202 | Menor | Velocidad (medida) | Hoy, Salud y el detalle de campaña no se actualizan solos | Pendiente |
| W208 | Menor | Celular | El orbe de Jarvis tapa texto y botones | Pendiente |
| W209 | Menor | Celular | Dentro de Jarvis, las sugerencias se enciman con las tarjetas | Pendiente |
| W210 | Menor | Celular | Oficina: carteles del mapa encimados y fila de salas cortada | Pendiente |
| W212 | Menor | Celular | Detalle de campaña de 10.000 a 15.000 px de alto | Pendiente |
| W213 | Menor | Celular | Laboratorio: los campos hacen zoom en iPhone | Pendiente |
| W214 | Menor | Celular | Barra de abajo con nombres a 10,5 px y pegados | Pendiente |
| W215 | Menor | Celular | /telefono lleva siempre a /perfiles y la app instalada arranca ahí | Pendiente |
| W216 | Menor | Celular | «43 agentes en línea» junto a «0 trabajando» y «Claude: sin conectar» | Pendiente |
| W217 | Menor | Celular | El fondo se sigue moviendo con el menú «Más» abierto | Pendiente |
