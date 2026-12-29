---
description: Contraste del plan de Codex del 23/12 con el código de main 5fee5e9a, hecho por 39 agentes de Claude el 24/12 (19 capítulos, cada uno con refutador). Qué está confirmado, qué ya estaba hecho, qué es falso y qué choca con órdenes.
actualizado: 2026-12-24
---

# Contraste del plan de Codex (23/12) con el código

Solo lectura. El plan está en `cerebro/plan-codex-2026-12-23.md`; el detalle de cada capítulo, en `docs/contraste-plan-codex-2412/`. Las etapas siguen **en pausa** hasta que el dueño dé el inicio.

## Correcciones al plan

- YA RESUELTO: el doble fallo de WhatsApp responde 503 y se reintenta (REC-1). Falta solo en Instagram y Facebook.
- YA RESUELTO: mensaje con id repetido (REC-4), aviso sin firma no activa el bot (REC-5) y un «leído» no retrocede, con un caso borde (EST-2).
- YA RESUELTO: el segundo clic dentro de una misma campaña no duplica (CAMP-7), lo incierto no se reintenta (CAMP-8) y la baja se mira justo antes de enviar (CAMP-9, sin prueba propia).
- YA RESUELTO: alternativa sin 3D en el ingreso (LIT-3) y una sola solicitud de PIN (LIT-5).
- YA RESUELTO: vista «Todas» en Chats (BAND-5, falta ampliar la búsqueda), abrir el chat antes de reprocesar (BAND-7), editor de plantilla (BAND-8), vuelta desde Incidencias y cartel de crisis (BAND-12).
- YA RESUELTO: aviso de cambio de proveedor de IA (REL-2), 7 estados de resultado (RES-3), clasificar un pedido no lo ejecuta (JAR-6), y «esperan», «sin derivar» y «N en total» abren su lista (INI-7).
- FALSO: que hoy las campañas las maneje solo el dueño. Con el rubro prendido el código arma y lanza solo (campanas-servidor.ts:249-264). Falta comprobar en la base qué rubros están prendidos.
- FALSO: que apagar la Empresa frene los envíos. No frena campañas, bot ni redes.
- INCOMPLETO: que la Oficina esté frenada solo por el gasto de USD 120,16. También figuraba apagada; confirmar en la base.
- Falla de seguridad del ingreso. Arreglada en la rama con su prueba; el detalle no se escribe acá mientras el repositorio sea público.
- FALSO: que «N cambios de código» esté en /perfiles y se vea mal por cz-card. Está en /oficina y la causa es propuesta-codigo.tsx:16-19.
- A CORREGIR: el recorte a 960 caracteres existe, pero hoy no se alcanza desde la pantalla. El corte que sí daña es el de 600 en recorrido.ts:291-292.
- A CORREGIR: Jarvis sí puede proponer lanzar campañas y cambiar límites, con confirmación; la lista de herramientas vedadas está vacía (seguridad.ts:12).
- A CORREGIR: la memoria por rubro queda aislada solo cuando hay un perfil elegido.
- A CORREGIR: las 846 pruebas incluyen algunas sobre código que ya no se usa. En esta vuelta no se corrieron.
- CHOCA CON OBJETIVO.md: la cartera «aparte» de la Empresa. El dueño pidió que trabaje con su base, sin compartir redes.
- CHOCA CON OBJETIVO.md (21/12): el selector nuevo después del PIN. La orden es que al acertar la cámara entre al panel, y /perfiles ya ofrece perfiles, Oficina y Empresa.
- CHOCA CON LO APROBADO: las paletas propuestas para Automotores y Marketing, y el orden de perfiles, que no es el de la orden 1.
- CHOCA CON LA ORDEN DEL 11/12: la bandeja de cinco grupos no existe, y Chats tiene que abrir en «Esperan tu respuesta».
- NO EXISTE EN EL CÓDIGO NI HAY PEDIDO ESCRITO: el dock y los modos Productivo e Inmersivo.
- NO COMPROBABLE sin base ni registros: 134 y 118 errores; 160, 10 y 580 contactos; 285 frenadas; 37, 21 y 12 propuestas; 0 turnos y 14 órdenes; 29 captaciones; una sola entrada de conocimiento; «se cobra cuando el comprador cierra».

