# Plano 08 · Bases del aprendizaje y mínimo de la Empresa autónoma

Etapa 7, solo las bases baratas, y lo mínimo de la 8 (plan de Codex, páginas 22, 23, 25 y 26). Base revisada: commit `cb1fc56`. Este plano **especifica**; no hay nada implementado. Corregido el 25/12 con los 16 puntos del crítico independiente (sección 9). No se consultó la base ni producción, y no se corrieron pruebas.

Los números de línea se van a correr cuando entre la ola 1: manda el nombre de la función. Las migraciones van en `docs/ejecucion-plan-2512/migraciones/`, nunca en `supabase/`, hasta el OK del dueño (`LEEME.md` de esa carpeta).

## 0. En una pantalla

| Tema | Decisión |
|---|---|
| Qué se arma | Tres cosas: qué funcionó, tus gustos y propuestas para probar |
| Dónde se ve | En la sección «Lo aprendido» del Cerebro, que ya existe. **Ninguna pantalla ni entrada de menú nueva**; esa sección pasa de cuatro bloques a tres |
| Qué funcionó | Se calcula al abrir con datos que ya están. No hay tabla de resultados nueva |
| Tus gustos | Aprobado o rechazado, con motivo, en la memoria que ya existe (`cerebro_conocimiento`) |
| Propuestas | Van a la lista de decisiones que ya existe (`decisiones_dueno`). Máximo una abierta por negocio |
| Qué pasa con el tilde | Queda «Para probar». No cambia bots, campañas, piezas ni permisos |
| Certeza | Cada cifra dice si es directa, estimada o desconocida, con fuente y fecha |
| Base | 0744 (gustos) y 0745 (lectura de qué funcionó). Sin ellas, el panel sigue como hoy |
| Afuera del panel | Nada: no publica, no envía, no llama a ningún modelo de IA y no gasta |
| Empresa autónoma | Una lista de qué existe y qué falta, más los requisitos de la semana ficticia. No se construye la simulación |

## 1. Objetivo, en palabras del dueño

- Ir armando las bases del aprendizaje «si no es mucho lío».
- El Cerebro «aprende solo… y deja propuestas, mejoras, cambios y facilidades» (`cerebro/OBJETIVO.md`).
- «NO TOQUES EL ENTRENAMIENTO ACTUAL… NI LA CONFIGURACION TAMPOCO» (orden 32).
- «Yo me encargo de las campañas» (orden 35).
- «No quiero seguir acumulando capas, parches, funcionalidades inconexas ni regresiones» (orden 35).
- Empresa autónoma: separada, con «la base del dueño», «hasta el dinero en la cuenta» (`OBJETIVO.md`). Se planea en detalle más adelante.

## 2. Qué existe hoy

### 2.1 Qué funcionó

| Pieza | Dónde | Qué se hace |
|---|---|---|
| Origen de cada consulta, que se guarda una vez y no se pisa | `src/lib/inbound.ts:306-324`, `detectarFuente` en `src/lib/fuente.ts:73-108` | **Se conserva** el guardado. **Se corrige** un caso (abajo) |
| Referencia completa de Meta (tipo, identificador, dirección, título) dentro del mensaje | `src/lib/webhooks/whatsapp-parse.ts:38` | **Se conserva**: permite leer hacia atrás sin tocar la recepción |
| Envíos y respuestas por campaña | `campaign_contacts`, `supabase/migrations/0001_init.sql:229-238` | **Se conserva** la tabla; **no** se usa su cuenta tal cual (abajo) |
| Texto que recibió cada persona | Mensaje saliente: `metadata.campaign_id`, `wasender_plantilla_id`, `wasender_texto_base` o `template_id` (`src/lib/campaigns.ts:682` y `:697`) | **Se conserva**: de acá sale la promesa, no de la campaña |
| Captado, derivado y cierre | `opportunities`; el plano 05 la mantiene al día como espejo | **Se conserva**: única verdad |
| Piezas publicadas | `content_pieces`, `supabase/migrations/0206_etapa2_contenido_y_seo.sql:49` | **Se conserva** y se suma un enlace |
| Resultados de piezas (alcance, clics, consultas) | `content_results`, `0206…:93-102`; solo se lee en `src/lib/contenido/panel.ts:18` | **Se conserva** sin escribirla: nadie la llena, y la tabla de Contenido muestra «Sin datos» |
| Tablero por semana y rubro | `leerTablero`, `src/lib/oficina/empresa/resultados-servidor.ts:18-51` | **Se conserva**; se toma su regla «sin medir» para ventas |
| Informe de los lunes | `src/lib/cerebro/informe-servidor.ts:48` y su cron `0691` | **Se conserva** y dispara la revisión semanal de patrones |

**Cinco cosas que hoy harían mentir a cualquier medición:**

1. **Una respuesta se anota en todas las campañas anteriores sin contestar.** `src/lib/inbound.ts:271-277` marca «respondió» en cada envío pendiente de esa persona, no solo en el último. Sumar campañas cuenta de más.
2. **El captado queda a nombre de la primera campaña.** `supabase/migrations/0105_etapa1_disparadores_oportunidad.sql:98-100` llena `campaign_id` solo si está vacío. Si la tercera campaña convenció, figura la primera.
3. **Una publicación común puede figurar como anuncio.** `src/lib/fuente.ts:86` dice «anuncio» si hay identificador, aunque el tipo sea `post`. Las pruebas de hoy solo cubren `post` sin identificador (`tests/unitarias/reglas-base-captacion.test.ts:210-212`).
4. **El enlace guardado de una pieza es el del planificador de Metricool,** no el de la publicación (`src/lib/redes/metricool.ts:120`, `src/lib/redes/programar.ts:116`). Con eso no se puede unir una consulta con su pieza.
5. **En Wasender la campaña no dice qué texto salió.** Sin plantilla fija, rota entre las de inicio (`rotaInicio`, `src/lib/wasender/campanas.ts:191-193`) y la campaña no guarda cuál. Con plantilla fija también se elige una variante al azar (`src/lib/campaigns.ts:522-524`).

1, 2 y 5 se resuelven al leer, sin tocar recepción ni campañas. 3 se corrige en una condición. 4 necesita que se pegue el enlace real (3.2).

### 2.2 Gustos, propuestas y resultado por cargo

| Pieza | Dónde | Qué se hace |
|---|---|---|
| Lo aprendido, con archivo en vez de borrado | `cerebro_conocimiento` (0650), `src/lib/cerebro/conocimiento-servidor.ts:10-19` | **Se amplía**. La ola 1 (0723, escrita y sin aplicar) ya le sumó motivo, evidencia, vigencia, clase, alcance, a qué reemplaza y motivo de archivo |
| Lo aprendido ya entra en el contexto de Jarvis, chat y Oficina | `lineasAprendido`, `src/lib/cerebro/nucleo/armar.ts:212-220` | **Se ajusta**: hoy ordena de lo más nuevo a lo más viejo, y unas decenas de gustos dejarían afuera reglas del dueño (3.4) |
| Tabla «Aprobado / Rechazado» | `cerebro/DUENO.md:63` | **Se conserva** como fuente y se lee de ahí; no se copia a la base |
| Decisiones con tilde o cruz, con historial | `decisiones_dueno` (0718), `src/lib/decisiones/**` | **Se reutiliza**. Una propuesta aprobada no aplica nada (`servidor.ts`, `guardarDecision`) |
| Comparación contra el grupo de control | `aprenderDelRubro`, `src/lib/cerebro/orquestador-servidor.ts:351-382`; `aprendizaje`, `src/lib/oficina/empresa/arnes.ts:435` | **Se conserva** como está |
| Resultado por cargo | La columna existe (`0712…:69-70`) y se lee (`resultados-servidor.ts:57-83`), pero nadie la escribe | **Solo la base**: regla pura y lectura «Sin medir» (3.5) |
| Reparto de turnos por rendimiento | `asignarTurnos` (`cargos.ts:534`), `cuposPorRendimiento` (`ranking.ts:133`) | **No se conecta** ahora |

