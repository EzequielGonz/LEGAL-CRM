/**
 * La Torre de la Oficina (12/12, pedido del dueño: «que cuando entres sea un edificio con
 * departamentos y agentes, como si fuese una empresa real… poder recorrer, hablar con los agentes»).
 *
 * Reglas puras del edificio que se recorre: qué pisos hay (planta baja con recepción, Captación con
 * una mesa por rubro y un piso por departamento del organigrama), quién trabaja en cada uno, dónde
 * se sienta, qué pose tiene según su estado real y por dónde se puede caminar. Sin base, sin red y
 * sin navegador: la escena (`components/oficina/torre-*.tsx`) solo dibuja lo que sale de acá.
 *
 * De dónde sale el estado de cada agente (nada se inventa):
 *   - Si el motor de la empresa trabaja, el de su rol en el motor (`estadoEdificioDesdeMotor`).
 *   - Si no, el de su puesto según las tareas reales de la Oficina (`estadoEmpresaDesdeTareas`).
 *   - En Captación, el de las tareas de bots de ese rubro (por el alcance de cada tarea).
 * Cada rol trabaja con un equipo (titular y ayudantes) que comparte el estado del rol: son la misma
 * tarea repartida en varios escritorios, no trabajo nuevo.
 *
 * Los colores de la escena viven acá (no en los componentes), como pide la guía de diseño.
 */
import type { EstadoEmpresa as EstadoMotor } from "@/lib/oficina/empresa/tipos";
import { ROLES, type RolEmpresa } from "@/lib/oficina/empresa/organigrama";
import { SLUGS_PERFIL, marcaDe, type SlugPerfil } from "@/lib/marca";
import { NOMBRE_RUBRO } from "@/lib/premium/rubros";
import { SECTORES } from "@/lib/oficina/sectores";
import { colasDeTareas, type Area, type TareaOficina } from "@/lib/oficina/reglas";
import { RADIO_PERSONA, moverConChoques, type Caja, type Pregunta } from "@/lib/oficina/recorrido";
import { respuestaDelEdificio } from "@/lib/oficina/chat-edificio";
import { COLOR_ESTADO_AGENTE, ETIQUETA_ESTADO_AGENTE, PISOS_BASE, estadoEmpresaDesdeTareas, textoCorto, type AgenteEmpresa, type EstadoAgente, type EstadoEmpresa, type GastoEmpresa, type PisoId } from "./edificio-datos";
import { puestosPrevistos } from "./puestos-visuales";
import { estadoEdificioDesdeMotor } from "./edificio-motor";
import { PALETA_CIUDAD, SEDES, type AutoUbicado, type Sede } from "./ciudad";
import { aparienciaDePersona, estiloDePiso } from "./torre-vida";
import { CARGOS, type Cargo } from "@/lib/oficina/empresa/cargos";

export { COLOR_ESTADO_AGENTE, ETIQUETA_ESTADO_AGENTE };
export type { EstadoAgente };

// --- Pisos ------------------------------------------------------------------------------------

/** «cochera» y «apoyo» son los dos niveles de la Oficina de apoyo (el edificio bajo, aparte). */
export type PisoTorreId = "lobby" | "captacion" | PisoId | "cochera" | "apoyo";

export interface PisoTorre {
  id: PisoTorreId;
  /** En qué edificio está: la Torre (estructura central) o la Oficina de apoyo. */
  sede: Sede;
  /** 0 = planta baja. */
  nivel: number;
  /** Lo que dice el botón del ascensor. */
  etiqueta: string;
  nombre: string;
  bajada: string;
}

/** De abajo hacia arriba, como los botones de un ascensor. Dirección queda arriba de todo. */
export const PISOS_TORRE: readonly PisoTorre[] = [
  { id: "lobby", sede: "edificio", nivel: 0, etiqueta: "PB", nombre: "Recepción", bajada: "La entrada: el directorio de pisos, la secretaría y el ascensor." },
  { id: "captacion", sede: "edificio", nivel: 1, etiqueta: "1", nombre: "Captación", bajada: "Una mesa por rubro: los bots que atienden, sus plantillas y la calidad de cada charla." },
  ...(["diseno-preferencias", "cerebro", "redes", "panel", "landing-seo", "direccion"] as const).map((id, i) => ({
    id,
    sede: "edificio" as const,
    nivel: i + 2,
    etiqueta: String(i + 2),
    nombre: PISOS_BASE[id].nombre,
    bajada: PISOS_BASE[id].bajada,
  })),
];

/** La Oficina de apoyo: el estacionamiento abajo (con las dos Ferraris) y la planta de trabajo arriba. */
export const PISOS_OFICINA: readonly PisoTorre[] = [
  { id: "cochera", sede: "oficina", nivel: 0, etiqueta: "E", nombre: "Estacionamiento", bajada: "La entrada de la Oficina: la cochera, las dos Ferraris y el ascensor." },
  { id: "apoyo", sede: "oficina", nivel: 1, etiqueta: "1", nombre: "Planta de apoyo", bajada: "Los puestos de apoyo: tareas sencillas que le sacan peso a los departamentos." },
];

const TODOS_LOS_PISOS: readonly PisoTorre[] = [...PISOS_TORRE, ...PISOS_OFICINA];

export function pisoTorre(id: PisoTorreId): PisoTorre {
  return TODOS_LOS_PISOS.find((p) => p.id === id) ?? PISOS_TORRE[0];
}

export function esPisoTorre(v: unknown): v is PisoTorreId {
  return typeof v === "string" && TODOS_LOS_PISOS.some((p) => p.id === v);
}

/** Pisos de una sede, de abajo hacia arriba. */
export function pisosDeSede(sede: Sede): readonly PisoTorre[] {
  return sede === "oficina" ? PISOS_OFICINA : PISOS_TORRE;
}

/** Piso por el que se entra a cada sede desde la calle. */
export const PISO_DE_ENTRADA: Record<Sede, PisoTorreId> = { edificio: "lobby", oficina: "cochera" };

/** Piso de arriba o de abajo por la escalera, dentro del mismo edificio (null si no hay). */
export function pisoVecino(actual: PisoTorreId, sentido: 1 | -1): PisoTorreId | null {
  const p = pisoTorre(actual);
  const n = p.nivel + sentido;
  return pisosDeSede(p.sede).find((x) => x.nivel === n)?.id ?? null;
}

/** Piso de la escena del organigrama → piso de la torre (un piso nuevo del organigrama que acá no está va a la Oficina de apoyo). */
const PISO_DE_ROL: Record<string, PisoId | undefined> = {
  direccion: "direccion",
  landing_seo: "landing-seo",
  panel: "panel",
  redes: "redes",
  cerebro: "cerebro",
  diseno: "diseno-preferencias",
};

// --- Agentes ----------------------------------------------------------------------------------

export interface AgenteTorre {
  /** Clave estable (rol del organigrama, puesto del sector o rol@rubro en Captación). */
  id: string;
  nombre: string;
  /** Qué hace, en una línea. */
  rol: string;
  piso: PisoTorreId;
  sede: Sede;
  estado: EstadoAgente;
  tarea: string | null;
  /** Sector al que va un pedido (null: no recibe pedidos). */
  area: Area | null;
  jefe: boolean;
  director: boolean;
  /** Personas en su equipo, titular incluido. */
  equipo: number;
  /** Puesto de la maqueta, sin ejecutor ni acceso a la cola. */
  previsto?: boolean;
  /** Mesa de Captación a la que pertenece. */
  rubro: SlugPerfil | null;
}

