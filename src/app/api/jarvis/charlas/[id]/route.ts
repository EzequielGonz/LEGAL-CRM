import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esIdCharla } from "@/lib/asistente/charlas";
import { leerChat } from "@/lib/claude/servidor";
import { cambiarCharla, leerCharlaJarvis, NoEsDeEsteNegocio } from "@/lib/jarvis/historial-servidor";
import { esSlugPerfil } from "@/lib/marca";

export const dynamic = "force-dynamic";

/**
 * Una conversación (plano 02 §3.10).
 * GET ?perfil=&origen=claude → la charla. Las viejas de Claude no tienen negocio: solo se abren sin `perfil`.
 * PATCH { perfil?, titulo?, modelo?, esfuerzo?, estilo?, busquedaWeb?, conexiones?, instrucciones?, fijar?, archivar? }
 *   Nada se borra: `archivar: false` la recupera.
 */
type Props = { params: Promise<{ id: string }> };

const noEsta = () => NextResponse.json({ error: new NoEsDeEsteNegocio().message }, { status: 404 });

export async function GET(request: Request, props: Props) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const q = new URL(request.url).searchParams;
  const perfil = q.get("perfil") || null;
  if (perfil !== null && !esSlugPerfil(perfil)) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  if (!esIdCharla(id)) return noEsta();
  try {
    if (q.get("origen") === "claude") {
      const chat = perfil ? null : await leerChat(id);
      return chat ? NextResponse.json({ origen: "claude", ...chat }, { headers: { "Cache-Control": "no-store" } }) : noEsta();
    }
    return NextResponse.json({ origen: "jarvis", ...(await leerCharlaJarvis(id, perfil)) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof NoEsDeEsteNegocio) return noEsta();
    console.error("[jarvis/charlas/id]", err);
    return NextResponse.json({ error: "No se pudo abrir la charla." }, { status: 500 });
  }
}

export async function PATCH(request: Request, props: Props) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const perfil = body?.perfil || null;
  if (perfil !== null && !esSlugPerfil(perfil)) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  try {
    if (!(await cambiarCharla(id, perfil, body))) return NextResponse.json({ error: "Falta activar el historial de Jarvis: por ahora eso queda en este navegador.", code: "sin_base" }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof NoEsDeEsteNegocio) return noEsta();
    if ((err as Error).message === "Nada para cambiar.") return NextResponse.json({ error: "Nada para cambiar." }, { status: 400 });
    console.error("[jarvis/charlas/id]", err);
    return NextResponse.json({ error: "No se pudo cambiar la charla." }, { status: 500 });
  }
}