### Comprobado después en la base (24/12, solo lectura)

- **Los 4 rubros tienen encendido el permiso de envíos del motor** (`empresa_arnes_rubro`, desde el 19/12 05:45) y la pausa general está levantada desde el 21/12 14:02.
- **El motor lanzó campañas solo cada día a las 9:00** del 21 al 24/12. El 24: Marketing 50 de campaña + 50 de recontacto, VITA 64 de recontacto. Coberturas quedó frenada por calidad roja de Meta y Autos por token vencido.
- Redes: las 12 políticas están pausadas (Marketing, además, habilitada pero en pausa desde el 24/12 19:57).
- La base no registró errores de SQL propios del panel en las últimas 24 h.

## Qué queda por etapa

### 0 Recuperación y laboratorio

- AIS-1/2/4 a 8: base de prueba aislada y Preview sin claves reales (necesita OK del dueño). Candado que bloquee por defecto fuera de producción y rechace la base real.
- AIS-3: las tareas programadas de la base de producción ejecutan lo que la Preview escribe (migraciones 0639, 0691 y 0705). Hace falta un reloj simulado.
- Sesión y PIN propios para la Preview (session.ts:67-71) y NAV-1: marca visible del entorno.
- AIS-9: terminar tests/laboratorio (orden base, api, compilar, panel; frenar si hay .env*.local; cubrir dns.promises). sembrar.sql ya existe.
- PRU-2: revisar y guardar 00_supabase_minimo.sql, correr integración y sumarla a los controles automáticos.
- PRU-3 a 10 y LIT-10: recorridos en navegador, reusando recorrer.cjs.
- PRU-11/12: anotar caso por caso las pruebas que miran código sin uso, sin borrarlas.
- Prueba de derivarSiFallaDeNuevo antes de tocar atención, ensayo de vuelta atrás, revisar aplicar.yml (sube solo y sin respaldo) y un solo validador de rutas internas.

### 1A Confianza operativa: WhatsApp y recepción

- REC-2: Instagram y Facebook responden 200 en el doble fallo, así que ese mensaje no se reintenta (security.ts:103, meta/route.ts:50-55, inbound.ts:95 y 108).
- EST-1: hay estados de entrega que se pierden callados y no se reaplican (delivery-status.ts:29-70, compartido con Wasender).
- EST-3: separar mensajes entrantes de estados en los cinco lugares que cuentan.
- RESC-1/2: registrar el motivo de una respuesta vacía. RESC-4: rescate sin marca de atención, audio y «sin_lectura».
- RESC-3: el acuse que hoy nunca sale depende de la decisión 4.
- BAND-7: repetir en la ruta la guardia que hoy está solo en pantalla.

### 1B Confianza operativa: campañas

- Todo con el dueño manejando las campañas y sin envíos reales.
- CAMP-11: un error de lectura cierra un contacto para siempre con un motivo falso. Hace falta límite de reintentos o estado «revisar» (también en seguimiento/motor.ts:673, 887 y 924, y segundo-intento-motor.ts:163).
- CAMP-2/4/5/10: un solo cálculo por lote de elegibles, frenados y solapados, y comparación opcional al lanzar.
- CAMP-6: reserva por teléfono entre campañas (migración, con OK).
- CAMP-1: un solo texto del tope. CAMP-9: prueba de la baja justo antes de enviar.

### 1C Confianza operativa: velocidad

- VEL-4: medir primero. VEL-11: dejar una línea de base.
- VEL-6: no repetir una consulta que venció (57014).
- VEL-5, 7, 9 y 10: tope por fuera de memoriaPerfiles y guardar resultados parciales solo unos segundos.
- Que leerRubrosActivos no guarde una lista vacía por un error (perfiles-stats.ts); completa el arreglo RUBROS de L3.
- Refrescar las métricas al derivar.

### 2 Jarvis y Oficina

