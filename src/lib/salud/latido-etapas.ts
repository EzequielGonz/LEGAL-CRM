/**
 * Etapas del latido que fallaron (4/12 · auditoría). Cada etapa del latido atrapa su propio error para no
 * frenar a las demás, pero ese error quedaba solo en la respuesta del pedido, que nadie lee: el latido se
 * anotaba «bien» aunque el seguimiento o el recontacto no hubieran corrido. Acá se juntan para guardarlas
 * con el latido y mostrarlas en Salud. Puras.
 */
import type { ItemSalud } from "./reglas";

export interface EtapaConError {
  etapa: string;
  error: string;
}

const NOMBRE_ETAPA: Record<string, string> = {
  plantillas: "pedido de plantillas",
  seguimiento: "seguimiento",
  recontacto: "recontacto del bot",
  segundoIntento: "segundo intento",
  descartes: "cierre de descartes",
  caidos: "cierre de caídos",
  rescate: "rescate de respuestas",
  calidad: "calidad de las líneas",
  reintento131049: "reintento de los limitados por Meta",
  marketing: "prospección de Marketing",
  servidor: "citas y contenido",
  extraccion: "extracción",
  avisos: "avisos",
  formularios: "formularios de la web",
  presupuestos: "presupuestos",
  catalogo: "catálogo",
  fallas: "aviso de fallas",
  presupuestoIa: "gasto de IA",
  adjuntos: "archivos recibidos",
};

function errorPropio(valor: unknown): string | null {
  if (!valor || typeof valor !== "object") return null;
  const v = valor as Record<string, unknown>;
  if (typeof v.error === "string" && v.error.trim()) return v.error;
  // El seguimiento sigue enviando aunque falle la programación; su error viaja aparte.
  if (typeof v.errorPlan === "string" && v.errorPlan.trim()) return v.errorPlan;
  // Marketing suma prospectos aunque falle la búsqueda o el análisis.
  if (typeof v.analisis_error === "string" && v.analisis_error.trim()) return v.analisis_error;
  return null;
}

/** El error de la etapa o el de una de sus partes (citas y contenido, las zonas de la extracción, el gasto de Claude). */
function textoDeError(valor: unknown): string | null {
  const propio = errorPropio(valor);
  if (propio || !valor || typeof valor !== "object") return propio;
  for (const [parte, v] of Object.entries(valor)) {
    const error = errorPropio(v);
    if (error) return Array.isArray(valor) ? error : `${parte}: ${error}`;
  }
  return null;
}

/** De los resultados de cada etapa, las que terminaron con error (texto recortado, sin datos de personas). */
export function etapasConError(resultados: Record<string, unknown>): EtapaConError[] {
  const salida: EtapaConError[] = [];
  for (const [etapa, valor] of Object.entries(resultados)) {
    const error = textoDeError(valor);
    if (error) salida.push({ etapa, error: error.slice(0, 160) });
  }
  return salida;
}

/** Lo guardado con el latido, saneado (viene de la base). */
export function leerEtapasConError(crudo: unknown): EtapaConError[] {
  if (!Array.isArray(crudo)) return [];
  return crudo
    .filter((e): e is EtapaConError => !!e && typeof e === "object" && typeof (e as any).etapa === "string")
    .map((e) => ({ etapa: e.etapa, error: typeof e.error === "string" ? e.error : "" }));
}

/** Control de Salud: null si el último latido corrió entero. */
export function itemEtapasLatido(fallas: EtapaConError[]): ItemSalud | null {
  if (!fallas.length) return null;
  const nombres = fallas.map((f) => NOMBRE_ETAPA[f.etapa] ?? f.etapa);
  const lista = nombres.length === 1 ? nombres[0] : `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
  return {
    clave: "latido_etapas",
    estado: "amarillo",
    titulo: fallas.length === 1 ? `Una tarea automática falló en el último minuto: ${lista}` : `${fallas.length} tareas automáticas fallaron en el último minuto`,
    detalle: fallas.length === 1 ? "Las campañas siguieron su curso. Si se repite durante varios minutos, esa tarea no está saliendo." : `Fallaron: ${lista}. Las campañas siguieron su curso. Si se repite durante varios minutos, esas tareas no están saliendo.`,
    accion: "Ver el estado del sistema",
    href: "/salud",
  };
}
