/**
 * La empresa de agentes, lado servidor (11/12).
 *
 *  - `estadoEmpresa()`: lo que ven el tablero y la escena del edificio (nunca lanza).
 *  - `leerConfigEmpresa()` / `guardarConfigEmpresa()`: interruptor y topes.
 *  - `correrTurno()`: un turno del Director. Controla los cupos, junta candidatos, asigna como mucho N,
 *    ejecuta lo que entra en el presupuesto y el tiempo, hace revisar cada entrega por otro rol y la deja
 *    en «Para tu OK». Corta en seco al llegar a un cupo.
 *
 * Todo lo que gasta queda en `oficina_empresa_registro` (y además en el registro de cada proveedor:
 * agent_turn_logs para Gemini, claude_gasto para Claude). Nada sale sin el botón del dueño.
 */
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { createAdminClient } from "@/lib/supabase/admin";
import { contar, exigir, FallaDeBase } from "@/lib/base/resultado";
import { leerSaludCompleta } from "@/lib/salud/completa";
import { contextoParaGemini } from "@/lib/oficina/contexto-servidor";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { gemini } from "@/lib/oficina/servidor";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { llamarGemini } from "@/lib/presupuesto/llamada";
import { chequearTopeClaude, leerConfigPresupuesto, resumenPresupuestoClaude, vaciarCachePresupuestoClaude } from "@/lib/presupuesto/servidor";
import { CONFIG_PRESUPUESTO_POR_DEFECTO, costoEstimadoUsd, inicioDeMesArgentina, tokensDeRespuestaGemini } from "@/lib/presupuesto/reglas";
import { startOfArgentinaDay } from "@/lib/horario";
import { geminiFrenadoPorCredito, marcarSinCreditoIA } from "@/lib/ia/credito-servidor";
import { generarTextoClaude } from "@/lib/ia/motor";
import { hayClaveClaude, mensajeErrorClaude, resolverModeloClaude } from "@/lib/claude/cliente";
import { esfuerzoParaModelo, type Esfuerzo, type OpcionModelo } from "@/lib/claude/modelos";
import { armarMensajesClaude } from "@/lib/claude/mensajes";
import { tokensEstimados } from "@/lib/claude/precios";
import { comparar, crearRama, hayTokenGithub, mensajeErrorGithub, shaDeRama } from "@/lib/github/repo";
import { RAMA_PRINCIPAL, nombreRamaSesion, urlComparacion } from "@/lib/claude-code/ramas";
import { actualizarSesion, crearSesion, guardarMensajeCode } from "@/lib/claude-code/servidor";
import { correrAgenteCode } from "@/lib/claude-code/agente";
import { normalizarArchivosComparacion, resumenCambios } from "@/lib/claude-code/diff";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import { perfilDeRubroId } from "@/lib/bandeja-claude";
import { esTipoTrabajo, puestoDeRol, rolPorId, type TipoTrabajo } from "./organigrama";
import {
  admitirTarea,
  decidirTurno,
  dentroDeHorario,
  estimarTarea,
  evaluarCupo,
  normalizarTopes,
  pausaPorBots,
  proximoLatido,
  sumarGasto,
  tokensSalidaParaTope,
  validarCambioTopes,
  type GastoProveedor,
  type OrigenTurno,
  type PrecioMillon,
  type ProveedorEmpresa,
  type TopesEmpresa,
  HORARIO,
} from "./presupuesto";
import {
  candidatosDeAuditoria,
  candidatosDeErrores,
  candidatosDeMetricas,
  candidatosDeOficina,
  candidatosDePendientes,
  candidatosDeSalud,
  type Candidato,
  type FuenteCandidato,
  type ItemSaludLeido,
} from "./fuentes";
import { maxColaPara, planificar, rangoDeCandidato, type EntradaPlan, type PlanDirector } from "./director";
import { registrarEnAuditoria, turnoDelComite } from "./auditoria-servidor";
import { accionDeEntrega } from "./manos";
import {
  briefCodigo,
  datoPersonalEnEntrega,
  exigirSinBoton,
  filaInforme,
  leerProduccion,
  leerRevision,
  leerRevisionCodigo,
  promptProduccion,
  promptRevision,
  promptRevisionCodigo,
  type Entrega,
  type TareaParaPrompt,
} from "./salidas";
import { armarEstadoEmpresa, estadoEmpresaSinBase, type EstadoEmpresa, type FilaEntrega, type FilaRegistro, type FilaTareaEmpresa, type FilaTurno } from "./tipos";
import { frenosDeLaOficina } from "./frenos";
import { estadoInterruptores } from "./interruptores-servidor";
import { taparClaves, taparClavesProfundo } from "@/lib/seguridad/claves";

export const AVISO_FALTA_MIGRACION_EMPRESA = "Falta aplicar la migración 0705 (la empresa de agentes) en la base. La aplican los dueños.";

/** Tiempo total de un turno (la ruta tiene 300 s) y lo que necesita cada tipo de tarea para arrancar. */
const PLAZO_TURNO_MS = 250_000;
const TIEMPO_MINIMO_MS: Record<TipoTrabajo, number> = { texto: 80_000, analisis: 80_000, codigo: 190_000 };
/** Un turno «corriendo» hace más de esto quedó colgado (la función ya terminó). */
const TURNO_COLGADO_MS = 6 * 60_000;
/** Una tarea en producción o revisión hace más de esto quedó colgada. */
const TAREA_COLGADA_MS = 10 * 60_000;
/** Intentos antes de archivar una tarea que la revisión devuelve. */
const MAX_INTENTOS = 2;
/** Días que una tarea archivada no se vuelve a elegir. */
const DIAS_SIN_REPETIR = 14;

const sinTabla = (e: any) => e?.code === "42P01" || e?.code === "PGRST205" || /does not exist|could not find the table/i.test(String(e?.message ?? ""));
const num = (v: unknown) => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : 0;
  return Number.isFinite(n) ? n : 0;
};
const redondo = (v: number) => Math.round(v * 1_000_000) / 1_000_000;
const db = () => createAdminClient() as any;

// --- Configuración ------------------------------------------------------------------------------

export interface ConfigEmpresa {
  encendida: boolean;
  topes: TopesEmpresa;
  actualizadoAt: string | null;
}

/** null si falta la migración 0705. Lanza ante otros errores. */
export async function leerConfigEmpresa(): Promise<ConfigEmpresa | null> {
  const { data, error } = await db().from("oficina_empresa_config").select("*").eq("id", 1).maybeSingle();
  if (error) {
    if (sinTabla(error)) return null;
    throw new Error(`No se pudo leer la configuración de la empresa: ${error.message}`);
  }
  return { encendida: !!data?.encendida, topes: normalizarTopes(data ?? {}), actualizadoAt: data?.updated_at ?? null };
}

export type CambioConfig = { ok: true; config: ConfigEmpresa } | { ok: false; status: number; error: string };