### 2.3 La sección «Lo aprendido»

`src/components/cerebro/cerebro-vista.tsx:232-251` tiene cuatro bloques: lo que sabe, buscar y saltar, entrenar con propuesta y lo que aprendí solo. Hay dos formularios distintos para enseñarle algo.

| Bloque de hoy | Queda |
|---|---|
| Lo que sabe y lo que le enseñás | **Lo que sabe**, tercer bloque |
| Entrenar con propuesta | Se funde ahí, como la opción «Cambio para un bot (queda como propuesta)». Mismo destino que hoy |
| Lo que aprendí solo, cada semana | Pasa al pie de **Qué funcionó**, plegado |
| Buscar y saltar | Una sola línea arriba de la sección |
| — | **Tus gustos**, segundo bloque |

## 3. La solución

### 3.1 Tipos de certeza

| Dice | Cuándo |
|---|---|
| **Directa** | Meta mandó el identificador del anuncio o el enlace exacto de la publicación, o la persona usó el formulario o el texto prearmado de la landing |
| **Estimada** | Es la última campaña que recibió esa persona antes de responder, dentro de 30 días |
| **Desconocida** | Se sabe el canal pero no la pieza, o no se sabe nada |

- **Nunca se deduce por el nombre** de una campaña, base o pieza.
- **Cero, error y viejo son distintos:** «0», «No se pudo leer» y «Datos de las 14:20». Lo que nadie mide dice «Sin medir».
- Directa y estimada no se suman en una misma fila ni en un mismo total.

### 3.2 Qué funcionó

**Una fila por pieza, versión, canal y público.** No guarda nada: se calcula.

| Pregunta | De dónde sale |
|---|---|
| Promesa | El texto que vio la persona. Wasender: `wasender_texto_base` del mensaje enviado, que es el texto sin personalizar. Meta: `body_text` de la plantilla que figura en el mensaje. Anuncio o pieza: su título |
| Versión | Wasender: la plantilla más la huella de ese texto base, así cada variante es una fila. Meta: la plantilla con su idioma. Además, el anuncio con su identificador, o la pieza con su `version` |
| Canal | WhatsApp por Meta, WhatsApp por Wasender, anuncio, Instagram, Facebook o landing. **Meta y Wasender, siempre aparte** |
| Público | La base importada y si fue el primer mensaje o uno posterior. En Jurídico, además Civil o Penal |
| Consultas, captados, derivados y cierres | Las condiciones de 3.3 |

**Cómo se encuentra el mensaje.** Desde `campaign_contacts` se va a las conversaciones de esa persona en ese negocio y se busca el saliente cuyo `metadata->>'campaign_id'` es el de la campaña. Si hay más de uno, vale el que coincide con `campaign_contacts.message_id`. Se entra por conversación para usar `messages_conversation_created_idx`.

**Texto desconocido.** Si el mensaje no aparece o no trae el dato, la persona se cuenta en la fila «Texto desconocido» de ese canal y público. Nunca se completa con la plantilla de la campaña ni con el cuerpo del mensaje, que lleva el nombre de la persona. Esa fila no entra en patrones.

**Límite conocido:** si el texto de una plantilla cambia en Meta conservando el nombre, lo anterior no se puede reconstruir. La fila lo aclara: «Texto actual de la plantilla».

**Enlace de la publicación.** En Contenido, cada pieza publicada suma «Pegar el enlace». Acepta solo `instagram.com` y `facebook.com`, por `https`. Se guarda en una columna aparte: `url_publicada` no se toca. Sin enlace, la consulta queda en «Instagram, pieza desconocida».

Para mostrarlo, `panoramaContenido` (`src/lib/contenido/panel.ts:17`) suma `version`, que ya existe desde la 0206, a borradores y publicadas. `enlace_publico` se lee **en una consulta aparte**, por identificador. Si la columna no existe, devuelve `enlaces: null`: la pantalla dice «Falta activar esta parte» y las publicadas se ven igual que hoy.

**En pantalla,** dentro de «Lo aprendido»:

```
Qué funcionó          [Jurídico v] [Últimos 90 días v]        Datos de las 14:20
«Hola, vi tu consulta por el accidente…»      WhatsApp Meta · Base Octubre · primer mensaje
  420 personas → 31 consultas → 6 captados → 4 derivados → cierres sin medir     Estimada
«¿Te chocaron y no te pagan?»                 Anuncio
  personas sin medir → 12 consultas → 3 captados → 2 derivados → 1 cierre        Directa
Sin pieza conocida: 9 consultas, 1 captado                                 Ver por qué
```

(Cifras inventadas para el ejemplo.)

- Orden: captados, después consultas. No hay puntaje, corona ni «ganadora».
- Con menos de 100 personas, la fila dice «Pocos datos todavía».
- Tocar una fila abre el texto completo, la fuente, el período y cómo se atribuyó. **No** abre una lista de personas: para eso está Resultados.
- **Dos cuentas distintas, dichas con palabras.** Resultados agrupa por la primera campaña (`src/lib/resultados.ts:164`, `src/app/resultados/page.tsx:144-149`). El detalle de cada fila aclara: «Acá cuenta la última campaña antes de responder; Resultados muestra la primera». El rótulo equivalente en Resultados lo pone 2J (sección 4).
- En celular cada fila es una tarjeta con las cifras en renglones; sin desplazamiento horizontal.
- El negocio siempre está elegido. No hay «todos juntos».

### 3.3 Migración 0745 · `0745_que_funciono.sql`

1. `content_pieces.enlace_publico text`, vacío, con control de `https` y dominio.
2. Función `aprendizaje_que_funciono(p_rubro uuid, p_desde timestamptz, p_hasta timestamptz)`: `stable`, `search_path` vacío, ejecutable solo por la clave de servicio. Devuelve **conteos**; ningún nombre, teléfono, texto de mensaje ni identificador de persona.

**Regla única.** Cada persona tiene una línea de tiempo por negocio, con dos clases de contacto: los envíos que recibió y su primera entrada. La entrada abre un tramo solo si es directa o si no había un envío en los 30 días anteriores; si no, es la respuesta a ese envío. Cada contacto abre un tramo, que llega hasta el contacto siguiente o hasta 30 días, lo que pase primero. Lo que ocurre en un tramo es de ese contacto y de ningún otro. **Nadie se cuenta dos veces.**

