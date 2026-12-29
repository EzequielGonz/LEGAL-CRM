/**
 * Armado de mensajes para la API de Claude (11/12, ORDENES 19). Pura.
 *
 *  - El chat de la pantalla Claude: del historial guardado a `messages`.
 *  - Jarvis con «Usar Claude»: del formato de Gemini (contents, partes y
 *    declaraciones de funciones) al de Claude (bloques y herramientas), así el
 *    mismo Jarvis corre con cualquiera de los dos sin reescribir sus herramientas.
 */

import { MAX_ADJUNTOS_EN_HISTORIAL, bloquesDeAdjuntos, type AdjuntoDatos } from "./adjuntos";

export type RolGuardado = "usuario" | "claude";
export interface MensajeGuardado {
  rol: RolGuardado;
  texto: string;
  adjuntos?: AdjuntoDatos[];
}

type BloqueTexto = { type: "text"; text: string };
type BloqueImagen = { type: "image"; source: { type: "base64"; media_type: "image/jpeg" | "image/png" | "image/gif" | "image/webp"; data: string } };
type BloqueDocumento = { type: "document"; source: { type: "base64"; media_type: "application/pdf"; data: string } };
type BloqueUsoHerramienta = { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };
type BloqueResultado = { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };
export type BloqueClaude = BloqueTexto | BloqueImagen | BloqueDocumento | BloqueUsoHerramienta | BloqueResultado | Record<string, unknown>;
export interface MensajeClaude {
  role: "user" | "assistant";
  content: string | BloqueClaude[];
}

/** Máximo de caracteres de historial que se manda por pedido (~100 mil tokens). */
export const MAX_CARACTERES_HISTORIAL = 400_000;
export const MAX_CARACTERES_MENSAJE = 100_000;
export const MAX_TITULO = 80;

/**
 * Del historial guardado a mensajes de la API: sin vacíos, roles alternados
 * (los seguidos del mismo rol se juntan), empieza por el usuario y, si es muy
 * largo, se quedan los últimos que entran en el límite. Pura.
 */
export function armarMensajesClaude(historial: MensajeGuardado[], maxCaracteres = MAX_CARACTERES_HISTORIAL): MensajeClaude[] {
  // Solo los adjuntos más nuevos viajan de nuevo; los viejos quedan como una nota.
  let cupo = MAX_ADJUNTOS_EN_HISTORIAL;
  const conAdj = historial.map((m) => ({ ...m }));
  for (let i = conAdj.length - 1; i >= 0; i--) {
    const adj = conAdj[i].adjuntos ?? [];
    if (adj.length === 0) continue;
    if (cupo >= adj.length) {
      cupo -= adj.length;
    } else {
      const notas = adj.map((a) => `[Adjunto de antes: ${a.nombre}]`).join("\n");
      conAdj[i] = { ...conAdj[i], texto: `${conAdj[i].texto ?? ""}\n${notas}`.trim(), adjuntos: [] };
    }
  }
  const limpios = conAdj
    .map((m) => ({ role: m.rol === "claude" ? ("assistant" as const) : ("user" as const), texto: String(m.texto ?? "").trim(), adj: m.rol === "claude" ? [] : m.adjuntos ?? [] }))
    .filter((m) => m.texto.length > 0 || m.adj.length > 0);
  const juntos: { role: "user" | "assistant"; texto: string; adj: AdjuntoDatos[] }[] = [];
  for (const m of limpios) {
    const ult = juntos[juntos.length - 1];
    if (ult && ult.role === m.role) {
      ult.texto = ult.texto && m.texto ? `${ult.texto}\n\n${m.texto}` : ult.texto || m.texto;
      ult.adj = [...ult.adj, ...m.adj];
    } else juntos.push({ ...m });
  }
  // Los últimos que entran en el límite (el último siempre, recortado si hace falta).
  const elegidos: typeof juntos = [];
  let total = 0;
  for (let i = juntos.length - 1; i >= 0; i--) {
    const m = juntos[i];
    if (elegidos.length > 0 && total + m.texto.length > maxCaracteres) break;
    const texto = elegidos.length === 0 && m.texto.length > maxCaracteres ? m.texto.slice(-maxCaracteres) : m.texto;
    elegidos.unshift({ ...m, texto });
    total += texto.length;
  }
  while (elegidos.length > 0 && elegidos[0].role !== "user") elegidos.shift();
  return elegidos.map((m) => ({
    role: m.role,
    content: m.adj.length > 0 ? [...bloquesDeAdjuntos(m.adj), ...(m.texto ? [{ type: "text", text: m.texto }] : [])] : m.texto,
  }));
}