/** Interruptor y topes desde el panel. Queda en la Bitácora quién y qué cambió. */
export async function guardarConfigEmpresa(cuerpo: unknown, quien: string): Promise<CambioConfig> {
  const actual = await leerConfigEmpresa();
  if (!actual) return { ok: false, status: 503, error: AVISO_FALTA_MIGRACION_EMPRESA };
  const o = cuerpo && typeof cuerpo === "object" ? (cuerpo as Record<string, unknown>) : {};
  const cambios: Record<string, unknown> = {};
  const notas: string[] = [];
  if (o.encendida !== undefined) {
    if (typeof o.encendida !== "boolean") return { ok: false, status: 400, error: "El interruptor tiene que ser prendido o apagado." };
    if (o.encendida !== actual.encendida) {
      cambios.encendida = o.encendida;
      notas.push(o.encendida ? `Encendiste la empresa: trabaja sola ${HORARIO.texto.toLowerCase()}.` : "Apagaste la empresa: los agentes no trabajan solos. Las campañas y los recontactos automáticos siguen.");
    }
  }
  if (o.topes !== undefined) {
    const v = validarCambioTopes(o.topes, actual.topes);
    if (!v.ok) return { ok: false, status: 400, error: v.error };
    const t = v.topes;
    cambios.gemini_mensual_usd = t.geminiMensualUsd;
    cambios.claude_mensual_usd = t.claudeMensualUsd;
    cambios.tope_tarea_usd = t.topeTareaUsd;
    cambios.tareas_por_turno = t.tareasPorTurno;
    notas.push(`Topes: Gemini USD ${t.geminiMensualUsd}/mes, Claude USD ${t.claudeMensualUsd}/mes, USD ${t.topeTareaUsd} por tarea y ${t.tareasPorTurno} tareas por turno.`);
  }
  if (Object.keys(cambios).length === 0) return { ok: true, config: actual };
  const { error } = await db()
    .from("oficina_empresa_config")
    .update({ ...cambios, actualizado_por: quien.slice(0, 80), updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) return { ok: false, status: 500, error: "No se pudo guardar la configuración." };
  await anotar({ tipo: "config", texto: notas.join(" ") });
  const nueva = await leerConfigEmpresa();
  return { ok: true, config: nueva ?? actual };
}

// --- Registro y gasto ---------------------------------------------------------------------------

/** Anota en la Bitácora (y en el libro de gastos si tiene costo). Nunca lanza. */
async function anotar(r: { tipo: string; texto: string; proveedor?: ProveedorEmpresa | null; costoUsd?: number; tareaId?: string | null; turnoId?: string | null }): Promise<void> {
  try {
    const costo = redondo(Math.max(0, r.costoUsd ?? 0));
    const { error } = await db()
      .from("oficina_empresa_registro")
      // 12/12: las claves nunca quedan guardadas en texto (ORDENES 12).
      .insert({ tipo: r.tipo, texto: taparClaves(r.texto).slice(0, 1200) || "—", proveedor: r.proveedor ?? null, costo_usd: costo, tarea_id: r.tareaId ?? null, turno_id: r.turnoId ?? null });
    if (error) console.error("[oficina/empresa] No se pudo anotar en el registro:", error.message, { tipo: r.tipo, costo });
    // Orden 22: cada entrega de la empresa también queda en la bitácora común del Cerebro.
    if (r.tipo === "entrega") anotarAlTerminar({ pieza: "empresa", rol: "entrega", queHizo: r.texto, pendiente: "La vota el comité de auditoría; el dueño recibe el informe y puede deshacerla.", referencia: r.tareaId ? `tarea ${r.tareaId}` : null });
  } catch (e) {
    console.error("[oficina/empresa] No se pudo anotar en el registro:", (e as Error)?.message ?? e);
  }
}

/** Para no llenar la Bitácora con el mismo aviso cada media hora. */
async function anotarSiCambio(r: { tipo: string; texto: string; turnoId?: string | null }): Promise<void> {
  const { data } = await db().from("oficina_empresa_registro").select("texto, tipo").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (data && data.texto === r.texto && data.tipo === r.tipo) return;
  await anotar(r);
}

/** Gasto de la empresa (del libro propio) hoy y en el mes, por proveedor. Lanza si no se puede leer. */
async function leerGastoEmpresa(ahora: Date): Promise<{ gemini: GastoProveedor; claude: GastoProveedor }> {
  const { data, error } = await db().rpc("oficina_empresa_gasto", { p_desde_dia: startOfArgentinaDay(ahora).toISOString(), p_desde_mes: inicioDeMesArgentina(ahora).toISOString() });
  if (error) throw new Error(`No se pudo leer el gasto de la empresa: ${error.message}`);
  const out = { gemini: { diaUsd: 0, mesUsd: 0 }, claude: { diaUsd: 0, mesUsd: 0 } };
  for (const f of (data ?? []) as { proveedor: string; dia_usd: unknown; mes_usd: unknown }[]) {
    if (f.proveedor === "gemini" || f.proveedor === "claude") out[f.proveedor] = { diaUsd: num(f.dia_usd), mesUsd: num(f.mes_usd) };
  }
  return out;
}

/**
 * Gasto del mes de la Oficina contra sus topes, para la barra de uso de /claude (12/12). Solo lee lo
 * que ya existe (la misma función del tablero) y nunca lanza: null si falta la migración o falla.
 */
export async function leerUsoOficina(ahora: Date = new Date()): Promise<{ geminiUsd: number; claudeUsd: number; topes: TopesEmpresa } | null> {
  try {
    const config = await leerConfigEmpresa();
    if (!config) return null;
    const g = await leerGastoEmpresa(ahora);
    return { geminiUsd: g.gemini.mesUsd, claudeUsd: g.claude.mesUsd, topes: config.topes };
  } catch {
    return null;
  }
}

/** Gasto de Gemini del mes que no es de la Oficina (bots y resto del panel), en USD. null si no se pudo medir. */
async function leerGeminiNoOficinaUsd(ahora: Date): Promise<number | null> {
  try {
    const [config, r] = await Promise.all([leerConfigPresupuesto().catch(() => CONFIG_PRESUPUESTO_POR_DEFECTO), db().rpc("oficina_empresa_gemini_no_oficina", { p_desde_mes: inicioDeMesArgentina(ahora).toISOString() })]);
    if (r.error) return null;
    const fila = (Array.isArray(r.data) ? r.data[0] : r.data) ?? { tokens_entrada: 0, tokens_salida: 0 };
    return costoEstimadoUsd({ entrada: num(fila.tokens_entrada), salida: num(fila.tokens_salida) }, config);
  } catch {
    return null;
  }
}

// --- Lectura para el tablero y la escena --------------------------------------------------------

const COLUMNAS_TAREA =
  "id, clave, fuente, titulo, detalle, referencia, rubro, piso_id, tipo, gravedad, orden, productor_rol, revisor_rol, porque, presupuesto_usd, tope_usd, estado, gasto_gemini_usd, gasto_claude_usd, intentos, nota_revision, motivo, bandeja_id, code_sesion_id, rama, created_at, updated_at, entregada_at";

/** Estado completo de la empresa. Nunca lanza: si falta la migración, el edificio con todos libres. */
export async function estadoEmpresa(ahora: Date = new Date()): Promise<EstadoEmpresa> {
  // Auditoría ola 1: db() puede lanzar al armar las consultas (por ejemplo, sin la URL de la base) antes de que exista
  // la tanda en paralelo; acá se atrapa y queda el edificio libre, como prometía el contrato.
  try {
    return await leerEstadoEmpresa(ahora);
  } catch (e) {
    console.error("[oficina/empresa] estado:", (e as Error)?.message ?? e);
    return { ...estadoEmpresaSinBase(ahora), sinLeer: true };
  }
}

async function leerEstadoEmpresa(ahora: Date): Promise<EstadoEmpresa> {
  const hace7 = new Date(ahora.getTime() - 7 * 86_400_000).toISOString();
  const avisos: string[] = [];
  // 20/12 (ola 1, velocidad): la configuración se lee en la misma tanda que el resto (antes, una espera previa
  // y recién después las cinco lecturas). Si falta la migración, se descarta lo leído y queda el edificio libre.
  let gastoLeido = true;
  let sinLeer = false;
  const [config, gasto, bots, tareas, registro, turno, general, interruptores] = await Promise.all([
    leerConfigEmpresa().catch((e) => {
      console.error("[oficina/empresa] estado:", (e as Error).message);
      sinLeer = true;
      return null;
    }),
    leerGastoEmpresa(ahora).catch(() => {
      gastoLeido = false;
      avisos.push("No pude leer el gasto de la empresa ahora: las cifras de abajo pueden estar en cero.");
      return { gemini: { diaUsd: 0, mesUsd: 0 }, claude: { diaUsd: 0, mesUsd: 0 } };
    }),
    leerGeminiNoOficinaUsd(ahora),
    db().from("oficina_empresa_tareas").select(COLUMNAS_TAREA).or(`estado.in.(en_cola,produciendo,revisando,trabada),updated_at.gte.${hace7}`).order("created_at", { ascending: false }).limit(150),
    db().from("oficina_empresa_registro").select("id, created_at, tipo, texto, proveedor, costo_usd, tarea_id").order("created_at", { ascending: false }).limit(40),
    db().from("oficina_empresa_turnos").select("id, origen, estado, motivo, inicio_at, fin_at, asignadas, entregadas").order("inicio_at", { ascending: false }).limit(1).maybeSingle(),
    resumenPresupuestoClaude(ahora).catch(() => null),
    estadoInterruptores(ahora),
  ]);
  // 25/12: los interruptores se leen aparte. El latido no depende de esta configuración, así que se muestran igual.
  if (!config) return { ...estadoEmpresaSinBase(ahora), sinLeer, interruptores };
  const filas = (tareas.data ?? []) as FilaTareaEmpresa[];
  const ids = filas.filter((t) => t.estado === "entregada" && t.bandeja_id).map((t) => t.bandeja_id!);
  let entregas: FilaEntrega[] = [];
  let sinEntregas = false;
  if (ids.length) {
    const r = await db().from("bandeja_claude").select("id, titulo, estado, decision, costo_usd, cerrada_at").in("id", ids.slice(0, 100));
    // 19/12: si la Bandeja no se pudo leer, la pantalla lo dice; no muestra «sin entregas» como si no hubiera.
    sinEntregas = !!r.error;
    entregas = (r.data ?? []) as FilaEntrega[];
  }
  const estado = armarEstadoEmpresa({
    ahora,
    migracionAplicada: true,
    encendida: config.encendida,
    topes: config.topes,
    dentroDeHorario: dentroDeHorario(ahora),
    proximoLatido: proximoLatido(ahora),
    gasto,
    botsGeminiMesUsd: bots,
    tareas: filas,
    entregas,
    registro: (registro.data ?? []) as FilaRegistro[],
    ultimoTurno: (turno.data ?? null) as FilaTurno | null,
  });
  // 19/12: el último turno y las entregas también avisan (antes una falla se veía como «sin turnos»). Esta
  // función no lanza (la usan la página y el tablero): la falla llega como aviso, nunca como dato vacío callado.
  if (tareas.error || registro.error || turno.error || sinEntregas) avisos.push("No pude leer toda la empresa ahora; probá recargar en un rato.");
  // 25/12: todos los motivos juntos, no solo el primero que frenó el último turno.
  const frenos = frenosDeLaOficina({ encendida: config.encendida, general, gastoLeido, gemini: estado.gasto.gemini, claude: estado.gasto.claude, pausaBots: estado.gasto.pausaBots });
  return { ...estado, frenos, interruptores, avisos: [...avisos, ...estado.avisos] };
}

// --- Fuentes del Director -----------------------------------------------------------------------

function archivosMarkdown(dir: string, base = dir): string[] {
  const salida: string[] = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = path.join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...archivosMarkdown(ruta, base));
    else if (nombre.endsWith(".md")) salida.push(path.relative(base, ruta));
  }
  return salida;
}

