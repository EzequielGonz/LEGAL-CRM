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

Volver atrás: revertir el commit. No toca la base ni las variables.

## Revisión independiente (26/12)

Marcó 1 grave y 10 medianos. Corregidos y repetidos con sus mismas pruebas: pérdida de la placa, doble clic y Escape, aviso que tapaba los negocios, pedido con datos personales, contraste de día (de 2,2 a 10 como mínimo), chapa sobre el aviso, pared vieja en reposo, dibujo detrás de la lista, «Depende de vos» visible en pantallas chicas y `?next=` repetido.

Pedido de Dirección (26/12, 09:38): sin 3D, y mientras carga, la pantalla de la pared muestra la hora y las cifras reales con la perspectiva de la foto (`src/lib/portada/encuadre.ts`). En el celular la cámara y las fotos se reencuadraron: la pantalla y el cartel entran enteros.

Queda para después: en una ventana de 320×256 los negocios tapan el saludo; sin placa igual se baja el motor para dibujar la lista.

## Peso y tiempos (laboratorio, red y procesador simulados, sin 3D)

| | Se ven los negocios | Con sus cifras | Baja |
|---|---|---|---|
| PC, primera vez | 0,7 s | 0,9 s | 915 KB |
| PC, después | 0,3 s | 0,5 s | 32 KB |
| Celular con datos, primera vez | 0,5 a 1,1 s | 1,3 a 1,4 s | 838 KB |
| Celular con datos, después | 0,7 s | 0,9 s | 31 KB |

Con el 3D prendido baja lo mismo (el motor ya viene en esos KB). Con placa simulada, sin aceleración, apareció a los 6,5 s; en una placa real no se midió. La vista previa con datos reales tampoco: pide el PIN y no lo tengo.

Recién levantado el servidor, la primera carga tardó 2,1 s y las cifras 2,6 s. El 3D se arma después de las cifras. Fotos: una sola por visita, de 78 a 150 KB.

## Sin 3D, sin movimiento y con teclado

- Sin placa o con ahorro de datos: la foto de la sala con los mismos botones, fichas y respuestas. En «Más» se puede probar el 3D igual.
- Con «reducir movimiento» del sistema o «Quitar movimiento»: la cámara salta sin recorrido y la escena no se redibuja en reposo.
- Con teclado: VITA en 5 toques de Tab, foco visible, Escape y «atrás» cierran lo abierto.

Capturas en `muestra-inicio/panel/` (datos inventados).

## Sin comprobar

Fluidez en la PC y el teléfono del dueño, y lector de pantalla real.
