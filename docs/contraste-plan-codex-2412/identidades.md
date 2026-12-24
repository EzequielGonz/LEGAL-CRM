# identidades

Hoy no hay cuatro identidades: hay un solo diseño y una sola tipografía, y cambian el logo, el nombre, el acento (gold-*) y en modo claro los tonos oscuros; dentro del marco del panel el dorado de las acciones y las superficies son iguales para los cuatro. La parte de «cuatro identidades» choca con la guía vigente (cerebro/diseno-panel.md:38) y con dos paletas de marca aprobadas, así que no la aplicaría como está. Hay una sola hoja global, pero conviven unas 36 hojas más, varios juegos de tokens, dos bibliotecas (ui y premium) y tres estilos de botón. El texto de 12 px está muy extendido, aunque no encontré ningún tamaño literal por debajo de 12. No corrí pruebas ni abrí el navegador: el zoom al 200 % y la prueba de reconocimiento quedan sin comprobar.

## IDEN-1 · parcial

- **Plan:** Cuatro identidades en el interior del panel: el negocio se reconoce enseguida y la tipografía y los materiales orientan sin mover las acciones
- **Evidencia:** src/lib/marca.ts:35-75 da logo, nombre, paleta y acento por perfil; marco-perfil.tsx:48 usa el mismo marco con data-tema; layout.tsx:2,5,49 carga la misma tipografía y modo para todos; panel-base.css:2052-2147 en oscuro los slate son iguales y solo cambia el gold; panel-base.css:5935-5998 y 6028-6038 fijan --e-oro y superficies sin importar el perfil. Cambiar acciones de lugar no hace falta: ya es el mismo esqueleto.
- **Qué hacer:** No sumar tipografías ni materiales por negocio (orden 34 «una tipografía»; diseno-panel.md:38 deja el color solo en chip, logo o insignia). Si se quiere más reconocimiento, reforzar la insignia y el nombre en el encabezado. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. El hecho está bien. marca.ts:35-75 da logo, nombre y acento por perfil; marco-perfil.tsx:48 usa un solo marco con data-tema; panel-base.css:2052-2147 repite el mismo slate en los cuatro y solo cambia gold; panel-base.css:5935-5998 y 6028-6038 fijan --e-oro y las superficies. El rechazo también tiene respaldo: orden 34 pide «una tipografía» (ORDENES.md:39), y la guía limita el color del rubro a chip, logo o insignia (diseno-panel.md:38) y anota «Tipografías mezcladas» entre lo rechazado (diseno-panel.md:119). Falla decide_dueno:false: el plan pide que la tipografía y los materiales orienten (plan-codex:369-373) y el dueño pidió ahora respetar el nivel de diseño que indica Codex. Son dos fuentes que él avala y se contradicen: hay que preguntarle.

## IDEN-2 · falso

