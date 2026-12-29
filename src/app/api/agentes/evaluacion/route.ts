import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { correrEvaluacion } from "@/lib/agentes/servicio";
import { UMBRALES_PROPUESTOS } from "@/lib/agentes/evaluacion";
import { LecturaEvaluacionError, resultadosEvaluacionDelRubro } from "@/lib/agentes/resultados-evaluacion";
import { createAdminClient } from "@/lib/supabase/admin";
import { agenteDelPerfil, faltaColumna, responderError, soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";

/**
 * «Ver resultados»: corre los casos de control DEL PERFIL sobre un bot del
 * perfil y guarda el resumen. GET ?perfil= → últimos resultados y
 * comparaciones del rubro, y umbrales fijos. POST { perfil, clave, variante?, proveedor?, soloReservados? }.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = soloDelPerfil(request);
  if (!sp.ok) return sp.response;
  const s = createAdminClient();
  // 19/12 · El filtro por bots del rubro va en la consulta, antes del límite (auditoría de Codex del 12/12):
  // los resultados recientes de otro perfil ya no vacían el historial de este.
  const [res, comp] = await Promise.all([
    resultadosEvaluacionDelRubro(s, sp.p.rubroId, 100).then(
      (filas) => ({ ok: true as const, filas }),
      (err: unknown) => ({ ok: false as const, err }),
    ),
    s.from("model_comparisons").select("*").eq("rubro_id", sp.p.rubroId).order("created_at", { ascending: false }).limit(10),
  ]);
  if (!res.ok) {
    console.error("[agentes/evaluacion] Lectura fallida:", res.err instanceof LecturaEvaluacionError ? res.err.causa : res.err);
    return NextResponse.json({ error: "No se pudieron leer los resultados de evaluación." }, { status: 500 });
  }
  // Sin la migración 0675 no hay columna rubro_id: no se muestran comparaciones antes que mostrar las de otro rubro.
  // Cualquier otra falla de lectura es un error, no una lista vacía.
  if (comp.error && !faltaColumna(comp.error)) {
    console.error("[agentes/evaluacion] Lectura de comparaciones fallida:", comp.error);
    return NextResponse.json({ error: "No se pudieron leer las comparaciones de modelos." }, { status: 500 });
  }
  const comparaciones = comp.error ? [] : comp.data ?? [];
  return NextResponse.json({ umbrales: UMBRALES_PROPUESTOS, resultados: res.filas, comparaciones });
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  const ag = await agenteDelPerfil(body?.clave, sp.p.rubroId);
  if (!ag.ok) return ag.response;
  try {
    const r = await correrEvaluacion({ clave: ag.agente.clave, soloRubro: sp.p.perfil, variante: body?.variante, proveedor: body?.proveedor === "simulado" ? "simulado" : undefined, soloReservados: body?.soloReservados === true });
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    return responderError(err);
  }
}
