/**
 * Las charlas de Jarvis en la base (plano 02 §3.8, migración 0746), solo en el servidor. Sin la migración contesta
 * «sin_base» y todo sigue como antes: la charla queda en la pestaña.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { esFuncionFaltante, esTablaFaltante } from "@/lib/base/falta-tabla";
import { enlacesSeguros, esIdCharla, propuestasSeguras, sanearAjustes, taparProfundo, taparTexto, tituloDeCharla, type AmbitoCharla } from "@/lib/asistente/charlas";
import { conEstadoActual } from "@/lib/asistente/charlas-servidor";
import { anotarEnCerebro } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { decidirAccionChat, type RespuestaAccionChat } from "@/lib/claude/accion-chat";
import { desempacarHerramientas, empacarHerramientas, type AccionPropuesta } from "@/lib/claude/colaboracion";
import { listarSesionesAgente } from "@/lib/claude/agente/servidor";
import type { Esfuerzo } from "@/lib/claude/modelos";
import { listarChats } from "@/lib/claude/servidor";
import { LIMITE_TURNO_USD } from "@/lib/ia/gasto-turno";
import { rubroDelAlcance, type AlcanceJarvis } from "@/lib/jarvis/alcance";
import type { ObjetoJarvis } from "@/lib/jarvis/contexto";
import { cerrarFicha } from "@/lib/jarvis/ficha";
import { unirLista, type FiltroLista, type ItemLista } from "@/lib/jarvis/lista-unida";
import type { RespuestaTurno } from "@/lib/jarvis/turno";
import { esSlugPerfil } from "@/lib/marca";

export const MAX_TEXTO_JARVIS = 100_000;
const PLAZO_EN_CURSO_MS = 6 * 60_000;
const RECORDAR_SIN_BASE_MS = 10 * 60_000;
const MAX_BYTES_EXTRA = 240_000;

/** El identificador no existe en este negocio. Las rutas contestan 404 sin decir de quién es. */
export class NoEsDeEsteNegocio extends Error {
  constructor() {
    super("No encontré esa charla.");
  }
}

const db = () => createAdminClient() as any;

export const ambitoJarvis = (a: AlcanceJarvis): AmbitoCharla => (a.tipo === "perfil" ? { ambito: "perfil", perfil: a.perfil } : { ambito: "general", perfil: null });

// --- ¿Está la 0746? --------------------------------------------------------

let sinBaseHasta = 0;
export const olvidarSinBase = () => {
  sinBaseHasta = 0;
};
const sinBase = () => Date.now() < sinBaseHasta;

/** ¿El error dice que falta la migración? Si es así, se recuerda un rato para no insistir. */
function faltaLa0746(error: unknown): boolean {
  const codigo = (error as { code?: unknown } | null)?.code;
  if (!esFuncionFaltante(error) && !esTablaFaltante(error) && codigo !== "42703" && codigo !== "PGRST204") return false;
  sinBaseHasta = Date.now() + RECORDAR_SIN_BASE_MS;
  return true;
}

function fallar(error: { code?: string; message: string }): never {
  if (error.code === "P0002") throw new NoEsDeEsteNegocio();
  throw new Error(error.message);
}

// --- Candado para cuando no hay base ---------------------------------------
// Vive en la memoria de este servidor: entre dos servidores no frena nada (la 0746 sí).

const candados = new Map<string, { vence: number; cerrado: boolean; ambito: string; respuesta: RespuestaTurno | null }>();
const claveDeAmbito = (a: AlcanceJarvis) => (a.tipo === "perfil" ? a.perfil : "todos");

function tomarTurno(turnoId: string, seguir: boolean, ambito: string): { nuevo: boolean; respuesta: RespuestaTurno | null } {
  const ahora = Date.now();
  for (const [id, c] of candados) if (c.vence <= ahora) candados.delete(id);
  const c = candados.get(turnoId);
  // «Seguir» vuelve a correr el mismo turno, pero recién cuando el anterior terminó.
  if (c && c.ambito !== ambito) throw new NoEsDeEsteNegocio();
  if (c && !(seguir && c.cerrado)) return { nuevo: false, respuesta: c.respuesta };
  candados.set(turnoId, { vence: ahora + PLAZO_EN_CURSO_MS, cerrado: false, ambito, respuesta: null });
  return { nuevo: true, respuesta: null };
}

