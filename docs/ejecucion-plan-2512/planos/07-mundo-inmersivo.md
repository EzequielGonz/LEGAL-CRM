# Plano 07 · Oficina, Edificio, ciudad y universo del Cerebro, conectados a lo que pasa de verdad

Etapa 6 del plan de Codex (páginas 20, 22, 23, 25, 26 y 28). Base revisada: rama `claude/epic-mendel-0i3lia`, commit `e3cfd94`. Este plano **especifica**; no hay nada implementado. No se consultó la base ni producción y no se abrió el navegador. Las cuentas de personas salen de correr las funciones reales con pedidos inventados.

Manda el nombre de la función o del bloque; los números de línea se van a correr. Las migraciones van en `docs/ejecucion-plan-2512/migraciones/`, no en `supabase/`, hasta que el dueño dé el OK.

## 0. En una pantalla

| Tema | Decisión |
|---|---|
| Idea | **Un solo pedido, tres formas de verlo:** la mesa simple, el plano y el edificio en 3D. Las tres leen lo mismo y abren la misma ficha |
| La regla que ordena todo | **Un pedido en curso, una persona trabajando.** Hoy un pedido enciende siete o más |
| Lo primero que se ve | «Necesito tu decisión», «Estoy trabajando» y «Listo para probar» |
| Tocar a alguien | Abre **el mismo pedido** del tablero, con la misma dirección y las mismas acciones |
| Plan de trabajo | Quién hace qué y en qué orden. Se arma solo, se compara con el anterior y lo publicás vos. Lo fijado no se mueve |
| Lo que se mueve | Solo cosas que pasaron. Lo que es ambiente no lleva número, nombre ni color de negocio |
| El 3D | Se toma como está. Recibe datos ciertos por donde ya los recibe |
| Trabajar sin 3D | Todo se hace desde la mesa. El 3D es para ubicarse y recorrer |
| Universo del Cerebro | Cada una de las 27 conexiones dice qué une, de dónde sale y cuándo se actualizó |
| Actividad comercial | Nunca se simula. Abrir, mirar o publicar un plan no manda mensajes ni gasta |
| Base | Migraciones 0742 (plan) y 0743 (dependencias). Sin ellas se ve todo; no se publica el plan |

## 1. Objetivo, en palabras del dueño

- «Que funcione solo… sino es pura decoración» (orden 21). «Oficina 3D y animación del Cerebro: me encantan pero no es funcional.»
- «ANTES PODIAS ENTRAR, CAMINAR, BAJARON DEMASIADA CALIDAD EN TODO.» «El poder recorrer, hablar con los agentes… y bien renderizado.»
- «Que los agentes tengan un plan, haya más funciones dentro de la oficina y edificio… haya realmente un plan de trabajo y no sea tan simple.»
- «No lo repliques, como está ahora está bien, hay que seguir mejorando.»
- Muchísimos agentes, muy específicos. La Oficina y el Edificio son el mismo mundo.

## 2. Qué existe hoy

### Lo que rompe la verdad

| Problema | Dónde | Efecto |
|---|---|---|
| **La persona lleva el título de la tarea, no su identificador** | `AgenteTorre.tarea` y `AgenteEmpresa.tarea` (`src/lib/oficina/torre.ts`, `edificio-datos.ts`) | Tocarla no puede abrir el pedido. El motor sí trae el identificador (`enTarea.id`) y el puente lo tira (`estadoEdificioDesdeMotor`) |
| **Un pedido enciende a muchos** | `puestosOcupados` devuelve `trabajando * 2` (`sectores.ts`); `estadoSector` lo cuenta en cada área de su ruta; `tamanoEquipo` suma ayudantes que copian el estado | Con un solo pedido de Ingeniería en curso se ven **7 personas trabajando en 4 puestos**; con una ruta de tres áreas, 17 en 8 |
| **El título puede ser de otro pedido** | `puestosDeSector` toma el primero entre los en curso **y los pendientes** | Alguien «trabaja» en algo que nadie tomó |
| **«Última entrega» es del sector** | `ultimaEntrega` (`torre.ts`) | La misma entrega figura como propia en todos los puestos de esa área |
| **Un pedido trabado deja a su agente «Libre»** | `armarEstadoEmpresa` (`empresa/tipos.ts`) no mira `trabada` | El bloqueo no se ve en el piso |
| **El motor queda congelado** | `Oficina` (`src/components/cerebro/oficina.tsx`) refresca tareas, no `empresa` | El tablero avanza y el edificio no |
| **Tus decisiones están en dos lugares** | Los permisos de código, en un bloque aparte (`PermisosCodigo`); el resto, en el cajón «Informe» y en el tablero | No hay una lista única de lo que depende de vos |
| **Un informe ya resuelto por el comité sigue abierto** | Al aprobarse solo cambia `oficina_empresa_ejecuciones`; la tarea queda `entregada` y la fila, `lista` (`auditoria-servidor.ts`) | Figura «en auditoría» para siempre |
| **Con muchos pedidos se pierden los nuevos** | `leerOficina` trae 80 abiertos, del más viejo al más nuevo | Del 81 en adelante no se ven, sin aviso |
| **173 de los 201 cargos nunca reciben trabajo** | `estadoTorre`: todo cargo con `delMotor` falso va siempre `en_pausa` | Son decorado con nombre |

### Lo demás

| Qué | Dónde | Qué se hace |
|---|---|---|
| Dos fuentes de trabajo: pedidos de la Bandeja y tareas del turno | `bandeja_claude` y `oficina_empresa_tareas`, unidas por `bandeja_id`: **desde que se asigna** si el turno adoptó un pedido, o al entregar si nació en el turno | **Se conservan.** Se leen juntas (3.1) |
| Escena 3D de Codex: costanera, Torre de ocho pisos y Oficina de apoyo | `torre-3d.tsx`, `ciudad-3d.tsx` y compañía | **Se toma como está** |
| Escena alimentada por `planta.personas` y `planta.mesas`, y un aviso al tocar | `plantaDePiso`, `conDespachos`, `alElegirPersona` | **Es el enchufe.** Paseos, reunión y festejo, en cambio, se calculan adentro (`Personas`, `torre-3d.tsx`) y pasan a llegar como dato |
| Plano con todos los puestos, buscador y filtros | `TorrePlano`, `buscarPuestos` | **Se conserva** y suma el pedido |
| Tarjeta de tarea con todas sus acciones | `TarjetaTarea` (`tarea-oficina.tsx`) y `/api/oficina/[id]` | **Se conserva**: es el interior de la ficha |
| 201 cargos con sala, jefe y rol del motor | `src/lib/oficina/empresa/cargos.ts` | **Se conserva** y se conecta (3.4) |
| Gente que pasea y se reúne sin motivo | `paseosDelPiso` y `reunionDelPiso` (`torre-vida.ts`) | **Se reconstruye** con hechos (3.6) |
| Caminata con límites de una planta anterior | `LIMITE_PASEO` (x de −21 a 21) contra `PLANTA` (−27 a 15) | **Se corrige**: hoy no se llega caminando a la sala vidriada ni a la bitácora |
| Siete componentes 3D que no abre ninguna pantalla | `cerebro/oficina-{visual,3d,diorama,edificio-3d,edificio-css,reel-3d,sectores}.tsx`; también `oficina/edificio-oficina.tsx` y `edificio-pisos-3d.tsx`, de los que solo se usa un tipo | **Se archivan** (7H) |
| Dirección con `?sector=`, `?mesa=` y `?calidad=` | `src/app/oficina/page.tsx`, `TorreOficina` | **Siguen andando**; se suman las nuevas |
| Universo: 18 astros, con lista accesible y pausa fuera de vista | `universo-cerebro.tsx`, `universo-escena.tsx` | **Se conserva** |
| Conexiones con solo dos extremos | `Arista {a, b, tipo, ordenes}` (`universo-red.ts`) | **Se amplía** (3.7) |
| Una lectura que falla a medias borra datos buenos | `lecturaCaida` (`universo-cerebro.tsx`) | **Se corrige** |
| Varias partes de `/cerebro` sin estilo desde que se archivó `centro.css` | `cz-salud*`, `cz-arreglo`, `cz-mapa-*`, `cz-informes`, `cz-escritorios`, `cz-tareas`, `cz-propuestas`, `cz-barras`, `cz-barrios`, `cz-board--4`, `cz-task__acc` | **Se corrige** (7U) |