export interface EntregaTorre {
  titulo: string;
  /** Cuándo (ISO) o null si no se sabe. */
  at: string | null;
  /** «En auditoría», «Esperando tu OK», «Aprobada»… */
  estado: string;
}

function tareaDePuesto(area: Area, puesto: string): string | null {
  return SECTORES[area].puestos.find((p) => p.id === puesto)?.tarea ?? null;
}

/**
 * Cuántas personas trabajan con cada rol de un piso: más gente donde hay menos roles, y solo el
 * titular cuando el piso se llena (así entran todos los roles que traiga el organigrama).
 */
export function tamanoEquipo(rolesEnPiso: number, director: boolean): number {
  if (director) return 1;
  if (rolesEnPiso <= 4) return 3;
  return rolesEnPiso <= 18 ? 2 : 1;
}

/**
 * Sede de un rol: si el organigrama trae `sede: "oficina"` (o «apoyo»), va a la Oficina de apoyo;
 * si no, a la Torre. Se lee sin exigir el campo: el organigrama puede sumarlo cuando quiera.
 */
export function sedeDeRol(r: RolEmpresa): Sede {
  const x = r as RolEmpresa & { sede?: unknown; edificio?: unknown };
  const v = x.sede ?? x.edificio;
  return v === "oficina" || v === "apoyo" ? "oficina" : "edificio";
}

/** Estado de la mesa de un rubro en Captación, con las tareas de bots de ese rubro. */
export interface EstadoMesa {
  enMarcha: number;
  esperanOk: number;
  enCola: number;
  tarea: string | null;
}

export function tareasDeRubro(tareas: TareaOficina[], slug: SlugPerfil): TareaOficina[] {
  return tareas.filter((t) => {
    const deBots = t.area === "bots" || t.ruta.includes("bots");
    const a = t.alcance;
    return deBots && !!a && a.tipo === "rubros" && a.rubros.includes(slug);
  });
}

export function estadoMesa(tareas: TareaOficina[], slug: SlugPerfil): EstadoMesa {
  const propias = tareasDeRubro(tareas, slug);
  const marcha = propias.filter((t) => t.estado === "en_curso");
  const ok = propias.filter((t) => t.estado === "lista" && t.decision === null);
  const cola = propias.filter((t) => t.estado === "pendiente" || t.estado === "en_espera");
  return { enMarcha: marcha.length, esperanOk: ok.length, enCola: cola.length, tarea: textoCorto(marcha[0]?.titulo ?? ok[0]?.titulo ?? cola[0]?.titulo) };
}

/** Puestos de bots que trabajan en las mesas de Captación (el Bibliotecario está en el Cerebro). */
export function puestosDeCaptacion(): { id: string; nombre: string; tarea: string }[] {
  const usados = new Set(ROLES.filter((r) => r.area === "bots").map((r) => r.puesto));
  return SECTORES.bots.puestos.filter((p) => !usados.has(p.id)).map((p) => ({ id: p.id, nombre: p.nombre, tarea: p.tarea }));
}

export interface EntradaTorre {
  tareas: TareaOficina[];
  motor: EstadoMotor | null;
  gasto: GastoEmpresa | null;
  ahora?: Date;
}

export interface EstadoTorre {
  agentes: AgenteTorre[];
  /** Lo que lee la escena vieja (para «Para tu OK» y el gasto). */
  edificio: EstadoEmpresa;
  paraTuOk: number;
}

/**
 * Todos los agentes del edificio: cada rol del organigrama en su piso, los puestos de la Oficina que
 * el organigrama no nombra (secretaría en planta baja, bots en Captación, el resto en su piso) y una
 * mesa por rubro en Captación.
 */
export function estadoTorre({ tareas, motor, gasto, ahora = new Date() }: EntradaTorre): EstadoTorre {
  const respaldo = estadoEmpresaDesdeTareas(tareas, gasto, ahora);
  const edificio = estadoEdificioDesdeMotor(motor, respaldo);
  const delMotor = edificio.origen === "motor";
  const porId = new Map<string, AgenteEmpresa>();
  for (const a of edificio.agentes) porId.set(a.id, a);
  const respaldoPorId = new Map<string, AgenteEmpresa>();
  for (const a of respaldo.agentes) respaldoPorId.set(a.id, a);

  const usados = new Set<string>();
  const agentes: AgenteTorre[] = [];
  const rolesPorPiso = new Map<PisoTorreId, number>();
  const pisoDeRol = (r: RolEmpresa): PisoTorreId => (sedeDeRol(r) === "oficina" ? "apoyo" : (PISO_DE_ROL[r.piso] ?? "apoyo"));
  for (const r of ROLES) rolesPorPiso.set(pisoDeRol(r), (rolesPorPiso.get(pisoDeRol(r)) ?? 0) + 1);

  // Puestos que el organigrama no nombra: se suman a su piso (y cuentan para el tamaño de equipo).
  const captacion = new Set(puestosDeCaptacion().map((p) => `bots:${p.id}`));
  const claveDeRol = (r: RolEmpresa) => `${r.area}:${r.puesto}`;
  for (const r of ROLES) usados.add(claveDeRol(r));
  const extras = respaldo.agentes.filter((a) => !usados.has(a.id) && !captacion.has(a.id));
  // La recepción de Dirección y la secretaría (Jarvis) atienden en la planta baja de la Torre. Los
  // demás puestos que el organigrama no nombra son de apoyo: trabajan en la Oficina.
  const pisoDeExtra = (a: AgenteEmpresa): PisoTorreId => (a.area === "asistente" || a.id === "direccion:recepcion" ? "lobby" : "apoyo");
  for (const a of extras) {
    const p = pisoDeExtra(a);
    if (p !== "lobby" && p !== "captacion") rolesPorPiso.set(p, (rolesPorPiso.get(p) ?? 0) + 1);
  }

  for (const r of ROLES) {
    const piso = pisoDeRol(r);
    const fuente = (delMotor ? porId.get(`empresa-${r.id}`) : null) ?? respaldoPorId.get(claveDeRol(r)) ?? null;
    const director = r.id === "director";
    agentes.push({
      id: r.id,
      nombre: director ? "Director" : r.oficio,
      rol: fuente?.rol ?? tareaDePuesto(r.area, r.puesto) ?? r.oficio,
      piso,
      sede: pisoTorre(piso).sede,
      estado: fuente?.estado ?? "en_pausa",
      tarea: fuente?.tarea ?? null,
      area: r.area,
      jefe: r.jefe,
      director,
      equipo: tamanoEquipo(rolesPorPiso.get(piso) ?? 0, director),
      rubro: null,
    });
  }
  for (const a of extras) {
    const piso = pisoDeExtra(a);
    agentes.push({
      id: a.id,
      nombre: a.nombre,
      rol: a.rol,
      piso,
      sede: pisoTorre(piso).sede,
      estado: a.estado,
      tarea: a.tarea,
      area: a.area,
      jefe: false,
      director: false,
      equipo: piso === "lobby" ? 1 : tamanoEquipo(rolesPorPiso.get(piso) ?? 0, false),
      rubro: null,
    });
  }
  // Captación: una mesa por rubro, con un escritorio por puesto de bots.
  const puestos = puestosDeCaptacion();
  for (const slug of SLUGS_PERFIL) {
    const m = estadoMesa(tareas, slug);
    puestos.forEach((p, j) => {
      const estado: EstadoAgente = j < m.enMarcha ? "trabajando" : j === 0 && m.esperanOk > 0 ? "esperando_ok" : "en_pausa";
      agentes.push({
        id: `bots:${p.id}@${slug}`,
        nombre: p.nombre,
        rol: p.tarea,
        piso: "captacion",
        sede: "edificio",
        estado,
        tarea: estado === "en_pausa" ? (m.enCola > 0 && j === 0 ? m.tarea : null) : m.tarea,
        area: "bots",
        jefe: false,
        director: false,
        equipo: 1,
        rubro: slug,
      });
    });
  }
  // Los 28 roles del motor ya están arriba con su estado real. La distribución de los muebles
  // se resuelve en plantaDePiso y nunca recorta el plantel ni los puestos del plano accesible.
  for (const c of CARGOS) {
    if (c.delMotor) continue;
    const piso = pisoDeCargo(c);
    agentes.push({
      id: `cargo:${c.id}`,
      nombre: c.puesto,
      rol: c.hace,
      piso,
      sede: c.lugar === "oficina" ? "oficina" : "edificio",
      estado: "en_pausa",
      tarea: null,
      area: null,
      jefe: c.nivel === "decide",
      director: c.id === "director",
      equipo: 1,
      rubro: c.rubro !== "panel" ? (c.rubro as SlugPerfil) : null,
    });
  }
  agentes.push(...puestosPrevistos());
  return { agentes, edificio, paraTuOk: edificio.paraTuOk };
}