function leerAuditorias(): Candidato[] {
  const dir = path.join(process.cwd(), "reviews");
  return archivosMarkdown(dir).flatMap((rel) => candidatosDeAuditoria(rel.split(path.sep).join("/"), readFileSync(path.join(dir, rel), "utf8")));
}

function leerPendientes(): Candidato[] {
  return candidatosDePendientes(readFileSync(path.join(process.cwd(), "cerebro", "08-pendientes-y-plan.md"), "utf8"));
}

async function leerTareasAbiertas(ahora: Date): Promise<Candidato[]> {
  const { data, error } = await db()
    .from("bandeja_claude")
    .select("id, titulo, pedido, clase, rubro_id, estado, ejecutor, origen, created_at")
    .eq("estado", "pendiente")
    .eq("origen", "oficina")
    .is("ejecutor", null)
    .order("created_at", { ascending: true })
    .limit(50);
  if (error) throw new Error(error.message);
  return candidatosDeOficina(
    ((data ?? []) as any[]).map((t) => ({ ...t, rubro: perfilDeRubroId(t.rubro_id), titulo: String(t.titulo ?? ""), pedido: String(t.pedido ?? "") })),
    ahora
  );
}

async function leerMetricas(ahora: Date): Promise<Candidato[]> {
  const hace30 = new Date(ahora.getTime() - 30 * 86_400_000).toISOString();
  const hace14 = new Date(ahora.getTime() - 14 * 86_400_000);
  const hace7 = new Date(ahora.getTime() - 7 * 86_400_000);
  const [aud, form] = await Promise.all([
    db().from("landing_audits").select("id, url, puntaje, problemas, rubro_id, created_at").gte("created_at", hace30).order("created_at", { ascending: false }).limit(100),
    db().from("landing_submissions").select("at, area").gte("at", hace14.toISOString()).limit(5000),
  ]);
  const ultimas = new Map<string, any>();
  for (const a of (aud.data ?? []) as any[]) if (!ultimas.has(a.url)) ultimas.set(a.url, a);
  const auditorias = [...ultimas.values()].map((a) => ({ id: String(a.id), url: String(a.url), puntaje: a.puntaje === null ? null : num(a.puntaje), problemas: Array.isArray(a.problemas) ? a.problemas.length : 0, rubro: perfilDeRubroId(a.rubro_id) }));
  const conteo = new Map<string, { ultimos7: number; previos7: number }>();
  for (const f of (form.data ?? []) as { at: string; area: string | null }[]) {
    const rubro = perfilDeRubroId(AREA_TO_RUBRO_ID[f.area ?? ""] ?? null);
    if (!rubro) continue;
    const c = conteo.get(rubro) ?? { ultimos7: 0, previos7: 0 };
    if (new Date(f.at) >= hace7) c.ultimos7++;
    else c.previos7++;
    conteo.set(rubro, c);
  }
  const semana = startOfArgentinaDay(ahora).toISOString().slice(0, 10);
  return candidatosDeMetricas(auditorias, [...conteo.entries()].map(([rubro, c]) => ({ rubro, ...c, semana })));
}

async function leerErrores(ahora: Date): Promise<Candidato[]> {
  const hace24 = new Date(ahora.getTime() - 86_400_000).toISOString();
  const { data, error } = await db().from("agent_turn_logs").select("uso").eq("resultado", "error").gte("created_at", hace24).limit(2000);
  if (error) throw new Error(error.message);
  const porUso = new Map<string, number>();
  for (const f of (data ?? []) as { uso: string | null }[]) porUso.set(f.uso ?? "sin uso", (porUso.get(f.uso ?? "sin uso") ?? 0) + 1);
  return candidatosDeErrores([...porUso.entries()].map(([uso, errores]) => ({ uso, errores })), startOfArgentinaDay(ahora).toISOString().slice(0, 10));
}

/** Todas las fuentes en paralelo; si una falla, sigue con las demás y lo dice. */
export async function juntarCandidatos(ahora: Date): Promise<{ candidatos: Candidato[]; fallas: string[] }> {
  const fallas: string[] = [];
  const probar = async (nombre: string, f: () => Candidato[] | Promise<Candidato[]>): Promise<Candidato[]> => {
    try {
      return await f();
    } catch (e) {
      fallas.push(nombre);
      console.error(`[oficina/empresa] fuente ${nombre}:`, (e as Error)?.message ?? e);
      return [];
    }
  };
  const partes = await Promise.all([
    probar("auditorías", leerAuditorias),
    probar("pendientes", leerPendientes),
    probar("salud", async () => candidatosDeSalud((await leerSaludCompleta()) as ItemSaludLeido[])),
    probar("tareas de la Oficina", () => leerTareasAbiertas(ahora)),
    probar("métricas", () => leerMetricas(ahora)),
    probar("errores", () => leerErrores(ahora)),
  ]);
  return { candidatos: partes.flat(), fallas };
}

// --- Turno --------------------------------------------------------------------------------------

export interface ResumenTurno {
  corrio: boolean;
  motivo: string;
  turnoId: string | null;
  asignadas: number;
  entregadas: number;
  gastoUsd: { gemini: number; claude: number };
  avisos: string[];
}

const noCorrio = (motivo: string, avisos: string[] = []): ResumenTurno => ({ corrio: false, motivo, turnoId: null, asignadas: 0, entregadas: 0, gastoUsd: { gemini: 0, claude: 0 }, avisos });

interface Contexto {
  turnoId: string;
  topes: TopesEmpresa;
  precios: { gemini: PrecioMillon; claude: PrecioMillon };
  configGemini: { precioEntradaMillon: number; precioSalidaMillon: number };
  modelo: OpcionModelo;
  esfuerzo: Esfuerzo | null;
  limite: number;
  permiteCodigo: boolean;
}

interface ResultadoTarea {
  geminiUsd: number;
  claudeUsd: number;
  entregada: boolean;
  /** Si un tope frenó la llamada: se corta el turno. */
  corte?: string | null;
}

/**
 * Un turno de la empresa. `origen: "cron"` es el latido automático (necesita la empresa encendida y el
 * horario); `"panel"` es el botón «Correr un turno ahora» del dueño (corre igual, con los mismos topes).
 */
/**
 * Quién arma el plan del turno. Por defecto, `planificar` del Director; el latido del Cerebro inyecta el
 * mismo planificador con el voto del directorio para lo grande (12/12). Recibe el costo estimado por tipo.
 */
export type Planificador = (e: EntradaPlan, costos: { porTipo: Record<TipoTrabajo, number>; topeTareaUsd: number }) => PlanDirector;

export interface OpcionesTurno {
  planificador?: Planificador;
  /** Candidatos que agrega el Cerebro (captación) a los que junta la empresa. */
  candidatosExtra?: readonly Candidato[];
  /** Cuándo empezó el pedido (ms): el plazo del turno se cuenta desde ahí, no desde que arranca el turno. */
  inicio?: number;
}

