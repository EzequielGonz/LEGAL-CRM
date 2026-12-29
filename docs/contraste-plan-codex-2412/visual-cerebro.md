# visual-cerebro

Confirmado: son dos roturas distintas en /cerebro. La barra quedó sin estructura el 12/12 porque 4f3f06e1 archivó `centro.css`, y el buscador quedó sin borde el 21/12 porque 2645dff3 pasó `universo.css` a variables `--e-*` que en esa ruta no existen. Lo segundo además deja invisible el anillo de foco y transparente la lista de resultados. El arreglo mínimo son unas 25 líneas en `funcional.css`, sin reimportar la hoja vieja; lo probé en Chrome con un HTML estático, sin servidor (capturas `/tmp/claude-0/s/891845380361/scratchpad/visual/render/antes.png` y `/tmp/claude-0/s/891845380361/scratchpad/visual/render/despues.png`). Quedan además otros paneles vivos de /cerebro sin estilo, que son un trabajo aparte y más grande.

## CSS-1 · confirmado

- **Plan:** La hoja que definía las clases de la barra (cz-mando, cz-neu, cz-modos) es la archivada `centro.css`.
- **Evidencia:** `src/components/cerebro/archivo/centro.css:61-70` define `.cz-neu*`; `:73-84` `.cz-mando`, `.cz-modos`, `.cz-mando__form`, la ayuda y la tecla; `:86-104` giro, respuesta y fuentes. Las usa `barra-mando.tsx:265-325`. Ningún CSS ni TSX importa `centro.css`. `cz-neu__tx` (`barra-mando.tsx:289`) no estuvo definida ni ahí, y no molesta.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Leído: `src/components/cerebro/archivo/centro.css:61-70` define `.cz-neu*`; `:73` en adelante, `.cz-mando`, `.cz-modos` y `.cz-mando__form`. Las usa `src/components/cerebro/barra-mando.tsx:265-325`. Nadie importa `centro.css` en `src`: solo lo nombra `archivo/LEEME.md:22,24`. Matiz: la barra usa además `.cz-citanum` y `.cz-estado-tareas`, que están más abajo (`centro.css:307-320`), fuera del rango citado.

## CSS-2 · confirmado

- **Plan:** Qué commit sacó las clases de circulación (la nota de traspaso duda si ya estaba así antes del 21/12).
- **Evidencia:** El `import "./centro.css"` estaba en `src/app/cerebro/page.tsx` hasta dedc348d (12/12) y ya no está en 4f3f06e1 (12/12, «Cerebro: pantalla como universo 3D…; se archiva el anillo anterior»). Hoy `page.tsx:4-7` no lo importa. Así que la barra está rota desde antes del 21/12. El clon es superficial y 4f3f06e1 es su borde: lo saqué comparando el import commit por commit.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Comprobado con git show: en dedc348d (12/12), `src/app/cerebro/page.tsx` importa `./centro.css`. En 4f3f06e1 (12/12) ya no lo importa y aparece `./universo.css`. Hoy `page.tsx:4-7` sigue sin importarlo. Los dos commits están en `.git/shallow`, así que la salvedad sobre el clon superficial es correcta.

## CSS-3 · confirmado