const PISO_DE_SALA: Record<string, PisoTorreId> = {
  directorio: "direccion", auditoria: "direccion", riesgo: "direccion",
  "seo-landings": "landing-seo", panel: "panel", redes: "redes", viralidad: "redes",
  diseno: "diseno-preferencias", datos: "cerebro",
};

/** Piso de un cargo del plantel: la Oficina va a apoyo; las salas de rubro, campañas y bots, a Captación. */
export function pisoDeCargo(c: Cargo): PisoTorreId {
  if (c.lugar === "oficina") return "apoyo";
  return PISO_DE_SALA[c.sala] ?? "captacion";
}

export function agentesDePisoTorre(agentes: AgenteTorre[], piso: PisoTorreId): AgenteTorre[] {
  return agentes.filter((a) => a.piso === piso);
}

/** Nombre que se muestra: en Captación suma la marca del rubro. */
export function nombreCompleto(a: Pick<AgenteTorre, "nombre" | "rubro">): string {
  return a.rubro ? `${a.nombre} · ${marcaDe(a.rubro).nombre}` : a.nombre;
}

// --- Lista de puestos: buscar, filtrar y ordenar ------------------------------------------------

/** Los puestos sin área no reciben pedidos: se les puede consultar, y el pedido va al Director. */
export function recibePedidos(a: Pick<AgenteTorre, "area">): boolean {
  return a.area !== null;
}

export type FiltroPuestos = "todos" | "actividad" | "auditoria" | "pedidos";

export const FILTROS_PUESTOS: readonly { id: FiltroPuestos; etiqueta: string }[] = [
  { id: "todos", etiqueta: "Todos" },
  { id: "actividad", etiqueta: "En actividad" },
  { id: "auditoria", etiqueta: "En auditoría" },
  { id: "pedidos", etiqueta: "Reciben pedidos" },
];

/** Orden de la lista: quien trabaja o revisa, lo que está en auditoría y, al final, los que están en pausa. */
const TURNO: Record<EstadoAgente, number> = { trabajando: 0, revisando: 0, esperando_ok: 1, en_pausa: 2 };

function pasaFiltro(a: AgenteTorre, filtro: FiltroPuestos): boolean {
  if (filtro === "actividad") return TURNO[a.estado] === 0;
  if (filtro === "auditoria") return a.estado === "esperando_ok";
  return filtro === "todos" || recibePedidos(a);
}

/** Palabras sin acentos ni signos, para que «Captación · VITA» y «vita captacion» busquen lo mismo («0 km» es una sola). */
function palabrasDe(texto: string): string[] {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/0\s+km/g, "0km").split(/[^a-z0-9]+/).filter(Boolean);
}

/** Lo que se puede buscar de un puesto. La sede va sin «Grupo Kocos»: si no, «Kocos» traería toda la Torre. */
function fichaDeBusqueda(a: AgenteTorre): string {
  const sede = a.sede === "edificio" ? "Torre" : SEDES.oficina.nombre;
  return palabrasDe([a.previsto ? "previsto" : "", nombreCompleto(a), a.rubro ? NOMBRE_RUBRO[a.rubro] : "", a.rol, pisoTorre(a.piso).nombre, sede].join(" ")).join(" ");
}

/** Lo que hay que buscar para ver solo la mesa de Captación de un rubro; vacío si el rubro no existe. Pura. */
export function busquedaDeMesa(slug: unknown): string {
  return typeof slug === "string" && (SLUGS_PERFIL as readonly string[]).includes(slug) ? `Captación ${NOMBRE_RUBRO[slug as SlugPerfil]}` : "";
}

/** Puestos que tienen todas las palabras (en el nombre, el rubro, el rol, el piso o la sede), primero los que trabajan. */
export function buscarPuestos(agentes: AgenteTorre[], texto: string, filtro: FiltroPuestos = "todos"): AgenteTorre[] {
  const buscadas = palabrasDe(texto);
  return agentes
    .filter((a) => {
      if (!pasaFiltro(a, filtro)) return false;
      const ficha = fichaDeBusqueda(a);
      return buscadas.every((p) => ficha.includes(p));
    })
    .sort((x, y) => TURNO[x.estado] - TURNO[y.estado]);
}

/**
 * ¿Se pudo leer quién trabaja en la empresa? `estadoEmpresa()` no lanza: si la lectura falla devuelve a
 * todos libres, o un aviso. En esos casos un cero no está comprobado y no se muestra.
 */
export function actividadLeida(motor: EstadoMotor | null): boolean {
  return !!motor?.migracionAplicada && !motor.avisos.some((a) => a.startsWith("No pude leer toda la empresa"));
}

/** Cuántos puestos hay en cada filtro. Null: no se pudo leer la actividad (`leida` en falso). */
export function contarPuestos(agentes: AgenteTorre[], leida: boolean): Record<FiltroPuestos, number | null> {
  const contar = (f: FiltroPuestos) => agentes.filter((a) => pasaFiltro(a, f)).length;
  return { todos: contar("todos"), actividad: leida ? contar("actividad") : null, auditoria: leida ? contar("auditoria") : null, pedidos: contar("pedidos") };
}

/** La línea que dice cuántos puestos se ven o por qué no hay ninguno. `enTodos`: los que da la búsqueda sin filtro. */
export function resumenPuestos(cuantos: number, texto: string, filtro: FiltroPuestos, leida: boolean, enTodos: number): string {
  if (cuantos > 0) return cuantos === 1 ? "1 puesto" : `${cuantos} puestos`;
  if (enTodos === 0) return "No encontré ese puesto. Probá con otro nombre o piso.";
  if (!leida && (filtro === "actividad" || filtro === "auditoria")) return "Sin datos para este filtro por ahora.";
  if (palabrasDe(texto).length) return "Ningún puesto de tu búsqueda entra en este filtro. Probá con «Todos».";
  return filtro === "actividad" ? "Nadie está en actividad ahora." : filtro === "auditoria" ? "Nada está en auditoría ahora." : "Ningún puesto recibe pedidos.";
}

