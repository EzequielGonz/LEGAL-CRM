/**
 * Agente Claude del panel · sesiones de Claude Managed Agents (11/12).
 *
 * Anthropic corre el bucle y presta un contenedor por sesión (bash, archivos,
 * web, skills). Este servidor:
 *  - abre la sesión con el repo montado en la rama de la sesión (el token de
 *    GitHub va en el recurso del repo y en el vault, nunca en el contenedor ni
 *    en la base) y un presupuesto en dólares;
 *  - responde las custom tools (datos del panel, Gemini, SQL de lectura);
 *  - decide los comandos que piden confirmación: lo común pasa solo, lo
 *    delicado espera el botón del dueño y lo prohibido se rechaza;
 *  - anota el costo en claude_gasto (tope de USD 100 por mes, aviso al 80 %).
 */
import { randomBytes } from "node:crypto";
import { claude } from "@/lib/claude/cliente";
import { resumenPresupuestoClaude } from "@/lib/presupuesto/servidor";
import { crearRama, hayTokenGithub, shaDeRama } from "@/lib/github/repo";
import { nombreRamaSesion, RAMA_PRINCIPAL } from "@/lib/claude-code/ramas";
import { actualizarSesion as actualizarSesionCode, crearSesion as crearSesionCode } from "@/lib/claude-code/servidor";
import { RUTA_REPO, URL_REPO, mensajeInicial } from "./definicion";
import { decidirPedido, montoLista, pasoDeEvento, presupuestoSesion, presupuestoSesionUsd, taparTexto, textoConPreferencia, tituloDeSesion, type Clasificacion, type Paso, type PreferenciaIA } from "./reglas";
import { anotarCostoSesion, configLista, crearSesionAgente, leerAccionPorEvento, leerConfig, moverAccion, reclamarAccion, type AccionAgente, type SesionAgente } from "./servidor";
import { ejecutarHerramientaAgente, type SalidaHerramienta } from "./herramientas-servidor";
import { centavosDeMonto } from "./reglas";
import { contextoDelCerebro } from "@/lib/cerebro/nucleo/contexto-servidor";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";

export class ErrorAgente extends Error {
  constructor(
    public readonly status: number,
    mensaje: string
  ) {
    super(mensaje);
    this.name = "ErrorAgente";
  }
}

const ma = () => claude().beta.sessions;

// ---------------------------------------------------------------------------
// Abrir, escribir, interrumpir
// ---------------------------------------------------------------------------

/** ¿Cuánto puede gastar una sesión nueva? Lanza ErrorAgente(402) si no hay presupuesto. */
export async function presupuestoParaSesionNueva(pedidoUsd?: number | null): Promise<{ centavos: number; aviso: string | null }> {
  const r = await resumenPresupuestoClaude();
  const porSesionUsd = presupuestoSesionUsd(pedidoUsd ?? process.env.CLAUDE_AGENTE_USD_SESION);
  const d = presupuestoSesion({ gastoMesUsd: r.mesUsd, mensualUsd: r.mensualUsd, porSesionUsd, medido: r.medido });
  if (d.bloquea) throw new ErrorAgente(402, d.motivo);
  return { centavos: d.centavos, aviso: d.motivo };
}

