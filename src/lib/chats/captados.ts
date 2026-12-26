/**
 * Grupo Captados (25/12, plano 04 · 3.1): todos los captados del negocio, derivados incluidos. Qué es estar captado
 * lo decide el evento de captación, no esta lista. Solo lectura, en el servidor.
 */
import { elegirLlamada, estadoLlamada, eventoVigente, type CitaLlamada, type EventoCaptacion } from "@/lib/captacion/lista-reglas";
import { claveDePersona } from "@/lib/cifras/esperan";
import { leerQuienesSiguenEnOtroChat } from "@/lib/cifras/formulario-web";
import { leerTodasLasPaginas } from "@/lib/cifras/paginar";
import { captadoEsperaDeMas } from "@/lib/hoy/colas";
import type { SlugPerfil } from "@/lib/marca";
import { RUBRO_IDS } from "@/lib/rubros";
import { createAdminClient } from "@/lib/supabase/admin";
import { frenoDe, soloFrenos, type Freno } from "./freno";
import { atiendeChat, conVueltaAlGrupo, nombreDeFila, soloDelNegocio, textoDeFila } from "./seguimiento";
import { columnasOportunidad, conSuChat, enlaceDeFila, esPenal, type LecturaDeGrupo, type OportunidadLeida } from "./servidor-tipos";
import type { FilaGrupo, ResumenDeGrupos } from "./tipos";

export const POR_DERIVAR = "Por derivar";
export const DERIVADOS = "Derivados";

const TOPE = 5000;

const TEXTO_FRENO: Record<Freno, string> = { baja: "Pidió que no le escriban", llamada: "No quiere la llamada" };

export interface CaptadoLeido extends OportunidadLeida {
  captured_at: string | null;
  capture_reason: string | null;
  derivation_state: string;
  post_derivation_state: string | null;
  capture_events: (EventoCaptacion & { call_quote: string | null; evidence: string | null })[];
  appointments: (CitaLlamada & { kind: string })[];
}

/**
 * Primero los que falta derivar; en cada tramo, lo más nuevo arriba y sin fecha al final. Una fila por persona: con dos
 * oportunidades captadas queda la primera en ese orden. Quien pidió la baja o no quiere la llamada sigue en su tramo y lo
 * dice; con la baja no se ofrece derivarlo. Pura.
 */
export function filasDeCaptados(perfil: SlugPerfil, captados: CaptadoLeido[]): FilaGrupo[] {
  const filas = captados.map((o): FilaGrupo => {
    const derivado = o.derivation_state === "derivado";
    const evento = eventoVigente(o.capture_events);
    const llamada = estadoLlamada(elegirLlamada(o.appointments.filter((c) => c.kind === "llamada")), o.post_derivation_state, derivado);
    const freno = frenoDe(o);
    // Con la llamada ya hecha, que antes no la quisiera es historia. La baja vale siempre.
    const pidio = freno && (freno === "baja" || llamada.clave !== "hecha") ? TEXTO_FRENO[freno] : null;
    const abre = { contactId: o.contact_id, conversationId: o.conversation_id };
    return {
      clave: `o:${o.id}`,
      ...abre,
      oportunidadId: o.id,
      nombre: nombreDeFila(o.contacts?.full_name),
      detalle: textoDeFila(evento?.call_quote ? `«${evento.call_quote}»` : evento?.evidence ?? o.capture_reason),
      motivo: pidio ?? (derivado && llamada.clave === "sin_llamada" ? "Derivado" : llamada.texto),
      alerta: !!pidio,
      tramo: derivado ? DERIVADOS : POR_DERIVAR,
      desde: o.captured_at,
      vence: null,
      responsable: null,
      atiende: atiendeChat(o.conversations?.ai_enabled),
      penal: esPenal(o),
      cantidad: null,
      accion: derivado || freno === "baja" ? null : { texto: "Derivar", href: conVueltaAlGrupo(`${enlaceDeFila(perfil, abre)}?panel=derivar`, perfil, "captados") },
      recordatorioId: null,
    };
  });
  const cuando = (f: FilaGrupo) => (f.desde ? Date.parse(f.desde) : 0);
  const ordenadas = filas.sort((a, b) => Number(a.tramo === DERIVADOS) - Number(b.tramo === DERIVADOS) || cuando(b) - cuando(a) || a.clave.localeCompare(b.clave));
  const vistas = new Set<string>();
  return ordenadas.filter((f) => {
    const persona = claveDePersona(f) ?? f.clave;
    return !vistas.has(persona) && vistas.add(persona);
  });
}

/** Las 24 horas se cuentan desde la captación; sin esa fecha no se puede decir que pasaron. Pura. */
export function resumenDeCaptados(filas: FilaGrupo[], ahora = new Date()): NonNullable<ResumenDeGrupos["captados"]> {
  const faltan = filas.filter((f) => f.tramo === POR_DERIVAR);
  // `filasDeCaptados` deja lo más viejo con fecha al final del tramo.
  const viejo = faltan.filter((f) => f.desde).at(-1);
  return {
    total: filas.length,
    sinDerivar: faltan.length,
    sinDerivarMas24h: faltan.filter((f) => captadoEsperaDeMas(f.desde, ahora)).length,
    sinDerivarDesde: viejo?.desde ?? null,
  };
}

/** Si algo falla, falla el grupo (una llamada sin leer no es «Sin llamada agendada»). */
export async function leerCaptados(perfil: SlugPerfil): Promise<LecturaDeGrupo> {
  const s = createAdminClient();
  const enOtroChat = leerQuienesSiguenEnOtroChat(RUBRO_IDS[perfil]);
  const r = await leerTodasLasPaginas<CaptadoLeido>(
    (desde, hasta) =>
      soloFrenos(
        (s.from("opportunities") as any).select(
          `${columnasOportunidad()}, captured_at, capture_reason, derivation_state, post_derivation_state, capture_events(id, call_quote, evidence, basis, created_at, revoked_at), appointments(kind, status, llamada_estado, starts_at)`
        )
      )
        .eq("rubro_id", RUBRO_IDS[perfil])
        .eq("capture_state", "captado")
        .order("captured_at", { ascending: false, nullsFirst: false })
        .order("id", { ascending: true })
        .range(desde, hasta),
    { tope: TOPE }
  );
  if (!r.completa) throw new Error(`Más de ${TOPE} captados: la lista no se puede leer completa.`);
  return { filas: filasDeCaptados(perfil, conSuChat(soloDelNegocio(perfil, "Captados", r.filas), await enOtroChat)), sinLeer: [] };
}
