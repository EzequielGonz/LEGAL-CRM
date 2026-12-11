import { randomBytes } from "node:crypto";
import { requireSession } from "@/lib/acceso/autorizacion";
import { AVISO_SIN_CLAVE_CLAUDE, claude, esCorteDelUsuario, hayClaveClaude, mensajeErrorClaude, resolverModeloClaude } from "@/lib/claude/cliente";
import { esfuerzoParaModelo, leerEsfuerzo, parametrosDeModelo } from "@/lib/claude/modelos";
import { armarMensajesClaude, avisoDeCorte, tituloAutomatico, validarTextoMensaje, type MensajeClaude } from "@/lib/claude/mensajes";
import { costoClaudeUsd, tokensEstimados, usoDeRespuesta, type UsoClaude } from "@/lib/claude/precios";
import { esIdValido } from "@/lib/claude/servidor";
import { chequearTopeClaude, vaciarCachePresupuestoClaude } from "@/lib/presupuesto/servidor";
import { anotarGastoClaude } from "@/lib/presupuesto/llamada";
import { AVISO_SIN_TOKEN_GITHUB, crearRama, hayTokenGithub, mensajeErrorGithub, shaDeRama } from "@/lib/github/repo";
import { definicionesHerramientas, resumenHerramienta, validarEntradaHerramienta } from "@/lib/claude-code/herramientas";
import { ejecutarHerramienta } from "@/lib/claude-code/ejecutor";
import { nombreRamaSesion, RAMA_PRINCIPAL } from "@/lib/claude-code/ramas";
import { sistemaAgente } from "@/lib/claude-code/sistema";
import { AVISO_FALTA_MIGRACION_CODE, actualizarSesion, crearSesion, faltaMigracionCode, guardarMensajeCode, leerSesion, type HerramientaUsada, type SesionCode } from "@/lib/claude-code/servidor";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Pasos (llamadas al modelo) por mensaje y tiempo máximo antes de cortar con aviso. */
const MAX_PASOS = 25;
const PLAZO_MS = 270_000;

const json = (cuerpo: unknown, status: number) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

