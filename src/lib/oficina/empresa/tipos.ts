/**
 * Estado de la empresa de agentes para la pantalla y para la escena del edificio (11/12).
 *
 * `EstadoEmpresa` es lo que devuelve `estadoEmpresa()` (servidor) y `GET /api/oficina/empresa`:
 * pisos, agentes y en qué trabaja cada uno, la cola, el gasto del día y del mes contra el tope, las
 * informes para el dueño (en auditoría) y la Bitácora del Director. Se arma con `armarEstadoEmpresa`, que es pura
 * (se prueba sin base) y no trae nada del servidor: la puede importar un componente de cliente.
 */
import type { FrenoOficina } from "./frenos";
import type { EstadoInterruptores } from "./interruptores";
import type { Slug } from "@/lib/alcance";
import { SLUGS_PERFIL } from "@/lib/marca";
import { ID_DIRECTOR, NOMBRE_TIPO, PISOS_DE_ARRIBA, ROLES, esPisoId, esTipoTrabajo, pisoPorId, puestoDeRol, rolPorId, type PisoId, type TipoTrabajo } from "./organigrama";
import { evaluarCupo, pausaPorBots, HORARIO, type CupoEvaluado, type GastoProveedor, type PausaBots, type TopesEmpresa, TOPES_POR_DEFECTO } from "./presupuesto";
import { nombreRubro } from "./director";

export const ESTADOS_TAREA = ["en_cola", "produciendo", "revisando", "entregada", "trabada", "archivada"] as const;
export type EstadoTareaEmpresa = (typeof ESTADOS_TAREA)[number];

export const TEXTO_ESTADO_TAREA: Record<EstadoTareaEmpresa, string> = {
  en_cola: "En la cola",
  produciendo: "Trabajando",
  revisando: "En revisión",
  entregada: "En auditoría",
  trabada: "Trabada",
  archivada: "Archivada",
};

/** Qué quiere decir cada estado (25/12). Solo lo que el panel puede probar con un dato guardado. */
export const EXPLICACION_ESTADO_TAREA: Record<EstadoTareaEmpresa, string> = {
  en_cola: "propuesta y con presupuesto, todavía sin empezar",
  produciendo: "un agente la está haciendo",
  revisando: "la mira otro agente, que no la hizo",
  entregada: "terminada; falta el voto del comité",
  trabada: "frenada; abajo dice por qué",
  archivada: "cerrada con su motivo, sin borrarla",
};

/** Lo que el panel no sabe: no se muestra como si lo supiera. */
export const ESTADOS_SIN_DATO = "«En preview», «Publicada» y «Verificada» no aparecen: el panel todavía no guarda un dato que lo pruebe.";

/** Mismos valores que `EstadoVisual` de la escena: trabajando, listo, en_cola o libre. */
export type EstadoAgente = "trabajando" | "listo" | "en_cola" | "libre";

export interface FilaTareaEmpresa {
  id: string;
  clave: string;
  fuente: string;
  titulo: string;
  rubro: string | null;
  piso_id: string;
  tipo: string;
  gravedad: number;
  productor_rol: string;
  revisor_rol: string;
  porque: string;
  presupuesto_usd: number | string | null;
  gasto_gemini_usd: number | string | null;
  gasto_claude_usd: number | string | null;
  estado: string;
  bandeja_id: string | null;
  rama: string | null;
  motivo: string | null;
  created_at: string;
  updated_at: string;
  entregada_at: string | null;
  detalle?: string;
  referencia?: string | null;
  intentos?: number | null;
  tope_usd?: number | string | null;
  nota_revision?: string | null;
  code_sesion_id?: string | null;
}

export interface FilaRegistro {
  id: string;
  created_at: string;
  tipo: string;
  texto: string;
  proveedor: string | null;
  costo_usd: number | string | null;
  tarea_id: string | null;
}

export interface FilaTurno {
  id: string;
  origen: string;
  estado: string;
  motivo: string | null;
  inicio_at: string;
  fin_at: string | null;
  asignadas: number | null;
  entregadas: number | null;
}

