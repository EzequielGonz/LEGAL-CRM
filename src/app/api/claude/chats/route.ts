import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { AVISO_FALTA_MIGRACION, crearChat, faltaMigracion, listarChats } from "@/lib/claude/servidor";
import { leerEsfuerzo } from "@/lib/claude/modelos";
import { validarTitulo } from "@/lib/claude/mensajes";

export const dynamic = "force-dynamic";

/** Lista de chats de Claude: activos, o archivados con ?archivados=1. */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const archivados = new URL(request.url).searchParams.get("archivados") === "1";
  try {
    return NextResponse.json({ chats: await listarChats(archivados) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (faltaMigracion(e as any)) return NextResponse.json({ chats: [], aviso: AVISO_FALTA_MIGRACION });
    console.error("[claude/chats]", (e as Error).message);
    return NextResponse.json({ error: "No se pudo leer la lista de chats." }, { status: 500 });
  }
}

/** Chat nuevo vacío. body: { titulo?, modelo?, esfuerzo? }. */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const t = body?.titulo === undefined ? { ok: true as const, titulo: "Chat nuevo" } : validarTitulo(body.titulo);
  if (!t.ok) return NextResponse.json({ error: t.error }, { status: 400 });
  const modelo = typeof body?.modelo === "string" && /^[A-Za-z0-9._:@-]{1,100}$/.test(body.modelo) ? body.modelo : null;
  try {
    const chat = await crearChat({ titulo: t.titulo, modelo, esfuerzo: leerEsfuerzo(body?.esfuerzo) });
    return NextResponse.json({ chat }, { status: 201 });
  } catch (e) {
    if (faltaMigracion(e as any)) return NextResponse.json({ error: AVISO_FALTA_MIGRACION }, { status: 503 });
    return NextResponse.json({ error: "No se pudo crear el chat." }, { status: 500 });
  }
}
