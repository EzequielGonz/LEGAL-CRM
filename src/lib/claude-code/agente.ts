/**
 * El bucle del agente programador (11/12, ORDENES 20), sacado de la ruta del chat de Claude Code para
 * que lo usen la ruta (con streaming a la pantalla) y la empresa de agentes de la Oficina (sin pantalla,
 * con un tope en USD por tarea). Mismo comportamiento: trabaja solo en la rama de la sesión, con las
 * herramientas del panel (no hay herramienta para fusionar ni para publicar: eso es del dueño).
 *
 * Solo servidor.
 */
import { claude, esCorteDelUsuario, mensajeErrorClaude } from "@/lib/claude/cliente";
import { parametrosDeModelo, type Esfuerzo, type OpcionModelo } from "@/lib/claude/modelos";
import { avisoDeCorte, type MensajeClaude } from "@/lib/claude/mensajes";
import { costoClaudeUsd, tokensEstimados, usoDeRespuesta, type UsoClaude } from "@/lib/claude/precios";
import { chequearTopeClaude, vaciarCachePresupuestoClaude } from "@/lib/presupuesto/servidor";
import { anotarGastoClaude } from "@/lib/presupuesto/llamada";
import { definicionesHerramientas, resumenHerramienta, validarEntradaHerramienta } from "./herramientas";
import { ejecutarHerramienta } from "./ejecutor";
import { sistemaAgente } from "./sistema";
import type { HerramientaUsada } from "./servidor";

/** Tokens que ocupan las definiciones de las herramientas en cada paso (cota alta para el tope por tarea). */
const TOKENS_HERRAMIENTAS = 3_000;
const SALIDA_POR_PASO = 32_000;

export interface ResultadoAgente {
  textos: string[];
  usadas: HerramientaUsada[];
  estado: "ok" | "cortado" | "error";
  error: string | null;
  aviso: string | null;
  total: Required<UsoClaude>;
  costoUsd: number;
}

/**
 * Cuántos tokens de salida se pueden pedir en el próximo paso sin pasar el tope de la tarea (se cuenta
 * la entrada con el precio más alto del modelo). Pura.
 */
export function salidaDentroDelTope(topeUsd: number, gastadoUsd: number, entradaTokens: number, precio: OpcionModelo["precio"]): number {
  const pe = Math.max(precio.entradaMillon, precio.tramoLargo?.entradaMillon ?? 0);
  const ps = Math.max(precio.salidaMillon, precio.tramoLargo?.salidaMillon ?? 0);
  const libre = topeUsd - gastadoUsd - (entradaTokens * pe) / 1_000_000;
  if (libre <= 0 || ps <= 0) return 0;
  return Math.min(SALIDA_POR_PASO, Math.floor((libre * 1_000_000) / ps));
}

