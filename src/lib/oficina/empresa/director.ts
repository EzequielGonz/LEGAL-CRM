/**
 * El Director de la empresa (11/12). En cada latido junta candidatos de las fuentes reales del panel,
 * los ordena con la regla de los dueños (1 VITA, 2 Marketing, 3 Coberturas y Autos), asigna como mucho
 * N tareas por turno y escribe por qué eligió cada una. Cada tarea tiene quien la produce y otro rol
 * distinto que la revisa.
 *
 * Puro: sin base ni red.
 */
import type { Slug } from "@/lib/alcance";
import { marcaDe } from "@/lib/marca";
import { jefeDe, pisoPorId, rolPorId, NOMBRE_TIPO, type PisoId, type RolEmpresa, type TipoTrabajo } from "./organigrama";
import { NOMBRE_FUENTE, NOMBRE_GRAVEDAD, type Candidato, type FuenteCandidato } from "./fuentes";

/** Prioridad de cada rubro (ORDENES 1): 0 va primero. Coberturas y Autos comparten el tercer lugar. */
export const PRIORIDAD_RUBRO: Record<Slug, number> = { juridico: 0, marketing: 1, coberturas_medicas: 2, agencia_0km: 2 };
/** Lo que es de todo el panel va después de los rubros, salvo que sea grave (afecta también a VITA). */
export const PRIORIDAD_PANEL = 3;

const ORDEN_FUENTE: Record<FuenteCandidato, number> = { salud: 0, errores: 1, auditoria: 2, oficina: 3, metricas: 4, pendientes: 5 };

export function rangoDeCandidato(c: Pick<Candidato, "rubro" | "gravedad">): number {
  if (c.rubro) return PRIORIDAD_RUBRO[c.rubro];
  return c.gravedad >= 3 ? 0 : PRIORIDAD_PANEL;
}

/** Orden del Director: rubro (VITA → Marketing → Coberturas y Autos → panel), gravedad, fuente y clave. */
export function ordenarCandidatos(cs: readonly Candidato[]): Candidato[] {
  return [...cs].sort(
    (a, b) =>
      rangoDeCandidato(a) - rangoDeCandidato(b) ||
      b.gravedad - a.gravedad ||
      ORDEN_FUENTE[a.fuente] - ORDEN_FUENTE[b.fuente] ||
      (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0)
  );
}

export function nombreRubro(r: Slug | null): string {
  return r ? marcaDe(r).nombre : "todo el panel";
}

function textoPrioridad(c: Candidato): string {
  if (c.rubro) return `es de ${nombreRubro(c.rubro)} (prioridad ${PRIORIDAD_RUBRO[c.rubro] + 1})`;
  return c.gravedad >= 3 ? "es de todo el panel y es grave (afecta también a VITA)" : "es de todo el panel";
}

/** Carga de trabajo de cada rol en este turno (para repartir). */
export type Carga = Map<string, number>;

const cargaDe = (carga: Carga, id: string) => carga.get(id) ?? 0;

function menosCargado(roles: readonly RolEmpresa[], carga: Carga): RolEmpresa | null {
  let mejor: RolEmpresa | null = null;
  for (const r of roles) if (!mejor || cargaDe(carga, r.id) < cargaDe(carga, mejor.id)) mejor = r;
  return mejor;
}

/**
 * Quién produce: un rol del piso que haga ese tipo de trabajo, primero los que no son jefes (los jefes
 * revisan) y el menos cargado. Si el piso no hace ese tipo (por ejemplo, código en Redes), lo hace el Panel.
 */
export function elegirProductor(piso: PisoId, tipo: TipoTrabajo, carga: Carga = new Map()): RolEmpresa | null {
  const delPiso = pisoPorId(piso)?.roles.filter((r) => r.produce.includes(tipo)) ?? [];
  const pool = delPiso.length ? delPiso : (pisoPorId(tipo === "codigo" ? "panel" : "direccion")?.roles.filter((r) => r.produce.includes(tipo)) ?? []);
  const sinJefes = pool.filter((r) => !r.jefe);
  return menosCargado(sinJefes.length ? sinJefes : pool, carga);
}

/**
 * Quién revisa: nunca el mismo que produce. Primero el jefe del piso, después los otros que revisan
 * en el piso y, si no hay, Control de calidad o el Abogado del diablo de Dirección. El código lo revisa
 * antes que nadie el Panel (Líder técnico o Seguridad).
 */
export function elegirRevisor(productor: RolEmpresa, tipo: TipoTrabajo, carga: Carga = new Map()): RolEmpresa {
  const piso = pisoPorId(productor.piso)!;
  const orden: RolEmpresa[] = [
    ...(tipo === "codigo" ? pisoPorId("panel")!.roles.filter((r) => r.revisa) : []),
    jefeDe(productor.piso),
    ...piso.roles.filter((r) => r.revisa && !r.jefe),
    rolPorId("control-calidad")!,
    rolPorId("abogado-diablo")!,
  ];
  const posibles = orden.filter((r, i) => r.id !== productor.id && orden.findIndex((x) => x.id === r.id) === i);
  // El primero de la lista manda; entre los de igual carga, el orden de arriba.
  const minimo = Math.min(...posibles.map((r) => cargaDe(carga, r.id)));
  return posibles.find((r) => cargaDe(carga, r.id) === minimo)!;
}