export async function correrTurno(origen: OrigenTurno, ahora: Date = new Date(), opciones: OpcionesTurno = {}): Promise<ResumenTurno> {
  const inicio = opciones.inicio ?? Date.now();
  const config = await leerConfigEmpresa();
  if (!config) return noCorrio(AVISO_FALTA_MIGRACION_EMPRESA);
  const horario = dentroDeHorario(ahora);
  // El latido no anota nada cuando está apagada o fuera de horario (serían 20 líneas por día sin valor).
  if (origen === "cron" && !config.encendida) return noCorrio("La empresa está apagada.");
  if (origen === "cron" && !horario) return noCorrio(`Fuera de horario: la empresa trabaja ${HORARIO.texto.toLowerCase()}.`);

  let gasto: { gemini: GastoProveedor; claude: GastoProveedor };
  try {
    gasto = await leerGastoEmpresa(ahora);
  } catch {
    const motivo = "No pude medir el gasto de la empresa: por las dudas no trabaja.";
    await anotarSiCambio({ tipo: "pausa", texto: motivo });
    return noCorrio(motivo);
  }
  const topes = config.topes;
  let gemini = evaluarCupo("gemini", gasto.gemini, topes);
  let claude = evaluarCupo("claude", gasto.claude, topes);
  const pausa = pausaPorBots(await leerGeminiNoOficinaUsd(ahora));
  const decision = decidirTurno({ encendida: config.encendida, origen, dentroDeHorario: horario, gemini, claude, pausaBots: pausa });
  for (const a of decision.avisos) await anotarSiCambio({ tipo: "aviso", texto: a });
  if (!decision.corre) {
    await anotarSiCambio({ tipo: pausa.pausada ? "pausa" : "corte", texto: decision.motivo });
    return noCorrio(decision.motivo, decision.avisos);
  }
  if (!hayClaveClaude()) {
    const motivo = "Falta la clave de Claude en Vercel: sin revisión la empresa no trabaja.";
    await anotarSiCambio({ tipo: "pausa", texto: motivo });
    return noCorrio(motivo);
  }
  const hayGemini = decision.usaGemini && !!process.env.GEMINI_API_KEY && !(await geminiFrenadoPorCredito().catch(() => false));
  let modelo: OpcionModelo | null = null;
  try {
    modelo = await resolverModeloClaude(null);
  } catch (e) {
    const motivo = `No pude leer los modelos de Claude (${mensajeErrorClaude(e)}): este turno no corre.`;
    await anotarSiCambio({ tipo: "error", texto: motivo });
    return noCorrio(motivo);
  }
  if (!modelo) return noCorrio("La cuenta de Claude no tiene modelos disponibles.");
  const tope = await chequearTopeClaude();
  if (tope.bloquea) {
    const motivo = `Claude del panel está en pausa: ${tope.motivo}`;
    await anotarSiCambio({ tipo: "pausa", texto: motivo });
    return noCorrio(motivo);
  }

  // Un solo turno a la vez: se cierran los colgados y se abre este.
  const colgado = new Date(Date.now() - TURNO_COLGADO_MS).toISOString();
  // 19/12: si no se pudieron cerrar los colgados, el alta de abajo chocaría con el índice único sin decir
  // por qué: la falla llega al llamador (latido o botón), que la registra.
  exigir(
    await db().from("oficina_empresa_turnos").update({ estado: "error", motivo: "Quedó colgado (la función terminó antes de cerrarlo).", fin_at: new Date().toISOString() }).eq("estado", "corriendo").lt("inicio_at", colgado),
    "cerrar turnos colgados"
  );
  const abierto = await db().from("oficina_empresa_turnos").insert({ origen, estado: "corriendo" }).select("id").single();
  if (abierto.error) return noCorrio(abierto.error.code === "23505" ? "Ya hay un turno corriendo." : "No pude abrir el turno.");
  const turnoId: string = abierto.data.id;

  const configGemini = await leerConfigPresupuesto().catch(() => CONFIG_PRESUPUESTO_POR_DEFECTO);
  const ctx: Contexto = {
    turnoId,
    topes,
    precios: { gemini: { entradaMillon: configGemini.precioEntradaMillon, salidaMillon: configGemini.precioSalidaMillon }, claude: { entradaMillon: modelo.precio.entradaMillon, salidaMillon: modelo.precio.salidaMillon } },
    configGemini,
    modelo,
    esfuerzo: esfuerzoParaModelo(modelo, "medium"),
    limite: inicio + PLAZO_TURNO_MS,
    permiteCodigo: hayTokenGithub(),
  };

  let asignadas = 0;
  let entregadas = 0;
  let gastado = { gemini: 0, claude: 0 };
  let estadoTurno: "terminado" | "cortado" | "error" = "terminado";
  let motivoTurno: string | null = null;
  try {
    await recuperarColgadas();
    asignadas = await turnoDelDirector(ctx, ahora, hayGemini, opciones);

    // Ejecución: como mucho N tareas por turno, en el orden del Director, mientras haya cupo y tiempo.
    const cola = await leerCola();
    for (const t of cola) {
      if (entregadas >= topes.tareasPorTurno) break;
      const tipo = t.tipo as TipoTrabajo;
      if (tipo !== "codigo" && !hayGemini) continue;
      if (tipo === "codigo" && !ctx.permiteCodigo) continue;
      if (ctx.limite - Date.now() < TIEMPO_MINIMO_MS[tipo]) {
        motivoTurno = "Se terminó el tiempo de este turno: lo que falta sigue en el próximo.";
        break;
      }
      const est = estimarTarea(tipo, ctx.precios, Math.min(topes.topeTareaUsd, num(t.tope_usd) || topes.topeTareaUsd));
      const adm = admitirTarea(est, { gemini, claude }, topes.topeTareaUsd);
      if (!adm.ok) {
        if (gemini.estado === "cortado" || claude.estado === "cortado") {
          estadoTurno = "cortado";
          motivoTurno = adm.motivo;
          break;
        }
        await db().from("oficina_empresa_tareas").update({ motivo: `Espera cupo: ${adm.motivo}`.slice(0, 600), updated_at: new Date().toISOString() }).eq("id", t.id).eq("estado", "en_cola");
        continue;
      }
      let r: ResultadoTarea;
      // 19/12: lo que la tarea ya gastó se cuenta aunque después falle la base (si no, el cupo del turno lo pierde).
      const gastoTarea = { geminiUsd: 0, claudeUsd: 0 };
      try {
        r = tipo === "codigo" ? await ejecutarCodigo(t, ctx, est.produccion.usd, gastoTarea) : await ejecutarTexto(t, ctx, gastoTarea);
      } catch (e) {
        const msg = (e as Error)?.message ?? String(e);
        console.error("[oficina/empresa] tarea:", msg);
        // 19/12: un tropiezo de la base antes de gastar nada no traba la tarea (una trabada no se reintenta
        // sola): queda como estaba y la retoma el próximo turno o la recuperación de colgadas.
        if (e instanceof FallaDeBase && gastoTarea.geminiUsd === 0 && gastoTarea.claudeUsd === 0) {
          // La Bandeja ya pudo quedar «en curso» por `adoptar`: se devuelve para que el próximo turno la pueda
          // adoptar de nuevo (si no, la empresa la vería «tomada por otro» y la archivaría). Si esto también
          // falla, solo se registra: recuperarColgadas la suelta cuando la tarea se corte.
          if (t.fuente === "oficina" && t.bandeja_id) {
            try {
              await soltarAdoptada(t.bandeja_id, "La empresa la soltó: falló la base antes de empezar.");
            } catch (e2) {
              console.error("[oficina/empresa] soltar tarea adoptada:", (e2 as Error)?.message ?? String(e2));
            }
          }
          r = { geminiUsd: 0, claudeUsd: 0, entregada: false };
        } else {
          await trabar(t, `Falló: ${msg}`.slice(0, 600), ctx.turnoId);
          r = { geminiUsd: gastoTarea.geminiUsd, claudeUsd: gastoTarea.claudeUsd, entregada: false };
        }
      }
      gastado = { gemini: gastado.gemini + r.geminiUsd, claude: gastado.claude + r.claudeUsd };
      gemini = sumarGasto(gemini, r.geminiUsd, topes);
      claude = sumarGasto(claude, r.claudeUsd, topes);
      if (r.entregada) entregadas++;
      // Corte duro: al llegar a un cupo (o si un tope frenó una llamada), el turno termina acá.
      const cortado = r.corte ?? (gemini.estado === "cortado" ? gemini.motivo : claude.estado === "cortado" ? claude.motivo : null);
      if (cortado) {
        estadoTurno = "cortado";
        motivoTurno = cortado;
        await anotar({ tipo: "corte", texto: `Corte: ${cortado}`, turnoId });
        break;
      }
    }
    // 12/12: el comité de auditoría vota las entregas pendientes con lo que queda de Claude en este turno
    // (sin la migración 0712 no hace nada). Nunca vota quien produjo; 2 de 3.
    if (estadoTurno === "terminado" && claude.estado !== "cortado" && Date.now() < ctx.limite) {
      const comite = await turnoDelComite({
        votar: (prompt, etiqueta, presupuestoUsd) => revisarConClaude(prompt, ctx, presupuestoUsd, etiqueta),
        presupuestoUsd: Math.min(claude.restanteUsd, topes.topeTareaUsd),
        maxEntregas: topes.tareasPorTurno,
        anotar: (texto, costoUsd, tareaId) => anotar({ tipo: "revision", texto, proveedor: costoUsd > 0 ? "claude" : null, costoUsd, tareaId, turnoId }),
      });
      gastado = { gemini: gastado.gemini, claude: gastado.claude + comite.claudeUsd };
      claude = sumarGasto(claude, comite.claudeUsd, topes);
      if (comite.corte) {
        estadoTurno = "cortado";
        motivoTurno = comite.corte;
      }
    }
  } catch (e) {
    estadoTurno = "error";
    motivoTurno = `El turno falló: ${(e as Error)?.message ?? e}`.slice(0, 600);
    console.error("[oficina/empresa] turno:", motivoTurno);
  } finally {
    const cierre = await db()
      .from("oficina_empresa_turnos")
      .update({ estado: estadoTurno, motivo: motivoTurno, asignadas, entregadas, gasto_gemini_usd: redondo(gastado.gemini), gasto_claude_usd: redondo(gastado.claude), fin_at: new Date().toISOString() })
      .eq("id", turnoId);
    vaciarCachePresupuestoClaude();
    // 19/12: un cierre que no se guardó no se da por bueno. Si falla, el turno queda «corriendo» y el próximo
    // lo cierra como colgado al pasar TURNO_COLGADO_MS.
    exigir(cierre, "cerrar el turno");
  }
  const total = gastado.gemini + gastado.claude;
  await anotar({
    tipo: "turno",
    texto: `Turno ${origen === "panel" ? "a pedido" : "automático"}: ${asignadas} asignadas, ${entregadas} entregadas al comité de auditoría, USD ${total.toFixed(4)} gastados.${motivoTurno ? ` ${motivoTurno}` : ""}`,
    turnoId,
  });
  return { corrio: true, motivo: motivoTurno ?? "", turnoId, asignadas, entregadas, gastoUsd: { gemini: redondo(gastado.gemini), claude: redondo(gastado.claude) }, avisos: decision.avisos };
}

