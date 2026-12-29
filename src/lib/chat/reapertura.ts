/**
 * Reabrir un chat con una plantilla aprobada (plan del 27/11, A8 · orden del dueño: «dentro del chat de un
 * prospecto que la ventana de Meta de 24 hs haya cerrado, pueda enviarle un mensaje con una plantilla directo de
 * la ventana del chat». Sin tope diario).
 *
 * Reglas puras (sin red ni base), probadas en tests/unitarias/reapertura-plantilla.test.ts:
 *  - qué se puede mandar en el chat según la ventana de 24 h, el canal y el proveedor;
 *  - qué plantillas son del rubro de la conversación (nunca de otro);
 *  - con qué dato se completa cada variable y cómo queda el texto final (vista previa = lo que sale).
 */
import { channelWindow } from "@/lib/contacto/reglas";
import { rubroDeNombre } from "@/lib/plantillas/archivo";
import { previewBody, variableToken, type BodyParameter, type SourceValues, type TemplateAnalysis } from "@/lib/plantillas/catalogo";
import { primerNombre } from "@/lib/wasender/ritmo";
import { leerQuienSigue, type QuienSigue } from "@/lib/chat/quien-sigue";
import type { SendFailureKind } from "@/lib/envios/errores";

const HORA_MS = 3_600_000;

export type ModoComposicion = "texto_libre" | "plantilla" | "no_disponible";

export interface DecisionComposicion {
  modo: ModoComposicion;
  /** Hasta cuándo se puede escribir texto libre (solo con la ventana abierta). */
  cierraEn: Date | null;
  /** Frase corta para la pantalla. */
  motivo: string;
}

/**
 * Qué deja mandar el chat ahora mismo.
 *  - Línea por QR (Wasender): no hay ventana de Meta, se escribe libre.
 *  - WhatsApp oficial: con la ventana abierta, texto libre; cerrada, solo una plantilla aprobada.
 *  - Instagram o Facebook fuera de la ventana: Meta no deja escribir y no hay plantillas para esos canales.
 *  - Formulario de la web o base sin WhatsApp: no hay por dónde mandar.
 */
export function decidirComposicion(o: {
  ultimoEntrante: Date | null;
  ahora: Date;
  canal: string | null | undefined;
  proveedor?: "meta" | "wasender" | null;
  /** 06/12: el último mensaje de la persona llegó a la línea de Penal (sin uso en Meta). */
  llegoPorLineaArchivada?: boolean;
}): DecisionComposicion {
  const canal = o.canal ?? null;
  if (canal !== "whatsapp" && canal !== "instagram" && canal !== "facebook") {
    return { modo: "no_disponible", cierraEn: null, motivo: "Este chat llegó por un canal sin mensajería (formulario o base): no hay por dónde escribirle." };
  }
  if (canal === "whatsapp" && o.proveedor === "wasender") {
    return { modo: "texto_libre", cierraEn: null, motivo: "Línea por QR: se puede escribir libre." };
  }
  // 06/12 (revisión de Ingeniería): la persona le escribió a la línea de Penal (sin uso en Meta). La ventana abierta es la de
  // ese número: desde Civil el texto libre no le llega. Solo se puede reabrir con una plantilla aprobada desde Civil.
  if (canal === "whatsapp" && o.llegoPorLineaArchivada) {
    return {
      modo: "plantilla",
      cierraEn: null,
      motivo: "Escribió a la línea de Penal en Meta, que no se usa porque las consultas penales las atiende la línea de Civil: desde Civil no hay ventana abierta. Solo se puede reabrir con una plantilla aprobada.",
    };
  }
  const ventana = channelWindow(o.ultimoEntrante, o.ahora);
  if (ventana.open) {
    return { modo: "texto_libre", cierraEn: ventana.closesAt, motivo: "La ventana de 24 h está abierta: se puede escribir libre." };
  }
  if (canal !== "whatsapp") {
    return { modo: "no_disponible", cierraEn: null, motivo: "Pasaron más de 24 h y por Instagram o Facebook Meta no deja escribir hasta que la persona vuelva a hacerlo." };
  }
  return {
    modo: "plantilla",
    cierraEn: null,
    motivo: o.ultimoEntrante
      ? "Pasaron más de 24 h desde su último mensaje: WhatsApp solo deja mandar una plantilla aprobada."
      : "Esta persona todavía no escribió: el primer mensaje tiene que ser una plantilla aprobada.",
  };
}

