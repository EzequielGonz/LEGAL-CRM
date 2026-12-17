/**
 * Cliente de Claude, lado servidor (11/12, ORDENES 19).
 *
 * La clave va solo en Vercel como ANTHROPIC_API_KEY (la cargan los dueños). Sin
 * clave, nada de esto llama a la API: las pantallas muestran «Falta cargar la
 * clave de Claude en Vercel» y Jarvis y la Oficina siguen con Gemini.
 *
 * La lista de modelos se pide en vivo a la API de modelos (con memoria de 10
 * minutos); el modelo por defecto sale de ANTHROPIC_MODELO_PREDETERMINADO o es
 * el primero de la lista.
 */
import Anthropic from "@anthropic-ai/sdk";
import { elegirModelo, normalizarModelos, type OpcionModelo } from "./modelos";

export function hayClaveClaude(): boolean {
  return !!process.env.ANTHROPIC_API_KEY?.trim();
}

export const AVISO_SIN_CLAVE_CLAUDE = "Falta cargar la clave de Claude en Vercel.";

let _cliente: Anthropic | null = null;
export function claude(): Anthropic {
  if (!_cliente) _cliente = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 2 });
  return _cliente;
}

const VIGENCIA_MODELOS_MS = 10 * 60_000;
let _modelos: { at: number; lista: OpcionModelo[] } | null = null;

/** Modelos disponibles para la cuenta, del más nuevo al más viejo. Lanza si la API falla. */
export async function listarModelosClaude(): Promise<OpcionModelo[]> {
  if (_modelos && Date.now() - _modelos.at < VIGENCIA_MODELOS_MS) return _modelos.lista;
  const crudos: unknown[] = [];
  for await (const m of claude().models.list({ limit: 100 })) {
    crudos.push(m);
    if (crudos.length >= 200) break;
  }
  const lista = normalizarModelos(crudos);
  if (lista.length > 0) _modelos = { at: Date.now(), lista };
  return lista;
}

export function modeloPredeterminadoEnv(): string | null {
  return process.env.ANTHROPIC_MODELO_PREDETERMINADO?.trim() || null;
}

/** El modelo pedido si existe; si no, el predeterminado o el primero. Null si no hay ninguno. */
export async function resolverModeloClaude(pedido?: string | null): Promise<OpcionModelo | null> {
  return elegirModelo(await listarModelosClaude(), pedido, modeloPredeterminadoEnv());
}

/** Mensaje claro, en castellano, para un error de la API (sin datos internos). */
export function mensajeErrorClaude(e: unknown): string {
  if (e instanceof Anthropic.APIUserAbortError) return "Se detuvo la respuesta.";
  if (e instanceof Anthropic.AuthenticationError) return "La clave de Claude cargada en Vercel no es válida.";
  if (e instanceof Anthropic.PermissionDeniedError) return "La clave de Claude no tiene permiso para este modelo.";
  if (e instanceof Anthropic.NotFoundError) return "Ese modelo no está disponible para esta cuenta. Elegí otro.";
  if (e instanceof Anthropic.RateLimitError) return "Claude recibió demasiados pedidos seguidos. Probá en un minuto.";
  if (e instanceof Anthropic.BadRequestError) {
    const m = String((e as any)?.error?.error?.message ?? e.message ?? "");
    if (/credit|balance|billing/i.test(m)) return "La cuenta de Claude no tiene saldo. Lo cargan los dueños en la consola de Anthropic.";
    return "Claude no aceptó el pedido (puede ser un adjunto o un ajuste que este modelo no acepta).";
  }
  if (e instanceof Anthropic.APIConnectionTimeoutError) return "Claude tardó demasiado en responder.";
  if (e instanceof Anthropic.APIConnectionError) return "No pude conectarme con Claude.";
  if (e instanceof Anthropic.APIError) {
    if (e.status === 529) return "Claude está saturado en este momento. Probá en un rato.";
    if ((e.status ?? 0) >= 500) return "Claude tuvo un problema de su lado. Probá de nuevo.";
    return "Claude devolvió un error.";
  }
  if (e instanceof Error && e.name === "AbortError") return "Se detuvo la respuesta.";
  return "Claude no pudo responder.";
}

export function esCorteDelUsuario(e: unknown): boolean {
  return e instanceof Anthropic.APIUserAbortError || (e instanceof Error && e.name === "AbortError");
}