- JAR-4/5 y OF-2: entender «no» y «reanudar» en clases.ts y respaldo.ts; ante la duda, decide Claude. JAR-8: campo «no tocar».
- JAR-9: herramienta de solo lectura para campañas, después del cálculo por lote de 1B.
- REL-11: el origen «bots» no entra en la restricción de claude_gasto y el gasto se carga a Gemini. Comprobar en la base; migración con OK.
- REL-9: sumar el gasto del turno en curso. REL-4, REL-8 y REL-10.
- OF-6/EMP-8: interruptor por rubro con botón. OF-7: si no se puede leer la pausa de la línea, sigue de largo (linea-servidor.ts:165-167).
- OF-8: reservar la orden antes de ejecutarla y un solo disparador. OF-1 y OF-10.
- Hacer cumplir la orden 32: hay cambio y vuelta atrás automáticos de versión del bot (bot-servidor.ts:91-119 y 157-199).
- CER-4/5/6/7/9: correcciones con motivo, vigencia, fuente y fecha. Primero la migración, con OK.

### 3 Ingreso e inicio

- INI-1/2/3: encabezado compacto y una sola decisión visible, o columna plegada en celular, reservando su lugar.
- INI-6: vista de citas de la semana. INI-8: prueba de que cuenta y lista coinciden. INI-9: «Editar inicio». INI-11: hora desde el servidor.
- HOY-3/4/6/7/8/9: comparación y series con día completo, límite superior y «sin dato» en vez de cero.
- NAV-5: menú a medida en Ctrl+K sin perder lo oculto.
- NAV-11: archivar las páginas de /telefono sin tocar la dirección ni el manifiesto, y montar PwaRegister.

### 4 Atención

- BAND-1/2/4: bandeja de trabajo reusando /hoy/responder. BAND-10b: elegir quién sigue el chat. BAND-11.
- NAV-8: guardar el borrador, cuidando el doble envío.
- RES-1: botón directo de resultado. RES-2: unificar destinatarios. RES-9: reasignar. RES-5: cobro (decisión 3).
- RES-4: evidencia y fecha del resultado, también desde Jarvis. La fecha de venta hoy se pisa (captacion/index.ts:285-288).
- RES-7: hay tres cuentas distintas de venta en Marketing. Revisar la posible doble aprobación de presupuestos.

### 5 Identidades

- IDEN-1/2: muestra de una sola pantalla antes de extender (decisión 5).
- Colores de marca en /resumen.
- IDEN-4/5/6: tarjeta y botón únicos, y textos accionables de 12 px.
- VP-7, IDEN-8 e IDEN-9.

### 6 Mundo inmersivo

- CSS-7: segunda pasada de estilos de /cerebro (16 clases más, con cz-link y cz-ens-acc--col).
- CER-3: regenerar el mapa y comparar la huella del contenido, no el número de versión.

### 7 Aprendizaje

- EMP-9: usar aprenderDelRubro y guardar el resultado por cargo, como propuesta y sin tocar el entrenamiento.
- CER-11: unir cada pieza con la consulta que trajo, desde content_results y el dato de origen de Meta.

### 8 Empresa

- EMP-1/2/4/5: líneas, redes, cola y topes propios.
- EMP-10: costo por cierre y gasto de Meta.
- EMP-11: modo ensayo sin la vigilancia de cambios de bot.
- EMP-12: director sustituto.

## Decisiones del dueño

1. Prueba separada de lo real: ¿das el OK para crear una base de prueba con datos inventados (primero una opción gratis) y sacar de la Preview de Vercel las claves reales? Sin eso la etapa 0 no se completa; mientras tanto se usa el laboratorio local.
2. Envíos de la Empresa: el 20/12 dijiste «sigue», pero el plan del 23/12 dice que las campañas las manejás vos. ¿Cuál vale hoy? ¿Y el botón «apagar Empresa» tiene que frenar también campañas, bot y redes?
3. Cobro: ¿se cobra cuando el comprador concreta el cierre, y querés registrar importes en el panel? Reemplazaría la regla actual de ventas «sin monto» (02-ordenes-vigentes.md:216).
4. Cuando la IA falla dos veces: ¿sale el aviso automático «te contacta un asesor»? Hoy no sale nunca. Y en Marketing, ¿un presupuesto listo puede salir y volver a prender el bot aunque una persona ya tenga el chat (regla del 21/10)?
5. Diseño: ¿una sola guía con el color de marca solo en logo e insignia (orden 34), o las cuatro identidades que propone Codex? Propuesta: una muestra de Hoy en los cuatro estilos, sin publicar, para que elijas.