## 3. La solución

### 3.1 Un solo pedido

`armarMundo` es una función pura: recibe los pedidos de la Bandeja, las tareas del turno, sus ejecuciones y votos, y el plan, y devuelve pedidos y personas. `estadoEmpresa()` no alcanza: no trae el rol, `bandeja_id` ni los votos. Los lee 7B (abajo). **Mesa, plano, 3D y tablero usan solo eso.**

```ts
// src/lib/oficina/mundo/contratos.ts
import type { ClavePedido } from "@/lib/oficina/pedido";          // lo define 1-0
import type { BandejaOficina } from "@/lib/oficina/bandejas";     // lo define 1-0
export type Senal = "trabajando" | "revisando" | "decision" | "probar" | "trabado" | "libre" | "sin_datos";
export interface PedidoMundo {
  clave: ClavePedido; alias: ClavePedido[]; titulo: string;
  negocio: SlugPerfil | "varios" | "panel"; departamento: Departamento; piso: PisoTorreId;
  bandeja: BandejaOficina; senal: Senal; paso: string;                  // «Lo está revisando Control de calidad»
  bloqueo: string | null;                                        // por qué no avanza, con sus palabras
  entrega: { texto: string; enlaces: string[]; at: string } | null;
  puesto: string | null; fijada: boolean; dependeDe: ClavePedido[];
  desde: string; actualizado: string;
}
export interface PersonaMundo { puesto: string; pedidos: ClavePedido[]; haciendo: ClavePedido | null; senal: Senal }
export interface Mundo { pedidos: PedidoMundo[]; personas: Map<string, PersonaMundo>; leido: { bandeja: boolean; empresa: boolean; comite: boolean; plan: boolean }; sinMostrar: number; hora: string }
export function armarMundo(e: EntradaMundo): Mundo;
export function resolverClave(m: Mundo, clave: string): PedidoMundo | null;   // acepta alias
```

- `EstadoAgente` (cuatro valores) no distingue trabado, decisión, para probar ni libre: por eso `Senal`. Llega también a `PersonaTorre` y a `planta.mesas`.
- **No hay duplicados.** Una tarea del turno con `bandeja_id` y su fila de la Bandeja son **un** pedido, en cualquier estado, con clave `b-…`; su `e-…` queda como alias y un enlace viejo sigue abriendo.
- **Quién manda si las dos dicen algo distinto:** la tarea del turno mientras no esté `entregada`; desde ahí, la ejecución del comité.
- **Si el comité pide corregir,** la tarea vuelve a la cola y al reentregar nace otra fila en la Bandeja. El informe «Empresa · …» al que ya no apunta ninguna tarea ni ejecución es una **versión anterior**: va a «Terminado» con ese nombre y no cuenta.
- **La clave, la regla de bandejas y la ficha son del 01** (1-0 y 1H). Acá se importan: no se definen de nuevo. `leerClave` entiende una dirección sin prefijo como `b-`.

**En qué bandeja cae cada cosa.** La única regla es `bandejaDe` y la única cuenta, `cuentaDeBandejas` (`src/lib/oficina/bandejas.ts`, lote 1-0). `mundo/estado.ts` llama a `bandejaDe` y agrega lo que la mesa necesita: la señal, el paso y el cartel. Si la tabla y `bandejaDe` difieren, manda `bandejaDe`:

| Bandeja | Pedidos de la Bandeja | Tareas del turno |
|---|---|---|
| **Necesito tu decisión** | `espera_permiso`; `lista` sin decisión que `puedeAprobar` acepta | — |
| **Listo para probar** | Lo mismo que `lista`, si además trae un enlace para abrir | — |
| **Estoy trabajando** | `en_curso` · con cartel «Trabado», `en_espera` · con «Espera revisión», `lista` que falta repasar | `produciendo`, `revisando` · con «Trabado», `trabada` · con «El comité está votando», `entregada` con ejecución `en_auditoria` |
| **En la fila** | `pendiente` | `en_cola` |
| **Terminado** | `aprobada`, con «falta aplicar» si pedía un cambio; descartada | Ejecución `aprobada_auditoria` («espera a su mano», o qué la frenó), `ejecutada`, `deshecha` o `archivada`; tarea `archivada` |

- **Solo `en_curso`, `produciendo` y `revisando` prenden una pantalla.** Lo demás se lista con su cartel y no pone a nadie a teclear.
- «En la fila» dice desde cuándo y si alguien lo tiene pedido: «Nadie lo tomó todavía» o «Pedido a Gemini, sin empezar».
- Un pedido trabado va **primero** en su bandeja, con el motivo. No se muestra como decisión tuya: hoy `en_espera` es casi siempre una falla técnica.
- «Listo para probar» exige un enlace. Sin nada para abrir, es «Necesito tu decisión».
- Si no se pudo leer el comité (o falta la 0712), el informe dice «Sin datos del comité». No se supone que aprobó.

### 3.2 Quién trabaja en cada pedido

| Pedido | Persona |
|---|---|
| Del turno, produciendo o revisando | El rol que produce o el que revisa. **El plan no lo pisa** |
| De la Bandeja, en curso | El puesto responsable del área donde está (tabla de abajo) |
| En la fila, con lugar en el plan publicado | La persona del plan, sin prender su pantalla |
| Trabado | Quien lo tenía, con el cartel |
| Espera tu decisión, listo para probar o en votación | El responsable de la última área que lo trabajó, sin contar Dirección, con su señal. Así la lámpara se enciende en la mesa de ese negocio o área, como pide el 06 |
| Permiso de código | `lider-tecnico`, con la lámpara |
| Sin área reconocible | Recepción, en la planta baja |

**El recorrido no sirve para elegir la persona:** su campo `agente` es texto libre («Gemini», «Juez de la arena») y no nombra un puesto. Se muestra tal cual en la ficha. Por eso cada área tiene un responsable fijo:

| Área | Responsable |
|---|---|
| Dirección | `director` |
| Análisis | `analista-datos` |
| Redes | `jefe-redes` |
| Diseño | `director-arte` |
| SEO | `seo-tecnico` |
| Ingeniería | `lider-tecnico` |
| Bots | `bot-vita`, `bot-marketing`, `bot-coberturas` o `bot-autos`, según el negocio; sin negocio, `gerente-bots` |
| Asistente | `asistente:parte`, en la planta baja |

**El área donde está** es la del último paso anotado, si el pedido está en curso. No se usa `escritorioActual`: Gemini anota su paso **al arrancar**, y esa función ya salta al área siguiente.

