# Revisión independiente del inicio nuevo (26/12, 10:30)

Cuatro revisores y un verificador por cada uno, sobre `ee09ee9d`. Solo quedan las fallas confirmadas. Las dos de la pared negra y el cartel ya se corrigieron en `9d547b8f` y no figuran.

## 1. Un negocio dice «Al día» aunque tenga captados sin derivar (grave)

- **Dónde:** src/lib/portada/sala.ts:76-79 (textoEsperan) y src/components/sala/sala-inicio.tsx:473 y 487
- **Qué pasa:** Compara tiene 0 personas esperando y 2 captados sin derivar. En la sala su cartel dice «Compara · Al día», y lo mismo oye el lector de pantalla. Si en otro negocio espera alguien, el saludo habla solo de los que esperan y no nombra esos captados: hay que abrir la ficha para enterarse (sin 3D no aparecen en ningún otro lado de la sala). Debería decir «2 sin derivar» o no afirmar «Al día». La portada anterior mostraba el aviso «2 captados sin derivar» y solo ponía «Todo al día» con todo leído y nada pendiente (src/lib/perfiles-stats.ts:131).
- **Arreglo más chico:** En textoEsperan (src/lib/portada/sala.ts:76-79) recibir el negocio entero: con 0 esperando y captados mayor que 0, decir «2 sin derivar»; «Al día» solo si las dos cifras se leyeron y están en 0; si no se leyeron los captados, «Nadie espera». Usarlo en sala-inicio.tsx:473, 487 y 513.

## 2. Los captados sin derivar ya no se ven al entrar (grave)

- **Dónde:** src/components/sala/sala-inicio.tsx:487 (la chapa solo dice cuántos esperan) y src/lib/portada/sala.ts:89-95 (el saludo los nombra solo si no espera nadie). Antes: src/components/perfiles/selector-pc.tsx:127-130, como aviso urgente
- **Qué pasa:** El dueño entra con 26 personas esperando y 10 captados sin derivar (4 de VITA y 2 de cada uno de los otros). Lee «26 personas esperan tu respuesta» y en las chapas «10 esperan», «4 esperan»… Nada dice que hay captados para derivar. La pared del 3D muestra solo a los que esperan. Los monitores de los escritorios traen el número, pero a 1440x900, 1366x650 y en celular no se lee. La portada anterior lo ponía primero en cada tarjeta, en naranja: «4 captados sin derivar». Ahora hay que sospecharlo y tocar «¿Qué falta derivar?» o entrar a cada negocio. Debería verse la cantidad al entrar, por negocio o en total. En «Ver como lista» sí aparece.
- **Arreglo más chico:** Que la chapa sume los captados («10 esperan · 4 sin derivar»; con 0 esperando, «4 sin derivar») y que «Al día» salga solo si las dos cifras se leyeron y son cero. Se toca en src/lib/portada/sala.ts:77-80 y src/components/sala/sala-inicio.tsx:473 y 487.

## 3. Lo que se le pide a Jarvis llega escrito, pero fuera de la pantalla: parece que se perdió (grave)

- **Dónde:** src/components/sala/sala-inicio.tsx:320 (abre /asistente sin llevar a la caja) y src/components/asistente/chat-asistente-general.tsx:162-163 (escribe el texto sin mostrarlo ni darle el foco)
- **Qué pasa:** El dueño escribe «Prepará un mensaje corto para los que no contestaron en VITA» y toca «Pedir». Se abre una página que dice «Tu secretario de todo el panel» con cuadros de la semana. Su texto no se ve por ningún lado y nada le avisa que falta mandarlo. La caja está mucho más abajo: en la PC a 1.506 px con una pantalla de 900; en el celular a 2.065 px con una pantalla de 844. Además, en el celular la tercera línea del texto queda cortada. Tendría que ver la caja con su pedido y el cursor puesto. Pasa con todo pedido que no sea una de las tres preguntas.
- **Arreglo más chico:** En chat-asistente-general.tsx:162-163, cuando llega un pedido del inicio, poner el foco en la caja y traerla al centro de la pantalla (entrada.current: focus y scrollIntoView, después de escribir el texto), con un aviso corto: «Revisalo y tocá Enviar». Borrar el pedido guardado recién al enviarlo, no al leerlo.

## 4. Cifras de hace una hora se ven como si fueran de ahora (media)

