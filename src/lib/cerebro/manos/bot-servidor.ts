/**
 * Mano del Cerebro sobre la versión del bot (12/12). Desde el 25/12 SOLO PROPONE (orden 32: las versiones, el
 * entrenamiento y la configuración de los bots no se cambian solos).
 *
 *  1. Vuelve a leer el permiso de «Propuestas» del rubro: apagado o ilegible, no propone y lo anota.
 *  2. Vuelve a leer la candidata (la parte pura de `./bot.ts` decide): tiene que seguir siendo la misma versión y seguir
 *     ganando la evaluación del laboratorio, y pasa por el arnés con `exigirArnes`.
 *  3. Deja la propuesta en la columna de decisiones del dueño (0718), una sola vez. Él la tilda o la tacha; aprobarla
 *     tampoco cambia el bot: se activa a mano en el Laboratorio.
 *
 * `vigilarCambiosDeBot` mira los cambios que el Cerebro había hecho antes: si los captados empeoraron, propone volver
 * atrás. Este archivo no importa nada que pueda activar ni volver atrás una versión (lo controla una prueba).
 *
 * Sin datos de personas en lo que anota: versiones, conteos y motivos.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { exigir } from "@/lib/base/resultado";
import { RUBRO_IDS } from "@/lib/rubros";
import { getAutomationPause } from "@/lib/automation-pause";
import { anotarAlTerminar, anotarEnCerebro } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { ArnesError, exigirArnes } from "@/lib/oficina/empresa/salidas";
import type { Grupo } from "@/lib/oficina/empresa/arnes";
import type { Slug } from "@/lib/alcance";
import type { Orden } from "@/lib/cerebro/orquestador";
import { permisoPara } from "@/lib/oficina/empresa/interruptores";
import { nombreRubro } from "@/lib/oficina/empresa/director";
import { claveDeVersion, claveDeVuelta, proponerAlDueno, versionesYaPropuestas } from "./propuestas-servidor";
import { anotarAccion, autonomiaDelRubro, ROL_ORQUESTADOR, type ResultadoMano } from "./campanas-servidor";
import { candidataDelRubro, DIAS_SIMULACION_VALIDA, leerFilaSimulacion, tramosDeComparacion, veredictoCambioBot, VIGILANCIA_BOT, type Candidata, type VersionLab } from "./bot";

const db = () => createAdminClient() as any;

/** Con este nombre firmó el Cerebro las versiones que activó hasta el 25/12. Se usa solo para vigilarlas. */
export const ACTOR_CEREBRO = "cerebro";
const PREFIJO_VIGILADO = "bot:vigilado:";
const COMO_SE_APLICA = "Aprobarla no cambia el bot: después se activa a mano en el Laboratorio.";
const COMO_SE_VUELVE = "Aprobarlo no cambia el bot: después se vuelve atrás a mano en el Laboratorio.";

/** Versión que rige hoy en el perfil y si hay una comparación A/B por porcentaje en curso. */
async function asignacionDelRubro(rubro: Slug): Promise<{ activa: number; comparando: boolean }> {
  // 19/12: una falla de la base lanza (antes se tomaba la v2 como activa y se decidía sobre eso).
  const data = exigir(await db().from("bot_knowledge_assignment").select("version, comparar_con").eq("rubro", rubro).maybeSingle(), "leer la versión activa del bot") as { version?: number; comparar_con?: number | null } | null;
  return { activa: Number(data?.version ?? 2), comparando: data?.comparar_con != null };
}

