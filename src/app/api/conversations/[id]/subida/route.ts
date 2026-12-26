import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { TEXTO_FORMATO_META, admitidoPorMeta, urlSubidaSaliente } from "@/lib/adjuntos/salientes";
import { chatDelPerfil } from "@/lib/chat/chat-del-perfil";
import { salidaDeConversacion } from "@/lib/wasender/proveedor";
import { mensajeVisible } from "@/lib/error-publico";
import { rechazoPorFila } from "@/lib/separacion-personas";

export const dynamic = "force-dynamic";

/** Enlace firmado para subir una foto o un video que se manda desde el chat (22/10). */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return NextResponse.json({ error: "Conversación inválida." }, { status: 400 });
  const cuerpo = ((await request.json().catch(() => null)) ?? {}) as { nombre?: unknown; perfil?: string };
  const ajeno = await rechazoPorFila(request, "conversations", params.id, cuerpo);
  if (ajeno) return ajeno;
  const { nombre, perfil } = cuerpo;
  const esDelPerfil = await chatDelPerfil(params.id, perfil);
  if (!esDelPerfil.ok) return NextResponse.json({ error: esDelPerfil.error }, { status: esDelPerfil.status });
  try {
    if (!admitidoPorMeta(String(nombre ?? "")) && (await salidaDeConversacion(params.id)).proveedor === "meta") {
      return NextResponse.json({ error: TEXTO_FORMATO_META }, { status: 400 });
    }
    return NextResponse.json(await urlSubidaSaliente(params.id, String(nombre ?? "")));
  } catch (err: any) {
    return NextResponse.json({ error: mensajeVisible(err, "conversations/[id]/subida") }, { status: 400 });
  }
}
