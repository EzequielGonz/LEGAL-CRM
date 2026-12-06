import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { aplicarCondiciones, contarIndicador, indicadorPorClave } from "@/lib/indicadores";
import { ESPERAN_A_UNA_PERSONA } from "@/lib/definiciones/cifras";
import { colasDeHoy, type FilaConNombre } from "@/lib/hoy/colas";
import { personasQueEsperan, type PersonaQueEspera } from "@/lib/cifras/esperan";
import { cifrasDeEspera, type CifrasRubro } from "@/lib/cifras";
import { crearMemoriaCorta } from "@/lib/cifras/memoria";

/**
 * Lectura única de las cifras de un rubro (05/12, plan A7). Todas las pantallas que muestran
 * «Esperan respuesta» llaman a `leerQuienesEsperan`: la cifra y la lista salen de la misma lectura.
 * Solo lectura, con la clave de servicio; quien llama ya comprobó la sesión y el perfil.
 *
 * Velocidad: se guarda 20 segundos en la memoria de la instancia (nunca en la caché de datos: lleva
 * nombres) y, dentro de un mismo pedido, se comparte entre los componentes que la piden.
 */

export interface QuienesEsperan {
  /** La lista única. null = no se pudo leer. */
  lista: PersonaQueEspera[] | null;
  /** Chats con un descarte claro (no son trabajo y no se cuentan). */
  descartes: (FilaConNombre & { descarte: { etiqueta: string } })[];
  /** Captados sin derivar, contados completos. */
  captadosSinDerivar: number | null;
}

const TOPE_PIDIERON = 500;

async function leerSinMemoria(rubroId: string, areas: string[]): Promise<QuienesEsperan> {
  const s = createAdminClient();
  const [colas, pidieron] = await Promise.all([
    colasDeHoy(rubroId, areas).catch(() => null),
    (aplicarCondiciones((s.from("opportunities") as any).select("id, contact_id, conversation_id, last_inbound_at, updated_at, interest_reason, contacts(full_name)").eq("rubro_id", rubroId), ESPERAN_A_UNA_PERSONA) as any)
      .order("last_inbound_at", { ascending: true, nullsFirst: false })
      .limit(TOPE_PIDIERON)
      .then((r: any) => (r.error ? null : ((r.data ?? []) as any[])))
      .catch(() => null),
  ]);
  if (!colas && !pidieron) return { lista: null, descartes: [], captadosSinDerivar: null };
  const lista = personasQueEsperan({
    escribieron: (colas?.esperan ?? []).map((f) => ({ contactId: f.contactId, conversationId: f.conversationId, nombre: f.nombre, desde: f.desde, texto: f.texto ? `«${f.texto}»` : null, oportunidadId: f.oportunidadId })),
    pidieron: ((pidieron ?? []) as any[]).map((o: any) => ({ contactId: o.contact_id ?? null, conversationId: o.conversation_id ?? null, nombre: o.contacts?.full_name ?? null, desde: o.last_inbound_at ?? o.updated_at ?? null, texto: o.interest_reason ?? null, oportunidadId: o.id ?? null })),
    descartadas: (colas?.descartes ?? []).map((d) => d.conversationId),
  });
  // Si una de las dos fuentes falló, la cifra no es completa: se avisa como «sin leer» en vez de mostrar menos.
  return { lista: colas && pidieron ? lista : null, descartes: colas?.descartes ?? [], captadosSinDerivar: colas?.captadosSinDerivar ?? null };
}

const memoria = crearMemoriaCorta<QuienesEsperan>(20_000);

/** Quiénes esperan una respuesta en un rubro (lista única + descartes + captados sin derivar). */
export const leerQuienesEsperan = cache((rubroId: string, areas: string[]): Promise<QuienesEsperan> => memoria.leer(`${rubroId}|${areas.join(",")}`, () => leerSinMemoria(rubroId, areas)));

/** Después de responder, derivar o descartar, la próxima lectura vuelve a la base. */
export function olvidarQuienesEsperan() {
  memoria.olvidar();
}

/** Todas las cifras del rubro que se repiten entre pantallas, de una vez. */
export async function leerCifrasRubro(rubroId: string, areas: string[]): Promise<CifrasRubro> {
  const [q, revisar] = await Promise.all([
    leerQuienesEsperan(rubroId, areas),
    contarIndicador(rubroId, indicadorPorClave("posible_captacion")!).then((r) => r.count).catch(() => null),
  ]);
  return { ...cifrasDeEspera(q.lista), paraRevisar: revisar, porDerivar: q.captadosSinDerivar };
}
