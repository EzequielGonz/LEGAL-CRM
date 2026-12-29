import { createAdminClient } from "@/lib/supabase/admin";
import { esFuncionFaltante, esTablaFaltante } from "@/lib/base/falta-tabla";
import { aSecciones, claseDe, soloVigentes, type Conocimiento, type DatosMemoria, type EntradaConocimiento } from "@/lib/cerebro/conocimiento";
import { buscarEnCerebro, soloLoVigente, type SeccionCerebro } from "@/lib/jarvis/cerebro-memoria";
import { seccionesDelCerebro } from "@/lib/jarvis/cerebro-memoria-servidor";
import { filtrarSeccionesPorRubro, perfilDeRubro, rubrosNombrados } from "@/lib/jarvis/alcance";
import { aislarSecciones, rubroParaBuscar, visibleDesde } from "@/lib/conocimiento/aislamiento";
import { leerDecisionesParaMemoria } from "@/lib/decisiones/memoria-servidor";
import { taparClavesProfundo } from "@/lib/seguridad/claves";

const COLUMNAS = "id, rubro_id, tipo, titulo, contenido, fuente, creado_por, created_at, archivada_at";
/** Las que suma la migración 0723. Si falta aplicarla, se lee y se guarda sin ellas. */
const COLUMNAS_0723 = `${COLUMNAS}, motivo, evidencia, responsable, vigente_hasta, clase, alcance, sesion, reemplaza_id, motivo_archivo`;

export const AVISO_SIN_0723 = "Todavía falta activar la memoria con vigencia y correcciones (migración 0723). No se guardó nada.";
const AVISO_SIN_0650 = "Todavía falta activar este cuaderno del cerebro (migración 0650). Avisale a Claude.";
const RESPONSABLE = "el dueño";

const tabla = () => (createAdminClient() as any).from("cerebro_conocimiento");

/** ¿El error dice que falta una columna (migración sin aplicar)? */
export function esColumnaFaltante(e: { code?: string | null; message?: string | null } | null | undefined): boolean {
  return !!e && (e.code === "42703" || e.code === "PGRST204");
}

export interface OpcionesAprendido {
  /** Negocio que se mira: lo suyo y lo común. Sin poner o null: solo lo común. */
  rubroId?: string | null;
  /** Trae los cuatro negocios juntos. Solo para quien separa después, antes de mostrar o contestar. */
  todosLosNegocios?: boolean;
  /** Suma lo anotado en esta sesión. Sin poner, lo de sesiones no entra nunca. */
  sesion?: string | null;
  /** Suma las recomendaciones sin aprobar (quien las usa tiene que mostrarlas como tales). */
  conRecomendaciones?: boolean;
}

export interface Aprendido {
  disponible: boolean;
  items: Conocimiento[];
  /** Por qué no está disponible: no es lo mismo que falte activarlo que no haberlo podido leer. */
  motivo?: "sin_activar" | "no_se_pudo_leer";
}

/**
 * Lo aprendido que vale hoy: nunca lo archivado, lo vencido ni lo reemplazado. Si la tabla todavía no existe o la
 * lectura falla devuelve `disponible: false` con el motivo, sin romper.
 */
export async function leerAprendido(limite = 200, opciones: OpcionesAprendido = {}, ahora: Date = new Date()): Promise<Aprendido> {
  const { rubroId = null, todosLosNegocios = false, sesion = null, conRecomendaciones = false } = opciones;
  // Solo un negocio conocido entra al filtro de la base; cualquier otra cosa deja lo común.
  const negocio = rubroId && perfilDeRubro(rubroId) ? rubroId : null;
  const consulta = (completa: boolean) => {
    let q = tabla().select(completa ? COLUMNAS_0723 : COLUMNAS).is("archivada_at", null);
    if (!todosLosNegocios) q = negocio ? q.or(`rubro_id.is.null,rubro_id.eq.${negocio}`) : q.is("rubro_id", null);
    if (completa) {
      // Se separa en la base, antes del tope: lo vencido o lo de otra sesión no le saca lugar a lo que vale.
      q = q.or(`vigente_hasta.is.null,vigente_hasta.gt.${ahora.toISOString()}`);
      if (!sesion) q = q.or("alcance.is.null,alcance.neq.sesion");
      if (!conRecomendaciones) q = q.or("clase.is.null,clase.neq.recomendacion");
    }
    return q.order("created_at", { ascending: false }).limit(limite);
  };
  try {
    let r = await consulta(true);
    if (r.error && esColumnaFaltante(r.error)) r = await consulta(false);
    if (r.error) {
      const falta = esTablaFaltante(r.error);
      if (!falta) console.error("[cerebro/conocimiento] No se pudo leer lo aprendido:", r.error.message);
      return { disponible: false, items: [], motivo: falta ? "sin_activar" : "no_se_pudo_leer" };
    }
    const items = soloVigentes((r.data ?? []) as Conocimiento[], ahora).filter(
      (c) =>
        (todosLosNegocios || visibleDesde(c.rubro_id, negocio)) &&
        (c.alcance !== "sesion" || (sesion !== null && c.sesion === sesion)) &&
        (conRecomendaciones || claseDe(c) !== "recomendacion"),
    );
    return { disponible: true, items: await conReemplazos(items) };
  } catch (e) {
    console.error("[cerebro/conocimiento] No se pudo leer lo aprendido:", e instanceof Error ? e.message : e);
    return { disponible: false, items: [], motivo: "no_se_pudo_leer" };
  }
}

