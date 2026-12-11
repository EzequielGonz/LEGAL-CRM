import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { AVISO_SIN_CLAVE_CLAUDE, hayClaveClaude, listarModelosClaude, mensajeErrorClaude, modeloPredeterminadoEnv } from "@/lib/claude/cliente";
import { elegirModelo, opcionParaPantalla } from "@/lib/claude/modelos";
import { resumenPresupuestoClaude } from "@/lib/presupuesto/servidor";

export const dynamic = "force-dynamic";

/**
 * Lo que necesitan los selectores de Claude (pantalla /claude e interruptores
 * «Usar Claude»): si hay clave, los modelos de la API de modelos (en vivo, con
 * memoria de 10 min), el predeterminado y el tope del mes. Sin clave no rompe:
 * devuelve el aviso para mostrar.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!hayClaveClaude()) return NextResponse.json({ hayClave: false, aviso: AVISO_SIN_CLAVE_CLAUDE, modelos: [], predeterminado: null, presupuesto: null }, { headers: { "Cache-Control": "no-store" } });
  const presupuesto = await resumenPresupuestoClaude();
  try {
    const lista = await listarModelosClaude();
    const pred = elegirModelo(lista, null, modeloPredeterminadoEnv());
    return NextResponse.json({ hayClave: true, aviso: null, modelos: lista.map(opcionParaPantalla), predeterminado: pred?.id ?? null, presupuesto }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ hayClave: true, aviso: `No pude leer los modelos de Claude: ${mensajeErrorClaude(e)}`, modelos: [], predeterminado: null, presupuesto }, { headers: { "Cache-Control": "no-store" } });
  }
}
