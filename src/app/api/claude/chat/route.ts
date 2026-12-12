import { GoogleGenAI } from "@google/genai";
import { requireSession } from "@/lib/acceso/autorizacion";
import { AVISO_SIN_CLAVE_CLAUDE, claude, esCorteDelUsuario, hayClaveClaude, listarModelosClaude, mensajeErrorClaude, modeloPredeterminadoEnv } from "@/lib/claude/cliente";
import { elegirModelo, esfuerzoConPensar, esfuerzoParaModelo, leerEsfuerzo, modeloMasBarato, parametrosDeModelo } from "@/lib/claude/modelos";
import { armarMensajesClaude, avisoDeCorte, limpiarTituloGenerado, promptTitulo, tituloAutomatico, validarTextoMensaje } from "@/lib/claude/mensajes";
import { costoClaudeUsd, tokensEstimados, usoDeRespuesta, type UsoClaude } from "@/lib/claude/precios";
import { validarAdjuntos, type AdjuntoDatos } from "@/lib/claude/adjuntos";
import { leerEstilo, textoSistema, validarInstrucciones } from "@/lib/claude/estilos";
import { busquedasDeUso, citasDeBloques, costoBusquedasUsd, herramientaBusqueda } from "@/lib/claude/busqueda";
import { AVISO_FALTA_MIGRACION, actualizarChat, crearChat, esIdValido, faltaMigracion, guardarMensaje, leerChat, leerHistorial, marcarReemplazados } from "@/lib/claude/servidor";
import { ID_GEMINI, declaracionesClaude, declaracionesGemini, esGemini, etiquetaConsulta } from "@/lib/claude/conexiones";
import { ejecutarConexion } from "@/lib/claude/conexiones-servidor";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { llamarGemini } from "@/lib/presupuesto/llamada";
import { chequearTopeClaude, vaciarCachePresupuestoClaude } from "@/lib/presupuesto/servidor";
import { anotarGastoClaude } from "@/lib/presupuesto/llamada";
import { contextoDelCerebro } from "@/lib/cerebro/nucleo/contexto-servidor";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";

export const dynamic = "force-dynamic";
// Respuestas largas con pensamiento: el plazo largo de la casa.
export const maxDuration = 300;

function hoy(): string {
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "full", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
}

/** Tras una pausa del servidor (búsquedas largas) se sigue la misma respuesta hasta este máximo de vueltas. */
const MAX_VUELTAS = 8;

const json = (cuerpo: unknown, status: number) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

