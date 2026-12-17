import { NextResponse } from "next/server";
import { AssignmentError, templateOptions } from "@/lib/plantillas";
import { purposeInfo, type TemplatePurpose } from "@/lib/plantillas/catalogo";
import { requireSession } from "@/lib/acceso/autorizacion";
import { perfilActivoApi } from "@/lib/perfil-activo";
import { rubroIdDe } from "@/lib/indicadores";

export const dynamic = "force-dynamic";

/**
 * Plantillas asignadas a una línea para un propósito, con lo que impide usar cada una.
 * 06/12 (revisión de Ingeniería): el perfil se pide (`perfil`, o el perfil activo) y la línea tiene
 * que ser de ese perfil; si no, 403. Nada de un rubro se lee desde otro.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  const lineId = url.searchParams.get("line_id") ?? "";
  const purpose = url.searchParams.get("purpose") ?? "campana";
  if (!lineId) return NextResponse.json({ opciones: [] });
  if (!purposeInfo(purpose)) return NextResponse.json({ error: "Propósito desconocido" }, { status: 400 });
  const perfil = await perfilActivoApi(url.searchParams.get("perfil"));
  const rubroId = perfil ? rubroIdDe(perfil) : null;
  if (!rubroId) return NextResponse.json({ error: "Falta indicar el perfil." }, { status: 400 });
  try {
    const opciones = await templateOptions(lineId, purpose as TemplatePurpose, rubroId);
    return NextResponse.json({ opciones });
  } catch (err) {
    if (err instanceof AssignmentError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: "No se pudieron leer las plantillas de la línea." }, { status: 500 });
  }
}
