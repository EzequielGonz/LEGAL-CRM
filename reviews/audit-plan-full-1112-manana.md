# Auditoría completa del panel · 11/12/2026

Diez miradas sobre todo el panel, en tres informes: interfaz (A), servidor (B) y rendimiento (C). La versión auditada es main `48a5931`, en producción desde el 11/12 a las 08:20 UTC. Ninguno de los informes cambió código.

## Veredicto general: APROBADO CON CAMBIOS

La base está bien hecha: los envíos no se duplican, todas las tablas tienen RLS, los rubros están separados y no hay fugas de memoria. Los problemas están en los bordes:

- Gastos de Gemini que no pasan por el tope.
- El formulario público y los webhooks, que reciben pedidos sin límites.
- Consultas que se repiten demasiado seguido.
- Textos que todavía tratan a Penal como archivado.

## Veredicto por mirada

| Mirada | Informe | Veredicto |
|---|---|---|
| Diseño | A | Aprobado con cambios |
| Experiencia de uso | A | Aprobado con cambios |
| Front-end | A | Aprobado con cambios |
| Accesibilidad | A | Aprobado con cambios |
| Backend | B | Aprobado con cambios |
| Estructura | B | Aprobado con cambios |
| Mantenimiento del repo | B | Aprobado con cambios |
| Preparación para producción | B | Aprobado con cambios |
| Experiencia del desarrollador | B | Aprobado con cambios |
| Rendimiento | C | Aprobado con cambios |

## Críticos, en orden de arreglo

| # | Qué | Dónde | Informe |
|---|---|---|---|
| 1 | Gemini sin tope ni registro de gasto en el seguimiento y en el análisis de Marketing | `seguimiento/criterio-servidor.ts:92`, `marketing/analysis.ts:409,489` | B |
| 2 | Primer mensaje a un formulario sin franja horaria ni tope por persona: se pueden hacer salir plantillas pagas a cualquier número | `landing-seguimiento.ts:50-120` | B |
| 3 | El formulario se pega a un contacto existente por su teléfono y le escribe en las notas | `api/landing/route.ts:80,93` | B |
| 4 | Los webhooks de Wasender y los retenidos guardan cuerpos sin límite; «Reprocesar» manda un retenido al bot sin aviso | `wasender/entrada.ts:398`, `webhooks/security.ts:53`, `revision/retenidos/[id]` | B |
| 5 | Penal invisible en las listas cuando entra por Civil; textos de «número archivado» que van contra la orden 18 | `conversation-list.tsx:211`, `conversation-thread.tsx:377`, `chat/reapertura.ts:56`, `captacion/reglas.ts:304` | A |
| 6 | La ficha muestra claves crudas («RAMA penal», «URGENTE true») | `prospectos/[id]/page.tsx:109` | A |
| 7 | `profile_metrics` (277 ms de media, picos de 8 s) y `campaign_metrics` (170 ms, sin caché) | base, `lib/perfiles` | C |
| 8 | El chat abierto consulta cada 5 s, 3 lecturas por vez (~2.160 consultas por hora) | inbox | C |
| 9 | Latido con N+1 en landings; se trabó el 10/12 | `api/cron/campaigns-tick` | C |
| 10 | SVG sin limpiar en `dangerouslySetInnerHTML` | `contenido-etapa3.tsx:242`, `creador-guiado.tsx:233` | A |
| 11 | Tipos de la base escritos a mano (quedaron en la migración 0001) y 1.417 `as any` | `database.types.ts` | B |
| 12 | Automatización de GitHub (`aplicar.yml`) que no corre tipos ni pruebas | `.github/workflows` | B |

## Temas que se repiten en los tres informes

- **Gemini:** hay llamadas fuera del tope, el tope deja pasar todo si no puede leer el gasto, y hoy Gemini responde 402 por falta de crédito. El banner de ese aviso solo aparece en Hoy y Salud.
- **Orden 18 a medias:** el agente ya responde lo penal, pero la interfaz y los textos todavía dicen «archivado».
- **Consultas repetidas:** chat, lista, Oficina, `barra-mando` (que no se pausa con la pestaña oculta) y métricas sin caché.
- **Teléfonos en los registros:** `campaigns.ts:643` y `webhooks/security.ts:67`.

## Recomendaciones (todas gratis)

1. Que todo Gemini pase por un solo punto con tope y registro de gasto (B: C1, C2).
2. Poner franja horaria, tope por persona y límite de tamaño en el formulario y los webhooks (B: C3 a C6).
3. Terminar la orden 18 en la interfaz (A, puntos 1 a 4).
4. Rendimiento: caché, conteo en paralelo, que el chat traiga solo lo que cambió y sacar el N+1 del latido (C, Top 10).
5. Agregar `npm test` y que la automatización de GitHub corra tipos y pruebas; generar los tipos de la base (B: C7, C8).

Turnstile, para frenar los envíos automáticos del formulario, se consulta antes de usarlo.

---


# Auditoría completa de la interfaz del panel CRM · 11/12

**Miradas:** Diseño · Experiencia de uso · Front-end · Accesibilidad
**Fecha:** 11/12 · **Rama:** `claude/adoring-pascal-y12qrm` · **Versión leída:** `c0dd0c2`
**Cómo se hizo:** solo lectura del código y de los documentos del plan (`docs/plan-0512/menus.md`, `INTEGRACION-b.md`, `CIVIL-PENAL-JARVIS-1112.md`, `URGENTES-1012.md`, `integracion.md`) con `cerebro/25-panel-completo.md` como mapa de pantallas. Por pantalla se leyó el componente principal y lo necesario. No se abrió el panel en un navegador, ni con lector de pantalla, ni con axe, ni contra la base. Todo lo de abajo está **especificado e implementado según el código**; nada está **probado en pantalla** por esta auditoría.

---

## Resumen del plan

El 10/12 y el 11/12 se integró: la barra nueva (Hoy · Chats · Contactos · Campañas · Resultados · Más), la búsqueda con Ctrl+K o ⌘K, el modo tutorial que arranca solo una vez por pantalla, Jarvis que contesta «sin IA» con los números del panel cuando Gemini no responde, el cartel de Gemini sin crédito, el freno automático por el error 131049 con el botón «Volver a la cola los limitados por Meta», y la orden 18: la línea de Civil contesta también consultas penales y el bot las marca como penales para derivar a un abogado penal.

## Veredictos

| Mirada | Veredicto | En una línea |
|---|---|---|
| Diseño | **APROBADO CON CAMBIOS** | Se ve coherente, pero el sistema visual está repartido en 20 hojas de estilo que se pisan entre sí. |
| Experiencia de uso | **APROBADO CON CAMBIOS** | Los caminos nuevos funcionan; lo penal de VITA casi no se ve y tres caminos dejan al dueño sin la acción siguiente. |
| Front-end | **APROBADO CON CAMBIOS** | El camino de renderizado es sano; la seguridad de tipos tiene agujeros grandes (casi 2.000 `any`) y hay SVG que se inyecta sin limpiar. |
| Accesibilidad | **APROBADO CON CAMBIOS** | Base buena (salto al contenido, diálogos con foco, paleta como combobox); falla la Oficina con teclado, contraste y muchos `outline: none`. |

**Veredicto general: APROBADO CON CAMBIOS.** No hace falta rehacer nada. Hay que arreglar el Top 10 antes de contar el 11/12 como cerrado para el dueño.

---

## Top 10 para arreglar ya

Ordenado por impacto para el dueño, VITA primero.

| # | Qué | Dónde | Por qué ya |
|---|---|---|---|
| 1 | Las consultas penales que entran por Civil no se ven como penales en ninguna lista. El filtro «Penal» de Chats no las encuentra. | `src/components/inbox/conversation-list.tsx:211-221` filtra por área; la marca está en `qualification_data.rama` | Es el caso nuevo de la orden 18: si no se ve, no se deriva a tiempo. |
| 2 | La ficha muestra lo penal como claves crudas: «RAMA penal», «URGENTE true». | `src/app/(dashboard)/prospectos/[id]/page.tsx:109-111` (`key.replaceAll("_"," ")`, `String(value)`) | Parece hecho por IA y no dice qué hacer. |
| 3 | El panel sigue diciendo «número archivado» para Penal, y la orden 18 dice que Penal no se archiva. | `src/components/inbox/conversation-thread.tsx:377-379`, `src/lib/chat/reapertura.ts:56`, `src/lib/captacion/reglas.ts:304`, `src/lib/definiciones/lineas.ts` | Dos verdades distintas en pantalla confunden al dueño. |
| 4 | El texto para derivar dice «Área: Civil» y abajo «Rama: penal». | `src/lib/ficha.ts` (texto para compartir) | El abogado penal que lo recibe no sabe si es para él. |
| 5 | El aviso de pausa de la campaña no lleva al botón «Volver a la cola». El botón está escondido más abajo, dentro de «Por qué fallaron los envíos». | `src/components/campanas/campaign-detail-view.tsx` (~150-250), `reintentar-limitados.tsx` | El dueño ve «pausada» y no encuentra cómo seguir. |
| 6 | Jarvis sin IA contesta lo mismo a cualquier pregunta y no avisa que la pregunta quedó sin contestar. | `src/lib/jarvis/sin-ia.ts` (`respuestaPorReglas`) | El dueño cree que Jarvis le respondió. |
| 7 | El 131049 se explica de dos formas: Jarvis dice «para cuidar la calidad de la línea» y la campaña dice otra cosa. El 131049 es el tope de mensajes de marketing por persona, no la calidad. | `src/lib/jarvis/sin-ia.ts` (`motivoDePausaLegible`) vs `src/lib/textos/pantalla.ts` (`motivoPausaLegible`) | Lleva a decisiones equivocadas sobre la línea. |
| 8 | El cartel de Gemini sin crédito sale solo en Hoy y Salud: no en Perfiles (la primera pantalla) ni en Chats, y no tiene enlace a AI Studio ni a los chats que esperan. | `src/components/salud/aviso-credito-ia.tsx`, usado en `src/app/hoy/page.tsx` y `src/app/salud/page.tsx` | Con los bots caídos, los chats se acumulan sin que se note. |
| 9 | En el celular no hay «Ver cómo se usa». Con el menú plegado en la PC desaparecen el interruptor del tutorial, el modo y «Salir». | `src/components/menu-perfil.tsx`; `src/app/vidrio.css:341` (`.menu-pie {display:none}`) | El dueño usa mucho el celular. |
| 10 | La Oficina no se puede usar con teclado: los puestos son `div` con `onClick`. | `src/components/cerebro/oficina-diorama.tsx:91` | Falla de accesibilidad de nivel A (2.1.1). |

---

## 1. Diseño

**Veredicto: APROBADO CON CAMBIOS**

### Críticos

