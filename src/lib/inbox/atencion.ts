/**
 * Quién atendió cada captación y pedidos «con IA» del chat (19/12, rescate de
 * codex/panel-conectado-preview) · puras.
 *
 * El CRM guarda en el evento de captación vigente (`capture_events.actor`) si la cerró la IA, una
 * persona del panel («operador») o el sistema. Acá solo se traduce ese rol: nunca se inventan
 * nombres de operadores ni se deduce del último mensaje o del bot que atiende hoy.
 */
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { esUuid } from "@/lib/rutas/comprobar";

/**
 * Lo que dice la pantalla cuando la base no dejó leer quién cerró (19/12). No es lo mismo que «Sin
 * identificar», que quiere decir que el CRM no tiene el dato.
 */
export const CIERRE_NO_LEIDO = "No se pudo leer quién cerró";

/**
 * Rol de quien cerró la captación, en palabras del panel. Con `leido` en falso (la base no respondió)
 * lo dice así, en vez de hacerlo pasar por un dato que falta. Pura.
 */
export function responsableDeCierre(actor?: string | null, leido = true): string {
  if (!leido) return CIERRE_NO_LEIDO;
  switch (actor) {
    case "ia":
      return "Agente IA";
    case "operador":
      return "Equipo humano";
    case "sistema":
      return "Registro del sistema";
    case "migracion":
      return "Carga inicial";
    default:
      return "Sin identificar";
  }
}

/**
 * Referencia exacta a un chat («chat:UUID» o el UUID solo) para que Jarvis busque una sola
 * conversación. Devuelve el UUID; `false` si dice «chat:» pero no trae un UUID completo (nunca se
 * busca por los últimos dígitos como si fuera un teléfono); `null` si no es una referencia. Pura.
 */
export function referenciaDeChat(persona: string): string | false | null {
  const texto = persona.trim();
  if (!/^chat:/i.test(texto)) return esUuid(texto) ? texto : null;
  const id = texto.slice(5).trim();
  return esUuid(id) ? id : false;
}

/** Lo que Jarvis hace con un chat: lo usan la tarjeta (al leerlo) y los pedidos escritos para Jarvis. */
export const TAREAS_CHAT = {
  responder:
    "Prepará un borrador breve para responder al último mensaje, sin prometer resultados ni dar precios. Si ya se le respondió o pidió que no le escriban, avisame en vez de redactar.",
  revisar:
    "¿Pidió o aceptó que lo contacten? Mostrame la frase exacta de la persona y qué falta confirmar. Una consulta de precio sola no alcanza.",
  derivar:
    "Prepará una nota interna para derivar: el motivo, el horario acordado y qué falta, sin datos personales. Antes fijate que siga captado y sin derivar.",
} as const;
export type TareaChat = keyof typeof TAREAS_CHAT;

/**
 * Pedido editable para Jarvis (19/12): solo la referencia al chat y el perfil, nunca el nombre, el
 * teléfono ni texto de la conversación. Jarvis lo recibe escrito en su entrada y no lo manda solo;
 * el pedido además le dice que no envíe nada ni cambie estados. Sin un UUID válido, no hay pedido. Pura.
 */
export function pedidoDeChat(perfil: SlugPerfil, id: string, accion: TareaChat): string | null {
  if (!esUuid(id) || !esSlugPerfil(perfil)) return null;
  return `${TAREAS_CHAT[accion]} Solo leé el chat:${id} del perfil ${perfil}. Si no lo encontrás, avisame. No envíes nada ni cambies estados.`;
}

/** «Preguntarle más»: deja la referencia puesta y la pregunta la escribe la persona. Pura. */
export function pedidoParaPreguntar(perfil: SlugPerfil, id: string): string | null {
  if (!esUuid(id) || !esSlugPerfil(perfil)) return null;
  return `Sobre el chat:${id} del perfil ${perfil}: solo leelo, no envíes nada ni cambies estados. Mi pregunta: `;
}