- **Dónde:** src/components/sala/sala-inicio.tsx:160 y 415-421 (también 149)
- **Qué pasa:** Cuando la base tarda, el servidor manda el último dato con su hora. La portada anterior la ponía en cada tarjeta («Algunos datos son de las 08:49: todavía no se pudieron actualizar»). En la sala: 1) si lo viejo son las cifras de la semana, no se avisa en ningún lado: VITA muestra «52 escribieron esta semana» de hace una hora; 2) si lo viejo es «esperan» o «sin derivar», se avisa solo en el saludo y sin decir de qué negocio: desaparece al abrir la ficha, al preguntarle a Jarvis y en «Ver como lista», que queda guardada como preferencia; 3) si el pedido automático nunca trae la semana, queda la primera lectura, sin hora, todo el tiempo que la página siga abierta. Debería decir la hora al lado de la cifra, como antes.
- **Arreglo más chico:** Llevar la hora en cada NegocioSala usando horaDeAntes(p, cifras) (ya existe en src/lib/cifras/anterior.ts), y mostrar textoDeAntes en la ficha, en la respuesta de Jarvis y en la lista. En el saludo, contar también la hora de la semana.

## 5. Dice «Quedaste al día» y «Está todo contestado» con un dato viejo (media)

- **Dónde:** src/lib/portada/sala.ts:94 y 139-141; negociosDeSala (líneas 45-55) descarta la hora del dato
- **Qué pasa:** Todo en 0, pero lo de VITA es de hace una hora porque no se pudo renovar. La sala dice «Nadie espera tu respuesta. Buen día. Quedaste al día.» y abajo, en chico, «Algunos datos son de las 08:49». Si le pregunta a Jarvis: «No espera nadie. Está todo contestado.», sin ninguna aclaración. La regla del panel (src/lib/cifras/anterior.ts:1-5) es que con datos viejos nunca se afirma eso, y la tarjeta anterior no lo afirmaba.
- **Arreglo más chico:** Junto con la anterior: si algún negocio trae hora vieja, no afirmar «Quedaste al día», «Está todo contestado» ni «Al día». Decir, por ejemplo, «A las 09:04 no esperaba nadie en VITA».

## 6. En un iPhone sin actualizar (iOS anterior a 17.4), tocar «Decisiones» tira abajo todo el inicio (media)

- **Dónde:** src/components/sala/sala-inicio.tsx:335
- **Qué pasa:** La persona entra desde un iPhone o iPad con iOS 16 a 17.3 (o una Mac con Safari anterior a 17.4) y toca «Decisiones» («Depende de vos» en pantallas anchas). Ve la pantalla de error «No se pudieron cargar los perfiles. Revisá la conexión» en lugar del inicio. Debería abrirse la lista de decisiones. El botón usa checkVisibility, que esos Safari no tienen. En todo el panel se usa solo acá, así que la portada anterior no tenía este problema. Con «Reintentar» el inicio se puede volver a cargar, pero la columna no se abre desde ese botón.
- **Arreglo más chico:** En sala-inicio.tsx:335, cambiar «?.checkVisibility()» por una medida que tienen todos: «!!document.getElementById("sv-decisiones")?.getClientRects().length». Una línea.

## 7. «Probar el 3D igual» en una PC sin placa deja el inicio casi inutilizable, queda guardado y no hay opción para sacarlo (media)

- **Dónde:** src/components/sala/sala-inicio.tsx:391-403; src/components/sala/usar-motor.ts:18-20
- **Qué pasa:** En una PC sin placa de video, la persona toca «Más» → «Probar el 3D igual». La página recarga, los cuatro negocios desaparecen unos 13 segundos y los toques casi no responden. En las visitas siguientes pasa lo mismo, porque la preferencia queda guardada en el navegador. El menú ya no ofrece volver a la foto: el botón solo existe cuando no hay 3D. Debería poder deshacerse desde el mismo lugar, o volver solo a la foto si anda a los saltos. La única salida es indirecta (llegar a tocar «Ver como lista» o «Quitar movimiento») y nada lo avisa.
- **Arreglo más chico:** En el menú «Más», cuando hay 3D y «sala-3d» está en «si», mostrar «Volver a la foto»: guarda la preferencia vacía y recarga. Para no depender de un menú que no responde, usar-motor.ts puede además borrar la preferencia y pasar a la foto si, ya en la calidad mínima, sigue a menos de unos 5 cuadros por segundo.

## 8. En el celular, apenas aparecen las cifras el inicio queda trabado 2 a 3 segundos (media)

