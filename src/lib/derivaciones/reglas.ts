/**
 * Reglas de derivación, resultado y cobro (plano 05, secciones 3.2 a 3.5). Puras: sin base ni red, sirven igual en
 * el servidor y en el navegador. No escriben nada: dicen qué corresponde hacer.
 */
import { esMotivoNoAvance, type FuenteResultado, type MotivoNoAvance, type ResultadoPosterior } from "@/lib/captacion/reglas";
import { inicioDelDiaAR } from "@/lib/hora-ar";
import type { SlugPerfil } from "@/lib/marca";
import type {
  Cargo, CodigoError, Comprador, DatosDeshacer, DatosImporte, DatosReasignar, DatosResultado, Derivacion, Estado, Informo, Moneda, MotivoReasignar, ImporteConMoneda, PorMoneda, SegundoAviso,
} from "./tipos";

// ---------------------------------------------------------------------
// Estados y valores viejos (3.2)
// ---------------------------------------------------------------------

export const ESTADOS = ["sin_actualizacion", "recibido", "en_gestion", "cerrado", "perdido"] as const satisfies readonly Estado[];
export const ESTADO_LABEL: Record<Estado, string> = {
  sin_actualizacion: "Sin actualización",
  recibido: "Recibido",
  en_gestion: "En gestión",
  cerrado: "Cerrado",
  perdido: "Perdido",
};
export const MOTIVOS_REASIGNAR = ["no_acepto", "no_respondio", "por_error", "otro"] as const satisfies readonly MotivoReasignar[];

const esEstado = (v: unknown): v is Estado => (ESTADOS as readonly unknown[]).includes(v);
const esMotivoReasignar = (v: unknown): v is MotivoReasignar => (MOTIVOS_REASIGNAR as readonly unknown[]).includes(v);

/** Lo que se escribe en `opportunities.post_derivation_state`. */
export const VIEJO_DE_ESTADO: Record<Estado, ResultadoPosterior | null> = {
  sin_actualizacion: null,
  recibido: "contacto_previsto",
  en_gestion: "contactado_por_profesional",
  cerrado: "operacion_concretada",
  perdido: "no_avanzo",
};

// No es la inversa de la tabla de arriba: «contacto_previsto» venía puesto en el formulario viejo y no prueba que
// lo hayan recibido.
const ESTADO_DE_VIEJO: Record<ResultadoPosterior, Estado> = {
  pendiente_actualizacion: "sin_actualizacion",
  contacto_previsto: "sin_actualizacion",
  contactado_por_profesional: "en_gestion",
  avanzo: "en_gestion",
  necesita_nueva_gestion: "en_gestion",
  operacion_concretada: "cerrado",
  no_avanzo: "perdido",
};

/** Cómo se lee un valor viejo. `null` si no se reconoce: no se adivina un estado. */
export function estadoDeViejo(valor: string | null | undefined): Estado | null {
  if (!valor) return "sin_actualizacion";
  return Object.hasOwn(ESTADO_DE_VIEJO, valor) ? ESTADO_DE_VIEJO[valor as ResultadoPosterior] : null;
}

/** «Necesita nueva gestión» sigue pidiendo una acción mientras sea el valor de origen de la fila. */
export function pideAccionDe(estadoOrigen: string | null | undefined, motivoOrigen: string | null | undefined): Derivacion["pideAccion"] {
  return estadoOrigen === "necesita_nueva_gestion" ? { motivo: motivoOrigen || null } : null;
}

export function etiquetaEstado(d: Pick<Derivacion, "estado" | "pideAccion">): string {
  return d.estado === "en_gestion" && d.pideAccion ? "En gestión · Necesita que hagas algo" : ESTADO_LABEL[d.estado];
}

export const FUENTE_DE_INFORMO: Record<Informo, FuenteResultado> = { comprador: "profesional", vos: "operador", cliente: "prospecto" };
const INFORMO_DE_FUENTE: Record<FuenteResultado, Informo> = { profesional: "comprador", operador: "vos", prospecto: "cliente" };

export function informoDeFuente(fuente: string | null | undefined): Informo | null {
  return fuente && Object.hasOwn(INFORMO_DE_FUENTE, fuente) ? INFORMO_DE_FUENTE[fuente as FuenteResultado] : null;
}

