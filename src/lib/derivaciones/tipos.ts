/**
 * Contratos de derivación, resultado y cobro (plano 05, sección 3.10). Solo tipos: la ficha, Compradores y
 * Derivaciones trabajan con lo mismo que el servidor. Fechas en ISO; los días sueltos (`ocurridoEl`, `pagadoEl`,
 * `devengadoEl`), AAAA-MM-DD de Argentina. `null` es «no se pudo leer» en una cifra y «sin cargar» en un dato.
 *
 * Unidades: solo `PorMoneda` va en centavos. Los importes sueltos (`importe`, `importePactado`, `Cargo.saldo`) van
 * en pesos o dólares, con dos decimales como máximo, igual que en la base y en los pedidos. Para sumar o restar se
 * pasan por `aCentavos` (`reglas.ts`).
 */
import type { SlugPerfil } from "@/lib/marca";
import type { ClavePeriodoResultado } from "@/lib/resultados";

export type Moneda = "ARS" | "USD";
export type Estado = "sin_actualizacion" | "recibido" | "en_gestion" | "cerrado" | "perdido";
export type Canal = "whatsapp" | "telefono" | "email" | "en_persona" | "otro";
export type Informo = "comprador" | "vos" | "cliente";
export type MotivoReasignar = "no_acepto" | "no_respondio" | "por_error" | "otro";
/** En centavos. */
export type PorMoneda = Record<Moneda, number>;

export interface Comprador {
  id: string; perfil: SlugPerfil; nombre: string; contacto: string | null; telefono: string | null; email: string | null;
  zonas: string[]; acepta: string | null; disponible: boolean; disponibleNota: string | null;
  importe: number | null; moneda: Moneda; acuerdoNota: string | null;
  archivado: { en: string; motivo: string | null } | null;
  numeros: { entregados: number; aceptados: number; rechazados: number; cerrados: number; perdidos: number; saldo: PorMoneda } | null;
}
export interface Cobro { id: string; importe: number; pagadoEl: string; medio: string | null; nota: string | null; anulado: { en: string; motivo: string } | null }
export interface Cargo { id: string; importe: number | null; moneda: Moneda; devengadoEl: string; anulado: { en: string; motivo: string } | null; cobros: Cobro[]; saldo: number | null }
export interface Derivacion {
  id: string; perfil: SlugPerfil; oportunidadId: string; contactId: string; persona: string; version: number; vigente: boolean;
  destino: "comprador" | "personal"; compradorId: string | null; destinatario: string; canal: Canal | null; enviadoAt: string;
  importePactado: number | null; moneda: Moneda;
  estado: Estado; ocurridoEl: string | null; informadoPor: Informo | null; evidencia: string | null; motivoPerdida: string | null; nota: string | null;
  /** «Necesita que hagas algo». */
  pideAccion: { motivo: string | null } | null;
  cierre: { tipo: MotivoReasignar; nota: string | null } | null;
  cargo: Cargo | null;
}
export interface Totales {
  derivados: number; cerrados: number; perdidos: number; sinNovedades: number;
  /** Del período. */
  devengado: PorMoneda; cobrado: PorMoneda;
  /** De hoy, sin período. */
  faltaCobrarHoy: PorMoneda;
}

/** Toda respuesta: 200 con su cuerpo, o un error de esta forma. */
export type CodigoError = "datos" | "otro_negocio" | "no_existe" | "cambio_recien" | "tiene_cobros" | "ya_cerrado" | "otra_moneda" | "falta_importe" | "falta_activar" | "error";
export interface Fallo { error: string; codigo: CodigoError; actual?: Derivacion }

// ---------------------------------------------------------------------
// Pedidos y respuestas de las rutas
// ---------------------------------------------------------------------

/** GET /api/compradores */
export interface RespuestaCompradores { perfil: SlugPerfil; compradores: Comprador[] }

type DatosComprador = Pick<Comprador, "contacto" | "email" | "zonas" | "acepta" | "disponible" | "disponibleNota" | "importe" | "moneda" | "acuerdoNota">;
/** POST /api/compradores */
export type PedidoAltaComprador = { perfil: SlugPerfil; clave: string; nombre: string; telefono: string } & Partial<DatosComprador>;
/** PATCH /api/compradores/[id] */
export type PedidoCambioComprador =
  | ({ perfil: SlugPerfil; accion?: undefined } & Partial<DatosComprador & Pick<Comprador, "nombre" | "telefono">>)
  | { perfil: SlugPerfil; accion: "archivar" | "recuperar"; motivo: string; confirmarSaldo?: boolean };