/** Cambios del Cerebro en el rubro: los que siguen a prueba (sin juzgar) y las versiones que ya se volvieron atrás. */
async function cambiosDelCerebro(rubro: Slug, ahora: Date): Promise<{ aPrueba: boolean; vetadas: Set<number> }> {
  // 19/12: sin esta lista no se sabe qué cambio sigue a prueba ni qué versión está vetada: lanza.
  const data = exigir(
    await db()
      .from("bot_lab_aplicaciones")
      .select("id, version, aplicada_at, revertida_at")
      .eq("tipo", "version_perfil")
      .eq("rubro", rubro)
      .eq("aplicada_por", ACTOR_CEREBRO)
      .order("aplicada_at", { ascending: false })
      .limit(50),
    "leer los cambios de bot del Cerebro"
  );
  const filas = (data ?? []) as { id: string; version: number; aplicada_at: string; revertida_at: string | null }[];
  // 25/12: volver atrás lo hace una persona, así que cuenta cualquier vuelta atrás, la firme quien la firme.
  const vetadas = new Set(filas.filter((f) => f.revertida_at).map((f) => Number(f.version)));
  const corte = ahora.getTime() - VIGILANCIA_BOT.diasMaximos * 86_400_000;
  const aPrueba = filas.some((f) => !f.revertida_at && new Date(f.aplicada_at).getTime() > corte);
  return { aPrueba, vetadas };
}

/**
 * Candidata del rubro, o null. Una a la vez: mientras un cambio anterior del Cerebro sigue a prueba no se
 * propone otro (si no, la comparación de captados mezcla dos cambios). Una versión ya propuesta tampoco vuelve.
 */
export async function leerCandidataBot(rubro: Slug, ahora: Date = new Date()): Promise<Candidata | null> {
  const desde = new Date(ahora.getTime() - DIAS_SIMULACION_VALIDA * 86_400_000).toISOString();
  const [{ activa, comparando }, { aPrueba, vetadas }, propuestas, sims, vers] = await Promise.all([
    asignacionDelRubro(rubro),
    cambiosDelCerebro(rubro, ahora),
    versionesYaPropuestas(rubro),
    db().from("bot_lab_simulaciones").select("id, creada_at, estado, pedido, resultado").eq("estado", "listo").gte("creada_at", desde).order("creada_at", { ascending: false }).limit(30),
    db().from("bot_lab_versiones").select("version, rubros, archived_at"),
  ]);
  if (aPrueba) return null;
  // 19/12: sin simulaciones o versiones leídas no se elige candidata a ciegas: lanza (el latido la anota como falla).
  exigir(sims, "leer las simulaciones del laboratorio");
  exigir(vers, "leer las versiones del laboratorio");
  const simulaciones = ((sims.data ?? []) as any[]).map(leerFilaSimulacion).filter((s): s is NonNullable<typeof s> => !!s);
  const versiones: VersionLab[] = ((vers.data ?? []) as any[]).map((v) => ({ version: Number(v.version), rubros: Array.isArray(v.rubros) ? v.rubros : [], archivada: !!v.archived_at }));
  return candidataDelRubro(rubro, simulaciones, activa, versiones, new Set([...vetadas, ...propuestas]), ahora, comparando);
}

/**
 * Cumple una orden `cambiar_bot` ya aprobada por el directorio: la deja como propuesta para el dueño. NUNCA cambia el
 * bot. No tira error: devuelve el resultado.
 */
