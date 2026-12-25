/**
 * «Antes de lanzar» (25/12, CAMP-2/4/5/10): qué saldría de una campaña si el motor corriera ahora. Pura: no lee ni
 * escribe. Cada persona cae en un solo grupo y en un solo motivo, así que los grupos siempre suman el total.
 *
 * La decisión por persona es la del motor (`decidirAntesDeEnviar`) y se mira en el mismo orden: detención, tope,
 * teléfono, reserva y datos de la plantilla. Después, lo de la campaña entera: pausa, línea, horario y tope del día.
 */
import { decidirAntesDeEnviar } from "@/lib/campanas/reglas-motor";
import type { ContactBlock } from "@/lib/detention";
import { TEXTO_TOPE, TOPE_SIN_RESPUESTA } from "@/lib/contacto/tope";

export type GrupoPrevia = "elegibles" | "excluidos" | "dudosos";

type DatosMotivo = { grupo: GrupoPrevia; titulo: string; explicacion: string; vuelveSolo?: true };

/** En el orden en que se muestran. `vuelveSolo`: no sale ahora, pero sale sin que nadie haga nada. */
export const MOTIVOS_PREVIA = {
  sale: { grupo: "elegibles", titulo: "Sin nada que revisar", explicacion: "Les sale el mensaje según el ritmo de la campaña." },
  tambien_campana: { grupo: "elegibles", titulo: "También están en otra campaña", explicacion: "El motor igual les escribe: podrían recibir un mensaje de cada campaña." },
  tambien_recontacto: { grupo: "elegibles", titulo: "También tienen un recontacto en marcha", explicacion: "El motor igual les escribe: podrían recibir los dos mensajes." },
  tambien_seguimiento: { grupo: "elegibles", titulo: "También tienen un seguimiento en marcha", explicacion: "El motor igual les escribe: podrían recibir los dos mensajes." },
  detenido: { grupo: "excluidos", titulo: "Baja o bloqueo", explicacion: "Pidieron la baja o están detenidos. No se les escribe." },
  tope_fallidos: { grupo: "excluidos", titulo: `Tope: ${TOPE_SIN_RESPUESTA} intentos que no llegaron`, explicacion: TEXTO_TOPE },
  tope_mixto: { grupo: "excluidos", titulo: "Tope: algunos intentos fallaron y otros salieron", explicacion: TEXTO_TOPE },
  tope_salidas: { grupo: "excluidos", titulo: `Tope: ${TOPE_SIN_RESPUESTA} mensajes sin respuesta`, explicacion: TEXTO_TOPE },
  sin_telefono: { grupo: "excluidos", titulo: "Sin teléfono", explicacion: "La ficha no tiene un número al que escribir." },
  reserva_activa: { grupo: "excluidos", titulo: "Teléfono tomado por otra campaña", explicacion: "Otro envío ya reservó ese número. Quedarían «a revisar»." },
  falta_dato: { grupo: "excluidos", titulo: "Falta un dato de la plantilla", explicacion: "El mensaje no sale con un espacio vacío. Completá el dato y volvé a calcular." },
  campana_archivada: { grupo: "excluidos", titulo: "Campaña archivada", explicacion: "Mientras esté archivada no sale nada." },
  pausa_general: { grupo: "excluidos", titulo: "Pausa general activa", explicacion: "No sale ningún envío automático hasta que se levante la pausa." },
  sin_linea_o_plantilla: { grupo: "excluidos", titulo: "Falta la línea o la plantilla", explicacion: "La campaña no puede enviar hasta que se resuelva." },
  fuera_de_horario: { grupo: "excluidos", titulo: "Esperan el horario o una pausa", explicacion: "No salen ahora. Con la campaña en curso, salen solos cuando abra el horario o termine la pausa.", vuelveSolo: true },
  tope_diario: { grupo: "excluidos", titulo: "Esperan otro día por el tope diario", explicacion: "No entran en los envíos de hoy. Con la campaña en curso, salen solos los días siguientes.", vuelveSolo: true },
  incierto: { grupo: "dudosos", titulo: "No se sabe si el mensaje salió", explicacion: "No se reintenta solo, para no escribirles dos veces. Resolvelos uno por uno." },
  a_revisar: { grupo: "dudosos", titulo: "A revisar", explicacion: "Quedaron frenados hasta que alguien decida." },
  en_envio: { grupo: "dudosos", titulo: "En envío en este momento", explicacion: "El resultado todavía no llegó." },
  telefono_repetido: { grupo: "dudosos", titulo: "Mismo teléfono que otra ficha de esta campaña", explicacion: "Si coinciden en el momento, la segunda queda «a revisar»; si no, el número recibe dos mensajes." },
  analisis_pendiente: { grupo: "dudosos", titulo: "Depende del análisis del negocio", explicacion: "La prospección automática decide a quién escribe cuando le toca, según su análisis." },
} as const satisfies Record<string, DatosMotivo>;