| # | Problema | Archivo y línea | Impacto | Arreglo |
|---|---|---|---|---|
| D1 | El sistema visual está repartido en 20 hojas, 16 importadas en cascada en el layout (`premium`, `tema-premium`, `tema-premium-ajustes`, `panel-premium`, `retoque`, `afinado`, `renovacion`, `vidrio`, `vivo`…), con **274 `!important`**. | `src/app/layout.tsx:3-20`, `src/app/*.css` (7.324 líneas) | Cada ajuste nuevo se pisa con otro. Así aparecen los «textos encimados» que el dueño rechazó. | Congelar: ninguna hoja nueva. Pasar los tokens a una sola fuente (`globals.css`) y unir de a una las hojas de retoque, empezando por las que más `!important` tienen. |
| D2 | **506 colores hex sueltos** en los componentes y **141 medidas arbitrarias** (`text-[13px]`, etc.) fuera de los tokens. | `src/components/**` | Los dos modos (oscuro y claro) no quedan parejos; cada pantalla tiene su tamaño de letra. | Reemplazar por variables `--c-*` y por la escala de Tailwind; cerrar la regla con lint. |
| D3 | Lo penal no tiene una marca visual propia (etiqueta) en Hoy, Chats, Captados ni en la cabecera de la ficha. | `src/components/inicio/tablero-hoy.tsx` (filas ~220-250), `conversation-list.tsx`, ficha | Ver Top 10 #1. | Una etiqueta «Penal · derivar» con el mismo estilo que los otros chips, más «Urgente» cuando corresponda. |

### Recomendaciones

- `121` usos de `outline: none` / `outline-none` contra `58` reglas de `focus-visible`: revisar que cada caso tenga su anillo de foco propio.
- El modo claro se arma con parches (`html:not([data-modo="oscuro"]) .text-green-600 {…}` en `src/app/accesible.css:91-92`): el modo claro tiene que salir de los mismos tokens, no de excepciones.
- El cartel de Gemini es una sección blanca con borde rojo dentro de un panel oscuro: usar el mismo estilo de aviso que los otros (`motivosParo` de Hoy).
- La pantalla de error (`src/app/error.tsx`) ocupa todo sin el menú: el dueño pierde dónde estaba.

### Cobertura de estados visuales (muestra de pantallas)

| Elemento | Hover | Foco | Deshabilitado | Cargando | Vacío | Error | Modo claro/oscuro |
|---|---|---|---|---|---|---|---|
| Hoy (tablero) | sí | sí | — | esqueleto (Suspense) | «Nada en este grupo por ahora» | «falta la migración 0680» (línea 284) | oscuro por defecto; claro con parches |
| Chats lista | sí | sí | paginado | sí | «No hay conversaciones con estos filtros» (l. 305) **sin botón para limpiar filtros** | sí | ídem |
| Chat (hilo) | sí | sí | «Enviando...» | sí | — | `role="alert"` (l. 398) | ídem |
| Paleta Ctrl+K | sí | sí | — | **solo para lector de pantalla** | sí | **sin «Reintentar»** | ídem |
| Volver a la cola | sí | sí | sí | sí | — | sí | ídem |
| Cartel Gemini | — | — | — | — | — | es el error | **desentona en oscuro** |
| Jarvis | sí | sí | sí | sí | sí | resumen sin IA | ídem |

Detalle: diseño de tokens **DUDAS** · estados **DUDAS** (vacío sin salida en Chats, carga invisible en la paleta) · paridad de modos **DUDAS** · animación **PASA** (16 hojas respetan «reducir movimiento») · coherencia visual **DUDAS**.

---

## 2. Experiencia de uso

**Veredicto: APROBADO CON CAMBIOS**

### Mapa del recorrido: los seis caminos del dueño

| Paso | Estado | Qué pasa |
|---|---|---|
| **Abrir el panel y encontrar lo de hoy** | | |
| Ingresar con el código | OK | Errores claros y bloqueo con la hora. La etiqueta dice «PIN» y los documentos dicen «código». |
| Elegir perfil (VITA primero) | ATENCIÓN | No muestra el cartel de Gemini sin crédito. |
| Ver Hoy: qué espera, qué derivar, qué paró | OK | Cada cifra abre su lista; «Qué está haciendo el bot»; motivos de paro como chips. |
| Ver lo penal en Hoy | FALTA | Las filas solo dicen nombre y motivo; nada dice «penal». |
| **Buscar un contacto con Ctrl+K / ⌘K en el celular** | | |
| Encontrar la búsqueda en la PC | OK | Botón «Buscar [Ctrl K/⌘K]» en la cabecera. |
| Encontrarla en el celular | OK | Lupa arriba. |
| Atajo correcto en Mac y celular | ATENCIÓN | En «Más» dice «Ctrl+K» fijo (`src/components/menu-mas.tsx`). |
| Ver que está buscando | ATENCIÓN | «Buscando» solo se anuncia al lector de pantalla. |
| Elegir a la persona | ATENCIÓN | La misma persona aparece dos veces (ficha y chat); no dice su etapa (captado, derivado). |
| Error de búsqueda | ATENCIÓN | «No pude buscar contactos ahora» sin botón para reintentar. |
| **Prender y apagar el tutorial** | | |
| Prenderlo | ATENCIÓN | Desde la PC sí; en el celular solo desde «Más». Con el menú plegado desaparece. |
| Recorrerlo | OK | Tarjeta no modal, Escape cierra, F6 vuelve a la tarjeta. |
| Terminar | ATENCIÓN | El último paso muestra «Cerrar» y «Listo» juntos. |
| Volver a verlo solo | FALTA | «Saltar» la marca como vista y no hay forma de reiniciar las pantallas vistas. |
| Apagarlo | OK | «Apagar el tutorial» aparece con el modo prendido. |
| **Preguntarle a Jarvis cuando Gemini no tiene crédito** | | |
| Preguntar | OK | Contesta en 15 s como máximo por llamada. |
| Entender qué pasó | ATENCIÓN | Avisa «la IA está sin crédito», pero no dice que **su pregunta** quedó sin contestar. |
| Recuperarse | FALTA | No guarda la pregunta ni ofrece «preguntar de nuevo cuando vuelva». |
| Cargar crédito | FALTA | El cartel no tiene enlace a AI Studio. |
| **Entender por qué se pausó una campaña y volver a la cola a los limitados** | | |
| Ver que está pausada | OK | Aviso «Motivo de la pausa» arriba. |
| Entender el motivo | ATENCIÓN | Jarvis y la campaña lo explican distinto. |
| Encontrar el botón | FALTA | No hay enlace desde el aviso; está abajo, en «Error 131049». |
| Confirmar | ATENCIÓN | «¿Seguro? Conviene esperar 48 h…» no dice **cuántos** vuelven a la cola. |
| Terminar | ATENCIÓN | Si hay más, «volvé a tocar el botón» y hay que confirmar cada tanda. |
| **Ver una consulta penal que entró por Civil** | | |
| Encontrarla en Chats | FALTA | El filtro «Penal» filtra por área: no la trae. |
| Leer el chat | ATENCIÓN | El aviso dice «escribió al número archivado». |
| Ver la marca en la ficha | ATENCIÓN | Claves crudas en mayúsculas y «true». |
| Derivarla | ATENCIÓN | El texto dice «Área: Civil» y «Rama: penal». |

### Recorrido por pantalla (todo el panel, VITA primero)

| Pantalla | Se encuentra | Se entiende | Respuesta | Sin datos | Errores | Irreversibles | Celular | Estado |
|---|---|---|---|---|---|---|---|---|
| Ingreso | sí | «PIN» vs «código» | clara | — | claros, con hora del bloqueo | — | sí | OK |
| Perfiles | sí | sí | — | — | — | pausar campaña con diálogo | sí | ATENCIÓN (sin cartel Gemini) |
| Hoy | barra | cifras con lista | sí | vacío claro | 0680 dicho tal cual | — | sí | ATENCIÓN (penal) |
| Chats lista | barra | filtros muchos | sí | sin «limpiar filtros» | sí | — | sí | ATENCIÓN (filtro Penal) |
| Chat (hilo) | sí | ventana 24 h clara | «Enviando...» | — | `role="alert"` | — | sí | ATENCIÓN («archivado») |
| Ficha | desde listas | acciones claras | sí | — | mensajes claros | «Deshacer la derivación»; «No lo es» corre sin confirmar ni deshacer | sí | ATENCIÓN |
| Contactos / Captados | abre en Captados | sí | sí | — | — | «Deshacer» con `window.confirm` (`botones-revision.tsx:162`) | sí | ATENCIÓN (otro estilo de confirmación) |
| Campañas lista y detalle | barra | estados con texto | sí | — | — | doble confirmación en línea | sí | ATENCIÓN (pausa sin enlace) |
| Resultados | barra | — | — | — | — | — | — | no revisado a fondo |
| Bot IA (`/agentes`) | «Más» | — | — | — | — | — | — | no revisado a fondo |
| Configuración y líneas | «Más» | «Penal (sin uso en Meta)» | — | — | — | — | — | ATENCIÓN (choca con «archivado») |
| Salud | «Más» | sí | cartel Gemini | — | — | — | — | OK |
| Bandeja, Oficina, Cerebro, Mapa | flotante «Buscar / Ver recorrido» | — | — | — | — | — | barra a 84 px | ATENCIÓN (Oficina sin teclado) |
| Jarvis | cabecera y celular | sí | respuesta fija sin IA | — | ver camino | — | sí | ATENCIÓN |
| Celular (`/telefono`) | **no se llega**: redirige a `/perfiles` (`next.config.mjs:62-63`) | — | — | — | — | — | — | FALTA (los documentos lo dan por cambiado) |
| Pantalla de error | — | «No se perdió nada» | — | — | «Volver a Hoy» va a `/hoy` sin perfil | — | — | ATENCIÓN |
| Marketing, Coberturas, 0 km | mismas pantallas con `/panel/<perfil>` | — | — | — | — | — | — | coherente; extras no revisados a fondo |

### Críticos (ordenados por impacto)

| # | Problema | Paso | Impacto | Arreglo |
|---|---|---|---|---|
| U1 | Lo penal no se ve en listas ni filtros | Consulta penal | Se pierde la derivación | Etiqueta + filtro «Penal» que incluya `rama = penal` |
| U2 | Ficha con claves crudas | Consulta penal | No se entiende | Bloque «Consulta penal»: rol, tipo de causa, estado, urgente, «derivar a abogado penal» |
| U3 | «Número archivado» contra la orden 18 | Chat | Confunde | Un solo nombre: «Penal (sin línea propia: contesta Civil)» |
| U4 | Pausa sin camino al botón | Campaña | No sabe seguir | Enlace «Volver a la cola a los N limitados» en el aviso |
| U5 | Jarvis sin IA no dice que no contestó | Jarvis | Falsa respuesta | Primera línea: «Tu pregunta no la puedo contestar sin la IA. Esto es lo que sé:» + «Preguntar de nuevo» |
| U6 | 131049 explicado distinto | Campaña / Jarvis | Decisión equivocada | Una sola función de texto para los dos |
| U7 | Cartel Gemini solo en dos pantallas y sin acción | Hoy | Bots caídos sin que se note | Cartel en Perfiles y Chats, con «Cargar crédito» y «Responder a los N que esperan» |
| U8 | Tutorial sin reinicio y escondido en el celular | Tutorial | No lo vuelve a ver | «Volver a ver todos los recorridos» + botón en la barra de arriba del celular |
| U9 | Pantallas del Celular inalcanzables | Celular | Documentación falsa | Decidir: borrar la redirección o corregir los documentos |

### Recomendaciones y detalles menores