/**
 * Un mensaje al agente programador, con la respuesta en streaming.
 * body: { sesionId?, texto, modelo?, esfuerzo? }. Sin sesionId crea la sesión y
 * su rama nueva desde main. Responde NDJSON: inicio · pensando · texto ·
 * herramienta · resultado · cambios · fin | error.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!hayClaveClaude()) return json({ error: AVISO_SIN_CLAVE_CLAUDE }, 503);
  if (!hayTokenGithub()) return json({ error: AVISO_SIN_TOKEN_GITHUB }, 503);
  const body = await request.json().catch(() => ({}));
  const v = validarTextoMensaje(body?.texto);
  if (!v.ok) return json({ error: v.error }, 400);
  if (body?.sesionId !== undefined && body?.sesionId !== null && !esIdValido(body.sesionId)) return json({ error: "Sesión no válida." }, 400);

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

  // La sesión: la pedida, o una nueva con su rama desde main.
  let sesion: SesionCode;
  let historial: { rol: "usuario" | "claude"; texto: string }[] = [];
  try {
    if (body?.sesionId) {
      const r = await leerSesion(body.sesionId);
      if (!r) return json({ error: "No encontré esa sesión." }, 404);
      if (r.sesion.archivado_at) return json({ error: "Esa sesión está archivada: restaurala para seguir." }, 409);
      if (r.sesion.estado === "publicada") return json({ error: "Esa sesión ya se publicó en main: abrí una sesión nueva para seguir." }, 409);
      sesion = r.sesion;
      historial = r.mensajes.filter((m) => m.estado !== "error").map((m) => ({ rol: m.rol, texto: m.texto }));
      await actualizarSesion(sesion.id, { modelo: modelo.id, esfuerzo });
    } else {
      const baseSha = await shaDeRama(RAMA_PRINCIPAL);
      if (!baseSha) return json({ error: "No encontré la rama main en GitHub." }, 502);
      const rama = nombreRamaSesion(new Date(), randomBytes(4).toString("hex").slice(0, 6));
      sesion = await crearSesion({ titulo: tituloAutomatico(v.texto), rama, baseSha, modelo: modelo.id, esfuerzo });
      try {
        if (!(await crearRama(rama, baseSha))) throw new Error("la rama ya existía");
      } catch (e) {
        await actualizarSesion(sesion.id, { estado: "archivada", archivado_at: new Date().toISOString(), archivado_motivo: "No se pudo crear la rama en GitHub" }).catch(() => null);
        return json({ error: `No pude crear la rama de la sesión: ${mensajeErrorGithub(e)}` }, 502);
      }
    }
  } catch (e) {
    if (faltaMigracionCode(e as any)) return json({ error: AVISO_FALTA_MIGRACION_CODE }, 503);
    if ((e as any)?.name === "ErrorGithub" || (e as any)?.name === "TimeoutError") return json({ error: mensajeErrorGithub(e) }, 502);
    return json({ error: "No se pudo abrir la sesión." }, 500);
  }
  await guardarMensajeCode({ sesionId: sesion.id, rol: "usuario", texto: v.texto });

  const mensajes: MensajeClaude[] = armarMensajesClaude([...historial, { rol: "usuario", texto: v.texto }]);
  const herramientasApi = definicionesHerramientas();
  const sistema = sistemaAgente(sesion.rama);
  const inicio = Date.now();
  const codificar = new TextEncoder();
  let streamActual: { abort: () => void } | null = null;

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
      const alCortar = () => streamActual?.abort();
      request.signal.addEventListener("abort", alCortar);
      enviar({ tipo: "inicio", sesionId: sesion.id, rama: sesion.rama, titulo: sesion.titulo, modelo: modelo.id, nombreModelo: modelo.nombre, esfuerzo, aviso: tope.estado === "aviso" ? tope.motivo : null });

      const textos: string[] = [];
      const usadas: HerramientaUsada[] = [];
      let estado: "ok" | "cortado" | "error" = "ok";
      let error: string | null = null;
      let aviso: string | null = null;
      const total: Required<UsoClaude> = { entrada: 0, salida: 0, cacheEscritura: 0, cacheLectura: 0 };
      let costoTotal = 0;

      try {
        for (let paso = 0; paso < MAX_PASOS; paso++) {
          if (request.signal.aborted) {
            estado = "cortado";
            break;
          }
          if (Date.now() - inicio > PLAZO_MS) {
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

          const llamadaInicio = Date.now();
          const stream = claude().messages.stream({
            model: modelo.id,
            ...parametrosDeModelo(modelo, esfuerzo, 32_000),
            system: sistema,
            tools: herramientasApi,
            tool_choice: { type: "auto" },
            cache_control: { type: "ephemeral" },
            messages: mensajes,
          } as any);
          streamActual = stream;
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
            const cortado = esCorteDelUsuario(e) || request.signal.aborted;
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
          mensajes.push({ role: "user", content: resultados });
          if (paso === MAX_PASOS - 1) aviso = "Llegué al máximo de pasos por mensaje. Escribí «seguí» y continúo desde acá.";
        }
      } finally {
        request.signal.removeEventListener("abort", alCortar);
      }

      const texto = textos.join("\n\n");
      const costoUsd = Math.round(costoTotal * 1_000_000) / 1_000_000;
      await Promise.all([
        guardarMensajeCode({ sesionId: sesion.id, rol: "claude", texto: texto || aviso || "", herramientas: usadas, modelo: modelo.id, esfuerzo, estado, tokensEntrada: total.entrada + total.cacheEscritura + total.cacheLectura, tokensSalida: total.salida, costoUsd, error }),
        actualizarSesion(sesion.id, {}).catch(() => null),
      ]);
      vaciarCachePresupuestoClaude();
      if (estado === "error") enviar({ tipo: "error", mensaje: error, sesionId: sesion.id });
      else enviar({ tipo: "fin", sesionId: sesion.id, estado, aviso, costoUsd, tokensEntrada: total.entrada + total.cacheEscritura + total.cacheLectura, tokensSalida: total.salida, precioEstimado: modelo.precio.estimado });
      cerrado = true;
      try {
        control.close();
      } catch {
        /* ya cerrado por el navegador */
      }
    },
    cancel() {
      streamActual?.abort();
    },
  });

  return new Response(cuerpo, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