Primero se asigna mirando la línea completa, incluidos los envíos de los 30 días anteriores al período; recién después se filtra. Cada fila muestra los contactos cuya fecha cae en el período, con lo que pasó en su tramo aunque termine después.

**Salidas (campañas)**

- Personas: `campaign_contacts` con `sent_at` en el período y estado `enviado`, `entregado`, `leido` o `respondio`. Fallidos y «a revisar» no entran. En una fila, cada persona cuenta una vez.
- Consulta: `responded_at` cae en ese tramo. Así el error 1 de 2.1 no infla nada. Es **estimada**.
- Personas maduras: aquellas cuyo último envío en esa fila ya cumplió 30 días. `captadosMaduros` son los captados **entre esas mismas personas**.
- Primer mensaje o posterior: según si esa persona ya había recibido otra campaña de ese negocio.

**Entradas**

- Consulta: `opportunities.first_source_at`, con fuente distinta de `base_importada`.
- **La prueba directa gana.** Si la primera entrada trae referencia de Meta, formulario o texto prearmado de la landing, abre su propio tramo y corta el del envío anterior. La consulta y lo que siga cuentan en Entradas, como directa, y no en la campaña. `detectarFuente` ya mira esa referencia antes que la base (`src/lib/fuente.ts:81-92`).
- Sin esa prueba, si hay un envío en los 30 días anteriores, es de la última campaña, como estimada. Sin envío, abre su tramo como «desconocida», en la fila de su canal.
- La referencia es la del entrante que abrió la fuente: el último igual o anterior a `first_source_at`. Una referencia posterior no cambia el origen. Se busca por conversación, con `messages_conversation_created_idx` (`0110:19`). Si el tipo es `post`, es publicación aunque se haya guardado «anuncio».
- Se une con una pieza **solo** si la dirección, sin parámetros ni barra final, es igual a `enlace_publico`, y la pieza es de ese negocio.
- Personas alcanzadas: el último `content_results` de la pieza, o «sin medir». `maduras` y `captadosMaduros` son nulos.

**Captado, derivado y cierre**

- Captado: `capture_state = 'captado'` y `captured_at` dentro del tramo. No se usa `opportunities.campaign_id`.
- **Derivado y cierre se cuentan únicamente en la fila a la que se le asignó el captado de esa oportunidad.** Pueden ser posteriores a los 30 días: lo que fija la fila es el captado.
- Si la oportunidad no tiene captado, o su captado no pertenece a ningún tramo, van a **«Sin pieza conocida»**, por su propia fecha. Ese renglón suma también las filas «desconocida». Lo que pertenece a un envío anterior al período no se muestra ni se pasa a «Sin pieza».
- Derivado: `derivation_state = 'derivado'`. Cierre: además, `post_derivation_state = 'operacion_concretada'`. Una derivación deshecha no cuenta.
- Cierres es nulo («sin medir») si ese negocio no tiene **hoy** ninguna derivación con resultado cargado, igual que `leerTablero` (`src/lib/oficina/empresa/resultados-servidor.ts:42`).
- Oportunidad: la más reciente del contacto **dentro de ese negocio**.
- **Control:** los cierres de todas las filas con pieza más los de «Sin pieza» nunca superan las oportunidades cerradas del negocio. Igual con captados y derivados.

**Rendimiento**

- Período máximo de 90 días. Primero se eligen los envíos y entradas del período, después se buscan solo sus conversaciones.
- Tope de 20.000 envíos, los más recientes. Si se pasa, la función devuelve desde qué fecha leyó y la pantalla dice «Período recortado». Con período recortado no se arman patrones.
- El servidor web corta a los 4 segundos con `abortSignal` y dice «No se pudo leer». **Eso solo no garantiza que la base deje de trabajar**, y un `statement_timeout` puesto dentro de la función no limita la llamada que ya empezó. Por eso 8A lo comprueba en integración con `pg_stat_activity`. Si la consulta sigue viva después del corte, baja el tope hasta que el peor caso termine en menos de 4 segundos.
- Se guarda cinco minutos en memoria, por negocio y período, y **nunca se guarda un error**. Mientras hay una lectura en curso, los pedidos iguales esperan esa misma y no abren otra.
- No se llama hasta abrir el bloque. No se crea ningún índice sobre `messages`.

Es repetible (`add column if not exists`, `create or replace`) y no modifica filas.

### 3.4 Tus gustos y biblioteca

**Cómo se carga.** En cada pieza de Contenido y en el bloque «Tus gustos» hay dos botones: «Me gusta» y «No va». Con «No va» se pide el motivo; con «Me gusta» es opcional. Guardar un gusto no publica, no archiva y no cambia el estado de la pieza, y la confirmación lo dice.

**0744 · `0744_memoria_creativa.sql`**, sobre `cerebro_conocimiento`. **Va después de la 0723** y usa sus columnas: `motivo`, `reemplaza_id` y `motivo_archivo`. Solo agrega lo que ahí no está:

| Columna | Para qué |
|---|---|
| `veredicto` (`aprobado`, `rechazado`) | Vacía en lo que no es un gusto |
| `objeto` (`diseno`, `texto`, `imagen`, `video`, `componente`, `referencia`) | Sobre qué |
| `objeto_ref` | Identificador de la pieza, enlace o ruta de la biblioteca. Va **fuera** del texto que pasa por `validarEntrada`; una ruta se acepta solo si figura en `biblioteca.ts` |
| `objeto_version` | Qué versión miró |
| `gusto_clave text` | La calcula `gusto_registrar` y nunca es nula en un gusto: objeto + referencia + versión. Sin referencia: objeto + título en minúsculas y sin espacios de más. Sin versión, se escribe «sin versión» |
| `decidido_el date` | Cuándo lo dijo, distinto de cuándo se cargó |

- Un índice único deja **un solo gusto vigente** por clave:

```sql
create unique index if not exists cerebro_gusto_vigente
  on public.cerebro_conocimiento (coalesce(rubro_id::text, 'comun'), gusto_clave)
  where veredicto is not null and archivada_at is null;
```

- Un control exige `gusto_clave` cuando hay `veredicto`. Sin eso, un nulo volvería a dejar pasar duplicados.
- Función `gusto_registrar`: en una transacción, y de a un pedido por clave, archiva el anterior y guarda el nuevo con `reemplaza_id`, igual que `cerebro_corregir_conocimiento` de la 0723. Esa función pide un motivo al reemplazar: si el gusto nuevo no trae, se escribe «Cambió de opinión». Repetir lo mismo devuelve el que ya está. Un gusto se guarda con clase `regla_aprobada` y alcance `negocio` o `comun`: lo dijo el dueño.
- **Sin la migración:** los botones dicen «Falta activar esta parte» y se siguen viendo los gustos escritos en `DUENO.md`.

**El texto se entiende solo.** Se guarda «El dueño rechazó … porque …» o «El dueño aprobó …». Así, un lector viejo que ignore la columna nueva nunca toma un rechazo como una indicación. Pasa por `validarEntrada`, que ya rechaza datos personales y claves (`src/lib/cerebro/conocimiento.ts:46`).

**No desplaza tus reglas.** El núcleo que leen Jarvis, el chat y la Oficina toma 60 entradas (`src/lib/cerebro/nucleo/contexto-servidor.ts:65`) y les da cerca del 10 % del espacio (`armar.ts:77-85`). Entonces:

