# Plano 08 · Bases del aprendizaje y mínimo de la Empresa autónoma

Etapa 7, solo las bases baratas, y lo mínimo de la 8 (plan de Codex, páginas 22, 23, 25 y 26). Base revisada: commit `cb1fc56`. Este plano **especifica**; no hay nada implementado. No se consultó la base ni producción, y no se corrieron pruebas.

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
| Captado, derivado y cierre | `opportunities`; el plano 05 la mantiene al día como espejo | **Se conserva**: única verdad |
| Piezas publicadas | `content_pieces`, `supabase/migrations/0206_etapa2_contenido_y_seo.sql:49` | **Se conserva** y se suma un enlace |
| Resultados de piezas (alcance, clics, consultas) | `content_results`, `0206…:93-102`; solo se lee en `src/lib/contenido/panel.ts:18` | **Se conserva** sin escribirla: nadie la llena, y la tabla de Contenido muestra «Sin datos» |
| Tablero por semana y rubro | `leerTablero`, `src/lib/oficina/empresa/resultados-servidor.ts:18-51` | **Se conserva**; se toma su regla «sin medir» para ventas |
| Informe de los lunes | `src/lib/cerebro/informe-servidor.ts:48` y su cron `0691` | **Se conserva** y dispara la revisión semanal de patrones |

**Cuatro cosas que hoy harían mentir a cualquier medición:**

1. **Una respuesta se anota en todas las campañas anteriores sin contestar.** `src/lib/inbound.ts:271-277` marca «respondió» en cada envío pendiente de esa persona, no solo en el último. Sumar campañas cuenta de más.
2. **El captado queda a nombre de la primera campaña.** `supabase/migrations/0105_etapa1_disparadores_oportunidad.sql:98-100` llena `campaign_id` solo si está vacío. Si la tercera campaña convenció, figura la primera.
3. **Una publicación común puede figurar como anuncio.** `src/lib/fuente.ts:86` dice «anuncio» si hay identificador, aunque el tipo sea `post`. Las pruebas de hoy solo cubren `post` sin identificador (`tests/unitarias/reglas-base-captacion.test.ts:210-212`).
4. **El enlace guardado de una pieza es el del planificador de Metricool,** no el de la publicación (`src/lib/redes/metricool.ts:120`, `src/lib/redes/programar.ts:116`). Con eso no se puede unir una consulta con su pieza.

1 y 2 se resuelven al leer, sin tocar recepción ni campañas. 3 se corrige en una condición. 4 necesita que se pegue el enlace real (3.2).

### 2.2 Gustos, propuestas y resultado por cargo

| Pieza | Dónde | Qué se hace |
|---|---|---|
| Lo aprendido, con archivo en vez de borrado | `cerebro_conocimiento` (0650), `src/lib/cerebro/conocimiento-servidor.ts:10-19` | **Se amplía**. La ola 1 (0723) le suma motivo, vigencia y alcance |
| Lo aprendido ya entra en el contexto de Jarvis, chat y Oficina | `lineasAprendido`, `src/lib/cerebro/nucleo/armar.ts:212-220` | **Se conserva**: un gusto guardado les llega sin trabajo extra |
| Tabla «Aprobado / Rechazado» | `cerebro/DUENO.md:63` | **Se conserva** como fuente y se lee de ahí; no se copia a la base |
| Decisiones con tilde o cruz, con historial | `decisiones_dueno` (0718), `src/lib/decisiones/**` | **Se reutiliza**. Una propuesta aprobada no aplica nada (`servidor.ts`, `guardarDecision`) |
| Comparación contra el grupo de control | `aprenderDelRubro`, `src/lib/cerebro/orquestador-servidor.ts:351-382`; `aprendizaje`, `src/lib/oficina/empresa/arnes.ts:435` | **Se conserva** como está |
| Resultado por cargo | La columna existe (`0712…:69-70`) y se lee (`resultados-servidor.ts:57-83`), pero nadie la escribe | **Se propone** (3.5) |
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
| Promesa | El texto que vio la persona: cuerpo de la plantilla (`whatsapp_templates.body_text`, `wasender_plantillas.cuerpo`), título del anuncio, o título de la pieza |
| Versión | La plantilla con su idioma, el anuncio con su identificador, o la pieza con su `version` |
| Canal | WhatsApp por Meta, WhatsApp por Wasender, anuncio, Instagram, Facebook o landing. **Meta y Wasender, siempre aparte** |
| Público | La base importada y si fue el primer mensaje o uno posterior. En Jurídico, además Civil o Penal |
| Consultas, captados, derivados y cierres | Las condiciones de 3.3 |