- **Plan:** Lo que hoy carga /cerebro solo repinta la barra: no le da estructura.
- **Evidencia:** `funcional.css:41-48` y `:254-268` ponen colores, borde y sombra bajo `.czf`, sin `display`, medidas, separación ni estilo del textarea. En el render: `.cz-mando` queda `display:block`, los botones miden 26 px de alto (menos que los 44 de `universo.css`) y el textarea sale gris por defecto.
- **Qué hacer:** Ver CSS-4. (tamaño ninguno, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. `src/app/cerebro/funcional.css:41-48`, `:192-195` y `:254-268` solo dan ancho, colores, borde y sombra. Lo rehíce en Chrome con HTML estático: `.cz-mando` en `display:block` con padding 0, botones de 26 px y textarea con fondo gris rgb(59,59,59). Falta un dato que cambia el arreglo: en modo claro esas mismas reglas dejan ilegible el texto de los botones (ver faltantes).

## CSS-4 · confirmado

- **Plan:** Arreglo mínimo de la barra, sin volver a importar `centro.css`.
- **Evidencia:** `centro.css` trae botones claros neumórficos y violeta (`:61-66`, `:79`), descartados en `funcional.css:252-253`, y medidas fuera de escala (0.98rem, 1.12rem). `diseno-guardas.test.ts:101-112` mira todas las hojas vivas de `src`, así que copiarla tal cual las empeora.
- **Qué hacer:** Agregar en `funcional.css`, unas 12 reglas bajo `.czf`: grid y padding en `.cz-mando`; flex con wrap en `.cz-modos` y `.cz-mando__form`; `.cz-neu` con inline-flex, min-height 44px y radio 8px; `.cz-neu__ic` de 28px; textarea con borde `--e-control` y fondo `--e-superficie-2`. Sumar ayuda, tecla, giro, respuesta y fuentes (`centro.css:82-104`) adaptadas. Borrador probado de la parte principal: `/tmp/claude-0/s/891845380361/scratchpad/visual/render/arreglo.css`. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** NO se sostiene como estaba. Cuatro problemas. 1) En modo claro el borrador deja «Preguntale / Enseñale / Ordenale» ilegibles: `funcional.css:255-256` pone texto `--pc-t` (`premium-clasico.css:10`, oscuro en claro) sobre un degradé negro fijo. Medido con el arreglo aplicado: rgb(10,20,51) sobre rgb(32,33,38), cerca de 1,1:1. Hay que pasar ese fondo a tokens o fijar un texto claro. 2) El borrador usa `font:600 .875rem/1 inherit`, que es CSS inválido y Chrome lo descarta: los botones quedaron en 16 px y peso 400. Hay que separar `font-size` y `font-weight`. 3) El rango `centro.css:82-104` deja afuera `.cz-link` y `.cz-ruta` (`:107-110`), `.cz-resp-texto` (`:305`), `.cz-citanum` (`:307-308`) y `.cz-estado-tareas` (`:312-320`), que la barra usa. 4) El test propuesto («cada clase tiene regla en alguna hoja») ya da bien hoy para `cz-mando`, `cz-neu` y `cz-mando__form`, que solo tienen color, y fallaría por `cz-neu__tx` (`barra-mando.tsx:289`), que no necesita regla. Tiene que pedir estructura: `display`, `min-height`. Además, el motivo de los «botones claros» no vale: `.czf .cz-neu` (`funcional.css:254-268`) le gana a `centro.css`; con las dos hojas cargadas el botón sale oscuro. Sí vale el motivo de la escala: `tests/unitarias/diseno-guardas.test.ts:99-112` mira todas las hojas vivas y `centro.css` trae 0.98rem y 1.12rem.

## CSS-5 · confirmado

- **Plan:** El buscador no tiene borde visible (causa «sin investigar» en el traspaso).
- **Evidencia:** `universo.css:34-36` usa `border: 1px solid var(--e-control)`. Las variables `--e-control`, `--e-superficie` y `--e-texto` solo se definen bajo `.marco-panel`, `.sala-perfil`, `.cl-pagina`, `.dialogo-velo`, `.modo-telefono` o `.pin-tarjeta` (`panel-base.css:479`, `:5939-5991`, `:6004-6023`). La raíz de /cerebro es `.cz cz--v6 czf` (`cerebro-vista.tsx:418`), sin ninguna de esas clases. En Chrome: borde `none`, 0 px, fondo transparente. Entró con 2645dff3 (21/12), que llevó `universo.css` de 1 a 40 `var(--e-`. No tiene que ver con `centro.css`.
- **Qué hacer:** Declarar en `funcional.css`, bajo `.cz.czf`, `--e-superficie`, `-superficie-2`, `-borde`, `-control`, `-texto`, `-texto-2`, `-texto-3`, `-foco`, `-ok`, `-error` y `-sombra-alta` a partir de los `--d-*`, como hace `panel-base.css:6004-6023` (siguen solos el modo claro u oscuro). No ponerle `.marco-panel` a la raíz: arrastra fondo y títulos del panel. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. `src/app/cerebro/universo.css:34-36` usa `var(--e-control)`, `var(--e-superficie)` y `var(--e-texto)`. En `:root` solo están `--e-oro`, `--e-oro-texto`, `--e-aro`, `--e-aro-fuerte`, `--e-oro-suave`, `--e-sombra` y `--e-brillo` (`panel-base.css:5745-5764`). La raíz es `.cz cz--v6 czf` (`cerebro-vista.tsx:418`). Medido: borde `none`, 0 px y fondo transparente; con las variables declaradas, 1 px sólido en claro y oscuro. El conteo de 1 a 40 `var(--e-` en 2645dff3 es exacto. Dos correcciones: el buscador nunca tuvo borde, porque el campo entró un segundo después con 785c9645 (21/12), así que nació roto. Y los tokens también se definen en `oficina.css:18-28` y `jarvis-vivo.css:658-666`, con alcance propio, lo que no cambia la conclusión. Al aplicar, `--e-sombra-alta` necesita versión clara: el borrador fija la oscura para los dos modos.

