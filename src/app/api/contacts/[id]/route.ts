import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { telefonoEditado } from "@/lib/phone";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoPorFila } from "@/lib/separacion-personas";

const EDITABLE_FIELDS = [
  "full_name",
  "phone",
  "email",
  "dni_cuil",
  "notes",
  "status",
  "assigned_studio_id",
  // Se marca desde la pantalla de Teléfono ("Casos para derivar") al tocar
  // "Enviar a WhatsApp" — es solo un tilde visual de "ya lo mandé", no una
  // confirmación real de entrega.
  "derived_at",
] as const;

/**
 * Edición manual de un prospecto desde el panel (ficha de prospecto / CRM):
 * corregir datos de contacto, cambiar el estado a mano (ej. cerrarlo como
 * ganado/perdido) o derivarlo a un estudio jurídico. Solo toca los campos
 * que vengan en el body — no pisa el resto del registro.
 */
export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "El pedido no trae un JSON válido." }, { status: 400 });

  const patch: Record<string, unknown> = {};
  for (const field of EDITABLE_FIELDS) {
    if (field in body) {
      const value = body[field];
      patch[field] = typeof value === "string" && value.trim() === "" ? null : value;
    }
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "Nada para actualizar" }, { status: 400 });
  }

  const ajeno = await rechazoPorFila(request, "contacts", params.id, body);
  if (ajeno) return ajeno;
  const supabase = createAdminClient();
  // 25/12: el teléfono se guarda en el formato de WhatsApp; si no se entiende, se dice en vez de guardarlo mal.
  if ("phone" in patch) {
    const { data: actual, error: errActual } = await supabase.from("contacts").select("phone").eq("id", params.id).maybeSingle();
    if (errActual) return respuestaErrorInterno(errActual, "contacts/[id]: teléfono actual");
    if (!actual) return NextResponse.json({ error: "Ese contacto no existe." }, { status: 404 });
    const tel = telefonoEditado(patch.phone, actual.phone);
    if ("error" in tel) return NextResponse.json({ error: tel.error }, { status: 400 });
    if (tel.phone !== actual.phone) {
      const freno = respuestaDiferidoFrenado("cambiar el teléfono de una persona");
      if (freno) return freno;
    }
    patch.phone = tel.phone;
  }
  const { data, error } = await supabase
    .from("contacts")
    .update(patch)
    .eq("id", params.id)
    .select()
    .single();

  // Un teléfono por persona y área: el cambio entero se rechaza, también las notas.
  if (error?.code === "23505") return NextResponse.json({ error: "Ese teléfono ya es de otro contacto. No se guardó nada." }, { status: 409 });
  if (error) return respuestaErrorInterno(error, "contacts/[id]");
  return NextResponse.json({ ok: true, contact: data });
}
