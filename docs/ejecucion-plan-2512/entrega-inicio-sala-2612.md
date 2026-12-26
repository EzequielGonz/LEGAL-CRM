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
- Lo que se le pide a Jarvis: tres respuestas directas en la pared; cualquier otra cosa abre `/asistente`. Si tiene un teléfono, un DNI o una clave, no viaja en la dirección.

## Cómo está armado

| Qué | Dónde |
|---|---|
| Reglas (saludo, orden, respuestas) | `src/lib/portada/sala.ts` y `tests/unitarias/portada-sala-2612.test.ts` |
| Pantalla y estilos | `src/components/sala/sala-inicio.tsx`, `sala.css`, `usar-motor.ts` |
| Motor 3D | `src/components/sala/motor.js`, generado: no se edita a mano |
| Fuente del render | `docs/ejecucion-plan-2512/muestra-inicio/`; después de cambiarla: `node scripts/sala/armar-motor.mjs` |
| Fotos de fondo | `public/sala/` (sin cifras) |

Volver atrás: revertir el commit. No toca la base ni las variables.

## Sin comprobar

Fluidez en la PC y el teléfono del dueño, y lector de pantalla real.
