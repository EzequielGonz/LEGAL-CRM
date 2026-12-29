/**
 * Estado de las líneas de un rubro para el Cerebro (12/12): lo comparten los sentidos del orquestador y
 * la mano que crea campañas. Solo conteos e ids internos: nunca el número de teléfono ni datos de personas.
 *
 * Si la historia diaria (0711) todavía no está, no rompe: la línea queda sin historia. Si no se puede leer la
 * pausa de la línea (0710), queda «pausa desconocida»: se sigue mirando, pero no sale nada por ella (25/12).
 *
 * 19/12 (dueño: «dale 100 mensajes de tope maximo a cada perfil»): el cupo es del perfil, no de la línea. Lo
 * que usó el perfil hoy se lee una vez por rubro con `consumoHoyDelPerfil` y lo comparten todas sus líneas.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { exigir, FallaDeBase } from "@/lib/base/resultado";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { RUBRO_IDS } from "@/lib/rubros";
import { consultarEstadoLinea } from "@/lib/whatsapp/estado-linea";
import { es131049 } from "@/lib/envios/freno-131049";
import { consumoDelPerfil, type CalidadLinea } from "@/lib/oficina/empresa/arnes";
import { faltaLaTabla } from "@/lib/cerebro/nucleo/bitacora";
import type { Slug } from "@/lib/alcance";
import { diaArgentino, type SentidoLinea } from "@/lib/cerebro/orquestador";

/** Las campañas que crea el Cerebro llevan este prefijo (así se cuentan sus envíos y se reconocen en la pantalla). */
export const PREFIJO_CAMPANA_CEREBRO = "Cerebro · ";

const db = () => createAdminClient() as any;

export function areasDelRubro(rubro: Slug): string[] {
  return AREAS_DE_PERFIL[rubro] ?? [rubro];
}

/** Calidad que informa Meta → semáforo del arnés. */
export function calidadDeMeta(c: string | null | undefined): CalidadLinea {
  const t = String(c ?? "").toLowerCase();
  if (t === "alta" || t === "green" || t === "high") return "verde";
  if (t === "media" || t === "yellow" || t === "medium") return "amarilla";
  if (t === "baja" || t === "red" || t === "low") return "roja";
  return null;
}

/** ¿La plantilla tiene calidad baja según Meta? */
export function calidadBajaDePlantilla(q: string | null | undefined): boolean {
  return /red|low|baja/i.test(String(q ?? ""));
}

export interface FilaLinea {
  id: string;
  label: string;
  area: string;
  credential_key: string | null;
}

/** Líneas activas y habilitadas para campañas del rubro (solo su propio rubro). */
export async function lineasDelRubro(rubro: Slug): Promise<FilaLinea[]> {
  const { data, error } = await db()
    .from("profile_lines")
    .select("id, label, area, credential_key")
    .eq("rubro_id", RUBRO_IDS[rubro])
    .eq("active", true)
    .eq("use_for_campaigns", true)
    .order("created_at");
  if (error) throw new Error(`líneas: ${error.message}`);
  return (data ?? []) as FilaLinea[];
}

export interface PlantillaDeLinea {
  id: string;
  name: string;
  status: string;
  quality_score: string | null;
  campaign_compatible: boolean;
}

/** Plantillas de campaña asignadas a la línea. */
export async function plantillasDeLinea(lineaId: string): Promise<PlantillaDeLinea[]> {
  const { data, error } = await db()
    .from("template_assignments")
    .select("template:whatsapp_templates(id, name, status, quality_score, campaign_compatible)")
    .eq("line_id", lineaId)
    .eq("purpose", "campana")
    .eq("active", true);
  if (error) throw new Error(`plantillas: ${error.message}`);
  return ((data ?? []) as any[]).map((r) => r.template).filter(Boolean) as PlantillaDeLinea[];
}

/** Las que sirven para una campaña: aprobadas por Meta, compatibles y sin calidad baja. */
export function plantillasQueSirven(ps: readonly PlantillaDeLinea[]): PlantillaDeLinea[] {
  return ps.filter((p) => String(p.status).toUpperCase() === "APPROVED" && p.campaign_compatible && !calidadBajaDePlantilla(p.quality_score));
}

export interface ConteoEnvios {
  enviados: number;
  con131049: number;
  bajas: number;
}

const vacio = (): ConteoEnvios => ({ enviados: 0, con131049: 0, bajas: 0 });

/**
 * Envíos de las campañas del Cerebro por línea: los de hoy (para la historia diaria) y los de las últimas
 * 48 horas (para los avisos del arnés). Bajas = personas de esas campañas que quedaron detenidas por no
 * querer contacto o enojo, o que pidieron la baja. El 131049 se cuenta solo como dato (19/12: no frena).
 */
