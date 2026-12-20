import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { validarPedidoDecision } from "@/lib/decisiones/reglas";
import { guardarDecision } from "@/lib/decisiones/servidor";

export const dynamic = "force-dynamic";

/**
 * Tilde o cruz del dueño sobre un asunto de la columna de decisiones (Ola 1, pista B, 20/12).
 * La pantalla manda solo perfil, clave y decisión; el servidor vuelve a detectar el asunto y arma lo que se guarda.
 * Nunca recibe ni guarda claves. Una propuesta aprobada no aplica nada sola (orden 32): queda registrada.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const cuerpo = await request.json().catch(() => null);
  const v = validarPedidoDecision(cuerpo);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const r = await guardarDecision(v.pedido, { codigoAnterior: Boolean(auth.session.c6) });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ ok: true });
}
