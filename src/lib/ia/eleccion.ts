/**
 * Elegir motor de IA: Gemini o Claude (11/12, ORDENES 19). Pura.
 *
 * El interruptor «Usar Claude» (Jarvis, Oficina y Cerebro) pide Claude; esta
 * regla decide si se puede: hace falta la clave cargada en Vercel y que el tope
 * del mes de Claude no esté alcanzado. Si no se puede, sigue Gemini (como
 * siempre) con un aviso claro. Apagado, todo igual que antes.
 */
import { leerEsfuerzo, type Esfuerzo } from "@/lib/claude/modelos";

export type AmbitoIA = "jarvis" | "oficina" | "cerebro";
export const AMBITOS_IA: readonly AmbitoIA[] = ["jarvis", "oficina", "cerebro"];

export interface PedidoMotor {
  usar: "claude" | "gemini";
  modelo: string | null;
  esfuerzo: Esfuerzo | null;
}

export const PEDIDO_GEMINI: PedidoMotor = { usar: "gemini", modelo: null, esfuerzo: null };

/** Lee lo que manda el navegador (cuerpo o galleta); cualquier cosa rara es Gemini. Pura. */
export function leerPedidoMotor(v: unknown): PedidoMotor {
  if (!v || typeof v !== "object") return PEDIDO_GEMINI;
  const o = v as Record<string, unknown>;
  const usar = o.usar === "claude" || o.u === 1 || o.u === "1" ? "claude" : "gemini";
  if (usar === "gemini") return PEDIDO_GEMINI;
  const modeloCrudo = typeof o.modelo === "string" ? o.modelo : typeof o.m === "string" ? o.m : "";
  const modelo = /^[A-Za-z0-9._:@-]{1,100}$/.test(modeloCrudo) ? modeloCrudo : null;
  return { usar, modelo, esfuerzo: leerEsfuerzo(o.esfuerzo ?? o.e) };
}

/** Nombre de la galleta del interruptor de un ámbito. Pura. */
export function galletaMotor(ambito: AmbitoIA): string {
  return `ia_claude_${ambito}`;
}

/** Valor de la galleta (corto: u=1, m=modelo, e=esfuerzo). Pura. */
export function valorGalletaMotor(p: PedidoMotor): string {
  return encodeURIComponent(JSON.stringify(p.usar === "claude" ? { u: 1, ...(p.modelo ? { m: p.modelo } : {}), ...(p.esfuerzo ? { e: p.esfuerzo } : {}) } : { u: 0 }));
}

/** Lee el pedido desde el encabezado Cookie. Pura. */
export function pedidoDesdeGalletas(cookie: string | null | undefined, ambito: AmbitoIA): PedidoMotor {
  if (!cookie) return PEDIDO_GEMINI;
  const nombre = galletaMotor(ambito);
  for (const parte of cookie.split(";")) {
    const [k, ...resto] = parte.trim().split("=");
    if (k !== nombre) continue;
    try {
      return leerPedidoMotor(JSON.parse(decodeURIComponent(resto.join("="))));
    } catch {
      return PEDIDO_GEMINI;
    }
  }
  return PEDIDO_GEMINI;
}

export interface EstadoTopeClaude {
  bloquea: boolean;
  estado: "libre" | "aviso" | "tope_dia" | "tope_mes";
  porcentajeMes: number;
  motivo: string;
}

export type EleccionMotor = { motor: "claude"; aviso: string | null } | { motor: "gemini"; aviso: string | null } | { motor: null; aviso: string };

/**
 * Decide el motor. Claude si se pidió, hay clave y el tope deja; si no, Gemini
 * con el motivo. Null si no hay ninguno disponible. Pura.
 */
export function elegirMotor(e: { pedido: PedidoMotor; hayClaveClaude: boolean; topeClaude: EstadoTopeClaude | null; hayClaveGemini: boolean }): EleccionMotor {
  const gemini = (aviso: string | null): EleccionMotor =>
    e.hayClaveGemini ? { motor: "gemini", aviso } : { motor: null, aviso: aviso ?? "La IA no está configurada en el panel." };
  if (e.pedido.usar !== "claude") return gemini(null);
  if (!e.hayClaveClaude) return gemini("Falta cargar la clave de Claude en Vercel: respondió Gemini.");
  if (e.topeClaude?.bloquea) return gemini(`Claude está en pausa: ${e.topeClaude.motivo} Respondió Gemini.`);
  const aviso = e.topeClaude?.estado === "aviso" ? `Claude ya usó el ${String(e.topeClaude.porcentajeMes).replace(".", ",")} % de su tope del mes.` : null;
  return { motor: "claude", aviso };
}

/** Agrega el aviso del motor (si lo hay) al final de la respuesta, en una línea aparte. Pura. */
export function textoConAvisoMotor(texto: string, aviso: string | null | undefined): string {
  if (!aviso) return texto;
  return texto ? `${texto}\n\n_${aviso}_` : aviso;
}
