/**
 * Agente Claude del panel (11/12, ORDENES 19 y 20) · reglas puras.
 *
 * Pedido del dueño: «que sea literalmente como este chat de todo que tenga
 * acceso a todo, y pueda hacer cambios… que sea igual q aca». El agente corre
 * en Claude Managed Agents (Anthropic presta el contenedor y corre el bucle);
 * acá viven las reglas que deciden qué pasa solo y qué espera el botón del
 * dueño, cuánto puede gastar cada sesión y qué se tapa antes de mostrarse.
 *
 * Todo es puro (sin base, sin red): lo usan las rutas y las pruebas.
 */
import { taparDatosPersonales } from "@/lib/bandeja-claude";

// ---------------------------------------------------------------------------
// Gasto
// ---------------------------------------------------------------------------

/** Presupuesto por sesión si no se configura otro (USD). Sale de los USD 100 por mes de Claude. */
export const PRESUPUESTO_SESION_USD_POR_DEFECTO = 5;
/** Por debajo de esto no se abre una sesión: no alcanza ni para empezar. */
export const MINIMO_SESION_CENTAVOS = 20;

export interface MontoLista {
  amount?: unknown;
  currency?: unknown;
}

/** Centavos de un monto de Anthropic (`{ amount: "2500", currency: "USD" }` = USD 25). Otro formato o moneda: 0. */
export function centavosDeMonto(m: MontoLista | null | undefined): number {
  if (!m || typeof m !== "object") return 0;
  if (m.currency !== undefined && m.currency !== "USD") return 0;
  const n = typeof m.amount === "string" && /^\d{1,12}$/.test(m.amount) ? Number(m.amount) : typeof m.amount === "number" && Number.isInteger(m.amount) && m.amount >= 0 ? m.amount : 0;
  return Number.isFinite(n) ? n : 0;
}

export function usdDeCentavos(c: number): number {
  return Math.max(0, Math.round(Number(c) || 0)) / 100;
}

/** Monto para `budget.max_list_cost` (centavos enteros, como texto). */
export function montoLista(centavos: number): { amount: string; currency: "USD" } {
  return { amount: String(Math.max(0, Math.floor(Number(centavos) || 0))), currency: "USD" };
}

/** Lee el presupuesto por sesión configurado (USD). Fuera de 0,5 a 50 o inválido: el de por defecto. */
export function presupuestoSesionUsd(valor: unknown): number {
  const n = typeof valor === "number" ? valor : typeof valor === "string" && valor.trim() ? Number(valor.replace(",", ".")) : NaN;
  return Number.isFinite(n) && n >= 0.5 && n <= 50 ? n : PRESUPUESTO_SESION_USD_POR_DEFECTO;
}

export interface EntradaPresupuesto {
  /** Lo gastado en Claude este mes (USD), de `claude_gasto`. */
  gastoMesUsd: number;
  /** Tope mensual de Claude (USD 100). */
  mensualUsd: number;
  /** Presupuesto pedido para una sesión (USD). */
  porSesionUsd: number;
  /** ¿Se pudo medir el gasto del mes? Sin medir, no se abre nada (igual que el chat). */
  medido: boolean;
}

export type DecisionPresupuestoSesion = { bloquea: true; centavos: 0; motivo: string } | { bloquea: false; centavos: number; motivo: string | null };

/**
 * Presupuesto en centavos de una sesión nueva: lo pedido por sesión, pero
 * nunca más de lo que queda del mes. Si no se pudo medir el gasto, o queda
 * menos de lo mínimo, la sesión no se abre (bloquea con el motivo).
 */
export function presupuestoSesion(e: EntradaPresupuesto): DecisionPresupuestoSesion {
  if (!e.medido) return { bloquea: true, centavos: 0, motivo: "No pude medir el gasto de Claude de este mes: por seguridad no abro una sesión nueva. Probá en un rato." };
  const mensual = Math.max(0, Number(e.mensualUsd) || 0);
  const gastado = Math.max(0, Number(e.gastoMesUsd) || 0);
  const restanteCentavos = Math.floor((mensual - gastado) * 100);
  const pedidoCentavos = Math.floor(Math.max(0, Number(e.porSesionUsd) || 0) * 100);
  if (restanteCentavos < MINIMO_SESION_CENTAVOS) return { bloquea: true, centavos: 0, motivo: `Se llegó al tope de Claude del mes (USD ${mensual.toFixed(0)}). El agente vuelve el mes que viene o si los dueños suben el tope.` };
  const centavos = Math.min(pedidoCentavos, restanteCentavos);
  if (centavos < MINIMO_SESION_CENTAVOS) return { bloquea: true, centavos: 0, motivo: "El presupuesto por sesión es demasiado chico para empezar." };
  const motivo = centavos < pedidoCentavos ? `Esta sesión tiene USD ${(centavos / 100).toFixed(2)}: es lo que queda del tope del mes.` : null;
  return { bloquea: false, centavos, motivo };
}