/** Horas que le quedan a la ventana (para avisar «quedan 3 h»). null si está cerrada o no aplica. */
export function horasRestantes(d: DecisionComposicion, ahora: Date): number | null {
  if (d.modo !== "texto_libre" || !d.cierraEn) return null;
  return Math.max(0, Math.floor((d.cierraEn.getTime() - ahora.getTime()) / HORA_MS));
}

// ---------------------------------------------------------------------
// Plantillas del rubro

/** Perfil (slug) de un área de conversación. Civil y Penal son de Jurídico. */
export function perfilDeArea(area: string | null | undefined): string | null {
  if (area === "civil" || area === "penal") return "juridico";
  if (area === "coberturas_medicas" || area === "agencia_0km" || area === "marketing") return area;
  return null;
}

/**
 * ¿La plantilla es del rubro? Vale si está asignada a la línea de la conversación (eso ya la ata al perfil) o si
 * su nombre lleva el prefijo o sufijo del perfil (jur_, cob_, autos_, mkt_). Una plantilla con la marca de otro
 * perfil nunca vale, aunque esté en la misma cuenta de Meta o asignada por error.
 */
export function esPlantillaDelRubro(nombre: string, perfil: string | null, asignadaALaLinea: boolean): boolean {
  if (!perfil) return false;
  const delNombre = rubroDeNombre(String(nombre ?? "").toLowerCase());
  if (delNombre && delNombre !== perfil) return false;
  if (asignadaALaLinea) return true;
  return delNombre === perfil;
}

// ---------------------------------------------------------------------
// Orden del diálogo (06/12: la fila «Reapertura» de «Plantillas por uso» manda acá)

export interface AsignacionParaReabrir {
  purpose: string;
  preferida?: boolean | null;
  created_at?: string | null;
}

export interface MarcaReapertura {
  /** Asignada a la línea para cualquier uso. */
  asignada: boolean;
  /** Asignada a la línea para «Reapertura». */
  paraReabrir: boolean;
  /** La elegida a mano para «Reapertura» en «Plantillas por uso». */
  elegida: boolean;
}

/**
 * Prioridad de una asignación de la línea para el diálogo: 0 = elegida para reabrir, 1 = asignada a «Reapertura»,
 * 2 = asignada para otro uso. Sirve para quedarse con las fuentes de la asignación que más importa.
 */
export function prioridadAsignacion(a: AsignacionParaReabrir): number {
  if (a.purpose === "reapertura" && a.preferida) return 0;
  if (a.purpose === "reapertura") return 1;
  return 2;
}

