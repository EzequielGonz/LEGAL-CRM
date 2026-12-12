/**
 * Agente Claude del panel · errores a respuestas claras (sin datos internos ni claves).
 */
import Anthropic from "@anthropic-ai/sdk";
import { mensajeErrorClaude } from "@/lib/claude/cliente";
import { ErrorGithub, mensajeErrorGithub } from "@/lib/github/repo";
import { AVISO_FALTA_MIGRACION_CODE, faltaMigracionCode } from "@/lib/claude-code/servidor";
import { AVISO_FALTA_MIGRACION_AGENTE, faltaMigracionAgente } from "./servidor";
import { ErrorAgente } from "./sesion";

export const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Respuesta para un error de cualquier capa (base, Anthropic, GitHub o regla del agente). */
export function respuestaDeError(e: unknown, donde: string): Response {
  if (e instanceof ErrorAgente) return json({ error: e.message }, e.status);
  const err = e as { code?: string; message?: string };
  if (faltaMigracionAgente(err)) return json({ error: AVISO_FALTA_MIGRACION_AGENTE, falta: "migracion" }, 503);
  if (faltaMigracionCode(err)) return json({ error: AVISO_FALTA_MIGRACION_CODE, falta: "migracion" }, 503);
  if (e instanceof ErrorGithub || (e as any)?.name === "ErrorGithub") return json({ error: mensajeErrorGithub(e) }, 502);
  if (e instanceof Anthropic.APIError) {
    // El detalle de Anthropic (sin claves) ayuda a ver qué pidió mal el panel; se anota en el registro de Vercel.
    const detalle = String((e as any)?.error?.error?.message ?? e.message ?? "")
      .replace(/sk-ant-[A-Za-z0-9_-]+/g, "[tapado]")
      .replace(/gh[pousr]_[A-Za-z0-9]+|github_pat_[A-Za-z0-9_]+/g, "[tapado]")
      .slice(0, 300);
    const paso = typeof (e as any)?.pasoPreparar === "string" ? (e as any).pasoPreparar : null;
    console.error(`[agente/${donde}]`, e.status, paso ?? "", detalle);
    const base = mensajeErrorClaude(e);
    const error = donde === "preparar" && detalle ? `${base} Paso: ${paso ?? "inicio"}. Detalle de Anthropic: ${detalle}` : base;
    return json({ error, detalle: detalle || null, paso }, e.status && e.status >= 400 && e.status < 500 ? 409 : 502);
  }
  console.error(`[agente/${donde}]`, err?.message ?? e);
  return json({ error: "Algo falló del lado del servidor. Probá de nuevo en un rato." }, 500);
}
