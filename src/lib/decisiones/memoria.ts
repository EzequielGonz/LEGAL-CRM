/**
 * Decisiones del dueño como memoria (25/12, etapa 2 del plan). Reglas puras: motivo, vigencia, corrección a la
 * vista y qué puede usar el Cerebro. Una propuesta pendiente es una recomendación; recién con el tilde es una
 * decisión. Un aviso atendido («ya cargué el saldo») no es una regla y no entra en la memoria.
 */
import { leerVigencia, textoOpcional } from "@/lib/cerebro/conocimiento";
import type { SeccionCerebro } from "@/lib/jarvis/cerebro-memoria";
import type { Decision, EstadoDecision, FilaDecision, PerfilDecision, PedidoDecision, TipoDecision } from "./reglas";

/** Una decisión anterior sobre el mismo asunto (la guarda la base en `historial`). */
export interface DecisionAnterior {
  estado: EstadoDecision;
  decidido_at: string | null;
  motivo?: string | null;
}

export interface FilaDecisionMemoria extends FilaDecision {
  decidido_por?: string | null;
  motivo?: string | null;
  vigente_hasta?: string | null;
  historial?: unknown;
}

export interface MemoriaDePedido {
  motivo: string | null;
  vigente_hasta: string | null;
  /** Cambia una decisión que ya estaba tomada. */
  corrige: boolean;
}

/** Lo ya decidido, para mostrarlo con su corrección. */
export interface DecisionTomada {
  perfil: PerfilDecision;
  clave: string;
  titulo: string;
  estado: Decision;
  fecha: string | null;
  responsable: string;
  motivo: string | null;
  vigente_hasta: string | null;
  vencida: boolean;
  /** Qué decía antes, si se corrigió. */
  antes: { estado: Decision; fecha: string | null } | null;
}

/** Motivo y vigencia que manda la pantalla. Para corregir, el motivo es obligatorio. */
export function validarMemoriaDecision(body: unknown, ahora: Date = new Date()): { ok: true; valor: MemoriaDePedido } | { ok: false; error: string } {
  const o = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const motivo = textoOpcional(o.motivo, 400, "el motivo");
  if (!motivo.ok) return motivo;
  const hasta = leerVigencia(o.vigente_hasta, ahora);
  if (!hasta.ok) return hasta;
  const corrige = o.corrige === true;
  if (corrige && (motivo.valor ?? "").length < 5) return { ok: false, error: "Contá por qué la cambiás." };
  return { ok: true, valor: { motivo: motivo.valor, vigente_hasta: hasta.valor, corrige } };
}

export function decisionVencida(f: Pick<FilaDecisionMemoria, "vigente_hasta">, ahora: Date): boolean {
  return !!f.vigente_hasta && !(Date.parse(f.vigente_hasta) > ahora.getTime());
}

const decidida = (e: unknown): e is Decision => e === "aprobada" || e === "rechazada";

/** La decisión inmediata anterior, si la hubo. */
export function decisionAnterior(historial: unknown): DecisionTomada["antes"] {
  if (!Array.isArray(historial)) return null;
  const u = historial[historial.length - 1] as Partial<DecisionAnterior> | undefined;
  return u && decidida(u.estado) ? { estado: u.estado, fecha: typeof u.decidido_at === "string" ? u.decidido_at : null } : null;
}

/** Las propuestas ya decididas, de la más nueva a la más vieja. Sin `max`, todas: la pantalla las muestra de a tandas. */
export function decisionesTomadas(filas: readonly FilaDecisionMemoria[], ahora: Date, max = Infinity): DecisionTomada[] {
  return filas
    .filter((f) => f.tipo === "propuesta" && decidida(f.estado))
    .sort((a, b) => (b.decidido_at ?? "").localeCompare(a.decidido_at ?? ""))
    .slice(0, max)
    .map((f) => ({
      perfil: f.perfil,
      clave: f.clave,
      titulo: f.titulo,
      estado: f.estado as Decision,
      fecha: f.decidido_at,
      responsable: f.decidido_por ?? "dueño",
      motivo: f.motivo ?? null,
      vigente_hasta: f.vigente_hasta ?? null,
      vencida: decisionVencida(f, ahora),
      antes: decisionAnterior(f.historial),
    }));
}

const NOMBRE_ESTADO: Record<Decision, string> = { aprobada: "aprobada", rechazada: "rechazada" };

/** «05/12/2026» en hora de Argentina. */
export function diaDecision(iso: string | null): string {
  const t = Date.parse(iso ?? "");
  if (!Number.isFinite(t)) return "sin fecha";
  return new Date(t - 3 * 3_600_000).toISOString().slice(0, 10).split("-").reverse().join("/");
}

/** Lo que el Cerebro puede citar: las propuestas decididas y vigentes de ese negocio y las generales. */
export function seccionesDeDecisiones(filas: readonly FilaDecisionMemoria[], perfil: PerfilDecision | null, ahora: Date): SeccionCerebro[] {
  return decisionesTomadas(
    // Las vencidas salen antes del tope, así no le sacan lugar a las que valen.
    filas.filter((f) => (f.perfil === "general" || (perfil !== null && f.perfil === perfil)) && !decisionVencida(f, ahora)),
    ahora,
    50,
  )
    .reverse()
    .map((d) => {
      const detalle = filas.find((f) => f.perfil === d.perfil && f.clave === d.clave)?.detalle ?? "";
      const pie = [
        `Fuente: decisión del ${d.responsable} en el panel, ${diaDecision(d.fecha)}`,
        d.vigente_hasta ? `vale hasta el ${diaDecision(d.vigente_hasta)}` : null,
        d.antes ? `reemplaza a la del ${diaDecision(d.antes.fecha)}, que estaba ${NOMBRE_ESTADO[d.antes.estado]}` : null,
        d.motivo ? `motivo: ${d.motivo}` : null,
      ];
      return {
        archivo: `Aprendido · Propuesta ${NOMBRE_ESTADO[d.estado]}`,
        titulo: d.titulo,
        texto: d.estado === "aprobada" ? `El dueño aprobó: ${d.titulo}. ${detalle}`.trim() : `El dueño rechazó esto, no se hace: ${d.titulo}. ${detalle}`.trim(),
        pie: pie.filter(Boolean).join(" · "),
      };
    });
}

/** Qué queda anotado en la bitácora. Dice qué clase de cosa es, para que un aviso atendido no parezca una regla. */
export function anotacionDeDecision(a: { tipo: TipoDecision; titulo: string }, pedido: PedidoDecision, m: MemoriaDePedido, anterior: EstadoDecision | null): string {
  const si = pedido.decision === "aprobada";
  if (a.tipo === "requiere_dueno") return `Aviso ${si ? "marcado como resuelto" : "pospuesto"} por el dueño (no es una regla): ${a.titulo}`;
  const cambio = !m.corrige || !decidida(anterior) ? "" : anterior === pedido.decision ? " Renueva su decisión anterior." : ` Reemplaza su decisión anterior (${NOMBRE_ESTADO[anterior]}).`;
  return `El dueño ${si ? "aprobó" : "rechazó"} la propuesta: ${a.titulo}.${cambio}${m.motivo ? ` Motivo: ${m.motivo}.` : ""}${si ? " Queda registrada; no se aplica sola." : ""}`;
}
