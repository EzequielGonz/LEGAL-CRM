# Plano 06 · Cuatro identidades y dos modos

Etapa 5 del plan de Codex (páginas 12, 14, 25, 26 y 28). Base revisada: rama `claude/epic-mendel-0i3lia`, commit `cb1fc56`. Este plano **especifica**; no hay nada implementado. No se consultó la base ni producción y no se abrió el navegador: los contrastes están **calculados**, el aspecto se mira en el lote 6G. Sigue a los planos 03, 04 y 05.

Manda el nombre de la función o del bloque; los números de línea se van a correr.

**Corregido el 26/12 con la orden 55** (`cerebro/expectativa-diseno.md`): faltaban materiales que se noten, fondo, 3D y vida. Cambian 3.5, 3.6, 6M, las pruebas y el presupuesto. **Siguen igual** las paletas, las seis piezas, los dos modos, los contratos y los lotes.

## 0. En una pantalla

| Tema | Decisión |
|---|---|
| Idea | Es la misma mesa de trabajo en cuatro oficios distintos. Cambian el material, la luz y las marcas del oficio; nunca el lugar de las cosas |
| VITA | **El expediente:** azul tinta, papel y filete dorado |
| Kocos Marketing | **La prueba de imprenta:** carbón, trama y naranja, con marcas de corte |
| Compara Tu Obra Social | **Las dos columnas:** verde profundo y tejido; todo se lee de a pares |
| Automotores Kocos | **El instrumento:** grafito, aluminio cepillado y una regla graduada en azul |
| Reconocer sin nombre ni color | Seis piezas con forma propia por negocio (3.3) |
| Letra | Una sola familia, Inter Tight, y la escala que ya existe |
| Nivel | Materiales con veta, canto y desgaste; una dirección de luz; un fondo que es un lugar; una escena 3D que sirve para trabajar |
| Modos | **Productivo**: los mismos materiales, más filas y casi quieto. **Inmersivo**: más aire, profundidad completa y la escena 3D del negocio |
| Cambiar de modo | Cambia un atributo en la página. No recarga, no navega y no pierde nada |
| El aspecto de hoy | Lo ve «re contra genérico»: no es la meta. Queda como «Clásico» para volver atrás, y es el de fábrica **solo hasta su «este sí»**; después abre «Por negocio» |
| Cómo se hace | Una sola capa: una sección nueva, la 15, en `panel-base.css`, sobre los `--e-*` que ya existen |
| Base | **Ninguna migración.** La 0741 queda libre |

## 1. Objetivo, en palabras del dueño

- Una identidad distinta para cada negocio **dentro del panel**, reinventada. Lo de afuera (redes, web, piezas) no se toca.
- «Premium», «como un editor profesional». «Ahora sí me gusta mucho más todo», del panel clásico con detalle fino.
- El 26/12: «dale un buen renderizado, sombras texturas, fondo, animaciones, 3d, texturado, detalles, realismo, funciones, accesibilidad, realidad». Y del panel: «sigue re ccontra generico».
- No quiere: pasteles («re contra infantiles y de colegio»), colores «como un juego», fondo mesh («ese fondo raro no»), tipografías mezcladas, numeritos, nada «muy hecho por IA».
- «HABLANDO DE LA MEJORA VISUAL COMPLETA, NO DE REHACERLO TAMPOCO, Y LAS CAPAS QUE HABLAMOS»: mejorar lo que hay, en una sola capa.
- «No quiero seguir acumulando capas, parches, funcionalidades inconexas ni regresiones.»

## 2. Qué existe hoy

| Qué | Dónde | Qué se hace |
|---|---|---|
| Un solo diseño para los cuatro: cambian logo, nombre y detalles `gold-*` | `src/lib/marca.ts:35-75`, `marco-perfil.tsx:48` (`data-tema`) | **Se amplía** |
| El dorado de las acciones y las superficies no dependen del negocio, a propósito | `panel-base.css`, sección 12, bloque «Panel operativo» y el de `[data-tema]` con `inherit` | **Se conserva** como «Clásico» |
| Tokens `--e-*` con prueba de contraste en claro y oscuro | sección 12; `tests/unitarias/diseno-panel.test.ts` | **Se conservan.** Las identidades solo les dan otros valores |
| Escalas `--c-slate-*` y `--c-gold-*` de cada negocio, que usan 131 y 30 archivos | secciones 04 y 05 | **Se conservan** y se calculan desde los mismos valores (3.6) |
| Acentos por rubro que no son los de la marca: lila, turquesa, ámbar y rosa | `--pm-ac-*`, `src/lib/premium/rubros.ts` | **Se corrige** en «Por negocio»; en Clásico quedan como están |
| Color propio elegido con el lápiz: en oscuro deja letra clara sobre fondo claro | `variablesAcento`, `src/lib/acento.ts` | **Se corrige** |
| Modo claro u oscuro, por dispositivo y antes de pintar | `src/lib/modo.ts` (`SCRIPT_MODO`), `selector-modo.tsx` | **Se conserva**; es el modelo |
| Fondo fijo de bruma (claro) y estrellas (oscuro), igual para todos | `panel-base.css`, sección 12, «Una sola capa fija» (`::before`) | **Se edita esa misma capa**: en «Por negocio» lee el material del negocio |
| En oscuro, `.bg-white`, campos y chips toman `--superficie`, un grafito fijo | `panel-base.css`, «Superficies: lo que era blanco pasa a grafito» | **Se le da valor por negocio.** Si no, quedarían parches grises en 90 archivos |
| Una sola hoja global y topes que no suben | `layout.tsx`, `diseno-guardas.test.ts` | **Se respeta** |
| Tarjetas planas: un bloque global les saca material y relieve | sección 12, «Las tarjetas informativas quedan quietas» | **Se edita ese bloque**, no se le pone otro encima |
| `/diseno-muestra`, privada y sin enlace | `src/app/diseno-muestra/` | **Se reutiliza** para la prueba y el «este sí» |
| Muestra de «Hoy» por identidad, privada, con datos inventados | artefacto aparte | **Es el punto de partida**: se toman sus dos alturas, sus materiales y sus detalles de oficio |

**Dos cosas de la muestra que cambian, y por qué**

- **VITA y Automotores se confundían:** las dos usaban azul marino. Automotores pasa a **grafito y aluminio**, como pide la página 14, con el azul de su marca solo en la acción.
- **Pasarlo a grafito no alcanzaba:** en oscuro quedaba casi igual a Marketing y al Clásico de hoy. Por eso las cuatro mesas se separaron de nuevo y se midieron todos los pares (3.4). Automotores es la más clara de las cuatro en oscuro; Marketing, carbón tostado y no neutro.
- **Compara usaba un verde lima** que no es de su paleta. Pasa a la salvia y el bosque de la marca.

**De la página 14 no se toman** el rojo de Automotores ni el índigo y violeta de Marketing. No son sus colores aprobados (`cerebro/01-negocio-y-marcas.md`), el rojo se leería como error y los lilas están cerca de lo que ya rechazó. El plan las presenta como «propuestas iniciales».

## 3. La solución

### 3.1 Lo que es igual en los cuatro

Se aprende una sola vez:

