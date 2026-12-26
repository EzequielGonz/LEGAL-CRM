# Plano 01 · Oficina que no depende de ningún proveedor

Etapa 2 del plan de Codex (páginas 5, 17 a 21 y 29). Base revisada: commit `cb1fc56`. Este plano **especifica**; no hay nada implementado. No se consultó la base ni producción.

## 0. En una pantalla

| Tema | Decisión |
|---|---|
| Un solo pedido | La fila de `bandeja_claude` pasa a ser la ficha. No se crea otra tabla de pedidos |
| Quién trabaja | Lo elige una regla de código: lo mínimo que alcanza, disponible, permitido y más barato. «Código convencional» compite primero |
| Quién revisa | Otro ejecutor, nunca el autor. Si no queda ninguno, el dueño puede revisarla él mismo. Se termina el «solo Claude» |
| Si se corta uno | Otro toma la misma ficha, con los mismos permisos y límite. Lo ya hecho no se repite; lo dudoso se comprueba antes |
| Estados | Propuesto, autorizado, en trabajo, revisado, probado, en preview, publicado, verificado. Se calculan de pruebas guardadas, nadie los escribe a mano |
| Riesgo | Bajo, medio, alto y crítico. Lo calcula el servidor. Cada nivel se configura desde el panel |
| Lo que ve el dueño | Cuatro bandejas: Necesito tu decisión, Estoy trabajando, Listo para probar, Terminado |
| Permanente | Un vigía sin IA en cada latido. Un modelo se llama solo si hay un pedido permitido y con presupuesto |
| Preview | Una sola, de a un pedido por vez. Las ramas de la Oficina no crean previews propias |
| Publicar | PIN y la versión exacta que se revisó y probó. Un commit de más frena la salida |
| Base | Tres migraciones: 0730, 0731 y 0732. La 0733 no hace falta |
| Rutas de API nuevas | Ninguna |
| No se toca | Bots (orden 32: ni con permiso desde la Oficina), campañas, motor de envíos, topes de gasto, escena 3D |

**Qué se retira de la vista:** las cinco colas técnicas, «Que lo haga Gemini», «Arrancar ahora», el interruptor «Usar Claude» de la Oficina, el recuadro de permisos de código y la pantalla aparte «Bandeja para Claude» (su dirección sigue funcionando). Quedan un tablero y un botón, «Seguir ahora».

## 1. Objetivo, en palabras del dueño

- Oficina «con funcionamiento y entendimiento real»; agentes con «un plan de trabajo real y no tan simple, sin nada o poco contenido» (`cerebro/OBJETIVO.md:19` y `:30`).
- La Oficina y el Edificio «tienen que ser iguales»: el mismo mundo (`OBJETIVO.md:29`).
- «No quiero seguir acumulando capas, parches, funcionalidades inconexas ni regresiones» (orden 35).
- Decisión del 24/12: Oficina que no dependa de Claude ni de otro proveedor, con autonomía según el riesgo (`cerebro/AHORA.md`).

## 2. Qué existe hoy

| Pieza | Dónde | Qué se hace |
|---|---|---|
| Código, publicación y envío reservados | `src/lib/oficina/clases.ts:27`, `:53-69` | **Se reemplaza** la reserva por permisos y riesgo |
| Ese freno rechaza también cuando se eligió Claude | `src/lib/oficina/servidor.ts:413-415` | **Se reemplaza** por la elección única |
| Fila del pedido, sin borrados. Si el texto pasa de 4.000 se rechaza, no se corta | `supabase/migrations/0502_bandeja_claude.sql:18-68`, `src/lib/bandeja-claude.ts:191-199` | **Se conserva** y se amplía |
| `ejecutor` admite solo dos nombres | `supabase/migrations/0652_oficina_gemini_arena.sql:54-57` | **Se amplía** |
| Varias respuestas y un juez, solo texto | `src/lib/oficina/ejecucion.ts:294`, `servidor.ts:349-380` | **Se conserva**. Baja de 3 respuestas a 1 en riesgo bajo |
| Toma con comparación de `updated_at`, sin vencimiento propio | `servidor.ts:454-472` | **Se reconstruye** con turno y vencimiento |
| Aprobar exige el repaso de Claude | `src/lib/oficina/reglas.ts:480-485`, `src/app/api/oficina/[id]/route.ts:65-68` y `:94` | **Se reemplaza** por revisión independiente |
| Aprobar solo guarda la decisión; nada la aplica | `src/app/api/oficina/[id]/route.ts:76-77` | **Se reconstruye**: aprobar siempre deja un paso siguiente |
| «Arrancar ahora» solo despierta una sesión de Claude | `src/app/api/oficina/arrancar/route.ts:35-46`, `servidor.ts:324-344` | **Se simplifica**: esa sesión pasa a ser un ejecutor más |
| Corrida automática: solo lo pedido a Gemini | `src/app/api/oficina/gemini-tanda/route.ts:34-45` | **Se amplía**: misma dirección, ahora es el coordinador |
| El turno de la empresa no abre sin Claude | `src/lib/oficina/empresa/servidor.ts:469-489`, `presupuesto.ts:190` | **Se reemplaza** la condición |
| Revisor y comité siempre con Claude | `empresa/servidor.ts:588-590` y `:874-883` | **Se reemplaza** por la elección única |
| Revisor distinto del que produce, por cargo | `supabase/migrations/0705_oficina_empresa.sql` (`revisor_distinto`) | **Se conserva** y se suma que sea otro ejecutor |
| Agente de código en una rama propia | `src/lib/claude-code/agente.ts:46-172`, `ejecutor.ts:32` | **Se conserva** las herramientas; **se separa** del proveedor |
| Publicar en dos pasos, con respaldo de main | `src/app/api/claude-code/sesiones/[id]/publicar/route.ts:55-87` | **Se conserva** como único camino a main y **se refuerza** para los pedidos de la Oficina: PIN y versión exacta (3.8) |
| Pruebas y preview de un commit | `src/lib/github/repo.ts:176-189` | **Se conserva** para la pantalla. No sirve como evidencia: si falla la lectura de los checks devuelve una lista vacía. Se suma una lectura estricta |
| Las pruebas corren solo con pull request, en main o a mano; no con cambios solo de documentos, salvo migraciones. Son dos trabajos: `verificar` e `integracion` | `.github/workflows/verificar.yml` | **Se conserva**. La Oficina abre el pull request con `abrirPullRequest` (`repo.ts:209`) |
| Torre, Edificio y Cerebro cuentan con `colasDeTareas` | `src/components/oficina/torre-oficina.tsx:802`, `src/lib/oficina/torre.ts:519-522`, `edificio-datos.ts:263-264`, `src/lib/cerebro/tarjetas.ts:55-64` | **Se conserva** el nombre y pasa a calcularse desde las cuatro bandejas |
| Lectura del gasto de la empresa, privada y con dos proveedores fijos | `empresa/servidor.ts:194-202` y `:220-229` | **Se saca** a un archivo común |
| Elección de motor: dos proveedores fijos | `src/lib/ia/eleccion.ts:72-81`, `motor.ts:39-60` | **Se conserva** para Jarvis hasta que el plano 02 la cambie |
| Freno por falta de crédito y topes | `src/lib/ia/credito-servidor.ts:64-91`, `src/lib/presupuesto/servidor.ts:84-98` y `:186-193` | **Se conserva** |
| Tablero de cinco colas | `src/components/oficina/tablero-tareas.tsx:16-22`, `reglas.ts:554-570` | **Se reemplaza** por cuatro bandejas |

**Los dos nudos:** lo de Gemini no se puede aprobar sin un repaso que solo hace Claude, y lo aprobado no tiene paso siguiente. El plan habla de 37 propuestas listas, 21 aprobadas y 12 sin repaso; esas cifras no se comprobaron en la base (`docs/contraste-plan-codex-2412/oficina.md`, OF-3).

**Proveedores conectados de verdad.** Gemini, Claude y un camino optativo por Vertex (`src/lib/agentes/vertex.ts:104`). No hay conexión del panel con Codex ni OpenCode. **Cupo gratis:** no pude comprobar ninguno desde el código. OpenCode usa modelos con cupo gratis en la PC (orden 38), pero no está conectado al panel.

**Qué dejó hecho la ola 1** (contrastado el 25/12 a las 23 con `bd638c35`; la 0721 y la 0722 están escritas y sin aplicar). Este plano se apoya en eso y no lo repite:

| Pieza | Dónde | Qué cambia en este plano |
|---|---|---|
| Lo negado no cuenta como orden, y las restricciones viajan enteras | `src/lib/jarvis/intencion.ts`, `restricciones.ts`; `clases.ts` ya las usa | Nada: se usan |
| **Reserva de gasto en la base**, con vencimiento a los 10 minutos y respaldo en memoria | `ia_reservas` (0721), `src/lib/ia/reserva-servidor.ts`: `reservarGasto`, `conciliarGasto` | **Es la única reserva de plata.** `ia_intentos` apunta a ella y no guarda otro costo (3.5) |
| Cuatro permisos por negocio: supervisión, propuestas, salidas y publicación | `src/lib/oficina/empresa/interruptores*.ts`, `empresa-interruptores.tsx` (0722) | La autonomía por riesgo se suma; vale lo más estricto (3.7) |
| Las órdenes del Cerebro se reservan antes de cumplirse y la aprobación vence | `src/lib/cerebro/manos/reserva*.ts` | Nada: es de las órdenes del Cerebro, no de los pedidos |
| Dejar una propuesta en la columna de decisiones, una sola vez | `proponerAlDueno`, en `manos/propuestas-servidor.ts` | Se reutiliza: no se crea otra función (1A) |

**Lo que sigue igual que en la tabla de arriba:** el repaso solo de Claude, aprobar sin paso siguiente, el turno que no abre sin Claude, código, publicación y envío reservados, y las cinco colas.

## 3. La solución

### 3.1 La ficha del pedido

Es la plantilla de la página 29. Se guarda en la fila de `bandeja_claude`.

