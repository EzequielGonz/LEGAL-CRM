# navegacion

La página 12 ya está en buena parte construida (lateral plegable, barra de celular, búsqueda por perfil), pero no existen dock ni modos Productivo/Inmersivo, y ninguno de los dos figura en ORDENES.md ni en OBJETIVO.md. Fallas chicas reales: se pierde el texto sin enviar al salir del chat, «Volver» desde un resultado de búsqueda no regresa a donde estabas, y en el celular «Más» no muestra Cerebro, Claude, Oficina, modo oscuro ni Salir. Huérfanas: las 4 páginas /telefono (inalcanzables por redirección), /diseno-muestra y /redes/whatsapp (duplica /redes/perfiles). Dos propuestas chocan con decisiones ya tomadas: Jarvis en la barra superior y Salud fuera del lateral. Verifiqué solo leyendo código (Bash), sin navegador ni pruebas, así que teclado del celular y alcance del pulgar quedan sin comprobar.

## NAV-1 · parcial

- **Plan:** Barra superior con negocio y entorno activos, búsqueda, Jarvis y acción principal del contexto.
- **Evidencia:** src/components/perfiles/encabezado-panel.tsx:43-79 muestra perfil / sección, fecha, «Ver cómo se usa» y «Buscar». No hay indicador de entorno ni acción principal. src/app/panel-base.css:686-690: la barra solo se ve desde 1024 px. Jarvis se sacó de ahí a pedido del dueño el 11/12 (encabezado-panel.tsx:80-81).
- **Qué hacer:** Sumar solo una marca de entorno cuando no sea producción (la Preview comparte base y líneas), pasada desde el servidor por MarcoPerfil, también en la barra del celular. No volver a poner Jarvis arriba. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Se confirma: encabezado-panel.tsx:43-79 muestra perfil, sección, fecha, «Ver cómo se usa» y «Buscar», y el comentario de :80-81 registra que Jarvis salió de ahí por pedido del dueño. VERCEL_ENV solo aparece en código de servidor (webhook-url.ts:27, avisos-meta.ts:174, rutas/comprobar.ts:63), así que no hay marca de entorno en pantalla. Matiz: en el celular el nombre, Buscar y Salud ya están arriba (menu-perfil.tsx:158-185). La acción es viable porque MarcoPerfil corre en el servidor (marco-perfil.tsx:27). Alcance: /perfiles, /oficina, /cerebro, /claude y /resumen no usan ese marco en su página, así que ahí la marca no saldría.

## NAV-2 · parcial

- **Plan:** Lateral plegable con siete familias (Inicio, Conversaciones, Contactos, Campañas, Agenda, Resultados, Oficina); Salud y técnica aparecen al necesitarlas.
- **Evidencia:** El plegado ya existe (menu-perfil.tsx:65-90, lib/menu-plegado.ts). Hoy son Hoy, Chats, Contactos, Campañas, Resultados y Salud (src/lib/menu.ts:194-200) más «Más» (:202-206). Agenda es la pestaña «Citas» (:128). Oficina no está en el lateral ni en «Más» (menu-mas.tsx:40-45): se llega por Ctrl+K (paleta-busqueda.ts:98), G O o /perfiles. Salud está en el menú por pedido del dueño del 11/12 (menu.ts:199).
- **Qué hacer:** Sumar el enlace «Oficina» en los accesos de «Más». No mover Salud. Subir Agenda u Oficina al lateral, solo si el dueño lo pide. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Se confirma: secciones en menu.ts:194-206, Citas como pestaña de Contactos en :124-128 y Salud en el menú por pedido del dueño en :199. Oficina no está en «Más»: extras solo tiene /asistente y /perfiles (menu-mas.tsx:40-45). Se llega por Ctrl+K (paleta-busqueda.ts:98), por G O (atajos.ts:81) y por las pastillas de /perfiles (accesos-centrales.tsx:14). Sumar un enlace en «Más» no choca con ninguna orden que haya encontrado. Mover Salud sí chocaría.