export async function enviosDeLaEmpresa(rubro: Slug, ahora: Date): Promise<Map<string, { hoy: ConteoEnvios; recientes: ConteoEnvios }>> {
  const salida = new Map<string, { hoy: ConteoEnvios; recientes: ConteoEnvios }>();
  const desde14 = new Date(ahora.getTime() - 14 * 86_400_000).toISOString();
  const { data: camps, error } = await db()
    .from("campaigns")
    .select("id, line_id")
    .in("area", areasDelRubro(rubro))
    .like("name", `${PREFIJO_CAMPANA_CEREBRO}%`)
    .gte("created_at", desde14)
    .limit(200);
  if (error) throw new Error(`campañas del Cerebro: ${error.message}`);
  const lineaDe = new Map<string, string>();
  for (const c of (camps ?? []) as { id: string; line_id: string | null }[]) if (c.line_id) lineaDe.set(c.id, c.line_id);
  if (!lineaDe.size) return salida;

  const desde48 = new Date(ahora.getTime() - 48 * 3600_000).toISOString();
  const dia = diaArgentino(ahora);
  const { data: filas, error: e2 } = await db()
    .from("campaign_contacts")
    .select("campaign_id, contact_id, status, error, sent_at, send_started_at")
    .in("campaign_id", [...lineaDe.keys()])
    .or(`sent_at.gte.${desde48},send_started_at.gte.${desde48}`)
    .limit(10_000);
  if (e2) throw new Error(`envíos del Cerebro: ${e2.message}`);
  const contactos = new Set<string>();
  for (const f of (filas ?? []) as any[]) if (f.contact_id) contactos.add(f.contact_id);
  const detenidos = new Set<string>();
  const ids = [...contactos];
  for (let i = 0; i < ids.length; i += 200) {
    // 19/12: las bajas pesan en el freno de la línea: si no se pueden leer, lanza (nunca cuenta 0 bajas).
    const data = exigir(
      await db()
        .from("contact_detentions")
        .select("contact_id")
        .in("contact_id", ids.slice(i, i + 200))
        .in("motive", ["no_contacto", "enojo"])
        .eq("status", "vigente")
        .gte("created_at", desde48),
      "leer las detenciones de los envíos del Cerebro"
    );
    for (const d of (data ?? []) as { contact_id: string }[]) detenidos.add(d.contact_id);
  }
  for (const f of (filas ?? []) as any[]) {
    const linea = lineaDe.get(f.campaign_id);
    if (!linea || f.status === "pendiente") continue;
    const cuenta = salida.get(linea) ?? { hoy: vacio(), recientes: vacio() };
    const cuando = f.sent_at ?? f.send_started_at;
    const esHoy = cuando ? diaArgentino(new Date(cuando)) === dia : false;
    const fueFrenada = f.status === "fallo" && es131049(f.error);
    const salio = f.status !== "fallo" || fueFrenada;
    const baja = f.status === "opt_out" || detenidos.has(f.contact_id);
    for (const c of esHoy ? [cuenta.hoy, cuenta.recientes] : [cuenta.recientes]) {
      if (salio) c.enviados += 1;
      if (fueFrenada) c.con131049 += 1;
      if (baja) c.bajas += 1;
    }
    salida.set(linea, cuenta);
  }
  return salida;
}

export type PausaDeLinea = { conocida: true; hasta: string | null } | { conocida: false };

/**
 * Pausa por alarma (0710). 25/12: si no se puede leer, se dice que no se conoce (antes contaba como «sin pausa» y la
 * acción seguía de largo). Quien manda mensajes tiene que frenar con `conocida: false`.
 */
export async function pausaDeLinea(lineaId: string): Promise<PausaDeLinea> {
  try {
    const { data, error } = await db().from("empresa_arnes_linea").select("pausada_hasta").eq("linea", lineaId).maybeSingle();
    if (error) {
      console.error("[cerebro/manos] no se pudo leer la pausa de la línea; no sale nada por ella:", error.code ?? error.message);
      return { conocida: false };
    }
    return { conocida: true, hasta: (data?.pausada_hasta as string | null) ?? null };
  } catch (e) {
    console.error("[cerebro/manos] no se pudo leer la pausa de la línea; no sale nada por ella:", (e as Error)?.message ?? e);
    return { conocida: false };
  }
}

/** Inicio del día argentino (UTC-3) en ISO. */
function inicioDelDia(ahora: Date): string {
  return new Date(`${diaArgentino(ahora)}T03:00:00Z`).toISOString();
}

/**
 * Lo que usó hoy el perfil (19/12): mensajes de la empresa en todas las líneas del rubro, recontactos y
 * campañas nuevas juntos (`consumoDelPerfil`). Lee lo autorizado hoy por el arnés (0710), lo que salió hoy
 * en las campañas del Cerebro del rubro y lo que espera en la cola de las que siguen en curso. Si algo no se
 * puede leer, tira error: sin saber cuánto se usó, no sale nada.
 */
