/**
 * Mano del Cerebro sobre las redes (12/12). Cumple una orden `publicar_en_redes`: programa en Metricool piezas
 * que ya están en la cola de Contenido de la marca, listas y sin programar.
 *
 *  1. Vuelve a leer el permiso de «Publicación en redes»: apagado, vencido o ilegible, no hace nada y lo anota. Lo
 *     repite, con la pausa general, antes de cada pieza.
 *  2. Lee las políticas de Instagram y Facebook de la marca: tienen que estar habilitadas, sin pausa, con
 *     Metricool y con una marca de Metricool que sea solo de este rubro.
 *  3. Por cada pieza «lista»: la parte pura (`./redes.ts`) y los controles de la cola (`evaluarPieza`), y el
 *     arnés con `exigirArnes` (red conectada, cupo del día en esa red, texto y, si es reel, el «sí» de marca y
 *     riesgo del comité con las reglas de reels). Como mucho `ARNES.publicacionesPorDia` por día y por red.
 *  4. La reserva en la base (lista → programada, solo si nadie la tocó) y la programa en Metricool con la
 *     misma función que usa el panel. Si Metricool falla, vuelve a «lista» con el motivo.
 *  5. Anota cada publicación en `empresa_arnes_acciones` y un resumen en la bitácora del Cerebro.
 *
 * Nunca genera imágenes, videos ni textos (no usa servicios pagos de generación) y nunca toca la bio ni el
 * botón de los perfiles: este archivo no importa ningún módulo de perfiles (lo controla una prueba).
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar as anotarEnBase, contar, exigir } from "@/lib/base/resultado";
import { RUBRO_IDS } from "@/lib/rubros";
import { getAutomationPause } from "@/lib/automation-pause";
import { evaluarPieza, MOTIVO_RETENCION_TEXTO, type Canal, type Formato } from "@/lib/contenido/politica";
import { credencialesMetricool, MetricoolError, programarEnMetricool } from "@/lib/redes/metricool";
import { FILTRO_NO_SACADAS } from "@/lib/redes/pausa";
import { urlPublica } from "@/lib/redes/programar";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { ArnesError, exigirArnes } from "@/lib/oficina/empresa/salidas";
import type { AprobacionReel } from "@/lib/oficina/empresa/arnes";
import { SLUGS_PERFIL, type SlugPerfil } from "@/lib/marca";
import type { Slug } from "@/lib/alcance";
import { diaArgentino, type Orden } from "@/lib/cerebro/orquestador";
import { anotarAccion, autonomiaDelRubro, ROL_ORQUESTADOR, type ResultadoMano } from "./campanas-servidor";
import { permisoPara } from "@/lib/oficina/empresa/interruptores";
import { motivoDiferidoFrenado } from "@/lib/entorno/diferidos";
import { aprobacionVencida } from "./reserva";
import { cupoDePublicacion, destinoExclusivo, horariosLibres, problemaDePieza, type PiezaCola } from "./redes";

const db = () => createAdminClient() as any;

const CANALES = ["instagram", "facebook"] as const;
const FORMATOS = ["post", "carrusel", "historia", "video"] as const;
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
export async function leerRedesDelRubro(rubro: Slug): Promise<{ piezasListas: number; conectadas: boolean; redesConectadas: number }> {
  // 25/12: si no se puede leer la cola o las políticas, lanza: el latido lo anota como falla y no dice «no hay piezas».
  const [cola, pols] = await Promise.all([
    db().from("content_pieces").select("id", { count: "exact", head: true }).eq("rubro_id", RUBRO_IDS[rubro]).eq("estado", "lista").is("proveedor_id", null).in("canal", CANALES as unknown as string[]).in("formato", FORMATOS as unknown as string[]),
    politicasDeRedes(),
  ]);
  const piezasListas = contar(cola, "contar las piezas listas de la marca");
  const usables = credencialesMetricool() ? canalesUsables(rubro, pols).size : 0;
  return { piezasListas, conectadas: usables > 0, redesConectadas: usables };
}

/**
 * Publicaciones que el Cerebro ya programó hoy en la marca, por red (lo que cuenta el arnés, 12/12: el cupo es
 * por red). La red sale del motivo anotado («… en instagram.»); si no se reconoce, cuenta para todas (por las
 * dudas, nunca de menos).
 */
