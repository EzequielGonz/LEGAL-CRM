/**
 * Programación de publicaciones desde el panel (18/10).
 *
 * Cada pieza confirmada se guarda en la cola de Contenido (con sus
 * controles: texto, enlace autorizado, imagen con texto alternativo,
 * afirmaciones sensibles) y, si la política del canal está habilitada y la
 * marca de Metricool conectada, se programa en Metricool con su fecha. Lo
 * que no cumple queda «lista» o «retenida» con el motivo a la vista: nunca
 * se publica algo que no pasó los controles.
 */
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar, exigir } from "@/lib/base/resultado";
import { crearPieza, politica } from "@/lib/contenido/cola";
import { clasificarFalloPublicacion, type Canal, type Formato } from "@/lib/contenido/politica";
import { motivoDiferidoFrenado } from "@/lib/entorno/diferidos";
import { MetricoolError, programarEnMetricool } from "@/lib/redes/metricool";

export interface PiezaPlan {
  canal: Extract<Canal, "instagram" | "facebook">;
  formato: Extract<Formato, "post" | "carrusel" | "historia">;
  /** ISO (UTC). */
  fecha: string;
  titular: string;
  texto: string;
  /** Carrusel: el texto de cada diapositiva (2 a 6). */
  diapositivas?: string[];
  tema?: string;
}