/** Una entrega en la Bandeja (solo lo necesario). */
export interface FilaEntrega {
  id: string;
  titulo: string;
  estado: string;
  decision: string | null;
  costo_usd: number | string | null;
  cerrada_at: string | null;
}

export interface AgenteEmpresa {
  id: string;
  piso: PisoId;
  oficio: string;
  /** Qué hace, en una frase (del puesto de la Oficina). */
  tarea: string;
  jefe: boolean;
  estado: EstadoAgente;
  /** Si está trabajando: produce o revisa. */
  actividad: "produce" | "revisa" | null;
  /** La tarea en la que está (o la próxima que le toca). */
  enTarea: { id: string; titulo: string } | null;
  /** Una línea para el globo de diálogo del edificio. */
  ahora: string;
}

export interface PisoEstado {
  id: PisoId;
  numero: number;
  nombre: string;
  bajada: string;
  jefe: string;
  agentes: AgenteEmpresa[];
  trabajando: number;
  enCola: number;
}

export interface TareaVista {
  id: string;
  titulo: string;
  piso: PisoId;
  pisoNombre: string;
  rubro: Slug | null;
  rubroNombre: string;
  tipo: TipoTrabajo;
  tipoNombre: string;
  estado: EstadoTareaEmpresa;
  estadoTexto: string;
  productor: string;
  revisor: string;
  presupuestoUsd: number;
  gastoUsd: number;
  porque: string;
  motivo: string | null;
  creadaAt: string;
}

export interface EntregaVista {
  bandejaId: string;
  tareaId: string;
  titulo: string;
  productor: string;
  revisor: string;
  costoUsd: number;
  at: string | null;
}

export interface EntradaBitacora {
  id: string;
  at: string;
  tipo: string;
  texto: string;
  costoUsd: number;
}

export interface EstadoEmpresa {
  version: 1;
  generadoAt: string;
  /** false si falta aplicar la migración 0705 (todo lo demás viene vacío). */
  migracionAplicada: boolean;
  encendida: boolean;
  topes: TopesEmpresa;
  horario: { dentro: boolean; texto: string; proximo: string | null };
  director: { id: string; oficio: string; ahora: string; ultimoTurno: { at: string; estado: string; motivo: string | null; entregadas: number } | null };
  /** De arriba (Dirección) hacia abajo. */
  pisos: PisoEstado[];
  agentes: AgenteEmpresa[];
  cola: TareaVista[];
  gasto: { gemini: CupoEvaluado; claude: CupoEvaluado; pausaBots: PausaBots; diaUsd: number; mesUsd: number };
  entregas: EntregaVista[];
  bitacora: EntradaBitacora[];
  avisos: string[];
  /** La configuración existe pero no se pudo leer (25/12): no se sabe si está encendida. */
  sinLeer?: boolean;
  /** Todos los motivos por los que hoy no trabaja sola, juntos (25/12). Sin el campo: no se pudieron leer. */
  frenos?: FrenoOficina[];
  /** Interruptores por rubro (25/12). Sin el campo: no se pudieron leer. */
  interruptores?: EstadoInterruptores;
}

