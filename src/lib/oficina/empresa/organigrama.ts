/**
 * La Oficina como empresa (11/12, pedido del dueño): «la oficina quisiera hacerla un edificio, con un piso
 * de landing y seo, otro del panel, otro de redes, otro del cerebro, otro de diseño y preferencias… con
 * muchos agentes… una empresa real, con un director».
 *
 * Organigrama: seis pisos, cada uno con un jefe y entre 3 y 5 roles con nombre de oficio. Cada rol
 * reusa un puesto que ya existe en la Oficina (`SECTORES` de sectores.ts): el oficio es el nombre que
 * se ve en el edificio; la tarea y el sector salen del puesto. Así no hay dos listas de agentes.
 *
 * Puro y sin acceso a datos: lo usan el Director, el tablero y la escena del edificio. La migración
 * 0705 guarda el mismo catálogo (una prueba compara los dos para que no se desalineen).
 */
import type { Area } from "@/lib/oficina/reglas";
import { SECTORES, type Puesto } from "@/lib/oficina/sectores";

export const PISO_IDS = ["direccion", "landing_seo", "panel", "redes", "cerebro", "diseno"] as const;
export type PisoId = (typeof PISO_IDS)[number];

/** Qué produce un rol. La revisión no es un tipo: es un paso que hace otro rol. */
export const TIPOS_TRABAJO = ["texto", "analisis", "codigo"] as const;
export type TipoTrabajo = (typeof TIPOS_TRABAJO)[number];

export const NOMBRE_TIPO: Record<TipoTrabajo, string> = { texto: "Texto", analisis: "Análisis", codigo: "Propuesta de código" };

export interface RolEmpresa {
  /** Id estable (también en la base): minúsculas y guiones. */
  id: string;
  piso: PisoId;
  /** Nombre de oficio que se ve en el edificio. */
  oficio: string;
  /** Sector de la Oficina que reusa (y área de la Bandeja). */
  area: Area;
  /** Id del puesto dentro de `SECTORES[area].puestos`. */
  puesto: string;
  jefe: boolean;
  produce: readonly TipoTrabajo[];
  /** Puede revisar el trabajo de otro (nunca el propio). */
  revisa: boolean;
}

export interface PisoEmpresa {
  id: PisoId;
  /** 1 = planta más baja; Dirección queda arriba de todo. */
  numero: number;
  nombre: string;
  bajada: string;
  /** Área con la que sus entregas llegan a la Bandeja. */
  area: Area;
  roles: readonly RolEmpresa[];
}

const rol = (piso: PisoId, id: string, oficio: string, area: Area, puesto: string, produce: TipoTrabajo[], o: { jefe?: boolean; revisa?: boolean } = {}): RolEmpresa => ({
  id,
  piso,
  oficio,
  area,
  puesto,
  jefe: !!o.jefe,
  produce,
  revisa: !!o.revisa || !!o.jefe,
});

export const PISOS: readonly PisoEmpresa[] = [
  {
    id: "landing_seo",
    numero: 1,
    nombre: "Landing y SEO",
    bajada: "Que las landings aparezcan en Google y en las respuestas de IA, y que más gente escriba.",
    area: "seo",
    roles: [
      rol("landing_seo", "seo-tecnico", "SEO técnico", "seo", "auditor-seo", ["analisis", "codigo"], { jefe: true }),
      rol("landing_seo", "redactor-landings", "Redactor de landings", "seo", "redactor-seo", ["texto"]),
      rol("landing_seo", "conversion", "Especialista en conversión", "seo", "conversion", ["analisis", "texto"]),
      rol("landing_seo", "competencia", "Analista de competencia", "seo", "competencia", ["analisis"]),
      rol("landing_seo", "visibilidad-ia", "Visibilidad en IA", "seo", "ia-visibilidad", ["analisis", "texto"]),
    ],
  },
  {
    id: "panel",
    numero: 2,
    nombre: "Panel",
    bajada: "El panel por dentro: que ande rápido, seguro y sin errores.",
    area: "ingenieria",
    roles: [
      rol("panel", "lider-tecnico", "Líder técnico", "ingenieria", "revisor", ["codigo"], { jefe: true }),
      rol("panel", "front-end", "Front-end", "ingenieria", "desarrollador", ["codigo"]),
      rol("panel", "qa", "QA", "ingenieria", "pruebas", ["codigo", "analisis"]),
      rol("panel", "seguridad", "Seguridad", "ingenieria", "seguridad", ["analisis", "codigo"], { revisa: true }),
      rol("panel", "guardia-errores", "Guardia de errores", "ingenieria", "guardia", ["analisis"]),
    ],
  },
  {
    id: "redes",
    numero: 3,
    nombre: "Redes",
    bajada: "Contenido de cada marca con gancho, guion y tu voz. Nada se publica sin tu botón.",
    area: "redes",
    roles: [
      rol("redes", "jefe-redes", "Jefe de redes", "redes", "estratega-contenido", ["texto", "analisis"], { jefe: true }),
      rol("redes", "community", "Community manager", "redes", "redactor-voz", ["texto"]),
      rol("redes", "guionista", "Guionista", "redes", "guionista", ["texto"]),
      rol("redes", "analista-redes", "Analista de redes", "redes", "analista-redes", ["analisis"]),
    ],
  },
  {
    id: "cerebro",
    numero: 4,
    nombre: "Cerebro",
    bajada: "La memoria del panel y las cifras: qué se aprendió y qué dicen los números.",
    area: "analisis",
    roles: [
      rol("cerebro", "curador-memoria", "Curador de memoria", "direccion", "memoria", ["texto"], { jefe: true }),
      rol("cerebro", "analista-datos", "Analista de datos", "analisis", "datos", ["analisis"]),
      rol("cerebro", "redactor-informes", "Redactor de informes", "analisis", "informes", ["texto"]),
      rol("cerebro", "vigia-cifras", "Vigía de cifras", "analisis", "alertas", ["analisis"]),
      rol("cerebro", "bibliotecario", "Bibliotecario", "bots", "conocimiento", ["texto"]),
    ],
  },
  {
    id: "diseno",
    numero: 5,
    nombre: "Diseño y preferencias",
    bajada: "Que todo se vea premium, se lea bien y respete lo que te gusta y lo que no.",
    area: "diseno",
    roles: [
      rol("diseno", "director-arte", "Director de arte", "diseno", "interfaz", ["analisis", "codigo"], { jefe: true }),
      rol("diseno", "investigador-diseno", "Investigador de diseño", "diseno", "investigador", ["analisis"]),
      rol("diseno", "accesibilidad", "Accesibilidad", "diseno", "accesibilidad", ["analisis", "codigo"], { revisa: true }),
      rol("diseno", "maquetador", "Maquetador", "diseno", "maquetador", ["codigo"]),
      rol("diseno", "guardian-preferencias", "Guardián de tus preferencias", "asistente", "jarvis", ["texto", "analisis"]),
    ],
  },
  {
    id: "direccion",
    numero: 6,
    nombre: "Dirección",
    bajada: "El Director elige qué se hace en cada turno, con qué presupuesto y quién lo revisa.",
    area: "direccion",
    roles: [
      rol("direccion", "director", "Director", "direccion", "director", [], { jefe: true }),
      rol("direccion", "estratega", "Estratega", "direccion", "estratega", ["analisis", "texto"]),
      rol("direccion", "abogado-diablo", "Abogado del diablo", "direccion", "abogado-diablo", [], { revisa: true }),
      rol("direccion", "control-calidad", "Control de calidad", "direccion", "control", [], { revisa: true }),
    ],
  },
];