/** Las tareas que quedaron en producción o revisión de un turno que se cortó vuelven a la cola (o se traban). */
async function recuperarColgadas(): Promise<void> {
  const limite = new Date(Date.now() - TAREA_COLGADA_MS).toISOString();
  const data = exigir(
    await db().from("oficina_empresa_tareas").select("id, intentos, bandeja_id, fuente").in("estado", ["produciendo", "revisando"]).lt("updated_at", limite).limit(20),
    "leer tareas colgadas"
  );
  for (const t of (data ?? []) as { id: string; intentos: number; bandeja_id: string | null; fuente: string }[]) {
    const vuelve = num(t.intentos) < MAX_INTENTOS;
    exigir(
      await db()
        .from("oficina_empresa_tareas")
        .update({ estado: vuelve ? "en_cola" : "trabada", motivo: vuelve ? "Se cortó en el turno anterior: vuelve a la cola." : "Se cortó dos veces: queda trabada para que la mires.", updated_at: new Date().toISOString() })
        .eq("id", t.id)
        .in("estado", ["produciendo", "revisando"]),
      "devolver o trabar tarea colgada"
    );
    if (t.fuente === "oficina" && t.bandeja_id) await soltarAdoptada(t.bandeja_id, "La empresa la soltó: el turno se cortó.");
  }
}

/** El Director: lee la cola, junta candidatos, planifica y deja las asignaciones con su porqué. */
async function turnoDelDirector(ctx: Contexto, ahora: Date, hayGemini: boolean, opciones: OpcionesTurno = {}): Promise<number> {
  exigirSinBoton("leer_panel");
  // 19/12: la cola llena es un tope; si no se puede contar, no se asigna nada (nunca se toma como 0).
  const enCola = contar(await db().from("oficina_empresa_tareas").select("id", { count: "exact", head: true }).in("estado", ["en_cola", "produciendo", "revisando"]), "contar la cola de la empresa");
  const maxCola = maxColaPara(ctx.topes.tareasPorTurno);
  if (enCola >= maxCola) {
    await anotar({ tipo: "decision", texto: `La cola está llena (${enCola} tareas): este turno no asigno nuevas, sigo con las que hay.`, turnoId: ctx.turnoId });
    return 0;
  }
  const desde = new Date(ahora.getTime() - DIAS_SIN_REPETIR * 86_400_000).toISOString();
  const [vigentes, recientes, { candidatos, fallas }] = await Promise.all([
    db().from("oficina_empresa_tareas").select("clave").is("archivado_at", null).limit(5000),
    db().from("oficina_empresa_tareas").select("clave").gte("archivado_at", desde).limit(5000),
    juntarCandidatos(ahora),
  ]);
  // 19/12: sin estas listas el Director repetiría tareas ya hechas o archivadas: se corta antes de planificar.
  const filasVigentes = exigir(vigentes, "leer claves de tareas vigentes") as { clave: string }[] | null;
  const filasRecientes = exigir(recientes, "leer claves archivadas recientes") as { clave: string }[] | null;
  const yaVistas = new Set<string>([...(filasVigentes ?? []), ...(filasRecientes ?? [])].map((r) => r.clave));
  const entradaPlan: EntradaPlan = { candidatos: [...candidatos, ...(opciones.candidatosExtra ?? [])], yaVistas, n: ctx.topes.tareasPorTurno, enCola, maxCola, permiteCodigo: ctx.permiteCodigo, usaGemini: hayGemini };
  const porTipo = { texto: 0, analisis: 0, codigo: 0 } as Record<TipoTrabajo, number>;
  for (const t of ["texto", "analisis", "codigo"] as const) porTipo[t] = estimarTarea(t, ctx.precios, ctx.topes.topeTareaUsd).totalUsd;
  const plan = opciones.planificador ? opciones.planificador(entradaPlan, { porTipo, topeTareaUsd: ctx.topes.topeTareaUsd }) : planificar(entradaPlan);
  await anotar({ tipo: "decision", texto: `${plan.resumen}${fallas.length ? ` (No pude leer: ${fallas.join(", ")}.)` : ""}`, turnoId: ctx.turnoId });
  exigirSinBoton("poner_en_cola");
  let asignadas = 0;
  for (const a of plan.asignaciones) {
    const est = estimarTarea(a.tipo, ctx.precios, ctx.topes.topeTareaUsd);
    const c = a.candidato;
    const { data, error } = await db()
      .from("oficina_empresa_tareas")
      .insert({
        clave: c.clave.slice(0, 200),
        fuente: c.fuente,
        titulo: taparClaves(c.titulo).slice(0, 160),
        detalle: taparClaves(c.detalle).slice(0, 1500),
        referencia: c.referencia ? taparClaves(c.referencia).slice(0, 300) : null,
        rubro: c.rubro,
        piso_id: c.piso,
        tipo: a.tipo,
        gravedad: c.gravedad,
        orden: Math.min(a.orden, 32_000),
        productor_rol: a.productor.id,
        revisor_rol: a.revisor.id,
        porque: taparClaves(a.porque).slice(0, 1200),
        presupuesto_usd: est.totalUsd,
        tope_usd: ctx.topes.topeTareaUsd,
        estado: "en_cola",
        bandeja_id: c.bandejaId ?? null,
        turno_id: ctx.turnoId,
      })
      .select("id")
      .single();
    if (error) {
      if (error.code !== "23505") console.error("[oficina/empresa] asignar:", error.message);
      continue;
    }
    asignadas++;
    await anotar({ tipo: "asignacion", texto: `${a.porque} Presupuesto estimado: USD ${est.totalUsd.toFixed(4)}.`, tareaId: data.id, turnoId: ctx.turnoId });
  }
  return asignadas;
}

/** La cola en el orden del Director: VITA → Marketing → Coberturas y Autos → panel, gravedad y antigüedad. */
async function leerCola(): Promise<FilaTareaEmpresa[]> {
  const { data, error } = await db().from("oficina_empresa_tareas").select(COLUMNAS_TAREA).eq("estado", "en_cola").order("created_at", { ascending: true }).limit(30);
  if (error) throw new Error(`No pude leer la cola: ${error.message}`);
  return ((data ?? []) as FilaTareaEmpresa[]).sort(
    (a, b) => rangoDeCandidato({ rubro: a.rubro as any, gravedad: a.gravedad as any }) - rangoDeCandidato({ rubro: b.rubro as any, gravedad: b.gravedad as any }) || b.gravedad - a.gravedad || (a.created_at < b.created_at ? -1 : 1)
  );
}

function paraPrompt(t: FilaTareaEmpresa): TareaParaPrompt {
  return {
    titulo: t.titulo,
    detalle: t.detalle ?? "",
    fuente: t.fuente as FuenteCandidato,
    referencia: t.referencia ?? null,
    rubro: (t.rubro as any) ?? null,
    tipo: esTipoTrabajo(t.tipo) ? t.tipo : "analisis",
    porque: t.porque,
    notaRevision: t.nota_revision ?? null,
  };
}

/**
 * Pasa la tarea de `estadoPrevio` a lo que diga `cambios`. `false` solo si no había fila en ese estado (otro la
 * movió); una falla de la base lanza (19/12: antes se leía como «otro la tomó» y el turno seguía a ciegas).
 */
export async function marcar(t: FilaTareaEmpresa, estadoPrevio: string, cambios: Record<string, unknown>): Promise<boolean> {
  const fila = exigir(
    await db()
      .from("oficina_empresa_tareas")
      .update({ ...taparClavesProfundo(cambios), updated_at: new Date().toISOString() })
      .eq("id", t.id)
      .eq("estado", estadoPrevio)
      .select("id")
      .maybeSingle(),
    "marcar tarea"
  );
  return fila !== null && fila !== undefined;
}

async function trabar(t: FilaTareaEmpresa, motivo: string, turnoId: string): Promise<void> {
  // 19/12: si no se pudo trabar, no se anota «quedó trabada» ni se suelta la Bandeja.
  exigir(await db().from("oficina_empresa_tareas").update({ estado: "trabada", motivo: motivo.slice(0, 600), updated_at: new Date().toISOString() }).eq("id", t.id).in("estado", ["en_cola", "produciendo", "revisando"]), "trabar tarea");
  await anotar({ tipo: "error", texto: `«${t.titulo}» quedó trabada: ${motivo}`, tareaId: t.id, turnoId });
  if (t.fuente === "oficina" && t.bandeja_id) await soltarAdoptada(t.bandeja_id, `La empresa no la pudo terminar: ${motivo}`);
}

async function archivar(t: FilaTareaEmpresa, motivo: string, turnoId: string): Promise<void> {
  exigirSinBoton("archivar_con_motivo");
  const ahora = new Date().toISOString();
  exigir(
    await db()
      .from("oficina_empresa_tareas")
      .update({ estado: "archivada", archivado_at: ahora, archivado_motivo: motivo.slice(0, 600), motivo: motivo.slice(0, 600), updated_at: ahora })
      .eq("id", t.id)
      .neq("estado", "archivada"),
    "archivar tarea"
  );
  await anotar({ tipo: "archivo", texto: `Archivé «${t.titulo}»: ${motivo}`, tareaId: t.id, turnoId });
  if (t.fuente === "oficina" && t.bandeja_id) await soltarAdoptada(t.bandeja_id, `La empresa la dejó: ${motivo}`);
}

