import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { AVISO_SIN_CLAVE_CLAUDE, hayClaveClaude, listarModelosClaude, mensajeErrorClaude, modeloPredeterminadoEnv } from "@/lib/claude/cliente";
import { modeloEquilibrado, opcionParaPantalla } from "@/lib/claude/modelos";
import { ID_GEMINI } from "@/lib/claude/conexiones";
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
  // Gemini va en el mismo selector (si hay clave): pasa por el tope de Gemini, no por el de Claude.
  const gemini = (process.env.GEMINI_API_KEY ?? "").trim()
    ? { id: ID_GEMINI, nombre: "Gemini", esfuerzos: [] as never[], imagenes: true, pdf: true, pensamiento: false, precioEntradaMillon: 0, precioSalidaMillon: 0, precioEstimado: true, proveedor: "gemini" as const }
    : null;
  if (!hayClaveClaude()) return NextResponse.json({ hayClave: false, gemini, aviso: AVISO_SIN_CLAVE_CLAUDE, modelos: [], predeterminado: null, presupuesto: null }, { headers: { "Cache-Control": "no-store" } });
  const presupuesto = await resumenPresupuestoClaude();
  try {
    const lista = await listarModelosClaude();
    // 11/12: por defecto uno equilibrado: la Sonnet más nueva para el chat y para el agente (el dueño pidió bajar el modelo según la tarea porque tiene poco uso). Opus queda a un clic en la caja.
    const pred = modeloEquilibrado(lista, "sonnet", modeloPredeterminadoEnv());
    const predAgente = modeloEquilibrado(lista, "sonnet", null);
    return NextResponse.json({ hayClave: true, aviso: null, gemini, modelos: lista.map(opcionParaPantalla), predeterminado: pred?.id ?? null, predeterminadoAgente: predAgente?.id ?? null, presupuesto }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ hayClave: true, gemini, aviso: `No pude leer los modelos de Claude: ${mensajeErrorClaude(e)}`, modelos: [], predeterminado: null, predeterminadoAgente: null, presupuesto }, { headers: { "Cache-Control": "no-store" } });
  }
}