- Cada gusto lleva una `fuente` que empieza con «Gusto del dueño · ». Se reconoce sin pedir ninguna columna nueva.
- `leerAprendido` ya recibe opciones y separa por negocio (ola 1): se le suma `gustos: "sin" \| "solo"`. El núcleo hace las dos lecturas: 60 entradas que no son gustos y, aparte, los gustos.
- `lineasAprendido` pone primero todo lo que no es gusto y al final hasta 8 gustos, con prioridad para los que tienen motivo. Si no queda lugar, los gustos quedan afuera.
- `preguntarAlCerebro` también lee aparte, así que un gusto que no entró en el núcleo aparece al preguntar por ese tema.

**Alcance:** un gusto es de un negocio. «Vale para todos» se elige a mano y nunca viene marcado.

**Lo que ya está escrito** en `DUENO.md` se muestra con la etiqueta «Escrito en tu perfil». Se cambia en ese archivo. Si la tabla cambia de forma y no se puede leer, lo dice y no muestra una lista vacía.

**Retirar:** pide motivo y usa `archivarConocimiento`, que ya existe. Queda en «Ver retirados».

**Biblioteca.** Es una lista en el código, `biblioteca.ts`, que apunta a lo que ya existe; no copia archivos ni es un editor.

| Grupo | Apunta a |
|---|---|
| Identidades | `src/lib/marca.ts`, `.claude/referencias/redes/marcas.md` y sus logos |
| Reglas | `cerebro/diseno-panel.md`, `.claude/referencias/redes/direccion-de-arte.md` |
| Componentes | `src/components/ui/` |
| Referencias tuyas | `docs/referencias/office-designer/`, Lit Room, Night Garden Path, Interview Scope |
| Muestras viejas | `cerebro/biblioteca/muestra-2711/`, `cerebro/biblioteca/rediseno-2211/`, marcadas «Archivo» |

**En pantalla** cada entrada muestra nombre en palabras, para qué sirve, negocio o «común», fecha y estado: vigente, archivo o **sin verificar**. La ruta es un dato interno para los agentes y no se muestra. Hay enlace solo cuando algo se abre: los `.md` de `cerebro/`, en el visor `/cerebro/archivo`. Office Designer es un único `.zip`, así que va sin enlace.

Interview Scope entra sin verificar: el plan aclara que el video original no se vio (página 28). Los planos 06 y 07 suman entradas cuando su muestra tenga tu OK. El feed actual de las marcas **no** entra: lo rechazó el 19/12.

### 3.5 Propuestas

**Patrones.** Una vez por semana se comparan pares de textos del mismo negocio. Solo se propone si se cumple **todo**:

1. Mismo canal, misma área, misma base y mismo toque (primer mensaje o posterior).
2. Al menos 100 personas maduras de cada lado, y los dos textos conocidos.
3. Al menos 10 captados entre esas personas, sumando los dos lados.
4. El intervalo de la diferencia no toca el cero. Método: **Newcombe con intervalos de Wilson**. El 5 % de error se divide por la cantidad de pares que cumplieron 1 a 3 en esa revisión (Bonferroni): con un par, 95 %; con 40, 99,875 %.
5. Ese par **no tiene ninguna decisión previa, ni tilde ni cruz**, y no hay otra propuesta de aprendizaje abierta en ese negocio.

Mínimos, tasa e intervalo usan **solo** `maduras` y `captadosMaduros`. Los envíos recientes no mueven el veredicto. El par se identifica igual en cualquier orden (A con B es B con A).

Si hay varios pares, va el de más personas. Uno ya aprobado no vuelve a competir ni tapa al siguiente. El ajuste cubre los pares de una revisión, no la repetición semanal: por eso el resultado es una idea para probar y nunca una conclusión.

Van a la columna de decisiones (orden 33), con máximo una abierta por negocio. Con menos datos no se propone nada: el bloque dice «Todavía no alcanza para comparar: faltan 38 personas».

El texto evita prometer: «El texto A captó más que el B (7 de cada 100 contra 2, sobre 420 personas cada uno). Fueron envíos distintos, no una prueba pareja. ¿Lo probamos bien?». El tilde deja la idea «Para probar» y **no lanza nada**; la campaña la arma y la lanza el dueño. «Preparar la prueba» crea un pedido de la Oficina con `crearPedido` (plano 01, 1A). Si contesta `falta_activar`, el botón dice «Falta activar esta parte».

**Resultado por cargo (EMP-9): solo la base.**

- Hoy no hay qué medir: el comité solo ejecuta informes internos (`src/lib/oficina/empresa/auditoria-servidor.ts:149-151`). Tampoco se puede armar el grupo de control hacia atrás: quién era elegible sale del estado **actual** (`src/lib/cerebro/manos/campanas-servidor.ts:97-115`) y nadie guarda cómo estaba ese día.
- **Se hace:** la función pura `propuestaDeCargo(ejecucion, tratado, control)`, sobre `atribuir` (`src/lib/oficina/empresa/resultados.ts:137`) y su mínimo de 30 por grupo; y una lectura que cuenta las campañas ejecutadas con cargo. Con cero dice «Sin medir: todavía ninguna campaña salió con un cargo». Con alguna, «Sin medir: falta el grupo de control de ese día».
- **No se hace:** consultar grupos de control ni crear propuestas de cargo por su cuenta. Se prueba con grupos inventados.
- **Requisito para después:** al lanzar una campaña con cargo, guardar en la ejecución la fecha, las bases y los conteos de elegibles y de control. Recién ahí una propuesta de cargo puede nacer sola.
- **Quién escribe el resultado.** El tilde pasa por `guardarDecision` (`src/lib/decisiones/servidor.ts`), que no aplica nada y **no se toca**. `revisarPropuestas()` empieza por las filas `origen = 'aprendizaje'`, `clave like 'cargo:%'` y `estado = 'aprobada'`, y escribe `oficina_empresa_ejecuciones.resultado` solo donde sigue vacío, con una nota en la bitácora. La pantalla lo dice: «Aprobado: se anota en la próxima revisión», con el botón «Revisar ahora».
- **Con qué medición:** la misma que vio el dueño. Los cuatro conteos (personas y captados de cada grupo) viajan en `firma`, que admite 200 letras y se conserva al tildar (`src/lib/decisiones/reglas.ts:367-384`). No se vuelve a medir. Si no se puede leer, no se escribe nada y se avisa.
- Ese resultado mueve el ranking que se muestra. **No** reparte turnos ni toca permisos, bots ni entrenamiento.

**Cómo se guardan.** En `decisiones_dueno`, tipo `propuesta`, origen `aprendizaje`, claves `patron:<huella>` y `cargo:<ejecución>`. El detalle lleva cifras, período, certeza y fecha en menos de 600 letras. Insertar dos veces la misma clave no hace nada y **nunca pisa una decisión tomada**.

**Retirar una aprobada:** pide motivo, pasa a `rechazada`, y el historial de la tabla guarda la aprobación anterior. Si era de un cargo, después de pasar a `rechazada` lo anota en la bitácora y vacía el `resultado` que había escrito. La revisión siguiente no lo repone, porque solo mira las aprobadas. No vuelve a proponerse.

