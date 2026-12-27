/**
 * Un captado que pidió que no le escriban o dijo que no quiere la llamada (26/12). La recepción lo deja en la base
 * (`frenarLlamadaDeCaptado`): la baja, en `contact_detentions`, y un evento «avisos_frenados» en la oportunidad. Se lee
 * en la misma consulta que la fila: si falla, falla esa fuente y no se afirma nada.
 */

/** «baja»: pidió que no le escriban. «llamada»: solo dijo que no quiere la llamada. */
export type Freno = "baja" | "llamada";

interface Aviso {
  at: string;
  to_value: string | null;
  reason: string | null;
}

export interface ConFreno {
  contacts: { bajas?: { created_at: string }[] } | null;
  avisos?: Aviso[];
}

/** Van dentro de `contacts(…)` y de la oportunidad. Siempre con `soloFrenos`: sin eso traen todo el historial. */
export const COLUMNA_BAJAS = "bajas:contact_detentions(created_at)";
export const COLUMNA_AVISOS = "avisos:opportunity_events(at, to_value, reason)";

/**
 * Las bajas vigentes y lo que pasó con sus citas: moverlas o confirmarlas en Citas se anota como «cita del…» y «cita
 * confirmada». `oportunidad`: el camino hasta ella, si la consulta sale de otra tabla.
 */
export const soloFrenos = (consulta: any, oportunidad = "") =>
  consulta
    .eq("contacts.bajas.status", "vigente")
    .eq("contacts.bajas.motive", "no_contacto")
    .or('dimension.eq.cita,to_value.eq.captado,to_value.like."cita *"', { referencedTable: `${oportunidad}avisos` });

/**
 * Qué frenó y sigue en pie. La baja vigente vale siempre; a «no quiero la llamada» lo deja sin efecto una cita o una
 * captación posterior. Pura.
 */
export function frenoDe(o: ConFreno): Freno | null {
  if (o.contacts?.bajas?.length) return "baja";
  // Cancelar la llamada no es una cita nueva.
  const ultimo = (o.avisos ?? [])
    .filter((e) => !e.to_value?.endsWith("cancelada"))
    .reduce<Aviso | null>((u, e) => (!u || Date.parse(e.at) > Date.parse(u.at) ? e : u), null);
  if (ultimo?.to_value !== "avisos_frenados") return null;
  // Pidió la baja y no hay ninguna vigente: se levantó, salvo que la nota diga que no se pudo registrar.
  if (ultimo.reason?.startsWith("Pidió que no le escriban")) return ultimo.reason.includes("registrar la baja") ? "baja" : null;
  return "llamada";
}
