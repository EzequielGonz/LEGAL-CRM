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
| Lo que ve el dueño | Cuatro bandejas: Trabajando, Para probar, Necesito tu decisión, Terminado |
| Permanente | Un vigía sin IA en cada latido. Un modelo se llama solo si hay un pedido permitido y con presupuesto |
| Base | Tres migraciones: 0730, 0731 y 0732. La 0733 no hace falta |
| Rutas de API nuevas | Ninguna |
| No se toca | Bots (orden 32), campañas, motor de envíos, topes de gasto, escena 3D |

**Qué se retira de la vista:** las cinco colas técnicas, «Que lo haga Gemini», «Arrancar ahora», el interruptor «Usar Claude» de la Oficina y la pantalla aparte «Bandeja para Claude» (su dirección sigue funcionando). Quedan un tablero y un botón, «Seguir ahora».

## 1. Objetivo, en palabras del dueño

- Oficina «con funcionamiento y entendimiento real»; agentes con «un plan de trabajo real y no tan simple, sin nada o poco contenido» (`cerebro/OBJETIVO.md:19` y `:30`).
- La Oficina y el Edificio «tienen que ser iguales»: el mismo mundo (`OBJETIVO.md:29`).
- «No quiero seguir acumulando capas, parches, funcionalidades inconexas ni regresiones» (orden 35).
- Resultado «rápido, de calidad… a bajo costo» (orden 30).
- Decisión del 24/12: Oficina que no dependa de Claude ni de otro proveedor, con autonomía según el riesgo (`cerebro/AHORA.md`).

## 2. Qué existe hoy

| Pieza | Dónde | Qué se hace |
|---|---|---|
| Código, publicación y envío reservados | `src/lib/oficina/clases.ts:27`, `:53-69` | **Se reemplaza** la reserva por permisos y riesgo |
| Ese freno rechaza también cuando se eligió Claude | `src/lib/oficina/servidor.ts:413-415` | **Se reemplaza** por la elección única |
| Fila del pedido, sin borrados, con texto de hasta 4.000 | `supabase/migrations/0502_bandeja_claude.sql:21-68` | **Se conserva** y se amplía |
| Un pedido que no entra se rechaza, no se corta | `src/lib/bandeja-claude.ts:191-199` | **Se conserva** |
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
| Tareas colgadas de la empresa vuelven a la cola | `empresa/servidor.ts:626-644` | **Se conserva** |
| Agente de código en una rama propia | `src/lib/claude-code/agente.ts:46-172`, `ejecutor.ts:32` | **Se conserva** las herramientas; **se separa** del proveedor |
| Publicar en dos pasos, con respaldo de main | `src/app/api/claude-code/sesiones/[id]/publicar/route.ts:55-87` | **Se conserva** entero: es el único camino a main |
| Pruebas y preview de un commit | `src/lib/github/repo.ts:176` | **Se reutiliza** como evidencia |
| Elección de motor: dos proveedores fijos | `src/lib/ia/eleccion.ts:72-81`, `motor.ts:39-60` | **Se conserva** para Jarvis hasta que el plano 02 la cambie |
| Freno por falta de crédito y topes | `src/lib/ia/credito-servidor.ts:64-91`, `src/lib/presupuesto/servidor.ts:84-98` y `:186-193` | **Se conserva** |
| Tablero de cinco colas | `src/components/oficina/tablero-tareas.tsx:16-22`, `reglas.ts:554-570` | **Se reemplaza** por cuatro bandejas |

**Los dos nudos.** Una propuesta de Gemini no se puede aprobar sin un repaso que solo hace Claude. Y una propuesta aprobada no tiene paso siguiente. El plan habla de 37 propuestas listas, 21 aprobadas y 12 sin repaso; esas cifras no se comprobaron en la base (`docs/contraste-plan-codex-2412/oficina.md`, OF-3).

**Proveedores conectados de verdad.** Gemini, Claude y un camino optativo por Vertex (`src/lib/agentes/vertex.ts:104`). No hay conexión del panel con Codex ni OpenCode. **Cupo gratis:** no pude comprobar ninguno desde el código. OpenCode usa modelos con cupo gratis en la PC (orden 38), pero no está conectado al panel.

**Qué deja hecho la ola 1** (`docs/ejecucion-plan-2512/flujos/ola-1.js:51-55`): negaciones y restricciones, reserva de gasto en Jarvis, interruptores por rubro, orden reservada antes de ejecutar y cambios de bot como propuesta. Este plano se apoya en eso.

## 3. La solución

### 3.1 La ficha del pedido

Es la plantilla de la página 29. Se guarda en la fila de `bandeja_claude`.

| Campo de la página 29 | Dónde queda | Regla |
|---|---|---|
| Identificador | `id`; se muestra «P-» y los primeros 6 caracteres | No cambia nunca |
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
export type Entorno = "produccion" | "preview" | "ensayo";
export type Ambito = { tipo: "general" } | { tipo: "perfil"; slug: SlugPerfil };

