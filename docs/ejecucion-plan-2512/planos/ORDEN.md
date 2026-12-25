# Orden de construcción de los planos 01 a 08

Un solo orden para todos (25/12, 13:30 AR). Suma 01, 02, 07 y 08 al orden que ya estaba acordado para 03, 04 y 05, y ubica el 06. **Si este archivo y un plano dicen algo distinto sobre turnos, archivos compartidos o contratos, manda este.**

## Orden

Todo empieza con la ola 1 integrada, salvo la primera tanda (abajo). Lo de la misma fila puede correr a la vez.

| Paso | Lotes | Quién espera a quién |
|---|---|---|
| 1 | 1-0 · 4-0 · 5-0 · 7-0 · 7A-0 · 7U · 8-0 · 8D | 7U espera a `cerebro-memoria` |
| 2 | 1A 1B · 2-0 · 4A 4B 4C 4D 4E · 7A | |
| 3 | 1D 1G · 2B 2C 2D 2F · 4F · 5A · 7B 7P · 8A 8B | 5A, 7P, 8A y 8B, a 2-0 por el catálogo |
| 4 | 1C · 2A · 3-0 · 4G · 5B 5C 5D 5E 5F · 8C | 8C, a 1A |
| 5 | 1E 1F · 2E1 · 3A 3E · 5G · 8E | 8E, a 7U |
| 6 | 1H · 2E2 2H · 3C 3D · 8F | 2H, a 4D |
| 7 | 1I · 2J · 3B | 2J, a 1H, 2B, 2E1, 3D, 3E, 5D y 8E |
| 8 | 2G · 3F | |
| 9 | 3G | |
| 10 | 6-0 · 7C | 7C, a 1H, 1I, 7B y 3G |
| 11 | 6A · 7D 7F | 6A, a 2J; 7D, a 1F y 2E1 |
| 12 | 6B 6C · 7E | 7E, a 6A y 7-0 |
| 13 | 6M y el «este sí» del dueño · 7H | |
| 14 | 6D 6E 6F · 7G | |
| 15 | 6H y después 6G | |

Un paso no frena al siguiente entero: cada lote espera solo lo que dice su plano.

**Si se quiere resultado antes.** La condición de la etapa 2 (se corta un proveedor y otro sigue sin perder ni repetir) la dan 1-0, 2-0, 1A, 1B, 1D, 1G y 1C. Con 1E y 1H se ve y se decide en la pantalla.

## Primera tanda, sin pisar lo que está abierto hoy

Son archivos nuevos, o archivos que ninguna rama abierta tocó hasta las 13:15 AR. No espera al taller.

| Equipo | Lote | Archivos | Queda afuera hasta después |
|---|---|---|---|
| A | **1-0a** Contrato de la Oficina | Nuevos: `src/lib/ia/{registro,elegir-ejecutor}.ts`, `src/lib/oficina/{pedido,fases,riesgo,revision,bandejas,autonomia,orden}.ts` y sus pruebas nuevas | 1-0b: `clases.ts`, `reglas.ts`, `ejecucion.ts` (taller) y las cinco pruebas compartidas (pruebas y controles). Parte de una base con `src/lib/entorno/` (`b4bb25a4` o posterior) |
| B | **8-0 y después 8A** Qué funcionó | Nuevos: `src/lib/cerebro/aprendizaje/{tipos,reglas,funciono-servidor}.ts`, `src/app/api/cerebro/aprendizaje/route.ts`, la 0745 y sus pruebas. De hoy: `src/lib/fuente.ts`, `src/lib/contenido/panel.ts` y `fuente-llegada.test.ts` | `api/contenido/enlace`: necesita su renglón en el catálogo (2-0) |
| C, después de A | **1B** Proveedores | Nuevos: `src/lib/ia/conectores/**`, `src/lib/ia/{registro-servidor,generar}.ts` y sus pruebas. Todo simulado | Reservar gasto en la base (1A). Mientras, `elegirModelo` contesta `falta_activar` |
| D, después de A | **7A** Mundo | Nuevos: `src/lib/oficina/mundo/**` y su prueba, con `contratos.ts` de 7A-0 | Los tipos de 7A-0 en `torre-oficina`, `torre-3d` y `torre.ts` |

- **A y B arrancan juntos;** C y D, apenas A esté integrado. Ninguno cambia lo que se ve ni publica nada.
- **Por qué no 1A:** tiene que mirar primero cómo dejó `jarvis-nucleo` la reserva de gasto, para que no queden dos.
- **Por qué no 7U ni 8B:** esperan a `cerebro-memoria`. **5A** espera a Jarvis y a la tanda 3 de errores, como ya dispuso Dirección.
- **Antes de lanzar A y C,** preguntarle al taller si creó algo con esos nombres en `src/lib/ia/`: su trabajo sin subir no se ve desde acá.
- **Cuando entren** `jarvis-nucleo` y `oficina-empresa`: 1-0b, 1A y 2-0. Con `cerebro-memoria`: 7U y 8B.

