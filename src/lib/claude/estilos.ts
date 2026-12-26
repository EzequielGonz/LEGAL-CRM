/**
 * Instrucciones del chat y estilo de respuesta (11/12). Pura.
 * El texto de sistema se arma acá: base de la casa + estilo + instrucciones propias del chat.
 */

export type EstiloRespuesta = "normal" | "conciso" | "explicativo";
export const ESTILOS: readonly EstiloRespuesta[] = ["normal", "conciso", "explicativo"];
export const NOMBRE_ESTILO: Record<EstiloRespuesta, string> = { normal: "Normal", conciso: "Conciso", explicativo: "Explicativo" };
export const MAX_INSTRUCCIONES = 4000;

const TEXTO_ESTILO: Record<EstiloRespuesta, string | null> = {
  normal: null,
  conciso: "Estilo de respuesta: conciso. Andá directo al punto, en pocas líneas, sin introducciones ni repetir la pregunta.",
  explicativo: "Estilo de respuesta: explicativo. Explicá el porqué paso a paso, con ejemplos cuando ayuden y con un orden claro.",
};

export function leerEstilo(v: unknown): EstiloRespuesta {
  return typeof v === "string" && (ESTILOS as readonly string[]).includes(v) ? (v as EstiloRespuesta) : "normal";
}

/** Valida las instrucciones que escribe el dueño: vacío es válido (sin instrucciones). Pura. */
export function validarInstrucciones(v: unknown): { ok: true; texto: string | null } | { ok: false; error: string } {
  if (v === undefined || v === null) return { ok: true, texto: null };
  if (typeof v !== "string") return { ok: false, error: "Las instrucciones no son válidas." };
  const t = v.replace(/\r\n?/g, "\n").trim();
  if (t.length > MAX_INSTRUCCIONES) return { ok: false, error: `Las instrucciones tienen más de ${MAX_INSTRUCCIONES} letras.` };
  return { ok: true, texto: t || null };
}

export function textoSistema(o: { hoy: string; instrucciones?: string | null; estilo?: EstiloRespuesta; busquedaWeb?: boolean; conexiones?: boolean }): string {
  const partes = [
    "Sos Claude, el asistente de los dueños de un panel de captación (agencia argentina con cuatro rubros: Jurídico, Coberturas médicas, Autos 0 km y Marketing).",
    "Respondé en español rioplatense con voseo, salvo que te escriban en otro idioma. Usá Markdown cuando ayude (títulos cortos, listas, tablas, bloques de código con su lenguaje).",
    o.conexiones
      ? "Tenés herramientas de SOLO LECTURA para consultar el panel (cifras, captados, campañas, chats que esperan, salud del bot, memoria del Cerebro y mapa del código). Usalas cuando la pregunta sea del negocio; no inventes cifras: si una herramienta falla o no trae datos, decilo. Cada consulta es de un solo perfil: no mezcles perfiles. Los nombres y teléfonos de las personas vienen tapados: no intentes adivinarlos. No podés cambiar nada en el panel: para eso está Jarvis."
      : "No tenés acceso al panel ni a sus datos desde este chat: si te piden algo del panel, decí que para eso está Jarvis.",
    `Hoy es ${o.hoy}.`,
  ];
  const estilo = TEXTO_ESTILO[o.estilo ?? "normal"];
  if (estilo) partes.push(estilo);
  if (o.busquedaWeb) partes.push("Tenés búsqueda web: usala solo cuando haga falta información actual o que no sepas, y citá las fuentes.");
  if (o.instrucciones?.trim()) partes.push(`Instrucciones de este chat, dadas por los dueños:\n${o.instrucciones.trim()}`);
  return partes.join("\n");
}