**Límite conocido:** si el texto de una plantilla cambia en Meta conservando el nombre, lo anterior no se puede reconstruir. La fila lo aclara: «Texto actual de la plantilla».

**Enlace de la publicación.** En Contenido, cada pieza publicada suma «Pegar el enlace». Acepta solo `instagram.com` y `facebook.com`, por `https`. Se guarda en una columna aparte: `url_publicada` no se toca. Sin enlace, la consulta queda en «Instagram, pieza desconocida».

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
- Tocar una fila abre el texto completo, la fuente, el período y cómo se atribuyó. **No** abre una lista de personas: para eso está Resultados, con su propia cuenta.
- En celular cada fila es una tarjeta con las cifras en renglones; sin desplazamiento horizontal.
- El negocio siempre está elegido. No hay «todos juntos».

### 3.3 Migración 0745 · `0745_que_funciono.sql`

1. `content_pieces.enlace_publico text`, vacío, con control de `https` y dominio.
2. Función `aprendizaje_que_funciono(p_rubro uuid, p_desde timestamptz, p_hasta timestamptz)`: `stable`, `search_path` vacío, ejecutable solo por la clave de servicio. Devuelve **conteos**; ningún nombre, teléfono, texto de mensaje ni identificador de persona.

Un envío o una consulta se cuenta en el período de **su** fecha; lo que pasó después se le suma aunque caiga fuera del período.

**Salidas (campañas)**

- Personas: `campaign_contacts` con `sent_at` en el período y estado `enviado`, `entregado`, `leido` o `respondio`. Fallidos y «a revisar» no entran.
- **Una respuesta pertenece al último envío anterior a ella.** Se ordenan los envíos de cada persona y cada uno llega hasta el siguiente envío o hasta 30 días, lo que pase primero. La consulta cuenta si `responded_at` cae en ese tramo; así el error 1 de 2.1 no infla nada.
- Captado: `capture_state = 'captado'` y `captured_at` en ese tramo. No se usa `opportunities.campaign_id`.
- Primer mensaje o posterior: según si esa persona ya había recibido otra campaña de ese negocio.

**Entradas**

- Consulta: `opportunities.first_source_at` en el período, con fuente distinta de `base_importada`.
- Si la persona recibió una campaña en los 30 días anteriores, cuenta en la salida y no acá. **Nadie se cuenta dos veces.**
- La referencia de Meta se toma del primer mensaje entrante de esa conversación que la tenga, por el índice que ya existe (`messages_conversation_created_idx`, `0110:19`). Si el tipo es `post`, es publicación aunque se haya guardado «anuncio».
- Se une con una pieza **solo** si la dirección, sin parámetros ni barra final, es igual a `enlace_publico`, y la pieza es de ese negocio.
- Personas alcanzadas: el último `content_results` de la pieza, o «sin medir».

**Las dos**

- Derivado: `derivation_state = 'derivado'`. Cierre: además, `post_derivation_state = 'operacion_concretada'`. Son los que haya hoy, sin límite de 30 días. Una derivación deshecha no cuenta.
- Cierres es nulo («sin medir») si en ese negocio nadie cargó nunca un resultado, igual que `leerTablero`.
- Oportunidad: la más reciente del contacto **dentro de ese negocio**.

**Rendimiento:** período máximo de 90 días; la lectura corta a los 4 segundos y dice «No se pudo leer». Se guarda cinco minutos en memoria, por negocio y período, y **nunca se guarda un error**. No se llama hasta abrir el bloque. No se crea ningún índice sobre `messages`.

