/**
 * Calidad de las líneas en Meta (24/10, decisión de la responsable): si
 * Meta califica una línea de cualquier rubro con calidad BAJA, se pausan
 * sus campañas en curso y se avisa (Salud del sistema y aviso a los
 * dispositivos). Las campañas no se reanudan solas: las retoma una persona
 * cuando la calidad mejora. Solo lee de Meta; no envía mensajes a nadie.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { consultarEstadoLinea } from "@/lib/whatsapp/estado-linea";
import { sendToDevices } from "@/lib/push";
import { exigir } from "@/lib/base/resultado";
import { NOMBRE_PERFIL } from "@/lib/agentes/rubro";
import { slugDeRubro } from "@/lib/rubros";

export const CLAVE_CALIDAD = "calidad_lineas";
/** Cada cuánto se le pregunta a Meta (la calificación cambia lento). */
export const CADA_MIN = 10;

export interface EstadoCalidadLinea {
  label: string;
  rubroId: string;
  calidad: string | null;
  /** Desde cuándo está en baja (si lo está). */
  desde: string | null;
  /** Campañas pausadas por la calidad baja. */
  pausadas: string[];
  /** Cuándo respondió Meta por última vez para esta línea (no se renueva al conservar una lectura vieja). */
  leidoAt?: string;
}

export interface EstadoCalidad {
  at: string | null;
  lineas: Record<string, EstadoCalidadLinea>;
}

/** Motivo de pausa que se ve en Campañas. Pura. */
export function motivoPausaCalidad(label: string): string {
  return `Pausada automáticamente: Meta califica la línea ${label} con calidad baja. Retomala cuando la calidad mejore.`;
}

/** ¿Toca consultar a Meta? Pura. */
export function tocaConsultar(ultima: string | null, ahora: Date): boolean {
  return !ultima || ahora.getTime() - Date.parse(ultima) >= CADA_MIN * 60_000;
}

export async function leerEstadoCalidad(): Promise<EstadoCalidad> {
  const { data } = await createAdminClient().from("system_settings").select("value").eq("key", CLAVE_CALIDAD).maybeSingle();
  const v = (data as any)?.value;
  return v && typeof v === "object" ? { at: v.at ?? null, lineas: v.lineas ?? {} } : { at: null, lineas: {} };
}

/** Pausa automática por calidad (la otra es el freno por spam). Solo RED de quality_rating se traduce como «baja». */
export async function pausarPorCalidadMeta(
  linea: { id: string; label: string },
  calidad: string | null,
  s: ReturnType<typeof createAdminClient>
): Promise<string[]> {
  if (calidad !== "baja") return [];
  const { data, error } = await s.from("campaigns")
    .update({ status: "pausada", pause_reason: motivoPausaCalidad(linea.label), paused_at: new Date().toISOString() })
    .eq("line_id", linea.id)
    .eq("proveedor", "meta")
    .eq("status", "en_curso")
    .is("archived_at", null)
    .select("name");
  if (error) throw new Error(`No se pudieron pausar las campañas de la línea ${linea.label}: ${error.message}`);
  return (data ?? []).map((c) => c.name);
}

/** Lo corre el latido. Como mucho una consulta a Meta por línea cada 10 minutos. */
export async function vigilarCalidadLineas(ahora = new Date()): Promise<unknown> {
  const s = createAdminClient();
  const previo = await leerEstadoCalidad();
  if (!tocaConsultar(previo.at, ahora)) return "consultado hace menos de 10 min";
  // 19/12: si no se pueden leer las líneas, lanza y no se guarda la hora (antes una falla daba «sin líneas», se
  // guardaba la consulta como hecha y la pausa por calidad baja quedaba 10 minutos sin mirar).
  const lineas = exigir(await s.from("profile_lines").select("id, label, rubro_id, credential_key").eq("active", true), "leer las líneas para la calidad de Meta");
  const nuevo: EstadoCalidad = { at: ahora.toISOString(), lineas: {} };
  const avisos: { texto: string; rubroId: string; lineaId: string }[] = [];
  for (const l of (lineas ?? []) as { id: string; label: string; rubro_id: string; credential_key: string }[]) {
    const inf = await consultarEstadoLinea(l.credential_key, { memoria: true });
    const antes = previo.lineas[l.id];
    // Si Meta no respondió, se conserva lo último conocido (no se levanta ni se agrega nada).
    if (inf.calidad === null && (inf.estado === "no_comprobado" || inf.estado === "sin_credenciales")) {
      if (antes) nuevo.lineas[l.id] = antes;
      continue;
    }
    if (inf.calidad === "baja") {
      const pausadas = await pausarPorCalidadMeta(l, inf.calidad, s);
      const nuevaBaja = antes?.calidad !== "baja";
      nuevo.lineas[l.id] = {
        label: l.label,
        rubroId: l.rubro_id,
        calidad: "baja",
        desde: nuevaBaja ? ahora.toISOString() : antes?.desde ?? ahora.toISOString(),
        leidoAt: ahora.toISOString(),
        pausadas: Array.from(new Set([...(antes?.pausadas ?? []), ...pausadas])),
      };
      if (nuevaBaja || pausadas.length) {
        avisos.push({ texto: `Línea ${l.label}: calidad baja en Meta.${pausadas.length ? ` Se pausó: ${pausadas.join(", ")}.` : " No quedan campañas en curso en esa línea."}`, rubroId: l.rubro_id, lineaId: l.id });
      }
    } else {
      nuevo.lineas[l.id] = { label: l.label, rubroId: l.rubro_id, calidad: inf.calidad, desde: null, pausadas: [], leidoAt: ahora.toISOString() };
    }
  }
  await s.from("system_settings").upsert({ key: CLAVE_CALIDAD, value: nuevo as any }, { onConflict: "key" });
  for (const { texto, rubroId, lineaId } of avisos) {
    try {
      const perfil = slugDeRubro(rubroId);
      await sendToDevices({ title: `Calidad baja en una línea · ${NOMBRE_PERFIL[perfil]}`, body: texto, url: `/salud?perfil=${perfil}`, tag: `calidad-linea:${lineaId}`, kind: "aviso", eventKey: `calidad:${lineaId}:${texto}:${ahora.toISOString().slice(0, 13)}`, rubroId });
    } catch (err) {
      console.error("[calidad] No se pudo enviar el aviso:", err);
    }
  }
  return { lineas: Object.values(nuevo.lineas).map((l) => `${l.label}: ${l.calidad ?? "sin dato"}`), avisos: avisos.map((a) => a.texto) };
}
