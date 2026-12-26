---
description: Traspaso del 25/12 08:15 AR a la sesión que pasa a dirigir. Manda sobre los traspasos anteriores. Qué corre, dónde, qué falta, cómo se integra y qué no se toca.
actualizado: 2026-12-25
---

# Traspaso · 25/12 08:15 AR

**Pedido del dueño:** «guarda todo a detalle, deja esos agentes corriendo y segui lo mismo que venias haciendo pero en una nueva sesion», «guarda cada punta al maximo detalle para migrar».

## Checkpoint del 25/12, 12:30 (manda sobre lo de abajo)

El cupo se cortó 09:18, con todo corriendo, y volvió 12:20. La máquina del taller se reinició, pero el código a medias no se perdió. Las otras siete sesiones se cortaron igual.

| Corrida del taller | Equipos y estado al retomar | Para retomarla si se corta |
|---|---|---|
| `wf_3eba890d-300` | laboratorio-base **entregado** (`e3cfd94`); recepcion y entorno en corrección; campanas-motor en revisión | `solo`: recepcion, campanas-motor, entorno, laboratorio-base |
| `wf_669cc108-470` | jarvis-nucleo, oficina-empresa y cerebro-memoria en corrección; ingreso en revisión | `solo`: jarvis-nucleo, ingreso, oficina-empresa, cerebro-memoria |
| `wf_c24ceceb-2f6` | campanas-previa construyendo | `solo`: campanas-previa |

**Pasos para retomar sin pagar dos veces**
1. Base de pruebas: `bash docs/ejecucion-plan-2512/flujos/preparar.sh`. Después, en `/tmp/crm-herramientas/lab-principal`, `tests/laboratorio/levantar.sh api` y `panel`.
2. `Workflow` con `resumeFromRunId`, los mismos `args` en ese orden y el guion **de `8557e2c`** (`git show 8557e2c:docs/ejecucion-plan-2512/flujos/ola-1.js`). El de la rama es más nuevo: cambia los pedidos y volvería a correr todo.
3. Lo terminado sale de lo guardado. Se comprobó: solo corrieron los 8 equipos cortados.

**Segunda caza de errores:** 43 hallazgos en cinco zonas, sin segunda comprobación. El detalle no va acá (repositorio público): está en una página privada del dueño y lo toma la sesión de errores. Faltan las zonas de base de datos y de gasto.

**Sesiones:** las siete retomaron solas al volver el cupo. Todas tienen que subir piezas chicas ya probadas y dejarse una retoma para las 17:26: con todo corriendo, el cupo anterior duró unas dos horas. La retoma del taller también quedó para esa hora.

## Quién es quién

| Sesión | Papel | Qué puede tocar |
|---|---|---|
| **Nueva: dirección** | Habla con el dueño, abre sesiones por especialidad, revisa, integra, prueba, actualiza el cerebro y el PR 119 | Todo menos lo que está en manos del taller y de Codex |
| **Anterior: taller** (`session_01FuLgnkFV6CJSicrYwarvGz`) | Solo espera a los 8 equipos de código que corren en su máquina, prueba y sube cada entrega | Los archivos de la lista «En el taller» |
| **Diseño** (`session_01FuLgnhpGy8NoxKk3GYuDut`) | Planos de bandeja, derivación e inicio, de a uno, en la rama `claude/planos-bandeja-derivacion-inicio` | `docs/ejecucion-plan-2512/planos/` |
| **Codex** (PC del dueño) | Escena 3D de la Oficina, OpenCode, cachés del disco C, campañas de hoy con el dueño y borradores de los otros cinco planos | Lo suyo; se coordina por el PUENTE |

## Qué corre en el taller

Los equipos llevan constructor, revisor independiente y corrector. Al cortar esta nota ninguno de los 8 había entregado.

| Corrida | Equipos |
|---|---|
| `wf_3eba890d-300` | `recepcion`, `campanas-motor`, `entorno`, `laboratorio-base` |
| `wf_669cc108-470` | `jarvis-nucleo`, `ingreso`, `oficina-empresa`, `cerebro-memoria` |
| `wf_ee905c2f-ad0` | Caza de errores: 52 hallazgos, 51 confirmados por un segundo revisor (varios son el mismo visto por dos especialistas). Falta solo el especialista en pruebas |