/** Hoy en Argentina, AAAA-MM-DD. No se usa el de `agenda-vista`: arrastra el cliente de la base al navegador. */
const hoyAR = (ahora: Date) => inicioDelDiaAR(ahora).toISOString().slice(0, 10);

/**
 * `post_derivation_at` de un día: su mediodía en Argentina o, si todavía no llegó, este momento (así lo cargado a
 * las 9 cuenta hoy). `null` si el día no es válido o es futuro.
 */
export function momentoDelResultado(ocurridoEl: string, ahora: Date): string | null {
  const mediodia = new Date(/^\d{4}-\d{2}-\d{2}$/.test(ocurridoEl) ? `${ocurridoEl}T15:00:00Z` : Number.NaN);
  // La ida y vuelta descarta días que no existen (30 de febrero), que `Date` corre al mes siguiente.
  if (Number.isNaN(mediodia.getTime()) || mediodia.toISOString().slice(0, 10) !== ocurridoEl || ocurridoEl > hoyAR(ahora)) return null;
  // «0002-12-14» es un año a medio escribir.
  if (ocurridoEl < "2000") return null;
  return new Date(Math.min(mediodia.getTime(), ahora.getTime())).toISOString();
}

// ---------------------------------------------------------------------
// Plata: siempre en centavos enteros y por moneda
// ---------------------------------------------------------------------

/** Centavos enteros, de un número o del texto que devuelve la base («150000.10»; no de lo que se escribe a mano). `null` si no es un importe o trae más de dos decimales (no se redondea plata ajena). */
export function aCentavos(importe: unknown): number | null {
  const n = typeof importe === "string" && /^-?\d+(\.\d+)?$/.test(importe) ? Number(importe) : importe;
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  const centavos = Math.round(n * 100);
  return Number.isSafeInteger(centavos) && centavos / 100 === n ? centavos : null;
}

/** Un importe que se puede cobrar: más que cero y con dos decimales como máximo. */
const importeValido = (v: unknown): v is number => typeof v === "number" && (aCentavos(v) ?? 0) > 0;

const cobrosVivos = (cargo: Pick<Cargo, "cobros"> | null) => (cargo?.cobros ?? []).filter((c) => !c.anulado);

/** Lo cobrado de un cargo, en centavos. `null` si algún importe no se puede leer. */
export function cobradoDeCargo(cargo: Pick<Cargo, "cobros">): number | null {
  let total = 0;
  for (const cobro of cobrosVivos(cargo)) {
    const centavos = aCentavos(cobro.importe);
    if (centavos === null) return null;
    total += centavos;
  }
  return total;
}

/** Lo que falta cobrar de un cargo, en centavos. `null` si falta el importe; un cargo anulado no debe nada. */
export function saldoDeCargo(cargo: Pick<Cargo, "importe" | "anulado" | "cobros">): number | null {
  if (cargo.anulado) return 0;
  const importe = aCentavos(cargo.importe);
  const cobrado = cobradoDeCargo(cargo);
  return importe === null || cobrado === null ? null : importe - cobrado;
}

/**
 * Saldo por moneda, en centavos: pesos y dólares nunca se suman. Un cargo sin importe cargado no suma. Si un importe
 * no se puede leer devuelve `null`, no un total incompleto.
 */
export function saldoPorMoneda(cargos: readonly Pick<Cargo, "importe" | "moneda" | "anulado" | "cobros">[]): PorMoneda | null {
  const total: PorMoneda = { ARS: 0, USD: 0 };
  for (const cargo of cargos) {
    if (cargo.anulado || cargo.importe === null) continue;
    const saldo = saldoDeCargo(cargo);
    if (saldo === null) return null;
    total[cargo.moneda] += saldo;
  }
  return total;
}

// ---------------------------------------------------------------------
// Qué se permite, y en qué orden se mira (3.4)
// ---------------------------------------------------------------------

export interface Rechazo { tipo: "rechazo"; codigo: CodigoError; error: string }
/** Ya está hecho (la misma `clave`, o una pestaña vieja que repite lo guardado): se devuelve el caso como está, sin escribir. */
export interface Repetido { tipo: "repetido" }

/** Lo que trae todo pedido de cambio. Sin versión (el asistente) vale como la última. */
export interface Intento { yaHecho: boolean; version?: number }

