/**
 * Datos del edificio de la Oficina (11/12): qué pisos hay, quién trabaja en cada uno, en qué está y
 * cuánto gasta. La escena (`edificio-pisos.ts` y `components/oficina/edificio-*.tsx`) lee solo
 * `EstadoEmpresa`; no sabe de dónde vienen los datos.
 *
 * ─── CONECTADO AL MOTOR (11/12): `edificio-motor.ts` traduce `estadoEmpresa()` a esta forma ──────
 * Nota original, para la historia:
 * El motor de la empresa se arma en otro frente (`src/lib/oficina/empresa/` y
 * `/api/oficina/empresa/*`) y va a exponer `estadoEmpresa()` con esta misma forma. Cuando esté:
 *   1. Reemplazar los tipos de este archivo por los del motor (o re-exportarlos desde acá).
 *   2. Leer `estadoEmpresa()` en `src/app/oficina/page.tsx` y pasarlo como `empresa` a
 *      `<Oficina>`, que lo baja a `<EdificioOficina empresa={…}>`.
 *   3. `estadoEmpresaDesdeTareas` queda como respaldo si el motor no responde.
 *      `estadoEmpresaDePrueba` sirve solo para pruebas y capturas: nunca se muestra en producción.
 * Mientras tanto, la pantalla real usa `estadoEmpresaDesdeTareas` (tareas reales de la Oficina).
 * ──────────────────────────────────────────────────────────────────────────────────────────────
 */
import { colasDeTareas, type Area, type TareaOficina } from "@/lib/oficina/reglas";
import { SECTORES, puestosDeSector } from "@/lib/oficina/sectores";
import { pendientesDelDueno } from "@/lib/oficina/panel";

/** Pisos de arriba hacia abajo: Dirección arriba, Diseño y preferencias en la planta baja. */
export const PISOS = ["direccion", "landing-seo", "panel", "redes", "cerebro", "diseno-preferencias"] as const;
export type PisoId = (typeof PISOS)[number];

export type EstadoAgente = "trabajando" | "revisando" | "esperando_ok" | "en_pausa";

export const ETIQUETA_ESTADO_AGENTE: Record<EstadoAgente, string> = {
  trabajando: "Trabajando",
  revisando: "Revisando",
  esperando_ok: "En auditoría",
  en_pausa: "En pausa",
};

/**
 * Color de cada estado: anillo en el piso, pantalla y leyenda. Se usan solo en puntos y anillos
 * (nunca como color de texto), y con la etiqueta al lado: el estado no depende solo del color.
 */
export const COLOR_ESTADO_AGENTE: Record<EstadoAgente, string> = {
  trabajando: "#e9c677",
  revisando: "#8fb4ff",
  esperando_ok: "#6fd3a3",
  en_pausa: "#7a7589",
};

/** Orden en que se listan los estados (lo que te necesita, primero). */
export const ORDEN_ESTADOS: EstadoAgente[] = ["esperando_ok", "trabajando", "revisando", "en_pausa"];

export interface SalaEmpresa {
  id: string;
  nombre: string;
}

export interface PisoEmpresa {
  id: PisoId;
  nombre: string;
  bajada: string;
  salas: SalaEmpresa[];
}

export interface AgenteEmpresa {
  id: string;
  nombre: string;
  /** Qué hace, en una línea. */
  rol: string;
  piso: PisoId;
  /** Id de la sala dentro del piso. */
  sala: string;
  estado: EstadoAgente;
  /** Tarea actual en texto corto, o null si no tiene. */
  tarea: string | null;
  /** Gasto del mes en USD. null = sin dato (no es lo mismo que cero). */
  gastoUsd: number | null;
  director?: boolean;
  /** Sector de la Oficina al que va un pedido para este agente (null: no recibe pedidos). */
  area: Area | null;
}

export interface GastoEmpresa {
  /** Gastado este mes en USD (null = sin dato). */
  mesUsd: number | null;
  /** Tope mensual en USD (null = sin tope cargado). */
  topeUsd: number | null;
}

export interface EstadoEmpresa {
  pisos: PisoEmpresa[];
  agentes: AgenteEmpresa[];
  gasto: GastoEmpresa;
  /** Carpetas en la bandeja «Para tu OK» de Dirección: lo que espera al dueño, sin los informes de la empresa. */
  paraTuOk: number;
  /** ISO de la última lectura. */
  actualizado: string;
  /** De dónde salen los datos: de prueba, adaptados de las tareas, o del motor. */
  origen: "prueba" | "tareas" | "motor";
}

