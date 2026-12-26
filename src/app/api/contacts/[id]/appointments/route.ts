import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createAppointment, hayOtraCita } from "@/lib/agenda";
import { validarHorario } from "@/lib/agenda-vista";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { exigir } from "@/lib/base/resultado";
import { esUuid } from "@/lib/rutas/comprobar";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

/**
 * Agenda manual: el administrador agenda una cita directamente desde la
 * ficha del prospecto (ej. porque coordinó por teléfono), sin pasar por la
 * herramienta del agente IA ni por `consultar_disponibilidad`. A propósito
 * no dispara `notifyAdminOfClosedAppointment`: esa notificación existe para
 * avisarle al administrador de una cita que agendó la IA sin que él
 * estuviera en la conversación — acá ya la está cargando él mismo.
 * 25/12: mismas reglas que mover una cita: no se agenda en el pasado y, si se pisa con otra, avisa (409) salvo que se
 * confirme con `permitir_superposicion`.
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("agendar la cita");
  if (freno) return freno;
  if (!esUuid(params.id)) return NextResponse.json({ error: "Prospecto no encontrado" }, { status: 404 });
  const cuerpo = await request.json().catch(() => null);
  if (!cuerpo || typeof cuerpo !== "object") return NextResponse.json({ error: "El pedido no trae un JSON válido." }, { status: 400 });
  const { starts_at, duration_minutes, consultation_type, permitir_superposicion } = cuerpo as Record<string, any>;

  if (!starts_at) {
    return NextResponse.json({ error: "Falta 'starts_at'" }, { status: 400 });
  }

  const supabase = createAdminClient();
  // 25/12: una falla de la base no es lo mismo que «no existe».
  let contact;
  try {
    contact = exigir(await supabase.from("contacts").select("area").eq("id", params.id).maybeSingle(), "leer el prospecto");
  } catch (err) {
    return respuestaErrorInterno(err, "contacts/[id]/appointments");
  }

  if (!contact) return NextResponse.json({ error: "Prospecto no encontrado" }, { status: 404 });
  const ajeno = rechazoDeOtroPerfil(request, { area: contact.area }, cuerpo);
  if (ajeno) return ajeno;

  const start = new Date(starts_at);
  if (Number.isNaN(start.getTime())) {
    return NextResponse.json({ error: "Fecha/hora inválida" }, { status: 400 });
  }
  const minutos = Number(duration_minutes) || 30;
  const mal = validarHorario(start.toISOString(), minutos);
  if (mal) return NextResponse.json({ error: mal }, { status: 400 });
  const end = new Date(start.getTime() + minutos * 60000);

  try {
    if (!permitir_superposicion && (await hayOtraCita(contact.area, { starts_at: start.toISOString(), ends_at: end.toISOString() }))) {
      return NextResponse.json({ error: "Ya hay otra cita en ese horario.", code: "superposicion" }, { status: 409 });
    }
    const appointment = await createAppointment({
      contactId: params.id,
      area: contact.area,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      consultationType: consultation_type || undefined,
    });
    return NextResponse.json({ ok: true, appointment });
  } catch (err: any) {
    return respuestaErrorInterno(err, "contacts/[id]/appointments", 500);
  }
}
