/**
 * Puente entre el motor de la empresa (`src/lib/oficina/empresa`, `estadoEmpresa()`) y la escena del
 * edificio (`edificio-datos.ts`), 11/12. Los dos nombran distinto los pisos y los estados; acá se traduce.
 *
 * Regla: si la empresa está apagada y no tiene nada en marcha ni entregas esperando, la escena sigue
 * mostrando el trabajo real de la Oficina (las tareas de siempre). Si la empresa trabaja, la escena
 * muestra sus agentes. «Para tu OK» es solo lo que espera al dueño (19/12): las entregas del motor son
 * informes que aprueba el comité y además ya están en las tareas, así que no se suman.
 * Pura: sin base ni red; la usan el componente de cliente y las pruebas.
 */
import type { EstadoEmpresa as EstadoMotor } from "@/lib/oficina/empresa/tipos";
import { rolPorId } from "@/lib/oficina/empresa/organigrama";
import { PISOS, PISOS_BASE, type AgenteEmpresa, type EstadoAgente, type EstadoEmpresa, type PisoId } from "./edificio-datos";

/** Pisos del motor → pisos de la escena. */
export const PISO_DE_MOTOR: Readonly<Record<string, PisoId>> = {
  direccion: "direccion",
  landing_seo: "landing-seo",
  panel: "panel",
  redes: "redes",
  cerebro: "cerebro",
  diseno: "diseno-preferencias",
};

/** Estado de un agente del motor → estado que entiende la escena. */
export function estadoDeAgenteMotor(estado: string, actividad: "produce" | "revisa" | null): EstadoAgente {
  if (estado === "listo") return "esperando_ok";
  if (estado === "trabajando") return actividad === "revisa" ? "revisando" : "trabajando";
  return "en_pausa";
}

/** ¿La empresa tiene algo para mostrar? (encendida, con algo en marcha o con entregas esperando). */
export function empresaConActividad(m: EstadoMotor): boolean {
  if (!m.migracionAplicada || m.agentes.length === 0) return false;
  return m.encendida || m.entregas.length > 0 || m.agentes.some((a) => a.estado === "trabajando" || a.estado === "listo");
}

export function estadoEdificioDesdeMotor(m: EstadoMotor | null | undefined, respaldo: EstadoEmpresa): EstadoEmpresa {
  if (!m || !empresaConActividad(m)) return respaldo;
  const porSala = new Map<PisoId, number>();
  const agentes: AgenteEmpresa[] = [];
  for (const a of m.agentes) {
    const piso = PISO_DE_MOTOR[a.piso];
    if (!piso) continue;
    const salas = PISOS_BASE[piso].salas.filter((s) => s.id !== "para-tu-ok");
    const i = porSala.get(piso) ?? 0;
    porSala.set(piso, i + 1);
    const director = piso === "direccion" && a.jefe;
    agentes.push({
      id: `empresa-${a.id}`,
      nombre: a.oficio,
      rol: a.tarea,
      piso,
      sala: director ? (salas.find((s) => s.id === "despacho")?.id ?? salas[0].id) : salas[i % salas.length].id,
      estado: estadoDeAgenteMotor(a.estado, a.actividad),
      tarea: a.enTarea?.titulo ?? null,
      gastoUsd: null,
      director,
      area: rolPorId(a.id)?.area ?? null,
    });
  }
  if (agentes.length === 0) return respaldo;
  const topeUsd = m.topes.geminiMensualUsd + m.topes.claudeMensualUsd;
  return {
    pisos: PISOS.map((p) => PISOS_BASE[p]),
    agentes,
    gasto: { mesUsd: Number.isFinite(m.gasto.mesUsd) ? m.gasto.mesUsd : null, topeUsd: topeUsd > 0 ? topeUsd : null },
    // 19/12 (revisión del arreglo de Codex): antes sumaba m.entregas, que son informes aprobados por el
    // comité y que además ya vienen en las tareas (contaban doble). Misma cuenta que el lateral.
    paraTuOk: respaldo.paraTuOk,
    actualizado: m.generadoAt,
    origen: "motor",
  };
}