- **Dónde:** src/components/sala/usar-motor.ts:62-68 y 73 (sin 3D dibuja igual las cuatro pantallas de la lista, que nadie abrió) y src/components/sala/sala-inicio.tsx:479 (vuelve a dibujar al tocar)
- **Qué pasa:** Abre el inicio en el celular, ve «VITA · 10 esperan» y lo toca enseguida: no pasa nada durante 2 a 3 segundos. Si por eso toca otra vez, el segundo toque cae sobre la ficha recién abierta y termina en una lista que no pidió: desde VITA, la de quienes esperan; desde Automotores, los captados por derivar o los que escribieron. La ficha tendría que abrirse al primer toque. Se vuelve a trabar cada vez que regresa de un chat (1,1 s).
- **Arreglo más chico:** Sin 3D, no armar las pantallas hasta que se abra la lista. En los dos casos, dibujarlas una sola vez (hoy se repiten al armar, al llegar la letra y al llegar los datos), de a una y dejando respirar a la página entre una y otra.

## 9. En la PC, cuando entra el 3D los cuatro negocios desaparecen y vuelven en otro lugar (media)

- **Dónde:** src/components/sala/usar-motor.ts:90 (avisa «3D listo» antes del primer dibujo), src/components/sala/sala.css:102-103 y src/components/sala/motor.js:1946 (recién ahí los ubica)
- **Qué pasa:** Abre el inicio y lleva el mouse a VITA, en la fila de abajo. Al terminar de cargar el 3D, los cuatro botones se van fuera de la pantalla (arriba a la izquierda) y reaparecen sobre los escritorios, unos 300 px más arriba. Si hace clic en ese momento, no pasa nada. Pasa en cada visita. Tendrían que quedarse donde están hasta tener su lugar nuevo, sin perder el clic.
- **Arreglo más chico:** No pasar los botones al modo 3D (data-estado="3d" en sala.css:102-105) hasta que el motor los haya ubicado por primera vez, y llevarlos al lugar nuevo con un movimiento corto. Si el mouse o el foco está sobre uno, esperar a que salga.

## 10. «Depende de vos» no se cierra con «atrás» ni con Escape: «atrás» te saca del inicio (media)

- **Dónde:** src/components/sala/sala-inicio.tsx:114, 209-211 y 335 (no entra en el historial ni en el Escape); src/components/sala/sala.css:166
- **Qué pasa:** En el celular toca «Decisiones» y el panel tapa los negocios y a Jarvis. Hace «atrás» para cerrarlo y sale del inicio a la pantalla anterior; tendría que quedarse en el inicio. Con teclado, Escape no hace nada. En notebook, el panel abierto tapa a Automotores y el botón «Pedir», y el foco del teclado pasa por Automotores sin que se vea. La entrega dice que Escape y «atrás» cierran lo abierto: vale para la ficha y para Jarvis, no para esto.
- **Arreglo más chico:** Sumar «decisiones» a lo que ya maneja abrir/cerrar (historial y Escape) cuando el panel va encima, por debajo de 1380 px. Alcanza con reutilizar el mecanismo de la ficha.

## 11. El saludo da un total de captados incompleto sin avisar que falta un negocio (baja)

- **Dónde:** src/lib/portada/sala.ts:91-93
- **Qué pasa:** No espera nadie, la cifra de captados de VITA no se pudo leer (es la consulta más pesada) y Marketing tiene 3. El dueño lee: «Nadie espera tu respuesta. Buen día. Quedan 3 captados sin derivar; empezá por Marketing.» VITA no se nombra y su cartel dice «Al día». Debería agregar «No pude leer VITA». El aviso solo sale cuando el total leído da 0. Además, con uno solo dice «Quedan 1 captado sin derivar».
- **Arreglo más chico:** En src/lib/portada/sala.ts:92 agregar sinLeer de los captados al final del texto y usar plural(d.total, "Queda", "Quedan").

## 12. La pared grande muestra «0 personas esperan respuesta» con negocios sin leer (baja)

- **Dónde:** src/components/sala/motor.js:311-323 y 2405-2417 (fuente: docs/ejecucion-plan-2512/muestra-inicio/pantallas.js:294-306); src/lib/portada/sala.ts:122
- **Qué pasa:** En la PC con 3D, VITA y Marketing no se pudieron leer y los otros dos están en 0. El saludo dice bien «Falta leer una parte», pero la pared pone en gigante «0 personas esperan respuesta», sin ninguna aclaración salvo dos rayitas en las filas. Con VITA sin leer y 3 en el resto pone «3 personas esperan». Debería mostrar «—» o decir que falta leer. Pasa lo mismo con la nota de la respuesta de la semana («3 captados desde el lunes» con los captados de un negocio sin leer).
- **Arreglo más chico:** En la fuente docs/ejecucion-plan-2512/muestra-inicio/pantallas.js (hoy): si falta algún negocio, mostrar «—» cuando la suma da 0, o agregar «falta leer una parte». Después, volver a armar el motor. En sala.ts:122, no poner la nota si los captados están incompletos.