/** Los seis pisos con sus salas. Los nombres son los que ve el dueño. */
export const PISOS_BASE: Record<PisoId, PisoEmpresa> = {
  direccion: {
    id: "direccion",
    nombre: "Dirección",
    bajada: "El Director reparte el trabajo, revisa cada entrega y decide qué llega a vos.",
    salas: [
      { id: "despacho", nombre: "Despacho del Director" },
      { id: "para-tu-ok", nombre: "Informe para el dueño" },
      { id: "reuniones", nombre: "Sala de reuniones" },
    ],
  },
  "landing-seo": {
    id: "landing-seo",
    nombre: "Landing y SEO",
    bajada: "Que te encuentren en Google y en las IA, y que la landing convierta.",
    salas: [
      { id: "landings", nombre: "Landings" },
      { id: "seo-ia", nombre: "SEO e IA" },
    ],
  },
  panel: {
    id: "panel",
    nombre: "Panel",
    bajada: "Las pantallas del panel, los bots que atienden y las pruebas de cada cambio.",
    salas: [
      { id: "pantallas", nombre: "Pantallas" },
      { id: "bots", nombre: "Bots y captación" },
      { id: "pruebas", nombre: "Pruebas y seguridad" },
    ],
  },
  redes: {
    id: "redes",
    nombre: "Redes",
    bajada: "Del guion a la pieza publicada, con tu voz.",
    salas: [
      { id: "piezas", nombre: "Guiones y piezas" },
      { id: "calendario", nombre: "Calendario y métricas" },
    ],
  },
  cerebro: {
    id: "cerebro",
    nombre: "Cerebro",
    bajada: "La memoria, el mapa y las cifras de todo lo que pasa.",
    salas: [
      { id: "memoria", nombre: "Memoria y mapa" },
      { id: "analisis", nombre: "Análisis y cifras" },
    ],
  },
  "diseno-preferencias": {
    id: "diseno-preferencias",
    nombre: "Diseño y preferencias",
    bajada: "La estética del panel y tus gustos, por escrito, para que nadie los olvide.",
    salas: [
      { id: "estudio", nombre: "Estudio de diseño" },
      { id: "preferencias", nombre: "Preferencias del dueño" },
    ],
  },
};

export function esPisoId(v: unknown): v is PisoId {
  return typeof v === "string" && (PISOS as readonly string[]).includes(v);
}

/** Piso de cada sector de la Oficina (para dirigir pedidos y abrir `?sector=`). */
const PISO_DE_AREA: Record<Area, PisoId> = {
  direccion: "direccion",
  seo: "landing-seo",
  ingenieria: "panel",
  bots: "panel",
  redes: "redes",
  analisis: "cerebro",
  asistente: "cerebro",
  diseno: "diseno-preferencias",
};

/** Sector al que va una tarea dejada desde un piso. */
const AREA_DE_PISO: Record<PisoId, Area> = {
  direccion: "direccion",
  "landing-seo": "seo",
  panel: "ingenieria",
  redes: "redes",
  cerebro: "analisis",
  "diseno-preferencias": "diseno",
};

export function pisoDeArea(area: Area): PisoId {
  return PISO_DE_AREA[area];
}

export function areaDePiso(piso: PisoId | null): Area | null {
  return piso ? AREA_DE_PISO[piso] : null;
}