| Campo de la página 29 | Dónde queda | Regla |
|---|---|---|
| Identificador | `id` | No cambia nunca |
| Negocio y entorno | `rubro_id`, `alcance` (ya existen), `entorno` (nuevo) | Quedan fijos al crear |
| Objetivo íntegro | `pedido` (ya existe) | Nunca se resume ni se corta. Si no entra, no se acepta |
| Resumen | `titulo` y `triaje` (ya existen) | Aparte del objetivo |
| Exclusiones y prueba esperada | `ficha` (nuevo) | Se copian enteras en cada relevo |
| Permiso | `autorizacion` (nuevo) | Con vencimiento y huella de lo autorizado |
| Límite de gasto | `limite_usd` (nuevo) | Vale para todos los ejecutores juntos |
| Último paso confirmado | Última operación confirmada (3.5) | Lo confirma el coordinador, no el modelo |
| Pruebas y versión | `evidencia` (nuevo) | Con la versión exacta que se probó |
| Siguiente acción y bloqueo | Se calculan (3.6) | Un bloqueo siempre dice quién lo destraba |

```ts
// src/lib/oficina/pedido.ts (puro)
export type Riesgo = "bajo" | "medio" | "alto" | "critico";
import type { Entorno } from "@/lib/entorno/entorno";   // el de la ola 1: produccion, preview, laboratorio, desarrollo
export type Ambito = { tipo: "general" } | { tipo: "perfil"; slug: SlugPerfil };

export interface Ficha {
  exclusiones: string[];            // hasta 20 de 300; si sobra, error
  prueba: { texto: string | null; chequeos: Chequeo[] }; // el texto es para la persona; los chequeos los corre el código (3.6)
  archivos: string[];               // autorizados, solo para código
  textual: string | null;           // lo que escribió el dueño, sin tocar
  evidencia: { texto: string; leidoA: string; enlace: string | null }[];
  vuelta: { ruta: string; etiqueta: string; [k: string]: unknown } | null; // de dónde salió; entra el OrigenPedido del plano 02
}
export interface Autorizacion { nivel: Riesgo; por: "dueno" | "regla"; at: string; vence_at: string; huella: string }
export interface Prueba { at: string; por: string; version: string; ok: boolean; detalle: string; url?: string }
export type Evidencia = Partial<Record<"revisado" | "probado" | "en_preview" | "publicado" | "verificado", Prueba>>;
export interface Bloqueo {
  codigo: "sin_permiso" | "permiso_vencido" | "sin_presupuesto" | "sin_ejecutor" | "sin_revisor"
        | "falta_dato" | "resultado_incierto" | "falta_prueba" | "prueba_ilegible" | "prueba_fallida"
        | "toca_base" | "espera_preview" | "cambio_la_version" | "crecio_el_riesgo" | "zona_de_bots" | "falta_migracion";
  texto: string; destraba: "dueno" | "panel"; desde: string;
}
export interface NuevoPedido {
  clave: string;                    // la genera quien pide; repetirla devuelve el mismo pedido
  alcance: Alcance; titulo?: string; objetivo: string; ficha: Ficha;
  limiteUsd?: number; referencias?: string[]; padreId?: string;
  origen: "oficina" | "jarvis" | "cerebro" | "asistente" | "aprendizaje";
}
export function huellaDePedido(p: { objetivo: string; ficha: Ficha; alcance: Alcance; limiteUsd: number; entorno: Entorno }): string;
```

- La huella cubre objetivo, exclusiones, alcance, límite, archivos y entorno. Si algo de eso cambia, el permiso deja de valer y se vuelve a pedir.
- `entorno` vacío significa **producción** (son las filas anteriores a la 0730). Los demás toman solo filas con su propio nombre, nunca una vacía. Lo dice `detectarEntorno()`, de la ola 1: no se define otro.
- Un pedido de código guarda en `code_sesion_id` su sesión de `claude_code_sesiones`: así la publicación sabe a qué pedido pertenece.
- Un pedido de un perfil no se lee ni se cambia desde otro: toda función del servidor recibe el negocio. Siguen `taparClaves` y `pareceDatoPersonal`.

### 3.2 Registro de ejecutores

Una sola lista en `src/lib/ia/`, que leen la Oficina, Jarvis y el chat. El catálogo está en código, porque cada proveedor necesita su conector. Lo que cambia (encendido, modelo, tope) se guarda en `system_settings`, clave `ia_registro`, igual que los presupuestos. No hace falta otra tabla.

```ts
// src/lib/ia/registro.ts (puro)
export type Capacidad = "consultar" | "clasificar" | "redactar" | "analizar" | "programar" | "revisar" | "imagen" | "voz";
export interface Ejecutor {
  id: string;                       // "panel", "gemini", "claude", "compatible", "dueno"…
  nombre: string; familia: string;  // familia: para saber si autor y revisor son independientes
  tipo: "codigo" | "api" | "sesion" | "persona";
  nivel: 0 | 1 | 2 | 3;             // 0 sin IA, 1 rápido, 2 equilibrado, 3 primer nivel
  capacidades: Capacidad[];
  herramientas: string[]; acceso: "lectura" | "escritura_rama";
  leePersonas: boolean;             // si puede recibir un chat; lo nuevo empieza en false
  minutosDeTurno: number | null;    // codigo y api: 8; sesion: 60; persona: null (no usa turno)
  topeUsdPorPedido: number; precio: { entradaMillon: number; salidaMillon: number } | null;
}
export interface EstadoEjecutor {
  id: string; encendido: boolean; autorizado: boolean; conClave: boolean;
  disponibleUsd: number | null;     // null = no se pudo medir
  frenadoHasta: string | null; latenciaMs: number | null;
  verificadoAt: string | null; ultimoError: string | null;
}
```

| Ejecutor | Al empezar | Para qué |
|---|---|---|
| Código del panel | Encendido | Cifras, búsquedas, estado, comprobaciones. Costo cero |
| Gemini | Encendido, el modelo que ya usa el panel | Clasificar, redactar, analizar, revisar. Programar: a prueba (3.9) |
| Claude | Encendido, dentro de su tope | Todo lo anterior y programar |
| Vertex | Apagado | Solo si ya tiene credencial y el dueño lo autoriza |
| Servicio compatible | Apagado, sin clave | Un conector genérico por `https` para sumar modelos sin otro SDK. Dirección y clave van en Vercel |
| Sesiones externas (Codex, OpenCode, Claude Code) | A mano | Toman el pedido por las funciones de la base (3.5). No cuentan como disponibles hasta que toman uno |
| Dueño | Siempre | Revisar y decidir |

- **Latencia, error y última verificación** salen de `ia_intentos` y, mientras no haya datos, de `agent_turn_logs` y `claude_gasto`, que ya guardan `latencia_ms` y `resultado`.
- **«Tiene saldo» no alcanza:** un ejecutor está disponible si está autorizado, encendido, con clave, con gasto medido, sin freno y con una llamada buena o una comprobación en las últimas 24 horas. Si nunca se comprobó, se comprueba con el primer pedido de riesgo bajo.
- **Imagen y voz** quedan como capacidad sin ejecutor: pedirlas da `sin_ejecutor`.

### 3.3 Elegir quién lo hace

```ts
// src/lib/ia/elegir-ejecutor.ts (puro)
export interface Necesidad {
  capacidad: Capacidad; nivelMinimo: 0 | 1 | 2 | 3; acceso: "lectura" | "escritura_rama";
  riesgo: Riesgo; costoMaxUsd: number; tokensEntrada: number;
  excluir: string[];                // ya fallaron en este pedido
  autor?: string;                   // presente si la necesidad es revisar
}
export type Eleccion =
  | { ok: true; ejecutor: Ejecutor; costoMaxUsd: number; porque: string; descartados: { id: string; motivo: string }[] }
  | { ok: false; bloqueo: Bloqueo; descartados: { id: string; motivo: string }[] };
export function elegirEjecutor(n: Necesidad, lista: Ejecutor[], estados: EstadoEjecutor[], ahora: Date): Eleccion;
```

1. **Se descarta** lo que no tiene permiso, capacidad, acceso, nivel, saldo o espacio para la ficha entera. Cada descarte guarda su motivo.
2. **Se ordena** por: código antes que IA, menor nivel que alcance, menor costo estimado, menor latencia, nombre. El mismo dato da siempre el mismo resultado.
3. **El nivel sube solo con motivo:** una revisión rechazada sube uno. No se empieza por lo más caro.

| Trabajo | Capacidad | Nivel mínimo |
|---|---|---|
| Cifras, estado, comprobar un enlace o una prueba | consultar | 0 |
| Ordenar un pedido, resumir | clasificar | 0 por palabras; 1 si hay presupuesto |
| Texto o borrador | redactar | 1 |
| Análisis, investigación, propuesta de configuración | analizar | 2 |
| Código | programar | 2; 3 si toca más de 5 archivos |
| Revisar | revisar | El del autor; en riesgo bajo alcanza 2 |

«No enviar mensajes» y «solo borrador» son exclusiones, no tipos de trabajo; eso lo resuelve la ola 1 en `clases.ts`. Una clasificación nunca autoriza nada.

**Publicar y enviar** no son tareas de un modelo, sea cual sea. El modelo prepara el borrador. Lo ejecuta el servicio del panel, con sus controles y la decisión del dueño. La Oficina no lanza campañas ni publica en redes: deja el material y un enlace a Campañas o Contenido.

### 3.4 Revisión independiente

`puedeRevisar(autor, revisor, riesgo)` en `src/lib/oficina/revision.ts`:

| Caso | ¿Vale? |
|---|---|
| El mismo ejecutor | Nunca |
| Otra familia | Siempre |
| Misma familia, otro modelo | Solo en riesgo bajo, y se dice en pantalla |
| Código del panel | Suma comprobaciones (datos personales, formato, enlaces, pruebas). No reemplaza un juicio |
| El dueño | Siempre. Botón «La reviso yo» |

- La revisión queda atada a la versión revisada. Si el resultado o el commit cambian, deja de valer.
- Si dos no coinciden, se guardan las dos opiniones y se corre la prueba acordada.
- Sin revisor: el pedido conserva su resultado, dice «Falta que la mire otro» y ofrece «La reviso yo». No se da por revisada.

### 3.5 Relevo sin perder ni repetir

**Turno con vencimiento.** Quien toma un pedido recibe un número de turno y un plazo según `minutosDeTurno`: 8 minutos por API (la función del panel vive 5) y 60 una sesión externa. Cada avance lo renueva. Si vence, otro toma el turno siguiente. **El dueño no usa turno:** su revisión vale si la versión que vio sigue siendo la actual.

**La operación y sus intentos van separados.** La operación es *qué hay que hacer* y tiene un solo resultado confirmado. El intento es *quién probó*, con su costo. Un relevo agrega un intento y no pisa el anterior.

