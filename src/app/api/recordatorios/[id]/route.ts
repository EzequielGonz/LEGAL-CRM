import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esSlugPerfil } from "@/lib/marca";
import { esOpcionPosponer } from "@/lib/recordatorios/reglas";
import { cambiarRecordatorio, ErrorRecordatorio } from "@/lib/recordatorios/servidor";

/** Marca un recordatorio como hecho, lo pospone o lo archiva con motivo (05/12). Con sesión y del perfil pedido. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Recordatorio inválido." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const perfil = body?.perfil;
  if (!esSlugPerfil(perfil)) return NextResponse.json({ error: "Perfil inválido." }, { status: 400 });
  const accion = body?.accion;
  if (accion !== "hecho" && accion !== "posponer" && accion !== "archivar") return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
  if (accion === "posponer" && !esOpcionPosponer(body?.opcion)) return NextResponse.json({ error: "Elegí para cuándo posponerlo." }, { status: 400 });
  try {
    const r = await cambiarRecordatorio({ perfil, id, accion, opcion: body?.opcion, motivo: typeof body?.motivo === "string" ? body.motivo : null });
    return NextResponse.json({ recordatorio: r });
  } catch (e) {
    if (e instanceof ErrorRecordatorio) return NextResponse.json({ error: e.message }, { status: e.estado });
    return NextResponse.json({ error: "No se pudo completar. Probá de nuevo." }, { status: 500 });
  }
}
