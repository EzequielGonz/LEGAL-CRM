/**
 * Mano del Cerebro sobre las redes (12/12). Cumple una orden `publicar_en_redes`: programa en Metricool piezas
 * que ya están en la cola de Contenido de la marca, listas y sin programar.
 *
 *  1. Vuelve a leer el interruptor del rubro: si está apagado no hace nada y lo anota (nunca lo prende).
 *  2. Lee las políticas de Instagram y Facebook de la marca: tienen que estar habilitadas, sin pausa, con
 *     Metricool y con una marca de Metricool que sea solo de este rubro.
 *  3. Por cada pieza «lista»: la parte pura (`./redes.ts`) y los controles de la cola (`evaluarPieza`), y el
 *     arnés con `exigirArnes` (cupo del día y texto). Como mucho `ARNES.publicacionesPorDia` por día.
 *  4. La reserva en la base (lista → programada, solo si nadie la tocó) y la programa en Metricool con la
 *     misma función que usa el panel. Si Metricool falla, vuelve a «lista» con el motivo.
 *  5. Anota cada publicación en `empresa_arnes_acciones` y un resumen en la bitácora del Cerebro.
 *
 * Nunca genera imágenes, videos ni textos (no usa servicios pagos de generación) y nunca toca la bio ni el
 * botón de los perfiles: este archivo no importa ningún módulo de perfiles (lo controla una prueba).
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { RUBRO_IDS } from "@/lib/rubros";
import { getAutomationPause } from "@/lib/automation-pause";
import { evaluarPieza, MOTIVO_RETENCION_TEXTO, type Canal, type Formato } from "@/lib/contenido/politica";
import { credencialesMetricool, MetricoolError, programarEnMetricool } from "@/lib/redes/metricool";
import { urlPublica } from "@/lib/redes/programar";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { ArnesError, exigirArnes } from "@/lib/oficina/empresa/salidas";
import { SLUGS_PERFIL, type SlugPerfil } from "@/lib/marca";
import type { Slug } from "@/lib/alcance";
import { diaArgentino, type Orden } from "@/lib/cerebro/orquestador";
import { anotarAccion, autonomiaDelRubro, ROL_ORQUESTADOR, type ResultadoMano } from "./campanas-servidor";
import { cupoDePublicacion, destinoExclusivo, horariosLibres, problemaDePieza, type PiezaCola } from "./redes";

const db = () => createAdminClient() as any;

const CANALES = ["instagram", "facebook"] as const;
const FORMATOS = ["post", "carrusel", "historia"] as const;
/** Piezas que se leen como mucho por orden (las más viejas primero). */
const MAX_PIEZAS = 20;

interface PoliticaRed {
  rubro: SlugPerfil;
  canal: (typeof CANALES)[number];
  habilitada: boolean;
  calendario_pausado: boolean;
  proveedor: string | null;
  destino_ref: string | null;
  ctas: { tipo: string; url: string }[];
  zona_horaria: string;
}

const SLUG_POR_ID = new Map<string, SlugPerfil>(SLUGS_PERFIL.map((s) => [RUBRO_IDS[s], s]));

/** Políticas de Instagram y Facebook de todas las marcas (para ver que la marca de Metricool sea exclusiva). */
async function politicasDeRedes(): Promise<PoliticaRed[]> {
  const { data, error } = await db().from("content_policies").select("rubro_id, canal, habilitada, calendario_pausado, proveedor, destino_ref, ctas, zona_horaria").in("canal", CANALES as unknown as string[]);
  if (error) throw new Error(`políticas: ${error.message}`);
  return ((data ?? []) as any[])
    .filter((p) => SLUG_POR_ID.has(p.rubro_id))
    .map((p) => ({
      rubro: SLUG_POR_ID.get(p.rubro_id)!,
      canal: p.canal,
      habilitada: p.habilitada === true,
      calendario_pausado: p.calendario_pausado !== false,
      proveedor: p.proveedor ?? null,
      destino_ref: p.destino_ref ?? null,
      ctas: Array.isArray(p.ctas) ? p.ctas : [],
      zona_horaria: p.zona_horaria ?? "America/Argentina/Buenos_Aires",
    }));
}

/** Canales del rubro que el Cerebro puede usar: habilitados, sin pausa, con Metricool y marca exclusiva. */
function canalesUsables(rubro: SlugPerfil, pols: PoliticaRed[]): Map<string, PoliticaRed> {
  const destinos: Partial<Record<SlugPerfil, (string | null)[]>> = {};
  for (const p of pols) (destinos[p.rubro] ??= []).push(p.destino_ref);
  const out = new Map<string, PoliticaRed>();
  for (const p of pols) {
    if (p.rubro !== rubro || !p.habilitada || p.calendario_pausado || p.proveedor !== "metricool") continue;
    if (!destinoExclusivo(p.destino_ref, rubro, destinos)) continue;
    out.set(p.canal, p);
  }
  return out;
}