const rechazo = (codigo: CodigoError, error: string): Rechazo => ({ tipo: "rechazo", codigo, error });
const CAMBIO_RECIEN = "Esto cambió recién. Así está ahora.";
const TIENE_COBROS = "Este cierre ya tiene cobros anotados. Primero anulá esos cobros y después corregí el resultado.";
const versionVieja = (actual: Pick<Derivacion, "version">, i: Intento) => i.version !== undefined && i.version !== actual.version;

type Caso = Pick<Derivacion, "version" | "vigente" | "estado" | "ocurridoEl" | "informadoPor" | "evidencia" | "motivoPerdida" | "nota" | "importePactado" | "moneda" | "cargo">;

/** `momento` es el `post_derivation_at` nuevo; viene solo cuando la fecha cambia. */
export interface FechaResultado { ocurridoEl: string; momento: string }

export interface CambioResultado {
  tipo: "cambio";
  desde: Estado;
  estado: Estado;
  /** `null`: la fecha no se toca. «vaciar»: el caso vuelve a quedar sin resultado. */
  fecha: FechaResultado | "vaciar" | null;
  informadoPor: Informo | null;
  evidencia: string | null;
  motivoPerdida: MotivoNoAvance | null;
  nota: string | null;
  /**
   * Un cargo sin importe queda en «Falta el importe». «corregir»: el caso ya tenía un cargo vivo sin estar cerrado
   * («Para revisar») y se cierra con otro importe.
   */
  cargo: { accion: "crear" | "reactivar" | "corregir"; importe: number | null; moneda: Moneda } | { accion: "anular"; motivo: string } | null;
  /** Motivo con el que se cancelan la llamada abierta y sus mensajes; `null` si siguen. */
  suspenderLlamada: "Caso cerrado" | "Caso perdido" | null;
}

export interface AvisoRepetido extends SegundoAviso {
  tipo: "segundo_aviso";
  /**
   * Lo que corrige quien está mirando el cierre (mandó la versión actual). Con versión vieja o sin versión queda
   * vacío y el aviso va solo al historial: un segundo mensaje no pisa la fecha ni la evidencia del cierre.
   */
  correccion: { fecha?: FechaResultado; informadoPor?: Informo; evidencia?: string | null; nota?: string | null };
}

function texto(v: unknown): string | null {
  return typeof v === "string" ? v.trim().slice(0, 1000) || null : null;
}

const FECHA_MALA = "Revisá la fecha: tiene que ser un día que ya pasó, u hoy.";
const IMPORTE_MALO = "El importe tiene que ser mayor que cero y con dos decimales como máximo.";
const esMoneda = (v: unknown): v is Moneda => v === "ARS" || v === "USD";

/** El importe que escribió él, con su moneda; `null` si no mandó ninguno. Sin moneda no se adivina cuál es. */
function importeEscrito(pedido: DatosResultado): ImporteConMoneda | null | Rechazo {
  if (pedido.importe == null) return null;
  if (!importeValido(pedido.importe)) return rechazo("datos", IMPORTE_MALO);
  return esMoneda(pedido.moneda) ? { importe: pedido.importe, moneda: pedido.moneda } : rechazo("datos", "Indicá si el importe es en pesos o en dólares.");
}

function segundoAviso(actual: Caso, pedido: DatosResultado, intento: Intento, ahora: Date): AvisoRepetido | Rechazo {
  const { cargo } = actual;
  const registrado = cargo && !cargo.anulado && cargo.importe !== null ? { importe: cargo.importe, moneda: cargo.moneda } : null;
  const avisado = importeEscrito(pedido);
  if (avisado && "tipo" in avisado) return avisado;
  const aviso: AvisoRepetido = {
    tipo: "segundo_aviso",
    cerradoEl: actual.ocurridoEl,
    registrado,
    avisado: avisado?.importe === registrado?.importe && avisado?.moneda === registrado?.moneda ? null : avisado,
    correccion: {},
  };
  if (intento.version !== actual.version) return aviso;
  if (pedido.ocurridoEl != null && pedido.ocurridoEl !== actual.ocurridoEl) {
    const momento = momentoDelResultado(pedido.ocurridoEl, ahora);
    if (!momento) return rechazo("datos", FECHA_MALA);
    aviso.correccion.fecha = { ocurridoEl: pedido.ocurridoEl, momento };
  }
  if (pedido.informadoPor && pedido.informadoPor !== actual.informadoPor) aviso.correccion.informadoPor = pedido.informadoPor;
  if (pedido.evidencia !== undefined && texto(pedido.evidencia) !== actual.evidencia) aviso.correccion.evidencia = texto(pedido.evidencia);
  if (pedido.nota !== undefined && texto(pedido.nota) !== actual.nota) aviso.correccion.nota = texto(pedido.nota);
  return aviso;
}