- **Una persona por pedido, siempre la misma mientras no cambie el dato.** `puestosOcupados` y la copia de estado de los ayudantes dejan de usarse para mostrar trabajo.
- Quien tiene varios muestra el que está en curso y «y 2 más».
- **Los ayudantes «Equipo de X» se retiran:** eran copias. El edificio pasa de 269 cuerpos a 228 puestos con nombre, y ninguno repetido.
- **Libre es libre.** Se ve sentado, con la pantalla apagada y sin teclear. Si no se pudo leer, dice «Sin datos», no «Libre».
- **Última entrega:** solo la propia. Si no hay, «Todavía no entregó nada».

**Señales, iguales en los tres dibujos:**

| Señal | Significa | En la mesa y el plano |
|---|---|---|
| Pantalla prendida | Tiene un pedido en curso | «Trabajando en…» |
| **Lámpara encendida** | Depende de vos (la del plano 06, no se usa para otra cosa) | «Necesita tu decisión» |
| Carpeta apoyada en la bandeja | Listo para probar | «Listo para probar» |
| Cartel de pausa sobre el escritorio | Trabado | «Trabado: » y el motivo |
| Canto de la carpeta | De qué negocio es | Sello y nombre |

### 3.3 La pantalla

En computadora, la mesa a la izquierda y el edificio a la derecha. Al abrir un pedido, la ficha ocupa el lugar de la mesa: **el edificio queda a la vista, en el mismo punto.**

```
┌ Oficina ── [Todos los negocios ▾] [Buscar pedido, persona o área] ─── [Pedir algo] ┐
├──────────────────────────────┬─────────────────────────────────────────────────────┤
│ NECESITO TU DECISIÓN  2      │                                                     │
│  Guiones de la semana        │              Edificio, en el piso donde estabas     │
│  Kocos Marketing · desde 9:10│                                                     │
│ ESTOY TRABAJANDO  3          │   (persona con lámpara encendida = «tu decisión»)   │
│  ⏸ Trabado: sin crédito…     │                                                     │
│  Botón de citas en Hoy       │                                                     │
│ LISTO PARA PROBAR  1         │  [Pisos] [Plano] [Salir a la costanera]             │
│ En la fila  4 ▸  Terminado ▸ │                                                     │
├──────────────────────────────┴─────────────────────────────────────────────────────┤
│ Mesa · Plan de trabajo · Tablero completo · Empresa y bitácora                     │
└────────────────────────────────────────────────────────────────────────────────────┘
```

- **Orden de carga:** la mesa sale con la página. El 3D se pide después de lo útil y nunca la mueve de lugar.
- **En el celular** está la mesa, y «Ver el edificio» abre la escena a pantalla completa. Volver deja en el mismo renglón.
- **En Productivo** (plano 06) el edificio arranca como plano; en Inmersivo, en 3D. Lo que elegís queda guardado en ese equipo.
- **Barras y menú:** la página usa `marco-general` del plano 03.
- El bloque `PermisosCodigo` ya lo sacó 1H, que muestra esos pedidos en «Necesito tu decisión». La mesa los conserva ahí.
- «Pedir algo» es la única acción principal. Los interruptores y permisos pasan a «Empresa y bitácora», donde ya están los demás.

**La ficha del pedido** es `FichaPedido`, de 1H, y se monta una sola vez (`HostPedido`). Este plano le suma, en sus dos lugares libres (`arriba` y `abajo`), «Ver en el edificio» y «De qué depende». La abren la mesa, el tablero, una persona en 3D, un renglón del plano, el buscador, el plan y Jarvis.

| Parte | Qué dice |
|---|---|
| Arriba | Título, negocio, bandeja, desde cuándo y **la próxima acción**, con su botón |
| Si está trabado | El motivo y qué se puede hacer |
| Quién | La persona, con «Ver en el edificio», que te lleva a su piso y la marca |
| Entrega | Texto y enlaces |
| De qué depende | Los pedidos que espera y los que lo esperan, cada uno con su estado |
| **Detalle** (cerrado) | Modelos usados, archivos o rama, consumo, recorrido y respuestas que compitieron. Lo que no está anotado dice «sin dato» |

Por dentro usa las acciones que ya existen: decidir, pedir cambios, descartar con motivo, «Que lo haga…», aprobar un pedido de código con su propuesta a la vista (`PropuestaCodigo` y `PATCH /api/bandeja-claude/[id]`) y deshacer un informe. **No se agrega ninguna puerta nueva para ejecutar.**

**Direcciones.** `/oficina?pedido=b-…` abre la ficha; `&piso=redes`, `&vista=mesa|plano|3d` y `&negocio=juridico` completan. Atrás cierra la ficha y deja piso, cámara, bandeja y renglón como estaban. Un pedido que ya no existe dice «No encontré ese pedido» y ofrece la mesa.

**Un negocio a la vez.** Con `negocio=`, mesa, plano, edificio, plan y buscador muestran solo lo suyo. **Filtra el servidor, no la pantalla.** Si el pedido de la dirección es de otro negocio no se abre: «Es de otro negocio», con salida a la vista general. Los enlaces desde el panel de un negocio siempre lo llevan. Lo que es de todo el panel o de varios se ve solo en la vista general, con su etiqueta.

### 3.4 Los departamentos

Nueve, con los 201 cargos que ya existen. Es un dato calculado (`departamentoDe(cargo)`): **no cambia el organigrama, los pisos ni la base.**

| Departamento | Cargos | Salas que lo forman | Trabajo real que recibe |
|---|---|---|---|
| Dirección | 6 | Directorio | Lo que llega sin dueño y lo que hay que ordenar |
| Desarrollo | 5 | Panel | Pedidos de código |
| Control de calidad | 24 | Comité, Riesgo y Chequeos | Todo lo que espera revisión |
| Diseño | 3 | Diseño | Pantallas y estética |
| Comercial | 68 | Captación, Campañas, las cuatro gerencias y los clasificadores de consultas | Propuestas por negocio. **No envía: propone** |
| Marketing | 46 | Redes, Viralidad y SEO | Piezas, guiones y landings, en borrador |
| Investigación | 18 | Datos, Preparación y Resúmenes | Análisis e informes |
| Infraestructura | 10 | Archivo y la parte técnica del Panel | Fallas y salud del panel |
| Administración de IA | 21 | Bots | Evaluación y consumo. **No cambia versiones** (orden 32) |

Las excepciones, por cargo (todo lo demás sigue a su sala; los de una gerencia, como `redes-vita` o `bot-vita`, son de Comercial):

| Va a | Cargos |
|---|---|
| Dirección | `clasificador-pedidos` |
| Desarrollo | `jefe-tecnologia` |
| Control de calidad | `control-calidad`, `qa`, `accesibilidad`, `recepcion-comite`, `resumidor-actas` |
| Comercial | `jefe-captacion`, `preparador-campanas`, `archivista-plantillas` |
| Marketing | `jefe-marca`, `preparador-redes`, `preparador-seo`, `archivista-piezas` |
| Investigación | `competencia`, `investigador-tendencias`, `investigador-diseno` |
| Infraestructura | `base-datos`, `seguridad`, `guardia-errores`, `publicador`, `rendimiento`, `control-claves`, `clasificador-errores`, `resumidor-errores` |
| Administración de IA | `control-topes`, `chequeo-topes`, `analista-costos`, `preparador-costos`, `preparador-bots`, `preparador-casos-bots` |

