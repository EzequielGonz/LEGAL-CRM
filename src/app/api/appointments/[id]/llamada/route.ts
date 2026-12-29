import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esUuid } from "@/lib/rutas/comprobar";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { cambiarLlamada } from "@/lib/citas/llamada";
import { cuandoTexto, type DiaHabil, type Franja } from "@/lib/citas/llamada-reglas";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoPorFila } from "@/lib/separacion-personas";

export const dynamic = "force-dynamic";

/**
 * Cambia el día (lunes a viernes) y la franja (mañana o tarde) de la llamada a un captado (05/12)
 * y reprograma sus dos recordatorios. No le avisa a la persona: el recordatorio del día antes ya dice el día nuevo.
 * body: { dia: 1..5, franja: "manana" | "tarde" }
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("cambiar la llamada");
  if (freno) return freno;
  if (!esUuid(params.id)) return NextResponse.json({ error: "Cita no válida." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  const dia = Number(body?.dia);
  const franja = body?.franja;
  if (!Number.isInteger(dia) || dia < 1 || dia > 5) return NextResponse.json({ error: "Elegí un día de lunes a viernes." }, { status: 400 });
  if (franja !== "manana" && franja !== "tarde") return NextResponse.json({ error: "Elegí mañana o tarde." }, { status: 400 });
  const ajeno = await rechazoPorFila(request, "appointments", params.id, body);
  if (ajeno) return ajeno;
  try {
    const r = await cambiarLlamada({ citaId: params.id, dia: dia as DiaHabil, franja: franja as Franja, actor: "operador", motivo: "Día del llamado elegido en Citas" });
    if (!r) return NextResponse.json({ error: "Solo se cambia el día de una llamada abierta." }, { status: 400 });
    return NextResponse.json({ ok: true, inicio: r.inicio.toISOString(), texto: cuandoTexto(r.inicio) });
  } catch (err) {
    return respuestaErrorInterno(err, "appointments/[id]/llamada");
  }
}
