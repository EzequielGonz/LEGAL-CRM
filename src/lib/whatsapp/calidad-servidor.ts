/**
 * Calidad de las líneas en Meta (24/10, decisión de la responsable): si
 * Meta califica una línea de cualquier rubro con calidad BAJA, se pausan
 * sus campañas en curso y se avisa (Salud del sistema y aviso a los
 * dispositivos). Las campañas no se reanudan solas: las retoma una persona
 * cuando la calidad mejora. Solo lee de Meta; no envía mensajes a nadie.
 *
 * 26/12: con la misma consulta y el mismo aviso, si una línea activa deja de poder operar (bloqueada, desconectada,
 * token vencido o sin acceso) se avisa una vez, y otra cuando vuelve. No avisan las líneas cuyo número se pasó a
 * Wasender, ni las que Meta marca pero siguen funcionando (marcada o con el límite de envíos alcanzado).
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { consultarEstadoLinea, type EstadoLinea, type InformeLinea } from "@/lib/whatsapp/estado-linea";
import { sendToDevices } from "@/lib/push";
import { exigir } from "@/lib/base/resultado";
import { esTablaFaltante } from "@/lib/base/falta-tabla";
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
  /** 26/12: último estado que Meta contestó con certeza (para el aviso de caída). */
  estado?: EstadoLinea;
  /** 26/12: desde cuándo no puede operar (ya avisado). */
  caidaDesde?: string | null;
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

type Acceso = Pick<EstadoCalidadLinea, "estado" | "caidaDesde">;

/** Lo que cuenta para avisar una caída: no todo problema impide operar, ni todo error lo asegura. Pura. */
export function estadoParaAviso(inf: Pick<InformeLinea, "estado" | "sigueOperando" | "sinCertezaDeCaida">): EstadoLinea {
  if (inf.sigueOperando) return "conectada";
  return inf.sinCertezaDeCaida ? "no_comprobado" : inf.estado;
}

/**
 * ¿La línea se cayó o volvió? Pura. Una consulta que no se pudo hacer (o variables que faltan) no cambia nada.
 * «Pendiente» cuenta como caída solo si venía conectada: una línea recién dada de alta no avisa.
 */
export function cambioDeAcceso(antes: Acceso | undefined, estado: EstadoLinea, ahora: Date): Acceso & { aviso: "caida" | "vuelta" | null } {
  const previo: Acceso = { estado: antes?.estado, caidaDesde: antes?.caidaDesde ?? null };
  if (estado === "no_comprobado" || estado === "sin_credenciales") return { ...previo, aviso: null };
  if (estado === "conectada") return { estado, caidaDesde: null, aviso: previo.caidaDesde ? "vuelta" : null };
  if (previo.caidaDesde) return { estado, caidaDesde: previo.caidaDesde, aviso: null };
  if (estado === "pendiente" && previo.estado !== "conectada") return { estado, caidaDesde: null, aviso: null };
  return { estado, caidaDesde: ahora.toISOString(), aviso: "caida" };
}

