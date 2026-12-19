/**
 * Centro de trabajo de /perfiles (19/12, rescate de la rama de Codex) · funciones puras.
 *
 * Tres vistas: «Mi trabajo» (las tarjetas de cada negocio), «Con IA» (buscar en la memoria y en el mapa
 * del código de Graphify, y seguir con Jarvis, Claude o la Oficina) y «Empresa» (lo que hicieron solos
 * los agentes de la empresa). Rubros separados: la búsqueda y la actividad siempre piden UN negocio;
 * nunca se mezclan los cuatro. Buscar es solo lectura: no llama a ningún modelo ni gasta créditos.
 */
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import { pareceSecreto } from "@/lib/cerebro/conocimiento";
import type { PiezaBitacora } from "@/lib/cerebro/nucleo/bitacora";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { tieneClaves } from "@/lib/seguridad/claves";

export const VISTAS_CENTRAL = { manual: "Mi trabajo", asistido: "Con IA", empresa: "Empresa" } as const;
export type VistaCentral = keyof typeof VISTAS_CENTRAL;

const HASH_DE_VISTA: Record<VistaCentral, string> = { manual: "", asistido: "#central", empresa: "#empresa" };

/** Vista que pide la dirección (`/perfiles#central`, `/perfiles#empresa`); cualquier otra cosa es «Mi trabajo». */
export function vistaDeHash(hash: string): VistaCentral {
  return hash === HASH_DE_VISTA.empresa ? "empresa" : hash === HASH_DE_VISTA.asistido ? "asistido" : "manual";
}

export const hashDeVista = (vista: VistaCentral): string => HASH_DE_VISTA[vista];

/** En qué vista cae cada anotación de la bitácora: el panel a mano, lo pedido a la IA o los turnos de la empresa. */
export function entornoDe(pieza: PiezaBitacora): VistaCentral {
  if (pieza === "empresa") return "empresa";
  return pieza === "panel" ? "manual" : "asistido";
}

export const MAX_CONSULTA_CENTRAL = 320;
const MAX_PEDIDO_CENTRAL = 960;

export type ConsultaCentral = { ok: true; texto: string; perfil: SlugPerfil } | { ok: false; error: string };

/**
 * Valida el pedido de la búsqueda. El negocio es obligatorio (sin «todos los negocios»); el texto puede
 * venir vacío para leer solo la actividad, tiene tope y no puede traer claves ni datos personales.
 */
export function leerConsultaCentral(cuerpo: unknown): ConsultaCentral {
  const c = (cuerpo && typeof cuerpo === "object" ? cuerpo : {}) as { texto?: unknown; perfil?: unknown };
  if (!esSlugPerfil(c.perfil)) return { ok: false, error: "Elegí un negocio para buscar." };
  if (typeof c.texto !== "string" || c.texto.length > MAX_CONSULTA_CENTRAL) {
    return { ok: false, error: `Revisá la consulta: hasta ${MAX_CONSULTA_CENTRAL} caracteres.` };
  }
  const texto = c.texto.trim();
  if (tieneClaves(texto) || pareceDatoPersonal(texto) || pareceSecreto(texto)) {
    return { ok: false, error: "Quitá las claves y los datos personales antes de buscar." };
  }
  return { ok: true, texto, perfil: c.perfil };
}

/** Pedido editable para seguir con Jarvis, Claude o la Oficina: nombra el negocio y nunca se envía solo. */
export function pedidoCentral(nombreNegocio: string, tarea: string): string {
  return `Negocio: ${nombreNegocio}. ${tarea.trim()}`.slice(0, MAX_PEDIDO_CENTRAL);
}

/** Una anotación reciente de la bitácora, ya recortada. `perfil` null = anotación general del panel. */
export interface ActividadCentral {
  origen: VistaCentral;
  pieza: string;
  fecha: string;
  detalle: string;
  pendiente: string;
  perfil: SlugPerfil | null;
}

/** Un resultado de la búsqueda: una nota de la memoria o una pieza del mapa del código. */
export interface FuenteCentral {
  nombre: string;
  tipo: string;
  referencia: string;
  href: string;
  externo: boolean;
  extracto?: string;
}

export interface LecturaCentral {
  perfil: SlugPerfil;
  actividad: ActividadCentral[];
  resultados: FuenteCentral[];
  avisos: string[];
  /** Referencias del mapa del código; null si el mapa no está disponible. */
  piezas: number | null;
  generado: string | null;
}