/** De arriba hacia abajo, como se lee un edificio. */
export const PISOS_DE_ARRIBA = [...PISOS].sort((a, b) => b.numero - a.numero);

export const ROLES: readonly RolEmpresa[] = PISOS.flatMap((p) => p.roles);

const ROL_POR_ID = new Map(ROLES.map((r) => [r.id, r]));
const PISO_POR_ID = new Map(PISOS.map((p) => [p.id, p]));

export const ID_DIRECTOR = "director";

export function esPisoId(v: unknown): v is PisoId {
  return typeof v === "string" && (PISO_IDS as readonly string[]).includes(v);
}

export function esTipoTrabajo(v: unknown): v is TipoTrabajo {
  return typeof v === "string" && (TIPOS_TRABAJO as readonly string[]).includes(v);
}

export function rolPorId(id: unknown): RolEmpresa | null {
  return typeof id === "string" ? ROL_POR_ID.get(id) ?? null : null;
}

export function pisoPorId(id: unknown): PisoEmpresa | null {
  return esPisoId(id) ? PISO_POR_ID.get(id) ?? null : null;
}

export function jefeDe(piso: PisoId): RolEmpresa {
  return PISO_POR_ID.get(piso)!.roles.find((r) => r.jefe)!;
}

/** El puesto de la Oficina que reusa el rol (tarea y motor), o null si no existe. */
export function puestoDeRol(r: RolEmpresa): Puesto | null {
  return SECTORES[r.area]?.puestos.find((p) => p.id === r.puesto) ?? null;
}

/**
 * Controles del organigrama (lo usa una prueba): ids únicos, cada piso con un jefe y entre 3 y 5 roles
 * además del jefe, cada rol apuntando a un puesto real y, si produce algo, con alguien más que lo revise.
 */
export function erroresOrganigrama(pisos: readonly PisoEmpresa[] = PISOS): string[] {
  const errores: string[] = [];
  const vistos = new Set<string>();
  for (const p of pisos) {
    const jefes = p.roles.filter((r) => r.jefe);
    if (jefes.length !== 1) errores.push(`${p.nombre}: tiene ${jefes.length} jefes (va uno).`);
    const resto = p.roles.length - jefes.length;
    if (resto < 3 || resto > 5) errores.push(`${p.nombre}: tiene ${resto} roles además del jefe (van de 3 a 5).`);
    for (const r of p.roles) {
      if (vistos.has(r.id)) errores.push(`Rol repetido: ${r.id}.`);
      vistos.add(r.id);
      if (!/^[a-z][a-z0-9-]{1,40}$/.test(r.id)) errores.push(`Id de rol inválido: ${r.id}.`);
      if (r.piso !== p.id) errores.push(`${r.id} dice que es de ${r.piso} pero está en ${p.id}.`);
      if (!puestoDeRol(r)) errores.push(`${r.id}: el puesto ${r.area}/${r.puesto} no existe en la Oficina.`);
    }
  }
  return errores;
}
