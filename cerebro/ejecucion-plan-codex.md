---
description: Tablero de la ejecución del plan de Codex (23/12): cada punto de la matriz con su estado, la versión y la prueba. Lo lleva Claude desde la orden 37 (25/12). Se actualiza al cerrar cada ola.
actualizado: 2026-12-25
---

# Ejecución del plan de Codex

Plan: `cerebro/plan-codex-2026-12-23.md`. Contraste con el código: `cerebro/contraste-plan-codex-2026-12-24.md`. Planos de las etapas 2 a 7: `docs/ejecucion-plan-2512/planos/`. Todo va a la rama `claude/epic-mendel-0i3lia` (la preview). Main no se toca hasta el OK del dueño.

**Cómo leerlo.** *Hecho* = implementado y probado en la rama, con la versión. *En corrección*, *en revisión* o *en construcción* = hay código, sin entregar todavía. *Plano en curso* = se está escribiendo. *Después* = el dueño lo dejó para otra etapa. Nada de esto está publicado.

## Etapa 0 · Recuperación y laboratorio

| Punto | Estado | Evidencia |
|---|---|---|
| 0A.1 Base fija y copias | Hecho (Codex) | Inventario de las 11 copias en la PC (`laboratorio-0/inventario.json`) |
| 0A.2 Resguardo | Hecho | Copia a E de 423.084 archivos comparados por huella; paquete privado de 1,9 GB listo para la nube |
| 0A.3 Recuperar lo exclusivo de la preview vieja | Hecho · `3f2c91b8` | Las 21 funciones perdidas, rehechas con pruebas: `docs/contraste-plan-codex-2412/recuperacion-984386c7.md` |
| 0B.1 Ensayo aislado y navegable | Hecho en la rama · `e3cfd94` (25/12) | `tests/laboratorio/`: copia aislada, reloj fijo, comparador de dos versiones y registro de salidas. Recorrido sobre `ab539221`: 36 vistas en PC y celular, sin errores ni desborde, cero salidas |
| 0B.1 Preview que no comparte con lo real | En corrección (taller, equipo entorno) | Candado de salidas fuera de producción y marca de entorno. Después: la preview usa la base de ensayo (ver «Hallazgos») |
| 0B.2 Laboratorio simple y avanzado | Pendiente | Se valida con prueba, sin tocar bots |
| 0B.3 Recuperar archivos de prueba | Hecho (Codex) | `laboratorio-0/restaurar.py` |
| 0B.4 Retorno completo | Hecho en la rama · `e3cfd94` (25/12) | Ensayo en `docs/ejecucion-plan-2512/etapa0/RETORNO.md`, pasó sobre `c7bc7f7`. Falta repetirlo sobre la versión que se vaya a publicar |
| 0C.1 Línea de base | Hecho · `ab539221` (25/12) | 2.803 pruebas unitarias, 109 de integración, tipos, estilo y compilación en verde |
| 0C.1b Perfil de Jarvis en la bandeja jurídica | Hecho en la rama (25/12) | Arreglo de Codex, integrado por Claude: 5 pruebas propias, 2.742 unitarias y tipos en cero. Sin publicar |
| 0C.2 Recorridos como los haría una persona | En marcha (sesión Velocidad y recorridos) | PIN, bandeja, separación de perfiles, doble clic, cifras y cero salidas |

## Etapa 1 · Confianza operativa

| Punto | Estado | Evidencia |
|---|---|---|
| 1A.1 Doble fallo, duplicado y retención en WhatsApp | Hecho (main `5fee5e9a`) | 7 pruebas |
| 1A.2 Instagram y Facebook, estados de entrega, respuesta vacía | Hecho en la rama · `0d01024f` y ajustes de la revisión (25/12) | Matriz de Codex contra PostgreSQL y PostgREST reales: 16 casos (`tests/integracion/recepcion-matriz.int.test.ts`). Sin migraciones. Anotado: el toque de un botón de Instagram o Facebook no se guarda; hoy la app no está suscripta y nunca llegó uno |
| 1A.2b Qué pasa cuando el bot no puede contestar | Hecho en la rama (25/12) | 10 casos contra base real (`tests/integracion/bot-falla-y-rescate.int.test.ts`): sale el aviso aprobado el 12/12 (antes no salía nunca), a quien dijo que no le sale la despedida, y el silencio ante un contestador deja de contarse como falla (regla del 24/10) |
| 1A.3 Civil y Penal en línea común | Parcial | 7 pruebas; falta verlo en la ficha. El freno de la línea de Penal ya no se suelta si falla la consulta por QR (`5ad5d7b`) |
| 1B.1 Freno y reintentos | Hecho (main) | 11 pruebas. El criterio del tope no se cambia sin el dueño |
| 1B.2 Saber qué saldría antes de lanzar | En construcción (taller, equipo campanas-previa) | Un solo cálculo, el mismo que usa el motor |
| 1B.3 Dos colas, baja, lectura fallida | En revisión (taller, equipo motor) | Reserva por teléfono entre campañas (migración 0720, sin aplicar). La doble reserva del seguimiento ya está: `0b7bd92`, `1a8ca7c`, `40d9116` |
| 1C.1 Velocidad de Perfiles | En marcha (sesión Velocidad y recorridos) | Medición por consulta y línea de base |
| 1C.2 Seguimientos en conflicto | Revisado (25/12, solo lectura) | 15 tareas: 12 de Jurídico y 3 de Marketing. Todas por horario: 13 porque venció el plazo de 72 h sin una franja válida y 2 porque no había franja de lunes a sábado de 8 a 21. Ninguna es un error; quedan para revisar una por una, no se resuelven en lote |