## 13. Un negocio inactivo queda para siempre como falla de lectura (baja)

- **Dónde:** src/lib/portada/sala.ts:45-55 y 88-90
- **Qué pasa:** Si Marketing se desactiva en la base, la portada anterior mostraba tres tarjetas. La sala muestra «Marketing · Sin dato», agrega «No pude leer Marketing» en el saludo y en Jarvis, y sigue igual después de cada actualización. Con todo en 0 dice «Falta leer una parte» y nunca llega a «Quedaste al día». Debería sacarlo o decir que está pausado. Es baja porque el panel no tiene botón para desactivar un negocio: solo se hace desde la base.
- **Arreglo más chico:** En negociosDeSala (src/lib/portada/sala.ts:45), si llegó la lista de negocios y uno no está, marcarlo «En pausa» y no contarlo como falla de lectura.

## 14. Jarvis dice «No pude leer» a los cuatro negocios cuando todavía está leyendo (baja)

- **Dónde:** src/components/sala/sala-inicio.tsx:158 (y 553 para la ficha)
- **Qué pasa:** El dueño abre el inicio y toca enseguida «¿Quién espera respuesta?». Jarvis contesta «No pude leer VITA, Marketing, Compara y Automotores», con rayas en los cuatro, y a los segundos cambia solo a «Hay 26 personas esperando». Puede durar hasta 5 s, que es el tope de lectura. La ficha abierta en ese momento muestra «—» (sin dato). El saludo sí distingue y dice «Estoy leyendo»; Jarvis y la ficha deberían decir lo mismo.
- **Arreglo más chico:** En sala-inicio.tsx:158, mientras `leyendo` sea verdadero, que la respuesta diga «Estoy leyendo los cuatro negocios»; en la ficha (línea 553), «Leyendo» en vez de «—».

## 15. Si el pedido automático llega primero con un hueco, se tira la lectura buena de la página (baja)

- **Dónde:** src/components/sala/sala-inicio.tsx:127
- **Qué pasa:** El pedido automático contesta primero y sin VITA; la página termina de leer un momento después y trae sus 10 que esperan. Esa lectura se descarta entera: el dueño ve «16 personas esperan. No pude leer VITA» hasta la próxima actualización, un minuto después. En la portada anterior, con la misma respuesta, VITA seguía mostrando «10 esperan respuesta». Solo pasa si los dos pedidos caen en copias distintas del servidor.
- **Arreglo más chico:** En sala-inicio.tsx:127, completar los huecos en vez de descartar: conservarPerfiles(d.perfiles, antes, hora de esa lectura).

## 16. «Estos datos son de hace menos de un minuto» cuando no hay datos o son más viejos (baja)

- **Dónde:** src/components/perfiles/perfil-selector.tsx:302 y 329, usado en src/components/sala/sala-inicio.tsx:107 y 443
- **Qué pasa:** 1) Con la base caída desde el arranque, los cuatro dicen «Sin dato» y arriba sale «No se pudo actualizar. Estos datos son de hace menos de un minuto»; al rato, «de hace 1 minuto». Nunca hubo datos. 2) Si entra a una lista, vuelve con «atrás» a los 2 minutos y no hay conexión, se ven las cifras de hace 2 minutos con «hace menos de un minuto»; tras una hora afuera diría lo mismo. El segundo caso ya pasaba en la portada anterior.
- **Arreglo más chico:** En perfil-selector.tsx:302, empezar sin hora cuando no hay datos iniciales y decir solo «No se pudo actualizar». Lo de «atrás» se puede dejar para después.

## 17. «Captados de la semana» no abre ninguna lista (baja)

- **Dónde:** src/components/sala/sala-inicio.tsx:543-549 y src/lib/portada/sala.ts:125-128
- **Qué pasa:** Jarvis dice «Quedaron 15 captados» y el único botón abre «los que escribieron» de un negocio. La ficha no trae esa cifra; por negocio solo se ve dibujada en la pantalla del escritorio. En la portada anterior se tocaba y abría los captados de la semana. La entrega dice «Cada cifra abre su lista» y esta no.
- **Arreglo más chico:** Agregar en la ficha una cuarta cifra, «captados esta semana», con hrefDeCifra(slug, "captados"), que ya existe.

## 18. En iOS 16 (iPhone 8 y X no pasan de ahí) y en Chrome 109 (el último para Windows 7) el menú «Más» queda abierto para siempre y el botón no responde (baja)

