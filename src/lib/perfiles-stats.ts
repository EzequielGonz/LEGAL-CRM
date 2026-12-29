import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProfileMetrics, type ProfileMetrics } from "@/lib/metrics";
import { personasQueEscribieron } from "@/lib/estadisticas-personas";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { conTope, crearMemoriaCorta } from "@/lib/cifras/memoria";
import { crearMedicion, seguirDespues, type Medicion } from "@/lib/cifras/medicion";
import { conservarPerfiles } from "@/lib/cifras/anterior";
import { exigir } from "@/lib/base/resultado";

/**
 * Vista previa de cada perfil (pantalla de perfiles y teléfono). Usa el
 * cálculo único de cifras (bloque 1.5): lo que se ve acá coincide con
 * Estadísticas y con Casos. Además (18/10): mensajes que llegaron en las
 * últimas 24 h, la campaña más reciente y las publicaciones programadas.
 * 24/12: en todas las cifras y listas, null = no se pudo leer; un 0 o una lista vacía son de verdad.
 * 25/12: cada rubro se lee y se guarda por separado, con un tope de espera: uno lento no frena a los otros.
 */
export type RubroRow = {
  id: string;
  slug: string;
  name: string;
  emoji: string | null;
  description: string | null;
};

export type PerfilStats = RubroRow & {
  /** captados (unidad: oportunidad) */
  agendados: number | null;
  /** captados sin derivar */
  cerrados: number | null;
  /**
   * Qué requiere acción de una persona. `humano` = «Esperan respuesta» (la lista única de Hoy, Resumen, Activos y
   * Chats); null = no se pudo leer (se muestra «—», nunca otra cuenta ni cero).
   */
  accion: { humano: number | null; sin_derivar: number | null; revision: number | null };
  /** Últimos captados. */
  casos: { id: string; full_name: string | null; phone: string | null }[] | null;
  /** Personas que escribieron en las últimas 24 h (24/10; null = no se pudo leer). */
  recibidos24h: number | null;
  /** Campaña más reciente sin archivar (null = no hay o no se pudo leer; lo segundo deja `alDia` en null). */
  campana: { id: string; nombre: string; estado: string } | null;
  /** Publicaciones programadas que todavía no salieron. */
  programadas: number | null;
  /** «Todo al día»: true solo si se leyó todo y no hay nada pendiente ni nuevo; null = faltó leer algo y no se puede afirmar. */
  alDia: boolean | null;
  /** Lo que no se pudo leer (o no llegó a tiempo). El navegador conserva ahí el dato anterior. */
  sinLeer?: CampoTarjeta[];
  /** Cuándo se leyó lo más viejo de la tarjeta, si no es de ahora (ISO). */
  deAntes?: string;
};

export type CampoTarjeta = "captados" | "esperan" | "casos" | "recibidos" | "campana" | "programadas";

/** Cuánto se espera a un rubro antes de mostrar lo que haya (la lectura sigue y queda guardada). */
export const TOPE_RUBRO_MS = 5_000;
/** Cuánto se guarda una tarjeta incompleta: unos segundos, para no releer en cadena ni fijar un «sin dato». */
export const SEGUNDOS_PARCIAL = 5;
/** Pasado esto, las cifras que vienen de la caché de datos se muestran con su hora. */
const METRICAS_VIEJAS_MS = 5 * 60_000;

const CASOS_PREVIEW_LIMIT = 8;

const AREAS: Record<string, string[]> = {
  juridico: ["civil", "penal"],
  agencia_0km: ["agencia_0km"],
  coberturas_medicas: ["coberturas_medicas"],
  marketing: ["marketing"],
};

/** Rubros activos en el orden de la pantalla (15/11: aparte, para empezar otras lecturas sin esperar las cifras). */
async function leerRubrosActivosSinCache(): Promise<RubroRow[]> {
  const r = await createAdminClient()
    .from("rubros")
    .select("id, slug, name, emoji, description")
    .eq("active", true)
    .order("sort_order", { ascending: true });
  // 24/12: si la base falla, error (así no se guarda 60 s una lista vacía que borraba las cuatro tarjetas).
  return (exigir(r, "leer los perfiles activos") ?? []) as RubroRow[];
}

/** 22/11 (velocidad): la lista de rubros casi no cambia; se guarda 60 s en el servidor (no lleva datos de personas ni cifras). La sesión se comprueba antes, en cada pantalla. */
export const leerRubrosActivos: () => Promise<RubroRow[]> = unstable_cache(leerRubrosActivosSinCache, ["rubros-activos"], { revalidate: 60, tags: ["rubros"] });

