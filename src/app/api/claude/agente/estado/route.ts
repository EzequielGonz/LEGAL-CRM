import { requireSession } from "@/lib/acceso/autorizacion";
import { hayClaveClaude } from "@/lib/claude/cliente";
import { hayTokenGithub } from "@/lib/github/repo";
import { resumenPresupuestoClaude } from "@/lib/presupuesto/servidor";
import { AVISO_FALTA_MIGRACION_AGENTE, configLista, faltaMigracionAgente, leerConfig } from "@/lib/claude/agente/servidor";
import { presupuestoSesionUsd } from "@/lib/claude/agente/reglas";
import { SKILLS_PROYECTO } from "@/lib/claude/agente/definicion";
import { json } from "@/lib/claude/agente/respuestas";

export const dynamic = "force-dynamic";

/** Estado del agente: claves cargadas (sí o no, nunca su valor), migración, preparación, versión y gasto. */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const base = {
    hayClave: hayClaveClaude(),
    hayTokenGithub: hayTokenGithub(),
    hayGemini: Boolean(process.env.GEMINI_API_KEY),
    presupuestoSesionUsd: presupuestoSesionUsd(process.env.CLAUDE_AGENTE_USD_SESION),
    gasto: await resumenPresupuestoClaude(),
  };
  try {
    const c = await leerConfig();
    return json({
      ...base,
      migracion: true,
      preparado: configLista(c),
      agenteVersion: c.agente_version,
      modelo: c.modelo,
      preparadoAt: c.preparado_at,
      ultimoError: c.ultimo_error,
      desdeVariables: c.desdeVariables,
      skills: { subidas: SKILLS_PROYECTO.filter((s) => c.skills[s]?.id).length, total: SKILLS_PROYECTO.length },
    });
  } catch (e) {
    if (faltaMigracionAgente(e as any)) return json({ ...base, migracion: false, preparado: false, aviso: AVISO_FALTA_MIGRACION_AGENTE });
    console.error("[agente/estado]", (e as Error).message);
    return json({ ...base, migracion: false, preparado: false, aviso: "No pude leer el estado del agente." });
  }
}