- **Plan:** Paletas propuestas: VITA azul tinta, bronce y papel; Automotores grafito, rojo y aluminio; Coberturas verde, menta y marfil; Marketing índigo, violeta y ámbar
- **Evidencia:** Como descripción de hoy no es cierto en dos negocios: marca.ts:60 Automotores es azul (#2078CF) y marca.ts:69 Marketing es naranja (#FC6E20); las dos paletas están aprobadas en cerebro/01-negocio-y-marcas.md:93 y :111. VITA (navy y dorado) y Coberturas (verdes) sí se parecen. Aparte, hay otro juego de acentos por rubro (--pm-ac-*, panel-base.css:3316-3319: lila, turquesa, ámbar y rosa) que no coincide con marca.ts.
- **Qué hacer:** No cambiar paletas. Aparte, apuntar --pm-ac-* al acento de marca.ts en lo que se toque (la prueba premium-paleta exige que rubros.ts y el CSS coincidan). (tamaño chico, riesgo medio, toca solo_pantalla)
- **Refutador:** NO se sostiene como estaba. Los colores actuales están bien citados (marca.ts:60 y :69; 01-negocio-y-marcas.md:93 y :111), pero el plan los presenta como «Propuestas iniciales» (plan-codex:352), no como el estado de hoy, así que «falso» confunde. La acción además rompe la prueba que cita. premium-paleta.test.ts:39 exige 4,5:1 y :42 exige 7:1 contra #0B0D12. Calculado, el azul #2078CF da 4,3 y falla las dos; el naranja #FC6E20 da 6,84 y falla la segunda. El desajuste tampoco se ve dentro del panel: panel-base.css:4087-4090 ya lleva .pp .pm-rubro-* a --d-acento. Solo se nota fuera de .pp, por ejemplo en /resumen (resumen-vivo.tsx:141, resumen.css:25 y :27, resumen/page.tsx:32). Si se corrige, que sea ahí, con un tono claro de cada marca que pase la prueba.

## IDEN-3 · parcial

- **Plan:** Civil y Penal comparten canales y cada ficha muestra el área
- **Evidencia:** La ficha /ficha/[id] muestra «Ficha · rubro» y el nombre, sin Civil ni Penal (src/app/ficha/[id]/page.tsx:38-43); en ficha-section.tsx:121 el área solo entra como dato opcional para compartir. En cambio sí aparece en el chat (conversation-thread.tsx:287-288) y en prospectos/[id]/page.tsx:71-72. En la lista de chats los Civil no llevan chip (conversation-list.tsx:324).
- **Qué hacer:** Poner AreaBadge (y PenalBadge) junto al nombre en /ficha/[id] solo para el rubro jurídico, leyendo el área del contacto (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Confirmado: ficha/[id]/page.tsx:27 no pide area en la consulta y :38-43 no la muestra; en ficha-section.tsx:121 solo entra como dato para compartir. Es más importante de lo que dice: en el chat, Civil y Penal van en un bloque «hidden xl:contents» (conversation-thread.tsx:286-288), y el comentario de :282 dice que lo demás está en la ficha, donde no está. Jurídico llega a /ficha desde pantallas comunes (tabla-contactos.tsx:112, vista-citas.tsx:85). Dos precisiones: hay que sumar area y qualification_data al select. Que la lista de chats no marque Civil es a propósito, por un reclamo de chats «distorsionados» (conversation-list.tsx:321-324): no tocar.

## IDEN-4 · parcial

- **Plan:** Tipografía, espacios, color semántico, foco y estados definidos en un solo lugar
- **Evidencia:** Hay una sola hoja global (layout.tsx:5) y la guía es cerebro/diseno-panel.md, pero hay unas 36 hojas más por pantalla o componente; mas-premium.css entra en todas las pantallas de perfil (encabezado-panel.tsx:8). Conviven --e-*, --d-*, --pm-*, --rol-*, slate/gold de Tailwind y otros por pantalla (--cl-*, --jv-*, etc.). --rol-* (panel-base.css:1214-1241) solo se usa para ::selection (:1243-1247), así que marca.test.ts:48 comprueba contraste de colores que casi no se pintan.
- **Qué hacer:** Al tocar una pantalla, pasarla a --e-* y --t-*. No hacer una migración masiva ni borrar hojas. (tamaño grande, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. El fondo se sostiene, el número no. En src hay 32 archivos .css: panel-base.css y 31 más, no «unas 36». Uno de esos 31, components/cerebro/archivo/centro.css, está archivado y nadie lo importa (LEEME.md:22), así que en uso quedan 30. mas-premium.css se carga con el encabezado (encabezado-panel.tsx:8), pero sus reglas solo valen con data-mas="1" (mas-premium.css:10-13), no en todas las pantallas. Lo de --rol-* es correcto: solo se usa en ::selection (panel-base.css:1244-1247). La acción respeta la orden 34 y la guía (diseno-panel.md:38).

## IDEN-5 · parcial

- **Plan:** Una sola biblioteca de componentes
- **Evidencia:** Conviven src/components/ui (con ui/diseno.tsx: Tarjeta y Bento) y src/components/premium (otra Tarjeta y otro Bento); salud-vista.tsx:9 y :12 importa las dos Tarjeta en el mismo archivo. Botones: 757 <button en el código, unos 56 usos de <Boton y 92 clases btn-gold/btn-suave (conteo por texto, incluye archivados en el total de <button donde correspondía a components y app). La guía pide <Boton>.
- **Qué hacer:** Declarar premium como biblioteca de botones y tarjetas para lo nuevo y migrar al tocar cada pantalla; sin reescritura general ni borrados (tamaño grande, riesgo medio, toca solo_pantalla)
- **Refutador:** NO se sostiene como estaba. La convivencia es real: salud-vista.tsx:9 y :12 importa las dos Tarjeta; conté 757 <button, 56 <Boton y 93 btn-gold/btn-suave (11 de los <button son de archivo). La acción está mal. Para botones no hay nada que declarar: la guía ya manda <Boton> de premium (diseno-panel.md:66). Para tarjetas contradice la guía, que pide la Tarjeta con href de ui/diseno (diseno-panel.md:99). La Tarjeta de premium no tiene href (premium/tarjeta.tsx:6-26) y la de ui sí (ui/diseno.tsx:49): pasar todo a premium haría perder las tarjetas que son enlace. Lo correcto es aclarar cuándo va cada una, o dejar una sola que conserve href.

## IDEN-6 · parcial

- **Plan:** Cuerpo de 16 px y etiquetas de 14 px
- **Evidencia:** La guía ya lo dice (diseno-panel.md:47-48) y los tokens existen (panel-base.css:4667-4672), pero hay 637 text-xs (12 px) en 135 archivos TSX y 251 declaraciones CSS de menos de 14 px (250 de 12 px y 1 de 13,12 px), más usos de var(--t-xs). No hay literales por debajo de 12 px. La guía permite 12 px solo en notas, marcas de hora y rótulos; 25 botones <button llevan text-xs.
- **Qué hacer:** Subir a 14 px los botones y etiquetas accionables que estén en 12 px, empezando por esos 25; dejar en 12 las notas y horas. No reemplazar en masa. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Las cifras dan casi igual: 638 text-xs en 135 archivos, 250 declaraciones CSS de 12 px y 25 <button con text-xs. En lo vivo no hay CSS por debajo de 12 px, y lo vigila diseno-guardas.test.ts:99-102; los 12 casos menores están en centro.css, archivado. Faltó: 53 <label con text-xs; un text-[13px] vivo en app/cerebro/archivo/page.tsx:48; y botones con 12 px puestos en CSS, como .ayuda-buscar (ayuda.css:40), que la guarda propuesta no vería. La acción coincide con la guía (diseno-panel.md:47-48). La guarda tiene que arrancar con el tope actual, 25 y 53, no en cero.

## IDEN-7 · parcial

- **Plan:** Acciones táctiles de al menos 44 px
- **Evidencia:** .pm-boton y las clases comunes tienen 44 px, pero el botón del recorrido del encabezado, en todas las pantallas de perfil, mide 32 px y usa 12 px (encabezado-panel.tsx:53-57, h-8 text-xs). La regla de 44 px de mas-premium.css:66-70 solo alcanza a .lienzo-contenido.
- **Qué hacer:** Cambiar ese botón a <Boton> o a min-h-11 y text-sm (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. El botón mide 32 px (h-8 text-xs, encabezado-panel.tsx:53-57) y no está en la lista que sube a 44 px en pantallas táctiles (panel-base.css:4759-4763). Pero la prueba propuesta no sirve: .encabezado-panel está en display:none por debajo de 1024 px (panel-base.css:686-690), así que a 390 px no hay nada para medir. Hay que medir desde 1024 px, con mouse y con táctil. También se le pasó el botón de al lado, Buscar, con 32 px y 12 px (encabezado-panel.tsx:67-71, ayuda.css:40), que solo crece en táctil. La franja mide 3,25rem (panel-base.css:695), o sea que 44 px entran.

## IDEN-8 · parcial

- **Plan:** Contraste 4,5:1 y el color de marca no reemplaza texto, icono y estado
- **Evidencia:** Hay pruebas de contraste para --e-* (tests/unitarias/diseno-panel.test.ts), el acento por perfil (contraste-acento.test.ts) y premium (premium-paleta.test.ts). Cubren tokens, no los colores sueltos de las hojas por pantalla. Existen ok, aviso y error (--e-*) y Luz/ChipEstado en ui/diseno.tsx; no revisé pantalla por pantalla que cada estado tenga texto e icono. No corrí las pruebas.
- **Qué hacer:** Correr las pruebas de contraste y una auditoría de accesibilidad en la primera pantalla que se valide (tamaño chico, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Las pruebas existen y miran tokens. contraste-acento.test.ts:41-57 comprueba solo el paso 700 de las paletas fijas, no el color propio elegido con el lápiz, que en oscuro sí falla (ver IDEN-10). La guía ya exige que los estados vayan con ícono o palabra (diseno-panel.md:34 y :105). Correr las pruebas no alcanza: hay que sumar el caso del color propio.

## IDEN-9 · no_comprobable

- **Plan:** Al 200 % de zoom, con títulos largos, vacíos, miles y teclado nada se encima; los avisos críticos persisten; con el nombre tapado y en grises se distingue el perfil
- **Evidencia:** Sin navegador ni capturas no se puede verificar. La guía ya pide probar el nombre más largo al 200 % (diseno-panel.md, sección 2). En grises lo único que distingue es el nombre y la forma del logo (marca.ts:35-75), porque la tipografía y la composición son iguales.
- **Qué hacer:** Hacer la prueba con capturas en Hoy antes de extender cualquier cambio (tamaño chico, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Correcto: sin navegador no se puede afirmar. La guía pide probar con el nombre más largo y al 200 % (diseno-panel.md, sección 2), y la tipografía es la misma para los cuatro (layout.tsx:2 y :20-21). Para las capturas: por debajo de 1024 px el encabezado con el nombre del perfil no se muestra (panel-base.css:686-690), así que a 390 px hay que mirar la barra del celular.

## IDEN-10 · parcial

- **Plan:** El acento de cada negocio se puede ajustar y acompaña las acciones
- **Evidencia:** El color del perfil (brand_briefs) pisa solo --c-gold-* (marco-perfil.tsx:44-45, src/lib/acento.ts:24-28). Los botones principales del panel usan --e-oro, fijo en #dfb966 (panel-base.css:5948, 6311-6320). Elegir un color en el lápiz cambia detalles gold-* y la insignia, no las acciones; el comentario de :5935 indica que es a propósito.
- **Qué hacer:** ninguna (es la regla vigente); como mucho, aclarar en el editor de color qué es lo que cambia (tamaño ninguno, riesgo bajo, toca solo_pantalla)
- **Refutador:** NO se sostiene como estaba. Es cierto que el color propio pisa solo --c-gold-* y que los botones usan --e-oro fijo (panel-base.css:5948 y 6311-6320). «Acción: ninguna» no se sostiene. variablesAcento arma la escala del modo claro (acento.ts:15-20) y se aplica como style en el marco (marco-perfil.tsx:45-48), por encima de la escala invertida del oscuro (panel-base.css:2052-2147). El propio código lo reconoce: «en oscuro, dejaba letra clara sobre fondos claros» (acento.ts:30-34). El arreglo, acentoTarjeta, solo lo usa una prueba (retoque-visual-1012.test.ts:78-81). Calculado sobre #171b22, text-gold-700 da 3,94 con el dorado de VITA, 2,23 con el azul de Automotores y 3,22 con el naranja de Marketing: menos de 4,5. No comprobé en la base si algún perfil tiene hoy un color propio guardado.

## Lo que sumó el refutador

- Color propio del perfil ilegible en modo oscuro: variablesAcento (src/lib/acento.ts:24-28) pisa los 11 tonos con la escala clara, y la usan src/components/perfiles/marco-perfil.tsx:45 y src/components/perfiles/perfil-selector.tsx:364. Afecta a text-gold-700 (src/components/bases/base-detail-view.tsx:190, src/components/asistente/asistente-panel.tsx:111) y al filtro activo, que usa gold-900 (src/app/panel-base.css:2292-2296). Solo pasa si se marcó «Color propio del panel» con el lápiz. Arreglo chico: invertir la escala en oscuro y sumar ese caso a tests/unitarias/contraste-acento.test.ts. Es lo más concreto para corregir del capítulo.
- En /resumen los cuatro negocios se marcan con colores que no son los suyos: VITA lila, Coberturas turquesa, Automotores ámbar y Marketing rosa (src/components/resumen/resumen-vivo.tsx:141, src/app/resumen/resumen.css:25 y :27, src/app/panel-base.css:3316-3319 y :3381-3384). Esa pantalla no lleva la clase .pp que lo corrige dentro del panel (src/app/resumen/page.tsx:32, src/app/panel-base.css:4087-4090). Es la vista que junta los cuatro perfiles, donde más importa reconocerlos.
- El plan pide validar una misma tarea con los cuatro estilos antes de extenderla (cerebro/plan-codex-2026-12-23.md:373). El informe rechaza las identidades sin ofrecerle al dueño ese paso intermedio: una muestra de una sola pantalla con los cuatro estilos, sin publicar, para que elija entre la guía actual (cerebro/diseno-panel.md:38) y la propuesta de Codex.
- El plan pide para Coberturas proteger los datos sensibles en los listados y mostrar solo lo necesario (cerebro/plan-codex-2026-12-23.md:359). El informe no lo menciona. Toca una orden del 27/11 que pide las columnas del Excel a la vista, sin «ver datos sensibles» (src/components/ficha/ficha-section.tsx:113), aunque esa habla de la ficha y no de los listados. Hay que aclararlo con el dueño antes de ocultar algo.