/** Regla 5: con cobros anotados, el importe no baja de lo cobrado y la moneda no cambia. */
function frenoPorCobros(cargo: Cargo | null, importe: number | null, moneda: Moneda): Rechazo | null {
  if (!cargo || !cobrosVivos(cargo).length) return null;
  if (moneda !== cargo.moneda) return rechazo("tiene_cobros", "Ya hay cobros en la otra moneda. Primero anulá esos cobros.");
  const cobrado = cobradoDeCargo(cargo);
  if (cobrado === null) return rechazo("error", "No se pudo leer lo ya cobrado. Probá de nuevo.");
  return importe !== null && aCentavos(importe)! < cobrado ? rechazo("tiene_cobros", "El importe no puede ser menor que lo ya cobrado.") : null;
}

/**
 * El cargo de un caso que se cierra. Vale lo que él escribió, en la moneda que eligió. Si no escribió nada, lo último
 * que tuvo el cargo, en su moneda, y si no lo pactado: reactivarlo no deshace una corrección anterior.
 */
function cargoAlCerrar(actual: Caso, pedido: DatosResultado): CambioResultado["cargo"] | Rechazo {
  const { cargo } = actual;
  const escrito = importeEscrito(pedido);
  if (escrito && "tipo" in escrito) return escrito;

  const vivo = cargo !== null && !cargo.anulado;
  // Un cargo vivo o con cobros no pierde su importe ni su moneda por un «todavía no se sabe».
  const atado = vivo || cobrosVivos(cargo).length > 0;
  let final: { importe: number | null; moneda: Moneda };
  if (escrito) final = escrito;
  else if (pedido.importe === null) final = cargo && atado ? { importe: cargo.importe, moneda: cargo.moneda } : { importe: null, moneda: actual.moneda };
  else if (cargo && importeValido(cargo.importe)) final = { importe: cargo.importe, moneda: cargo.moneda };
  // Lo pactado en pesos no completa un cargo ya cobrado en dólares.
  else if (cargo && cobrosVivos(cargo).length && cargo.moneda !== actual.moneda) final = { importe: null, moneda: cargo.moneda };
  else final = { importe: importeValido(actual.importePactado) ? actual.importePactado : null, moneda: actual.moneda };

  const freno = frenoPorCobros(cargo, final.importe, final.moneda);
  if (freno) return freno;
  if (!cargo) return { accion: "crear", ...final };
  if (cargo.anulado) return { accion: "reactivar", ...final };
  return final.importe === cargo.importe && (final.importe === null || final.moneda === cargo.moneda) ? null : { accion: "corregir", ...final };
}

/** ¿El pedido trae algo distinto de lo guardado, además del estado? */
function traeCambios(actual: Caso, p: DatosResultado): boolean {
  return (
    (p.ocurridoEl != null && p.ocurridoEl !== actual.ocurridoEl) ||
    (p.informadoPor !== undefined && p.informadoPor !== actual.informadoPor) ||
    (p.evidencia !== undefined && texto(p.evidencia) !== actual.evidencia) ||
    (p.nota !== undefined && texto(p.nota) !== actual.nota) ||
    (p.motivo !== undefined && p.motivo !== actual.motivoPerdida)
  );
}

/**
 * Qué hacer con un resultado. El orden importa: primero la misma clave; después el segundo aviso de un cierre, sin
 * rechazar por versión; recién ahí, la versión vieja: con otro estado u otros datos se rechaza, y si repite lo que ya
 * está no hace nada.
 */