export interface PuestosDeSede {
  sede: Sede;
  pisos: { piso: PisoTorre; agentes: AgenteTorre[] }[];
}

export interface ListaDePuestos {
  /** Quienes trabajan o revisan, de cualquier sede y piso: se dibujan arriba de todo. */
  enActividad: AgenteTorre[];
  /** El resto, por sede y piso. */
  sedes: PuestosDeSede[];
}

/**
 * La lista en el orden en que se dibuja: primero los que trabajan y después el resto por sede y piso, de
 * arriba abajo como el edificio. Al buscar o filtrar (`acotado`) salen los pisos sin resultados y suben los
 * que tienen algo en auditoría.
 */
export function listaDePuestos(visibles: AgenteTorre[], acotado: boolean): ListaDePuestos {
  const enActividad = visibles.filter((a) => pasaFiltro(a, "actividad"));
  const resto = visibles.filter((a) => !pasaFiltro(a, "actividad"));
  const sedes = (["edificio", "oficina"] as const).map((sede) => ({
    sede,
    pisos: [...pisosDeSede(sede)].reverse().map((piso) => ({ piso, agentes: agentesDePisoTorre(resto, piso.id) })),
  }));
  if (!acotado) return { enActividad, sedes };
  const turno = (agentes: AgenteTorre[]) => Math.min(...agentes.map((a) => TURNO[a.estado]));
  return {
    enActividad,
    sedes: sedes
      .map((s) => ({ ...s, pisos: s.pisos.filter((p) => p.agentes.length > 0).sort((x, y) => turno(x.agentes) - turno(y.agentes)) }))
      .filter((s) => s.pisos.length > 0)
      .sort((x, y) => turno(x.pisos[0].agentes) - turno(y.pisos[0].agentes)),
  };
}

/** El agente con la forma que esperan las respuestas rápidas del chat del edificio. */
function agenteParaChat(a: AgenteTorre): AgenteEmpresa {
  return {
    id: a.id,
    nombre: nombreCompleto(a),
    rol: a.rol,
    piso: a.piso === "lobby" || a.piso === "captacion" || a.piso === "cochera" || a.piso === "apoyo" ? "direccion" : a.piso,
    sala: "",
    estado: a.estado,
    tarea: a.tarea,
    gastoUsd: null,
    director: a.director || undefined,
    area: a.area,
  };
}

/** Respuesta del puesto a una pregunta rápida. Sin leer la empresa no dice que está libre: dice que no pudo leer. */
export function respuestaRapida(a: AgenteTorre, p: Pregunta, leida: boolean): string {
  if (a.previsto) return "Puesto previsto. " + a.rol;
  if (a.area && !leida && a.estado === "en_pausa" && !a.tarea && p !== "sigue") return "No pude leer mis tareas ahora. Probá recargar en un rato.";
  return respuestaDelEdificio(agenteParaChat(a), p) ?? "Este puesto no recibe pedidos directos: hablalo con el Director.";
}

/** Resumen de un piso para el directorio y el ascensor. */
export function resumenPiso(agentes: AgenteTorre[], piso: PisoTorreId): { personas: number; trabajando: number; esperanOk: number; previstos?: number } {
  const todos = agentesDePisoTorre(agentes, piso);
  const propios = todos.filter((a) => !a.previsto);
  return {
    previstos: todos.length - propios.length,
    personas: propios.reduce((n, a) => n + a.equipo, 0),
    trabajando: propios.filter((a) => a.estado === "trabajando" || a.estado === "revisando").length,
    esperanOk: propios.filter((a) => a.estado === "esperando_ok").length,
  };
}

/**
 * «28 personas · 3 trabajando». Sin leer la empresa (`leida` en falso), un cero no está comprobado: se dice
 * que faltan datos, o que puede haber más si las tareas de la Oficina ya muestran a alguien.
 */
export function textoDePiso(r: ReturnType<typeof resumenPiso>, leida: boolean): string {
  const partes = [`${r.personas} personas`];
  if (leida || r.trabajando) partes.push(`${r.trabajando} trabajando`);
  if (r.esperanOk) partes.push(`${r.esperanOk} en auditoría`);
  if (!leida && r.personas) partes.push(r.trabajando || r.esperanOk ? "puede haber más" : "sin datos de actividad");
  if (r.previstos) partes.push(r.previstos + " puestos previstos");
  return partes.join(" · ");
}

/** El estado de un puesto en palabras. «En pausa» solo se dice si se pudo leer la empresa. */
export function textoDeEstado(e: EstadoAgente, leida: boolean): string {
  return e === "en_pausa" && !leida ? "Sin datos de actividad" : ETIQUETA_ESTADO_AGENTE[e];
}

/**
 * Última entrega del agente: del motor (por productor) o, si no, la tarea más reciente de su sector
 * que llegó a «lista». Null si no hay ninguna (no se inventa).
 */
export function ultimaEntrega(a: AgenteTorre, tareas: TareaOficina[], motor: EstadoMotor | null): EntregaTorre | null {
  const delMotor = motor?.entregas.find((e) => e.productor === a.id || e.productor === a.nombre);
  if (delMotor) return { titulo: delMotor.titulo, at: delMotor.at, estado: "En auditoría" };
  if (!a.area) return null;
  const propias = (a.rubro ? tareasDeRubro(tareas, a.rubro) : tareas.filter((t) => t.area === a.area || t.ruta.includes(a.area!)))
    .filter((t) => t.estado === "lista")
    .sort((x, y) => Date.parse(y.updated_at) - Date.parse(x.updated_at));
  const t = propias[0];
  if (!t) return null;
  const estado = t.decision === null ? "Esperando tu OK" : t.decision === "aprobada" ? "Aprobada" : t.decision === "rechazada" ? "Descartada" : "Con cambios pedidos";
  return { titulo: textoCorto(t.titulo) ?? t.titulo, at: t.updated_at, estado };
}

/** Qué necesita tu decisión, en orden: entregas esperando tu OK y tareas para repasar. */
export function pendientesDeDecision(tareas: TareaOficina[], motor: EstadoMotor | null): { paraOk: number; paraRepasar: number; delMotor: number } {
  const c = colasDeTareas(tareas);
  return { paraOk: c.ok.length, paraRepasar: c.repasar.length, delMotor: motor?.entregas.length ?? 0 };
}

// --- Personas en la escena -----------------------------------------------------------------------

/** Qué hace el cuerpo según el estado real. */
export type Pose = "tipeando" | "leyendo" | "con_carpeta" | "pausa";

export function poseDeEstado(e: EstadoAgente): Pose {
  if (e === "trabajando") return "tipeando";
  if (e === "revisando") return "leyendo";
  if (e === "esperando_ok") return "con_carpeta";
  return "pausa";
}