export type MotivoPrevia = keyof typeof MOTIVOS_PREVIA;

export function esMotivoPrevia(v: unknown): v is MotivoPrevia {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(MOTIVOS_PREVIA, v);
}

/** Lo que hay que saber de cada destinatario que todavía no se resolvió. */
export interface PersonaPrevia {
  /** Id del destinatario (la fila de la campaña). */
  id: string;
  contactId: string;
  nombre: string | null;
  telefono: string | null;
  /** Teléfono normalizado, para reconocer el mismo número escrito distinto. */
  telefonoClave: string | null;
  estado: "pendiente" | "enviando" | "revisar";
  /** Solo «a revisar»: no se sabe si el envío anterior salió. */
  incierto: boolean;
  nota: string | null;
  detencion: ContactBlock | null;
  /** Automáticos desde su última respuesta (si no llegan al tope, puede ser una cota: solo importa si lo alcanza). */
  automaticos: number;
  /** De esos, cuántos no llegaron. */
  fallidos: number;
  /** Motivo escrito si otra fila ya tiene reservado el teléfono. */
  conflicto: string | null;
  faltaDato: string | null;
  tambienEn: { campana: string | null; recontacto: boolean; seguimiento: boolean };
}

export interface CondicionesPrevia {
  /** Algo de la campaña entera por lo que no sale nada. */
  bloqueo: { motivo: "campana_archivada" | "pausa_general" | "sin_linea_o_plantilla"; detalle: string } | null;
  /** Fuera de los días u horas de envío. */
  espera: { detalle: string } | null;
  /** Lo que queda por enviar hoy según cada tope (campaña, línea). Manda el menor. */
  cupos: { restante: number; detalle: string }[];
  /** Prospección automática de Marketing: elige al enviar, según el análisis. */
  dependeDelAnalisis?: boolean;
  /** Todavía no hay reserva de teléfono (sin la migración 0720): un número repetido no se frena. */
  sinReserva?: boolean;
}

export interface FilaPrevia {
  id: string;
  contactId: string;
  nombre: string | null;
  telefono: string | null;
  detalle: string | null;
  /** Motivo sin contar lo que cambia solo con la hora (pausa, horario, tope del día). Es lo que entra en la huella. */
  base: MotivoPrevia;
}

export interface MotivoConFilas {
  clave: MotivoPrevia;
  titulo: string;
  explicacion: string;
  vuelveSolo: boolean;
  cantidad: number;
  filas: FilaPrevia[];
}

export interface GrupoConMotivos {
  clave: GrupoPrevia;
  cantidad: number;
  motivos: MotivoConFilas[];
}

export interface PreviaDeCampana {
  total: number;
  elegibles: number;
  excluidos: number;
  dudosos: number;
  /** De los excluidos, los que salen solos más adelante (horario o tope del día). */
  salenDespues: number;
  grupos: GrupoConMotivos[];
}

type Decision = { motivo: MotivoPrevia; detalle: string | null };