/** Cuánto falta anotar en `claude_gasto`: el costo de lista nuevo menos lo ya anotado (nunca negativo). */
export function deltaGastoCentavos(anotadoCentavos: number, costoCentavos: number): number {
  return Math.max(0, Math.floor(Number(costoCentavos) || 0) - Math.floor(Number(anotadoCentavos) || 0));
}

// ---------------------------------------------------------------------------
// Confirmación: qué pasa solo y qué espera el botón del dueño
// ---------------------------------------------------------------------------

export type DecisionAccion = "permitir" | "preguntar" | "bloquear";
export type CategoriaAccion = "comun" | "publicar" | "base" | "mensajes" | "campanas" | "borrar" | "gasto" | "claves";

export interface Clasificacion {
  decision: DecisionAccion;
  categoria: CategoriaAccion;
  /** En palabras simples, para el botón o para el agente. */
  motivo: string;
}

const PERMITIR: Clasificacion = { decision: "permitir", categoria: "comun", motivo: "Comando de trabajo en la copia del repo." };

/** Carpetas de compilación que se pueden borrar sin preguntar (se regeneran solas). */
const BORRABLES = /^(?:\.\/)?(?:node_modules|\.next|dist|build|coverage|out|\.turbo|tmp|\/tmp\/\S*|\.cache)\/?$/;

/**
 * Clasifica un comando de bash que el agente quiere correr en su contenedor.
 * - bloquear: mostrar claves o publicar en main por fuera del botón «Publicar».
 * - preguntar: base de producción, mensajes a personas, campañas, borrar o gastar.
 * - permitir: todo lo demás (leer, editar, instalar, compilar, probar, commit y
 *   push a la rama de la sesión).
 * Es una red de seguridad, no la única: la red del contenedor está limitada y
 * el contenedor no tiene claves de la base ni de Meta.
 */
export function clasificarComando(comando: unknown, ramaSesion?: string | null): Clasificacion {
  const c = typeof comando === "string" ? comando.trim() : "";
  if (!c) return PERMITIR;
  const t = c.toLowerCase();

  // 1) Claves: nunca se muestran.
  if (
    /(^|[\s;&|(])(printenv|env)\s*($|[|;&>)])/.test(t) ||
    /\$\{?[a-z_]*(token|key|secret|password|passwd|clave|database_url|db_url|dsn|connection_string)[a-z_]*\}?/i.test(c) ||
    /\bcat\s+[^|;&]*\.env(\.[a-z]+)?\b/.test(t) ||
    /\bgit\s+config\b[^|;&]*(credential|extraheader)/.test(t) ||
    /\bgh\s+auth\s+(token|status\s+--show-token)/.test(t) ||
    /\/proc\/[^\s]*\/environ/.test(t)
  ) {
    return { decision: "bloquear", categoria: "claves", motivo: "Las claves no se muestran nunca. Si hace falta saber si una clave existe, preguntalo sin imprimirla." };
  }

  // 2) Publicar: main solo con el botón «Publicar» (dos pasos, respaldo automático).
  if (/\bgit\s+push\b/.test(t)) {
    const destinoMain = /(\s|:|\/)(main|master)(\s|$)/.test(t) || /\bhead:(refs\/heads\/)?(main|master)\b/.test(t);
    const peligroso = /\s(-f|--force|--force-with-lease|--mirror|--delete|-d|--all|--tags)(\s|=|$)/.test(t) || /\s\+[^\s]+/.test(t) || /\s:[^\s]+/.test(t);
    if (destinoMain || peligroso) return { decision: "bloquear", categoria: "publicar", motivo: "A main se publica solo con el botón «Publicar» del panel (escribís PUBLICAR y se guarda un respaldo de main). Subí a la rama de la sesión." };
    const ramas = c.match(/claude-panel\/[0-9]{8}-[a-z0-9]{4,12}/g) ?? [];
    if (ramas.length > 0 && (!ramaSesion || ramas.every((r) => r === ramaSesion))) return { decision: "permitir", categoria: "comun", motivo: "Sube a la rama de la sesión." };
    return { decision: "preguntar", categoria: "publicar", motivo: "Sube cambios a GitHub sin nombrar la rama de la sesión." };
  }
  if (/\bgh\s+pr\s+merge\b/.test(t) || /\/merges\b/.test(t) || /\/pulls\/\d+\/merge\b/.test(t) || /\bvercel\b[^|;&]*(--prod|\bdeploy\b|\bpromote\b|\brollback\b)/.test(t)) {
    return { decision: "bloquear", categoria: "publicar", motivo: "Fusionar o publicar en producción va solo por el botón «Publicar» del panel." };
  }

  // 3) Base de producción.
  if (/\bpsql\b/.test(t) || /\bsupabase\s+(db|migration|functions|secrets)\b/.test(t) || /supabase\.co\b/.test(t) || /\bpg_dump\b|\bpg_restore\b/.test(t)) {
    return { decision: "preguntar", categoria: "base", motivo: "Toca la base de producción. Las migraciones se dejan en el repo y las aplican los dueños." };
  }

  // 4) Mensajes a personas (WhatsApp, correo, el panel en producción).
  if (/graph\.facebook\.com|api\.whatsapp|wa\.me|wasender|twilio|sendgrid|mailgun|\bsendmail\b|\bmail\s+-s\b/.test(t)) {
    return { decision: "preguntar", categoria: "mensajes", motivo: "Puede escribirle a personas reales (WhatsApp, Meta o correo)." };
  }
  if (/legal-crm-nine\.vercel\.app/.test(t) && /(-x\s*(post|put|patch|delete)|--data|\s-d\s|--json|-f\s)/.test(t)) {
    return { decision: "preguntar", categoria: "mensajes", motivo: "Llama al panel en producción para cambiar algo." };
  }

  // 5) Campañas y publicidad: las lanzan los dueños.
  if (/metricool|adaccount|ads\.google|googleads|\/act_\d+/.test(t)) {
    return { decision: "preguntar", categoria: "campanas", motivo: "Campañas y publicidad las lanzan los dueños." };
  }

  // 6) Borrar: nada se borra sin el botón.
  const rm = t.match(/(^|[\s;&|(])rm\s+((?:-[a-z]+\s+)*)(.+?)(?=$|[;&|)])/);
  if (rm && /r/.test(rm[2] ?? "")) {
    const rutas = (rm[3] ?? "").trim().split(/\s+/).filter(Boolean);
    if (!(rutas.length > 0 && rutas.every((r) => BORRABLES.test(r)))) return { decision: "preguntar", categoria: "borrar", motivo: "Borra carpetas. En el panel nada se borra sin tu botón: se archiva." };
  }
  if (/\bgit\s+(rm|clean\s+-[a-z]*f|reset\s+--hard|branch\s+-d|push\s+[^|;&]*--delete)\b/.test(t) || /\b(drop|truncate)\s+(table|schema|database)\b/.test(t) || /\bdelete\s+from\b/.test(t)) {
    return { decision: "preguntar", categoria: "borrar", motivo: "Borra o descarta trabajo. En el panel nada se borra sin tu botón." };
  }

  // 7) Gasto.
  if (/\bnpm\s+publish\b|\bstripe\b|\baws\s|\bgcloud\s|api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.openai\.com/.test(t)) {
    return { decision: "preguntar", categoria: "gasto", motivo: "Puede generar un gasto. Nada se paga sin tu autorización." };
  }

  return PERMITIR;
}

