/**
 * Lo que dice cada fila de Chats y adónde lleva (25/12, plano 04 · 3.1 y 3.4). Puro: la hora actual llega por
 * parámetro.
 */
import { TRATAMIENTO_ATENCION } from "@/lib/captacion/reglas";
import { cuandoCorto, previaLegible } from "@/lib/cartera";
import { armarDireccion, type DireccionChats } from "@/lib/chats/direccion";
import type { FilaGrupo, GrupoDeLista } from "@/lib/chats/tipos";
import { listaDeChats } from "@/lib/hoy/piden-persona";
import type { SlugPerfil } from "@/lib/marca";
import { conVolver, fichaDe, volverSeguro } from "@/lib/navegacion";
import { esperaHace } from "@/lib/premium/espera";

/** Un chat de `/api/inbox`. */
export interface ChatDeInbox {
  id: string;
  area: string;
  status: string;
  last_message_at: string | null;
  ai_enabled: boolean;
  contact_name: string | null;
  phone: string | null;
  channel_type: string;
  /** Por dónde entró un chat de WhatsApp. */
  via?: "meta" | "wasender";
  last_message_preview: string | null;
  last_from_contact: boolean;
  attention_state: string | null;
  attention_reason: string | null;
  detained: "detenido" | "retenido" | null;
  /** Consulta penal que entró por Civil (orden 18). */
  etiqueta_penal?: { texto: string; urgente: boolean } | null;
}

/** Una fila de cualquier grupo. Lo que se suma solo lo tienen los chats de Todas. */
export interface FilaLista extends FilaGrupo {
  chat?: {
    /** Lo último lo escribió la persona. */
    espera: boolean;
    detenido: boolean;
    etiquetaPenal: ChatDeInbox["etiqueta_penal"];
    canal: string | null;
  };
}

/** Por qué espera a una persona. Un motivo viejo no se muestra si ya no la espera. */
function motivoDeChat(c: ChatDeInbox): string {
  if (c.detained) return c.detained === "detenido" ? "Detenido" : "Retenido";
  if (c.attention_state === "requiere_humano") return c.attention_reason ?? TRATAMIENTO_ATENCION.pide_persona.label;
  if (c.attention_state === "humano_en_curso") return c.attention_reason ?? "Atención humana en curso";
  return "";
}

export function filaDeChat(c: ChatDeInbox): FilaLista {
  return {
    clave: c.id,
    contactId: null,
    conversationId: c.id,
    oportunidadId: null,
    nombre: c.contact_name?.trim() || c.phone || "Sin nombre",
    detalle: previaLegible(c.last_message_preview),
    motivo: motivoDeChat(c),
    tramo: null,
    desde: c.last_message_at,
    vence: null,
    responsable: null,
    atiende: c.ai_enabled ? "asistente" : "vos",
    penal: c.area === "penal",
    cantidad: null,
    accion: null,
    recordatorioId: null,
    chat: {
      espera: c.last_from_contact && !c.detained,
      detenido: !!c.detained,
      etiquetaPenal: c.etiqueta_penal ?? null,
      canal: c.channel_type === "whatsapp" ? `WhatsApp por ${c.via === "wasender" ? "Wasender" : "Meta"}` : null,
    },
  };
}

/* ───────────── El tiempo ───────────── */

const DIA_MIN = 24 * 60;
/** Tope de «te_escribio» (`src/lib/indicadores.ts`): pasado ese plazo ya no entra en «Espera respuesta». */
const ESPERA_HASTA_MIN = 7 * DIA_MIN;

/** «5 min», «3 h», «1 día», «12 días». `null`: hace menos de un minuto. */
function duracion(minutos: number): string | null {
  if (minutos < 1) return null;
  if (minutos < 60) return `${minutos} min`;
  if (minutos < DIA_MIN) return `${Math.floor(minutos / 60)} h`;
  const dias = Math.floor(minutos / DIA_MIN);
  return dias === 1 ? "1 día" : `${dias} días`;
}

export type Tono = "normal" | "aviso" | "error";

/** La antigüedad de una fila, en palabras. `null`: no tiene o ya la dice el motivo. */
export function tiempoDeFila(f: FilaLista, grupo: GrupoDeLista | "todas", ahoraMs: number): { texto: string; tono: Tono } | null {
  if (f.vence) {
    // El título del tramo ya dice «Vencidos».
    const e = f.tramo === "Vencidos" ? esperaHace(f.vence, ahoraMs) : null;
    return e ? { texto: hace(duracion(e.minutos)), tono: "error" } : null;
  }
  const e = esperaHace(f.desde, ahoraMs);
  if (!e || /\bhace \d/.test(f.motivo)) return null;
  const d = duracion(e.minutos);
  const tono: Tono = e.nivel === "error" ? "error" : e.nivel === "atencion" ? "aviso" : "normal";
  if (grupo === "todas" || grupo === "esperan") {
    if (f.chat && !f.chat.espera) return null;
    if (!d) return { texto: "Recién escribió", tono };
    return e.minutos <= ESPERA_HASTA_MIN ? { texto: `Espera ${d}`, tono } : { texto: `Sin respuesta hace ${d}`, tono: "normal" };
  }
  if (grupo === "captados") return { texto: `captado ${hace(d)}`, tono: "normal" };
  return { texto: hace(d), tono: grupo === "prioritarios" ? tono : "normal" };
}

