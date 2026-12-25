# Orden de construcción de los planos 01 a 06 y 08

Un solo orden para todos (25/12). Suma los planos 01, 02 y 08 al que ya estaba acordado para 03, 04 y 05 en `REVISION.md`, y ubica el 06. El 07 todavía no está escrito. **Nada está construido.**

## Orden

Todo empieza con la ola 1 integrada. Lo que está en la misma fila puede correr a la vez.

| Paso | Lotes | Por qué ahí |
|---|---|---|
| 1 | 1-0 | Fija los tipos de la Oficina y separa cinco pruebas compartidas |
| 2 | 2-0 · 4-0 · 5-0 · 8-0 · 8D | Tipos y funciones puras de cada plano |
| 3 | 4A 4B 4C 4D 4E 5A · 1A 1B · 2C 2D 2F · 8A 8B · 1H empieza | Bases de cada plano |
| 4 | 5B 5C 5D 5E 5F 4F · 1D 1G · 2A 2B · 8C | 2A espera a 1B; 2B y 8C, a 1A |
| 5 | 4G y después 5G · 3-0 · 1C · 2E1 · 8E | 3-0 espera a 4F |
| 6 | 3A 3E · 1E 1F · 2H 2E2 · 8F | 3A espera a 5D; 2H, a 4D |
| 7 | 3C 3D · 1H cierra | |
| 8 | 3B · 1I | |
| 9 | 3F · 2J · 2G | 2J espera a 1H, 2B, 2E1, 3D, 3E, 5D y 8E; 2G, a 1I |
| 10 | 3G | |
| 11 | 06 completo, con la muestra y el «este sí» del dueño en el medio | Repinta carpetas de casi todos |

Un paso no frena al siguiente entero: cada lote espera solo lo que dice su plano.

## Si se quiere resultado antes

La condición de la etapa 2 (se corta un proveedor y otro sigue sin perder ni repetir) la dan **1-0, 1A, 1B, 1G, 1D y 1C** (1C espera además a 2-0, que es corto). Con **1E y 1H** se ve y se decide en la pantalla. Jarvis y el aprendizaje no la frenan.

## Archivos que pasan de mano en mano

Nunca a la vez: el segundo empieza cuando el primero está integrado.

| Archivo | Turno |
|---|---|
| `src/lib/asistente/catalogo.ts` | 2-0 → 5A |
| `src/components/inbox/ayuda-chat.tsx` | 2-0 → 2F |
| `src/components/inbox/conversation-thread.tsx` | 4D → 2H → 6C |
| `src/components/navegacion/barra-superior.tsx` | 3E → 2J → 6A |
| `src/components/decisiones/columna-decisiones.tsx` | 3D → 2J → 6F |
| `src/app/resultados/page.tsx` | 5D → 2J → 6D |
| `src/components/cerebro/cerebro-vista.tsx` | 8E → 2J → 07 |
| `src/lib/jarvis/herramientas.ts` | 2B → 2J |
| `src/app/contenido/page.tsx` | 8E → 6E |
| `src/app/bandeja/page.tsx` | 1H → 6F |
| `src/components/asistente/**`, `src/app/asistente/**` | 2E1 → 6F |
| `src/components/ia/**` | 2E2 → 6F |
| `src/components/campanas/chat-campana.tsx` y `campaign-detail-view.tsx` | 2E1 y 2B → 6E |
| Prueba `diseno-emil-1112` | 1-0 → 2-0 → 4B → 3-0 → 6A |
| Prueba `retoque-visual-1012` | 1-0 → 3-0 → 3F → 6-0 |
| Prueba `rendimiento-1112-noche` | 1-0 → 4-0 → 3-0 |
| Prueba `urgentes-1012` | 1-0 → 3-0 |
| Prueba `revision-direccion-1112` | 1-0 → 3-0 → 6A |

Si los planos 01 o 02 se demoran, el 06 no los espera: arranca después de 3G y, en cada archivo de esta tabla, se invierte el turno (primero el 06, después el lote demorado). Lo que no se permite es que corran a la vez.

## Migraciones

Todas en `docs/ejecucion-plan-2512/migraciones/`, sin aplicar hasta el OK del dueño. Ningún número se repite.

| Plano | Usa | Libres |
|---|---|---|
| 01 | 0730, 0731, 0732 | 0733 |
| 02 | 0746 | 0747 |
| 04 | 0734 | 0735 |
| 05 | 0736 a 0739 | — |
| 08 | 0744, 0745 | — |

## Lo que se comprobó y lo que no

- **Comprobado:** un cruce automático de las listas de archivos de 01, 02, 03, 04, 05 y 08 no encontró ninguno en dos lotes que corran a la vez. El del 06 se miró a mano. Los archivos y líneas citados existen en `cb1fc56`.
- **Sin comprobar:** no se corrieron pruebas ni se consultó la base. La ola 1 no estaba integrada: cuando entren Jarvis, Oficina y memoria hay que volver a contrastar 01, 02 y 08.
