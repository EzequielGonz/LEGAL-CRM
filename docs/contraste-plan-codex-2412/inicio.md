# inicio

La página 11 describe bien el problema de la portada: en el celular van primero los accesos, un encabezado grande y la columna «Depende de vos» sin tope, y el primer perfil queda entre unos 690 px (columna vacía) y 1.370 px (columna llena), estimado desde el código y sin navegador. Las cuatro cifras de «Esta semana» no abren la lista que cuentan; los avisos, «Esperan respuesta» y «N en total» sí. «Editar inicio» no existe: solo se personalizan el menú de cada perfil y el nombre, logo y color de la tarjeta. El caso de 66 contra 16, si era el de «Esperan respuesta», hoy sale de una sola lista compartida. Rutas base: /home/user/LEGAL-CRM/src y /home/user/LEGAL-CRM/ORDENES.md.

## INI-1 · confirmado

- **Plan:** El orden de la primera pantalla no es el que pide el plan (negocio activo, buscador, Jarvis, próxima acción y una urgencia): hoy es seis accesos, encabezado genérico, decisiones, selector de vista y tarjetas.
- **Evidencia:** app/inicio/page.tsx:13-17 solo redirige a /perfiles. app/perfiles/page.tsx:56 AccesosCentrales, :57-70 marca, título y párrafo, :75-78 columna de decisiones, :80 CentroTrabajo, :96 tarjetas. accesos-centrales.tsx:10-18 y la pastilla de «Resumen de todo» (Jarvis está entre los accesos). En la portada no hay buscador, negocio activo ni próxima acción.
- **Qué hacer:** En pantallas de hasta 640 px, achicar el encabezado (sin marca ni párrafo) y compactar los accesos. No sumar buscador ni «próxima acción» sin definirlos antes. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. El orden es el que dice: accesos (src/app/perfiles/page.tsx:56), encabezado (:57-70), decisiones (:75-78), selector (:80) y tarjetas (:95-97). Pero «en la portada no hay buscador» es falso: src/components/ayuda/ayuda-global.tsx:13 incluye /perfiles y :35 dibuja el botón «Buscar». En el celular ese botón queda al final de la página (src/components/ayuda/ayuda.css:53-54, position static hasta 767 px), así que en la primera pantalla no se ve. Conviene subir ese botón que ya existe y no hacer un buscador nuevo.

## INI-2 · confirmado