/** Dirección pública del panel (para que Metricool pueda leer las imágenes). */
export function urlPublica(env: Record<string, string | undefined> = process.env): string | null {
  const directa = (env.NEXT_PUBLIC_APP_URL ?? "").trim().replace(/\/$/, "");
  if (/^https:\/\//.test(directa)) return directa;
  const vercel = (env.VERCEL_PROJECT_PRODUCTION_URL ?? "").trim();
  return vercel ? `https://${vercel}` : null;
}

/** Imágenes de una pieza: una por diapositiva (o una sola). Pura. */
export function mediaDePieza(base: string | null, id: string, p: { formato: Formato; titular: string; diapositivas?: string[] }): { tipo: "imagen"; ref: string; alt: string; texto: string }[] {
  if (!base) return [];
  const textos = p.formato === "carrusel" && p.diapositivas?.length ? [p.titular, ...p.diapositivas].slice(0, 7) : [p.titular];
  return textos.map((t, i) => ({ tipo: "imagen", ref: `${base}/piezas/${id}/${i + 1}.png`, alt: t.slice(0, 200), texto: t.slice(0, 280) }));
}

export interface ResultadoProgramacion {
  id: string | null;
  canal: string;
  formato: string;
  fecha: string;
  estado: string;
  motivo: string | null;
  metricool: "programada" | "no_conectado" | "error" | "no_corresponde";
  /** Esa misma pieza ya estaba guardada con esa fecha: no se volvió a mandar. */
  duplicada?: true;
}

export interface CtaCanal {
  /** Enlace autorizado (el de la política del canal). */
  url: string;
  /** Línea que se agrega al final del texto. */
  linea: string;
}

/** Una pieza con su texto y su enlace ya definitivos: es lo que la persona vio y confirmó. */
export interface PiezaConfirmada {
  canal: PiezaPlan["canal"];
  formato: Formato;
  titulo?: string | null;
  texto: string;
  cta_url?: string | null;
  afirmaciones?: { texto: string; evidencia?: string | null }[];
  diapositivas?: string[];
  /** ISO (UTC). */
  fecha: string;
}

export async function programarPiezas(rubroId: string, piezas: PiezaPlan[], ctaPorCanal: Record<string, CtaCanal | null>, autor = "asistente"): Promise<ResultadoProgramacion[]> {
  const out: ResultadoProgramacion[] = [];
  for (const p of piezas) {
    const cta = ctaPorCanal[p.canal] ?? null;
    const texto = cta && p.formato !== "historia" ? `${p.texto.trim()}\n\n${cta.linea}` : p.texto.trim();
    out.push(await programarPieza(rubroId, { canal: p.canal, formato: p.formato, titulo: p.titular, texto, cta_url: cta?.url ?? null, diapositivas: p.diapositivas, fecha: p.fecha }, autor));
  }
  return out;
}

/**
 * 25/12: la misma pieza ya estaba guardada pero nunca salió (Metricool la rechazó o no estaba conectado): se vuelve a
 * mandar esa. La toma una sola vez, y nunca una que esté en Metricool o que no se sepa si llegó.
 */
async function retomarSinMandar(id: string, media: ReturnType<typeof mediaDePieza>): Promise<boolean> {
  const tomada = exigir(
    await createAdminClient()
      .from("content_pieces")
      .update({ estado: "programada", motivo: null, media, updated_at: new Date().toISOString() })
      .eq("id", id)
      .in("estado", ["lista", "error", "retenida"])
      .is("proveedor_id", null)
      .select("id"),
    "volver a programar la pieza"
  );
  return !!tomada?.length;
}

/** Guarda la pieza y, si los controles y la política la dejan, la programa en Metricool. Informa lo que contestó. */
export async function programarPieza(rubroId: string, p: PiezaConfirmada, autor: string): Promise<ResultadoProgramacion> {
  // 25/12: con la base compartida ni siquiera se guarda en la cola: la publicaría producción. Con base propia se
  // guarda, y el candado de Metricool la deja «lista» sin programarla afuera.
  const freno = motivoDiferidoFrenado("programar publicaciones");
  if (freno) return { id: null, canal: p.canal, formato: p.formato, fecha: p.fecha, estado: "retenida", motivo: freno, metricool: "no_corresponde" };
  const supabase = createAdminClient();
  const id = randomUUID();
  const mediaPara = (piezaId: string) => mediaDePieza(urlPublica(), piezaId, { formato: p.formato, titular: p.titulo || p.texto, diapositivas: p.diapositivas });
  let media = mediaPara(id);
  const r: any = await crearPieza({
    id,
    rubroId,
    canal: p.canal,
    formato: p.formato,
    titulo: p.titulo ?? null,
    texto: p.texto,
    cta_url: p.cta_url ?? null,
    media,
    afirmaciones: p.afirmaciones ?? [],
    programadaPara: p.fecha,
    createdBy: autor,
  });
  const fila: ResultadoProgramacion = { id: r?.id ?? null, canal: p.canal, formato: p.formato, fecha: p.fecha, estado: r?.estado ?? "error", motivo: r?.motivo ?? null, metricool: "no_corresponde", ...(r?.duplicada ? { duplicada: true } : {}) };
  if (r?.duplicada && r.id && r.evaluacion?.publicable && (await retomarSinMandar(r.id, mediaPara(r.id)))) {
    media = mediaPara(r.id);
    fila.estado = "programada";
    fila.motivo = null;
    delete fila.duplicada;
  } else if (!r?.id || r.estado !== "programada" || r.duplicada) return fila;
  const pol = await politica(rubroId, p.canal);
  if (pol.proveedor !== "metricool" || !pol.destino_ref) {
    // 25/12: nadie más la publica. Queda «lista» con el motivo, no «programada».
    fila.estado = "lista";
    fila.motivo = "Falta conectar la marca de Metricool: no se mandó.";
    fila.metricool = "no_conectado";
    await anotar(supabase.from("content_pieces").update({ estado: fila.estado, motivo: fila.motivo, updated_at: new Date().toISOString() }).eq("id", r.id), "pieza sin conexión");
    return fila;
  }
  let m: Awaited<ReturnType<typeof programarEnMetricool>>;
  try {
    m = await programarEnMetricool(pol.destino_ref, {
      canal: p.canal,
      formato: p.formato,
      texto: p.texto,
      media: media.map((x) => x.ref),
      alt: media.map((x) => x.alt),
      fecha: p.fecha,
      zonaHoraria: pol.zona_horaria,
    });
  } catch (err) {
    const e = err as MetricoolError;
    const sinConexion = e?.tipo === "sin_conexion";
    // 25/12: si no contestó, pudo haberla programado igual: «incierta», para que nadie la repita a ciegas.
    const incierta = !sinConexion && clasificarFalloPublicacion(e) === "incierta";
    fila.estado = sinConexion ? "lista" : incierta ? "incierta" : "error";
    fila.motivo = `${incierta ? "No se sabe si Metricool la programó: revisala allá antes de repetir. " : ""}${String(e?.message ?? err)}`.slice(0, 300);
    fila.metricool = sinConexion ? "no_conectado" : "error";
    const guardada = await supabase.from("content_pieces").update({ estado: fila.estado, motivo: fila.motivo, updated_at: new Date().toISOString() }).eq("id", r.id);
    if (guardada.error) console.error(`[redes/programar] la pieza ${r.id} no se mandó y no pude guardar el motivo: ${guardada.error.message ?? "error de la base"}`);
    return fila;
  }
  // 19/12: Metricool ya la aceptó; el guardado va fuera del catch de arriba (que la devolvería a «lista»
  // o «error» y la dejaría para programar de nuevo). Se reintenta una vez; si sigue fallando, la pieza
  // queda «incierta» con el id de Metricool en el motivo y nunca se informa como programada.
  const guardar = () => supabase.from("content_pieces").update({ proveedor_id: m.id, url_publicada: m.url, motivo: null, updated_at: new Date().toISOString() }).eq("id", r.id);
  let g = await guardar();
  if (g.error) g = await guardar();
  if (g.error) {
    const motivo = `Metricool la programó (id ${m.id}) pero no pude guardarlo: revisala en Metricool antes de repetir.`.slice(0, 300);
    console.error(`[redes/programar] pieza ${r.id} programada en Metricool (id ${m.id}) sin guardar: ${g.error.message ?? "error de la base"}`);
    const marca = await supabase.from("content_pieces").update({ estado: "incierta", motivo, updated_at: new Date().toISOString() }).eq("id", r.id);
    if (marca.error) console.error(`[redes/programar] no pude dejar incierta la pieza ${r.id} (Metricool ${m.id}): ${marca.error.message ?? "error de la base"}`);
    fila.estado = "incierta";
    fila.motivo = motivo;
    fila.metricool = "error";
  } else {
    await anotar(supabase.from("content_publish_attempts").insert({ pieza_id: r.id, resultado: "omitida", detalle: "Programada en Metricool para su fecha", proveedor_id: m.id, url: m.url }), "intento de publicación programada");
    fila.metricool = "programada";
  }
  return fila;
}
