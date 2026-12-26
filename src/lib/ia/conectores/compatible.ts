/**
 * Un servicio estilo «chat completions» por fetch (plano 01, 1B). Apagado hasta que estén las variables y el dueño lo
 * autorice. No recibe datos de personas: eso lo frena el registro (`leePersonas: false`).
 */
import { conCorte, errorDe, exigirAdjuntos, INSTRUCCION_JSON } from "@/lib/ia/conectores/comun";
import type { Conversador, MensajeConversacion, PedidoConversar, RespuestaConversar } from "@/lib/ia/conectores/tipos";

const QUIEN = "El servicio compatible";

export interface ConfigCompatible {
  url: string;
  clave: string;
  modelo: string;
}

export type EstadoCompatible = { ok: true; config: ConfigCompatible } | { ok: false; motivo: string };

export function configCompatible(env: Record<string, string | undefined> = process.env): EstadoCompatible {
  const url = env.IA_COMPATIBLE_URL?.trim() ?? "";
  const clave = env.IA_COMPATIBLE_CLAVE?.trim() ?? "";
  const modelo = env.IA_COMPATIBLE_MODELO?.trim() ?? "";
  if (!url || !clave || !modelo) return { ok: false, motivo: "Falta cargar la dirección, la clave o el modelo" };
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { ok: false, motivo: "La dirección no está bien escrita" };
  }
  if (u.protocol !== "https:" || u.username || u.password) return { ok: false, motivo: "La dirección tiene que ser segura (https) y sin usuario" };
  if (env.IA_COMPATIBLE_AUTORIZADO !== "1") return { ok: false, motivo: "Falta que lo autorices" };
  const base = url.replace(/\/+$/, "");
  return { ok: true, config: { url: base.endsWith("/chat/completions") ? base : `${base}/chat/completions`, clave, modelo } };
}

function mensajes(m: MensajeConversacion): Record<string, unknown>[] {
  const texto = m.partes.map((p) => (p.tipo === "texto" ? p.texto : "")).join("");
  if (m.rol === "asistente") {
    const llamadas = m.partes.flatMap((p) => (p.tipo === "pedido" ? [{ id: p.id, type: "function", function: { name: p.nombre, arguments: JSON.stringify(p.args) } }] : []));
    return texto || llamadas.length ? [{ role: "assistant", content: texto || null, ...(llamadas.length ? { tool_calls: llamadas } : {}) }] : [];
  }
  const resultados = m.partes.flatMap((p) => (p.tipo === "resultado" ? [{ role: "tool", tool_call_id: p.id, content: JSON.stringify(p.salida) }] : []));
  return texto ? [...resultados, { role: "user", content: texto }] : resultados;
}

/** Lee la respuesta por partes (líneas «data:»). */
async function* eventos(cuerpo: ReadableStream<Uint8Array>): AsyncGenerator<any> {
  const lector = cuerpo.getReader();
  const decodificador = new TextDecoder();
  let resto = "";
  for (;;) {
    const { done, value } = await lector.read();
    resto += done ? "\n" : decodificador.decode(value, { stream: true });
    const lineas = resto.split("\n");
    resto = lineas.pop() ?? "";
    for (const l of lineas) {
      const dato = l.startsWith("data:") ? l.slice(5).trim() : "";
      if (dato && dato !== "[DONE]") yield JSON.parse(dato);
    }
    if (done) return;
  }
}

function argumentos(crudo: string): Record<string, unknown> {
  try {
    const v = JSON.parse(crudo || "{}");
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
  } catch {
    // cae abajo
  }
  throw errorDe("caido", QUIEN, `${QUIEN} pidió una herramienta con datos ilegibles.`);
}

export function conectorCompatible(o: { config: ConfigCompatible; fetch?: typeof fetch }): Conversador {
  const pedir = o.fetch ?? fetch;
  return async (p: PedidoConversar): Promise<RespuestaConversar> => {
    if (!o.config.url.startsWith("https://")) throw errorDe("no_admite", QUIEN, `${QUIEN} necesita una dirección segura (https).`);
    exigirAdjuntos(p, { imagenes: false, pdf: false }, QUIEN);
    return conCorte(p, QUIEN, async (senal, texto, pensar) => {
      const r = await pedir(o.config.url, {
        method: "POST",
        // Una redirección se llevaría la clave a otra dirección.
        redirect: "error",
        signal: senal,
        headers: { "content-type": "application/json", authorization: `Bearer ${o.config.clave}` },
        body: JSON.stringify({
          model: o.config.modelo,
          stream: true,
          stream_options: { include_usage: true },
          messages: [{ role: "system", content: p.json ? `${p.sistema}\n\n${INSTRUCCION_JSON}` : p.sistema }, ...p.mensajes.flatMap(mensajes)],
          ...(p.herramientas.length ? { tools: p.herramientas.map((h) => ({ type: "function", function: { name: h.nombre, description: h.descripcion, parameters: { type: "object", ...h.parametros } } })) } : {}),
          ...(p.json ? { response_format: { type: "json_object" } } : {}),
        }),
      });
      if (!r.ok || !r.body) throw Object.assign(new Error("sin respuesta"), { status: r.status });
      let escrito = "";
      let motivo = "";
      let entrada = 0;
      let salida = 0;
      const llamadas: { id: string; nombre: string; args: string }[] = [];
      for await (const e of eventos(r.body)) {
        const c = e.choices?.[0];
        const d = c?.delta ?? {};
        if (typeof d.reasoning_content === "string") pensar(d.reasoning_content);
        if (typeof d.content === "string") {
          escrito += d.content;
          texto(d.content);
        }
        for (const t of d.tool_calls ?? []) {
          const x = (llamadas[t.index ?? 0] ??= { id: "", nombre: "", args: "" });
          x.id ||= t.id ?? "";
          x.nombre += t.function?.name ?? "";
          x.args += t.function?.arguments ?? "";
        }
        if (c?.finish_reason) motivo = c.finish_reason;
        if (e.usage) {
          entrada = e.usage.prompt_tokens ?? 0;
          salida = e.usage.completion_tokens ?? 0;
        }
      }
      // Sin motivo de cierre, la respuesta llegó a medias.
      if (!motivo) throw errorDe("caido", QUIEN);
      const pedidas = motivo === "length" ? [] : llamadas.filter(Boolean).map((x, i) => ({ id: x.id || `llamada_${Date.now()}_${i}`, nombre: x.nombre, args: argumentos(x.args) }));
      return {
        texto: escrito,
        mensaje: {
          rol: "asistente",
          partes: [...(escrito ? [{ tipo: "texto" as const, texto: escrito }] : []), ...pedidas.map((x) => ({ tipo: "pedido" as const, ...x }))],
        },
        pedidas,
        citas: [],
        uso: { entrada, salida, busquedas: 0, costoUsd: null },
        corte: motivo === "content_filter" ? "rechazo" : motivo === "length" ? "largo" : pedidas.length ? "herramientas" : "fin",
      };
    });
  };
}
