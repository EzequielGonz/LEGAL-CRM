/** Claude por `conversar` (plano 02, 3.9). El cliente entra por parámetro para probar con uno grabado. */
import type Anthropic from "@anthropic-ai/sdk";
import { busquedasDeUso, citasDeBloques, costoBusquedasUsd, herramientaBusqueda } from "@/lib/claude/busqueda";
import { mensajeErrorClaude } from "@/lib/claude/cliente";
import { parametrosDeModelo, type OpcionModelo } from "@/lib/claude/modelos";
import { costoClaudeUsd, usoDeRespuesta } from "@/lib/claude/precios";
import { conCorte, errorDe, exigirAdjuntos, INSTRUCCION_JSON, traducirError } from "@/lib/ia/conectores/comun";
import type { Conversador, MensajeConversacion, PedidoConversar } from "@/lib/ia/conectores/tipos";

const SALIDA_MAXIMA = 8_000;
/** Veces que se sigue una búsqueda larga (pause_turn) antes de cortar. */
const MAX_PAUSAS = 5;

function bloque(p: MensajeConversacion["partes"][number]): Record<string, unknown> | null {
  if (p.tipo === "texto") return p.texto.trim() ? { type: "text", text: p.texto } : null;
  if (p.tipo === "imagen") return { type: "image", source: { type: "base64", media_type: p.mime, data: p.datos } };
  if (p.tipo === "pdf") return { type: "document", title: p.nombre, source: { type: "base64", media_type: "application/pdf", data: p.datos } };
  if (p.tipo === "pedido") return { type: "tool_use", id: p.id, name: p.nombre, input: p.args };
  return { type: "tool_result", tool_use_id: p.id, content: JSON.stringify(p.salida), ...(p.error ? { is_error: true } : {}) };
}

export function mensajesParaClaude(mensajes: MensajeConversacion[]): { role: "user" | "assistant"; content: unknown }[] {
  return mensajes
    .map((m) => ({
      role: m.rol === "persona" ? ("user" as const) : ("assistant" as const),
      // Lo crudo de Claude vuelve intacto: su razonamiento no se puede rearmar desde las partes.
      content: m.nativo?.familia === "claude" ? (m.nativo.contenido as unknown[]) : m.partes.map(bloque).filter(Boolean),
    }))
    .filter((m) => (m.content as unknown[]).length > 0);
}

function traducir(e: unknown, p: PedidoConversar) {
  const base = traducirError(e, "Claude", p.senal);
  if (base.codigo === "cortado" || base.codigo === "tiempo" || base.codigo === "vacio") return base;
  const mensaje = mensajeErrorClaude(e);
  // Claude avisa la falta de saldo con un 400 y no con un 402.
  if (/no tiene saldo/.test(mensaje)) return errorDe("sin_saldo", "Claude", mensaje);
  return errorDe(base.codigo, "Claude", mensaje);
}

export function conectorClaude(o: { cliente: Pick<Anthropic, "messages">; modelo: OpcionModelo }): Conversador {
  const { cliente, modelo } = o;
  return async (p) => {
    exigirAdjuntos(p, modelo, modelo.nombre);
    return conCorte(
      p,
      "Claude",
      async (senal, texto, pensar) => {
        const tools = [
          ...p.herramientas.map((h) => ({ name: h.nombre, description: h.descripcion, input_schema: { type: "object", ...h.parametros } })),
          ...(p.busquedaWeb ? [herramientaBusqueda(modelo.pensamientoAdaptativo)] : []),
        ];
        const mensajes = mensajesParaClaude(p.mensajes);
        const contenido: any[] = [];
        const uso = { entrada: 0, salida: 0, busquedas: 0, costoUsd: 0 };
        let motivo: string | null = null;
        for (let i = 0; i <= MAX_PAUSAS; i++) {
          const flujo = cliente.messages.stream(
            {
              model: modelo.id,
              ...parametrosDeModelo(modelo, p.esfuerzo ?? null, SALIDA_MAXIMA),
              system: p.json ? `${p.sistema}\n\n${INSTRUCCION_JSON}` : p.sistema,
              messages: mensajes,
              ...(tools.length > 0 ? { tools } : {}),
            } as any,
            { signal: senal, timeout: p.plazoMs, maxRetries: 0 },
          );
          flujo.on("text", (t: string) => texto(t));
          flujo.on("thinking", (t: string) => pensar(t));
          const r: any = await flujo.finalMessage();
          const u = usoDeRespuesta(r.usage);
          const busquedas = busquedasDeUso(r.usage);
          uso.entrada += u.entrada + u.cacheEscritura + u.cacheLectura;
          uso.salida += u.salida;
          uso.busquedas += busquedas;
          uso.costoUsd += costoClaudeUsd(u, modelo.precio) + costoBusquedasUsd(busquedas);
          contenido.push(...(r.content ?? []));
          motivo = r.stop_reason ?? null;
          if (motivo !== "pause_turn" || senal.aborted) break;
          mensajes.push({ role: "assistant", content: r.content });
        }
        const escrito = contenido.filter((b) => b?.type === "text").map((b) => String(b.text ?? "")).join("");
        // Un pedido cortado por largo llega incompleto: no se ejecuta.
        const pedidas = motivo === "tool_use" ? contenido.filter((b) => b?.type === "tool_use").map((b) => ({ id: String(b.id), nombre: String(b.name), args: (b.input ?? {}) as Record<string, unknown> })) : [];
        return {
          texto: escrito,
          mensaje: {
            rol: "asistente",
            partes: [...(escrito ? [{ tipo: "texto" as const, texto: escrito }] : []), ...pedidas.map((x) => ({ tipo: "pedido" as const, ...x }))],
            nativo: { familia: "claude", contenido },
          },
          pedidas,
          citas: citasDeBloques(contenido),
          uso: { ...uso, costoUsd: Math.round(uso.costoUsd * 1_000_000) / 1_000_000 },
          corte: motivo === "refusal" ? "rechazo" : motivo === "max_tokens" || motivo === "pause_turn" ? "largo" : pedidas.length > 0 ? "herramientas" : "fin",
        };
      },
      (e) => traducir(e, p),
    );
  };
}