## CSS-6 · confirmado

- **Plan:** La misma falta de variables rompe más que el borde: foco de teclado, lista de resultados y paneles del universo.
- **Evidencia:** `universo.css:24-27` pone `outline: 2px solid var(--e-foco)`, que no existe: tabulando hasta el buscador en Chrome, `outline-style: none`. `universo.css:39-41` deja `.uv-resultados` sin fondo, así que la lista se encima con lo de abajo (deducido del CSS). `--uv-sup` (`:5`) y el botón Cerrar (`:92`) quedan igual.
- **Qué hacer:** Se arregla con las variables de CSS-5. (tamaño chico, riesgo alto, toca solo_pantalla)
- **Refutador:** se sostiene. `universo.css:24-27` usa `var(--e-foco)`, sin definir en esa ruta, y le gana por especificidad tanto al foco de `funcional.css:167` como al global de `panel-base.css:1483-1493`. Medido con teclado en claro y oscuro: `outline-style: none` y sin sombra visible en `#uv-busqueda`. `.uv-resultados` (`:39-41`), `--uv-sup` (`:5`) y el cartel de Cerrar quedan sin fondo. Matiz: los astros conservan una señal de foco propia (`universo-escena.tsx:412-414` y `.uv-astro[data-foco]::before`); los que quedan sin anillo son el buscador, los botones de cámara y los de vista.

## CSS-7 · confirmado

