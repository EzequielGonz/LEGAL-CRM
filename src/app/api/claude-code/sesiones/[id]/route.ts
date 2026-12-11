import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esIdValido } from "@/lib/claude/servidor";
import { validarTitulo } from "@/lib/claude/mensajes";
import { AVISO_FALTA_MIGRACION_CODE, actualizarSesion, faltaMigracionCode, leerSesion } from "@/lib/claude-code/servidor";

export const dynamic = "force-dynamic";

/** Una sesión con sus mensajes. */
export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!esIdValido(id)) return NextResponse.json({ error: "Sesión no válida." }, { status: 400 });
  try {
    const r = await leerSesion(id);
    if (!r) return NextResponse.json({ error: "No encontré esa sesión." }, { status: 404 });
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (faltaMigracionCode(e as any)) return NextResponse.json({ error: AVISO_FALTA_MIGRACION_CODE }, { status: 503 });
    return NextResponse.json({ error: "No se pudo leer la sesión." }, { status: 500 });
  }
}

/**
 * Renombrar, «Descartar» (archivar) o restaurar. Nunca borra: la rama queda en GitHub.
 * body: { titulo } | { archivar: true, motivo? } | { archivar: false }.
 */
export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!esIdValido(id)) return NextResponse.json({ error: "Sesión no válida." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  try {
    const actual = await leerSesion(id);
    if (!actual) return NextResponse.json({ error: "No encontré esa sesión." }, { status: 404 });
    let cambios: Parameters<typeof actualizarSesion>[1];
    if (typeof body?.archivar === "boolean") {
      const motivo = typeof body?.motivo === "string" ? body.motivo.trim().slice(0, 300) : "";
      const publicada = actual.sesion.estado === "publicada";
      cambios = body.archivar
        ? { archivado_at: new Date().toISOString(), archivado_motivo: motivo || "Descartada desde Claude Code (la rama queda en GitHub)", ...(publicada ? {} : { estado: "archivada" as const }) }
        : { archivado_at: null, archivado_motivo: null, ...(publicada ? {} : { estado: "activa" as const }) };
    } else {
      const t = validarTitulo(body?.titulo);
      if (!t.ok) return NextResponse.json({ error: t.error }, { status: 400 });
      cambios = { titulo: t.titulo };
    }
    const sesion = await actualizarSesion(id, cambios);
    return NextResponse.json({ sesion });
  } catch (e) {
    if (faltaMigracionCode(e as any)) return NextResponse.json({ error: AVISO_FALTA_MIGRACION_CODE }, { status: 503 });
    return NextResponse.json({ error: "No se pudo guardar el cambio." }, { status: 500 });
  }
}