/** Título automático de un chat nuevo: la primera línea del primer mensaje, corta. Pura. */
export function tituloAutomatico(texto: string): string {
  const linea = String(texto ?? "")
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!linea) return "Chat nuevo";
  const limpia = linea.replace(/[#*_`>]+/g, "").replace(/\s+/g, " ").trim();
  if (!limpia) return "Chat nuevo";
  return limpia.length > 60 ? `${limpia.slice(0, 57).trimEnd()}…` : limpia;
}

/** Valida un título que escribe el dueño. Pura. */
export function validarTitulo(v: unknown): { ok: true; titulo: string } | { ok: false; error: string } {
  const t = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  if (!t) return { ok: false, error: "El nombre no puede quedar vacío." };
  if (t.length > MAX_TITULO) return { ok: false, error: `El nombre tiene más de ${MAX_TITULO} letras.` };
  return { ok: true, titulo: t };
}

/** Valida el texto de un mensaje nuevo. Pura. */
export function validarTextoMensaje(v: unknown, conAdjuntos = false): { ok: true; texto: string } | { ok: false; error: string } {
  const t = typeof v === "string" ? v.trim() : "";
  if (!t && conAdjuntos) return { ok: true, texto: "" };
  if (!t) return { ok: false, error: "Escribí algo para mandar." };
  if (t.length > MAX_CARACTERES_MENSAJE) return { ok: false, error: "El mensaje es demasiado largo: partilo en dos." };
  return { ok: true, texto: t };
}

const IMAGENES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

/**
 * Del formato de Gemini (contents con role user/model y partes text,
 * inlineData, functionCall, functionResponse) al de Claude. Los ids de las
 * llamadas a herramientas se generan si Gemini no los trae. Los adjuntos que
 * el modelo no acepta se reemplazan por una nota. Pura.
 */
export function contenidosGeminiAClaude(contents: unknown[], acepta: { imagenes: boolean; pdf: boolean } = { imagenes: true, pdf: true }): MensajeClaude[] {
  const out: MensajeClaude[] = [];
  let n = 0;
  const pendientes: string[] = [];
  for (const c of contents ?? []) {
    const role = (c as any)?.role === "model" ? "assistant" : "user";
    const bloques: BloqueClaude[] = [];
    for (const p of ((c as any)?.parts ?? []) as any[]) {
      if (typeof p?.text === "string" && p.text.trim()) bloques.push({ type: "text", text: p.text });
      else if (p?.inlineData?.data) {
        const mime = String(p.inlineData.mimeType ?? "");
        if (IMAGENES.has(mime) && acepta.imagenes) bloques.push({ type: "image", source: { type: "base64", media_type: mime as BloqueImagen["source"]["media_type"], data: String(p.inlineData.data) } });
        else if (mime === "application/pdf" && acepta.pdf) bloques.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: String(p.inlineData.data) } });
        else bloques.push({ type: "text", text: `[Adjunto de tipo ${mime || "desconocido"} que este modelo no puede leer]` });
      } else if (p?.functionCall?.name) {
        const id = String(p.functionCall.id ?? `herramienta_${++n}`);
        pendientes.push(id);
        bloques.push({ type: "tool_use", id, name: String(p.functionCall.name), input: (p.functionCall.args ?? {}) as Record<string, unknown> });
      } else if (p?.functionResponse?.name) {
        const id = String(p.functionResponse.id ?? pendientes.shift() ?? `herramienta_${++n}`);
        bloques.push({ type: "tool_result", tool_use_id: id, content: JSON.stringify(p.functionResponse.response ?? {}) });
      }
    }
    if (bloques.length === 0) continue;
    const ult = out[out.length - 1];
    if (ult && ult.role === role && Array.isArray(ult.content)) ult.content.push(...bloques);
    else out.push({ role, content: bloques });
  }
  while (out.length > 0 && out[0].role !== "user") out.shift();
  return out;
}

/** Declaraciones de funciones de Gemini → herramientas de Claude (mismo JSON Schema). Pura. */
export function declaracionesAHerramientas(declaraciones: unknown[]): { name: string; description: string; input_schema: Record<string, unknown> }[] {
  return (declaraciones ?? [])
    .map((d: any) => {
      const esquema = (d?.parametersJsonSchema ?? d?.parameters ?? null) as Record<string, unknown> | null;
      return {
        name: String(d?.name ?? ""),
        description: String(d?.description ?? ""),
        input_schema: esquema && typeof esquema === "object" ? { type: "object", ...esquema } : { type: "object", properties: {} },
      };
    })
    .filter((h) => /^[a-zA-Z0-9_-]{1,64}$/.test(h.name));
}