- El lugar de cada acción, los nombres, los íconos y los atajos.
- La letra (Inter Tight) y la escala: título 28, subtítulo 18, **cuerpo 16, etiquetas 14** y 12 solo para la hora o una unidad. Las cifras, alineadas por su base.
- Radios de 12 y 8, y 44 px en lo que se toca.
- **Los cuatro colores de estado:** bien, aviso, error e información. Van siempre con ícono y palabra.
- **La lámpara encendida** (`--e-lampara`, `#ffcf87`): «esto depende de vos». Al resolverlo se apaga. No la usa nada más.
- **Dos alturas:** *apoyado* es lo que se puede agarrar (tarjeta con acción, fila elegida, botón) y *calado* es lo que se mira (campo de búsqueda, gráfico, lista de fondo). Si algo se eleva, abre algo.

### 3.2 Personalidad

| | VITA · El expediente | Marketing · La prueba de imprenta | Compara · Las dos columnas | Automotores · El instrumento |
|---|---|---|---|---|
| Se siente | Serio, sereno, ordenado | Directo, en marcha, con oficio | Claro, amplio, sin apuro | Preciso, rápido de leer |
| Material | Papel de hilo sobre tinta | Trama de puntos sobre cartón negro | Tejido fino, dos hebras | Aluminio cepillado sobre grafito |
| Luz | Cálida, de lámpara, desde arriba a la izquierda | De abajo hacia arriba, como mesa de luz | Suave, de una ventana a la derecha | Fría y rasante, marca los cantos |
| Al abrir algo | La hoja se apoya: baja 8 px | El pliego corre: entra 12 px de costado | Las dos mitades se juntan: 8 px desde cada lado | La aguja llega: 8 px a lo largo de la regla |
| No se hace | Balanzas, martillos, columnas griegas | Salpicaduras, neón, degradés violetas | Cruces por todos lados, pasteles | Velocímetros, carbono, banderas a cuadros |

La letra no cambia, pero **el uso sí**, con dos variables (`--i-peso-titulo` y `--i-espaciado-titulo`) que lee la regla de títulos que ya existe: VITA titula a 18 en peso 500 con más aire; Marketing, a 18 en 600 y ajustado; Compara, a 18 en 500 y siempre en pares alineados; Automotores, a 18 en 600 con la cifra adelante del nombre en sus datos.

### 3.3 Las seis piezas que la hacen reconocible

Son formas, no colores: sirven en gris. Cada una reemplaza a la que hoy es igual para todos, **en el mismo lugar y con el mismo tamaño**.

| Pieza | VITA | Marketing | Compara | Automotores |
|---|---|---|---|---|
| **Canto** de la tarjeta principal | Filete doble por dentro | Marcas de corte en las cuatro esquinas | Dos bandas juntas en el borde izquierdo | Regla graduada en el borde de arriba |
| **Elegido** (menú, fila, pestaña) | Solapa de carpeta: borde de arriba y filete | Escuadra en dos esquinas opuestas | Barra partida en dos tonos | Marca de aguja: un triángulo sobre la regla |
| **Separador** | Doble línea fina | Línea de puntos de trama | Línea con un corte al medio | Línea con una graduación cada 40 px |
| **Gráfico** | Líneas verticales finas, de grabado | Puntos: más densidad, más valor | Barras de a dos, una llena y una rayada | Escala con marca en el valor |
| **Sello** (placa del logo) | Papel con filete | Cartón con registro de color | Dos hojas superpuestas | Chapa con canto biselado |
| **Emblemas** para vacíos | Carpeta, sello, pluma | Pliego, trama, guillotina | Dos fichas, dos columnas, dos manos | Llave, regla, llavero |

- **Una pieza de oficio por zona.** El canto va en la tarjeta principal y en ninguna otra. Si todo tiene marca, nada la tiene.
- **Qué se ve en cada pantalla.** Siempre hay por lo menos tres, de 12 px o más, para reconocer el negocio en gris:

| Pantalla | Piezas |
|---|---|
| Inicio | Sello, canto en «Lo que sigue», elegido del menú, gráfico |
| Lista de chats | Sello en el encabezado, elegido en la fila abierta y en el grupo activo, separador entre grupos |
| Chat | Canto en el encabezado del chat, separador entre días, elegido de la lista |
| Ficha y listados | Canto en la tarjeta principal, separador entre secciones, elegido del menú; emblema si está vacío |
- Los emblemas son dibujos de línea propios, de 1,5 px, en SVG: tres por negocio, solo en estados vacíos.
- **Los íconos de las acciones no cambian.** Un mismo ícono significa lo mismo en los cuatro.
- **El gráfico siempre lleva** su cifra, su tabla para lector de pantalla y el período. La forma es del negocio; el dato, el mismo.

### 3.4 Colores

Salen de las paletas aprobadas de cada marca. Los nombres de los tokens no cambian: `--e-oro` sigue siendo «el relleno de la acción», aunque en Automotores sea azul.

**Oscuro (de fábrica)**

| Token | VITA | Kocos Marketing | Compara Tu Obra Social | Automotores Kocos |
|---|---|---|---|---|
| Mesa (fondo) `--e-fondo` | `#0a1128` | `#1a120d` | `#051a15` | `#191d21` |
| Hoja (superficie) `--e-superficie` | `#142046` | `#2a1f18` | `#0a2d26` | `#282e34` |
| Hoja 2 `--e-superficie-2` | `#1f2e5c` | `#392b22` | `#144037` | `#343b43` |
| Calado (hundido) `--e-calado` | `#060a1a` | `#100a07` | `#03100d` | `#101316` |
| Borde `--e-borde` | `#3a4a78` | `#57463a` | `#2f5a4f` | `#4d5762` |
| Control `--e-control` | `#9aa4bf` | `#ab9e92` | `#8bac9b` | `#a3afbc` |
| Texto `--e-texto` | `#f5f4f0` | `#fdf3e8` | `#eef8ef` | `#f3f6f9` |
| Texto 2 `--e-texto-2` | `#cbc6b8` | `#d6c8ba` | `#bcd6c1` | `#c3ccd6` |
| Texto 3 `--e-texto-3` | `#a9abb4` | `#b8aa9c` | `#9bb9a6` | `#adb8c4` |
| Acción (relleno) `--e-oro` | `#c9a85a` | `#fc6e20` | `#8eb69b` | `#1c6fc2` |
| Acción (texto) `--e-oro-texto` | `#e0c27c` | `#ff9a5f` | `#a9d1b5` | `#8cc2f3` |
| Tinta sobre acción `--e-tinta-oro` | `#17130a` | `#1b0f07` | `#051f20` | `#ffffff` |
| Acción suave `--e-oro-suave` | `#2a2a3a` | `#46291a` | `#1c4a3f` | `#22384f` |
| Trazo y foco `--e-aro-fuerte` | `#e0c27c` | `#ff9a5f` | `#a9d1b5` | `#8cc2f3` |

**Claro**

