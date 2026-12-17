import { createAdminClient } from "@/lib/supabase/admin";
import { consultarEstadosLineas } from "@/lib/whatsapp/estado-linea";
import { estadoDeCanal, type EstadoCanal, type LineaDeCanal } from "@/lib/canales-estado";

/**
 * 4/12 · auditoría: estado real de cada canal para Configuración. Lee las líneas de cada canal de WhatsApp
 * y le pregunta a Meta por las activas (solo lectura, con memoria corta). Si algo falla, el canal queda
 * «sin comprobar»: nunca «Conectado».
 */
export async function conEstadoComprobado<T extends { id: string; area: string; type: string }>(canales: T[] | null | undefined): Promise<(T & { estado: EstadoCanal })[]> {
  const lista = canales ?? [];
  const idsWhatsapp = lista.filter((c) => c.type === "whatsapp").map((c) => c.id);
  let porCanal: Map<string, LineaDeCanal[]> | null = null;
  if (idsWhatsapp.length) {
    try {
      const s = createAdminClient();
      const { data, error } = await s.from("profile_lines").select("channel_id, credential_key, active").in("channel_id", idsWhatsapp);
      if (error) throw new Error(error.message);
      const filas = (data ?? []) as { channel_id: string | null; credential_key: string | null; active: boolean }[];
      const claves = Array.from(new Set(filas.filter((f) => f.active && f.credential_key).map((f) => f.credential_key as string)));
      const informes = claves.length ? await consultarEstadosLineas(claves, { memoria: true }) : {};
      porCanal = new Map();
      for (const f of filas) {
        if (!f.channel_id) continue;
        const inf = f.credential_key ? informes[f.credential_key] : undefined;
        const ok = !f.active || !inf || inf.estado === "no_comprobado" ? null : inf.ok;
        const fila: LineaDeCanal = { activa: !!f.active, ok, etiqueta: inf?.etiqueta ?? null };
        porCanal.set(f.channel_id, [...(porCanal.get(f.channel_id) ?? []), fila]);
      }
    } catch (err) {
      console.error("[canales] No se pudo comprobar el estado de las líneas:", (err as Error)?.message);
      porCanal = null;
    }
  }
  return lista.map((c) => ({ ...c, estado: estadoDeCanal(c, c.type === "whatsapp" ? (porCanal ? porCanal.get(c.id) ?? [] : null) : []) }));
}