- Unificar las confirmaciones: hoy conviven `window.confirm`, el diálogo `pedirConfirmacion` y la doble confirmación en línea. Dejar el diálogo para lo grave y el «Deshacer» para lo demás.
- «No lo es» en la ficha corre sin confirmar ni deshacer: agregar «Deshacer» como en Captados.
- Paleta: mostrar «Buscando…», «Reintentar» y la etapa de la persona; juntar ficha y chat de la misma persona.
- El aviso «Quedan más: volvé a tocar el botón» debería hacer todas las tandas con una sola confirmación.
- La etiqueta de estado dice «hasta que la lances»: para una campaña pausada es «hasta que la reanudes».
- «Volver a Hoy» desde el error tiene que conservar el perfil.
- Tres textos distintos para «Gemini sin crédito» (`AVISO_SIN_CREDITO_IA`, `AVISO_GEMINI_SIN_CREDITO`, `lineaEstadoIA`): dejar uno.

Detalle: descubrible **DUDAS** · flujo completo **DUDAS** · recuperación de errores **DUDAS** · respuesta del panel **PASA** · coherencia **DUDAS**.

---

## 3. Front-end

**Veredicto: APROBADO CON CAMBIOS**

### Críticos

| # | Problema | Archivo y línea | Por qué se rompe | Arreglo |
|---|---|---|---|---|
| F1 | SVG generado se inyecta con `dangerouslySetInnerHTML` sin limpiar. | `src/components/contenido/contenido-etapa3.tsx:242` (`p.svg`), `src/components/contenido/creador-guiado.tsx:233` | Un SVG con `<script>` o `on*` corre dentro del panel con la sesión del dueño. | Limpiar el SVG en el servidor (lista blanca de etiquetas) o mostrarlo como `<img src="data:image/svg+xml…">`. |
| F2 | Casi **2.000 `any`** (aprox. 1.960) y **31 `as unknown as`**; concentrados en `src/lib/laboratorio/servicio.ts` (97), `src/lib/limpieza/servidor.ts` (60), `src/lib/agentes/entrenamiento-servidor.ts` (50), `src/lib/resultados.ts` (40). No hay regla `no-explicit-any`. | ídem | `strict: true` no protege nada donde hay `any`: un cambio de columna en la base no avisa al compilar. | Activar `@typescript-eslint/no-explicit-any` como aviso; tipar primero `resultados.ts` y las props de pantalla (ver F3). |
| F3 | Componentes de pantalla con props `any`: `TarjetaCampana({ c: any; f: any; m: any … })` y `supabase.from("agent_roles" as any)`. | `src/components/campanas/campanas-list-view.tsx:71`, `:172`, `:180` | Las cifras de enviados salen de `m?.enviados ?? f?.enviados ?? 0`: si falta el dato, muestra 0 en vez de «no se pudo leer» (choca con la regla del 06/12). | Tipos de la base generados + `null` explícito para «no se pudo leer». |
| F4 | La ficha imprime cualquier valor con `String(value)`. | `src/app/(dashboard)/prospectos/[id]/page.tsx:111` | Booleanos como «true», objetos como «[object Object]». | Un formateador por clave conocida (ver U2). |

### Recomendaciones

- 54 listas con `key={i}`; revisar las que cambian (`src/components/bases/spreadsheet-preview.tsx:43`, `laboratorio/piezas.tsx:178`).
- 203 componentes de cliente y 186 `useEffect`: revisar que las pantallas de lectura (Hoy, Resultados) sigan siendo de servidor y que los efectos no hagan de manejadores de eventos.
- 27 `eslint-disable`: listar y justificar cada uno.
- La paleta busca al servidor desde 2 letras: confirmar que cancela la búsqueda anterior (evita resultados viejos que llegan tarde).

### Camino de renderizado

Hoy y las pantallas de lectura cargan en el servidor con `Suspense` y esqueleto (18 `loading.tsx`); los botones de acción son islas de cliente chicas. La barra de menús, la paleta, Jarvis y el tutorial son de cliente y viven en el layout: se montan una vez y no se rehacen al cambiar de pantalla. El tutorial lee `localStorage` al montar. Riesgo: las 16 hojas de estilo globales se cargan en todas las pantallas, también en el ingreso.

### Seguridad de tipos

Estricta en lo nuevo del 11/12 (`sin-ia.ts`, `paleta-busqueda.ts`, `tutorial/reglas.ts` tienen funciones puras tipadas y pruebas). Débil en los servicios viejos y en las pantallas de Campañas y Resultados, donde los datos de la base entran como `any`.

Detalle: arquitectura de componentes **PASA** · manejo de estado **PASA** · tipos **DUDAS** · rendimiento **PASA** · peso del paquete **DUDAS** (hojas globales).

---

## 4. Accesibilidad

**Veredicto: APROBADO CON CAMBIOS**

### Críticos

| # | Problema | WCAG | Archivo y línea | Impacto | Arreglo |
|---|---|---|---|---|---|
| A1 | Los puestos de la Oficina son `div` con `onClick`, sin rol, sin foco ni teclado. | 2.1.1 (A) | `src/components/cerebro/oficina-diorama.tsx:91` | Con teclado no se elige un área. | `<button>` con `aria-label` del área, o una lista equivalente al lado. |
| A2 | 121 `outline: none` / `outline-none` contra 58 reglas de `focus-visible`. | 2.4.7 (AA) | `src/app/*.css`, componentes | Lugares sin anillo de foco. | Revisar cada uno; dejar `outline: none` solo donde hay `:focus-visible` propio. |
| A3 | 112 textos en `text-slate-400`. En el modo claro, gris 400 sobre blanco da cerca de 2,6:1. | 1.4.3 (AA) | `src/components/**` (p. ej. el vacío del perfil en la ficha) | Texto difícil de leer. | Subir a slate-600 en claro, o medir con axe en los dos modos. |
| A4 | Ctrl+K: en Chrome y Firefox ese atajo ya es del navegador. | 2.1.4 (A) | `src/components/ayuda/paleta-busqueda.tsx` | Puede pisarse con el navegador o el lector de pantalla. | Mantenerlo, pero que la paleta también abra con `/` y que el botón visible siga siendo la vía principal. |

### Lo que está bien

- `lang="es"`, enlace «Saltar al contenido» (`src/components/perfiles/marco-perfil.tsx:43`) y `<main id="contenido">`.
- Paleta como `combobox` + `listbox` con `aria-activedescendant`; Escape cierra.
- «Más» y el diálogo de confirmación son diálogos modales con foco adentro (`aria-modal="true"`, `src/components/ui/use-dialogo.ts`).
- El tutorial no es modal, avisa «Escape cierra. F6 vuelve a esta tarjeta.» y respeta «reducir movimiento».
- 64 regiones `aria-live` y 93 `role="alert"` para errores.

### Recorrido con teclado

| Paso | Acción | Foco esperado | Anuncio | ¿Lo hace? |
|---|---|---|---|---|
| 1 | Tab al entrar | «Saltar al contenido» | enlace | sí |
| 2 | Ctrl+K | campo de la paleta | «Buscar, combobox» | sí |
| 3 | Flechas | opción activa | nombre de la opción | sí |
| 4 | Escape | vuelve al disparador | — | sí (diálogo común) |
| 5 | Abrir «Más» en el celular | dentro de la hoja | «Más secciones, diálogo» | sí |
| 6 | Tutorial: F6 | la tarjeta | texto del paso | sí |
| 7 | Volver a la cola | botón → confirmación en línea | «¿Seguro?…» | a confirmar en pantalla |
| 8 | Oficina: elegir un puesto | el puesto | — | **no** |
| 9 | Error de búsqueda | queda en el campo | aviso | sí, sin «Reintentar» |

### Lista de ARIA

| Elemento | Rol | Etiqueta | Estados | Teclado | Nota |
|---|---|---|---|---|---|
| Paleta | dialog + combobox/listbox | «Buscar» | expanded, activedescendant | sí | bien |
| Hoja «Más» | dialog modal | «Más secciones» | — | Escape | bien |
| Confirmación | dialog modal | título | — | sí | bien |
| Tarjeta del tutorial | dialog no modal | título del paso | — | Escape, F6 | bien |
| Velos de fondo | `aria-hidden` + clic | — | — | no hace falta | bien |
| Puesto de la Oficina | ninguno | ninguna | — | no | **A1** |
| Filtros de Chats | select con `aria-label` | sí | — | sí | bien |

Detalle: lector de pantalla **PASA** · teclado **DUDAS** (Oficina) · foco **PASA** · contraste **DUDAS** · movimiento **PASA**.

---

## Coherencia con el resto del panel

- La barra y «Más» son iguales en las cuatro marcas; los rubros quedan separados en la búsqueda (`/api/buscar` filtra por rubro).
- Lo que rompe la coherencia: tres formas de confirmar, tres textos para Gemini sin crédito, dos explicaciones del 131049, «PIN» y «código», «archivado» y «sin uso en Meta».
- Las pantallas de Celular siguen en el código pero no se llega a ellas.

## Qué no se probó

Nada de esto se vio en un navegador real, ni a 390 y 1440 px, ni con lector de pantalla, ni con axe, ni en la Preview, ni contra la base. Las cifras de contraste son estimadas. Los conteos (`any`, hex, `!important`) salen de búsquedas en el código y pueden tener algún falso positivo.

---

# Auditoría completa del panel · B: servidor

**Fecha:** 11/12/2026 · **Rama:** `claude/adoring-pascal-y12qrm` · **Alcance:** todo el lado del servidor del panel (171 rutas de `src/app/api`, 405 módulos de `src/lib`, 108 migraciones), no solo los cambios.
**Modo:** salud general del repo (`/audit-suite:full-audit`), con 5 miradas: backend, estructura, mantenimiento, producción y experiencia del desarrollador.
**Cómo se hizo:** se leyó el código y se buscó con `grep` en todo el repo. Cada hallazgo tiene archivo y línea comprobados. **No se tocó código, no se corrió nada contra la base ni contra Vercel y no se probó en la Preview**: lo de abajo es lectura estática.

> Las skills de audit-suite están pensadas para Tauri y Rust. Se aplicaron a Next.js + Supabase, como manda el proyecto (`CLAUDE.md` y `ORDENES.md` prevalecen sobre las skills de terceros).

## Resumen de veredictos

| Mirada | Veredicto | Críticos | Recomendaciones |
|---|---|---|---|
| 1. Ingeniero de backend | **APROBADO CON CAMBIOS** | 3 | 7 |
| 2. Ingeniero estructural | **APROBADO CON CAMBIOS** | 1 | 5 |
| 3. Mantenedor del repo | **APROBADO CON CAMBIOS** | 1 | 6 |
| 4. Preparado para producción | **APROBADO CON CAMBIOS** | 3 | 6 |
| 5. Experiencia del desarrollador | **APROBADO CON CAMBIOS** | 0 | 6 |

**Veredicto general: pedir cambios.** El núcleo de envíos está muy bien hecho: bloqueo por campaña, reserva atómica por destinatario y caso incierto que va a revisión y nunca se reenvía solo. Los problemas están en los bordes:
- el formulario público de las landings;
- llamadas a Gemini que se escapan del tope de USD 30;
- eventos de webhooks sin firma que se guardan sin límite;
- tipos de la base que quedaron congelados en la migración 0001.

### Críticos de todo el informe (8)