export interface PersonaTorre {
  previsto?: boolean;
  id: string;
  /** AgenteTorre.id con el que se habla. */
  agente: string;
  nombre: string;
  titular: boolean;
  estado: EstadoAgente;
  pose: Pose;
  /** Índice de MODELOS_PERSONAJE. */
  modelo: number;
  mujer: boolean;
  camisa: string;
  piel: string;
  pelo: string;
  pantalon: string;
  /** Asiento (centro de la silla) y hacia dónde mira (yaw; π = hacia -z). */
  x: number;
  z: number;
  r: number;
}

export const MODELOS_PERSONAJE = ["casual_male", "casual_female", "suit_male", "suit_female", "worker_female", "casual2_male"] as const;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Ayudantes de equipo: el estado del rol, salvo «esperando tu OK», que lo lleva el titular. */
export function estadoDeAyudante(e: EstadoAgente): EstadoAgente {
  return e === "esperando_ok" ? "en_pausa" : e;
}

// --- Planta ------------------------------------------------------------------------------------

/**
 * Planta de cada piso, en metros (agrandada el 12/12 para que entren cien agentes o más). El núcleo
 * (ascensor y escalera) queda al este; el ala oeste tiene la sala de reuniones vidriada (noroeste) y
 * un living (sudoeste); un pasillo cruza la planta de este a oeste a la altura de z = 0.
 */
export const PLANTA = { x0: -27, x1: 15, z0: -12, z1: 12 } as const;
export const ALTO_TECHO = 3.2;
export const NUCLEO_X = 11.8;
export const ASCENSOR = { z0: -3.6, z1: 0.2 } as const;
export const ESCALERA = { z0: 2.6, z1: 8.6 } as const;
/** Ala oeste: la sala vidriada ocupa el noroeste y el living el sudoeste. */
export const ALA_OESTE = { x1: -19 } as const;
export const SALA_VIDRIADA = { x0: PLANTA.x0, x1: ALA_OESTE.x1, z0: PLANTA.z0, z1: -3, puerta: { x0: -23.6, x1: -22 } } as const;
/** Pasillo central (este-oeste): alfombra y paso libre entre las dos mitades de escritorios. */
export const PASILLO = { z0: -1.6, z1: 1.6 } as const;
const COLUMNAS = Array.from({ length: 11 }, (_, i) => Math.round((-16.4 + i * 2.2) * 10) / 10);
/** Z de las mesas de cada fila. La silla queda 0,85 m al sur. */
export const FILAS = [-10.4, -6.8, -3.2, 2.6, 6.2, 9.8];
export const SILLA = 0.85;

export interface PuntoDeVistaTorre {
  x: number;
  z: number;
  /** 0 mira hacia -z; π/2 mira hacia -x. */
  yaw: number;
  pitch: number;
}

export const SALIDA_ASCENSOR: PuntoDeVistaTorre = { x: 10.2, z: (ASCENSOR.z0 + ASCENSOR.z1) / 2, yaw: Math.PI / 2, pitch: -0.08 };
export const SALIDA_ESCALERA: PuntoDeVistaTorre = { x: 10.2, z: (ESCALERA.z0 + ESCALERA.z1) / 2, yaw: Math.PI / 2, pitch: -0.08 };
/** Donde se aparece al entrar desde la calle: frente a la recepción, con el pasillo libre. */
export const ENTRADA_LOBBY: PuntoDeVistaTorre = { x: 0, z: 3.15, yaw: 0, pitch: -0.018 };
/** Puerta a la calle (planta baja de la Torre y cochera de la Oficina). */
export const PUERTA_CALLE = { x: 0, z: PLANTA.z1 - 0.7 } as const;

interface Fila {
  z: number;
  desde: number;
  hasta: number;
  separacion?: number;
}

// Captación tiene más puestos que los otros pisos. Dos alas de cuatro filas dejan el
// pasillo central libre y un paso de 0,82 m entre el respaldo y la mesa siguiente.
// Los puestos transversales (sin rubro) tienen su propia isla, al lado de VITA.
const NORTE = [-2.9, -5.45, -8, -10.55];
const SUR = [2.1, 4.65, 7.2, 9.75];
const ISLAS_CAPTACION: { rubro: SlugPerfil | null; x: number; columnas: number; filas: number[] }[] = [
  { rubro: "juridico", x: -16.6, columnas: 6, filas: NORTE },
  { rubro: null, x: -3.4, columnas: 7, filas: NORTE },
  { rubro: "coberturas_medicas", x: -16.6, columnas: 4, filas: SUR },
  { rubro: "agencia_0km", x: -7.5, columnas: 4, filas: SUR },
  { rubro: "marketing", x: 1.6, columnas: 4, filas: SUR },
];

/** Filas de escritorios libres en cada piso (lo demás queda para muebles propios). */
function filasDePiso(piso: PisoTorreId): Fila[] {
  if (piso === "lobby" || piso === "cochera" || piso === "captacion") return [];
  const filas = piso === "direccion" ? FILAS.slice(1) : FILAS;
  // En las plantas más pobladas el espacio libre se concentra en un pasillo transversal.
  if (piso === "redes" || piso === "apoyo") {
    return filas.flatMap((z) => [
      { z, desde: 0, hasta: 4, separacion: 0 },
      { z, desde: 6, hasta: 10, separacion: 0 },
    ]);
  }
  return filas.map((z) => ({ z, desde: 0, hasta: COLUMNAS.length - 1 }));
}

/** Cuántos escritorios entran en un piso (para saber si el organigrama cabe). */
export function capacidadDePiso(piso: PisoTorreId): number {
  if (piso === "captacion") return ISLAS_CAPTACION.reduce((n, isla) => n + isla.columnas * isla.filas.length, 0);
  return filasDePiso(piso).reduce((n, f) => n + f.hasta - f.desde + 1, 0);
}

/**
 * Reparte equipos en las filas: escritorios contiguos por equipo, con separación opcional entre equipos.
 * Devuelve, por equipo, las X/Z de cada silla (mirando al norte).
 */
export function ubicarEquipos(tamanos: number[], filas: Fila[]): { x: number; z: number }[][] {
  const salida: { x: number; z: number }[][] = [];
  let f = 0;
  let col = filas[0]?.desde ?? 0;
  for (const n of tamanos) {
    while (f < filas.length && col + n - 1 > filas[f].hasta) {
      f++;
      col = filas[f]?.desde ?? 0;
    }
    if (f >= filas.length) {
      salida.push([]);
      continue;
    }
    const fila = filas[f];
    salida.push(Array.from({ length: n }, (_, k) => ({ x: COLUMNAS[col + k], z: fila.z + SILLA })));
    col += n + (fila.separacion ?? 1);
  }
  return salida;
}

/** Sillas de la recepción (detrás del mostrador, mirando a la entrada). */
const RECEPCION = { z: -3.4, paso: 1.6 };
/** Escritorio del Director: mira al piso, de espaldas a la biblioteca. */
export const DIRECTOR = { x: -1.2, z: -10.4 };

export interface PlantaPiso {
  personas: PersonaTorre[];
  /** Escritorios: centro de la mesa y yaw de quien se sienta. */
  mesas: { x: number; z: number; r: number; tipo: "escritorio" | "director" | "mostrador"; estado: EstadoAgente }[];
  cajas: Caja[];
  /** Puntos con los que se interactúa además de los agentes. */
  puntos: PuntoInteractivo[];
  /** Carteles de mesa (Captación): centro y texto. */
  carteles: { x: number; z: number; texto: string }[];
  /** Autos estacionados (cochera de la Oficina). */
  autos: AutoUbicado[];
}

