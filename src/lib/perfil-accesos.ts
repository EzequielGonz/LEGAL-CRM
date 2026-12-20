/**
 * Accesos directos de las tarjetas de Perfiles (20/12, ola 2): a qué lista lleva cada cifra y cada aviso,
 * y cómo se llama cada enlace para quien usa lector de pantalla. Puras: las usa el selector de la
 * computadora y las prueba `tests/unitarias/perfil-accesos.test.ts`. Cada dirección lleva `?perfil=`, así
 * los rubros no se mezclan.
 */
import type { SlugPerfil } from "@/lib/marca";

export type ClaveCifraSemana = "escribieron" | "captados" | "citas" | "derivados";
export type ClaveAvisoTarjeta = "sin_derivar" | "esperan";

/** Lista donde se resuelve cada cifra de «Esta semana». */
export function hrefDeCifra(slug: SlugPerfil, clave: ClaveCifraSemana): string {
  switch (clave) {
    case "escribieron":
      return `/conversaciones?perfil=${slug}`;
    case "captados":
      return listaCaptados(slug);
    case "citas":
      return `/contactos?perfil=${slug}&grupo=citas`;
    case "derivados":
      return `/contactos?perfil=${slug}&grupo=clientes`;
  }
}

/** Lista de captados del perfil (también la usa el título «Captados (N en total)»). */
export function listaCaptados(slug: SlugPerfil): string {
  return `/contactos/captados?perfil=${slug}`;
}

/** Lista donde se resuelve cada aviso accionable de la tarjeta («sin derivar», «esperan respuesta»). */
export function hrefDeAviso(slug: SlugPerfil, clave: ClaveAvisoTarjeta): string {
  return `/conversaciones?perfil=${slug}&grupo=${clave === "sin_derivar" ? "captados" : "piden"}`;
}

/** Nombre accesible de un acceso repetido en cada tarjeta: el texto visible va primero, después el perfil. */
export function nombreAcceso(texto: string, perfil: string): string {
  return `${texto} de ${perfil}`;
}

/** Aviso cuando no se pudo contar «esperan respuesta»: dice qué pasó y que se reintenta sola. */
export const TEXTO_NO_SE_PUDO_CONTAR = "No se pudo contar quién espera respuesta. Se vuelve a intentar sola en un minuto.";

/** Aviso cuando falló la actualización automática: cuánto hace que son los datos que se ven. */
export function textoDatosViejos(desdeMs: number, ahoraMs: number): string {
  const min = Math.max(0, Math.floor((ahoraMs - desdeMs) / 60000));
  const hace = min < 1 ? "hace menos de un minuto" : min === 1 ? "hace 1 minuto" : `hace ${min} minutos`;
  return `No se pudo actualizar. Estos datos son de ${hace}.`;
}
