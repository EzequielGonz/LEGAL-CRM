# Orden de construcción de los planos 01 a 08

Un solo orden para todos (25/12, 13:30 AR). Suma 01, 02, 07 y 08 al orden que ya estaba acordado para 03, 04 y 05, y ubica el 06. **Si este archivo y un plano dicen algo distinto sobre turnos, archivos compartidos o contratos, manda este.**

## Orden

La ola 1 ya está integrada (`bd638c35`). Lo de la misma fila puede correr a la vez.

| Paso | Lotes | Quién espera a quién |
|---|---|---|
| 1 | 1-0 · 4-0 · 5-0 · 7-0 · 7A-0 · 7U · 8-0 · 8D | 4-0 y 5-0 ya están, sin unir |
| 2 | 1A 1B · 2-0 · 4A 4B 4C 4D 4E · 7A | |
| 3 | 1D 1G · 2B 2C 2D 2F · 4F · 5A · 7B 7P · 8A 8B | 5A, 7P, 8A y 8B, a 2-0 por el catálogo |
| 4 | 1C · 2A · 3-0 · 4G · 5B 5C 5D 5E 5F · 8C | 8C, a 1A |
| 5 | 1E 1F · 2E1 2H · 3A 3E · 5G · 8E | 8E, a 7U; 2H, a 2F, 2A y 4D (no a 2E1) |
| 6 | 1H · 2E2 · 3C 3D · 8F | |
| 7 | 1I · 2J · 3B | 2J, a 1H, 2B, 2E1, 3D, 3E, 5D y 8E |
| 8 | 2G · 3F | |
| 9 | 3G | |
| 10 | 6-0 · 7C | 7C, a 1H, 1I, 7B y 3G |
| 11 | 6A · 7D 7F | 6A, a 2J; 7D, a 1F y 2E1 |
| 12 | 6B 6C · 7E | 7E, a 6A y 7-0 |
| 13 | 7H · El «este sí» de la segunda 6M, si todavía no está | Frena 6D, 6E y 6F |
| 14 | 6D 6E 6F · 7G | |
| 15 | 6H y después 6G | |

Un paso no frena al siguiente entero: cada lote espera solo lo que dice su plano.

**El diseño va por su propio carril (26/12, orden 55).** No espera a los pasos de arriba: son muestras fuera del panel y archivos nuevos.

| Turno | Qué | Quién | Espera a |
|---|---|---|---|
| 1 | **Muestra del Inicio** y su «este sí». **Hecho el 26/12 (orden 59)** | «Proyecto CRM con Codex» | — |
| 2 | **7E-0 Mesas en 3D:** la de cada negocio, en 3D y en imagen, desde el mismo ángulo y con objetos que se tocan. Solo archivos nuevos: `src/components/oficina/mesas-negocio/**`, sus imágenes en `public/identidad/mesas/` y su prueba. No toca `torre-3d.tsx` ni las pantallas | «Proyecto CRM con Codex», que tiene la escena | El «este sí» del turno 1 |
| 2 | **6M, segunda versión:** la bandeja y los cuatro negocios al nivel del Inicio aprobado, y su «este sí». **Muestra hecha el 26/12** (`muestra-6m-2/`); falta el «este sí» | Diseño | Revisión de Dirección y el «este sí» del dueño. No esperó a 7E-0: usa los escritorios de la sala aprobada |

El «este sí» del Inicio también frena el dibujo de 3B y 3C, no sus lecturas ni sus reglas. La primera 6M (25/12) queda como base y no se le presenta como definitiva. 7E-0 tampoco publica nada: 6A la monta en su turno.

**Si se quiere resultado antes.** La condición de la etapa 2 (se corta un proveedor y otro sigue sin perder ni repetir) la dan 1-0, 2-0, 1A, 1B, 1D, 1G y 1C. Con 1E y 1H se ve y se decide en la pantalla.

## Primera tanda

Actualizada el 25/12 a las 23: Jarvis, Oficina y Memoria ya entraron, así que 1-0 va entero y 1A no tiene que esperar. **Falta que Dirección la lance.**

| Equipo | Lote | Cuidado |
|---|---|---|
| A | **1-0** entero | Las cinco pruebas compartidas parten de la versión de pruebas y controles. El taller todavía cierra unas fallas de gasto y el sello del mapa: 1-0 no toca esos archivos |
| B | **8-0 y después 8A** | `api/contenido/enlace` espera a 2-0 por el catálogo |
| C, después de A | **1B** y **1A** | 1B toca `gasto-turno.ts` y `reserva-servidor.ts`: después de que el taller cierre el gasto |
| D, después de A | **2-0**, y con eso **2C** y **2F** | 2F y 4-0 comparten el chat: después de unir la bandeja nueva |
| E, después de A | **7A-0 y 7A** | Los tipos de la escena, con aviso a Codex |

**7U y 8B** ya no esperan a nadie de la ola 1: 7U puede ir en cualquier momento; 8B, después de 2-0.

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
| 7U | Va **antes** de 8E. **La versión indexada ya está** (ola 1): `versionDelMapa` en `src/lib/cerebro/mapa.ts`, con el commit y si quedó vieja, y `/api/cerebro/mapa` la devuelve. 7U la muestra; no toca el generador |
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

**Orden al aplicarlas:** la 0721 antes de la 0731 y la 0746; la 0723 antes de la 0744. Las de la ola 1 (0720 a 0723) también esperan el OK.

El 03 y el 06 no usan ninguna: la 0740 y la 0741 quedan libres. La 0742 y la 0743 apuntan a `bandeja_claude` y `oficina_empresa_tareas`, que ya existen: no dependen de la 0730.

## Lo que se comprobó y lo que no

- **Comprobado con un programa,** sobre las listas de archivos y las dependencias de los ocho planos: no hay círculos, y todo archivo compartido tiene turno. El programa lee los documentos; un archivo que un plano no nombró no lo ve.
- **Comprobado a mano:** `asistente-catalogo` exige un renglón por cada ruta que escribe. Faltaba en 07 y 08.
- **Sin comprobar:** no se corrieron pruebas ni se consultó la base. El 25/12 a las 23 se contrastaron 01, 02 y 08 con `bd638c35`, leyendo el código: qué está hecho y qué falta, en `PENDIENTE.md`.