export interface Asignacion {
  candidato: Candidato;
  tipo: TipoTrabajo;
  productor: RolEmpresa;
  revisor: RolEmpresa;
  /** Por qué el Director la eligió (va a la Bitácora y a la entrega). */
  porque: string;
  /** Posición en el orden del Director (1 = la más importante). */
  orden: number;
}

export interface Descartada {
  candidato: Candidato;
  motivo: string;
}

export interface PlanDirector {
  asignaciones: Asignacion[];
  descartadas: Descartada[];
  /** Una línea para la Bitácora. */
  resumen: string;
}

export interface EntradaPlan {
  candidatos: readonly Candidato[];
  /** Claves que ya están en la cola, en curso o entregadas: no se repiten. */
  yaVistas: ReadonlySet<string>;
  /** Tareas nuevas por turno (tope de los dueños). */
  n: number;
  /** Cuántas hay en la cola sin terminar y cuántas se aceptan como mucho. */
  enCola: number;
  maxCola: number;
  /** Si hay agente programador (clave de Claude y token de GitHub). Sin él, el código se vuelve un plan. */
  permiteCodigo: boolean;
  /** Si Gemini está disponible en este turno (si no, solo se asigna código). */
  usaGemini: boolean;
}

export function porqueDe(c: Candidato, posicion: number, total: number, productor: RolEmpresa, revisor: RolEmpresa, tipo: TipoTrabajo, convertida: boolean): string {
  const piso = pisoPorId(productor.piso)!;
  const partes = [
    `Elegí «${c.titulo}» (${posicion} de ${total} candidatos): ${textoPrioridad(c)}, gravedad ${NOMBRE_GRAVEDAD[c.gravedad]}, y sale de ${NOMBRE_FUENTE[c.fuente].toLowerCase()}${c.referencia ? ` (${c.referencia})` : ""}.`,
    `Tipo: ${NOMBRE_TIPO[tipo].toLowerCase()}${convertida ? " (pedía código, pero hoy no hay agente programador: va un plan de arreglo)" : ""}.`,
    `La hace ${productor.oficio} (${piso.nombre}) y la revisa ${revisor.oficio}.`,
  ];
  return partes.join(" ");
}

/**
 * El plan del turno: ordena, saca repetidos y lo ya visto, y asigna hasta N (sin pasar el largo máximo
 * de la cola). Reparte entre roles para que no le toquen dos al mismo en el mismo turno si se puede.
 */
export function planificar(e: EntradaPlan): PlanDirector {
  const ordenados = ordenarCandidatos(e.candidatos);
  const vistas = new Set(e.yaVistas);
  const cupo = Math.max(0, Math.min(e.n, e.maxCola - e.enCola));
  const carga: Carga = new Map();
  const asignaciones: Asignacion[] = [];
  const descartadas: Descartada[] = [];
  let posicion = 0;
  for (const c of ordenados) {
    posicion++;
    if (vistas.has(c.clave)) continue;
    vistas.add(c.clave);
    if (asignaciones.length >= cupo) continue;
    const convertida = c.tipo === "codigo" && !e.permiteCodigo;
    const tipo: TipoTrabajo = convertida ? "analisis" : c.tipo;
    if (tipo !== "codigo" && !e.usaGemini) {
      descartadas.push({ candidato: c, motivo: "Gemini está al tope hoy: este turno solo propone código." });
      continue;
    }
    const productor = elegirProductor(c.piso, tipo, carga);
    if (!productor) {
      descartadas.push({ candidato: c, motivo: "Ningún rol de la empresa hace ese tipo de trabajo." });
      continue;
    }
    carga.set(productor.id, cargaDe(carga, productor.id) + 1);
    const revisor = elegirRevisor(productor, tipo, carga);
    carga.set(revisor.id, cargaDe(carga, revisor.id) + 1);
    asignaciones.push({ candidato: c, tipo, productor, revisor, orden: posicion, porque: porqueDe(c, posicion, ordenados.length, productor, revisor, tipo, convertida) });
  }
  const resumen =
    cupo === 0
      ? `La cola está llena (${e.enCola} tareas): este turno no asigno nuevas, sigo con las que hay.`
      : asignaciones.length === 0
        ? `Revisé ${ordenados.length} candidatos y no hay nada nuevo para asignar.`
        : `Revisé ${ordenados.length} candidatos y asigné ${asignaciones.length}: ${asignaciones.map((a) => `«${a.candidato.titulo}» a ${a.productor.oficio}`).join("; ")}.`;
  return { asignaciones, descartadas, resumen };
}

/** Largo máximo de la cola: tres turnos de trabajo. */
export function maxColaPara(n: number): number {
  return Math.max(1, n) * 3;
}