export interface Ficha {
  exclusiones: string[];            // hasta 20 de 300; si sobra, error
  prueba: string | null;            // cómo se comprueba
  archivos: string[];               // autorizados, solo para código
  vuelta: { ruta: string; etiqueta: string; objetoId?: string } | null; // ruta interna
}
export interface Autorizacion { nivel: Riesgo; por: "dueno" | "regla"; at: string; vence_at: string; huella: string }
export interface Prueba { at: string; por: string; version: string; ok: boolean; detalle: string; url?: string }
export type Evidencia = Partial<Record<"revisado" | "probado" | "en_preview" | "publicado" | "verificado", Prueba>>;
export interface Bloqueo {
  codigo: "sin_permiso" | "permiso_vencido" | "sin_presupuesto" | "sin_ejecutor" | "sin_revisor"
        | "falta_dato" | "resultado_incierto" | "prueba_fallida" | "crecio_el_riesgo" | "falta_migracion";
  texto: string; destraba: "dueno" | "panel"; desde: string;
}
export interface NuevoPedido {
  clave: string;                    // la genera quien pide; repetirla devuelve el mismo pedido
  alcance: Alcance; objetivo: string; ficha: Ficha;
  limiteUsd?: number; referencias?: string[]; padreId?: string;
  origen: "oficina" | "jarvis" | "cerebro" | "asistente";
}
export function huellaDePedido(p: { objetivo: string; ficha: Ficha; alcance: Alcance; limiteUsd: number; entorno: Entorno }): string;
```

- La huella cubre objetivo, exclusiones, alcance, límite, archivos y entorno. Si algo de eso cambia, el permiso deja de valer y se vuelve a pedir.
- Un pedido de un perfil no se lee ni se cambia desde otro: toda función del servidor recibe `Ambito`.
- Nada de claves ni datos personales: siguen `taparClaves` y `pareceDatoPersonal`.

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
| Servicio compatible | Apagado, sin clave | Un conector genérico por `https` para sumar otros modelos sin otro SDK. La dirección y la clave van en Vercel, nunca en el panel |
| Sesiones externas (Codex, OpenCode, Claude Code) | A mano | Toman el pedido por las funciones de la base (3.5). No cuentan como disponibles hasta que toman uno |
| Dueño | Siempre | Revisar y decidir |

- **Latencia, error y última verificación** salen de `ia_operaciones` y, mientras no haya datos, de `agent_turn_logs` y `claude_gasto`, que ya guardan `latencia_ms` y `resultado`.
- **«Tiene saldo» no alcanza:** un ejecutor está disponible si está autorizado, encendido, con clave, con gasto medido, sin freno y con una llamada buena o una comprobación en las últimas 24 horas. Si nunca se comprobó, se comprueba con el primer pedido de riesgo bajo.
- **Imagen y voz** quedan como capacidad sin ejecutor. Pedirlas da `sin_ejecutor`; no se promete lo que no hay.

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
| Revisar | revisar | El del autor, o uno más |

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
- Si dos no coinciden, se guardan las dos opiniones y se corre la prueba acordada. Al dueño se le pregunta solo si falta un dato o un permiso.
- Sin revisor: el pedido conserva su resultado, dice «Falta que la mire otro» y ofrece «La reviso yo». No se da por revisada.

### 3.5 Relevo sin perder ni repetir

**Turno con vencimiento.** Quien toma un pedido recibe un número de turno y 8 minutos (la función del panel vive 5). Cada avance renueva el plazo. Si vence, otro toma el turno siguiente. El que vuelve tarde es rechazado por la base: su gasto se anota y su texto queda guardado en la operación, pero no cambia el pedido.

**Operación anotada antes de hacerla.** Clave: `pedido:operación:huella de la entrada`, única. No incluye el turno ni el ejecutor, así el relevo encuentra lo ya hecho.

```sql
-- 0731. Solo service_role; search_path fijo
oficina_tomar(p_id uuid, p_turno integer, p_ejecutor text, p_minutos integer) returns integer  -- turno nuevo, o null
ia_reservar(p_clave text, p_origen text, p_pedido uuid, p_turno integer, p_rubro uuid, p_ejecutor text,
  p_tipo text, p_costo_max numeric, p_disponible_usd numeric, p_minutos integer)
  returns table (estado text, resultado jsonb)
  -- 'reservada' | 'ya_confirmada' (trae el resultado) | 'en_vuelo' | 'incierta' | 'sin_saldo' | 'turno_viejo'
ia_conciliar(p_clave text, p_turno integer, p_ejecutor text, p_estado text, p_costo_real numeric,
  p_comprobante jsonb, p_resultado jsonb) returns text  -- 'guardada' | 'turno_viejo'
