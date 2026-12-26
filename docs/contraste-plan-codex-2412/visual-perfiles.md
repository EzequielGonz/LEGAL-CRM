# visual-perfiles

Las cajas grises no son culpa de cz-card ni cz-btn: en modo oscuro (el de fábrica) la escala slate está invertida y PropuestaCodigo, en su variante «oscuro», queda con fondo crema al 60 % y letra casi negra; por código eso se dibuja en /oficina, no en /perfiles. «Lo resuelvo yo» se parte por las dos columnas dentro de una columna de 20rem, y las insignias quedan desparejas porque falta items-center. El título subrayado es solo el hover, y los números planos salen de una caja transparente puesta a propósito. Lo medí con un render estático local en Chrome (sin servidor, con letra de reemplazo, sin ver la pantalla real) y el plan de Codex no nombra ninguna de estas fallas.

## VP-1 · confirmado

- **Plan:** «3 cambios de código esperan tu permiso» se ve como cajas grises planas con texto oscuro sobre fondo oscuro
- **Evidencia:** src/components/bandeja/propuesta-codigo.tsx:16-19: con `oscuro` usa bg-slate-900/60, text-slate-100, text-slate-300 y border-slate-600. src/app/panel-base.css:2052-2062 invierte la escala en modo oscuro (slate-900 = 236 232 220, slate-100 = 22 23 28); el modo oscuro es el de fábrica (src/app/layout.tsx:66). El parche de panel-base.css:2190-2196 cubre .bg-slate-900 pero no la clase con /60. Medido: caja rgba(236,232,220,.6) sobre tarjeta rgb(23,27,34), título rgb(64,65,72) y texto rgb(22,23,28).
- **Qué hacer:** En la rama `oscuro` de propuesta-codigo.tsx:16-19 cambiar slate por los tokens de la guía: fondo --e-superficie-2, borde --e-borde, dt --e-texto-2 y dd --e-texto. El único que la usa así es permisos-codigo.tsx:73, dentro de #oficina, que ya define esos tokens (oficina.css:17-30). No hace falta tocar panel-base.css. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Abrí todo y cierra. propuesta-codigo.tsx:16-19 usa slate-300, slate-100, slate-600 y bg-slate-900/60 en la rama oscura. panel-base.css:2052-2062 invierte la escala en modo oscuro y layout.tsx:66 lo pone de fábrica. El parche de panel-base.css:2190-2196 nombra .bg-slate-900 sin la variante /60. La regla de contraste de panel-base.css:872 no lo rescata: excluye lo que está dentro de bg-slate-9*. Rehice la cuenta: la caja compuesta da rgb(151,150,146); los rótulos quedan en 3,4:1 (no llegan a AA) y el cuerpo en 6:1. O sea, ilegible del todo no es: es una caja gris clara fuera de estilo, con rótulos flojos. El arreglo con tokens da 8,5:1 y 13,5:1 y no rompe el modo claro, porque #oficina siempre usa la copia oscura (oficina.css:17-30). La Bandeja usa la otra rama (bandeja-claude.tsx:371) y no se toca.

## VP-2 · falso

- **Plan:** La causa son cz-card y cz-btn, que se quedan sin estilo (hipótesis del traspaso y del encargo)
- **Evidencia:** src/app/oficina/page.tsx:2 importa cerebro.css, donde .cz-card (línea 75) y .cz-btn (línea 142) están definidas. oficina.css:44-57 mapea --card, --line, --pink, --fg y --muted a los --e-*. En el render, la tarjeta dio rgb(23,27,34), que es correcto.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. oficina/page.tsx:2 importa cerebro.css, con .cz-card en la línea 75 y .cz-btn en la 142. oficina.css:44-57 mapea --card, --line, --pink, --fg y --muted a los --e-*. La sección está dentro de #oficina (page.tsx:62-65). La hipótesis de cerebro/traspaso-sesion-2026-12-24.md:28 estaba marcada ahí mismo como «sin confirmar» y queda descartada.

## VP-3 · falso

