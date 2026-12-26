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
