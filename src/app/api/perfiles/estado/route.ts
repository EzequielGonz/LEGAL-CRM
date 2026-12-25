import { NextResponse } from "next/server";
import { leerRubrosActivos, loadPerfiles } from "@/lib/perfiles-stats";
import { AREAS_DE_PERFIL, resumenCifrasConMemoria } from "@/lib/cartera-servidor";
import { requireSession } from "@/lib/acceso/autorizacion";


export const dynamic = "force-dynamic";

/**
 * Vista previa de cada perfil (la pantalla de perfiles la consulta
 * periódicamente). Con ?cifras=1 también devuelve «Esta semana» y la
 * última base de cada perfil (22/10: antes esas cifras quedaban fijas
 * hasta recargar la página).
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  // 10/12: ?fresco=1 después de pausar o lanzar: no usa la copia guardada de esta instancia.
  // 20/12 (ola 1, velocidad): se leen primero los rubros (60 s en caché) y con ellos se piden a la vez las
  // tarjetas y las cifras de la semana. Antes las cifras esperaban a que terminaran las tarjetas (dos tiempos
  // sumados en cada consulta periódica). Además usa la misma memoria que la pantalla de Perfiles (misma clave).
  // 24/12: si los rubros no se pudieron leer, error (el navegador conserva las tarjetas y avisa que no actualizó).
  const rubros = await leerRubrosActivos().catch(() => null);
  if (!rubros) return NextResponse.json({ error: "No se pudieron leer los perfiles. Probá de nuevo." }, { status: 503 });
  const fresco = url.searchParams.get("fresco") === "1";
  const conCifras = url.searchParams.get("cifras") === "1";
  const [perfiles, filas] = await Promise.all([
    loadPerfiles(rubros, { fresco }),
    conCifras ? Promise.all(rubros.map(async (p) => [p.id, await resumenCifrasConMemoria(p.id, AREAS_DE_PERFIL[p.slug] ?? [p.slug]).catch(() => null)] as const)) : Promise.resolve(null),
  ]);
  if (!filas) return NextResponse.json({ perfiles });
  return NextResponse.json({ perfiles, cifras: Object.fromEntries(filas) }, { headers: { "Cache-Control": "no-store" } });
}