/** Sentido para el orquestador: piezas listas sin programar y si la marca tiene por dónde publicar. */
export async function leerRedesDelRubro(rubro: Slug): Promise<{ piezasListas: number; conectadas: boolean }> {
  const [{ count }, pols] = await Promise.all([
    db().from("content_pieces").select("id", { count: "exact", head: true }).eq("rubro_id", RUBRO_IDS[rubro]).eq("estado", "lista").is("proveedor_id", null).in("canal", CANALES as unknown as string[]).in("formato", FORMATOS as unknown as string[]),
    politicasDeRedes().catch(() => [] as PoliticaRed[]),
  ]);
  return { piezasListas: count ?? 0, conectadas: !!credencialesMetricool() && canalesUsables(rubro, pols).size > 0 };
}

/** Publicaciones que el Cerebro ya programó hoy en la marca (lo que cuenta el arnés). */
async function publicacionesDeHoy(rubro: Slug, ahora: Date): Promise<number> {
  const inicio = new Date(`${diaArgentino(ahora)}T03:00:00Z`).toISOString();
  const { count } = await db().from("empresa_arnes_acciones").select("id", { count: "exact", head: true }).eq("rubro", rubro).eq("accion", "publicar_en_redes").eq("permitida", true).gte("created_at", inicio);
  return count ?? 0;
}

/** Horarios ya ocupados por la marca (programadas, publicándose o publicadas) en los próximos días. */
async function horariosOcupados(rubro: Slug, ahora: Date): Promise<string[]> {
  const desde = new Date(ahora.getTime() - 86_400_000).toISOString();
  const hasta = new Date(ahora.getTime() + 10 * 86_400_000).toISOString();
  const { data } = await db().from("content_pieces").select("programada_para").eq("rubro_id", RUBRO_IDS[rubro]).in("estado", ["programada", "publicando", "publicada"]).in("canal", CANALES as unknown as string[]).gte("programada_para", desde).lte("programada_para", hasta);
  return ((data ?? []) as { programada_para: string | null }[]).map((f) => f.programada_para).filter((x): x is string => !!x);
}

/**
 * Cumple una orden `publicar_en_redes` ya aprobada. Nunca tira error: devuelve el resultado. Solo programa lo
 * que ya existe en la cola; no genera nada.
 */