export interface RespuestaComprador { comprador: Comprador }

/** GET /api/derivaciones. Con `oportunidad`, la vigente y las anteriores. */
export interface RespuestaDerivaciones { perfil: SlugPerfil; filas: Derivacion[]; total: number; pagina: number; paginas: number; totales: Totales | null }

interface DatosDerivar {
  destino: Derivacion["destino"]; compradorId?: string; canal: Canal | null;
  /** Solo los nombres de los datos que viajaron, nunca su contenido. */
  camposCompartidos: string[];
  importe?: number | null; moneda?: Moneda; recordar?: boolean;
}
/** POST /api/derivaciones */
export interface PedidoDerivar extends DatosDerivar { perfil: SlugPerfil; clave: string; oportunidadId: string }
export interface RespuestaDerivar { derivacion: Derivacion; repetido: boolean; llamada: "sigue" | "cancelada" | "no_habia" }

/**
 * `ocurridoEl` va solo si él eligió la fecha: al cerrar, sin ella vale hoy; en un caso ya cerrado, mandarla la corrige.
 * `importe` va siempre con su `moneda`; sin mandarlo vale el último del cargo y, si no hay, el pactado; `null` es «todavía no se sabe».
 */
export interface DatosResultado { estado: Estado; ocurridoEl?: string; informadoPor?: Informo; evidencia?: string | null; motivo?: string; nota?: string | null; importe?: number | null; moneda?: Moneda }
export interface DatosReasignar extends DatosDerivar { motivo: MotivoReasignar; nota?: string }
export interface DatosDeshacer { motivo: MotivoReasignar }
export interface DatosImporte { importe: number; moneda: Moneda }

/** PATCH /api/derivaciones/[id] */
export type PedidoCambioDerivacion = { perfil: SlugPerfil; clave: string; version: number } & (
  | ({ accion: "resultado" } & DatosResultado)
  | ({ accion: "reasignar" } & DatosReasignar)
  | ({ accion: "deshacer" } & DatosDeshacer)
  | ({ accion: "importe" } & DatosImporte)
);
export interface ImporteConMoneda { importe: number; moneda: Moneda }
/** `registrado`: lo que ya estaba (`null` si falta el importe). `avisado`: lo que dice este aviso, solo si es distinto: hay que preguntar cuál vale. */
export interface SegundoAviso { cerradoEl: string | null; registrado: ImporteConMoneda | null; avisado: ImporteConMoneda | null }
export interface RespuestaCambioDerivacion { derivacion: Derivacion; repetido: boolean; segundoAviso?: SegundoAviso }

/** POST /api/cobros */
export interface PedidoCobro { perfil: SlugPerfil; clave: string; cargoId: string; importe: number; pagadoEl: string; medio?: string; nota?: string }
export interface RespuestaCobro { cargo: Cargo; repetido: boolean }
/** PATCH /api/cobros/[id] */
export interface PedidoAnularCobro { perfil: SlugPerfil; accion: "anular"; motivo: string }
export interface RespuestaAnularCobro { cargo: Cargo }

// ---------------------------------------------------------------------
// Lecturas en el servidor: las escribe 5A con estas firmas
// ---------------------------------------------------------------------

export type Lectura<T> = { ok: true; datos: T } | { ok: false; motivo: "falta_activar" | "error" };

export interface FiltrosDerivaciones {
  estado?: Estado; compradorId?: string; periodo?: ClavePeriodoResultado; conSaldo?: boolean; pideAccion?: boolean; pagina?: number;
}
export interface DerivacionesDeOportunidad { vigente: Derivacion | null; anteriores: Derivacion[]; estudioAnotado: string | null }

/** `compradores-servidor.ts` */
export type LeerCompradores = (perfil: SlugPerfil, opciones?: { archivados?: boolean }) => Promise<Lectura<Comprador[]>>;
/** `lectura.ts` */
export type LeerDerivaciones = (perfil: SlugPerfil, filtros: FiltrosDerivaciones) => Promise<Lectura<{ filas: Derivacion[]; total: number }>>;
export type LeerDeOportunidad = (perfil: SlugPerfil, oportunidadId: string) => Promise<Lectura<DerivacionesDeOportunidad>>;
export type LeerTotales = (perfil: SlugPerfil, periodo: ClavePeriodoResultado) => Promise<Lectura<Totales>>;
export type SaldoDeHoy = (perfil: SlugPerfil, compradorId?: string) => Promise<Lectura<PorMoneda>>;
