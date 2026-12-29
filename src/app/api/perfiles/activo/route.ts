import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esSlugPerfil } from "@/lib/marca";
import { COOKIE_PERFIL, opcionesCookiePerfil } from "@/lib/perfil-ruta";

export const dynamic = "force-dynamic";

/**
 * Recuerda el último perfil mostrado (4/12 · auditoría web). Lo llama la pantalla cuando ya está a la
 * vista, así una precarga de enlaces nunca cambia el perfil en el que la persona está trabajando.
 * No toca datos: solo escribe el recuerdo en este navegador.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const cuerpo = (await request.json().catch(() => null)) as { perfil?: unknown } | null;
  const perfil = cuerpo?.perfil;
  if (!esSlugPerfil(perfil)) return NextResponse.json({ error: "Ese perfil no existe." }, { status: 400 });
  const respuesta = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  respuesta.cookies.set(COOKIE_PERFIL, perfil, opcionesCookiePerfil());
  return respuesta;
}
