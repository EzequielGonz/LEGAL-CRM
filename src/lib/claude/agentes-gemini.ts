/**
 * Agentes Gemini dentro de /claude (12/12, pedido del dueño: «sumar Gemini
 * como una segunda agente… que sean varios agentes con un rol específico»).
 * Reusa el mismo asistente de Gemini que ya corre en cada perfil (Jarvis,
 * `/api/asistente` → `conversarConAsistente`): lee los datos del perfil y
 * deja propuestas con su botón de siempre, nunca ejecuta solo. Pensado para
 * lo mecánico y de escritura (redactar, resumir, dar ideas, revisar un
 * texto), para no gastar una sesión entera del agente de Claude en eso
 * (orden 4: lo barato y verificable va a Gemini; lo de criterio, a Claude).
 *
 * Pura: sin red ni base. Cada rol solo cambia qué mensaje se arma; quien
 * decide qué leer y qué proponer sigue siendo el asistente de cada perfil
 * (con sus mismas reglas de rubros separados, datos tapados y confirmación).
 */

export interface AgenteGemini {
  id: string;
  nombre: string;
  /** Para la tarjeta: qué hace, en una frase. */
  rol: string;
  /** El Redactor necesita a quién: nombre o teléfono de la persona. */
  necesitaPersona?: boolean;
  placeholderPedido: string;
  /** Sin pedido no alcanza para armar el trabajo (ideas, revisor). */
  pedidoObligatorio?: boolean;
}

export const AGENTES_GEMINI: readonly AgenteGemini[] = [
  {
    id: "redactor",
    nombre: "Redactor de respuestas",
    rol: "Busca el chat de una persona que espera respuesta y deja un borrador como propuesta (no envía nada por su cuenta).",
    necesitaPersona: true,
    placeholderPedido: "Opcional: tono o algo puntual para incluir",
  },
  {
    id: "resumen",
    nombre: "Resumen del perfil",
    rol: "Lee las cifras y quién espera respuesta de este perfil y arma un resumen corto para contarlo.",
    placeholderPedido: "Opcional: en qué enfocarlo (por ejemplo, campañas o captación)",
  },
  {
    id: "ideas",
    nombre: "Ideas de contenido o mensajes",
    rol: "Piensa ideas concretas de publicaciones o mensajes a prospectos, a partir de lo que le pidas.",
    placeholderPedido: "Qué tipo de ideas (por ejemplo: 5 ideas de posteos para esta semana)",
    pedidoObligatorio: true,
  },
  {
    id: "revisor",
    nombre: "Redactor y revisor de textos",
    rol: "Redacta, traduce, acorta o revisa un texto que le pases, sin leer nada del panel.",
    placeholderPedido: "Pegá el texto y decí qué querés que haga con él",
    pedidoObligatorio: true,
  },
] as const;

export function agenteGeminiPorId(id: string): AgenteGemini | undefined {
  return AGENTES_GEMINI.find((a) => a.id === id);
}

const LIMITE_PEDIDO = 2000;
const LIMITE_PERSONA = 120;

/** Arma el mensaje de «usuario» que se le manda al asistente del perfil, con el rol adelante. Pura. */
export function mensajeAgenteGemini(agente: AgenteGemini, pedido: string, persona = ""): string {
  const p = String(pedido ?? "").trim().slice(0, LIMITE_PEDIDO);
  const per = String(persona ?? "").trim().slice(0, LIMITE_PERSONA);
  const partes = [`Actuá como «${agente.nombre}»: ${agente.rol}`];
  if (agente.necesitaPersona) partes.push(per ? `Es para: ${per}.` : "Elegí a la primera persona que espera respuesta en este perfil.");
  if (p) partes.push(agente.necesitaPersona ? `Indicación: ${p}` : p);
  else if (!agente.pedidoObligatorio) partes.push("Sin un pedido puntual: usá tu criterio con lo que haya en este perfil.");
  partes.push("Si hace falta cambiar algo o escribirle a alguien, dejalo como propuesta con su botón de confirmar: no lo hagas por tu cuenta.");
  return partes.join(" ");
}

/** ¿Alcanza lo que se completó para mandar el pedido? Pura: la usa el formulario antes de enviar. */
export function pedidoCompletoAgenteGemini(agente: AgenteGemini, pedido: string, persona: string): boolean {
  if (agente.necesitaPersona && !persona.trim()) return false;
  if (agente.pedidoObligatorio && !pedido.trim()) return false;
  return true;
}