export type TipoPunto = "ascensor" | "escalera" | "bitacora" | "para-tu-ok" | "directorio" | "salida";

export interface PuntoInteractivo {
  tipo: TipoPunto;
  x: number;
  z: number;
  /** Distancia a la que aparece el aviso. */
  radio: number;
}

/** Paredes, núcleo y columnas: lo que no se atraviesa en ningún piso. */
export function cajasFijas(): Caja[] {
  const g = 0.2;
  return [
    [PLANTA.x0 - g, PLANTA.z0 - g, PLANTA.x0, PLANTA.z1 + g],
    [PLANTA.x1, PLANTA.z0 - g, PLANTA.x1 + g, PLANTA.z1 + g],
    [PLANTA.x0 - g, PLANTA.z0 - g, PLANTA.x1 + g, PLANTA.z0],
    [PLANTA.x0 - g, PLANTA.z1, PLANTA.x1 + g, PLANTA.z1 + g],
    [NUCLEO_X, PLANTA.z0, PLANTA.x1, PLANTA.z1],
  ];
}

/** Paneles de vidrio de la sala de reuniones (con puerta al pasillo). */
export function cajasSalaVidriada(): Caja[] {
  const s = SALA_VIDRIADA;
  const e = 0.06;
  return [
    [s.x1 - e, s.z0, s.x1 + e, s.z1 + e],
    [s.x0, s.z1 - e, s.puerta.x0, s.z1 + e],
    [s.puerta.x1, s.z1 - e, s.x1 + e, s.z1 + e],
  ];
}

/** ¿El piso tiene la sala vidriada? (Todos menos la recepción y la cochera.) */
export function tieneSalaVidriada(piso: PisoTorreId): boolean {
  return piso !== "lobby" && piso !== "cochera";
}

const sillaYMesa = (x: number, z: number, r: number) => {
  const fx = Math.sin(r);
  const fz = Math.cos(r);
  return { mx: x + fx * SILLA, mz: z + fz * SILLA };
};

/** Caja de un puesto: mesa y silla juntas (se camina alrededor). */
function cajaDePuesto(x: number, z: number, r: number): Caja {
  const { mx, mz } = sillaYMesa(x, z, r);
  return [Math.min(x, mx) - 0.95, Math.min(z, mz) - 0.48, Math.max(x, mx) + 0.95, Math.max(z, mz) + 0.4];
}

/** Medidas de cada auto (largo por ancho, en metros). */
export const MEDIDAS_AUTO = { ferrari: { largo: 4.53, ancho: 1.94 }, sedan: { largo: 4.7, ancho: 1.82 } } as const;

/** Caja de un auto estacionado: el rectángulo girado, encerrado en una caja alineada. */
export function cajaDeAuto(a: AutoUbicado): Caja {
  const { largo, ancho } = MEDIDAS_AUTO[a.modelo];
  const c = Math.abs(Math.cos(a.r));
  const s = Math.abs(Math.sin(a.r));
  const hx = (largo * c + ancho * s) / 2 + 0.1;
  const hz = (largo * s + ancho * c) / 2 + 0.1;
  return [a.x - hx, a.z - hz, a.x + hx, a.z + hz];
}

/**
 * Autos de la cochera de la Oficina: las dos Ferraris (roja y amarilla) en el centro, como en una
 * vidriera, y autos de calle en los cajones contra las paredes norte y sur.
 */
export function autosCochera(): AutoUbicado[] {
  const autos: AutoUbicado[] = [
    { modelo: "ferrari", color: PALETA_CIUDAD.rojoFerrari, x: -4.2, z: 0.2, r: Math.PI * 0.08 },
    { modelo: "ferrari", color: PALETA_CIUDAD.amarilloFerrari, x: 2.6, z: 0.2, r: Math.PI * 0.92 },
  ];
  let k = 0;
  for (let i = 0; i < 11; i++) {
    const x = -23.6 + i * 2.9;
    if (x > 8.4) break;
    const color = () => PALETA_CIUDAD.autos[hash(`cochera${k++}`) % PALETA_CIUDAD.autos.length];
    if (i % 3 !== 1) autos.push({ modelo: "sedan", color: color(), x, z: PLANTA.z0 + 2.75, r: -Math.PI / 2 });
    // Al sur, la puerta a la calle queda libre en el medio.
    if (Math.abs(x) > 3.2 && i % 4 !== 2) autos.push({ modelo: "sedan", color: color(), x, z: PLANTA.z1 - 2.75, r: Math.PI / 2 });
  }
  return autos;
}

/** Arma la planta de un piso con sus agentes: personas, escritorios, choques y puntos. */
export function plantaDePiso(piso: PisoTorreId, agentes: AgenteTorre[], paletaCamisas: readonly string[] = PALETA.camisas): PlantaPiso {
  const propios = agentesDePisoTorre(agentes, piso);
  const personas: PersonaTorre[] = [];
  const carteles: PlantaPiso["carteles"] = [];
  const camisa = (k: number) => paletaCamisas[k % paletaCamisas.length];
  const persona = (a: AgenteTorre, k: number, x: number, z: number, r: number): PersonaTorre => {
    const ap = aparienciaDePersona(`${a.id}#${k}`, a.director);
    const estado = k === 0 ? a.estado : estadoDeAyudante(a.estado);
    return {
      id: `${a.id}#${k}`,
      agente: a.id,
      previsto: a.previsto,
      nombre: a.previsto ? a.nombre + " · previsto" : k === 0 ? nombreCompleto(a) : `Equipo de ${a.nombre}`,
      titular: k === 0,
      estado,
      pose: poseDeEstado(estado),
      modelo: ap.modelo,
      mujer: ap.mujer,
      camisa: a.director ? PALETA.camisaDirector : camisa(hash(`${a.id}#${k}`)),
      piel: ap.piel,
      pelo: ap.pelo,
      pantalon: ap.pantalon,
      x,
      z,
      r,
    };
  };

  if (piso === "lobby") {
    propios.forEach((a, i) => {
      // Primero los puestos centrales. Las parejas quedan simétricas respecto del pasillo.
      const impar = propios.length % 2;
      const orden = i + (impar ? 1 : 0);
      const lado = orden % 2 === 0 ? -1 : 1;
      const x = lado * (Math.floor(orden / 2) + (impar ? 0 : 0.5)) * RECEPCION.paso;
      personas.push(persona(a, 0, x, RECEPCION.z, 0));
    });
  } else if (piso === "captacion") {
    for (const { rubro, x, columnas, filas } of ISLAS_CAPTACION) {
      const lista = propios.filter((a) => a.rubro === rubro);
      filas.forEach((z, fila) => {
        const inicio = fila * columnas;
        lista.slice(inicio, inicio + columnas).forEach((a, columna) => {
          personas.push(persona(a, 0, x + columna * 2, z + SILLA, Math.PI));
        });
      });
      if (rubro && lista.length) {
        carteles.push({ x: x + Math.min(lista.length, columnas) - 1, z: filas[0] - 0.6, texto: marcaDe(rubro).nombre });
      }
    }
  } else if (piso !== "cochera") {
    const director = propios.find((a) => a.director);
    if (director) personas.push(persona(director, 0, DIRECTOR.x, DIRECTOR.z, 0));
    const resto = propios.filter((a) => !a.director);
    const lugares = ubicarEquipos(
      resto.map((a) => a.equipo),
      filasDePiso(piso),
    );
    resto.forEach((a, i) => lugares[i].forEach((s, k) => personas.push(persona(a, k, s.x, s.z, Math.PI))));
  }

  const mesas = personas.map((p) => {
    const { mx, mz } = sillaYMesa(p.x, p.z, p.r);
    const tipo = piso === "lobby" ? ("mostrador" as const) : p.agente === "director" ? ("director" as const) : ("escritorio" as const);
    return { x: mx, z: mz, r: p.r, tipo, estado: p.estado };
  });
  const autos = piso === "cochera" ? autosCochera() : [];
  const cajas = [
    ...cajasFijas(),
    ...(tieneSalaVidriada(piso) ? cajasSalaVidriada() : []),
    ...personas.map((p) => cajaDePuesto(p.x, p.z, p.r)),
    ...cajasDeMuebles(piso),
    ...decoracion(piso).flatMap((d) => (d.solido ? [cajaDeDecoracion(d)] : [])),
    ...autos.map(cajaDeAuto),
  ];
  const puntos: PuntoInteractivo[] = [
    { tipo: "ascensor", x: NUCLEO_X - 0.6, z: (ASCENSOR.z0 + ASCENSOR.z1) / 2, radio: 2.2 },
    { tipo: "escalera", x: NUCLEO_X - 0.6, z: (ESCALERA.z0 + ESCALERA.z1) / 2, radio: 2.4 },
  ];
  if (piso === "direccion") {
    puntos.push({ tipo: "bitacora", x: BITACORA.x + 0.9, z: BITACORA.z, radio: 2.6 });
    puntos.push({ tipo: "para-tu-ok", x: BANDEJA_OK.x, z: BANDEJA_OK.z, radio: 2.2 });
  }
  if (piso === "lobby") puntos.push({ tipo: "directorio", x: DIRECTORIO.x, z: DIRECTORIO.z + 1, radio: 2.6 });
  if (piso === "lobby" || piso === "cochera") puntos.push({ tipo: "salida", x: PUERTA_CALLE.x, z: PUERTA_CALLE.z, radio: 2.0 });
  return { personas, mesas, cajas, puntos, carteles, autos };
}