| Token | VITA | Kocos Marketing | Compara Tu Obra Social | Automotores Kocos |
|---|---|---|---|---|
| Mesa (fondo) `--e-fondo` | `#e5dfd0` | `#dedad5` | `#d5dcd7` | `#d3d8dd` |
| Hoja (superficie) `--e-superficie` | `#fbf9f3` | `#fbfaf8` | `#f9fbf9` | `#fafbfc` |
| Hoja 2 `--e-superficie-2` | `#f1ede2` | `#f1efec` | `#edf1ee` | `#edf0f3` |
| Calado (hundido) `--e-calado` | `#d8d1bf` | `#cfcac3` | `#c5cec8` | `#c3cad1` |
| Borde `--e-borde` | `#c8c0ac` | `#c2bbb3` | `#b5c0b9` | `#b4bdc6` |
| Control `--e-control` | `#69655a` | `#67605a` | `#4f695f` | `#596470` |
| Texto `--e-texto` | `#112250` | `#1b1b1b` | `#0b2b26` | `#0c1420` |
| Texto 2 `--e-texto-2` | `#3b4460` | `#48423d` | `#2f4f47` | `#3a4655` |
| Texto 3 `--e-texto-3` | `#4f5464` | `#595049` | `#3f5a51` | `#4b5765` |
| Acción (relleno) `--e-oro` | `#c9a85a` | `#fc6e20` | `#235347` | `#1c6fc2` |
| Acción (texto) `--e-oro-texto` | `#694e12` | `#5f2f14` | `#1f4f43` | `#0e4aa8` |
| Tinta sobre acción `--e-tinta-oro` | `#17130a` | `#1b0f07` | `#ffffff` | `#ffffff` |
| Acción suave `--e-oro-suave` | `#e9e2d0` | `#e8e2dc` | `#dbe5de` | `#dbe3ec` |
| Trazo y foco `--e-aro-fuerte` | `#805b15` | `#b04a10` | `#235347` | `#1c6fc2` |

**El lomo oscuro.** En claro, el menú lateral (en el celular, la barra de arriba) usa la paleta **oscura** de ese negocio: azul tinta, cartón negro, verde profundo o grafito. Es lo que más separa un negocio de otro en claro, y no agrega colores: son los de la tabla de arriba, ya medidos.

**Contraste calculado** (WCAG 2.1; el peor caso sobre mesa, hoja y hoja 2; oscuro · claro)

| Par | Mínimo | VITA | Kocos Marketing | Compara Tu Obra Social | Automotores Kocos |
|---|---|---|---|---|---|
| Texto | 7 | 11,9 · 11,5 | 12,4 · 12,4 | 10,6 · 10,8 | 10,5 · 12,9 |
| Texto 2 | 4,5 | 7,7 · 7,2 | 8,3 · 7,1 | 7,4 · 6,5 | 7,0 · 6,7 |
| Texto 3 | 4,5 | 5,7 · 5,7 | 6,0 · 5,7 | 5,4 · 5,4 | 5,6 · 5,1 |
| Acción como texto | 4,5 | 7,6 · 5,9 | 6,5 · 7,9 | 6,9 · 6,7 | 6,0 · 5,7 |
| Acción como texto sobre acción suave | 4,5 | 8,2 · 6,0 | 6,3 · 8,6 | 5,9 · 7,2 | 6,4 · 6,3 |
| Tinta sobre el botón | 4,5 | 8,1 · 8,1 | 6,6 · 6,6 | 7,6 · 8,8 | 5,1 · 5,1 |
| Borde de control | 3 | 5,3 · 4,4 | 5,2 · 4,4 | 4,7 · 4,3 | 5,1 · 4,2 |
| Trazo y foco | 3 | 7,6 · 4,6 | 6,5 · 3,9 | 6,9 · 6,3 | 6,0 · 3,6 |
| Peor de los cuatro estados | 4,5 | 6,3 · 5,4 | 6,6 · 5,2 | 5,6 · 5,1 | 5,5 · 5,0 |
| Texto 2 sobre calado | 4,5 | 11,5 · 6,3 | 12,0 · 6,1 | 12,5 · 5,6 | 11,5 · 5,8 |

**Distancia entre negocios** (CIE76; por debajo de 5 cuesta notarla de un vistazo)

| Par | Oscuro: mesa · hoja | Claro: mesa · hoja |
|---|---|---|
| VITA y Marketing | 20,3 · 32,7 | 5,5 · 2,1 |
| VITA y Compara | 22,1 · 35,7 | 7,2 · 2,5 |
| VITA y Automotores | 15,0 · 23,8 | 11,5 · 3,8 |
| Marketing y Compara | 12,1 · 19,8 | 4,0 · 1,1 |
| Marketing y Automotores | 9,1 · 13,8 | 6,2 · 1,7 |
| Compara y Automotores | 9,7 · 14,9 | 5,4 · 1,6 |
| El más parecido al Clásico (Automotores) | 6,0 · 9,1 | 7,3 · 1,6 |

**En claro la mesa casi no separa, y es a propósito.** La primera versión llegaba a 7,9 tiñendo las mesas, y en la muestra se vio que Marketing quedaba rosa y Compara menta: pasteles, que ya rechazaste. Ahora son papeles neutros y la diferencia la hacen el lomo oscuro y las piezas. **La prueba fija estos mínimos:** en oscuro, 9 entre mesas y 13 entre hojas; en claro, 11 entre lomos y ninguna mesa ni hoja con más de 9 de croma; contra el Clásico, 5 entre mesas en los dos modos.

**Estados, iguales en los cuatro** (los de hoy): oscuro `#91dab2`, `#f3c37f`, `#eda382`, `#a4ccf5`; claro `#146342`, `#884607`, `#933c21`, `#215889`.

**Reglas**

- **La acción y el estado se distinguen por forma, no solo por tono.** En oscuro, el dorado de VITA está cerca del ámbar de aviso (8) y el azul de Automotores, del de información (7). Por eso: el color de la acción nunca va en un ícono de estado; un estado nunca es un botón lleno; y todo estado dice su palabra.
- **Marketing, en claro, escribe sus acciones en marrón de imprenta (`#5f2f14`), no en naranja quemado:** el naranja oscuro se leía como error (diferencia 13 en la primera versión; ahora, 21).
- **Trazo y foco (`--e-aro-fuerte`)** es un color propio por negocio. Lo usan el foco del teclado, los anillos, las barras y los gráficos. En Automotores oscuro no se dibuja con el azul del botón: sobre la hoja 2 no llegaba a 3.
- **En claro, los botones de VITA y Marketing** tienen poco contraste contra la hoja (2,2 y 2,7). Llevan un canto de 1 px más oscuro, `--e-oro-canto`: `#805f1a` y `#a8480f`, que dan 4,2 o más sobre las tres superficies.
- **La letra sobre el naranja es oscura.** Blanco sobre `#fc6e20` da 2,8 y no pasa.
- **El azul del botón de Automotores es `#1c6fc2`**, un punto más oscuro que el de la marca: con `#2078cf` el blanco queda justo en 4,5. El logo no se toca.
- Sobre *calado* solo van `--e-texto` y `--e-texto-2`.
- **Nada de color de marca en fondos grandes.** Llega por la acción, el canto y lo elegido.

### 3.5 Productivo e Inmersivo

Los dos sirven con las cuatro identidades y también con «Clásico», en claro y en oscuro.

| | Productivo | Inmersivo |
|---|---|---|
| Para | Atender seguido, en el celular o en una pantalla chica | Trabajar viendo el negocio completo |
| Fila de lista | 56 px | 72 px, con el segundo renglón |
| Aire entre bloques | 12 | 20 |
| Material | El del negocio, quieto, en el fondo, el lomo y la tarjeta principal. Detrás de un texto largo, casi liso | El del negocio en todas las hojas, con veta, canto y desgaste |
| Luz y sombra | Canto iluminado y sombra de contacto | Lo mismo, más la sombra larga y los reflejos del material |
| Fondo | El lugar del negocio, quieto | El lugar del negocio, con profundidad |
| Profundidad | Un plano | Lo abierto adelante; la lista de la que salió, calada y bajo un velo al 8 % |
| Movimiento | 100 y 150 ms: solo respuesta al toque | Hasta 300 ms; ubica de dónde viene lo que se abre |
| Escena | La misma mesa, en imagen y baja, con el mismo dato y el mismo enlace | La mesa en 3D, en el Inicio del negocio (abajo) |
| Identidad | Se conserva entera: color, canto, elegido y gráfico | Ídem |