Es repetible (`add column if not exists`, `create or replace`) y no modifica filas.

### 3.4 Tus gustos y biblioteca

**Cómo se carga.** En cada pieza de Contenido y en el bloque «Tus gustos» hay dos botones: «Me gusta» y «No va». Con «No va» se pide el motivo; con «Me gusta» es opcional. Guardar un gusto no publica, no archiva y no cambia el estado de la pieza, y la confirmación lo dice.

**0744 · `0744_memoria_creativa.sql`**, sobre `cerebro_conocimiento`:

| Columna | Para qué |
|---|---|
| `veredicto` (`aprobado`, `rechazado`) | Vacía en lo que no es un gusto |
| `objeto` (`diseno`, `texto`, `imagen`, `video`, `componente`, `referencia`) | Sobre qué |
| `objeto_ref` | Identificador de la pieza, ruta del repositorio o enlace |
| `objeto_version` | Qué versión miró |
| `decidido_el date` | Cuándo lo dijo, distinto de cuándo se cargó |
| `archivada_motivo` | Por qué se retiró. **Si la 0723 ya trae una columna para eso, se usa esa** y no se crea |

- Un índice único deja **un solo gusto vigente** por negocio, objeto, referencia y versión.
- Función `gusto_registrar`: en una transacción archiva el anterior («Reemplazado el 25/12») y guarda el nuevo. Repetir lo mismo devuelve el que ya está.
- **Sin la migración:** los botones dicen «Falta activar esta parte» y se siguen viendo los gustos escritos en `DUENO.md`.

**El texto se entiende solo.** Se guarda «El dueño rechazó … porque …» o «El dueño aprobó …». Así, un lector viejo que ignore la columna nueva nunca toma un rechazo como una indicación. Pasa por `validarEntrada`, que ya rechaza datos personales y claves (`src/lib/cerebro/conocimiento.ts:46`).

**Alcance:** un gusto es de un negocio. «Vale para todos» se elige a mano y nunca viene marcado.

**Lo que ya está escrito** en `DUENO.md` se muestra con la etiqueta «Escrito en tu perfil». Se cambia en ese archivo. Si la tabla cambia de forma y no se puede leer, lo dice y no muestra una lista vacía.

**Retirar:** pide motivo, lo archiva y deja de usarse. Queda en «Ver retirados».

**Biblioteca.** Es una lista en el código, `biblioteca.ts`, que apunta a lo que ya existe; no copia archivos ni es un editor.

| Grupo | Apunta a |
|---|---|
| Identidades | `src/lib/marca.ts`, `.claude/referencias/redes/marcas.md` y sus logos |
| Reglas | `cerebro/diseno-panel.md`, `.claude/referencias/redes/direccion-de-arte.md` |
| Componentes | `src/components/ui/` |
| Referencias tuyas | `docs/referencias/office-designer/`, Lit Room, Night Garden Path, Interview Scope |
| Muestras viejas | `cerebro/biblioteca/muestra-2711/`, `cerebro/biblioteca/rediseno-2211/`, marcadas «Archivo» |

Cada entrada lleva negocio o «común», fuente, fecha y estado: vigente, archivo o **sin verificar**. Interview Scope entra sin verificar: el plan aclara que el video original no se vio (página 28). Los planos 06 y 07 suman entradas cuando su muestra tenga tu OK. El feed actual de las marcas **no** entra: lo rechazó el 19/12.

### 3.5 Propuestas

**Patrones.** Una vez por semana se comparan pares de textos del mismo negocio. Solo se propone si se cumple **todo**:

1. Mismo canal, misma área, misma base y mismo toque (primer mensaje o posterior).
2. Al menos 100 personas de cada lado, todas con 30 días cumplidos desde su envío.
3. Al menos 10 captados entre los dos.
4. El intervalo de confianza del 95 % de la diferencia no toca el cero.
5. No hay otra propuesta de aprendizaje abierta en ese negocio, sea patrón o cargo, y ese par nunca fue rechazado.

