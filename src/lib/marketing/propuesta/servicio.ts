/**
 * Propuesta en PDF para el primer mensaje de Marketing (04/12).
 * Gemini (el mismo de los bots, dentro del tope autorizado, 11/12: por llamarGemini) escribe el
 * contenido con el análisis del negocio; pdf-lib arma el PDF; se guarda en
 * el depósito privado y se entrega un enlace firmado para que Meta lo
 * descargue. Una propuesta por negocio: si ya existe, se reutiliza.
 */
import { GoogleGenAI } from "@google/genai";
import { createAdminClient } from "@/lib/supabase/admin";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { IAFrenadaPorTopeError, llamarGemini } from "@/lib/presupuesto/llamada";
import { RUBRO_IDS } from "@/lib/rubros";
import { BUCKET_SALIENTES } from "@/lib/adjuntos/salientes";
import { logMarketingEvent } from "../leads";
import { anotar } from "@/lib/base/resultado";
import { conReintento } from "../reintento";
import { armarPdfPropuesta } from "./pdf";
import { datosDesdeLead, nombreArchivo, promptPropuesta, validarContenido, type PropuestaContenido } from "./reglas";

export type ResultadoPropuesta =
  | { ok: true; link: string; filename: string; reutilizada: boolean }
  | { ok: false; motivo: string; sinVerificar?: boolean };

/** Generador del contenido, separable para pruebas. */
export type GeneradorContenido = (prompt: string) => Promise<{ texto: string; tokensEntrada: number; tokensSalida: number }>;

// 11/12 (auditoría B): la propuesta pasa por el tope de gasto del mes, con tiempo máximo y gasto anotado
// en agent_turn_logs. Con el tope alcanzado no se arma el PDF y, sin PDF, no sale el mensaje (orden 15).
const generadorGemini: GeneradorContenido = async (prompt) => {
  const llamada = await llamarGemini({ quien: { rubroId: RUBRO_IDS.marketing }, uso: "analisis", herramientas: ["marketing", "propuesta_pdf"], tiempoMaximoMs: 25_000 }, (abortSignal) =>
    new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }).models.generateContent({
      model: identificadorModelo(),
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json", temperature: 0.4, maxOutputTokens: 2500, abortSignal },
    })
  );
  if (llamada.frenada) throw new IAFrenadaPorTopeError(llamada.decision);
  const r = llamada.respuesta;
  const u: any = (r as any).usageMetadata ?? {};
  return { texto: r.text ?? "", tokensEntrada: u.promptTokenCount ?? 0, tokensSalida: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) };
};

let _generador: GeneradorContenido = generadorGemini;
/** Solo pruebas: reemplaza el generador (null vuelve a Gemini). */
export function usarGeneradorPropuesta(g: GeneradorContenido | null) {
  _generador = g ?? generadorGemini;
}

export async function propuestaParaLead(leadId: string, nombreNegocio: string): Promise<ResultadoPropuesta> {
  if (!leadId) return { ok: false, motivo: "El negocio no tiene análisis: sin análisis no se arma la propuesta en PDF." };
  const s = createAdminClient();
  const { data: lead, error } = await s.from("marketing_leads").select("*").eq("id", leadId).maybeSingle();
  if (error) return { ok: false, motivo: "No se pudo leer el análisis del negocio.", sinVerificar: true };
  if (!lead) return { ok: false, motivo: "No se encontró el análisis del negocio." };
  const l = lead as any;
  if (l.analysis_status !== "listo") return { ok: false, motivo: "El análisis del negocio no está listo: sin análisis no se arma la propuesta." };
  const filename = nombreArchivo(nombreNegocio);
  const previa = l.analysis?.propuesta_pdf?.path as string | undefined;

  let path = previa ?? null;
  let reutilizada = Boolean(previa);
  if (!path) {
    const datos = datosDesdeLead(l, nombreNegocio);
    if (datos.hallazgos.length === 0) return { ok: false, motivo: "El análisis no tiene hallazgos: no hay con qué armar la propuesta." };
    let contenido: PropuestaContenido | null = null;
    let tokens = { entrada: 0, salida: 0 };
    // Dos intentos como máximo: si Gemini devuelve algo inválido, no se manda nada.
    for (let i = 0; i < 2 && !contenido; i++) {
      try {
        const r = await _generador(promptPropuesta(datos));
        tokens = { entrada: tokens.entrada + r.tokensEntrada, salida: tokens.salida + r.tokensSalida };
        contenido = validarContenido(r.texto, datos.nombre);
      } catch (e: any) {
        if (e instanceof IAFrenadaPorTopeError) return { ok: false, motivo: "La IA está frenada por el tope de gasto del mes: no se armó la propuesta en PDF y el mensaje no sale." };
        if (i === 1) return { ok: false, motivo: `Gemini no pudo escribir la propuesta: ${String(e?.message ?? e).slice(0, 160)}` };
      }
    }
    if (!contenido) return { ok: false, motivo: "Gemini devolvió una propuesta incompleta dos veces: no se envió." };
    const bytes = await armarPdfPropuesta(contenido);
    path = `propuestas-mkt/${leadId}-${Date.now()}.pdf`;
    const { error: errSubida } = await s.storage.from(BUCKET_SALIENTES).upload(path, bytes, { contentType: "application/pdf", upsert: false });
    if (errSubida) return { ok: false, motivo: `No se pudo guardar el PDF: ${errSubida.message}` };
    const generada_at = new Date().toISOString();
    // 19/12 (plan de errores de Supabase): Gemini ya cobró y el PDF está subido. Se reintenta una vez; si sigue
    // fallando, queda en el registro del servidor y el envío sigue con este PDF (la próxima vez se arma otro).
    await anotar(
      conReintento(() => s.from("marketing_leads").update({ analysis: { ...(l.analysis ?? {}), propuesta_pdf: { path, generada_at, contenido } }, updated_at: generada_at }).eq("id", leadId)),
      `guardar la propuesta en PDF del lead ${leadId}`
    );
    await logMarketingEvent({ leadId, contactId: l.contact_id, type: "propuesta_pdf", detail: { path, modelo: identificadorModelo(), tokens_entrada: tokens.entrada, tokens_salida: tokens.salida } });
    reutilizada = false;
  }

  // Meta descarga el documento al enviar: alcanza con un enlace de 24 h.
  const { data: firmado, error: errFirma } = await s.storage.from(BUCKET_SALIENTES).createSignedUrl(path!, 60 * 60 * 24);
  if (errFirma || !firmado?.signedUrl) return { ok: false, motivo: "No se pudo generar el enlace del PDF." };
  return { ok: true, link: firmado.signedUrl, filename, reutilizada };
}