function motivoDeTope(p: PersonaPrevia): Decision {
  const salieron = Math.max(0, p.automaticos - p.fallidos);
  if (p.fallidos <= 0) return { motivo: "tope_salidas", detalle: `${p.automaticos} mensajes sin respuesta.` };
  if (salieron === 0) return { motivo: "tope_fallidos", detalle: `${p.automaticos} intentos y ninguno llegó.` };
  return { motivo: "tope_mixto", detalle: `${p.fallidos} no ${p.fallidos === 1 ? "llegó" : "llegaron"} y ${salieron} ${salieron === 1 ? "salió" : "salieron"}.` };
}

/** Lo que depende de la persona, en el mismo orden que el motor. */
function decidirPersona(p: PersonaPrevia, condiciones: CondicionesPrevia, telefonosQueSalen: Set<string>): Decision {
  if (p.estado === "enviando") return { motivo: "en_envio", detalle: p.nota };
  if (p.estado === "revisar") return { motivo: p.incierto ? "incierto" : "a_revisar", detalle: p.nota };
  const d = decidirAntesDeEnviar({ detencion: p.detencion, automaticos: p.automaticos, telefono: p.telefono });
  if (d.grupo === "sin_verificar") return { motivo: "a_revisar", detalle: `No se pudo leer ${d.que}.` };
  if (d.grupo !== "puede_salir") {
    if (d.grupo === "tope") return motivoDeTope(p);
    return d.grupo === "detenido" ? { motivo: "detenido", detalle: p.detencion?.label ?? null } : { motivo: "sin_telefono", detalle: null };
  }
  if (p.conflicto) return { motivo: "reserva_activa", detalle: p.conflicto };
  if (p.faltaDato) return { motivo: "falta_dato", detalle: `Falta ${p.faltaDato}.` };
  if (condiciones.dependeDelAnalisis) return { motivo: "analisis_pendiente", detalle: null };
  const clave = p.telefonoClave ?? d.telefono;
  if (telefonosQueSalen.has(clave)) return { motivo: "telefono_repetido", detalle: null };
  telefonosQueSalen.add(clave);
  if (p.tambienEn.campana) return { motivo: "tambien_campana", detalle: p.tambienEn.campana };
  if (p.tambienEn.recontacto) return { motivo: "tambien_recontacto", detalle: null };
  if (p.tambienEn.seguimiento) return { motivo: "tambien_seguimiento", detalle: null };
  return { motivo: "sale", detalle: null };
}

