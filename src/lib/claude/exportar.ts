/** Exportar un chat de Claude a Markdown (11/12). Pura. */

export interface MensajeExportable {
  rol: "usuario" | "claude";
  texto: string;
  adjuntos?: { nombre: string }[];
}

export function nombreArchivoChat(titulo: string): string {
  const base = titulo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return `${base || "chat"}.md`;
}

export function chatAMarkdown(titulo: string, mensajes: MensajeExportable[], modelo?: string | null): string {
  const cab = [`# ${titulo.replace(/\n/g, " ")}`];
  if (modelo) cab.push(`_Modelo: ${modelo}_`);
  const cuerpo = mensajes
    .filter((m) => m.texto.trim() || (m.adjuntos?.length ?? 0) > 0)
    .map((m) => {
      const adj = m.adjuntos?.length ? `\n\n_Adjuntos: ${m.adjuntos.map((a) => a.nombre).join(", ")}_` : "";
      return `## ${m.rol === "usuario" ? "Vos" : "Claude"}\n\n${m.texto.trim()}${adj}`;
    });
  return `${[cab.join("\n\n"), ...cuerpo].join("\n\n")}\n`;
}
