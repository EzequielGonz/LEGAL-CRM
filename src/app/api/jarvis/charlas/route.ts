import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { listarHistorial } from "@/lib/jarvis/historial-servidor";
import { esOrigen } from "@/lib/jarvis/lista-unida";
import { esSlugPerfil } from "@/lib/marca";

export const dynamic = "force-dynamic";

const SIN_CACHE = { "Cache-Control": "no-store" };

/**
 * GET ?perfil=&origen=&q=&pedidos=1&archivadas=1 → la lista unida (plano 02 §3.10). Con `perfil`, solo las charlas de
 * Jarvis de ese negocio; sin él, las de todos, las de Claude y los trabajos de código.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const q = new URL(request.url).searchParams;
  const perfil = q.get("perfil") || null;
  if (perfil !== null && !esSlugPerfil(perfil)) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  const origen = q.get("origen");
  try {
    const r = await listarHistorial({ perfil, origen: esOrigen(origen) ? origen : null, busqueda: q.get("q"), conPedidos: q.get("pedidos") === "1", archivadas: q.get("archivadas") === "1" });
    return NextResponse.json(r, { headers: SIN_CACHE });
  } catch (err) {
    console.error("[jarvis/charlas]", err);
    return NextResponse.json({ error: "No se pudieron leer las charlas anteriores." }, { status: 500 });
  }
}