export function decidirResultado(actual: Caso, pedido: DatosResultado, intento: Intento, ahora: Date): Repetido | AvisoRepetido | Rechazo | CambioResultado {
  if (intento.yaHecho) return { tipo: "repetido" };
  if (!esEstado(pedido.estado)) return rechazo("datos", "Ese resultado no existe.");
  // Una derivación reemplazada o deshecha ya no se toca, tampoco como segundo aviso.
  if (!actual.vigente) return rechazo("cambio_recien", CAMBIO_RECIEN);
  if (pedido.informadoPor !== undefined && !Object.hasOwn(FUENTE_DE_INFORMO, pedido.informadoPor)) return rechazo("datos", "Indicá quién lo informó.");
  if (pedido.estado === "cerrado" && actual.estado === "cerrado") return segundoAviso(actual, pedido, intento, ahora);

  const cambia = pedido.estado !== actual.estado;
  if (versionVieja(actual, intento)) return cambia || traeCambios(actual, pedido) ? rechazo("cambio_recien", CAMBIO_RECIEN) : { tipo: "repetido" };
  if (cambia && pedido.estado !== "cerrado" && cobrosVivos(actual.cargo).length) return rechazo("tiene_cobros", TIENE_COBROS);

  let motivoPerdida: MotivoNoAvance | null = null;
  if (pedido.estado === "perdido") {
    const motivo = pedido.motivo ?? (cambia ? undefined : actual.motivoPerdida);
    if (!esMotivoNoAvance(motivo)) return rechazo("datos", "Elegí por qué se perdió.");
    motivoPerdida = motivo;
  }

  let fecha: CambioResultado["fecha"] = null;
  if (pedido.estado === "sin_actualizacion") {
    fecha = cambia ? "vaciar" : null;
  } else if (cambia || (pedido.ocurridoEl != null && pedido.ocurridoEl !== actual.ocurridoEl)) {
    const ocurridoEl = pedido.ocurridoEl ?? hoyAR(ahora);
    const momento = momentoDelResultado(ocurridoEl, ahora);
    if (!momento) return rechazo("datos", FECHA_MALA);
    fecha = { ocurridoEl, momento };
  }

  let cargo: CambioResultado["cargo"] = null;
  if (pedido.estado === "cerrado") {
    const alCerrar = cargoAlCerrar(actual, pedido);
    if (alCerrar && "tipo" in alCerrar) return alCerrar;
    cargo = alCerrar;
  } else if (cambia && actual.cargo && !actual.cargo.anulado) {
    cargo = { accion: "anular", motivo: `Se corrigió el resultado: ${ESTADO_LABEL[pedido.estado]}` };
  }

  // Al cambiar de estado, lo que decía el anterior queda en el historial y no se arrastra al nuevo.
  const conserva = <T,>(nuevo: T | undefined, previo: T, vacio: T): T => (nuevo !== undefined ? nuevo : cambia ? vacio : previo);
  return {
    tipo: "cambio",
    desde: actual.estado,
    estado: pedido.estado,
    fecha,
    informadoPor: pedido.estado === "sin_actualizacion" ? null : conserva<Informo | null>(pedido.informadoPor, actual.informadoPor, "vos"),
    evidencia: conserva(pedido.evidencia === undefined ? undefined : texto(pedido.evidencia), actual.evidencia, null),
    motivoPerdida,
    nota: conserva(pedido.nota === undefined ? undefined : texto(pedido.nota), actual.nota, null),
    cargo,
    suspenderLlamada: pedido.estado === "cerrado" ? "Caso cerrado" : pedido.estado === "perdido" ? "Caso perdido" : null,
  };
}

/** Lo que cada cambio deja en el historial: antes, después, quién informó, en qué se apoya y cuándo pasó. */
export function detalleHistorial(actual: Pick<Derivacion, "ocurridoEl">, cambio: CambioResultado) {
  return {
    antes: cambio.desde,
    despues: cambio.estado,
    informado_por: cambio.informadoPor,
    evidencia: cambio.evidencia,
    ocurrido_el: cambio.fecha === "vaciar" ? null : (cambio.fecha?.ocurridoEl ?? actual.ocurridoEl),
  };
}

/** Lo común a deshacer, reasignar y corregir el importe, en el mismo orden que el resultado. */
function frenoComun(actual: Pick<Derivacion, "vigente" | "version">, intento: Intento): Repetido | Rechazo | null {
  if (intento.yaHecho) return { tipo: "repetido" };
  return !actual.vigente || versionVieja(actual, intento) ? rechazo("cambio_recien", CAMBIO_RECIEN) : null;
}