export async function abrirSesion(p: { texto: string; preferencia: PreferenciaIA; perfil?: string | null; presupuestoUsd?: number | null; continuarDe?: SesionAgente | null }): Promise<{ sesion: SesionAgente; aviso: string | null }> {
  const config = await leerConfig();
  if (!configLista(config)) throw new ErrorAgente(409, "Falta preparar el agente: tocá «Preparar agente».");
  if (!hayTokenGithub()) throw new ErrorAgente(503, "Falta el token de GitHub del panel (GITHUB_TOKEN_PANEL) en Vercel.");
  const { centavos, aviso } = await presupuestoParaSesionNueva(p.presupuestoUsd);

  // 12/12: «pasar a otra sesión desde un botón». Seguir una sesión = misma rama y misma sesión de código,
  // con un agente nuevo y presupuesto nuevo; lo ya subido a la rama no se pierde.
  const previa = p.continuarDe ?? null;
  let rama: string;
  let codeId: string | null;
  let archivarCode = async (_motivo: string): Promise<unknown> => null;
  const titulo = previa ? tituloDeSesion(`Sigue: ${previa.titulo}`) : tituloDeSesion(p.texto);
  if (previa?.rama) {
    rama = previa.rama;
    codeId = previa.code_sesion_id;
  } else {
    const baseSha = await shaDeRama(RAMA_PRINCIPAL);
    if (!baseSha) throw new ErrorAgente(502, "No encontré la rama main en GitHub.");
    rama = nombreRamaSesion(new Date(), randomBytes(4).toString("hex").slice(0, 6));
    const code = await crearSesionCode({ titulo, rama, baseSha, modelo: config.modelo, esfuerzo: null });
    codeId = code.id;
    archivarCode = (motivo: string) => actualizarSesionCode(code.id, { estado: "archivada", archivado_at: new Date().toISOString(), archivado_motivo: motivo }).catch(() => null);
    try {
      if (!(await crearRama(rama, baseSha))) throw new Error("la rama ya existía");
    } catch {
      await archivarCode("No se pudo crear la rama en GitHub");
      throw new ErrorAgente(502, "No pude crear la rama de la sesión en GitHub.");
    }
  }

  let maId: string;
  try {
    const s = await ma().create({
      agent: config.agente_id!,
      environment_id: config.entorno_id!,
      ...(config.vault_id ? { vault_ids: [config.vault_id] } : {}),
      resources: [{ type: "github_repository", url: URL_REPO, authorization_token: process.env.GITHUB_TOKEN_PANEL!.trim(), mount_path: RUTA_REPO, checkout: { type: "branch", name: rama } }],
      budget: { type: "limit", max_list_cost: montoLista(centavos) },
      title: titulo,
      metadata: { panel: "legal-crm", code_sesion_id: codeId ?? "" },
      initial_events: [{ type: "user.message", content: [{ type: "text", text: textoConPreferencia(mensajeInicial({ rama, texto: p.texto, perfil: p.perfil ?? null, nucleo: await contextoDelCerebro({ para: "agente", perfil: p.perfil }), continuaDe: previa ? previa.titulo : null }), p.preferencia) }] }],
    });
    maId = s.id;
  } catch (e) {
    await archivarCode("No se pudo abrir la sesión del agente");
    throw e;
  }
  const sesion = await crearSesionAgente({ ma_sesion_id: maId, code_sesion_id: codeId, titulo, modelo: config.modelo, preferencia: p.preferencia, presupuesto_centavos: centavos });
  anotarAlTerminar({ pieza: "agente", rol: "sesión", rubro: p.perfil ?? null, queHizo: previa ? `Siguió la sesión «${previa.titulo}» en una sesión nueva, en la rama ${rama}.` : `Abrió una sesión del agente Claude en la rama ${rama}.`, referencia: `sesión ${sesion.id}` });
  return { sesion, aviso };
}

export async function enviarMensaje(sesion: SesionAgente, texto: string, preferencia: PreferenciaIA): Promise<void> {
  if (sesion.estado !== "activa") throw new ErrorAgente(409, "Esta sesión está archivada. Abrí una nueva.");
  const r = await resumenPresupuestoClaude();
  if (!r.medido || r.bloquea) throw new ErrorAgente(402, r.motivo || "Se llegó al tope de Claude del mes.");
  if (sesion.presupuesto_centavos > 0 && sesion.costo_centavos >= sesion.presupuesto_centavos) throw new ErrorAgente(402, "Esta sesión llegó a su presupuesto. Abrí una sesión nueva para seguir.");
  await ma().events.send(sesion.ma_sesion_id, { events: [{ type: "user.message", content: [{ type: "text", text: textoConPreferencia(texto, preferencia) }] }] });
}

export async function interrumpir(sesion: SesionAgente): Promise<void> {
  await ma().events.send(sesion.ma_sesion_id, { events: [{ type: "user.interrupt" }] });
}

// ---------------------------------------------------------------------------
// Pasos para la pantalla
// ---------------------------------------------------------------------------

export type PasoUI =
  | Paso
  | { id: string; tipo: "confirmacion"; accionId: string; nombre: string; titulo: string; detalle: string; motivo: string; categoria: Clasificacion["categoria"]; estado: string }
  | { id: string; tipo: "propuesta"; propuesta: SalidaHerramienta["propuestas"][number] }
  | { id: string; tipo: "texto_parcial"; eventoId: string; texto: string };

// ---------------------------------------------------------------------------
// Responder lo que pide el agente
// ---------------------------------------------------------------------------