/** Dónde se sienta cada puesto de la Oficina (`area:id`): piso y sala. */
const UBICACION: Record<string, [PisoId, string]> = {
  "direccion:director": ["direccion", "despacho"],
  "direccion:recepcion": ["direccion", "para-tu-ok"],
  "direccion:control": ["direccion", "para-tu-ok"],
  "direccion:estratega": ["direccion", "reuniones"],
  "direccion:abogado-diablo": ["direccion", "reuniones"],
  "direccion:memoria": ["cerebro", "memoria"],
  "seo:redactor-seo": ["landing-seo", "landings"],
  "seo:conversion": ["landing-seo", "landings"],
  "seo:auditor-seo": ["landing-seo", "seo-ia"],
  "seo:competencia": ["landing-seo", "seo-ia"],
  "seo:ia-visibilidad": ["landing-seo", "seo-ia"],
  "ingenieria:desarrollador": ["panel", "pantallas"],
  "ingenieria:revisor": ["panel", "pantallas"],
  "ingenieria:seguridad": ["panel", "pruebas"],
  "ingenieria:pruebas": ["panel", "pruebas"],
  "ingenieria:guardia": ["panel", "pruebas"],
  "ingenieria:lineas": ["panel", "pruebas"],
  "bots:prompts": ["panel", "bots"],
  "bots:evaluador": ["panel", "bots"],
  "bots:plantillas": ["panel", "bots"],
  "bots:conocimiento": ["panel", "bots"],
  "bots:calidad-charlas": ["panel", "bots"],
  "redes:estratega-contenido": ["redes", "piezas"],
  "redes:guionista": ["redes", "piezas"],
  "redes:redactor-voz": ["redes", "piezas"],
  "redes:disenador-piezas": ["redes", "piezas"],
  "redes:animador": ["redes", "piezas"],
  "redes:analista-redes": ["redes", "calendario"],
  "redes:programador": ["redes", "calendario"],
  "asistente:jarvis": ["cerebro", "memoria"],
  "asistente:agenda": ["cerebro", "memoria"],
  "asistente:parte": ["cerebro", "memoria"],
  "asistente:enlace-claude": ["cerebro", "memoria"],
  "analisis:datos": ["cerebro", "analisis"],
  "analisis:campanas": ["cerebro", "analisis"],
  "analisis:medios": ["cerebro", "analisis"],
  "analisis:informes": ["cerebro", "analisis"],
  "analisis:alertas": ["cerebro", "analisis"],
  "diseno:interfaz": ["diseno-preferencias", "estudio"],
  "diseno:motion": ["diseno-preferencias", "estudio"],
  "diseno:maquetador": ["diseno-preferencias", "estudio"],
  "diseno:investigador": ["diseno-preferencias", "preferencias"],
  "diseno:accesibilidad": ["diseno-preferencias", "preferencias"],
};

/** Orden de los sectores al recorrer el edificio de arriba abajo. */
const AREAS_EN_ORDEN: Area[] = ["direccion", "seo", "ingenieria", "bots", "redes", "asistente", "analisis", "diseno"];

const MAX_TAREA = 80;

/** Texto corto en una línea, sin cortar a mitad de palabra cuando se puede. */
export function textoCorto(s: string | null | undefined, max = MAX_TAREA): string | null {
  if (!s) return null;
  const t = s.replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (t.length <= max) return t;
  const cortado = t.slice(0, max - 1);
  const espacio = cortado.lastIndexOf(" ");
  return `${(espacio > max * 0.6 ? cortado.slice(0, espacio) : cortado).trimEnd()}…`;
}

const MAPEO_ESTADO = { trabajando: "trabajando", listo: "esperando_ok", en_cola: "en_pausa", libre: "en_pausa" } as const;

/**
 * Adaptador: arma el edificio con las tareas reales de la Oficina (lo que hay hoy, antes del motor).
 * Los puestos de cada sector se reparten en sus pisos y salas; el estado sale de `puestosDeSector`.
 * El Director revisa cuando hay entregas para repasar y espera tu OK cuando hay carpetas en la bandeja.
 * El gasto por agente queda sin dato (las tareas no lo guardan por puesto).
 */
export function estadoEmpresaDesdeTareas(tareas: TareaOficina[], gasto: GastoEmpresa | null = null, ahora: Date = new Date()): EstadoEmpresa {
  const colas = colasDeTareas(tareas);
  const agentes: AgenteEmpresa[] = [];
  for (const area of AREAS_EN_ORDEN) {
    const sector = SECTORES[area];
    const visuales = puestosDeSector(area, tareas);
    sector.puestos.forEach((p, j) => {
      const donde = UBICACION[`${area}:${p.id}`];
      if (!donde) return;
      const v = visuales[j];
      let estado: EstadoAgente = v ? MAPEO_ESTADO[v.estado] : "en_pausa";
      const director = area === "direccion" && p.id === "director";
      if (director) {
        estado = colas.repasar.length > 0 ? "revisando" : colas.ok.length > 0 ? "esperando_ok" : colas.marcha.length > 0 ? "trabajando" : "en_pausa";
      } else if (area === "direccion" && p.id === "control" && colas.repasar.length > 0) {
        estado = "revisando";
      }
      const tarea = director ? textoCorto(colas.repasar[0]?.titulo ?? colas.ok[0]?.titulo ?? colas.marcha[0]?.titulo) : textoCorto(v?.tarea);
      agentes.push({
        id: `${area}:${p.id}`,
        nombre: director ? "Director" : p.nombre,
        rol: p.tarea,
        piso: donde[0],
        sala: donde[1],
        estado,
        tarea,
        gastoUsd: null,
        director: director || undefined,
        area,
      });
    });
  }
  return {
    pisos: PISOS.map((id) => PISOS_BASE[id]),
    agentes,
    gasto: gasto ?? { mesUsd: null, topeUsd: null },
    // 19/12: solo lo que espera al dueño; los informes de la empresa los aprueba su comité.
    paraTuOk: pendientesDelDueno(tareas).length,
    actualizado: ahora.toISOString(),
    origen: "tareas",
  };
}