- **Dónde:** src/components/sala/sala-inicio.tsx:356 y 361; src/components/sala/sala.css:61
- **Qué pasa:** Con un navegador que no conoce «popover», la persona abre el inicio y ve el menú «Más» ya desplegado detrás del saludo y de los negocios, con textos encimados. Tocar «Más» no lo cierra ni lo trae adelante, y parte de sus opciones quedan tapadas. Debería estar cerrado y abrirse al tocar. La hoja de estilos no lo oculta por su cuenta. En esos navegadores tampoco sirve la tecla Escape para cerrar una ficha, porque la búsqueda de la línea 211 usa «:popover-open» y da error (esto último, solo leído). Es el único lugar del panel que usa popover.
- **Arreglo más chico:** En sala.css: «@supports not selector(:popover-open) { .sv-mas { display: none } .sv-mas[data-abierto] { display: block; z-index: 5 } }». En el botón «Más», si el navegador no tiene popover, prender y apagar data-abierto. En sala-inicio.tsx:211, sumar «[popover]:popover-open» a la búsqueda solo si CSS.supports("selector(:popover-open)").

## 19. El pedido escrito en el inicio puede aparecerle a la siguiente persona que entre en esa pestaña, o pisar otro pedido (baja)

- **Dónde:** src/lib/portada/pedido.ts:5-23; src/components/asistente/chat-asistente-general.tsx:161-163; src/components/acceso/logout-button.tsx:15
- **Qué pasa:** Caso 1: alguien escribe «Escribile a Juana… por su juicio de alimentos» y toca «Pedir» con la sesión vencida. Queda en la pantalla del PIN. Si otra persona entra en esa misma pestaña y abre Jarvis, encuentra ese texto en la caja. «Cerrar sesión» tampoco lo borra. Caso 2: si se cortó la red al tocar «Pedir» y después, en la misma pestaña, se abre Jarvis con otro pedido ya cargado (por ejemplo desde Resumen), la caja muestra el viejo y no el nuevo. Debería borrarse al cerrar sesión o vencer, y no pisar un pedido que ya viene cargado. No se manda solo, aparece una sola vez y no sale de esa pestaña.
- **Arreglo más chico:** En chat-asistente-general.tsx:162-163, seguir sacando el pedido guardado pero usarlo solo si no vino otro cargado: «if (delInicio && !pedidoInicial) setTexto(delInicio)». Borrarlo en «Cerrar sesión» es opcional.

## 20. Al terminar de cargar el 3D, los botones de los negocios cambian de lugar de golpe (baja)

- **Dónde:** src/components/sala/sala.css:102-104; src/components/sala/usar-motor.ts:90
- **Qué pasa:** En la PC con placa, la persona entra al inicio y va a tocar VITA en la fila de abajo. Justo entra el 3D y el botón salta unos 250 píxeles hacia arriba, sobre el escritorio: el clic cae en un lugar vacío y no pasa nada. Pasa en cada entrada y cada vuelta al inicio, no solo la primera vez. En celular no ocurre, porque ahí la grilla queda fija.
- **Arreglo más chico:** Antes de pasar a «3d» en usar-motor.ts:90, esperar si el puntero o el foco está sobre uno de los cuatro botones, y cambiar recién cuando sale. Además, mover los botones con una transición corta para que se vea adónde van.

## 21. Después de guardar «Editar» en un negocio, «atrás» deja de responder una vez (baja)

- **Dónde:** src/components/sala/sala-inicio.tsx:641-645 y 200-207
- **Qué pasa:** La persona abre un negocio, toca «Editar», guarda, vuelve a la sala y después toca «atrás» del navegador o del celular para salir. La primera vez no pasa nada visible y tiene que tocar de nuevo. Al recargar los datos se pierde la marca de «ficha abierta» en el historial, y queda un paso vacío.
- **Arreglo más chico:** Que «cerrar» no dependa de history.state: guardar en una referencia si la ficha abierta sumó un paso (se prende en «abrir» y al restaurar, se actualiza en popstate) y retroceder si está prendida.

## 22. Si el equipo tiene otra zona horaria, el saludo y la foto no coinciden con el reloj ni con el 3D (baja)

- **Dónde:** src/components/sala/sala-inicio.tsx:167; src/components/sala/usar-motor.ts:35 y 86
- **Qué pasa:** Con el dueño de viaje o una PC con la zona mal puesta, el reloj de arriba dice «21:50», el saludo «Buen día» y la foto es de día. Al entrar el 3D, la escena usa la hora del equipo y pasa a ser de noche. Saludo y foto usan la hora de Argentina; reloj, pared y 3D, la del equipo. Debería usarse una sola. En un equipo con hora de Argentina no se nota, y el dibujo del servidor y el del navegador coinciden sin errores.
- **Arreglo más chico:** Usar la hora de Argentina en los tres lugares: timeZone «America/Argentina/Buenos_Aires» en el reloj, en horaDe de usar-motor.ts y en la pared. La pared se cambia en docs/ejecucion-plan-2512/muestra-inicio/pantallas.js y se regenera el motor.