## Arreglos chicos (lotes)

- **L1 Ingreso (va primero: incluye una falla de seguridad)**: LIT-6 (falla de seguridad del ingreso); LIT-4 (En el formulario plano el foco no vuelve al campo después de un PIN equivocado.); LIT-7/8 («Ingresar» e «Ingresando…» desbordan el botón en pantallas táctiles.)
- **L2 Hoy, estado verdadero**: HOY-A (Dice «Todo en orden. La línea y las campañas andan bien» sin haber comprobado Salud o la línea, o con una campaña en rojo.); HOY-B (Una falla de lectura se muestra como «Ninguna campaña activa» o «Sin línea de WhatsApp».); HOY-C (Un cero falso de captados de más de 24 h baja la urgencia de «Derivar».); HOY-10 («Lo demás de la pantalla sí se leyó» se repite y puede ser falso.); HOY-11 (Los enlaces de grupo quedan escondidos en «Ver más».)
- **L3 Perfiles, datos honestos**: VEL-8 (Una lectura fallida se ve como cero, «Todo al día» o «Todavía no hay bases cargadas».); VEL-2 (Los pedidos de actualización se encimen y una respuesta vieja puede pisar a una nueva.); RUBROS (Si la respuesta trae la lista de perfiles vacía desaparecen las cuatro tarjetas.); ESQ (No se puede entrar a un perfil hasta que terminan de cargar las cifras.); INI-5/INI-4 (Las cifras de «Esta semana» abren listas de toda la historia.); VP-6 (Insignias desparejas en la tarjeta.); VP-DIALOGO (En modo oscuro el velo de «Editar perfil» aclara el fondo.)
- **L4 Estilos base y acento**: HOY-1 (Círculos «?» enormes en Hoy.); IDEN-10 (El color propio del perfil se vuelve ilegible en modo oscuro (contrastes informados: 3,94, 2,23 y 3,22 a 1).)
- **L5 Botones y modo oscuro**: VP-5/HOY-2 («Lo resuelvo yo» se parte en tres renglones.); VP-1 (Caja gris clara con rótulos flojos en «cambios de código esperan tu permiso» (está en /oficina, no en /perfiles).); VP-REDES («Cambiar» casi no se lee sobre la foto y el velo de Jarvis sale invertido.)
- **L6 Cerebro, estilos**: CSS-4 (La barra del Cerebro perdió su estructura y los botones no se leen en modo claro (1,1 a 1).); CSS-5/6 (Buscador sin borde, foco de teclado invisible y resultados sin fondo.); CSS-8 (La nota de archivo dice que esos estilos «solo los usaba el anillo», y no es cierto.)
- **L7 Cerebro, datos**: CER-1 (Aparece «sin dato» y no queda rastro de por qué.); CER-2 (Un cero real se muestra como «sin dato».); CER-VIVO (La actualización de cada minuto reemplaza datos buenos por vacíos.); RES-10 (Una venta con la derivación deshecha sigue contando en la Oficina.)
- **L8 Traspasos a Jarvis y Oficina**: JAR-2 («Abrir en Jarvis» puede borrar la frase «No ejecutes nada hasta que yo te lo confirme».); JAR-1 (Los borradores largos se cortarían a 960 sin aviso (prevención: hoy la pantalla no llega a ese largo).); JAR-3 (Un borrador para la Oficina pisa el de Jarvis.)
- **L9 Chat de Jarvis**: JAR-7 (Los pedidos largos se cortan sin aviso.); JAR-LISTO (Jarvis dice «Listo.» cuando el modelo no devolvió texto.); REL-7 (Un pedido de cambio de código puede quedar duplicado si entra el modelo de respaldo.)
- **L10 Navegación**: NAV-4/2 (En celular «Más» no muestra Cerebro, Claude, Oficina, modo oscuro ni Salir.); NAV-6 («Volver» desde un resultado de búsqueda pierde el lugar.); NAV-10 (/redes/whatsapp duplica /redes/perfiles.); NAV-9 (Las direcciones viejas de teléfono pierden el perfil o la sección.); IDEN-7 (Los botones de recorrido y Buscar miden 32 px.)
- **L11 Detalle de campaña, solo lectura**: CAMP-3 (La pantalla le atribuye a Meta frenos que puso el propio panel y mezcla todo en «Fallidos».); CAMP-3b (Toda detención dice «Pidió la baja» y «Con envío» suma gente a la que nunca le salió nada.); NAV-6b (El detalle no vuelve a la pantalla de origen.)
- **L12 Chats y ficha**: IDEN-3 (La ficha no dice si el caso es Civil o Penal.); BAND-3 (La fila no muestra por qué espera el chat.); BAND-5 (El buscador solo busca dentro de «Esperan tu respuesta».); BAND-10a (No se avisa qué pasa con el asistente al mandar una plantilla.); RES-8 (Un captado se ve como «Cerrado (ganado)».); RES-HIST (El historial no muestra a quién se derivó, la fuente ni el motivo.); RES-FORM (Al corregir un resultado se pierde la nota anterior.); RES-LLAMADA («Llamada hecha» sigue apareciendo después de deshacer la derivación.)
- **L13 Empresa, textos verdaderos**: EMP-7 («Empresa apagada» hace creer que se frenan los envíos.); OF-BOTON («Correr un turno ahora» corre la rutina completa, incluidas campañas y recontactos en los rubros prendidos.)
- **L14 Resolver acá, dentro de Hoy**: RS (En /hoy la lista «Resolver acá» se abriría sin estilos (visto por código, falta verlo en pantalla).)

