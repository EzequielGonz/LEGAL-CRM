/**
 * Mano del Cerebro sobre la versión del bot (12/12). Cumple una orden `cambiar_bot` que el directorio aprobó:
 *
 *  1. Vuelve a leer el interruptor del rubro: si está apagado no hace nada y lo anota (nunca lo prende).
 *  2. Vuelve a leer la candidata (la parte pura de `./bot.ts` decide): tiene que seguir siendo la misma versión
 *     que aprobó el directorio y seguir ganando la evaluación del laboratorio.
 *  3. Pasa por el arnés con `exigirArnes` (cambiar_bot solo pasa si ganó la evaluación).
 *  4. La activa con la misma función que usa el laboratorio (`aplicarVersionAPerfil`): una transacción en la
 *     base que guarda la versión anterior en `bot_lab_aplicaciones` y deja la línea en `ops_change_log`.
 *  5. Anota la acción en `empresa_arnes_acciones` y en la bitácora del Cerebro.
 *
 * Después, `vigilarCambiosDeBot` mira cada latido los cambios que hizo el Cerebro: si los captados empeoran
 * contra el mismo tramo de antes, vuelve solo a la versión anterior (`revertirAplicacion`) y lo anota. Nada se
 * borra: la aplicación queda con su fecha de vuelta atrás y la versión queda vetada para el Cerebro.
 *
 * Sin datos de personas en lo que anota: versiones, conteos y motivos.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { exigir } from "@/lib/base/resultado";
import { RUBRO_IDS } from "@/lib/rubros";
import { getAutomationPause } from "@/lib/automation-pause";
import { aplicarVersionAPerfil, LaboratorioError, revertirAplicacion } from "@/lib/laboratorio/servicio";
import { anotarAlTerminar, anotarEnCerebro } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { ArnesError, exigirArnes } from "@/lib/oficina/empresa/salidas";
import type { Grupo } from "@/lib/oficina/empresa/arnes";
import type { Slug } from "@/lib/alcance";
import type { Orden } from "@/lib/cerebro/orquestador";
import { anotarAccion, autonomiaDelRubro, ROL_ORQUESTADOR, type ResultadoMano } from "./campanas-servidor";
import { candidataDelRubro, DIAS_SIMULACION_VALIDA, leerFilaSimulacion, tramosDeComparacion, veredictoCambioBot, VIGILANCIA_BOT, type Candidata, type VersionLab } from "./bot";

const db = () => createAdminClient() as any;

/** Con este nombre firma el Cerebro las versiones que activa o vuelve atrás (en el laboratorio y en el registro). */
export const ACTOR_CEREBRO = "cerebro";
const PREFIJO_APLICACION = "bot_lab_aplicaciones:";
const PREFIJO_VIGILADO = "bot:vigilado:";

/** Versión que rige hoy en el perfil y si hay una comparación A/B por porcentaje en curso. */
async function asignacionDelRubro(rubro: Slug): Promise<{ activa: number; comparando: boolean }> {
  // 19/12: una falla de la base lanza (antes se tomaba la v2 como activa y se decidía sobre eso).
  const data = exigir(await db().from("bot_knowledge_assignment").select("version, comparar_con").eq("rubro", rubro).maybeSingle(), "leer la versión activa del bot") as { version?: number; comparar_con?: number | null } | null;
  return { activa: Number(data?.version ?? 2), comparando: data?.comparar_con != null };
}

