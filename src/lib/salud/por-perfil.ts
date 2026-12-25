import type { ItemSalud } from "./reglas";

/** Nombre con que la salud nombra a cada perfil (ver PERFILES en salud/index.ts). */
const NOMBRE: Record<string, string> = {
  juridico: "Jurídico",
  coberturas_medicas: "Coberturas",
  agencia_0km: "Autos 0 km",
  marketing: "Marketing",
};

/** Avisos de todo el sistema: se ven en todos los perfiles. */
const GLOBALES = new Set(["latido", "latido_atraso", "pausa", "secreto_meta", "cuarentena", "entrantes", "presupuesto_gemini", "ia_credito", "salud_sin_leer"]);

/**
 * Lo de la barra de salud que corresponde a un perfil (24/10): lo global y
 * lo propio. Antes el error de la IA de un perfil aparecía en los cuatro.
 * Pura.
 */
export function itemsDelPerfil(items: ItemSalud[], slug: string): ItemSalud[] {
  const nombre = NOMBRE[slug] ?? slug;
  return items.filter((i) => {
    // 22/11: los retenidos son de cada perfil (definición única); solo el control global antiguo, sin perfil, va a todos.
    if (i.clave === "cuarentena" && i.perfil) return i.perfil === slug;
    if (GLOBALES.has(i.clave)) return true;
    // 13/11 · cada rubro separado: un control con perfil solo se ve en su perfil.
    if (i.perfil) return i.perfil === slug;
    if (i.clave.startsWith("whatsapp_") || i.clave.startsWith("agente_") || i.clave.startsWith("calidad_")) return i.clave.endsWith(`_${slug}`);
    if (i.clave === "presupuestos") return slug === "marketing";
    if (i.clave.startsWith("avisos_")) return i.clave === `avisos_${nombre}`;
    if (i.clave === "errores_ia") return !/\(([^)]+)\)/.test(i.detalle) || i.detalle.includes(`(${nombre})`);
    return true;
  });
}
