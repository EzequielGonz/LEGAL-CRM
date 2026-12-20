import { cookies } from "next/headers";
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
  let codigoAnterior = false;
  try {
    codigoAnterior = !!(await readSignedSession((await cookies()).get(SESSION_COOKIE)?.value))?.c6;
  } catch {
    codigoAnterior = false;
  }
  const r = await columnaDecisiones(slug, { codigoAnterior }).catch(() => ({ disponible: false, tarjetas: [] }));
  if (!r.disponible) return null;
  return <ListaDecisiones tarjetas={r.tarjetas} vista={slug} />;
}

/** Lugar de la columna mientras llega (mismo ancho, así la grilla no salta). */
export function EsqueletoDecisiones() {
  return (
    <div className="dd-columna" role="status" aria-live="polite">
      <span className="sr-only">Cargando lo que depende de vos…</span>
      <div aria-hidden="true" className="dd-esqueleto d-esqueleto" />
    </div>
  );
}