/**
 * Edificio de prueba, con datos fijos y sin datos personales: para pruebas y capturas.
 * Nunca se muestra en la pantalla real.
 */
export function estadoEmpresaDePrueba(): EstadoEmpresa {
  const a = (
    id: string,
    nombre: string,
    rol: string,
    piso: PisoId,
    sala: string,
    estado: EstadoAgente,
    tarea: string | null,
    gastoUsd: number | null,
    area: Area,
    director = false,
  ): AgenteEmpresa => ({ id, nombre, rol, piso, sala, estado, tarea, gastoUsd, area, director: director || undefined });
  return {
    pisos: PISOS.map((id) => PISOS_BASE[id]),
    agentes: [
      a("director", "Director", "Reparte el trabajo y revisa cada entrega", "direccion", "despacho", "revisando", "Revisar la landing nueva antes de mandártela", 4.2, "direccion", true),
      a("recepcion", "Recepción", "Ordena tu pedido y elige la ruta", "direccion", "para-tu-ok", "trabajando", "Ordenar tres pedidos de la mañana", 0.4, "direccion"),
      a("control", "Control de calidad", "Revisa la entrega final antes de mostrártela", "direccion", "para-tu-ok", "esperando_ok", "Carpeta lista: guiones de la semana", 1.1, "direccion"),
      a("estratega", "Estratega", "Prioriza según lo que más capta", "direccion", "reuniones", "trabajando", "Plan de la semana por rubro", 1.6, "direccion"),
      a("abogado-diablo", "Abogado del diablo", "Busca riesgos y lo que puede salir mal", "direccion", "reuniones", "en_pausa", null, 0.3, "direccion"),
      a("redactor-seo", "Redactor de landings", "Textos que responden lo que busca la gente", "landing-seo", "landings", "trabajando", "Reescribir la portada de Coberturas", 2.3, "seo"),
      a("conversion", "Especialista en conversión", "Formularios, botones y pruebas A/B", "landing-seo", "landings", "esperando_ok", "Prueba A/B del botón de WhatsApp", 0.9, "seo"),
      a("auditor-seo", "Auditor SEO", "Revisa títulos, velocidad e indexación", "landing-seo", "seo-ia", "trabajando", "Auditoría técnica de la landing jurídica", 1.4, "seo"),
      a("competencia", "Analista de competencia", "Qué hacen los que aparecen arriba", "landing-seo", "seo-ia", "en_pausa", null, 0, "seo"),
      a("ia-visibilidad", "Visibilidad en IA", "Que ChatGPT y Gemini te recomienden", "landing-seo", "seo-ia", "revisando", "Preguntas frecuentes para las IA", 0.7, "seo"),
      a("desarrollador", "Desarrollador", "Hace los cambios de código que pedís", "panel", "pantallas", "trabajando", "Botón de citas de mañana en Hoy", 3.8, "ingenieria"),
      a("revisor", "Revisor de código", "Revisa cada cambio antes de publicarlo", "panel", "pantallas", "revisando", "Revisión del cambio de la agenda", 1.2, "ingenieria"),
      a("prompts", "Ingeniero de prompts", "Escribe y ajusta los roles del bot", "panel", "bots", "trabajando", "Rol del bot de Autos para pruebas de manejo", 2.1, "bots"),
      a("evaluador", "Evaluador de bots", "Compara versiones con charlas reales", "panel", "bots", "en_pausa", null, 0.5, "bots"),
      a("plantillas", "Plantillas de Meta", "Arma plantillas y las manda a revisión", "panel", "bots", "esperando_ok", "Plantilla de recordatorio de turno", 0, "bots"),
      a("pruebas", "Pruebas", "Corre las pruebas y prueba las pantallas", "panel", "pruebas", "trabajando", "Pruebas de la pantalla de Resultados", 0.8, "ingenieria"),
      a("seguridad", "Seguridad", "Claves, accesos y rubros separados", "panel", "pruebas", "en_pausa", null, null, "ingenieria"),
      a("estratega-contenido", "Estratega de contenido", "Elige temas y ángulos de la semana", "redes", "piezas", "trabajando", "Temas de la semana para VITA", 1.9, "redes"),
      a("guionista", "Guionista", "Escribe guiones de reels y carruseles", "redes", "piezas", "esperando_ok", "Tres guiones de reels jurídicos", 2.6, "redes"),
      a("animador", "Animador y render", "Anima y exporta el video final", "redes", "piezas", "en_pausa", null, 0, "redes"),
      a("analista-redes", "Analista de redes", "Lee alcance y guardados en Metricool", "redes", "calendario", "revisando", "Alcance del último mes por perfil", 0.6, "redes"),
      a("programador", "Programador de posteos", "Deja todo en el calendario (publica con tu OK)", "redes", "calendario", "en_pausa", null, null, "redes"),
      a("memoria", "Memoria del cerebro", "Guarda lo aprendido y el mapa del código", "cerebro", "memoria", "trabajando", "Actualizar el mapa del código", 0.2, "direccion"),
      a("jarvis", "Jarvis", "Tu secretario: propone y ejecuta con tu confirmación", "cerebro", "memoria", "en_pausa", null, 0.4, "asistente"),
      a("datos", "Analista de datos", "Lee captación, respuestas y derivaciones", "cerebro", "analisis", "trabajando", "Captación de la semana por perfil", 1.3, "analisis"),
      a("informes", "Redactor de informes", "Arma el informe semanal para los dueños", "cerebro", "analisis", "esperando_ok", "Informe semanal listo", 0.9, "analisis"),
      a("interfaz", "Diseñador de interfaz", "Propone la pantalla con la estética del panel", "diseno-preferencias", "estudio", "trabajando", "Pantalla de Resultados más clara", 2.4, "diseno"),
      a("motion", "Animación", "Movimiento sobrio y sombras en capas", "diseno-preferencias", "estudio", "en_pausa", null, 0, "diseno"),
      a("investigador", "Guardián de tus gustos", "Anota lo que aprobaste y lo que rechazaste", "diseno-preferencias", "preferencias", "revisando", "Pasar al perfil las correcciones de hoy", 0.3, "diseno"),
      a("accesibilidad", "Accesibilidad", "Contraste, teclado y lector de pantalla", "diseno-preferencias", "preferencias", "trabajando", "Contraste de la Oficina", 0.5, "diseno"),
    ],
    gasto: { mesUsd: 38.6, topeUsd: 100 },
    paraTuOk: 5,
    actualizado: "2026-12-11T12:00:00.000Z",
    origen: "prueba",
  };
}