## 23. La instrucción de vuelta atrás no alcanza: dice «revertir el commit» y son cuatro (baja)

- **Dónde:** docs/ejecucion-plan-2512/entrega-inicio-sala-2612.md:27
- **Qué pasa:** Si algo sale mal y alguien revierte solo el último commit, sigue viendo la sala, no la portada anterior. Hay que deshacer 48addf07, c92d85c4, 954ffc81 y 72a8d529. Además, el primero choca con cerebro/AHORA.md, que cambia seguido. El código sí vuelve limpio, sin tocar la base ni las variables. Conviene dejar escrita la lista, o volver a la publicación anterior en Vercel.
- **Arreglo más chico:** En la línea 27 de la entrega: «Volver atrás: publicar de nuevo el respaldo de main previo, o revertir en este orden 48addf07, c92d85c4, 954ffc81 y 72a8d529, dejando cerebro/AHORA.md como está. No toca la base ni las variables».

## 24. El inicio no dice si hay una campaña enviando o pausada, ni siquiera al abrir el negocio (baja)

- **Dónde:** src/lib/portada/sala.ts:10-19 (los datos del negocio no llevan campaña) y src/components/sala/sala-inicio.tsx:523-579 (ficha). Antes: src/components/perfiles/selector-pc.tsx:140 y 195-225
- **Qué pasa:** VITA tiene «Accidentes de trabajo · zona sur» enviando y Automotores una pausada. La portada anterior mostraba «Campaña enviando», su nombre con enlace, el avance y «Campaña pausada». En la sala no figura en los negocios ni en la ficha. Automotores se deduce porque el menú de tres puntos ofrece «Reanudar». En VITA ni eso: el menú mira la campaña más nueva, que es un borrador, y no ofrece pausar la que está saliendo. Ese menú ya era así, pero antes el nombre de la campaña estaba a un toque. Si Meta frena una línea y el panel pausa la campaña solo, el inicio tampoco lo dice, y «Depende de vos» no incluye ese caso; queda el aviso al teléfono y la pantalla Salud. No la marco grave porque la portada anterior lo mostraba como dato y no como urgente.
- **Arreglo más chico:** Un renglón en la ficha (src/components/sala/sala-inicio.tsx, después de la línea 561) con «Campaña enviando» o «Campaña pausada», el nombre y su enlace. El dato ya llega en las cifras de la semana (ultimaBase).

## 25. «Depende de vos» deja de verse al entrar en notebook, en celular y en la vista de lista (baja)

- **Dónde:** src/components/sala/sala.css:153-157 (sale sola desde 1380 de ancho por 700 de alto, y nunca en lista), sala.css:196 y src/components/sala/sala-inicio.tsx:415-430
- **Qué pasa:** El dueño pidió el 20/12 verlo «en un costado apenas entras», con tilde o cruz. 1) Si alguna vez tocó «Ver como lista», esa vista queda guardada: desde ahí entra siempre sin la columna, sin el aviso «Frena: …» y sin «26 personas esperan». Queda solo un «10» en un botón, aun en una pantalla grande. 2) En notebook (1366x650) y celular ve únicamente el título del primer pendiente. El segundo «Frena» (Jurídico: eventos de Meta con firma no válida) y la amenaza legal abierta quedan detrás del número. 3) Con el celular acostado no sale ni el primero. Antes las tarjetas estaban en la página con sus botones; ahora hace falta un toque más y saber que ahí hay algo que frena.
- **Arreglo más chico:** Mostrar el botón «Frena: …» también con la lista abierta: sacarlo del bloque del saludo, que depende de !lista (src/components/sala/sala-inicio.tsx:415-430).

## 26. El aviso de que los números son viejos se pierde en varios casos (baja)

