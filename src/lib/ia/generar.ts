/**
 * Un solo camino para hablar con cualquier modelo (planos 01 y 02, 3.9). Solo servidor.
 * `elegirModelo` elige y reserva; `conversar` hace una vuelta; `cerrarReserva` concilia y anota el gasto.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { claude } from "@/lib/claude/cliente";
import { costoBusquedasUsd } from "@/lib/claude/busqueda";
import { costoClaudeUsd } from "@/lib/claude/precios";
import { conectorClaude } from "@/lib/ia/conectores/claude";
import { errorDe, traducirError } from "@/lib/ia/conectores/comun";
import { conectorCompatible, configCompatible } from "@/lib/ia/conectores/compatible";
import { conectorGemini } from "@/lib/ia/conectores/gemini";
import { ErrorConversar, type Conversador, type OpcionElegible, type PedidoConversar, type RespuestaConversar } from "@/lib/ia/conectores/tipos";
import { marcarCreditoIAOk, marcarSinCreditoIA } from "@/lib/ia/credito-servidor";
import { elegirEjecutor, type Necesidad } from "@/lib/ia/elegir-ejecutor";
import { estimarTurnoUsd, LIMITE_TURNO_USD, TopeDeGastoError, VENCE_RESERVA_MS } from "@/lib/ia/gasto-turno";
import type { Nivel } from "@/lib/ia/registro";
import { DEPS_REGISTRO, estadoProveedor, modelosRegistrados, type DepsRegistro, type ModeloRegistrado } from "@/lib/ia/registro-servidor";
import { conciliarGasto, reservarGasto, type Reserva } from "@/lib/ia/reserva-servidor";
import { PLAZOS_JARVIS } from "@/lib/jarvis/sin-ia";
import { anotarGastoClaude, anotarGastoIA } from "@/lib/presupuesto/llamada";
import { COSTO_BUSQUEDA_GOOGLE_USD, type DecisionPresupuesto, type ModoTope } from "@/lib/presupuesto/reglas";
import { chequearTopeGemini } from "@/lib/presupuesto/servidor";

export type OrigenIA = "jarvis" | "oficina" | "cerebro" | "chat";

export interface PedidoElegir {
  uso: "conversacion";
  dificultad: "dato" | "liviana" | "dificil";
  origen: OrigenIA;
  /** Negocio al que se le anota el gasto; null = los cuatro. */
  rubroId: string | null;
  /** Largo del texto que va a entrar, para estimar la reserva. */
  caracteres: number;
  pedidoId?: string | null;
  elegidoAMano: string | null;
  /** Va a recibir datos de personas. */
  leePersonas: boolean;
  /** «Automático» puede salir de Gemini. Falta o false: no, porque gasta de otro crédito y eso lo prende el dueño. */
  otrosProveedores?: boolean;
  /** Identificadores de modelo que ya fallaron en este turno. */
  excluidos: string[];
  restanteMs: number;
}

export type ModeloElegido = { ok: true; opcion: OpcionElegible; reservaId: string | null } | { ok: false; codigo: "falta_activar" | "sin_modelo" | "tope"; motivo: string };

export interface CierreModelo {
  /** La suma de todas las vueltas; null si no se supo. */
  uso: RespuestaConversar["uso"] | null;
  resultado: "ok" | "error" | "cortado";
  latenciaMs: number;
  error?: string | null;
  etiqueta?: string | null;
}

/** Separables para las pruebas: sin base ni red. */
export interface DepsGenerar {
  registro: DepsRegistro;
  ahora: () => Date;
  topeGemini: (rubroId: string | null, ahora: Date, modo: ModoTope) => Promise<DecisionPresupuesto>;
  reservar: typeof reservarGasto;
  conciliar: typeof conciliarGasto;
  anotarGemini: typeof anotarGastoIA;
  anotarClaude: typeof anotarGastoClaude;
  clienteGemini: () => Pick<GoogleGenAI, "models">;
  clienteClaude: () => Pick<Anthropic, "messages">;
  fetch: typeof fetch;
  creditoOk: () => Promise<unknown>;
  sinCredito: () => Promise<unknown>;
}

let gemini: GoogleGenAI | null = null;

const DEPS: DepsGenerar = {
  registro: DEPS_REGISTRO,
  ahora: () => new Date(),
  topeGemini: (rubroId, ahora, modo) => chequearTopeGemini({ rubroId }, ahora, modo),
  reservar: reservarGasto,
  conciliar: conciliarGasto,
  anotarGemini: anotarGastoIA,
  anotarClaude: anotarGastoClaude,
  clienteGemini: () => (gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })),
  clienteClaude: () => claude(),
  fetch: (entrada, init) => fetch(entrada, init),
  creditoOk: () => marcarCreditoIAOk(),
  sinCredito: () => marcarSinCreditoIA({ status: 402 }),
};

