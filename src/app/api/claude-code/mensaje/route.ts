import { randomBytes } from "node:crypto";
import { requireSession } from "@/lib/acceso/autorizacion";
import { AVISO_SIN_CLAVE_CLAUDE, hayClaveClaude, mensajeErrorClaude, resolverModeloClaude } from "@/lib/claude/cliente";
import { esfuerzoParaModelo, leerEsfuerzo } from "@/lib/claude/modelos";
import { armarMensajesClaude, tituloAutomatico, validarTextoMensaje, type MensajeClaude } from "@/lib/claude/mensajes";
import { esIdValido } from "@/lib/claude/servidor";
import { chequearTopeClaude, vaciarCachePresupuestoClaude } from "@/lib/presupuesto/servidor";
import { AVISO_SIN_TOKEN_GITHUB, crearRama, hayTokenGithub, mensajeErrorGithub, shaDeRama } from "@/lib/github/repo";
import { correrAgenteCode } from "@/lib/claude-code/agente";
import { contextoDelCerebro } from "@/lib/cerebro/nucleo/contexto-servidor";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { resumenDeHerramientas } from "@/lib/cerebro/nucleo/bitacora";
import { nombreRamaSesion, RAMA_PRINCIPAL } from "@/lib/claude-code/ramas";
import { AVISO_FALTA_MIGRACION_CODE, actualizarSesion, crearSesion, faltaMigracionCode, guardarMensajeCode, leerSesion, type SesionCode } from "@/lib/claude-code/servidor";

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

      // 11/12: el bucle vive en lib/claude-code/agente.ts (lo comparte la empresa de agentes de la Oficina).
      let r: Awaited<ReturnType<typeof correrAgenteCode>>;
      try {
        r = await correrAgenteCode({
          sesion,
          modelo,
          esfuerzo,
          mensajes,
          inicio,
          plazoMs: PLAZO_MS,
          maxPasos: MAX_PASOS,
          senal: request.signal,
          enviar,
          alStream: (st) => {
            if (st) streamActual = st;
          },
          // Orden 22: núcleo común del Cerebro, cortado al inicio de la sesión (no cambia entre mensajes).
          // Las referencias del mapa salen del primer pedido de la sesión: tampoco cambian.
          contexto: await contextoDelCerebro({ para: "claude_code", consulta: historial[0]?.texto ?? v.texto, hasta: sesion.created_at }),
        });
      } finally {
        request.signal.removeEventListener("abort", alCortar);
      }
      const { textos, usadas, estado, error, aviso, total, costoUsd } = r;

      const texto = textos.join("\n\n");
      await Promise.all([
        guardarMensajeCode({ sesionId: sesion.id, rol: "claude", texto: texto || aviso || "", herramientas: usadas, modelo: modelo.id, esfuerzo, estado, tokensEntrada: total.entrada + total.cacheEscritura + total.cacheLectura, tokensSalida: total.salida, costoUsd, error }),
        actualizarSesion(sesion.id, {}).catch(() => null),
      ]);
      vaciarCachePresupuestoClaude();
      if (estado !== "error") anotarAlTerminar({ pieza: "claude_code", rol: "sesión", queHizo: usadas.length > 0 ? `Trabajó en la rama ${sesion.rama} (${resumenDeHerramientas(usadas)}).` : `Respondió en la sesión de la rama ${sesion.rama}.`, referencia: `sesión ${sesion.id}` });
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