- Un departamento sin pedidos dice «Sin pedidos ahora». No se le inventa tarea.
- **Cómo cobran vida los 173 cargos:** el plan asigna cada pedido de la fila a un cargo concreto. Cada uno ya sabe con qué rol del motor trabaja (`rolMotor`).
- Una prueba exige que los 201 cargos tengan departamento, y que uno nuevo sin departamento falle.

**El sector de cada negocio.** En Captación ya hay una isla por negocio (`ISLAS_CAPTACION`). Cada una toma la mesa, la luz y la señal de trabajo del plano 06 (3.7), en el orden VITA, Marketing, Compara y Automotores. En los demás pisos, el negocio se ve en el canto de la carpeta.

### 3.5 El plan de trabajo

De Office Designer se toma el armado de equipos, los puestos fijados, el borrador al lado del vigente y la publicación. **No** los muebles.

**Qué es un plan:** para cada pedido abierto, quién lo hace, en qué orden y si está fijado. **No es** un permiso: publicar no arranca nada, no gasta y no envía. Eso sigue en los controles del 01.

| Paso | Qué hacés | Qué pasa |
|---|---|---|
| Armar | «Armar el plan», con un pedido corto opcional: «primero VITA» | Sale un **borrador**. Es cálculo del panel, sin IA |
| Comparar | Mirás vigente y borrador | Cinco grupos: entran, salen, cambian de persona, cambian de lugar, siguen igual. Primero lo que cambia |
| Ajustar | Mover, reasignar o **fijar** | Con arrastre o con «Subir», «Bajar» y «Pasar a…». Deshacer, sin límite mientras es borrador |
| Publicar | Un toque y su confirmación | Pasa a vigente; el anterior queda archivado |
| Volver | «Usar este otra vez» sobre uno archivado | Se crea una versión nueva igual a esa. Nada se pisa |

**Cómo arma `armarPlan`** (pura, y con el mismo pedido da siempre el mismo resultado):

1. Lo **fijado** y lo que **está en curso** no se mueven.
2. Orden, el mismo de `leerCola` (`empresa/servidor.ts`): negocio (VITA, Marketing, Compara y Automotores a la par, panel; una falla grave del panel va primera), gravedad y antigüedad. Un pedido de la Bandeja vale gravedad 2, como cuando el turno lo adopta.
3. Un pedido va después de los que espera. Si dos se esperan entre sí, lo dice y no los ordena.
4. Persona: del departamento, primero la de ese negocio y después la menos cargada. **Nunca** alguien de otro negocio.
5. Hasta tres pedidos por persona. Lo que no entra queda en «Sin lugar», a la vista.
6. Quien produce no revisa lo suyo.

**Es un solo plan para toda la Oficina.** Con un negocio elegido se ve filtrado y se puede ajustar lo suyo; publicar se hace desde la vista general, donde se ve completo.

**Traspaso:** al pasar un pedido se ve qué deja uno y qué suma el otro, y si había algo empezado. Un pedido en curso no se pasa desde acá: primero se pausa, con el relevo del 01.

**«Preguntale al plan»** abre Jarvis con `{ tipo: "plan", id }` (plano 02). Jarvis explica. Para cambiar algo, abre «Armar el plan» con el pedido ya escrito: **no guarda borradores**, eso lo hacés vos.

**Dependencias.** En la ficha, «Espera a…» busca otro pedido y pide un motivo; «Ya no espera» la anula. Se ve en los dos. Un círculo no se guarda: dice cuál lo cierra.

**Contrato con el turno.** Hoy la cola se ordena en `leerCola` (`empresa/servidor.ts`) y la tanda toma el más viejo (`gemini-tanda/route.ts`). Son archivos del 01, que lee `ordenDelPlan()` desde el principio (1C y 1F). La función vive en `src/lib/oficina/orden.ts`: 1-0 la crea contestando `null` y 7P la completa con `{ version, claves, esperan }`; los pedidos cuya dependencia no terminó van en `esperan`. **Mientras conteste `null`, la pantalla lo dice:** «El turno automático todavía no usa este orden». Si no, el plan sería otro adorno.

**Desde la preview no se publica un orden real.** La ruta de publicar usa `respuestaDiferidoFrenado` (`src/lib/entorno/`).

**Base.**

| Migración | Tabla | Columnas que importan |
|---|---|---|
| 0742 | `oficina_planes` | `version` única, `estado` (`borrador`, `publicado`, `archivado`), `pedido_corto`, `basado_en`, `creado_por`, `publicado_at`, `archivado_at`. **Índice único: un solo publicado** |
| 0742 | `oficina_plan_items` | `plan_id`, `bandeja_id` **o** `tarea_id` (uno solo, con control), `puesto`, `orden`, `fijada`, `nota`, `quitado_at`. **Dos índices únicos parciales**, uno por columna, entre los no quitados |
| 0743 | `oficina_dependencias` | Los mismos dos campos para el que espera y para el esperado, `motivo`, `quien`, `created_at`, `anulada_at`. Sin dependencia de sí mismo y sin repetidas vigentes |

- **Al guardar se usa la clave `b-` si existe,** y al leer se resuelven los alias: un pedido que pasa de `e-` a `b-` no se pierde ni entra dos veces.
- **Quitar un renglón o deshacer** marca `quitado_at`; no borra. Los renglones de un plan publicado o archivado no se cambian: lo impide la base.
- `publicar_plan_oficina(plan, vigente_que_vi)`: con traba, archiva el vigente y publica el nuevo en un solo paso. `vigente_que_vi` va vacío la primera vez. Si otro publicó antes, o choca el índice único, no publica y devuelve 409: «El plan cambió mientras lo mirabas». Solo la ejecuta el servidor (`revoke` a `public`, `anon` y `authenticated`).
- Las tres tablas con RLS, sin permisos para `anon` ni `authenticated`, sin borrados (el mismo disparador que `oficina_empresa_*`), repetibles y sin datos personales: `nota` y `motivo` pasan por `pareceDatoPersonal`.
- **Sin 0742:** se ve «Orden sugerido para hoy», calculado en el momento, y «Publicar» explica qué falta. **Sin 0743:** «De qué depende» no aparece.

### 3.6 Edificio y ciudad

**La escena no se rediseña.** Entran `planta` y `hechos`, sale `alElegirPersona`. Cambia lo que se le manda:

| La escena recibe | Hoy | Con el plano |
|---|---|---|
| Personas | Titular más copias | Una por puesto, con `pedido` y `negocio` |
| Al tocar a alguien | Su ficha, sin el pedido | Si tiene pedido, **el pedido**; «Hablar con…» queda adentro. Si está libre, su ficha de siempre |
| Escritorio | Color por estado | Pantalla, lámpara, carpeta y cartel (3.2) |
| Ventanas de la Torre y la Oficina, desde afuera | Fracción fija | Una planta se ilumina si ahí hay un pedido en curso; el resto, tenue y parejo |
| Edificios de enfrente, agua, faroles | Ambiente | Igual: son ciudad, no datos |

**Lo que se mueve cuenta algo que pasó:**

| Movimiento | Lo dispara |
|---|---|
| Alguien lleva una carpeta de un escritorio a otro | El pedido cambió de persona entre dos lecturas |
| Alguien deja la carpeta en la bandeja de Dirección | Se entregó |
| Reunión en la sala vidriada | El comité tiene una votación abierta (`oficina_empresa_ejecuciones` en `en_auditoria`), con quienes votan |
| Alguien se levanta por un café | Está **libre**. Hasta seis por piso, en tandas y con pausas quietas |
| Festejo | Una entrega tuya aprobada. Una vez, no en bucle |