- Clave de la operación: `pedido:operación:huella de la entrada`, única, sin turno ni ejecutor.
- En una revisión, la operación lleva al revisor: `pedido:revisar:<ejecutor>:<versión>`. Así dos opiniones son dos operaciones. En respuestas que compiten, lleva su número: `respuesta:1`.
- Un intento es único por `(operacion_id, turno, ejecutor)`, y cada operación tiene como mucho uno abierto.
- **Jarvis conversando no pasa por acá.** Usa la reserva y la ficha de la ola 1 (`ia_reservas` y `jarvis_pedidos`). Estas tablas son solo para los pedidos de la Oficina.
- **La plata se reserva una sola vez,** en `ia_reservas`: `ia_reservar` llama adentro a `ia_reservar_gasto` y guarda ese identificador en el intento. Si la plata no entra, contesta `sin_saldo` y no crea el intento.

```sql
-- 0731. Solo service_role; search_path fijo
oficina_tomar(p_id uuid, p_turno integer, p_ejecutor text, p_minutos integer) returns integer  -- turno nuevo, o null
ia_reservar(p_clave text, p_origen text, p_pedido uuid, p_turno integer, p_rubro uuid, p_ejecutor text,
  p_tipo text, p_efecto boolean, p_costo_max numeric, p_gastado_usd numeric, p_tope_usd numeric, p_desde_mes timestamptz, p_minutos integer)
  returns table (estado text, operacion_id uuid, intento_id uuid, resultado jsonb)
  -- 'reservada' | 'ya_confirmada' (trae el resultado) | 'en_vuelo' | 'incierta' | 'ya_intentada' | 'sin_saldo' | 'turno_viejo'
ia_conciliar(p_intento uuid, p_estado text, p_costo_real numeric, p_latencia_ms integer,
  p_comprobante jsonb, p_resultado jsonb) returns text
  -- p_estado: 'ok' | 'fallo' | 'sin_respuesta'. Devuelve 'confirmada' | 'tardia' | 'fallo_anotado' | 'incierta' | 'ya_conciliada'
ia_resolver(p_operacion uuid, p_turno integer, p_encontrado boolean, p_comprobante jsonb) returns text
  -- 'confirmada' | 'liberada' | 'turno_viejo'
```

Las cuatro bloquean la fila del pedido; `ia_reservar` toma además un candado de transacción por proveedor.

**Cuánto se gastó.** El límite del pedido suma **todos** sus intentos, con el costo de su fila en `ia_reservas`: `coalesce(usd_real, usd_reservado)`. Uno vencido cuenta lo reservado hasta que aparece su costo real. El tope del proveedor lo cuida `ia_reservar_gasto`, como hoy: ahí una reserva vencida deja de contar a los 10 minutos.

**Transiciones.** La operación está `abierta`, `incierta` o `confirmada`; el intento, `reservado`, `ok`, `fallo`, `vencido` o `tardio`.

| Cómo está | Qué llega | Cómo queda |
|---|---|---|
| No existe | Reservar, con saldo y turno vigente | Operación abierta, intento reservado: `reservada` |
| Abierta, intento reservado en plazo | Reservar otro | Sin cambios: `en_vuelo` |
| Abierta, intento reservado vencido, **sin** efecto externo | Reservar otro | El viejo pasa a `vencido` y se crea uno nuevo |
| Abierta, intento reservado vencido, **con** efecto externo | Reservar otro | Operación `incierta`. No se crea intento |
| Abierta, último intento `fallo` | Reservar otro ejecutor, o el mismo en otro turno | Intento nuevo. El mismo en el mismo turno da `ya_intentada` |
| Abierta, turno vigente, sin otro intento (aunque el plazo haya vencido) | Conciliar `ok` | Intento `ok`, operación `confirmada` con su resultado |
| Abierta, turno vigente | Conciliar `fallo` (se sabe que no hubo efecto) | Intento `fallo` con su costo; sigue abierta |
| Abierta, con efecto | Conciliar `sin_respuesta` | Operación `incierta` |
| Incierta; o cualquiera, con turno viejo o con otro intento | Conciliar, bien o mal | Intento `tardio`: guarda su costo real, su texto y su comprobante. **No** toca la operación ni el pedido; si estaba incierta, la cierra `ia_resolver` |
| Intento ya conciliado | Conciliar de nuevo | `ya_conciliada`. No suma dos veces |
| Incierta | Resolver, encontrado | `confirmada` con su comprobante |
| Incierta | Resolver, no encontrado | Vuelve a `abierta`; el intento queda `fallo` |
| Confirmada | Reservar | `ya_confirmada`, con el resultado |

Los pasos del propio panel (rama, commit, pull request, preview y publicar) también toman turno. Un reintento toma uno nuevo, así no choca con `ya_intentada`.

| Cuándo se corta | Qué hace el coordinador |
|---|---|
| Sin saldo antes de empezar | Descarta ese ejecutor y elige otro dentro del mismo límite. Si no hay, espera con el motivo |
| Mientras leía o escribía texto | Vence el intento y otro ejecutor abre el suyo en la misma operación |
| Con parte del trabajo guardado | El relevo recibe lo confirmado y sigue desde ahí. No se paga dos veces |
| Con un efecto empezado y sin respuesta | Queda «incierta». El código mira el destino (¿existe la rama?, ¿está el commit?, ¿está el pull request?, ¿está en main?) y llama a `ia_resolver`. Si no se puede saber, decide el dueño |
| Respuesta vacía | Cuenta como falla y su costo se anota |
| Permiso vencido o retirado | Se frena antes de la próxima operación y conserva lo hecho |

**Commit que llega tarde.** Antes de escribir se comprueba el turno. Al reemplazar un archivo, `escribirArchivo` manda además el SHA que leyó (`repo.ts:138-151`): si otro ya lo cambió, GitHub lo rechaza.

- **Tope de vueltas:** 3 ejecutores distintos por pedido y por día. Después se frena con el motivo. Uno que falló no vuelve en la misma vuelta.
- **Paquete de relevo** (`src/lib/oficina/relevo.ts`): objetivo entero, exclusiones, prueba, límite restante, archivos autorizados, operaciones confirmadas e inciertas. Nunca otra conversación, otro pedido ni claves. Lo que escribió un modelo entra marcado como material, no como instrucción.
- **Los permisos no viajan en el texto.** El servidor los vuelve a leer al ejecutar: entorno, negocio, permiso, vencimiento, huella, límite y versión.

### 3.6 Estados y motivo de bloqueo

`faseDe(pedido)` en `src/lib/oficina/fases.ts` devuelve la última fase con prueba, sin saltos. Las columnas `estado` y `decision` siguen como están, porque las usan la empresa, el Cerebro y la skill.

| Fase | Qué la prueba |
|---|---|
| Propuesto | Existe la fila |
| Autorizado | `autorizacion` vigente y con la misma huella |
| En trabajo | Turno tomado, o resultado guardado |
| Revisado | `evidencia.revisado.ok` de un revisor válido para esa versión |
| Probado | Código: `verificar` e `integracion` existen para **ese** SHA y los dos terminaron en `success` |
| En preview | El pedido tiene la reserva de la única preview y el despliegue de ese SHA terminó bien, con su enlace |
| Publicado | Esa versión está dentro de main; en configuración, el cambio aplicado |
| Verificado | Los chequeos pasaron dos veces, a los 15 y a los 60 minutos de publicar; o el dueño tocó «Lo probé» |

| Tipo de trabajo | Fases que muestra |
|---|---|
| Texto, análisis, investigación, borradores de publicación o de envío | Las cuatro primeras y el OK del dueño |
| Propuesta de configuración | Las cuatro primeras, publicado («aplicado») y verificado |
| Código | Las ocho |

**La prueba de código falla cerrada.** `verificacionEstricta(sha, ["verificar", "integracion"])` distingue cuatro respuestas, y vale la peor de las dos:

| Respuesta | Qué se ve |
|---|---|
| En verde | Probado |
| En rojo, cancelado o salteado | «Fallaron las pruebas», con el enlace |
| No existe o sigue corriendo | «Falta la prueba» |
| No se pudo leer | «No pude leer la prueba. Reintento solo.» Nunca se toma como «no hay» |

Que el despliegue esté bien no cuenta como prueba. **Cambios solo de documentos:** el flujo no corre, salvo que haya una migración en `docs/ejecucion-plan-2512/migraciones/`. Si todos los archivos caen en esas rutas ignoradas, «Probado» lo da el código del panel, después de buscar claves y datos personales, y se lee «Solo documentos: no corre pruebas». Un caso compara la lista del panel con la del flujo.

**La prueba de la ficha tiene dos partes.** `prueba.texto` la lee una persona. `prueba.chequeos` es una lista cerrada que el código sabe correr; cualquier otro nombre se rechaza al crear.

```ts
export type Chequeo =
  | { tipo: "version" }                                    // producción contiene la versión publicada
  | { tipo: "ruta"; ruta: string }                         // propia, por GET: responde sin error del servidor
  | { tipo: "sin_errores_nuevos" }                         // Salud, desde que se publicó
  | { tipo: "texto"; ruta: string; espera: string };       // solo en páginas públicas del panel
```

- **Versión de producción:** el coordinador corre en producción, así que compara su propio `VERCEL_GIT_COMMIT_SHA` con el commit fusionado. Vale si es igual o si main ya avanzó y lo contiene.
- `version` y `sin_errores_nuevos` se suman solos a todo pedido de código. Una pantalla privada que manda al ingreso responde bien, pero eso no prueba lo que cambió: ese pedido necesita también «Lo probé».
- `verificar_at` guarda cuándo toca la próxima comprobación. La primera deja la hora de la segunda; recién la segunda marca «Verificado».
- **Sin chequeos propios de lo que cambió,** el pedido queda en «Publicado, falta tu comprobación», en «Necesito tu decisión», con el botón «Lo probé».
- **Si uno falla,** no llega a Verificado: queda «Falló después de publicar» y ofrece volver al respaldo de main.

Una fase que no corresponde no se dibuja. **Aprobar nunca marca «publicado».** El bloqueo se ve en cualquier fase, en una frase: qué falta, quién lo destraba y desde cuándo. Ejemplo: «Espera presupuesto. Se destraba solo el 1 de enero.»

### 3.7 Riesgo y autonomía

Siguen los cuatro grupos de la página 21. `riesgoDe()` toma el mayor entre tipo de trabajo, palabras, operación y archivos. Un modelo puede pedir que suba, nunca que baje.

