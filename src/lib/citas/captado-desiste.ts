import { esEnojoConNosotros } from "@/lib/agentes/crisis-y-enojo";
import { esTodoElMensaje, pideBaja } from "@/lib/hoy/baja";
import { cierreClaroDe } from "@/lib/hoy/descartes";
import { loQueDijo, normalizar } from "@/lib/hoy/dicho";

/** «Cancelen», «anulen el turno», «me arrepentí», «dejalo sin efecto». */
const CANCELA =
  "(?:(?:quiero|quisiera|queria|necesito|prefiero|pueden|podes|podrian|podrias|mejor) )?(?:(?:cancel|anul)(?:en|a|e|ar|ame|enme|emos|enla|enlo|ala|alo|arla|arlo)|suspend(?:an|e|er|anla|erla))(?: (?:(?:la|el|mi|esa|ese) )?(?:llamad[ao]|turno|cita|consulta|reunion|todo))?" +
  "|me arrepenti|desisto|dej(?:alo|enlo|ala|enla|emoslo)(?: (?:sin efecto|asi|ahi))?";

/** Lo que dice quien ya no quiere la llamada. Vale solo si es el mensaje entero: «no me llamen antes de las 18» la quiere. */
const DESISTE = [
  CANCELA,
  "no (?:voy a|vamos a|quiero|queremos) (?:seguir|avanzar|continuar)(?: (?:adelante|con (?:esto|la consulta|el tramite|el caso)))?",
  "(?:ya )?no (?:me interesa|estoy (?:mas )?interesad[oa])(?: (?:mas|la llamada|el llamado))?",
  "(?:ya )?no (?:hace falta|es necesari[oa])(?: (?:que me (?:llamen|llame|contacten)|la llamada|el llamado))?",
  "(?:ya )?no (?:quiero |quisiera )?(?:que )?(?:me |nos )?(?:llam(?:en|es|e)|contact(?:en|es|e)|escrib(?:an|as|a))(?: mas)?",
  "(?:ya )?no (?:la |lo )?(?:quiero|necesito)(?! nada)(?: (?:la llamada|el llamado|la cita|el turno|hablar))?",
  "ya (?:me |nos |lo |la )?(?:atendi|atendio|atendieron|asesore|asesoro|asesoraron|resolvi|resolvio|resolvieron|arregle|arreglamos|solucione|soluciono)(?: (?:con )?(?:(?:la|el|un|una|otr[oa]|mi) )*(?:abogad[oa]|asesora?|estudio|agencia|concesionari[oa]|empresa|persona|prepaga|obra social))?",
];
const entero = (partes: string[]) => new RegExp(`\\b(?:${partes.join("|")})(?= |$)`, "g");
const SOLO_CANCELA = entero([CANCELA]);
const YA_NO_LA_QUIERE = entero(DESISTE);
/** «No cancelen», «no la quiero cancelar»: lo contrario. */
const NO_CANCELEN = /\bno (?:(?:la|lo|me|se) )?(?:(?:quiero|quisiera|queria|quieran|necesito|vayan a|hace falta) )?(?:cancel|anul|suspend)/;
/** «No, gracias» contesta «si necesitás cambiar el día, escribinos»: no rechaza la llamada. */
const NO_GRACIAS = /^no (?:(?:muchas|muchisimas) )?gracias$/;

/**
 * ¿Un captado ya no quiere que lo llamen? (26/12) Pura.
 * - «baja»: pide que no le escriban. Se registra como la de cualquiera.
 * - «desiste»: no quiere la llamada. No cierra nada: frena los avisos y lo confirma una persona.
 * Como en las bajas, decide solo si el mensaje entero dice eso. Ante la duda, null: los avisos siguen y lo lee una persona.
 */
export function desisteDeLaLlamada(texto: string | null | undefined): "baja" | "desiste" | null {
  const dicho = loQueDijo(texto);
  const t = normalizar(dicho);
  if (!t || dicho.includes("?") || NO_GRACIAS.test(t) || NO_CANCELEN.test(t)) return null;
  const sinCancelar = t.replace(SOLO_CANCELA, " ").replace(/\s+/g, " ").trim();
  if (pideBaja(texto) || (sinCancelar !== t && pideBaja(sinCancelar))) return "baja";
  if (cierreClaroDe(texto) || esEnojoConNosotros(texto)) return "desiste";
  return t.search(YA_NO_LA_QUIERE) >= 0 && esTodoElMensaje(texto, [YA_NO_LA_QUIERE]) ? "desiste" : null;
}
