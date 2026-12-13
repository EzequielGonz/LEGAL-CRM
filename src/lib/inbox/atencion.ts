import { esUuid } from "@/lib/rutas/comprobar";
import type { SlugPerfil } from "@/lib/marca";

/** Solo el evento vigente atribuye la captación. El último mensaje o el bot actual no dicen quién cerró. */
export function responsableDeCierre(actor?: string | null): string {
  switch (actor) {
    case "ia": return "Agente IA";
    case "operador": return "Equipo humano";
    case "sistema": return "Registro del sistema";
    case "migracion": return "Carga inicial";
    default: return "Sin identificar";
  }
}

/** Las referencias incompletas jamás se buscan por los últimos dígitos como si fueran teléfonos. */
export function referenciaDeChat(persona: string): string | false | null {
  if (!/^chat:/i.test(persona)) return esUuid(persona) ? persona : null;
  const id = persona.slice(5).trim();
  return esUuid(id) ? id : false;
}

const tareas = {
  responder: "Prepará un borrador breve para responder al último mensaje, sin prometer resultados. Si ya se respondió o pidió que no le escriban, avisame en vez de redactar.",
  revisar: "¿Pidió o aceptó que lo contacten? Mostrame la frase exacta de la persona y qué falta confirmar. Una consulta de precio sola no alcanza.",
  derivar: "Prepará una nota interna para derivar. Resumí el motivo y el horario acordado, indicá qué falta y omití datos personales. Verificá primero que siga captado y sin derivar.",
};

/** Pedido editable para Jarvis. No viajan el nombre de la persona, el teléfono ni texto de la conversación. */
export function pedidoDeChat(perfil: SlugPerfil, id: string, accion: keyof typeof tareas): string | null {
  if (!esUuid(id)) return null;
  return `${tareas[accion]} Solo leé el chat:${id} del perfil ${perfil}. Si no lo encontrás, avisame. No envíes nada ni cambies estados.`;
}
