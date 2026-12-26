/**
 * Consulta al bot antes de un contacto de seguimiento (13/11). Arma el mismo
 * contexto que usa el agente en vivo (guion, rol, criterio del rubro y la
 * conversación con el texto real de las plantillas) y le pregunta si
 * corresponde insistir. Las reglas y el formato están en ./criterio (puras).
 *
 * Devuelve null si no se pudo decidir (agente apagado, sin clave, respuesta
 * ilegible, error del proveedor). Si falla la base, lanza `FallaDeBase`: en ese caso quien llama sigue con la regla
 * de siempre, que ya limita plazos y cantidad de contactos. Solo lee.
 *
 * 11/12 (auditoría B, C1): la llamada pasa por `llamarGemini` (tope de gasto
 * del mes, tiempo máximo y gasto anotado en agent_turn_logs). Si el tope
 * frena, devuelve null y sale la plantilla de respaldo, sin IA.
 */
import { GoogleGenAI, type Content } from "@google/genai";
import { createAdminClient } from "@/lib/supabase/admin";
import { agentReadiness, getProfile, profileIdForArea } from "@/lib/profiles";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { validarTextoSalida } from "@/lib/agentes/contrato";
import { instruccionesDeRol } from "@/lib/agentes/roles";
import { modoDelContacto } from "@/lib/agentes/entrante";
import { historialConPlantillas } from "@/lib/agentes/historial-servidor";
import { GUIA_CAPTACION_Y_CIERRE } from "@/lib/agentes/guia-cierre";
import { buildSystemPrompt, criterioDelRubro } from "@/lib/ai-agent/prompt";
import type { Area } from "@/lib/supabase/database.types";
import { llamarGemini } from "@/lib/presupuesto/llamada";
import { esFallaDeBase, exigir } from "@/lib/base/resultado";
import { instruccionSeguimiento, leerCriterio, type CriterioSeguimiento } from "./criterio";

type Db = ReturnType<typeof createAdminClient>;

/** El latido corre varios seguimientos por vuelta: cada consulta tiene, como mucho, 12 s. */
const TIEMPO_CRITERIO_MS = 12_000;

let _cliente: GoogleGenAI | null = null;
function gemini() {
  if (!_cliente) _cliente = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return _cliente;
}

function historial(filas: { direction: string; body: string | null }[]): Content[] {
  const h: Content[] = [];
  for (const f of filas) {
    if (!f.body) continue;
    const role: "user" | "model" = f.direction === "entrante" ? "user" : "model";
    const ultimo = h[h.length - 1];
    const parte = ultimo?.parts?.length === 1 ? ultimo.parts[0] : undefined;
    if (ultimo && ultimo.role === role && parte && typeof parte.text === "string") parte.text += `\n${f.body}`;
    else h.push({ role, parts: [{ text: f.body }] });
  }
  return h;
}

export async function consultarCriterio(
  d: { conversationId: string; area: Area; contactId: string; paso: 2 | 3; textoLibre: boolean; ahora: Date },
  supabase: Db = createAdminClient()
): Promise<CriterioSeguimiento | null> {
  if (!process.env.GEMINI_API_KEY) return null;
  try {
    // 19/12 (plan de errores, T4): el contacto y su última campaña arman el prompt y el criterio. Si no se
    // pueden leer, lanza: el catch devuelve null y no se llama a Gemini con un contexto vacío.
    const [rAgente, listo, rContacto, rMsgs, rCampana] = await Promise.all([
      supabase.from("ai_agents").select("*").eq("area", d.area).maybeSingle(),
      agentReadiness(d.area),
      supabase.from("contacts").select("*").eq("id", d.contactId).maybeSingle(),
      supabase
        .from("messages")
        .select("id, direction, sender_type, origin, body, metadata, created_at")
        .eq("conversation_id", d.conversationId)
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("campaign_contacts")
        .select("campaign_id, campaigns(name, agent_role_id)")
        .eq("contact_id", d.contactId)
        .order("sent_at", { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle(),
    ]);
    const agente = exigir(rAgente, "leer el agente del seguimiento");
    const msgs = exigir(rMsgs, "leer los mensajes del seguimiento");
    const contacto = exigir(rContacto, "leer el contacto del seguimiento");
    const ultimaCampana = exigir(rCampana, "leer la última campaña del contacto");
    if (!agente || !(agente as any).active || !listo.ready) return null;
    const lista = (msgs ?? []) as any[];
    if (!lista.length) return null;
    const c = (contacto ?? {}) as any;
    const profile = await getProfile(profileIdForArea(d.area)!);
    const identidad = { presentationName: profile?.agent_presentation_name?.trim() ?? "", brandName: profile?.brand_name?.trim() ?? "" };
    const campNombre = (ultimaCampana as any)?.campaigns?.name ?? null;
    const modo = modoDelContacto({ importedBaseId: c.imported_base_id ?? null, campaignName: campNombre, campaignId: (ultimaCampana as any)?.campaign_id ?? null });
    let system = buildSystemPrompt(
      agente as any,
      { area: d.area, fullName: c.full_name ?? null, dniCuil: c.dni_cuil ?? null, qualificationData: c.qualification_data ?? {}, campaignName: null, isFirstReplyToCampaign: false, modo },
      identidad
    );
    const crit = criterioDelRubro(d.area, c.rubro_id ?? null, modo);
    if (crit) system = `${system}\n\n${crit}`;
    const rol = await instruccionesDeRol(c, { rolId: (ultimaCampana as any)?.campaigns?.agent_role_id ?? null, campana: campNombre });
    if (rol) system = `${system}\n\n${rol}`;
    system = `${system}\n\n${GUIA_CAPTACION_Y_CIERRE}`;

    const { filas } = await historialConPlantillas([...lista].reverse());
    const contents = historial(filas);
    const horas = (d.ahora.getTime() - new Date(lista[0].created_at).getTime()) / 3_600_000;
    contents.push({ role: "user", parts: [{ text: instruccionSeguimiento(d.paso, horas, d.textoLibre) }] });
    const r = await llamarGemini({ quien: { area: d.area, rubroId: c.rubro_id ?? null }, uso: "analisis", herramientas: ["seguimiento", "criterio"], tiempoMaximoMs: TIEMPO_CRITERIO_MS }, (abortSignal) =>
      gemini().models.generateContent({
        model: identificadorModelo(),
        contents,
        config: { systemInstruction: system, responseMimeType: "application/json", abortSignal },
      })
    );
    if (r.frenada) return null;
    const resp = r.respuesta;
    const crudo = (resp.candidates?.[0]?.content?.parts ?? []).map((p: any) => (typeof p.text === "string" ? p.text : "")).join("");
    const criterio = leerCriterio(crudo, d.textoLibre);
    if (!criterio) return null;
    // Un texto que no pasa el validador de salida no se usa: sale la plantilla.
    if (criterio.texto && !validarTextoSalida(criterio.texto).ok) criterio.texto = "";
    return criterio;
  } catch (err: any) {
    console.error(`[seguimiento] criterio ${d.conversationId}:`, err?.message ?? err);
    // Una falla de la base no es una falla del modelo: se relanza para que el llamador deje la tarea pendiente
    // en vez de mandar sin haber evaluado el criterio de «no insistir».
    if (esFallaDeBase(err)) throw err;
    return null;
  }
}