## Lo que nadie miró

- Base de producción: interruptores por rubro, content_policies, topes, restricción de claude_gasto, tareas programadas activas, piezas «lista», versiones candidatas del bot y colores propios guardados.
- Registros y variables de Vercel de hoy. Los datos disponibles son del 21/12 y del 22/11. Falta buscar las marcas «[cerebro/bitacora]» y «[oficina/leer]».
- No se corrió ninguna prueba, compilación ni control de tipos, y no se vio ninguna pantalla real. Los arreglos visuales salen de leer código o de maquetas. Falta celular real, zoom al 200 % y lector de pantalla.
- Los discos C y D de la PC, las once copias de trabajo y lo que Codex y OpenCode tengan sin subir. No se consultó a ninguno de los dos para esta matriz.
- tests/laboratorio y los cambios de 00_supabase_minimo.sql: son de otro proceso, están sin guardar en git y siguen cambiando. No se ejecutaron ni se revisaron a fondo.
- Citas y su relación con la pausa general, cifras-metricas-esperan.test.ts y los otros tres validadores de rutas.
- Jarvis, Oficina, Laboratorio, Agenda, Redes, Ajustes y Presupuestos no tuvieron revisión visual propia. Las páginas 28 y 29 del plan quedaron sin informe.
- El doble envío entre campañas y pasarse del tope se dedujeron leyendo; no se reprodujeron.
- De los 14 lotes se comprobó que existen todos los archivos citados (salvo los marcados como nuevos) y que no se repiten entre lotes. No todas las líneas citadas se releyeron: las de Cerebro, Oficina, Jarvis, Navegación, Campañas y Ficha vienen de los informes ya revisados.

## Barrido de OpenCode (modelos gratis, 24/12)

37 de 633 tareas antes de agotar el cupo gratis; 18 marcas, auditadas por Claude contra el código:

- **Reales, chicas, para la etapa 2 (tocan pantallas de bots):** una lectura fallida se ve como vacía en `src/app/api/agentes/asignaciones/route.ts:30` y `ajuste/route.ts:22`, y como «base» o «apagado» en `resumen/route.ts:29-31`.
- **Falsa:** la pestaña activa de `prospectos/page.tsx:162`; `panel-base.css` ya corrige `bg-slate-900` en modo oscuro.
- **Sin confirmar:** 9 recortes de texto en rutas de API. Donde se miró, la pantalla ya limita la caja al mismo largo, así que no se llega al recorte.
- **Menores:** 3 fallas que no dejan registro (`resumen/route.ts:24` y `:27`, `_comun.ts:56`).