// --- Abrir y cerrar un turno ------------------------------------------------

export interface AjustesCharla {
  modelo?: string | null;
  esfuerzo?: Esfuerzo | null;
  estilo?: string | null;
  busquedaWeb?: boolean;
  conexiones?: boolean;
  instrucciones?: string | null;
}

export interface PedidoDeTurno {
  turnoId: string;
  charlaId: string | null;
  alcance: AlcanceJarvis;
  /** Ya comprobado como del negocio por quien llama. */
  objeto: ObjetoJarvis | null;
  mensaje: string;
  objetivo: string;
  restricciones: readonly string[];
  ajustes?: AjustesCharla;
  seguir?: boolean;
  /** «claude:<id>»: la charla vieja que continúa. Solo sin negocio. */
  sigueDe?: string | null;
}

export type TurnoGuardado =
  | { modo: "base"; nuevo: boolean; charlaId: string | null; estado: "en_curso" | "respondido" | "cortado"; respuesta: RespuestaTurno | null }
  /** `nuevo: false`: este servidor ya está con ese turno, o ya lo contestó hace poco y trae la respuesta. */
  | { modo: "sin_base"; nuevo: boolean; respuesta: RespuestaTurno | null };

/** La respuesta guardada, como la vio la pantalla. */
async function aRespuesta(f: any): Promise<RespuestaTurno> {
  const [m] = await conEstadoActual([{ propuestas: (f.propuestas ?? []) as Record<string, unknown>[] }]);
  const x = f.extra ?? {};
  return {
    texto: f.texto,
    propuestas: m.propuestas as unknown as RespuestaTurno["propuestas"],
    borradores: x.borradores ?? [],
    enlaces: f.enlaces ?? [],
    tarjetas: x.tarjetas ?? [],
    pedidos: x.pedidos ?? [],
    modelo: x.modelo ?? null,
    aviso: x.aviso ?? null,
    sinIA: !!x.sinIA,
    leidoA: x.leidoA ?? f.created_at,
    costoUsd: x.costoUsd ?? null,
  };
}

/** `nuevo: true` es la única señal para correr el modelo. */
export async function abrirTurnoGuardado(o: PedidoDeTurno): Promise<TurnoGuardado> {
  if (!esIdCharla(o.turnoId)) throw new Error("Turno no válido.");
  if ((o.charlaId !== null && !esIdCharla(o.charlaId)) || (o.sigueDe && o.alcance.tipo !== "todos")) throw new NoEsDeEsteNegocio();
  const enMemoria = (): TurnoGuardado => ({ modo: "sin_base", ...tomarTurno(o.turnoId, !!o.seguir, claveDeAmbito(o.alcance)) });
  if (sinBase()) return enMemoria();

  const mensaje = taparTexto(o.mensaje.trim()).slice(0, MAX_TEXTO_JARVIS) || "(sin texto)";
  const { data, error } = await db().rpc("jarvis_turno_abrir", {
    p: {
      turnoId: o.turnoId,
      charlaId: o.charlaId,
      ...ambitoJarvis(o.alcance),
      rubroId: rubroDelAlcance(o.alcance),
      titulo: tituloDeCharla([{ rol: "usuario", texto: mensaje }]),
      objetoTipo: o.objeto?.tipo ?? null,
      objetoId: o.objeto?.id ?? null,
      mensaje,
      objetivo: taparTexto(o.objetivo.trim()).slice(0, 4000) || mensaje.slice(0, 4000),
      restricciones: taparProfundo([...o.restricciones]),
      limiteUsd: LIMITE_TURNO_USD.claude,
      ajustes: sanearAjustes(o.ajustes),
      seguir: !!o.seguir,
      sigueDe: o.sigueDe ?? null,
    },
  });
  if (error) {
    if (faltaLa0746(error)) return enMemoria();
    fallar(error);
  }
  return { modo: "base", nuevo: data.nuevo, charlaId: data.charlaId, estado: data.estado, respuesta: data.respuesta ? await aRespuesta(data.respuesta) : null };
}