export async function leerEstadoCalidad(): Promise<EstadoCalidad> {
  // 26/12: si no se puede leer, lanza. Darlo por vacío repetía los avisos y perdía el de «volvió».
  const data = exigir(await createAdminClient().from("system_settings").select("value").eq("key", CLAVE_CALIDAD).maybeSingle(), "leer el estado de las líneas");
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

/** Líneas de Meta cuyo número se pasó a Wasender. `null` = no se pudo leer (no es «ninguna»). */
async function lineasPasadasAWasender(s: ReturnType<typeof createAdminClient>): Promise<Set<string> | null> {
  const { data, error } = await (s.from("wasender_lineas" as any) as any).select("reemplaza_linea_meta_id").is("archivada_at", null);
  if (error && !esTablaFaltante(error)) {
    console.error("[calidad] No se pudo leer qué líneas se pasaron a Wasender:", error.message);
    return null;
  }
  return new Set(((data ?? []) as { reemplaza_linea_meta_id: string | null }[]).flatMap((w) => w.reemplaza_linea_meta_id ?? []));
}

/** Lo corre el latido. Como mucho una consulta a Meta por línea cada 10 minutos. */
export async function vigilarCalidadLineas(ahora = new Date()): Promise<unknown> {
  const s = createAdminClient();
  // 26/12: si no se puede leer lo guardado, la calidad se mira igual (pausar protege la línea). Lo demás espera: sin lo
  // anterior no se sabe qué cambió, y guardar encima lo perdería.
  let sinLeer: unknown = null;
  const previo = await leerEstadoCalidad().catch((err): EstadoCalidad => {
    sinLeer = err;
    return { at: null, lineas: {} };
  });
  if (!tocaConsultar(previo.at, ahora)) return "consultado hace menos de 10 min";
  // 19/12: si no se pueden leer las líneas, lanza y no se guarda la hora (antes una falla daba «sin líneas», se
  // guardaba la consulta como hecha y la pausa por calidad baja quedaba 10 minutos sin mirar).
  const lineas = exigir(await s.from("profile_lines").select("id, label, rubro_id, credential_key").eq("active", true), "leer las líneas para la calidad de Meta");
  const nuevo: EstadoCalidad = { at: ahora.toISOString(), lineas: {} };
  // 26/12: esas líneas están activas pero se dejaron de usar en Meta a propósito. Si no se puede leer, no se decide
  // ninguna caída en esta vuelta (se conserva lo anterior) y la calidad se mira igual.
  const pasadas = await lineasPasadasAWasender(s);
  const avisos: { texto: string; rubroId: string; lineaId: string }[] = [];
  const accesos: { cambio: "caida" | "vuelta"; texto: string; rubroId: string; lineaId: string }[] = [];
  for (const l of (lineas ?? []) as { id: string; label: string; rubro_id: string; credential_key: string }[]) {
    const inf = await consultarEstadoLinea(l.credential_key, { memoria: true });
    const antes = previo.lineas[l.id];
    // Si Meta no respondió, se conserva lo último conocido (no se levanta ni se agrega nada).
    if (inf.calidad === null && (inf.estado === "no_comprobado" || inf.estado === "sin_credenciales")) {
      if (antes) nuevo.lineas[l.id] = antes;
      continue;
    }
    const { aviso, ...acceso } = pasadas?.has(l.id) ? { aviso: null } : cambioDeAcceso(antes, pasadas ? estadoParaAviso(inf) : "no_comprobado", ahora);
    if (aviso) {
      accesos.push({ cambio: aviso, texto: aviso === "caida" ? `Línea ${l.label}: ${inf.etiqueta}. Tocá para verlo en Salud.` : `Línea ${l.label}: Meta la informa funcionando otra vez.`, rubroId: l.rubro_id, lineaId: l.id });
    }
    if (inf.calidad === "baja") {
      const pausadas = await pausarPorCalidadMeta(l, inf.calidad, s);
      const nuevaBaja = !sinLeer && antes?.calidad !== "baja";
      nuevo.lineas[l.id] = {
        label: l.label,
        rubroId: l.rubro_id,
        calidad: "baja",
        desde: nuevaBaja ? ahora.toISOString() : antes?.desde ?? ahora.toISOString(),
        leidoAt: ahora.toISOString(),
        pausadas: Array.from(new Set([...(antes?.pausadas ?? []), ...pausadas])),
        ...acceso,
      };
      if (nuevaBaja || pausadas.length) {
        avisos.push({ texto: `Línea ${l.label}: calidad baja en Meta.${pausadas.length ? ` Se pausó: ${pausadas.join(", ")}.` : " No quedan campañas en curso en esa línea."}`, rubroId: l.rubro_id, lineaId: l.id });
      }
    } else {
      nuevo.lineas[l.id] = { label: l.label, rubroId: l.rubro_id, calidad: inf.calidad, desde: null, pausadas: [], leidoAt: ahora.toISOString(), ...acceso };
    }
  }
  const guardado = sinLeer ? null : await s.from("system_settings").upsert({ key: CLAVE_CALIDAD, value: nuevo as any }, { onConflict: "key" });
  for (const { texto, rubroId, lineaId } of avisos) {
    try {
      const perfil = slugDeRubro(rubroId);
      await sendToDevices({ title: `Calidad baja en una línea · ${NOMBRE_PERFIL[perfil]}`, body: texto, url: `/salud?perfil=${perfil}`, tag: `calidad-linea:${lineaId}`, kind: "aviso", eventKey: `calidad:${lineaId}:${texto}:${ahora.toISOString().slice(0, 13)}`, rubroId });
    } catch (err) {
      console.error("[calidad] No se pudo enviar el aviso:", err);
    }
  }
  // 26/12: el aviso de calidad sale aunque no se haya guardado (las campañas ya se pausaron y la próxima vuelta no
  // sabría cuáles). El de caída o vuelta no: la próxima vuelta lo detecta de nuevo y avisar ahora repetiría.
  if (!guardado) throw sinLeer;
  exigir(guardado, "guardar el estado de las líneas");
  for (const { cambio, texto, rubroId, lineaId } of accesos) {
    try {
      const perfil = slugDeRubro(rubroId);
      await sendToDevices({ title: `${cambio === "caida" ? "Línea sin funcionar" : "La línea volvió"} · ${NOMBRE_PERFIL[perfil]}`, body: texto, url: `/salud?perfil=${perfil}`, tag: `linea-acceso:${lineaId}`, kind: "aviso", eventKey: `linea-${cambio}:${lineaId}:${ahora.toISOString().slice(0, 16)}`, rubroId });
    } catch (err) {
      console.error("[calidad] No se pudo enviar el aviso:", err);
    }
  }
  return { lineas: Object.values(nuevo.lineas).map((l) => `${l.label}: ${l.calidad ?? "sin dato"}`), avisos: [...avisos, ...accesos].map((a) => a.texto) };
}
