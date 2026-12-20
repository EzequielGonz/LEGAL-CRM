/**
 * Claude de respaldo y agente barato de Jarvis, lado servidor (20/12, ORDENES 19).
 * Reusa lo que ya existe: la clave y la lista de modelos de ../claude/cliente y el tope mensual de Claude
 * (`chequearTopeClaude`, el mismo que mide /claude). Nunca lanza.
 */
import { chequearTopeClaude } from "@/lib/presupuesto/servidor";
import { hayClaveClaude, listarModelosClaude } from "@/lib/claude/cliente";
import type { MotorClaude } from "@/lib/ia/motor";
import { avisoRespaldo, avisoRespaldoFrenado, causaDeRespaldo, decidirRespaldo, elegirModeloBarato, etiquetaUsoRespaldo, type CausaRespaldo } from "./respaldo";

export type ClaudeBarato = { ok: true; claude: MotorClaude; avisoTope: string | null } | { ok: false; motivo: string };

/** Claude Haiku (el más barato) si hay clave y el tope del mes deja. Sin esfuerzo: es el agente para lo sencillo. */
export async function resolverClaudeBarato(): Promise<ClaudeBarato> {
  if (!hayClaveClaude()) return { ok: false, motivo: "falta la clave de Claude" };
  const tope = await chequearTopeClaude();
  if (tope.bloquea) return { ok: false, motivo: tope.motivo };
  try {
    const modelo = elegirModeloBarato(await listarModelosClaude());
    if (!modelo) return { ok: false, motivo: "la cuenta no tiene modelos disponibles" };
    const avisoTope = tope.estado === "aviso" ? `Claude ya usó el ${String(tope.porcentajeMes).replace(".", ",")} % de su tope del mes.` : null;
    return { ok: true, claude: { modelo, esfuerzo: null }, avisoTope };
  } catch {
    return { ok: false, motivo: "no pude consultar los modelos de Claude" };
  }
}

export type RespaldoListo = { usar: true; causa: CausaRespaldo; claude: MotorClaude; aviso: string; etiqueta: string } | { usar: false; motivo: string; aviso: string | null };

/**
 * Prepara el Claude de respaldo cuando Gemini falló (`err`) o está frenado por falta de crédito (`causa` directa).
 * Si el tope de Claude está alcanzado, no hay clave o hay algo ya guardado, devuelve `usar: false` y la ruta sigue
 * con el error o la respuesta sin IA de siempre.
 */
export async function prepararRespaldo(o: { err?: unknown; causa?: CausaRespaldo; yaEsClaude: boolean; hayGuardado: boolean; restanteMs: number }): Promise<RespaldoListo> {
  const causa = o.causa ?? causaDeRespaldo(o.err);
  const hayClave = hayClaveClaude();
  const tope = causa && hayClave && !o.yaEsClaude ? await chequearTopeClaude() : null;
  const entrada = { causa, yaEsClaude: o.yaEsClaude, hayClave, tope: tope ? { bloquea: tope.bloquea, motivo: tope.motivo } : null, hayGuardado: o.hayGuardado, restanteMs: o.restanteMs };
  const d = decidirRespaldo(entrada);
  // Con el tope de Claude alcanzado no se gasta: la ruta sigue con su error de siempre y suma este aviso.
  if (!d.usar) return { ...d, aviso: avisoRespaldoFrenado(entrada) };
  const b = await resolverClaudeBarato();
  if (!b.ok) return { usar: false, motivo: b.motivo, aviso: null };
  return { usar: true, causa: d.causa, claude: b.claude, aviso: avisoRespaldo(d.causa), etiqueta: etiquetaUsoRespaldo(d.causa) };
}