/** La revisión la devolvió: vuelve a la cola con la nota (o se archiva si ya se intentó dos veces). */
async function devolver(t: FilaTareaEmpresa, nota: string, intentos: number, turnoId: string): Promise<void> {
  if (intentos >= MAX_INTENTOS) {
    await archivar(t, `La revisión la devolvió ${intentos} veces. Última nota: ${nota}`, turnoId);
    return;
  }
  exigir(
    await db().from("oficina_empresa_tareas").update({ estado: "en_cola", nota_revision: taparClaves(nota).slice(0, 800), motivo: "La revisión la devolvió: se rehace en el próximo turno.", updated_at: new Date().toISOString() }).eq("id", t.id).in("estado", ["produciendo", "revisando"]),
    "devolver tarea a la cola"
  );
  await anotar({ tipo: "revision", texto: `La revisión devolvió «${t.titulo}»: ${nota}`, tareaId: t.id, turnoId });
  if (t.fuente === "oficina" && t.bandeja_id) await soltarAdoptada(t.bandeja_id, "La revisión de la empresa la devolvió: se rehace.");
}

// --- Tareas de la Oficina que la empresa adopta -------------------------------------------------

const pasoBandeja = (nota: string, ejecutor: "gemini" | "claude") => ({ area: "direccion", agente: "Empresa · Director", nota: nota.slice(0, 400), at: new Date().toISOString(), ejecutor });

/** Toma una tarea pendiente de la Bandeja (solo si sigue pendiente y nadie la tomó). */
async function adoptar(bandejaId: string, ejecutor: "gemini" | "claude"): Promise<boolean> {
  // 19/12: una falla de la base lanza; `false` queda solo para «la tomó otro», que es lo que se archiva.
  const fila = exigir(await db().from("bandeja_claude").select("id, estado, ejecutor, recorrido, updated_at").eq("id", bandejaId).maybeSingle(), "leer tarea de la Bandeja") as {
    estado: string;
    ejecutor: string | null;
    recorrido: unknown;
    updated_at: string;
  } | null;
  if (!fila || fila.estado !== "pendiente" || fila.ejecutor) return false;
  const recorrido = [...(Array.isArray(fila.recorrido) ? fila.recorrido : []), pasoBandeja("La empresa de agentes tomó esta tarea.", ejecutor)];
  const tomada = exigir(
    await db()
      .from("bandeja_claude")
      .update({ estado: "en_curso", ejecutor, tomada_at: new Date().toISOString(), recorrido })
      .eq("id", bandejaId)
      .eq("estado", "pendiente")
      .eq("updated_at", fila.updated_at)
      .select("id")
      .maybeSingle(),
    "tomar tarea de la Bandeja"
  );
  return tomada !== null && tomada !== undefined;
}

/** Devuelve a «pendiente» una tarea adoptada que la empresa no terminó (nada se pierde). */
async function soltarAdoptada(bandejaId: string, nota: string): Promise<void> {
  // 19/12: si no se puede leer o soltar, lanza: la tarea no puede quedar «en curso» sin dueño en silencio.
  const fila = exigir(await db().from("bandeja_claude").select("id, estado, recorrido, repaso").eq("id", bandejaId).maybeSingle(), "leer tarea adoptada") as {
    estado: string;
    recorrido: unknown;
    repaso: unknown;
  } | null;
  if (!fila || fila.estado !== "en_curso") return;
  const recorrido = [...(Array.isArray(fila.recorrido) ? fila.recorrido : []), pasoBandeja(nota, "claude")];
  // Vuelve como estaba: pendiente y sin ejecutor (si ya tenía un repaso, el ejecutor se deja).
  const cambios: Record<string, unknown> = { estado: "pendiente", recorrido, motivo_espera: null };
  if (!fila.repaso) cambios.ejecutor = null;
  exigir(await db().from("bandeja_claude").update(taparClavesProfundo(cambios)).eq("id", bandejaId).eq("estado", "en_curso"), "soltar tarea adoptada");
}

/** Entrega al comité (informe para el dueño): actualiza la tarea adoptada o crea la fila nueva. Devuelve el id de la Bandeja. */
async function entregar(t: FilaTareaEmpresa, e: Entrega): Promise<string | null> {
  exigirSinBoton("entregar_para_ok");
  // 12/12: lo que escriben los modelos de la Oficina no guarda claves en texto (ORDENES 12).
  const fila = taparClavesProfundo(filaInforme(e, new Date()));
  if (t.fuente === "oficina" && t.bandeja_id) {
    // 19/12: sin leer el recorrido previo no se escribe (se borraría el historial de la tarea).
    const previa = exigir(await db().from("bandeja_claude").select("recorrido").eq("id", t.bandeja_id).maybeSingle(), "leer recorrido de la Bandeja") as { recorrido: unknown } | null;
    // La tarea adoptada conserva su rubro, alcance, título, pedido y ruta: solo se completa la entrega.
    const cambios: Record<string, unknown> = { ...fila };
    for (const k of ["rubro_id", "alcance", "origen", "titulo", "pedido", "area", "ruta"]) delete cambios[k];
    const recorrido = [...(Array.isArray(previa?.recorrido) ? (previa!.recorrido as unknown[]) : []), ...((fila.recorrido as unknown[]) ?? [])];
    // 19/12: la entrega ya gastó Gemini o Claude. Se reintenta una vez; si la base sigue fallando no se da por
    // entregada ni se dice «cambió mientras tanto»: queda en el registro del servidor con los ids y lanza, y el
    // turno traba la tarea con el motivo (no se reencola sola, así no se vuelve a pagar).
    const guardar = () => db().from("bandeja_claude").update({ ...cambios, recorrido }).eq("id", t.bandeja_id).eq("estado", "en_curso").select("id").maybeSingle();
    let r = await guardar();
    if (r.error) r = await guardar();
    if (r.error) {
      console.error(`[oficina/empresa] entrega sin guardar (tarea ${t.id}, Bandeja ${t.bandeja_id}): ${r.error.message ?? "error de la base"}`);
      throw new FallaDeBase("guardar la entrega en la Bandeja", r.error);
    }
    const data = r.data as { id: string } | null;
    if (data?.id) await abrirAuditoria(t, e, data.id);
    return data?.id ?? null;
  }
  const { data, error } = await db().from("bandeja_claude").insert(fila).select("id").single();
  if (error) throw new Error(`No pude dejar la entrega en la Bandeja: ${error.message}`);
  await abrirAuditoria(t, e, data.id);
  return data.id;
}

/** 12/12: toda entrega abre su ejecución «En auditoría» (si la 0712 está aplicada). Nunca corta la entrega. */
async function abrirAuditoria(t: FilaTareaEmpresa, e: Entrega, bandejaId: string): Promise<void> {
  await registrarEnAuditoria({ tareaId: t.id, bandejaId, cargo: e.productor.id, accion: accionDeEntrega(e.tipo), rubro: e.rubro, participantes: [e.productor.id, e.revisor.id] });
}

// --- Texto y análisis: produce Gemini, revisa Claude --------------------------------------------

function textoGemini(r: any): string {
  return ((r?.candidates?.[0]?.content?.parts ?? []) as any[]).map((p) => (typeof p?.text === "string" ? p.text : "")).join("");
}

async function revisarConClaude(prompt: string, ctx: Contexto, presupuestoUsd: number, etiqueta: string): Promise<{ texto: string; costoUsd: number } | { corte: string } | { sinPresupuesto: true }> {
  exigirSinBoton("revisar_borrador");
  vaciarCachePresupuestoClaude();
  const tope = await chequearTopeClaude();
  if (tope.bloquea) return { corte: `Claude del panel está en pausa: ${tope.motivo}` };
  const maxTokens = tokensSalidaParaTope(presupuestoUsd, tokensEstimados(prompt), ctx.precios.claude, 6_000);
  if (maxTokens < 600) return { sinPresupuesto: true };
  const r = await generarTextoClaude({ motor: { modelo: ctx.modelo, esfuerzo: ctx.esfuerzo }, prompt, origen: "oficina", maxTokens, tiempoMaximoMs: 90_000, etiqueta });
  return { texto: r.texto, costoUsd: r.costoUsd };
}

/** Lo que una tarea ya gastó: lo lee el turno si la tarea falla a mitad de camino (19/12). */
type GastoTarea = { geminiUsd: number; claudeUsd: number };

