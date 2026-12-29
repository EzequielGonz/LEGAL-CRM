import { cache } from "react";
import { revalidateTag } from "next/cache";
import { ETIQUETA_CONTEOS } from "@/lib/cifras/conteos";
import { ETIQUETA_METRICAS } from "@/lib/metrics";
import { createAdminClient } from "@/lib/supabase/admin";
import { aplicarCondiciones, contarIndicador, indicadorPorClave } from "@/lib/indicadores";
import { ESPERAN_A_UNA_PERSONA } from "@/lib/definiciones/cifras";
import { colasDeHoy, ultimosMensajesDe, type FilaConNombre } from "@/lib/hoy/colas";
import { SIN_PRESUPUESTO_SOLO } from "@/lib/ai-agent/espera";
import { personasQueEsperan, siguenEsperando, type EntradaEspera, type PersonaQueEspera, type RespuestaHumana } from "@/lib/cifras/esperan";
import { cifrasDeEspera, type CifrasRubro } from "@/lib/cifras";
import { corregirConElOtroChat, leerQuienesSiguenEnOtroChat } from "@/lib/cifras/formulario-web";
import { crearMemoriaCorta, olvidarCifras } from "@/lib/cifras/memoria";
import { enTandas, leerTodasLasPaginas } from "@/lib/cifras/paginar";
import { motivoDe } from "@/lib/cifras/medicion";

/**
 * Lectura única de las cifras de un rubro (05/12, plan A7). Todas las pantallas que muestran
 * «Esperan respuesta» llaman a `leerQuienesEsperan`: la cifra y la lista salen de la misma lectura.
 * Solo lectura, con la clave de servicio; quien llama ya comprobó la sesión y el perfil.
 *
 * Velocidad: se guarda 20 segundos en la memoria de la instancia (nunca en la caché de datos: lleva
 * nombres) y, dentro de un mismo pedido, se comparte entre los componentes que la piden. Las rutas que responden,
 * derivan, toman el chat o cierran descartes la vacían (`conOlvido`).
 */

export interface QuienesEsperan {
  /** La lista única. null = no se pudo leer. */
  lista: PersonaQueEspera[] | null;
  /** Chats con un descarte claro (no son trabajo y no se cuentan). */
  descartes: (FilaConNombre & { descarte: { etiqueta: string } })[];
  /** Captados sin derivar, contados completos. */
  captadosSinDerivar: number | null;
  /** Solo si no se pudo leer: el código de la falla, para el registro (nunca el mensaje). */
  motivo?: string;
}

/** Tope de seguridad (no de pantalla): si se pasa, la cifra figura «—». */
const TOPE_PIDIERON = 5000;

/**
 * Quienes pidieron una persona y siguen sin respuesta de alguien del equipo (06/12, revisión de Ingeniería).
 * Una ida para las oportunidades y otra, en paralelo, para el último mensaje de cada chat y los mensajes del equipo
 * posteriores. Si algo falla, error: la cifra figura «—» y no se cuenta de más ni de menos.
 */
async function pidieronSinRespuesta(rubroId: string): Promise<EntradaEspera[]> {
  const s = createAdminClient();
  // 10/12: completa, de a páginas; si pasa el tope de seguridad, error («—»), nunca una cifra recortada.
  const r = await leerTodasLasPaginas<any>(
    (desde, hasta) =>
      (aplicarCondiciones((s.from("opportunities") as any).select("id, contact_id, conversation_id, last_inbound_at, updated_at, interest_reason, contacts(full_name)").eq("rubro_id", rubroId), ESPERAN_A_UNA_PERSONA) as any)
        .order("last_inbound_at", { ascending: true, nullsFirst: false })
        .order("id", { ascending: true })
        .range(desde, hasta),
    { pagina: 1000, tope: TOPE_PIDIERON }
  );
  if (!r.completa) throw new Error(`Más de ${TOPE_PIDIERON} pidieron una persona: la cifra no se puede contar completa.`);
  const entradas: EntradaEspera[] = (r.filas as any[]).map((o: any) => ({ contactId: o.contact_id ?? null, conversationId: o.conversation_id ?? null, nombre: o.contacts?.full_name ?? null, desde: o.last_inbound_at ?? o.updated_at ?? null, texto: o.interest_reason ?? null, oportunidadId: o.id ?? null }));
  const ids = Array.from(new Set(entradas.map((e) => e.conversationId).filter(Boolean) as string[]));
  if (!ids.length) return entradas;
  const fechas = entradas.map((e) => (e.desde ? Date.parse(e.desde) : NaN));
  const masVieja = fechas.every(Number.isFinite) ? new Date(Math.min(...fechas)).toISOString() : null;
  const [ultimos, humanas] = await Promise.all([
    ultimosMensajesDe(ids),
    // 10/12 (revisión de Ingeniería): sin tope global de 1000 (con mucho movimiento se caía el último mensaje del
    // equipo en los chats más viejos y la persona se contaba de más). De a tandas de chats y de a páginas hasta
    // agotar; si pasa el tope de seguridad, error («—»). Trae `delivery_status`: un mensaje fallido no es respuesta.
    // 26/12: el presupuesto que salió solo tampoco.
    Promise.all(
      enTandas(ids, 100).map(async (tanda) => {
        const r = await leerTodasLasPaginas<RespuestaHumana>(
          (desde, hasta) => {
            let q = (s.from("messages") as any).select("conversation_id, created_at, delivery_status").in("conversation_id", tanda).eq("sender_type", "admin").is("duplicate_of", null).is(SIN_PRESUPUESTO_SOLO, null);
            if (masVieja) q = q.gte("created_at", masVieja);
            return q.order("created_at", { ascending: false }).order("id", { ascending: false }).range(desde, hasta);
          },
          { pagina: 1000, tope: 20_000 }
        );
        if (!r.completa) throw new Error("Demasiados mensajes del equipo para contar «pidieron una persona» completo.");
        return r.filas;
      })
    ).then((partes) => partes.flat()),
  ]);
  return siguenEsperando(entradas, ultimos, humanas);
}

