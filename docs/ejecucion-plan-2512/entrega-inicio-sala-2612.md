# Inicio como sala 3D (26/12, orden 59: «Este sí, llevalo»)

| | Estado |
|---|---|
| Implementado | Sí, en la rama |
| Probado | En el laboratorio, con datos inventados: PC, notebook, celular parado y acostado, con y sin 3D |
| Publicado y habilitado | No. Publicar se pregunta aparte |

## Qué cambia

- `/perfiles` es la sala de la muestra aprobada con los datos reales: cuánta gente espera, captados sin derivar y la semana de cada negocio. Cada cifra abre su lista.
- Se usa antes de que cargue el 3D: sale la foto de la sala (día o noche) con los botones y las cifras. Sin placa de video queda así.
- La portada anterior sigue entera en `/perfiles/detalle` («Más» → «Detalle de los negocios»). Las direcciones `/perfiles#central` y `/perfiles#empresa` llevan ahí.
- La curva por día de la muestra no tiene dato real en la portada: se cambió por dos barras de la semana. Sin dato se ve «—».
- Lo que se le pide a Jarvis: tres respuestas directas en la pared; cualquier otra cosa abre `/asistente` con el pedido escrito en la caja. Nunca viaja en la dirección. Cuando se una Jarvis nuevo, abre ahí mismo con `abrirAsistente` y se saca `src/lib/portada/pedido.ts`.

## Cómo está armado

| Qué | Dónde |
|---|---|
| Reglas (saludo, orden, respuestas) | `src/lib/portada/sala.ts` y `tests/unitarias/portada-sala-2612.test.ts` |
| Pantalla y estilos | `src/components/sala/sala-inicio.tsx`, `sala.css`, `usar-motor.ts` |
| Motor 3D | `src/components/sala/motor.js`, generado: no se edita a mano |
| Fuente del render | `docs/ejecucion-plan-2512/muestra-inicio/`; después de cambiarla: `node scripts/sala/armar-motor.mjs` |
| Fotos de fondo | `public/sala/` (sin cifras). Si cambian de encuadre, actualizar las esquinas en `src/lib/portada/encuadre.ts` |

Volver atrás: no toca la base ni las variables. Publicado, se vuelve al respaldo de main que se guarda antes de subir. En la rama son los commits del 26/12 que tocan `src/components/sala` (`git log --oneline -- src/components/sala`).

## Revisión independiente (26/12)

Marcó 1 grave y 10 medianos. Corregidos y repetidos con sus mismas pruebas: pérdida de la placa, doble clic y Escape, aviso que tapaba los negocios, pedido con datos personales, contraste de día (de 2,2 a 10 como mínimo), chapa sobre el aviso, pared vieja en reposo, dibujo detrás de la lista, «Depende de vos» visible en pantallas chicas y `?next=` repetido.

Pedido de Dirección (26/12, 09:38): sin 3D, y mientras carga, la pantalla de la pared muestra la hora y las cifras reales con la perspectiva de la foto (`src/lib/portada/encuadre.ts`). En el celular la cámara y las fotos se reencuadraron: la pantalla y el cartel entran enteros.

Queda para después: en una ventana de 320×256 los negocios tapan el saludo; sin placa igual se baja el motor para dibujar la lista.

## Las ocho correcciones de Dirección (26/12, mediodía)

Salen de `revision-inicio-2612.md`. Cada prueba fallaba con `7749bd93` y pasa ahora; la 4 y la vuelta sola a la foto solo se midieron con el código nuevo.

