import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { AVISO_SIN_CLAVE_CLAUDE, hayClaveClaude } from "@/lib/claude/cliente";
import { AVISO_SIN_TOKEN_GITHUB, hayTokenGithub } from "@/lib/github/repo";
import { REPO_DUENO, REPO_NOMBRE } from "@/lib/claude-code/ramas";

export const dynamic = "force-dynamic";

/** ¿Está todo lo que necesita el agente? (sin mostrar nunca valores de claves). */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const avisos = [hayClaveClaude() ? null : AVISO_SIN_CLAVE_CLAUDE, hayTokenGithub() ? null : AVISO_SIN_TOKEN_GITHUB].filter(Boolean);
  return NextResponse.json({ hayClave: hayClaveClaude(), hayToken: hayTokenGithub(), repo: `${REPO_DUENO}/${REPO_NOMBRE}`, avisos }, { headers: { "Cache-Control": "no-store" } });
}
