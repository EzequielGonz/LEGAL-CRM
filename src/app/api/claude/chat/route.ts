import { requireSession } from "@/lib/acceso/autorizacion";
import { AVISO_SIN_CLAVE_CLAUDE, claude, esCorteDelUsuario, hayClaveClaude, mensajeErrorClaude, resolverModeloClaude } from "@/lib/claude/cliente";
import { esfuerzoParaModelo, leerEsfuerzo, parametrosDeModelo } from "@/lib/claude/modelos";
import { armarMensajesClaude, avisoDeCorte, tituloAutomatico, validarTextoMensaje } from "@/lib/claude/mensajes";
import { costoClaudeUsd, tokensEstimados, usoDeRespuesta, type UsoClaude } from "@/lib/claude/precios";
import { AVISO_FALTA_MIGRACION, actualizarChat, crearChat, esIdValido, faltaMigracion, guardarMensaje, leerChat } from "@/lib/claude/servidor";
import { chequearTopeClaude, vaciarCachePresupuestoClaude } from "@/lib/presupuesto/servidor";
import { anotarGastoClaude } from "@/lib/presupuesto/llamada";

export const dynamic = "force-dynamic";
// Respuestas largas con pensamiento: el plazo largo de la casa.
export const maxDuration = 300;

/** Instrucciones de sistema cortas: es el chat general de los dueños, como el de claude.ai. */
function sistema(): string {
  const hoy = new Intl.DateTimeFormat("es-AR", { dateStyle: "full", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  return [
    "Sos Claude, el asistente de los dueños de un panel de captación (agencia argentina con cuatro rubros: Jurídico, Coberturas médicas, Autos 0 km y Marketing).",
    "Respondé en español rioplatense con voseo, salvo que te escriban en otro idioma. Usá Markdown cuando ayude (títulos cortos, listas, tablas, bloques de código).",
    "No tenés acceso al panel ni a sus datos desde este chat: si te piden algo del panel, decí que para eso está Jarvis.",
    `Hoy es ${hoy}.`,
  ].join("\n");
}

const json = (cuerpo: unknown, status: number) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

/**
 * Un mensaje al chat de Claude, con la respuesta en streaming.
 * body: { chatId?, texto, modelo?, esfuerzo? }. Sin chatId crea el chat.
 * Responde líneas JSON (NDJSON): inicio · pensando · texto · fin | error.
 * «Detener» corta la conexión: lo escrito hasta ahí se guarda como «cortado» y su gasto se anota.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!hayClaveClaude()) return json({ error: AVISO_SIN_CLAVE_CLAUDE }, 503);
  const body = await request.json().catch(() => ({}));
  const v = validarTextoMensaje(body?.texto);
  if (!v.ok) return json({ error: v.error }, 400);
  if (body?.chatId !== undefined && body?.chatId !== null && !esIdValido(body.chatId)) return json({ error: "Chat no válido." }, 400);

  // Tope de Claude (USD 100 al mes, separado del de Gemini): al 100 % no se llama.
  const tope = await chequearTopeClaude();
  if (tope.bloquea) return json({ error: `Claude está en pausa: ${tope.motivo}` }, 409);

  let modelo;
  try {
    modelo = await resolverModeloClaude(typeof body?.modelo === "string" ? body.modelo : null);
  } catch (e) {
    return json({ error: `No pude leer los modelos de Claude: ${mensajeErrorClaude(e)}` }, 502);
  }
  if (!modelo) return json({ error: "La cuenta de Claude no tiene modelos disponibles." }, 502);
  const esfuerzo = esfuerzoParaModelo(modelo, leerEsfuerzo(body?.esfuerzo));

  // El chat: el pedido o uno nuevo con título automático.
  let chatId: string;
  let historial: { rol: "usuario" | "claude"; texto: string }[] = [];
  try {
    if (body?.chatId) {
      const r = await leerChat(body.chatId);
      if (!r) return json({ error: "No encontré ese chat." }, 404);
      if (r.chat.archivado_at) return json({ error: "Ese chat está archivado: restauralo para seguir." }, 409);
      chatId = r.chat.id;
      historial = r.mensajes.filter((m) => m.estado !== "error").map((m) => ({ rol: m.rol, texto: m.texto }));
      await actualizarChat(chatId, { modelo: modelo.id, esfuerzo });
    } else {
      chatId = (await crearChat({ titulo: tituloAutomatico(v.texto), modelo: modelo.id, esfuerzo })).id;
    }
  } catch (e) {
    if (faltaMigracion(e as any)) return json({ error: AVISO_FALTA_MIGRACION }, 503);
    return json({ error: "No se pudo leer el chat." }, 500);
  }
  await guardarMensaje({ chatId, rol: "usuario", texto: v.texto });
  const mensajes = armarMensajesClaude([...historial, { rol: "usuario", texto: v.texto }]);

  const inicio = Date.now();
  const codificar = new TextEncoder();
  const stream = claude().messages.stream({
    model: modelo.id,
    ...parametrosDeModelo(modelo, esfuerzo, 64_000),
    system: sistema(),
    messages: mensajes,
  } as any);

  const cuerpo = new ReadableStream<Uint8Array>({
    async start(control) {
      let cerrado = false;
      const enviar = (ev: Record<string, unknown>) => {
        if (cerrado) return;
        try {
          control.enqueue(codificar.encode(`${JSON.stringify(ev)}\n`));
        } catch {
          cerrado = true;
        }
      };
      const alCortar = () => stream.abort();
      request.signal.addEventListener("abort", alCortar);
      enviar({ tipo: "inicio", chatId, modelo: modelo.id, nombreModelo: modelo.nombre, esfuerzo, aviso: tope.estado === "aviso" ? tope.motivo : null });

      let texto = "";
      let estado: "ok" | "cortado" | "error" = "ok";
      let error: string | null = null;
      let uso: UsoClaude = { entrada: 0, salida: 0 };
      let aviso: string | null = null;
      try {
        for await (const ev of stream as AsyncIterable<any>) {
          if (ev.type === "content_block_delta") {
            if (ev.delta?.type === "text_delta") {
              texto += ev.delta.text;
              enviar({ tipo: "texto", texto: ev.delta.text });
            } else if (ev.delta?.type === "thinking_delta") {
              enviar({ tipo: "pensando", texto: ev.delta.thinking });
            }
          }
        }
        const final: any = await stream.finalMessage();
        uso = usoDeRespuesta(final.usage);
        aviso = avisoDeCorte(final.stop_reason);
        if (final.stop_reason === "refusal") estado = "cortado";
      } catch (e) {
        const actual: any = stream.currentMessage;
        const parcial = actual?.usage ? usoDeRespuesta(actual.usage) : null;
        // Sin uso informado, se estima (mejor contar de más que de menos para el tope).
        uso = { entrada: Math.max(parcial?.entrada ?? 0, tokensEstimados(JSON.stringify(mensajes))), salida: Math.max(parcial?.salida ?? 0, tokensEstimados(texto)) };
        if (esCorteDelUsuario(e) || request.signal.aborted) {
          estado = "cortado";
        } else {
          estado = "error";
          error = mensajeErrorClaude(e);
          console.error("[claude/chat]", error);
          // Si no llegó a responder nada, no se cobra (el pedido falló antes).
          if (!texto) uso = { entrada: 0, salida: 0 };
        }
      } finally {
        request.signal.removeEventListener("abort", alCortar);
      }

      const costoUsd = costoClaudeUsd(uso, modelo.precio);
      await Promise.all([
        texto || estado !== "error"
          ? guardarMensaje({ chatId, rol: "claude", texto: aviso && !texto ? aviso : texto, modelo: modelo.id, esfuerzo, estado, tokensEntrada: uso.entrada, tokensSalida: uso.salida, costoUsd, error })
          : Promise.resolve(null),
        anotarGastoClaude({ origen: "chat", modelo: modelo.id, precio: modelo.precio, uso, chatId, latenciaMs: Date.now() - inicio, resultado: estado === "error" ? "error" : estado === "cortado" ? "cortado" : texto ? "enviado" : "sin_texto", error }),
        actualizarChat(chatId, {}).catch(() => null),
      ]);
      vaciarCachePresupuestoClaude();
      if (estado === "error") enviar({ tipo: "error", mensaje: error, chatId });
      else enviar({ tipo: "fin", chatId, estado, aviso, costoUsd, tokensEntrada: uso.entrada, tokensSalida: uso.salida, precioEstimado: modelo.precio.estimado });
      cerrado = true;
      try {
        control.close();
      } catch {
        /* ya cerrado por el navegador */
      }
    },
    cancel() {
      stream.abort();
    },
  });

  return new Response(cuerpo, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