/** Cambios del Cerebro en el rubro: los que siguen a prueba (sin juzgar) y las versiones que tuvo que volver atrás. */
async function cambiosDelCerebro(rubro: Slug, ahora: Date): Promise<{ aPrueba: boolean; vetadas: Set<number> }> {
  // 19/12: sin esta lista no se sabe qué cambio sigue a prueba ni qué versión está vetada: lanza.
  const data = exigir(
    await db()
      .from("bot_lab_aplicaciones")
      .select("id, version, aplicada_at, revertida_at, revertida_por")
      .eq("tipo", "version_perfil")
      .eq("rubro", rubro)
      .eq("aplicada_por", ACTOR_CEREBRO)
      .order("aplicada_at", { ascending: false })
      .limit(50),
    "leer los cambios de bot del Cerebro"
  );
  const filas = (data ?? []) as { id: string; version: number; aplicada_at: string; revertida_at: string | null; revertida_por: string | null }[];
  const vetadas = new Set(filas.filter((f) => f.revertida_at && f.revertida_por === ACTOR_CEREBRO).map((f) => Number(f.version)));
  const corte = ahora.getTime() - VIGILANCIA_BOT.diasMaximos * 86_400_000;
  const aPrueba = filas.some((f) => !f.revertida_at && new Date(f.aplicada_at).getTime() > corte);
  return { aPrueba, vetadas };
}

/**
 * Candidata del rubro, o null. Una a la vez: mientras un cambio anterior del Cerebro sigue a prueba no se
 * propone otro (si no, la comparación de captados mezcla dos cambios).
 */
export async function leerCandidataBot(rubro: Slug, ahora: Date = new Date()): Promise<Candidata | null> {
  const desde = new Date(ahora.getTime() - DIAS_SIMULACION_VALIDA * 86_400_000).toISOString();
  const [{ activa, comparando }, { aPrueba, vetadas }, sims, vers] = await Promise.all([
    asignacionDelRubro(rubro),
    cambiosDelCerebro(rubro, ahora),
    db().from("bot_lab_simulaciones").select("id, creada_at, estado, pedido, resultado").eq("estado", "listo").gte("creada_at", desde).order("creada_at", { ascending: false }).limit(30),
    db().from("bot_lab_versiones").select("version, rubros, archived_at"),
  ]);
  if (aPrueba) return null;
  // 19/12: sin simulaciones o versiones leídas no se elige candidata a ciegas: lanza (el latido la anota como falla).
  exigir(sims, "leer las simulaciones del laboratorio");
  exigir(vers, "leer las versiones del laboratorio");
  const simulaciones = ((sims.data ?? []) as any[]).map(leerFilaSimulacion).filter((s): s is NonNullable<typeof s> => !!s);
  const versiones: VersionLab[] = ((vers.data ?? []) as any[]).map((v) => ({ version: Number(v.version), rubros: Array.isArray(v.rubros) ? v.rubros : [], archivada: !!v.archived_at }));
  return candidataDelRubro(rubro, simulaciones, activa, versiones, vetadas, ahora, comparando);
}

/**
 * Cumple una orden `cambiar_bot` ya aprobada (por el directorio o por el comité). Nunca tira error: devuelve
 * el resultado. La versión la vuelve a leer y decidir acá; la orden solo dice cuál aprobaron.
 */