export async function consumoHoyDelPerfil(rubro: Slug, ahora: Date): Promise<number> {
  const inicio = inicioDelDia(ahora);
  const desde30 = new Date(ahora.getTime() - 30 * 86_400_000).toISOString();
  const [acciones, camps] = await Promise.all([
    db().from("empresa_arnes_acciones").select("cantidad").eq("rubro", rubro).eq("permitida", true).in("accion", ["lanzar_campana", "recontactar"]).gte("created_at", inicio).limit(500),
    db().from("campaigns").select("id, status").in("area", areasDelRubro(rubro)).like("name", `${PREFIJO_CAMPANA_CEREBRO}%`).is("archived_at", null).gte("created_at", desde30).limit(300),
  ]);
  // Sin la tabla del arnés (0710) no hay autorizaciones: cuenta solo lo que salió y lo que espera.
  if (acciones.error && !faltaLaTabla(acciones.error)) throw new Error(`autorizaciones de hoy: ${acciones.error.message}`);
  if (camps.error) throw new Error(`campañas del Cerebro: ${camps.error.message}`);
  const autorizadoHoy = ((acciones.data ?? []) as { cantidad: number | null }[]).reduce((t, r) => t + (Number(r.cantidad) || 0), 0);
  const lista = (camps.data ?? []) as { id: string; status: string }[];
  if (!lista.length) return consumoDelPerfil({ autorizadoHoy, salieronHoy: 0, pendientes: 0 });
  const ids = lista.map((c) => c.id);
  const enCurso = lista.filter((c) => c.status === "en_curso").map((c) => c.id);
  const [salieron, pendientes] = await Promise.all([
    db()
      .from("campaign_contacts")
      .select("id", { count: "exact", head: true })
      .in("campaign_id", ids)
      .neq("status", "pendiente")
      .or(`send_started_at.gte.${inicio},sent_at.gte.${inicio}`),
    enCurso.length
      ? db().from("campaign_contacts").select("id", { count: "exact", head: true }).in("campaign_id", enCurso).eq("status", "pendiente")
      : Promise.resolve({ count: 0, error: null }),
  ]);
  if (salieron.error) throw new Error(`envíos de hoy del perfil: ${salieron.error.message}`);
  if (pendientes.error) throw new Error(`cola del perfil: ${pendientes.error.message}`);
  return consumoDelPerfil({ autorizadoHoy, salieronHoy: Number(salieron.count) || 0, pendientes: Number(pendientes.count) || 0 });
}

/**
 * El estado de una línea como lo ve el Cerebro. `envios` viene de `enviosDeLaEmpresa` y `enviadosHoyPerfil`
 * de `consumoHoyDelPerfil` (los dos se leen una vez por rubro).
 */
export async function estadoDeLinea(
  f: FilaLinea,
  ahora: Date,
  envios: Map<string, { hoy: ConteoEnvios; recientes: ConteoEnvios }>,
  enviadosHoyPerfil: number
): Promise<{ linea: SentidoLinea; plantillas: PlantillaDeLinea[]; fallas: string[] }> {
  const fallas: string[] = [];
  const [informe, plantillas, pausada] = await Promise.all([
    f.credential_key ? consultarEstadoLinea(f.credential_key, { memoria: true }).catch(() => null) : Promise.resolve(null),
    plantillasDeLinea(f.id).catch(() => {
      fallas.push("plantillas");
      return [] as PlantillaDeLinea[];
    }),
    pausaDeLinea(f.id),
  ]);
  if (!pausada.conocida) fallas.push("pausa de las líneas");
  const sirven = plantillasQueSirven(plantillas);
  // 19/12: el motivo real cuando la línea no está conectada (lo que informa Meta, o por qué no se pudo consultar).
  const estadoMeta = informe?.ok ? null : informe ? informe.etiqueta : f.credential_key ? "no se pudo consultar a Meta" : "faltan las variables de la línea";
  return {
    linea: {
      lineaId: f.id,
      etiqueta: f.label || "Línea sin nombre",
      calidad: calidadDeMeta(informe?.calidad),
      conectada: !!informe?.ok,
      estadoMeta,
      tierMeta: null,
      enviadosHoyPerfil: Math.max(0, enviadosHoyPerfil),
      pausadaHasta: pausada.conocida ? pausada.hasta : null,
      pausaDesconocida: !pausada.conocida,
      recientes: envios.get(f.id)?.recientes ?? vacio(),
      plantillasAprobadas: sirven.length,
    },
    plantillas: sirven,
    fallas,
  };
}

/**
 * Guarda el día de hoy de la línea (0711) como historia (solo conteos; el 131049 es informativo). Si la
 * tabla no está, no hace nada. Cualquier otra falla lanza (19/12); el latido la ataja y la anota sin caerse.
 */
export async function guardarDiaDeLinea(rubro: Slug, l: SentidoLinea, hoy: ConteoEnvios, ahora: Date): Promise<void> {
  const { error } = await db()
    .from("empresa_arnes_linea_dia")
    .upsert({ linea: l.lineaId, dia: diaArgentino(ahora), rubro, calidad: l.calidad, enviados: hoy.enviados, con131049: hoy.con131049, bajas: hoy.bajas, updated_at: ahora.toISOString() }, { onConflict: "linea,dia" });
  if (error && !faltaLaTabla(error)) throw new FallaDeBase("guardar el día de la línea", error);
}
