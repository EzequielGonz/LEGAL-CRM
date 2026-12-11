import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { AVISO_FALTA_MIGRACION_CODE, faltaMigracionCode, listarSesiones } from "@/lib/claude-code/servidor";

export const dynamic = "force-dynamic";

/** Sesiones de Claude Code: activas, o archivadas con ?archivadas=1. */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const archivadas = new URL(request.url).searchParams.get("archivadas") === "1";
  try {
    return NextResponse.json({ sesiones: await listarSesiones(archivadas) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (faltaMigracionCode(e as any)) return NextResponse.json({ sesiones: [], aviso: AVISO_FALTA_MIGRACION_CODE });
    console.error("[claude-code/sesiones]", (e as Error).message);
    return NextResponse.json({ error: "No se pudo leer la lista de sesiones." }, { status: 500 });
  }
}