- **Plan:** En un celular de 390x844 el primer perfil empieza muy abajo (el plan midió unos 1.383 px).
- **Evidencia:** Estimación desde el código, no medida: margen 32 px (page.tsx:45) + accesos unos 228 px (2 columnas y 4 filas de 44 px, accesos-centrales.css, @media 520px) + encabezado unos 210 px (page.tsx:57-70) + columna de 115 a 796 px (decisiones.css:35-36, max-height 100vh - 48px) + 24 px + selector 78 px (centro-trabajo.css:7-9). Da unos 690 px con la columna vacía y 1.370 px llena. La columna va al costado recién desde 1280 px (decisiones.css:13-17).
- **Qué hacer:** Juntar el encabezado compacto (INI-1) con el tope de 3 decisiones (INI-3). La columna sigue primero en el celular, como pide la orden 29. (tamaño chico, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. Rehíce la suma con page.tsx:45 y :57-70, accesos-centrales.css:98-104, decisiones.css:35-36 y centro-trabajo.css:7-9: da unos 690 px con la columna vacía y 1.370 px llena. Si la columna no está disponible devuelve null (src/components/decisiones/columna-decisiones.tsx:21) y quedan unos 550 px. La acción no pasa su propia prueba con 6 decisiones: tres tarjetas (lista-decisiones.tsx:104-135) ocupan, según mi estimación, 700 a 800 px, casi lo mismo que el tope actual de 796 px. En el celular hace falta mostrar una sola o la columna plegada.

## INI-3 · confirmado

- **Plan:** No hay «tres prioridades y Ver todas»: se dibujan todas las decisiones, con scroll propio dentro de la página. Tampoco se ofrece retomar la última tarea cuando no hay nada urgente.
- **Evidencia:** lista-decisiones.tsx:97 recorre visibles.map sin límite; con cero muestra «Nada pendiente de tu lado». reglas.ts:345 ya ordena por gravedad. decisiones.css:35-36 fija alto máximo y overflow-y en todos los anchos. ORDENES.md:34 (orden 29) pide las decisiones a un costado con tilde o cruz.
- **Qué hacer:** Mostrar las 3 primeras y un botón «Ver todas (N)», sin scroll anidado en el celular. «Retomar última tarea» queda afuera hasta definir qué es una tarea. (tamaño chico, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. src/components/decisiones/lista-decisiones.tsx:97 recorre todo sin límite y decisiones.css:35-36 pone el scroll propio en todos los anchos. Dos correcciones: el orden por gravedad está en src/lib/decisiones/reglas.ts:335, no en :345; y la misma columna se usa en Hoy (src/app/hoy/page.tsx:47-49), así que el cambio toca dos pantallas. Al recortar hay que mantener el pase de foco, que está fijado en tests/unitarias/decisiones-dueno.test.ts:246-251, y que las decisiones que «frenan» no queden escondidas sin contarlas en «Ver todas (N)».

## INI-4 · confirmado

- **Plan:** La cifra semanal «Escribieron» no abre la lista de esas personas.
- **Evidencia:** cartera-servidor.ts:195 cuenta personasQueEscribieron desde el lunes. perfil-accesos.ts:17-18 lleva a /conversaciones?perfil=slug sin período ni grupo. cartera.ts:91-95 elige ahí el primer grupo con gente (por ejemplo «Para cerrar»).
- **Qué hacer:** Crear una lista de «Escribieron esta semana» con el mismo criterio que la cuenta (estadisticas-personas.ts:155 ya junta personas en un Set) y apuntar la cifra ahí. Solo lectura. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. El hecho es cierto: src/lib/perfil-accesos.ts:17-18 lleva a /conversaciones sin período y src/lib/cartera-servidor.ts:195 cuenta desde el lunes. La acción está mal planteada: /resultados?perfil=X&ver=respondieron&periodo=semana ya lista quién escribió en la semana (src/lib/resultados.ts:14 y :293 en adelante; src/app/resultados/page.tsx:70-77) con el mismo lunes (src/lib/hoy/periodos.ts:31-32). Queda una diferencia: la tarjeta cuenta personas distintas (supabase/migrations/0619, función personas_que_escribieron) y la lista trae una fila por conversación (supabase/migrations/0715_resultados_respondieron.sql:6), así que puede dar distinto si alguien tiene dos chats. Además el Set citado en estadisticas-personas.ts:155 es solo el respaldo; la cuenta real usa la función de la base (:140-149).

## INI-5 · confirmado

- **Plan:** «Captados» y «Derivados» de la semana abren listas de toda la historia.
- **Evidencia:** cartera-servidor.ts:196 y :198 filtran captured_at y derived_at desde el lunes. captacion/lista.ts (listarCaptados) no filtra fecha. perfil-accesos.ts:26 lleva a /contactos?etapa=derivado; consulta.ts solo conoce fecha de alta o de actividad, no de derivación.
- **Qué hacer:** Aceptar un parámetro «semana» en las dos listas (captured_at y derived_at) y mostrar el filtro aplicado con opción de quitarlo. El enlace «N en total» queda sin período. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. El hecho es cierto: cartera-servidor.ts:196 y :198 filtran por semana, src/lib/captacion/lista.ts:91-100 no filtra fecha y src/lib/contactos/consulta.ts:32-33 solo conoce actividad y alta. No hace falta agregar «semana» a esas dos listas: src/lib/resultados.ts:153-162 ya filtra captados por captured_at y derivados por derived_at, con las mismas condiciones de la cuenta y el mismo lunes (src/lib/hoy/periodos.ts:31-32). Alcanza con apuntar las cifras a /resultados?perfil=X&ver=captados/derivados&periodo=semana y actualizar tests/unitarias/perfil-accesos.test.ts, que fija los destinos de hoy. Pasa de mediano a chico.

## INI-6 · confirmado

- **Plan:** «Citas» de la semana cuenta una cosa y la Agenda muestra otra.
- **Evidencia:** cartera-servidor.ts:197 cuenta citas creadas desde el lunes (created_at), no canceladas. perfil-accesos.ts:23-24 abre la Agenda; agenda-vista.ts:26-34 y vista-citas.tsx:28 listan las que empiezan (starts_at) en la semana en curso.
- **Qué hacer:** Conservar el número y abrir una vista de «citas agendadas esta semana» (filtro por created_at). Si se prefiere contar por fecha de la cita, se cambia la cuenta y el rótulo. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. src/lib/cartera-servidor.ts:197 cuenta por created_at y sin canceladas; src/components/agenda/vista-citas.tsx:28-30 y src/lib/agenda-vista.ts:31-37 listan por starts_at. /resultados no tiene vista de citas (src/lib/resultados.ts:13-22), así que esta sí necesita una vista propia o cambiar la cuenta. El texto de ayuda de Hoy dice «agendadas esta semana» (src/lib/didactico.ts:31), lo que apoya conservar la cuenta por fecha de creación.

## INI-7 · ya_resuelto

- **Plan:** El total no coincide con la selección que abre (caso de 66 contra 16), aplicado a los avisos de la tarjeta.
- **Evidencia:** perfiles-stats.ts:100 y app/hoy/responder/page.tsx:32 usan la misma leerQuienesEsperan. «Sin derivar» abre grupo=captados (perfil-accesos.ts:39), con la misma condición que la cuenta (indicadores.ts:59); muestra 24 y ofrece «Ver los N» (vista-cartera.tsx:337-340). «N en total» abre los captados de toda la historia. El commit 847b520a sacó los topes de «Esperan respuesta». No comprobé que el 66/16 del plan sea ese mismo caso ni los números en la base.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. src/lib/perfiles-stats.ts:100 y src/app/hoy/responder/page.tsx:32 usan la misma leerQuienesEsperan. El enlace viejo iba al grupo «piden», que solo incluye a quienes pidieron una persona; se corrigió en el commit 5fee5e9a (src/lib/perfil-accesos.ts, función hrefDeAviso), que el informe no cita y que es la causa más probable del desajuste. «Sin derivar» coincide en condición (perfil-accesos.ts:39, indicadores.ts:59). No está comprobado que el 66 contra 16 sea ese caso ni los números en la base.

## INI-8 · parcial

- **Plan:** Falta la prueba permanente que exija que total, lista y perfil coincidan en las cifras de la portada.
- **Evidencia:** tests/unitarias/perfil-accesos.test.ts:4-11 solo comprueba que el enlace sea del mismo perfil y :36-38 fija los destinos actuales; no compara el filtro. No revisé si otras pruebas lo cubren para «Esperan respuesta».
- **Qué hacer:** Al arreglar INI-4 a INI-6, sumar una prueba por cifra que compare la condición de la cuenta con la de la lista. (tamaño chico, riesgo bajo, toca nada)
- **Refutador:** se sostiene. tests/unitarias/perfil-accesos.test.ts:4-11 comprueba que el enlace sea del mismo perfil y las pruebas siguientes fijan los destinos; ninguna compara la condición de la cuenta con la de la lista. Existen cifras-unicas.test.ts y cifras-metricas-esperan.test.ts, que no abrí, así que no afirmo que no haya nada para «Esperan respuesta».

## INI-9 · confirmado

- **Plan:** «Editar inicio» (fijar, ocultar, mover, restaurar, preferencias por dispositivo) no existe.
- **Evidencia:** No hay ningún control así en app/perfiles/page.tsx:56-104 ni aparece «Editar inicio» en src. Lo personalizable es el menú de cada perfil (lib/personalizacion/menu.ts:1-22, ocultar, reordenar y renombrar) y el lápiz de la tarjeta (nombre, logo y color, selector-pc.tsx:136-138).
- **Qué hacer:** No construirlo todavía: es una función nueva. Primero hacer INI-1 a INI-3. Si el dueño da el «dale»: localStorage por dispositivo, pocos módulos, flechas y «Restaurar». (tamaño grande, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. src/app/perfiles/page.tsx:56-104 no tiene ningún control de personalización. Lo que existe es el menú de cada perfil (src/lib/personalizacion/menu.ts:1-22) y el lápiz de la tarjeta (src/components/perfiles/selector-pc.tsx:136-138). Está bien dejarlo para el dueño: es grande y nuevo, y la orden 3 de ORDENES.md pide su «dale».

## INI-10 · parcial

- **Plan:** Cada tarjeta muestra captados, prioritarios, actividad reciente y una alerta.
- **Evidencia:** selector-pc.tsx:116-132 avisos (sin derivar, esperan, escribieron en 24 h, campaña, «Todo al día»), :143-179 cifras de la semana, :181-239 última base y captados. No hay un dato rotulado «prioritarios».
- **Qué hacer:** ninguna obligatoria: «esperan respuesta» ya cumple de prioridad. Si se quiere el rótulo, usar la definición que ya existe (grupo piden_persona) y no inventar otra. (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. src/components/perfiles/selector-pc.tsx:116-132 (avisos), :143-179 (semana) y :181-239 (última base y captados). No hay un dato rotulado «prioritarios».

## INI-11 · parcial

- **Plan:** Módulo «Resultados» con período, origen, hora de actualización y posibilidad de ocultarlo.
- **Evidencia:** La tarjeta dice «Esta semana» (selector-pc.tsx:145) y muestra la última base con destinatarios, respondieron y cierres sin enlace (:205-208). No hay hora de actualización, solo el aviso de datos viejos (:78). No se puede ocultar.
- **Qué hacer:** Sumar «Actualizado HH:MM» en la portada. Ocultar el módulo va junto con INI-9. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. src/components/perfiles/selector-pc.tsx:145 dice «Esta semana», :205-208 muestra los números de la base sin enlace y :78 solo avisa datos viejos. Cuidado con la acción: la hora que ya se guarda en el navegador es la del último pedido correcto (src/components/perfiles/perfil-selector.tsx:257 y :272), no la del cálculo, y los datos pueden venir de memorias de 30 y 60 segundos en el servidor. «Actualizado HH:MM» debería viajar desde el servidor con la hora del cálculo.

## INI-12 · no_comprobable

- **Plan:** Los cuatro perfiles van en el orden VITA, Automotores Kocos, Compara tu Obra Social, Kocos Marketing.
- **Evidencia:** perfiles-stats.ts:51-57 ordena por rubros.sort_order, que está en la base y no lo consulté. ORDENES.md:5 da otra prioridad: VITA, Kocos Marketing y después Compara y Automotores.
- **Qué hacer:** ninguna en el código. Si se reordena, seguir la prioridad de ORDENES.md y no la lista del plan. (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. src/lib/perfiles-stats.ts:51-57 ordena por sort_order, que vive en la base. En las migraciones del repo no encontré su valor; solo aparece en los datos de prueba de integración (tests/integracion/sql/02_referencia.sql:6), que no prueban producción. ORDENES.md:5 da otra prioridad que el plan y es la que manda.

## Lo que sumó el refutador

- Ya existe una pantalla que abre las cifras de la semana con nombre y apellido: /resultados?perfil=X&ver=captados/derivados/respondieron&periodo=semana (src/app/resultados/page.tsx:70-77; src/lib/resultados.ts:13-22 y :153-162; src/lib/hoy/periodos.ts:31-32). El informe no la menciona y propone construir filtros nuevos en INI-4 e INI-5. Con cambiar los enlaces de src/lib/perfil-accesos.ts:17-26 se resuelven captados y derivados, y casi del todo «escribieron».
- Tres avisos de la tarjeta no abren nada: «N escribieron en 24 h», «Campaña …» y las publicaciones programadas (src/components/perfiles/selector-pc.tsx:129-131). El encargo pedía revisar si cada cifra abre su lista y el resumen dice que los avisos sí lo hacen.
- En el celular la columna de decisiones va antes que los perfiles pero no reserva lugar mientras carga: el esqueleto devuelve null (src/components/decisiones/columna-decisiones.tsx:30-32; src/app/perfiles/page.tsx:75-78). Cuando llega, empuja los perfiles hacia abajo hasta unos 820 px (estimado), con riesgo de tocar otra cosa.
- INI-1 a INI-3 juntos no alcanzan la meta de los 844 px con varias decisiones: tres tarjetas ocupan casi lo mismo que el tope actual (src/components/decisiones/decisiones.css:35-36; lista-decisiones.tsx:104-135). Hay que definir para el celular una sola decisión visible o la columna plegada con el total.