## NAV-3 · falso

- **Plan:** Dock con favoritos elegidos (máximo cuatro) y tareas recientes, ocultable y sin duplicar el menú.
- **Evidencia:** No hay dock, favoritos ni recientes en src/ (búsqueda de «dock/favorit/fijad»: solo chats fijados de Claude y los docks de la ciudad 3D). Lo más parecido es el menú a medida por perfil: renombrar, ocultar y reordenar (src/lib/personalizacion/menu.ts:1-23). No encontré el pedido en ORDENES.md ni en cerebro/OBJETIVO.md.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. Se confirma que no hay dock ni favoritos elegidos. Corrección: decir que no hay «recientes» es inexacto. La pantalla de Claude tiene «Seguí donde lo dejaste», con lo último de la bitácora (inicio-claude.tsx:68, usado en app/claude/page.tsx:29-30), y /perfiles tiene «Actividad reciente» por negocio (centro-trabajo.tsx:252). Son de solo esas pantallas, no un dock. No hacer nada sin pedido del dueño es correcto.

## NAV-4 · parcial

- **Plan:** Celular: Inicio, Chats, acción contextual y Más; el teclado no tapa Enviar y el pulgar alcanza Volver.
- **Evidencia:** Hoy la barra es Hoy, Chats, Contactos, Campañas y «Más» (src/lib/menu.ts barraCelular; fijado en cerebro/diseno-panel.md:109). Cerebro, Claude, modo oscuro y Salir viven solo en el lateral, oculto en celular (menu-perfil.tsx:278-297); la hoja «Más» (menu-mas.tsx:40-115) no los tiene, ni a Oficina. Salir queda en /perfiles (app/perfiles/page.tsx:103). Teclado y pulgar no se pueden comprobar sin un equipo.
- **Qué hacer:** Mantener los cuatro destinos (la acción contextual contradice la guía). Agregar en «Más», solo para celular, Cerebro, Claude, Oficina, Modo oscuro y Salir. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. La barra (menu.ts:211-238) está fijada por prueba (atajos-y-barra-celular.test.ts:12-19), y la hoja «Más» no tiene esos accesos (menu-mas.tsx:40-45). Pero es falso que «vivan solo en el lateral»: en el celular la lupa (menu-perfil.tsx:165) abre Cerebro, Claude, Oficina y el cambio de modo (paleta-busqueda.ts:94-98 y :114). Además, «Más» > «Cambiar de perfil» lleva a /perfiles, que tiene Cerebro, Claude y Oficina (accesos-centrales.tsx:9-17) y Salir (perfiles/page.tsx:103). Es una mejora de comodidad, no una falta de acceso. Para mostrarlo solo en celular ya existe .mas-tarjeta--celular (panel-base.css:4227).

## NAV-5 · ya_resuelto

- **Plan:** Búsqueda global de personas, pantallas, acciones y ayuda por perfil; buscar no ejecuta.
- **Evidencia:** Ctrl+K filtra contactos, chats y campañas por rubro y área en la base y de nuevo al responder (app/api/buscar/route.ts:35-58; lib/paleta-busqueda.ts:187-215). Las acciones solo abren Jarvis, el tutorial o cambian el color (components/ayuda/paleta-busqueda.tsx:121-133). Detalle pendiente: las pantallas salen del menú de fábrica y no del menú a medida (paleta-busqueda.ts:121).
- **Qué hacer:** Pasarle a itemsLocales el menú a medida del perfil, para que respete nombres y secciones ocultas. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** NO se sostiene como estaba. El filtro por rubro se sostiene: /api/buscar exige sesión y perfil (route.ts:20-24), filtra contactos por rubro (:35) y vuelve a filtrar al responder (paleta-busqueda.ts:187-216). Pero no está «ya resuelto» si queda un arreglo, y la acción tal cual tiene un efecto malo: pantallasDelMenu saltea las secciones ocultas (paleta-busqueda.ts:71). Con el menú a medida, lo oculto desaparecería también de Ctrl+K y solo abriría escribiendo la dirección (menu.ts:65). Además, la paleta se monta en el layout raíz (layout.tsx:80, ayuda-global.tsx:29) y el menú a medida se lee dentro de MarcoPerfil (marco-perfil.tsx:36): falta un canal para pasárselo, no es solo un parámetro. Conviene aplicar nombres y orden, y dejar las ocultas encontrables.

