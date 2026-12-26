/**
 * Salidas de la empresa (11/12; 12/12, independiente). Pedido del dueño del 12/12: «tienen que si o si ser
 * independientes, tomar decisiones por ellos mismos, que hayan auditores… que funcione solo no que me esten
 * esperando a mi».
 *
 * Tres clases de acciones:
 *  1. Internas (`ACCIONES_SIN_BOTON`): leer, trabajar en borrador, proponer en una rama aparte, votar y
 *     entregar al comité. La empresa las hace sola.
 *  2. Con auditoría y arnés (`ACCIONES_CON_AUDITORIA`): lo que antes pedía el botón del dueño. Ahora lo
 *     aprueba el comité de auditoría (calidad, riesgo y marca; dos de tres; nunca vota quien produjo) y lo
 *     ejecuta la mano que corresponde (manos.ts), adentro del arnés (`arnes.ts`). Publicar código va solo por
 *     el agente del panel, con rama, 5 controles y respaldo de main. Cada ejecución guarda cómo deshacerse.
 *  3. Solo del dueño (`ACCIONES_SOLO_DUENO`): gastar fuera de tope, publicidad paga, borrar, tocar la bio o el botón de los
 *     perfiles de redes y las claves. La empresa nunca las intenta; el comité no las puede aprobar.
 *
 * Lo desconocido se trata como solo del dueño. Nada se borra: se archiva con motivo.
 *
 * Puro: sin base ni red.
 */
import type { Alcance, Slug } from "@/lib/alcance";
import { RUBRO_IDS } from "@/lib/rubros";
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import { pisoPorId, NOMBRE_TIPO, type RolEmpresa, type TipoTrabajo } from "./organigrama";
import { NOMBRE_FUENTE, type Candidato } from "./fuentes";
import { nombreRubro } from "./director";
import { ACCIONES_CON_ARNES, evaluarAccion, type AccionArnes, type EntradaArnes } from "./arnes";

// --- Qué hace sola, qué pasa por el comité y qué es solo del dueño ---------------------------------

/** Lo interno: leer, trabajar en borrador, proponer en una rama aparte, votar y entregar al comité. */
export const ACCIONES_SIN_BOTON = [
  "leer_panel",
  "anotar_bitacora",
  "poner_en_cola",
  "producir_borrador",
  "revisar_borrador",
  "crear_rama_propuesta",
  "entregar_para_ok",
  "votar_auditoria",
  "entregar_informe",
  "archivar_con_motivo",
] as const;

/**
 * Lo que antes pedía el botón del dueño y desde el 12/12 lo aprueba el comité de auditoría y lo ejecuta una
 * mano adentro del arnés. Publicar, fusionar, migrar y escribir en la base van solo por el agente del panel
 * (rama, 5 controles y respaldo de main); enviar y contactar, solo por las manos de campañas y recontacto;
 * Metricool, solo por la mano de redes.
 */
export const ACCIONES_CON_AUDITORIA = [
  "publicar_en_main",
  "fusionar_rama",
  "aplicar_migracion",
  "escribir_base_produccion",
  "enviar_mensaje",
  "contactar_prospecto",
  "programar_en_metricool",
  ...ACCIONES_CON_ARNES,
] as const;

/** Siempre del dueño, con su botón: la empresa nunca las intenta y el comité no las puede aprobar. */
export const ACCIONES_SOLO_DUENO = ["gastar_fuera_de_tope", "borrar", "tocar_bio_o_boton", "tocar_claves", "publicidad_paga"] as const;

export type AccionEmpresa = (typeof ACCIONES_SIN_BOTON)[number] | (typeof ACCIONES_CON_AUDITORIA)[number] | (typeof ACCIONES_SOLO_DUENO)[number] | AccionArnes;

const incluye = (lista: readonly string[], v: string) => lista.includes(v);

/** ¿Pasa por el comité de auditoría y el arnés? */
export function necesitaAuditoria(accion: string): boolean {
  return incluye(ACCIONES_CON_AUDITORIA, accion);
}