/** Mesa de la bandeja «Para tu OK» en Dirección y directorio de la planta baja. */
export const BANDEJA_OK = { x: 4.2, z: -10.2 };
export const DIRECTORIO = { x: 0, z: PLANTA.z0 + 0.15 };
/** Mesa larga de la sala vidriada. */
export const MESA_REUNION = { x: -23, z: -7.5 };
/** Pantalla de la Bitácora del Director, en la pared oeste de Dirección (frente al living). */
export const BITACORA = { x: PLANTA.x0 + 0.05, z: 7 };
export const MOSTRADOR = { x: 0, z: -2.5, ancho: 11.2 };

/** Muebles grandes de cada piso que no se atraviesan. */
export function cajasDeMuebles(piso: PisoTorreId): Caja[] {
  if (piso === "lobby") return [[MOSTRADOR.x - MOSTRADOR.ancho / 2, MOSTRADOR.z - 0.4, MOSTRADOR.x + MOSTRADOR.ancho / 2, MOSTRADOR.z + 0.45]];
  const cajas: Caja[] = [];
  if (tieneSalaVidriada(piso)) cajas.push([MESA_REUNION.x - 2.2, MESA_REUNION.z - 1.3, MESA_REUNION.x + 2.2, MESA_REUNION.z + 1.3]);
  if (piso === "direccion") cajas.push([BANDEJA_OK.x - 0.9, BANDEJA_OK.z - 0.6, BANDEJA_OK.x + 0.9, BANDEJA_OK.z + 0.6]);
  return cajas;
}

/** Mueble del kit (Kenney) que viste un piso. `solido`: ancho y fondo que no se atraviesan. */
export interface Decoracion {
  m: string;
  x: number;
  z: number;
  r?: number;
  y?: number;
  s?: number;
  solido?: [number, number];
}

function cajaDeDecoracion(d: Decoracion): Caja {
  const [w, f] = d.solido!;
  const girado = Math.abs(Math.sin(d.r ?? 0)) > 0.7;
  const a = (girado ? f : w) / 2;
  const b = (girado ? w : f) / 2;
  return [d.x - a, d.z - b, d.x + a, d.z + b];
}