- Sale de `eventosDeMundo(antes, después)`: cada hecho una sola vez, hasta tres a la vez; el resto pasa sin animación. Compara por alias: pasar de `e-` a `b-` no es un pedido nuevo. La primera lectura no dispara nada.
- **Los pasillos quedan fijos.** `conDespachos` ubica los despachos según quién podría pasear. Si dependiera de quién está libre, se moverían solos. `paseosPosibles` (por puesto, siempre igual) reserva el paso, y `paseosDelPiso` elige entre esos a los libres. Sin ayudantes, los despachos de Redes y Dirección cambian una vez: una prueba fija el resultado.
- **Ambiente permitido:** agua, luces de la calle, respiración y autos. No lleva cifras, nombres ni color de negocio, y no aparece en la mesa.
- **Personas y vehículos con apoyo:** pies y ruedas en el piso, un solo recorrido sin atravesar nada, velocidad constante, giro antes de avanzar y la misma escala. Los autos hoy están estacionados: si Codex les da movimiento, van por la calle y nunca adentro.
- **Hablar con quien se ve:** «E» y la etiqueta usan el escritorio, no el cuerpo. Pasan a leer la posición real.
- **Caminar:** `caminar` (`torre.ts`) le pasa el límite de `PLANTA` a `moverConChoques`. `recorrido.ts` no puede importarlo: sería un círculo. Una prueba camina hasta cada puesto, la sala vidriada y la bitácora.
- **Noche en el jardín:** luz cálida adentro, vegetación nocturna y profundidad por planos, como ya está. La luz nunca pasa por encima de un texto ni compite con la lámpara de «tu decisión».

**La misma tarea, sin 3D:**

| En el edificio | En la mesa o el plano |
|---|---|
| Ir a un piso | Filtrar por piso o departamento |
| Tocar a una persona | Abrir su renglón: el mismo pedido |
| Bitácora, directorio, tablero de ventas | «Empresa y bitácora» y el resumen de cada piso |
| Bandeja de Dirección | «Necesito tu decisión» |
| Ver quién se reúne | «El comité está votando», en el pedido |
| Guías de la plaza | Las mismas tres acciones, en «Pedir algo» |

**Rendimiento.** Hay cuidados buenos que se conservan: calidad según el equipo, sin dibujar fuera de vista, paso al plano si se pierde el gráfico. Falta:

| Hoy | Queda |
|---|---|
| Dibuja sin parar, aunque nada se mueva | **Sigue** (`always`) mientras alguien camina, teclea a la vista, se mueve la cámara o hay un hecho. **Descansa** (`demand`) después de cinco segundos sin nada de eso; cada control, tecla y carga pide un cuadro (`invalidate`) |
| Las sombras se rehacen en cada cuadro | Se rehacen al cambiar de piso o si algo se movió |
| Con la ficha abierta sigue a pleno | Descansa, y atenuado |
| Si el equipo no da en la calidad más baja, sigue igual | Pasa al plano, avisa en un renglón y ofrece «Volver al 3D». Se mide **solo mientras sigue**: en descanso hay pocos cuadros a propósito |
| Si se congela, no hay aviso | Se pidió un cuadro y no llegó en cuatro segundos: plano, con el mismo pedido abierto. Descansar no cuenta como congelado |
| La reunión se mueve con «reducir movimiento» | Todo quieto. Los cambios se ven sin recorrido |

- **Objetivos:** 60 cuadros por segundo en la PC del dueño y 30 estables en el modo liviano; toque, 100 a 160 ms; paneles, 180 a 260; vuelo, hasta 450 y siempre interrumpible.
- **Peso:** los modelos suman 2,0 MB. No se agrega más de 0,3 MB, y nada se baja antes de que la mesa se pueda usar.
- **7-0 mide primero** cuadros, memoria y llamadas de dibujo. El límite es «no peor que esa medición». Ninguno de estos números está medido todavía.

### 3.7 El universo del Cerebro

Quedan los 18 astros, su lugar y su estilo. **Lo que cambia son las líneas.** Tocar una, o elegirla en la lista, abre su explicación:

```
Arnés  →  Campañas
Qué une:      cada envío propuesto pasa por acá antes de salir.
De dónde sale: registro de acciones del arnés.
Actualizado:  hoy 14:20 · 12 permitidas y 3 frenadas en 7 días.
              [Ver las últimas]
```

```ts
// src/lib/cerebro/universo-conexiones.ts
export interface FichaConexion { clave: string; a: Nodo; b: Nodo; une: string; clase: "datos" | "regla"; fuente: string;
  actualizada: string | null; motivoSinFecha: string | null; detalle: string | null; ordenes: string[] }
export function fichasDeConexiones(u: Universo, fechas: FechasConexion): FichaConexion[];
```

| Conexiones (27 fijas) | Qué une | De dónde sale la fecha |
|---|---|---|
| Núcleo con Memoria | Lo aprendido entra en cada decisión | Última entrada vigente de `cerebro_conocimiento` |
| Núcleo con Mapa | Dónde está cada pantalla y cada archivo | Fecha del mapa. La versión indexada hoy no se guarda: si `cerebro-memoria` la suma, se muestra; si no, «sin versión» |
| Núcleo con Bitácora | Lo que hizo cada pieza vuelve como contexto | Última anotación |
| Núcleo con Arnés | Ninguna orden sale sin su permiso | Último cambio de un interruptor (`updated_at`, que ya se lee y no se muestra) |
| Núcleo con Directorio | Las órdenes grandes se votan | `created_at` del último voto (hay que sumarlo a la lectura) |
| Directorio con Arnés | Dos votos no alcanzan sin el permiso | **Es una regla del programa:** sin fecha, y dice por qué |
| Memoria y Mapa con Jarvis, Claude, Oficina y Empresa (8) | Qué recibe cada uno al empezar | La de Memoria o Mapa. **Cada consulta no se registra, y se aclara** |
| Arnés con Campañas, Plantillas, Redes y Bot (4) | Cada acción pasa o se frena | Última acción de esa mano |
| Arnés con cada negocio (4) | El interruptor de ese negocio | Su `updated_at` |
| Bot con cada negocio (4) | Qué versión atiende | `desde` de `bot_knowledge_assignment` (hay que sumarlo a la lectura) |
| Oficina con Empresa | Los informes del turno llegan a la Bandeja | `entregada_at` más nueva |

Las que nacen de órdenes dicen cuántas, de qué período, cuántas fallaron y cuál fue la última.

- **Línea viva o fija.** Entera si pasó algo en los últimos siete días; punteada si es una regla o no hubo nada. **Una falla no pinta de rojo toda la línea:** lleva una marca con su cantidad.
- **El pulso es un hecho:** viaja una vez por orden nueva. Hoy se repite al pausar o cambiar de vista, porque `recientes` queda cargado; se vacía al terminar. Una orden rechazada no viaja hasta el negocio.
- **Un dato bueno no se borra.** `conservarUltimo(antes, ahora)`: si una lectura falla, queda el último valor con «de las 14:20». «No pude leer», «vacío» y «falta activar» son tres textos distintos.
- **La lista** suma «Conexiones», con la misma ficha y el mismo orden de teclado. Las líneas en 3D se tocan con una zona más ancha que el trazo; el camino accesible es la lista.
- **Negocios separados:** `/cerebro` sigue siendo la vista general. Se suma el filtro por negocio; con uno elegido no se ven órdenes, frenos ni bitácora de otro. Para eso la bitácora deja de perder su negocio (hoy `leerEstadoUniverso` pone `rubro_id: null`). El enlace de campañas de VITA lleva `?perfil=juridico` (`enlaceDePerfil`).
- **El astro Oficina** cuenta lo mismo que la mesa y abre `/oficina`; «Lo último» abre ese pedido.

