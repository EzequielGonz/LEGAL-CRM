import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { leerEjecuciones } from "@/lib/oficina/empresa/auditoria-servidor";
import { leerRanking, leerTablero } from "@/lib/oficina/empresa/resultados-servidor";

export const dynamic = "force-dynamic";

/**
 * Plata y competencia de la empresa (12/12): tablero de captados, derivados y ventas cerradas por rubro y
 * semana («sin medir» si no hay dato), ranking de agentes y equipos (para el tablero y la escena 3D) y las
 * últimas ejecuciones con su estado y cómo deshacerlas. Solo lectura.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  try {
    const [tablero, ranking, ejecuciones] = await Promise.all([leerTablero(), leerRanking(), leerEjecuciones()]);
    return NextResponse.json({ tablero, ranking, ejecuciones }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return respuestaErrorInterno(e, "oficina/empresa/resultados");
  }
}