| # | Mirada | Archivo:línea | Problema | Gravedad |
|---|---|---|---|---|
| C1 | Backend | `src/lib/seguimiento/criterio-servidor.ts:92` | El seguimiento automático llama a Gemini por cada contacto desde el latido **sin pasar por el tope**, sin anotar el gasto en `agent_turn_logs` y sin tiempo máximo. | Crítico |
| C2 | Backend | `src/lib/marketing/analysis.ts:409` y `:489` | El análisis de negocios de Marketing (2 por latido, más la búsqueda en Google) llama a Gemini **sin tope y sin anotar el gasto**. | Alta |
| C3 | Backend / Prod. | `src/app/api/landing/route.ts:80` y `:93` | El formulario público se pega a un contacto **existente** por teléfono: agrega texto a sus notas y mete un mensaje «del prospecto» en su ficha. Cualquiera que sepa un número puede escribir en la ficha de otro. | Alta |
| C4 | Prod. | `src/lib/landing-seguimiento.ts:50-120` | El primer mensaje a un formulario **no respeta la franja horaria** ni el tope por persona. Sumado a C3, cualquiera hace salir plantillas pagas a cualquier número, a cualquier hora, con 5 por hora por IP. | Alta |
| C5 | Backend / Prod. | `src/lib/wasender/entrada.ts:398-411` | Un POST anónimo a `/api/webhooks/wasender` (línea inexistente o firma mala) guarda **el cuerpo entero** en `wasender_eventos`, sin límite de tamaño ni de cantidad. Se puede llenar la base desde afuera. | Alta |
| C6 | Prod. | `src/app/api/webhooks/whatsapp/route.ts:37-46`, `meta/route.ts:35-44` + `src/app/api/revision/retenidos/[id]/route.ts:33-40` | Los retenidos con firma mala o ausente guardan el JSON completo sin tope, y «Reprocesar» los procesa igual que uno legítimo: un mensaje falsificado entra al circuito del bot sin ninguna advertencia. | Alta |
| C7 | Estructura | `src/lib/supabase/database.types.ts:1` | Los tipos de la base son manuales y reflejan solo `0001_init.sql`. Quedaron 1.417 `as any` y 292 `from("tabla" as any)` sobre 41 tablas: TypeScript no ve los errores de columna. | Alta |
| C8 | Mantenimiento / Prod. | `.github/workflows/aplicar.yml` | El único flujo de CI no corre ni tipos ni pruebas. Además descomprime un zip subido al repo, borra archivos por nombre y hace `git push` con permiso de escritura. | Alta |

---

## 1. Ingeniero de backend: caminos de error y ciclo de vida de los recursos

**Veredicto: APROBADO CON CAMBIOS**

### Críticos

| # | Archivo:línea | Qué falla | Arreglo |
|---|---|---|---|
| B1 (=C1) | `src/lib/seguimiento/criterio-servidor.ts:49-96`, llamada en `src/lib/seguimiento/motor.ts:620` y `:838` | `consultarCriterio` arma el prompt y llama a `generateContent` sin `chequearTopeGemini`, sin escribir `agent_turn_logs` (de ahí sale el gasto del tope, migración `0638`) y sin `AbortSignal`. Corre desde el latido por cada seguimiento. Con el tope del mes agotado, el seguimiento sigue gastando, y el gasto no se ve en Salud. | Antes de llamar: `chequearTopeGemini({ area })`; si bloquea, que salga la plantilla de respaldo, que ya existe (motor.ts:619). Después: anotar el uso en `agent_turn_logs` con su `uso`. Poner tiempo máximo (`httpOptions.timeout` o `Promise.race`). |
| B2 (=C2) | `src/lib/marketing/analysis.ts:409` (`investigarNegocio`, con `googleSearch`) y `:489` (`synthesizeWithAi`) | Lo dispara `runMarketingTick`, que analiza 2 negocios por latido (`src/lib/marketing/followups.ts:42`). No consulta el tope, no anota el gasto ni tiene tiempo máximo. La búsqueda con Google se cobra aparte. | Lo mismo que B1. Lo mejor es un único `llamarGemini({ uso, rubro, timeoutMs })` que todos usen (ver E1). |
| B3 (=C5) | `src/lib/wasender/entrada.ts:398-400` (línea desconocida) y `:404-411` (firma inválida); `registrarEvento` en `:41-56` | El evento sin autenticar se guarda con `payload: entrada.payload` completo. Del cuerpo se recorta `detalle` (1.000 caracteres), pero no el `payload`. El cuerpo crudo se lee entero en `src/app/api/webhooks/wasender/route.ts:17`. | Si la línea no existe o la firma no coincide, guardar solo el evento, el tamaño y un extracto de 2 KB, o un contador por hora. Que nunca se guarde el cuerpo completo de alguien que no se identificó. |

### Recomendaciones

| # | Archivo:línea | Por qué | Arreglo |
|---|---|---|---|
| B4 | `src/lib/presupuesto/servidor.ts:77-80` | Si no se puede leer el gasto, el tope queda **libre** («el bot sigue sin tope»). Es una decisión que está documentada, pero con la base caída varios minutos el gasto no tiene freno. | **Discutir con el dueño:** libre con un máximo de N turnos por minuto mientras no haya lectura, o usar el último valor en memoria aunque haya vencido. |
| B5 | `src/lib/meta/client.ts:26` | Instagram y Messenger: el token de la página va **en la URL** (`?access_token=`), la llamada no tiene tiempo máximo y el texto crudo del error de Meta sube en el `Error` (`:36`), que `mensajeVisible` muestra en el panel. | Token en el encabezado `Authorization: Bearer`, `signal: AbortSignal.timeout(...)` como en `src/lib/whatsapp/client.ts:77`, y error resumido. |
| B6 | `src/lib/seo/auditoria.ts:34` y `:47`; ruta `src/app/api/contenido/auditoria/route.ts:33-37` | La protección contra pedidos a direcciones internas (SSRF) mira solo el texto del host: un dominio que apunta a `127.0.0.1` o `169.254.169.254` pasa. Sin `LANDING_HOSTS` acepta cualquier dominio. Además `res.text()` (`:111`) baja todo el cuerpo antes de recortarlo. | Reusar `assertPublicHost` de `src/lib/marketing/web-analysis.ts:129-144`, que resuelve el DNS, y `readLimited` de `:146`. |
| B7 | `src/lib/marketing/web-analysis.ts:117-127` | La lista de IPv6 privadas no cubre `::ffff:7f00:1` (forma hexadecimal) ni `64:ff9b::/96`. Entre el `lookup` y el `fetch` hay una carrera de DNS (rebinding). | Normalizar con `net.BlockList` y fijar la IP resuelta en el pedido. |
| B8 | `src/app/api/revision/retenidos/[id]/route.ts:39`, `contenido/auditoria/route.ts:41`, `campaigns/[id]/route.ts:23`, `campaigns/[id]/archivo/route.ts:20` | Devuelven `err.message` crudo al panel, sin pasar por `mensajeVisible`, que filtra errores de la base (`src/lib/error-publico.ts:20`). | Usar `mensajeVisible(err, contexto)`. |
| B9 | 7 rutas: `notification-phones/route.ts:29`, `agents/[area]/route.ts:15`, `agent/process/route.ts:15`, `contacts/[id]/route.ts:30`, `contacts/[id]/appointments/route.ts:19`, `studios/route.ts:9`, `campaigns/route.ts:19` | `await request.json()` sin `.catch`: un cuerpo mal formado termina en 500 sin mensaje, en vez de 400. | `.catch(() => null)` y responder 400, como el resto de las rutas. |
| B10 | `src/app/api/conversations/[id]/messages/route.ts:100` | `bloqueoTextoLibre(...).catch(() => null)`: si falla la comprobación de la línea archivada, el texto libre sale igual (el control falla abierto). | Si la comprobación falla, devolver 503 y no enviar. |

### Análisis de los caminos de error

- **Rutas privadas:** las 171 llaman a `requireSession` (`src/lib/acceso/autorizacion.ts:54`), salvo `acceso/salir` (cierra la sesión, está bien así) y `landing` (pública a propósito). Las tareas programadas (`campaigns/tick:46`, `oficina/gemini-tanda:20`, `cerebro/informe-semanal:17`, `agentes/entrenamiento/latido` → `src/lib/agentes/entrenamiento-latido.ts:10`) comparan `CRON_SECRET` en tiempo constante y **solo por encabezado**. Bien.
- **Errores de la base:** 52 rutas usan `respuestaErrorInterno`, que anota el detalle en el servidor y muestra un texto genérico. Los errores propios del negocio (`AssignmentError`, `CanalSinEnvioError`, `ReaperturaError`…) se muestran con su texto y su código HTTP. Es un patrón correcto.
- **Dónde se pierde el error:**
  - 63 lecturas `const { data } = await …` en rutas ignoran el `error` de Supabase: una falla se ve como «vacío»;
  - 86 `.catch(() => null/false/[])` en `src/lib` y `src/app/api`. Muchos son a propósito (no romper al bot), pero ninguno deja rastro.
  - Solo hay un `catch {}` vacío (`src/lib/seo/auditoria.ts:106`).
- **Envíos de campaña** (`src/lib/campaigns.ts:600-636`): cada falla se clasifica en plantilla, cuenta, transitoria, contacto o incierta. Lo transitorio tiene tope `MAX_TRANSIENT_ATTEMPTS` (`:619`) y lo incierto va a revisión sin reenvío. **No hay reintentos infinitos.**

### Ciclo de vida de los recursos

| Recurso | Se toma en | Se libera en | Si hay error | Riesgo |
|---|---|---|---|---|
| Bloqueo por campaña | `campaigns.ts:163` `campaign_tick_lock` | `:180` en `finally` | Vence solo (`TICK_LOCK_SECONDS`) | Bajo |
| Reserva por destinatario | `campaign_claim_next` `:421` | `finishClaim` `:132` | `campaign_recover_stale` `:177`: sin marca vuelve a la cola, con marca va a revisión | Bajo |
| Reserva del primer mensaje del formulario | `landing-seguimiento.ts:104` (fila antes de llamar a Meta) | `:124` | Queda «fallido» y no se reintenta (`:131`) | Bajo |
| Temporizadores de `fetch` | `web-analysis.ts:181`, `seo/auditoria.ts:98` | `clearTimeout` en `finally` | Sí | Bajo |
| Llamadas a Gemini sin tiempo máximo | `criterio-servidor.ts:92`, `analysis.ts:409/489`, `limpieza/servidor.ts:209`, `agentes/servicio.ts:194` | Nunca: dependen del corte de 60 s de Vercel | Se corta el latido entero (ver P2) | **Alto** |
| Trabajo en segundo plano | `after()` en `agentes/entrenamiento/latido/route.ts:15` | Lo maneja Next | Se anota con `console.error` | Bajo |

### Lo bueno
- Envíos sin duplicados por diseño: bloqueo con token, reserva atómica, marca «enviando» antes de llamar al proveedor y recuperación que manda lo dudoso a revisión (`campaigns.ts:146-180`, `:549`).
- Mensajes entrantes sin duplicados con índice único (`0101_etapa1_acceso_y_seguridad.sql:137`) y captura del `23505` (`src/lib/inbound.ts:147`).
- Firma de Meta con HMAC en tiempo constante sobre el cuerpo crudo y varios secretos (`src/lib/webhooks/security.ts:20-32`). Wasender: un secreto por línea, guardado cifrado con AES-GCM (`src/lib/wasender/cifrado.ts`).
- PIN con `scrypt`, comparación en tiempo constante y bloqueo por origen tras 5 intentos (`src/lib/acceso/pin.ts:58-78`, `api/acceso/ingresar`).
- Campañas: la línea elegida se valida contra el rubro (`api/campaigns/route.ts:82-83`, `campaigns/[id]/route.ts:80`, `validarEleccionWasender`). No se mezclan líneas entre rubros.