## NAV-6 · parcial

- **Plan:** La búsqueda lleva directo al elemento y el detalle vuelve al mismo lugar.
- **Evidencia:** Lleva directo, pero sin ?volver=: los enlaces se arman pelados (paleta-busqueda.ts:195 y :205) y se abren con router.push(r.href) (components/ayuda/paleta-busqueda.tsx:141). La ficha de Jurídico vuelve entonces a la lista (app/(dashboard)/prospectos/[id]/page.tsx:51).
- **Qué hacer:** Al elegir contacto, chat o campaña, envolver el enlace con conVolver(href, ruta actual). (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Los enlaces salen sin ?volver= (paleta-busqueda.ts:195 y :205; componente :141), y en la ficha de Jurídico el texto de respaldo fija el destino en /prospectos (prospectos/[id]/page.tsx:51 con enlaces-navegacion.tsx:54). Corrección de alcance: en los otros tres perfiles la ficha no pasa textoRespaldo (ficha/[id]/page.tsx:45), y EnlaceVolver ya vuelve atrás con router.back() (enlaces-navegacion.tsx:53-60). La falla queda en la ficha de Jurídico y en los chats: sin volver muestran «Volver a la lista», y solo en pantallas chicas (inbox/[id]/page.tsx:55, hilo-chat.tsx:52). conVolver sirve para contactos y chats; en campañas no haría nada, porque el detalle no lee volver y usa backHref fijo (campanas/[id]/page.tsx:9 y :18; campaign-detail-view.tsx:151).

## NAV-7 · falso

- **Plan:** Dos modos, Productivo e Inmersivo, sobre el mismo trabajo (¿existe algo parecido hoy?).
- **Evidencia:** No existen. Lo parecido: modo oscuro/claro (src/lib/modo.ts:1-7), «Más opciones» simple/avanzado, que se vuelve a plegar en cada pantalla (components/nivel/nivel.tsx:25-33), y el modo tutorial. El plan los da como acuerdo (página 3), pero no están en ORDENES.md ni en cerebro/OBJETIVO.md.
- **Qué hacer:** ninguna hasta que el dueño lo confirme. Si se hace, que sea un atributo en <html> como data-modo, sin volver a montar la pantalla. (tamaño ninguno, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. No existen los dos modos. lib/modo.ts:1-6 es claro/oscuro. nivel.tsx:26-31 es «Más opciones», y :9-14 aclara que el selector Simple/Avanzado se reemplazó el 18/10. El plan los da como acuerdo (plan-codex-2026-12-23.md:65-69), pero no encontré el pedido en ORDENES.md, OBJETIVO.md, DUENO.md ni AHORA.md. Antecedente para contarle al dueño: ya hubo una capa inmersiva (biblioteca/analisis-2026-11-21/F-ramas-y-pr.md:73) y su inmersivo.css se borró en el rediseño (chats/cowork/cowork-e-chat4.md:181). Corresponde esperar su confirmación.

## NAV-8 · parcial

- **Plan:** Prueba de la página 12: abrir un prioritario, ir a la ficha, volver; queda la misma persona y el texto sin enviar intacto.
- **Evidencia:** «Ver ficha» abre al lado en la misma pantalla (components/inbox/conversation-thread.tsx:273-294) y ahí el texto se conserva. Pero el borrador es solo memoria del componente (:109, useState) y se pierde al salir del chat o recargar.
- **Qué hacer:** Guardar el borrador en sessionStorage por id de conversación y borrarlo al enviar. No cambia la lógica de envío. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Se confirma: «Ver ficha» abre en la misma pantalla (conversation-thread.tsx:274-296) y el borrador es useState (:109), sin guardado. Ya hay un antecedente del patrón en creador-guiado.tsx:52, :67 y :114. Tres cuidados que el informe no dice: 1) hay que limpiar en todos los caminos que hoy vacían el texto (:167, :200, :212), incluido «enviado_sin_registro»; 2) ante un fallo dudoso el texto queda con el aviso de no mandarlo dos veces (:206, :221), y si se restaura más tarde sin ese aviso puede inducir un doble envío, así que hay que guardar también la duda o no restaurar; 3) el adjunto no se puede conservar así. El componente también se usa en panel/marketing/lead/[id]/page.tsx:167.

