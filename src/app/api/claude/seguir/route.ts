import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { leerBitacora } from "@/lib/cerebro/nucleo/bitacora-servidor";

export const dynamic = "force-dynamic";

/**
 * «Seguí donde lo dejaste» de /claude (12/12): lo último de la bitácora común del Cerebro (lo que hicieron Claude, Gemini, Jarvis, la
 * Oficina y el agente). Solo lectura; la bitácora ya está tapada de datos personales al anotarla. Sin la tabla, devuelve
 * la lista vacía y el aviso: la pantalla sigue con los chats y las sesiones.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const b = await leerBitacora(8);
  const entradas = b.entradas.map((e) => ({ pieza: e.pieza, rubro_id: e.rubro_id, que_hizo: e.que_hizo, pendiente: e.pendiente, referencia: e.referencia, created_at: e.created_at }));
  return NextResponse.json({ disponible: b.disponible, aviso: b.aviso ?? null, entradas }, { headers: { "Cache-Control": "no-store" } });
}