async function ejecutarTexto(t: FilaTareaEmpresa, ctx: Contexto, gasto: GastoTarea = { geminiUsd: 0, claudeUsd: 0 }): Promise<ResultadoTarea> {
  exigirSinBoton("producir_borrador");
  const productor = rolPorId(t.productor_rol);
  const revisor = rolPorId(t.revisor_rol);
  if (!productor || !revisor || productor.id === revisor.id) {
    await trabar(t, "La tarea no tiene un productor y un revisor distintos válidos.", ctx.turnoId);
    return { geminiUsd: 0, claudeUsd: 0, entregada: false };
  }
  if (t.fuente === "oficina" && t.bandeja_id && !(await adoptar(t.bandeja_id, "gemini"))) {
    await archivar(t, "La tomó otro (la Oficina o Claude) antes que la empresa.", ctx.turnoId);
    return { geminiUsd: 0, claudeUsd: 0, entregada: false };
  }
  const intentos = num(t.intentos) + 1;
  if (!(await marcar(t, "en_cola", { estado: "produciendo", tomada_at: new Date().toISOString(), intentos, turno_id: ctx.turnoId, motivo: null }))) return { geminiUsd: 0, claudeUsd: 0, entregada: false };

  const tarea = paraPrompt(t);
  const tope = Math.min(ctx.topes.topeTareaUsd, num(t.tope_usd) || ctx.topes.topeTareaUsd);
  // Corte duro dentro de la tarea: la salida de Gemini se limita a lo que deja libre el tope, reservando la revisión.
  const reservaRevision = estimarTarea(tarea.tipo, ctx.precios, tope).revision.usd;
  const prompt = promptProduccion(tarea, productor, puestoDeRol(productor)?.tarea ?? null, await contextoParaGemini(t.titulo, tarea.detalle, { para: "empresa", rubro: t.rubro }));
  const maxSalida = tokensSalidaParaTope(tope - reservaRevision, tokensEstimados(prompt), ctx.precios.gemini, 8_192);
  if (maxSalida < 512) {
    await trabar(t, `El tope por tarea (USD ${tope}) no alcanza para producir y revisar.`, ctx.turnoId);
    return { geminiUsd: 0, claudeUsd: 0, entregada: false };
  }
  const modeloGemini = identificadorModelo();
  let respuesta: any;
  try {
    const r = await llamarGemini(
      { quien: {}, uso: "oficina", herramientas: ["oficina-empresa", productor.id], tiempoMaximoMs: 90_000, modelo: modeloGemini },
      (senal) => gemini().models.generateContent({ model: modeloGemini, contents: [{ role: "user", parts: [{ text: prompt }] }], config: { abortSignal: senal, responseMimeType: "application/json", maxOutputTokens: maxSalida } })
    );
    if (r.frenada) {
      await marcar(t, "produciendo", { estado: "en_cola", motivo: `Gemini frenado por el tope: ${r.decision.motivo}`.slice(0, 600) });
      if (t.fuente === "oficina" && t.bandeja_id) await soltarAdoptada(t.bandeja_id, "La empresa la soltó: Gemini llegó al tope.");
      return { geminiUsd: 0, claudeUsd: 0, entregada: false, corte: `Gemini llegó al tope del panel: ${r.decision.motivo}` };
    }
    respuesta = r.respuesta;
  } catch (e) {
    await marcarSinCreditoIA(e).catch(() => false);
    await trabar(t, `Gemini no respondió: ${(e as Error)?.message ?? e}`, ctx.turnoId);
    return { geminiUsd: 0, claudeUsd: 0, entregada: false };
  }
  const geminiUsd = costoEstimadoUsd(tokensDeRespuestaGemini(respuesta), ctx.configGemini);
  gasto.geminiUsd = geminiUsd;
  await anotar({ tipo: "produccion", texto: `${productor.oficio} hizo el borrador de «${t.titulo}».`, proveedor: "gemini", costoUsd: geminiUsd, tareaId: t.id, turnoId: ctx.turnoId });
  const produccion = leerProduccion(textoGemini(respuesta));
  if (!produccion) {
    await devolver(t, "Gemini devolvió una respuesta vacía.", intentos, ctx.turnoId);
    await guardarGasto(t, geminiUsd, 0);
    return { geminiUsd, claudeUsd: 0, entregada: false };
  }

  // Revisión: otro rol, con la API de Claude (origen «oficina»).
  await marcar(t, "produciendo", { estado: "revisando", gasto_gemini_usd: geminiUsd });
  const rv = await revisarConClaude(promptRevision(tarea, revisor, productor, produccion), ctx, tope - geminiUsd, "empresa-revision");
  if ("corte" in rv) {
    await marcar(t, "revisando", { estado: "en_cola", motivo: rv.corte.slice(0, 600) });
    if (t.fuente === "oficina" && t.bandeja_id) await soltarAdoptada(t.bandeja_id, "La empresa la soltó: Claude está en pausa.");
    return { geminiUsd, claudeUsd: 0, entregada: false, corte: rv.corte };
  }
  if ("sinPresupuesto" in rv) {
    await trabar(t, "No quedó presupuesto de la tarea para la revisión.", ctx.turnoId);
    return { geminiUsd, claudeUsd: 0, entregada: false };
  }
  const claudeUsd = rv.costoUsd;
  gasto.claudeUsd = claudeUsd;
  await guardarGasto(t, geminiUsd, claudeUsd);
  const revision = leerRevision(rv.texto);
  await anotar({ tipo: "revision", texto: `${revisor.oficio} revisó «${t.titulo}»: ${revision.veredicto}. ${revision.nota}`, proveedor: "claude", costoUsd: claudeUsd, tareaId: t.id, turnoId: ctx.turnoId });
  if (revision.veredicto === "rechazada") {
    await devolver(t, revision.nota, intentos, ctx.turnoId);
    return { geminiUsd, claudeUsd, entregada: false };
  }
  const entrega: Entrega = { titulo: t.titulo, tipo: tarea.tipo, rubro: tarea.rubro, productor, revisor, produccion, revision, porque: t.porque, costo: { geminiUsd, claudeUsd } };
  const personal = datoPersonalEnEntrega(entrega);
  if (personal) {
    await archivar(t, personal, ctx.turnoId);
    return { geminiUsd, claudeUsd, entregada: false };
  }
  const bandejaId = await entregar(t, entrega);
  if (!bandejaId) {
    await trabar(t, "No pude dejar la entrega en la Bandeja (cambió mientras tanto).", ctx.turnoId);
    return { geminiUsd, claudeUsd, entregada: false };
  }
  // 19/12: si la tarea ya no estaba en revisión (otro la movió), no se cuenta como entregada.
  if (!(await marcar(t, "revisando", { estado: "entregada", entregada_at: new Date().toISOString(), bandeja_id: bandejaId, motivo: null }))) {
    await anotar({ tipo: "error", texto: `«${t.titulo}» quedó en la Bandeja, pero la tarea cambió mientras tanto y no la marqué entregada.`, tareaId: t.id, turnoId: ctx.turnoId });
    return { geminiUsd, claudeUsd, entregada: false };
  }
  await anotar({ tipo: "entrega", texto: `«${t.titulo}» quedó en auditoría (USD ${(geminiUsd + claudeUsd).toFixed(4)}).`, tareaId: t.id, turnoId: ctx.turnoId });
  return { geminiUsd, claudeUsd, entregada: true };
}

/**
 * Guarda en la tarea lo que ya se gastó. Nunca lanza (se llama después de pagar): reintenta una vez y, si la
 * base sigue fallando, deja el error con el id y los montos en el registro del servidor (19/12). El gasto
 * igual queda en `oficina_empresa_registro` y en el registro de cada proveedor.
 */
async function guardarGasto(t: FilaTareaEmpresa, geminiUsd: number, claudeUsd: number): Promise<void> {
  const guardar = () => db().from("oficina_empresa_tareas").update({ gasto_gemini_usd: redondo(geminiUsd), gasto_claude_usd: redondo(claudeUsd), updated_at: new Date().toISOString() }).eq("id", t.id);
  let r = await guardar();
  if (r.error) r = await guardar();
  if (r.error) console.error(`[oficina/empresa] gasto sin guardar (tarea ${t.id}, Gemini USD ${redondo(geminiUsd)}, Claude USD ${redondo(claudeUsd)}): ${r.error.message ?? "error de la base"}`);
}

// --- Código: el agente programador del panel propone en su rama; revisa otro rol -----------------