const memoriaPerfiles = crearMemoriaCorta<PerfilStats[]>(30_000, Date.now, { deCifras: true });

/** Lo que va llegando de un rubro: sin definir = todavía no llegó; null = falló. */
type Leido = {
  metricas?: ProfileMetrics | null;
  casos?: PerfilStats["casos"];
  recibidos?: number | null;
  campana?: { c: PerfilStats["campana"] } | null;
  programadas?: number | null;
  piden?: number | null;
};

/** Lecturas en curso, para mostrar lo que ya llegó de un rubro que pasó el tope. */
const enCurso = new Map<string, Leido>();
/** Qué pedido leyó lo que está guardado (para el registro). */
const leidoPor = new Map<string, string>();

/**
 * Lo último leído de cada rubro en esta instancia (lleva nombres: solo memoria, nunca la caché de datos). Un rubro
 * que siempre pasa el tope se muestra con esto, y su hora, en vez de quedar «sin dato» para siempre.
 */
const ultimas = new Map<string, { tarjeta: PerfilStats; turno: number; leida: number }>();
/** Desde qué lectura vale: después de pausar o lanzar, lo anterior no se vuelve a mostrar. */
const valeDesde = new Map<string, number>();
let turnos = 0;

function guardarUltima(id: string, tarjeta: PerfilStats, turno: number): void {
  const u = ultimas.get(id);
  // Una lectura vieja que termina tarde no pisa a una más nueva.
  if (turno < (valeDesde.get(id) ?? 0) || (u && u.turno > turno)) return;
  const completada = u ? conservarPerfiles([u.tarjeta], [tarjeta], new Date(u.leida).toISOString())[0] : tarjeta;
  ultimas.set(id, { tarjeta: completada, turno, leida: Date.now() });
}

function armar(r: RubroRow, l: Leido): PerfilStats {
  const m = l.metricas ?? null;
  const casos = l.casos ?? null;
  const recibidos = l.recibidos ?? null;
  const programadas = l.programadas ?? null;
  const piden = l.piden ?? null;
  const sinLeer = (
    [["captados", m], ["esperan", piden], ["casos", casos], ["recibidos", recibidos], ["campana", l.campana], ["programadas", programadas]] as const
  ).flatMap(([campo, valor]) => (valor === null || valor === undefined ? [campo] : []));
  const sinDerivar = m?.derivacion.no_derivado ?? null;
  // La caché de datos puede devolver una copia vieja mientras la renueva: se dice de cuándo es.
  const deAntes = m?.calculado_en && Date.now() - Date.parse(m.calculado_en) > METRICAS_VIEJAS_MS ? m.calculado_en : undefined;
  const alDia = sinLeer.length ? null : sinDerivar === 0 && piden === 0 && recibidos === 0;
  return {
    ...r,
    agendados: m?.captacion.captado ?? null,
    cerrados: sinDerivar,
    // 06/12 (revisión): si la lista no se pudo leer, null («—»). Antes caía en `requiere_humano`, otra cuenta
    // bajo el mismo rótulo «esperan respuesta».
    accion: { humano: piden, sin_derivar: sinDerivar, revision: m?.revision_pendiente ?? null },
    casos,
    recibidos24h: recibidos,
    campana: l.campana?.c ?? null,
    programadas,
    alDia: deAntes && alDia ? null : alDia,
    sinLeer,
    deAntes,
  };
}

/**
 * Con `rubrosLeidos` no vuelve a leer los rubros (la pantalla de perfiles ya los tiene).
 * 05/12 (velocidad): se guarda 30 s en la memoria de la instancia (no en la caché de datos: lleva nombres).
 * La portada de Perfiles, el Resumen y el teléfono piden lo mismo en segundos: ahora leen la base una vez.
 * 06/12: es una memoria «de cifras»: las rutas que responden, derivan o toman un chat la vacían (`olvidarCifras`).
 * 25/12: una entrada por rubro. El tope va por fuera de la memoria, así un «no llegó» nunca queda guardado.
 * Solo con `topeMs` se deja de esperar (la pantalla de Perfiles y su sondeo, que dicen de qué hora es cada dato).
 * Sin él (Resumen, teléfono) se espera la lectura entera, como siempre.
 */
