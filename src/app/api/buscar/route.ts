import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { perfilActivoApi } from "@/lib/perfil-activo";
import { createAdminClient } from "@/lib/supabase/admin";
import { textoBusquedaSeguro } from "@/lib/busqueda";
import { armarOrBusqueda } from "@/lib/contactos/consulta";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { rubroIdDe } from "@/lib/indicadores";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { debeBuscarEnServidor, resultadosDelServidor, TOPE_POR_GRUPO, type FilasServidor } from "@/lib/paleta-busqueda";

export const dynamic = "force-dynamic";

/**
 * Búsqueda de la paleta Ctrl+K (B1): contactos, chats y campañas del perfil activo.
 * Rubros separados: la consulta filtra por rubro y por área en la base, y `resultadosDelServidor`
 * vuelve a filtrar antes de responder. Sin sesión no responde; sin perfil válido, 400.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = new URL(request.url).searchParams;
  const perfil = await perfilActivoApi(sp.get("perfil"));
  if (!perfil) return NextResponse.json({ error: "Falta indicar el perfil." }, { status: 400 });
  const rubroId = rubroIdDe(perfil);
  const areas = AREAS_DE_PERFIL[perfil] ?? [];
  const q = textoBusquedaSeguro(sp.get("q"), 60);
  if (!rubroId || !areas.length || !debeBuscarEnServidor(q)) return NextResponse.json({ resultados: [] });

  try {
    const db = createAdminClient();
    const filtro = armarOrBusqueda(q);
    const [contactos, campanas] = await Promise.all([
      filtro
        ? db.from("contacts").select("id, full_name, phone, area, rubro_id").eq("rubro_id", rubroId).or(filtro).limit(TOPE_POR_GRUPO * 2)
        : Promise.resolve({ data: [], error: null }),
      db.from("campaigns").select("id, name, status, area").in("area", areas).is("archived_at", null).ilike("name", `%${q}%`).order("created_at", { ascending: false }).limit(TOPE_POR_GRUPO),
    ]);
    if (contactos.error) throw contactos.error;
    if (campanas.error) throw campanas.error;
    const ids = (contactos.data ?? []).map((c: { id: string }) => c.id);
    let chats: FilasServidor["chats"] = [];
    if (ids.length) {
      const r = await db
        .from("conversations")
        .select("id, area, last_message_at, contacts(full_name, phone)")
        .in("contact_id", ids)
        .in("area", areas)
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .limit(TOPE_POR_GRUPO);
      if (r.error) throw r.error;
      chats = (r.data ?? []) as unknown as FilasServidor["chats"];
    }
    const resultados = resultadosDelServidor(
      { contactos: (contactos.data ?? []) as FilasServidor["contactos"], chats, campanas: (campanas.data ?? []) as FilasServidor["campanas"] },
      perfil,
      rubroId,
      areas,
    );
    return NextResponse.json({ resultados }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return respuestaErrorInterno(error, "buscar (paleta)");
  }
}