- **Dónde:** src/components/sala/sala-inicio.tsx:160 (mira solo la hora de los pendientes, no la de la semana) y :421 (vive dentro del saludo). Antes: src/components/perfiles/selector-pc.tsx:96 y 154
- **Qué pasa:** 1) La semana de VITA no se puede actualizar y el panel conserva la anterior. La portada anterior decía «Algunos datos son de las 09:47: todavía no se pudieron actualizar». La sala no avisa nada y la ficha muestra «52 escribieron esta semana» como si fuera de ahora. 2) Si lo viejo son los pendientes, el aviso sale en el saludo sin decir de qué negocio es, y desaparece justo al abrir la ficha o al pasar a lista, donde se leen los números.
- **Arreglo más chico:** En src/components/sala/sala-inicio.tsx:160 usar horaDeAntes(p, cifras del negocio), que ya mira las dos horas, y pasar el renglón de la línea 421 al bloque «sv-avisos» (435-457), que se ve en todas las vistas.

## 27. Con la lista guardada, un enlace que pide elegir negocio no explica por qué se cayó ahí (baja)

- **Dónde:** src/components/sala/sala-inicio.tsx:415-420
- **Qué pasa:** Abre un enlace guardado que necesita negocio (por ejemplo, llega a /perfiles?next=/campanas) y ve «Tus cuatro negocios», sin más. Debería leer «Elegí uno para abrir /campanas», como en la sala y en la portada anterior. Por lectura, al elegir uno la abre igual.
- **Arreglo más chico:** En el título de la lista (src/components/sala/sala-inicio.tsx:498-500), si hay destino, poner «Elegí uno para abrir …», como en el saludo.

## 28. Desde el detalle, «Volver» lleva a la sala y no al detalle (baja)

- **Dónde:** src/lib/perfil-accesos.ts:41 y 43; src/components/perfiles/selector-pc.tsx:204; src/components/perfiles/perfil-selector.tsx:111 y 128 (la vuelta quedó fija en /perfiles)
- **Qué pasa:** Está en «Detalle de los negocios», abre «4 esperan respuesta» de Marketing y toca «Volver». Antes volvía a las tarjetas; ahora cae en la sala. Para seguir con el negocio siguiente tiene que hacer Más → Detalle cada vez. El «atrás» del navegador debería volver bien, pero no lo probé.
- **Arreglo más chico:** Que hrefDeAviso reciba a dónde volver y que el detalle le pase /perfiles/detalle (src/lib/perfil-accesos.ts:39-44 y src/components/perfiles/selector-pc.tsx:128, 135 y 204). En el menú de tres puntos (perfil-selector.tsx:111 y 128), usar la dirección de la pantalla actual.

## 29. El recorrido de ayuda ya no existe en la pantalla de las tarjetas (baja)

- **Dónde:** src/lib/tutorial/reglas.ts:20 (solo reconoce /perfiles)
- **Qué pasa:** En «Detalle de los negocios» sigue el botón flotante «Ver recorrido». Lo toca y sale «Esta pantalla no tiene recorrido». En esa misma pantalla, cuando era la portada, el recorrido explicaba los cuatro negocios.
- **Arreglo más chico:** En src/lib/tutorial/reglas.ts:20, aceptar también /perfiles/detalle.

## 30. «Pasar a modo claro» no hace nada en el inicio (baja)

- **Dónde:** src/components/sala/sala.css:5-11 (colores fijos) y src/lib/paleta-busqueda.ts:115
- **Qué pasa:** Quien usa el panel en claro entra y ve la sala siempre oscura; la portada anterior sí respetaba el modo claro. Si abre el buscador y elige cambiar de modo, el inicio no cambia y parece que el botón no anda. Se aplica igual en el resto del panel.
- **Arreglo más chico:** No ofrecer esa acción cuando la pantalla es /perfiles, o sumarle el detalle «Se ve al entrar a un negocio» (src/lib/paleta-busqueda.ts:115).

## 31. «Probar el 3D igual» deja el inicio casi congelado y no tiene vuelta atrás (baja)

- **Dónde:** src/components/sala/sala-inicio.tsx:391-403 (la opción solo existe sin 3D) y src/components/sala/usar-motor.ts:14-20 (lo recuerda para siempre)
- **Qué pasa:** En una PC sin placa de video toca «Más» → «Probar el 3D igual». La sala pasa a moverse a menos de un cuadro por segundo y volver a abrir «Más» tarda 16 segundos. Adentro ya no hay ninguna opción para volver a la foto, y al recargar sigue igual; la única salida es «Ver como lista». La sala tampoco vuelve sola a la foto. Tendría que haber un «Volver a la foto». En un navegador que no puede abrir 3D, el botón recarga, no cambia nada, no explica nada y se sigue ofreciendo.
- **Arreglo más chico:** En sala-inicio.tsx:391, si el 3D está forzado, mostrar «Volver a la foto», que borre la preferencia sala-3d y recargue.

## 32. «Ver como lista» en notebook: las cifras de la semana quedan en letra de 8,5 px (baja)