**Cuándo corre:** al armarse el informe de los lunes y con el botón «Revisar ahora». La 0691 no programa el cron si falta un secreto en la base; por eso el bloque muestra «Última revisión: …» o «Nunca corrió sola». Si falla, el informe sale igual y el error queda a la vista.

### 3.6 Rutas y contratos

Todas llaman a `requireSession`, exigen `perfil` y contestan `404` si el objeto es de otro negocio.

| Ruta | Pedido | Respuesta |
|---|---|---|
| GET `/api/cerebro/aprendizaje` | `?perfil=&dias=30\|90` | `QueFunciono` |
| GET `/api/cerebro/aprendizaje/gustos` | `?perfil=&retirados=1` | `{ escritos, guardados, biblioteca }` |
| POST `/api/cerebro/aprendizaje/gustos` | `{ perfil, comun?, veredicto, objeto, ref?, version?, titulo, motivo? }` | `{ gusto, repetido }` |
| PATCH `/api/cerebro/aprendizaje/gustos` | `{ perfil, id, motivo }` | `{ ok }`: retira |
| GET `/api/cerebro/aprendizaje/propuestas` | `?perfil=` | `{ propuestas, ultimaRevision, faltaPara, campanasConCargo }` |
| POST `/api/cerebro/aprendizaje/propuestas` | `{ perfil, accion: "revisar" }` o `{ perfil, accion: "retirar", clave, motivo }` | `{ ok, nuevas? }` |
| PATCH `/api/contenido/enlace` | `{ perfil, piezaId, enlace }` | `{ ok }` |

El tilde y la cruz siguen en `/api/decisiones`.

```ts
// src/lib/cerebro/aprendizaje/tipos.ts
export type Certeza = "directa" | "estimada" | "desconocida";
export type CanalAprendizaje = "whatsapp_meta" | "whatsapp_wasender" | "anuncio" | "instagram" | "facebook" | "landing" | "no_informado";
/** null = «sin medir». Un cero es un cero de verdad. */
export type Medida = number | null;

export interface FilaFunciono {
  clave: string; perfil: SlugPerfil; area: "civil" | "penal" | null;
  canal: CanalAprendizaje; certeza: Certeza;
  pieza: { tipo: "plantilla" | "anuncio" | "publicacion" | "landing" | "desconocida"; ref: string | null; version: string | null };
  promesa: string | null;
  publico: { baseId: string | null; nombre: string | null; toque: "primero" | "posterior" | null };
  personas: Medida;
  maduras: Medida;                                    // con 30 días cumplidos
  captadosMaduros: Medida;                            // captados entre esas mismas maduras
  consultas: number; captados: number; derivados: number; cierres: Medida;
  desde: string; hasta: string;
}
export type Falta = "falta_activar" | "error";
export type Lectura<T> = { ok: true; datos: T; leidoEn: string } | { ok: false; motivo: Falta };
export type QueFunciono = Lectura<{
  filas: FilaFunciono[];
  sinPieza: { consultas: number; captados: number; derivados: number; cierres: Medida };
  recortadoDesde: string | null;                      // null: se leyó el período entero
}>;

export interface Gusto {
  id: string | null;                                  // null: está escrito en DUENO.md
  perfil: SlugPerfil | null;                          // null: vale para todos
  veredicto: "aprobado" | "rechazado"; objeto: ObjetoGusto;
  ref: string | null; version: string | null; titulo: string; motivo: string | null;
  fuente: string; decididoEl: string | null; retirado: { en: string; motivo: string } | null;
}
export interface EntradaBiblioteca {
  id: string; grupo: "identidad" | "regla" | "componente" | "referencia" | "archivo";
  perfil: SlugPerfil | null; nombre: string; paraQue: string; fuente: string; fecha: string | null;
  ruta: string | null;                                // interna: no se muestra
  href: string | null;                                // solo si se abre desde el panel
  estado: "vigente" | "archivo" | "sin_verificar";
}
export interface Propuesta {
  clave: string; perfil: SlugPerfil; tipo: "patron" | "cargo"; titulo: string; detalle: string;
  estado: "pendiente" | "para_probar" | "rechazada"; creadaEl: string; decididaEl: string | null;
  anotado: boolean | null;                            // solo cargo aprobado: false = «se anota en la próxima revisión»
}
```

Lecturas del servidor, que también usa Jarvis (2J). Todas exigen el negocio:

```ts
// funciono-servidor.ts (8A) y gustos-servidor.ts (8B)
leerQueFunciono(p: { perfil: SlugPerfil; dias: 30 | 90 }): Promise<QueFunciono>
leerGustos(p: { perfil: SlugPerfil; retirados?: boolean }): Promise<Lectura<{ escritos: Gusto[]; guardados: Gusto[]; biblioteca: EntradaBiblioteca[] }>>
// propuestas-servidor.ts (8C). Sin `perfil`, revisa los cuatro, cada uno por separado
revisarPropuestas(p?: { perfil?: SlugPerfil }): Promise<{ nuevas: number; anotadas: number; errores: string[] }>
```

Funciones puras, en `reglas.ts`: `compararPar(a, b, pares)`, `elegirPatron(filas, previas)`, `huellaPar(a, b)`, `textoPropuesta(par)`, `enlacePublico(url)`, `textoGusto(gusto)`, `gustosDeTabla(md)`, `textoMedida(medida)`.

### 3.7 Página «Empresa autónoma · En preparación»

La crea el equipo «ingreso» de la ola 1, en `src/app/empresa/`. Este plano le da el contenido, en `src/lib/empresa-autonoma/estado.ts`: lista escrita a mano, con archivo que lo prueba y fecha de revisión.

**Lo primero que dice:** «Todavía no existe una Empresa separada. Lo que hoy se llama Empresa en la Oficina es un piloto que usa tus líneas, tus contactos y tus redes». Abajo, una lectura en vivo por negocio, solo de lectura, con **«Salidas comerciales»** y **«Publicación»** por separado. Cada una dice prendida, apagada o no se pudo leer.

La lectura es `leerPermisosDeTodos` (`src/lib/oficina/empresa/interruptores-servidor.ts`), con **los mismos textos** del tablero sobre qué frena cada permiso y qué no (`textoQueFrena`, `textoQueNoFrena`). 8D no consulta `empresa_arnes_rubro` por su cuenta ni escribe otra explicación: así la página no contradice al tablero de la Oficina.

Las filas de esta tabla salen del código de hoy. «Frenos por negocio» y todo lo que toque EMP-8 (apagar no frena lo que ya está en cola) se revisa contra la ola 1 integrada **antes** de escribirse.

