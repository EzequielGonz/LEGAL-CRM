/** Qué modelos puede elegir la persona en Jarvis y qué pasa con el que eligió a mano (plano 02, 3.4). Solo servidor. */
import { leerEsfuerzo } from "@/lib/claude/modelos";
import type { OpcionElegible } from "@/lib/ia/conectores/tipos";
import { opcionesDeModelo } from "@/lib/ia/generar";
import { resolverMotor, type MotorResuelto } from "@/lib/ia/motor";

export const MODELO_AUTOMATICO = "automatico";

export type ModeloPedido = { tipo: "de_siempre" } | { tipo: "a_mano"; id: string; motor: MotorResuelto } | { tipo: "no_se_puede"; motivo: string };

export interface DepsModelos {
  opciones: () => Promise<OpcionElegible[]>;
  motor: typeof resolverMotor;
}
const DEPS: DepsModelos = { opciones: () => opcionesDeModelo("conversacion"), motor: resolverMotor };

/** Lo que muestra la lista. Sin claves ni direcciones. */
export async function modelosParaElegir(deps: DepsModelos = DEPS): Promise<OpcionElegible[]> {
  return deps.opciones();
}

/** Elegido a mano: ese o nada. Si no se puede, se dice por qué antes de gastar. Sin elegir, manda lo de siempre. */
export async function leerModeloPedido(body: { modelo?: unknown; esfuerzo?: unknown } | null, deps: DepsModelos = DEPS): Promise<ModeloPedido> {
  const id = body?.modelo ?? MODELO_AUTOMATICO;
  if (id === MODELO_AUTOMATICO) return { tipo: "de_siempre" };
  const m = typeof id === "string" ? (await deps.opciones()).find((o) => o.id === id) : undefined;
  if (!m) return { tipo: "no_se_puede", motivo: "Ese modelo ya no está. Elegí otro." };
  if (!m.disponible) return { tipo: "no_se_puede", motivo: `No se puede usar ${m.nombre} ahora: ${m.motivo}. Elegí otro.` };
  const [proveedor, ...resto] = m.id.split(":");
  if (proveedor !== "gemini" && proveedor !== "claude") return { tipo: "no_se_puede", motivo: `${m.nombre} todavía no trabaja con Jarvis. Elegí otro.` };
  const esfuerzo = leerEsfuerzo(body?.esfuerzo);
  const motor = await deps.motor({ usar: proveedor, modelo: proveedor === "claude" ? resto.join(":") : null, esfuerzo: esfuerzo && m.admite.esfuerzos.includes(esfuerzo) ? esfuerzo : null });
  // Entre la lista y ahora pudo dejar de poderse: no se cambia solo por otro.
  if (motor.motor !== proveedor) return { tipo: "no_se_puede", motivo: `No se puede usar ${m.nombre} ahora. Elegí otro.` };
  return { tipo: "a_mano", id: m.id, motor };
}