export interface ResumenPiso {
  total: number;
  porEstado: Record<EstadoAgente, number>;
  /** Suma del gasto de los agentes con dato; null si ninguno tiene dato. */
  gastoUsd: number | null;
}

export function agentesDePiso(e: Pick<EstadoEmpresa, "agentes">, piso: PisoId): AgenteEmpresa[] {
  return e.agentes.filter((x) => x.piso === piso);
}

export function resumenDe(agentes: AgenteEmpresa[]): ResumenPiso {
  const porEstado: Record<EstadoAgente, number> = { trabajando: 0, revisando: 0, esperando_ok: 0, en_pausa: 0 };
  let gasto = 0;
  let conDato = false;
  for (const x of agentes) {
    porEstado[x.estado]++;
    if (x.gastoUsd !== null) {
      gasto += x.gastoUsd;
      conDato = true;
    }
  }
  return { total: agentes.length, porEstado, gastoUsd: conDato ? Math.round(gasto * 100) / 100 : null };
}

/** Frase corta del estado de un piso para el directorio: lo que te necesita primero. */
export function fraseDePiso(r: ResumenPiso): string {
  if (r.total === 0) return "Sin agentes todavía";
  const partes: string[] = [];
  if (r.porEstado.esperando_ok) partes.push(`${r.porEstado.esperando_ok} en auditoría`);
  if (r.porEstado.trabajando) partes.push(`${r.porEstado.trabajando} ${r.porEstado.trabajando === 1 ? "trabaja" : "trabajan"}`);
  if (!partes.length && r.porEstado.revisando) partes.push(`${r.porEstado.revisando} ${r.porEstado.revisando === 1 ? "revisa" : "revisan"}`);
  if (!partes.length) return `${r.total} ${r.total === 1 ? "agente" : "agentes"} en pausa`;
  return partes.join(", ");
}

/** USD con coma decimal, como lo lee el dueño. */
export function usd(n: number): string {
  return `USD ${n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