async function ejecutarCodigo(t: FilaTareaEmpresa, ctx: Contexto, presupuestoAgente: number, gasto: GastoTarea = { geminiUsd: 0, claudeUsd: 0 }): Promise<ResultadoTarea> {
  exigirSinBoton("crear_rama_propuesta");
  const productor = rolPorId(t.productor_rol);
  const revisor = rolPorId(t.revisor_rol);
  if (!productor || !revisor || productor.id === revisor.id) {
    await trabar(t, "La tarea no tiene un productor y un revisor distintos válidos.", ctx.turnoId);
    return { geminiUsd: 0, claudeUsd: 0, entregada: false };
  }
  if (t.fuente === "oficina" && t.bandeja_id && !(await adoptar(t.bandeja_id, "claude"))) {
    await archivar(t, "La tomó otro (la Oficina o Claude) antes que la empresa.", ctx.turnoId);
    return { geminiUsd: 0, claudeUsd: 0, entregada: false };
  }
  const intentos = num(t.intentos) + 1;
  if (!(await marcar(t, "en_cola", { estado: "produciendo", tomada_at: new Date().toISOString(), intentos, turno_id: ctx.turnoId, motivo: null }))) return { geminiUsd: 0, claudeUsd: 0, entregada: false };
  vaciarCachePresupuestoClaude();
  const tope = await chequearTopeClaude();
  if (tope.bloquea) {
    await marcar(t, "produciendo", { estado: "en_cola", motivo: `Claude en pausa: ${tope.motivo}`.slice(0, 600) });
    return { geminiUsd: 0, claudeUsd: 0, entregada: false, corte: `Claude del panel está en pausa: ${tope.motivo}` };
  }

  // La sesión y su rama nueva desde main, igual que el botón «Claude Code» del panel.
  const tarea = paraPrompt(t);
  let sesion: { id: string; rama: string };
  try {
    const baseSha = await shaDeRama(RAMA_PRINCIPAL);
    if (!baseSha) throw new Error("No encontré la rama main en GitHub.");
    const rama = nombreRamaSesion(new Date(), randomBytes(4).toString("hex").slice(0, 6));
    const s = await crearSesion({ titulo: `Empresa · ${t.titulo}`.slice(0, 80), rama, baseSha, modelo: ctx.modelo.id, esfuerzo: ctx.esfuerzo });
    if (!(await crearRama(rama, baseSha))) {
      await actualizarSesion(s.id, { estado: "archivada", archivado_at: new Date().toISOString(), archivado_motivo: "No se pudo crear la rama en GitHub" }).catch(() => null);
      throw new Error("La rama ya existía.");
    }
    sesion = { id: s.id, rama };
    // 19/12: la rama ya está en GitHub. Si no se puede guardar en la tarea (se reintenta una vez), no se sigue
    // gastando en una rama que después no se encuentra: queda en el registro y la tarea se traba con el motivo.
    const guardarRama = () => db().from("oficina_empresa_tareas").update({ rama, code_sesion_id: s.id, updated_at: new Date().toISOString() }).eq("id", t.id);
    let g = await guardarRama();
    if (g.error) g = await guardarRama();
    if (g.error) {
      console.error(`[oficina/empresa] rama sin guardar (tarea ${t.id}, rama ${rama}, sesión ${s.id}): ${g.error.message ?? "error de la base"}`);
      throw new Error(`la rama ${rama} (sesión ${s.id}) quedó creada pero no pude guardarla en la tarea: ${g.error.message ?? "error de la base"}`);
    }
  } catch (e) {
    await trabar(t, `No pude abrir la rama: ${(e as any)?.name === "ErrorGithub" ? mensajeErrorGithub(e) : (e as Error)?.message ?? e}`, ctx.turnoId);
    return { geminiUsd: 0, claudeUsd: 0, entregada: false };
  }

  const brief = briefCodigo(tarea, productor);
  await guardarMensajeCode({ sesionId: sesion.id, rol: "usuario", texto: brief });
  const restante = ctx.limite - Date.now();
  const r = await correrAgenteCode({
    sesion,
    modelo: ctx.modelo,
    esfuerzo: ctx.esfuerzo,
    mensajes: armarMensajesClaude([{ rol: "usuario", texto: brief }]),
    inicio: Date.now(),
    plazoMs: Math.max(30_000, Math.min(150_000, restante - 60_000)),
    maxPasos: 15,
    topeUsd: presupuestoAgente,
    contexto: await contextoParaGemini(t.titulo, t.detalle ?? "", { para: "empresa", rubro: t.rubro }),
  });
  const textoAgente = r.textos.join("\n\n");
  await guardarMensajeCode({ sesionId: sesion.id, rol: "claude", texto: textoAgente || r.aviso || "", herramientas: r.usadas, modelo: ctx.modelo.id, esfuerzo: ctx.esfuerzo, estado: r.estado, tokensEntrada: r.total.entrada + r.total.cacheEscritura + r.total.cacheLectura, tokensSalida: r.total.salida, costoUsd: r.costoUsd, error: r.error });
  await actualizarSesion(sesion.id, {}).catch(() => null);
  let claudeUsd = r.costoUsd;
  gasto.claudeUsd = claudeUsd;
  await anotar({ tipo: "produccion", texto: `${productor.oficio} propuso el cambio de «${t.titulo}» en la rama ${sesion.rama}.${r.aviso ? ` ${r.aviso}` : ""}`, proveedor: "claude", costoUsd: claudeUsd, tareaId: t.id, turnoId: ctx.turnoId });
  await guardarGasto(t, 0, claudeUsd);
  const cerrarSesion = (motivo: string) => actualizarSesion(sesion.id, { estado: "archivada", archivado_at: new Date().toISOString(), archivado_motivo: motivo.slice(0, 300) }).catch(() => null);
  if (r.estado === "error") {
    await cerrarSesion("La empresa la archivó: el agente falló.");
    await trabar(t, `El agente programador falló: ${r.error ?? "error"}`, ctx.turnoId);
    return { geminiUsd: 0, claudeUsd, entregada: false };
  }

  const cmp = await comparar(RAMA_PRINCIPAL, sesion.rama);
  const crudos = (Array.isArray(cmp.archivos) ? cmp.archivos : []) as any[];
  const archivos = normalizarArchivosComparacion(cmp.archivos).map((a) => ({ ruta: a.ruta, estado: a.estado, sumas: a.sumas, restas: a.restas, patch: crudos.find((c) => c?.filename === a.ruta)?.patch ?? null }));
  if (archivos.length === 0) {
    await cerrarSesion("La empresa la archivó: el agente no propuso cambios.");
    await archivar(t, `El agente no propuso cambios. Dijo: ${textoAgente.slice(0, 300) || r.aviso || "nada"}`, ctx.turnoId);
    return { geminiUsd: 0, claudeUsd, entregada: false };
  }

  await marcar(t, "produciendo", { estado: "revisando", gasto_claude_usd: redondo(claudeUsd) });
  const tareaTope = Math.min(ctx.topes.topeTareaUsd, num(t.tope_usd) || ctx.topes.topeTareaUsd);
  const rv = await revisarConClaude(promptRevisionCodigo(tarea, revisor, productor, { rama: sesion.rama, resumen: resumenCambios(normalizarArchivosComparacion(cmp.archivos)), archivos }, textoAgente), ctx, tareaTope - claudeUsd, "empresa-revision-codigo");
  if ("corte" in rv) {
    await marcar(t, "revisando", { estado: "trabada", motivo: `Falta la revisión: ${rv.corte}`.slice(0, 600) });
    return { geminiUsd: 0, claudeUsd, entregada: false, corte: rv.corte };
  }
  if ("sinPresupuesto" in rv) {
    await trabar(t, `El agente usó todo el tope de la tarea y no quedó para la revisión (la rama ${sesion.rama} queda sin entregar).`, ctx.turnoId);
    return { geminiUsd: 0, claudeUsd, entregada: false };
  }
  claudeUsd += rv.costoUsd;
  gasto.claudeUsd = claudeUsd;
  await guardarGasto(t, 0, claudeUsd);
  const revision = leerRevisionCodigo(rv.texto);
  await anotar({ tipo: "revision", texto: `${revisor.oficio} revisó la propuesta de «${t.titulo}»: ${revision.veredicto}. ${revision.nota}`, proveedor: "claude", costoUsd: rv.costoUsd, tareaId: t.id, turnoId: ctx.turnoId });
  if (revision.veredicto === "rechazada") {
    await cerrarSesion(`La revisión de la empresa la rechazó: ${revision.nota}`);
    await archivar(t, `La revisión rechazó la propuesta (la rama ${sesion.rama} queda en GitHub): ${revision.nota}`, ctx.turnoId);
    return { geminiUsd: 0, claudeUsd, entregada: false };
  }
  const lista = archivos.map((a) => `- ${a.estado} \`${a.ruta}\` (+${a.sumas} −${a.restas})`).join("\n");
  const entrega: Entrega = {
    titulo: t.titulo,
    tipo: "codigo",
    rubro: tarea.rubro,
    productor,
    revisor,
    produccion: { resumen: revision.resumen || textoAgente.slice(0, 280), queCambia: revision.queCambia, dondeSeVe: revision.dondeSeVe, desarrollo: `${textoAgente}\n\n**Archivos:**\n${lista}` },
    revision: { veredicto: "aprobada", nota: revision.nota, correccion: null },
    porque: t.porque,
    costo: { geminiUsd: 0, claudeUsd },
    rama: { nombre: sesion.rama, comparacion: urlComparacion(sesion.rama), sesionId: sesion.id },
  };
  const personal = datoPersonalEnEntrega(entrega);
  if (personal) {
    await cerrarSesion(personal);
    await archivar(t, personal, ctx.turnoId);
    return { geminiUsd: 0, claudeUsd, entregada: false };
  }
  const bandejaId = await entregar(t, entrega);
  if (!bandejaId) {
    await trabar(t, "No pude dejar la entrega en la Bandeja (cambió mientras tanto).", ctx.turnoId);
    return { geminiUsd: 0, claudeUsd, entregada: false };
  }
  // 19/12: si la tarea ya no estaba en revisión (otro la movió), no se cuenta como entregada.
  if (!(await marcar(t, "revisando", { estado: "entregada", entregada_at: new Date().toISOString(), bandeja_id: bandejaId, motivo: null }))) {
    await anotar({ tipo: "error", texto: `La propuesta de «${t.titulo}» quedó en la Bandeja (rama ${sesion.rama}), pero la tarea cambió mientras tanto y no la marqué entregada.`, tareaId: t.id, turnoId: ctx.turnoId });
    return { geminiUsd: 0, claudeUsd, entregada: false };
  }
  await anotar({ tipo: "entrega", texto: `La propuesta de código «${t.titulo}» quedó en auditoría (rama ${sesion.rama}, USD ${claudeUsd.toFixed(4)}).`, tareaId: t.id, turnoId: ctx.turnoId });
  return { geminiUsd: 0, claudeUsd, entregada: true };
}