- **Dónde:** src/components/sala/sala.css:146 y 167 (cuatro columnas si la ventana mide 780 px de alto o menos) y src/components/sala/motor.js:2340-2344 (el texto es un dibujo que se achica)
- **Qué pasa:** En una notebook toca «Ver como lista» para leer mejor: «52 escribieron / 6 captados» queda en 8,5 px en 1280x720, 9,2 px en 1366x650 y 10,5 px en 1536x730. En celular son 10,8 px (390) y 9,9 px (360), y con el teléfono acostado 5,5 px, que no se lee. Tendría que ser 12 px o más. Los números grandes («4 sin derivar», «10 esperan») sí se leen.
- **Arreglo más chico:** Poner «52 escribieron · 6 captados» como texto real al lado de «Abrir VITA». O usar dos columnas también en pantallas bajas (sala.css:167), aunque eso no arregla el celular.

## 33. Con el panel en modo claro, «Ir a resolverlo» y «Cambiar esta decisión» casi no se leen (baja)

- **Dónde:** src/components/sala/sala.css:8-9 (no define el dorado de los enlaces) y src/components/decisiones/decisiones.css:106
- **Qué pasa:** Con el modo claro elegido en el menú, abre «Depende de vos»: esos dos enlaces salen en marrón oscuro sobre madera oscura, con contraste entre 3,0 y 3,4 cuando el mínimo es 4,5. En modo oscuro, que es el de fábrica, dan entre 4,4 y 4,6: al límite.
- **Arreglo más chico:** Agregar en .sv (sala.css:8-9) el dorado de los enlaces: --e-oro-texto: #e8c985.

## 34. «Ver recorrido» del inicio señala el saludo y habla de otra cosa (baja)

- **Dónde:** src/lib/tutorial/pasos.ts:197
- **Qué pasa:** Toca «Más» → «Ver recorrido» para entender la sala nueva. Sale un solo paso, que marca el cartel «26 personas esperan tu respuesta» y dice «Perfiles: los cuatro rubros, separados. Elegí uno para entrar». No señala los negocios ni nombra a Jarvis, «Depende de vos» o la lista. Es el texto de la portada anterior.
- **Arreglo más chico:** En src/lib/tutorial/pasos.ts:197, tres pasos que señalen .sv-puestos (negocios), .sv-pedido (Jarvis) y .sv-ver-decisiones (Depende de vos).

## 35. En notebook con 3D, unas cosas tapan a otras: el cartel JARVIS y la última línea de la pared (baja)

- **Dónde:** src/components/sala/sala.css:163 y src/components/sala/motor.js:1946-1953
- **Qué pasa:** En 1366x650, el botón «Frena: Falta la clave…» tapa la S de JARVIS, y el botón de Automotores tapa la línea de Automotores en la pared: queda un «5» suelto, sin su barra. En 1280x720 pasa parecido. En 1440x900 el botón de Automotores roza el borde de abajo de la pared. No se pierde el dato, porque está repetido en los botones, pero se ve encimado.
- **Arreglo más chico:** Entre 761 y 1379 px, poner el aviso «Frena» debajo del saludo, a la izquierda, o angostarlo; y bajar un poco el ancla del botón de Automotores (motor.js:1948) cuando la ventana es baja. El motor se genera: el cambio va en su fuente.

## 36. El mismo número aparece escrito de dos maneras cuando pasa de mil (baja)

- **Dónde:** src/lib/portada/sala.ts:77-80, 98 y 125-126; compárese con src/components/sala/sala-inicio.tsx (función cifra)
- **Qué pasa:** Si en VITA esperan 1.284 personas, el inicio dice «1284 esperan» y la ficha dice «1.284». Jarvis dice «escribieron 9400 personas» y abajo lista «2.350». Tendrían que llevar siempre el punto.
- **Arreglo más chico:** En src/lib/portada/sala.ts, pasar todo número que va dentro de una frase por toLocaleString("es-AR"), y lo mismo en la función «ver» de la fuente del motor.

## 37. El enlace «Abrir Jarvis completo» del aviso mide 17 px de alto (baja)

- **Dónde:** src/components/sala/sala-inicio.tsx:615-618 y src/components/sala/sala.css:139
- **Qué pasa:** Escribe algo que parece una clave (o muy largo) y sale el aviso con ese enlace, de 127x17 px, justo arriba de la caja de escribir: con el dedo es fácil errarle. Todos los demás botones del inicio miden 44 px o más.
- **Arreglo más chico:** En sala.css:139, darle alto de botón: .sv-aviso-jarvis a { display: inline-flex; align-items: center; min-height: 44px; }
