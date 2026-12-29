# Urgentes del 10/12 · qué cambió, dónde se ve y qué no se pudo

Rama `p5/integracion` (copia aislada). Nada publicado, nada aplicado en la base, nada enviado.
Estado: **implementado y probado con pruebas unitarias**; falta build, revisión, publicar y aplicar 0699.

## Resumen para el dueño

| Problema que viste | Qué se arregló | Dónde lo ves |
|---|---|---|
| «Oficina explotada / no funciona», todo lento | La lista de la Oficina ya no trae las 50 respuestas de la arena (3,5 MB) cada 8 s. La arena y el resultado completo se cargan al abrir la tarea. Consulta cada 20–30 s y no consulta si la pestaña está oculta. | Oficina y Cerebro: igual que antes; al abrir una tarea aparece un momento «Cargando la arena y el detalle de Gemini…». |
| Perfiles y cifras lentas | Las cifras de cada perfil (`profile_metrics`) se guardan 60 s y se comparten entre consultas. | /perfiles y el estado de perfiles cargan más rápido; las cifras pueden tardar hasta 1 minuto en moverse. |
| Envíos de VITA que no llegan (Meta 131049) | Freno automático: si de los últimos 40 envíos de una campaña la mitad o más vuelve con 131049, la campaña **se pausa sola** con el motivo «Meta está frenando los mensajes de marketing: más de la mitad no se entregó. Probá en 48 h, con otra base o con menos envíos por día». Los frenados no se pierden: botón para volver a ponerlos en la cola. | Campañas → la campaña → «Por qué fallaron los envíos» → grupo «Error 131049» → botón «Volver a la cola los limitados por Meta». |
| Bots que no contestan (Gemini sin crédito) | Se detecta el 402 de crédito agotado, el chat pasa enseguida a una persona, y lo automático (tanda de la Oficina, Jarvis, rescate de turnos) no reintenta durante 15 min. | Hoy y Salud: cartel rojo «Los bots no están contestando · Gemini se quedó sin crédito prepago: los bots no contestan y los chats pasan a una persona. Cargá crédito en Google AI Studio.» |

## Menú donde cambia (antes y después)

No cambia ningún menú. Cambian estas pantallas:

| Pantalla | Antes | Después |
|---|---|---|
| Campañas → detalle → «Por qué fallaron los envíos» | El grupo «Error 131049» solo explicaba el motivo. | Además dice cuántos quedaron frenados y ofrece «Volver a la cola los limitados por Meta» (pide confirmar; si la campaña está enviando, pide pausarla primero). |
| Campañas → detalle (pausada por el freno) | La campaña seguía mandando. | Aparece pausada con el motivo del freno 131049 y cuántos de los últimos envíos fallaron. |
| Hoy (arriba de todo) | Nada avisaba que los bots no contestaban. | Cartel rojo mientras Gemini siga sin crédito (hasta 24 h o hasta que vuelva a contestar). |
| Salud (arriba de todo) | Solo el ítem técnico del último turno. | El mismo cartel rojo, claro. |
| Oficina → abrir una tarea | Todo venía en la lista (lento). | Igual de completo; la arena se carga al abrir. |

## Qué cambió en el código