- **El código a medias vive solo en la máquina del taller** (77 archivos cambiados y unos 40 nuevos). No se sube a medias porque la preview comparte base con producción. Hay una copia entregada al dueño como archivo.
- **Entrega:** el taller corre tipos y unitarias, hace commit y push a `claude/epic-mendel-0i3lia` y avisa a la dirección con el resumen y los pedidos fuera de lote.
- **Si el taller muere antes de entregar:** se relanza con `docs/ejecucion-plan-2512/flujos/ola-1.js` y `args {solo:[...]}`, de a 3 o 4.

### En el taller: no tocar hasta su aviso

`src/lib/webhooks`, `src/app/api/webhooks`, `delivery-status.ts`, `inbound.ts`, `detention.ts`, `messaging.ts`, `campaigns.ts`, `src/lib/{campanas,contacto,envios,recontacto,seguimiento,definiciones,entorno,whatsapp,meta,wasender,redes,github}`, `notify*.ts`, `push.ts`, `webpush.ts`, `src/lib/acceso/session.ts`, `layout.tsx`, `src/lib/{jarvis,ia,asistente,cerebro,conocimiento,decisiones,inicio}` (menos `jarvis/pantallas.ts` y `alcance.ts`), los archivos de `src/lib/oficina` del lote, `src/components/{acceso,empresa,decisiones,jarvis,asistente}`, `src/components/inicio/inicio-3d*`, `src/app/{login,empresa,inicio}`, `src/middleware.ts`, `tests/laboratorio` y las migraciones 0720 a 0723.

## Qué sigue, por prioridad

1. **Integrar el arreglo de Jarvis de Codex.** En la PC: `E:\Users\Kevin\CRM-Kevin\Coordinacion-2512\jarvis\jarvis-0C-completo.patch`, SHA256 `2C0869425A7EFE2BC03DF6A09352E8001B93229A4431A86869ECE2DDB23E7B78`, base `c7bc7f75`. Trae solo `src/lib/jarvis/pantallas.ts` y dos pruebas. Correr las dos pruebas y los tipos (en la PC los tipos no terminaron) y dejar resultado y commit en el PUENTE. Una sola vez, sin forzar.
2. **Probar la prueba de seguimiento de Codex**, en una base desechable: `Coordinacion-2512\equipos\calidad\seguimiento-calidad.patch`, SHA256 `D94CC43062D28B188DBFE1B801EB8A798AAE791B4A6A298F717B00025F2CA49E`. Busca una doble reserva cuando dos pedidos de repesca corren a la vez. Confirmar que la prueba ejercita los dos. Si falla de verdad, el arreglo va en el motor cuando el taller entregue.
3. **Arreglar los errores confirmados** que no pisan al taller. El detalle es privado (el repo es público): llega por mensaje a la dirección. Van en una sesión especialista, los de mayor daño primero: consultas de la web que no avisan a nadie, captados que no se pueden volver a captar, llamadas agendadas el día que la persona dijo que no puede, y pantallas que dicen «Guardado» sin haber guardado. Los de bots son código de control; no se toca entrenamiento ni configuración (orden 32).
4. **Al recibir cada entrega del taller:** leer los cambios, cablear lo pedido fuera de lote, tipos, unitarias, integración (`tests/integracion/preparar_base.sh` antes), estilo, compilación y recorrido del laboratorio.
5. **Equipos que esperan:** `campanas-previa` (necesita el motor), `velocidad` y `laboratorio-recorridos` (necesitan el panel quieto). Después, etapas 2 a 6 con los planos.
6. **Planos:** cotejar los cinco borradores de Codex (Oficina, Jarvis, identidades, mundo, aprendizaje) antes de encargar ninguno.
7. **Tablero y PR:** `cerebro/ejecucion-plan-codex.md` sigue diciendo «Por relanzar» en lo que ya corre; actualizarlo con cada entrega.

## PC del dueño

- **Copia de C a E: terminada a las 08:02.** 411.861 archivos vistos, 75 actualizados, 0 conflictos. Los 39 avisos son 28 carpetas del caché de npm que Codex estaba moviendo y 11 archivos de bloqueo de Codex abierto. No se borró nada de C.
- **Paquete para la nube: no se sube.** Los textos están tapados, pero adentro hay comprimidos, copias de Git, fotos y videos sin revisar; en uno aparecieron 4 posibles claves y 20 posibles teléfonos. Codex coincide: se excluyen enteros y los originales quedan. Falta que el dueño cree el repositorio privado.
- **`node_modules`, `npm-cache` y `.next`:** los mueve Codex.
- **OpenCode:** Codex. Ocho modelos gratis sin cupo; hay una cola nueva en prueba.
- **Gemini en la Oficina por Opera:** Codex dice que el dueño se lo pidió a él. Claude no lo hizo; si el dueño lo pide acá, se hace.