Si hay varios pares, va el de más personas. Con menos datos no se propone nada: el bloque dice «Todavía no alcanza para comparar: faltan 38 personas».

El texto evita prometer: «El texto A captó más que el B (7 de cada 100 contra 2). Fueron envíos distintos, no una prueba pareja. ¿Lo probamos bien?». El tilde deja la idea «Para probar» y **no lanza nada**; la campaña la arma y la lanza el dueño. «Preparar la prueba» crea un pedido de la Oficina con las funciones del plano 01; hasta que existan, ese botón no se muestra.

**Resultado por cargo (EMP-9).**

- Se mide una ejecución solo si tiene cargo, está `ejecutada` y guarda el identificador de su campaña en `deshacer.datos.campanaId`. Las campañas del motor (`cerebro_ordenes`) no tienen cargo: quedan en «Motor del Cerebro» y no se le acreditan a nadie.
- Grupo de control: personas de las mismas bases, elegibles antes de la campaña y elegidas por `enGrupoDeControl`. Quien recibió una campaña manual en esos días sale de **los dos** grupos: el control de hoy solo protege de los envíos de la Empresa.
- Usa `atribuir` (`src/lib/oficina/empresa/resultados.ts:137`), con su mínimo de 30 por grupo.
- Con datos, aparece como propuesta. Recién con el tilde se guarda en `oficina_empresa_ejecuciones.resultado`, y solo si estaba vacío. Eso mueve el ranking que se muestra; **no** reparte turnos ni toca permisos, bots ni entrenamiento.
- **Hoy va a decir «Sin medir» en todos.** El comité solo ejecuta informes internos (`src/lib/oficina/empresa/auditoria-servidor.ts:149-151`). Es el resultado correcto.

**Cómo se guardan.** En `decisiones_dueno`, tipo `propuesta`, origen `aprendizaje`, claves `patron:<huella>` y `cargo:<ejecución>`. El detalle lleva cifras, período, certeza y fecha en menos de 600 letras. Insertar dos veces la misma clave no hace nada y **nunca pisa una decisión tomada**.

**Retirar una aprobada:** pide motivo, pasa a `rechazada`, y el historial de la tabla guarda la aprobación anterior. Si era de un cargo, vacía el `resultado` que escribió, después de anotarlo en la bitácora. No vuelve a proponerse.

**Cuándo corre:** al armarse el informe de los lunes y con el botón «Revisar ahora». La 0691 no programa el cron si falta un secreto en la base; por eso el bloque muestra «Última revisión: …» o «Nunca corrió sola». Si falla, el informe sale igual y el error queda a la vista.

### 3.6 Rutas y contratos

Todas llaman a `requireSession`, exigen `perfil` y contestan `404` si el objeto es de otro negocio.

| Ruta | Pedido | Respuesta |
|---|---|---|
| GET `/api/cerebro/aprendizaje` | `?perfil=&dias=30\|90` | `QueFunciono` |
| GET `/api/cerebro/aprendizaje/gustos` | `?perfil=&retirados=1` | `{ escritos, guardados, biblioteca }` |
| POST `/api/cerebro/aprendizaje/gustos` | `{ perfil, comun?, veredicto, objeto, ref?, version?, titulo, motivo? }` | `{ gusto, repetido }` |
| PATCH `/api/cerebro/aprendizaje/gustos` | `{ perfil, id, motivo }` | `{ ok }`: retira |
| GET `/api/cerebro/aprendizaje/propuestas` | `?perfil=` | `{ propuestas, ultimaRevision, faltaPara }` |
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
  personas: Medida; maduras: Medida;                 // con 30 días cumplidos
  consultas: number; captados: number; derivados: number; cierres: Medida;
  desde: string; hasta: string;
}
export type Falta = "falta_activar" | "error";
export type Lectura<T> = { ok: true; datos: T; leidoEn: string } | { ok: false; motivo: Falta };
export type QueFunciono = Lectura<{ filas: FilaFunciono[]; sinPieza: { consultas: number; captados: number } }>;

