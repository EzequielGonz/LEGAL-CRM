import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { AVISO_FALTA_MIGRACION, actualizarChat, esIdValido, faltaMigracion, leerChat } from "@/lib/claude/servidor";
import { validarTitulo } from "@/lib/claude/mensajes";

export const dynamic = "force-dynamic";

/** Un chat con sus mensajes. */
export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!esIdValido(id)) return NextResponse.json({ error: "Chat no válido." }, { status: 400 });
  try {
    const r = await leerChat(id);
    if (!r) return NextResponse.json({ error: "No encontré ese chat." }, { status: 404 });
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (faltaMigracion(e as any)) return NextResponse.json({ error: AVISO_FALTA_MIGRACION }, { status: 503 });
    return NextResponse.json({ error: "No se pudo leer el chat." }, { status: 500 });
  }
}

/**
 * Renombrar o archivar (nunca borrar). body: { titulo } | { archivar: true, motivo? } | { archivar: false }.
 */
export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!esIdValido(id)) return NextResponse.json({ error: "Chat no válido." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  let cambios: Parameters<typeof actualizarChat>[1];
  if (typeof body?.archivar === "boolean") {
    const motivo = typeof body?.motivo === "string" ? body.motivo.trim().slice(0, 300) : "";
    cambios = body.archivar ? { archivado_at: new Date().toISOString(), archivado_motivo: motivo || "Archivado desde la pantalla Claude" } : { archivado_at: null, archivado_motivo: null };
  } else {
    const t = validarTitulo(body?.titulo);
    if (!t.ok) return NextResponse.json({ error: t.error }, { status: 400 });
    cambios = { titulo: t.titulo };
  }
  try {
    const chat = await actualizarChat(id, cambios);
    if (!chat) return NextResponse.json({ error: "No encontré ese chat." }, { status: 404 });
    return NextResponse.json({ chat });
  } catch (e) {
    if (faltaMigracion(e as any)) return NextResponse.json({ error: AVISO_FALTA_MIGRACION }, { status: 503 });
    return NextResponse.json({ error: "No se pudo guardar el cambio." }, { status: 500 });
  }
}
