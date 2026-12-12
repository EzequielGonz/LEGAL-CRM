/**
 * Descartes de «Hoy» (12/11, pedido de la responsable): quien contesta que ya
 * tiene abogado, que ya lo resolvió o que no le interesa no es trabajo
 * pendiente. No se mezcla con quienes sí hay que atender: se reconoce, se saca
 * de la vista y se cierra como perdido con un clic. No se borra nada.
 *
 * Solo frases claras. Ante la duda, NO es descarte (queda en atención humana).
 * Pura: se prueba sola.
 */

export interface Descarte {
  clave: "ya_tiene_profesional" | "ya_resuelto" | "no_interesa" | "numero_equivocado" | "no_escribir";
  etiqueta: string;
}

const sinAcentos = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[¿?¡!.,;:«»"']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const REGLAS: { clave: Descarte["clave"]; etiqueta: string; patron: RegExp }[] = [
  // 11/12 (pedido del dueño): también «no me manden más», «baja», «quiero la baja», «denme de baja».
  { clave: "no_escribir", etiqueta: "Pidió que no le escriban", patron: /\b(no me (escriban|escribas|escriba|molesten|molestes|contacten|llamen)|no me (manden|mandes|envien|envies) (mas|nada|mensajes)|dejen? de (escribir|molestar)|no quiero (que me escriban|recibir|mas mensajes)|(denme|dame|darme|me doy|quiero darme) de baja|quiero (la|mi) baja)\b|^baja( por favor)?$/ },
  { clave: "numero_equivocado", etiqueta: "Número equivocado", patron: /\b(numero equivocado|se equivoco de (numero|persona)|te equivocaste|no soy (esa persona|yo|el|ella)|equivocad[oa])\b/ },
  { clave: "ya_tiene_profesional", etiqueta: "Ya tiene quien lo atienda", patron: /\b(ya )?(tengo|tenemos|estoy con|contrate) (un |una |mi |otro |otra )?(abogad[oa]s?|estudio|asesor[a]?|gestor[a]?|agencia|concesionari[ao]|prepaga|obra social|cobertura)\b/ },
  { clave: "ya_resuelto", etiqueta: "Ya lo resolvió", patron: /\b(ya (esta|fue|quedo) (resuelto|solucionado|cerrado|arreglado)|ya (lo|la) (resolvi|solucione|cerre|arregle|cobre)|caso (ya )?(esta )?(resuelto|cerrado)|ya cobre|ya me pagaron|ya (lo )?compre)\b/ },
  { clave: "no_interesa", etiqueta: "No le interesa", patron: /^(no gracias|no muchas gracias|no,? ?gracias.*|no me interesa.*|no estoy interesad[oa].*|no,? ?no me interesa.*|por ahora no gracias|no quiero|no)$|\bno me interesa\b|\bno estoy interesad[oa]\b/ },
];

/** Motivo de descarte del último mensaje de la persona, o null si no es un descarte claro. */
export function descarteDe(texto: string | null | undefined): Descarte | null {
  const t = sinAcentos(texto ?? "");
  if (!t || t.length > 160) return null;
  // Una pregunta o un «pero» indican que la charla sigue: no es descarte.
  if (/\b(pero|aunque|igual|cuanto|como seria|quisiera|me interesa saber)\b/.test(t) && !/\bno me (escriban|interesa)\b/.test(t)) return null;
  for (const r of REGLAS) if (r.patron.test(t)) return { clave: r.clave, etiqueta: r.etiqueta };
  return null;
}

/**
 * Cierre claro de la charla (11/12, pedido del dueño). Pura.
 *
 * Un descarte puede ser claro («ya lo resolví», «no me interesa», «no gracias», «ya tengo abogado», «no me
 * escriban más») o dudoso: un «no» suelto puede contestar «¿tenés abogado?» y ser justo un interesado. Solo el
 * cierre claro saca a la persona de la cola humana aunque nadie le haya contestado; el dudoso sigue la regla B1
 * (ver `sin-respuesta.ts`).
 * - «baja»: pidió que no le escriban. Además del cierre, se registra la detención `no_contacto` (el mecanismo de
 *   baja que ya existe: `registrarDetencion`), que frena todo envío automático y manual.
 * - «cierre»: no le interesa o ya lo resolvió. Se cierra como no interesado con el motivo de atención que ya usa
 *   Estadísticas (`estadisticas-personas-reglas.ts`, grupo «No interesados»).
 */
export interface CierreClaro {
  tipo: "baja" | "cierre";
  descarte: Descarte;
  /** Motivo de atención del grupo «No interesados». */
  motivoAtencion: "no_quiere_mensajes" | "caso_resuelto" | "abogado_existente" | "desinteres" | "numero_equivocado";
  /** Detención a registrar (solo la baja). */
  detencion: "no_contacto" | null;
}

const MOTIVO_DE_CLAVE: Record<Descarte["clave"], CierreClaro["motivoAtencion"]> = {
  no_escribir: "no_quiere_mensajes",
  ya_resuelto: "caso_resuelto",
  ya_tiene_profesional: "abogado_existente",
  no_interesa: "desinteres",
  numero_equivocado: "numero_equivocado",
};

/** Respuestas de una palabra que no alcanzan para cerrar: pueden contestar otra pregunta del bot. */
const DUDOSOS = new Set(["no"]);

export function cierreClaroDe(texto: string | null | undefined): CierreClaro | null {
  const d = descarteDe(texto);
  if (!d) return null;
  const t = sinAcentos(texto ?? "");
  if (DUDOSOS.has(t)) return null;
  // Con una pregunta o un «pero» la charla sigue («no me interesa pero ¿cuánto sale?»): no es un cierre claro.
  if (/\?/.test(texto ?? "") || /\b(pero|aunque|cuanto|como seria|quisiera)\b/.test(t)) return null;
  const baja = d.clave === "no_escribir";
  return { tipo: baja ? "baja" : "cierre", descarte: d, motivoAtencion: MOTIVO_DE_CLAVE[d.clave], detencion: baja ? "no_contacto" : null };
}

/** El bot no marca «Interesado» si lo último que escribió la persona es un cierre claro o una baja. */
export function interesBloqueadoPorCierre(ultimoEntrante: string | null | undefined): boolean {
  return cierreClaroDe(ultimoEntrante) !== null;
}

export interface MensajeParaCierre {
  direction: string;
  body?: string | null;
  created_at: string;
}

/** Último mensaje de la persona (entrante) del chat, aunque después haya escrito el bot o el equipo. Pura. */
export function ultimoMensajeDeLaPersona<T extends MensajeParaCierre>(mensajes: T[]): T | null {
  let ultimo: T | null = null;
  for (const m of mensajes) {
    if (m.direction !== "entrante") continue;
    if (!ultimo || Date.parse(m.created_at) > Date.parse(ultimo.created_at)) ultimo = m;
  }
  return ultimo;
}

/**
 * 11/12 (decisión del coordinador, queja del dueño: «hay algunos que ya resolvieron y aparecen como interesados»).
 * El cierre o la baja se miran en el ÚLTIMO MENSAJE DE LA PERSONA. Un mensaje posterior del bot (o del equipo) no
 * reabre la charla: solo la reabre un mensaje nuevo de la persona que no sea un cierre. Pura.
 */
export function cierreDelUltimoMensajeDeLaPersona(mensajes: MensajeParaCierre[]): { cierre: CierreClaro; desde: string } | null {
  const m = ultimoMensajeDeLaPersona(mensajes);
  const cierre = m ? cierreClaroDe(m.body) : null;
  return m && cierre ? { cierre, desde: m.created_at } : null;
}