- **Plan:** El bloque de permisos de código aparece en /perfiles
- **Evidencia:** PermisosCodigo solo se importa y se dibuja en src/app/oficina/page.tsx (línea 65). src/app/perfiles/page.tsx no lo incluye ni importa cerebro.css, y en git grep sobre ed130cf tampoco estaba. En /perfiles la columna de decisiones usa clases .dd-*; no consulté la base, así que no descarto un título parecido cargado como dato.
- **Qué hacer:** Anotar la falla como de /oficina y mirarla ahí en modo oscuro antes y después del arreglo. (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. PermisosCodigo solo se importa y se dibuja en src/app/oficina/page.tsx:9 y :65. El texto exacto «N cambios de código esperan tu permiso» existe solo en permisos-codigo.tsx:65; la Bandeja dice otra cosa (bandeja-claude.tsx:135 y :250). perfiles/page.tsx no lo importa, y tampoco en ed130cf. centro-trabajo.tsx no lo incluye ni usa iframe. El traspaso (línea 28) lo anotó en /perfiles: por código es un error de anotación, aunque nadie vio la pantalla real para cerrarlo.

## VP-4 · parcial

- **Plan:** Un título de perfil sale subrayado y el otro no
- **Evidencia:** src/components/perfiles/selector-pc.tsx:106 tiene `group-hover/banda:underline`: se subraya solo la tarjeta que está bajo el mouse (tailwind.config.ts limita hover a mouse). No encontré otra regla de subrayado para .perfil-banda. Que la captura se haya sacado con el mouse encima es una deducción.
- **Qué hacer:** Si molesta, sacar `group-hover/banda:underline` en la línea 106; el enlace ya tiene la flecha que se mueve (panel-base.css:6563) como señal. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. selector-pc.tsx:106 tiene group-hover/banda:underline y es igual para los cuatro perfiles, así que la única diferencia entre dos títulos es el mouse. No encontré otra regla de subrayado sobre .perfil-banda en panel-base.css (5481-5505 y 6544-6547). Reparo a la acción: la flecha que se mueve (panel-base.css:6561-6563) solo corre sin movimiento reducido. Si se saca el subrayado, a quien pide menos movimiento no le queda señal en el enlace. Es comportamiento normal: conviene no tocarlo, o reemplazarlo por otra señal sin movimiento.

## VP-5 · confirmado

- **Plan:** «Lo resuelvo yo» queda en tres renglones
- **Evidencia:** src/components/decisiones/decisiones.css:111 fija `.dd-botones` en 1fr 1fr y la columna mide 20rem (líneas 14 y 20). Además, panel-base.css:6236 en adelante le pone 16px de relleno lateral a .dd-boton, con ícono de 18px y espacio de 8px. Medido: al texto le quedan 68px; con la letra de reemplazo da 2 renglones, y con Inter o con barra de desplazamiento es esperable el tercero. El texto está en src/lib/decisiones/reglas.ts:201.
- **Qué hacer:** decisiones.css:111: `grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr))`. En la columna angosta quedan apilados y donde hay lugar siguen de a dos. Arregla también /hoy, que usa el mismo componente. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. decisiones.css:111 fija 1fr 1fr y las líneas 14 y 20 dan 20rem. panel-base.css:6239-6264 pone 16px de relleno y 8px de espacio, y gana por especificidad al 8px 12px de decisiones.css:120. El ícono mide 18px (lista-decisiones.tsx:126-134 y su svg). Mi cuenta da 64,5px para el texto, no 68: 320-34=286, menos 29 de la tarjeta=257, celda 124,5, menos 60. Eso hace más creíble el tercer renglón. El arreglo sirve: dos columnas de 9rem más 8px son 296px, no entran en 257 y se apilan; con ancho de sobra auto-fit deja dos. Corrección a la prueba: en /hoy la columna angosta recién aparece desde 1536px (decisiones.css:18-22), así que a 1440px no prueba nada ahí; hay que medir /hoy a 1536px o más. El texto sale solo con el tope del mes de Claude (reglas.ts:190-201).

## VP-6 · confirmado

- **Plan:** Las insignias de las tarjetas de perfil quedan desparejas
- **Evidencia:** selector-pc.tsx:116 es `flex flex-wrap gap-2` sin items-center. Las insignias con enlace van dentro de un Link de 44px (línea 24, ENLACE_CHIP) y las demás son hijas directas (líneas 129-132), así que se estiran. Medido: 24px contra 44px de alto. Chip está en perfil-selector.tsx:43-46.
- **Qué hacer:** Agregar `items-center` al contenedor de selector-pc.tsx:116. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. selector-pc.tsx:116 es flex flex-wrap gap-2 sin alineación, o sea estira. ENLACE_CHIP (línea 24) es min-h-11 y envuelve solo «sin derivar» y «esperan»; las otras insignias (líneas 124 y 129-132) son hijas directas y se estiran a 44px cuando comparten renglón con una enlazada. Chip mide 24px (perfil-selector.tsx:43-46). items-center lo arregla y los enlaces conservan sus 44px. En el teléfono no pasa: ahí ninguna insignia es enlace (perfil-selector.tsx:388-398).

## VP-7 · confirmado

- **Plan:** Los números de /perfiles se ven planos
- **Evidencia:** panel-base.css:5919-5924 deja `.perfil-pc-cifra` con fondo transparente y un borde fino, y la línea 6556 fija 32px. selector-pc.tsx:166 usa Cifra sin color ni gráfico. Además, panel-base.css:5926 apunta a `.cifra-premium`, una clase que Cifra no emite (usa pm-cifra): es una regla que no hace nada.
- **Qué hacer:** No es un defecto de cascada: darles vida (superficie, relieve, gráfico) es diseño y entra en la mejora visual completa (ORDENES 34), con las 3 líneas y el «dale» de la orden 3 si se rehace la tarjeta. Retoque mínimo: fondo var(--e-superficie-2) en la línea 5921. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. panel-base.css:5919-5924 deja el fondo transparente y le gana al de la línea 1818; la 6555 suma box-shadow:none y no define fondo, así que el retoque en la 5921 tendría efecto. La 5926 es letra muerta: Cifra emite pm-cifra (cifra.tsx:33) y no hay .cifra-premium en la tarjeta. Falta un dato: selector-pc.tsx:155 documenta que el 11/12 se eligió «anillo fino en vez de caja de color». El retoque mínimo revierte en parte esa decisión, no es neutro. Corresponde tratarlo dentro de la mejora visual (ORDENES.md:39) y no como arreglo suelto.

## Fuera del plan

- Misma causa que VP-1: src/components/redes/perfiles-redes.tsx:74 usa bg-slate-950/60 con text-white. En modo oscuro el fondo pasa a crema (248 245 237) y la letra también (panel-base.css:2198), así que «Cambiar» sobre la foto queda casi ilegible. Deducido por CSS, sin render.
- Lo mismo en src/components/redes/perfil-whatsapp.tsx:59 (botón «Cambiar»). Deducido por CSS, sin render.
- src/components/asistente/asistente-panel.tsx:250: el velo bg-slate-950/20 aclara el fondo en modo oscuro en vez de oscurecerlo. Menor, deducido por CSS.

## Lo que sumó el refutador

- Misma causa que VP-1 y dentro de /perfiles: el diálogo «Editar perfil» usa backdrop:bg-slate-950/50 (src/components/perfiles/perfil-selector.tsx:178). En modo oscuro slate-950 pasa a 248 245 237 (src/app/panel-base.css:2062), así que el velo aclara la pantalla en crema en vez de oscurecerla. No hay otra regla ::backdrop que lo corrija (las de inicio-3d.module.css:35 y reabrir.css:48 son de otros diálogos). Se abre desde selector-pc.tsx:253 y también en el teléfono (perfil-selector.tsx:424). Deducido por CSS, sin render. El informe listó tres casos parecidos fuera del capítulo y se salteó este, que es el de la pantalla encargada.
- El traspaso también anota «Lo resuelvo yo» en tres renglones en /hoy (cerebro/traspaso-sesion-2026-12-24.md:32). Es la misma regla (src/components/decisiones/decisiones.css:111) y la misma columna, pero ahí se pone angosta recién desde 1536px (decisiones.css:18-22; src/app/hoy/page.tsx:46): la prueba tiene que incluir ese ancho.
