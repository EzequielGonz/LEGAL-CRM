/** Validación compartida por la caja y la ruta. Solo se admite un mensaje nuevo, de texto. */
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import { pareceSecreto } from "@/lib/cerebro/conocimiento";
import { tieneClaves } from "@/lib/seguridad/claves";

export const LIMITE_OPENAI = 2000;

export function impedimentoOpenAI(texto: unknown, adjuntos: boolean): string | null {
  if (adjuntos) return "Para incluir a OpenAI, sacá los archivos.";
  if (typeof texto !== "string" || !texto.trim()) return "Escribí una consulta general.";
  if (texto.length > LIMITE_OPENAI) return `OpenAI admite hasta ${LIMITE_OPENAI} caracteres.`;
  const t = texto.normalize("NFKC").replace(/[\u200B-\u200F\uFEFF]/g, "");
  // Los nombres de las marcas públicas son válidos en una consulta general.
  const sinMarcas = t.replace(/\b(?:Kocos Marketing|Automotores Kocos|Estudio Jur[ií]dico VITA|Compara Tu Obra Social|Instagram|Facebook|WhatsApp|TikTok|Gemini|Claude|OpenAI|Google Ads|Meta Ads)\b/gi, "marca");
  if (
    pareceDatoPersonal(t) || pareceSecreto(t) || tieneClaves(t) ||
    /@|https?:\/\/|\b(?:dni|cuil|cuit|cbu|cvu|domicilio|pasaporte|contrase[ñn]a|password|token|clave|api[_ -]?key|bearer|me llamo|se llama|mi nombre|vivo en|nac[ií] el|historia cl[ií]nica|expediente)\b|\bsk-/i.test(t) ||
    /\b(?:[Ss]oy|[Pp]aciente|[Cc]liente|[Pp]rospecto|[Pp]ara)\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+\b/.test(sinMarcas) ||
    /\b(?:calle|avenida|av\.)\s+[^\n,]{1,55}\d{1,5}\b/i.test(t) ||
    /(?:\d[\s.,()+/-]*){6}|\b(?:nombre|apellido|direcci[oó]n|paciente|cliente|tel[eé]fono)\s*[:=]/i.test(t) ||
    /(?:^|[^a-záéíóúñA-ZÁÉÍÓÚÑ])[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+/.test(sinMarcas)
  ) return "Sacá nombres, datos personales, enlaces y claves antes de incluir a OpenAI.";
  return null;
}

/** El permiso vale solo para este envío. Nunca se recupera de las preferencias o del historial. */
export function consultaOpenAI(body: { incluirOpenAI?: unknown; modo?: unknown; accion?: unknown; adjuntos?: unknown; texto?: unknown }, respondeGemini: boolean) {
  if (body?.incluirOpenAI !== true) return null;
  if (respondeGemini || body.modo !== "juntos" || body.accion !== "enviar") return { error: "OpenAI solo participa en mensajes nuevos de «Pensar juntos»." };
  const texto = typeof body.texto === "string" ? body.texto.trim() : "";
  const error = impedimentoOpenAI(texto, body.adjuntos != null && (!Array.isArray(body.adjuntos) || body.adjuntos.length > 0));
  return error ? { error } : { texto };
}