export async function proponerCambioBot(o: Orden, ahora: Date = new Date()): Promise<ResultadoMano> {
  if (o.tipo !== "cambiar_bot" || !o.rubro) return { estado: "sin_efecto", texto: "La orden no es sobre la versión del bot." };
  const rubro = o.rubro;
  const accion = "cambiar_bot" as const;
  const rechazo = async (motivo: string, estado: ResultadoMano["estado"] = "rechazada"): Promise<ResultadoMano> => {
    await anotarAccion({ accion, rubro, linea: null, permitida: false, motivo, referencia: o.clave }, ahora);
    return { estado, texto: motivo };
  };
  try {
    // 1. Permiso de «Propuestas», leído ahora.
    const permiso = permisoPara(await autonomiaDelRubro(rubro), accion);
    if (!permiso.ok) return rechazo(permiso.motivo);

    // 2. La candidata, leída ahora: la misma versión que votó el directorio y que siga ganando.
    const c = await leerCandidataBot(rubro, ahora);
    if (!c) return rechazo("Ya no hay una versión candidata que gane la evaluación (o hay un cambio anterior todavía a prueba).", "sin_efecto");
    if (o.versionBot != null && o.versionBot !== c.version) return rechazo(`La versión votada (v${o.versionBot}) ya no es la candidata (ahora v${c.version}): se vuelve a decidir en el próximo latido.`, "sin_efecto");
    const pausa = await getAutomationPause();
    try {
      exigirArnes({ accion, rubroDelRol: rubro, rubroDeLaAccion: rubro, autonomiaEncendida: true, pausaGeneral: pausa.outboundPaused, ahora, ganoEvaluacion: c.ganoEvaluacion });
    } catch (e) {
      return rechazo(e instanceof ArnesError ? e.message : "El arnés no dejó proponer el cambio.");
    }

    // 3. La propuesta. El bot sigue igual.
    const nombre = nombreRubro(rubro);
    const r = await proponerAlDueno({
      rubro,
      clave: claveDeVersion(c.version),
      titulo: `Pasar el bot de ${nombre} a la versión v${c.version}`,
      detalle: `${c.motivo} ${COMO_SE_APLICA}`,
      firma: `activar:v${c.version}`,
    });
    if (r === "sin_tabla") return { estado: "rechazada", texto: "Falta aplicar la migración 0718: la propuesta no se pudo dejar en tu columna. El bot sigue igual." };
    if (r === "ya_estaba") return { estado: "sin_efecto", texto: `La versión v${c.version} ya estaba en tu columna de decisiones. El bot sigue igual.` };
    const texto = `Propuse pasar el bot de ${nombre} a la versión v${c.version}: quedó en tu columna de decisiones. El bot sigue igual.`;
    anotarAlTerminar({ pieza: "empresa", rol: ROL_ORQUESTADOR, rubro, queHizo: texto.slice(0, 600), pendiente: `El dueño decide si se activa la v${c.version}.`, referencia: `decisiones_dueno:${claveDeVersion(c.version)}` });
    return { estado: "sin_efecto", texto };
  } catch (e) {
    const motivo = `No se pudo dejar la propuesta del bot: ${(e as Error)?.message ?? "error desconocido"}`.slice(0, 400);
    await anotarAccion({ accion, rubro, linea: null, permitida: false, motivo, referencia: o.clave }, ahora).catch(() => false);
    return { estado: "rechazada", texto: motivo };
  }
}

/**
 * Personas nuevas del rubro en un tramo y captados en ese mismo tramo (por fecha de captación). Se mide como
 * caudal y no por cohorte, para que el tramo nuevo (más corto en edad) no salga perjudicado.
 */
async function grupoDelTramo(rubro: Slug, desde: string, hasta: string): Promise<Grupo> {
  const rubroId = RUBRO_IDS[rubro];
  const [personas, captados] = await Promise.all([
    db().from("opportunities").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).gte("created_at", desde).lt("created_at", hasta),
    db().from("opportunities").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).gte("captured_at", desde).lt("captured_at", hasta),
  ]);
  if (personas.error || captados.error) throw new Error(`captados: ${(personas.error ?? captados.error).message}`);
  return { personas: personas.count ?? 0, respuestas: 0, captados: captados.count ?? 0 };
}

export interface ResultadoVigilancia {
  revisadas: number;
  /** Propuestas de volver atrás que quedaron en la columna del dueño. */
  propuestas: number;
  quedaron: number;
}

/**
 * Mira los cambios de versión que había hecho el Cerebro y que siguen sin juzgar. Si empeoraron los captados, propone
 * volver atrás; no toca el bot (25/12, orden 32). Corre aunque el rubro esté apagado: es solo un aviso. Cada cambio se
 * juzga una sola vez (queda la marca en la bitácora); antes de los días mínimos, o sin datos suficientes, se sigue mirando.
 */
