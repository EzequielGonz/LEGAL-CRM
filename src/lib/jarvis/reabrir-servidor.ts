/**
 * Jarvis · reabrir un chat con plantilla (05/12). Jarvis PROPONE: busca el
 * chat de la persona dentro del perfil, mira si hace falta plantilla (pasaron
 * las 24 h de WhatsApp), elige la plantilla aprobada y arma la vista previa.
 * Queda como propuesta «reabrir_plantilla» y NADA sale hasta que el dueño la
 * confirma con la confirmación reforzada (nivel «contacto»). Al confirmar, el
 * servidor vuelve a comprobar que el chat sea del perfil y usa el mismo envío
 * de la pantalla del chat (`enviarReapertura`), con todas sus comprobaciones.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { slugDeRubro } from "@/lib/rubros";
import { buscar } from "@/lib/asistente/chats";
import { contextoDeReapertura, enviarReapertura, type OpcionPlantilla } from "@/lib/chat/reapertura-servidor";
import { enmascararNombre } from "@/lib/asistente/general";

export interface CtxReabrir {
  slug: string;
  rubroId: string;
  guardar: (tipo: string, titulo: string, resumen: string, payload: unknown) => Promise<{ id: string }>;
}

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** La plantilla pedida por nombre; si no se pidió, la asignada a la línea; si no, la primera aprobada. Pura. */
export function elegirPlantilla(plantillas: OpcionPlantilla[], pedida: unknown): OpcionPlantilla | null {
  const q = typeof pedida === "string" ? sinTildes(pedida.trim()) : "";
  if (q) return plantillas.find((p) => sinTildes(p.nombre).includes(q)) ?? null;
  return plantillas.find((p) => p.asignada) ?? plantillas[0] ?? null;
}

export async function proponerReabrirConPlantilla(args: Record<string, unknown>, ctx: CtxReabrir): Promise<Record<string, unknown>> {
  const encontrados = await buscar(ctx.slug, args.persona);
  if (encontrados.length === 0) return { error: "No encontré un chat de esa persona en este perfil." };
  if (encontrados.length > 1) return { error: `Hay ${encontrados.length} chats que coinciden. Pedí el nombre completo o el final del teléfono.` };
  const conv = encontrados[0];
  const quien = enmascararNombre(conv.contacts?.full_name) || "la persona";
  const c = await contextoDeReapertura(String(conv.id));
  if (!c) return { error: "No pude leer ese chat ahora." };
  if (c.decision.modo !== "plantilla") return { resultado: `No hace falta plantilla: ${c.decision.motivo}`, nota: "Si querés escribirle, dejá un borrador con dejar_borrador; no se envía nada solo." };
  if (c.bloqueo) return { error: `No se puede reabrir: ${c.bloqueo}` };
  if (!c.plantillas.length) return { error: "La línea de este chat no tiene plantillas aprobadas para reabrir." };
  const plantilla = elegirPlantilla(c.plantillas, args.plantilla);
  if (!plantilla) return { error: `No encontré esa plantilla. Las aprobadas son: ${c.plantillas.map((p) => p.nombre).join(", ")}.` };
  const valores = plantilla.variables.map((v) => v.propuesto);
  const resumen = [
    `Reabre el chat de ${quien} con la plantilla «${plantilla.nombre}»${c.linea ? ` desde la línea «${c.linea.nombre}»` : ""}.`,
    `Mensaje: «${plantilla.vistaPrevia.slice(0, 400)}».`,
    c.fueraDeHorario ? "Ahora está fuera del horario de envío: si confirmás, sale igual porque es un mensaje a mano." : null,
    "No se envió nada: sale solo si confirmás y marcás que revisaste a quién, cuántos y desde qué línea.",
  ]
    .filter(Boolean)
    .join(" ");
  const prop = await ctx.guardar("reabrir_plantilla", `Reabrir el chat de ${quien} con plantilla`, resumen, {
    conversation_id: String(conv.id),
    template_id: plantilla.id,
    valores,
    plantilla: plantilla.nombre,
    vista_previa: plantilla.vistaPrevia.slice(0, 1000),
    linea: c.linea?.nombre ?? null,
    personas: 1,
  });
  return { propuesta: prop.id, resumen, aviso: "Quedó como propuesta. Preguntale si la envía: nada sale sin su confirmación." };
}

/** Ejecuta una propuesta «reabrir_plantilla» confirmada. Vuelve a comprobar que el chat sea del perfil. */
export async function ejecutarReabrirConPlantilla(a: { rubro_id: string; payload: any }): Promise<Record<string, unknown>> {
  const p = a.payload ?? {};
  const conversationId = String(p.conversation_id ?? "");
  const { data: conv } = await createAdminClient().from("conversations").select("id, area").eq("id", conversationId).maybeSingle();
  const slug = slugDeRubro(a.rubro_id);
  if (!conv || !(AREAS_DE_PERFIL[slug] ?? [slug]).includes((conv as any).area)) throw new Error("El chat ya no existe o no es de este perfil.");
  const valores = Array.isArray(p.valores) ? p.valores.map((v: unknown) => String(v ?? "").slice(0, 200)) : [];
  const r = await enviarReapertura(conversationId, { templateId: String(p.template_id ?? ""), valores });
  return { enviado: true, fuera_de_horario: r.fueraDeHorario };
}
