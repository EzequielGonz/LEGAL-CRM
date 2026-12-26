/**
 * Accesos directos de las tarjetas de Perfiles (20/12, ola 2): a qué lista lleva cada cifra y cada aviso,
 * y cómo se llama cada enlace para quien usa lector de pantalla. Puras: las usa el selector de la
 * computadora y las prueba `tests/unitarias/perfil-accesos.test.ts`. Cada dirección lleva el perfil
 * (`?perfil=` o `/panel/<perfil>/`), así los rubros no se mezclan.
 */
import type { SlugPerfil } from "@/lib/marca";
import { enlaceDePerfil } from "@/lib/perfil-ruta";
import { enlaceEsperan } from "@/lib/cifras";
import { armarDireccion } from "@/lib/chats/direccion";
import { listaDeChats } from "@/lib/hoy/piden-persona";
import { conVolver } from "@/lib/navegacion";

export type ClaveCifraSemana = "escribieron" | "captados" | "citas" | "derivados";
export type ClaveAvisoTarjeta = "sin_derivar" | "esperan";

/** Lista donde se resuelve cada cifra de «Esta semana». */
export function hrefDeCifra(slug: SlugPerfil, clave: ClaveCifraSemana): string {
  switch (clave) {
    // 24/12: estas tres cifras son de la semana, así que abren la lista de la semana (antes, la de toda la historia).
    case "escribieron":
      return `/resultados?perfil=${slug}&ver=respondieron&periodo=semana`;
    case "captados":
      return `/resultados?perfil=${slug}&ver=captados&periodo=semana`;
    // 20/12 (revisión): las citas están en la Agenda del perfil.
    case "citas":
      return enlaceDePerfil(slug, "agenda");
    case "derivados":
      return `/resultados?perfil=${slug}&ver=derivados&periodo=semana`;
  }
}

/** Lista de captados del perfil (también la usa el título «Captados (N en total)»). */
export function listaCaptados(slug: SlugPerfil): string {
  return `/contactos/captados?perfil=${slug}`;
}

/** Lista donde se resuelve cada aviso accionable de la tarjeta («sin derivar», «esperan respuesta»). */
export function hrefDeAviso(slug: SlugPerfil, clave: ClaveAvisoTarjeta): string {
  // El grupo «piden» solo incluye a quienes pidieron una persona.
  if (clave === "esperan") return enlaceEsperan(slug, "/perfiles");
  // 26/12: abre justo los que cuenta, no todos los captados.
  return conVolver(armarDireccion({ grupo: "captados", tramo: "por-derivar" }, listaDeChats(slug)), "/perfiles");
}

/** Nombre accesible de un acceso repetido en cada tarjeta: el texto visible va primero, después el perfil. */
export function nombreAcceso(texto: string, perfil: string): string {
  return `${texto} de ${perfil}`;
}

/** Aviso cuando no se pudo contar «esperan respuesta»: dice qué pasó y que se reintenta sola. */
export const TEXTO_NO_SE_PUDO_CONTAR = "No se pudo contar quién espera respuesta. Se vuelve a intentar sola en un minuto.";

/** Aviso cuando falló la actualización automática: cuánto hace que son los datos que se ven. */
export function textoDatosViejos(desdeMs: number | null, ahoraMs: number): string {
  if (desdeMs === null) return "No se pudo actualizar."; // todavía no hubo ninguna lectura
  const min = Math.max(0, Math.floor((ahoraMs - desdeMs) / 60000));
  const hace = min < 1 ? "hace menos de un minuto" : min === 1 ? "hace 1 minuto" : `hace ${min} minutos`;
  return `No se pudo actualizar. Estos datos son de ${hace}.`;
}