/** Herramientas propias que siempre esperan el botón (además de las que la política de Anthropic marque). */
export const HERRAMIENTAS_CON_BOTON: readonly string[] = [];

/**
 * Pedido a un conector MCP (Vercel, Supabase, GitHub o los que sume el dueño).
 * Nunca pasa solo: siempre espera el botón. Esto solo arma el motivo y la
 * etiqueta que ve el dueño según lo que la función parece hacer (12/12).
 */
export function clasificarConector(conector: string, funcion: string): Clasificacion {
  const c = conector.toLowerCase();
  const f = funcion.toLowerCase();
  const donde = `el conector ${conector || "sin nombre"}`;
  if (/secret|token|password|passwd|credential|api_?key|publishable_keys|(^|_)envs?($|_)|env_var/.test(f)) {
    return { decision: "preguntar", categoria: "claves", motivo: `Toca claves o variables en ${donde}. Las claves viven solo en Vercel y el panel tapa lo que se vea, pero pensalo dos veces.` };
  }
  if (/delete|remove|drop|destroy|purge|trash|reset|revoke/.test(f)) return { decision: "preguntar", categoria: "borrar", motivo: `Puede borrar algo en ${donde}. En el panel nada se borra sin tu botón.` };
  if (/buy|purchase|billing|budget|checkout/.test(f)) return { decision: "preguntar", categoria: "gasto", motivo: `Puede generar un gasto en ${donde}. Nada se paga sin tu autorización.` };
  if (/send|message|email|sms|whatsapp|notify|reply/.test(f)) return { decision: "preguntar", categoria: "mensajes", motivo: `Puede escribirle a alguien desde ${donde}.` };
  if (c === "supabase" || /sql|migration|database|table/.test(f)) return { decision: "preguntar", categoria: "base", motivo: `Usa la base de producción por ${donde}. Puede leer o cambiar datos: las migraciones las aplican los dueños.` };
  if (/deploy|promote|rollback|alias|domain|merge|push|release|publish/.test(f) || ((c === "vercel" || c === "github") && /create|update|edit|write|pause/.test(f))) {
    return { decision: "preguntar", categoria: "publicar", motivo: `Puede publicar o cambiar algo en ${donde}. A main se publica solo con el botón «Publicar».` };
  }
  if (/^(get|list|search|read|fetch|find|describe|inspect|query)(_|$)/.test(f)) return { decision: "preguntar", categoria: "comun", motivo: `Parece una consulta en ${donde} (no debería cambiar nada). Igual espera tu botón.` };
  return { decision: "preguntar", categoria: "comun", motivo: `Usa ${donde}. Revisá el pedido antes de permitir.` };
}