| Urgente | Archivos | Regla pura y prueba |
|---|---|---|
| 1 Oficina | `src/lib/oficina/servidor.ts` (`COLUMNAS_LISTA_OFICINA`, `leerTareaOficina`), `src/lib/cerebro/vivo-servidor.ts`, `src/app/api/oficina/[id]/route.ts` (GET con `requireSession`), `src/components/oficina/tarea-oficina.tsx`, `src/components/cerebro/oficina.tsx` | `necesitaDetalle`, `mezclarDetalle` (`src/lib/oficina/reglas.ts`) |
| 2 Cifras | `src/lib/metrics.ts` (`unstable_cache` 60 s + memoria por instancia; los errores no se guardan) | chequeo de fuente |
| 3 Freno 131049 | `src/lib/envios/freno-131049.ts`, `src/lib/campaigns.ts` (latido y `reanudada_at` al lanzar/reanudar), `src/app/api/campaigns/[id]/reintentar-limitados/route.ts`, `src/components/campanas/reintentar-limitados.tsx`, `campaign-detail-view.tsx`, `src/lib/asistente/catalogo.ts` | `evaluarFreno131049`, `desdeFreno131049`, `es131049`, `esReintentable131049`, `puedeReintentarLimitados`, `errorAlReintentar131049` |
| 4 Gemini 402 | `src/lib/ia/credito.ts`, `src/lib/ia/credito-servidor.ts` (marca `ia_sin_credito` en `system_settings`), `src/lib/ai-agent/{reintento,agent,rescate}.ts`, `src/app/api/jarvis/mensaje/route.ts`, `src/app/api/oficina/gemini-tanda/route.ts`, `src/components/salud/aviso-credito-ia.tsx`, Hoy y Salud | `esFaltaDeCreditoGemini`, `leerMarcaCredito`, `estadoCredito`, `esFallaTransitoria` (402 no se reintenta) |

Pruebas: `tests/unitarias/urgentes-1012.test.ts` (19 pruebas).

## Qué se probó y qué no

| Comprobación | Resultado |
|---|---|
| `npm run typecheck` y `tsc -p tests/tsconfig.json` | OK |
| `npm run lint` | OK, sin avisos |
| Pruebas unitarias completas | 1386 de 1386 OK (incluye las 19 nuevas) |
| `npm run build` | **No corrido** (se corre al integrar) |
| Pantallas en el navegador | **No visto**: no hay base de prueba separada (la Preview comparte base y líneas con producción) |
| EXPLAIN del índice de `messages` en la base | **No hecho**: no se toca la base real. Es una hipótesis a confirmar |
| Envíos reales / freno sobre campañas reales | **No**: no se mandó nada ni se tocaron campañas |
| Comprobación de que Gemini sigue con 402 hoy | **No**: solo por el diagnóstico del 10/12 |

## Migración 0699 (sin aplicar)

`supabase/migrations/0699_indices_urgentes_1012.sql`

- Agrega `campaigns.reanudada_at` (nula) y dos índices `concurrently`: `messages_conv_direccion_vigentes_idx` (para `profile_metrics`) y `campaign_contacts_campana_intentos_idx` (para el freno 131049).
- **Aplicar**: con cero campañas enviando, cada sentencia **sola** en el editor SQL de Supabase (los índices `concurrently` no corren dentro de una transacción).
- **Revertir**: `drop index concurrently if exists` de los dos índices (está en el encabezado). La columna se deja; el código la tolera.
- El código funciona sin 0699: sin la columna, la ventana del freno es de 48 h y el lanzamiento solo deja un aviso en el registro.

## Riesgos

- **Cifras hasta 60 s atrasadas** después de un cambio: la caché compartida no se borra al instante con `olvidarCifras()` (solo la memoria de la instancia).
- **Freno 131049 y falsos positivos**: con 20 a 40 intentos se decide por mayoría simple. Si Meta frena por un rato corto, la campaña queda pausada hasta que una persona la reanude (a propósito: no se reanuda sola).
- **Volver a la cola** con la campaña reanudada enseguida puede volver a chocar con el tope de Meta; por eso pide la campaña quieta y el texto sugiere esperar 48 h.
- **Marca de crédito**: si `system_settings` no se puede escribir, el freno vale solo en memoria de cada instancia (igual corta el bucle en esa instancia).
- **Oficina**: si `/api/oficina/[id]` falla, la tarjeta lo dice y pide cerrar y volver a abrir; la lista sigue andando.

## Qué hace falta para terminar y aplicar

1. Build e integración (lo corre quien integra).
2. Aplicar 0699 a mano con cero campañas enviando y mirar el EXPLAIN de `profile_metrics` antes y después.
3. Publicar a main con respaldo y verificar en Vercel: la Oficina sin errores 57014, /perfiles rápido.
4. Cargar crédito en Google AI Studio (lo pagan los dueños; Claude no paga nada).
5. Revisar las campañas que el freno pause y decidir con qué base o ritmo seguir (lo deciden los dueños).