**Filas a la vista:** en los dos modos vale el criterio del plano 04, cinco enteras como mínimo en 1366 × 768 en Conversaciones. Cuántas más entran en Productivo se mide en 6G.

**Comparten todo lo demás:** datos, filtros, acciones, textos, teclado, lector de pantalla e historial. **Ninguna acción existe en un solo modo.**

**Cuándo un material alcanza.** Una textura al 6 u 8 %, como decía la primera versión, no se ve: en la muestra parecía un degradado oscuro con borde fino.

- **Se reconoce a 60 cm, sin que te digan qué es:** papel, cartón, tela, metal, madera. Tiene veta, un canto con espesor y un desgaste leve en los bordes. Un patrón de puntos o rayas repetido no es un material.
- **Una sola dirección de luz por pantalla,** la de 3.2. El canto iluminado, la sombra de contacto y la larga salen de ahí. La misma sombra borrosa en todo no vale.
- **El fondo es un lugar:** la mesa de ese negocio y, detrás, su ambiente. Nada de color liso, manchas difuminadas ni puntitos. Va en la única capa fija que ya existe.
- **El texto manda:** el contraste se mide sobre el punto más claro y el más oscuro de la textura, no sobre el color promedio. Si no llega, se aclara el material debajo de la letra, no la letra.

**La escena.** En el Inicio de cada negocio: **la mesa de ese negocio en la Oficina, con lo que tiene pendiente**, en 3D. El tamaño sale de la muestra aprobada; en el celular, no más de 96 px de alto en la primera pantalla.

- Muestra datos reales, los mismos de la pantalla: tantas lámparas encendidas como cosas dependen de vos (hasta seis; después, «+3»), y la mesa ocupada o vacía según haya trabajo en curso. No inventa actividad.
- **Es 3D de verdad,** con cámara, foco, reflejos y objetos con detalle. Usa el motor de la Oficina, que ya existe, con las mismas mesas (3.7) y sin generadores pagos. Piso de calidad: la sala de Codex (Oficina V3).
- **Sirve para trabajar:** los objetos se tocan y abren algo. En VITA, la carpeta abierta es la próxima persona; en Automotores, la llave descolgada. Todo lo que se toca ahí está también como botón o enlace.
- **Tiene vida suave:** la luz acompaña la hora, y hay movimiento solo donde hay trabajo en curso de verdad. Se detiene fuera de vista, con la pestaña oculta y con «reducir movimiento».
- **Arranca como imagen y pasa a 3D sin salto.** Primero se ve una captura de esa misma escena, desde el mismo ángulo; el 3D la reemplaza después de lo útil, si el equipo puede. En el celular, en Productivo y en un equipo justo queda la imagen.
- Tocarla lleva a la mesa de ese negocio en la Oficina. Es un enlace con texto: «Mesa de VITA: 4 cosas dependen de vos». **En Productivo están el mismo enlace y la misma imagen, más baja.**
- **Nunca empuja la acción principal fuera de la pantalla.** En 390 × 664, si «Lo que sigue» no entra completo, la escena baja de alto y, recién si no alcanza, no se dibuja.
- No va en Conversaciones, fichas ni formularios. Ahí el nivel lo dan el fondo, los materiales y la profundidad: lo abierto apoyado adelante, la lista calada detrás.

**Transiciones que ubican** (Inmersivo):

| Movimiento | Qué se ve |
|---|---|
| Entrar a algo (lista → chat → ficha) | Lo nuevo llega con el gesto del negocio, 200 ms; lo anterior retrocede al fondo |
| Volver | Lo mismo al revés, 150 ms; la fila de donde saliste queda marcada un segundo |
| Cambiar de negocio | Se navega a otro marco: el contenido nuevo aparece en 200 ms sobre su mesa. La estructura no se mueve |
| Resolver algo | La lámpara se apaga, 200 ms, y la fila siguiente sube |

- Lo hace `src/components/vivo/entrada.tsx` (lote 6A), con el nodo nuevo; nada espera a que termine el anterior. El velo es una capa con `opacity`, no un filtro.
- En la interfaz, solo `transform` y `opacity`, siempre interrumpible y nada en bucle. **La vida suave es de la escena, no de los botones.** El vuelo de hasta 450 ms de la página 28 queda para el ingreso y la Oficina.
- **Con «reducir movimiento»** no se desplaza nada: queda un fundido de 100 ms. Los modos siguen existiendo; cambian material y densidad, no movimiento.

**Al alternar no se pierde nada.** El modo es un atributo de `<html>`: no se vuelve a montar ni a pedir nada, así que siguen negocio, filtros, borrador, chat, foco y cursor. Como cambia el alto de las filas, se fija la primera fila visible y se repone después (`conservarAncla`).

**Bajar calidad sin cambiar de modo.** La página arranca en `justa` y sube a `plena` después de lo útil, si memoria, núcleos y ahorro de datos lo permiten. No se usa `sondearEquipo` (`src/components/inicio/sonda-equipo.ts`): crea un lienzo 3D cada vez que se llama. En `justa` se baja en este orden: resolución del 3D, 3D por su imagen, reflejos, sombra larga, resolución de la textura. **Nunca una acción ni un dato, y nunca queda un fondo liso.** La pantalla no avisa ni pregunta.

### 3.6 Cómo se hace, en una sola capa

**Tres atributos en `<html>`,** además del `data-modo` que ya está, y el `data-tema` del marco:

| Atributo | Valores | De fábrica |
|---|---|---|
| `data-aspecto` | `clasico`, `negocio` | `clasico` hasta el «este sí»; después, `negocio` |
| `data-experiencia` | `productivo`, `inmersivo` | `productivo` hasta el «este sí»; después, la decisión 2 |
| `data-calidad` | `plena`, `justa` | `justa`, y sube sola |

- **Hasta su «este sí», el panel se ve como hoy:** `clasico` más `productivo` no aplica ninguna regla nueva. Con el «este sí» cambia la fábrica y Clásico queda en «Más», para volver con un toque. Las filas, el aire y las sombras de Productivo (3.5) valen solo con «Por negocio».
- **Clásico más Inmersivo** suma profundidad, transiciones y escena, sin material: ese es de cada negocio.
- **Una sola regla para la fábrica,** en `SCRIPT_MODO` y antes de pintar: manda lo que eligió la persona; si no eligió, `EXPERIENCIA_DE_FABRICA`. Vale `productivo`. Con el «este sí» pasa a `segun-equipo`: Inmersivo si el puntero es fino, Productivo si es táctil. A quien ya eligió no se le cambia.
- `data-vista` no se usa: ya lo tiene la Oficina.

**Una sección nueva, la 15, en `panel-base.css`** (la 13 y la 14 ya existen; se conserva la raya de título que lee `apoyo-hoja-panel.ts`), con dos partes:

1. **Valores:** ocho bloques generados, uno por negocio y modo, que no pintan ningún componente.
   - Selector: `html[data-aspecto="negocio"][data-modo="…"] :is(.marco-panel, .dialogo-velo)[data-tema="…"]` y, aparte, `html[data-aspecto="negocio"][data-modo="…"] .modo-telefono [data-tema="…"]`: en el teléfono el tema va en un hijo.
2. **Material:** `--i-material`, `--i-luz`, `--i-canto`, `--i-gesto`, `--i-acento`, `--i-peso-titulo`, `--i-espaciado-titulo`, `--e-lampara`, `--e-calado`, `--e-oro-canto` y `--e-fila`. En Productivo, material y luz valen lo mismo, sin reflejos ni sombra larga. Solo en Clásico valen `none`.