## 4. Lotes

| Lote | Objetivo | Depende de | Tamaño |
|---|---|---|---|
| 7-0 Medición | Cuadros, peso y capturas de antes | `laboratorio-recorridos` de la ola 1 | Chico |
| 7A-0 Contratos | Los tipos que comparten todos | 1-0 y `oficina-empresa` de la ola 1 | Chico |
| 7A Mundo | Funciones puras: pedidos, personas, departamentos y hechos | 7A-0 | Mediano |
| 7B Lectura | Una sola lectura para mesa, plano y edificio | 7A | Mediano |
| 7P Plan | Reglas, base y rutas del plan y las dependencias | 7A y 2-0, por el catálogo | Grande |
| 7U Universo | Conexiones, lecturas y estilos de `/cerebro` | `cerebro-memoria` integrado | Grande |
| 7C Mesa | Mesa y edificio lado a lado, sobre la pantalla y la ficha de 1H | 1H, 1I, 7B y 3G | Grande |
| 7D Edificio | Personas con pedido, plano, direcciones y caminata | 7C, 1F y 2E1 | Grande |
| 7F Pantalla del plan | Armar, comparar, fijar y publicar | 7P, 7C y 2B | Mediano |
| 7E-0 Mesas | La mesa de cada negocio, en 3D y en imagen | El «este sí» de la muestra del Inicio | Chico |
| 7E Escena | Señales, hechos, ventanas y rendimiento | 7D, 7-0 y 6A | Grande |
| 7H Limpieza | Archivar lo que nadie abre | 7E | Chico |
| 7G Pruebas | Navegador y documentos | Todos | Mediano |

- **A la vez:** 7-0, 7A-0 y 7U; después 7A; después 7B y 7P; después 7C; después 7D y 7F.
- **Los turnos entre planos los fija `ORDEN.md`;** si dice algo distinto, manda. 7A y 7B esperan solo a 1-0. 7U va antes de 8E. 7C espera a 3G por el marco general y a 1H por la pantalla. 7E espera a 6A por la lámpara y las mesas.
- **7E-0 y 7E son de quien tiene la escena (Codex).** 7E-0 va adelantado y solo crea archivos nuevos. Los demás lotes no abren esos archivos; 7A-0 solo suma tipos opcionales, antes de que empiece.

### 7-0 · Medición

- **Archivos:** `tests/laboratorio/recorridos/oficina-medicion.cjs`, `docs/ejecucion-plan-2512/etapa6/MEDICION.md` (nuevos).
- **Hace:** con datos de ensayo: abrir, entrar a un piso, caminar, abrir un pedido y volver. Un agente en la nube mide peso, memoria y llamadas de dibujo. **Los cuadros por segundo no:** ahí no hay placa de video. Esa parte la corre quien tenga la PC del dueño y un celular, con el mismo guion.

### 7A-0 · Contratos

- **Archivos:** `src/lib/oficina/mundo/contratos.ts` (nuevo) y, **solo los tipos**, `src/components/oficina/{torre-oficina,torre-3d}.tsx` y `src/lib/oficina/torre.ts`.
- **Hace:** los tipos de 3.1 (importa `ClavePedido` y `BandejaOficina`, no los define), `HechoMundo`, `PlanVigente` y `ResultadoEnvio` (que hoy vive en un componente sin pantalla). Suma, **opcionales**, `mundo` y `abrirPedido` a `TorreOficina`; `hechos` y `plantasEncendidas` a `Torre3D`; `senal`, `pedido` y `negocio` a las personas y las mesas. Así cada lote compila solo y en cualquier orden.

### 7A · Mundo

- **Archivos:** `src/lib/oficina/mundo/{pedido,estado,personas,departamentos,hechos,direccion}.ts`, `tests/unitarias/etapa6-mundo.test.ts` (nuevos).
- **Prueba:** un pedido en curso, **una** persona trabajando; diez pedidos, diez o menos, nunca más; el título es el del pedido que se abre; pendiente no es trabajando; `trabada` se ve con motivo; adoptada en la cola, trabada, soltada, y corregida y reentregada: siempre un solo pedido y su alias abre; los cinco estados del comité; `espera_permiso` cae en decisión; con ruta Redes y Diseño, mientras trabaja Redes la persona es de Redes; 201 cargos con departamento; sin lectura no dice «libre»; con un negocio elegido no aparece otro; la primera lectura no da hechos y repetirla tampoco.

### 7B · Lectura

- **Archivos:** `src/lib/oficina/mundo/servidor.ts`, `src/app/api/oficina/mundo/route.ts`, `tests/unitarias/etapa6-lectura.test.ts` (nuevos).
- **Hace:** lee la Bandeja (con `espera_permiso` y `propuesta_codigo`), `oficina_empresa_tareas`, `_ejecuciones` y `_votos`, con columnas nombradas, y el plan vigente (`leerPlanVigente` vive acá). No toca `empresa/**`. Si hay más pedidos que el tope, trae los más nuevos y los trabados, y dice cuántos quedaron afuera (`sinMostrar`). Filtra por `negocio` al leer. Responde con `firma`, como `/api/oficina`, que sigue igual para quien la usa. Pide sesión.
- **Prueba:** si falla una parte, las otras llegan y dice cuál falta; sin 0742 ni 0743 responde igual; no trae `arena` ni resultados completos (la lista pesaba 3,5 MB); con `negocio=juridico` no viaja nada de otro; con cien pedidos, el más nuevo está; no escribe nada.

### 7P · Plan

- **Archivos:** `src/lib/oficina/plan/{tipos,armar,comparar,validar,servidor}.ts`, `src/app/api/oficina/plan/{route,[id]/route,[id]/publicar/route}.ts`, `src/app/api/oficina/dependencias/{route,[id]/route}.ts`, `src/lib/oficina/orden.ts` (lo crea 1-0; acá se completa), `docs/ejecucion-plan-2512/migraciones/{0742_oficina_plan,0743_oficina_dependencias}.sql`, `tests/unitarias/etapa6-plan.test.ts`, `tests/integracion/oficina-plan.int.test.ts` (nuevos).
- **Prueba:** lo fijado y lo en curso no se mueven; mismo pedido, mismo plan; círculo de dependencias avisado; nadie recibe algo de otro negocio; quien produce no revisa; dos publicaciones a la vez dejan un solo vigente y un 409; la primera publicación, sin vigente; quitar y volver a poner un renglón; un pedido adoptado entra una vez; un renglón publicado no se cambia; volver crea versión; las migraciones se aplican dos veces; `anon` no lee; **publicar no llama a ningún proveedor, campaña ni envío**; desde la preview, publicar no cambia el orden real; `ordenDelPlan()` devuelve en `esperan` lo que tiene una dependencia sin terminar.
- **Catálogo:** los cinco renglones de estas rutas los pone 2-0.

### 7U · Universo

