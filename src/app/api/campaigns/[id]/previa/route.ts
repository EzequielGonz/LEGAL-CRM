import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { controlPerfilCampana, perfilDelPedido } from "@/lib/campanas/perfil-campana";
import { esMotivoPrevia } from "@/lib/campanas/previa";
import { listaDePrevia, resumenDePrevia } from "@/lib/campanas/previa-respuesta";
import { leerPreviaDeCampana } from "@/lib/campanas/previa-servidor";
import { esUuid } from "@/lib/rutas/comprobar";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SIN_MEMORIA = { "Cache-Control": "private, no-store" };
const responder = (cuerpo: unknown, status = 200) => NextResponse.json(cuerpo, { status, headers: SIN_MEMORIA });
const noSePudo = (id: string, e: unknown) => {
  console.error(`[campañas] previa ${id} sin calcular:`, (e as { message?: string })?.message ?? e);
  return responder({ error: "No se pudo calcular qué saldría. Probá de nuevo." }, 503);
};

/**
 * «Antes de lanzar» (25/12): qué saldría de esta campaña. Solo lectura.
 *   GET ?perfil=…                     → cantidades por motivo, ficha y huella (sin datos de personas)
 *   GET ?perfil=…&motivo=…&pagina=N   → la lista exacta de ese motivo
 */
export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const { id } = await props.params;
  if (!esUuid(id)) return responder({ error: "Campaña no válida." }, 400);
  const q = new URL(request.url).searchParams;
  const motivo = q.get("motivo");
  if (motivo !== null && !esMotivoPrevia(motivo)) return responder({ error: "Ese motivo no existe." }, 400);

  const { data: campana, error } = await createAdminClient().from("campaigns").select("id, area").eq("id", id).maybeSingle();
  if (error) return noSePudo(id, error);
  if (!campana) return responder({ error: "Esa campaña no existe." }, 404);
  const fuera = controlPerfilCampana(campana.area, perfilDelPedido({ url: request.url, referer: request.headers.get("referer") }));
  if (fuera) return responder({ error: fuera.error }, fuera.status);

  try {
    const calculo = await leerPreviaDeCampana(id);
    if (!calculo) return responder({ error: "Esa campaña no existe." }, 404);
    return responder(motivo ? listaDePrevia(calculo, motivo, Number(q.get("pagina") ?? 1)) : resumenDePrevia(calculo));
  } catch (e) {
    return noSePudo(id, e);
  }
}