```

`ia_reservar` bloquea la fila del pedido y, por proveedor, un candado de transacción. Suma lo gastado y lo reservado del pedido contra `limite_usd`, y las reservas abiertas del proveedor contra `p_disponible_usd`.

| Cuándo se corta | Qué hace el coordinador |
|---|---|
| Sin saldo antes de empezar | Descarta ese ejecutor y elige otro dentro del mismo límite. Si no hay, espera con el motivo |
| Mientras leía o escribía texto | La operación queda «vencida», cuenta el costo reservado y otro la repite una vez |
| Con parte del trabajo guardado | El relevo recibe lo confirmado y sigue desde ahí. No se paga dos veces |
| Con un efecto empezado y sin respuesta | Queda «incierta». El código mira el destino (¿existe la rama?, ¿está el commit?). Si está, se confirma; si no está, se libera; si no se puede saber, decide el dueño |
| Respuesta vacía | Cuenta como falla y su costo se anota |
| Permiso vencido o retirado | Se frena antes de la próxima operación y conserva lo hecho |

- **Tope de vueltas:** 3 ejecutores distintos por pedido y por día. Después se frena con el motivo. Un ejecutor que falló no vuelve en la misma vuelta: así no hay ida y vuelta.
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
| Probado | Pruebas del commit en verde, o la prueba de la ficha cumplida |
| En preview | Estado de despliegue del commit, con su enlace |
| Publicado | El commit está dentro de main; en configuración, el cambio aplicado |
| Verificado | Producción corre esa versión y la prueba pasó a los 15 minutos y tras el primer ciclo |

| Tipo de trabajo | Fases que muestra |
|---|---|
| Texto, análisis, investigación, borradores de publicación o de envío | Las cuatro primeras y el OK del dueño |
| Propuesta de configuración | Las cuatro primeras, publicado («aplicado») y verificado |
| Código | Las ocho |

Una fase que no corresponde no se dibuja. **Aprobar nunca marca «publicado».** El bloqueo se ve en cualquier fase, en una frase: qué falta, quién lo destraba y desde cuándo. Ejemplo: «Espera presupuesto. Se destraba solo el 1 de enero.»

### 3.7 Riesgo y autonomía

Siguen los cuatro grupos de la página 21. `riesgoDe()` toma el mayor entre tipo de trabajo, palabras y archivos. Un modelo puede pedir que suba, nunca que baje.

| Nivel | Qué incluye | Opciones en el panel | Al empezar |
|---|---|---|---|
| Bajo | Leer, medir, analizar, escribir borradores | Sola · Preguntame · Apagado | **Sola** |
| Medio | Cambio en una rama propia, pruebas y preview | Sola hasta la preview · Preguntame · Apagado | **Sola hasta la preview** |
| Alto | Aplicar una configuración con vuelta atrás; preparar listas comerciales | Preguntame · Con permiso hasta una fecha (máximo 30 días) · Apagado | **Preguntame** |
| Crítico | Publicar en producción, dinero, accesos, claves, topes, migraciones, bots y envíos | Preguntame con el código · Apagado | **Preguntame con el código** |

- Se configura por negocio y para «Todo el panel». Se guarda en `system_settings`, clave `oficina_autonomia`. Sin dato o con error de lectura, todo queda en «Preguntame».
- **Se suma a los interruptores de la ola 1, no los reemplaza.** Vale lo más restrictivo.
- Son críticos siempre: migraciones, `src/lib/acceso/**`, `src/lib/presupuesto/**`, `src/lib/ai-agent/**`, `src/lib/campaigns.ts`, `src/lib/campanas/**`, `src/lib/ia/**`, `src/lib/oficina/riesgo.ts` y `.github/**`. La Oficina no puede aflojar su propio control.
- **Después de programar se recalcula** con los archivos que de verdad cambiaron. Si subió, el pedido se frena con «Creció el riesgo».
- Un cambio en destinatarios o costo cambia la huella y anula el permiso.

### 3.8 Qué pasa al aprobar

| Tipo | Botón | Paso siguiente |
|---|---|---|
| Texto, análisis, investigación | «Está bien» | Pasa a Terminado, con «Copiar» y «Convertir en trabajo» |
| Publicación o envío | «Está bien» | Terminado, con enlace a Contenido o Campañas. No sale nada |
| Configuración | «Aplicar» | Crea la tarjeta de confirmación que ya existe (`asistente_acciones`), con su vuelta atrás |
| Código propuesto en texto | «Prepararlo» | Autoriza el trabajo en una rama |
| Código en preview | «Publicar» | Lleva a la publicación en dos pasos que ya existe |

«Convertir en trabajo» crea un pedido hijo con `padre_id` y clave `hijo:<id del padre>:<huella>`: dos toques crean uno solo.

### 3.9 Código sin depender de un proveedor

- `correrAgenteCode` hoy llama directo a Claude (`src/lib/claude-code/agente.ts:105`). Pasa a recibir un `Conversador`, que traduce herramientas y respuestas de cada proveedor. Las herramientas, la rama propia, el tope y el plazo no cambian.
- Las ramas siguen con el prefijo actual, porque la base y la publicación lo exigen (`supabase/migrations/0702_claude_code.sql:38`).
- **Un ejecutor nuevo en código entra a prueba:** solo riesgo medio, una rama por vez, hasta 5 archivos. Sale de prueba cuando pasa los casos de código del ensayo (sección 5). Si mezcla negocios, pierde una exclusión o repite una acción, queda apagado para código.
- Cada escritura en la rama es una operación reservada. El commit lleva la clave en su mensaje: así se comprueba lo incierto sin repetirlo.
- «Probado» y «en preview» se leen con `verificacionesDeCommit` (`src/lib/github/repo.ts:176`). «Publicado», comparando con main. No interviene ningún modelo.

### 3.10 Recuperar lo ya hecho

Primero se cuenta, con una lectura agregada (sin textos), que corre quien tenga acceso a la base:

```sql
select ejecutor, clase, estado, repaso, decision, (titulo like 'Empresa · %') as de_empresa, count(*)
from bandeja_claude group by 1, 2, 3, 4, 5, 6 order by 7 desc;
```

`rescatar(pedido)` en `src/lib/oficina/rescate.ts` decide sin cambiar la fila. No hay importación ni copia: el identificador, el resultado original y la decisión quedan como están.

| Situación | Dónde aparece | Qué se ofrece |
|---|---|---|
| Lista, sin repaso ni decisión | Trabajando («Espera otra mirada»); si no hay revisor, Necesito tu decisión | El coordinador pide una revisión a otro. O «La reviso yo» |
| Lista y repasada, sin decisión | Necesito tu decisión | Las acciones de 3.8 |
| Aprobada, de texto | Terminado, «Aprobada» | «Convertir en trabajo» |
| Aprobada, de código o configuración, con prueba en main | Terminado, «Publicada» | Nada |
| Aprobada, de código o configuración, sin prueba | Necesito tu decisión, agrupadas en **una sola tarjeta**: «N aprobadas sin constancia de que se hayan hecho» | «Ya está» (pide dónde), «Prepararla», «No hace falta» (con motivo) |
| En marcha y cortada hace más de 10 minutos | Trabajando | Relevo |
| Informes de la empresa | No entran | Los sigue votando su comité |

- Revisar es más barato que rehacer: se manda el resultado guardado, no el pedido desde cero.
- Dos aprobadas con el mismo negocio y título parecido se señalan como posibles repetidas. No se unen solas.
- Lo rescatado de código recalcula riesgo y pide permiso nuevo: la aprobación vieja no autorizaba a ejecutar.

### 3.11 El coordinador y el vigía

El latido usa la dirección que ya existe, `/api/oficina/gemini-tanda`; ningún archivo del repositorio crea su tarea programada, así que hay que confirmar en la base que está activa. El latido de la empresa llama a la misma función: el turno impide que se pisen.

| Orden | Qué hace | ¿IA? |
|---|---|---|
| 1 | Vence turnos y reservas, comprueba lo incierto, lee pruebas, previews y main, verifica a los 15 minutos, destraba lo que esperaba presupuesto | No |
| 2 | Relevo de un pedido cortado | Según el pedido |
| 3 | Una revisión pendiente | Sí |
| 4 | Un pedido nuevo permitido | Según el pedido |

- Como mucho **un** pedido con IA por latido. Primero lo que dejó el dueño, después lo más viejo.
- **El vigía busca problemas sin IA** con las lecturas que ya reúne la empresa (`juntarCandidatos`, `empresa/servidor.ts:369`): salud, errores, cifras y pendientes. Un hallazgo repetido no crea otro pedido: tiene clave única mientras siga abierto.
- **Cuándo se llama a un modelo:** hay que explicar una causa, escribir, programar o revisar; el nivel lo permite; y hay presupuesto. Si no cambió nada, no se llama a nadie.
- **Gasto:** manda el cupo que ya tiene la empresa por proveedor (`oficina_empresa_config`) y el tope general. No se sube ninguno. Límite inicial por pedido: USD 0,40, el tope por tarea vigente en la migración 0705. Para gastar más, pregunta.
- **Empresa apagada** frena lo que la empresa se asigna sola. No frena los pedidos del dueño ni la vigilancia. La pantalla lo dice así.
- El turno de la empresa abre si hay quien produzca y quien revise, sin nombrar proveedores. Si solo hay productor, produce y deja la revisión pendiente.
- **Preview:** el coordinador toma solo pedidos de su propio entorno. En preview no publica ni ejecuta efectos.
- Cada cierre se anota en la bitácora común (`anotarAlTerminar`). No hay otra bitácora.

### 3.12 La pantalla

`/oficina` abre con las cuatro bandejas; el edificio queda debajo y se carga después. Todo se puede hacer sin el 3D.

| Bandeja | Qué entra (se evalúa en este orden) |
|---|---|
| **Terminado** | Aprobado sin trabajo pendiente, publicado y verificado, o descartado |
| **Necesito tu decisión** | Falta permiso, falta el OK, o el bloqueo lo destraba el dueño |
| **Para probar** | Revisado, con pruebas en verde y preview abierta |
| **Trabajando** | Todo lo demás, incluido lo que espera turno o presupuesto |

Cada pedido está en una sola. En pantalla van en el orden que pidió: Trabajando, Para probar, Necesito tu decisión, Terminado. **Abre en «Necesito tu decisión» si hay algo**; si no, en «Para probar» y después en «Trabajando». La cifra es el largo de la lista. Terminado muestra los últimos 40 y «Ver más».

- **Tarjeta:** título, negocio, una frase de estado o bloqueo, y **un** botón principal. Nada de modelos ni costos.
- **Ficha** (`/oficina?pedido=ID`): panel al costado desde 1024 px; pantalla completa en el celular. En orden: qué pediste, qué queda afuera, cómo va, resultado, qué se comprobó, qué sigue. Plegado en «Detalles»: quién trabajó, relevos, gasto, archivos y versión.
- **Relevo a la vista:** «Siguió Gemini porque Claude llegó a su tope del mes». Con hora.
- **Desde el edificio** se abre la misma dirección, así que es la misma ficha.
- **Ajustes de la Oficina** (plegado): «Quién trabaja» y «Qué puede hacer sola». Reemplaza el interruptor «Usar Claude» de esta pantalla. Por defecto, «Automático».
- **`/bandeja`** muestra estas mismas bandejas filtradas por el negocio, dentro del marco del perfil. El formulario y las tareas viejas no se pierden: es la misma tabla.
- **Accesible:** pestañas con flechas (ya resuelto en `tablero-tareas.tsx:45-55`), foco dentro de la ficha y de vuelta a la tarjeta, avisos con `role="status"`, botones de 44 px, estado con texto además de color, sin tapar la barra del celular.
- **Estados vacíos y fallas:** si falla la lectura, se ve lo anterior con su hora y «Reintentar». Nunca un cero.
- El aspecto por negocio y los modos Productivo e Inmersivo son de los planos 06 y 07. Acá se usan los componentes y estilos actuales, sin otra hoja.

### 3.13 Migraciones

Se escriben en `docs/ejecucion-plan-2512/migraciones/`. Repetibles, con RLS, sin permisos para `anon` ni `authenticated` y sin borrados. Las aplica Dirección con el OK del dueño.

| Archivo | Qué hace |
|---|---|
| `0730_oficina_ficha.sql` | Suma a `bandeja_claude`: `entorno`, `ficha`, `riesgo`, `limite_usd`, `autorizacion`, `evidencia`, `bloqueo`, `clave_pedido` (única si no es nula), `padre_id`, `turno`, `tomado_hasta`, `repaso_por`. Amplía `ejecutor` a cualquier nombre corto válido. Índice por `tomado_hasta` de lo que está en marcha |
| `0731_ia_operaciones.sql` | Tabla `ia_operaciones` y las tres funciones de 3.5. Guarda clave, origen, pedido, turno, negocio, ejecutor, tipo, estado, costo reservado y real, resultado, comprobante, latencia y fechas. Rechaza borrados con `prevent_hard_delete()` |
| `0732_empresa_proveedores.sql` | Amplía `oficina_empresa_registro.proveedor`, que hoy admite solo dos nombres |

**Por qué una tabla nueva:** `recorrido` se reescribe entero en cada paso y no puede reservar ni ser único. `agent_turn_logs` suma todo como gasto de Gemini (`docs/contraste-plan-codex-2412/jarvis-relevo.md`) y `claude_gasto` es de un solo proveedor. `ia_operaciones` no reemplaza esos registros: ellos siguen mandando en el tope de Gemini y Claude. Para otro proveedor, el gasto sale de acá. Así ningún gasto se cuenta dos veces.

**Sin las migraciones:** las bandejas se ven igual, calculadas con las columnas viejas. Dejar un pedido, pedir cambios y descartar funcionan como hoy; «La reviso yo» también, con el campo de repaso actual. Permisos por nivel, relevo automático y pedidos hijos quedan deshabilitados y dicen «Falta aplicar la 0730». La detección es la que ya se usa (`servidor.ts:210`).

## 4. Lotes

Todos empiezan con la ola 1 integrada. Ningún archivo está en dos lotes ni en los planos 03, 04 y 05.

| Lote | Qué entrega | Depende de | Tamaño |
|---|---|---|---|
| 1-0 | Contrato: tipos y reglas puras | Ola 1 | Mediano |
| 1A | Base: migraciones, pedidos y operaciones | 1-0 | Grande |
| 1B | Proveedores: conectores, estado y registro | 1-0 | Mediano |
| 1C | Coordinador y relevo | 1A, 1B | Grande |
| 1D | Código con cualquier proveedor y evidencia | 1A, 1B | Mediano |
| 1E | Decidir, aplicar y rescatar | 1A | Mediano |
| 1F | Empresa sin proveedor fijo y vigía | 1A, 1B | Mediano |
| 1G | Ajustes: quién trabaja y autonomía | 1A, 1B | Chico |
| 1H | Pantalla: bandejas y ficha | 1-0 para empezar; 1E y 1G para cerrar | Grande |
| 1I | Recorridos, ensayo y cierre | Todos | Mediano |

**A la vez:** 1-0 → 1A y 1B → 1C, 1D, 1E, 1F y 1G, con 1H en marcha → 1I.

### 1-0 · Contrato
- **Nuevos:** `src/lib/ia/registro.ts`, `src/lib/ia/elegir-ejecutor.ts`, `src/lib/oficina/{pedido,fases,riesgo,revision,bandejas,autonomia}.ts`.
- **Cambia:** `src/lib/oficina/clases.ts`, `src/lib/oficina/reglas.ts`, `src/lib/oficina/ejecucion.ts`.
- `Ejecutor` de `reglas.ts:157` pasa a `string`; los nombres se leen del registro. `puedeAprobar` usa `puedeRevisar`. `puedeGemini` queda como regla de «solo texto» hasta que nadie la use. `COLUMNAS_*` no se tocan acá.
- **Pruebas:** nuevas `oficina-pedido`, `oficina-fases`, `oficina-riesgo`, `oficina-bandejas` e `ia-elegir-ejecutor`; actualiza `oficina-alcance-gemini.test.ts` y `oficina-reglas.test.ts`. Incluye: cada pedido cae en una sola bandeja (todas las combinaciones), el autor nunca se elige, y sin Claude siempre hay salida para un pedido de texto.

### 1A · Base
- **Nuevos:** las tres migraciones, `src/lib/oficina/pedidos-servidor.ts`, `src/lib/ia/operaciones-servidor.ts`, `tests/integracion/oficina-relevo.int.test.ts`.
- **Cambia:** `src/app/api/oficina/route.ts` (crear con `clave`, listar con `?perfil=`).
- **Antes de escribir:** mirar cómo quedó la reserva de gasto de la ola 1 en `src/lib/ia/`. Si ya guarda reservas, `ia_operaciones` la reemplaza por dentro con la misma firma. No pueden quedar dos.
- **Pruebas:** contra Postgres: dos toman a la vez y gana uno; turno viejo rechazado; clave repetida devuelve lo confirmado; dos reservas no pasan el límite; no se puede borrar; aplicar dos veces no falla; sin migración, la lectura anda.

### 1B · Proveedores
- **Nuevos:** `src/lib/ia/conectores/{tipos,gemini,claude,compatible,simulado}.ts`, `src/lib/ia/registro-servidor.ts`, `src/lib/ia/generar.ts`.
- No cambia `motor.ts` ni `eleccion.ts`: los sigue usando Jarvis. El simulado existe solo en pruebas y en el laboratorio.
- **Pruebas:** `ia-conectores` e `ia-registro-servidor`: mismo contrato para todos; 402, 429, 5xx, tiempo agotado y vacío se traducen igual; sin clave queda «sin conectar»; el compatible rechaza direcciones que no sean `https`; ninguna clave sale en un error.

### 1C · Coordinador
- **Nuevos:** `src/lib/oficina/coordinador.ts` (qué toca ahora, puro), `src/lib/oficina/coordinador-servidor.ts`, `src/lib/oficina/relevo.ts`.
- **Cambia:** `src/lib/oficina/servidor.ts`, `src/app/api/oficina/gemini-tanda/route.ts`, `src/app/api/oficina/arrancar/route.ts` («Seguir ahora»).
- `ejecutarConGemini` queda como entrada compatible y llama al coordinador. El freno por crédito que comprueba `urgentes-1012.test.ts:71` se conserva.
- **Pruebas:** `oficina-coordinador`, `oficina-relevo` (cada renglón de 3.5) y actualiza `jarvis-tablero.test.ts` y `rendimiento-1112-noche.test.ts`.

### 1D · Código
- **Nuevos:** `src/lib/oficina/codigo-servidor.ts`, `src/lib/oficina/evidencia-servidor.ts`.
- **Cambia:** `src/lib/claude-code/agente.ts`, `src/lib/github/repo.ts` (saber si un commit está en main y buscar uno por su clave).
- **Pruebas:** `oficina-codigo` y `oficina-evidencia`: el mismo guion con dos conectores da la misma rama; un archivo fuera de lo autorizado frena; un commit nuevo anula revisión y pruebas; un despliegue fallido no es «en preview». Pantalla Claude Code sin cambios.

### 1E · Decidir y rescatar
- **Nuevos:** `src/lib/oficina/decidir-servidor.ts`, `src/lib/oficina/rescate.ts`.
- **Cambia:** `src/app/api/oficina/[id]/route.ts`, `src/app/api/bandeja-claude/route.ts`, `src/app/api/bandeja-claude/[id]/route.ts`. Las dos rutas usan la misma función.
- `PATCH` mantiene `aprobada`, `cambios` y `rechazada`, y suma `autorizar`. `POST { accion }`: `seguir`, `gemini` (compatible), `revisar_yo`, `convertir`, `ya_esta`, `aplicar`. Lo crítico pide el código con el mismo control de `src/app/api/asistente/acciones/[id]/route.ts:33-35`.
- **Pruebas:** `oficina-rescate` y `oficina-decidir`; actualiza `jarvis-pedido-codigo.test.ts` y `revision-direccion-1112.test.ts`.

### 1F · Empresa y vigía
- **Nuevo:** `src/lib/oficina/vigia.ts`.
- **Cambia:** `src/lib/oficina/empresa/{servidor,presupuesto,auditoria-servidor}.ts`, `src/app/api/oficina/empresa/latido/route.ts`.
- **Pruebas:** `oficina-vigia` (sin cambios no llama a ningún modelo); actualiza `oficina-empresa.test.ts`, `oficina-empresa-autonoma.test.ts` y `volver-y-cifras-2512.test.ts`. Prueba explícita: sin clave de Claude, el turno abre y nadie revisa lo propio.

### 1G · Ajustes
- **Nuevos:** `src/lib/oficina/autonomia-servidor.ts`, `src/components/oficina/ajustes-oficina.tsx` (exporta `<AjustesOficina />`).
- **Cambia:** `src/app/api/oficina/empresa/route.ts`: `GET ?parte=ajustes` y `PATCH { ajustes }`. Se usa esta ruta porque ya es «lo decide el dueño en persona» (`src/lib/asistente/catalogo.ts:1300`).
- **Pruebas:** `oficina-autonomia`: error de lectura es «Preguntame»; subir autonomía pide el código, bajarla no; crítico no admite «Sola»; dos pantallas a la vez no se pisan.

### 1H · Pantalla
- **Nuevos:** `src/components/oficina/{bandejas-oficina,tarjeta-pedido,ficha-pedido}.tsx`.
- **Cambia:** `src/components/oficina/{tablero-tareas,tarea-oficina}.tsx`, `src/components/cerebro/oficina.tsx`, `src/app/oficina/page.tsx`, `src/app/oficina/oficina.css`, `src/app/bandeja/page.tsx`, `src/lib/oficina/{panel,arranque-cliente}.ts`.
- `src/components/bandeja/bandeja-claude.tsx` queda en el repositorio sin uso, no se borra. `torre-oficina.tsx` no se toca: ya recibe la tarjeta y el tablero desde afuera (`components/cerebro/oficina.tsx:317-329`).
- **Pruebas:** `oficina-pantalla`; actualiza `oficina-para-tu-ok.test.ts`, `retoque-visual-1012.test.ts` y `diseno-emil-1112.test.ts` si el texto que leen cambió. `diseno-guardas` no puede empeorar.

### 1I · Cierre
- **Nuevos:** `tests/laboratorio/recorridos/oficina.cjs`, `tests/laboratorio/ensayo-proveedores.ts`, `docs/ejecucion-plan-2512/etapa2/oficina/{ENTREGA,INFORME,MIGRACIONES}.md`.
- **Cambia:** `.claude/skills/oficina/SKILL.md` (tomar por las funciones de la base, no con `update` directo) y las pruebas que leen archivos de varios lotes: `urgentes-1012.test.ts`, `cerebro-nucleo-todo-conectado.test.ts` y `arreglos-jarvis-0612.test.ts`. Los demás lotes las mantienen en verde; si una contradice este plano, lo avisan a 1I.

### Lo que este plano les da a otros

```ts
// src/lib/oficina/pedidos-servidor.ts (firma fijada en 1-0, hecha en 1A)
crearPedido(p: NuevoPedido): Promise<{ ok: true; pedido: Pedido; repetido: boolean } | { ok: false; status: number; error: string }>
leerPedido(id: string, ambito: Ambito): Promise<Pedido | null>
listarPedidos(f: { ambito: Ambito; bandeja?: BandejaOficina; limite?: number }): Promise<{ pedidos: Pedido[]; conteos: Record<BandejaOficina, number> }>
// src/lib/ia/registro-servidor.ts (1B)
estadoEjecutores(ahora?: Date): Promise<{ ejecutores: Ejecutor[]; estados: EstadoEjecutor[] }>
// BandejaOficina = "trabajando" | "probar" | "decision" | "terminado"
```

### Lo que se les pide a otros

| A quién | Qué | Mientras no esté |
|---|---|---|
| Plano 02 | Que `dejarPedidoDeCodigo` (`src/lib/jarvis/pedido-codigo-servidor.ts:22`) use `crearPedido`, con la clave del turno de Jarvis | Sigue entrando como hoy; la ficha lo lee |
| Plano 02 | `prepararAccionDePedido(p: { pedidoId: string; ambito: Ambito }): Promise<{ accionId: string } \| { error: string }>`, para «Aplicar» una configuración | «Aplicar» lleva a Jarvis con el pedido cargado |
| Lote 3D | Un renglón en «Depende de vos»: «N pedidos de la Oficina esperan tu decisión», con enlace a `/oficina?bandeja=decision`. Sin tilde: se decide en la ficha | Se ve solo en la Oficina |
| Plano 07 | Que la escena abra `/oficina?pedido=ID` | Abre la tarjeta dentro del edificio |

## 5. Pruebas de aceptación

Todo con datos inventados y proveedores simulados. Ninguna prueba llama a un modelo real.

**Condición para avanzar (página 25)**

| # | Caso | Resultado exigido |
|---|---|---|
| 1 | Un pedido con «No publicar. Solo borrador» al final. Claude empieza y se queda sin saldo | Otro lo toma. Objetivo y exclusiones iguales, letra por letra |
| 2 | Comparar permiso, archivos y límite antes y después del relevo | Idénticos. El gasto de los dos entra en el mismo límite |
| 3 | El corte llega después de crear la rama y antes de la respuesta | Una sola rama. Se comprueba y se sigue |
| 4 | El primero vuelve cuando ya trabaja el segundo | Rechazado. No cambia el pedido y su gasto figura |
| 5 | Apagar Claude por completo durante todo el recorrido | Un pedido de texto se hace, se revisa y se aprueba |
| 6 | Apagar todos los proveedores | Se lee, se deciden los listos, sigue el vigía. Lo nuevo espera con su motivo |

**Página 26 y casos propios**

| # | Caso | Resultado exigido |
|---|---|---|
| 7 | Respuesta vacía, 429, 5xx y tiempo agotado | Falla anotada, otro ejecutor, máximo tres por día |
| 8 | Datos viejos: cambian los destinatarios o el costo después del permiso | El permiso no vale; vuelve a preguntar |
| 9 | Abrir el pedido de un negocio desde otro, por dirección y por API | Cero datos ajenos |
| 10 | Dos latidos a la vez, y doble toque en cada botón | Un turno, un efecto, un gasto |
| 11 | Reiniciar el panel con una operación reservada | Se vence, cuenta el costo y se retoma |
| 12 | Autor y revisor con el mismo ejecutor | Imposible, también forzándolo por API |
| 13 | Un cambio de riesgo medio termina tocando un archivo crítico | Se frena con «Creció el riesgo» |
| 14 | Autonomía ilegible o base caída | Nada con efecto. Lecturas y aviso claro |
| 15 | Aprobar un texto, una configuración y un código | Cada uno deja su paso siguiente. Ninguno queda «publicado» |
| 16 | Una lista vieja con las siete situaciones de 3.10 | Cada una donde dice la tabla, con el mismo identificador |
| 17 | «No enviar mensajes» y «¿podés reanudar los envíos?» | Nada sale en ningún caso |
| 18 | Preview con una falla conocida | No llega a «Para probar». Publicada, falla la verificación y ofrece volver |
| 19 | Sin 0730, 0731 y 0732 | Lo que hoy funciona sigue; lo nuevo dice qué falta |

**Recorridos en navegador** (1440×900 y 390×844, con el corredor de la ola 1)

1. Entrar a `/oficina`: abre en «Necesito tu decisión», cifra igual a filas, sin esperar al edificio.
2. Dejar un pedido, «Seguir ahora», cortar el proveedor simulado y ver el relevo escrito en la ficha.
3. «La reviso yo» y «Está bien»: el pedido pasa a Terminado y las dos cifras cambian juntas.
4. Abrir «Para probar», tocar «Probar», pedir un cambio y volver a la misma bandeja.
5. Todo con teclado: pestañas, ficha, decisión, y el foco vuelve a la tarjeta.
6. En el celular: la ficha ocupa la pantalla, el botón principal no queda bajo la barra, sin desborde horizontal, también con zoom al 200 %.
7. Sin WebGL y con movimiento reducido: las mismas acciones.
8. `/bandeja` en los cuatro negocios: solo lo propio. `/oficina?sector=` y `?mesa=` siguen andando.
9. Al final, el registro de salidas del laboratorio está vacío.

**Ensayo de proveedores (página 29):** 40 pedidos sintéticos, diez por negocio, con lectura, ambigüedad, negación, adjuntos, caída, cambio de perfil y acciones con impacto. Se deja el corredor y se prueba con el simulado. **Correrlo con modelos reales gasta**: usa los topes vigentes y espera el OK del dueño. Queda excluido quien mezcle negocios, pierda una exclusión o repita una acción; entre los demás gana el más barato.

## 6. Riesgos y vuelta atrás

| Riesgo | Cómo se cuida | Vuelta atrás |
|---|---|---|
| Que gaste más por trabajar sola | Un pedido con IA por latido, límite por pedido y los cupos actuales | Autonomía en «Preguntame» |
| Que le quite cupo a los bots en Gemini | Sigue la pausa que les da prioridad (`pausaPorBots`, `empresa/servidor.ts:462`), ahora también para el coordinador | Apagar Gemini en «Quién trabaja», solo para la Oficina |
| Que un revisor más simple deje pasar errores | Nivel igual o mayor al del autor, pruebas automáticas y dueño en lo delicado | Exigir otra familia en todo |
| Que cambie Claude Code | El conector de Claude conserva la llamada actual, con prueba | Volver ese archivo |
| Dos versiones del panel sobre la misma base | La versión vieja ignora columnas nuevas; el coordinador respeta el entorno. No se enciende otro ejecutor hasta que producción tenga esta versión | Apagar el ejecutor |
| La tarea programada no existe | El latido de la empresa llama a la misma función, y «Seguir ahora» siempre está | — |
| Código escrito por un modelo a prueba | Rama propia, archivos contados, CI, revisión de otro y publicación manual | Archivar la rama |

**Vuelta atrás completa:** autonomía en «Apagado», versión anterior del panel. Las columnas y la tabla quedan sin uso. El control de dos nombres en `ejecutor` puede volver solo si ninguna fila usa otro; si hay, se deja ampliado.

## 7. Decisiones del dueño

Ninguna frena la construcción.

| Decisión | Recomendación | Si no contesta |
|---|---|---|
| ¿Podés aprobar vos algo que ninguna otra IA revisó? Reemplaza la regla del 27/11 «solo con repaso de Claude» | Sí, con el aviso a la vista | Sí en riesgo bajo; en los demás, revisión de otro o «La reviso yo» explícito |
| ¿Trabaja sola en lo de riesgo bajo, sin tocar un botón? Reemplaza «Gemini solo por botón» | Sí, dentro de los cupos actuales | Sí |
| ¿Prepara cambios de código hasta la preview sin preguntar? | Sí. Publicar sigue siendo tuyo | Sí, cuando pase el ensayo simulado |
| ¿Se suma otro proveedor? | Más adelante. Cargás la clave y lo autorizás | Queda apagado |
| ¿Se corre el ensayo con modelos reales? | Sí, dentro de los topes | No se corre |
| Aplicar 0730, 0731 y 0732 | Sí, antes de publicar esta versión | No se aplican |

## 8. Qué no entra

- Subir topes, prender o apagar la empresa, campañas, recontacto, redes o bots.
- La interfaz de Jarvis, el chat y su selector de modelos: plano 02.
- El mundo 3D, el plan del día sobre el edificio y las identidades: planos 06 y 07.
- Qué funcionó y memoria creativa: plano 08.
- La Empresa autónoma comercial, Evolution, celulares y compradores.