/** `personas` va en el orden de la cola: el tope del día deja pasar a los primeros. */
export function previaDeCampana(personas: readonly PersonaPrevia[], condiciones: CondicionesPrevia): PreviaDeCampana {
  const unicas = new Map<string, PersonaPrevia>();
  for (const p of personas) if (!unicas.has(p.id)) unicas.set(p.id, p);

  const cupo = condiciones.cupos.reduce<{ restante: number; detalle: string } | null>((menor, c) => (!menor || c.restante < menor.restante ? c : menor), null);
  let quedanHoy = cupo ? Math.max(0, cupo.restante) : Number.POSITIVE_INFINITY;
  const telefonosQueSalen = new Set<string>();
  const porMotivo = new Map<MotivoPrevia, FilaPrevia[]>();

  for (const p of unicas.values()) {
    const base = decidirPersona(p, condiciones, telefonosQueSalen);
    let final = base;
    if (MOTIVOS_PREVIA[base.motivo].grupo === "elegibles") {
      if (condiciones.bloqueo) final = condiciones.bloqueo;
      else if (condiciones.espera) final = { motivo: "fuera_de_horario", detalle: condiciones.espera.detalle };
      else if (quedanHoy <= 0) final = { motivo: "tope_diario", detalle: cupo!.detalle };
      else quedanHoy--;
    }
    const fila: FilaPrevia = { id: p.id, contactId: p.contactId, nombre: p.nombre, telefono: p.telefono, detalle: final.detalle, base: base.motivo };
    const lista = porMotivo.get(final.motivo);
    if (lista) lista.push(fila);
    else porMotivo.set(final.motivo, [fila]);
  }

  const motivos = (Object.keys(MOTIVOS_PREVIA) as MotivoPrevia[]).flatMap((clave) => {
    const filas = porMotivo.get(clave);
    if (!filas) return [];
    const m: DatosMotivo = MOTIVOS_PREVIA[clave];
    const explicacion = clave === "telefono_repetido" && condiciones.sinReserva ? "El número recibiría dos mensajes: la segunda ficha no se frena." : m.explicacion;
    return [{ grupo: m.grupo, clave, titulo: m.titulo, explicacion, vuelveSolo: !!m.vuelveSolo, cantidad: filas.length, filas }];
  });
  const grupos = (["elegibles", "excluidos", "dudosos"] as const).map((clave): GrupoConMotivos => {
    const suyos = motivos.filter((m) => m.grupo === clave).map(({ grupo: _grupo, ...m }) => m);
    return { clave, cantidad: suyos.reduce((n, m) => n + m.cantidad, 0), motivos: suyos };
  });
  return {
    total: unicas.size,
    elegibles: grupos[0].cantidad,
    excluidos: grupos[1].cantidad,
    dudosos: grupos[2].cantidad,
    salenDespues: grupos[1].motivos.filter((m) => m.vuelveSolo).reduce((n, m) => n + m.cantidad, 0),
    grupos,
  };
}

/** Cuánto queda de un tope del día. null = no hay tope. */
export function cupoRestante(limite: number | null | undefined, enviadosHoy: number, dueno: string): { restante: number; detalle: string } | null {
  if (!limite || limite <= 0) return null;
  const restante = Math.max(0, limite - enviadosHoy);
  return { restante, detalle: `${dueno}: ${limite} por día. Hoy ${restante === 1 ? "queda 1" : `quedan ${restante}`}.` };
}

/** Fila con el teléfono reservado, como está en la base (migración 0720). */
export interface FilaReserva {
  id: string;
  status: string;
  sent_at: string | null;
  claimed_at: string | null;
  send_started_at: string | null;
  send_uncertain: boolean | null;
  telefono_reservado_at: string | null;
}

/**
 * ¿Esa reserva le impide a otra fila tomar el teléfono? Es la misma regla de `campaign_reserve_phone` (0720), que
 * corre en la base y no se puede llamar sin reservar. La prueba de integración compara las dos.
 */
export function reservaOcupa(f: FilaReserva, ahora: Date, segundos: number): { ocupa: boolean; incierto: boolean } {
  const ms = (v: string | null) => (v ? new Date(v).getTime() : NaN);
  const reservado = ms(f.telefono_reservado_at);
  const vigente = reservado > ahora.getTime() - segundos * 1000;
  const enviando = f.status === "enviando" && reservado >= ms(f.claimed_at) && (!!f.send_started_at || vigente);
  const recien = vigente && (["enviado", "entregado", "leido", "respondio"].includes(f.status) || (f.status === "opt_out" && !!f.sent_at));
  const dudoso = f.status === "revisar" && !!f.send_uncertain;
  return { ocupa: enviando || recien || dudoso, incierto: f.status === "revisar" || (f.status === "enviando" && !vigente) };
}

/** Automáticos que cuentan para el tope y cuántos no llegaron: solo los posteriores a la última respuesta. */
export function contarParaElTope(salidas: { creado: string; entrega: string | null }[], ultimaRespuesta: string | null): { automaticos: number; fallidos: number } {
  // Las fechas vienen de la base con la misma zona: se comparan como texto para no perder los microsegundos.
  const cuentan = ultimaRespuesta ? salidas.filter((s) => s.creado > ultimaRespuesta) : salidas;
  return { automaticos: cuentan.length, fallidos: cuentan.filter((s) => s.entrega === "fallido").length };
}