/** Lo que viste cada piso además de los escritorios: plantas, bibliotecas, café y livings. */
export function decoracion(piso: PisoTorreId): Decoracion[] {
  const d: Decoracion[] = [...estiloDePiso(piso).extra];
  const planta = (x: number, z: number) => d.push({ m: "pottedPlant", x, z, solido: [0.7, 0.7] });
  const W = PLANTA.x0;
  if (piso === "lobby") {
    // Dos livings de espera a los lados de la entrada y un pasillo de plantas hacia el mostrador.
    for (const cx of [-14, -23]) {
      d.push({ m: "rugRectangle", x: cx, z: 5.6, s: 1.6 });
      d.push({ m: "loungeSofaLong", x: cx - 3.2, z: 5.6, r: Math.PI / 2, solido: [2.6, 1.0] });
      d.push({ m: "loungeDesignChair", x: cx + 1.6, z: 4.0, r: -Math.PI * 0.7, solido: [0.9, 0.9] });
      d.push({ m: "loungeDesignChair", x: cx + 1.6, z: 7.2, r: -Math.PI * 0.3, solido: [0.9, 0.9] });
      d.push({ m: "tableCoffeeGlass", x: cx - 0.6, z: 5.6, r: Math.PI / 2, solido: [1.2, 0.7] });
      d.push({ m: "lampRoundFloor", x: cx - 3.6, z: 8.6 });
    }
    d.push({ m: "benchCushion", x: 6.4, z: 9.4, solido: [1.6, 0.6] });
    d.push({ m: "benchCushion", x: 6.4, z: 4.6, solido: [1.6, 0.6] });
    for (const x of [-2.8, 2.8]) for (const z of [11.2, 6.4]) planta(x, z);
    planta(W + 0.8, -11.2);
    planta(10.8, -11.2);
    planta(-7.2, -3.0);
    planta(7.2, -3.0);
    d.push({ m: "bookcaseClosedWide", x: -12, z: PLANTA.z0 + 0.38, solido: [1.9, 0.7] });
    d.push({ m: "bookcaseClosedWide", x: -10, z: PLANTA.z0 + 0.38, solido: [1.9, 0.7] });
    return d;
  }
  if (piso === "cochera") {
    planta(W + 0.8, 0);
    planta(10.9, -11.2);
    planta(10.9, 11.2);
    planta(-2.4, PLANTA.z1 - 0.6);
    planta(2.4, PLANTA.z1 - 0.6);
    return d;
  }
  // Todos los pisos de trabajo: plantas en las esquinas, bibliotecas al norte, café al sur, la sala
  // vidriada al noroeste y un living al sudoeste.
  planta(-18.2, -11.3);
  planta(W + 0.7, 11.3);
  planta(10.9, 11.4);
  planta(10.9, -11.4);
  d.push({ m: "bookcaseClosedWide", x: 8.6, z: PLANTA.z0 + 0.38, solido: [1.9, 0.7] });
  d.push({ m: "kitchenBar", x: 8.2, z: PLANTA.z1 - 0.45, r: Math.PI, solido: [0.9, 0.7] });
  d.push({ m: "kitchenBar", x: 7.3, z: PLANTA.z1 - 0.45, r: Math.PI, solido: [0.9, 0.7] });
  d.push({ m: "kitchenCoffeeMachine", x: 8.2, z: PLANTA.z1 - 0.4, y: 0.9, r: Math.PI });
  d.push({ m: "trashcan", x: 6.4, z: PLANTA.z1 - 0.4 });
  // Sala vidriada: mesa larga con sillas y una pantalla en la pared norte.
  d.push({ m: "tableCross", x: MESA_REUNION.x, z: MESA_REUNION.z, s: 1.5 });
  for (const [dx, dz, r] of [
    [-1.7, 0, Math.PI / 2],
    [1.7, 0, -Math.PI / 2],
    [-0.6, -1.05, 0],
    [0.6, -1.05, 0],
    [-0.6, 1.05, Math.PI],
    [0.6, 1.05, Math.PI],
  ] as const)
    d.push({ m: "chairModernCushion", x: MESA_REUNION.x + dx, z: MESA_REUNION.z + dz, r });
  d.push({ m: "speaker", x: W + 0.5, z: -11.4 });
  planta(W + 0.6, -3.8);
  // Living del sudoeste (en Dirección mira a la pantalla de la Bitácora).
  d.push({ m: "rugRectangle", x: -22.6, z: 7, s: 1.6 });
  d.push({ m: "loungeSofaLong", x: -20.2, z: 7, r: -Math.PI / 2, solido: [2.6, 1.0] });
  d.push({ m: "loungeDesignChair", x: -22.8, z: 4.4, r: Math.PI, solido: [0.9, 0.9] });
  d.push({ m: "loungeDesignChair", x: -22.8, z: 9.6, r: 0, solido: [0.9, 0.9] });
  d.push({ m: "tableCoffeeGlass", x: -22.4, z: 7, r: Math.PI / 2, solido: [1.2, 0.7] });
  d.push({ m: "lampRoundFloor", x: -19.6, z: 10.8 });
  if (piso === "direccion") {
    d.push({ m: "bookcaseClosedWide", x: -3.6, z: PLANTA.z0 + 0.38, solido: [1.9, 0.7] });
    d.push({ m: "bookcaseClosedWide", x: 1.2, z: PLANTA.z0 + 0.38, solido: [1.9, 0.7] });
    d.push({ m: "rugRectangle", x: DIRECTOR.x, z: DIRECTOR.z + 1.2, s: 1.5 });
    d.push({ m: "table", x: BANDEJA_OK.x, z: BANDEJA_OK.z, s: 1.1 });
    d.push({ m: "speaker", x: -5.6, z: PLANTA.z0 + 0.45 });
    d.push({ m: "speaker", x: 3.2, z: PLANTA.z0 + 0.45 });
  }
  return d;
}

/** Mueve a la persona dentro del piso sin atravesar nada. */
export function caminar(x: number, z: number, dx: number, dz: number, cajas: Caja[]): [number, number] {
  return moverConChoques(x, z, dx, dz, cajas, RADIO_PERSONA);
}

/** ¿El punto está libre (no cae dentro de ninguna caja)? */
export function puntoLibre(x: number, z: number, cajas: Caja[], r = RADIO_PERSONA): boolean {
  return !cajas.some((c) => {
    const cx = Math.max(c[0], Math.min(x, c[2]));
    const cz = Math.max(c[1], Math.min(z, c[3]));
    return (x - cx) ** 2 + (z - cz) ** 2 < r * r;
  });
}

// --- Qué hay cerca ------------------------------------------------------------------------------

export type Cercania = { tipo: "agente"; persona: PersonaTorre } | { tipo: TipoPunto } | null;

/** Radio para hablar con alguien. */
export const RADIO_CHARLA = 2.4;

/**
 * Lo más cercano con lo que se puede interactuar, mirando hacia dónde mira la persona: entre dos a
 * igual distancia gana el que está adelante. Null si no hay nada a mano.
 */
export function queHayCerca(x: number, z: number, yaw: number, planta: Pick<PlantaPiso, "personas" | "puntos">): Cercania {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  let mejor: Cercania = null;
  let puntaje = Infinity;
  const evaluar = (px: number, pz: number, radio: number, c: Cercania) => {
    const dx = px - x;
    const dz = pz - z;
    const d = Math.hypot(dx, dz);
    if (d > radio) return;
    const cos = d < 0.01 ? 1 : (dx * fx + dz * fz) / d;
    if (cos < -0.2) return;
    const p = d * (1.6 - cos * 0.6);
    if (p < puntaje) {
      puntaje = p;
      mejor = c;
    }
  };
  for (const p of planta.personas) evaluar(p.x, p.z, RADIO_CHARLA, { tipo: "agente", persona: p });
  for (const p of planta.puntos) evaluar(p.x, p.z, p.radio, { tipo: p.tipo });
  return mejor;
}

/** Misma cercanía con la misma clave: para no re-dibujar el aviso si nada cambió. */
export function claveCercania(c: Cercania): string {
  if (!c) return "";
  return c.tipo === "agente" ? `agente:${c.persona.id}` : c.tipo;
}

// --- Paleta de la escena ----------------------------------------------------------------------

/**
 * Oscuro con dorado (DUENO.md): madera profunda, grafito, bronce y luz cálida. Sin pasteles.
 * Las camisas van en tonos de sastrería apagados para que el dorado sea el único acento.
 */
export const PALETA = {
  fondo: "#08070b",
  niebla: "#0b0a0f",
  piso: "#2a2119",
  pisoVeta: "#33281e",
  alfombra: "#17161d",
  pared: "#1b1a21",
  paredClara: "#24222b",
  techo: "#101015",
  zocalo: "#0d0c11",
  oro: "#e9c677",
  oroProfundo: "#b8913f",
  bronce: "#8a6a3c",
  grafito: "#2a2930",
  negro: "#0b0b0e",
  vidrio: "#0f1622",
  planta: "#276345",
  ciudad: "#2a3247",
  luzCalida: "#ffd9a0",
  luzRelleno: "#3a3550",
  luzSuelo: "#2a1c10",
  pantallaApagada: "#14141b",
  pantallaTrabajo: "#f0d79a",
  pantallaRevisa: "#c9d6ff",
  pantallaOk: "#a8e6c6",
  carpeta: "#e9c677",
  papel: "#efe9dc",
  textoCartel: "#f1eff5",
  textoSuave: "#a9a5b6",
  camisaDirector: "#3a2c17",
  camisas: ["#1f2a44", "#4a2028", "#1f3a30", "#2e2e36", "#6b5530", "#34455a", "#5a2a22", "#3d3d26"] as readonly string[],
} as const;

/** Color de la pantalla del escritorio según el estado. */
export function colorPantalla(e: EstadoAgente): string {
  if (e === "trabajando") return PALETA.pantallaTrabajo;
  if (e === "revisando") return PALETA.pantallaRevisa;
  if (e === "esperando_ok") return PALETA.pantallaOk;
  return PALETA.pantallaApagada;
}

/** Colores del plano 2D (sin WebGL), por estado. */
export const COLOR_PLANO = COLOR_ESTADO_AGENTE;
