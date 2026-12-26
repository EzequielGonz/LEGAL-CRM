/**
 * Chat rápido y canal del equipo para la Oficina como edificio (11/12 noche).
 *
 * El edificio nuevo (`EdificioOficina`) reemplazó a la Oficina caminable y con ella se habían ido
 * las preguntas rápidas a cada agente, el enlace «Abrir en Jarvis» y el canal del equipo. Acá se
 * vuelven a armar con las mismas funciones puras de `recorrido.ts`, traduciendo el estado de cada
 * agente del edificio al estado visual que esas funciones esperan. Nada se inventa: no hay avance en
 * porcentaje en el edificio, así que «¿Cuánto te falta?» no da un número.
 */
import { AREAS, type Area, type TareaOficina } from "@/lib/oficina/reglas";
import type { EstadoVisual } from "@/lib/oficina/escena";
import { mensajesDelEquipo, respuestaAgente, type AgenteChat, type MensajeEquipo, type Pregunta } from "@/lib/oficina/recorrido";
import type { AgenteEmpresa, EstadoEmpresa } from "@/lib/oficina/edificio-datos";

/** Estado visual del agente para el chat: «en pausa» con tarea es trabajo en cola; sin tarea, libre. */
export function estadoParaChat(a: Pick<AgenteEmpresa, "estado" | "tarea">): EstadoVisual {
  if (a.estado === "trabajando" || a.estado === "revisando") return "trabajando";
  if (a.estado === "esperando_ok") return "listo";
  return a.tarea ? "en_cola" : "libre";
}

/**
 * Respuesta del agente a una pregunta rápida, sin gastar IA. Devuelve null si el agente no recibe
 * pedidos (no tiene sector).
 */
export function respuestaDelEdificio(a: AgenteEmpresa, p: Pregunta): string | null {
  if (!a.area) return null;
  const estado = estadoParaChat(a);
  if (p === "cuanto" && estado === "trabajando") {
    return a.estado === "revisando"
      ? "Estoy revisando. Cuando termine, la entrega pasa al comité o a tu OK, según lo que sea."
      : "No llevo la cuenta en porcentaje. Cuando termine, la paso al Director para que la revise; si necesita tu decisión, te llega a «Para tu OK».";
  }
  const chat: AgenteChat = { nombre: a.nombre, rol: a.rol, estado, tarea: a.tarea, progreso: 0, area: a.area, motor: "" };
  return respuestaAgente(chat, p);
}

type Puesto = { nombre: string; estado: EstadoVisual; tarea: string | null };

/**
 * Canal del equipo del edificio: los pasos reales que dejaron los agentes en las tareas y, si faltan,
 * lo que hace ahora cada agente que trabaja o espera tu OK. En pausa no habla (no hay paseo al café).
 */
export function canalDelEdificio(tareas: Pick<TareaOficina, "id" | "titulo" | "recorrido">[], empresa: Pick<EstadoEmpresa, "agentes">, max = 5): MensajeEquipo[] {
  const salas = Object.fromEntries(AREAS.map((area) => [area, { puestos: [] as Puesto[], mensajeros: [] as number[] }])) as Record<Area, { puestos: Puesto[]; mensajeros: number[] }>;
  for (const a of empresa.agentes) {
    if (!a.area) continue;
    const estado = estadoParaChat(a);
    // «en pausa» no suma mensajes: sin tarea sería un paseo al café que el edificio no muestra.
    salas[a.area].puestos.push({ nombre: a.nombre, estado: estado === "libre" ? "en_cola" : estado, tarea: a.tarea });
  }
  return mensajesDelEquipo(tareas, salas, max);
}