## NAV-9 · parcial

- **Plan:** Los enlaces antiguos transfieren el contexto a la vista nueva.
- **Evidencia:** Conservan perfil o filtro: /revision (app/revision/page.tsx:13), /recuperar, /laboratorio, /biblioteca-agentes, /comparacion-agentes y /casos-cerrados. Lo pierden: /telefono/:path* manda a /perfiles (next.config.mjs:78-79), igual que /derivar (app/derivar/page.tsx:17).
- **Qué hacer:** Redirigir /telefono/<perfil>/clientes a /contactos?perfil=<perfil> y campana y estadisticas a las del mismo perfil. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. La evidencia es correcta (next.config.mjs:78-79; derivar/page.tsx:17), y /inicio también manda a /perfiles (inicio/page.tsx:16). La acción está mal en un punto: /telefono/<perfil>/clientes era «Clientes cerrados» y listaba captados, por defecto los no derivados (telefono/[slug]/clientes/page.tsx:36, :46-49 y :63), mientras que /contactos abre en «Esperan a una persona» (menu.ts:124-126). El equivalente es /conversaciones?perfil=<perfil>&grupo=captados, el valor por defecto de destinoDeCasosViejos (cartera.ts:166-167). Las reglas nuevas van antes de /telefono/:path*. /telefono a secas tiene que seguir yendo a /perfiles: es el inicio de la app instalada (public/manifest.webmanifest:6-7).

## NAV-10 · confirmado

- **Plan:** Accesos duplicados.
- **Evidencia:** 1) /redes/whatsapp y /redes/perfiles montan el mismo PerfilesWhatsApp (app/redes/whatsapp/page.tsx:20; app/redes/perfiles/page.tsx:30). 2) «Cambiar de perfil» en el logo, el pie y «Más» (menu-perfil.tsx:222 y :295; menu-mas.tsx:44). 3) Tutorial/recorrido en la barra superior (encabezado-panel.tsx:55-64), el pie (menu-perfil.tsx:293), «Más» (menu-mas.tsx:108) y Ctrl+K (paleta-busqueda.ts:110-114). 4) Dentro de Chats hay dos listas, «Chats» y «Activos» (menu.ts:109-112), decisión del 11/12.
- **Qué hacer:** Redirigir /redes/whatsapp a /redes/perfiles conservando ?perfil=. En computadora, sacar el «Cambiar de perfil» repetido de «Más». El resto queda. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Los duplicados existen: redes/whatsapp/page.tsx:20 y redes/perfiles/page.tsx:30 montan PerfilesWhatsApp; «Cambiar de perfil» está en menu-perfil.tsx:222 y :294-296 y en menu-mas.tsx:44. Cuidados: al redirigir hay que conservar la entrada oculta de menu.ts:170, porque menu-y-marca.test.ts:61 la exige y tutorial/reglas.ts:43 la contempla. Sacar «Cambiar de perfil» de «Más» solo desde 1024 px, porque en el celular el lateral no se ve (menu-perfil.tsx:220). El punto 3 mezcla cosas distintas: ver el recorrido de una pantalla no es lo mismo que prender el modo tutorial (paleta-busqueda.ts:111-112).

## NAV-11 · confirmado