## Una sola pantalla de Oficina

El 01 y el 07 rehacían la misma pantalla, cada uno con su ficha y su regla de bandejas. Queda así:

| Pieza | Quién la crea | Quién la sigue |
|---|---|---|
| Regla de bandejas (`bandejaDe`, `cuentaDeBandejas`) | 1-0, `src/lib/oficina/bandejas.ts` | `mundo/estado.ts` del 07 la llama |
| Clave del pedido (`ClavePedido`, `leerClave`) | 1-0, `src/lib/oficina/pedido.ts` | 7A-0 la importa |
| Ficha del pedido | 1H, `src/components/oficina/ficha-pedido.tsx` | 7C la monta en `HostPedido` y le suma «Ver en el edificio» y «De qué depende» |
| Tablero y página | 1H | 7C, en segunda pasada: mesa y edificio lado a lado |
| Torre y Edificio | 7D | — |
| Orden del plan de trabajo | 1-0, `src/lib/oficina/orden.ts`, contesta `null` | 7P lo completa. 1C y 1F lo usan desde el principio |

**Nombres y orden, los del plan (página 20):** Necesito tu decisión, Estoy trabajando, Listo para probar y, plegado, Terminado. «En la fila» es un renglón plegado, con su número.

**Direcciones:** `/oficina?pedido=b-ID` (sin prefijo se entiende `b-`), `e-ID`, `bandeja=`, `negocio=`, `piso=` y `vista=`.

## Ajustes al plano 07

El 07 es de Diseño. Estos cambios valen al construirlo:

| Lote | Cambio |
|---|---|
| 7A-0 | `Bandeja` es `BandejaOficina` y `ClavePedido` se importa: no los define de nuevo |
| 7C | No crea `mundo/ficha-pedido.tsx`. `PermisosCodigo` ya lo sacó 1H. En lugar de `urgentes-1012` y `diseno-emil-1112` ajusta `oficina-previas-pantalla`, donde 1-0 pasó esas partes. `arreglos-jarvis-0612`, después de 1I. Suma `src/app/cerebro/page.tsx` para el marco general y, en `src/lib/menu.ts`, que el enlace a la Oficina desde un negocio lleve `negocio=` (después de 3F) |
| 7D | Cambia rótulos y cifras de la Torre y el Edificio por `cuentaDeBandejas`, y suma los dos a la prueba `oficina-una-cuenta` |
| 7P | Completa `src/lib/oficina/orden.ts`. Las dependencias sin terminar van en `esperan` |
| 7F | «Preguntale al plan» manda `{ tipo: "plan", id }`. Suma la lectura del plan a `src/lib/jarvis/contexto-servidor.ts`, después de 2B. Jarvis explica; para cambiar, abre «Armar el plan» con el pedido escrito. No guarda borradores |
| 7U | Va **antes** de 8E. La versión indexada la escribe `cerebro/mapa-indice/generar.ts` en `indice.json` (campo `version`, el commit que se indexó) y la lee `universo-servidor.ts`. No hace falta pedírsela a `cerebro-memoria`. La prueba del índice compara solo las entradas |
| Rutas | Los cinco renglones del catálogo los pone 2-0. Publicar un plan usa `respuestaDiferidoFrenado`: desde la preview no cambia el orden real |

Lo que el 07 le pedía al 01 está: leer el orden del plan, decir por qué un pedido está trabado (`Bloqueo`) y no tener otra ficha.

## Contratos que cambiaron

**5-0** (en `claude/bandeja-nueva-2512`, `0c9fa479`; vale para 5A, 5B, 5D y 5E, por encima de la tabla de rutas del plano 05):

- `DatosResultado`: si va `importe`, `moneda` es obligatoria. Sin mandarlo vale el último del cargo y, si no hay, el pactado; `null` es «todavía no se sabe». Lo mismo en `DatosImporte`.
- El segundo aviso del mismo cierre devuelve `segundoAviso: { cerradoEl, registrado, avisado }`. `registrado` y `avisado` son `{ importe, moneda }` o `null`; `avisado` viene solo si es distinto, y ahí la pantalla pregunta cuál vale.

Los planos 01, 02 y 08 no usan esos tipos: el 08 lee los cierres de `opportunities` y no muestra importes.

