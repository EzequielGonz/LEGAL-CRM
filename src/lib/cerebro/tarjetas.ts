/**
 * Tarjetas del Cerebro funcional (11/12, pedido del dueño: «el cerebro está súper mal hecho»).
 * Arma las cinco tarjetas de la pantalla (Para decidir, Oficina, Salud, Aprendido, Memoria y mapa)
 * a partir de lo que ya lee la página. Función pura, sin base ni reloj propio: se prueba sin red.
 *
 * Una cifra, una fuente: la Oficina se cuenta con `colasDeTareas` (la misma función del tablero de
 * /oficina), la Salud con `resumenSalud` sobre `leerSaludCompleta` (la misma lectura de /salud y de
 * la barra) y los pendientes con `pendientesVisibles`. Antes el Cerebro mezclaba «escritorios
 * trabajando» (0) con «tareas abiertas» que contaban las aprobadas, y ponía de cifra grande
 * «0 urgentes» con 16 abiertos.
 */
import { colasDeTareas, type TareaOficina } from "@/lib/oficina/reglas";
import { pendientesVisibles, type PendienteVivo } from "@/lib/cerebro/pendientes";
import { resumenSalud, type ItemSalud } from "@/lib/salud/reglas";
import type { ResumenGrafo } from "@/lib/cerebro/anillo";

export type IdTarjeta = "decidir" | "oficina" | "salud" | "aprendido" | "memoria";
/** grave: frena o es urgente · atencion: hay algo para mirar · ok: al día · sin_dato: no se pudo leer. */
export type EstadoTarjeta = "grave" | "atencion" | "ok" | "sin_dato";

export interface TarjetaCerebro {
  id: IdTarjeta;
  titulo: string;
  /** La cifra grande; null = no se pudo leer (se muestra «—», nunca 0 inventado). */
  numero: number | null;
  unidad: string;
  /** Una línea con el desglose (de la misma fuente que la cifra). */
  detalle: string;
  estado: EstadoTarjeta;
  href: string;
  /** Texto del enlace, con verbo. */
  accion: string;
  /** 11/12 tarde (estilo del 22/11 reversionado): 0 a 1 para el anillo del medallón; null = anillo fino sin arco. */
  parte: number | null;
  /** El desglose en chips cortos (misma fuente que la cifra), para leer de un vistazo. */
  chips: string[];
  /** Una línea didáctica: para qué sirve la tarjeta. */
  paraQue: string;
  /** Lo primero que conviene mirar (solo cuando hay un problema concreto). */
  foco?: string;
  /** «Qué significa» la cifra, en palabras simples (se abre al pasar o tocar el «?»). */
  significa: string;
}

export interface CifrasOficina {
  entrada: number;
  enMarcha: number;
  repasar: number;
  esperanOk: number;
  /** Todo lo que no está cerrado: entrada + en marcha + para repasar + para tu OK (igual que las pestañas de /oficina). */
  abiertas: number;
}

/** Las cifras de la Oficina con las mismas colas del tablero de /oficina. */
export function cifrasOficina(tareas: readonly TareaOficina[]): CifrasOficina {
  const c = colasDeTareas(tareas as TareaOficina[]);
  return {
    entrada: c.entrada.length,
    enMarcha: c.marcha.length,
    repasar: c.repasar.length,
    esperanOk: c.ok.length,
    abiertas: c.entrada.length + c.marcha.length + c.repasar.length + c.ok.length,
  };
}

/** «1 tarea» / «3 tareas». */
export function contar(n: number, singular: string, plural: string): string {
  return `${n.toLocaleString("es-AR")} ${n === 1 ? singular : plural}`;
}

