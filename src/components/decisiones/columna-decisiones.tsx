import { cookies } from "next/headers";
import { cache } from "react";
import { SESSION_COOKIE, readSignedSession } from "@/lib/acceso/session";
import { columnaDecisiones } from "@/lib/decisiones/servidor";
import type { SlugDecision } from "@/lib/decisiones/reglas";
import { ListaDecisiones } from "./lista-decisiones";
import "./decisiones.css";

/**
 * Columna de decisiones del dueño (Ola 1, pista B, 20/12), del lado del servidor. Va al costado de Perfiles
 * (todo, con el nombre de cada perfil) y del perfil abierto (lo general y lo de ese perfil).
 * Si la tabla todavía no existe (migración 0718 sin aplicar) o la base no responde, no dibuja nada.
 */
export async function ColumnaDecisiones({ slug }: { slug: SlugDecision | null }) {
  const r = await leerDecisiones(slug);
  if (!r.disponible) return null;
  return <ListaDecisiones tarjetas={r.tarjetas} decididas={r.decididas} vista={slug} />;
}

/** Una lectura por pedido: la usan la columna y el aviso corto del inicio (26/12). Si falla, no hay nada que mostrar. */
export const leerDecisiones = cache(async (slug: SlugDecision | null) => {
  let codigoAnterior = false;
  try {
    codigoAnterior = !!(await readSignedSession((await cookies()).get(SESSION_COOKIE)?.value))?.c6;
  } catch {
    codigoAnterior = false;
  }
  return columnaDecisiones(slug, { codigoAnterior }).catch(() => ({ disponible: false, tarjetas: [], decididas: [] }));
});

/**
 * Mientras llega la columna no se reserva lugar (auditoría ola 1, 20/12): antes el esqueleto era una `.dd-columna`, la
 * grilla abría 20rem al costado y, si la columna terminaba vacía (0718 sin aplicar o base caída), el contenido saltaba
 * en cada carga y desaparecía una región que había anunciado «Cargando…». Ahora la columna aparece solo con datos.
 */
export function EsqueletoDecisiones() {
  return null;
}