## Etapa 2 · Jarvis y Oficina

| Punto | Estado |
|---|---|
| 2.1 Resolver dentro del panel | Núcleo en corrección (taller, Jarvis); plano 02 en curso |
| 2.2 Intención, negación y permiso | En corrección (taller, Jarvis) |
| 2.3 Pedido completo y dos traspasos | En corrección (taller, Jarvis) |
| 2.4 Elección de motor y relevo | En corrección (taller, Jarvis) |
| 2.5 Ficha transferible y revisión independiente | Plano en curso (sesión de planos) |
| 2.6 Oficina con autonomía según el riesgo, sin depender de un proveedor | Controles en corrección (taller, Oficina); plano 01 en curso |
| Memoria con motivo, vigencia y fuente | En corrección (taller, memoria del Cerebro) |

## Etapa 3 · Ingreso e inicio

| Punto | Estado |
|---|---|
| 3.1 PIN en el monitor de Lit Room | Hecho en la rama · `ca1054a9` (25/12) |
| 3.2 Dos destinos después del PIN (Panel y Empresa autónoma) | Hecho en la rama · `ca1054a9` (25/12) |
| 3.3 Empresa autónoma «En preparación» | Hecho en la rama · `ca1054a9` (25/12) |
| 3.4 Alternativa ligera | Hecho en la rama · `ca1054a9` (25/12) |
| 3.5 Inicio inteligente y editable | Plano hecho y corregido (25/12): `docs/ejecucion-plan-2512/planos/03-inicio-y-navegacion.md`, con `REVISION.md`. Sin implementar |
| 3.6 Barra superior, lateral, dock y celular | Plano hecho y corregido (25/12): `docs/ejecucion-plan-2512/planos/03-inicio-y-navegacion.md`, con `REVISION.md`. Sin implementar |
| 3.7 Separación por perfil comprobada en pantalla | En marcha (recorridos) |

## Etapas 4 a 8

| Etapa | Estado |
|---|---|
| 4 Bandeja de cinco grupos, plantilla y «quién sigue» | En construcción (sesión Bandeja nueva): lotes 4-0, 5-0, 4A y 4B. Plano corregido: `docs/ejecucion-plan-2512/planos/04-bandeja.md` |
| 4 Derivación a mano con comprador e importe, cobro por cierre | Plano hecho y corregido (25/12): `docs/ejecucion-plan-2512/planos/05-derivacion-y-cierre.md`, con `REVISION.md`. Sin implementar |
| 5 Cuatro identidades y dos modos | Plano hecho (25/12): `docs/ejecucion-plan-2512/planos/06-identidades-y-modos.md`. Falta cruzarlo con 01, 02, 07 y 08. El aspecto de hoy queda como «Clásico» y sigue de fábrica hasta su «este sí» sobre la muestra. Muestra de «Hoy»: https://claude.ai/artifact/NTq9YdTWqQKf2Rj3Dhiffw |
| 6 Oficina, Edificio, ciudad y Cerebro con datos reales | Planos en curso (sesión de planos y diseño) |
| 7 Aprendizaje y motor de diseño | Plano en curso (solo las bases baratas) |
| 8 Empresa autónoma, Evolution, celulares y compradores automáticos | Después (decisión del dueño) |

## Hallazgos de la ejecución

- **Hay una segunda base de datos vacía** en la cuenta, creada el 21/12 desde Vercel (variables `CONNECT_PROYECT_…`, en preview y producción). No tiene ninguna tabla y el código no la usa. La cuenta está en un plan pago: puede estar sumando costo. Sirve como base de ensayo de la preview, sin crear nada nuevo ni mover claves: es el paso siguiente de la 0B.
- **La preview comparte con producción** la base, el código de ingreso y las líneas y páginas de Civil y Penal. No tiene las claves de la IA ni las líneas de Marketing, Coberturas y Autos.
- **GitHub no dejó crear el repositorio privado** desde acá: lo crea el dueño con un toque en el formulario que le aparece.
- **OpenCode ya abre desde el disco E** (25/12 02:36), con vuelta atrás disponible. En C quedaron las carpetas viejas con el nombre `*.antes-de-E`.

## Decisiones que siguen abiertas (no frenan)

1. Topes: qué evidencia separa un rechazo definitivo del límite de intentos. Mientras tanto se conserva el freno actual y se muestra antes de lanzar.
2. Qué puede aprobar sola la Oficina después de la prueba. Mientras tanto: lee y prepara; publicar es manual.
3. Piloto de la Empresa autónoma: rubro, capital y límite de pérdida. Se define al terminar la integración.
4. Cuando la IA falla dos veces, ¿sale el aviso «te contacta un asesor»? Hoy no sale.