**Qué escribe cada bloque, y en qué formato.** La hoja usa dos formatos y mezclarlos deja colores inválidos:

| Variables | Formato | Por qué |
|---|---|---|
| `--e-*` (con `--e-aro-fuerte`; `--e-foco` y `--e-aro` salen de ahí) | Color entero: `rgb(20 32 70)` | Se usan sueltas |
| `--c-slate-*`, `--c-gold-*`, `--d-fondo`, `--d-tarjeta`, `--d-tarjeta-2`, `--superficie`, `--superficie-alta` | Canales: `20 32 70` | Se usan dentro de `rgb(var(…))` |
| `--pm-ac-*` | Las dos, como hoy | Solo con «Por negocio» |
| El resto de `--d-*` y `--pm-*` | Apunta a un `--e-*` | Sin números propios |

- **`.bg-white` en claro** es blanco puro y la hoja no: una regla con `data-aspecto="negocio"` lo hace leer `--e-superficie`. Le gana por peso, sin `!important`: el tope está justo (219 de 219).
- **Los valores se escriben una sola vez,** en `src/lib/identidad/paletas.ts`. `scripts/generar-identidad.mjs` escribe la parte 1, y una prueba compara las dos.
- **Las escalas viejas salen de los mismos valores,** así los 131 archivos que usan `slate-*` cambian solos:

| `--c-slate-*` | En claro | En oscuro | `--c-gold-*` | Sale de |
|---|---|---|---|---|
| 50 | Hoja 2 | Mesa | 50 y 100 | Acción suave |
| 100 | Mesa | Hoja | 200 y 300 | Mezcla de suave y trazo |
| 200 | Borde | Hoja 2 | 400 | Trazo |
| 300 | Borde, un paso más oscuro | Borde | 500 | Acción (relleno) en claro; trazo en oscuro |
| 400 | Texto 3 | Control | 600 | Mezcla |
| 500 | Texto 3, un paso más oscuro | Texto 3 | 700 a 950 | Acción (texto), hacia el texto |
| 600 y 700 | Texto 2 | Texto 2 | | |
| 800 a 950 | Texto | Texto | | |

  `text-slate-400` se usa como texto en 76 lugares: por eso el 400 da 4,5 o más en los ocho casos (5,5 el peor en claro, 4,7 en oscuro). La prueba recorre los pares que el panel usa de verdad. Donde `gold-500` hoy es relleno de un botón con letra, el botón pasa a `--e-oro` con `--e-tinta-oro`, que es el par medido.
- **Negocios juntos en una pantalla** (Todo lo pendiente, Resultados de los cuatro; el Inicio general sale de su muestra): la superficie es la de «Clásico», con el fondo y los materiales que fije esa muestra, y cada fila lleva **su sello, su canto y su forma de elegido**. Cuatro mesas distintas en una pantalla serían un muestrario. El bloque que ya hace `inherit` en `[data-tema]` anidados se conserva; por eso las piezas usan `--i-acento`, que **no se hereda**: si usaran `--e-oro`, el sello de Automotores saldría dorado.
- **Diálogos:** hoy copian el **primer** `[data-tema]` que encuentran (`dialogo-confirmar.tsx:72`, `campaign-live-modal.tsx:219`). En una lista de los cuatro negocios sería siempre VITA. Pasan a buscar `.marco-panel[data-tema]`, como `ayuda/eventos.ts:64`; sin marco, van en Clásico. Si la acción es de una fila, el diálogo dice el negocio con su nombre.
- **Las tarjetas y el fondo:** se editan los bloques «quedan quietas» y «Una sola capa fija» para que lean `--i-material` y `--i-canto`. No se agrega otra regla encima.
- **Color propio del lápiz:** el servidor no sabe si estás en claro u oscuro, y hoy escribe la escala como estilo en línea, que le gana a todo. `variablesAcento` pasa a escribir dos juegos con otro nombre (`--acento-claro-*` y `--acento-oscuro-*`) y la hoja elige uno por `data-modo`, **solo en Clásico**. Con «Por negocio» ese color cambia nada más que el sello, y el editor lo dice.
- **Los topes de `diseno-guardas` no suben,** y casi no hay margen (283 de 284 colores en hojas, 484 de 484 en componentes). Los bloques generados van en `rgb()`, y emblemas y escena usan variables o archivos `.svg`, sin colores escritos en el `.tsx`. Los `--pm-ac-*` y los `--rol-*` que casi no se pintan se retiran en 6H y los bajan.

**Preferencias.** Por dispositivo, en `localStorage`, y se aplican antes de pintar con el mismo `SCRIPT_MODO`. Un valor desconocido vale el de fábrica.

**Dónde se cambia.** En «Más», junto a «Modo oscuro»: «Modo: Productivo · Inmersivo» y «Aspecto: Clásico · Por negocio». También en Ctrl+K. Con vista previa en vivo: se toca y se ve.

### 3.7 La mesa de cada negocio en la Oficina

Para el plano 07, que la conecta con datos reales. Mismo plano de sala, mismos puestos y misma cámara: cambia lo que hay encima.

| | Mesa | Luz | Se ve | Señal de trabajo |
|---|---|---|---|---|
| VITA | Madera oscura y secante de cuero azul | Lámpara de escritorio, cálida | Carpetas con solapa y filete | Carpeta abierta sobre el secante |
| Marketing | Mesa de luz con borde de corte | La misma mesa ilumina | Pliegos con marcas de corte | Pliego sobre la luz |
| Compara | Dos tableros iguales, uno al lado del otro | Ventana difusa | Fichas de a dos | Dos fichas enfrentadas |
| Automotores | Chapa cepillada con regla en el canto | Tira fría rasante | Llaves colgadas en orden | Una llave descolgada sobre la mesa |

Sin caras reales, sin marcas de terceros y sin texto legible inventado.

### 3.8 Datos sensibles de Compara Tu Obra Social

La página 14 pide protegerlos en los listados. **En listas, Resumen e Inicio** no se muestran salud, edades ni cobertura actual: nombre, barrio, estado y próximo paso alcanzan. Hay dos lugares donde se cuelan por el texto libre:

| Lugar | Hoy | Queda, solo en Compara |
|---|---|---|
| Lista de chats (`conversation-list.tsx`, `previaLegible`) | Las primeras líneas del último mensaje | «Te escribió» o «Le escribiste», con la hora y el motivo del grupo. El mensaje se lee al abrir (6C) |
| Captados (`contactos/captados/page.tsx`, `textoMotivoInteres`) | El motivo tal como llegó | «Cumplió el criterio de captado». El motivo se lee en la ficha (6D) |

 **La ficha queda como está,** porque él pidió ver ahí los datos del Excel (27/11).

### 3.9 Contratos

```ts
// src/lib/identidad/identidad.ts
export type Aspecto = "clasico" | "negocio";
export type Experiencia = "productivo" | "inmersivo";
export type Calidad = "plena" | "justa";
export interface Paleta { fondo: string; superficie: string; superficie2: string; calado: string; borde: string; control: string;
  texto: string; texto2: string; texto3: string; accion: string; accionTexto: string; tinta: string; accionSuave: string; accionCanto: string; trazo: string }
export const PALETAS: Record<SlugPerfil, Record<Modo, Paleta>>;
export const EXPERIENCIA_DE_FABRICA: Experiencia | "segun-equipo";   // "productivo" hasta el «este sí»
export function escalasDesde(p: Paleta, modo: Modo): { slate: Record<number, string>; gold: Record<number, string> };
export function leerAspecto(v: unknown): Aspecto;           // desconocido → "clasico"
export function leerExperiencia(v: unknown): Experiencia;   // desconocido → "productivo"
```