## Gasto: cómo se trabaja desde hoy (órdenes 39 a 42)

- Plugins instalados y apagados (`.claude/settings.json`); guía en `cerebro/herramientas.md`, índice en `cerebro/indice-plugins.md`, búsqueda con `.claude/plugin-a-demanda.sh`.
- Trabajo largo e independiente: sesión propia con rol, modelo, esfuerzo y rama. De a una por prioridad. Adentro, agentes livianos `dev-squad:*`, solo si hacen falta.
- **Falta medir** cuánto consume al abrir una sesión con el ajuste. El ajuste vale solo en sesiones de esta rama.
- **Avisos de Naksha:** el dueño no quiere más comentarios sobre eso.

## Espera respuesta del dueño

- ¿Pasa a main solo el ajuste que apaga los plugins? No cambia el panel, pero Vercel vuelve a publicar. Recomendado: sí. Hacerlo solo con su OK y con respaldo previo de main.

## Estado de la rama

- Rama `claude/epic-mendel-0i3lia`, PR 119 en borrador. Controles de GitHub sin fallas y preview lista hasta `bd64c406`. Lo subido hoy es cerebro, órdenes, flujos y ajuste de plugins: **ningún cambio del panel**.
- Main sigue en `5fee5e9a`. Nada publicado. Ninguna migración aplicada.

## Límites firmes

Nada pago; Codex no se lanza (gasta créditos hasta el 26/12 23:38 AR); main, Vercel, la base real y Metricool solo con OK del dueño; migraciones como archivo, sin aplicar, y la 0666 no se aplica; bots sin tocar; campañas, envíos e interruptor del motor solo él, y el motor queda prendido sin volver a preguntarle; nada se borra; nada del disco C sin su OK; no cerrar Codex ni entrar a cuentas personales; rubros separados; sin «Agencia Kocos» ni «ORVIAN»; no tocar bio ni botón de las redes; repositorio público: ni claves, ni PIN, ni datos de prospectos, ni conversaciones privadas, ni el detalle de una falla.

## Checkpoint del 25/12, 18:50 (taller)

Las piezas grandes del taller ya están en la rama. Nada se publicó y ninguna migración (0720 a 0723) está aplicada.

| Entrega del taller | En la rama | Controles |
|---|---|---|
| Laboratorio, recepción, ingreso, motor (primera parte), freno de la preview | Sí, del mediodía | Ver la sección de las 12:30 |
| Oficina | `293c976` | 3.106 unitarias, 171 de integración |
| Memoria del Cerebro | `847292b` | 3.136 unitarias, 178 de integración |
| Jarvis | `86e1b3b` | 3.199 unitarias, 184 de integración |
| Vista previa de campañas y bases incompletas | `48e1c7a` | 3.649 unitarias, 220 de integración |
| Cierre del motor, junto con la vista previa (0720 reescrita) | `5375eee` | 3.656 unitarias, 258 de integración, compilación completa y vuelta atrás de la 0720 probada |

**En marcha, cada una en su copia (`S` = carpeta temporal de la sesión del taller):**

| Trabajo | Copia | Corrida |
|---|---|---|
| Siete fallas de pantalla (Jarvis en celular, renovar una decisión, tecla Esc, límites, buscador del mapa, franja de ensayo, foco) | `$S/wt-pan` | `wf_69a14ef4-b8a` |
| Gasto que no se contaba y corte en mil chats de Hoy | `$S/wt-gas` | `wf_15f4149c-20e` |
| Mirar campañas y bases en el navegador | capturas en `$S/mirada-3/` | agente suelto |

Cuando cierren: pasar cada una a `$S/wt-int`, correr tipos, estilo, unitarias e integración (`$S/integracion-partes.sh`), subir y avisar a Dirección.

**Comprobado en la base real el 25/12, solo lectura:** lo que no se contaba no costó plata (Claude de respaldo respondió un solo turno de bot en diciembre; la cola de Captación no se usó en 60 días). Claude en el panel llegó a USD 120,16 entre el 11/12 y el 16/12 y ahí se frenó, que es el tope acordado. No hay envíos cortados en campañas, así que el primer latido con el motor nuevo no cambia ninguna fila.

**Falta al final:** correr `npm run mapa:codigo` para sellar el mapa del código, y la revisión cruzada de todos los lotes juntos.
