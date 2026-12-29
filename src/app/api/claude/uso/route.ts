import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { resumenPresupuestoClaude } from "@/lib/presupuesto/servidor";
import { leerUsoOrganizacion } from "@/lib/claude/uso-servidor";

export const dynamic = "force-dynamic";

/**
 * Bloque «Uso» de /claude (ORDENES 20): gasto de API del panel contra el tope y,
 * si hay ANTHROPIC_ADMIN_KEY, el costo de la organización en el mes (memoria de
 * 5 minutos). Si algo falla lo dice en una línea; no rompe la pantalla.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const [presupuesto, organizacion] = await Promise.all([resumenPresupuestoClaude(), leerUsoOrganizacion()]);
  return NextResponse.json({ presupuesto, organizacion }, { headers: { "Cache-Control": "no-store" } });
}
