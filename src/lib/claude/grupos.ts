/** Agrupar chats por fecha y saludo según la hora, para la pantalla Claude (11/12). Puras. */

export interface ChatAgrupable {
  id: string;
  updated_at: string;
  fijado_at?: string | null;
}
export type NombreGrupo = "Fijados" | "Hoy" | "Últimos 7 días" | "Anteriores";
export interface GrupoChats<T> {
  nombre: NombreGrupo;
  chats: T[];
}

const DIA = 24 * 60 * 60 * 1000;

/** Fijados primero, luego Hoy, Últimos 7 días y Anteriores; los grupos vacíos no salen. El orden dentro de cada grupo es el que ya traen. */
export function agruparChats<T extends ChatAgrupable>(chats: T[], ahora: Date = new Date()): GrupoChats<T>[] {
  const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).getTime();
  const g: Record<NombreGrupo, T[]> = { Fijados: [], Hoy: [], "Últimos 7 días": [], Anteriores: [] };
  for (const c of chats) {
    const t = new Date(c.updated_at).getTime();
    if (c.fijado_at) g.Fijados.push(c);
    else if (!Number.isFinite(t) || t < inicioHoy - 6 * DIA) g.Anteriores.push(c);
    else if (t >= inicioHoy) g.Hoy.push(c);
    else g["Últimos 7 días"].push(c);
  }
  return (["Fijados", "Hoy", "Últimos 7 días", "Anteriores"] as NombreGrupo[]).filter((n) => g[n].length > 0).map((n) => ({ nombre: n, chats: g[n] }));
}

/** Saludo rioplatense según la hora (0-23). */
export function saludoPorHora(hora: number): string {
  if (hora >= 6 && hora < 13) return "Buen día";
  if (hora >= 13 && hora < 20) return "Buenas tardes";
  return "Buenas noches";
}

/** Texto plano de un Markdown para leerlo en voz alta. */
export function textoParaLeer(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " (bloque de código) ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/[*_>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface Plantilla {
  nombre: string;
  texto: string;
}

/** Plantillas guardadas: tolera datos viejos o rotos del navegador. */
export function leerPlantillas(crudo: unknown): Plantilla[] {
  if (!Array.isArray(crudo)) return [];
  const out: Plantilla[] = [];
  for (const p of crudo) {
    const nombre = typeof p?.nombre === "string" ? p.nombre.trim().slice(0, 60) : "";
    const texto = typeof p?.texto === "string" ? p.texto.trim().slice(0, 4000) : "";
    if (nombre && texto && out.length < 30) out.push({ nombre, texto });
  }
  return out;
}