export async function loadPerfiles(rubrosLeidos?: RubroRow[], opciones: { fresco?: boolean; medicion?: Medicion; topeMs?: number } = {}): Promise<PerfilStats[]> {
  const rubros = rubrosLeidos ?? (await leerRubrosActivos());
  const medicion = opciones.medicion ?? crearMedicion("otra-pantalla");
  const tarjetas = await Promise.all(
    rubros.map(async (r) => {
      // 10/12: después de pausar o lanzar desde la tarjeta, el navegador pide «fresco» (otra instancia puede tener la copia vieja).
      if (opciones.fresco) {
        memoriaPerfiles.olvidar(r.id);
        ultimas.delete(r.id);
        valeDesde.set(r.id, turnos + 1);
      }
      let leyo = false;
      const pedido = memoriaPerfiles.leer(r.id, () => {
        leyo = true;
        return cargarRubro(r, medicion);
      });
      if (!leyo) medicion.guardado(r.slug, leidoPor.get(r.id));
      if (opciones.topeMs === undefined) return (await pedido)[0];
      const listo = await conTope<PerfilStats[] | null>(pedido, opciones.topeMs, null);
      if (listo) return listo[0];
      seguirDespues(pedido);
      medicion.falla(r.slug, "tarjeta", "no llego");
      const parcial = armar(r, enCurso.get(r.id) ?? {});
      const u = ultimas.get(r.id);
      return u ? conservarPerfiles([u.tarjeta], [parcial], new Date(u.leida).toISOString())[0] : parcial;
    })
  );
  // Sin medición propia (teléfono, resumen): la línea se escribe acá.
  if (!opciones.medicion) medicion.cerrar();
  return tarjetas;
}

async function cargarRubro(r: RubroRow, medicion: Medicion): Promise<PerfilStats[]> {
  const supabase = createAdminClient();
  const areas = AREAS[r.slug] ?? [r.slug];
  const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const l: Leido = {};
  const turno = ++turnos;
  enCurso.set(r.id, l);
  leidoPor.set(r.id, medicion.pedido);
  /** Mide la lectura; si falla (lanza o devuelve sin dato), null. */
  const leer = <T>(lectura: string, pedir: () => PromiseLike<T | null>): Promise<T | null> =>
    medicion.medir(r.slug, lectura, pedir, (v) => v === null).catch(() => null);
  /** Las consultas de Supabase no lanzan: el error viene en la respuesta. */
  const sinError = <R extends { error: unknown }>(consulta: PromiseLike<R>): PromiseLike<R> =>
    consulta.then((res) => {
      if (res.error) throw res.error;
      return res;
    });

  await Promise.all([
    leer("metricas", async () => {
      let causa: unknown;
      const m = await getProfileMetrics(r.id, (e) => (causa = e));
      if (!m && causa) throw causa;
      return m;
    }).then((v) => (l.metricas = v)),
    leer("casos", async () => {
      const res = await sinError(
        supabase
          .from("opportunities")
          .select("contact_id, contacts(full_name, phone)")
          .eq("rubro_id", r.id)
          .eq("capture_state", "captado")
          .order("captured_at", { ascending: false, nullsFirst: false })
          .limit(CASOS_PREVIEW_LIMIT)
      );
      return ((res.data ?? []) as any[]).map((o) => ({ id: o.contact_id as string, full_name: (o.contacts?.full_name ?? null) as string | null, phone: (o.contacts?.phone ?? null) as string | null }));
    }).then((v) => (l.casos = v)),
    // 24/10: personas que escribieron en 24 h (no mensajes).
    leer("recibidos", () => personasQueEscribieron(areas, desde)).then((v) => (l.recibidos = v)),
    leer("campana", async () => {
      const res = await sinError(supabase.from("campaigns").select("id, name, status").in("area", areas).is("archived_at", null).order("created_at", { ascending: false }).limit(1));
      const c: any = (res.data ?? [])[0];
      return { c: c ? { id: c.id as string, nombre: c.name as string, estado: c.status as string } : null };
    }).then((v) => (l.campana = v)),
    leer("programadas", async () => {
      const res = await sinError(supabase.from("content_pieces").select("id", { count: "exact", head: true }).eq("rubro_id", r.id).eq("estado", "programada"));
      return res.count ?? 0;
    }).then((v) => (l.programadas = v)),
    // 05/12 · cifras únicas: «Esperan respuesta», la misma lista que Hoy, Resumen, Activos y Chats.
    leer("esperan", async () => {
      const q = await leerQuienesEsperan(r.id, areas);
      if (!q.lista && q.motivo) throw { code: q.motivo };
      return q.lista ? q.lista.length : null;
    }).then((v) => (l.piden = v)),
  ]);
  if (enCurso.get(r.id) === l) enCurso.delete(r.id);
  const tarjeta = armar(r, l);
  if (tarjeta.sinLeer?.length) memoriaPerfiles.acortar(r.id, SEGUNDOS_PARCIAL * 1000);
  guardarUltima(r.id, tarjeta, turno);
  return [tarjeta];
}