/** Suma a cada corrección la anotación que reemplazó. Si no se puede leer, queda el aviso «reemplaza a una anterior». */
async function conReemplazos(items: Conocimiento[]): Promise<Conocimiento[]> {
  const ids = [...new Set(items.map((c) => c.reemplaza_id).filter((x): x is string => !!x))];
  if (!ids.length) return items;
  const { data, error } = await tabla().select("id, titulo, contenido, created_at").in("id", ids);
  if (error) {
    console.error("[cerebro/conocimiento] No se pudo leer lo reemplazado:", error.message);
    return items;
  }
  const porId = new Map(((data ?? []) as { id: string; titulo: string; contenido: string; created_at: string }[]).map((x) => [x.id, x]));
  return items.map((c) => {
    const v = c.reemplaza_id ? porId.get(c.reemplaza_id) : null;
    return v ? { ...c, reemplaza: { titulo: v.titulo, contenido: v.contenido, created_at: v.created_at } } : c;
  });
}

export type ResultadoGuardar = { ok: true; item: Conocimiento; aviso?: string } | { ok: false; status: number; error: string };

function fallaAlGuardar(error: { code?: string; message: string }): ResultadoGuardar {
  console.error("[cerebro/conocimiento]", error.message);
  const falta = esTablaFaltante(error);
  return { ok: false, status: falta ? 503 : 500, error: falta ? AVISO_SIN_0650 : "No se pudo guardar. Probá de nuevo." };
}

/**
 * Guarda una anotación. Sin la 0723 guarda lo básico, salvo que se haya pedido algo que cambia cuándo o cómo se usa
 * (fecha de fin, sesión o recomendación): ahí no guarda nada y lo dice, para que no quede como regla fija.
 */
export async function guardarConocimiento(entrada: EntradaConocimiento, datos: DatosMemoria, rubroId: string | null): Promise<ResultadoGuardar> {
  const base = { ...taparClavesProfundo(entrada), rubro_id: rubroId, creado_por: "operador" };
  const r = await tabla().insert({ ...base, ...taparClavesProfundo(datos), responsable: RESPONSABLE }).select(COLUMNAS_0723).single();
  if (!r.error) return { ok: true, item: r.data as Conocimiento };
  if (!esColumnaFaltante(r.error)) return fallaAlGuardar(r.error);
  if (datos.vigente_hasta || datos.alcance === "sesion" || datos.clase === "conversacion" || datos.clase === "recomendacion") return { ok: false, status: 503, error: AVISO_SIN_0723 };
  const b = await tabla().insert(base).select(COLUMNAS).single();
  if (b.error) return fallaAlGuardar(b.error);
  const sinGuardar = datos.motivo || datos.evidencia;
  return { ok: true, item: b.data as Conocimiento, ...(sinGuardar ? { aviso: "Se guardó, pero sin el motivo ni la evidencia: falta aplicar la migración 0723." } : {}) };
}

/** Guarda la corrección y archiva la anterior en un solo paso (función de la 0723). La anterior no se borra. */
export async function corregirConocimiento(id: string, entrada: EntradaConocimiento, datos: DatosMemoria, rubroId: string | null): Promise<ResultadoGuardar> {
  const e = taparClavesProfundo(entrada);
  const d = taparClavesProfundo(datos);
  const { data, error } = await (createAdminClient() as any).rpc("cerebro_corregir_conocimiento", {
    p_id: id,
    p_rubro_id: rubroId,
    p_tipo: e.tipo,
    p_titulo: e.titulo,
    p_contenido: e.contenido,
    p_fuente: e.fuente,
    p_motivo: d.motivo,
    p_evidencia: d.evidencia,
    p_responsable: RESPONSABLE,
    p_vigente_hasta: d.vigente_hasta,
    p_clase: d.clase,
  });
  if (error) {
    const m = String(error.message ?? "");
    if (esFuncionFaltante(error)) return { ok: false, status: 503, error: AVISO_SIN_0723 };
    if (/no_encontrada/.test(m)) return { ok: false, status: 404, error: "No encontré esa anotación en este perfil." };
    if (/ya_archivada/.test(m)) return { ok: false, status: 409, error: "Esa anotación ya se corrigió o se archivó. Actualizá la pantalla." };
    if (/falta_motivo/.test(m)) return { ok: false, status: 400, error: "Contá por qué la corregís." };
    return fallaAlGuardar(error);
  }
  const item = (Array.isArray(data) ? data[0] : data) as Conocimiento | undefined;
  if (!item) return { ok: false, status: 500, error: "No se pudo confirmar la corrección. Actualizá la pantalla antes de repetirla." };
  return { ok: true, item: (await conReemplazos([item]))[0] };
}