- **Archivos:** `src/lib/cerebro/{universo,universo-red,universo-servidor,universo-paleta,universo-etiquetas}.ts`, `src/lib/cerebro/universo-conexiones.ts` (nuevo), `src/app/api/cerebro/universo/route.ts`, `src/components/cerebro/{universo-cerebro,universo-escena,cerebro-vista,cerebro-vivo,cerebro-funciona,pantallas-cerebro,tablero-pendientes}.tsx`, `src/app/cerebro/{page.tsx,universo.css,funcional.css}`, `src/components/cerebro/archivo/LEEME.md`, `tests/unitarias/etapa6-universo.test.ts` (nuevo), las `cerebro-universo*`, `cerebro-revision-0612` y `salud-titulos`. Miran además estos archivos y **no se editan**: `seguridad-1112`, `rendimiento-1112-noche`, `retoque-visual-1012`, `diseno-guardas` y `oficina-torre-buscador` (de 7D).
- **La versión del código indexada** la escribe `cerebro/mapa-indice/generar.ts` en `indice.json` (campo `version`, el commit indexado) y la lee `universo-servidor.ts`. La prueba del índice compara solo las entradas.
- **Hace:** 3.7. Lleva a `funcional.css` las reglas que faltan, con `--e-*` y la escala; no copia los colores fijos de `centro.css`. `/cerebro` pasa a `marco-general` cuando exista.
- **Prueba:** cada una de las 27 tiene texto, fuente y fecha o motivo; ninguna dice algo que la lectura no trajo; una falla parcial conserva el valor y su hora; un cero real se ve como cero; el pulso no se repite al pausar; filtro por negocio sin cruces.

### 7C · Mesa

- **Archivos:** `src/components/oficina/mundo/{mesa-simple,host-pedido,buscador,dependencias,usar-mundo}.tsx` (nuevos); en segunda pasada, después de 1H, `src/app/oficina/{page.tsx,oficina.css}`, `src/components/cerebro/oficina.tsx` y `src/components/oficina/{tablero-tareas,tarea-oficina,ficha-pedido,selector-alcance}.tsx`; `src/app/cerebro/page.tsx` (después de 7U), para el marco general; `src/lib/menu.ts` (después de 3F), para que el enlace a la Oficina desde un negocio lleve `negocio=`; `tests/unitarias/etapa6-mesa.test.ts` (nuevo), `oficina-previas-pantalla`, `centro-trabajo` y, después de 1I, `arreglos-jarvis-0612`. **No crea otra ficha.**
- **Hace:** 3.3. Una sola consulta periódica, con la pausa y los 20 a 30 segundos de hoy. El tablero de la empresa sigue con la suya. Entrega a `TorreOficina` el mundo y `abrirPedido(clave)`.
- **Prueba:** mesa, tablero y dirección abren la misma ficha con la misma clave; atrás vuelve al renglón; todas las acciones de hoy siguen; un borrador en la ficha sobrevive al refresco; un pedido de código se aprueba en la mesa viendo su propuesta; con teclado solo, se llega, se decide y se vuelve.

### 7D · Edificio

- **Archivos:** `src/components/oficina/torre-oficina.tsx`, `src/app/oficina/torre.css`, `src/lib/oficina/{torre,torre-vida,recorrido,sectores,panel,edificio-datos,edificio-motor,capacidad,chat-edificio}.ts`, `tests/unitarias/{etapa6-edificio,oficina-torre,oficina-torre-buscador,oficina-sectores,oficina-ciudad,oficina-recorrido,oficina-empresa-autonoma,oficina-edificio-datos,oficina-edificio-motor,oficina-edificio,oficina-chat-edificio,oficina-capacidad}.test.ts`.
- **Hace:** `estadoTorre` toma estado y pedido de `armarMundo`; los rótulos y las cifras de la Torre y el Edificio salen de `cuentaDeBandejas`, y los dos se suman a la prueba `oficina-una-cuenta`; sin ayudantes; tocar a una persona llama a `abrirPedido`; plano con pedido y negocio; caminata; paso al plano y regreso.
- **Pruebas que cambian de resultado, a propósito:** `oficina-sectores` y `oficina-edificio` esperaban dos puestos por tarea; pasa a uno. `oficina-ciudad` pedía que solo paseen ayudantes; pasa a «solo quien está libre». Las demás siguen: 201 cargos accesibles, más de 70 personas, seis paseos como máximo.
- **Prueba nueva:** la clave que abre cada persona es la del tablero; se llega caminando a cada puesto.

### 7F · Pantalla del plan

- **Archivos:** `src/components/oficina/plan/**`, `src/app/oficina/plan.css`, `tests/unitarias/etapa6-plan-pantalla.test.ts` (nuevos) y, después de 2B, `src/lib/jarvis/contexto-servidor.ts`: le suma la lectura del plan.
- **Prueba:** todo lo que se arrastra se puede hacer con botones; deshacer; 409 conserva el borrador; sin 0742, «Orden sugerido» y el motivo.

### 7E-0 · Mesas

- **Archivos:** `src/components/oficina/mesas-negocio/**`, `public/identidad/mesas/**` y `tests/unitarias/etapa6-mesas.test.ts` (nuevos). No abre `torre-3d.tsx` ni ninguna pantalla.
- **Hace:** la mesa de cada negocio para `EscenaMesa` del plano 06 (3.5 y 3.7), de dos formas y desde el mismo ángulo: **en 3D**, como pieza que se monta sola, y **en imagen**, para lo que carga primero, el celular y los equipos justos. Desde el frente de su isla, a la altura de los ojos. Recibe cuántas cosas dependen de vos y si hay trabajo en curso; avisa qué objeto se tocó. No lee la base. Sin caras reales, marcas de terceros ni texto inventado, y sin generadores pagos.
- **Prueba:** las cuatro se reconocen sin logo y en gris; la imagen y el 3D coinciden; 0, 4 y 9 pendientes dan 0, 4 y 6 con «+3»; se detiene fuera de vista, con la pestaña oculta y con movimiento reducido; si el 3D falla, queda la imagen; se informa el peso y los cuadros por segundo medidos en una PC con placa y en un celular.

### 7E · Escena

- **Archivos:** `src/components/oficina/{torre-3d,ciudad-3d,autos-3d,personajes-3d,interior-3d,acabados-3d}.ts*`, `src/components/cerebro/oficina-reel-mundo.tsx`, `src/lib/oficina/escena.ts`, `tests/unitarias/etapa6-escena.test.ts` (nuevo) y `oficina-escena`.
- **Hace:** 3.6. Dibuja lo que recibe (7A-0): deja de calcular adentro quién pasea, se reúne o festeja. No lee la base ni calcula estados.
- **Las mesas de cada negocio** ya vienen de 7E-0: acá se ubican en su isla y se conectan con las señales.
- **Prueba:** sin hechos, sin nadie tecleando ni caminando y sin tocar nada, a los cinco segundos descansa, no baja la calidad ni pasa al plano; una tecla lo despierta; perder el gráfico conserva el pedido abierto; reducir movimiento no desplaza a nadie; medición igual o mejor que la de 7-0.

### 7H · Limpieza

- **Archivos:** los nueve componentes sin pantalla pasan a `src/components/{cerebro,oficina}/archivo/` con su motivo; `src/lib/oficina/edificio-pisos.ts` y `src/app/oficina/edificio.css`, si nadie los usa; `oficina-edificio-pisos` y `oficina-para-tu-ok`, que los leen por su ruta.
- `oficina-edificio` **no se archiva**: también cubre `panel.ts`, que sigue vivo. **Nada se borra.**