/** ¿Es solo del dueño? Las listadas y cualquier acción desconocida. */
export function esSoloDelDueno(accion: string): boolean {
  return !incluye(ACCIONES_SIN_BOTON, accion) && !necesitaAuditoria(accion);
}

/** ¿Hace falta el botón del dueño? Solo para lo que es suyo (y lo desconocido). */
export function necesitaBoton(accion: string): boolean {
  return esSoloDelDueno(accion);
}

export class SalidaSinBotonError extends Error {
  constructor(accion: string) {
    super(
      esSoloDelDueno(accion)
        ? `La empresa no puede «${accion}»: eso lo hace solo el dueño con su botón.`
        : `«${accion}» no es un paso interno: pasa por el comité de auditoría y lo ejecuta su mano adentro del arnés.`
    );
    this.name = "SalidaSinBotonError";
  }
}

/** Guardia de los pasos internos: si la acción no es interna (va al comité o es del dueño), corta. */
export function exigirSinBoton(accion: string): void {
  if (!incluye(ACCIONES_SIN_BOTON, accion)) throw new SalidaSinBotonError(accion);
}

export class AuditoriaError extends Error {
  constructor(motivo: string) {
    super(`No se ejecuta: ${motivo}`);
    this.name = "AuditoriaError";
  }
}

/** Guardia de lo que pasa por el comité: nunca lo del dueño, y solo con el comité a favor (2 de 3). */
export function exigirAuditada(accion: string, comite: { resultado: string; motivo: string }): void {
  if (esSoloDelDueno(accion)) throw new AuditoriaError(`«${accion}» es solo del dueño.`);
  if (!necesitaAuditoria(accion)) throw new AuditoriaError(`«${accion}» es interna: no necesita comité.`);
  if (comite.resultado !== "aprobada") throw new AuditoriaError(comite.motivo || "el comité no la aprobó.");
}

export class ArnesError extends Error {
  constructor(motivo: string) {
    super(`El arnés frenó la acción: ${motivo}`);
    this.name = "ArnesError";
  }
}

/** Guardia de las acciones hacia afuera: solo pasan si el arnés las deja. Devuelve el cupo permitido. */
export function exigirArnes(e: EntradaArnes): { cupo: number | null; aviso: string | null } {
  const d = evaluarAccion(e);
  if (!d.permitida) throw new ArnesError(d.motivo);
  return { cupo: d.cupo, aviso: d.aviso };
}

// --- Alcance y rubro ----------------------------------------------------------------------------

/** Rubros separados: una tarea de un rubro solo ve ese rubro; lo de todo el panel no es de ninguno. */
export function alcanceDe(rubro: Slug | null): { alcance: Alcance; rubroId: string | null } {
  return rubro ? { alcance: { tipo: "rubros", rubros: [rubro], modo: "juntos" }, rubroId: RUBRO_IDS[rubro] } : { alcance: { tipo: "panel" }, rubroId: null };
}

// --- Lo que produce cada rol --------------------------------------------------------------------

export interface Produccion {
  resumen: string;
  queCambia: string;
  dondeSeVe: string;
  desarrollo: string;
}

export interface TareaParaPrompt {
  titulo: string;
  detalle: string;
  fuente: Candidato["fuente"];
  referencia: string | null;
  rubro: Slug | null;
  tipo: TipoTrabajo;
  porque: string;
  /** Lo que pidió corregir la revisión anterior, si la hubo. */
  notaRevision?: string | null;
}

const REGLAS = [
  "Reglas que no se rompen:",
  "- Escribís en español rioplatense, con voseo, claro y sin jerga. El dueño es hombre.",
  "- Es un BORRADOR: lo vota el comité de auditoría (calidad, riesgo y marca) y, si lo aprueba, lo ejecuta la mano que corresponde dentro del arnés. Vos no publicás, no enviás, no tocás la base ni producción y no lanzás campañas.",
  "- Nada de datos personales de prospectos (nombres, teléfonos, correos, documentos).",
  "- Cada rubro separado: si la tarea es de un rubro, no mezcles nada de otro.",
  "- No inventes cifras, precios ni promesas: si falta un dato, decilo.",
  "- Nada pago sin autorización de los dueños. No toques la bio ni el botón de los perfiles de redes.",
].join("\n");