| Componente (`src/components/identidad/`) | Qué hace |
|---|---|
| `<Canto />` | El canto de la tarjeta principal. Decorativo: `aria-hidden`, sin tocar el orden |
| `<Sello slug />` | Placa del logo; por dentro usa `LogoPerfil` |
| `<Emblema slug cual />` | Dibujo del estado vacío |
| `<Trazo tipo datos />` | El gráfico chico, con la forma del negocio y su tabla |
| `<EscenaMesa slug pendientes enCurso alTocar />` | La mesa: imagen primero, 3D después si el equipo puede. El 3D va en un paquete aparte que se pide solo ahí |
| `<SelectorExperiencia />` | Los dos interruptores |
| `conservarAncla(contenedor)` | Repone la primera fila visible |

`Canto`, `Sello`, `Emblema` y `Trazo` leen el `data-tema` de su contenedor: **no hay un componente por negocio**.

## 4. Lotes

**Empieza después del plano 03 completo** (paso 9 de su orden de construcción), con 04 y 05 terminados: usa sus pantallas nuevas y así nadie pisa `panel-base.css`.

| Lote | Objetivo | Depende de | Tamaño |
|---|---|---|---|
| 6-0 Base | Valores, atributos y parte 1 de la sección 15 | 3G | Mediano |
| 6A Piezas | Las seis piezas, material, escena y selector | 6-0 | Grande |
| 6B Inicio | Inicio general y de cada negocio | 6A | Mediano |
| 6C Conversaciones | Lista, chat y ficha del chat | 6A | Mediano |
| 6M Muestra | La misma tarea con los cuatro estilos | 6B y 6C | Chico |
| — | **Su «este sí».** Sin eso no se sigue | 6M | — |
| 6D Personas y resultados | Listas, fichas, agenda y resultados | «Este sí» | Mediano |
| 6E Campañas y contenido | Campañas, bases, plantillas y redes | «Este sí» | Mediano |
| 6F Sistema | Ajustes, bots, salud y ayuda | «Este sí» | Mediano |
| 6H Limpieza | Sacar lo que ya nadie usa | 6D, 6E y 6F | Chico |
| 6G Pruebas | Navegador y documentos | 6M la primera vez; 6H la segunda | Mediano |

6B y 6C corren a la vez; 6D, 6E y 6F, también. **`panel-base.css` pasa de mano en mano, nunca a la vez:** 6-0, después 6A y al final 6H. Si otro lote necesita algo de ahí, lo pide.

### 6-0 · Base

- **Archivos:** `src/lib/identidad/{identidad,paletas,ancla}.ts`, `scripts/generar-identidad.mjs` (nuevos), `src/lib/modo.ts`, `src/lib/acento.ts`, `src/lib/premium/rubros.ts`, `src/components/perfiles/{marco-perfil,perfil-selector}.tsx` (solo el estilo del lápiz), `src/app/panel-base.css`, `tests/unitarias/etapa5-paletas.test.ts`, `etapa5-atributos.test.ts` (nuevos), `contraste-acento`, `premium-paleta`, `diseno-panel`, `diseno-guardas`, `retoque-visual-1012`, `puntaje-y-acento`, `cajas-sin-pastel` y `aceptacion-accesibilidad` (`.test.ts` en `tests/unitarias/`).
- **`layout.tsx` no se toca:** ya inserta `SCRIPT_MODO`.
- **Hace:** 3.4 y los valores de 3.6. Corrige `--pm-ac-*`, solo en «Por negocio», con un tono de cada marca que pase las pruebas actuales (4,5 y 7), y el color propio en oscuro.
- **Prueba:** cada par de la tabla de contraste, en los ocho casos, y los mínimos de distancia entre negocios; ningún `rgb(var(…))` recibe un color entero; las escalas derivadas, en los pares que se usan; el CSS generado es igual a `paletas.ts`; con `clasico` y `productivo` no se aplica ninguna regla nueva; un valor guardado roto da el de fábrica; los topes no suben.

### 6A · Piezas

- **Archivos:** `src/app/panel-base.css` (después de 6-0), `src/components/identidad/**` (nuevo), `src/components/campanas/campaign-live-modal.tsx`, `src/components/ui/{logo-perfil,selector-modo,diseno,dialogo-confirmar,esqueleto-pagina,stat-card,tarjeta-luz,medallon}.tsx`, `src/components/premium/**`, `src/components/vivo/entrada.tsx`, `src/components/{menu-perfil,menu-mas}.tsx`, `src/components/navegacion/**`, `src/components/perfiles/encabezado-panel.tsx`, `src/components/ayuda/{paleta-busqueda,atajos-globales}.tsx`, `src/lib/paleta-busqueda.ts`, `public/identidad/**` (nuevo), `tests/unitarias/etapa5-piezas.test.ts` (nuevo), `premium-bento-paralaje`, `diseno-emil-1112` y `revision-direccion-1112`. Estas dos últimas miran archivos de varios lotes: 6A las parte por pantalla y cada lote se queda con su parte, como hizo 3-0.
- **Hace:** 3.3, 3.5, la parte 2 de la sección 15 y el selector. Aclara cuándo va cada tarjeta: la de `ui/diseno` si es un enlace; la de `premium`, si no. No se unen: la de `premium` no admite enlace.
- **Hasta tener la imagen de la Oficina,** `EscenaMesa` usa un dibujo SVG de la mesa. No frena.
- **Prueba:** cambiar de modo no desmonta (el mismo nodo, con texto escrito y foco); el canto no entra en el orden de lectura; el gráfico tiene su tabla; con siete pendientes, seis lámparas y «+1»; `null` no enciende ninguna y dice «sin dato».

### 6B · Inicio

- **Archivos:** `src/app/perfiles/**`, `src/components/portada/**`, `src/app/hoy/page.tsx`, `src/components/inicio/{tablero-hoy,hoy-bento}.tsx`, `tests/unitarias/etapa5-inicio.test.ts` (nuevo) y las del plano 03 que miran estos archivos (`etapa3-portada`, `etapa3-inicio-negocio`) y `hoy-piden-persona-1912`.
- **Prueba:** el orden de los bloques y las acciones es el mismo en los cuatro y en los dos modos; en 390 × 664 «Lo que sigue» se ve entero.

### 6C · Conversaciones

- **Archivos:** `src/components/chats/**`, `src/components/inbox/**`, `src/components/chat/**`, `src/components/ficha/**`, `src/app/chats-campanas.css`, `tests/unitarias/etapa5-conversaciones.test.ts` (nuevo), `etapa4-lista`, `chat-marco` e `hilo-ventana-atencion-2512`.
- **Hace:** densidad de las filas, lo elegido, la profundidad de tres columnas, quién atiende con palabra y la vista previa de Compara (3.8). **No** toca envíos, consultas ni reglas.
- **Prueba:** alternar con un borrador, un filtro y un chat abierto conserva los tres, la fila y el cursor.

### 6M · Muestra

- **Hay una segunda versión, del 26/12, lista para que la revise Dirección y se la lleve al dueño.** Es una página privada, con copia en `muestra-6m-2/` (cómo abrirla en su `LEEME.md`, capturas en `capturas/`). Usa la sala, los materiales y la luz del Inicio aprobado (orden 59). **No está en el panel.**

