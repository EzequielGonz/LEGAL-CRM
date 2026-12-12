/**
 * Líneas por perfil (22/11, pendiente 15d y hallazgos 15 §3 ítem 2). Pura.
 *
 * - Penal fue una línea de Jurídico. Desde el 27/11 (aplicado el 05/12) Jurídico tiene una sola línea, la de
 *   Civil: la conexión de Penal ya no se ofrece para asignar en ningún perfil y su línea se rotula
 *   «Penal (sin uso en Meta)». 10/12 (orden 18): el área Penal no se archiva; solo su línea de Meta quedó sin uso. Antes (22/11) se ofrecía solo dentro de Jurídico, y antes de eso en todos.
 * - Una conexión detectada cuyo nombre es de otro perfil (`WHATSAPP_MARKETING`, `WHATSAPP_AGENCIA_0KM`…) solo
 *   se ofrece en ese perfil. Las que no tienen nombre de perfil se siguen ofreciendo como hasta ahora.
 */
import type { SlugPerfil } from "@/lib/marca";
import { esLineaPenal } from "@/lib/juridico/linea-unica";

/** A qué perfil pertenece cada nombre de conexión. */
const PERFIL_POR_CONEXION: Record<string, SlugPerfil> = {
  WHATSAPP_CIVIL: "juridico",
  WHATSAPP_PENAL: "juridico",
  WHATSAPP_AGENCIA_0KM: "agencia_0km",
  WHATSAPP_COBERTURAS_MEDICAS: "coberturas_medicas",
  WHATSAPP_MARKETING: "marketing",
};

export function perfilDeConexion(key: string): SlugPerfil | null {
  const exacta = PERFIL_POR_CONEXION[key];
  if (exacta) return exacta;
  const prefijo = Object.keys(PERFIL_POR_CONEXION).find((p) => key.startsWith(`${p}_`));
  return prefijo ? PERFIL_POR_CONEXION[prefijo] : null;
}

export function conexionesOfrecibles(keys: string[], slug: SlugPerfil): string[] {
  return keys.filter((k) => {
    // 05/12 y 10/12 (orden 18): la línea de Meta de Penal no se usa (Jurídico responde solo por Civil, que sabe también lo penal).
    if (esLineaPenal({ credential_key: k })) return false;
    const dueno = perfilDeConexion(k);
    return dueno === null || dueno === slug;
  });
}

const AREA_LABEL: Record<string, string> = {
  civil: "Civil",
  penal: "Penal (sin uso en Meta)",
  agencia_0km: "Agencia 0KM",
  coberturas_medicas: "Coberturas médicas",
  marketing: "Marketing",
};

/** Rótulo del área de una línea: la línea PENAL de Jurídico es «Penal (sin uso en Meta)» aunque su área guardada sea Civil. */
export function rotuloAreaDeLinea(l: { area: string; label?: string | null; credential_key?: string | null }): string {
  const esDeJuridico = l.area === "civil" || l.area === "penal";
  if (esDeJuridico) {
    return esLineaPenal(l) ? AREA_LABEL.penal : AREA_LABEL.civil;
  }
  return AREA_LABEL[l.area] ?? l.area;
}
