/**
 * Qué está mirando la persona (plano 02, 3.2). Puro. De acá sale un identificador para comprobar en el servidor:
 * ni el nombre ni el contenido viajan desde el navegador.
 */
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { esUuid } from "@/lib/rutas/comprobar";
import { NOMBRE_PANTALLA, pantallaDeRuta, rutaSegura, type PantallaId } from "@/lib/jarvis/pantallas";

/** «plan» es el plan de trabajo de la Oficina. */
export const TIPOS_OBJETO = ["chat", "ficha", "campana", "plan"] as const;
export type ObjetoJarvis = { tipo: (typeof TIPOS_OBJETO)[number]; id: string };

export interface OrigenPedido {
  perfil: SlugPerfil | null;
  ruta: string;
  pantalla: PantallaId;
  objeto: ObjetoJarvis | null;
  etiqueta: string;
  charlaId: string | null;
  turnoId: string;
}

export function leerObjeto(v: unknown): ObjetoJarvis | null {
  if (!v || typeof v !== "object") return null;
  const { tipo, id } = v as Record<string, unknown>;
  return TIPOS_OBJETO.some((t) => t === tipo) && esUuid(id) ? { tipo: tipo as ObjetoJarvis["tipo"], id } : null;
}

const TIPO_POR_TRAMO: Record<string, ObjetoJarvis["tipo"]> = { conversacion: "chat", inbox: "chat", chats: "chat", ficha: "ficha", prospectos: "ficha", campanas: "campana" };

/** El chat, la ficha o la campaña abiertos según la dirección; null en una lista o con un identificador roto. */
export function objetoDeRuta(ruta: unknown): ObjetoJarvis | null {
  const tramos = rutaSegura(ruta).split("/").filter(Boolean);
  if (tramos[0] === "panel") tramos.splice(0, 2);
  const tipo = Object.hasOwn(TIPO_POR_TRAMO, tramos[0] ?? "") ? TIPO_POR_TRAMO[tramos[0]] : null;
  return tipo && tramos.length === 2 && esUuid(tramos[1]) ? { tipo, id: tramos[1] } : null;
}

/** Congela de dónde sale un pedido: navegar después no lo cambia. `nombre` es el del objeto, ya leído en el servidor. */
export function origenDePedido(o: { perfil: SlugPerfil | null; ruta: unknown; objeto?: ObjetoJarvis | null; nombre?: string | null; charlaId?: string | null; turnoId: string }): OrigenPedido {
  const { pantalla } = pantallaDeRuta(o.ruta);
  const objeto = o.objeto === undefined ? objetoDeRuta(o.ruta) : o.objeto;
  return { perfil: o.perfil, ruta: rutaSegura(o.ruta), pantalla, objeto, etiqueta: o.nombre?.trim() || NOMBRE_PANTALLA[pantalla], charlaId: o.charlaId ?? null, turnoId: o.turnoId };
}

/** Vuelve a leer un origen guardado; null si no es de Jarvis o está roto. */
export function leerOrigen(v: unknown): OrigenPedido | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.ruta !== "string" || typeof o.etiqueta !== "string" || !esUuid(o.turnoId)) return null;
  if (o.perfil !== null && !esSlugPerfil(o.perfil)) return null;
  const ruta = rutaSegura(o.ruta);
  return { perfil: o.perfil, ruta, pantalla: pantallaDeRuta(ruta).pantalla, objeto: leerObjeto(o.objeto), etiqueta: o.etiqueta.slice(0, 200), charlaId: esUuid(o.charlaId) ? o.charlaId : null, turnoId: o.turnoId };
}