async function publicacionesDeHoy(rubro: Slug, ahora: Date): Promise<Map<string, number>> {
  const inicio = new Date(`${diaArgentino(ahora)}T03:00:00Z`).toISOString();
  const { data, error } = await db().from("empresa_arnes_acciones").select("motivo").eq("rubro", rubro).eq("accion", "publicar_en_redes").eq("permitida", true).gte("created_at", inicio);
  // 12/12 (auditoría): si no se puede leer lo ya publicado, no se publica (nunca se asume cupo libre).
  if (error) throw new Error("No se pudo leer cuántas publicaciones hubo hoy; no se publica.");
  const porRed = new Map<string, number>(CANALES.map((c) => [c, 0]));
  for (const f of (data ?? []) as { motivo: string | null }[]) {
    const red = CANALES.find((c) => new RegExp(`\\ben ${c}\\.?$`).test(String(f.motivo ?? "").trim()));
    for (const c of red ? [red] : CANALES) porRed.set(c, (porRed.get(c) ?? 0) + 1);
  }
  return porRed;
}

/**
 * Reels aprobados por el comité de auditoría (12/12): ejecuciones `publicar_en_redes` de la pieza con el «sí»
 * de los auditores de marca y de riesgo en la última vuelta y el chequeo de las reglas de reels. Sin la
 * migración 0712, ninguno (los reels no salen).
 */
async function aprobacionesDeReels(ids: readonly string[]): Promise<Map<string, AprobacionReel>> {
  const out = new Map<string, AprobacionReel>();
  if (!ids.length) return out;
  const { data, error } = await db().from("oficina_empresa_ejecuciones").select("id, pieza_id, vuelta, chequeo_reel").eq("accion", "publicar_en_redes").eq("estado", "aprobada_auditoria").in("pieza_id", ids as string[]);
  if (error || !data?.length) return out;
  const { data: votos } = await db().from("oficina_empresa_votos").select("ejecucion_id, vuelta, auditor, aprueba").in("ejecucion_id", (data as any[]).map((d) => d.id));
  for (const e of data as any[]) {
    const deEsta = ((votos ?? []) as any[]).filter((v) => v.ejecucion_id === e.id && v.vuelta === e.vuelta);
    const si = (a: string) => deEsta.some((v) => v.auditor === a && v.aprueba === true);
    const c = e.chequeo_reel && typeof e.chequeo_reel === "object" ? e.chequeo_reel : {};
    out.set(e.pieza_id, {
      comite: { marca: si("auditor-marca"), riesgo: si("auditor-riesgo") },
      chequeo: { personajesAnimados: c.personajesAnimados === true, sinCarasReales: c.sinCarasReales === true, sinCarteles: c.sinCarteles === true, vozRioplatense: c.vozRioplatense === true, ganchoSegundo1: c.ganchoSegundo1 === true, sinCifrasInventadas: c.sinCifrasInventadas === true },
    });
  }
  return out;
}