async function leerSinMemoria(rubroId: string, areas: string[]): Promise<QuienesEsperan> {
  let causa: unknown;
  const fallo = (e: unknown) => {
    causa ??= e;
    return null;
  };
  const [colas, pidieron, enOtroChat] = await Promise.all([
    colasDeHoy(rubroId, areas).catch(fallo),
    pidieronSinRespuesta(rubroId).catch(fallo),
    // 25/12: quien dejó el formulario web o escribió por Instagram y sigue por WhatsApp se mira en ese chat.
    leerQuienesSiguenEnOtroChat(rubroId).catch(fallo),
  ]);
  const motivo = causa === undefined ? undefined : motivoDe(causa);
  if (!colas && !pidieron) return { lista: null, descartes: [], captadosSinDerivar: null, motivo };
  const fuentes = {
    escribieron: (colas?.esperan ?? []).map((f) => ({ contactId: f.contactId, conversationId: f.conversationId, nombre: f.nombre, desde: f.desde, texto: f.texto ? `«${f.texto}»` : null, oportunidadId: f.oportunidadId, sinRespuesta: !!f.sinRespuesta })),
    pidieron: pidieron ?? [],
  };
  const lista = personasQueEsperan({
    ...corregirConElOtroChat(fuentes, enOtroChat ?? []),
    descartadas: (colas?.descartes ?? []).map((d) => d.conversationId),
  });
  // Si una de las fuentes falló, la cifra no es completa: se avisa como «sin leer» en vez de mostrar menos.
  return { lista: colas && pidieron && enOtroChat ? lista : null, descartes: colas?.descartes ?? [], captadosSinDerivar: colas?.captadosSinDerivar ?? null, ...(motivo ? { motivo } : {}) };
}

const memoria = crearMemoriaCorta<QuienesEsperan>(20_000, Date.now, { deCifras: true });
/** 25/12 (etapa 1C): una lectura incompleta se guarda unos segundos, no los 20. */
const SEGUNDOS_INCOMPLETA = 5;

/** Quiénes esperan una respuesta en un rubro (lista única + descartes + captados sin derivar). */
export const leerQuienesEsperan = cache((rubroId: string, areas: string[]): Promise<QuienesEsperan> => {
  const clave = `${rubroId}|${areas.join(",")}`;
  return memoria.leer(clave, async () => {
    const r = await leerSinMemoria(rubroId, areas);
    // 25/12: una lectura fallida no se guarda; si no, «Reintentar» repetía el mismo error. La incompleta sirve unos segundos.
    if (!r.lista) memoria.olvidar(clave);
    else if (r.captadosSinDerivar === null) memoria.acortar(clave, SEGUNDOS_INCOMPLETA * 1000);
    return r;
  });
});

/**
 * Después de responder, derivar, tomar el chat o cerrar descartes, la próxima lectura vuelve a la base.
 * Vacía también la memoria de Perfiles (que cuenta con esta lista): se llama desde esas rutas con `conOlvido`.
 */
export function olvidarQuienesEsperan() {
  olvidarCifras();
}

/**
 * ¿El pedido cambió una oportunidad (derivar, captar, cerrar)? Solo ahí se renuevan además las cifras del perfil:
 * es la consulta más cara y no tiene sentido recalcularla por cada mensaje que se manda.
 */
export function cambiaMetricas(pedido: unknown): boolean {
  const url = (pedido as { url?: unknown } | null | undefined)?.url;
  if (typeof url !== "string" || !URL.canParse(url)) return false;
  return /^\/api\/oportunidades\/[^/]+\/?$/.test(new URL(url).pathname);
}

/** Envuelve una ruta que cambia a quién hay que responder: si sale bien, olvida las cifras guardadas. */
export function conOlvido<A extends unknown[]>(ruta: (...a: A) => Promise<Response>): (...a: A) => Promise<Response> {
  return async (...a: A) => {
    const r = await ruta(...a);
    if (r.ok) {
      olvidarCifras();
      // 11/12: los conteos compartidos entre instancias también se renuevan (son solo cantidades).
      try {
        revalidateTag(ETIQUETA_CONTEOS);
        if (cambiaMetricas(a[0])) revalidateTag(ETIQUETA_METRICAS);
      } catch {
        // Fuera de un pedido de Next (pruebas): alcanza con la memoria.
      }
    }
    return r;
  };
}

/** Todas las cifras del rubro que se repiten entre pantallas, de una vez. */
export async function leerCifrasRubro(rubroId: string, areas: string[]): Promise<CifrasRubro> {
  const [q, revisar] = await Promise.all([
    leerQuienesEsperan(rubroId, areas),
    contarIndicador(rubroId, indicadorPorClave("posible_captacion")!).then((r) => r.count).catch(() => null),
  ]);
  return { ...cifrasDeEspera(q.lista), paraRevisar: revisar, porDerivar: q.captadosSinDerivar };
}