/** Asignaciones ordenadas: primero la elegida para reabrir, después «Reapertura» (más nueva primero) y el resto. */
export function ordenarAsignacionesParaReabrir<T extends AsignacionParaReabrir>(xs: readonly T[]): T[] {
  return xs
    .slice()
    .sort((a, b) => prioridadAsignacion(a) - prioridadAsignacion(b) || String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
}

/** Qué marca le dejan a una plantilla sus asignaciones en la línea. */
export function marcaReapertura(asignaciones: readonly AsignacionParaReabrir[]): MarcaReapertura {
  return {
    asignada: asignaciones.length > 0,
    paraReabrir: asignaciones.some((a) => a.purpose === "reapertura"),
    elegida: asignaciones.some((a) => a.purpose === "reapertura" && !!a.preferida),
  };
}

/** ¿Es el saludo corto propuesto («jur_saludo_corto») o su repuesto («jur_saludo_corto_b»)? */
export function esSaludoCorto(nombre: string | null | undefined): boolean {
  return /_saludo_corto(_b)?$/.test(nombre ?? "");
}

/**
 * Orden de las plantillas para reabrir: la elegida a mano; el saludo corto y su repuesto (25/12: así, cuando Meta lo
 * aprueba, viene solo); las otras de «Reapertura»; las asignadas a la línea para otro uso y al final las del rubro en
 * la cuenta de Meta. Dentro de cada grupo se conserva el orden que traen (estable).
 */
export function ordenarParaReabrir<T extends MarcaReapertura & { nombre?: string }>(xs: readonly T[]): T[] {
  const saludo = (nombre?: string) => (nombre?.endsWith("_b") ? 2 : 1);
  const grupo = (x: T) => (x.elegida ? 0 : esSaludoCorto(x.nombre) ? saludo(x.nombre) : x.paraReabrir ? 3 : x.asignada ? 4 : 5);
  return xs
    .map((x, i) => ({ x, i }))
    .sort((a, b) => grupo(a.x) - grupo(b.x) || a.i - b.i)
    .map((y) => y.x);
}

/** La que viene marcada al abrir el diálogo: la elegida para reabrir; si no hay, la primera de la lista. */
export function preseleccionReapertura<T extends { id: string; elegida: boolean }>(xs: readonly T[]): T | null {
  return xs.find((x) => x.elegida) ?? xs[0] ?? null;
}

// ---------------------------------------------------------------------
// Variables

export const ETIQUETA_FUENTE: Record<string, string> = {
  "contacto.nombre": "Nombre del contacto",
  "perfil.presentacion": "Nombre con el que se presenta el asesor",
  "perfil.marca": "Nombre de la marca",
};

/**
 * Con qué dato se propone cada variable. Si la plantilla está asignada, manda su asignación. Si no, la convención
 * con que se crean las plantillas del panel: {{1}} = nombre del contacto, {{2}} = presentación del asesor. Lo demás
 * lo completa la persona a mano («»). El saludo corto las tiene fijas por nombre, aun asignado: su {{2}} es la marca.
 */
export function fuentesPropuestas(cantidad: number, asignadas: string[] | null | undefined, nombre?: string): string[] {
  if (esSaludoCorto(nombre) && cantidad <= 2) return ["contacto.nombre", "perfil.marca"].slice(0, cantidad);
  const lista = Array.isArray(asignadas) && asignadas.length === cantidad ? asignadas : null;
  return Array.from({ length: cantidad }, (_, i) => {
    if (lista) return typeof lista[i] === "string" && ETIQUETA_FUENTE[lista[i]] ? lista[i] : "";
    if (i === 0) return "contacto.nombre";
    if (i === 1) return "perfil.presentacion";
    return "";
  });
}

export interface VariableArmada {
  /** «{{1}}» o «{{nombre}}». */
  token: string;
  /** Qué dato va («Nombre del contacto» o «Completalo vos»). */
  etiqueta: string;
  /** Valor que sale (propuesto o escrito a mano), ya recortado. */
  valor: string;
  /** true si lo escribió la persona en vez del dato propuesto. */
  aMano: boolean;
}

export interface VariablesArmadas {
  variables: VariableArmada[];
  /** Tokens que quedaron vacíos: así no sale nada. */
  faltan: string[];
  /** Parámetros para Meta (null si falta alguno). */
  parametros: BodyParameter[] | null;
  /** Texto exacto que va a recibir la persona. */
  vistaPrevia: string;
}

/** Largo máximo de una variable (Meta acepta más, pero un dato largo arruina el mensaje). */
export const MAX_VARIABLE = 120;

/**
 * Arma las variables de la plantilla: el dato propuesto por su fuente o lo que escribió la persona. Nunca sale
 * una variable vacía ni un salto de línea dentro de una variable (Meta lo rechaza).
 */
export function armarVariables(
  analisis: Pick<TemplateAnalysis, "bodyText" | "bodyVariables" | "format">,
  fuentes: string[],
  datos: SourceValues,
  aMano: (string | null | undefined)[] = []
): VariablesArmadas {
  const variables: VariableArmada[] = analisis.bodyVariables.map((v, i) => {
    const fuente = fuentes[i] ?? "";
    const propuesto = fuente ? String((datos as any)[fuente] ?? "") : "";
    const escrito = typeof aMano[i] === "string" ? (aMano[i] as string) : null;
    const crudo = escrito !== null && escrito.trim() !== "" ? escrito : propuesto;
    const valor = limpiarVariable(crudo);
    return {
      token: variableToken(v),
      etiqueta: fuente ? ETIQUETA_FUENTE[fuente] ?? fuente : "Completalo vos",
      valor,
      aMano: escrito !== null && escrito.trim() !== "" && limpiarVariable(escrito) !== limpiarVariable(propuesto),
    };
  });
  const faltan = variables.filter((x) => !x.valor).map((x) => x.token);
  const parametros = faltan.length
    ? null
    : variables.map((x, i) =>
        analisis.format === "NAMED" ? { type: "text" as const, parameter_name: analisis.bodyVariables[i], text: x.valor } : { type: "text" as const, text: x.valor }
      );
  const vistaPrevia = previewBody(analisis, (_v, i) => (i >= 0 && variables[i]?.valor ? variables[i].valor : variables[i]?.token ?? ""));
  return { variables, faltan, parametros, vistaPrevia };
}

/** Saca saltos de línea, tabulaciones y espacios de más (Meta rechaza variables con saltos o 4 espacios seguidos). */
export function limpiarVariable(v: string | null | undefined): string {
  return String(v ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, MAX_VARIABLE);
}

// ---------------------------------------------------------------------
// Pedido de envío

export interface PedidoReapertura {
  templateId: string;
  valores: string[];
  /** Quién sigue cuando la persona conteste. Sin elección (la propuesta de Jarvis), sigue una persona. */
  quienSigue?: QuienSigue;
  /** Cómo era la plantilla que vio (`OpcionPlantilla.huella`). Sin ella se compara con el catálogo al empezar el envío. */
  huella?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valida lo que manda la pantalla. Sin «confirmar: true» no sale nada. */
export function leerPedidoReapertura(body: unknown): { ok: true; pedido: PedidoReapertura } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.confirmar !== true) return { ok: false, error: "Falta confirmar el envío." };
  const templateId = typeof b.template_id === "string" ? b.template_id.trim() : "";
  if (!UUID.test(templateId)) return { ok: false, error: "Elegí una plantilla." };
  const valores = Array.isArray(b.valores) ? b.valores.slice(0, 20).map((v) => (typeof v === "string" ? v : "")) : [];
  const huella = typeof b.huella === "string" && b.huella ? { huella: b.huella.slice(0, 100) } : {};
  if (b.quien_sigue === undefined) return { ok: true, pedido: { templateId, valores, ...huella } };
  const quienSigue = leerQuienSigue(b.quien_sigue);
  if (!quienSigue) return { ok: false, error: "Elegí quién sigue: vos o el asistente." };
  return { ok: true, pedido: { templateId, valores, quienSigue, ...huella } };
}

