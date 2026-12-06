/**
 * «Esperan respuesta»: una sola cuenta para todo el panel (05/12, plan A7 + B2). Pura.
 *
 * Qué pasaba: la misma pregunta («¿cuántos esperan?») tenía cinco respuestas. En Autos 0 km, el mismo día,
 * Activos decía 0, Hoy 1, el filtro de Chats 2 y Estadísticas 4. Cada pantalla contaba otra cosa:
 *  - Activos y el filtro de Chats: solo los chats donde la última palabra es de la persona;
 *  - Perfiles, Resumen y Jarvis: solo los que pidieron una persona (`ESPERAN_A_UNA_PERSONA`);
 *  - Hoy: la suma de las dos más las posibles captaciones, sin sacar repetidos.
 *
 * Ahora «Esperan respuesta» es la unión, sin repetir a nadie, de:
 *  1. quienes te escribieron y nadie les contestó (indicador `te_escribio`, ya comprobado contra el último
 *     mensaje y con los diez minutos de gracia del bot), y
 *  2. quienes pidieron hablar con una persona (definición única `ESPERAN_A_UNA_PERSONA`).
 * Los descartes claros («ya tengo abogado», «ya lo resolví») no cuentan: no son trabajo.
 * Las posibles captaciones son otra cifra («Para revisar») y no se suman acá.
 *
 * La cifra es el largo de la lista que devuelve esta función: por eso «Responder a N» abre exactamente N.
 */

export type MotivoEspera = "te_escribio" | "pidio_persona";

export interface EntradaEspera {
  contactId: string | null;
  conversationId: string | null;
  nombre: string | null;
  /** Desde cuándo espera (último mensaje de la persona). */
  desde: string | null;
  /** Texto corto del último mensaje o del motivo. Nunca el teléfono. */
  texto?: string | null;
  /** Oportunidad del perfil (para tomar el chat o derivar desde la lista). */
  oportunidadId?: string | null;
}

export interface PersonaQueEspera {
  /** Clave única por persona: el contacto, o el chat si no hay contacto. */
  clave: string;
  contactId: string | null;
  conversationId: string | null;
  nombre: string | null;
  desde: string | null;
  texto: string | null;
  oportunidadId: string | null;
  /** Por qué está en la lista (puede ser por las dos razones). */
  motivos: MotivoEspera[];
}

/** Clave de una persona: el contacto manda; sin contacto, el chat. null = no se puede identificar (no se cuenta). */
export function claveDePersona(e: { contactId: string | null; conversationId: string | null }): string | null {
  if (e.contactId) return `c:${e.contactId}`;
  if (e.conversationId) return `v:${e.conversationId}`;
  return null;
}

const tiempo = (s: string | null) => {
  const t = s ? Date.parse(s) : NaN;
  return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
};

/**
 * Lista única de quienes esperan una respuesta. El que más esperó va primero; sin fecha, al final.
 * `descartadas` son chats (conversation_id) con un descarte claro: no entran aunque figuren en las fuentes.
 */
export function personasQueEsperan(e: { escribieron: EntradaEspera[]; pidieron: EntradaEspera[]; descartadas?: Iterable<string> }): PersonaQueEspera[] {
  const fuera = new Set(e.descartadas ?? []);
  const porClave = new Map<string, PersonaQueEspera>();
  const sumar = (x: EntradaEspera, motivo: MotivoEspera) => {
    if (x.conversationId && fuera.has(x.conversationId)) return;
    const clave = claveDePersona(x);
    if (!clave) return;
    const previo = porClave.get(clave);
    if (!previo) {
      porClave.set(clave, { clave, contactId: x.contactId, conversationId: x.conversationId, nombre: x.nombre, desde: x.desde, texto: x.texto ?? null, oportunidadId: x.oportunidadId ?? null, motivos: [motivo] });
      return;
    }
    if (!previo.motivos.includes(motivo)) previo.motivos.push(motivo);
    previo.contactId ??= x.contactId;
    previo.conversationId ??= x.conversationId;
    previo.nombre ??= x.nombre;
    previo.texto ??= x.texto ?? null;
    previo.oportunidadId ??= x.oportunidadId ?? null;
    // Espera desde lo más viejo que se sepa.
    if (x.desde && tiempo(x.desde) < tiempo(previo.desde)) previo.desde = x.desde;
  };
  for (const x of e.escribieron) sumar(x, "te_escribio");
  for (const x of e.pidieron) sumar(x, "pidio_persona");
  return [...porClave.values()].sort((a, b) => tiempo(a.desde) - tiempo(b.desde));
}

/** Etiqueta corta del motivo, para la lista. */
export function etiquetaDeEspera(p: Pick<PersonaQueEspera, "motivos">): string {
  const escribio = p.motivos.includes("te_escribio");
  const pidio = p.motivos.includes("pidio_persona");
  if (escribio && pidio) return "Te escribió y pidió una persona";
  return pidio ? "Pidió hablar con una persona" : "Te escribió";
}