function encabezado(t: TareaParaPrompt, rol: RolEmpresa, puestoTarea: string | null): string {
  const piso = pisoPorId(rol.piso)!;
  return [
    `Sos ${rol.oficio} del piso «${piso.nombre}» de la empresa de agentes del panel de captación (un CRM con cuatro rubros: VITA Abogados, Kocos Marketing, Compara Tu Obra Social y Automotores Kocos).`,
    puestoTarea ? `Tu oficio: ${puestoTarea}.` : "",
    `Rubro: ${nombreRubro(t.rubro)}.`,
    "",
    `Tarea: ${t.titulo}`,
    `Viene de: ${NOMBRE_FUENTE[t.fuente]}${t.referencia ? ` (${t.referencia})` : ""}.`,
    `Detalle: ${t.detalle}`,
    `Por qué la eligió el Director: ${t.porque}`,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** Instrucciones para quien produce un texto o un análisis (lo corre Gemini). Pide JSON. */
export function promptProduccion(t: TareaParaPrompt, rol: RolEmpresa, puestoTarea: string | null, contexto: string | null): string {
  return [
    encabezado(t, rol, puestoTarea),
    t.notaRevision ? `\nLa revisión anterior lo devolvió con esta nota (corregilo): ${t.notaRevision}` : "",
    contexto ? `\nContexto del panel (memoria del cerebro, sin datos de personas):\n${contexto}` : "",
    "",
    REGLAS,
    "",
    `Entregá un ${NOMBRE_TIPO[t.tipo].toLowerCase()} concreto y accionable. Si para hacerlo hace falta una decisión o un acceso del dueño, decilo en «resumen».`,
    'Respondé SOLO un JSON con esta forma: {"resumen": "dos o tres líneas", "que_cambia": "qué cambiaría si el dueño lo aprueba", "donde_se_ve": "en qué pantalla, menú o archivo se vería", "desarrollo": "el trabajo completo, en markdown"}',
  ]
    .filter((l) => l !== "")
    .join("\n");
}

export type Veredicto = "aprobada" | "corregida" | "rechazada";

export interface Revision {
  veredicto: Veredicto;
  nota: string;
  /** Solo si la corrigió: la versión corregida. */
  correccion: Produccion | null;
}

/** Instrucciones para quien revisa (otro rol, con la API de Claude). Pide JSON. */
export function promptRevision(t: TareaParaPrompt, revisor: RolEmpresa, productor: RolEmpresa, p: Produccion): string {
  const piso = pisoPorId(revisor.piso)!;
  return [
    `Sos ${revisor.oficio} (${piso.nombre}) y revisás el trabajo de ${productor.oficio} antes de que le llegue al dueño. No lo hiciste vos: miralo con ojo crítico.`,
    `Tarea: ${t.titulo}`,
    `Detalle: ${t.detalle}`,
    `Rubro: ${nombreRubro(t.rubro)}.`,
    "",
    REGLAS,
    "",
    "Trabajo a revisar:",
    JSON.stringify({ resumen: p.resumen, que_cambia: p.queCambia, donde_se_ve: p.dondeSeVe, desarrollo: p.desarrollo }),
    "",
    "Revisá: ¿resuelve lo pedido?, ¿respeta las reglas y el rubro?, ¿inventa cifras?, ¿es claro y accionable?, ¿tiene datos de personas?",
    'Respondé SOLO un JSON: {"veredicto": "aprobada" | "corregida" | "rechazada", "nota": "una o dos líneas: qué viste y qué corregiste", "resumen": "…", "que_cambia": "…", "donde_se_ve": "…", "desarrollo": "…"}.',
    "Con «aprobada» no hace falta repetir los campos. Con «corregida» mandá la versión corregida completa. Con «rechazada» explicá en la nota qué falta para que sirva.",
  ].join("\n");
}

/** Saca el primer objeto JSON de un texto (con o sin cerco de código). */
export function jsonDeTexto(texto: string): Record<string, unknown> | null {
  const limpio = texto.replace(/```(?:json)?/gi, "");
  const desde = limpio.indexOf("{");
  const hasta = limpio.lastIndexOf("}");
  if (desde < 0 || hasta <= desde) return null;
  try {
    const v = JSON.parse(limpio.slice(desde, hasta + 1));
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

function produccionDe(o: Record<string, unknown>): Produccion | null {
  const p = { resumen: str(o.resumen, 600), queCambia: str(o.que_cambia, 600), dondeSeVe: str(o.donde_se_ve, 400), desarrollo: str(o.desarrollo, 12_000) };
  return p.resumen || p.desarrollo ? p : null;
}

/** Lee lo que devolvió quien produce. Si no vino en JSON, el texto entero es el desarrollo. */
export function leerProduccion(texto: string): Produccion | null {
  const o = jsonDeTexto(texto);
  if (o) return produccionDe(o);
  const t = texto.trim();
  if (!t) return null;
  return { resumen: t.slice(0, 280), queCambia: "", dondeSeVe: "", desarrollo: t.slice(0, 12_000) };
}

/** Lee la revisión. Si no se entiende, cuenta como rechazada: nada llega al dueño sin revisar. */
export function leerRevision(texto: string): Revision {
  const o = jsonDeTexto(texto);
  const v = o?.veredicto;
  if (!o || (v !== "aprobada" && v !== "corregida" && v !== "rechazada")) return { veredicto: "rechazada", nota: "No pude leer la revisión: por las dudas no se entrega.", correccion: null };
  const nota = str(o.nota, 600) || (v === "aprobada" ? "Sin observaciones." : "Sin nota.");
  if (v === "corregida") {
    const correccion = produccionDe(o);
    return correccion ? { veredicto: "corregida", nota, correccion } : { veredicto: "rechazada", nota: `${nota} (dijo «corregida» pero no mandó la corrección)`, correccion: null };
  }
  return { veredicto: v, nota, correccion: null };
}

// --- Código: el agente programador del panel ----------------------------------------------------

/** Primer mensaje al agente programador (flujo de Claude Code del panel, en su rama claude-panel/…). */
export function briefCodigo(t: TareaParaPrompt, rol: RolEmpresa): string {
  const piso = pisoPorId(rol.piso)!;
  return [
    `Pedido de la empresa de agentes (${rol.oficio}, piso ${piso.nombre}). Lo eligió el Director; lo revisa otro rol y el dueño decide si se publica.`,
    "",
    `Tarea: ${t.titulo}`,
    `Detalle: ${t.detalle}`,
    `Viene de: ${NOMBRE_FUENTE[t.fuente]}${t.referencia ? ` (${t.referencia})` : ""}.`,
    `Rubro: ${nombreRubro(t.rubro)} (rubros separados: no toques nada de otro).`,
    t.notaRevision ? `La revisión anterior pidió: ${t.notaRevision}` : "",
    "",
    "Cómo:",
    "- Un cambio chico y seguro que resuelva esto, con su prueba unitaria si es una regla de negocio.",
    "- No publiques ni pidas publicar: el dueño lo hace con su botón. No toques migraciones aplicadas, la base, Vercel ni secretos.",
    "- Si no se puede resolver con un cambio chico, no cambies nada y explicá el plan.",
    "- Al terminar, en tres líneas: «Qué cambia», «Dónde se ve» (pantalla o menú) y «Cómo se comprueba».",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

export interface CambiosRama {
  rama: string;
  resumen: string;
  archivos: { ruta: string; estado: string; sumas: number; restas: number; patch?: string | null }[];
}

/** Instrucciones para revisar una propuesta de código (otro rol, con la API de Claude). */
export function promptRevisionCodigo(t: TareaParaPrompt, revisor: RolEmpresa, productor: RolEmpresa, cambios: CambiosRama, textoAgente: string, maxCaracteresDiff = 24_000): string {
  let usados = 0;
  const diffs: string[] = [];
  for (const a of cambios.archivos) {
    const cab = `### ${a.estado} ${a.ruta} (+${a.sumas} −${a.restas})`;
    const cuerpo = (a.patch ?? "").slice(0, Math.max(0, maxCaracteresDiff - usados));
    usados += cuerpo.length;
    diffs.push(cuerpo ? `${cab}\n${cuerpo}` : `${cab}\n(sin diff: ${usados >= maxCaracteresDiff ? "recortado por largo" : "binario o renombrado"})`);
  }
  return [
    `Sos ${revisor.oficio} y revisás la propuesta de código de ${productor.oficio} antes de que la vea el dueño. No la hiciste vos.`,
    `Tarea: ${t.titulo}`,
    `Detalle: ${t.detalle}`,
    `Rama: ${cambios.rama} (${cambios.resumen}).`,
    "",
    "Lo que dijo el agente al terminar:",
    textoAgente.slice(0, 4_000),
    "",
    "Cambios:",
    diffs.join("\n\n"),
    "",
    "Revisá: ¿resuelve la tarea?, ¿rompe algo?, ¿es seguro (rubros separados, sin claves ni datos de personas, toda ruta privada con requireSession)?, ¿tiene prueba si es una regla?, ¿es chico?",
    'Respondé SOLO un JSON: {"veredicto": "aprobada" | "rechazada", "nota": "qué viste, en dos líneas", "resumen": "qué hace el cambio, para el dueño", "que_cambia": "…", "donde_se_ve": "pantalla o menú"}',
  ].join("\n");
}

export interface RevisionCodigo {
  veredicto: "aprobada" | "rechazada";
  nota: string;
  resumen: string;
  queCambia: string;
  dondeSeVe: string;
}

/** Lee la revisión de una propuesta de código. Si no se entiende, cuenta como rechazada. */
export function leerRevisionCodigo(texto: string): RevisionCodigo {
  const o = jsonDeTexto(texto);
  const v = o?.veredicto;
  if (!o || (v !== "aprobada" && v !== "rechazada")) return { veredicto: "rechazada", nota: "No pude leer la revisión del código: por las dudas no se entrega.", resumen: "", queCambia: "", dondeSeVe: "" };
  return { veredicto: v, nota: str(o.nota, 600) || "Sin nota.", resumen: str(o.resumen, 600), queCambia: str(o.que_cambia, 600), dondeSeVe: str(o.donde_se_ve, 400) };
}

// --- Entrega al comité e informe para el dueño --------------------------------------------------------------------

export interface Entrega {
  titulo: string;
  tipo: TipoTrabajo;
  rubro: Slug | null;
  productor: RolEmpresa;
  revisor: RolEmpresa;
  produccion: Produccion;
  revision: Revision;
  porque: string;
  costo: { geminiUsd: number; claudeUsd: number };
  /** Solo código: la rama propuesta y sus enlaces. */
  rama?: { nombre: string; comparacion: string; sesionId: string } | null;
}

const usd = (v: number) => `USD ${v.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")}`;

/** El texto que ve el dueño en la Bandeja (resumen corto, qué cambia, dónde se ve, costo y revisor). */
export function textoEntrega(e: Entrega): string {
  const final = e.revision.correccion ?? e.produccion;
  const piso = pisoPorId(e.productor.piso)!;
  const total = e.costo.geminiUsd + e.costo.claudeUsd;
  return [
    `**Resumen:** ${final.resumen || "(sin resumen)"}`,
    `**Qué cambia:** ${final.queCambia || "Nada hasta que lo apruebe el comité."}`,
    `**Dónde se ve:** ${final.dondeSeVe || "En esta entrega."}`,
    `**Costo:** ${usd(total)} (Gemini ${usd(e.costo.geminiUsd)} · Claude ${usd(e.costo.claudeUsd)})`,
    `**Hizo:** ${e.productor.oficio} (${piso.nombre}) · **Revisó:** ${e.revisor.oficio} — ${e.revision.veredicto === "corregida" ? "corregido" : "aprobado"}: ${e.revision.nota}`,
    `**Por qué:** ${e.porque}`,
    e.rama ? `**Propuesta de código:** rama ${e.rama.nombre}. Si el comité la aprueba, la publica el agente del panel solo después de los 5 controles y con un respaldo de main guardado antes.` : "",
    "",
    "---",
    "",
    final.desarrollo,
    "",
    "_Informe para el dueño: lo vota el comité de auditoría (2 de 3) y, si aprueba, lo ejecuta su mano dentro del arnés. Desde el informe podés deshacerlo._",
  ]
    .filter((l, i, arr) => l !== "" || (arr[i - 1] ?? "") !== "")
    .join("\n")
    .slice(0, 16_000);
}

/** ¿Tiene algo que parezca un dato personal? Si sí, no se entrega (se archiva con motivo). */
export function datoPersonalEnEntrega(e: Entrega): string | null {
  const final = e.revision.correccion ?? e.produccion;
  const tipo = pareceDatoPersonal([final.resumen, final.queCambia, final.dondeSeVe, final.desarrollo].join("\n"));
  return tipo ? `La entrega parece tener un ${tipo === "correo" ? "correo" : "número de teléfono o documento"}: no se entrega.` : null;
}

const pasoRecorrido = (area: string, agente: string, nota: string, at: string, ejecutor: "gemini" | "claude") => ({ area, agente, nota: nota.slice(0, 400), at, ejecutor });

/**
 * La fila de la Bandeja con el informe de la entrega (12/12: ya no espera el OK del dueño; la vota el comité
 * y el estado de la auditoría y la ejecución vive en `oficina_empresa_ejecuciones`). Estado «lista» y sin
 * decisión del dueño. Lo que produjo Gemini queda marcado como repasado por Claude (la revisión).
 */
export function filaInforme(e: Entrega, ahora: Date): Record<string, unknown> {
  exigirSinBoton("entregar_para_ok");
  const { alcance, rubroId } = alcanceDe(e.rubro);
  const piso = pisoPorId(e.productor.piso)!;
  const at = ahora.toISOString();
  const final = e.revision.correccion ?? e.produccion;
  const esCodigo = e.tipo === "codigo";
  const costo = Math.round((e.costo.geminiUsd + e.costo.claudeUsd) * 1_000_000) / 1_000_000;
  return {
    rubro_id: rubroId,
    alcance,
    origen: "oficina",
    estado: "lista",
    decision: null,
    titulo: `Empresa · ${e.titulo}`.slice(0, 120),
    pedido: `La empresa de agentes eligió esta tarea. ${e.porque}`.slice(0, 4_000),
    area: piso.area,
    ruta: [piso.area, "direccion"].filter((a, i, arr) => arr.indexOf(a) === i),
    clase: esCodigo ? "codigo" : e.tipo,
    ejecutor: esCodigo ? "claude" : "gemini",
    repaso: esCodigo ? null : e.revision.veredicto === "corregida" ? "corregida" : "repasada",
    repaso_nota: esCodigo ? null : `Revisó ${e.revisor.oficio} (Claude): ${e.revision.nota}`.slice(0, 600),
    repaso_at: esCodigo ? null : at,
    resultado_gemini: esCodigo ? null : e.produccion.desarrollo.slice(0, 12_000),
    resultado: textoEntrega(e),
    resultado_enlaces: e.rama ? [e.rama.comparacion] : [],
    propuesta_codigo: esCodigo ? { que: final.queCambia || final.resumen, por_que: e.porque, archivos: [], pantalla: final.dondeSeVe, como_se_comprueba: "Mirá la vista previa de Vercel de la rama antes de publicar." } : null,
    costo_usd: costo,
    cerrada_at: at,
    recorrido: [
      pasoRecorrido("direccion", "Empresa · Director", e.porque, at, "claude"),
      pasoRecorrido(piso.area, `Empresa · ${e.productor.oficio}`, esCodigo ? "Propuso el cambio en una rama aparte." : "Hizo el borrador.", at, esCodigo ? "claude" : "gemini"),
      pasoRecorrido("direccion", `Empresa · ${e.revisor.oficio}`, `Revisión: ${e.revision.nota}`, at, "claude"),
    ],
  };
}

/** Nombre anterior (11/12), se mantiene para no romper llamadas viejas. */
export const filaParaTuOk = filaInforme;
