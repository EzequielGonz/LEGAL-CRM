import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "El pedido no trae un JSON válido." }, { status: 400 });
  // 25/12: cada rubro separado.
  const rechazo = rechazoDeOtroPerfil(request, { area: body.area }, body);
  if (rechazo) return rechazo;
  const supabase = createAdminClient();

  const { error } = await supabase.from("studios").insert({
    name: body.name,
    area: body.area,
    contact_phone: body.contact_phone || null,
    contact_email: body.contact_email || null,
  });

  if (error) return respuestaErrorInterno(error, "studios");
  return NextResponse.json({ ok: true });
}
