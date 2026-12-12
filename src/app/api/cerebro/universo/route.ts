import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { leerOrdenesCerebro, inicioDiaArgentino } from "@/lib/cerebro/universo-servidor";
import { ordenesDeFilas } from "@/lib/cerebro/universo";
import { respuestaErrorInterno } from "@/lib/error-publico";

export const dynamic = "force-dynamic";

/**
 * Órdenes recientes del Cerebro para el universo (12/12). La pantalla las vuelve a pedir cada minuto
 * mientras está visible: si llegó una orden nueva, viaja del núcleo a su órgano y se avisa por voz.
 * Solo lectura; sin datos de personas (títulos, estados y votos de los jefes).
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  try {
    const { ordenes, votos } = await leerOrdenesCerebro();
    if (!ordenes) return NextResponse.json({ disponible: false, ordenes: [], inicioDia: inicioDiaArgentino(new Date()) });
    return NextResponse.json({ disponible: true, ordenes: ordenesDeFilas(ordenes, votos), inicioDia: inicioDiaArgentino(new Date()) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return respuestaErrorInterno(e, "cerebro/universo");
  }
}