/**
 * Archiva (no borra) con su motivo. `rubroId`: el negocio desde donde se pide (null: solo lo común). Lo de otro
 * negocio no se toca. `sinSeparar` es para quien ya comprobó la relación por su cuenta (los pendientes).
 */
export async function archivarConocimiento(id: string, motivo: string, rubroId: string | null, sinSeparar = false): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const archivada_at = new Date().toISOString();
  const cambiar = (cambio: Record<string, unknown>) => {
    let q = tabla().update(cambio).eq("id", id).is("archivada_at", null);
    if (!sinSeparar) q = rubroId && perfilDeRubro(rubroId) ? q.or(`rubro_id.is.null,rubro_id.eq.${rubroId}`) : q.is("rubro_id", null);
    // PostgREST aplica el filtro sobre lo que devuelve el cambio: rubro_id tiene que venir.
    return q.select("id, rubro_id");
  };
  let r = await cambiar({ archivada_at, motivo_archivo: motivo.slice(0, 400) });
  if (r.error && esColumnaFaltante(r.error)) r = await cambiar({ archivada_at });
  if (r.error) {
    console.error("[cerebro/conocimiento] No se pudo archivar:", r.error.message);
    return { ok: false, status: 500, error: "No se pudo archivar." };
  }
  if (!(r.data ?? []).length) return { ok: false, status: 404, error: "No la encontré en este perfil, o ya estaba archivada. Actualizá la pantalla." };
  return { ok: true };
}

/** Rótulo de los avisos de la búsqueda: no son memoria, dicen qué faltó mirar. */
export const ARCHIVO_AVISO = "Aviso de la memoria";
const aviso = (titulo: string, texto: string): SeccionCerebro => ({ archivo: ARCHIVO_AVISO, titulo, texto });

/**
 * Busca en los .md del cerebro, en lo aprendido y en las propuestas que el dueño decidió; lo que enseñó va primero.
 * Cada resultado trae su fuente y su fecha. Lo archivado, lo vencido y lo reemplazado no entran.
 *
 * Los negocios no se cruzan nunca (25/12): con `rubroId`, lo suyo y lo común. Sin `rubroId`, solo lo común, salvo
 * que la pregunta nombre un único negocio: ahí contesta con ese. De los .md nunca salen conversaciones/ ni chats/.
 * Si algo no se pudo leer, va un aviso adelante: «no pude leer» no es lo mismo que «no hay nada».
 */
export async function preguntarAlCerebro(pregunta: string, max = 4, rubroId: string | null = null, sesion: string | null = null): Promise<SeccionCerebro[]> {
  const negocio = rubroParaBuscar(rubroId, pregunta);
  const [aprendidoLeido, decisiones] = await Promise.all([leerAprendido(200, { rubroId: negocio, sesion, conRecomendaciones: true }), leerDecisionesParaMemoria(perfilDeRubro(negocio))]);
  const aprendido = buscarEnCerebro([...decisiones.secciones, ...aSecciones(aprendidoLeido.items)], pregunta, 2);
  const archivos = buscarEnCerebro(soloLoVigente(aislarSecciones(filtrarSeccionesPorRubro(seccionesDelCerebro(), perfilDeRubro(rubroId)), negocio)), pregunta, max);
  const avisos: SeccionCerebro[] = [];
  if (aprendidoLeido.motivo === "no_se_pudo_leer" || decisiones.fallo) avisos.push(aviso("No pude leer todo", "No pude leer lo que enseñó el dueño o lo que decidió. Lo que sigue puede estar incompleto: decilo y no afirmes que no hay nada guardado."));
  const encontrado = [...aprendido, ...archivos].slice(0, max + 1);
  if (!negocio && (rubrosNombrados(pregunta).length > 1 || !encontrado.length)) avisos.push(aviso("Solo miré lo común", "La memoria de cada negocio va separada y acá solo miré lo que vale para los cuatro. Para lo de un negocio, preguntá nombrando uno solo."));
  return [...avisos, ...encontrado];
}

export { COLUMNAS as COLUMNAS_CONOCIMIENTO };