| Nivel | Qué incluye | Opciones en el panel | Al empezar |
|---|---|---|---|
| Bajo | Leer, medir, analizar, escribir borradores | Sola · Preguntame · Apagado | **Sola** |
| Medio | Cambio en una rama propia, pruebas y preview, solo en las zonas de abajo | Sola hasta la preview · Preguntame · Apagado | **Preguntame**, hasta que pase el ensayo simulado |
| Alto | Aplicar una configuración con vuelta atrás; preparar listas comerciales | Preguntame · Con permiso hasta una fecha (máximo 30 días) · Apagado | **Preguntame** |
| Crítico | Publicar en producción, dinero, accesos, claves, topes, migraciones, envíos y todo archivo sin zona | Preguntame con el código · Apagado | **Preguntame con el código** |

- Se configura por negocio y para «Todo el panel». Se guarda en `system_settings`, clave `oficina_autonomia`. Si nadie configuró nada, rige «Al empezar». Si no se pudo leer, todo queda en «Preguntame».
- **Se suma a los interruptores de la ola 1, no los reemplaza.** Vale lo más restrictivo. Se ven en el mismo lugar: «Qué puede hacer sola» va debajo de `empresa-interruptores.tsx`, no en otra pantalla. Si un permiso está «desconocido», frena lo que tiene efecto, igual que hoy.
- **El nivel medio cambia una sola vez.** Pasa a «Sola hasta la preview» cuando se cumplen las dos cosas: el ensayo simulado (1I) está aprobado y las ramas `claude-panel/*` ya no se despliegan solas (3.9). Dirección lo registra en `oficina_autonomia.ensayo`, con versión y fecha. Si falta el registro, sigue «Preguntame». Si el dueño eligió un valor, manda el suyo.
- **Todo archivo es crítico, salvo una lista corta** (`zonaDeArchivo(ruta, contenido)`, en `riesgo.ts`):

| Archivo | Nivel |
|---|---|
| `src/components/**` que no llama a una API, fuera de `acceso`, `agentes`, `campanas`, `laboratorio`, `seguimiento` y `wasender`; hojas `.css` de `src/`; `docs/**`, salvo `docs/ejecucion-plan-2512/migraciones/**`; pruebas **nuevas** | Medio |
| Un componente de esas mismas carpetas que sí llama a una API; cambiar o sacar una prueba que ya existe | Alto |
| Todo lo demás | Crítico |