/**
 * Decide qué hacer con un pedido del agente que Anthropic marcó «ask».
 * Bash pasa por el clasificador; los conectores y cualquier otra herramienta
 * con «ask» esperan el botón.
 */
export function decidirPedido(p: { tipo: "comando" | "herramienta" | "conector"; nombre: string; conector?: string | null; entrada: unknown; ramaSesion?: string | null }): Clasificacion {
  if (p.tipo === "comando" && p.nombre === "bash") return clasificarComando((p.entrada as Record<string, unknown> | null)?.command, p.ramaSesion);
  if (p.tipo === "conector") return clasificarConector(p.conector ?? "", p.nombre);
  return { decision: "preguntar", categoria: "comun", motivo: "Esta herramienta pide tu confirmación." };
}

// ---------------------------------------------------------------------------
// Pedidos que esperan permiso: comandos, conectores MCP y herramientas del panel
// ---------------------------------------------------------------------------

/** Los tres eventos que pueden quedar esperando un permiso (documentación de Managed Agents). */
export const EVENTOS_CON_PERMISO: readonly string[] = ["agent.tool_use", "agent.mcp_tool_use", "agent.custom_tool_use"];

/** ¿El evento espera el permiso del dueño? (`evaluated_permission: "ask"` en cualquiera de los tres tipos). */
export function esperaPermiso(ev: unknown): boolean {
  const e = ev as Record<string, unknown> | null;
  return !!e && typeof e === "object" && EVENTOS_CON_PERMISO.includes(String(e.type)) && e.evaluated_permission === "ask";
}

export type ClasePedido = "comando" | "agente" | "conector" | "herramienta";

export interface Pedido {
  clase: ClasePedido;
  /** Lo que admite la columna `claude_agente_acciones.tipo` (solo «comando» o «herramienta»). */
  tipoAccion: "comando" | "herramienta";
  /** Nombre que se guarda (hasta 80): «bash», «write», «mcp:vercel:list_deployments», «consultar_base_sql». */
  nombre: string;
  conector: string | null;
  funcion: string;
  entrada: unknown;
}

const PREFIJO_CONECTOR = "mcp:";
const limpio = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[^\w.\-]/g, "_")
    .slice(0, max);

/** Nombre guardado de un pedido a un conector: «mcp:conector:función» (hasta 80 caracteres). */
export function nombreAccionConector(conector: string, funcion: string): string {
  return `${PREFIJO_CONECTOR}${limpio(conector, 30) || "conector"}:${limpio(funcion, 80)}`.slice(0, 80);
}

/** Lee un nombre guardado: conector y función si es de un conector MCP, null si no. */
export function conectorDeNombre(nombre: string): { conector: string; funcion: string } | null {
  if (!nombre.startsWith(PREFIJO_CONECTOR)) return null;
  const [conector = "", ...resto] = nombre.slice(PREFIJO_CONECTOR.length).split(":");
  return { conector, funcion: resto.join(":") };
}

/** Lo que pide un evento de herramienta, en una forma única para los tres tipos. Null si no es un pedido. */
export function pedidoDeEvento(ev: unknown): Pedido | null {
  const e = ev as Record<string, any> | null;
  if (!e || typeof e !== "object" || typeof e.id !== "string") return null;
  const funcion = String(e.name ?? "").slice(0, 80);
  if (!funcion) return null;
  if (e.type === "agent.tool_use") return { clase: funcion === "bash" ? "comando" : "agente", tipoAccion: "comando", nombre: funcion, conector: null, funcion, entrada: e.input };
  if (e.type === "agent.mcp_tool_use") {
    const conector = String(e.mcp_server_name ?? "");
    return { clase: "conector", tipoAccion: "herramienta", nombre: nombreAccionConector(conector, funcion), conector, funcion, entrada: e.input };
  }
  if (e.type === "agent.custom_tool_use") return { clase: "herramienta", tipoAccion: "herramienta", nombre: funcion, conector: null, funcion, entrada: e.input };
  return null;
}