export interface Gusto {
  id: string | null;                                  // null: está escrito en DUENO.md
  perfil: SlugPerfil | null;                          // null: vale para todos
  veredicto: "aprobado" | "rechazado"; objeto: ObjetoGusto;
  ref: string | null; version: string | null; titulo: string; motivo: string | null;
  fuente: string; decididoEl: string | null; retirado: { en: string; motivo: string } | null;
}
export interface EntradaBiblioteca {
  id: string; grupo: "identidad" | "regla" | "componente" | "referencia" | "archivo";
  perfil: SlugPerfil | null; nombre: string; ruta: string | null; fuente: string; fecha: string | null;
  estado: "vigente" | "archivo" | "sin_verificar";
}
export interface Propuesta {
  clave: string; perfil: SlugPerfil; tipo: "patron" | "cargo"; titulo: string; detalle: string;
  estado: "pendiente" | "para_probar" | "rechazada"; creadaEl: string; decididaEl: string | null;
}
```

Funciones puras, en `reglas.ts`: `compararPar(a, b)`, `elegirPatron(filas, previas)`, `textoPropuesta(par)`, `enlacePublico(url)`, `textoGusto(gusto)`, `gustosDeTabla(md)`, `textoMedida(medida)`.

### 3.7 Página «Empresa autónoma · En preparación»

La crea el equipo «ingreso» de la ola 1, en `src/app/empresa/`. Este plano le da el contenido, en `src/lib/empresa-autonoma/estado.ts`: lista escrita a mano, con archivo que lo prueba y fecha de revisión.

**Lo primero que dice:** «Todavía no existe una Empresa separada. Lo que hoy se llama Empresa en la Oficina es un piloto que usa tus líneas, tus contactos y tus redes». Abajo, una lectura en vivo por negocio de `empresa_arnes_rubro`: «Permiso de salida del piloto: prendido, apagado o no se pudo leer». Es solo lectura. No afirma que apagarlo frene campañas ya en cola: hoy no las frena (EMP-8).

| Tema | Estado | Prueba | Qué falta |
|---|---|---|---|
| Decidir y ordenar tareas | Existe, en el piloto | `src/lib/cerebro/orquestador.ts:649` | Que decida sobre recursos propios |
| Cargos, comité y ranking | Existe, en el piloto | `0712_empresa_autonoma.sql` | Resultados medidos por cargo |
| Topes de gasto de IA | Existe | `src/lib/oficina/empresa/presupuesto.ts` | Techo de Meta y límite de pérdida |
| Informe | Parcial | `src/lib/oficina/empresa/resultados-servidor.ts:18` | Separar lo suyo de lo manual; costo por cierre |
| Frenos por negocio | Parcial | `0710_empresa_arnes.sql:30-38`; ola 1 suma botones | Que corten también lo que está en cola |
| Líneas de WhatsApp | Falta | Usa las del panel: `manos/linea-servidor.ts:53` | Líneas propias |
| Redes, marca y dominios | Falta | Usa los del panel: `manos/redes-servidor.ts:56` | Cuentas propias |
| Contactos | Falta decidir | `manos/campanas-servidor.ts:97-115` | Cómo se reserva una persona para que no le escriban los dos |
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

Ningún archivo está en dos lotes. Todos esperan la ola 1 integrada; 8D espera también la entrega de «ingreso».

| Lote | Objetivo | Depende de | Migración | Tamaño |
|---|---|---|---|---|
| 8-0 Reglas | Tipos y reglas puras | Ola 1 (`cerebro-memoria`) | — | Chico |
| 8A Qué funcionó | Lectura, enlace y fuente | 8-0 | 0745 | Mediano |
| 8B Gustos | Memoria creativa y biblioteca | 8-0 | 0744 | Mediano |
| 8C Propuestas | Patrones y resultado por cargo | 8A; ola 1 (`oficina-empresa`) | — | Mediano |
| 8D Empresa | Qué existe y qué falta | 8-0, ola 1 (`ingreso`) | — | Chico |
| 8E Pantallas | Cerebro y Contenido | 8A, 8B y 8C | — | Mediano |
| 8F Recorridos | Navegador y documentos | 8D y 8E | — | Chico |

Orden: 8-0 → 8A, 8B y 8D a la vez → 8C → 8E → 8F. No hay esperas a los planos 03, 04 y 05: busqué estos archivos en sus lotes y no figuran. Si el 05 todavía no entró, los cierres salen igual de `opportunities`.

### 8-0 · Reglas

- **Archivos:** `src/lib/cerebro/aprendizaje/tipos.ts` y `reglas.ts`; `tests/unitarias/etapa7-aprendizaje-reglas.test.ts`.
- **Antes de escribir:** mira qué columnas trajo la 0723 y si la ola 1 ya hizo una función para insertar propuestas. Deja las dos respuestas escritas arriba de `tipos.ts`.
- **Prueba:** las cinco condiciones de 3.5, cada una fallando sola; 0, nulo y error dan tres textos distintos; `enlacePublico` rechaza Metricool, `http` y dominios parecidos; `gustosDeTabla` lee el `DUENO.md` real y avisa si cambia la forma.

### 8A · Qué funcionó

- **Archivos:** `docs/ejecucion-plan-2512/migraciones/0745_que_funciono.sql`; `src/lib/cerebro/aprendizaje/funciono-servidor.ts`; `src/app/api/cerebro/aprendizaje/route.ts`; `src/app/api/contenido/enlace/route.ts`; `src/lib/fuente.ts`; `tests/unitarias/fuente-llegada.test.ts`; `tests/unitarias/etapa7-funciono.test.ts`; `tests/integracion/que-funciono.int.test.ts`.
- **En `fuente.ts`:** el identificador alcanza para decir «anuncio» solo si el tipo no es `post`. No se corrigen filas guardadas: la lectura ya las reclasifica. Es según la documentación de Meta; se confirma con el primer mensaje real, sin copiarlo al repositorio.
- **Prueba (integración):** casos 1 a 6 de la sección 5; correrla dos veces; sin permiso para la clave pública; plan de consulta con 90 días y 20.000 envíos de laboratorio.

### 8B · Gustos

- **Archivos:** `docs/ejecucion-plan-2512/migraciones/0744_memoria_creativa.sql`; `src/lib/cerebro/aprendizaje/gustos-servidor.ts` y `biblioteca.ts`; `src/app/api/cerebro/aprendizaje/gustos/route.ts`; `src/components/cerebro/aprendizaje/veredicto-creativo.tsx`; `tests/unitarias/etapa7-gustos.test.ts` y `etapa7-biblioteca.test.ts`; `tests/integracion/gustos.int.test.ts`.
- **No toca** `conocimiento.ts` ni `conocimiento-servidor.ts`. Lee las columnas nuevas con su propia consulta: pedirlas en la general rompería todo lo aprendido si falta la migración.
- **Prueba:** cambiar de opinión deja uno vigente y uno archivado; doble clic, uno solo; un gusto de un negocio no aparece en otro; cada ruta de la biblioteca existe; con la 0744 sin aplicar, `leerAprendido` funciona igual.

### 8C · Propuestas

- **Archivos:** `src/lib/cerebro/aprendizaje/propuestas-servidor.ts` y `por-cargo-servidor.ts`; `src/lib/decisiones/proponer.ts` (solo si la ola 1 no lo trae); `src/app/api/cerebro/aprendizaje/propuestas/route.ts`; `src/lib/cerebro/informe-servidor.ts`; `tests/unitarias/etapa7-propuestas.test.ts`; `tests/integracion/propuestas-aprendizaje.int.test.ts`.
- **En el informe** agrega una llamada al final, con su propio manejo de errores.
- **Importa sin modificar** `enGrupoDeControl`, `atribuir` y `areasDelRubro`.
- **Prueba:** casos 9 a 13; ninguna función de envío, publicación ni versión de bot aparece entre las importaciones del lote.

### 8D · Empresa

- **Archivos:** `src/lib/empresa-autonoma/**`; `src/app/empresa/page.tsx`; `src/components/empresa/**`; `tests/unitarias/etapa8-empresa-estado.test.ts`.
- **Conserva** el recorrido, los enlaces y la forma que dejó «ingreso»; cambia el contenido.
- **Prueba:** cada archivo citado existe; tres estados del permiso; ningún botón que escriba; solo lecturas a la base.

### 8E · Pantallas

- **Archivos:** `src/components/cerebro/aprendizaje/que-funciono.tsx`, `tus-gustos.tsx`, `propuestas.tsx` y `lo-aprendido.tsx`; `src/components/cerebro/cerebro-vista.tsx`; `src/components/cerebro/cerebro-vivo.tsx`; `src/components/cerebro/herramientas-cerebro.tsx`; `src/app/contenido/page.tsx`; `tests/unitarias/etapa7-pantallas.test.ts`.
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
| 1-0 (plano 01) | Función para crear un pedido desde una propuesta: `{ perfil, titulo, detalle, origen: "aprendizaje", clave }`. Repetir la clave devuelve el mismo pedido | «Preparar la prueba» no se muestra |
| 01, dueño del latido | Llamar `revisarPropuestas()` si pasaron 7 días de la última | Corre con el informe o a mano |
| 02 (Jarvis) | Herramientas de solo lectura sobre `leerQueFunciono` y `leerGustos`, con el negocio obligatorio | Jarvis igual recibe los gustos por lo aprendido |
| 06 y 07 | Esperar a 8E para tocar `cerebro-vista.tsx` y `contenido/page.tsx`; sumar sus muestras aprobadas a la biblioteca | — |

## 5. Pruebas de aceptación

Con datos inventados, en el laboratorio. Condición de la etapa 7 (página 25): «Comparar contra una base, explicar la mejora y poder deshacerla. Nada externo por defecto».

| # | Caso | Resultado exigido |
|---|---|---|
| 1 | Una persona recibe A, B y C y contesta después de C | Una consulta, en C. Cero en A y B |
| 2 | Recibe A, contesta; recibe B y se capta | Consulta en A, captado en B |
| 3 | Llega desde un anuncio con identificador | Directa. Desde una publicación con identificador: publicación, no anuncio |
| 4 | Misma publicación, con y sin enlace pegado | Con enlace, directa y con pieza. Sin enlace, «pieza desconocida» |
| 5 | Se carga un cierre y después se deshace | Sube a 1 y vuelve a 0. En un negocio sin resultados cargados dice «Sin medir», no 0 |
| 6 | Dos negocios con la misma persona y la misma plantilla | Cada uno ve lo suyo. Pedir el de otro da `404` |
| 7 | La base tarda o falla | «No se pudo leer», con el dato anterior y su hora si lo había. Nunca 0 |
| 8 | «No va» con motivo; mañana, «Me gusta» | Un gusto vigente. Se ve qué reemplazó. Jarvis recibe el nuevo y no el viejo |
| 9 | Diferencia grande con 99 personas de un lado | No propone y dice cuántas faltan |
| 10 | Dos textos comparables con diferencia clara | Una sola propuesta. Revisar de nuevo no la duplica |
| 11 | Cruz a esa propuesta y otra revisión | No vuelve |
| 12 | Tilde a una propuesta | Campañas, piezas, bots, permisos e interruptores idénticos antes y después |
| 13 | Tilde a un resultado por cargo, y después retirarlo | Se guarda en esa ejecución; al retirarlo queda vacío y anotado en la bitácora |
| 14 | Las dos migraciones sin aplicar | Cerebro, Contenido, Jarvis y `/empresa` andan. Dice «Falta activar esta parte» |
| 15 | Las dos migraciones, dos veces, desde cero | Sin error y sin cambiar filas |
| 16 | Conteo de llamadas salientes en todos los casos | Cero |

**En navegador,** en computadora (1440 × 900) y celular (390 × 844 y 320 px de ancho), con mouse, táctil y teclado:

| # | Recorrido | Resultado exigido |
|---|---|---|
| 17 | Cerebro → Lo aprendido → Qué funcionó → cambiar de negocio | Cambian cifras y filas juntas. No queda nada del negocio anterior |
| 18 | Abrir una fila y volver | Se ve texto, fuente, período y certeza. Vuelve el foco a la misma fila |
| 19 | Contenido → «No va» sin motivo, después con motivo | Pide el motivo sin perder lo escrito. La pieza sigue en su estado |
| 20 | «No va» con la red cortada | Avisa que no se guardó y conserva el motivo |
| 21 | Todo al 200 % de zoom, textos largos y movimiento reducido | Sin acciones tapadas ni desplazamiento horizontal. La certeza se lee; no depende del color |
| 22 | PIN → Empresa autónoma → volver al Panel | Dice que no existe todavía. No hay acción comercial |
| 23 | Lectura del permiso caída en `/empresa` | «No se pudo leer», no «apagado» |

**Frenan la salida:** un dato de otro negocio, una cifra inventada, un cambio en bots o campañas, o cualquier llamada hacia afuera. Después de publicar se revisa a los 15 minutos y tras la primera revisión semanal.

## 6. Riesgos y vuelta atrás

| Riesgo | Cómo se evita | Vuelta atrás |
|---|---|---|
| Tomar una coincidencia por causa | Mínimos altos, mismo público, intervalo y texto que lo aclara | Retirar la propuesta con motivo |
| Que la lectura cargue la base | Solo al abrir, 90 días, corte a los 4 s, memoria de 5 min | Quitar el bloque de la pantalla; la función queda sin uso |
| Que un rechazo se lea como indicación | El texto lo dice completo | Retirarlo |
| Llenar la columna de decisiones | Una propuesta abierta por negocio | Volver al código anterior; las filas quedan |
| Mezclar negocios | Filtro en la base y en la ruta, con prueba | Frena la publicación |
| Que el ranking por cargo parezca un premio automático | Solo se muestra; no reparte turnos | Retirar vacía el resultado |
| Título de anuncio con texto malicioso | Se muestra como texto simple y no se le pasa a ningún modelo como instrucción | — |

Volver atrás es publicar la versión anterior. Las columnas nuevas quedan vacías o sin leer; **no se borra nada**. Un gusto guardado es una fila común de lo aprendido, que el código viejo también entiende.

## 7. Decisiones del dueño

Ninguna frena la construcción. Aplicar cada migración sí necesita su OK, como todas.

| # | Pregunta | Recomendación | Si no contestás |
|---|---|---|---|
| 1 | ¿Las propuestas de aprendizaje van en tu columna de decisiones? | Sí, con máximo una abierta por negocio | Se hace así |
| 2 | ¿El enlace de cada publicación lo pegás vos? | Sí, solo en las que te interese medir. Traerlo solo depende de Metricool y no comprobé si es gratis | Queda «pieza desconocida» donde falte |
| 3 | La Empresa futura, ¿usa tu base o una cartera propia? `OBJETIVO.md` dice «la base del dueño» y el plan (página 23) la pone aparte | Tu base, con reserva por persona para que nunca le escriban los dos | La página lo muestra como «Falta decidir» |

## 8. Qué no entra ahora

- **Motor gráfico:** no se generan imágenes, videos ni textos. Quedan listos los gustos, la biblioteca y qué funcionó.
- **Circuito automático:** nada se publica, envía, prueba ni aplica solo.
- **Bots:** ni entrenamiento, ni versiones, ni configuración. No se entrena con conversaciones.
- **Campañas y motor:** no se modifican ni se lanzan.
- Evolution, celulares, compradores automáticos y la Empresa operativa.
- La semana ficticia: solo sus requisitos.
- Repartir turnos o gasto según el ranking.
- Traer alcance y clics solos desde redes, costo por cierre y gasto de Meta.
- Agrupar textos parecidos como «la misma promesa»: por ahora cada texto es su propia fila.
- Rehacer redes, landings o la identidad externa de las marcas.
