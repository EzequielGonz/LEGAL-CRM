/**
 * 25/12 · Evaluación con el modelo real, de a tandas. Cada caso corrido queda en `simulation_runs` (la marca de la
 * corrida va en `created_by`), así se puede cortar y retomar sin repetir lo pagado. El resultado se anota en el bot
 * una sola vez, cuando están todos los casos y la versión sigue siendo la misma.
 *
 * Gasta IA: antes de cada tanda se reserva contra el tope de Gemini (sin poder leerlo, no se llama) y cada llamada
 * se anota en ese mismo tope.
 */
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar, exigir } from "@/lib/base/resultado";
import { AgentesError, casosDeControl, correrSimulacion } from "@/lib/agentes/servicio";
import { resumirEvaluacion, type ResultadoEvaluacion } from "@/lib/agentes/evaluacion";
import { VENTANA_CORRIDA_EVALUACION_MS } from "@/lib/agentes/entrenamiento-semanal";
import { informeModeloActivo } from "@/lib/agentes/modelo";
import { conciliarGasto, reservarGasto, type Reserva } from "@/lib/ia/reserva-servidor";
import { costoUsd, crearContadorTurno, estimarTurnoUsd, LIMITE_TURNO_USD, TopeDeGastoError } from "@/lib/ia/gasto-turno";
import { IAFrenadaPorTopeError } from "@/lib/presupuesto/llamada";
import { RUBRO_IDS, type RubroSlug } from "@/lib/rubros";

const MARCA = "evaluacion_real-";
/** Pasado este tiempo no se empieza otro caso: la tanda termina lejos del límite de la función. */
const PRESUPUESTO_TANDA_MS = 25_000;
/** Un caso «en curso» más viejo que esto es de una función que se cortó. */
const TANDA_VIVA_MS = 120_000;
/** Largo de contexto con el que se estima la reserva de una tanda. */
const CARACTERES_POR_TANDA = 60_000;

type Corrido = { id: string; caso_id: string; estado: string; resumen: { evaluacion?: ResultadoEvaluacion | null; anotada?: boolean } | null; created_by: string; created_at: string };

export interface AvanceEvaluacion {
  corrida: string;
  version: number;
  hechos: number;
  total: number;
  terminada: boolean;
  porRol?: ReturnType<typeof resumirEvaluacion>["porRol"];
  fallosCriticos?: number;
  comercialMin?: number;
}

const cambio = () => new AgentesError("El bot cambió mientras se evaluaba: el resultado no se anota. Empezá de nuevo.", 409);