/** Deshacer una derivación: si estaba cerrada anula el cargo, y con cobros no deja. */
export function decidirDeshacer(actual: Caso, pedido: DatosDeshacer, intento: Intento): Repetido | Rechazo | { tipo: "cambio"; motivo: MotivoReasignar; anularCargo: string | null } {
  const freno = frenoComun(actual, intento);
  if (freno) return freno;
  if (cobrosVivos(actual.cargo).length) return rechazo("tiene_cobros", "Este cierre ya tiene cobros anotados. Primero anulá esos cobros y después deshacé la derivación.");
  if (!esMotivoReasignar(pedido.motivo)) return rechazo("datos", "Elegí por qué la deshacés.");
  return { tipo: "cambio", motivo: pedido.motivo, anularCargo: actual.cargo && !actual.cargo.anulado ? "Se deshizo la derivación" : null };
}

/** Pasarle el caso a otro. Cerrado no se puede: primero se corrige el resultado. */
export function decidirReasignar(actual: Caso, pedido: Pick<DatosReasignar, "motivo">, intento: Intento): Repetido | Rechazo | { tipo: "cambio"; motivo: MotivoReasignar; anularCargo: string | null } {
  const freno = frenoComun(actual, intento);
  if (freno) return freno;
  if (actual.estado === "cerrado") return rechazo("ya_cerrado", "Este caso está cerrado. Primero corregí el resultado y después pasáselo a otro.");
  // Un cargo con cobros sin cierre es una diferencia a revisar: no se deja atrás en la derivación vieja.
  if (cobrosVivos(actual.cargo).length) return rechazo("tiene_cobros", "Este caso tiene cobros anotados. Primero anulá esos cobros y después pasáselo a otro.");
  if (!esMotivoReasignar(pedido.motivo)) return rechazo("datos", "Elegí por qué se lo pasás a otro.");
  // Sin anularlo, el cargo viejo ocuparía el único lugar del caso y el nuevo cierre no podría crear el suyo.
  return { tipo: "cambio", motivo: pedido.motivo, anularCargo: actual.cargo && !actual.cargo.anulado ? "Se le pasó el caso a otro" : null };
}

/** Cargar o corregir el importe de un cierre: no baja de lo cobrado y, con cobros, no cambia de moneda. */
export function decidirImporte(
  actual: Caso, pedido: DatosImporte, intento: Intento,
): Repetido | Rechazo | { tipo: "cambio"; accion: "crear" | "reactivar" | "corregir"; importe: number; moneda: Moneda } {
  const freno = frenoComun(actual, intento);
  if (freno) return freno;
  if (actual.estado !== "cerrado") return rechazo("datos", "El importe a cobrar se carga cuando el caso está cerrado.");
  if (!importeValido(pedido.importe) || !esMoneda(pedido.moneda)) return rechazo("datos", IMPORTE_MALO);
  const { cargo } = actual;
  const porCobros = frenoPorCobros(cargo, pedido.importe, pedido.moneda);
  if (porCobros) return porCobros;
  return { tipo: "cambio", accion: !cargo ? "crear" : cargo.anulado ? "reactivar" : "corregir", importe: pedido.importe, moneda: pedido.moneda };
}

// ---------------------------------------------------------------------
// Compradores
// ---------------------------------------------------------------------

/** Los que se muestran al derivar: del negocio y sin archivar, por nombre; los no disponibles, al final. */
export function compradoresParaDerivar(compradores: readonly Comprador[], perfil: SlugPerfil): Comprador[] {
  return compradores
    .filter((c) => c.perfil === perfil && !c.archivado)
    .sort((a, b) => Number(b.disponible) - Number(a.disponible) || a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));
}

/** Por qué no se le puede derivar a este comprador, o `null` si se puede. */
export function frenoDeComprador(comprador: Pick<Comprador, "perfil" | "archivado" | "disponible">, perfil: SlugPerfil): Rechazo | null {
  if (comprador.perfil !== perfil) return rechazo("otro_negocio", "Ese comprador es de otro negocio.");
  if (comprador.archivado) return rechazo("datos", "Ese comprador está archivado.");
  return comprador.disponible ? null : rechazo("datos", "Ese comprador no está disponible ahora.");
}
