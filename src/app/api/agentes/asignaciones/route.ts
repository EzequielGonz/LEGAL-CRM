import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { asignarAgente, casosDeControl, comprobarAsignacion } from "@/lib/agentes/servicio";
import { createAdminClient } from "@/lib/supabase/admin";
import { agenteDelPerfil, faltaColumna, responderError, soloDelPerfil } from "../_comun";
import { evaluacionHabilitaVersion } from "@/lib/agentes/entrenamiento-semanal";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

/**
 * Asignaciones: qué derivado/versión responde en cada perfil y área.
 * GET ?perfil= → las del perfil. POST { perfil, area, clave, version, estado, motivo?, pin }.
 * 05/12: el rubro sale del perfil (no del cuerpo), el área tiene que ser del perfil
 * y el bot, un derivado del mismo rubro.
 * Activar exige PIN (queda en access_events como asignacion_agente) y la versión publicada, o una que haya
 * ganado una comparación sin respuestas retenidas en este perfil («Comparar») Y pasado la evaluación del perfil
 * (11/12: si no, 409; comprobarAsignacion lo vuelve a exigir).
 * Si se ACTIVA una versión anterior, primero se restaura su foto como versión nueva (el bot en vivo
 * lee la fila actual de la biblioteca): nada se pisa ni se borra. 06/12: apagar o pausar solo cambia
 * la asignación (con la versión actual) y no toca la biblioteca; las validaciones corren antes de escribir.
 * Mientras la pausa general siga, una asignación activa tampoco envía nada.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = soloDelPerfil(request);
  if (!sp.ok) return sp.response;
  const { data } = await createAdminClient().from("agent_assignments").select("*").eq("rubro_id", sp.p.rubroId).order("area");
  return NextResponse.json({ asignaciones: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  if (body?.rubroId && body.rubroId !== sp.p.rubroId) return NextResponse.json({ error: "No se cruzan perfiles." }, { status: 403 });
  if (!sp.p.areas.includes(body?.area)) return NextResponse.json({ error: "Esa área no es de este perfil." }, { status: 403 });
  const estado = body?.estado;
  if (!["apagada", "activa", "pausada"].includes(estado)) return NextResponse.json({ error: "Estado no válido." }, { status: 400 });
  if (estado === "activa") {
    const freno = respuestaDiferidoFrenado("cambiar qué bot atiende");
    if (freno) return freno;
  }
  const ag = await agenteDelPerfil(body?.clave, sp.p.rubroId);
  if (!ag.ok) return ag.response;
  const pin = await confirmPin(request, body?.pin, "asignacion_agente", { perfil: sp.p.perfil, area: body?.area, clave: body?.clave, version: body?.version, estado });
  if (!pin.ok) return NextResponse.json({ error: pin.error }, { status: pin.status });
  try {
    const s = createAdminClient();
    let version = Number(body?.version ?? 0);
    if (!Number.isInteger(version) || version < 1 || version > ag.agente.version) return NextResponse.json({ error: "Esa versión no existe." }, { status: 400 });
    let ganoComparacion = false;
    let evaluacionAprobada = false;
    if (estado === "activa") {
      const { data: comp, error } = await s.from("model_comparisons").select("id").eq("rubro_id", sp.p.rubroId).eq("decision", `gana biblioteca:${ag.agente.clave}@${version}`).limit(1);
      ganoComparacion = !error && (comp ?? []).length > 0;
      if (error && !faltaColumna(error)) console.error("[agentes/asignaciones] comparaciones:", error.message);
      const publicadaEsa = ag.agente.publicacion === "publicado" && (ag.agente.version_aprobada ?? ag.agente.version) === version;
      if (!publicadaEsa && !ganoComparacion) return NextResponse.json({ error: "Para usarla en el bot, esa versión tiene que estar publicada o haber ganado una comparación sin respuestas retenidas en este perfil." }, { status: 409 });
      if (!publicadaEsa) {
        // 06/12 (revisión de Ingeniería): ganar la comparación no alcanza. Esa versión exacta también tiene que haber
        // pasado la evaluación del perfil con el umbral de la publicación (sin fallos críticos, comercial ≥ 14).
        const { data: filas, error: errEval } = await s
          .from("eval_results")
          .select("created_at, comercial, fallos_criticos, case_id, modelo_identificador")
          .eq("agente_clave", ag.agente.clave)
          .eq("version", version)
          .order("created_at", { ascending: false })
          .limit(300);
        const ev = errEval ? { habilita: false, motivo: "No se pudo leer la evaluación de esa versión." } : evaluacionHabilitaVersion((filas ?? []) as any, casosDeControl(sp.p.perfil).map((c) => c.id));
        if (!ev.habilita) {
          return NextResponse.json({ error: `Ganó la comparación, pero para activarla falta la evaluación: ${ev.motivo} Corré la evaluación del perfil o publicala.` }, { status: 409 });
        }
        evaluacionAprobada = true;
      }
    } else {
      // 06/12: apagar o pausar no toca la biblioteca: la asignación queda con la versión actual.
      version = ag.agente.version;
    }
    // 06/12: todas las validaciones antes de escribir nada (si algo falla, la biblioteca no cambió).
    comprobarAsignacion(ag.agente, { rubroId: sp.p.rubroId, version, estado, ganoComparacion, evaluacionAprobada });
    let restauradaVerificada = false;
    if (estado === "activa" && version < ag.agente.version) {
      // Restaurar la foto N como versión nueva: el bot en vivo lee la fila actual, no la foto.
      // Solo al ACTIVAR una versión anterior (06/12: apagar o pausar ya no revierte el contenido).
      const { data: foto } = await s.from("agent_library_versions").select("snapshot").eq("clave", ag.agente.clave).eq("version", version).maybeSingle();
      if (!foto) return NextResponse.json({ error: "Esa versión no tiene foto guardada: no se puede volver a ella." }, { status: 409 });
      const f = (foto as any).snapshot ?? {};
      const nueva = ag.agente.version + 1;
      const campos: Record<string, unknown> = {};
      for (const k of ["nombre", "objetivo", "modos", "limites", "conocimiento", "instrucciones"]) if (f[k] !== undefined) campos[k] = f[k];
      const { data: guardado, error } = await s.from("agent_library").update({ ...campos, version: nueva, updated_at: new Date().toISOString(), updated_by: "operador" }).eq("clave", ag.agente.clave).eq("version", ag.agente.version).select("*").maybeSingle();
      if (error || !guardado) return NextResponse.json({ error: "Otra persona cambió este bot recién. Recargá y volvé a intentar." }, { status: 409 });
      const { id: _id, ...snapshot } = guardado as any;
      await s.from("agent_library_versions").insert({ clave: ag.agente.clave, version: nueva, snapshot, motivo: `Vuelve a la versión ${version}`, created_by: "operador" });
      version = nueva;
      restauradaVerificada = true;
    }
    const asignacion = await asignarAgente({ rubroId: sp.p.rubroId, area: body.area, clave: ag.agente.clave, version, estado, ganoComparacion, evaluacionAprobada, restauradaVerificada, motivo: typeof body?.motivo === "string" ? body.motivo.slice(0, 300) : undefined });
    return NextResponse.json({ ok: true, asignacion });
  } catch (err) {
    return responderError(err);
  }
}