/** Tokens de salida que se le suponen a una llamada cortada. */
const SALIDA_DE_CORTADA = 1_000;
const NIVELES: Record<PedidoElegir["dificultad"], Nivel[]> = { dato: [1], liviana: [1], dificil: [3, 2, 1] };
/** Motivos que se arreglan cargando una clave o autorizando: si todos son así, no hay nada activado. */
const SIN_ACTIVAR = new Set(["Falta cargar la clave", "Falta que lo autorices", "Está apagado"]);

function necesidad(o: { nivelMinimo: Nivel; caracteres: number; excluir: string[]; leePersonas: boolean }): Necesidad {
  return { capacidad: "redactar", acceso: "lectura", riesgo: "bajo", costoMaxUsd: Number.MAX_SAFE_INTEGER, tokensEntrada: Math.ceil(o.caracteres / 4), nivelMinimo: o.nivelMinimo, excluir: o.excluir, leePersonas: o.leePersonas };
}

/** Por qué no se puede usar este modelo; null si se puede. */
function motivoDe(m: ModeloRegistrado, ahora: Date, o: { caracteres?: number; excluir?: string[]; leePersonas?: boolean } = {}): string | null {
  const e = elegirEjecutor(necesidad({ nivelMinimo: 0, caracteres: o.caracteres ?? 0, excluir: o.excluir ?? [], leePersonas: o.leePersonas ?? false }), [m.ejecutor], [m.estado], ahora);
  return m.motivoPropio ?? (e.ok ? null : e.descartados[0].motivo);
}

function opcion(m: ModeloRegistrado, motivo: string | null): OpcionElegible {
  return {
    id: m.ejecutor.id,
    nombre: m.nombre,
    proveedor: m.ejecutor.nombre,
    nota: m.nota,
    admite: m.admite,
    leePersonas: m.ejecutor.leePersonas,
    disponible: motivo === null,
    motivo,
    gasto: m.gasto ? { usadoUsd: m.gasto.usadoUsd, topeUsd: m.gasto.topeUsd } : null,
  };
}