| Pide la orden 55 | Cómo quedó |
|---|---|
| Que se entienda | Un titular («4 personas esperan tu respuesta») y un botón principal («Responder a Ana») |
| Materiales, luz y sombra | Cuero, trama de imprenta, tejido y aluminio, con canto, costura o remaches y la luz siempre de arriba a la izquierda |
| Fondo que es un lugar | El escritorio de ese negocio en la sala. En PC con placa es 3D en vivo; si no, una foto de la misma escena |
| 3D que sirve | El monitor muestra las cifras de ese negocio y baja al contestar; cambiar de negocio mueve la cámara y entrar a la bandeja la acerca |
| Funciones | Contestar, plantilla de más de 24 h, derivar y deshacer, recordar, buscar, decidir y pedirle a Jarvis |
| Sin pasteles | De día las hojas son papel, cartón, lino y aluminio neutros; el menú sigue profundo |

- **Reglas que salieron de hacerla y pasan a 6A–6C:** adentro de un negocio la pared queda apagada y los otros monitores también, porque mostraban cifras ajenas; lo derivado sale de «esperan»; quien todavía puede recibir una respuesta libre va antes que quien pasó las 24 h; Productivo muestra la lista de quienes esperan en el Inicio y el tiempo de espera junto al nombre; en notebook (720 de alto) las tarjetas nunca se achican: se desplazan; lo que Jarvis acorta conserva siempre la pregunta.
- **Ajustes de Dirección (26/12):** en celular la escena va arriba, sola, y el texto siempre debajo: nunca encima de una figura. En «Para decidir», cada botón dice qué hace («Sumar» / «No sumar», no solo ✓ y ✗) y se deshace. Conversaciones suma, con los textos del chat real, «Atiende el asistente», el aviso de que al enviar se pausa, por qué línea entró, adjuntar y el estado del mensaje, incluido «No entregado» con su motivo en Incidencias.
- **Del chat real no están en la muestra y tienen lugar decidido para 6C:** teléfono, etiquetas y ficha, detrás de «Ver ficha» en el encabezado; el filtro Penal, como sexto botón de la lista, solo en VITA; audios y archivos, dentro de la burbuja; «Leyó hasta…», «Releer», «Otro momento» y «Copiar resumen», en la columna de Jarvis; filtros y páginas, solo en Todas. La lista no puede mostrar menos filas que hoy: 7 enteras en 1440×900 y 5 en 1366×768.
- **Comprobado:** 233 controles automáticos sin fallas (32 combinaciones, 13 anchos, recorrido completo, teclado, textos cortados y botones tapados), contraste medido sobre la imagen y una revisión independiente, cuyos hallazgos están corregidos. **Sin comprobar:** teléfono real, Safari, lector de pantalla y la fluidez del 3D en una PC con placa. **No trae** el Clásico al lado: es el panel de hoy.
- **La primera versión, del 25/12, no alcanzaba para pedir el «este sí».** Es una página privada, con copia en `muestra-6m/`. Contra la orden 55:

| Pide | Cómo está la muestra |
|---|---|
| Que se entienda | Bien: una acción principal, y la tarea se hace de punta a punta |
| Reconocerla sin logo y en gris | Bien, por las seis piezas |
| Funciones y accesibilidad | Bien, probado en navegador. Falta un lector de pantalla y un teléfono real |
| Textura y materiales | **Corta:** apenas se nota; son patrones repetidos |
| Luz y sombra | **A medias:** hay canto y sombra, sin espesor ni reflejos |
| Fondo | **No está:** color liso |
| 3D y realismo | **No está:** la mesa es un dibujo plano |
| Animación | **Corta:** solo entradas; la escena no tiene vida |

- **Sirve de base** para paletas, piezas, modos y recorrido. **No se le lleva al dueño como definitiva.** La segunda versión se hace después del «este sí» del Inicio, con las mesas de 7E-0 (turnos en `ORDEN.md`): parte de esa muestra aprobada y suma lo que falta en la bandeja, para que las dos hablen el mismo idioma. `src/app/diseno-muestra/**` queda libre.
- **Lo que cambió al verla:** el claro sin pasteles y con lomo oscuro (3.4); en Conversaciones de escritorio el canto va solo en el encabezado del chat, no también en la ficha; el título «Inicio» baja a 18 para no competir con «Lo que sigue»; en claro, los campos para escribir son blancos: calados parecían deshabilitados.
- **Hace:** una sola pantalla con **la misma tarea** (abrir Inicio, contestarle a una persona y volver) en los cuatro negocios, los dos modos, claro y oscuro, con datos inventados. Botones: «Este sí», «Ajustar esto…» y, al lado, el Clásico de hoy. La respuesta queda como una decisión del Cerebro; no cambia nada sola.

### 6D · Personas y resultados

- **Archivos:** `src/components/{contactos,captados,derivaciones,compradores,prospectos,cartera,agenda,recordatorios,resultados,estadisticas}/**`, `src/app/{ficha,resultados,contactos,oportunidades,prospectos-por-base,descartados}/**`, `src/app/(dashboard)/{prospectos,agenda,estadisticas,casos-cerrados}/**`, `tests/unitarias/etapa5-personas.test.ts` (nuevo).
- **Hace:** pasa a `--e-*` lo que toque, y 3.8. Civil o Penal ya se ve junto al nombre en las dos fichas (`AreaDelCaso`): se conserva.

### 6E · Campañas y contenido

- **Archivos:** `src/components/{campanas,bases,marketing,plantillas,contenido,redes,wasender,seguimiento}/**` (menos `campaign-live-modal`, de 6A), `src/app/{redes,contenido,wasender}/**`, `src/app/(dashboard)/{campanas,bases,seguimiento}/**`, `src/app/panel/marketing/**` (menos `chats`, de 6C), `tests/unitarias/etapa5-campanas.test.ts` (nuevo).
- **Cuidado:** solo aspecto. Ninguna campaña, envío ni publicación cambia. Las piezas para redes (`redes-pieza`, `piezas`) **no se tocan**.

### 6F · Sistema

- **Archivos:** `src/components/{agentes,asistente,salud,configuracion,bandeja,resumen,decisiones,nivel,adjuntos,revision,limpieza,derivar,ia,laboratorio,telefono}/**`, `src/components/{perfiles,vivo,inicio}/**` que no son de 6-0, 6A, 6B ni del ingreso, `src/components/accion-con-pin.tsx`, `src/app/{resumen,incidencias,limpieza,revision,salud,derivar,meta,telefono,asistente,bandeja,laboratorio,biblioteca-agentes,comparacion-agentes}/**`, `src/app/(dashboard)/{agentes,configuracion}/**`, las hojas `premium-clasico.css`, `premium-fondo.css` y `mas-premium.css`, `resumen-en-lugar-2412`, `src/components/ui/**` que no son de 6A, `tests/unitarias/etapa5-sistema.test.ts` (nuevo).
- **Cuidado:** en `agentes`, solo clases: ni textos, ni entrenamiento, ni versiones (orden 32).
- **Hace además:** en Bandeja, `PropuestaCodigo` deja de verse gris; en el Asistente y en Redes, los velos `slate-950` que en oscuro aclaran.

### 6H · Limpieza

- **Archivos:** `src/app/panel-base.css`, `src/lib/marca.ts` (`ROLES`), `src/app/archivo-estilos/**`, `tests/unitarias/{marca,diseno-guardas}.test.ts`.
- **Hace:** archiva las reglas que ya no pinta nadie, comprobado con `docs/archivo-css/verificar-selectores.mjs`, y baja los topes.