export async function ejecutarCambioBot(o: Orden, ahora: Date = new Date()): Promise<ResultadoMano> {
  if (o.tipo !== "cambiar_bot" || !o.rubro) return { estado: "sin_efecto", texto: "La orden no es de cambiar el bot." };
  const rubro = o.rubro;
  const accion = "cambiar_bot" as const;
  const rechazo = async (motivo: string, estado: ResultadoMano["estado"] = "rechazada"): Promise<ResultadoMano> => {
    await anotarAccion({ accion, rubro, linea: null, permitida: false, motivo, referencia: o.clave }, ahora);
    return { estado, texto: motivo };
  };
  try {
    // 1. Interruptor del rubro, leído ahora.
    if (!(await autonomiaDelRubro(rubro))) return rechazo("La autonomía de la empresa está apagada para este rubro.");

    // 2. La candidata, leída ahora: la misma versión que se aprobó y que siga ganando.
    const c = await leerCandidataBot(rubro, ahora);
    if (!c) return rechazo("Ya no hay una versión candidata que gane la evaluación (o hay un cambio anterior todavía a prueba).", "sin_efecto");
    if (o.versionBot != null && o.versionBot !== c.version) return rechazo(`La versión aprobada (v${o.versionBot}) ya no es la candidata (ahora v${c.version}): se vuelve a decidir en el próximo latido.`, "sin_efecto");

    // 3. El arnés.
    const pausa = await getAutomationPause();
    try {
      exigirArnes({ accion, rubroDelRol: rubro, rubroDeLaAccion: rubro, autonomiaEncendida: true, pausaGeneral: pausa.outboundPaused, ahora, ganoEvaluacion: c.ganoEvaluacion });
    } catch (e) {
      return rechazo(e instanceof ArnesError ? e.message : "El arnés no dejó cambiar el bot.");
    }

    // 4. La activa el laboratorio, en una transacción que guarda la anterior.
    let aplicacion: { id: string };
    try {
      aplicacion = await aplicarVersionAPerfil(rubro, c.version, ACTOR_CEREBRO);
    } catch (e) {
      if (e instanceof LaboratorioError) return rechazo(`El laboratorio no la dejó activar: ${e.message}`);
      throw e;
    }

    // 5. Se anota.
    const texto = `Activé la versión v${c.version} del bot. ${c.motivo} La miro ${VIGILANCIA_BOT.diasMaximos} días: si los captados empeoran, vuelvo sola a la anterior.`;
    await anotarAccion({ accion, rubro, linea: null, permitida: true, motivo: c.motivo, referencia: `${PREFIJO_APLICACION}${aplicacion.id}` }, ahora);
    anotarAlTerminar({ pieza: "empresa", rol: ROL_ORQUESTADOR, rubro, queHizo: texto.slice(0, 600), pendiente: `Vigilar captados de v${c.version} contra la semana previa.`, referencia: `${PREFIJO_APLICACION}${aplicacion.id}` });
    return { estado: "ejecutada", texto };
  } catch (e) {
    const motivo = `No se pudo cambiar el bot: ${(e as Error)?.message ?? "error desconocido"}`.slice(0, 400);
    await anotarAccion({ accion, rubro, linea: null, permitida: false, motivo, referencia: o.clave }, ahora).catch(() => false);
    return { estado: "fallida", texto: motivo };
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
  vueltasAtras: number;
  quedaron: number;
}

/**
 * Mira los cambios de versión que hizo el Cerebro y que siguen sin juzgar. Corre en cada latido aunque el
 * interruptor esté apagado: volver atrás es la acción segura. Cada cambio se juzga una sola vez (queda la
 * marca en la bitácora); antes de los días mínimos, o sin datos suficientes, se sigue mirando.
 */
export async function vigilarCambiosDeBot(ahora: Date = new Date()): Promise<ResultadoVigilancia> {
  const r: ResultadoVigilancia = { revisadas: 0, vueltasAtras: 0, quedaron: 0 };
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
        const nota = `El Cerebro volvió atrás: empeoraron los captados (${cifras}).`.slice(0, 300);
        try {
          await revertirAplicacion(f.id, nota, ACTOR_CEREBRO);
        } catch (e) {
          await anotarEnCerebro({ pieza: "empresa", rol: ROL_ORQUESTADOR, rubro: f.rubro, queHizo: `Quise volver de v${f.version} a ${anterior} porque empeoraron los captados, pero no pude.`.slice(0, 600), pendiente: `Revisar a mano en el laboratorio: ${(e as Error)?.message ?? "error"}`.slice(0, 400), referencia: marca });
          // Queda marcada como juzgada: si alguien cambió la versión a mano después, el Cerebro no la pisa ni insiste.
          continue;
        }
        await anotarAccion({ accion: "cambiar_bot", rubro: f.rubro, linea: null, permitida: true, motivo: `Volvió sola a ${anterior}: ${cifras}.`, referencia: `revertir:${f.id}` }, ahora);
        await anotarEnCerebro({ pieza: "empresa", rol: ROL_ORQUESTADOR, rubro: f.rubro, queHizo: `Volví de v${f.version} a ${anterior}: ${cifras}.`.slice(0, 600), queAprendio: `v${f.version} no sirve para este rubro: no se vuelve a proponer sola.`, referencia: marca });
        r.vueltasAtras += 1;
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