const n = (v: unknown) => {
  const x = typeof v === "string" ? Number(v) : typeof v === "number" ? v : 0;
  return Number.isFinite(x) ? x : 0;
};
const esSlug = (v: unknown): v is Slug => typeof v === "string" && (SLUGS_PERFIL as readonly string[]).includes(v);
const esEstado = (v: unknown): v is EstadoTareaEmpresa => typeof v === "string" && (ESTADOS_TAREA as readonly string[]).includes(v);
const recortar = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1)}…` : t);

/** Una fila de la cola, para la pantalla. Null si la fila no se entiende. */
export function tareaVista(f: FilaTareaEmpresa): TareaVista | null {
  if (!esPisoId(f.piso_id) || !esTipoTrabajo(f.tipo) || !esEstado(f.estado)) return null;
  const piso = pisoPorId(f.piso_id)!;
  const rubro = esSlug(f.rubro) ? f.rubro : null;
  return {
    id: f.id,
    titulo: f.titulo,
    piso: f.piso_id,
    pisoNombre: piso.nombre,
    rubro,
    rubroNombre: nombreRubro(rubro),
    tipo: f.tipo,
    tipoNombre: NOMBRE_TIPO[f.tipo],
    estado: f.estado,
    estadoTexto: TEXTO_ESTADO_TAREA[f.estado],
    productor: rolPorId(f.productor_rol)?.oficio ?? f.productor_rol,
    revisor: rolPorId(f.revisor_rol)?.oficio ?? f.revisor_rol,
    presupuestoUsd: n(f.presupuesto_usd),
    gastoUsd: n(f.gasto_gemini_usd) + n(f.gasto_claude_usd),
    porque: f.porque,
    motivo: f.motivo,
    creadaAt: f.created_at,
  };
}

const ACTIVAS: readonly EstadoTareaEmpresa[] = ["en_cola", "produciendo", "revisando", "trabada"];

export interface EntradaEstado {
  ahora: Date;
  migracionAplicada: boolean;
  encendida: boolean;
  topes: TopesEmpresa;
  dentroDeHorario: boolean;
  proximoLatido: Date | null;
  gasto: { gemini: GastoProveedor; claude: GastoProveedor };
  /** Gasto de Gemini del mes que no es de la Oficina (null si no se pudo medir). */
  botsGeminiMesUsd: number | null;
  tareas: readonly FilaTareaEmpresa[];
  /** Informes de la empresa (estado «lista», sin decisión del dueño): los vota el comité de auditoría. */
  entregas: readonly FilaEntrega[];
  registro: readonly FilaRegistro[];
  ultimoTurno: FilaTurno | null;
}

/** Arma el estado completo. Pura: la usan el servidor, la pantalla y las pruebas. */
export function armarEstadoEmpresa(e: EntradaEstado): EstadoEmpresa {
  const vistas = e.tareas.map((t) => ({ fila: t, vista: tareaVista(t) })).filter((x): x is { fila: FilaTareaEmpresa; vista: TareaVista } => !!x.vista);
  const pendientes = new Map(e.entregas.filter((b) => b.estado === "lista" && !b.decision).map((b) => [b.id, b]));
  const turnoCorriendo = e.ultimoTurno?.estado === "corriendo";

  const agentes: AgenteEmpresa[] = ROLES.map((r) => {
    const puesto = puestoDeRol(r);
    const base = { id: r.id, piso: r.piso, oficio: r.oficio, tarea: puesto?.tarea ?? "", jefe: r.jefe };
    if (r.id === ID_DIRECTOR) {
      return { ...base, estado: turnoCorriendo ? "trabajando" : "libre", actividad: null, enTarea: null, ahora: turnoCorriendo ? "Eligiendo las tareas de este turno" : e.encendida ? "Esperando el próximo turno" : "La empresa está apagada" } as AgenteEmpresa;
    }
    const produce = vistas.find((x) => x.fila.productor_rol === r.id && x.vista.estado === "produciendo");
    if (produce) return { ...base, estado: "trabajando", actividad: "produce", enTarea: { id: produce.vista.id, titulo: produce.vista.titulo }, ahora: `Trabajando en «${recortar(produce.vista.titulo, 60)}»` };
    const revisa = vistas.find((x) => x.fila.revisor_rol === r.id && x.vista.estado === "revisando");
    if (revisa) return { ...base, estado: "trabajando", actividad: "revisa", enTarea: { id: revisa.vista.id, titulo: revisa.vista.titulo }, ahora: `Revisando «${recortar(revisa.vista.titulo, 60)}»` };
    const cola = vistas.find((x) => x.fila.productor_rol === r.id && x.vista.estado === "en_cola");
    if (cola) return { ...base, estado: "en_cola", actividad: null, enTarea: { id: cola.vista.id, titulo: cola.vista.titulo }, ahora: `Le toca «${recortar(cola.vista.titulo, 60)}»` };
    const lista = vistas.find((x) => x.fila.productor_rol === r.id && x.vista.estado === "entregada" && x.fila.bandeja_id && pendientes.has(x.fila.bandeja_id));
    if (lista) return { ...base, estado: "listo", actividad: null, enTarea: { id: lista.vista.id, titulo: lista.vista.titulo }, ahora: `Entregó «${recortar(lista.vista.titulo, 60)}»: en auditoría` };
    return { ...base, estado: "libre", actividad: null, enTarea: null, ahora: "Libre" };
  });

  const pisos: PisoEstado[] = PISOS_DE_ARRIBA.map((p) => {
    const suyos = agentes.filter((a) => a.piso === p.id);
    return {
      id: p.id,
      numero: p.numero,
      nombre: p.nombre,
      bajada: p.bajada,
      jefe: p.roles.find((r) => r.jefe)!.id,
      agentes: suyos,
      trabajando: suyos.filter((a) => a.estado === "trabajando").length,
      enCola: vistas.filter((x) => x.vista.piso === p.id && x.vista.estado === "en_cola").length,
    };
  });

  const cola = vistas
    .filter((x) => ACTIVAS.includes(x.vista.estado))
    .map((x) => x.vista)
    .sort((a, b) => (a.creadaAt < b.creadaAt ? -1 : a.creadaAt > b.creadaAt ? 1 : 0));

  const entregas: EntregaVista[] = vistas
    .filter((x) => x.vista.estado === "entregada" && x.fila.bandeja_id && pendientes.has(x.fila.bandeja_id))
    .map((x) => {
      const b = pendientes.get(x.fila.bandeja_id!)!;
      return { bandejaId: b.id, tareaId: x.vista.id, titulo: x.vista.titulo, productor: x.vista.productor, revisor: x.vista.revisor, costoUsd: n(b.costo_usd) || x.vista.gastoUsd, at: x.fila.entregada_at ?? b.cerrada_at };
    })
    .sort((a, b) => ((a.at ?? "") < (b.at ?? "") ? 1 : -1));

  const gemini = evaluarCupo("gemini", e.gasto.gemini, e.topes);
  const claude = evaluarCupo("claude", e.gasto.claude, e.topes);
  const pausa = pausaPorBots(e.botsGeminiMesUsd);
  const avisos = [gemini, claude].filter((c) => c.estado !== "libre").map((c) => c.motivo);
  if (pausa.pausada) avisos.push(pausa.motivo);

  const director = agentes.find((a) => a.id === ID_DIRECTOR)!;
  return {
    version: 1,
    generadoAt: e.ahora.toISOString(),
    migracionAplicada: e.migracionAplicada,
    encendida: e.encendida,
    topes: e.topes,
    horario: { dentro: e.dentroDeHorario, texto: HORARIO.texto, proximo: e.encendida && e.proximoLatido ? e.proximoLatido.toISOString() : null },
    director: {
      id: ID_DIRECTOR,
      oficio: director.oficio,
      ahora: director.ahora,
      ultimoTurno: e.ultimoTurno ? { at: e.ultimoTurno.inicio_at, estado: e.ultimoTurno.estado, motivo: e.ultimoTurno.motivo, entregadas: n(e.ultimoTurno.entregadas) } : null,
    },
    pisos,
    agentes,
    cola,
    gasto: { gemini, claude, pausaBots: pausa, diaUsd: gemini.diaUsd + claude.diaUsd, mesUsd: gemini.mesUsd + claude.mesUsd },
    entregas,
    bitacora: e.registro.map((r) => ({ id: r.id, at: r.created_at, tipo: r.tipo, texto: r.texto, costoUsd: n(r.costo_usd) })),
    avisos,
  };
}

/** Estado cuando todavía no se aplicó la migración 0705: el edificio con todos libres y la empresa apagada. */
export function estadoEmpresaSinBase(ahora: Date): EstadoEmpresa {
  return armarEstadoEmpresa({
    ahora,
    migracionAplicada: false,
    encendida: false,
    topes: TOPES_POR_DEFECTO,
    dentroDeHorario: false,
    proximoLatido: null,
    gasto: { gemini: { diaUsd: 0, mesUsd: 0 }, claude: { diaUsd: 0, mesUsd: 0 } },
    botsGeminiMesUsd: 0,
    tareas: [],
    entregas: [],
    registro: [],
    ultimoTurno: null,
  });
}