---

## 2. Ingeniero estructural: dependencias y cruces de límites

**Veredicto: APROBADO CON CAMBIOS**

### Mapa de dependencias (lo esencial)

```
Webhooks (meta, whatsapp, wasender) ──► lib/webhooks/process ──► lib/inbound ──► lib/ai-agent/agent (1.400 líneas)
                                                                                      │
          ┌───────────────────────────────────────────────────────────────────────────┤
          ▼                    ▼                     ▼                   ▼              ▼
   lib/marketing/*     lib/agentes/* (11)    lib/presupuesto     lib/citas      lib/juridico/rama-penal
          ▲
Latido (api/campaigns/tick, 20 etapas) ──► lib/campaigns (1.219) ──► lib/wasender/* · lib/whatsapp/client
          │                                     └──► lib/marketing/{outreach,leads,propuesta}   ◄── el motor general depende de un rubro
          ├──► lib/seguimiento/motor (987) ──► criterio-servidor ──► Gemini (sin tope)
          └──► lib/marketing/followups ──► analysis ──► Gemini (sin tope)
```

- No hay imports de `src/lib` hacia `src/app` ni hacia `src/components`: la dirección es correcta.
- No se encontró ningún ciclo entre `inbound`, `ai-agent/agent`, `messaging` y `campaigns`.

### Críticos

| # | Archivos | Impacto | Arreglo |
|---|---|---|---|
| E0 (=C7) | `src/lib/supabase/database.types.ts:1-3` («Tipos manuales que reflejan … 0001_init.sql») | El contrato entre el código y la base no existe para las ~100 migraciones posteriores. 1.417 `as any` en `src`, 292 `from("…" as any)` sobre 41 tablas. Un renombre de columna no lo detecta `tsc`: aparece en producción. | `npx supabase gen types typescript` (gratis) y pasar a tipos generados, módulo por módulo, empezando por `campaigns`, `inbound` y `wasender`. |

### Recomendaciones

| # | Qué | Por qué | Arreglo |
|---|---|---|---|
| E1 | 16 `new GoogleGenAI(...)` repartidos (`ai-agent/agent.ts:80`, `jarvis/servidor.ts:193`, `marketing/analysis.ts:385`, `seguimiento/criterio-servidor.ts:28`, `limpieza/servidor.ts:199`, `agentes/servicio.ts:192`…) | El tope, el registro del gasto y el tiempo máximo dependen de que cada autor se acuerde. B1 y B2 son justo los que se olvidaron. | Un solo punto de salida, `lib/ia/gemini.ts`, con `llamar({ uso, rubro, timeoutMs })` que chequee el tope, mida y anote. Prohibir `new GoogleGenAI` fuera de ahí (regla de lint). |
| E2 | `src/lib/campaigns.ts` importa `marketing/outreach`, `marketing/propuesta/servicio` y `marketing/leads`; hay 14 `area === "marketing"` en `src/lib` (`ai-agent/agent.ts`, `tools.ts`, `rescate.ts`, `inbound.ts`, `campaigns.ts`, `chat/reapertura.ts`, `citas/llamada.ts`, `navegacion.ts`) | El motor general conoce los detalles de un rubro. Cada rubro nuevo agrega otro `if`. | Ganchos por rubro: `ganchosDeRubro[area].alEnviar(...)`, `.alResponder(...)`. |
| E3 | `src/lib/ai-agent/agent.ts` (1.400 líneas, ~45 imports), `asistente/catalogo.ts` (1.337), `campaigns.ts` (1.219), `seguimiento/motor.ts` (987) | Son módulos que acumulan de todo: cualquier cambio toca un archivo enorme y aumenta el riesgo de choque entre agentes que trabajan en paralelo. | Separar: armado del prompt, bucle de herramientas, entrega del mensaje y efectos de cada rubro. |
| E4 | `src/app/api/campaigns/tick/route.ts:55-336` | Un solo archivo orquesta 20 etapas sin relación entre sí (campañas, plantillas, SEO, extracción, avisos, presupuesto). Las condiciones de tiempo (`Date.now() - inicio < 25_000`, `% 10 === 2`) están repetidas a mano. | Una tabla de etapas `{ nombre, cadaMin, presupuestoMs, correr }` y un bucle común. |
| E5 | 69 archivos sueltos en la raíz de `src/lib` (`acento.ts`, `ficha.ts`, `menu.ts`, `campaigns.ts` junto a `campanas/`…) | `campaigns.ts` y `campanas/` conviven; lo mismo pasa con `contacts.ts`, `contactos/` y `contacto/`. Cuesta encontrar dónde vive cada cosa. | Mover cada archivo a su carpeta de dominio cuando se lo toque. Sin migración masiva. |

### Cruces de límites

| Cruce | De → a | ¿Limpio? | Nota |
|---|---|---|---|
| Rubro → rubro (datos) | Jarvis «Este perfil» / «Los cuatro» | Sí | `src/lib/jarvis/alcance.ts:7-14`: cada herramienta dice su perfil. |
| Rubro → rubro (líneas) | Campaña → línea | Sí | Se valida `rubro_id` de la línea contra el área. |
| Autorización por rubro | Rutas con `[id]` | **No existe** | La sesión es un PIN compartido sin perfil (`src/lib/acceso/session.ts:28-38`). La separación de rubros es de interfaz (middleware `src/middleware.ts`), no de permisos. Es aceptable mientras haya un solo equipo con un solo PIN; si algún día hay usuarios por rubro, hace falta guardar el perfil en la sesión. |
| Panel (navegador) → Storage | `createClient()` en el navegador | Sí | Solo `uploadToSignedUrl` con enlaces firmados del servidor (`conversation-thread.tsx:184`, `import-flow.tsx:122`). |

### Lo bueno
- La regla «funciones puras en `src/lib` + pruebas» se cumple en los dominios nuevos: `*/reglas.ts` sin red ni reloj, con su contraparte `*-servidor.ts`.
- La separación por rubro en Jarvis está bien pensada y documentada.

---

## 3. Mantenedor del repo: convenciones y reutilización

**Veredicto: APROBADO CON CAMBIOS**

### Críticos

| # | Archivo | Convención que rompe | Arreglo |
|---|---|---|---|
| M1 (=C8) | `.github/workflows/aplicar.yml` | «Verificar de verdad: typecheck, pruebas y build» (`cerebro/00-arranque-para-agentes.md` §3). No hay ningún flujo que lo haga. El que existe hace `unzip -o` de un zip a la raíz, `rm -f` de nombres sueltos, `git add -A` y `git push` con `contents: write`: un zip con rutas `../` o archivos de más termina en la rama sin revisión. | Archivar ese flujo (moverlo a `docs/` con su motivo; no borrarlo) y crear `verificar.yml`, que es gratis en GitHub Actions: `npm ci`, `typecheck`, `tsc -p tests`, `lint`, pruebas unitarias. |

### Recomendaciones

| # | Qué | Por qué | Arreglo |
|---|---|---|---|
| M2 | La verificación de `CRON_SECRET` está copiada 4 veces: `campaigns/tick/route.ts:46`, `oficina/gemini-tanda/route.ts:20`, `cerebro/informe-semanal/route.ts:17`, `src/lib/agentes/entrenamiento-latido.ts:10` | Un arreglo en una copia no llega a las otras. | `src/lib/acceso/cron.ts` con `autorizadoPorCron(request)`. |
| M3 | La hora argentina se calcula a mano en 24 lugares: `3 * 3_600_000` y `3 * 60 * 60 * 1000` en `agenda.ts:50`, `contacto/reglas.ts:25`, `horario.ts:14`, `recordatorios/reglas.ts:7`, `hora-ar.ts:7`, `hoy/periodos.ts:24`, `wasender/ritmo-humano.ts:99,104`, `campaigns.ts:215`… | Tres módulos de hora (`hora-ar.ts`, `horario.ts`, `horario-atencion.ts`) y además copias sueltas. | Una sola constante y las funciones de `hora-ar.ts`. |
| M4 | Dos ejemplos de variables: `env.example` y `.env.example` (este último no trae `CRON_SECRET`) | Hay dos fuentes y no coinciden. | Dejar uno solo y archivar el otro. |
| M5 | 27 `eslint-disable`, `@ts-ignore` o `@ts-expect-error` en `src` | La mayoría se van a poder sacar con los tipos generados (E0). | Revisarlos después de E0. |
| M6 | Solo 3 `console.log`/`console.info` (bien), pero no hay registro estructurado: todo es `console.error("[x] …", err)` | Cuesta filtrar en los registros de Vercel por rubro o por etapa. | Un `registrar(nivel, area, evento, datos)` mínimo, sin datos personales (ver P5). |
| M7 | Hay variables documentadas que el código no usa: `FACEBOOK_CIVIL_PAGE_ID`, `INSTAGRAM_*_BUSINESS_ID`, `WHATSAPP_*_WABA_ID`, `WHATSAPP_PENAL_ACCESS_TOKEN`, `LANDING_WHATSAPP_TEMPLATE`, `NEXT_PUBLIC_APP_URL` | Confunden al configurar Vercel. | Marcarlas como «sin uso desde…» en el ejemplo. |

### Lista de convenciones

| Convención (del proyecto) | Estado | Nota |
|---|---|---|
| Rutas privadas con `requireSession` | ✅ | 169 de 171; las 2 restantes son públicas a propósito. |
| Reglas de negocio puras con pruebas | ✅ | 186 archivos en `tests/unitarias`. |
| Español rioplatense en textos y comentarios | ✅ | Salvo «Body inválido» (ver X2). |
| Migraciones repetibles, con RLS, sin borrados | ✅ | RLS activa en todas las tablas, incluidas las de bucles dinámicos (`0300:334`, `0310:185`, `0311:112`). Sin `delete`, `truncate` ni `drop table`. La única mención a `grant … to anon` es un comentario (`0202:23`). La 0666 está separada en `no-aplicar/`, como pide la orden 18. |
| Claves fuera del repo | ✅ | No se encontraron claves escritas en `src`. |
| Datos personales fuera de los registros | ⚠️ | Ver P5. |
| Tipos de la base al día | ❌ | Ver E0. |
| CI que verifique | ❌ | Ver M1. |

### Oportunidades de reutilizar código
- `assertPublicHost` y `readLimited` (`marketing/web-analysis.ts:129-165`) → auditoría SEO (B6).
- `mensajeVisible` (`error-publico.ts:20`) → las 4 rutas de B8.
- `frenaPorTope` (`contacto/tope.ts`) y el control de franja que ya usan campañas y seguimiento → primer mensaje del formulario (C4).

### Lo bueno
- Cada etapa queda documentada en `docs/etapaN/` y cada archivo explica en su encabezado qué hace, desde cuándo y por qué.
- Los mensajes y comentarios tienen fecha y motivo: se entiende la historia sin abrir git.