| Tema | Estado | Prueba | Qué falta |
|---|---|---|---|
| Decidir y ordenar tareas | Existe, en el piloto | `src/lib/cerebro/orquestador.ts:649` | Que decida sobre recursos propios |
| Cargos, comité y ranking | Existe, en el piloto | `0712_empresa_autonoma.sql` | Resultados medidos por cargo |
| Topes de gasto de IA | Existe | `src/lib/oficina/empresa/presupuesto.ts` | Techo de Meta y límite de pérdida |
| Informe | Parcial | `src/lib/oficina/empresa/resultados-servidor.ts:18` | Separar lo suyo de lo manual; costo por cierre |
| Frenos por negocio | Parcial | `0710_empresa_arnes.sql:30-38`; ola 1 los separa | A confirmar con la ola 1: que corten también lo que está en cola |
| Líneas de WhatsApp | Falta | Usa las del panel: `manos/linea-servidor.ts:53` | Líneas propias |
| Redes, marca y dominios | Falta | Usa los del panel: `manos/redes-servidor.ts:56` | Cuentas propias |
| Contactos | Falta definir | `manos/campanas-servidor.ts:97-115` | Cómo se reserva una persona para que no le escriban los dos |
| Compradores, contratos y cobros | Falta | El plano 05 los hace para el panel | Los propios |
| Director y suplente | Falta | No hay código | Servicio permanente y reemplazo |
| Ensayo sin efectos reales | Falta | Toda orden aprobada se ejecuta: `orquestador-servidor.ts:469` | La semana ficticia (3.8) |

Sin porcentajes de avance ni fechas prometidas. Los únicos botones son «Volver al Panel» e «Ir a la Oficina».

### 3.8 Requisitos de la semana ficticia (no se construye)

| Requisito | Se cumple cuando |
|---|---|
| Lugar aparte | Corre en el laboratorio local, con base propia, y se niega a arrancar si detecta una dirección o clave real |
| Cero salidas | WhatsApp, redes, correo, IA paga y cobros se reemplazan por un registro. Un intento de salida real hace fallar el ensayo |
| Reloj fijo | Siete días en minutos, con fecha elegida. Repetirlo da el mismo resultado |
| Datos inventados | Personas, comentarios, compradores, importes y rechazos. Teléfonos imposibles. Nada copiado de producción |
| Imprevistos | Un comprador no acepta, otro no contesta, entra una baja, llega un reclamo, un aviso se repite y se cae un proveedor |
| Presupuesto de ensayo | Plata ficticia, límite de pérdida y condición de parada. Al llegar, se frena |
| Permisos que se cortan | Se quita uno a mitad de semana y la acción en curso no sale |
| Sin tocar bots | La vigilancia de versiones no corre: hoy puede volver una versión atrás (`orquestador-servidor.ts:498-503`) |
| Memoria aparte | Nada de lo ensayado entra en el Cerebro del panel |
| Relevo | Se corta el director; el suplente retoma el último estado sin duplicar ni ampliar permisos |
| Conciliación | Cada orden termina hecha, frenada o dudosa. Lo dudoso no se repite solo |
| Informe | Decisiones, motivos, gasto, cierres, riesgos y diferencias con lo que habría hecho el dueño |

Antes del **piloto real**, no del ensayo, el dueño elige rubro, capital, límite de pérdida y cuentas (página 27 del plan).

## 4. Lotes

Ningún archivo está en dos lotes. Esperan la ola 1 integrada, salvo 8-0 y 8A, que van en la primera tanda (`ORDEN.md`); los que nombran un equipo necesitan esa entrega en particular.

| Lote | Objetivo | Depende de | Migración | Tamaño |
|---|---|---|---|---|
| 8-0 Reglas | Tipos y reglas puras | — | — | Chico |
| 8A Qué funcionó | Lectura, enlace, Contenido y fuente | 8-0 | 0745 | Mediano |
| 8B Gustos | Memoria creativa, biblioteca y lugar en el núcleo | 8-0; ola 1 (`oficina-empresa`, `cerebro-memoria`) | 0744 | Mediano |
| 8C Propuestas | Patrones y base del resultado por cargo | 8A y 1A (plano 01); ola 1 (`oficina-empresa`) | — | Mediano |
| 8D Empresa | Qué existe y qué falta | Ola 1 (`oficina-empresa`, `ingreso`) | — | Chico |
| 8E Pantallas | Cerebro y Contenido | 8A, 8B, 8C y 7U | — | Mediano |
| 8F Recorridos | Navegador y documentos | 8D y 8E | — | Chico |

Orden: 8-0 y 8D a la vez → 8A y 8B a la vez → 8C → 8E → 8F. 8C espera además a 1A, por `crearPedido` y el `origen` de `proponerAlDueno`. No hay esperas a los planos 03, 04 y 05: busqué estos archivos en sus lotes y no figuran. Si el 05 todavía no entró, los cierres salen igual de `opportunities`. El orden de todos los planos juntos está en `ORDEN.md`.

### 8-0 · Reglas

- **Archivos:** `src/lib/cerebro/aprendizaje/tipos.ts` y `reglas.ts`; `tests/unitarias/etapa7-aprendizaje-reglas.test.ts`.
- **No espera a nadie:** son tipos y reglas puras. Las columnas de la 0723 ya se miraron (3.4).
- **Prueba:** las cinco condiciones de 3.5, cada una fallando sola; 200 envíos de ayer sumados a un lado no cambian el veredicto; 40 pares iguales inventados, con semilla fija, no generan propuesta; con un par ya aprobado se propone el siguiente; el intervalo coincide con valores de referencia de Newcombe; 0, nulo y error dan tres textos distintos; `enlacePublico` rechaza Metricool, `http` y dominios parecidos; `gustosDeTabla` lee el `DUENO.md` real y avisa si cambia la forma.

### 8A · Qué funcionó

- **Archivos:** `docs/ejecucion-plan-2512/migraciones/0745_que_funciono.sql`; `src/lib/cerebro/aprendizaje/funciono-servidor.ts`; `src/app/api/cerebro/aprendizaje/route.ts`; `src/app/api/contenido/enlace/route.ts`; `src/lib/contenido/panel.ts`; `src/lib/fuente.ts`; `tests/unitarias/fuente-llegada.test.ts`; `tests/unitarias/etapa7-funciono.test.ts`; `tests/integracion/que-funciono.int.test.ts`.
- **En `fuente.ts`:** el identificador alcanza para decir «anuncio» solo si el tipo no es `post`. No se corrigen filas guardadas: la lectura ya las reclasifica. Es según la documentación de Meta; se confirma con el primer mensaje real, sin copiarlo al repositorio.
- **Prueba (integración):** casos 1 a 7 y 17 a 20 de la sección 5; el control de sumas de 3.3 en todos; con la 0745 sin aplicar, las publicadas se siguen viendo igual; qué pasa en `pg_stat_activity` después del corte a los 4 s; dos pedidos iguales a la vez abren una sola consulta; correrla dos veces; sin permiso para la clave pública; plan de consulta con 90 días y 20.000 envíos de laboratorio.

### 8B · Gustos

