/**
 * Quién atendió cada captación (19/12, rescate de codex/panel-conectado-preview) · puras.
 *
 * El CRM guarda en el evento de captación vigente (`capture_events.actor`) si la cerró la IA, una
 * persona del panel («operador») o el sistema. Acá solo se traduce ese rol: nunca se inventan
 * nombres de operadores ni se deduce del último mensaje o del bot que atiende hoy.
 */

/** Rol de quien cerró la captación, en palabras del panel. Pura. */
export function responsableDeCierre(actor?: string | null): string {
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