export interface CierreDeTurno {
  turnoId: string;
  charlaId: string | null;
  alcance: AlcanceJarvis;
  respuesta: RespuestaTurno;
  /** «cortado» o «error» dejan el turno para «Seguir». */
  estado?: "ok" | "cortado" | "error";
  /** Lo mismo que recibe `cerrarTurno`: con esto se cierra la ficha. */
  ficha: Parameters<typeof cerrarFicha>[0];
  anotaciones?: AccionPropuesta[];
  citas?: unknown[];
  contexto?: unknown;
}

export type TurnoCerrado = { modo: "base"; guardada: boolean; charlaId: string; respuesta: RespuestaTurno } | { modo: "sin_base" };

/** Lo que no tiene columna propia. Si no entra, se sacan primero las cosas que solo adornan. */
function armarExtra(o: CierreDeTurno): Record<string, unknown> {
  const r = o.respuesta;
  const extra: Record<string, unknown> = {
    ...taparProfundo({ borradores: r.borradores, tarjetas: r.tarjetas, pedidos: r.pedidos, aviso: r.aviso, citas: o.citas ?? [], anotaciones: o.anotaciones ?? [], contexto: o.contexto ?? null }),
    // Sin tapar: el identificador de un modelo trae fechas que parecen un número largo.
    modelo: r.modelo,
    sinIA: r.sinIA,
    leidoA: r.leidoA,
    costoUsd: r.costoUsd,
    ...(r.pedidos.length ? { conPedidos: true } : {}),
  };
  for (const sobra of ["contexto", "citas", "tarjetas", "borradores"]) {
    if (Buffer.byteLength(JSON.stringify(extra)) <= MAX_BYTES_EXTRA) break;
    delete extra[sobra];
  }
  return extra;
}

export async function cerrarTurnoGuardado(o: CierreDeTurno): Promise<TurnoCerrado> {
  const enMemoria = (): TurnoCerrado => {
    const c = candados.get(o.turnoId);
    if (c) Object.assign(c, { cerrado: true, respuesta: o.respuesta });
    return { modo: "sin_base" };
  };
  if (sinBase()) return enMemoria();
  const r = o.respuesta;
  const { data, error } = await db().rpc("jarvis_turno_cerrar", {
    p: {
      turnoId: o.turnoId,
      charlaId: o.charlaId,
      ...ambitoJarvis(o.alcance),
      rubroId: rubroDelAlcance(o.alcance),
      cierre: cerrarFicha(o.ficha),
      mensaje: {
        texto: taparTexto(r.texto.trim() || r.aviso || "No llegué a contestar.").slice(0, MAX_TEXTO_JARVIS),
        estado: o.estado ?? "ok",
        propuestas: taparProfundo(propuestasSeguras(r.propuestas)),
        enlaces: enlacesSeguros(r.enlaces),
        extra: armarExtra(o),
      },
    },
  });
  if (error) {
    if (faltaLa0746(error)) return enMemoria();
    fallar(error);
  }
  return { modo: "base", guardada: data.guardada, charlaId: data.charlaId, respuesta: await aRespuesta(data.respuesta) };
}

// --- Listar, leer y cambiar -------------------------------------------------

/** La fila si es una charla de Jarvis que se ve desde acá. Sin negocio se ven todas. */
async function filaDeCharla(id: string, perfil: string | null): Promise<any> {
  if (!esIdCharla(id)) throw new NoEsDeEsteNegocio();
  const { data: c, error } = await db().from("asistente_charlas").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  const seVe = c && (perfil ? c.ambito === "perfil" && c.perfil === perfil : c.ambito === "general" || c.ambito === "perfil");
  if (!seVe) throw new NoEsDeEsteNegocio();
  return c;
}

