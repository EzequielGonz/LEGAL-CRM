import { NextResponse } from "next/server";
import { FollowupError, generateRepescaBase } from "@/lib/seguimiento/panel";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { esUuid } from "@/lib/rutas/comprobar";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";

/**
 * Etapa 2 · Bloque 2.3 — Genera la base para campaña manual con quienes
 * llegaron al tercer contacto sin avanzar. No envía nada.
 * POST { rubro_id }
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const rubroId = typeof body?.rubro_id === "string" ? body.rubro_id : "";
  if (!esUuid(rubroId)) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  const ajeno = rechazoDeOtroPerfil(request, { rubroId }, body);
  if (ajeno) return ajeno;
  try {
    const bases = await generateRepescaBase(rubroId);
    return NextResponse.json({ ok: true, bases });
  } catch (err) {
    if (err instanceof FollowupError) return NextResponse.json({ error: err.message }, { status: err.status });
    return respuestaErrorInterno(err, "seguimiento/repesca");
  }
}