### 7G · Pruebas

- **Archivos:** `tests/laboratorio/recorridos/mundo.cjs`, `docs/ejecucion-plan-2512/etapa6/{ENTREGA,INFORME,MIGRACIONES}.md` (nuevos).

**No se tocan:** `src/lib/oficina/empresa/**`, `reglas.ts`, `servidor.ts`, `ejecucion.ts` ni `clases.ts` (01); bots, campañas, envíos y Metricool.

**Lo que este plano le pide a otros**

| A | Qué |
|---|---|
| 01 | **Resuelto:** lee `ordenDelPlan()`, dice por qué un pedido está trabado (`Bloqueo`) y la ficha es una sola, la suya |
| 02 | Abrir pedidos con `/oficina?pedido=…`, y aceptar un plan como objeto de la charla |
| 03 | `marco-general` para `/oficina` y `/cerebro`. El `negocio=` del enlace lo suma 7C |
| Ola 1, `cerebro-memoria` | Nada: la versión indexada la guarda 7U |
| 06 | `--e-lampara`, `Sello` y las mesas de 3.7 |

## 5. Pruebas de aceptación

La condición del plan: «Cada escena tiene equivalente ligero. Una tarea abierta desde un piso coincide con la del tablero».

| # | Caso | Resultado exigido |
|---|---|---|
| 1 | Abrir el mismo pedido desde la mesa, el tablero, una persona en 3D, el plano, el buscador y la dirección | Misma clave, mismo texto, mismas acciones |
| 2 | Un pedido en curso | Una persona trabajando en todo el edificio, y es la que dice la ficha |
| 3 | Un pedido en curso y otro sin tomar | El título de la persona es el del primero. El otro dice «Nadie lo tomó» |
| 4 | Decidir en la ficha abierta desde un piso | Se apaga la lámpara, baja la cuenta de la mesa y la cámara no se mueve |
| 5 | Abrir y volver, con botón y con atrás | Mismo piso, misma cámara, mismo renglón y mismo filtro |
| 6 | Un pedido trabado | Primero en su bandeja, con motivo; cartel en el escritorio; nadie figura «Libre» |
| 7 | Un pedido de código que dejó Jarvis | Está en «Necesito tu decisión», una sola vez, y se aprueba ahí |
| 8 | Todo sin mouse: buscar, abrir, decidir, armar y publicar un plan | Se completa; el foco se ve y vuelve al origen |
| 9 | Lector de pantalla en la mesa, el plano y las conexiones | Dice lo mismo que se ve. El lienzo no se lee |
| 10 | Sin gráficos 3D, y perdiéndolos con una ficha abierta | Plano, el mismo pedido abierto y «Volver al 3D» |
| 11 | Equipo flojo y red lenta | La mesa se usa antes de que llegue el 3D; 30 cuadros estables o plano |
| 12 | Pestaña oculta o escena fuera de vista | No dibuja ni consulta |
| 13 | Quieto diez minutos | No aparece nadie trabajando que no tenga un pedido, y la escena sigue en 3D |
| 14 | Pasa un pedido de una persona a otra | Una caminata, una vez. Con movimiento reducido, solo el cambio |
| 15 | Armar un plan con tres fijados y uno en curso | Esos cuatro no se mueven |
| 16 | Publicar con el plan cambiado por otro | No publica, avisa y conserva el borrador |
| 17 | Publicar un plan, con todos los servicios de mentira | Cero llamadas a modelos, campañas, Meta y Metricool |
| 18 | Base caída, a medias y sin las migraciones | «Sin datos» donde falta; nada inventado; lo demás anda |
| 19 | Filtro en VITA en Oficina y Cerebro | Nada de otro negocio, tampoco en el buscador ni en la bitácora |
| 20 | Cada conexión del universo, en 3D y en lista | Qué une, de dónde sale y cuándo. Sin fecha, dice por qué |
| 21 | Una lectura del Cerebro falla a medias | Quedan los valores buenos, con su hora |
| 22 | Celular de 390 × 844 | La primera decisión entera sin desplazar; el edificio, a un toque |
| 23 | Zoom al 200 %, títulos largos y cien pedidos | Nada encimado; la mesa muestra diez y «Ver todos» |
| 24 | Caminar hasta la sala vidriada, la bitácora y cada puesto | Se llega, sin atravesar nada |
| 25 | El comité pide corregir y el turno vuelve a entregar | Un solo pedido; el informe viejo figura como versión anterior |
| 26 | `negocio=juridico` con un pedido de Marketing en la dirección | No se abre y no viaja su contenido |

**Se graba** entrar, tocar a alguien, decidir y volver, y se mira el momento del toque, un cuadro intermedio y el final. **La hace alguien distinto de quien construyó**, en la PC del dueño y en un celular.

## 6. Riesgos y vuelta atrás

| Riesgo | Cómo se evita |
|---|---|
| Que el edificio se vea vacío al decir la verdad | Todos siguen sentados en su puesto; cambia quién teclea. Si la Oficina está apagada, un cartel dice por qué y cómo se prende |
| Que parezca que se bajó la calidad | La escena no cambia de estilo, y 7E no baja ningún nivel visual en su PC |
| Dos fichas distintas, la del 01 y esta | Una sola se monta. La tabla de pedidos entre planos lo fija antes de empezar |
| El plan queda de adorno | Contrato con el 01 y aviso en pantalla hasta que se cumpla |
| Que alguien crea que publicar es dar permiso | El botón y la confirmación lo dicen: «Ordena el trabajo. No arranca ni gasta nada» |
| Más consultas a la base | Suma tareas, ejecuciones y votos a lo que ya se pedía, con columnas nombradas y tope; misma frecuencia y la misma `firma`. 7B anota tiempos antes y después |
| Pisarse con Codex en la escena | 7E es el único lote que cambia el dibujo; 7A-0 suma los tipos antes |

**Volver atrás:** se revierte por lote, del último al primero. Con `vista=plano` guardada, el 3D no se carga. 0742 y 0743 solo agregan tablas: se dejan sin uso, no se borran.

**Si se frena a mitad de camino:** 7A, 7B y 7P no cambian nada a la vista. Con 7C ya está la mesa y el pedido único, aunque el edificio siga como hoy.

## 7. Decisiones del dueño

Ninguna frena: se sigue con el valor por defecto.

| # | Decisión | Recomendación y valor por defecto |
|---|---|---|
| 1 | Qué se ve al entrar a la Oficina en la computadora | La mesa y el edificio juntos. En el celular, la mesa y el edificio a un toque |
| 2 | Cómo se ven los que no tienen trabajo | Sentados, con la pantalla apagada. La otra opción es el escritorio vacío |
| 3 | Aplicar 0742 y 0743 cuando 7P esté probado | Te recomiendo que sí, sin costo. **Por defecto quedan preparadas y sin aplicar** hasta tu OK; mientras tanto se ve el orden sugerido |

**Ya decidido, no se pregunta:** Oficina y Edificio son el mismo mundo; sin editor de muebles; muchísimos agentes, sin una cifra literal; nunca se simula actividad comercial.

## 8. Qué no entra

Rediseñar la escena 3D (Codex) · proveedores, permisos, riesgo y turnos (01) · Jarvis por dentro (02) · la Empresa autónoma independiente · muebles, paredes y decoración editable · voces de los personajes · modelos 3D o generadores pagos · cambiar bots, campañas o redes.