/** Horarios ya ocupados por la marca en una red (programadas, publicándose, publicadas o inciertas) en los próximos días. */
async function horariosOcupados(rubro: Slug, ahora: Date, canal: string): Promise<string[]> {
  const desde = new Date(ahora.getTime() - 86_400_000).toISOString();
  const hasta = new Date(ahora.getTime() + 10 * 86_400_000).toISOString();
  const { data, error } = await db().from("content_pieces").select("programada_para").eq("rubro_id", RUBRO_IDS[rubro]).in("estado", ["programada", "publicando", "publicada", "incierta"]).eq("canal", canal).gte("programada_para", desde).lte("programada_para", hasta);
  if (error) throw new Error("No se pudo leer el calendario de la marca; no se publica.");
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
  const arranque = Date.now();
  const rechazo = async (motivo: string, estado: ResultadoMano["estado"] = "rechazada"): Promise<ResultadoMano> => {
    await anotarAccion({ accion, rubro, linea: null, permitida: false, motivo, referencia: o.clave }, ahora);
    return { estado, texto: motivo };
  };
  try {
    // 1. Entorno y permiso de «Publicación en redes» del rubro, leídos ahora.
    const entorno = motivoDiferidoFrenado("programar publicaciones");
    if (entorno) return { estado: "rechazada", texto: entorno };
    const vencida = aprobacionVencida(o.aprobadaAt, ahora);
    if (vencida) return rechazo(vencida);
    const permiso = permisoPara(await autonomiaDelRubro(rubro), accion);
    if (!permiso.ok) return rechazo(permiso.motivo);
    if (!credencialesMetricool()) return rechazo("Metricool no está conectado en el servidor: no se programa nada.", "sin_efecto");

    // 2. Canales usables de la marca.
    const canales = canalesUsables(rubro, await politicasDeRedes());
    if (!canales.size) return rechazo("Ningún canal de la marca está habilitado con Metricool y una marca propia (o la marca de Metricool la comparte otro rubro).", "sin_efecto");

    // 3. Cupo, horarios y piezas.
    // 12/12: el cupo es por red y por marca (2 por día en cada red conectada).
    const hoy = await publicacionesDeHoy(rubro, ahora);
    const redes = [...canales.keys()];
    const cupoTotal = redes.reduce((n, c) => n + cupoDePublicacion(hoy.get(c) ?? 0), 0);
    const cupo = Math.min(cupoTotal, o.cantidad ?? Number.MAX_SAFE_INTEGER);
    if (cupo <= 0) return rechazo(`Ya hay las publicaciones de hoy en cada red de esta marca.`, "sin_efecto");
    const horariosPorRed = new Map<string, string[]>();
    for (const c of redes) horariosPorRed.set(c, horariosLibres(cupoDePublicacion(hoy.get(c) ?? 0), await horariosOcupados(rubro, ahora, c), ahora));
    if (![...horariosPorRed.values()].some((h) => h.length)) return rechazo("No hay horarios libres en los próximos días (el calendario de la marca está lleno).", "sin_efecto");
    const usadosPorRed = new Map<string, number>();
    const { data, error } = await db()
      .from("content_pieces")
      .select("id, rubro_id, canal, formato, titulo, texto, cta_url, media, afirmaciones")
      .eq("rubro_id", RUBRO_IDS[rubro])
      .eq("estado", "lista")
      .is("proveedor_id", null)
      // 25/12: las que una persona sacó de Metricool no vuelven a salir por su cuenta.
      .or(FILTRO_NO_SACADAS)
      .in("canal", [...canales.keys()])
      .in("formato", FORMATOS as unknown as string[])
      .order("created_at", { ascending: true })
      .limit(MAX_PIEZAS);
    if (error) throw new Error(`piezas: ${error.message}`);
    const piezas = (data ?? []) as (PiezaCola & { cta_url: string | null; afirmaciones: unknown })[];
    if (!piezas.length) return rechazo("No hay piezas listas sin programar en la cola de la marca.", "sin_efecto");
    const reels = await aprobacionesDeReels(piezas.filter((p) => p.formato === "video").map((p) => p.id));

    const base = urlPublica();
    const programadas: string[] = [];
    const omitidas: Record<string, number> = {};
    const omitir = (motivo: string) => (omitidas[motivo] = (omitidas[motivo] ?? 0) + 1);
    let corte: string | null = null;
    // Las «inciertas» (Metricool ya las aceptó, pero no se pudo guardar su id) también gastan cupo.
    let inciertas = 0;

    for (const p of piezas) {
      if (programadas.length + inciertas >= cupo) break;
      const pol = canales.get(p.canal)!;
      const libres = horariosPorRed.get(p.canal) ?? [];
      const usados = usadosPorRed.get(p.canal) ?? 0;
      if (usados >= libres.length) continue;
      const reel = reels.get(p.id) ?? null;
      const problema = problemaDePieza(p, rubro, base, reel);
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
      // 25/12: permiso, vencimiento, plazo de la aprobación y pausa general se vuelven a leer antes de cada pieza. Si
      // el dueño lo apaga en el medio, las que faltan no salen.
      const [permisoAhora, pausa] = await Promise.all([autonomiaDelRubro(rubro), getAutomationPause()]);
      const sigue = permisoPara(permisoAhora, accion);
      corte = sigue.ok ? aprobacionVencida(o.aprobadaAt, new Date(ahora.getTime() + (Date.now() - arranque))) : sigue.motivo;
      if (corte) break;
      try {
        exigirArnes({
          accion,
          rubroDelRol: rubro,
          rubroDeLaAccion: rubro,
          autonomiaEncendida: true,
          pausaGeneral: pausa.outboundPaused,
          ahora,
          red: p.canal,
          redesConectadas: redes,
          publicacionesHoy: (hoy.get(p.canal) ?? 0) + usados,
          formato: p.formato,
          reel,
          texto: `${p.titulo ?? ""}\n${p.texto}`,
        });
      } catch (e) {
        const motivo = e instanceof ArnesError ? e.message : "El arnés no dejó programarla.";
        if (/pausa general|apagada/i.test(motivo)) {
          corte = motivo;
          break;
        }
        omitir(motivo);
        continue;
      }

      // 4. Reserva (solo si sigue lista y sin programar) y programación en Metricool.
      const fecha = libres[usados];
      usadosPorRed.set(p.canal, usados + 1);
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
      let m: Awaited<ReturnType<typeof programarEnMetricool>>;
      try {
        m = await programarEnMetricool(pol.destino_ref!, { canal: p.canal as Canal, formato: p.formato as Formato, texto: p.texto, media: media.map((x) => x.ref), alt: media.map((x) => x.alt ?? ""), fecha, zonaHoraria: pol.zona_horaria });
      } catch (err) {
        const e = err as MetricoolError;
        const motivo = `Metricool: ${String(e?.message ?? err)}`.slice(0, 300);
        const volver = e?.tipo === "sin_conexion" || e?.tipo === "token_vencido" || e?.tipo === "sin_respuesta";
        // 19/12: si no se pudo devolver la reserva, lanza (la orden queda fallida y lo registra): la pieza no
        // puede quedar «programada» sin estar en Metricool sin que nadie lo sepa.
        exigir(await db().from("content_pieces").update({ estado: volver ? "lista" : "error", programada_para: volver ? null : fecha, motivo, updated_at: new Date().toISOString() }).eq("id", p.id), "devolver la reserva de la pieza");
        omitir(motivo);
        if (e?.tipo === "sin_conexion" || e?.tipo === "token_vencido") {
          corte = motivo;
          break;
        }
        continue;
      }
      // 19/12: Metricool ya la aceptó. Fuera del try de arriba, así una falla de la base no la devuelve a «lista»
      // (se programaría dos veces). Se reintenta una vez; si sigue fallando queda «incierta» con el id de
      // Metricool en el motivo, para revisarla antes de repetir, y no se cuenta como programada.
      const guardar = () => db().from("content_pieces").update({ proveedor_id: m.id, url_publicada: m.url, updated_at: new Date().toISOString() }).eq("id", p.id);
      let g = await guardar();
      if (g.error) g = await guardar();
      if (g.error) {
        const motivo = `Metricool la programó (id ${m.id}) pero no pude guardarlo: revisala en Metricool antes de repetir.`.slice(0, 300);
        console.error(`[cerebro/manos/redes] pieza ${p.id} programada en Metricool (id ${m.id}) sin guardar: ${g.error.message ?? "error de la base"}`);
        const marca = await db().from("content_pieces").update({ estado: "incierta", motivo, updated_at: new Date().toISOString() }).eq("id", p.id);
        if (marca.error) console.error(`[cerebro/manos/redes] no pude dejar incierta la pieza ${p.id} (Metricool ${m.id}): ${marca.error.message ?? "error de la base"}`);
        omitir(motivo);
        // Metricool la tiene: cuenta para el cupo y el arnés, y su horario queda ocupado.
        await anotarAccion({ accion, rubro, linea: null, permitida: true, motivo: `Programada para ${fecha} en ${p.canal}.`, cantidad: 1, referencia: `content_pieces:${p.id}` }, ahora);
        inciertas++;
        continue;
      }
      await anotarEnBase(db().from("content_publish_attempts").insert({ pieza_id: p.id, resultado: "omitida", detalle: "Programada por el Cerebro en Metricool para su fecha", proveedor_id: m.id, url: m.url }), "intento de publicación del Cerebro");
      await anotarAccion({ accion, rubro, linea: null, permitida: true, motivo: `Programada para ${fecha} en ${p.canal}.`, cantidad: 1, referencia: `content_pieces:${p.id}` }, ahora);
      programadas.push(`${p.canal} ${fecha}`);
    }

    // 5. Resumen.
    const resumenOmitidas = Object.entries(omitidas)
      .map(([m, n]) => `${n} × ${m}`)
      .join(" · ");
    if (!programadas.length) {
      return rechazo(`No se programó ninguna pieza. ${corte ?? ""} ${resumenOmitidas}`.trim().slice(0, 400), corte ? "rechazada" : "sin_efecto");
    }
    const texto = `Programé ${programadas.length} ${programadas.length === 1 ? "publicación" : "publicaciones"} de la cola (${programadas.join(", ")}).${resumenOmitidas ? ` Quedaron sin programar: ${resumenOmitidas}.` : ""}${corte ? ` Frené ahí: ${corte}` : ""}`;
    anotarAlTerminar({ pieza: "empresa", rol: ROL_ORQUESTADOR, rubro, queHizo: texto.slice(0, 600), pendiente: corte ? corte.slice(0, 400) : null, referencia: o.clave });
    return { estado: "ejecutada", texto, cantidad: programadas.length };
  } catch (e) {
    const motivo = `No se pudo programar en redes: ${(e as Error)?.message ?? "error desconocido"}`.slice(0, 400);
    await anotarAccion({ accion, rubro, linea: null, permitida: false, motivo, referencia: o.clave }, ahora).catch(() => false);
    return { estado: "fallida", texto: motivo };
  }
}
