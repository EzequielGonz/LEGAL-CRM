import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esUuid } from "@/lib/rutas/comprobar";
import { ensureOpportunity, logOpportunityEvent } from "@/lib/opportunities";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { exigir } from "@/lib/base/resultado";
import { hayOtraCita } from "@/lib/agenda";
import { accionesDeCita, validarHorario } from "@/lib/agenda-vista";
import { cerrarPreguntaDelDia, programarTareasLlamada } from "@/lib/citas/llamada";
import { fechaHoraAR } from "@/lib/fecha-ar";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";

/**
 * Mueve una cita abierta a otra fecha y hora (22/11). No envía mensajes. Las citas de Fase 2 con la IA no se mueven
 * desde acá. Si el horario se pisa con otra cita del equipo del mismo perfil, avisa (409) salvo que se confirme.
 * body: { starts_at (ISO), duration_minutes?, nota?, permitir_superposicion? }
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("mover la cita");
  if (freno) return freno;
  if (!esUuid(params.id)) return NextResponse.json({ error: "Cita no válida." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  const inicio = typeof body?.starts_at === "string" && !Number.isNaN(Date.parse(body.starts_at)) ? new Date(body.starts_at).toISOString() : null;
  const supabase = createAdminClient();
  // 25/12: una falla de la base no es lo mismo que «no existe».
  let cita;
  try {
    cita = exigir(await supabase.from("appointments").select("id, area, status, kind, contact_id, conversation_id, starts_at, ends_at").eq("id", params.id).maybeSingle(), "leer la cita");
  } catch (err) {
    return respuestaErrorInterno(err, "appointments/[id]/mover");
  }
  if (!cita) return NextResponse.json({ error: "Esa cita no existe." }, { status: 404 });
  const ajeno = rechazoDeOtroPerfil(request, { area: cita.area }, body);
  if (ajeno) return ajeno;
  const dur = Number(body?.duration_minutes) || Math.round((Date.parse(cita.ends_at) - Date.parse(cita.starts_at)) / 60000) || 30;
  const mal = validarHorario(inicio, dur);
  if (mal) return NextResponse.json({ error: mal }, { status: 400 });
  if (!accionesDeCita(cita as any).mover) return NextResponse.json({ error: cita.kind === "ia" ? "Las citas de Fase 2 con la IA no se mueven desde acá." : "Solo se mueve una cita pendiente o confirmada." }, { status: 400 });
  const nuevo = { starts_at: inicio!, ends_at: new Date(Date.parse(inicio!) + dur * 60000).toISOString() };

  // Las llamadas a captados no ocupan un turno del equipo: no cuentan para la superposición.
  if (!body?.permitir_superposicion && cita.kind !== "llamada") {
    // 19/12: si no se pudo ver si se pisa con otra cita, no se mueve (antes podía quedar un doble turno).
    try {
      if (await hayOtraCita(cita.area, nuevo, cita.id)) return NextResponse.json({ error: "Ya hay otra cita en ese horario.", code: "superposicion" }, { status: 409 });
    } catch (err) {
      return respuestaErrorInterno(err, "appointments/[id]/mover: superposición");
    }
  }
  // Una llamada movida por el equipo queda con el día elegido (no se le vuelve a preguntar).
  const { error } = await supabase.from("appointments").update(cita.kind === "llamada" ? { ...nuevo, llamada_estado: "confirmado" } as any : nuevo).eq("id", cita.id);
  if (error) return respuestaErrorInterno(error, "appointments/[id]/mover");
  // 05/12: la llamada a un captado mueve también sus dos recordatorios.
  if (cita.kind === "llamada") {
    // 25/12: igual que al elegir el día en Citas. Si no, el aviso rojo de la pregunta quedaba pegado.
    await cerrarPreguntaDelDia(cita.id);
    try {
      await programarTareasLlamada(cita.id);
    } catch (err) {
      console.error("[agenda] No se pudieron reprogramar los recordatorios de la llamada:", err);
    }
  }
  try {
    const nota = typeof body?.nota === "string" ? body.nota.trim().slice(0, 500) : "";
    const opp = await ensureOpportunity({ contactId: cita.contact_id, conversationId: cita.conversation_id, actor: "operador" });
    await logOpportunityEvent({ opportunityId: opp.id, actor: "operador", dimension: "ficha", from: `cita del ${fechaHoraAR(cita.starts_at)}`, to: `cita del ${fechaHoraAR(nuevo.starts_at)}`, reason: nota || "Cita movida desde Citas", detail: { cita_id: cita.id } });
  } catch (err) {
    console.error("[agenda] No se pudo registrar el cambio de horario:", err);
  }
  return NextResponse.json({ ok: true, cita: { id: cita.id, ...nuevo } });
}