export function crearGenerador(deps: DepsGenerar = DEPS) {
  /** Reservas sin cerrar de este servidor: con esto se sabe dónde anotar, y una sola vez. */
  const abiertas = new Map<string, { reserva: Reserva; m: ModeloRegistrado; origen: OrigenIA; rubroId: string | null; caracteres: number; desde: number }>();

  async function opcionesDeModelo(_uso: "conversacion"): Promise<OpcionElegible[]> {
    const ahora = deps.ahora();
    return (await modelosRegistrados(ahora, deps.registro)).map((m) => opcion(m, motivoDe(m, ahora)));
  }

  async function elegirModelo(o: PedidoElegir): Promise<ModeloElegido> {
    if (o.restanteMs < PLAZOS_JARVIS.minimoPorVueltaMs) return { ok: false, codigo: "sin_modelo", motivo: "No queda tiempo para otro intento." };
    const ahora = deps.ahora();
    const modelos = await modelosRegistrados(ahora, deps.registro);
    // El tope de Gemini de siempre (mes y día del negocio), que además decide qué hacer si no se pudo medir.
    const g = modelos.find((m) => m.proveedorId === "gemini" && m.estado.conClave);
    let topeGemini: string | null = null;
    if (g) {
      const tope = await deps.topeGemini(o.rubroId, ahora, o.origen === "jarvis" || o.origen === "chat" ? "en_vivo" : "fondo");
      if (tope.bloquea) g.motivoPropio = topeGemini = tope.motivo || "Se llegó al tope de gasto";
      else g.estado.disponibleUsd ??= g.ejecutor.topeUsdPorPedido;
    }
    const base = { caracteres: o.caracteres, leePersonas: o.leePersonas };
    const motivos = new Map<string, string>();
    const esDeTope = (motivo: string) => motivo === topeGemini || /saldo|tope|límite de este pedido/i.test(motivo);
    const fallo = (lista: string[], motivo?: string): ModeloElegido => {
      const codigo = lista.length > 0 && lista.every((x) => SIN_ACTIVAR.has(x)) ? "falta_activar" : lista.some(esDeTope) ? "tope" : "sin_modelo";
      const texto = motivo ?? (codigo === "falta_activar" ? "Todavía no hay ningún modelo activado." : codigo === "tope" ? "Se llegó al tope de gasto." : "Ahora no hay ningún modelo disponible para esto.");
      return { ok: false, codigo, motivo: texto };
    };
    const reservar = async (m: ModeloRegistrado): Promise<ModeloElegido> => {
      const limite = LIMITE_TURNO_USD[m.proveedorId];
      const reserva = await deps.reservar({ proveedor: m.proveedorId, origen: o.origen, rubroId: o.rubroId, usd: (p) => estimarTurnoUsd(o.caracteres, m.ejecutor.precio ?? p, limite) }, ahora);
      for (const [id, a] of abiertas) if (ahora.getTime() - a.desde > VENCE_RESERVA_MS) abiertas.delete(id);
      abiertas.set(reserva.id, { reserva, m, origen: o.origen, rubroId: o.rubroId, caracteres: o.caracteres, desde: ahora.getTime() });
      return { ok: true, opcion: opcion(m, null), reservaId: reserva.id };
    };

    // Elegido a mano: ese o nada. Nunca se pasa solo a otro más caro.
    if (o.elegidoAMano) {
      const m = modelos.find((x) => x.ejecutor.id === o.elegidoAMano || (x.modelo === "" && o.elegidoAMano!.startsWith(`${x.proveedorId}:`)));
      if (!m) return { ok: false, codigo: "sin_modelo", motivo: "Ese modelo ya no está. Elegí otro." };
      const motivo = motivoDe(m, ahora, { ...base, excluir: o.excluidos });
      if (motivo) return fallo([motivo], motivo);
      try {
        return await reservar(m);
      } catch (e) {
        if (e instanceof TopeDeGastoError) return { ok: false, codigo: "tope", motivo: e.message };
        throw e;
      }
    }

    // Si un proveedor ya falló en este turno, no se prueba otro modelo suyo.
    const caidos = new Set(o.excluidos.map((id) => id.split(":")[0]));
    let candidatos = modelos.filter((m) => m.automatico && !caidos.has(m.proveedorId) && (o.otrosProveedores === true || m.proveedorId === "gemini"));
    for (const m of candidatos) {
      const motivo = motivoDe(m, ahora, base);
      if (motivo) motivos.set(m.ejecutor.id, motivo);
    }
    candidatos = candidatos.filter((m) => !motivos.has(m.ejecutor.id));
    for (const nivelMinimo of NIVELES[o.dificultad]) {
      for (;;) {
        // Lo sencillo lo contesta Gemini, como hasta ahora. Los demás, si están permitidos, entran solo cuando él no puede.
        const deGemini = o.dificultad === "dificil" ? [] : candidatos.filter((m) => m.proveedorId === "gemini");
        const turno = deGemini.length > 0 ? deGemini : candidatos;
        const e = elegirEjecutor(necesidad({ ...base, nivelMinimo, excluir: [] }), turno.map((m) => m.ejecutor), turno.map((m) => m.estado), ahora);
        if (!e.ok) break;
        const m = candidatos.find((x) => x.ejecutor.id === e.ejecutor.id)!;
        try {
          return await reservar(m);
        } catch (err) {
          if (!(err instanceof TopeDeGastoError)) throw err;
          for (const x of candidatos) if (x.proveedorId === m.proveedorId) motivos.set(x.ejecutor.id, err.message);
          candidatos = candidatos.filter((x) => x.proveedorId !== m.proveedorId);
        }
      }
    }
    return fallo([...motivos.values()]);
  }

  async function anotar(a: { m: ModeloRegistrado; origen: OrigenIA; rubroId: string | null; caracteres: number }, r: CierreModelo): Promise<void> {
    const { m } = a;
    // Una llamada cortada no dice cuánto usó, pero pudo cobrarse: se estima. En cero, el tope dejaría de valer.
    const uso = r.uso ?? { entrada: r.resultado === "cortado" ? Math.ceil(a.caracteres / 4) : 0, salida: r.resultado === "cortado" ? SALIDA_DE_CORTADA : 0, busquedas: 0, costoUsd: null };
    const herramientas = [a.origen, ...(r.etiqueta ? [r.etiqueta] : [])];
    if (m.proveedorId === "gemini") {
      await deps.anotarGemini({
        rubroId: a.rubroId,
        uso: a.origen === "oficina" || a.origen === "cerebro" ? a.origen : "analisis",
        herramientas,
        modelo: m.modelo,
        tokens: { entrada: uso.entrada, salida: uso.salida },
        cargoFijoUsd: uso.busquedas * COSTO_BUSQUEDA_GOOGLE_USD,
        latenciaMs: r.latenciaMs,
        resultado: r.resultado === "ok" ? "enviado" : r.resultado === "error" ? "error" : "sin_texto",
        error: r.error,
      });
    } else if (m.proveedorId === "claude" && m.claude) {
      const tokens = { entrada: uso.entrada, salida: uso.salida };
      await deps.anotarClaude({
        origen: a.origen,
        modelo: m.modelo,
        precio: m.claude.precio,
        uso: tokens,
        // La diferencia con el precio de lista son las búsquedas.
        extraUsd: uso.costoUsd === null ? costoBusquedasUsd(uso.busquedas) : Math.max(0, uso.costoUsd - costoClaudeUsd(tokens, m.claude.precio)),
        latenciaMs: r.latenciaMs,
        resultado: r.resultado === "ok" ? "enviado" : r.resultado,
        error: r.error ?? r.etiqueta,
      });
    }
  }

  async function cerrarReserva(reservaId: string | null, r: CierreModelo): Promise<void> {
    const a = reservaId ? abiertas.get(reservaId) : undefined;
    if (!a) return;
    // Se saca antes de esperar: dos cierres a la vez anotan una sola vez.
    abiertas.delete(reservaId!);
    await anotar(a, r).catch((e) => console.error("[gasto-sin-registrar] No se pudo anotar:", (e as Error)?.message ?? e));
    await deps.conciliar(a.reserva, r.uso?.costoUsd ?? null).catch(() => {});
  }

  /** El conector del modelo pedido. Los identificadores salen de la API de modelos o de la configuración. */
  async function conexionDe(modeloId: string): Promise<{ familia: string; conversador: Conversador }> {
    const corte = modeloId.indexOf(":");
    const familia = modeloId.slice(0, corte);
    const modelo = modeloId.slice(corte + 1);
    const desconocido = () => errorDe("no_admite", "Ese modelo", "Ese modelo no está disponible. Elegí otro.");
    const env = deps.registro.env;
    if (familia === "gemini") {
      if (!env.GEMINI_API_KEY?.trim()) throw errorDe("caido", "Gemini", "Falta cargar la clave de Gemini.");
      if (modelo !== identificadorModelo(env)) throw desconocido();
      const { gasto } = await estadoProveedor("gemini", deps.ahora(), deps.registro);
      return { familia, conversador: conectorGemini({ cliente: deps.clienteGemini(), modelo, precio: gasto?.precio ?? null }) };
    }
    if (familia === "claude") {
      if (!env.ANTHROPIC_API_KEY?.trim()) throw errorDe("caido", "Claude", "Falta cargar la clave de Claude.");
      const m = (await deps.registro.modelosClaude()).find((x) => x.id === modelo);
      if (!m) throw desconocido();
      return { familia, conversador: conectorClaude({ cliente: deps.clienteClaude(), modelo: m }) };
    }
    if (familia === "compatible") {
      const c = configCompatible(env);
      if (!c.ok || c.config.modelo !== modelo) throw desconocido();
      return { familia, conversador: conectorCompatible({ config: c.config, fetch: deps.fetch }) };
    }
    throw desconocido();
  }

  async function conversar(modeloId: string, p: PedidoConversar): Promise<RespuestaConversar> {
    let conexion: Awaited<ReturnType<typeof conexionDe>>;
    try {
      conexion = await conexionDe(modeloId);
    } catch (e) {
      throw traducirError(e, "El modelo", p.senal);
    }
    try {
      const r = await conexion.conversador(p);
      if (conexion.familia === "gemini") void deps.creditoOk().catch(() => {});
      return r;
    } catch (e) {
      if (conexion.familia === "gemini" && e instanceof ErrorConversar && e.codigo === "sin_saldo") await deps.sinCredito().catch(() => {});
      throw e;
    }
  }

  return { opcionesDeModelo, elegirModelo, cerrarReserva, conversar };
}

const generador = crearGenerador();

export async function opcionesDeModelo(uso: "conversacion"): Promise<OpcionElegible[]> {
  return generador.opcionesDeModelo(uso);
}

export async function elegirModelo(o: PedidoElegir): Promise<ModeloElegido> {
  return generador.elegirModelo(o);
}

/** Concilia la reserva y anota el gasto en el registro del proveedor. Nunca lanza. */
export async function cerrarReserva(reservaId: string | null, r: CierreModelo): Promise<void> {
  return generador.cerrarReserva(reservaId, r);
}

export async function conversar(modeloId: string, p: PedidoConversar): Promise<RespuestaConversar> {
  return generador.conversar(modeloId, p);
}

export type { Conversador };
