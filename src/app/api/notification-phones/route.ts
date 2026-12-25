import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

/**
 * Teléfonos adicionales que reciben notificaciones de WhatsApp (caso
 * calificado / cita agendada), sin necesitar una cuenta de login en el
 * panel — a diferencia del teléfono de "Configuración → Notificaciones"
 * (uno por usuario logueado), acá se pueden cargar tantos como haga falta.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("notification_phones")
    .select("*")
    .is("archived_at", null)
    .order("created_at", { ascending: true });

  if (error) return respuestaErrorInterno(error, "notification-phones");
  return NextResponse.json({ phones: data });
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("cambiar los teléfonos de avisos");
  if (freno) return freno;
  const cuerpo = await request.json().catch(() => null);
  if (!cuerpo || typeof cuerpo !== "object") return NextResponse.json({ error: "El pedido no trae un JSON válido." }, { status: 400 });
  const { phone, label } = cuerpo as Record<string, any>;

  if (!phone || typeof phone !== "string" || !phone.trim()) {
    return NextResponse.json({ error: "Falta el teléfono" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("notification_phones")
    .insert({ phone: phone.trim(), label: label?.trim() || null })
    .select()
    .single();

  if (error) return respuestaErrorInterno(error, "notification-phones");
  return NextResponse.json({ phone: data });
}