export async function correrTandaReal(input: { clave: string; rubro: RubroSlug; version: number; corrida?: string | null; actor?: string; presupuestoMs?: number; ahora?: () => number }): Promise<AvanceEvaluacion> {
  const ahora = input.ahora ?? Date.now;
  const inicio = ahora();
  const s = createAdminClient();
  const rubroId = RUBRO_IDS[input.rubro];
  const casos = casosDeControl(input.rubro);
  if (!casos.length) throw new AgentesError("No hay casos de control para este perfil.", 409);
  const { identificador: modelo, claveConfigurada } = informeModeloActivo();
  if (!claveConfigurada) throw new AgentesError("Falta la clave de Gemini: no se puede evaluar con el modelo real.", 409);

  const leerBot = async () => {
    const ag = exigir(await s.from("agent_library").select("version, ultima_evaluacion").eq("clave", input.clave).maybeSingle(), "leer el bot a evaluar");
    if (!ag) throw new AgentesError("Agente no encontrado.", 404);
    if (ag.version !== input.version) throw cambio();
    return ag as { version: number; ultima_evaluacion: { corrida?: string } | null };
  };
  const leerCorridos = async () =>
    (exigir(
      await s
        .from("simulation_runs")
        .select("id, caso_id, estado, resumen, created_by, created_at")
        .eq("agente_clave", input.clave)
        .eq("version", input.version)
        .eq("modelo_proveedor", "gemini_api")
        .eq("modelo_identificador", modelo)
        .like("created_by", `${MARCA}%`)
        .order("created_at", { ascending: false })
        .limit(200),
      "leer lo ya evaluado"
    ) ?? []) as unknown as Corrido[];

  const ag = await leerBot();
  let corridos = await leerCorridos();
  const cerrada = (id: string) => ag.ultima_evaluacion?.corrida === id || corridos.some((r) => r.created_by === id && r.resumen?.anotada);
  const vigente = (id: string) => inicio - Number(id.slice(MARCA.length).split("-")[0]) < VENTANA_CORRIDA_EVALUACION_MS;
  const de = (id: string) => {
    const porCaso = new Map<string, Corrido>();
    for (const r of corridos) if (r.created_by === id && r.estado === "terminada" && r.resumen?.evaluacion && !porCaso.has(r.caso_id)) porCaso.set(r.caso_id, r);
    return porCaso;
  };
  const avance = (id: string): AvanceEvaluacion => {
    const porCaso = de(id);
    const hechos = casos.filter((c) => porCaso.has(c.id));
    const base = { corrida: id, version: input.version, hechos: hechos.length, total: casos.length, terminada: hechos.length === casos.length };
    if (!base.terminada) return base;
    return {
      ...base,
      ...resumirEvaluacion(hechos.map((c) => {
        const ev = porCaso.get(c.id)!.resumen!.evaluacion!;
        return { rol: c.rubro, comercial: ev.comercial, naturalidad: ev.naturalidad, fallos: ev.fallos_criticos.length };
      })),
    };
  };

  // La pantalla pide de nuevo una corrida ya anotada (se perdió la respuesta): se le devuelve, sin gastar.
  if (input.corrida && cerrada(input.corrida) && de(input.corrida).size) return avance(input.corrida);

  const ultima = corridos[0]?.created_by;
  const corrida = ultima && vigente(ultima) && !cerrada(ultima) ? ultima : `${MARCA}${inicio}-${randomUUID().slice(0, 8)}`;
  const pendientes = casos.filter((c) => !de(corrida).has(c.id));

  if (pendientes.length) {
    if (corridos.some((r) => r.estado === "en_curso" && inicio - Date.parse(r.created_at) < TANDA_VIVA_MS)) {
      throw new AgentesError("Todavía está corriendo la tanda anterior. Esperá un par de minutos y seguí.", 409);
    }
    const antes = de(corrida).size;
    await correrPendientes();
    corridos = await leerCorridos();
    // Sin avance guardado se corta: si no, la pantalla volvería a pagar el mismo caso.
    if (de(corrida).size <= antes) throw new AgentesError("No se pudo guardar el avance de la evaluación. Probá de nuevo más tarde.", 503);
  }

  const resultado = avance(corrida);
  if (!resultado.terminada) return resultado;
  await leerBot();
  const fecha = new Date(ahora()).toISOString();
  const guardada = exigir(
    await s
      .from("agent_library")
      .update({ ultima_evaluacion: { fecha, version: input.version, variante: "B", proveedor: "gemini_api", porRol: resultado.porRol, fallos_criticos: resultado.fallosCriticos, comercial_min: resultado.comercialMin, casos: resultado.total, corrida } })
      .eq("clave", input.clave)
      .eq("version", input.version)
      // Dos pedidos a la vez: la misma corrida no se anota dos veces.
      .or(`ultima_evaluacion.is.null,ultima_evaluacion->>corrida.is.null,ultima_evaluacion->>corrida.neq.${corrida}`)
      // La base solo acepta el filtro de arriba si la columna también se pide.
      .select("clave, ultima_evaluacion"),
    "guardar la evaluación"
  );
  if (!guardada?.length) await leerBot();
  const marca = de(corrida).values().next().value!;
  await anotar(s.from("simulation_runs").update({ resumen: { ...marca.resumen, anotada: true } as any }).eq("id", marca.id), "marcar la evaluación como anotada");
  return resultado;

  async function correrPendientes() {
    let reserva: Reserva;
    try {
      reserva = await reservarGasto({ proveedor: "gemini", origen: "evaluacion_real", rubroId, usd: (p) => estimarTurnoUsd(CARACTERES_POR_TANDA, p, LIMITE_TURNO_USD.gemini) });
    } catch (err) {
      if (err instanceof TopeDeGastoError) throw new AgentesError(err.message, 429);
      throw err;
    }
    // Sin precio es que no se pudo leer el gasto: acá no se llama a ciegas.
    if (!reserva.precio) {
      await conciliarGasto(reserva, 0);
      throw new AgentesError("No se pudo leer el tope de gasto de la IA: no se llamó al modelo. Probá más tarde.", 429);
    }
    const contador = crearContadorTurno({ proveedor: "gemini", precio: reserva.precio, limiteUsd: LIMITE_TURNO_USD.gemini, restanteMesUsd: reserva.restanteMesUsd });
    try {
      for (const [i, caso] of pendientes.entries()) {
        if (i > 0 && (ahora() - inicio >= (input.presupuestoMs ?? PRESUPUESTO_TANDA_MS) || contador.frenar())) return;
        const r = await correrSimulacion({ clave: input.clave, casoId: caso.id, proveedor: "gemini_api", identificador: modelo, actor: corrida });
        contador.sumarUsd(costoUsd(r.resultado.tokens, reserva.precio));
        await leerBot();
      }
    } catch (err) {
      if (err instanceof IAFrenadaPorTopeError) throw new AgentesError(`${err.message} Lo ya evaluado queda guardado.`, 429);
      throw err;
    } finally {
      await conciliarGasto(reserva, contador.totalUsd());
    }
  }
}