- **Archivos:** `docs/ejecucion-plan-2512/migraciones/0744_memoria_creativa.sql`; `src/lib/cerebro/aprendizaje/gustos-servidor.ts` y `biblioteca.ts`; `src/app/api/cerebro/aprendizaje/gustos/route.ts`; `src/components/cerebro/aprendizaje/veredicto-creativo.tsx`; `src/lib/cerebro/nucleo/armar.ts` y `contexto-servidor.ts`; `src/lib/cerebro/conocimiento-servidor.ts`; `tests/unitarias/etapa7-gustos.test.ts` y `etapa7-biblioteca.test.ts`; `tests/integracion/gustos.int.test.ts`.
- **En `conocimiento-servidor.ts`** solo suma el filtro por `fuente`, que ya existe, y conserva lo que dejó la 0723. Las columnas nuevas se leen con una consulta propia en `gustos-servidor.ts`: pedirlas en la general rompería todo lo aprendido si falta la migración. **No toca** `conocimiento.ts`.
- **Prueba:** cambiar de opinión deja uno vigente y uno archivado; doble clic en un gusto común, uno solo; dos gustos escritos a mano con títulos distintos conviven; con 80 gustos nuevos, el núcleo trae las mismas reglas que sin ellos, también la más vieja que entraba; como máximo 8 gustos, primero los que tienen motivo; un gusto de un negocio no aparece en otro; cada ruta de la biblioteca existe, se puede marcar con un gusto sin que `validarEntrada` la rechace, y ninguna se muestra; una ruta que no está en la lista se rechaza; con la 0744 sin aplicar, `leerAprendido` funciona igual.

### 8C · Propuestas

- **Archivos:** `src/lib/cerebro/aprendizaje/propuestas-servidor.ts` y `por-cargo.ts`; `src/app/api/cerebro/aprendizaje/propuestas/route.ts`; `src/lib/cerebro/informe-servidor.ts`; `tests/unitarias/etapa7-propuestas.test.ts`; `tests/integracion/propuestas-aprendizaje.int.test.ts`.
- **En el informe** agrega una llamada al final, con su propio manejo de errores.
- **Importa sin modificar** `atribuir` y `proponerAlDueno`, con `origen: "aprendizaje"` (1A). No toca `guardarDecision` ni consulta grupos de control.
- **Prueba:** casos 9 a 13; dos revisiones a la vez dejan una sola propuesta; ninguna función de envío, publicación ni versión de bot aparece entre las importaciones del lote.

### 8D · Empresa

- **Archivos:** `src/lib/empresa-autonoma/**`; `src/app/empresa/page.tsx`; `src/components/empresa/**`; `tests/unitarias/etapa8-empresa-estado.test.ts`.
- **Conserva** el recorrido, los enlaces y la forma que dejó «ingreso» (`en-preparacion.tsx`: qué va a ser, qué existe hoy, qué falta). Hoy es texto fijo: le suma la lista de 3.7 y la lectura de permisos. Aclara que la Oficina tiene un piloto que usa las líneas del panel; hoy la página dice solo que «no es esta empresa».
- **Prueba:** cada archivo citado existe; tres estados de cada permiso, con los textos del tablero de la Oficina; ningún botón que escriba; solo lecturas a la base.

### 8E · Pantallas

- **Archivos:** `src/components/cerebro/aprendizaje/que-funciono.tsx`, `tus-gustos.tsx`, `propuestas.tsx` y `lo-aprendido.tsx`; `src/components/cerebro/cerebro-vista.tsx`; `src/components/cerebro/cerebro-vivo.tsx`; `src/components/cerebro/herramientas-cerebro.tsx`; `src/app/contenido/page.tsx`; `tests/unitarias/etapa7-pantallas.test.ts`.
- **Conserva de la ola 1:** ver por negocio, corregir con motivo (`CorregirConocimiento`) y la versión del mapa.
- **En `cerebro-vista.tsx`** toca solo el bloque `aprendido`. El ancla `#aprendido` y la vieja `#herramientas` siguen abriendo esa sección.
- **En Contenido:** los dos botones y «Pegar el enlace» en publicadas; los dos botones en borradores. «Consultas» sale de la lectura nueva y, sin enlace, dice «Falta el enlace». La ruta y los filtros no cambian.
- **Estilos:** solo los componentes y colores de `cerebro/diseno-panel.md`. Ningún `.css` nuevo.
- **Un gusto se ve una vez:** «Lo que sabe» no repite los que están en «Tus gustos».
- **Prueba:** tres bloques; botones de 44 px; estados cargando, vacío, falta activar, error y viejo; `diseno-guardas` no empeora.

### 8F · Recorridos

- **Archivos:** `tests/laboratorio/recorridos/aprendizaje.cjs` y `empresa-preparacion.cjs`; `docs/ejecucion-plan-2512/etapa7/ENTREGA.md`, `INFORME.md` y `MIGRACIONES.md`.
- **Pide a quien dirige** regenerar los mapas y sumar a `cerebro/25-panel-completo.md` los tres bloques.

### Lo que se le pide a otros lotes

| A quién | Qué | Si no está |
|---|---|---|
| 1A (plano 01) | `crearPedido`, con origen `aprendizaje` y clave `patron:<huella>`: repetirla devuelve el mismo pedido. Y el `origen` en `proponerAlDueno`, para la columna de decisiones | 8C espera |
| 2J (plano 02), en segunda pasada sobre 5D | Rotular el bloque «De dónde vienen» de Resultados con «Primera campaña que recibió» | La aclaración queda solo del lado de «Qué funcionó» |
| 2J (plano 02) | Herramientas de solo lectura sobre `leerQueFunciono` y `leerGustos` | Jarvis igual los encuentra al preguntar, y recibe los que entran en el núcleo |
| 2-0 (plano 02) | Los renglones de `cerebro/aprendizaje/gustos`, `cerebro/aprendizaje/propuestas` y `contenido/enlace` en `FUERA_DEL_CATALOGO`. Sin eso falla `asistente-catalogo` | Esas tres rutas no se integran |
| 7U (plano 07) | Entregar `cerebro-vista.tsx` y `cerebro-vivo.tsx` antes de 8E | 8E espera |
| 6E (plano 06) | Esperar a 8E para tocar `contenido/page.tsx` | — |
| 06 y 07 | Sumar sus muestras aprobadas a la biblioteca | — |

## 5. Pruebas de aceptación

Con datos inventados, en el laboratorio. Condición de la etapa 7 (página 25): «Comparar contra una base, explicar la mejora y poder deshacerla. Nada externo por defecto».