async function confirmar(sesion: SesionAgente, eventoId: string, permitir: boolean, mensaje?: string) {
  await ma().events.send(sesion.ma_sesion_id, {
    events: [{ type: "user.tool_confirmation", tool_use_id: eventoId, result: permitir ? "allow" : "deny", ...(permitir ? {} : { deny_message: (mensaje ?? "El dueño no lo permitió.").slice(0, 900) }) }],
  });
}

async function responderHerramienta(sesion: SesionAgente, eventoId: string, s: { texto: string; esError: boolean }) {
  await ma().events.send(sesion.ma_sesion_id, { events: [{ type: "user.custom_tool_result", custom_tool_use_id: eventoId, content: [{ type: "text", text: s.texto }], is_error: s.esError }] });
}

const resumenPedido = (nombre: string, entrada: unknown): string => {
  const e = (entrada ?? {}) as Record<string, unknown>;
  if (nombre === "bash") return taparTexto(String(e.command ?? "")).slice(0, 2000);
  return taparTexto(JSON.stringify(e)).slice(0, 2000);
};

function pasoConfirmacion(a: AccionAgente, motivo: string, categoria: Clasificacion["categoria"]): PasoUI {
  return { id: `conf-${a.evento_id}`, tipo: "confirmacion", accionId: a.id, nombre: a.nombre, titulo: a.tipo === "comando" ? "Quiere ejecutar un comando" : `Quiere usar ${a.nombre}`, detalle: a.resumen, motivo, categoria, estado: a.estado };
}

const PLAZO_REINTENTO_MS = 120_000;

/** Ejecuta una custom tool ya reclamada y responde al agente. */
async function correrHerramienta(sesion: SesionAgente, accion: AccionAgente, nombre: string, entrada: unknown, memoria: MemoriaCanal): Promise<PasoUI[]> {
  const r = await ejecutarHerramientaAgente(sesion, nombre, entrada, { nombres: () => memoria.nombres });
  memoria.nombres.push(...r.nombres.slice(0, 200));
  await moverAccion(accion.id, ["ejecutando", "permitida", "error"], "hecha", { resultado: { propuestas: r.propuestas.map((p) => p.id), texto: r.texto.slice(0, 20_000), es_error: r.esError } });
  await responderHerramienta(sesion, accion.evento_id, r);
  return r.propuestas.map((p) => ({ id: `prop-${p.id}`, tipo: "propuesta" as const, propuesta: p }));
}

/** Lo que recuerda un canal abierto (nombres vistos, para que la búsqueda en internet no los use). */
export interface MemoriaCanal {
  nombres: string[];
}

/**
 * Atiende un pedido del agente que espera respuesta (comando con «ask» o
 * custom tool). Idempotente: el id del evento es el candado (dos pestañas no
 * hacen dos veces lo mismo). Devuelve los pasos extra para la pantalla.
 */