**Entorno** (ola 1, `b4bb25a4`; vale para todos): el entorno sale de `detectarEntorno()` y nadie define otro. Toda ruta nueva que deje algo para que producción lo haga después llama a `respuestaDiferidoFrenado`, y toda salida real, a `frenarSalida` (`src/lib/entorno/`).

## Archivos que pasan de mano en mano

Nunca a la vez: el segundo empieza cuando el primero está integrado.

| Archivo | Turno |
|---|---|
| `src/lib/asistente/catalogo.ts` | 2-0 → 5A |
| `src/components/inbox/ayuda-chat.tsx` | 2-0 → 2F → 6C |
| `src/components/inbox/conversation-thread.tsx` | 4D → 2H → 6C |
| `src/components/navegacion/barra-superior.tsx` | 3E → 2J → 6A |
| `src/components/decisiones/columna-decisiones.tsx` | 3D → 2J → 6F |
| `src/app/resultados/page.tsx` | 5D → 2J → 6D |
| `src/components/cerebro/cerebro-vista.tsx` | 7U → 8E → 2J |
| `src/components/cerebro/cerebro-vivo.tsx` | 7U → 8E |
| `src/app/cerebro/page.tsx` | 7U → 7C |
| `src/lib/jarvis/herramientas.ts` | 2B → 2J |
| `src/lib/jarvis/contexto-servidor.ts` | 2B → 7F |
| `src/lib/oficina/orden.ts` | 1-0 → 7P |
| `src/app/oficina/{page.tsx,oficina.css}`, `src/components/cerebro/oficina.tsx`, `src/components/oficina/{tablero-tareas,tarea-oficina,ficha-pedido}.tsx` | 1H → 7C |
| `src/lib/oficina/panel.ts` | 1H → 7D |
| `src/lib/oficina/torre.ts`, `src/components/oficina/torre-oficina.tsx` | 7A-0 → 7D |
| `src/components/oficina/torre-3d.tsx` | 7A-0 → 7E |
| `src/lib/menu.ts` | 3-0 → 3F → 7C |
| `src/app/contenido/page.tsx` | 8E → 6E |
| `src/app/bandeja/page.tsx` | 1H → 6F |
| `src/components/asistente/**`, `src/app/asistente/**` | 2E1 → 6F |
| `src/components/ia/**` | 2E2 → 6F |
| `src/components/campanas/chat-campana.tsx` y `campaign-detail-view.tsx` | 2E1 y 2B → 6E |
| Prueba `diseno-emil-1112` | 1-0 → 2-0 → 3-0 → 6A |
| Prueba `retoque-visual-1012` | 1-0 → 3-0 → 3F → 6-0 |
| Pruebas `rendimiento-1112-noche` y `urgentes-1012` | 1-0 → 3-0 |
| Prueba `revision-direccion-1112` | 1-0 → 3-0 → 6A |
| Pruebas `oficina-empresa-autonoma` y `oficina-torre-buscador` | 1F → 7D |
| Prueba `oficina-recorrido` | 2E1 → 7D |
| Prueba `oficina-para-tu-ok` | 1H → 7H |

Las pruebas compartidas las está editando hoy la sesión de pruebas y controles: 1-0b y 2-0 parten de su versión.

Si 01 o 02 se demoran, el 06 no los espera: arranca después de 3G y 5G y, en cada archivo de esta tabla, se invierte el turno. Lo que no se permite es que corran a la vez.

## Migraciones

Todas en `docs/ejecucion-plan-2512/migraciones/`, sin aplicar hasta el OK del dueño. Ningún número se repite.

| Plano | Usa | Libres |
|---|---|---|
| 01 | 0730, 0731, 0732 | 0733 |
| 04 | 0734 | 0735 |
| 05 | 0736 a 0739 | — |
| 07 | 0742, 0743 | — |
| 08 | 0744, 0745 | — |
| 02 | 0746 | 0747 |

El 03 y el 06 no usan ninguna: la 0740 y la 0741 quedan libres. La 0742 y la 0743 apuntan a `bandeja_claude` y `oficina_empresa_tareas`, que ya existen: no dependen de la 0730.

## Lo que se comprobó y lo que no

- **Comprobado con un programa,** sobre las listas de archivos y las dependencias de los ocho planos: no hay círculos, y todo archivo compartido tiene turno. El programa lee los documentos; un archivo que un plano no nombró no lo ve.
- **Comprobado a mano:** `asistente-catalogo` exige un renglón por cada ruta que escribe. Faltaba en 07 y 08.
- **Sin comprobar:** no se corrieron pruebas ni se consultó la base. El 25/12 a las 17:30 se contrastó con `f62e7ea2`: entró `entorno` y está recogido. Falta contrastar 01, 02 y 08 cuando entren `jarvis-nucleo`, `oficina-empresa` y `cerebro-memoria`.