- **Plan:** Pantallas huérfanas reales.
- **Evidencia:** a) app/telefono/** (4 páginas) es inalcanzable: next.config.mjs:78-79 redirige todo a /perfiles. b) /diseno-muestra solo se enlaza a sí misma (app/diseno-muestra/contenido.tsx:66-67). c) /redes/whatsapp es pestaña oculta sin enlaces (lib/menu.ts:170). Además components/claude/modos-claude.tsx y menu-mas-claude.tsx no los importa nadie (app/claude/page.tsx:25). No son huérfanas sino redirecciones a propósito: /derivar, /revision, /inicio, /claude-code, /casos-cerrados, /biblioteca-agentes y /comparacion-agentes.
- **Qué hacer:** Sin borrar nada: archivar app/telefono/** en src/archivo (dejando los componentes que usa Ajustes) y dejar /diseno-muestra como muestra interna. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Se confirma: las 4 páginas de app/telefono no se pueden abrir por next.config.mjs:78-79; diseno-muestra solo se enlaza a sí misma (contenido.tsx:66-67); /redes/whatsapp está oculta (menu.ts:170); modos-claude.tsx y menu-mas-claude.tsx no tienen quien los importe. /laboratorio y /resumen no son huérfanas: accesos-centrales.tsx:15 y :38, montado en perfiles/page.tsx:56. Falta decir que la dirección /telefono sigue viva aunque sus páginas no: es id y start_url de la app instalada (manifest.webmanifest:6-7) y destino por defecto de los avisos (sw.js:49 y :56). Al archivar: no tocar esa redirección ni el id del manifiesto, mantener push-controls (configuracion/push-settings-section.tsx:2) y @/lib/telefono (linea-unica-juridico.test.ts:86), y ubicar PwaRegister, montado solo en telefono/layout.tsx:26.

## Fuera del plan

- No encontré nada grave. Lo que sigue es menor y el plan no lo nombra.
- El registro del service worker de la app instalable quedó en una pantalla inalcanzable (src/app/telefono/layout.tsx:26 con next.config.mjs:78-79). Hoy solo se registra si se activan los avisos en Ajustes (src/components/telefono/push-controls.tsx:117), así que la página sin conexión no queda disponible para el resto. Si se archiva /telefono, conviene montar PwaRegister en el marco del perfil.
- El perfil muestra un texto viejo de «todavía no tiene su motor de leads y su bot» para cualquier rubro sin carpeta propia (src/app/panel/[slug]/page.tsx:36-50). Hoy los cuatro perfiles no llegan ahí.

## Lo que sumó el refutador

- La dirección /telefono sigue en uso y el informe no lo nombra: es id y start_url de la app instalable (public/manifest.webmanifest:6-7, enlazado en src/app/layout.tsx:47) y destino por defecto al tocar un aviso (public/sw.js:49 y :56). Hoy funciona solo por la redirección de next.config.mjs:78. Si alguien la saca al archivar las páginas, la app instalada abre en un 404. Conviene no cambiar el id del manifiesto, porque el navegador puede tomarla como otra app.
- El detalle de campaña no conserva el origen: la página solo lee pagina y estado (src/app/(dashboard)/campanas/[id]/page.tsx:9) y el enlace de regreso va siempre a backHref (src/components/campanas/campaign-detail-view.tsx:151). El criterio «el detalle vuelve al mismo lugar» no se cumple en campañas, y el arreglo propuesto en NAV-6 no lo resuelve.
- Queda código muerto atado a /telefono: la rama modo === "telefono" de src/components/perfiles/perfil-selector.tsx:97, :101, :372 y :400-405 solo se usa desde src/app/telefono/page.tsx:4. Fuera de esa pantalla, src/app/perfiles/page.tsx:5 importa de ahí solo el tipo MarcaTarjeta, y selector-pc.tsx:21 reutiliza otras piezas del archivo: si se archiva /telefono, hay que separar esas piezas y no mover el archivo entero.