export async function atenderPedido(sesion: SesionAgente, ev: any, memoria: MemoriaCanal): Promise<PasoUI[]> {
  const esComando = ev.type === "agent.tool_use";
  const nombre = String(ev.name ?? "");
  const pide = ev.evaluated_permission === "ask";
  if (esComando && !pide) return [];

  // Comandos (y custom tools con «ask»): clasificar; lo delicado espera el botón.
  if (pide) {
    const d = decidirPedido({ tipo: esComando ? "comando" : "herramienta", nombre, entrada: ev.input, ramaSesion: sesion.rama });
    const estadoInicial = d.decision === "permitir" ? "permitida" : d.decision === "bloquear" ? "denegada" : "pendiente";
    const nueva = await reclamarAccion({ sesion_id: sesion.id, evento_id: ev.id, tipo: esComando ? "comando" : "herramienta", nombre, resumen: resumenPedido(nombre, ev.input), motivo: d.motivo, estado: estadoInicial });
    const accion = nueva ?? (await leerAccionPorEvento(ev.id));
    if (!accion) return [];
    if (!nueva) {
      // Ya estaba: si sigue pendiente, se vuelve a mostrar el botón; si se decidió, se reenvía la decisión (idempotente para Anthropic).
      if (accion.estado === "pendiente") return [pasoConfirmacion(accion, accion.motivo ?? d.motivo, d.categoria)];
      return [];
    }
    if (d.decision === "permitir") {
      if (esComando) await confirmar(sesion, ev.id, true);
      else {
        await confirmar(sesion, ev.id, true);
        return correrHerramienta(sesion, accion, nombre, ev.input, memoria);
      }
      return [];
    }
    if (d.decision === "bloquear") {
      await confirmar(sesion, ev.id, false, d.motivo);
      return [{ id: `bloq-${ev.id}`, tipo: "estado", titulo: `Frenado: ${d.motivo}`, error: true }];
    }
    return [pasoConfirmacion(accion, d.motivo, d.categoria)];
  }

  // Custom tool que responde el servidor sin botón (las que cambian algo dejan una propuesta).
  const nueva = await reclamarAccion({ sesion_id: sesion.id, evento_id: ev.id, tipo: "herramienta", nombre, resumen: resumenPedido(nombre, ev.input), motivo: null, estado: "ejecutando" });
  if (nueva) return correrHerramienta(sesion, nueva, nombre, ev.input, memoria);
  const previa = await leerAccionPorEvento(ev.id);
  if (!previa) return [];
  // Quedó colgada (se cortó el servidor a mitad): pasado el plazo, la retoma una sola pestaña.
  if (previa.estado === "ejecutando" && Date.now() - new Date(previa.created_at).getTime() > PLAZO_REINTENTO_MS) {
    if (await moverAccion(previa.id, ["ejecutando"], "error")) return correrHerramienta(sesion, previa, nombre, ev.input, memoria);
  }
  if (previa.estado === "hecha" && previa.resultado && typeof (previa.resultado as any).texto === "string") {
    // Hecha pero quizá no llegó la respuesta: se reenvía (si ya llegó, Anthropic la ignora o responde error, sin efecto).
    await responderHerramienta(sesion, ev.id, { texto: (previa.resultado as any).texto, esError: Boolean((previa.resultado as any).es_error) }).catch(() => null);
  }
  return [];
}

/** El dueño apretó «Permitir» o «No». */
export async function decidirAccion(sesion: SesionAgente, accion: AccionAgente, permitir: boolean, memoria: MemoriaCanal = { nombres: [] }): Promise<PasoUI[]> {
  if (accion.estado !== "pendiente") throw new ErrorAgente(409, "Esa confirmación ya se respondió.");
  if (!(await moverAccion(accion.id, ["pendiente"], permitir ? "permitida" : "denegada"))) throw new ErrorAgente(409, "Esa confirmación ya se respondió.");
  await confirmar(sesion, accion.evento_id, permitir, permitir ? undefined : "El dueño apretó «No». No lo hagas; explicale otra forma o preguntale.");
  if (permitir && accion.tipo === "herramienta") {
    // Custom tool con «ask»: confirmada, la responde el servidor.
    const ev = await ma().events.list(sesion.ma_sesion_id, { types: ["agent.custom_tool_use"], order: "desc", limit: 50 });
    for await (const e of ev) {
      if ((e as any).id === accion.evento_id) return correrHerramienta(sesion, { ...accion, estado: "permitida" }, accion.nombre, (e as any).input, memoria);
    }
  }
  return [];
}

// ---------------------------------------------------------------------------
// Costo
// ---------------------------------------------------------------------------

export async function registrarUso(sesion: SesionAgente, ev: any): Promise<void> {
  const costo = centavosDeMonto(ev?.usage?.list_cost);
  if (costo > 0) await anotarCostoSesion(sesion, costo);
}

/** Pasos de un evento (con lo que pide el agente ya atendido). */
export async function procesarEvento(sesion: SesionAgente, ev: any, memoria: MemoriaCanal, respondido: boolean): Promise<PasoUI[]> {
  const pasos: PasoUI[] = [];
  const paso = pasoDeEvento(ev);
  if (paso) pasos.push(paso);
  if (ev?.type === "session.usage") await registrarUso(sesion, ev);
  if (!respondido && (ev?.type === "agent.custom_tool_use" || (ev?.type === "agent.tool_use" && ev?.evaluated_permission === "ask"))) {
    try {
      pasos.push(...(await atenderPedido(sesion, ev, memoria)));
    } catch (err) {
      console.error("[agente/pedido]", err instanceof Error ? err.message : err);
      pasos.push({ id: `err-${ev.id}`, tipo: "error", titulo: "No pude atender un pedido del agente", detalle: "Se vuelve a intentar al reconectar.", error: true });
    }
  }
  return pasos;
}