---

## 4. Preparado para producción: modos de falla y variables de entorno

**Veredicto: APROBADO CON CAMBIOS**

### Críticos

| # | Archivo:línea | Falla en producción | Arreglo |
|---|---|---|---|
| P1 (=C3+C4) | `src/app/api/landing/route.ts:30` (5 por hora por IP), `:66-82` (se pega al contacto existente y agrega notas), `:88-96` (mensaje «prospecto»); `src/lib/landing-seguimiento.ts:50-120` | El formulario es público, CORS no frena a `curl` y no hay captcha. Con IPs rotativas se puede: (a) escribir texto en la ficha de un cliente real sabiendo su teléfono; (b) hacer salir la plantilla `form_recibido_*` a cualquier número, a cualquier hora (no se mira la franja) y sin el tope por persona. Eso gasta plata y baja la calidad de la línea en Meta. | (1) No pegar a un contacto que ya existe: crear una consulta aparte y avisar. (2) Franja horaria y `frenaPorTope` antes de `sendWhatsAppTemplate`. (3) Un desafío gratis (Cloudflare Turnstile tiene plan gratis; **consultar antes**) o campo trampa + tope por teléfono por día. |
| P2 | `src/app/api/campaigns/tick/route.ts:32` (`maxDuration = 60`) con etapas sin control de tiempo: `plantillas` (:80), `seguimiento` (:91), `calidad` (:177), `marketing` (:189), `tareas_servidor` (:200-214) | Las etapas de seguimiento y marketing llaman a Gemini sin tiempo máximo (B1, B2). Si Gemini tarda, Vercel corta la función a los 60 s: `registrarLatido` (:330) no corre, Salud ve un hueco sin causa y las etapas de después (formularios, presupuestos, avisos) se saltean hasta que no haya demoras. | Tiempo máximo por etapa y por llamada; que las etapas con IA tengan su `presupuestoMs`, como ya tiene `recontacto` (:103). |
| P3 (=C6) | `src/lib/webhooks/security.ts:53-62`; `api/revision/retenidos/[id]/route.ts:33-40` | Cualquiera puede llenar `webhook_quarantine` (JSON completo, sin tope). Quien revisa ve el retenido y, si toca «Reprocesar», un mensaje falsificado entra como real: crea el contacto, despierta al bot y puede gastar Gemini y enviar. | Guardar los de `firma_invalida`/`firma_ausente` recortados (≤100 KB del total) y con un límite por hora. En la pantalla, si el motivo es la firma, mostrar «No vino de Meta: no se recomienda reprocesar» y pedir una confirmación aparte. |

### Recomendaciones

| # | Qué | Arreglo |
|---|---|---|
| P4 | No hay chequeo de variables al arrancar: si falta `CRON_SECRET`, el latido responde 401 en silencio; si falta `SESSION_SECRET`, se firma con la clave de servicio (`src/lib/acceso/session.ts:67-70`). | Una pantalla o etapa de Salud «Configuración» que liste las variables obligatorias que faltan, sin mostrar valores. |
| P5 | Datos personales en registros: el teléfono de cada envío de campaña (`src/lib/campaigns.ts:643-646`, junto con la respuesta de Meta, que trae `wa_id`), y el retenido completo con cuerpos y teléfonos cuando falla el guardado (`src/lib/webhooks/security.ts:67`, hasta 20.000 caracteres). | Registrar solo el `id` del destinatario y del mensaje; en el retenido, solo el motivo y el tamaño. |
| P6 | `src/lib/meta/client.ts:26`: Instagram y Messenger sin tiempo máximo y con el token en la URL (ver B5). | Igual que B5. |
| P7 | `META_VERIFY_TOKEN` y `WHATSAPP_VERIFY_TOKEN` se comparan con `===` (`webhooks/meta/route.ts:19`, `webhooks/whatsapp/route.ts:19`). Es de bajo riesgo: solo habilita la suscripción. | `timingSafeEqual`, por coherencia. |
| P8 | `src/app/api/campaigns/tick/route.ts:341`: GET también corre el latido entero (para cron gratis). | Ok con secreto por encabezado; dejar anotado que GET tiene efectos. |
| P9 | Tope de Gemini que falla abierto (B4). | Decisión del dueño. |

### Modos de falla

| Escenario | Qué falla | Impacto | Recuperación | ¿Cubierto? |
|---|---|---|---|---|
| Se corta la función a mitad de un envío | Reserva marcada «enviando» | Ninguno (no se repite) | `campaign_recover_stale` → revisión | ✅ |
| Meta devuelve error temporal | Envío | Demora | Vuelve a la cola, máx. `MAX_TRANSIENT_ATTEMPTS` | ✅ |
| Meta acepta pero no se guarda el resultado | Fila | Ninguno | Queda reservada → revisión (`campaigns.ts:650-655`) | ✅ |
| Se cae una línea de Wasender | Campañas de la línea | Se pausan y avisan | Volver a vincular la línea a mano | ✅ (`wasender/entrada.ts:427-446`) |
| Calidad baja en Meta / error 131049 | Campañas | Se pausan solas | Reanudar a mano | ✅ |
| Base caída al validar la sesión | Panel | 503 con reintento, sin perder la sesión | Automática | ✅ |
| Base caída al leer el gasto de IA | Tope | **Sin freno de gasto** | — | ⚠️ B4 |
| Gemini lento en el seguimiento o en marketing | Latido entero | Etapas salteadas, hueco en Salud | Próximo latido | ❌ P2 |
| POST masivo anónimo a los webhooks | Base | Crecen `wasender_eventos` y `webhook_quarantine` | Limpieza manual | ❌ C5/C6 |
| Formulario de landing abusado | Plantillas pagas, calidad de la línea | Gasto y riesgo de bloqueo | — | ❌ P1 |

### Variables de entorno

| Tema | Estado |
|---|---|
| Usadas y **no** documentadas en `env.example` (41) | `ACCESS_PIN`, `ACCESS_PIN_RESET`, `SESSION_SECRET`, `WASENDER_CLAVE_CIFRADO`, `WASENDER_PAT`, `WASENDER_HABILITADO`, `VAPID_*`, `OUTSCRAPER_API_KEY`, `GSC_*`, `GCP_*`, `METRICOOL_*`, `LANDING_HOSTS`, `LANDING_ORIGINS`, `META_APP_SECRETS`, `ADMIN_WHATSAPP_PHONES`, `OFICINA_DISPARO_*`, `LABORATORIO_*`, `PANEL_PUBLIC_URL`, `SEARCH_CONSOLE_ENABLED`, `ENTRENAMIENTO_SEMANAL`, `VERCEL_AUTOMATION_BYPASS_SECRET`… Varias aparecen en `docs/` y `cerebro/`, pero no en el ejemplo. |
| Variables con nombre armado en tiempo de ejecución | `process.env[\`${clave}_PHONE_NUMBER_ID\`]` (`lineas/numero/route.ts:26`, `redes/whatsapp-perfil.ts:58`), `FACEBOOK_${AREA}_PAGE_ACCESS_TOKEN` (`meta/client.ts:7`): no se pueden listar con una búsqueda; hace falta una tabla en la documentación. |
| Dev y producción | Cookies `secure` solo en producción (`session.ts:225`); la Preview recibe mensajes solo si `entornoPuedeRecibirMensajes` (`rutas/comprobar.ts:63`). Ojo: la Preview comparte la base. |

### Lo bueno
- Pausa general en todas las etapas que envían, detenciones y tope de 3 mensajes automáticos por persona en seguimiento (`seguimiento/motor.ts:653`, `:844`).
- Latido con registro por etapa, hueco y aviso al volver (`tick/route.ts:61-64`, `:325-332`).
- Reserva antes de llamar a Meta en el primer mensaje del formulario (`landing-seguimiento.ts:100-115`), que evita la repetición cada minuto.

---

## 5. Experiencia del desarrollador: mensajes de error y recorrido

**Veredicto: APROBADO CON CAMBIOS**

### Recomendaciones

| # | Qué | Por qué | Arreglo |
|---|---|---|---|
| X1 | No hay `npm test` (`package.json:5-12`): las pruebas se corren con `npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json --test tests/unitarias/*.test.ts` | Lo primero que prueba un desarrollador o un agente es `npm test`. | Agregar `"test"`, `"test:tipos"` y `"verificar"` (tipos + lint + pruebas). |
| X2 | El mismo error escrito de varias formas: «Perfil no válido.» (38), «Perfil no válido» (19), «Perfil inválido.» (16); «Acción inválida» / «Acción no válida.» / «Acción desconocida.»; «Body inválido» en `bases/route.ts:44`, `marketing/scraping/route.ts:23`, `marketing/scraping/queue/route.ts:19` (jerga en inglés) | Es inconsistente y cuesta buscarlo. | Constantes en `error-publico.ts` (`ERR_PERFIL`, `ERR_ACCION`, `ERR_PEDIDO`) con texto que diga qué hacer: «Elegí un perfil del menú de arriba». |
| X3 | Errores sin código estable: la mayoría devuelve solo `{ error: texto }` | La interfaz y las pruebas dependen del texto. | Sumar `code` (ya lo hacen `canal_sin_envio`, `sesion_*` y `linea_archivada`). |
| X4 | Variables: el ejemplo no alcanza para levantar el panel (ver P4) | El primer arranque falla en lugares lejanos («Falta la clave de cifrado de Wasender…» recién al usar una línea). | Completar `env.example` con una línea de comentario por variable (obligatoria/opcional, para qué). |
| X5 | Tipos manuales (E0): el autocompletado no conoce las columnas nuevas | Hay que leer la migración para saber qué campos tiene una tabla. | Tipos generados. |
| X6 | Documentación repartida: `README.md` (55 líneas), `docs/` (44 entradas), `cerebro/` (56), `CONTEXTO_ACTUAL_CRM.md` | Cuesta saber por dónde empezar. Lo mitiga `CLAUDE.md` con «Leer primero». | Que `README.md` tenga 10 líneas de «levantar en local» con los comandos de `tests/README.md`. |

### Mensajes de error

| Caso | Mensaje actual | Lo que necesita quien lo lee | Sugerido |
|---|---|---|---|
| Sesión vencida | «Sesión requerida. Ingresá con el PIN del panel.» | Ok | — (bien) |
| Base caída al validar la sesión | «No se pudo comprobar la sesión… no hace falta ingresar de nuevo.» | Ok | — (muy bien) |
| Error de la base | «No se pudo completar la operación. Probá de nuevo en un momento.» | Saber que se registró | Sumar un identificador corto para buscarlo en los registros: «(ref. a1b2)». |
| Cuerpo mal formado (B9) | 500 genérico | Que el pedido está mal | «El pedido llegó incompleto o mal armado.» (400) |
| Auditoría SEO falla | «No se pudo auditar: fetch failed» | Qué pasó | «No pudimos abrir la página (no respondió en 10 s o el dominio no existe).» |
| Wasender sin clave | «Falta la clave de cifrado de Wasender (WASENDER_CLAVE_CIFRADO) en la configuración privada del servidor.» | Ok | — (muy bien: dice qué y dónde) |

