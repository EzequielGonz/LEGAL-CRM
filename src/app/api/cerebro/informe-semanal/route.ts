import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { requireSession } from "@/lib/acceso/autorizacion";
import { generarInformeSemanal } from "@/lib/cerebro/informe-servidor";
import { respuestaErrorInterno } from "@/lib/error-publico";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * El Cerebro aprende solo (06/12): informe semanal del panel con velocidad,
 * bots y captados por rubro (solo cifras). Lo llama una tarea programada de
 * Supabase los lunes con CRON_SECRET (migración 0691), o el panel con sesión
 * («Armar el informe ahora»). Se agrega a la memoria sin pisar ninguno.
 * La ruta es pública para el middleware y se protege acá: secreto o sesión.
 */
function cronAutorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const recibido = request.headers.get("authorization") ?? "";
  const esperado = `Bearer ${secreto}`;
  if (recibido.length !== esperado.length) return false;
  return timingSafeEqual(Buffer.from(recibido), Buffer.from(esperado));
}

export async function POST(request: Request) {
  let origen: "cron" | "panel" = "cron";
  if (!cronAutorizado(request)) {
    const auth = await requireSession(request);
    if (!auth.ok) return auth.response;
    origen = "panel";
  }
  try {
    const r = await generarInformeSemanal(origen);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r, { status: 201 });
  } catch (e) {
    return respuestaErrorInterno(e, "cerebro/informe-semanal");
  }
}
