import { NextResponse } from "next/server";
import { esUuid } from "@/lib/rutas/comprobar";
import { requireSession } from "@/lib/acceso/autorizacion";
import { exportarCorpus, sembrarCasosControl, sembrarCorpus, sembrarModulos } from "@/lib/agentes/servicio";
import { planDistribucion } from "@/lib/agentes/corpus";
import { createAdminClient } from "@/lib/supabase/admin";
import { RUBRO_IDS } from "@/lib/rubros";
import { responderError, soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";

const SLUG: Record<string, string> = Object.fromEntries(Object.entries(RUBRO_IDS).map(([k, v]) => [v, k]));

/**
 * Corpus revisable. GET ?perfil= → conjuntos, casos DEL PERFIL (sin datos reales) y plan de
 * distribución. POST { accion: "sembrar" } siembra el piloto;
 * POST { accion: "exportar", setId, particion } devuelve el JSONL validado
 * (no sube nada a ningún proveedor). PATCH { perfil, id, revision, correccion? } revisa un caso del perfil.
 * 05/12: «sembrar» y «exportar» son de mantenimiento y abarcan todos los rubros (semillas fijas del
 * código, sin datos de prospectos); la lectura y la revisión van por perfil.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = soloDelPerfil(request);
  if (!sp.ok) return sp.response;
  const s = createAdminClient();
  const [{ data: sets }, { data: casos }] = await Promise.all([
    s.from("training_sets").select("*").order("created_at"),
    s.from("training_cases").select("id, set_id, clave, familia, rubro_id, area, modo, particion, revision, regla, procedencia, created_at").eq("rubro_id", sp.p.rubroId).order("clave"),
  ]);
  const plan = planDistribucion((casos ?? []).map((c: any) => ({ rubro: SLUG[c.rubro_id] ?? "juridico", particion: c.particion, revision: c.revision })));
  return NextResponse.json({ sets: sets ?? [], casos: casos ?? [], plan });
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  try {
    if (body?.accion === "sembrar") return NextResponse.json({ ok: true, ...(await sembrarModulos()), ...(await sembrarCasosControl()), ...(await sembrarCorpus()) });
    if (body?.accion === "exportar") {
      if (!["entrenamiento", "validacion", "reservado"].includes(body?.particion)) return NextResponse.json({ error: "Partición no válida." }, { status: 400 });
      const r = await exportarCorpus(String(body?.setId ?? ""), body.particion);
      return NextResponse.json({ ok: true, ...r });
    }
    return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  } catch (err) {
    return responderError(err);
  }
}

export async function PATCH(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  if (!["pendiente", "aprobado", "rechazado"].includes(body?.revision)) return NextResponse.json({ error: "Revisión no válida." }, { status: 400 });
  const cambios: Record<string, unknown> = { revision: body.revision, revisado_por: "operador", revisado_at: new Date().toISOString() };
  if (typeof body?.correccion === "string" && body.correccion.trim()) cambios.respuesta_correcta = body.correccion.trim().slice(0, 1200);
  if (!esUuid(body?.id)) return NextResponse.json({ error: "Caso no válido." }, { status: 400 });
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  const { data, error } = await createAdminClient().from("training_cases").update(cambios).eq("id", body.id).eq("rubro_id", sp.p.rubroId).select("id");
  if (error) return NextResponse.json({ error: "No se pudo guardar la revisión." }, { status: 500 });
  if (!(data ?? []).length) return NextResponse.json({ error: "Ese caso no existe en este perfil." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
