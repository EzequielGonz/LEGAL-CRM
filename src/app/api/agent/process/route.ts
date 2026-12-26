import { NextResponse } from "next/server";
import { runAgentTurn } from "@/lib/ai-agent/agent";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoPorFila } from "@/lib/separacion-personas";

/**
 * Dispara manualmente un turno del agente IA para una conversación.
 * Los webhooks (WhatsApp/Meta) ya lo llaman automáticamente ante cada
 * mensaje entrante; este endpoint sirve para reintentar o para pruebas
 * desde el panel.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("correr el bot en un chat real");
  if (freno) return freno;
  const cuerpo = await request.json().catch(() => null);
  if (!cuerpo || typeof cuerpo !== "object") return NextResponse.json({ error: "El pedido no trae un JSON válido." }, { status: 400 });
  const { conversation_id } = cuerpo as Record<string, any>;

  if (!conversation_id) {
    return NextResponse.json({ error: "Falta 'conversation_id'" }, { status: 400 });
  }
  // Cada rubro separado: el bot no se corre sobre el chat de otro perfil.
  const ajeno = await rechazoPorFila(request, "conversations", conversation_id, cuerpo);
  if (ajeno) return ajeno;

  try {
    await runAgentTurn(conversation_id);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error("Error corriendo el agente IA:", err);
    return respuestaErrorInterno(err, "agent/process", 500);
  }
}