### Recorrido del desarrollador
- **Primer uso:** `npm ci` y `npm run dev` andan, pero sin la lista completa de variables el panel se rompe por partes. Las pruebas están muy bien explicadas en `tests/README.md`, aunque sin un script de npm.
- **Uso diario:** encabezados con fecha y motivo en cada archivo, funciones puras con pruebas y mensajes en criollo. La fricción viene de los `as any` (no hay autocompletado de la base) y de los archivos de más de 1.000 líneas.
- **Uso avanzado:** el latido, Salud y los registros por etapa permiten diagnosticar sin entrar a Vercel. Falta un registro estructurado (M6).

### Lo bueno
- Los mensajes de sesión, PIN y Wasender son ejemplares: dicen qué pasó, si hay que hacer algo y dónde.
- `respuestaErrorInterno` y `mensajeVisible` separan bien lo que se muestra de lo que se anota.

---

## Orden sugerido de arreglos

1. **C1 + C2 + E1:** todo Gemini pasa por un único punto con tope, registro del gasto y tiempo máximo. Es lo que protege los USD 30.
2. **C3 + C4:** formulario público. No pegarse a contactos existentes; franja horaria y tope antes del primer mensaje.
3. **C5 + C6:** guardar recortado y con límite lo que llega sin firma; advertencia al reprocesar.
4. **C8 + X1:** CI que verifique y `npm test`.
5. **C7:** tipos generados de la base (gradual).

## Qué se especificó, implementó, probó y publicó

| Estado | Detalle |
|---|---|
| Especificado | Auditoría de 5 miradas sobre todo el servidor (pedido del coordinador, a partir de `/audit-suite:full-audit`). |
| Implementado | Solo este informe. **No se cambió código.** |
| Probado | No se corrieron typecheck, pruebas ni build: lectura estática con `grep` y lectura de archivos. |
| Publicado / habilitado | Nada. Commit local de este archivo, sin push. |
| No se pudo ver | Estado real en la base (qué migraciones están aplicadas, tamaño de `wasender_eventos` y `webhook_quarantine`), variables cargadas en Vercel, frecuencia real del latido. |

**Órdenes de `ORDENES.md` cumplidas:**
- 4: lo de criterio lo hizo el modelo de primer nivel.
- 8: los arreglos propuestos son gratis; Turnstile se marca «consultar antes».
- 9: se propone archivar, nunca borrar.
- 12: no hay datos de prospectos en este informe.
- 14: este cuadro.

**Herramientas usadas:**
- skills `audit-suite:audit-as-backend-eng`, `audit-as-structural-eng`, `audit-as-repo-maintainer`, `audit-as-prod-readiness` y `audit-as-dx-eng`, adaptadas de Tauri a Next.js;
- `grep`, `find` y `comm` para medir.

No se usaron conectores (Supabase y Vercel quedaron sin consultar a propósito: la revisión era de solo lectura de código).

---

# C · Auditoría de rendimiento del panel (11/12)

Parte de `/audit-suite:full-audit`. Enfoque `audit-as-perf-eng`, adaptado a un panel que queda abierto todo el día en PC y en celular. Solo lectura: no se tocó código ni base. Sin datos personales.

## Resumen

El panel **no es lento por volumen de datos**: las tablas son chicas (unos 20 mil contactos, 12 mil mensajes). Es lento por **frecuencia**: muchas consultas chicas que se repiten cada pocos segundos o cada minuto, y algunas funciones de la base (`profile_metrics`, `campaign_metrics`) que tardan entre 170 y 280 ms cada vez y se llaman decenas de miles de veces.

El hallazgo más grande es de publicación, no de código: **los arreglos de velocidad de esta semana no estaban en producción**. Producción servía el código del 05/12 (`c964fe3`). Los arreglos (Oficina liviana `b1325b1`, caché de 60 s de `profile_metrics` `55e1528`) están en main, y el despliegue nuevo (`dpl_CYHEJxM8…`, main `48a5931`) estaba **construyéndose** a las 08:20 UTC, todavía no listo. Hasta que quede listo, los dueños siguen viendo el panel viejo.

| Estado de los arreglos de hoy | Especificado | Implementado | Probado | Publicado | Habilitado |
|---|---|---|---|---|---|
| Oficina liviana (sin columnas pesadas) | Sí | Sí, `src/lib/oficina/servidor.ts` | Compila (build local OK) | **En curso** (despliegue en construcción) | No todavía |
| Oficina con consulta cada 20 s / 30 s y pausa con pestaña oculta | Sí | Sí, `oficina.tsx` | Leído en código | **En curso** | No todavía |
| `profile_metrics` con caché de 60 s | Sí | Sí, `src/lib/metrics.ts` | Leído en código | **En curso** | No todavía |
| Índices 0681, 0682, 0695, 0698, 0699 | Sí | Sí | Verificado en `pg_indexes`: los 9 existen y son válidos | Sí (base) | Sí, 0 usos todavía (recién creados) |

## Archivos revisados

- Cliente con consultas automáticas: `src/components/inbox/conversation-thread.tsx`, `conversation-list.tsx`, `src/components/perfiles/perfil-selector.tsx`, `en-vivo-rubros.tsx`, `marco-perfil.tsx`, `src/components/cerebro/oficina.tsx`, `oficina-visual.tsx`, `barra-mando.tsx`, `centro-cerebro.tsx`, `src/components/jarvis/jarvis.tsx`, `src/components/agentes/informe-mejoras.tsx`, `src/components/wasender/lineas-wasender.tsx`, `src/components/campanas/campaign-live-modal.tsx`, `src/components/ui/refresco-automatico.tsx`, `push-controls.tsx`.
- Servidor: `src/app/api/inbox/route.ts`, `src/app/api/conversations/[id]/messages/route.ts`, `src/app/api/oficina/route.ts`, `src/app/api/perfiles/estado/route.ts`, `src/app/api/jarvis/parte`, `src/lib/metrics.ts`, `src/lib/en-vivo.ts`, `src/lib/perfiles-stats.ts`, `src/lib/landing-seguimiento.ts`, `src/lib/oficina/servidor.ts`, `src/lib/jarvis/servidor.ts`, `src/lib/asistente/semana.ts`, `src/lib/cartera-servidor.ts`, `src/lib/campaign-metrics.ts`, middleware y `validateSession`.
- Configuración: `next.config.mjs`, `vercel.json`, `src/app/layout.tsx` y los CSS globales de `src/app`.
- Migraciones 0681, 0682, 0695, 0698 y 0699.
- Producción, solo lectura: `pg_stat_statements` (acumulado desde el 07/09, 4.797 consultas distintas), `pg_stat_user_tables`, `pg_stat_user_indexes`, `pg_indexes`, `cron.job_run_details` de 24 h, advisors de performance de Supabase, logs de Vercel de 24 h y 72 h, lista de despliegues.
- Compilación de producción local (`next build`, salida completa con tamaños por ruta).

## Veredicto

**APROBADO CON CAMBIOS.**

La base del panel está bien armada: las consultas automáticas casi todas se pausan con la pestaña oculta, no hay suscripciones de Realtime colgadas, los oyentes de eventos están pareados (56 altas y 56 bajas), la escena 3D se carga diferida y solo en `/oficina`, y los arreglos de esta semana van en la dirección correcta. Pero hay cinco problemas que, juntos, explican la lentitud y no se resuelven solo con lo que se integró hoy.

## Críticos

| # | Problema | Archivos | Impacto | Arreglo |
|---|---|---|---|---|
| 1 | Los arreglos de velocidad del 06–11/12 **no estaban publicados**: producción servía el commit del 05/12 y el despliegue nuevo seguía construyéndose a las 08:20 UTC. | Despliegues de Vercel (`dpl_2yrtsy…` viejo, `dpl_CYHEJx…` nuevo) | Todo lo que se arregló esta semana no lo ven los dueños. Explica por qué «sigue lento». | Confirmar que el despliegue nuevo quede listo y sea el de producción. Repetir la medición de `pg_stat_statements` una hora después con los dueños usando el panel. Mirar por qué los despliegues de main se trabaron 6 días. |
| 2 | `profile_metrics` es la consulta más cara de toda la base: 45.609 llamadas, **3,5 horas de base acumuladas**, 277 ms de media, picos de 7,9 s y timeouts el 10/12 y el 08/12. Incluso a las 05:20 de Argentina se llamó unas **4–5 veces por minuto**. La caché de 60 s ayuda, pero la función sigue calculando todo desde cero y `leerProfileMetrics` hace después, en serie, otro conteo de «esperan a una persona». | `src/lib/metrics.ts`, función SQL `profile_metrics`, `src/lib/perfiles-stats.ts` | Cada vez que la caché vence, un dueño espera ~0,3 s (o hasta 8 s si la base está ocupada). Con cuatro perfiles y varias pestañas, se multiplica. | Correr el conteo «esperan» en paralelo con la RPC o dentro de ella. Revisar el plan (`EXPLAIN ANALYZE`) de `profile_metrics` con los índices nuevos. Si sigue arriba de 100 ms, pasar a una tabla de totales que se actualice cada minuto desde el latido existente y que el panel solo lea. |
| 3 | El chat abierto consulta **cada 5 s** y cada consulta hace 3 lecturas; una de ellas trae los estados de entrega de **hasta 200 mensajes salientes, sin filtro de fecha**, siempre, aunque no haya nada nuevo. | `src/app/api/conversations/[id]/messages/route.ts`, `src/components/inbox/conversation-thread.tsx` | Unas **2.160 consultas por hora por chat abierto**. Un dueño con un chat abierto en la PC y otro en el celular duplica. | Traer solo los estados que cambiaron desde la última consulta (`updated_at > último visto`), o reducir a los últimos 30. Subir el intervalo a 8–10 s cuando el chat está quieto (sin mensajes nuevos en 2 minutos). A mediano plazo, Realtime para el chat abierto. |
| 4 | `campaign_metrics`: 39.344 llamadas, 170 ms de media, picos de 7,4 s, sin caché. | `src/lib/cartera-servidor.ts:209`, `src/lib/campaign-metrics.ts` | Segunda consulta más cara de la base (6.678 s acumulados). Hace lentas las pantallas de campañas y cartera. | Misma receta que `profile_metrics`: `unstable_cache` de 60 s con etiqueta por campaña, y que la etiqueta se invalide al terminar una tanda de envíos. |
| 5 | El latido de campañas (cada minuto, día y noche) dispara en Vercel: `followup_candidates` (57 ms), búsqueda de landings (77 ms, picos de 8 s), locks, rescates y un conteo por candidato de landing (**N+1**, hasta 30). El 10/12 el latido llegó al límite de 60 s y en la misma ventana la Oficina y las métricas dieron timeout. | `src/lib/landing-seguimiento.ts`, `/api/campaigns/tick`, pg_cron `campaigns-tick` | Es carga fija de fondo (1.440 corridas por día) que compite con el panel. Cuando se traba, arrastra a todo lo demás. | Reemplazar el N+1 de landing por una sola consulta agrupada. Agregar un índice parcial para `contacts (created_at) where source='landing'`. Saltar pasos del latido cuando no hay campañas activas. Ponerle a cada paso su propio tiempo máximo para que uno lento no bloquee al resto. |

## Recomendaciones

