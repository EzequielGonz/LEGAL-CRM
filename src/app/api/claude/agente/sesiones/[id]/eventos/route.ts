import { requireSession } from "@/lib/acceso/autorizacion";
import { claude, mensajeErrorClaude } from "@/lib/claude/cliente";
import { leerSesionAgente } from "@/lib/claude/agente/servidor";
import { procesarEvento, type MemoriaCanal, type PasoUI } from "@/lib/claude/agente/sesion";
import { EVENTOS_CON_PERMISO, esFinDeTurno, taparTexto } from "@/lib/claude/agente/reglas";
import { json, respuestaDeError, UUID } from "@/lib/claude/agente/respuestas";
import { motivoDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
// El canal se corta antes del plazo de Vercel y la pantalla se vuelve a conectar sola.
export const maxDuration = 300;
const PLAZO_MS = 270_000;
const MAX_HISTORIAL = 3000;

/**
 * Canal en vivo de una sesión del agente (eventos del servidor, SSE).
 * 1) Abre el flujo de Anthropic ANTES de leer el historial (así no se pierde nada).
 * 2) Lee el historial, lo manda de una vez y atiende lo que quedó esperando
 *    respuesta (comandos, herramientas del agente y conectores MCP con
 *    confirmación, y herramientas del panel). Si Anthropic espera un pedido
 *    que no está en el historial leído, lo busca aparte: la sesión nunca queda
 *    esperando sin botón.
 * 3) Sigue en vivo sin repetir eventos (por id) hasta que el turno termina.
 * Todo sale tapado (claves y datos personales).
 */
export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const { id } = await props.params;
  if (!UUID.test(id)) return json({ error: "Sesión no válida." }, 400);
  let sesion;
  try {
    sesion = await leerSesionAgente(id);
  } catch (e) {
    return respuestaDeError(e, "eventos");
  }
  if (!sesion) return json({ error: "No existe esa sesión." }, 404);
  const s = sesion;
  // En la preview el canal solo muestra: atender un pedido corre herramientas, confirma ante Anthropic y escribe.
  const soloVer = motivoDiferidoFrenado("usar el agente") !== null;

  const corte = new AbortController();
  request.signal.addEventListener("abort", () => corte.abort());
  const codificador = new TextEncoder();

  const cuerpo = new ReadableStream<Uint8Array>({
    async start(controller) {
      let cerrado = false;
      const enviar = (tipo: string, datos: Record<string, unknown> = {}) => {
        if (cerrado) return;
        try {
          controller.enqueue(codificador.encode(`data: ${JSON.stringify({ tipo, ...datos })}\n\n`));
        } catch {
          cerrado = true;
        }
      };
      const plazo = setTimeout(() => corte.abort(), PLAZO_MS);
      const latido = setInterval(() => enviar("latido"), 20_000);
      const memoria: MemoriaCanal = { nombres: [], confirmados: new Set() };
      const vistos = new Set<string>();
      let porPlazo = false;
      corte.signal.addEventListener("abort", () => {
        porPlazo = !request.signal.aborted;
      });
      // Se toma dentro del try (si falta la clave de Anthropic, el error sale por el canal).
      let api!: ReturnType<typeof claude>["beta"]["sessions"]["events"];
      /** Busca entre los últimos pedidos los que Anthropic espera y este canal no vio, y los atiende (con botón). */
      const atenderFaltantes = async (ids: string[]): Promise<PasoUI[]> => {
        if (soloVer || ids.length === 0) return [];
        const buscados = new Set(ids);
        const salida: PasoUI[] = [];
        try {
          for await (const ev of api.list(s.ma_sesion_id, { types: [...EVENTOS_CON_PERMISO] as any, order: "desc", limit: 100 }, { signal: corte.signal })) {
            const e = ev as any;
            if (!buscados.has(e?.id)) continue;
            buscados.delete(e.id);
            vistos.add(e.id);
            salida.push(...(await procesarEvento(s, e, memoria, false, true)));
            if (buscados.size === 0) break;
          }
        } catch (err) {
          if (corte.signal.aborted) throw err;
          console.error("[agente/faltantes]", err instanceof Error ? err.message : err);
        }
        for (const id of buscados) {
          salida.push({ id: `espera-${id}`, tipo: "error", titulo: "El agente espera una respuesta que no pude leer", detalle: "Tocá «Frenar» para destrabarlo y volvé a pedírselo.", error: true });
        }
        return salida;
      };
      try {
        api = claude().beta.sessions.events;
        const vivo = await api.stream(s.ma_sesion_id, { event_deltas: ["agent.message"] }, { signal: corte.signal });

        // Historial (consolidación): todo lo que pasó, en orden.
        const historial: any[] = [];
        for await (const ev of api.list(s.ma_sesion_id, { order: "asc", limit: 100 }, { signal: corte.signal })) {
          historial.push(ev);
          if (historial.length >= MAX_HISTORIAL) break;
        }
        // Lo que espera respuesta: los ids del último «requires_action», si no hubo movimiento después.
        let esperando = new Set<string>();
        let ultimoEstado: any = null;
        let posEstado = -1;
        let posPedido = -1;
        historial.forEach((ev, i) => {
          if (ev?.type === "session.status_idle" || ev?.type === "session.status_running" || ev?.type === "session.status_terminated") {
            ultimoEstado = ev;
            posEstado = i;
          }
          // Un pedido del dueño todavía sin respuesta (recién enviado) mantiene el canal abierto.
          if (ev?.type === "user.message" || ev?.type === "user.tool_confirmation" || ev?.type === "user.custom_tool_result") posPedido = i;
          if (ev?.type === "user.tool_confirmation" && typeof ev.tool_use_id === "string") memoria.confirmados?.add(ev.tool_use_id);
        });
        if (historial.length >= MAX_HISTORIAL) {
          // Sesión muy larga: el historial leído no llega al final. El estado de ahora se lee aparte.
          for await (const ev of api.list(s.ma_sesion_id, { types: ["session.status_idle", "session.status_running", "session.status_terminated"] as any, order: "desc", limit: 1 }, { signal: corte.signal })) {
            ultimoEstado = ev;
            posEstado = historial.length;
            break;
          }
        }
        if (ultimoEstado?.type === "session.status_idle" && ultimoEstado.stop_reason?.type === "requires_action") esperando = new Set(ultimoEstado.stop_reason.event_ids ?? []);
        const ultimoUso = [...historial].reverse().find((ev) => ev?.type === "session.usage");

        const pasos: PasoUI[] = [];
        for (const ev of historial) {
          if (!ev?.id || !ev.processed_at) continue;
          vistos.add(ev.id);
          if (ev.type === "session.usage" && ev !== ultimoUso) continue;
          pasos.push(...(await procesarEvento(s, ev, memoria, soloVer || !esperando.has(ev.id), esperando.has(ev.id))));
        }
        // Lo que Anthropic espera y no vino en el historial leído (muy largo, o de un subagente): se busca aparte.
        pasos.push(...(await atenderFaltantes([...esperando].filter((id) => !vistos.has(id)))));
        enviar("historial", { pasos });

        // Si el turno ya terminó y no espera nada, no hace falta quedarse escuchando.
        const termino = ultimoEstado ? esFinDeTurno(ultimoEstado) && esperando.size === 0 && posPedido < posEstado : false;
        if (termino) {
          enviar("fin", { motivo: ultimoEstado.stop_reason?.type ?? ultimoEstado.type });
          return;
        }

        for await (const ev of vivo as AsyncIterable<any>) {
          if (ev?.type === "event_delta") {
            const texto = ev.delta?.content?.text;
            if (typeof texto === "string" && texto) enviar("parcial", { eventoId: ev.event_id, texto: taparTexto(texto) });
            continue;
          }
          if (ev?.type === "event_start") continue;
          if (!ev?.id || vistos.has(ev.id)) continue;
          vistos.add(ev.id);
          const nuevos = await procesarEvento(s, ev, memoria, soloVer);
          // Red de seguridad: si el agente queda esperando algo que este canal no vio, se busca y se atiende.
          if (ev.type === "session.status_idle" && ev.stop_reason?.type === "requires_action") {
            nuevos.push(...(await atenderFaltantes(((ev.stop_reason.event_ids ?? []) as string[]).filter((id) => !vistos.has(id)))));
          }
          if (nuevos.length) enviar("pasos", { pasos: nuevos });
          if (esFinDeTurno(ev)) {
            enviar("fin", { motivo: ev.stop_reason?.type ?? ev.type });
            break;
          }
        }
      } catch (e) {
        if (corte.signal.aborted) {
          if (porPlazo) enviar("reconectar");
        } else {
          console.error("[agente/eventos]", e instanceof Error ? e.message : e);
          enviar("error", { mensaje: mensajeErrorClaude(e) });
        }
      } finally {
        clearTimeout(plazo);
        clearInterval(latido);
        corte.abort();
        if (!cerrado) {
          cerrado = true;
          try {
            controller.close();
          } catch {
            // ya cerrado
          }
        }
      }
    },
    cancel() {
      corte.abort();
    },
  });

  return new Response(cuerpo, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", connection: "keep-alive", "x-accel-buffering": "no" } });
}
