import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";
import { ExtraccionError } from "@/lib/marketing/extraer";
import { cantidadPorBusqueda, encolarReserva, reservarBusquedas } from "@/lib/marketing/limites-outscraper";

export const dynamic = "force-dynamic";

const MAX_ZONES = 300;

/**
 * Cola de búsquedas de Google Maps (barrido nacional). POST carga una
 * búsqueda por cada ciudad/zona; el cron las va corriendo de a una.
 * GET lista las últimas. DELETE saca de la cola las que todavía no corrieron.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const rechazo = rechazoDeOtroPerfil(request, { perfil: "marketing" });
  if (rechazo) return rechazo;
  const freno = respuestaDiferidoFrenado("encolar búsquedas");
  if (freno) return freno;
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Body inválido" }, { status: 400 });

  const { rubro, zonas, cantidad } = body as { rubro?: string; zonas?: string[]; cantidad?: number };

  const rubroClean = (rubro ?? "").trim();
  if (!rubroClean) return NextResponse.json({ error: "Falta el rubro a buscar" }, { status: 400 });

  const zonasClean = Array.from(
    new Set((zonas ?? []).map((z) => String(z).trim()).filter((z) => z.length > 0 && z.length <= 120))
  );
  if (zonasClean.length === 0) {
    return NextResponse.json({ error: "Cargá al menos una ciudad o zona" }, { status: 400 });
  }
  if (zonasClean.length > MAX_ZONES) {
    return NextResponse.json({ error: `Máximo ${MAX_ZONES} zonas por carga` }, { status: 400 });
  }

  try {
    // 25/12: el tope del día es el mismo de Extraer negocios; el barrido entero tiene que entrar.
    await encolarReserva(await reservarBusquedas({ rubro: rubroClean, zonas: zonasClean, cantidad: cantidadPorBusqueda(cantidad, 40) }));
  } catch (err) {
    if (err instanceof ExtraccionError) return NextResponse.json({ error: err.message }, { status: err.status });
    return respuestaErrorInterno(err, "marketing/scraping/queue");
  }

  return NextResponse.json({ ok: true, encoladas: zonasClean.length });
}

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const rechazo = rechazoDeOtroPerfil(request, { perfil: "marketing" });
  if (rechazo) return rechazo;
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("marketing_scrape_jobs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  return NextResponse.json({ jobs: data ?? [] });
}

export async function DELETE(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const rechazo = rechazoDeOtroPerfil(request, { perfil: "marketing" });
  if (rechazo) return rechazo;
  const supabase = createAdminClient();
  // 13/11: nada se borra. Las búsquedas pendientes pasan a «cancelada» y quedan en el historial.
  const { data, error } = await (supabase.from("marketing_scrape_jobs") as any)
    .update({ status: "cancelada", finished_at: new Date().toISOString(), error: "Cancelada desde el panel antes de ejecutarse" })
    .eq("status", "pendiente")
    .select("id");
  if (error) return respuestaErrorInterno(error, "marketing/scraping/queue");
  return NextResponse.json({ ok: true, canceladas: (data ?? []).length });
}