const hace = (d: string | null) => (d ? `hace ${d}` : "recién");

/** La hora de la esquina: corta, porque comparte renglón con el nombre. Un vencimiento va con su día. */
export function horaDeFila(f: Pick<FilaLista, "desde" | "vence">, ahoraMs: number): { corta: string; larga: string } | null {
  const larga = cuandoCorto(f.vence ?? f.desde, new Date(ahoraMs));
  if (!larga) return null;
  if (f.vence) return { corta: larga, larga };
  if (larga.startsWith("hoy ")) return { corta: larga.slice(4), larga };
  if (larga.startsWith("ayer ")) return { corta: "ayer", larga };
  const corta = new Date(f.desde!).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "short" });
  return { corta, larga };
}

/** Quién tiene la pelota: en Seguimiento, el responsable del compromiso; en el resto, quién atiende el chat. */
export function quienLleva(f: Pick<FilaLista, "responsable" | "atiende">): { quien: "persona" | "asistente"; texto: string } | null {
  if (f.responsable === "vos") return { quien: "persona", texto: "Te toca a vos" };
  if (f.responsable === "profesional") return { quien: "persona", texto: "Le toca al profesional" };
  if (f.responsable === "asistente") return { quien: "asistente", texto: "Le toca al asistente" };
  if (f.atiende === "vos") return { quien: "persona", texto: "Atendés vos" };
  if (f.atiende === "asistente") return { quien: "asistente", texto: "Atiende el asistente" };
  return null;
}

/* ───────────── Adónde lleva ───────────── */

/**
 * De dónde se llegó a Chats (Hoy, Resumen…). Un chat abierto desde la lista lleva en `volver` la lista, y adentro
 * viaja el origen: así el chat vuelve a la lista y la lista, al origen. Solo direcciones internas.
 */
export function origenDe(volver: unknown, perfil: SlugPerfil): { origen: string | null; porLaLista: boolean } {
  const v = volverSeguro(volver);
  if (!v) return { origen: null, porLaLista: false };
  const lista = listaDeChats(perfil);
  const deLista = (x: string) => x.split(/[?#]/)[0] === lista;
  if (!deLista(v)) return { origen: v, porLaLista: false };
  const adentro = volverSeguro(new URLSearchParams(v.split("?")[1] ?? "").get("volver"));
  return { origen: adentro && !deLista(adentro) ? adentro : null, porLaLista: true };
}

export function enlaceDeLista(perfil: SlugPerfil, d: Partial<DireccionChats>, origen: string | null): string {
  return conVolver(armarDireccion(d, listaDeChats(perfil)), origen);
}

/** La misma pantalla con otra lista: con un chat abierto, el chat queda y su «Volver» sigue sirviendo. */
export function enlaceAca(perfil: SlugPerfil, d: Partial<DireccionChats>, chat: string | undefined, volver: string | null): string {
  const { origen, porLaLista } = origenDe(volver, perfil);
  if (!chat) return enlaceDeLista(perfil, d, origen);
  return conVolver(armarDireccion(d, `${listaDeChats(perfil)}/${chat}`), porLaLista ? enlaceDeLista(perfil, d, origen) : origen);
}

export interface EnlacesDeFila {
  /** `null`: no hay nada para abrir. */
  href: string | null;
  /** La segunda acción, si la hay. */
  accion: { texto: string; href: string } | null;
}

/** El chat conserva grupo, filtros y página; lo que está fuera de Chats sabe volver acá. */
function conLista(href: string, perfil: SlugPerfil, d: DireccionChats, origen: string | null): string {
  const lista = listaDeChats(perfil);
  const [ruta, consulta = ""] = href.split("?");
  if (ruta === lista) return conVolver(href, origen);
  if (!ruta.startsWith(`${lista}/`)) return conVolver(href, enlaceDeLista(perfil, d, origen));
  const p = new URLSearchParams(armarDireccion(d));
  new URLSearchParams(consulta).forEach((v, k) => p.set(k, v));
  // Sin origen, el chat ya sabe volver a la lista con sus filtros.
  return conVolver(p.size ? `${ruta}?${p}` : ruta, origen && enlaceDeLista(perfil, d, origen));
}

export function enlacesDeFila(f: FilaLista, perfil: SlugPerfil, d: DireccionChats, origen: string | null = null): EnlacesDeFila {
  const accion = f.accion ? { texto: f.accion.texto, href: conLista(f.accion.href, perfil, d, origen) } : null;
  if (f.conversationId) return { href: conLista(`${listaDeChats(perfil)}/${f.conversationId}`, perfil, d, origen), accion };
  // Sin chat se abre la ficha. El área solo decide de qué negocio es.
  if (f.contactId) return { href: conLista(fichaDe(f.contactId, perfil === "juridico" ? "civil" : perfil), perfil, d, origen), accion };
  // Sin persona, la fila entera es la acción: no hay dos cosas para tocar.
  return { href: accion?.href ?? null, accion: null };
}
