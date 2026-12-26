/** Gemini por `conversar` (plano 02, 3.9). El cliente entra por parámetro para probar con uno grabado. */
import { randomUUID } from "node:crypto";
import type { GoogleGenAI } from "@google/genai";
import { conCorte, esEnlace, exigirAdjuntos, INSTRUCCION_JSON } from "@/lib/ia/conectores/comun";
import type { Conversador, MensajeConversacion, RespuestaConversar } from "@/lib/ia/conectores/tipos";
import { costoUsd, type PrecioPorMillon } from "@/lib/ia/gasto-turno";
import { COSTO_BUSQUEDA_GOOGLE_USD } from "@/lib/presupuesto/reglas";

/** Marca los identificadores que ponemos nosotros cuando Gemini no manda uno: esos no se le devuelven. */
const ID_PROPIO = "gem_";
/** Valor que Google acepta para un pedido de herramienta que no firmó Gemini (venía de otro proveedor). */
const SIN_FIRMA = "skip_thought_signature_validator";

const idPara = (id: string) => (id.startsWith(ID_PROPIO) ? {} : { id });

function parte(p: MensajeConversacion["partes"][number]): Record<string, unknown> {
  if (p.tipo === "texto") return { text: p.texto };
  if (p.tipo === "imagen") return { inlineData: { mimeType: p.mime, data: p.datos } };
  if (p.tipo === "pdf") return { inlineData: { mimeType: "application/pdf", data: p.datos } };
  if (p.tipo === "pedido") return { functionCall: { ...idPara(p.id), name: p.nombre, args: p.args }, thoughtSignature: SIN_FIRMA };
  return { functionResponse: { ...idPara(p.id), name: p.nombre, response: p.error && !("error" in p.salida) ? { error: p.salida } : p.salida } };
}

export function contenidosParaGemini(mensajes: MensajeConversacion[]): { role: "user" | "model"; parts: unknown[] }[] {
  return mensajes
    .map((m) => ({
      role: m.rol === "persona" ? ("user" as const) : ("model" as const),
      // Lo crudo de Gemini trae sus firmas de pensamiento: vuelve tal cual.
      parts: m.nativo?.familia === "gemini" ? (m.nativo.contenido as unknown[]) : m.partes.map(parte),
    }))
    .filter((m) => m.parts.length > 0);
}

const RECHAZOS = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "RECITATION", "SPII", "IMAGE_SAFETY"]);

/** `modelo` sale de la configuración del panel. `precio` null: no se calcula el costo. */
export function conectorGemini(o: { cliente: Pick<GoogleGenAI, "models">; modelo: string; precio: PrecioPorMillon | null }): Conversador {
  return async (p) => {
    exigirAdjuntos(p, { imagenes: true, pdf: true }, "Gemini");
    return conCorte(p, "Gemini", async (senal, texto, pensar) => {
      const tools = [
        ...(p.herramientas.length > 0 ? [{ functionDeclarations: p.herramientas.map((h) => ({ name: h.nombre, description: h.descripcion, parametersJsonSchema: { type: "object", ...h.parametros } })) }] : []),
        ...(p.busquedaWeb ? [{ googleSearch: {} }] : []),
      ];
      const flujo = await o.cliente.models.generateContentStream({
        model: o.modelo,
        contents: contenidosParaGemini(p.mensajes) as any,
        config: {
          systemInstruction: p.json ? `${p.sistema}\n\n${INSTRUCCION_JSON}` : p.sistema,
          abortSignal: senal,
          ...(tools.length > 0 ? { tools } : {}),
          // Juntar la búsqueda con las herramientas del panel pide este permiso.
          ...(p.busquedaWeb && p.herramientas.length > 0 ? { toolConfig: { includeServerSideToolInvocations: true } } : {}),
          ...(p.json && tools.length === 0 ? { responseMimeType: "application/json" } : {}),
          ...(p.alPensar ? { thinkingConfig: { includeThoughts: true } } : {}),
        },
      });
      const crudas: any[] = [];
      const pedidas: RespuestaConversar["pedidas"] = [];
      const citas = new Map<string, string>();
      const consultas = new Set<string>();
      let escrito = "";
      let uso: any = {};
      let motivo = "";
      let bloqueado = false;
      for await (const trozo of flujo) {
        if (senal.aborted) break;
        const c: any = trozo.candidates?.[0];
        for (const x of (c?.content?.parts ?? []) as any[]) {
          crudas.push(x);
          if (x.functionCall?.name) pedidas.push({ id: String(x.functionCall.id ?? `${ID_PROPIO}${randomUUID().slice(0, 8)}`), nombre: String(x.functionCall.name), args: (x.functionCall.args ?? {}) as Record<string, unknown> });
          else if (typeof x.text === "string") {
            if (x.thought) pensar(x.text);
            else {
              escrito += x.text;
              texto(x.text);
            }
          }
        }
        for (const g of (c?.groundingMetadata?.groundingChunks ?? []) as any[]) {
          if (esEnlace(g.web?.uri)) citas.set(g.web.uri, String(g.web.title ?? g.web.domain ?? "fuente").slice(0, 160));
        }
        for (const q of (c?.groundingMetadata?.webSearchQueries ?? []) as string[]) consultas.add(q);
        if (c?.finishReason) motivo = String(c.finishReason);
        if ((trozo as any).promptFeedback?.blockReason) bloqueado = true;
        if (trozo.usageMetadata) uso = trozo.usageMetadata;
      }
      const entrada = (uso.promptTokenCount ?? 0) + (uso.toolUsePromptTokenCount ?? 0);
      const salida = (uso.candidatesTokenCount ?? 0) + (uso.thoughtsTokenCount ?? 0);
      return {
        texto: escrito,
        mensaje: {
          rol: "asistente",
          partes: [...(escrito ? [{ tipo: "texto" as const, texto: escrito }] : []), ...pedidas.map((x) => ({ tipo: "pedido" as const, ...x }))],
          nativo: { familia: "gemini", contenido: crudas },
        },
        pedidas,
        citas: [...citas].slice(0, 20).map(([url, titulo]) => ({ url, titulo })),
        uso: {
          entrada,
          salida,
          busquedas: consultas.size,
          costoUsd: o.precio ? Math.round((costoUsd({ entrada, salida }, o.precio) + consultas.size * COSTO_BUSQUEDA_GOOGLE_USD) * 1_000_000) / 1_000_000 : null,
        },
        corte: bloqueado || RECHAZOS.has(motivo) ? "rechazo" : motivo === "MAX_TOKENS" ? "largo" : pedidas.length > 0 ? "herramientas" : "fin",
      };
    });
  };
}