- **Plan:** Hay otros componentes vivos de /cerebro que quedaron sin ninguna definición (cruce de clases usadas contra hojas cargadas).
- **Evidencia:** 32 clases solo definidas en `centro.css`. Salud y arreglo (`cz-salud*`, `cz-arreglo`), búsqueda del mapa (`cz-mapa-res`) e informes (`cz-informes`) de `cerebro-funciona.tsx`. Oficina y propuestas (`cz-escritorios`, `cz-tareas`, `cz-propuestas`) y mapa de código (`cz-mapa-cifras`, `cz-barras`, `cz-barrios`) de `pantallas-cerebro.tsx`. `cz-board--4` y `cz-task__acc` de `tablero-pendientes.tsx`. Se montan en `cerebro-vista.tsx:183-366`. Fuente en `centro.css:207`, `:234-255` y `:312-336`.
- **Qué hacer:** Segunda pasada: llevar a `funcional.css` solo esas reglas, adaptadas a `--pc-*`/`--e-*` y a la escala 12-14-16-18. No copiar `--card`/`--line`, que son siempre oscuros. Verificar pantalla por pantalla. (tamaño mediano, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. Rehíce el cruce por página y salen los mismos tres componentes: `cerebro-funciona.tsx:97,145,245,321`, `pantallas-cerebro.tsx:58,69,126,224,238-251` y `tablero-pendientes.tsx:248,320`, montados en `cerebro-vista.tsx:178-366`. Pero las 32 incluyen 15 de la propia barra (CSS-4) y `cz--v6`. De los «otros componentes» son 16. La lista se queda corta por otro lado: el cruce no ve las clases que solo conservaron un color de foco, como `cz-link` y `cz-ens-acc--col` (ver faltantes).

## CSS-8 · falso

- **Plan:** La nota del archivo dice que `centro.css` eran estilos que «solo usaba el anillo».
- **Evidencia:** `src/components/cerebro/archivo/LEEME.md:22`. La barra y los componentes de CSS-7 siguen vivos y usan esas clases. La vuelta atrás que propone `:24` (mover la hoja entera) traería de nuevo los botones claros.
- **Qué hacer:** Corregir esa línea del LEEME al hacer el arreglo. No borrar nada. (tamaño chico, riesgo bajo, toca nada)
- **Refutador:** se sostiene. `src/components/cerebro/archivo/LEEME.md:22` dice «Solo los usaba el anillo», y `barra-mando.tsx` y los componentes de CSS-7 siguen usando la hoja. No es cierto que volver a importarla «traería de nuevo los botones claros»: `funcional.css:252-268` ya los pisaba el 12/12 en dedc348d (`:254`). Lo probé con `centro.css` cargada antes de `funcional.css`: botón oscuro, 50 px de alto. Lo que sí volvería son detalles violetas (foco, animación al escribir, rutas) y tamaños fuera de escala. Corregir la línea del LEEME sin esa frase.

## CSS-9 · falso

- **Plan:** En /cerebro se perdieron también otros prefijos además de cz- (jv-, ag-, pm-, uv-, czf-).
- **Evidencia:** Las `jv-*` del chat solo se aplican con `variante === "jarvis"` (`chat-asistente-general.tsx:140`) y /cerebro no la pasa (`cerebro-vista.tsx:217`): falso positivo del cruce. Las `uv-*` y modificadores sueltos sin regla (por ejemplo `uv-cab`, `universo-cerebro.tsx:312`) son envoltorios sin efecto visible a la vista del código. En `uv-`/`czf-` el problema son las variables (CSS-5), no las clases.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. En /cerebro el chat se monta sin `variante` (`cerebro-vista.tsx`, bloque jarvis) y en `chat-asistente-general.tsx:140,507-739` las `jv-*` dependen de `jv`. También comprobé los hijos: `resultados-jarvis.tsx:29-37` usa `TarjetaClasica` y `JvBorrador variante="clasica"`, sin `jv-*` (`jv-borrador.tsx:38`). `uv-cab` (`universo-cerebro.tsx:312`) es un envoltorio sin regla. Las `ag-*` salen en `agente-claude.tsx`, `modos-claude.tsx` y `agentes-gemini.tsx`, que en el cruce por página no aparecen en /cerebro.

## Fuera del plan

- El plan no nombra ninguna de estas fallas visuales de /cerebro. La más seria es el foco de teclado invisible en el universo: src/app/cerebro/universo.css:24-27.
- /hoy, «Resolver acá» (src/components/inicio/resolver-aca.tsx:7, montado en hoy-bento.tsx:233) usa las clases rs-* de lista-en-lugar.tsx:52-76, definidas solo en resumen.css, que se importa únicamente en src/app/resumen/page.tsx:3. Entrando directo a /hoy la lista se abriría sin estilo; lo vi por código, no en pantalla.
- El árbol de trabajo tiene tests/integracion/sql/00_supabase_minimo.sql modificado y tests/laboratorio/ sin seguimiento. No los toqué; revisar de quién son antes de cualquier commit.

## Lo que sumó el refutador

- Modo claro: los tres botones de la barra son ilegibles hoy y lo seguirían siendo con el arreglo propuesto. `src/app/cerebro/funcional.css:255-256` y `:261-262` fijan fondos casi negros con texto `--pc-t`, que en claro es oscuro (`src/app/premium-clasico.css:10`). Medido en Chrome: rgb(10,20,51) sobre rgb(32,33,38), cerca de 1,1:1. La página sí tiene modo claro (`src/lib/modo.ts:6`, `funcional.css:7-8` y `:271`). Tiene que entrar en el mismo arreglo que CSS-4 y CSS-5.
- Enlaces y botones de texto sin señal de que se tocan: `.cz-link` perdió subrayado y color (`src/components/cerebro/archivo/centro.css:107`) y hoy solo conserva un color de foco (`src/app/cerebro/funcional.css:226`). Medido: sin subrayado. Se usa en `tablero-pendientes.tsx:292,307,351` y `cerebro-funciona.tsx:187,255,260,324`. El informe no lo lista porque la clase tiene alguna regla.
- Formularios «Responder», «Delegar» y «Agregar» del tablero: `.cz-ens-acc--col` perdió la columna, los campos de 44 px y su borde (`src/components/cerebro/archivo/centro.css:337-340`); solo queda el color de foco en `src/app/cerebro/funcional.css:196`. Se usa en `src/components/cerebro/tablero-pendientes.tsx:206,222,270`. Sumarlo a la segunda pasada de CSS-7.
- /hoy, «Resolver acá»: confirmado por código y más amplio de lo anotado. Además de `lista-en-lugar.tsx:52-76`, `src/components/resumen/propuesta-en-lugar.tsx` usa ahí `rs-campo`, `rs-check`, `rs-fila-botones` y `rs-pregunta`, y esas reglas viven en `resumen.css`, importada solo por `src/app/resumen/page.tsx:3`. Se monta en `src/components/inicio/hoy-bento.tsx:233`. Matiz: `.rs-btn` sí tiene estilo global en `src/app/panel-base.css:6241`, así que los botones no quedan pelados. No lo vi en pantalla.