/**
 * De los bloques de una respuesta de Claude a partes al estilo de Gemini
 * (texto y llamadas a función, con su id si vino una): el camino inverso de
 * `contenidosGeminiAClaude`. Así el bucle de herramientas del agente (o
 * cualquier código escrito para Gemini) sigue igual sea cual sea el proveedor
 * que respondió. Pura.
 */
export interface ParteGemini {
  text?: string;
  functionCall?: { id?: string; name: string; args: Record<string, unknown> };
}

export function partesGeminiDeClaude(bloques: unknown[]): ParteGemini[] {
  const out: ParteGemini[] = [];
  for (const b of (bloques ?? []) as any[]) {
    if (b?.type === "text" && typeof b.text === "string") out.push({ text: b.text });
    else if (b?.type === "tool_use") out.push({ functionCall: { ...(b.id ? { id: String(b.id) } : {}), name: String(b.name ?? ""), args: (b.input ?? {}) as Record<string, unknown> } });
  }
  return out;
}

/** El texto de una respuesta (solo bloques de texto). Pura. */
export function textoDeBloques(content: unknown): string {
  return ((content ?? []) as any[])
    .filter((b) => b?.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("")
    .trim();
}

/** Mensaje claro para una respuesta cortada por el modelo. Pura. */
export function avisoDeCorte(stopReason: unknown): string | null {
  if (stopReason === "refusal") return "Claude no quiso responder esto (su filtro de seguridad lo frenó). Probá reformularlo.";
  if (stopReason === "max_tokens") return "La respuesta llegó al largo máximo y quedó cortada. Pedile que siga.";
  return null;
}

/** Qué hace el chat con Claude en cada vuelta: llamar, seguir el turno, usar herramientas, terminar o cortar. */
export type SiguienteVuelta = "llamar" | "continuar_turno" | "usar_herramientas" | "terminar" | "cortado";

/**
 * 19/12 (revisión): «¿arranco otra llamada a Claude?», la decisión de cada vuelta del chat, pura para
 * probarla. `motivo` es el stop_reason de la respuesta de esta vuelta; null quiere decir que todavía no
 * hubo respuesta (antes de llamar). Si el dueño cortó, no se inicia ninguna llamada paga más ni se usan
 * herramientas; una respuesta que ya terminó sola se da por terminada igual. `tool_use` y `pause_turn`
 * piden otra llamada solo si queda alguna vuelta; cualquier otro motivo termina la respuesta. Pura.
 */
export function siguienteVueltaClaude(o: { cortado: boolean; vuelta: number; maxVueltas: number; motivo: string | null }): SiguienteVuelta {
  if (o.motivo === null) return o.cortado ? "cortado" : o.vuelta < o.maxVueltas ? "llamar" : "terminar";
  const pide = o.motivo === "tool_use" ? "usar_herramientas" : o.motivo === "pause_turn" ? "continuar_turno" : null;
  if (!pide) return "terminar";
  if (o.cortado) return "cortado";
  return o.vuelta < o.maxVueltas - 1 ? pide : "terminar";
}

/** Pedido para que el modelo más barato ponga título al chat nuevo. Pura. */
export function promptTitulo(pregunta: string, respuesta: string): string {
  return [
    "Poné un título corto (de 3 a 6 palabras, en español, sin comillas ni punto final) para esta charla.",
    "Respondé solo con el título.",
    "",
    `Pregunta: ${String(pregunta ?? "").slice(0, 600)}`,
    `Respuesta: ${String(respuesta ?? "").slice(0, 400)}`,
  ].join("\n");
}

/** Limpia el título que devolvió el modelo; null si no sirve. Pura. */
export function limpiarTituloGenerado(crudo: unknown): string | null {
  const linea = String(crudo ?? "")
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!linea) return null;
  const t = linea
    .replace(/^(t[ií]tulo\s*:\s*)/i, "")
    .replace(/[#*_`>"«»“”]+/g, "")
    .replace(/[.:;,\s]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return null;
  return t.length > 60 ? `${t.slice(0, 57).trimEnd()}…` : t;
}

/** Texto de búsqueda seguro para el filtro de la base (sin los caracteres que usa el filtro). Pura. */
export function limpiarBusqueda(q: unknown): string {
  return String(q ?? "")
    .replace(/[,()%_\\*"'`:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}