export async function vigilarCambiosDeBot(ahora: Date = new Date()): Promise<ResultadoVigilancia> {
  const r: ResultadoVigilancia = { revisadas: 0, propuestas: 0, quedaron: 0 };
  const desde = new Date(ahora.getTime() - (VIGILANCIA_BOT.diasMaximos + 2) * 86_400_000).toISOString();
  // 19/12: una falla de la base lanza; antes se leía como «no hay cambios que vigilar».
  const data = exigir(
    await db()
      .from("bot_lab_aplicaciones")
      .select("id, rubro, version, antes, aplicada_at, revertida_at")
      .eq("tipo", "version_perfil")
      .eq("aplicada_por", ACTOR_CEREBRO)
      .is("revertida_at", null)
      .gte("aplicada_at", desde)
      .order("aplicada_at", { ascending: true })
      .limit(20),
    "leer los cambios de bot a vigilar"
  );
  const filas = (data ?? []) as { id: string; rubro: Slug; version: number; antes: { version?: number } | null; aplicada_at: string }[];
  if (!filas.length) return r;

  // 19/12: sin las marcas se volvería a juzgar un cambio ya juzgado: lanza antes de decidir.
  const marcas = exigir(await db().from("cerebro_bitacora").select("referencia").in("referencia", filas.map((f) => `${PREFIJO_VIGILADO}${f.id}`)), "leer los cambios de bot ya juzgados");
  const juzgadas = new Set(((marcas ?? []) as { referencia: string }[]).map((m) => m.referencia));

  for (const f of filas) {
    const marca = `${PREFIJO_VIGILADO}${f.id}`;
    if (juzgadas.has(marca) || !RUBRO_IDS[f.rubro]) continue;
    r.revisadas += 1;
    try {
      const t = tramosDeComparacion(f.aplicada_at, ahora);
      if (t.dias < VIGILANCIA_BOT.diasMinimos) continue;
      const [despues, antes] = await Promise.all([grupoDelTramo(f.rubro, t.despues.desde, t.despues.hasta), grupoDelTramo(f.rubro, t.antes.desde, t.antes.hasta)]);
      const v = veredictoCambioBot(despues, antes, t.dias);
      const anterior = f.antes?.version != null ? `v${f.antes.version}` : "la anterior";
      const cifras = `captados ${despues.captados} de ${despues.personas} desde el cambio contra ${antes.captados} de ${antes.personas} en el tramo de antes`;
      if (v.veredicto === "volver_atras") {
        const nombre = nombreRubro(f.rubro);
        const p = await proponerAlDueno({
          rubro: f.rubro,
          clave: claveDeVuelta(f.id),
          titulo: `Volver el bot de ${nombre} de la v${f.version} a ${anterior}`,
          detalle: `Empeoraron los captados: ${cifras}. ${COMO_SE_VUELVE}`,
          firma: `volver:v${f.version}`,
        });
        // Sin la columna de decisiones no se marca como juzgado: se vuelve a intentar en el próximo latido.
        if (p === "sin_tabla") {
          console.warn("[cerebro/manos/bot] falta la 0718: no pude dejar la propuesta de volver atrás.");
          continue;
        }
        await anotarEnCerebro({ pieza: "empresa", rol: ROL_ORQUESTADOR, rubro: f.rubro, queHizo: `Propuse volver el bot de v${f.version} a ${anterior}: ${cifras}. El bot sigue igual.`.slice(0, 600), pendiente: "El dueño decide si se vuelve atrás.", referencia: marca });
        if (p === "creada") r.propuestas += 1;
      } else if (v.veredicto === "queda") {
        await anotarEnCerebro({ pieza: "empresa", rol: ROL_ORQUESTADOR, rubro: f.rubro, queHizo: `v${f.version} queda: pasaron ${VIGILANCIA_BOT.diasMaximos} días sin que empeoren los captados (${cifras}).`.slice(0, 600), referencia: marca });
        r.quedaron += 1;
      }
    } catch (e) {
      console.warn("[cerebro/manos/bot] no pude vigilar un cambio:", (e as Error)?.message);
    }
  }
  return r;
}