export async function ejecutarPublicacionRedes(o: Orden, ahora: Date = new Date()): Promise<ResultadoMano> {
  if (o.tipo !== "publicar_en_redes" || !o.rubro) return { estado: "sin_efecto", texto: "La orden no es de publicar en redes." };
  const rubro = o.rubro;
  const accion = "publicar_en_redes" as const;
  const rechazo = async (motivo: string, estado: ResultadoMano["estado"] = "rechazada"): Promise<ResultadoMano> => {
    await anotarAccion({ accion, rubro, linea: null, permitida: false, motivo, referencia: o.clave }, ahora);
    return { estado, texto: motivo };
  };
  try {
    // 1. Interruptor del rubro, leído ahora.
    if (!(await autonomiaDelRubro(rubro))) return rechazo("La autonomía de la empresa está apagada para este rubro.");
    if (!credencialesMetricool()) return rechazo("Metricool no está conectado en el servidor: no se programa nada.", "sin_efecto");

    // 2. Canales usables de la marca.
    const canales = canalesUsables(rubro, await politicasDeRedes());
    if (!canales.size) return rechazo("Ningún canal de la marca está habilitado con Metricool y una marca propia (o la marca de Metricool la comparte otro rubro).", "sin_efecto");

    // 3. Cupo, horarios y piezas.
    const pausa = await getAutomationPause();
    const hoy = await publicacionesDeHoy(rubro, ahora);
    const cupo = Math.min(cupoDePublicacion(hoy), o.cantidad ?? Number.MAX_SAFE_INTEGER);
    if (cupo <= 0) return rechazo(`Ya hay las publicaciones de hoy en esta marca.`, "sin_efecto");
    const horarios = horariosLibres(cupo, await horariosOcupados(rubro, ahora), ahora);
    if (!horarios.length) return rechazo("No hay horarios libres en los próximos días (el calendario de la marca está lleno).", "sin_efecto");
    const { data, error } = await db()
      .from("content_pieces")
      .select("id, rubro_id, canal, formato, titulo, texto, cta_url, media, afirmaciones")
      .eq("rubro_id", RUBRO_IDS[rubro])
      .eq("estado", "lista")
      .is("proveedor_id", null)
      .in("canal", [...canales.keys()])
      .in("formato", FORMATOS as unknown as string[])
      .order("created_at", { ascending: true })
      .limit(MAX_PIEZAS);
    if (error) throw new Error(`piezas: ${error.message}`);
    const piezas = (data ?? []) as (PiezaCola & { cta_url: string | null; afirmaciones: unknown })[];
    if (!piezas.length) return rechazo("No hay piezas listas sin programar en la cola de la marca.", "sin_efecto");

    const base = urlPublica();
    const programadas: string[] = [];
    const omitidas: Record<string, number> = {};
    const omitir = (motivo: string) => (omitidas[motivo] = (omitidas[motivo] ?? 0) + 1);
    let corte: string | null = null;

    for (const p of piezas) {
      if (programadas.length >= horarios.length) break;
      const pol = canales.get(p.canal)!;
      const problema = problemaDePieza(p, rubro, base);
      if (problema) {
        omitir(problema);
        continue;
      }
      const ev = evaluarPieza(
        {
          canal: p.canal as Canal,
          formato: p.formato as Formato,
          texto: p.texto,
          titulo: p.titulo,
          cta_url: p.cta_url,
          media: Array.isArray(p.media) ? (p.media as any[]) : [],
          afirmaciones: Array.isArray(p.afirmaciones) ? (p.afirmaciones as any[]) : [],
        },
        pol
      );
      if (!ev.publicable) {
        omitir(ev.motivos.map((m) => MOTIVO_RETENCION_TEXTO[m] ?? m).join("; "));
        continue;
      }
      try {
        exigirArnes({ accion, rubroDelRol: rubro, rubroDeLaAccion: rubro, autonomiaEncendida: true, pausaGeneral: pausa.outboundPaused, ahora, publicacionesHoy: hoy + programadas.length, texto: `${p.titulo ?? ""}\n${p.texto}` });
      } catch (e) {
        const motivo = e instanceof ArnesError ? e.message : "El arnés no dejó programarla.";
        if (/publicaciones hoy|pausa general|apagada/i.test(motivo)) {
          corte = motivo;
          break;
        }
        omitir(motivo);
        continue;
      }

      // 4. Reserva (solo si sigue lista y sin programar) y programación en Metricool.
      const fecha = horarios[programadas.length];
      const nota = new Date().toISOString();
      const { data: tomada } = await db()
        .from("content_pieces")
        .update({ estado: "programada", programada_para: fecha, proveedor: "metricool", motivo: null, updated_at: nota })
        .eq("id", p.id)
        .eq("estado", "lista")
        .is("proveedor_id", null)
        .select("id");
      if (!(tomada ?? []).length) continue;
      const media = (p.media as { ref: string; alt?: string }[]) ?? [];
      try {
        const m = await programarEnMetricool(pol.destino_ref!, { canal: p.canal as Canal, formato: p.formato as Formato, texto: p.texto, media: media.map((x) => x.ref), alt: media.map((x) => x.alt ?? ""), fecha, zonaHoraria: pol.zona_horaria });
        await db().from("content_pieces").update({ proveedor_id: m.id, url_publicada: m.url, updated_at: new Date().toISOString() }).eq("id", p.id);
        await db().from("content_publish_attempts").insert({ pieza_id: p.id, resultado: "omitida", detalle: "Programada por el Cerebro en Metricool para su fecha", proveedor_id: m.id, url: m.url });
        await anotarAccion({ accion, rubro, linea: null, permitida: true, motivo: `Programada para ${fecha} en ${p.canal}.`, cantidad: 1, referencia: `content_pieces:${p.id}` }, ahora);
        programadas.push(`${p.canal} ${fecha}`);
      } catch (err) {
        const e = err as MetricoolError;
        const motivo = `Metricool: ${String(e?.message ?? err)}`.slice(0, 300);
        const volver = e?.tipo === "sin_conexion" || e?.tipo === "token_vencido" || e?.tipo === "sin_respuesta";
        await db().from("content_pieces").update({ estado: volver ? "lista" : "error", programada_para: volver ? null : fecha, motivo, updated_at: new Date().toISOString() }).eq("id", p.id);
        omitir(motivo);
        if (e?.tipo === "sin_conexion" || e?.tipo === "token_vencido") {
          corte = motivo;
          break;
        }
      }
    }

    // 5. Resumen.
    const resumenOmitidas = Object.entries(omitidas)
      .map(([m, n]) => `${n} × ${m}`)
      .join(" · ");
    if (!programadas.length) {
      return rechazo(`No se programó ninguna pieza. ${corte ?? ""} ${resumenOmitidas}`.trim().slice(0, 400), corte ? "rechazada" : "sin_efecto");
    }
    const texto = `Programé ${programadas.length} ${programadas.length === 1 ? "publicación" : "publicaciones"} de la cola (${programadas.join(", ")}).${resumenOmitidas ? ` Quedaron sin programar: ${resumenOmitidas}.` : ""}`;
    anotarAlTerminar({ pieza: "empresa", rol: ROL_ORQUESTADOR, rubro, queHizo: texto.slice(0, 600), pendiente: corte ? corte.slice(0, 400) : null, referencia: o.clave });
    return { estado: "ejecutada", texto, cantidad: programadas.length };
  } catch (e) {
    const motivo = `No se pudo programar en redes: ${(e as Error)?.message ?? "error desconocido"}`.slice(0, 400);
    await anotarAccion({ accion, rubro, linea: null, permitida: false, motivo, referencia: o.clave }, ahora).catch(() => false);
    return { estado: "fallida", texto: motivo };
  }
}