/** «11/12» en hora argentina, sin depender del reloj del servidor. */
export function fechaCorta(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const ar = new Date(d.getTime() - 3 * 3_600_000);
  return `${String(ar.getUTCDate()).padStart(2, "0")}/${String(ar.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Parte de un total para el anillo (0 a 1); null si no hay total. */
export function proporcion(parte: number, total: number): number | null {
  if (!Number.isFinite(parte) || !Number.isFinite(total) || total <= 0) return null;
  return Math.max(0, Math.min(1, parte / total));
}

function recorte(t: string, max: number): string {
  const s = t.replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

export interface EntradaTarjetas {
  pendientes: { disponible: boolean; items: readonly PendienteVivo[] };
  /** Propuestas de Jarvis esperando el OK (null = no se pudo leer). */
  propuestasJarvis: number | null;
  oficina: readonly TareaOficina[] | null;
  /** `leerSaludCompleta` (sistema, Meta y Wasender); null = no se pudo leer. */
  salud: readonly ItemSalud[] | null;
  /** Lo aprendido vigente, lo más nuevo primero. null = el cuaderno no está activado o no se pudo leer. */
  aprendido: readonly { titulo: string; created_at: string }[] | null;
  decisiones: number;
  grafo: ResumenGrafo | null;
}

export function tarjetaDecidir(e: Pick<EntradaTarjetas, "pendientes" | "propuestasJarvis">): TarjetaCerebro {
  const base = {
    id: "decidir" as const,
    titulo: "Para decidir",
    href: "#pendientes",
    accion: "Ver pendientes",
    paraQue: "Lo que espera una respuesta de ustedes antes de seguir.",
    significa: "Pendientes abiertos: tareas y preguntas que el Cerebro no puede cerrar solo. Los urgentes van primero; las propuestas de Jarvis esperan tu OK.",
  };
  if (!e.pendientes.disponible) return { ...base, numero: null, unidad: "pendientes", detalle: "No pude leer los pendientes (falta la migración 0690 o la base no respondió).", estado: "sin_dato", parte: null, chips: [] };
  const abiertos = pendientesVisibles(e.pendientes.items, null);
  const urgentes = abiertos.filter((p) => p.urgente).length;
  const preguntas = abiertos.filter((p) => p.columna === "pregunta").length;
  const partes = [contar(urgentes, "urgente", "urgentes"), contar(preguntas, "pregunta", "preguntas")];
  if (e.propuestasJarvis != null && e.propuestasJarvis > 0) partes.push(contar(e.propuestasJarvis, "propuesta de Jarvis", "propuestas de Jarvis"));
  return {
    ...base,
    numero: abiertos.length,
    unidad: abiertos.length === 1 ? "pendiente abierto" : "pendientes abiertos",
    detalle: abiertos.length === 0 && !(e.propuestasJarvis && e.propuestasJarvis > 0) ? "Nada para decidir ahora." : partes.join(" · "),
    estado: urgentes > 0 ? "grave" : abiertos.length > 0 || (e.propuestasJarvis ?? 0) > 0 ? "atencion" : "ok",
    parte: proporcion(urgentes, abiertos.length),
    chips: abiertos.length === 0 && !(e.propuestasJarvis && e.propuestasJarvis > 0) ? [] : partes,
  };
}

export function tarjetaOficina(tareas: EntradaTarjetas["oficina"]): TarjetaCerebro {
  const base = {
    id: "oficina" as const,
    titulo: "Oficina",
    href: "/oficina",
    accion: "Abrir la Oficina",
    paraQue: "Donde los agentes trabajan las tareas y te las devuelven para aprobar.",
    significa: "Esperan tu OK: trabajos terminados por los agentes que no salen sin tu aprobación. El anillo muestra qué parte de lo abierto ya está listo para revisar.",
  };
  if (!tareas) return { ...base, numero: null, unidad: "esperan tu OK", detalle: "No pude leer la Oficina ahora.", estado: "sin_dato", parte: null, chips: [] };
  const c = cifrasOficina(tareas);
  const partes = [`${c.enMarcha.toLocaleString("es-AR")} en marcha`, `${c.repasar.toLocaleString("es-AR")} para repasar`, `${c.entrada.toLocaleString("es-AR")} en la mesa de entrada`];
  return {
    ...base,
    numero: c.esperanOk,
    unidad: c.esperanOk === 1 ? "espera tu OK" : "esperan tu OK",
    detalle: c.abiertas === 0 ? "Sin tareas abiertas." : partes.join(" · "),
    estado: c.esperanOk > 0 ? "atencion" : "ok",
    parte: proporcion(c.esperanOk, c.abiertas),
    chips: c.abiertas === 0 ? [] : partes,
  };
}

export function tarjetaSalud(items: EntradaTarjetas["salud"]): TarjetaCerebro {
  const base = {
    id: "salud" as const,
    titulo: "Salud",
    href: "/salud",
    accion: "Abrir Salud",
    paraQue: "Si las líneas, los bots y los envíos andan bien.",
    significa: "Problemas activos: controles en rojo (frenan el trabajo) o en amarillo (para revisar). El anillo muestra la parte de los controles que está en verde.",
  };
  if (!items) return { ...base, numero: null, unidad: "problemas activos", detalle: "No pude leer la salud ahora.", estado: "sin_dato", parte: null, chips: [] };
  const r = resumenSalud(items as ItemSalud[]);
  const activos = r.rojo + r.amarillo;
  let detalle: string;
  if (activos === 0) detalle = items.length ? `Todo en orden · ${contar(items.length, "control", "controles")} en verde` : "Sin controles para mostrar.";
  else {
    const primero = items.find((i) => i.estado === "rojo") ?? items.find((i) => i.estado === "amarillo");
    const conteo = r.rojo ? `${r.rojo.toLocaleString("es-AR")} ${r.rojo === 1 ? "frena" : "frenan"} el trabajo · ${r.amarillo.toLocaleString("es-AR")} para revisar` : `${r.amarillo.toLocaleString("es-AR")} para revisar`;
    detalle = primero ? `${conteo} · ${recorte(primero.titulo, 60)}` : conteo;
  }
  const primeroActivo = activos ? items.find((i) => i.estado === "rojo") ?? items.find((i) => i.estado === "amarillo") : undefined;
  const chips: string[] = [];
  if (r.rojo) chips.push(`${r.rojo.toLocaleString("es-AR")} ${r.rojo === 1 ? "frena" : "frenan"}`);
  if (r.amarillo) chips.push(`${r.amarillo.toLocaleString("es-AR")} para revisar`);
  if (r.verde) chips.push(`${r.verde.toLocaleString("es-AR")} en verde`);
  return {
    ...base,
    numero: activos,
    unidad: activos === 1 ? "problema activo" : "problemas activos",
    detalle,
    estado: r.rojo ? "grave" : r.amarillo ? "atencion" : "ok",
    parte: proporcion(r.verde, items.length),
    chips,
    ...(primeroActivo ? { foco: `Lo primero: ${recorte(primeroActivo.titulo, 70)}` } : {}),
  };
}

export function tarjetaAprendido(items: EntradaTarjetas["aprendido"]): TarjetaCerebro {
  const base = {
    id: "aprendido" as const,
    titulo: "Aprendido",
    href: "#aprendido",
    accion: "Ver y enseñar",
    paraQue: "Lo que el Cerebro sabe porque se lo enseñaron o lo aprendió solo.",
    significa: "Notas y reglas vigentes: lo que usa para responder y para los bots. Lo archivado no cuenta (no se borra).",
  };
  if (!items) return { ...base, numero: null, unidad: "notas y reglas", detalle: "El cuaderno no está activado o no se pudo leer.", estado: "sin_dato", parte: null, chips: [] };
  const ultimo = items[0];
  const fecha = ultimo ? fechaCorta(ultimo.created_at) : null;
  return {
    ...base,
    numero: items.length,
    unidad: items.length === 1 ? "nota o regla vigente" : "notas y reglas vigentes",
    detalle: ultimo ? `Lo último${fecha ? ` (${fecha})` : ""}: «${recorte(ultimo.titulo, 70)}»` : "Todavía no aprendió nada: enseñale desde la caja de arriba.",
    estado: "ok",
    parte: null,
    chips: fecha ? [`Último: ${fecha}`] : [],
  };
}

export function tarjetaMemoria(e: Pick<EntradaTarjetas, "decisiones" | "grafo">): TarjetaCerebro {
  const base = {
    id: "memoria" as const,
    titulo: "Memoria y mapa",
    href: "#mapa",
    accion: "Buscar en el mapa",
    paraQue: "Las órdenes guardadas y el mapa del código para encontrar cualquier cosa.",
    significa: "Piezas en el mapa del código: archivos y funciones que Graphify unió con sus conexiones. Sirve para ubicar dónde está cada parte del panel.",
  };
  const nodos = e.grafo?.nodos ?? null;
  const partes = [contar(e.decisiones, "decisión guardada", "decisiones guardadas")];
  if (e.grafo?.relaciones != null) partes.push(contar(e.grafo.relaciones, "conexión", "conexiones"));
  if (e.grafo?.fecha) partes.push(`mapa del ${e.grafo.fecha}`);
  return {
    ...base,
    numero: nodos,
    unidad: "piezas en el mapa del código",
    detalle: nodos == null ? `${partes[0]} · el mapa del código no está armado` : partes.join(" · "),
    estado: nodos == null ? "sin_dato" : "ok",
    parte: null,
    chips: partes,
  };
}

/** Las cinco tarjetas, en el orden de la pantalla: lo que pide una decisión primero. */
export function armarTarjetas(e: EntradaTarjetas): TarjetaCerebro[] {
  return [tarjetaDecidir(e), tarjetaOficina(e.oficina), tarjetaSalud(e.salud), tarjetaAprendido(e.aprendido), tarjetaMemoria(e)];
}
