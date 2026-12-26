import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { leerObjeto } from "@/lib/jarvis/contexto";
import { resolverObjeto } from "@/lib/jarvis/contexto-servidor";
import { esSlugPerfil } from "@/lib/marca";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/** GET ?tipo=…&id=…&perfil=<slug>: el nombre de lo que está abierto, para la línea «Mirando». Sin perfil, «Los cuatro». */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const q = new URL(request.url).searchParams;
  const perfil = q.get("perfil");
  const objeto = leerObjeto({ tipo: q.get("tipo"), id: q.get("id") });
  const alcance = perfil === null ? ({ tipo: "todos" } as const) : esSlugPerfil(perfil) ? ({ tipo: "perfil", perfil } as const) : null;
  if (!objeto || !alcance) return NextResponse.json({ error: "Pedido no válido." }, { status: 400 });
  const r = await resolverObjeto(alcance, objeto);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ nombre: r.mirado!.nombre }, { headers: { "Cache-Control": "private, no-store" } });
}