export async function correrAgenteCode(o: {
  sesion: { id: string; rama: string };
  modelo: OpcionModelo;
  esfuerzo: Esfuerzo | null;
  /** Historial armado con `armarMensajesClaude`; se completa con las respuestas del agente. */
  mensajes: MensajeClaude[];
  inicio: number;
  plazoMs: number;
  maxPasos: number;
  senal?: AbortSignal;
  /** Tope en USD de este pedido: antes de cada paso se calcula cuánto puede escribir sin pasarse. */
  topeUsd?: number | null;
  /** Eventos para la pantalla (texto, pensando, herramienta, resultado, cambios). */
  enviar?: (ev: Record<string, unknown>) => void;
  /** Para poder cortar el stream en curso desde afuera. */
  alStream?: (s: { abort: () => void } | null) => void;
  /** Orden 22: el núcleo común del Cerebro (`contextoDelCerebro`), fijo durante todo el pedido. */
  contexto?: string | null;
}): Promise<ResultadoAgente> {
  const { sesion, modelo, esfuerzo, mensajes } = o;
  const enviar = o.enviar ?? (() => undefined);
  const herramientasApi = definicionesHerramientas();
  const sistema = o.contexto ? `${sistemaAgente(sesion.rama)}\n\n${o.contexto}` : sistemaAgente(sesion.rama);
  const textos: string[] = [];
  const usadas: HerramientaUsada[] = [];
  let estado: "ok" | "cortado" | "error" = "ok";
  let error: string | null = null;
  let aviso: string | null = null;
  const total: Required<UsoClaude> = { entrada: 0, salida: 0, cacheEscritura: 0, cacheLectura: 0 };
  let costoTotal = 0;

  for (let paso = 0; paso < o.maxPasos; paso++) {
    if (o.senal?.aborted) {
      estado = "cortado";
      break;
    }
    if (Date.now() - o.inicio > o.plazoMs) {
      aviso = "Llegué al tiempo máximo de este mensaje. Escribí «seguí» y continúo desde acá.";
      break;
    }
    if (paso > 0) {
      vaciarCachePresupuestoClaude();
      const t = await chequearTopeClaude();
      if (t.bloquea) {
        aviso = `Paré porque Claude llegó al tope: ${t.motivo}`;
        break;
      }
    }
    let objetivoSalida = SALIDA_POR_PASO;
    if (o.topeUsd !== null && o.topeUsd !== undefined) {
      const entrada = tokensEstimados(sistema + JSON.stringify(mensajes)) + TOKENS_HERRAMIENTAS;
      objetivoSalida = salidaDentroDelTope(o.topeUsd, costoTotal, entrada, modelo.precio);
      if (objetivoSalida < 1_024) {
        aviso = `Paré al llegar al tope de esta tarea (USD ${o.topeUsd.toFixed(2)}).`;
        break;
      }
    }

    const llamadaInicio = Date.now();
    const stream = claude().messages.stream({
      model: modelo.id,
      ...parametrosDeModelo(modelo, esfuerzo, objetivoSalida),
      system: sistema,
      tools: herramientasApi,
      tool_choice: { type: "auto" },
      cache_control: { type: "ephemeral" },
      messages: mensajes,
    } as any);
    o.alStream?.(stream);
    let textoPaso = "";
    let final: any;
    try {
      for await (const ev of stream as AsyncIterable<any>) {
        if (ev.type === "content_block_delta") {
          if (ev.delta?.type === "text_delta") {
            textoPaso += ev.delta.text;
            enviar({ tipo: "texto", texto: ev.delta.text });
          } else if (ev.delta?.type === "thinking_delta") {
            enviar({ tipo: "pensando", texto: ev.delta.thinking });
          }
        } else if (ev.type === "content_block_start" && ev.content_block?.type === "text" && textos.length + (textoPaso ? 1 : 0) > 0) {
          enviar({ tipo: "texto", texto: "\n\n" });
        }
      }
      final = await stream.finalMessage();
    } catch (e) {
      const actual: any = (stream as any).currentMessage;
      const parcial = actual?.usage ? usoDeRespuesta(actual.usage) : null;
      const uso = { entrada: Math.max(parcial?.entrada ?? 0, tokensEstimados(JSON.stringify(mensajes))), salida: Math.max(parcial?.salida ?? 0, tokensEstimados(textoPaso)) };
      const cortado = esCorteDelUsuario(e) || !!o.senal?.aborted;
      const usoCobrado = cortado || textoPaso ? uso : { entrada: 0, salida: 0 };
      await anotarGastoClaude({ origen: "code", modelo: modelo.id, precio: modelo.precio, uso: usoCobrado, codeSesionId: sesion.id, latenciaMs: Date.now() - llamadaInicio, resultado: cortado ? "cortado" : "error", error: cortado ? null : mensajeErrorClaude(e) });
      total.entrada += usoCobrado.entrada;
      total.salida += usoCobrado.salida;
      costoTotal += costoClaudeUsd(usoCobrado, modelo.precio);
      if (textoPaso) textos.push(textoPaso);
      if (cortado) estado = "cortado";
      else {
        estado = "error";
        error = mensajeErrorClaude(e);
      }
      break;
    } finally {
      o.alStream?.(null);
    }

    const uso = usoDeRespuesta(final.usage);
    total.entrada += uso.entrada;
    total.salida += uso.salida;
    total.cacheEscritura += uso.cacheEscritura;
    total.cacheLectura += uso.cacheLectura;
    costoTotal += costoClaudeUsd(uso, modelo.precio);
    await anotarGastoClaude({ origen: "code", modelo: modelo.id, precio: modelo.precio, uso, codeSesionId: sesion.id, latenciaMs: Date.now() - llamadaInicio, resultado: final.stop_reason === "refusal" ? "cortado" : textoPaso || final.stop_reason === "tool_use" ? "enviado" : "sin_texto" });
    if (textoPaso) textos.push(textoPaso);

    // Respuesta completa al historial (con pensamiento): la API la necesita tal cual.
    mensajes.push({ role: "assistant", content: final.content });

    if (final.stop_reason !== "tool_use") {
      // max_tokens o refusal: no se ejecuta ninguna herramienta a medio escribir.
      aviso = avisoDeCorte(final.stop_reason);
      if (final.stop_reason === "refusal") estado = "cortado";
      break;
    }

    const resultados: Record<string, unknown>[] = [];
    for (const bloque of (final.content as any[]).filter((b) => b?.type === "tool_use")) {
      const val = validarEntradaHerramienta(bloque.name, bloque.input);
      if (!val.ok) {
        enviar({ tipo: "herramienta", id: bloque.id, nombre: String(bloque.name), resumen: String(bloque.name) });
        enviar({ tipo: "resultado", id: bloque.id, ok: false, resumen: val.error });
        usadas.push({ nombre: String(bloque.name), resumen: val.error, ok: false });
        resultados.push({ type: "tool_result", tool_use_id: bloque.id, content: val.error, is_error: true });
        continue;
      }
      const resumen = resumenHerramienta(val.entrada);
      enviar({ tipo: "herramienta", id: bloque.id, nombre: val.entrada.nombre, resumen });
      const r = await ejecutarHerramienta(val.entrada, sesion.rama);
      enviar({ tipo: "resultado", id: bloque.id, ok: r.ok, resumen: r.resumen });
      if (r.cambio) enviar({ tipo: "cambios" });
      usadas.push({ nombre: val.entrada.nombre, resumen: `${resumen} — ${r.resumen}`, ok: r.ok });
      resultados.push({ type: "tool_result", tool_use_id: bloque.id, content: r.texto, ...(r.ok ? {} : { is_error: true }) });
    }
    mensajes.push({ role: "user", content: resultados as any });
    if (paso === o.maxPasos - 1) aviso = "Llegué al máximo de pasos por mensaje. Escribí «seguí» y continúo desde acá.";
  }

  return { textos, usadas, estado, error, aviso, total, costoUsd: Math.round(costoTotal * 1_000_000) / 1_000_000 };
}