| # | Caso | Resultado exigido |
|---|---|---|
| 1 | Una persona recibe A, B y C, contesta y se capta después de C, se deriva y cierra | En C: 1 consulta, 1 captado, 1 derivado y 1 cierre. En A y B: 0 de todo. La suma no supera las oportunidades cerradas |
| 2 | Recibe A, contesta; recibe B, se capta y cierra | Consulta en A; captado y cierre en B |
| 3 | Llega desde un anuncio con identificador | Directa. Desde una publicación con identificador: publicación, no anuncio |
| 4 | Misma publicación, con y sin enlace pegado | Con enlace, directa y con pieza. Sin enlace, «pieza desconocida» |
| 5 | Se carga un cierre y después se deshace | Con otro resultado cargado en ese negocio, sube a 1 y vuelve a 0. Si era el único, vuelve a «Sin medir». Se prueban los dos |
| 6 | Dos negocios con la misma persona y la misma plantilla | Cada uno ve lo suyo. Pedir el de otro da `404` |
| 7 | La base tarda o falla | «No se pudo leer», con el dato anterior y su hora si lo había. Nunca 0 |
| 8 | «No va» con motivo; mañana, «Me gusta» | Un gusto vigente. Se ve qué reemplazó. Al preguntarle a Jarvis por ese tema, responde con el nuevo y no con el viejo |
| 9 | Diferencia grande con 99 personas maduras de un lado, más 200 envíos de ayer | No propone y dice cuántas faltan |
| 10 | Dos textos comparables con diferencia clara | Una sola propuesta. Revisar de nuevo no la duplica |
| 11 | Cruz, o tilde, a esa propuesta y otra revisión | No vuelve. Si hay otro par que cumple, se propone ese |
| 12 | Tilde a una propuesta | Campañas, piezas, bots, permisos e interruptores idénticos antes y después |
| 13 | Propuesta de cargo con grupos inventados: tilde y revisar; revisar otra vez; retirar y revisar | Queda guardado en esa ejecución con la medición que vio el dueño. La segunda revisión no cambia nada. Al retirar queda vacío y anotado, y la revisión siguiente no lo repone |
| 14 | Las dos migraciones sin aplicar | Cerebro, Contenido, Jarvis y `/empresa` andan. Dice «Falta activar esta parte» |
| 15 | Las dos migraciones, dos veces, desde cero | Sin error y sin cambiar filas |
| 16 | Conteo de llamadas salientes en todos los casos | Cero |
| 17 | Una campaña de Wasender rota tres textos | Tres filas. La suma de personas es igual al total enviado |
| 18 | Un envío de Wasender sin mensaje guardado, o sin su texto base | Cuenta en «Texto desconocido». No entra en patrones |
| 19 | Recibe una campaña el lunes y el miércoles escribe desde un anuncio | 1 consulta directa en el anuncio y 0 en la campaña. Lo que siga, en el anuncio |
| 20 | Se capta 40 días después del último contacto y cierra | Captado y cierre en «Sin pieza conocida» |

**En navegador,** en computadora (1440 × 900) y celular (390 × 844 y 320 px de ancho), con mouse, táctil y teclado:

| # | Recorrido | Resultado exigido |
|---|---|---|
| 21 | Cerebro → Lo aprendido → Qué funcionó → cambiar de negocio | Cambian cifras y filas juntas. No queda nada del negocio anterior |
| 22 | Abrir una fila y volver | Se ve texto, fuente, período y certeza. Vuelve el foco a la misma fila |
| 23 | Contenido → «No va» sin motivo, después con motivo | Pide el motivo sin perder lo escrito. La pieza sigue en su estado |
| 24 | «No va» con la red cortada | Avisa que no se guardó y conserva el motivo |
| 25 | Todo al 200 % de zoom, textos largos y movimiento reducido | Sin acciones tapadas ni desplazamiento horizontal. La certeza se lee; no depende del color |
| 26 | PIN → Empresa autónoma → volver al Panel | Dice que no existe todavía. No hay acción comercial |
| 27 | Lectura de permisos caída en `/empresa` | «No se pudo leer» en cada uno, no «apagado» |
| 28 | Abrir una fila de una campaña y después Resultados | Se leen los dos textos: «la última campaña antes de responder» y «Primera campaña que recibió». El segundo lo pone 2J |
| 29 | Biblioteca en «Tus gustos» | Nombres en palabras, ninguna ruta. Cada enlace abre algo |

**Frenan la salida:** un dato de otro negocio, una cifra inventada, un cambio en bots o campañas, o cualquier llamada hacia afuera. Después de publicar se revisa a los 15 minutos y tras la primera revisión semanal.

## 6. Riesgos y vuelta atrás

| Riesgo | Cómo se evita | Vuelta atrás |
|---|---|---|
| Tomar una coincidencia por causa | Mínimos altos, mismo público, intervalo ajustado por cantidad de pares y texto que lo aclara | Retirar la propuesta con motivo |
| Que la lectura cargue la base | Solo al abrir, 90 días, tope de envíos, una lectura por vez, corte a los 4 s comprobado en la base y memoria de 5 min | Quitar el bloque de la pantalla; la función queda sin uso |
| Que un rechazo se lea como indicación | El texto lo dice completo | Retirarlo |
| Que los gustos tapen reglas del dueño | Lectura aparte, van al final y son 8 como máximo | Volver al código anterior |
| Llenar la columna de decisiones | Una propuesta abierta por negocio | Volver al código anterior; las filas quedan |
| Mezclar negocios | Filtro en la base y en la ruta, con prueba | Frena la publicación |
| Que el ranking por cargo parezca un premio automático | Solo se muestra; no reparte turnos | Retirar vacía el resultado |
| Dos cifras de campaña distintas en el panel | Cada pantalla dice qué cuenta | — |
| Título de anuncio con texto malicioso | Se muestra como texto simple y no se le pasa a ningún modelo como instrucción | — |

Volver atrás es publicar la versión anterior. Las columnas nuevas quedan vacías o sin leer; **no se borra nada**. Un gusto guardado es una fila común de lo aprendido, que el código viejo también entiende.

## 7. Decisiones del dueño

**Ninguna ahora.** La 0744 y la 0745 van en la lista común de migraciones que esperan su OK.

- **El enlace de una publicación** se puede pegar cuando se quiera medir esa pieza. Donde falte, queda «pieza desconocida». Traerlo solo depende de Metricool y no se comprobó si es gratis.
- **Para la etapa 8, no para esta:** `OBJETIVO.md` dice que la Empresa futura usa «la base del dueño» y el plan del 23/12 dice que la cartera queda separada. Se resuelve cuando se planee la Empresa. Recomendación: la base del dueño, con reserva por persona para que nunca le escriban los dos.

## 8. Qué no entra ahora

- **Motor gráfico:** no se generan imágenes, videos ni textos. Quedan listos los gustos, la biblioteca y qué funcionó.
- **Circuito automático:** nada se publica, envía, prueba ni aplica solo.
- **Bots:** ni entrenamiento, ni versiones, ni configuración. No se entrena con conversaciones.
- **Campañas y motor:** no se modifican ni se lanzan.
- Evolution, celulares, compradores automáticos y la Empresa operativa.
- La semana ficticia: solo sus requisitos.
- Repartir turnos o gasto según el ranking.
- Traer alcance y clics solos desde redes, costo por cierre y gasto de Meta.
- Medir cargos contra un grupo de control: falta que cada campaña guarde sus elegibles al salir (3.5).
- Agrupar textos parecidos como «la misma promesa»: por ahora cada texto es su propia fila.
- Rehacer redes, landings o la identidad externa de las marcas.

## 9. Objeciones descartadas

Ninguna. Los 16 puntos se comprobaron en el código, resultaron ciertos y están corregidos. Tres se resolvieron con una precisión propia:

- **Promesa de Wasender:** el problema es más amplio que la rotación. Con plantilla fija también se elige una variante al azar (`src/lib/campaigns.ts:522-524`). Por eso el texto sale siempre del mensaje, haya rotación o no.
- **Gustos en el núcleo:** además de `armar.ts` y `contexto-servidor.ts`, 8B toma `conocimiento-servidor.ts`. El tope de 60 se aplica en la consulta de `leerAprendido` (`:13`); filtrar después no devolvería las reglas que ya quedaron afuera.
- **Resultado por cargo:** convivían dos pedidos, escribirlo tras el tilde y no construir de más. Queda el paso que escribe, probado con grupos inventados, y afuera todo lo que consulta grupos de control.