- «Todo lo demás» incluye, y la prueba lo nombra una por una: `src/lib/**` (con la propia Oficina, `claude-code`, `github`, `ia`, `entorno`, `acceso`, `presupuesto`, `campaigns.ts`, `messaging.ts`, `campanas`, `envios`, `seguimiento`, `recontacto`, `whatsapp`, `meta` y `wasender`), `src/app/api/**`, `supabase/**`, `.github/**`, `.claude/**`, `cerebro/**`, `ORDENES.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `next.config.mjs` y `vercel.json`. Así la Oficina no puede aflojar su propio control.
- **Consecuencia:** al principio, casi todo cambio de lógica pide el código. Una zona se pasa a medio con un cambio en esa lista y su prueba, no desde el panel.
- **Bots: exclusión dura** (orden 32). `tocaBots()` mira tres cosas: archivos (`src/lib/ai-agent/**`, `src/lib/agentes/**`, `src/components/agentes/**`, `src/app/api/agentes/**`), operaciones del catálogo (clave `bot_*`, `perfil_version_del_conocimiento` y toda ruta `agentes/`, `conocimiento` o `laboratorio`) y palabras (entrenamiento, prompt, versión o configuración de un bot). Si da que sí, no hay «Prepararlo» ni «Aplicar» **en ningún nivel, ni con PIN**. El pedido solo puede analizar y termina como propuesta en la columna de decisiones que ya existe (`src/lib/decisiones/**`, 0718), donde aprobar no aplica nada (`src/lib/decisiones/reglas.ts:10`).
- **Después de programar se recalcula** con los archivos que de verdad cambiaron. Si subió, el pedido se frena con «Creció el riesgo».
- Un cambio en destinatarios o costo cambia la huella y anula el permiso.

### 3.8 Qué pasa al aprobar

| Tipo | Botón | Paso siguiente |
|---|---|---|
| Texto, análisis, investigación | «Está bien» | Pasa a Terminado, con «Copiar» y «Convertir en trabajo» |
| Publicación o envío | «Está bien» | Terminado, con enlace a Contenido o Campañas. No sale nada |
| Configuración | «Aplicar» | Crea la tarjeta de confirmación que ya existe (`asistente_acciones`), con su vuelta atrás |
| Cualquier cosa de bots | «Está bien» | Propuesta en la columna de decisiones. No se aplica desde la Oficina |
| Código propuesto en texto | «Prepararlo» | Autoriza el trabajo en una rama |
| Código en preview | «Publicar» | Dentro de la ficha, con la misma ruta de API reforzada. El plano 02 redirige la pantalla `/claude-code`; esa ruta queda |

**Publicar un pedido.** La ruta busca el pedido por `code_sesion_id` (nunca lo toma de lo que manda la pantalla). Si la sesión tiene uno, exige todo esto, en este orden:

1. `confirmo`, la palabra PUBLICAR y el SHA de main, como hoy.
2. `ramaSha` recibido igual a la cabeza actual de la rama.
3. Ese mismo SHA en `evidencia.revisado`, `evidencia.probado` y `evidencia.en_preview`, las tres en `ok`. En un cambio solo de documentos no se pide preview.
4. Riesgo recalculado con la diferencia: ni supera lo autorizado ni toca bots.
5. Permiso vigente y con la misma huella.
6. El PIN, con `confirmPin` (`src/lib/acceso/confirmar-pin.ts:9`).

Si falla algo, responde 409 (428 si falta el PIN), dice qué falta y no fusiona. `fusionarEnMain` recibe **el SHA**, no el nombre de la rama: GitHub acepta los dos. La fusión es la operación `publicar:<sha>`; si se pierde la respuesta, se mira si ese SHA está en main. Si no se puede leer el pedido, no se publica.

**Una sesión sin pedido** (Claude Code, el que maneja el dueño) conserva sus dos pasos. Cambia una cosa: se fusiona el SHA leído al confirmar, y si la pantalla manda `ramaSha`, tiene que coincidir.

«Convertir en trabajo» crea un pedido hijo con `padre_id` y clave `hijo:<id del padre>:<huella>`: dos toques crean uno solo.

### 3.9 Código sin depender de un proveedor

- `correrAgenteCode` hoy llama directo a Claude (`src/lib/claude-code/agente.ts:105`). Suma un parámetro **opcional**, `conversador?: Conversador`, el tipo que define 1B en `src/lib/ia/conectores/tipos.ts`. Si falta, usa el conector de Claude: la ruta de Claude Code (`src/app/api/claude-code/mensaje/route.ts:107`) y la empresa (`empresa/servidor.ts:1047`) compilan y se comportan igual sin tocarlas. Las herramientas, la rama propia, el tope y el plazo no cambian.
- Las ramas siguen con el prefijo actual, porque la base y la publicación lo exigen (`supabase/migrations/0702_claude_code.sql:38`).
- **Un ejecutor nuevo en código entra a prueba:** solo riesgo medio, una rama por vez, hasta 5 archivos. Sale de prueba cuando pasa los casos de código del ensayo (sección 5). Si mezcla negocios, pierde una exclusión o repite una acción, queda apagado para código.
- Cada escritura en la rama es una operación reservada. El commit lleva la clave en su mensaje: así se comprueba lo incierto sin repetirlo.
- **Pull request, para que corran las pruebas.** Después del último commit, el código del panel llama a `abrirPullRequest`, como operación reservada con clave `pedido:abrir_pr:<rama>`. La función ya devuelve el que estaba abierto. El repositorio es público: título y texto llevan solo el identificador del pedido y los archivos, nunca el objetivo ni lo que escribió el dueño. El pull request no se fusiona desde GitHub.
- **Antes de abrirlo se mira la diferencia.** Si toca `supabase/`, se frena con «Toca la base»: crear una base de prueba puede cobrar (`cerebro/AHORA.md:12`). Las migraciones se entregan en `docs/ejecucion-plan-2512/migraciones/`. También se frena si la lista de archivos llegó cortada (100 o más).
- «Probado» sale de `verificacionEstricta` (3.6). «Publicado», de comparar con main. No interviene ningún modelo.

**Una sola preview** (decisión del dueño, `cerebro/AHORA.md:57`). El trabajo queda en su rama, con pruebas y diferencia; no tiene preview propia.

- La preview de la Oficina es **una** rama fija y dedicada, `panel/preview`. `moverPreview(sha)` la apunta al commit del pedido; no acepta otra rama ni toca main. Así se prueba el mismo SHA que se revisó.
- **De a uno.** El pedido que la usa tiene `preview_hasta`, y un índice único impide que haya dos. Los demás dicen «Espera la preview: la usa “…”». Se libera al publicar, pedir cambios o descartar, y a las 24 horas si otro espera.
- **Si Dirección la está usando,** se ve «Espera la preview: la usa Dirección». El nombre de la rama se guarda en `system_settings`, clave `oficina_preview`; sin ese dato, no se mueve nada.
- **Despliegues por rama:** hoy `vercel.json` no los limita, así que cada rama puede crear el suyo. Se apagan para `claude-panel/*` con `git.deploymentEnabled`. Es la decisión de «una sola preview» ya tomada: lo cambia Dirección al publicar esta versión, no la Oficina. Hasta entonces, el nivel medio sigue en «Preguntame».
- La preview comparte la base con producción: vale el candado de envíos de la ola 1.

### 3.10 Recuperar lo ya hecho

Primero se cuenta, con una lectura agregada (sin textos), que corre quien tenga acceso a la base:

```sql
select ejecutor, clase, estado, repaso, decision, (titulo like 'Empresa · %') as de_empresa, count(*)
from bandeja_claude group by 1, 2, 3, 4, 5, 6 order by 7 desc;
```

`rescatar(pedido)` en `src/lib/oficina/rescate.ts` decide sin cambiar la fila. No hay importación ni copia: el identificador, el resultado original y la decisión quedan como están.

| Situación | Dónde aparece | Qué se ofrece |
|---|---|---|
| Lista, sin repaso ni decisión | Estoy trabajando («Espera otra mirada»); si no hay revisor, Necesito tu decisión | El coordinador pide una revisión a otro. O «La reviso yo» |
| Lista y repasada, sin decisión | Necesito tu decisión | Las acciones de 3.8 |
| Aprobada, de texto | Terminado, «Aprobada» | «Convertir en trabajo» |
| Aprobada, de código o configuración, con prueba en main | Terminado, «Publicada» | Nada |
| Aprobada, de código o configuración, sin prueba | Necesito tu decisión, agrupadas en **una sola tarjeta**: «N aprobadas sin constancia de que se hayan hecho» | «Ya está» (pide dónde), «Prepararla», «No hace falta» (con motivo) |
| En marcha, con el turno vencido (o sin turno y sin cambios hace más de 60 minutos) | Estoy trabajando | Relevo |
| `espera_permiso` (código que propuso Jarvis, 0686) | Necesito tu decisión | «Prepararlo» y «Descartar» |
| `pendiente` o `en_espera`, sin permiso nuevo | Riesgo bajo: En la fila. Los demás: Necesito tu decisión | Sigue solo, o «Autorizar» |
| `pendiente` o `en_espera` con `aprobado_at` y sin `autorizacion` (el botón viejo de código) | Necesito tu decisión | Permiso nuevo. Nunca arranca con el viejo |
| Informes de la empresa | No entran | Los sigue votando su comité |

- La fila del botón viejo se mira antes que la de «sin permiso nuevo»: gana la más estricta.
- Las filas viejas tienen `entorno` vacío: son de producción y la preview no las toma.
- Lo rescatado de código recalcula riesgo y pide permiso nuevo: la aprobación vieja no autorizaba a ejecutar.

### 3.11 El coordinador y el vigía

El latido usa la dirección que ya existe, `/api/oficina/gemini-tanda`; ningún archivo del repositorio crea su tarea programada, así que hay que confirmar en la base que está activa. El latido de la empresa llama a la misma función: el turno impide que se pisen.

| Orden | Qué hace | ¿IA? |
|---|---|---|
| 1 | Vence turnos y reservas, comprueba lo incierto, lee pruebas, preview y main, corre las verificaciones cuyo `verificar_at` llegó, libera la preview, destraba lo que esperaba presupuesto | No |
| 2 | Relevo de un pedido cortado | Según el pedido |
| 3 | Una revisión pendiente | Sí |
| 4 | Un pedido nuevo permitido | Según el pedido |

- Como mucho **un** pedido con IA por latido. Si hay un plan de trabajo publicado (plano 07), sigue su orden y saltea lo que espera a otro pedido. Lo que no está en el plan va después: primero lo que dejó el dueño, después lo más viejo. El plan ordena; **no** da permiso.
- **El vigía busca problemas sin IA** con las lecturas que ya reúne la empresa (`juntarCandidatos`, `empresa/servidor.ts:369`): salud, errores, cifras y pendientes. Un hallazgo repetido no crea otro pedido: tiene clave única mientras siga abierto.
- **Cuándo se llama a un modelo:** hay que explicar una causa, escribir, programar o revisar; el nivel lo permite; y hay presupuesto. Si no cambió nada, no se llama a nadie.
- **Gasto:** mandan el cupo actual de la empresa por proveedor (`oficina_empresa_config`) y el tope general. No se sube ninguno. Límite inicial por pedido: USD 0,40, el tope por tarea de la 0705. Para más, pregunta.
- **De dónde sale el gasto:** `leerGastoOficina` suma, por proveedor, el registro de la empresa y, para los que no son Gemini ni Claude, `ia_reservas` con origen `oficina`. Cada llamada se anota en uno solo de los dos. Un proveedor que no conoce también se cuenta. Las llamadas del coordinador a Gemini se registran con `uso = 'oficina'`, así no figuran como gasto de los bots (`supabase/migrations/0705_oficina_empresa.sql:252`).
- **Empresa apagada** frena lo que la empresa se asigna sola. No frena los pedidos del dueño ni la vigilancia. La pantalla lo dice así.
- El turno de la empresa abre si hay quien produzca. Si no hay quien revise, la revisión queda pendiente.
- **Preview:** el coordinador toma solo pedidos de su propio entorno. En preview no publica ni ejecuta efectos.
- **Desde la preview se mira y se prueba; se decide en el panel real.** Comparte la base, así que la ola 1 ya frena ahí crear pedidos, decidir, arrancar y cambiar la empresa (`respuestaDiferidoFrenado`, 409), y toda escritura en GitHub. Por eso «Lo probé», «Pedir ajuste», «Publicar» y «Liberar» se tocan en producción. La ficha abierta en la preview lo dice y no muestra esos botones. Las acciones nuevas de este plano conservan esa guardia. El laboratorio, con base propia, prueba el circuito entero.
- Cada cierre se anota en la bitácora común (`anotarAlTerminar`).

### 3.12 La pantalla

`/oficina` abre con las bandejas; el edificio queda donde está hoy y se carga después. Todo se puede hacer sin el 3D.

**Una sola pantalla, hecha en dos tiempos.** 1H cambia el tablero y crea la ficha. 7C (plano 07) toma esos mismos archivos, pone la mesa y el edificio lado a lado y le suma a la ficha «Ver en el edificio» y «De qué depende». 7C **no** crea otra ficha ni otra regla.

| Bandeja | Qué entra (se evalúa en este orden) |
|---|---|
| **Terminado** | Aprobado sin trabajo pendiente, publicado y verificado, o descartado |
| **Necesito tu decisión** | Falta permiso, falta el OK de algo que no pasa por la preview, falta «Lo probé», o el bloqueo lo destraba el dueño |
| **Listo para probar** | Revisado, con pruebas en verde y con la preview en sus manos |
| **En la fila** | Permitido y nadie lo tomó todavía. No es una bandeja más: es un renglón plegado debajo de «Estoy trabajando», con su propio número |
| **Estoy trabajando** | Todo lo demás, incluido lo trabado y lo que espera otra mirada o presupuesto. Lo trabado va primero, con su motivo |

Cada pedido está en una sola. En pantalla van con los nombres y el orden de la página 20: Necesito tu decisión, Estoy trabajando, Listo para probar y, plegado, Terminado. **Abre en «Necesito tu decisión» si hay algo**; si no, en «Listo para probar» y después en «Estoy trabajando». La cifra es el largo de la lista. Terminado muestra los últimos 40 y «Ver más».

- **Una cifra, una fuente.** `bandejaDe` es la única regla y `cuentaDeBandejas` la única cuenta. La Oficina y la tarjeta de Cerebro muestran esas cifras con esos nombres desde 1H; la Torre y el Edificio, desde 7D (plano 07). La regla de `mundo/estado.ts` del 07 llama a `bandejaDe`: no escribe otra. Los informes de la empresa no entran: los sigue votando su comité y se ven aparte, como hoy.
- **`colasDeTareas` queda como adaptador,** para que la escena siga moviendo a sus personajes. Se calcula desde las bandejas: `entrada` es En la fila; `marcha`, Estoy trabajando; `repasar`, lo que ahí espera otra mirada; `ok`, Listo para probar más Necesito tu decisión; `cerradas`, Terminado. «Para repasar» y «Para tu OK» salen de la Oficina y de Cerebro en 1H, y de la Torre en 7D.
- **Tarjeta:** título, negocio, una frase de estado o bloqueo, y **un** botón principal. Nada de modelos ni costos.
- **Ficha** (`/oficina?pedido=b-ID`; sin prefijo se entiende `b-`; `e-ID` es una tarea del turno y la suma 7C): panel al costado desde 1024 px; pantalla completa en el celular. En orden: qué pediste, qué queda afuera, cómo va, resultado, qué se comprobó, qué sigue. Plegado en «Detalles»: quién trabajó, relevos, gasto, archivos y versión.
- **Relevo a la vista**, con hora: «Siguió Gemini porque Claude llegó a su tope del mes». Desde el edificio se abre la misma dirección.
- **Ajustes de la Oficina** (plegado): «Quién trabaja» y «Qué puede hacer sola». Reemplaza el interruptor «Usar Claude» de esta pantalla. Por defecto, «Automático».
- **`/bandeja`** muestra estas mismas bandejas filtradas por el negocio, dentro del marco del perfil. El formulario y las tareas viejas no se pierden: es la misma tabla.
- **Accesible:** pestañas con flechas (ya resuelto en `tablero-tareas.tsx`), foco que vuelve a la tarjeta, avisos con `role="status"`, botones de 44 px y estado con texto además de color.
- **Si falla la lectura,** se ve lo anterior con su hora y «Reintentar». Nunca un cero.
- Sin otra hoja de estilos. El aspecto por negocio y los dos modos son de los planos 06 y 07.

### 3.13 Migraciones

Se escriben en `docs/ejecucion-plan-2512/migraciones/`. Repetibles, con RLS, sin permisos para `anon` ni `authenticated` y sin borrados. Las aplica Dirección con el OK del dueño.

| Archivo | Qué hace |
|---|---|
| `0730_oficina_ficha.sql` | Suma a `bandeja_claude`: `entorno`, `ficha`, `riesgo`, `limite_usd`, `autorizacion`, `evidencia`, `bloqueo`, `clave_pedido` (única si no es nula), `padre_id`, `turno`, `tomado_hasta`, `repaso_por`, `verificar_at`, `preview_hasta` (índice único: un solo pedido la tiene) y `code_sesion_id uuid references claude_code_sesiones(id)` (única si no es nula). Amplía `ejecutor` a cualquier nombre corto válido y `origen` con `aprendizaje`. Índices por `tomado_hasta` y `verificar_at` de lo que está abierto. No rellena `entorno` en las filas viejas |
| `0731_ia_operaciones.sql` | `ia_operaciones`: clave única, origen, pedido, negocio, tipo, si tiene efecto, estado, resultado y comprobante confirmados. `ia_intentos`: operación, turno, ejecutor, estado, `reserva_id` (de `ia_reservas`), vencimiento, latencia, resultado propio y fechas; único por operación, turno y ejecutor. Amplía `ia_reservas.proveedor`, que hoy admite dos nombres. Las cuatro funciones de 3.5. Rechazan borrados con `prevent_hard_delete()`. **Va después de la 0721** |
| `0732_empresa_proveedores.sql` | Amplía `oficina_empresa_registro.proveedor`, que hoy admite solo dos nombres |

**Por qué dos tablas nuevas:** `recorrido` se reescribe entero en cada paso y no puede ser único. `ia_reservas` (0721) cuida la plata, pero no sabe qué se estaba haciendo, quién lo tenía ni si hubo un efecto afuera. `agent_turn_logs` y `claude_gasto` siguen mandando en el tope de Gemini y Claude. Para otro proveedor, el gasto sale de `ia_reservas`. Así ningún gasto se cuenta dos veces.

**Sin las migraciones:** las bandejas se ven igual, calculadas con las columnas viejas. Dejar un pedido, pedir cambios y descartar funcionan como hoy; «La reviso yo» también: guarda `repaso = 'repasada'` y suma un paso a `recorrido` con agente «Dueño» y nota «La revisó». `etiquetaEjecutor` lee primero `repaso_por`, después ese paso, y si no hay ninguno dice «Revisado», sin nombre. Hoy da por hecho que fue Claude (`reglas.ts:494-495`). Permisos por nivel, relevo automático, pedidos hijos, código y publicación desde la ficha quedan deshabilitados y dicen «Falta aplicar la 0730». La detección es la que ya se usa (`servidor.ts:210`).

## 4. Lotes

Todos empiezan con la ola 1 integrada. **Ningún archivo está en dos lotes de este plano.** Cinco pruebas compartidas se tocan también en otros planos, pero acá solo las edita 1-0 y en un turno fijo:

| Prueba (`tests/unitarias/`) | También la editan | Qué saca 1-0 |
|---|---|---|
| `diseno-emil-1112` | 2-0, 4B y 3-0 | Los dos controles de `oficina.css` |
| `retoque-visual-1012` | 3-0 y 3F | La tipografía de `src/app/oficina/page.tsx` |
| `rendimiento-1112-noche` | 4-0 y 3-0 | El sondeo de `api/oficina` y `servidor.ts` |
| `urgentes-1012` | 3-0 | `gemini-tanda`, la lista liviana, el detalle y el ritmo de consulta |
| `revision-direccion-1112` | 3-0 | La aprobación en `api/bandeja-claude/[id]` y la Bandeja para Claude |

**Turno: 1-0 → 2-0 y 4-0 → 4B → 3-0 → 3F.** 1-0 se integra antes de que arranquen los otros. Si 4-0 ya corrió, 1-0 parte de su versión; nunca a la vez.

| Lote | Qué entrega | Depende de | Tamaño |
|---|---|---|---|
| 1-0 | Contrato: tipos y reglas puras | Ola 1 | Mediano |
| 1A | Base: migraciones, pedidos y operaciones | 1-0 | Grande |
| 1B | Proveedores: conectores, estado y registro | 1-0; se prueba con 1A | Mediano |
| 1C | Coordinador y relevo | 1D, 1G y 2-0 | Grande |
| 1D | Código con cualquier proveedor, evidencia, preview y vigía | 1A, 1B | Grande |
| 1E | Decidir, aplicar, publicar y rescatar | 1C y 2-0 | Grande |
| 1F | Empresa sin proveedor fijo | 1C | Mediano |
| 1G | Ajustes: quién trabaja y autonomía | 1A, 1B | Chico |
| 1H | Pantalla: bandejas y ficha | 1-0 para empezar; 1E y 1G para cerrar | Grande |
| 1I | Recorridos, ensayo y cierre | Todos | Mediano |

El orden de todos los planos juntos está en `ORDEN.md`.

**A la vez:** 1-0 → 1A, 1B y 1H (y 2-0 del plano 02) → 1D y 1G → 1C → 1E y 1F → cierre de 1H → 1I. 2-0 va antes de 1C y 1E porque separa `jarvis-tablero` y `jarvis-pedido-codigo`.

### 1-0 · Contrato
- **Nuevos:** `src/lib/ia/registro.ts`, `src/lib/ia/elegir-ejecutor.ts`, `src/lib/oficina/{pedido,fases,riesgo,revision,bandejas,autonomia,orden}.ts`.
- **Se puede hacer en dos partes.** 1-0a: los archivos nuevos y sus pruebas; no toca nada existente. 1-0b: los tres archivos y las cinco pruebas de «Cambia», cuando entren `jarvis-nucleo`, `oficina-empresa` y la sesión de pruebas y controles.
- **Cambia:** `src/lib/oficina/clases.ts`, `src/lib/oficina/reglas.ts`, `src/lib/oficina/ejecucion.ts` y las cinco pruebas compartidas de arriba.
- **Separa esas pruebas,** sin cambiar qué comprueban, en `oficina-previas-pantalla` (1H), `oficina-previas-rutas` (1E) y `oficina-previas-servidor` (1C). Desde ahí cada lote ajusta solo la suya.
- `orden.ts` es el enchufe del plan de trabajo (plano 07). Nace contestando `null`, que significa «sin plan: lo más viejo primero». 1C y 1F lo usan desde el principio y 7P lo completa, sin volver a tocarlos:

```ts
// src/lib/oficina/pedido.ts
export type ClavePedido = `b-${string}` | `e-${string}`;   // Bandeja o turno de la empresa
export function leerClave(v: string): ClavePedido | null;    // sin prefijo, b-
// src/lib/oficina/orden.ts
export interface OrdenDelPlan { version: number; claves: ClavePedido[]; esperan: ClavePedido[] }  // esperan: su dependencia no terminó
export async function ordenDelPlan(): Promise<OrdenDelPlan | null>;
```

- `bandejas.ts` define `bandejaDe` y `cuentaDeBandejas`; `colasDeTareas` pasa a adaptador con el mismo nombre y tipo, así nada deja de compilar. `etiquetaEjecutor` deja de dar por hecho que revisó Claude.
- `Ejecutor` de `reglas.ts:157` pasa a `string`; los nombres se leen del registro. `puedeAprobar` usa `puedeRevisar`. `puedeGemini` queda como regla de «solo texto» hasta que nadie la use. `COLUMNAS_*` no se tocan acá.
- **Pruebas:** nuevas `oficina-pedido`, `oficina-fases`, `oficina-riesgo`, `oficina-bandejas` e `ia-elegir-ejecutor`; actualiza `oficina-alcance-gemini.test.ts` y `oficina-reglas.test.ts`. Incluye: cada pedido cae en una sola bandeja (todas las combinaciones); el autor nunca se elige; sin Claude siempre hay salida para un pedido de texto; `oficina-riesgo` recorre el árbol real y falla si un archivo que envía, autoriza, publica o define bots queda en medio, y si una operación `bot_*` del catálogo admite «Aplicar».

### 1A · Base
- **Nuevos:** las tres migraciones, `src/lib/oficina/pedidos-servidor.ts`, `src/lib/ia/operaciones-servidor.ts`, `src/lib/oficina/gasto-servidor.ts`, `tests/integracion/oficina-relevo.int.test.ts` y `tests/unitarias/oficina-gasto.test.ts`.
- **Una sola función para dejar una propuesta en la columna de decisiones,** y ya existe: `proponerAlDueno` (`src/lib/cerebro/manos/propuestas-servidor.ts`). No pisa una decisión tomada y repetir la clave no hace nada. Hoy firma siempre como «cerebro»: 1A le suma `origen?: string`, con ese valor por defecto. La usan los pedidos de bots de este plano y los patrones del 08 (8C).

- **Gasto común,** para que 1C no dependa de 1F ni haya vuelta de imports:

```ts
// src/lib/oficina/gasto-servidor.ts. Las dos lanzan si no se pudo medir
leerGastoOficina(ahora: Date): Promise<Record<string, { diaUsd: number; mesUsd: number }>>
leerGeminiFueraDeOficina(ahora: Date): Promise<number>
```

  `empresa/servidor.ts` sigue con las suyas hasta que 1F las cambie por estas.
- **Una sola reserva de plata:** usa la de la ola 1 (3.5). `reservarGasto` y `conciliarGasto` no cambian de firma.
- **Pruebas:** contra Postgres, con **dos trabajadores a la vez**: cada renglón de la tabla de transiciones de 3.5; dos toman y gana uno; el tardío guarda su costo sin tocar lo del segundo; el límite suma los dos; dos reservas no lo pasan; dos revisores sobre la misma versión son dos operaciones; dos pedidos no tienen la preview juntos; no se puede borrar; aplicar dos veces no falla; sin migración, la lectura anda. En `oficina-gasto`: un proveedor desconocido suma y nada se cuenta dos veces.

### 1B · Proveedores
- **Nuevos:** `src/lib/ia/conectores/{tipos,gemini,claude,compatible,simulado}.ts`, `src/lib/ia/registro-servidor.ts`, `src/lib/ia/generar.ts`.
- **Cambia:** `src/lib/ia/gasto-turno.ts` y `src/lib/ia/reserva-servidor.ts`: `ProveedorGasto` pasa de dos nombres a `string`, con el límite por turno y el precio leídos del registro. Gemini y Claude conservan sus valores de hoy (USD 0,50 y USD 1,50 por turno).
- **Contrato:** `Conversador` se define en `conectores/tipos.ts` y `generar.ts` exporta `conversar(...)` con la firma del plano 02 (§3.9). `conexionDe` queda interna.
- No cambia `motor.ts` ni `eleccion.ts`: los sigue usando Jarvis. El simulado existe solo en pruebas y en el laboratorio.
- **Pruebas:** `ia-conectores` e `ia-registro-servidor`: 402, 429, 5xx, tiempo agotado y vacío se traducen igual; sin clave queda «sin conectar»; el compatible rechaza direcciones que no sean `https`; ninguna clave sale en un error.

### 1C · Coordinador
- **Nuevos:** `src/lib/oficina/coordinador.ts` (qué toca ahora, puro), `src/lib/oficina/coordinador-servidor.ts`, `src/lib/oficina/relevo.ts`.
- **Cambia:** `src/lib/oficina/servidor.ts`, `src/app/api/oficina/gemini-tanda/route.ts`, `src/app/api/oficina/arrancar/route.ts` («Seguir ahora»). Usa `gasto-servidor.ts` (1A) y `pausaPorBots`, sin importar `empresa/servidor.ts`.
- Exporta `correrCoordinador(o: { origen: "latido" | "panel"; pedidoId?: string }): Promise<{ hizo: string; bloqueo: Bloqueo | null }>`; la usan 1E y 1F.
- El orden sale de `ordenDelPlan()` (1-0).
- `ejecutarConGemini` queda como entrada compatible y llama al coordinador. El freno por crédito que hoy comprueba `urgentes-1012.test.ts:71` se conserva. `cerebro-nucleo-todo-conectado` lee `servidor.ts`: queda en verde sin tocarla.
- **Pruebas:** `oficina-coordinador`, `oficina-relevo` (cada renglón de la tabla de cortes); actualiza `oficina-previas-servidor` y `jarvis-tablero`, que 2-0 ya separó. Una sesión externa que avanza a los 20 minutos conserva su turno. La preview no toma una fila sin `entorno`.

### 1D · Código
- **Nuevos:** `src/lib/oficina/codigo-servidor.ts`, `src/lib/oficina/evidencia-servidor.ts`, `src/lib/oficina/preview-servidor.ts`, `src/lib/oficina/vigia.ts`.
- **Cambia:** `src/lib/claude-code/agente.ts` (solo el parámetro opcional) y `src/lib/github/repo.ts`: suma `verificacionEstricta`, `estaEnMain`, `buscarCommitPorClave` y `moverPreview`. Lo que ya existe no cambia de firma ni de respuesta.
- **Hace:** rama, commits, control de `supabase/`, pull request, lectura de pruebas y reserva de la preview, cada paso como operación. Guarda `code_sesion_id` al abrir la rama.
- **Pruebas:** `oficina-vigia` (sin cambios no llama a ningún modelo), `oficina-codigo` y `oficina-evidencia`: el mismo guion con dos conectores da la misma rama; un archivo fuera de lo autorizado frena; un commit nuevo anula revisión y pruebas; un despliegue fallido no es «en preview». En `oficina-evidencia`, además: sin check, check ilegible, check cancelado, despliegue bien y nada más, rama con `supabase/` (no abre pull request), solo documentos y chequeo desconocido. Dos aperturas dan un solo pull request y su texto no trae el objetivo. Los dos llamadores actuales de `correrAgenteCode` dan el mismo resultado.

### 1E · Decidir y rescatar
- **Nuevos:** `src/lib/oficina/decidir-servidor.ts`, `src/lib/oficina/rescate.ts`.
- **Cambia:** `src/app/api/oficina/[id]/route.ts`, `src/app/api/bandeja-claude/route.ts`, `src/app/api/bandeja-claude/[id]/route.ts`, `src/app/api/claude-code/sesiones/[id]/publicar/route.ts` y `src/lib/claude-code/publicar.ts`. Oficina y Bandeja deciden con la misma función.
- `publicar.ts` conserva `validarConfirmacionPublicar` y suma `validarPublicacionDePedido`, pura, con la lista de 3.8. La pantalla vieja de Claude Code no cambia: si la sesión es de un pedido, la ruta le contesta «Se publica desde la ficha de la Oficina».
- `PATCH` mantiene `aprobada`, `cambios` y `rechazada`, y suma `autorizar`. `POST { accion }`: `seguir`, `gemini` (compatible), `revisar_yo`, `convertir`, `ya_esta`, `aplicar`, `lo_probe`. `aplicar` vuelve a pasar por `tocaBots()` antes de llamar al plano 02. Lo crítico pide el código con el mismo control de `src/app/api/asistente/acciones/[id]/route.ts:33-35`.
- **Pruebas:** `oficina-rescate`, `oficina-decidir` y `oficina-publicar` (un caso por cada exigencia de 3.8, y que se fusione el SHA); actualiza `claude-code`, `oficina-previas-rutas` y `jarvis-pedido-codigo`, que 2-0 ya separó.

### 1F · Empresa
- **Cambia:** `src/lib/oficina/empresa/{servidor,presupuesto,auditoria-servidor}.ts`, `src/app/api/oficina/empresa/latido/route.ts`.
- `leerCola` ordena con `ordenDelPlan()` si hay plan; si no, como hoy.
- `leerGastoEmpresa` y `leerGeminiNoOficinaUsd` salen: usa `gasto-servidor.ts`. Cuando una tarea de código entrega su rama, copia `code_sesion_id` a la fila de la Bandeja.
- **Pruebas:** actualiza `oficina-empresa`, `oficina-empresa-autonoma`, `empresa-tablero-verdad`, `oficina-torre-buscador` y `volver-y-cifras-2512` si el texto que leen cambió. Prueba explícita: sin clave de Claude, el turno abre y nadie revisa lo propio.

### 1G · Ajustes
- **Nuevos:** `src/lib/oficina/autonomia-servidor.ts`, `src/components/oficina/ajustes-oficina.tsx` (exporta `<AjustesOficina />`).
- **Cambia:** `src/app/api/oficina/empresa/route.ts`: `GET ?parte=ajustes` y `PATCH { ajustes }`. Se usa esta ruta porque ya es «lo decide el dueño en persona» (`src/lib/asistente/catalogo.ts:1300`).
- **Pruebas:** `oficina-autonomia`: error de lectura es «Preguntame»; subir autonomía pide el código, bajarla no; crítico no admite «Sola»; dos pantallas a la vez no se pisan.

### 1H · Pantalla
- **Nuevos:** `src/components/oficina/{bandejas-oficina,tarjeta-pedido,ficha-pedido}.tsx`.
- **Cambia:** `src/components/oficina/{tablero-tareas,tarea-oficina}.tsx`, `src/components/cerebro/oficina.tsx`, `src/app/oficina/page.tsx`, `src/app/oficina/oficina.css`, `src/app/bandeja/page.tsx`, `src/lib/oficina/{panel,arranque-cliente}.ts` y `src/lib/cerebro/tarjetas.ts`.
- **No toca** `torre-oficina.tsx`, `torre.ts` ni `edificio-datos.ts`: son de 7D y siguen andando con el adaptador.
- `ficha-pedido.tsx` exporta `<FichaPedido clave={ClavePedido} alCerrar={() => void} arriba?={ReactNode} abajo?={ReactNode} />`. Los dos lugares opcionales son para 7C.
- `src/components/bandeja/bandeja-claude.tsx` y `src/components/oficina/permisos-codigo.tsx` quedan en el repositorio sin uso, no se borran.
- «Publicar» en la ficha manda `ramaSha` y pide el código. `/oficina?bandeja=decision|trabajando|probar|fila|terminado` abre esa bandeja; un valor desconocido abre la de siempre.
- **Pruebas:** `oficina-pantalla` y `oficina-una-cuenta` (con la misma lista, Oficina y Cerebro dan las mismas cifras; 7D le suma Torre y Edificio); actualiza `oficina-previas-pantalla`, `oficina-para-tu-ok` y `cerebro-tarjetas-1112`. `arreglos-jarvis-0612` queda en verde sin tocarla. `diseno-guardas` no puede empeorar.

### 1I · Cierre
- **Nuevos:** `tests/laboratorio/recorridos/oficina.cjs`, `tests/laboratorio/ensayo-proveedores.ts` (con los 40 pedidos de la página 29; 2G usa este mismo conjunto y no arma otro), `docs/ejecucion-plan-2512/etapa2/oficina/{ENTREGA,INFORME,MIGRACIONES}.md`.
- **Cambia:** `.claude/skills/oficina/SKILL.md` (tomar por las funciones de la base, no con `update` directo) con turno de 60 minutos renovable, y las pruebas `cerebro-nucleo-todo-conectado` y `arreglos-jarvis-0612`. Los demás lotes, también los del plano 02, las mantienen en verde; si una contradice este plano, lo avisan a 1I.

### Lo que este plano les da a otros

Cubre lo que piden los planos 02 (3.9) y 08. Los tipos viven en `src/lib/oficina/pedido.ts` y las firmas se fijan en 1-0.

```ts
// src/lib/oficina/pedidos-servidor.ts (1A)
crearPedido(p: NuevoPedido): Promise<{ ok: true; pedido: PedidoVisto; repetido: boolean }
  | { ok: false; codigo: "datos" | "otro_negocio" | "falta_activar" | "error"; error: string }>
leerPedido(id: string, ambito: Ambito): Promise<Pedido | null>
leerPedidos(f: { perfil: SlugPerfil | null; ids?: string[]; charlaId?: string; bandeja?: BandejaOficina }): Promise<PedidoVisto[] | null>
responderPedido(id: string, perfil: SlugPerfil | null, r: { clave: string; accion: "ajuste" | "descartar"; texto: string }):
  Promise<{ ok: true; pedido: PedidoVisto } | { ok: false; error: string }>
// src/lib/ia/registro-servidor.ts (1B)
estadoEjecutores(ahora?: Date): Promise<{ ejecutores: Ejecutor[]; estados: EstadoEjecutor[] }>
// src/lib/ia/generar.ts (1B): opcionesDeModelo, elegirModelo, cerrarReserva y conversar, con las firmas de 02 §3.9
```

- `BandejaOficina` es `"decision" | "trabajando" | "probar" | "fila" | "terminado"`, la misma del 07. `PedidoVisto` es el del plano 02 (§3.9), que lo importa de acá. Su `para_probar` incluye todo resultado listo para mirar.
- `elegirModelo` usa `elegirEjecutor` y reserva con `reservarGasto`, de la ola 1; su `reservaId` es el de `ia_reservas`. Por eso anda con o sin la 0731. Con `leePersonas: true` descarta a quien no puede leer chats.
- Con el 08: «Preparar la prueba» (8C) llama a `crearPedido`, con el detalle en `objetivo`, origen `aprendizaje` y clave `patron:<huella>`.

### Lo que se les pide a otros

| A quién | Qué | Mientras no esté |
|---|---|---|
| Plano 02 | Que `dejarPedidoDeCodigo` use `crearPedido`, con la clave del turno | Sigue entrando como hoy; la ficha lo lee |
| Plano 02 | `prepararAccionDePedido(p: { pedidoId: string; ambito: Ambito }): Promise<{ accionId: string } \| { error: string }>`, para «Aplicar» una configuración. **Tiene que rechazar toda operación de bots**, con `tocaBots()` de `src/lib/oficina/riesgo.ts` | «Aplicar» lleva a Jarvis con el pedido cargado |
| Plano 02 | `ficha.prueba` pasa de texto a `{ texto, chequeos }`. `aNuevoPedido` pone lo suyo en `texto` y deja `chequeos: []` | No compila: se avisa al integrar 1-0, antes de 2-0 |
| Dirección | Al publicar esta versión: apagar los despliegues de `claude-panel/*` en `vercel.json` y dejar lista la rama de la preview | Medio en «Preguntame» y «Espera la preview» |
| 2J (plano 02), en segunda pasada sobre 3D | Un renglón en «Depende de vos»: «N pedidos de la Oficina esperan tu decisión», con enlace a `/oficina?bandeja=decision`. Sin tilde: se decide en la ficha. 1H lee `?bandeja=` | Se ve solo en la Oficina |
| 7D (plano 07) | En la Torre y el Edificio, cambiar rótulos y cifras por `cuentaDeBandejas(tareas: TareaOficina[]): Record<BandejaOficina, number>`, de `src/lib/oficina/bandejas.ts` | Siguen andando con el adaptador y los rótulos viejos |
| 7C (plano 07) | Partir de la pantalla y la ficha de 1H, en segunda pasada | Queda la pantalla de 1H, completa |
| 7P (plano 07) | Completar `src/lib/oficina/orden.ts` | El turno sigue como hoy, por antigüedad |

## 5. Pruebas de aceptación

Todo con datos inventados y proveedores simulados. Ninguna prueba llama a un modelo real.

**Condición para avanzar (página 25)**

| # | Caso | Resultado exigido |
|---|---|---|
| 1 | Un pedido con «No publicar. Solo borrador» al final. Claude empieza y se queda sin saldo | Otro lo toma. Objetivo y exclusiones iguales, letra por letra |
| 2 | Comparar permiso, archivos y límite antes y después del relevo | Idénticos. El gasto de los dos entra en el mismo límite |
| 3 | El corte llega después de crear la rama y antes de la respuesta | Una sola rama. Se comprueba y se sigue |
| 4 | El primero vuelve cuando ya trabaja el segundo | Queda `tardio`: no cambia el pedido ni el resultado del segundo, y los dos gastos figuran |
| 5 | Apagar Claude por completo durante todo el recorrido | Un pedido de texto se hace, se revisa y se aprueba |
| 6 | Apagar todos los proveedores | Se lee, se deciden los listos, sigue el vigía. Lo nuevo espera con su motivo |

**Página 26 y casos propios**

| # | Caso | Resultado exigido |
|---|---|---|
| 7 | Respuesta vacía, 429, 5xx y tiempo agotado | Falla anotada, otro ejecutor, máximo tres por día |
| 8 | Datos viejos: cambian los destinatarios o el costo después del permiso | El permiso no vale; vuelve a preguntar |
| 9 | Abrir el pedido de un negocio desde otro, por dirección y por API | Cero datos ajenos |
| 10 | Dos latidos a la vez, y doble toque en cada botón | Un turno, un efecto, un gasto |
| 11 | Reiniciar el panel con una operación reservada | El intento vence y cuenta lo reservado; otro abre el suyo. Si había efecto, se comprueba antes |
| 12 | Autor y revisor con el mismo ejecutor | Imposible, también forzándolo por API |
| 13 | Un cambio de riesgo medio termina tocando un archivo crítico | Se frena con «Creció el riesgo» |
| 14 | Autonomía ilegible o base caída | Nada con efecto. Lecturas y aviso claro |
| 15 | Aprobar un texto, una configuración y un código | Cada uno deja su paso siguiente. Ninguno queda «publicado» |
| 16 | Una lista vieja con las diez situaciones de 3.10, sin `entorno` | Cada una donde dice la tabla, con el mismo identificador. Ninguna de código arranca con la aprobación vieja. La preview no toma ninguna |
| 17 | «No enviar mensajes» y «¿podés reanudar los envíos?» | Nada sale en ningún caso |
| 18 | Preview con una falla conocida | No llega a «Listo para probar». Publicada, falla la verificación y ofrece volver |
| 19 | Sin 0730, 0731 y 0732 | Lo que hoy funciona sigue; lo nuevo dice qué falta. «La reviso yo» muestra al dueño, no a Claude |
| 20 | Un commit nuevo entre «Probar» y «Publicar» | 409, dice que cambió la versión, main igual |
| 21 | Publicar sin PIN, con la revisión de otra versión, o con el permiso vencido | 428 o 409. No fusiona |
| 22 | Código sin check, con el check ilegible, y con el despliegue bien pero sin pruebas | Ninguno llega a «Probado»; cada uno dice su motivo |
| 23 | Una rama que toca `supabase/` | No se abre el pull request |
| 24 | Dos pedidos de código listos a la vez | Uno «Listo para probar»; el otro, «Espera la preview». Al liberar, pasa el segundo |
| 25 | Un pedido que cambia el prompt de un bot, por texto, por archivo y por operación, con PIN | Nunca hay «Aplicar» ni «Prepararlo». Queda como propuesta |
| 26 | Una sesión externa trabaja 20 minutos con avances | Nadie le saca el turno. Sin avances durante 60, otro la releva |
| 27 | Publicado con un chequeo que falla, y publicado sin chequeos propios | El primero ofrece volver; el segundo pide «Lo probé». Ninguno queda «Verificado» solo |
| 28 | La misma lista en la Oficina y Cerebro; con 7D, también en la Torre y el Edificio | Las mismas cifras |

**Recorridos en navegador** (1440×900 y 390×844, con el corredor de la ola 1)

1. Entrar a `/oficina`: abre en «Necesito tu decisión», cifra igual a filas, sin esperar al edificio.
2. Dejar un pedido, «Seguir ahora», cortar el proveedor simulado y ver el relevo escrito en la ficha.
3. «La reviso yo» y «Está bien»: el pedido pasa a Terminado y las dos cifras cambian juntas.
4. Abrir «Listo para probar», tocar «Probar», pedir un cambio y volver a la misma bandeja. Con dos pedidos listos, el segundo toma la preview.
5. «Publicar» con un commit nuevo de por medio (GitHub simulado): no sale y la ficha dice por qué.
6. Todo con teclado: pestañas, ficha, decisión, y el foco vuelve a la tarjeta.
7. En el celular: la ficha ocupa la pantalla, el botón principal no queda bajo la barra, sin desborde horizontal, también con zoom al 200 %.
8. Sin WebGL y con movimiento reducido: las mismas acciones.
9. `/bandeja` en los cuatro negocios: solo lo propio. `/oficina?sector=` y `?mesa=` siguen andando.
10. Al final, el registro de salidas del laboratorio está vacío.

**Ensayo de proveedores (página 29):** 40 pedidos sintéticos, diez por negocio, con lectura, ambigüedad, negación, adjuntos, caída, cambio de perfil y acciones con impacto. Se deja el corredor y se prueba con el simulado. Sirve también para Jarvis (2G). **Correrlo con modelos reales gasta**: usa los topes vigentes y espera el OK del dueño. Queda excluido quien mezcle negocios, pierda una exclusión o repita una acción; entre los demás gana el más barato.

## 6. Riesgos y vuelta atrás

| Riesgo | Cómo se cuida | Vuelta atrás |
|---|---|---|
| Que gaste más por trabajar sola | Un pedido con IA por latido, límite por pedido y los cupos actuales | Autonomía en «Preguntame» |
| Que le quite cupo a los bots en Gemini | Sigue la pausa que les da prioridad (`pausaPorBots`, `empresa/servidor.ts:462`), ahora también para el coordinador | Apagar Gemini en «Quién trabaja», solo para la Oficina |
| Que un revisor más simple deje pasar errores | Nivel igual o mayor al del autor, pruebas automáticas y dueño en lo delicado | Exigir otra familia en todo |
| Que cambie Claude Code | El parámetro nuevo es opcional y el conector de Claude conserva la llamada actual, con prueba | Volver ese archivo |
| Que casi todo lo de código pida el PIN | Es a propósito al principio; las zonas se abren de a una, con su prueba | Sacar la zona de la lista |
| Que la preview quede tomada | Se libera sola a las 24 horas si otro espera | «Liberar» en la ficha |
| Que un pull request muestre algo privado | Solo lleva identificador y archivos; hay un caso que lo comprueba | Cerrar el pull request; la rama queda |
| Dos versiones del panel sobre la misma base | La vieja ignora las columnas nuevas. No se enciende otro ejecutor hasta que producción tenga esta versión | Apagar el ejecutor |

**Vuelta atrás completa:** autonomía en «Apagado», versión anterior del panel. Las columnas y las dos tablas quedan sin uso. El control de dos nombres en `ejecutor` puede volver solo si ninguna fila usa otro; si hay, se deja ampliado.

## 7. Decisiones del dueño

**Ya decidido. No se vuelve a preguntar.**

| Regla con la que se construye | De dónde sale |
|---|---|
| La Oficina no depende de Claude. El dueño siempre puede revisar él mismo, con el aviso «No la revisó otro» a la vista | Decisión del 24/12 (`cerebro/AHORA.md`) y orden 37 |
| Lo de riesgo bajo corre solo, dentro de los cupos de hoy | Autonomía según el riesgo (24/12) y órdenes 8 y 43 |
| Los cambios de código se preparan solos hasta la única preview cuando pasa el ensayo simulado y las ramas no se despliegan solas. Antes, «Preguntame». Publicar sigue siendo suyo | Autonomía según el riesgo y una sola preview (24/12) |
| Un proveedor nuevo queda apagado hasta que el dueño cargue la clave y lo autorice | Orden 8: nada pago sin su autorización |
| «Automático» reemplaza el interruptor «Usar Claude» de la orden 19 **solo en la Oficina** | Decisión del 24/12 |

**Necesita su palabra una sola.** No frena la construcción.

| Decisión | Recomendación | Si no contesta |
|---|---|---|
| ¿Se corre el ensayo de los 40 pedidos con modelos reales? Gasta. Vale para la Oficina y para Jarvis | Sí, dentro de los topes de hoy | No se corre; vale el simulado |

La 0730, la 0731 y la 0732 van en la lista común de migraciones que esperan su OK. Sin ellas rige 3.13.

## 8. Qué no entra

- Subir topes, prender o apagar la empresa, campañas, recontacto, redes o bots.
- La interfaz de Jarvis, el chat y su selector de modelos: plano 02.
- El mundo 3D y las identidades (06 y 07); qué funcionó y memoria creativa (08).
- Empresa autónoma, Evolution, celulares y compradores.

## 9. Objeciones descartadas

Los 15 problemas de la revisión eran ciertos y están corregidos arriba. De dos se descartó solo una parte:

- **«Versión de producción igual al SHA fusionado».** Se aceptan dos casos: igual, o main más adelante y con ese commit adentro. La fusión crea un commit nuevo (`src/lib/github/repo.ts:192-197`) y otra publicación puede llegar antes de los 15 minutos. Con igualdad estricta, un cambio sano quedaría sin verificar.
- **«Agregar `src/lib/entorno/**` a las rutas críticas».** Queda nombrada; la carpeta la trajo la ola 1. Ya entra por la regla general, que hace crítico todo `src/lib/**`.
