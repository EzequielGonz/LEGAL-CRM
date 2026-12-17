import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { deshacerEjecucion } from "@/lib/oficina/empresa/auditoria-servidor";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Botón «Deshacer» del dueño en el informe (12/12). Body: { id } de la ejecución. Marca la ejecución como
 * deshecha (nunca borra) y devuelve los pasos para volver atrás.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!UUID.test(id)) return NextResponse.json({ error: "Ejecución no válida." }, { status: 400 });
  try {
    const r = await deshacerEjecucion(id, "dueno");
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return respuestaErrorInterno(e, "oficina/empresa/deshacer");
  }
}
