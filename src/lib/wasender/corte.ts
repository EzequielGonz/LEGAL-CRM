/**
 * Cortes temporales de una línea por QR (26/12). Mientras la línea está conectando o desconectada el bot no puede
 * contestar y el chat queda para una persona; antes quedaba así para siempre. Ahora esa toma queda anotada y, al
 * volver la línea, se devuelven SOLO esos chats, si nadie los tocó ni hay motivo para que los siga una persona.
 * Puras: se prueban solas.
 */
import { rescatable, type MensajeDelChat } from "@/lib/ai-agent/espera";

/** Evento de `wasender_eventos` que anota la toma. */
export const EVENTO_CORTE = "corte_toma";

export interface LineaParaCorte {
  estado: string | null;
  habilitada: boolean;
  responde_con_bot: boolean;
  modo_prueba: boolean;
  archivada_at: string | null;
}

/** Línea preparada para que conteste el bot (le falte o no la conexión). El modo prueba tiene su propio ida y vuelta. */
const atiendeElBot = (l: LineaParaCorte) => l.habilitada && l.responde_con_bot && !l.archivada_at && !l.modo_prueba;

/** ¿Lo único que impide contestar es un corte que se arregla solo? Sin sesión o apagada a mano no lo es. */
export function esCorteTemporal(l: LineaParaCorte, habilitadoGlobal: boolean): boolean {
  return habilitadoGlobal && atiendeElBot(l) && (l.estado === "connecting" || l.estado === "disconnected");
}

export function puedeRetomarTrasCorte(l: LineaParaCorte, habilitadoGlobal: boolean): boolean {
  return habilitadoGlobal && atiendeElBot(l) && l.estado === "connected";
}

export interface ChatTomado {
  ai_enabled: boolean | null;
  human_takeover_at: string | null;
  wasender_toma_automatica_at: string | null;
}

/** ¿El chat sigue exactamente como lo dejó el corte? Cualquier toma, devolución o pausa posterior cambia una de las horas. */
export function sigueTomadoPorElCorte(c: ChatTomado, toma: string): boolean {
  const igual = (x: string | null) => !!x && Date.parse(x) === Date.parse(toma);
  return c.ai_enabled === false && igual(c.wasender_toma_automatica_at) && igual(c.human_takeover_at);
}

/** Lo que puede tardar el pedido del mensaje entre anotar la toma y apagar el bot (es su tope de ejecución). */
const TOMA_EN_VUELO_MS = 60_000;

/** ¿La toma está anotada pero todavía no se aplicó? Cerrar la anotación ahí dejaría el chat apagado sin registro. */
export function tomaEnVuelo(c: ChatTomado, toma: string, ahora: Date): boolean {
  return c.ai_enabled === true && ahora.getTime() - Date.parse(toma) < TOMA_EN_VUELO_MS;
}

/** ¿El rescate puede contestar lo que quedó esperando? Tiene que poder leerlo y estar dentro de su franja. */
export function loPuedeContestarElBot(m: MensajeDelChat, ahora: Date, maxMin: number): boolean {
  return rescatable(m) && ahora.getTime() - Date.parse(m.created_at) <= maxMin * 60_000;
}
