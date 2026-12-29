/**
 * Motor de IA común: Gemini o Claude (11/12, ORDENES 19). Lado servidor.
 *
 * Lo usan Jarvis (/asistente y la hoja flotante), la Oficina y, cuando se
 * enchufe, el Cerebro. El navegador manda qué quiere (interruptor «Usar
 * Claude»: en el cuerpo como `motor`, o en la galleta del ámbito); acá se
 * decide con la regla pura `elegirMotor` (clave cargada y tope del mes) y se
 * resuelve el modelo con la API de modelos. Apagado, todo sigue con Gemini.
 */
import { chequearTopeClaude } from "@/lib/presupuesto/servidor";
import { anotarGastoClaude } from "@/lib/presupuesto/llamada";
import { claude, hayClaveClaude, mensajeErrorClaude, resolverModeloClaude } from "@/lib/claude/cliente";
import { parametrosDeModelo, type Esfuerzo, type OpcionModelo } from "@/lib/claude/modelos";
import { avisoDeCorte, textoDeBloques } from "@/lib/claude/mensajes";
import { costoClaudeUsd, usoDeRespuesta, type OrigenGastoClaude } from "@/lib/claude/precios";
import { conciliarGasto, reservarGasto } from "@/lib/ia/reserva-servidor";
import { elegirMotor, leerPedidoMotor, pedidoDesdeGalletas, PEDIDO_GEMINI, type AmbitoIA, type PedidoMotor } from "./eleccion";

export interface MotorClaude {
  modelo: OpcionModelo;
  esfuerzo: Esfuerzo | null;
}

export type MotorResuelto = { motor: "claude"; claude: MotorClaude; aviso: string | null } | { motor: "gemini"; aviso: string | null } | { motor: null; aviso: string };

/** Lo que pidió el navegador: `motor` en el cuerpo manda; si no viene, la galleta del ámbito. */
export function pedidoMotorDeRequest(request: Request, body: unknown, ambito: AmbitoIA): PedidoMotor {
  const enCuerpo = body && typeof body === "object" ? (body as Record<string, unknown>).motor : undefined;
  if (enCuerpo !== undefined && enCuerpo !== null) return leerPedidoMotor(enCuerpo);
  return pedidoDesdeGalletas(request.headers.get("cookie"), ambito);
}

/** Decide el motor de un pedido. Nunca lanza: ante cualquier problema con Claude, sigue Gemini con el aviso. */
export async function resolverMotor(pedido: PedidoMotor, opciones: { hayClaveGemini?: boolean } = {}): Promise<MotorResuelto> {
  const hayClaveGemini = opciones.hayClaveGemini ?? !!process.env.GEMINI_API_KEY;
  const quiereClaude = pedido.usar === "claude";
  const clave = quiereClaude && hayClaveClaude();
  const tope = clave ? await chequearTopeClaude() : null;
  const eleccion = elegirMotor({ pedido, hayClaveClaude: clave, topeClaude: tope, hayClaveGemini });
  if (eleccion.motor !== "claude") return eleccion;
  try {
    const modelo = await resolverModeloClaude(pedido.modelo);
    if (!modelo) throw new Error("sin modelos");
    return { motor: "claude", claude: { modelo, esfuerzo: pedido.esfuerzo }, aviso: eleccion.aviso };
  } catch (e) {
    const motivo = e instanceof Error && e.message === "sin modelos" ? "la cuenta no tiene modelos disponibles" : mensajeErrorClaude(e).replace(/\.$/, "").toLowerCase();
    return elegirMotor({ pedido: PEDIDO_GEMINI, hayClaveClaude: false, topeClaude: null, hayClaveGemini }).motor === "gemini"
      ? { motor: "gemini", aviso: `No pude usar Claude (${motivo}): respondió Gemini.` }
      : { motor: null, aviso: `No pude usar Claude (${motivo}).` };
  }
}

/** Atajo: lee el pedido (cuerpo o galleta) y resuelve el motor. */
export async function motorDeRequest(request: Request, body: unknown, ambito: AmbitoIA, opciones: { hayClaveGemini?: boolean } = {}): Promise<MotorResuelto> {
  return resolverMotor(pedidoMotorDeRequest(request, body, ambito), opciones);
}

export interface TextoClaude {
  texto: string;
  tokensEntrada: number;
  tokensSalida: number;
  costoUsd: number;
}

/**
 * Una llamada a Claude sin herramientas (texto o JSON pedido en el prompt), con
 * tiempo máximo y gasto anotado en claude_gasto. Lanza con un mensaje claro si falla.
 */
export async function generarTextoClaude(o: {
  motor: MotorClaude;
  prompt: string;
  sistema?: string;
  origen: OrigenGastoClaude;
  maxTokens?: number;
  tiempoMaximoMs?: number;
  etiqueta?: string;
}): Promise<TextoClaude> {
  const inicio = Date.now();
  const params = parametrosDeModelo(o.motor.modelo, o.motor.esfuerzo, o.maxTokens ?? 16_000);
  // 25/12 (REL-9): se reserva antes de llamar (entrada estimada más una salida típica) y se concilia con el costo real.
  const entrada = Math.ceil(((o.sistema?.length ?? 0) + o.prompt.length) / 4);
  const salida = Math.min(o.maxTokens ?? 16_000, 4_000);
  const reserva = await reservarGasto({ proveedor: "claude", origen: o.origen, usd: () => costoClaudeUsd({ entrada, salida }, o.motor.modelo.precio) });
  let real: number | null = null;
  try {
    const r = await claude().messages.create(
      {
        model: o.motor.modelo.id,
        ...params,
        ...(o.sistema ? { system: o.sistema } : {}),
        messages: [{ role: "user", content: o.prompt }],
      } as any,
      { timeout: o.tiempoMaximoMs ?? 120_000 }
    );
    const uso = usoDeRespuesta((r as any).usage);
    const texto = textoDeBloques((r as any).content);
    const costoUsd = costoClaudeUsd(uso, o.motor.modelo.precio);
    real = costoUsd;
    await anotarGastoClaude({ origen: o.origen, modelo: o.motor.modelo.id, precio: o.motor.modelo.precio, uso, latenciaMs: Date.now() - inicio, resultado: texto ? "enviado" : "sin_texto", error: avisoDeCorte((r as any).stop_reason) });
    const corte = (r as any).stop_reason === "refusal" ? avisoDeCorte("refusal") : null;
    if (corte) throw new Error(corte);
    return { texto, tokensEntrada: uso.entrada + uso.cacheEscritura + uso.cacheLectura, tokensSalida: uso.salida, costoUsd };
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("Claude no quiso")) throw e;
    const motivo = mensajeErrorClaude(e);
    await anotarGastoClaude({ origen: o.origen, modelo: o.motor.modelo.id, precio: o.motor.modelo.precio, uso: { entrada: 0, salida: 0 }, latenciaMs: Date.now() - inicio, resultado: "error", error: `${o.etiqueta ?? ""} ${motivo}`.trim() });
    throw new Error(motivo);
  } finally {
    await conciliarGasto(reserva, real);
  }
}