/**
 * Un mensaje al chat de Claude, con la respuesta en streaming.
 * body: { chatId?, accion?: "enviar" | "regenerar" | "editar", mensajeId?, texto?, adjuntos?, modelo?, esfuerzo?,
 *         pensarMas?, instrucciones?, estilo?, busquedaWeb? }. Sin chatId crea el chat.
 *  - regenerar: vuelve a generar la última respuesta (la anterior queda guardada como reemplazada).
 *  - editar: reemplaza el último mensaje del usuario (mensajeId) y todo lo que le siguió.
 * Responde líneas JSON (NDJSON): inicio · pensando · buscando · texto · titulo · fin | error.
 * «Detener» corta la conexión: lo escrito hasta ahí se guarda como «cortado» y su gasto se anota.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  // Gemini es elegible en el selector: pasa por el tope de Gemini (USD 30 al mes) y su control de gasto.
  const esG = esGemini(body?.modelo);
  if (esG && !(process.env.GEMINI_API_KEY ?? "").trim()) return json({ error: "Falta la clave de Gemini en Vercel." }, 503);
  if (!esG && !hayClaveClaude()) return json({ error: AVISO_SIN_CLAVE_CLAUDE }, 503);
  const conexiones = body?.conexiones !== false;
  const accion: "enviar" | "regenerar" | "editar" = body?.accion === "regenerar" || body?.accion === "editar" ? body.accion : "enviar";
  const hayChatId = body?.chatId !== undefined && body?.chatId !== null;
  if (hayChatId && !esIdValido(body.chatId)) return json({ error: "Chat no válido." }, 400);
  if (accion !== "enviar" && !hayChatId) return json({ error: "Falta el chat." }, 400);
  if (accion === "editar" && !esIdValido(body?.mensajeId)) return json({ error: "Mensaje no válido." }, 400);

  // Tope de Claude (USD 100 al mes, separado del de Gemini): al 100 % no se llama.
  const tope = esG ? { bloquea: false, estado: "ok", motivo: "" } : await chequearTopeClaude();
  if (tope.bloquea) return json({ error: `Claude está en pausa: ${tope.motivo}` }, 409);

  let lista: Awaited<ReturnType<typeof listarModelosClaude>> = [];
  let modelo: NonNullable<ReturnType<typeof elegirModelo>>;
  if (esG) {
    modelo = { id: ID_GEMINI, nombre: "Gemini", esfuerzos: [], imagenes: true, pdf: true, pensamientoAdaptativo: false, precio: { entradaMillon: 0, salidaMillon: 0, estimado: true } } as unknown as typeof modelo;
  } else {
    try {
      lista = await listarModelosClaude();
    } catch (e) {
      return json({ error: `No pude leer los modelos de Claude: ${mensajeErrorClaude(e)}` }, 502);
    }
    const elegido = elegirModelo(lista, typeof body?.modelo === "string" ? body.modelo : null, modeloPredeterminadoEnv());
    if (!elegido) return json({ error: "La cuenta de Claude no tiene modelos disponibles." }, 502);
    modelo = elegido;
  }
  const esfuerzoBase = esfuerzoParaModelo(modelo, leerEsfuerzo(body?.esfuerzo));
  const esfuerzo = esfuerzoConPensar(modelo, esfuerzoBase, body?.pensarMas === true);

  const instr = validarInstrucciones(body?.instrucciones);
  if (!instr.ok) return json({ error: instr.error }, 400);
  const traeAjustes = { instrucciones: body?.instrucciones !== undefined, estilo: body?.estilo !== undefined, busqueda: typeof body?.busquedaWeb === "boolean" };

  // Adjuntos nuevos (al editar sin adjuntos nuevos se conservan los del mensaje original).
  const adjNuevos = validarAdjuntos(body?.adjuntos, { imagenes: modelo.imagenes, pdf: modelo.pdf });
  if (!adjNuevos.ok) return json({ error: adjNuevos.error }, 400);

  // El chat: el pedido o uno nuevo con título automático.
  let chatId: string;
  let esNuevo = false;
  let historial: { id: string; rol: "usuario" | "claude"; texto: string; adjuntos: AdjuntoDatos[] }[] = [];
  let instrucciones: string | null = instr.texto;
  let estilo = leerEstilo(body?.estilo);
  let busquedaWeb = body?.busquedaWeb === true && !esG;
  let textoUsuario = "";
  let adjuntosUsuario: AdjuntoDatos[] = adjNuevos.adjuntos;
  let mensajeUsuarioId: string | null = null;
  try {
    if (hayChatId) {
      const r = await leerChat(body.chatId);
      if (!r) return json({ error: "No encontré ese chat." }, 404);
      if (r.chat.archivado_at) return json({ error: "Ese chat está archivado: restauralo para seguir." }, 409);
      chatId = r.chat.id;
      if (!traeAjustes.instrucciones) instrucciones = r.chat.instrucciones;
      if (!traeAjustes.estilo) estilo = r.chat.estilo;
      if (!traeAjustes.busqueda) busquedaWeb = r.chat.busqueda_web;
      const todo = (await leerHistorial(chatId)).filter((m) => m.estado !== "error");
      if (accion === "regenerar") {
        const i = todo.map((m) => m.rol).lastIndexOf("usuario");
        if (i < 0) return json({ error: "No hay un mensaje para volver a responder." }, 400);
        historial = todo.slice(0, i + 1);
        mensajeUsuarioId = todo[i].id;
        await marcarReemplazados(chatId, mensajeUsuarioId, false);
      } else if (accion === "editar") {
        const i = todo.map((m) => m.rol).lastIndexOf("usuario");
        if (i < 0 || todo[i].id !== body.mensajeId) return json({ error: "Solo se puede editar tu último mensaje." }, 409);
        if (!adjNuevos.adjuntos.length && !Array.isArray(body?.adjuntos)) adjuntosUsuario = todo[i].adjuntos;
        historial = todo.slice(0, i);
        await marcarReemplazados(chatId, body.mensajeId, true);
      } else {
        historial = todo;
      }
      await actualizarChat(chatId, {
        modelo: modelo.id,
        esfuerzo: esfuerzoBase,
        ...(traeAjustes.instrucciones ? { instrucciones } : {}),
        ...(traeAjustes.estilo ? { estilo } : {}),
        ...(traeAjustes.busqueda ? { busqueda_web: busquedaWeb } : {}),
      });
    } else {
      esNuevo = true;
    }
  } catch (e) {
    if (faltaMigracion(e as any)) return json({ error: AVISO_FALTA_MIGRACION }, 503);
    return json({ error: "No se pudo leer el chat." }, 500);
  }

  if (accion !== "regenerar") {
    const v = validarTextoMensaje(body?.texto, adjuntosUsuario.length > 0);
    if (!v.ok) return json({ error: v.error }, 400);
    textoUsuario = v.texto;
  } else {
    textoUsuario = historial[historial.length - 1]?.texto ?? "";
  }

  try {
    if (esNuevo) {
      chatId = (await crearChat({ titulo: tituloAutomatico(textoUsuario || adjuntosUsuario[0]?.nombre || ""), modelo: modelo.id, esfuerzo: esfuerzoBase, instrucciones, estilo, busquedaWeb })).id;
    } else chatId = body.chatId;
  } catch (e) {
    if (faltaMigracion(e as any)) return json({ error: AVISO_FALTA_MIGRACION }, 503);
    return json({ error: "No se pudo crear el chat." }, 500);
  }
  if (accion !== "regenerar") {
    mensajeUsuarioId = await guardarMensaje({ chatId, rol: "usuario", texto: textoUsuario, adjuntos: adjuntosUsuario });
    historial = [...historial, { id: mensajeUsuarioId ?? "", rol: "usuario", texto: textoUsuario, adjuntos: adjuntosUsuario }];
  }
  const mensajes = armarMensajesClaude(historial.map((m) => ({ rol: m.rol, texto: m.texto, adjuntos: m.adjuntos })));
  if (mensajes.length === 0) return json({ error: "No hay nada para mandar." }, 400);

  const inicio = Date.now();
  const codificar = new TextEncoder();
  // Orden 22: el chat toma su contexto del núcleo común del Cerebro (lo mismo que las demás piezas).
  const sistema = [textoSistema({ hoy: hoy(), instrucciones, estilo, busquedaWeb: busquedaWeb && !esG, conexiones }), await contextoDelCerebro({ para: "chat_claude" })].filter(Boolean).join("\n\n");
  const herramientas = [...(conexiones ? declaracionesClaude() : []), ...(busquedaWeb && !esG ? [herramientaBusqueda(modelo.pensamientoAdaptativo)] : [])];
  let actual: ReturnType<ReturnType<typeof claude>["messages"]["stream"]> | null = null;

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
      const alCortar = () => actual?.abort();
      request.signal.addEventListener("abort", alCortar);
      enviar({ tipo: "inicio", chatId, mensajeUsuarioId, modelo: modelo.id, nombreModelo: modelo.nombre, esfuerzo, aviso: tope.estado === "aviso" ? tope.motivo : null });

      let texto = "";
      let pensamiento = "";
      let estado: "ok" | "cortado" | "error" = "ok";
      let error: string | null = null;
      const uso: Required<UsoClaude> = { entrada: 0, salida: 0, cacheEscritura: 0, cacheLectura: 0 };
      let aviso: string | null = null;
      let busquedas = 0;
      let busquedasVistas = 0;
      const contenido: unknown[] = [];
      const consultas: string[] = [];
      const usoGemini = { entrada: 0, salida: 0 };
      let seguirMensajes: unknown[] = mensajes;
      try {
        if (esG) {
          const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
          const contents: any[] = historial
            .filter((m) => m.texto.trim() || m.adjuntos.length)
            .map((m, i, todos) => ({
              role: m.rol === "usuario" ? "user" : "model",
              parts: [...(m.texto.trim() ? [{ text: m.texto }] : []), ...(m.rol === "usuario" && i >= todos.length - 2 ? m.adjuntos.map((x) => ({ inlineData: { mimeType: x.tipo, data: x.datos } })) : [])],
            }));
          const decl = conexiones ? declaracionesGemini() : [];
          for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
            const r = await llamarGemini({ quien: { rubroId: null }, uso: "conversacion", herramientas: ["claude_chat"], tiempoMaximoMs: 55_000, senal: request.signal }, (senal) =>
              ai.models.generateContent({ model: identificadorModelo(), contents, config: { systemInstruction: sistema, ...(decl.length ? { tools: [{ functionDeclarations: decl as any }] } : {}), abortSignal: senal } })
            );
            if (r.frenada) {
              estado = "error";
              error = `Gemini está en pausa: ${r.decision.motivo || "se llegó al tope del mes."}`;
              break;
            }
            const resp: any = r.respuesta;
            usoGemini.entrada += resp.usageMetadata?.promptTokenCount ?? 0;
            usoGemini.salida += (resp.usageMetadata?.candidatesTokenCount ?? 0) + (resp.usageMetadata?.thoughtsTokenCount ?? 0);
            const partes: any[] = resp.candidates?.[0]?.content?.parts ?? [];
            const llamadas = partes.filter((x) => x.functionCall);
            if (llamadas.length === 0) {
              texto = partes.filter((x) => typeof x.text === "string").map((x) => x.text).join("").trim();
              if (texto) enviar({ tipo: "texto", texto });
              break;
            }
            contents.push({ role: "model", parts: partes });
            const respuestas: any[] = [];
            for (const x of llamadas) {
              const nombre = String(x.functionCall.name ?? "");
              const args = (x.functionCall.args ?? {}) as Record<string, unknown>;
              const etiqueta = etiquetaConsulta(nombre, args);
              if (!consultas.includes(etiqueta)) consultas.push(etiqueta);
              enviar({ tipo: "herramienta", etiqueta });
              respuestas.push({ functionResponse: { ...(x.functionCall.id ? { id: x.functionCall.id } : {}), name: nombre, response: await ejecutarConexion(nombre, args) } });
            }
            contents.push({ role: "user", parts: respuestas });
          }
          uso.entrada = usoGemini.entrada;
          uso.salida = usoGemini.salida;
        } else
        for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
          const stream = claude().messages.stream({
            model: modelo.id,
            ...parametrosDeModelo(modelo, esfuerzo, 64_000),
            system: sistema,
            messages: seguirMensajes,
            ...(herramientas.length ? { tools: herramientas } : {}),
          } as any);
          actual = stream;
          if (request.signal.aborted) stream.abort();
          for await (const ev of stream as AsyncIterable<any>) {
            if (ev.type === "content_block_delta") {
              if (ev.delta?.type === "text_delta") {
                texto += ev.delta.text;
                enviar({ tipo: "texto", texto: ev.delta.text });
              } else if (ev.delta?.type === "thinking_delta") {
                pensamiento += ev.delta.thinking;
                enviar({ tipo: "pensando", texto: ev.delta.thinking });
              }
            } else if (ev.type === "content_block_start" && ev.content_block?.type === "server_tool_use" && ev.content_block?.name === "web_search") {
              busquedasVistas++;
              enviar({ tipo: "buscando" });
            }
          }
          const final: any = await stream.finalMessage();
          const u = usoDeRespuesta(final.usage);
          uso.entrada += u.entrada;
          uso.salida += u.salida;
          uso.cacheEscritura += u.cacheEscritura;
          uso.cacheLectura += u.cacheLectura;
          busquedas += busquedasDeUso(final.usage);
          contenido.push(...(final.content ?? []));
          if (final.stop_reason === "pause_turn" && vuelta < MAX_VUELTAS - 1) {
            seguirMensajes = [...(seguirMensajes as unknown[]), { role: "assistant", content: final.content }];
            continue;
          }
          if (final.stop_reason === "tool_use" && vuelta < MAX_VUELTAS - 1) {
            const pedidas = ((final.content ?? []) as any[]).filter((b) => b?.type === "tool_use");
            const resultados: unknown[] = [];
            for (const b of pedidas) {
              const etiqueta = etiquetaConsulta(String(b.name), b.input);
              if (!consultas.includes(etiqueta)) consultas.push(etiqueta);
              enviar({ tipo: "herramienta", etiqueta });
              const salida = await ejecutarConexion(String(b.name), (b.input ?? {}) as Record<string, unknown>);
              resultados.push({ type: "tool_result", tool_use_id: String(b.id), content: JSON.stringify(salida).slice(0, 30_000), ...("error" in salida ? { is_error: true } : {}) });
            }
            seguirMensajes = [...(seguirMensajes as unknown[]), { role: "assistant", content: final.content }, { role: "user", content: resultados }];
            continue;
          }
          aviso = avisoDeCorte(final.stop_reason);
          if (final.stop_reason === "refusal") estado = "cortado";
          break;
        }
      } catch (e) {
        const parcial = actual?.currentMessage?.usage ? usoDeRespuesta(actual.currentMessage.usage) : null;
        // Sin uso informado, se estima (mejor contar de más que de menos para el tope).
        uso.entrada = Math.max(uso.entrada, parcial?.entrada ?? 0, tokensEstimados(JSON.stringify(mensajes)));
        uso.salida = Math.max(uso.salida, parcial?.salida ?? 0, tokensEstimados(texto));
        if (esCorteDelUsuario(e) || request.signal.aborted) {
          estado = "cortado";
        } else {
          estado = "error";
          error = mensajeErrorClaude(e);
          console.error("[claude/chat]", error);
          // Si no llegó a responder nada, no se cobra (el pedido falló antes).
          if (!texto && busquedasVistas === 0) {
            uso.entrada = 0;
            uso.salida = 0;
          }
        }
      } finally {
        request.signal.removeEventListener("abort", alCortar);
      }

      busquedas = Math.max(busquedas, busquedasVistas);
      const extraUsd = costoBusquedasUsd(busquedas);
      const costoUsd = esG ? 0 : Math.round((costoClaudeUsd(uso, modelo.precio) + extraUsd) * 1_000_000) / 1_000_000;
      const citas = citasDeBloques(contenido);
      const [mensajeId] = await Promise.all([
        texto || estado !== "error"
          ? guardarMensaje({ chatId, rol: "claude", texto: aviso && !texto ? aviso : texto, modelo: modelo.id, esfuerzo, estado, tokensEntrada: uso.entrada, tokensSalida: uso.salida, costoUsd, error, pensamiento, citas, herramientas: consultas, busquedas })
          : Promise.resolve(null),
        esG ? Promise.resolve() : anotarGastoClaude({ origen: "chat", modelo: modelo.id, precio: modelo.precio, uso, extraUsd, chatId, latenciaMs: Date.now() - inicio, resultado: estado === "error" ? "error" : estado === "cortado" ? "cortado" : texto ? "enviado" : "sin_texto", error }),
        actualizarChat(chatId, {}).catch(() => null),
      ]);
      // Orden 22: la respuesta que usó datos del panel queda en la bitácora común del Cerebro.
      if (texto) anotarAlTerminar({ pieza: "chat_claude", rol: "chat", queHizo: consultas.length > 0 ? `Respondió en el chat de Claude con datos del panel: ${consultas.join(", ")}.` : `Respondió en el chat de Claude (${modelo.id.includes("gemini") ? "Gemini" : "Claude"}).`, referencia: `chat ${chatId}` });

      // Título automático con el modelo más barato de la lista (solo en el chat nuevo y si respondió bien).
      if (esNuevo && estado === "ok" && texto && !esG) {
        const barato = modeloMasBarato(lista);
        if (barato) {
          try {
            const t0 = Date.now();
            const r: any = await claude().messages.create(
              {
                model: barato.id,
                max_tokens: 400,
                ...(barato.esfuerzos.includes("low") ? { output_config: { effort: "low" } } : {}),
                messages: [{ role: "user", content: promptTitulo(textoUsuario, texto) }],
              } as any,
              { timeout: 15_000, maxRetries: 0 }
            );
            const usoT = usoDeRespuesta(r.usage);
            await anotarGastoClaude({ origen: "chat", modelo: barato.id, precio: barato.precio, uso: usoT, chatId, latenciaMs: Date.now() - t0, resultado: "enviado" });
            const titulo = limpiarTituloGenerado(((r.content ?? []) as any[]).filter((b) => b?.type === "text").map((b) => b.text).join(" "));
            if (titulo) {
              await actualizarChat(chatId, { titulo });
              enviar({ tipo: "titulo", chatId, titulo });
            }
          } catch {
            /* queda el título de la primera línea */
          }
        }
      }
      vaciarCachePresupuestoClaude();
      if (estado === "error") enviar({ tipo: "error", mensaje: error, chatId });
      else enviar({ tipo: "fin", chatId, mensajeId, estado, aviso, costoUsd, herramientas: consultas, tokensEntrada: uso.entrada, tokensSalida: uso.salida, busquedas, citas, precioEstimado: modelo.precio.estimado });
      cerrado = true;
      try {
        control.close();
      } catch {
        /* ya cerrado por el navegador */
      }
    },
    cancel() {
      actual?.abort();
    },
  });

  return new Response(cuerpo, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