/** Texto que queda guardado en el chat: marca de plantilla + lo que recibió la persona. */
export function cuerpoGuardado(nombrePlantilla: string, vistaPrevia: string): string {
  const texto = vistaPrevia.trim();
  return texto ? `[Plantilla «${nombrePlantilla}»] ${texto}` : `[Plantilla «${nombrePlantilla}»]`;
}

/**
 * Nombre que se propone para {{1}}: el primer nombre, igual que el resto de los envíos de plantillas («Juan Carlos
 * Pérez Gómez» → «Juan»; «PÉREZ, JUAN» → «Juan»). Si lo guardado no parece un nombre de persona (un negocio, por
 * ejemplo), se propone completo y sin gritar (las bases suelen venir en MAYÚSCULAS). Siempre se puede editar.
 * 25/12: un teléfono, un correo, «Sin nombre» o solo signos no son un nombre: queda vacío y la pantalla lo pide.
 */
export function nombrePropuesto(nombreCompleto: string | null | undefined): string {
  const t = String(nombreCompleto ?? "").replace(/\s+/g, " ").trim();
  if (!t || noEsUnNombre(t)) return "";
  const primero = primerNombre(t);
  // `primerNombre` baja todo lo que sigue a la inicial: «María-josé», «D'angelo».
  if (primero) return primero.replace(/(['-])(\p{Ll})/gu, (_m, signo: string, letra: string) => signo + letra.toLocaleUpperCase("es-AR"));
  const tieneMinusculas = /[a-záéíóúñü]/.test(t);
  if (tieneMinusculas) return t;
  return t
    .toLowerCase()
    .split(" ")
    .map((palabra, i) => {
      const limpia = palabra.replace(/\./g, "");
      if (SIGLAS_DE_SOCIEDAD.has(limpia)) return palabra.toUpperCase();
      if (i > 0 && CONECTORES.has(palabra)) return palabra;
      return palabra.replace(/(^|['-])([a-záéíóúñü])/g, (_m, a: string, b: string) => a + b.toUpperCase());
    })
    .join(" ");
}

function noEsUnNombre(t: string): boolean {
  const letras = t.match(/\p{L}/gu)?.length ?? 0;
  const digitos = t.match(/\d/g)?.length ?? 0;
  return letras < 2 || digitos >= 6 || /[@{}]/.test(t) || /\b(sin nombre|sin datos|desconocid[oa]|unknown|undefined|null)\b/i.test(t);
}

/** Siglas de sociedad que quedan en mayúsculas («TALLER DEMO SRL» → «Taller Demo SRL»). */
const SIGLAS_DE_SOCIEDAD = new Set(["sa", "srl", "sas", "sh", "sca", "scs", "sau"]);
/** Conectores que no se suben en el medio del nombre («AUTOS DEL SUR SA» → «Autos del Sur SA»). */
const CONECTORES = new Set(["de", "del", "la", "las", "los", "y", "e"]);

/** Anti doble clic: si ya salió una reapertura en este chat hace menos de esto, no se manda otra. */
export const ESPERA_ENTRE_REAPERTURAS_MS = 60_000;

export function reaperturaReciente(ultimaReapertura: Date | null | undefined, ahora: Date): boolean {
  if (!ultimaReapertura) return false;
  const pasaron = ahora.getTime() - ultimaReapertura.getTime();
  return pasaron >= 0 && pasaron < ESPERA_ENTRE_REAPERTURAS_MS;
}

// ---------------------------------------------------------------------
// Reserva antes de llamar a Meta (06/12 · revisión de Ingeniería)

/**
 * Freno de doble clic que no depende de que el mensaje ya esté guardado: antes de llamar a Meta, cada pedido deja
 * una reserva en el registro (ops_change_log) y después lee las reservas del chat. Si ve otra reserva vigente (del
 * último minuto y no liberada) que no es la suya, no manda. Así dos pedidos casi simultáneos (dos pestañas, o el
 * botón del chat y el de la ficha) nunca mandan dos plantillas: como mucho uno sale, y si se cruzan exacto no sale
 * ninguno y se puede volver a probar. Una reserva se libera cuando es seguro que no salió nada.
 */
export const ACCION_RESERVA = "reabrir_con_plantilla_reserva";
export const ACCION_LIBERADA = "reabrir_con_plantilla_liberada";
/** El sí de Meta. */
export const ACCION_ENVIADA = "reabrir_con_plantilla";

export interface ReservaRegistrada {
  id: number | string;
  at: string | Date | null;
}

/**
 * Con dos pedidos cruzados que se ven entre sí, el que llegó después se retira solo. ¿Las reservas que me frenan son
 * todas posteriores a la mía? Entonces vale la pena esperar un instante a que se liberen. Pura.
 */
export function soloFrenanPosteriores(miReserva: number | string, reservas: ReservaRegistrada[], liberadas: Iterable<number | string>, ahora: Date): boolean {
  return !ganaLaReserva(miReserva, reservas, liberadas, ahora) && ganaLaReserva(miReserva, reservas.filter((r) => Number(r.id) < Number(miReserva)), liberadas, ahora);
}

export function ganaLaReserva(
  miReserva: number | string,
  reservas: ReservaRegistrada[],
  liberadas: Iterable<number | string>,
  ahora: Date
): boolean {
  const libres = new Set([...liberadas].map((x) => String(x)));
  return !reservas.some((r) => {
    if (String(r.id) === String(miReserva) || libres.has(String(r.id))) return false;
    const t = r.at ? new Date(r.at).getTime() : NaN;
    if (!Number.isFinite(t)) return true; // sin fecha legible: ante la duda, frena
    // Un reloj de la base apenas adelantado cuenta como reciente.
    return ahora.getTime() - t < ESPERA_ENTRE_REAPERTURAS_MS;
  });
}

// ---------------------------------------------------------------------
// Envíos sin confirmar (25/12)

/** Hasta cuándo se avisa de un envío que quedó sin confirmar. */
export const HORAS_SIN_CONFIRMAR = 24;

export interface FilaDelRegistro {
  id: number | string;
  at: string | null;
  action: string;
  after: { plantilla?: string; reserva?: number | string } | null;
}

export interface EnvioSinConfirmar {
  at: string;
  plantilla: string;
}

/**
 * Lo que quedó en duda, leído del registro: una reserva que no se liberó ni tiene después un sí de Meta. No se guarda un
 * mensaje en el chat, porque taparía a quien está esperando. `enCurso`: hay una de menos de un minuto, que todavía puede
 * estar saliendo. `confirmada`: la reserva del último mensaje guardado (por si faltara su fila en el registro). Pura.
 */
export function enviosSinConfirmar(filas: readonly FilaDelRegistro[], confirmada: number | null, ahora: Date): { sinConfirmar: EnvioSinConfirmar | null; enCurso: boolean } {
  const liberadas = new Set(filas.filter((f) => f.action === ACCION_LIBERADA).map((f) => String(f.after?.reserva)));
  const ultimoSi = Math.max(confirmada ?? 0, ...filas.filter((f) => f.action === ACCION_ENVIADA).map((f) => Number(f.after?.reserva ?? f.id) || 0));
  const abiertas = filas
    .filter((f) => f.action === ACCION_RESERVA && !liberadas.has(String(f.id)) && Number(f.id) > ultimoSi)
    .map((f) => ({ id: Number(f.id), at: f.at ?? "", edad: ahora.getTime() - Date.parse(f.at ?? ""), plantilla: f.after?.plantilla ?? "" }))
    .filter((f) => f.edad < HORAS_SIN_CONFIRMAR * HORA_MS)
    .sort((a, b) => b.id - a.id);
  const vieja = abiertas.find((f) => f.edad >= ESPERA_ENTRE_REAPERTURAS_MS);
  return { sinConfirmar: vieja ? { at: vieja.at, plantilla: vieja.plantilla } : null, enCurso: abiertas.some((f) => f.edad < ESPERA_ENTRE_REAPERTURAS_MS) };
}

/** El mismo aviso en el chat, en la ficha y después de un envío dudoso. Pura. */
export function avisoSinConfirmar(at: string | Date, ahora: Date): string {
  const en = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", ...o });
  const cuando = new Date(at);
  const dia = (d: Date) => en(d, { year: "numeric", month: "2-digit", day: "2-digit" });
  const hora = en(cuando, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `El saludo de ${dia(cuando) === dia(ahora) ? "" : "ayer a "}las ${hora} quedó sin confirmar. Si no le llegó, mandalo de nuevo.`;
}

/** Por qué no salió y qué hacer, sin códigos ni la respuesta de Meta (eso queda en el registro del servidor). */
export const TEXTO_NO_SALIO: Record<Exclude<SendFailureKind, "incierto">, string> = {
  contacto: "No salió: WhatsApp no le puede entregar a este número. Fijate si el teléfono está bien o llamalo.",
  plantilla: "No salió: Meta no aceptó esta plantilla. Elegí otra o revisala en Plantillas.",
  cuenta: "No salió: Meta frenó la línea o la cuenta. Revisá la línea en Configuración antes de volver a probar.",
  transitorio: "No salió por una falla momentánea de Meta. Probá de nuevo en unos minutos.",
  desconocido: "No salió: Meta no aceptó el envío. Probá con otra plantilla.",
};
/** El límite por spam es de la línea: con otra plantilla tampoco sale. */
export const TEXTO_FRENO_SPAM = "No salió: Meta limitó esta línea por spam (131048). Sus campañas se pausan solas. Probá de nuevo mañana, no con otra plantilla.";
