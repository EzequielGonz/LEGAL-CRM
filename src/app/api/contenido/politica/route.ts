import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { rubroIdDe } from "@/lib/indicadores";
import { ContenidoError, cambiarPolitica, cambioPidePin, esCanalOTodos, validarCambioPolitica } from "@/lib/contenido/panel";
import { calendarioEnPausa, enMetricoolAFuturo, sacarDeMetricool } from "@/lib/redes/pausa";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * PATCH { perfil, canal | "todos", cambios, pin? } — pausar el calendario no
 * pide nada; habilitar la autopublicación o reanudar pide el PIN y exige
 * cuenta conectada y llamado a la acción configurado.
 */
export async function PATCH(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const rubroId = rubroIdDe(body?.perfil);
  if (!rubroId) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  if (!esCanalOTodos(body?.canal)) return NextResponse.json({ error: "Canal no válido." }, { status: 400 });
  if (body?.sacarDeMetricool === true) return sacar(rubroId);
  const v = validarCambioPolitica(body?.cambios);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  // En la preview solo se puede pausar o deshabilitar.
  const soloPausa = Object.entries(v.cambio).every(([k, x]) => (k === "habilitada" && x === false) || (k === "calendario_pausado" && x === true));
  if (!soloPausa) {
    const freno = respuestaDiferidoFrenado("cambiar la publicación automática");
    if (freno) return freno;
  }
  if (cambioPidePin(v.cambio)) {
    const pin = await confirmPin(request, body?.pin, "politica_publicacion", { perfil: rubroId, canal: body.canal, ...v.cambio });
    if (!pin.ok) return NextResponse.json({ error: pin.error }, { status: pin.status });
  }
  try {
    const politicas = await cambiarPolitica(rubroId, body.canal, v.cambio);
    // 25/12: pausar no frena lo que ya está en Metricool; se informa cuántas van a salir igual.
    const pausa = v.cambio.calendario_pausado === true || v.cambio.habilitada === false;
    return NextResponse.json({ ok: true, politicas, ...(pausa ? { enMetricool: await enMetricoolAFuturo(rubroId) } : {}) });
  } catch (err) {
    const e = err as ContenidoError;
    return NextResponse.json({ error: e.message }, { status: e.status ?? 500 });
  }
}

/** 25/12: con el calendario en pausa, borra en Metricool lo que falta publicar y lo deja «lista» en el panel. */
async function sacar(rubroId: string) {
  const freno = respuestaDiferidoFrenado("sacar publicaciones de Metricool");
  if (freno) return freno;
  try {
    if (!(await calendarioEnPausa(rubroId))) return NextResponse.json({ error: "Primero pausá el calendario." }, { status: 409 });
    const resultado = await sacarDeMetricool(rubroId);
    return NextResponse.json({ ok: true, resultado, enMetricool: await enMetricoolAFuturo(rubroId) });
  } catch (err) {
    return respuestaErrorInterno(err, "contenido/politica sacar de Metricool");
  }
}