1. **`barra-mando.tsx`** consulta `/api/cerebro/tareas` cada 15 s y **no se pausa** con la pestaña oculta. Agregar la misma pausa que ya usa la Oficina.
2. **`leerOficina`** hace dos tandas en serie (primero tres lecturas, después arranques y estado de Gemini). Pueden ir las cinco juntas en un solo `Promise.all`: ahorra un viaje completo a la base por cada consulta de la Oficina.
3. **`CartelCrisis`** (en el marco de cada perfil) cuenta incidencias **sin caché en cada navegación**. Darle 60 s de caché como a `BarraSalud`.
4. **La lista del inbox** no se pone al día al volver a la pestaña: el dueño vuelve y ve datos de hace minutos hasta la próxima vuelta de 15 s. Agregar el oyente de `visibilitychange` que ya tiene `perfil-selector`.
5. **Índice duplicado**: `opportunities_rubro_derived_at_idx` (0681) repite a `opportunities_rubro_derivados_idx`, que ya existía y tiene 71 mil usos. El advisor lo marca. Pasarlo a revisión para archivarlo (no borrar sin OK): cada índice de más encarece las escrituras.
6. **`olvidarCifras()`** vacía la memoria de la instancia pero no la etiqueta de `unstable_cache`, así que después de un cambio el panel puede mostrar cifras viejas hasta 60 s. Agregar `revalidateTag("profile-metrics")`.
7. **Conteos de envíos de `campaign_contacts` con `campaigns!inner(area)`**: 214 mil llamadas, 20 ms cada una (4.345 s acumulados). Siguen vivos en `jarvis/servidor.ts:448` y `asistente/semana.ts:34`. Conviene una función que cuente por rubro de una vez.
8. **Doble validación de sesión**: el middleware y la ruta validan la sesión en cada pedido. La versión de sesión tiene caché de 30 s, así que el costo es bajo, pero se puede pasar el resultado del middleware por cabecera interna.
9. **16 claves foráneas sin índice** (advisor INFO). Ninguna está en el camino caliente; indexar solo `recordatorios.conversation_id` y `campaigns.wasender_plantilla_id`, que sí se consultan desde el panel.

## Detalles menores

- Código muerto que suma al repo pero no al bundle: `src/components/ui/refresco-automatico.tsx`, `src/components/perfiles/en-vivo-rubros.tsx`, `src/components/cerebro/oficina-3d.tsx` y `oficina-edificio-3d.tsx` (unas 1.600 líneas). Archivar.
- `src/app/perfiles/page.tsx` dice «cada 20 s» y el selector consulta cada 60 s: el comentario quedó viejo.
- `oficina-visual.tsx:30` precarga la escena 3D apenas se evalúa el módulo. Como solo se usa en `/oficina` es aceptable; si se quiere más fino, precargar recién cuando el navegador está libre (`requestIdleCallback`).
- `campaign-live-modal.tsx` tiene 5 `setInterval` y 3 `clearInterval` en el texto. No se revisó en detalle; conviene confirmar que los dos que faltan se limpian por otro camino.
- CSS global: unos 17 archivos importados en `layout.tsx`. Compilados suman 548 KB sin comprimir en `.next/static/css` (los tres mayores, 65–71 KB). Se cargan en todas las pantallas. Mover los estilos de Oficina, Cerebro y Jarvis a sus rutas.
- 69 tablas sin clave primaria, todas en esquemas de respaldo (`respaldo_etapa1`, `respaldo_20261015`): no afectan al panel.
- `campaigns` (30 filas) tiene 2,6 millones de lecturas secuenciales: es normal en una tabla tan chica, pero muestra cuántas veces por minuto se la consulta.

## Presupuesto de recursos

### Consultas por pantalla (una pestaña visible)

| Pantalla | Qué consulta sola | Frecuencia | Consultas a la base por hora (aprox.) | Se pausa oculta |
|---|---|---|---|---|
| Chat abierto | mensajes + estados (200) + audios | 5 s | ~2.160 | Sí |
| Lista de chats | página de 40 + últimos mensajes + detenidos + audios; total 1 de cada 4 | 15 s | ~1.000–1.200 | Sí (no se pone al día al volver) |
| Perfiles (selector) | estado y cifras por perfil (caché 30 s en memoria) | 60 s | ~60 llamadas a la ruta; a la base, según caché | Sí |
| Oficina | lista liviana (3 lecturas) + arranques + Gemini | 20 s con movimiento / 30 s quieta | ~600–900 | Sí |
| Centro del Cerebro con orden seguida | tareas por id | 15 s | ~240 | **No** |
| Marco de cada perfil (al navegar) | marcas + menú + incidencias (sin caché) + barra de salud (caché 60 s) | por navegación | 2–4 por navegación | — |
| Jarvis (parte del día) | `/api/jarvis/parte`, ~11 lecturas | una vez cada 10 min por perfil (caché en el navegador) | ~66 como máximo | — |

Medido en producción con el código viejo: entre las 08:16:43 y las 08:20:12 UTC (05:16–05:20 en Argentina, sin uso activo esperado) `profile_metrics` se llamó 16 veces y `campaign_metrics` 13. Es decir, **hay pestañas abiertas consultando de noche**. Con la pausa por pestaña oculta del código nuevo esto debería caer; hay que volver a medirlo con el despliegue nuevo.

### Latido de fondo (sin nadie mirando)

| Trabajo | Frecuencia | Por día | Costo en la base | Costo real |
|---|---|---|---|---|
| `campaigns-tick` | 1 min | 1.440 | 35 ms (solo el aviso HTTP) | En Vercel: candidatos de seguimiento, landing, locks, rescates; 1 timeout de 60 s el 10/12 |
| `oficina-gemini-tanda` | 3 min | 480 | 36 ms | En Vercel; hoy Gemini responde 402 (sin crédito), así que corre sin hacer nada útil |

### Oyentes y suscripciones

- Oyentes de eventos: 56 altas, 56 bajas. Sin fugas detectadas.
- Realtime de Supabase en el navegador: **ninguno**.
- Suscripción de avisos push: una, con su baja.
- Intervalos: todos se limpian al desmontar, salvo la duda de `campaign-live-modal.tsx`.

### Crecimiento de memoria por hora

| Fuente | Crecimiento | Techo |
|---|---|---|
| Hilo del chat abierto | solo con mensajes nuevos | el tamaño de la conversación |
| Lista de chats | reemplaza la página, no acumula | 40 filas |
| Oficina | reemplaza la lista | 80 + 40 + 100 filas, ahora sin columnas pesadas |
| Escena 3D de `/oficina` | fija después de cargar | se libera al salir de la ruta |

Estimado: **crecimiento plano** en uso normal. Un chat con mucho movimiento abierto todo el día es lo único que crece, y crece con la charla real.

### Carga inicial y bundle (compilación local de hoy)

| Medida | Valor |
|---|---|
| JS compartido por todas las pantallas | 103 kB |
| Middleware | 37 kB |
| Pantalla más pesada | `/cerebro` 184 kB de primera carga |
| Siguientes | `/oficina` 154 kB, `/contactos` 148 kB, `/redes/plantillas` 146 kB, `/hoy` 144 kB, `/asistente` 144 kB |
| Pantallas típicas de un perfil | 104–152 kB |
| Escena 3D (three y compañía) | trozos diferidos de 335–379 kB, solo en `/oficina`, no en la primera carga |
| CSS compilado | 548 kB sin comprimir en total, buena parte global |
| Fuentes | Inter Tight y Playfair Display con `next/font` (se sirven del mismo dominio) |

El JS está bien. El punto flojo de la primera carga es el **CSS global**, que se baja entero en cualquier pantalla, sobre todo en celular.

## Camino caliente

El recorrido que más se repite en el día, de punta a punta:

1. **Navegador** (pestaña de chat visible) → cada 5 s `GET /api/conversations/[id]/messages?after=…`.
2. **Middleware** valida la sesión (caché de 30 s de la versión) → **ruta** vuelve a llamar a `requireSession`.
3. La ruta lanza 3 lecturas en paralelo: mensajes nuevos (límite 500), **estados de hasta 200 salientes** y audios de los últimos 2 minutos.
4. Responde casi siempre «nada nuevo», pero ya hizo 3 viajes a la base.

En paralelo, la lista de chats cada 15 s, las cifras de perfiles cada 60 s (con `profile_metrics` al vencer la caché) y, de fondo, el latido de campañas cada minuto. El cuello de botella no es una consulta lenta sino **la suma**: muchas lecturas que devuelven lo mismo. Los tres arreglos que más mueven la aguja están en este camino: estados solo de lo que cambió (crítico 3), cifras precalculadas (crítico 2) y latido más liviano (crítico 5).

## Detalle del veredicto

- **Por qué no es APROBADO:** el código nuevo no estaba publicado, y aun publicado quedan dos funciones de la base de 170–280 ms llamadas decenas de miles de veces, un chat que relee 200 estados cada 5 s y un latido con N+1 que ya llegó al límite de 60 s.
- **Por qué no es REHACER:** la arquitectura está bien. La pausa por pestaña oculta, la caché de 60 s, la Oficina liviana, los índices y la carga diferida del 3D están bien hechos y verificados. No hay fugas de memoria ni suscripciones colgadas. Todo lo que falta son ajustes puntuales sobre lo que ya existe.
- **Evidencia de producción:** sin timeouts ni errores 57014 en las últimas 24 h. La última cascada fue el 10/12 entre las 04:36 y las 04:42 UTC (Oficina, métricas de perfiles y latido de campañas juntos). Los errores de las últimas 24 h son todos 402 de Gemini por falta de crédito (webhook de WhatsApp 18, latido 9, parte de Jarvis 4): no son de rendimiento, pero el latido gasta tiempo intentando.
- **Límite de esta auditoría:** `pg_stat_statements` acumula desde el 07/09, así que todavía no refleja ni los índices ni los arreglos de hoy. Hay que repetir la medición con el despliegue nuevo listo y en horario de uso.

## Top 10 para que el panel ande rápido (por impacto)

1. **Confirmar que el despliegue nuevo quede listo y en producción**, y averiguar por qué main estuvo 6 días sin publicarse. Sin esto, nada de lo de abajo llega a los dueños.
2. **Chat abierto: traer solo los estados que cambiaron** (o los últimos 30) en lugar de 200 cada 5 s, y bajar el ritmo a 8–10 s cuando el chat está quieto.
3. **`profile_metrics`: conteo «esperan» en paralelo**, revisar el plan con los índices nuevos y, si sigue lento, pasar a una tabla de totales actualizada por el latido.
4. **Caché de 60 s para `campaign_metrics`**, con etiqueta por campaña.
5. **Latido de campañas: sacar el N+1 de landing**, índice parcial para landings y no correr pasos cuando no hay campañas activas.
6. **Pausar `barra-mando` con la pestaña oculta.**
7. **Oficina: las dos tandas de lecturas en una sola.**
8. **Caché de 60 s para `CartelCrisis`** y `revalidateTag` en `olvidarCifras()`.
9. **Lista del inbox: ponerse al día al volver a la pestaña.**
10. **CSS por ruta**: sacar del `layout.tsx` los estilos de Oficina, Cerebro y Jarvis para alivianar la primera carga en el celular.

## Herramientas usadas

Skill `audit-suite:audit-as-perf-eng`; Supabase (`execute_sql` de solo lectura, `get_advisors` de performance, `get_project`); Vercel (`get_runtime_logs`, `list_deployments`, `get_deployment`); `git`, `grep` y `next build` local.

---
