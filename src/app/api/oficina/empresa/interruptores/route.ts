import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { motivoDiferidoFrenado } from "@/lib/entorno/diferidos";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { SLUGS_PERFIL } from "@/lib/marca";
import { leerPedidoInterruptor } from "@/lib/oficina/empresa/interruptores";
import { cambiarInterruptor, estadoInterruptores } from "@/lib/oficina/empresa/interruptores-servidor";

export const dynamic = "force-dynamic";

/**
 * Interruptores de la empresa por rubro (25/12): supervisión, propuestas, salidas y publicación.
 * GET: solo lee. PATCH { rubro, interruptor, prender, estaba, dias?, pin }: cambia uno solo, con el código.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json(await estadoInterruptores(), { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const cuerpo = await request.json().catch(() => null);
  const leido = leerPedidoInterruptor(cuerpo, SLUGS_PERFIL);
  if (!leido.ok) return NextResponse.json({ error: leido.error }, { status: 400 });
  const entorno = motivoDiferidoFrenado("cambiar los permisos de la empresa");
  if (entorno) return NextResponse.json({ error: entorno }, { status: 409 });
  try {
    const p = leido.pedido;
    const codigo = await confirmPin(request, (cuerpo as { pin?: unknown }).pin, "ajuste_autorizado", { que: "interruptor_empresa", rubro: p.rubro, interruptor: p.interruptor, prender: p.prender, dias: p.dias });
    if (!codigo.ok) return NextResponse.json({ error: codigo.error }, { status: codigo.status });
    const r = await cambiarInterruptor(p, `panel · sesión ${auth.session.sid.slice(0, 8)}`);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(await estadoInterruptores(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return respuestaErrorInterno(e, "oficina/empresa/interruptores");
  }
}