const ACCION_DEL_AGENTE: Record<string, string> = {
  bash: "Quiere ejecutar un comando",
  write: "Quiere escribir un archivo",
  edit: "Quiere editar un archivo",
  read: "Quiere leer un archivo",
  glob: "Quiere listar archivos",
  grep: "Quiere buscar en los archivos",
  web_fetch: "Quiere leer una página web",
  web_search: "Quiere buscar en la web",
};

/** Título de la tarjeta de confirmación (con el conector y la función cuando es MCP). */
export function tituloDeConfirmacion(tipo: "comando" | "herramienta", nombre: string): string {
  const mcp = conectorDeNombre(nombre);
  if (mcp) return `Quiere usar el conector ${mcp.conector}: ${mcp.funcion || "función sin nombre"}`;
  if (tipo === "comando") return ACCION_DEL_AGENTE[nombre] ?? `Quiere usar ${nombre}`;
  return `Quiere usar ${nombre}`;
}

/** Resumen del pedido para la tarjeta y la base: claves y datos personales tapados, hasta 2000 caracteres. */
export function resumenDelPedido(p: Pick<Pedido, "clase" | "entrada">): string {
  const e = p.entrada && typeof p.entrada === "object" && !Array.isArray(p.entrada) ? (p.entrada as Record<string, unknown>) : {};
  if (p.clase === "comando") return taparTexto(String(e.command ?? "")).slice(0, 2000);
  if (p.clase === "conector") {
    const lineas = Object.entries(e).map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`);
    return taparTexto(lineas.join("\n") || "(sin datos)").slice(0, 2000);
  }
  return taparTexto(JSON.stringify(e)).slice(0, 2000);
}

// ---------------------------------------------------------------------------
// Tapado: claves y datos personales
// ---------------------------------------------------------------------------

const CLAVES: [RegExp, string][] = [
  [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, "•••"],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, "•••"],
  [/\bsk-ant-[A-Za-z0-9_-]{10,}/g, "•••"],
  [/\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/g, "•••"],
  [/\bAIza[0-9A-Za-z_-]{20,}/g, "•••"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, "•••"],
  [/\b(xox[abpr]-)[A-Za-z0-9-]{10,}/g, "•••"],
  [/(Bearer\s+)[A-Za-z0-9._~+/=-]{16,}/gi, "$1•••"],
  [/((?:token|api[_-]?key|secret|password|passwd|clave|service[_-]?role[_-]?key)["']?\s*[=:]\s*["']?)[^\s"',;]{8,}/gi, "$1•••"],
];

/** Tapa claves conocidas (GitHub, Anthropic, Google, JWT de Supabase, Bearer, «token=…»). */
export function taparClaves(texto: string): string {
  let r = texto;
  for (const [re, por] of CLAVES) r = r.replace(re, por);
  return r;
}

/** Claves y datos personales (el tapado de la Bandeja: correos, teléfonos, documentos). */
export function taparTexto(texto: unknown): string {
  return taparDatosPersonales(taparClaves(typeof texto === "string" ? texto : String(texto ?? "")));
}

/** Tapa en profundidad (textos dentro de objetos y listas). */
export function taparProfundo<T>(v: T, prof = 0): T {
  if (typeof v === "string") return taparTexto(v) as unknown as T;
  if (prof > 8 || v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map((x) => taparProfundo(x, prof + 1)) as unknown as T;
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, taparProfundo(x, prof + 1)])) as T;
}

// ---------------------------------------------------------------------------
// SQL de solo lectura
// ---------------------------------------------------------------------------

const SQL_PROHIBIDO =
  /\b(insert|update|delete|merge|upsert|drop|alter|create|grant|revoke|truncate|copy|call|do|execute|vacuum|analyze|refresh|lock|comment|security|set|reset|listen|notify|unlisten|prepare|deallocate|discard|cluster|reindex|import|checkpoint|load)\b/i;
const SQL_FUNCIONES_PROHIBIDAS = /\b(pg_sleep\w*|dblink\w*|pg_read_\w+|pg_ls_\w+|pg_stat_file|lo_\w+|pg_terminate_backend|pg_cancel_backend|set_config|current_setting|pg_reload_conf|txid_\w+|nextval|setval|claude_agente_sql_lectura)\s*\(/i;
/**
 * 11/12 noche (auditoría B, N1): funciones que corren SQL escrito dentro de un
 * texto. Con ellas se esquivaba todo lo demás (`table_to_xml('vault.…')`).
 */
const SQL_FUNCIONES_QUE_EJECUTAN = /\b(\w*_to_xml\w*|\w*xmlschema\w*|query_to_\w+|cursor_to_\w+|ts_stat|ts_rewrite)\s*\(/i;
const SQL_ESQUEMAS_PROHIBIDOS = /\b(auth|vault|storage|supabase_functions|supabase_migrations|net|cron|pgsodium|extensions|graphql|graphql_public|realtime)\s*\.|\bpg_(authid|shadow|user_mapping\w*|settings|file_settings|hba_file_rules|db_role_setting|stat_activity|stat_statements\w*|largeobject\w*)\b/i;
/** Tablas propias con claves o secretos (cifrados o no): no se consultan. */
const SQL_TABLAS_PROHIBIDAS = /\b(claude_agente_config|access_pin|push_subscriptions|search_console_connections|wasender_lineas)\b/i;

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

/**
 * Valida una consulta del agente: una sola, de lectura (select o with), sin
 * comentarios, sin palabras de escritura ni funciones peligrosas y sin
 * esquemas internos (usuarios, claves). La base igual la corre en una
 * transacción de solo lectura (migración 0704): esto es la primera barrera.
 */
export function validarSqlLectura(q: unknown): Resultado<string> {
  let s = typeof q === "string" ? q.trim() : "";
  s = s.replace(/;\s*$/, "").trim();
  if (!s) return { ok: false, error: "Falta la consulta." };
  if (s.length > 8000) return { ok: false, error: "La consulta es demasiado larga." };
  if (s.includes(";")) return { ok: false, error: "Una sola consulta por vez." };
  if (/--|\/\*/.test(s)) return { ok: false, error: "Sin comentarios en la consulta." };
  if (!/^(select|with)\s/i.test(s)) return { ok: false, error: "Solo consultas de lectura (select o with). Para cambiar datos usá las herramientas del panel, que piden el botón." };
  // 11/12 noche (N1): sin identificadores Unicode (U&"…") ni escapes; las comillas dobles se sacan
  // para que «"vault".x» se vea como «vault.x»; esquemas y tablas se revisan también dentro de los textos.
  if (/\bu&\s*["']/i.test(s)) return { ok: false, error: "Sin identificadores ni textos con escapes Unicode." };
  const sinComillas = s.replace(/"/g, "");
  const sinTextos = sinComillas.replace(/'(?:[^']|'')*'/g, "''");
  if (SQL_PROHIBIDO.test(sinTextos)) return { ok: false, error: "La consulta tiene palabras de escritura. Solo lectura: para cambiar datos usá las herramientas del panel." };
  if (SQL_FUNCIONES_PROHIBIDAS.test(sinTextos) || SQL_FUNCIONES_QUE_EJECUTAN.test(sinTextos)) return { ok: false, error: "Esa función no está permitida en la consulta." };
  if (SQL_ESQUEMAS_PROHIBIDOS.test(sinComillas) || SQL_TABLAS_PROHIBIDAS.test(sinComillas)) return { ok: false, error: "Esa parte de la base es interna (usuarios o claves): no se consulta." };
  return { ok: true, valor: s };
}

const COLUMNA_PERSONAL = /(phone|tel[eé]fono|telefono|celular|movil|whatsapp|wa_id|e_?mail|correo|dni|cuit|cuil|documento|direcci[oó]n|direccion|address|domicilio|nombre|name|apellido|contacto|contact|nacimiento|birth|^ip$|ip_address|patente|dominio_auto|cbu|alias_bancario|tarjeta)/i;
const COLUMNA_NO_PERSONAL = /^(campaign|campana|campaña|template|plantilla|rubro|perfil|profile|linea|line|label|archivo|file|base|tabla|table|model|modelo|tool|herramienta|agent|agente|display|bot|area|estado|status|etapa|stage|seccion|section|operacion|tipo|type|evento|event|landing|pagina|page|plan|rol|role)_?(name|nombre)$|^(display_name|nombre_perfil|nombre_campana|file_name|table_name|column_name|schema_name)$/i;

/** ¿La columna guarda un dato personal? (teléfono, correo, documento, nombre de una persona…). */
export function esColumnaPersonal(columna: string): boolean {
  return COLUMNA_PERSONAL.test(columna) && !COLUMNA_NO_PERSONAL.test(columna);
}

const COLUMNA_SECRETA = /(pin_hash|password|passwd|secret|secreto|api_?key|p256dh|^auth$|refresh_token|cifrad|credencial|credential|claim_token|ack_token|lock_token|^token$|_token$)/i;

/** ¿La columna guarda una clave o un secreto? (11/12 noche, N1). */
export function esColumnaSecreta(columna: string): boolean {
  return COLUMNA_SECRETA.test(columna);
}

/** Tapa las filas que devuelve la consulta: columnas personales o secretas enteras y datos personales dentro de los textos. */
export function taparFilas(filas: unknown, prof = 0): unknown {
  if (typeof filas === "string") return taparTexto(filas);
  if (prof > 6 || filas === null || typeof filas !== "object") return filas;
  if (Array.isArray(filas)) return filas.map((f) => taparFilas(f, prof + 1));
  return Object.fromEntries(
    Object.entries(filas as Record<string, unknown>).map(([k, v]) => [k, (esColumnaPersonal(k) || esColumnaSecreta(k)) && v !== null && v !== undefined && v !== "" ? "•••" : taparFilas(v, prof + 1)])
  );
}

// ---------------------------------------------------------------------------
// Eventos de la sesión → pasos que ve el dueño
// ---------------------------------------------------------------------------

export type TipoPaso = "usuario" | "mensaje" | "pensando" | "comando" | "edicion" | "lectura" | "web" | "herramienta" | "resultado" | "estado" | "error" | "costo";

export interface Paso {
  id: string;
  tipo: TipoPaso;
  titulo: string;
  detalle?: string;
  /** Para resultados: el pedido al que responden. */
  refId?: string;
  error?: boolean;
  /** Para «costo»: centavos de lista acumulados. */
  centavos?: number;
  /** Para «edicion»: el archivo. */
  archivo?: string;
  /** Para «estado»: ¿terminó el turno? */
  fin?: boolean;
}

const MAX_DETALLE = 4000;
const corto = (v: unknown, max = MAX_DETALLE) => {
  const s = taparTexto(v);
  return s.length > max ? `${s.slice(0, max)}\n… (sigue)` : s;
};
const textoDeBloques = (contenido: unknown): string =>
  Array.isArray(contenido) ? contenido.map((b: any) => (b && typeof b === "object" && typeof b.text === "string" ? b.text : "")).filter(Boolean).join("\n") : typeof contenido === "string" ? contenido : "";

/** Diff corto de una edición (líneas quitadas con «-», agregadas con «+»). */
export function diffDeEdicion(antes: unknown, despues: unknown): string {
  const a = typeof antes === "string" ? antes.split("\n") : [];
  const d = typeof despues === "string" ? despues.split("\n") : [];
  return [...a.map((l) => `- ${l}`), ...d.map((l) => `+ ${l}`)].join("\n");
}

const MOTIVO_FIN: Record<string, string> = {
  end_turn: "Terminó.",
  requires_action: "Espera una respuesta o tu confirmación.",
  retries_exhausted: "Se cortó: el modelo falló varias veces seguidas. Escribí «seguí» para retomar.",
  budget_reached: "Se llegó al presupuesto de esta sesión. Abrí una sesión nueva para seguir.",
  refusal: "El modelo no quiso seguir con ese pedido.",
};

/** Pasa un evento de Managed Agents a un paso para la pantalla (tapado). Null si no se muestra. */
export function pasoDeEvento(ev: unknown): Paso | null {
  const e = ev as Record<string, any> | null;
  if (!e || typeof e !== "object" || typeof e.type !== "string" || typeof e.id !== "string") return null;
  const id = e.id;
  switch (e.type) {
    case "user.message":
      return { id, tipo: "usuario", titulo: "Vos", detalle: corto(textoDeBloques(e.content), 20000) };
    case "agent.message":
      return { id, tipo: "mensaje", titulo: "Claude", detalle: corto(textoDeBloques(e.content), 40000) };
    case "agent.thinking":
      return { id, tipo: "pensando", titulo: "Pensando…" };
    case "agent.tool_use": {
      const entrada = (e.input ?? {}) as Record<string, unknown>;
      const nombre = String(e.name ?? "");
      const archivo = typeof entrada.file_path === "string" ? entrada.file_path : typeof entrada.path === "string" ? entrada.path : undefined;
      if (nombre === "bash") return { id, tipo: "comando", titulo: "Ejecuta", detalle: corto(entrada.command, 2000) };
      if (nombre === "edit") return { id, tipo: "edicion", titulo: `Edita ${taparTexto(archivo ?? "un archivo")}`, archivo: archivo ? taparTexto(archivo) : undefined, detalle: corto(diffDeEdicion(entrada.old_string, entrada.new_string)) };
      if (nombre === "write") return { id, tipo: "edicion", titulo: `Escribe ${taparTexto(archivo ?? "un archivo")}`, archivo: archivo ? taparTexto(archivo) : undefined, detalle: corto(diffDeEdicion("", entrada.content)) };
      if (nombre === "read") return { id, tipo: "lectura", titulo: `Lee ${taparTexto(archivo ?? "un archivo")}` };
      if (nombre === "glob" || nombre === "grep") return { id, tipo: "lectura", titulo: nombre === "grep" ? `Busca «${corto(entrada.pattern, 120)}»` : `Lista ${corto(entrada.pattern, 120)}` };
      if (nombre === "web_search") return { id, tipo: "web", titulo: `Busca en la web: ${corto(entrada.query, 200)}` };
      if (nombre === "web_fetch") return { id, tipo: "web", titulo: `Lee la página ${corto(entrada.url, 300)}` };
      return { id, tipo: "herramienta", titulo: `Usa ${nombre}`, detalle: corto(JSON.stringify(entrada), 1500) };
    }
    case "agent.custom_tool_use":
      return { id, tipo: "herramienta", titulo: `Panel: ${String(e.name ?? "herramienta")}`, detalle: corto(JSON.stringify(e.input ?? {}), 1500) };
    case "agent.mcp_tool_use":
      return { id, tipo: "herramienta", titulo: `Conector ${String(e.mcp_server_name ?? "sin nombre")}: ${String(e.name ?? "función")}`, detalle: corto(JSON.stringify(e.input ?? {}), 1500) };
    case "agent.tool_result":
    case "agent.mcp_tool_result":
      return { id, tipo: "resultado", titulo: e.is_error ? "Falló" : "Resultado", refId: String(e.tool_use_id ?? e.mcp_tool_use_id ?? ""), detalle: corto(textoDeBloques(e.content)), error: Boolean(e.is_error) };
    case "user.custom_tool_result":
      return { id, tipo: "resultado", titulo: e.is_error ? "Falló" : "Respuesta del panel", refId: String(e.custom_tool_use_id ?? ""), detalle: corto(textoDeBloques(e.content)), error: Boolean(e.is_error) };
    case "session.status_running":
      return { id, tipo: "estado", titulo: "Trabajando…" };
    case "session.status_idle": {
      const razon = String(e.stop_reason?.type ?? "end_turn");
      return { id, tipo: "estado", titulo: MOTIVO_FIN[razon] ?? "En pausa.", fin: razon !== "requires_action", error: razon === "retries_exhausted" || razon === "budget_reached" };
    }
    case "session.status_terminated":
      return { id, tipo: "estado", titulo: "La sesión se cerró.", fin: true, error: true };
    case "session.error": {
      const conector = typeof e.error?.mcp_server_name === "string" ? e.error.mcp_server_name : null;
      if (conector && e.error?.type === "mcp_authentication_failed_error")
        return { id, tipo: "error", titulo: `El conector ${conector} no tiene credenciales válidas`, detalle: corto(`${e.error?.message ?? ""}\nLos dueños cargan su credencial en el vault del agente (consola de Anthropic).`.trim(), 500), error: true };
      if (conector && e.error?.type === "mcp_connection_failed_error") return { id, tipo: "error", titulo: `No pude conectarme con el conector ${conector}`, detalle: corto(e.error?.message ?? "", 500), error: true };
      return { id, tipo: "error", titulo: "Hubo un problema", detalle: corto(e.error?.message ?? e.error?.type ?? "Error desconocido", 500), error: true };
    }
    case "session.usage":
      return { id, tipo: "costo", titulo: "Costo", centavos: centavosDeMonto(e.usage?.list_cost) };
    default:
      return null;
  }
}

/** ¿Este evento cierra el turno? (idle que no espera una acción, o sesión terminada). */
export function esFinDeTurno(ev: unknown): boolean {
  const e = ev as Record<string, any> | null;
  if (!e || typeof e !== "object") return false;
  if (e.type === "session.status_terminated") return true;
  return e.type === "session.status_idle" && e.stop_reason?.type !== "requires_action";
}

// ---------------------------------------------------------------------------
// Preferencia: «Gemini primero» o «Claude primero»
// ---------------------------------------------------------------------------

export type PreferenciaIA = "claude" | "gemini";

export function preferenciaValida(v: unknown): PreferenciaIA {
  return v === "gemini" ? "gemini" : "claude";
}

const NOTA_GEMINI =
  "[Preferencia del dueño: Gemini primero. Lo barato (borradores largos, resúmenes, traducciones, ideas, segunda opinión) mandalo a consultar_gemini y revisá vos el resultado antes de usarlo. Lo de criterio (código importante, decisiones, textos finales) lo hacés vos.]";

/** Texto que se manda al agente, con la preferencia adelante cuando es «Gemini primero». */
export function textoConPreferencia(texto: string, preferencia: PreferenciaIA): string {
  return preferencia === "gemini" ? `${NOTA_GEMINI}\n\n${texto}` : texto;
}

// ---------------------------------------------------------------------------
// Validaciones de pedidos
// ---------------------------------------------------------------------------

export const MAX_MENSAJE = 20_000;

export function validarMensaje(v: unknown): Resultado<string> {
  const texto = typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : "";
  if (!texto) return { ok: false, error: "Escribí qué querés que haga." };
  if (texto.length > MAX_MENSAJE) return { ok: false, error: `El mensaje es muy largo (máximo ${MAX_MENSAJE} caracteres).` };
  return { ok: true, valor: texto };
}

/** Título automático de una sesión (primeras palabras del pedido, tapado). */
export function tituloDeSesion(texto: string): string {
  const t = taparTexto(texto).replace(/\s+/g, " ").trim();
  if (!t) return "Sesión nueva";
  return t.length > 60 ? `${t.slice(0, 57)}…` : t;
}
