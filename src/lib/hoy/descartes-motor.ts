/**
 * Cierre automático de descartes (13/11, pedido de la responsable: «insistir
 * una vez como ya está programado el bot, pero una vez que se pierde ya se
 * elimina y ni se muestra»). Lo corre el latido.
 *
 * Son las mismas personas que «Hoy» ya reconocía como descarte (su último
 * mensaje dice con claridad que no le interesa, que ya lo resolvió, que ya
 * tiene quien la atienda o que es un número equivocado) en chats que el bot no
 * atiende. Antes había que cerrarlas con un clic; ahora, si pasan unas horas
 * sin que la persona escriba otra cosa ni alguien del equipo la rescate, se
 * cierran solas como perdidas con su motivo. No se borra nada: quedan en
 * Chats → Descartados y se pueden reabrir. Un captado nunca se cierra solo.
 *
 * 11/12 (QA B1): tampoco un chat que espera a una persona ni uno cuyo último mensaje nadie contestó (ni el bot ni
 * alguien del equipo): esos quedan en la cola humana, arriba y con el aviso «sin respuesta». Ver `sin-respuesta.ts`.
 */
import { rubroIdDe } from "@/lib/indicadores";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { cierresConRespuestaPosterior, colasDeHoy } from "@/lib/hoy/colas";
import { setOpportunityState } from "@/lib/opportunities";
import { puedeCerrarseSolo, type EstadoDeRespuesta } from "@/lib/hoy/sin-respuesta";
import type { CierreClaro } from "@/lib/hoy/descartes";
import { registrarDetencion } from "@/lib/captacion";

/** Horas que se espera desde el mensaje de descarte antes de cerrar. */
export const ESPERA_DESCARTE_HORAS = 6;

/**
 * Cuáles ya esperaron lo suficiente y se pueden cerrar solos. Pura: se prueba sola.
 * 11/12 (QA B1): solo los que el bot vio y dejó en silencio a propósito (`puedeCerrarseSolo`). Un chat que espera a
 * una persona o cuyo último mensaje quedó sin respuesta (por ejemplo, Gemini sin crédito) nunca se cierra solo:
 * queda en la cola humana. Sin estado de respuesta conocido, tampoco.
 */
export function descartesVencidos<T extends { desde: string; oportunidadId: string | null; captado: boolean; respuesta?: EstadoDeRespuesta | null; cierre?: CierreClaro | null }>(descartes: T[], ahora: Date, horas = ESPERA_DESCARTE_HORAS): T[] {
  return descartes.filter((d) => {
    if (!d.oportunidadId || d.captado) return false;
    // 11/12 (pedido del dueño): un cierre claro («ya lo resolví», «no me interesa») se cierra aunque nadie haya
    // contestado; una baja («no me escriban más»), sin esperar, para que no le salga nada más.
    if (!d.cierre && !puedeCerrarseSolo(d.respuesta)) return false;
    const espera = d.cierre?.tipo === "baja" ? 0 : horas;
    const t = Date.parse(d.desde);
    return Number.isFinite(t) && t <= ahora.getTime() - espera * 3_600_000;
  });
}

/**
 * 11/12 (decisión del coordinador): suma a los descartes de la cola los cierres claros cuyo último mensaje de la
 * persona es un cierre aunque después le haya escrito el bot. Sin repetir oportunidades: manda la de la cola. Pura.
 */
export function unirDescartes<T extends { oportunidadId: string | null }, U extends { oportunidadId: string | null }>(cola: T[], cierres: U[]): (T | U)[] {
  const ya = new Set(cola.map((d) => d.oportunidadId));
  return [...cola, ...cierres.filter((c) => c.oportunidadId && !ya.has(c.oportunidadId))];
}

export async function cerrarDescartesAutomaticos(opts: { ahora?: Date } = {}): Promise<{ cerrados: number; errores: number; porPerfil: Record<string, number> }> {
  const ahora = opts.ahora ?? new Date();
  const r = { cerrados: 0, errores: 0, porPerfil: {} as Record<string, number> };
  for (const perfil of Object.keys(AREAS_DE_PERFIL) as (keyof typeof AREAS_DE_PERFIL)[]) {
    const rubroId = rubroIdDe(perfil);
    if (!rubroId) continue;
    // 10/12 (revisión de Ingeniería): una falla al leer un perfil no corta la tarea de los demás.
    let descartes: Awaited<ReturnType<typeof colasDeHoy>>["descartes"];
    try {
      ({ descartes } = await colasDeHoy(rubroId, AREAS_DE_PERFIL[perfil]));
    } catch (err: any) {
      r.errores++;
      console.error(`[descartes] no se pudo leer ${perfil}:`, err?.message ?? err);
      continue;
    }
    // 11/12: también los que cerraron y el bot les escribió después (no aparecen en la cola: el último fue el bot).
    let conBot: Awaited<ReturnType<typeof cierresConRespuestaPosterior>> = [];
    try {
      conBot = await cierresConRespuestaPosterior(rubroId);
    } catch (err: any) {
      r.errores++;
      console.error(`[descartes] no se pudieron leer los cierres de ${perfil}:`, err?.message ?? err);
    }
    for (const d of descartesVencidos(unirDescartes(descartes, conBot), ahora)) {
      try {
        const motivo =
          d.cierre?.tipo === "baja"
            ? `Baja automática: ${d.descarte.etiqueta.toLowerCase()} (su último mensaje lo dice).`
            : `Descarte automático: ${d.descarte.etiqueta.toLowerCase()} (su último mensaje lo dice y pasaron ${ESPERA_DESCARTE_HORAS} h sin novedades).`;
        await setOpportunityState({
          opportunityId: d.oportunidadId!,
          dimension: "captacion",
          field: "capture_state",
          value: "perdido",
          actor: "sistema",
          reason: motivo,
          // 11/12: con el motivo de atención del grupo «No interesados» (ya resuelto, desinterés, baja…).
          // Un cierre claro deja de figurar «Interesado» (la persona dijo que no).
          extra: { capture_reason: motivo, ...(d.cierre ? { attention_reason: d.cierre.motivoAtencion, interest_state: null, interest_state_reason: null } : {}) },
        });
        // 11/12 (pedido del dueño): la baja usa la detención que ya existe (`no_contacto`): no sale nada más.
        if (d.cierre?.detencion && d.contactId) {
          await registrarDetencion({ contactId: d.contactId, motivo: d.cierre.detencion, actor: "sistema", nota: `Pidió la baja por escrito: ${d.descarte.etiqueta.toLowerCase()}.`, motivoAtencion: d.cierre.motivoAtencion });
        }
        r.cerrados++;
        r.porPerfil[perfil] = (r.porPerfil[perfil] ?? 0) + 1;
      } catch (err: any) {
        r.errores++;
        console.error(`[descartes] ${d.oportunidadId}:`, err?.message ?? err);
      }
    }
  }
  return r;
}