export async function leerCharlaJarvis(id: string, perfil: string | null) {
  const c = await filaDeCharla(id, perfil);
  const { data, error } = await db().from("asistente_charla_mensajes").select("*").eq("charla_id", id).order("id", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  const mensajes = ((data ?? []) as any[])
    .reverse()
    .filter((m) => !m.reemplazado_at)
    .map((m) => ({
      rol: m.rol as "usuario" | "asistente",
      texto: m.texto as string,
      propuestas: (m.propuestas ?? []) as Record<string, unknown>[],
      enlaces: (m.enlaces ?? []) as { href: string; texto: string }[],
      turnoId: (m.turno_id ?? null) as string | null,
      estado: (m.estado ?? "ok") as "ok" | "cortado" | "error",
      extra: (m.extra ?? {}) as Record<string, unknown>,
    }));
  return {
    charla: {
      id: c.id as string,
      perfil: (c.perfil ?? null) as string | null,
      titulo: c.titulo as string,
      actualizada: c.updated_at as string,
      archivada: !!c.archivada_at,
      fijada: !!c.fijada_at,
      objeto: c.objeto_id ? { tipo: c.objeto_tipo, id: c.objeto_id } : null,
      sigueDe: (c.sigue_de ?? null) as string | null,
      ajustes: { modelo: c.modelo ?? null, esfuerzo: c.esfuerzo ?? null, estilo: c.estilo ?? null, busquedaWeb: c.busqueda_web ?? null, conexiones: c.conexiones ?? true, instrucciones: c.instrucciones ?? null },
    },
    mensajes: await conEstadoActual(mensajes),
  };
}

export interface CambiosDeCharla extends AjustesCharla {
  titulo?: string;
  fijar?: boolean;
  /** false la recupera. */
  archivar?: boolean;
}

/** `false` si para eso falta la 0746 (sin ella solo se cambian el título y el archivo). */
export async function cambiarCharla(id: string, perfil: string | null, cambios: unknown): Promise<boolean> {
  await filaDeCharla(id, perfil);
  const x = (cambios ?? {}) as Record<string, unknown>;
  const fila: Record<string, unknown> = sanearAjustes(x);
  if (typeof x.titulo === "string" && x.titulo.trim()) fila.titulo = tituloDeCharla([{ rol: "usuario", texto: taparTexto(x.titulo) }]);
  if (typeof x.archivar === "boolean") fila.archivada_at = x.archivar ? new Date().toISOString() : null;
  if (typeof x.fijar === "boolean") fila.fijada_at = x.fijar ? new Date().toISOString() : null;
  if (!Object.keys(fila).length) throw new Error("Nada para cambiar.");
  const { error } = await db().from("asistente_charlas").update(fila).eq("id", id);
  if (error) {
    if (faltaLa0746(error)) return false;
    throw new Error(error.message);
  }
  return true;
}

export type PedidoDeLista = FiltroLista & { archivadas?: boolean };

async function charlasDeJarvis(o: PedidoDeLista, busqueda: string): Promise<ItemLista[]> {
  let enTexto = new Set<string>();
  if (busqueda) {
    const { data, error } = await db().from("asistente_charla_mensajes").select("charla_id").ilike("texto", `%${busqueda}%`).limit(300);
    if (error) throw new Error(error.message);
    enTexto = new Set(((data ?? []) as any[]).map((m) => String(m.charla_id)).filter(esIdCharla));
  }
  const consulta = async (columnas: string) => {
    let q = db().from("asistente_charlas").select(columnas);
    q = o.perfil ? q.eq("ambito", "perfil").eq("perfil", o.perfil) : q.in("ambito", ["general", "perfil"]);
    q = o.archivadas ? q.not("archivada_at", "is", null) : q.is("archivada_at", null);
    if (busqueda) q = q.or(enTexto.size ? `titulo.ilike.%${busqueda}%,id.in.(${[...enTexto].join(",")})` : `titulo.ilike.%${busqueda}%`);
    return q.order("updated_at", { ascending: false }).limit(200);
  };
  const viejas = "id, perfil, titulo, updated_at";
  let { data, error } = await consulta(sinBase() ? viejas : `${viejas}, fijada_at`);
  if (error && faltaLa0746(error)) ({ data, error } = await consulta(viejas));
  if (error) throw new Error(error.message);
  const conPedidos = new Set<string>();
  if (!sinBase() && data?.length) {
    const r = await db().from("asistente_charla_mensajes").select("charla_id").eq("extra->>conPedidos", "true").in("charla_id", (data as any[]).map((c) => c.id));
    if (r.error && !faltaLa0746(r.error)) throw new Error(r.error.message);
    for (const m of (r.data ?? []) as any[]) conPedidos.add(m.charla_id);
  }
  return ((data ?? []) as any[]).map((c) => ({ id: c.id, origen: "jarvis" as const, perfil: esSlugPerfil(c.perfil) ? c.perfil : null, titulo: c.titulo, actualizada: c.updated_at, fijada: !!c.fijada_at, conPedidos: conPedidos.has(c.id), enElTexto: enTexto.has(c.id) }));
}

/** La lista unida. Dentro de un negocio ni siquiera se leen las de Claude ni los trabajos de código. */
export async function listarHistorial(o: PedidoDeLista): Promise<{ charlas: ItemLista[]; avisos: string[]; sinBase: boolean }> {
  // Fuera lo que en un filtro de la base significa otra cosa.
  const busqueda = (o.busqueda ?? "").replace(/[%_*,()"\\]/g, " ").trim().slice(0, 80);
  const avisos: string[] = [];
  const otra = async (leer: () => Promise<ItemLista[]>, aviso: string) => {
    try {
      return await leer();
    } catch (e) {
      console.error("[jarvis/historial]", (e as Error).message);
      avisos.push(aviso);
      return [];
    }
  };
  const listas = [await charlasDeJarvis(o, busqueda)];
  if (!o.perfil) {
    listas.push(
      ...(await Promise.all([
        otra(async () => (await listarChats(!!o.archivadas, busqueda)).map((c) => ({ id: c.id, origen: "claude" as const, perfil: null, titulo: c.titulo, actualizada: c.updated_at, fijada: !!c.fijado_at, conPedidos: false, enElTexto: !!busqueda })), "No pude traer las charlas de Claude."),
        otra(async () => (await listarSesionesAgente(!!o.archivadas)).map((s) => ({ id: s.id, origen: "codigo" as const, perfil: null, titulo: s.titulo, actualizada: s.updated_at, fijada: false, conPedidos: false })), "No pude traer los trabajos de código."),
      ]))
    );
  }
  return { charlas: unirLista(listas, { ...o, busqueda }), avisos, sinBase: sinBase() };
}

// --- «Anotar» y «Descartar» --------------------------------------------------

/**
 * La anotación sale de lo guardado con la respuesta, nunca del navegador. Repetirla deja una sola (referencia única
 * en la bitácora). `null` si falta la 0746.
 */
export async function decidirAnotacion(
  o: { alcance: AlcanceJarvis; turnoId: string; accionId: string; decision: "hecha" | "descartada" },
  anotar: typeof anotarEnCerebro = anotarEnCerebro
): Promise<RespuestaAccionChat | null> {
  if (!esIdCharla(o.turnoId)) throw new NoEsDeEsteNegocio();
  const { data: fila, error } = await db().from("asistente_charla_mensajes").select("id, charla_id, extra").eq("turno_id", o.turnoId).eq("rol", "asistente").is("reemplazado_at", null).maybeSingle();
  if (error) {
    if (faltaLa0746(error)) return null;
    throw new Error(error.message);
  }
  if (!fila) throw new NoEsDeEsteNegocio();
  const perfil = o.alcance.tipo === "perfil" ? o.alcance.perfil : null;
  const charla = await filaDeCharla(fila.charla_id, perfil);
  const acciones = (fila.extra?.anotaciones ?? []) as AccionPropuesta[];

  return decidirAccionChat(
    { chatId: fila.charla_id, mensajeId: o.turnoId, accionId: o.accionId, decision: o.decision },
    {
      leer: async () => empacarHerramientas([], { modo: "solo", pasos: [], propuesta: null, geminiUsd: 0, acciones }),
      // En un negocio va a ese negocio, diga lo que diga lo guardado.
      anotar: (a) => anotar({ ...a, pieza: "jarvis", rubro: charla.perfil ?? a.rubro, queHizo: a.queHizo.replace("el chat de Claude", "Jarvis") }),
      guardar: async (_c, _m, herramientas) => {
        const anotaciones = desempacarHerramientas(herramientas).colaboracion?.acciones ?? [];
        const r = await db().from("asistente_charla_mensajes").update({ extra: { ...fila.extra, anotaciones } }).eq("id", fila.id);
        if (r.error) throw new Error(r.error.message);
      },
    }
  );
}
