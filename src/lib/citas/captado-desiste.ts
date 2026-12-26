import { esEnojoConNosotros } from "@/lib/agentes/crisis-y-enojo";
import { interpretarPreferencia } from "@/lib/citas/llamada-reglas";
import { puedePedirBaja } from "@/lib/hoy/baja";
import { cierreClaroDe } from "@/lib/hoy/descartes";

/** «Cancelen», «me arrepentí», «ya no hace falta», «ya me atendió otro»: no quiere la llamada, aunque no pida la baja. */
const NO_QUIERE_LA_LLAMADA =
  /\b(?:cancel(?:a|ar|en|e|alo|enla|enlo|ala|o)|desisto|me arrepenti|no me interesa|(?:ya )?no (?:hace falta|es necesari[oa]|(?:la |lo )?(?:quiero|necesito))|ya me (?:atendi|atendieron|asesor|resolvi)\w*)\b/;

/**
 * ¿Un captado ya no quiere que lo llamen? (26/12) Pura.
 * - «baja»: el mensaje entero pide que no le escriban. Se registra como la de cualquiera.
 * - «desiste»: alcanza con la sospecha, porque no cierra nada: frena los recordatorios y lo confirma una persona.
 * Si nombra un día o dice que no puede, es una respuesta sobre la llamada, no un rechazo.
 */
export function desisteDeLaLlamada(texto: string | null | undefined, now: Date): "baja" | "desiste" | null {
  const cierre = cierreClaroDe(texto);
  if (cierre) return cierre.tipo === "baja" ? "baja" : "desiste";
  if (!texto || /\?/.test(texto)) return null;
  const p = interpretarPreferencia(texto, now);
  if (p.dia || p.franja || p.pideCambio || p.nombraOtro) return null;
  const t = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return esEnojoConNosotros(texto) || puedePedirBaja(texto) || NO_QUIERE_LA_LLAMADA.test(t) ? "desiste" : null;
}