| | Antes | Ahora |
|---|---|---|
| 1 | «Al día» con captados sin derivar | «10 esperan» y «4 sin derivar»; «Al día» solo con las dos cifras leídas y en cero |
| 2 | El pedido a Jarvis quedaba fuera de la vista | La caja aparece centrada, entera y con el cursor, y avisa que falta tocar Enviar |
| 3 | «Quedaste al día» con datos viejos | Dice de qué hora son y de qué negocio, y no afirma nada |
| 4 | Los botones saltaban al entrar el 3D | Esperan a que nadie los esté por tocar y pasan en 0,3 s |
| 5 | Traba de 1,3 s en un celular lento; la ficha tardaba 4,2 s | Peor traba 0,2 s; la ficha, 0,8 s. Un segundo toque enseguida no abre otra cosa |
| 6 | «Atrás» sacaba de la portada con «Depende de vos» abierto | «Atrás», Escape y tocar afuera lo cierran, y el foco vuelve al botón |
| 7 | Se caía en navegadores de 2023 | Anda sin `checkVisibility`; el menú «Más» también sin `popover` |
| 8 | «Probar el 3D igual» no tenía vuelta | «Volver a la foto» en «Más». Si el 3D anda trabado, vuelve solo y lo avisa |

También: cuarta cifra en la ficha (captados de la semana), campaña enviando o pausada con su enlace, hora de Argentina en toda la sala, miles con punto, y tutorial propio de la portada.

Anotado para después (28 de la revisión): «Volver» desde el detalle lleva a la sala.

## Segunda revisión independiente (26/12, 13:55)

Nada grave. Marcó nueve puntos sobre las ocho correcciones y se arreglaron los nueve, repitiendo sus mismos guiones: cambiar de pestaña podía apagar el 3D; sin conexión seguía «Quedaste al día»; «Depende de vos» quedaba clavado al achicar la ventana; «Editar» se abría solo en otro negocio; un pedido mediano llegaba cortado en el celular; con datos viejos los carteles tapaban el saludo en pantallas chicas; horas distintas para un mismo negocio; la ficha se perdía al volver de un chat después de guardar; y el foco se iba si desaparecía el botón. También se escucha el corte de la placa mientras se arma el 3D, y el menú «Más» cierra en navegadores viejos (estas dos, sin probar en un equipo real).

## Render terminado (Codex, 26/12)

Rehizo personas, materiales, luces, sombras, ciudad y piso en `sala/{arranque,escena,exterior,interior}.js`, con la misma cámara. Se revisó en PC y celular a las 10, 19:30 y 23, y de cerca en los cuatro escritorios. Las cuatro fotos de respaldo se sacaron de nuevo con ese render. La etiqueta de Automotores pasó al costado de su monitor para no tapar la pantalla de la pared; con menos de 1200 px de ancho los cuatro negocios quedan en fila.

Medido por Codex en la PC del dueño (Radeon RX 550, Chrome sin ventana): cerca de 30 cuadros por segundo; primer cuadro entre 4,2 y 5,5 s.

## Peso y tiempos (laboratorio, red y procesador simulados, sin 3D)

| | Se ven los negocios | Con sus cifras | Baja |
|---|---|---|---|
| PC, primera vez | 0,3 a 1,2 s | 0,7 a 1,4 s | 927 KB |
| PC, después | 0,3 s | 0,5 s | 32 KB |
| Celular con datos, primera vez | 0,5 a 1,1 s | 1,3 a 1,4 s | 841 KB |
| Celular con datos, después | 0,7 s | 0,9 s | 31 KB |

Con el 3D prendido baja lo mismo (el motor ya viene en esos KB). Con placa simulada, sin aceleración, apareció a los 4,1 s. La vista previa con datos reales tampoco: pide el PIN y no lo tengo.

Recién levantado el servidor, la primera carga tardó 2,1 s y las cifras 2,6 s. El 3D se arma después de las cifras. Fotos: una sola por visita, de 74 a 153 KB.

## Sin 3D, sin movimiento y con teclado

- Sin placa o con ahorro de datos: la foto de la sala con los mismos botones, fichas y respuestas. En «Más» se puede probar el 3D igual.
- Con «reducir movimiento» del sistema o «Quitar movimiento»: la cámara salta sin recorrido y la escena no se redibuja en reposo.
- Con teclado: VITA en 5 toques de Tab, foco visible, Escape y «atrás» cierran lo abierto.

Capturas en `muestra-inicio/panel/` (datos inventados).

## Sin comprobar

Fluidez en un teléfono de verdad y en la PC del dueño con el panel (lo de Codex fue sobre la muestra), iPhone y Safari, lector de pantalla real y tiempos con los datos reales.
