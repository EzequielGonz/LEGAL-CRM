import { validarPedidoCampana } from "@/lib/campanas/perfil-campana";
import { repescaIncompleta } from "@/lib/seguimiento/repesca-base";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Archivar en lugar de eliminar (pregunta 20). Se conserva todo: archivo
 * original, filas, destinatarios, conversaciones, resultados y vínculos.
 * Archivar una campaña la pausa; recuperarla la deja pausada (nunca
 * reanuda envíos por sí sola).
 */
type Kind = "base" | "campaña";

async function logChange(kind: Kind, id: string, action: string, before: unknown, after: unknown, note: string | null) {
  const supabase = createAdminClient();
  await supabase.from("ops_change_log").insert({
    actor: "panel",
    action,
    target: `${kind === "base" ? "imported_bases" : "campaigns"}:${id}`,
    before,
    after,
    note,
  });
}

export async function setBaseArchived(id: string, archive: boolean, note: string | null) {
  const supabase = createAdminClient();
  const { data: base, error } = await supabase
    .from("imported_bases")
    .select("id, name, archived_at, import_summary")
    .eq("id", id)
    .maybeSingle();
  if (error || !base) throw new Error("Base no encontrada");
  const { import_summary, ...before } = base;
  // 25/12: sus personas quedaron libres para otra base; recuperarla las pondría en dos.
  if (!archive && repescaIncompleta(import_summary)) throw new Error("Esta base no se terminó de armar y no se usa. Generá una nueva desde Seguimiento.");
  const after = { archived_at: archive ? new Date().toISOString() : null, archived_note: archive ? note : null };
  const { error: upErr } = await supabase.from("imported_bases").update(after).eq("id", id);
  if (upErr) throw new Error(upErr.message);
  await logChange("base", id, archive ? "archivar_base" : "recuperar_base", before, after, note);
}

export async function setCampaignArchived(request: Request, body: unknown, id: string, archive: boolean, note: string | null) {
  const supabase = createAdminClient();
  const { data: before, error } = await supabase
    .from("campaigns")
    .select("id, area, name, status, archived_at, pause_reason")
    .eq("id", id)
    .maybeSingle();
  if (error || !before) throw new Error("Campaña no encontrada");

  const rechazo = validarPedidoCampana(before.area, request, body);
  if (rechazo) return rechazo;

  const now = new Date().toISOString();
  const after: Record<string, unknown> = archive
    ? { archived_at: now, archived_note: note }
    : { archived_at: null, archived_note: null };
  // Archivar una campaña en curso la pausa con su motivo; recuperar no la reanuda.
  if (archive && before.status === "en_curso") {
    after.status = "pausada";
    after.pause_reason = "Archivada";
    after.paused_at = now;
  }
  const { error: upErr } = await supabase.from("campaigns").update(after).eq("id", id).eq("area", before.area).select("id").single();
  if (upErr) throw new Error("No se pudo actualizar la campaña. Volvé a intentar.");
  await logChange("campaña", id, archive ? "archivar_campana" : "recuperar_campana", before, after, note);
}