### 6G · Pruebas

- **Archivos:** `tests/laboratorio/recorridos/identidades.cjs`, `docs/ejecucion-plan-2512/etapa5/{ENTREGA,INFORME}.md` (nuevos).
- **Pide a quien dirige** actualizar `cerebro/diseno-panel.md`: la regla de que el color del rubro va solo en chip, logo o insignia pasa a «en Clásico», y se suma esta identidad. Recién con su «este sí».

**Una pantalla que no está en ningún lote** cambia sola por las escalas (3.6) y nadie la edita. 6G las recorre una por una y anota las que quedaron mal: esa lista vuelve al lote que corresponda.

**Fuera de estos lotes:** `src/components/{cerebro,oficina}/**` (07), `src/components/{jarvis,claude}/**` (02) y `src/components/acceso/**` (ingreso).

## 5. Pruebas de aceptación

La condición del plan: «Los dos modos conservan acciones y datos. Verificar estados vacíos, errores y zoom».

| # | Caso | Resultado exigido |
|---|---|---|
| 1 | Cuatro capturas de la misma tarea, con nombre y logo tapados | Se reconoce cada negocio por sus piezas |
| 2 | Las mismas, en escala de grises | También. VITA y Automotores no se confunden |
| 3 | Las mismas, superpuestas | Cada acción está en el mismo lugar, con 2 px de tolerancia |
| 4 | Alternar modo con filtro, chat abierto, borrador a medio escribir y lista desplazada | Todo sigue, incluido el cursor; la primera fila visible es la misma |
| 5 | Alternar claro y oscuro, y aspecto | Ídem, sin destello al recargar |
| 6 | Lista de acciones y datos de cada pantalla en los dos modos | Idéntica |
| 7 | Contraste en las pantallas de 6B y 6C, ocho combinaciones por modo | 4,5 en texto y 3 en controles y foco. La textura no lo baja. El foco es del color del negocio |
| 8 | Zoom al 200 %, nombre de 60 letras, «—», miles y millones | Nada encimado ni cortado; cifras alineadas por su base |
| 9 | Celular con teclado abierto, en Inmersivo | «Enviar» a la vista; sin escena |
| 10 | Vacío, cargando y error, en los cuatro | Emblema y salida; esqueleto con la forma real; el error se lee como error, no como marca |
| 11 | Reducir movimiento | Nada se desplaza; todo se entiende |
| 12 | Colores forzados del sistema y simulación de daltonismo | Los estados se distinguen por ícono y palabra |
| 13 | Equipo justo, en Inmersivo | Baja la resolución y pasa a imagen; ninguna acción desaparece y el fondo no queda liso |
| 14 | Primera vez, sin elegir nada | Antes del «este sí», como hoy. Después, «Por negocio», y Clásico a un toque |
| 15 | VITA en una pestaña y Marketing en otra | Cada una con su identidad |
| 16 | Diálogo, búsqueda y ayuda abiertos desde cada negocio, y desde una fila de Marketing en «Todo lo pendiente» | Con la identidad de ese negocio; en la vista general, Clásico y con el negocio escrito. Nunca la de otro |
| 17 | Color propio guardado con el lápiz, en oscuro | Se lee |
| 18 | Listas de Compara Tu Obra Social, con un último mensaje que habla de una enfermedad | No se lee en la lista, en Captados ni en el Inicio; sí al abrir el chat |
| 19 | La escena con 0, 4 y 9 pendientes, y sin poder leer | 0, 4 y 6 con «+3»; «sin dato», sin lámparas inventadas. En Productivo, el mismo número en el renglón |
| 20 | Un formulario, una tabla y un panel con `bg-white` en cada negocio | Sin parches grises ni blancos ajenos a la hoja |
| 21 | Un recorte de 200 px de una hoja y del fondo de cada negocio, sin texto | Alguien que no lo conoce dice de qué material es |
| 22 | Captura al lado de una plantilla de panel oscuro, en computadora y celular | No se parecen |
| 23 | La sombra y el canto de todo lo que se ve en una pantalla | Una sola dirección de luz |
| 24 | Tocar cada objeto de la escena, y lo mismo sin 3D | Abre lo mismo que su botón, con el mismo número |
| 25 | Equipo común, con la escena en 3D | Se puede usar a los 2 segundos y se mueve fluida; se informa el número |
| 26 | Revisión final | La hace alguien distinto del que la dibujó |

**Se graba** abrir, desplazar, actuar y volver, y se mira el momento del clic, un cuadro intermedio y el final (página 28).

**Presupuesto por pantalla:** primero las acciones. La identidad suma como mucho 12 KB de CSS. Las texturas y la imagen de la escena se piden después de lo útil, solo las del negocio abierto, hasta 300 KB en total. El 3D va aparte: se pide solo en el Inicio, si el equipo puede, y su peso lo fija 7-0 con lo medido. La apertura no empeora contra la medición de la ola 1; si empeora, **primero baja la resolución**, después el 3D pasa a imagen, y nunca se pierde una función.

## 6. Riesgos y vuelta atrás

| Riesgo | Cómo se evita |
|---|---|
| Que salga genérico | Cada pieza viene del oficio, no de un color, y el material se reconoce solo. Lo miden las pruebas 1, 21 y 22, y él decide en 6M antes de extenderlo |
| Que el 3D haga lento el panel | Imagen primero, 3D después y solo en el Inicio; se pausa y baja de resolución |
| Que parezca un disfraz | Una pieza por zona, y la estructura es la misma |
| Sumar otra capa | Una sección con valores, topes que no suben y 6H que saca |
| Una clase vieja queda ilegible | Las escalas salen de los mismos valores y se prueban los pares usados |
| Confundir marca y estado | La regla de forma y palabra (3.4) y la prueba 12 |
| Que Inmersivo moleste para trabajar | Se cambia con un toque y queda guardado; en el celular abre en Productivo |
| Pisarse con 01, 02, 07 y 08 | Sus carpetas quedan afuera. El cruce fino se hace cuando estén escritos |

**Volver atrás:** «Aspecto: Clásico» deshace todo en el acto, sin publicar. Para el resto, se revierte por lote; 6-0 es el último. No hay base.

**Si se frena a mitad de camino:** con 6-0 y 6A no cambia nada a la vista. Con 6B y 6C, solo cambia para quien elige «Por negocio», y las demás pantallas ya toman los colores por las escalas.

## 7. Decisiones del dueño

| # | Decisión | Recomendación y valor por defecto |
|---|---|---|
| 1 | **«Este sí» sobre la muestra (6M)** | Es la única que frena, porque así lo pediste: nada en serie sin un modelo aprobado. Mientras tanto el panel queda en Clásico, y en 6D, 6E y 6F se adelanta solo lo que en Clásico no cambia de aspecto |
| 2 | Con qué modo abre después de aprobarlo | Inmersivo en computadora y Productivo en el celular. Hasta entonces, Productivo |
| 3 | Automotores en grafito y aluminio, con azul en la acción | Sí: en azul marino se confundía con VITA |

**Ya decidido, no se pregunta:** una identidad por negocio, dos modos que comparten funciones, una sola tipografía, los datos de salud de Compara fuera de las listas (página 14) y que redes y web no se tocan.

## 8. Qué no entra

Redes, web, logos y piezas · la escena 3D de la Oficina y el universo del Cerebro (07; de ahí salen el motor y las mesas) · el dibujo del Inicio (su muestra) · Jarvis por dentro (02) · el ingreso · tipografías nuevas · imágenes o generadores pagos · preferencias en la base.
