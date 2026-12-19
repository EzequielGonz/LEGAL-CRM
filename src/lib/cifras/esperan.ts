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
  /** 11/12 (QA B1): nadie le contestó nada (ni el bot) y su último mensaje sonaba a descarte. Va arriba. */
  sinRespuesta?: boolean;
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
  /** 11/12 (QA B1): nadie le contestó nada, ni el bot. Va arriba con el aviso «Sin respuesta». */
  sinRespuesta: boolean;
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
 * Lista única de quienes esperan una respuesta. Arriba los que no recibieron ninguna respuesta (11/12, QA B1); después,
 * el que más esperó primero; sin fecha, al final.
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
      porClave.set(clave, { clave, contactId: x.contactId, conversationId: x.conversationId, nombre: x.nombre, desde: x.desde, texto: x.texto ?? null, oportunidadId: x.oportunidadId ?? null, motivos: [motivo], sinRespuesta: !!x.sinRespuesta });
      return;
    }
    if (!previo.motivos.includes(motivo)) previo.motivos.push(motivo);
    previo.contactId ??= x.contactId;
    previo.conversationId ??= x.conversationId;
    previo.nombre ??= x.nombre;
    previo.texto ??= x.texto ?? null;
    previo.oportunidadId ??= x.oportunidadId ?? null;
    if (x.sinRespuesta) previo.sinRespuesta = true;
    // Espera desde lo más viejo que se sepa.
    if (x.desde && tiempo(x.desde) < tiempo(previo.desde)) previo.desde = x.desde;
  };
  for (const x of e.escribieron) sumar(x, "te_escribio");
  for (const x of e.pidieron) sumar(x, "pidio_persona");
  // 11/12 (QA B1): primero los que no recibieron ninguna respuesta; dentro de cada grupo, el que más esperó.
  return [...porClave.values()].sort((a, b) => Number(b.sinRespuesta) - Number(a.sinRespuesta) || tiempo(a.desde) - tiempo(b.desde));
}

/** Último mensaje de un chat (una fila por chat, de `conversation_last_messages`). */
export interface UltimoMensaje {
  conversation_id: string;
  direction: string;
  created_at: string;
}

/** Mensaje que mandó una persona del equipo (`sender_type = 'admin'`). */
export interface RespuestaHumana {
  conversation_id: string;
  created_at: string;
  /** 10/12: un mensaje del equipo que no llegó («fallido») no cuenta como respuesta. */
  delivery_status?: string | null;
}

/**
 * De quienes pidieron una persona, deja solo a los que nadie del equipo les contestó (06/12, revisión de
 * Ingeniería). Pura. Antes se contaba a todo `requiere_humano` aunque una persona ya hubiera respondido desde el
 * panel (contestar no limpia `attention_state`): la lista decía «nadie les contestó» y la cifra no bajaba nunca.
 *
 * Sigue esperando si:
 *  - no tiene chat (pidió por otro lado: la cifra lo cuenta y Chats lo avisa aparte), o
 *  - el chat no tiene mensajes, o el último mensaje es de la persona, o
 *  - lo último que salió es del bot (el aviso «te paso con alguien» no es una respuesta) y ningún mensaje del
 *    equipo llegó después de lo último que escribió la persona.
 * Sale si una persona del equipo le escribió después de su último mensaje.
 */
export function siguenEsperando<T extends { conversationId: string | null; desde: string | null }>(pidieron: T[], ultimos: UltimoMensaje[], humanas: RespuestaHumana[]): T[] {
  const ultimo = new Map(ultimos.map((m) => [m.conversation_id, m]));
  const ultimaHumana = new Map<string, number>();
  for (const h of humanas) {
    if (h.delivery_status === "fallido") continue;
    const t = Date.parse(h.created_at);
    if (Number.isFinite(t) && t > (ultimaHumana.get(h.conversation_id) ?? Number.NEGATIVE_INFINITY)) ultimaHumana.set(h.conversation_id, t);
  }
  return pidieron.filter((p) => {
    if (!p.conversationId) return true;
    const m = ultimo.get(p.conversationId);
    if (!m || m.direction === "entrante") return true;
    const humana = ultimaHumana.get(p.conversationId);
    if (humana === undefined) return true;
    const desde = p.desde ? Date.parse(p.desde) : NaN;
    // Sin fecha de su último mensaje: alguien del equipo ya le escribió, así que no se dice «nadie le contestó».
    return Number.isFinite(desde) && humana < desde;
  });
}

/** Personas de la lista sin chat (pidieron una persona por otro canal): la cifra las cuenta y Chats no las muestra. */
export function sinChat(lista: Pick<PersonaQueEspera, "conversationId">[] | null): number | null {
  return lista ? lista.filter((p) => !p.conversationId).length : null;
}

/**
 * De la lista única, solo quienes pidieron hablar con una persona (19/12, prioridad 5 de la auditoría del 16/12).
 * Pura. Es la misma cuenta que «Pidieron una persona» en Hoy (`cifrasDeEspera`) y la misma lista que abre
 * Chats con «Piden hablar con alguien»: una sola definición para la cifra y para la lista. null = no se pudo leer.
 */
export function soloPidieronPersona<T extends Pick<PersonaQueEspera, "motivos">>(lista: T[] | null): T[] | null {
  return lista ? lista.filter((p) => p.motivos.includes("pidio_persona")) : null;
}

/** Etiqueta corta del motivo, para la lista. */
export function etiquetaDeEspera(p: Pick<PersonaQueEspera, "motivos">): string {
  const escribio = p.motivos.includes("te_escribio");
  const pidio = p.motivos.includes("pidio_persona");
  if (escribio && pidio) return "Te escribió y pidió una persona";
  return pidio ? "Pidió hablar con una persona" : "Te escribió";
}
