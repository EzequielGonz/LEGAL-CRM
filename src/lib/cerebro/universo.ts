/**
 * Universo del Cerebro (12/12). Puro: sin base, sin red y sin reloj propio.
 *
 * Pedido del dueño: «la pantalla del cerebro tiene que ser wow, como un universo con muchísimas
 * animaciones, ese efecto ultra wow», y que muestre lo que el Cerebro decidió. Este módulo arma el
 * modelo que dibujan la escena 3D y la vista en lista: el núcleo (el orquestador), los órganos que
 * giran alrededor (memoria, mapa, bitácora, directorio, Jarvis, Claude, la Oficina y las manos) y los
 * cuatro rubros como planetas (VITA, el más grande y el más cercano). Cada orden real de
 * `cerebro_ordenes` viaja del núcleo al órgano que la cumple y, si es de un rubro, sigue a su planeta.
 *
 * Reglas: sin datos de prospectos (solo títulos de órdenes, conteos y estados); una tabla que falta o
 * no se pudo leer llega como `null` y se muestra como «sin dato», nunca como cero inventado.
 * No importa nada del orquestador para que la pantalla no arrastre el arnés al navegador: de la Oficina
 * solo usa las reglas de los permisos, que son puras.
 */
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { NOMBRE_INTERRUPTOR, permisosDe, type FilaInterruptores } from "@/lib/oficina/empresa/interruptores";
import { rutaDePerfil } from "@/lib/perfil-ruta";

// --- Filas tal como llegan de la base ------------------------------------------------------------------

export const ORGANOS_ORDEN = ["rol_empresa", "motor_campanas", "plantilla_meta", "redes", "version_bot", "agente_codigo"] as const;
export type OrganoOrden = (typeof ORGANOS_ORDEN)[number];
export const ESTADOS_ORDEN = ["aprobada", "rechazada", "ejecutada", "sin_efecto", "fallida"] as const;
export type EstadoOrden = (typeof ESTADOS_ORDEN)[number];
export const ACCIONES_ARNES = ["lanzar_campana", "recontactar", "subir_plantilla", "publicar_en_redes", "cambiar_bot"] as const;
export type AccionArnesFila = (typeof ACCIONES_ARNES)[number];
export const MIEMBROS_VOTO = ["jefe-captacion", "jefe-marca", "jefe-tecnologia"] as const;
export type MiembroVoto = (typeof MIEMBROS_VOTO)[number];

export interface FilaOrden {
  id: string;
  tipo: string;
  organo: string;
  rubro: string | null;
  titulo: string;
  motivo: string | null;
  estado: string;
  quien: string;
  necesita_directorio?: boolean | null;
  resultado?: string | null;
  created_at: string;
}
export interface FilaVoto {
  orden_id: string;
  miembro: string;
  a_favor: boolean;
  porque: string | null;
}
/** Fila del rubro. Con la 0722 trae además un permiso por cada cosa que hace el Cerebro. */
export interface FilaArnesRubro extends FilaInterruptores {
  rubro: string;
  encendida: boolean;
  motivo: string | null;
}
export interface FilaAccion {
  accion: string;
  rubro: string;
  permitida: boolean;
  motivo: string | null;
  cantidad: number | null;
  created_at: string;
}
export interface FilaBitacoraUniverso {
  pieza: string;
  rol: string | null;
  rubro_id: string | null;
  que_hizo: string;
  created_at: string;
}

// --- Modelo -------------------------------------------------------------------------------------------

export const CUERPOS = ["memoria", "mapa", "bitacora", "arnes", "directorio", "jarvis", "claude", "oficina", "empresa", "campanas", "plantillas", "redes", "bot"] as const;
export type IdCuerpo = (typeof CUERPOS)[number];
export type IdAstro = IdCuerpo | SlugPerfil;

export type GrupoCuerpo = "memoria" | "gobierno" | "manos";

export const NOMBRE_ESTADO: Record<EstadoOrden, string> = {
  aprobada: "Aprobada",
  rechazada: "Rechazada",
  ejecutada: "Hecha",
  sin_efecto: "Sin efecto",
  fallida: "Falló",
};
export const NOMBRE_MIEMBRO: Record<MiembroVoto, string> = {
  "jefe-captacion": "Jefe de captación",
  "jefe-marca": "Jefe de marca",
  "jefe-tecnologia": "Jefe de tecnología",
};
export const NOMBRE_RUBRO: Record<SlugPerfil, string> = {
  juridico: "VITA",
  marketing: "Kocos Marketing",
  coberturas_medicas: "Compara Tu Obra Social",
  agencia_0km: "Automotores Kocos",
};
export const NOMBRE_ACCION: Record<AccionArnesFila, string> = {
  lanzar_campana: "Lanzar campaña",
  recontactar: "Recontactar",
  subir_plantilla: "Subir plantilla",
  publicar_en_redes: "Publicar en redes",
  cambiar_bot: "Cambiar el bot",
};

/** Qué órgano del universo cumple cada órgano del orquestador. */
export const CUERPO_DE_ORGANO: Record<OrganoOrden, IdCuerpo> = {
  rol_empresa: "oficina",
  motor_campanas: "campanas",
  plantilla_meta: "plantillas",
  redes: "redes",
  version_bot: "bot",
  agente_codigo: "claude",
};
/** Qué mano registra cada acción del arnés. */
export const CUERPO_DE_ACCION: Record<AccionArnesFila, IdCuerpo> = {
  lanzar_campana: "campanas",
  recontactar: "campanas",
  subir_plantilla: "plantillas",
  publicar_en_redes: "redes",
  cambiar_bot: "bot",
};

/** Datos fijos de cada órgano: nombre, grupo, para qué sirve y adónde lleva. */
export const FICHA_CUERPO: Record<IdCuerpo, { nombre: string; grupo: GrupoCuerpo; queEs: string; href: string }> = {
  memoria: { nombre: "Memoria", grupo: "memoria", queEs: "Guarda lo que le enseñás al Cerebro y sus informes semanales.", href: "#aprendido" },
  mapa: { nombre: "Mapa", grupo: "memoria", queEs: "Buscá pantallas, código y documentos del Cerebro.", href: "#mapa" },
  bitacora: { nombre: "Bitácora", grupo: "memoria", queEs: "Lo que hizo cada pieza, lo que aprendió y lo que dejó pendiente.", href: "#czf-bitacora-tit" },
  arnes: { nombre: "Arnés", grupo: "gobierno", queEs: "Controla la autonomía por rubro y frena las acciones que salen de los límites.", href: "#arnes" },
  directorio: { nombre: "Directorio de jefes", grupo: "gobierno", queEs: "Captación, marca y tecnología votan las órdenes grandes. Hacen falta dos votos a favor y el permiso del arnés.", href: "#uv-decidio-tit" },
  jarvis: { nombre: "Jarvis", grupo: "gobierno", queEs: "Responde y propone acciones que esperan tu confirmación.", href: "/asistente" },
  claude: { nombre: "Claude", grupo: "gobierno", queEs: "Podés consultar a Claude o encargarle al agente un cambio de código en una rama propia.", href: "/claude" },
  oficina: { nombre: "La Oficina", grupo: "gobierno", queEs: "Organiza las tareas de los agentes y las entregas que esperan revisión.", href: "/oficina" },
  empresa: { nombre: "La empresa", grupo: "gobierno", queEs: "El ranking compara los resultados de cada agente y equipo con el grupo de control.", href: "/oficina" },
  campanas: { nombre: "Campañas", grupo: "manos", queEs: "Campañas en curso de los cuatro rubros, sin las archivadas.", href: "/campanas" },
  plantillas: { nombre: "Plantillas", grupo: "manos", queEs: "Plantillas de WhatsApp vigentes y aprobadas por Meta.", href: "/redes/plantillas" },
  redes: { nombre: "Redes", grupo: "manos", queEs: "Próximas publicaciones programadas en Instagram y Facebook.", href: "/redes" },
  bot: { nombre: "Bot", grupo: "manos", queEs: "Versión del bot asignada a cada rubro. En el laboratorio podés comparar y probar cambios.", href: "/laboratorio" },
};

/** Las pantallas de campañas y redes se abren en un rubro concreto. */
export function enlaceDeRubro(id: IdCuerpo, rubro: SlugPerfil): string | null {
  if (id === "campanas") return rutaDePerfil(rubro, "campanas");
  if (id === "plantillas" || id === "redes") return `${FICHA_CUERPO[id].href}?perfil=${rubro}`;
  return null;
}

export const QUIEN_SABE_QUE = [
  { id: "arnes", texto: "El arnés lee el interruptor del rubro y las condiciones de cada acción. Para los envíos comprueba la calidad de la línea, el cupo y si la persona pidió la baja." },
  { id: "memoria", texto: "La memoria reúne órdenes, notas, reglas e informes semanales. Jarvis, Claude, la Oficina y la empresa reciben las órdenes, lo aprendido y lo último de la bitácora. Con un rubro seleccionado, reciben lo de ese rubro y lo general." },
  { id: "mapa", texto: "Graphify indexa pantallas, archivos de código y documentos del Cerebro. Jarvis, Claude, la Oficina y la empresa reciben una referencia al índice en el contexto del Cerebro." },
] as const;

export interface PuestoUniverso {
  puesto: number;
  nombre: string;
  puntos: number;
}

export interface RankingUniverso {
  medidos: number;
  agentes: PuestoUniverso[];
  equipos: PuestoUniverso[];
}

export interface EstadoManos {
  campanas: number | null;
  plantillas: number | null;
  redes: number | null;
  bot: { rubro: string; version: number }[] | null;
}

export interface VotoUniverso {
  miembro: string;
  aFavor: boolean;
  porque: string | null;
}
export interface OrdenUniverso {
  id: string;
  titulo: string;
  motivo: string | null;
  resultado: string | null;
  tipo: string;
  cuerpo: IdCuerpo;
  rubro: SlugPerfil | null;
  estado: EstadoOrden;
  estadoTexto: string;
  /** «Cerebro» o «Directorio (2 de 3 a favor)». */
  aprobo: string;
  porDirectorio: boolean;
  votos: VotoUniverso[];
  creada: string;
}

/** Posición en el cielo: órbita, ángulo de arranque, vueltas por minuto, tamaño e inclinación. */
export interface Orbita {
  radio: number;
  angulo: number;
  vueltasMin: number;
  tamano: number;
  inclinacion: number;
}

export interface CuerpoUniverso {
  id: IdCuerpo;
  nombre: string;
  grupo: GrupoCuerpo;
  queEs: string;
  href: string;
  /** Cifra principal (null = sin dato). */
  cifra: number | null;
  unidad: string;
  /** Línea de detalle (sin dato si no se pudo leer). */
  detalle: string;
  ordenes: OrdenUniverso[];
  orbita: Orbita;
}

export interface PlanetaUniverso {
  id: SlugPerfil;
  nombre: string;
  /** null = no se pudo leer el interruptor (falta la tabla o falló). */
  encendida: boolean | null;
  estadoTexto: string;
  motivo: string | null;
  /** Acciones de los últimos 7 días (null = sin dato). */
  salieron: number | null;
  frenadas: number | null;
  ultimasAcciones: { accion: string; permitida: boolean; motivo: string | null; cuando: string }[];
  ordenes: OrdenUniverso[];
  orbita: Orbita;
}

export interface Universo {
  nucleo: { ordenesHoy: number | null; ultima: string | null; resumen: string };
  cuerpos: CuerpoUniverso[];
  planetas: PlanetaUniverso[];
  /** Órdenes recientes, de la más nueva a la más vieja. Vacío con `ordenesDisponibles` false = falta la tabla. */
  ordenes: OrdenUniverso[];
  ordenesDisponibles: boolean;
  frenadas: { rubro: SlugPerfil; accion: string; motivo: string | null; cuando: string }[] | null;
  ranking: RankingUniverso | null;
  empresaEncendida: boolean | null;
  bitacora: { quien: string; queHizo: string; cuando: string }[] | null;
}

/** Lo que junta la página para armar el universo (cada parte puede faltar). */
export interface EntradaUniverso {
  ordenes: FilaOrden[] | null;
  votos: FilaVoto[] | null;
  arnesRubro: FilaArnesRubro[] | null;
  acciones: FilaAccion[] | null;
  bitacora: FilaBitacoraUniverso[] | null;
  /** Comienzo del día argentino (ISO), para contar las órdenes de hoy. */
  inicioDia: string;
  /** La hora de la lectura: un permiso vencido ya no cuenta como encendido. */
  ahora: Date;
  /** Lectura independiente de los últimos frenos, incluso si son anteriores a los siete días. */
  ultimasFrenadas?: FilaAccion[] | null;
  ranking?: RankingUniverso | null;
  empresaEncendida?: boolean | null;
  manos?: EstadoManos;
  aprendidos?: number | null;
  fechaMapa?: string | null;
  nodosMapa?: number | null;
  propuestasJarvis?: number | null;
  pedidosClaude?: number | null;
  oficinaAbiertas?: number | null;
}

// --- Órbitas (lo fijo del dibujo) --------------------------------------------------------------------

/**
 * VITA es el planeta más grande y el más cercano (prioridad 1); después Marketing, Coberturas y Autos.
 * Los órganos son lunas chicas en tres anillos: memoria cerca del núcleo, gobierno en el medio, manos afuera.
 */
export const ORBITA_PLANETA: Record<SlugPerfil, Orbita> = {
  juridico: { radio: 7.2, angulo: 0.6, vueltasMin: 0.22, tamano: 1.15, inclinacion: 0.05 },
  marketing: { radio: 10.6, angulo: 2.4, vueltasMin: 0.15, tamano: 0.85, inclinacion: -0.08 },
  coberturas_medicas: { radio: 12.6, angulo: 4.1, vueltasMin: 0.11, tamano: 0.72, inclinacion: 0.1 },
  agencia_0km: { radio: 14.4, angulo: 5.4, vueltasMin: 0.09, tamano: 0.68, inclinacion: -0.05 },
};
const RADIO_GRUPO: Record<GrupoCuerpo, number> = { memoria: 3.7, gobierno: 5.5, manos: 9 };
const VUELTAS_GRUPO: Record<GrupoCuerpo, number> = { memoria: 0.4, gobierno: 0.28, manos: 0.19 };
const TAMANO_GRUPO: Record<GrupoCuerpo, number> = { memoria: 0.3, gobierno: 0.38, manos: 0.34 };

export function orbitaDeCuerpo(id: IdCuerpo): Orbita {
  const grupo = FICHA_CUERPO[id].grupo;
  const hermanos = CUERPOS.filter((c) => FICHA_CUERPO[c].grupo === grupo);
  const i = hermanos.indexOf(id);
  const desfase = grupo === "memoria" ? 0.3 : grupo === "gobierno" ? 1.1 : 0.2;
  return {
    radio: RADIO_GRUPO[grupo],
    angulo: desfase + (i / hermanos.length) * Math.PI * 2,
    vueltasMin: VUELTAS_GRUPO[grupo],
    tamano: TAMANO_GRUPO[grupo],
    inclinacion: grupo === "memoria" ? 0.18 : grupo === "gobierno" ? -0.12 : 0.07,
  };
}

/** Posición de un astro en el tiempo `t` (segundos). Plano XZ con la inclinación de su órbita. */
export function posicionEn(o: Orbita, t: number): [number, number, number] {
  const a = o.angulo + (t / 60) * o.vueltasMin * Math.PI * 2;
  const x = Math.cos(a) * o.radio;
  const z = Math.sin(a) * o.radio;
  return [x, Math.sin(a) * o.radio * o.inclinacion, z];
}

// --- Armado -------------------------------------------------------------------------------------------

const esOrgano = (v: string): v is OrganoOrden => (ORGANOS_ORDEN as readonly string[]).includes(v);
const esEstado = (v: string): v is EstadoOrden => (ESTADOS_ORDEN as readonly string[]).includes(v);
const esAccion = (v: string): v is AccionArnesFila => (ACCIONES_ARNES as readonly string[]).includes(v);
const esRubro = esSlugPerfil;
const esMiembro = (v: string): v is MiembroVoto => (MIEMBROS_VOTO as readonly string[]).includes(v);

/** Una línea, sin saltos y con tope (corta en palabra). */
export function linea(v: string | null | undefined, tope: number): string {
  const s = (v ?? "").replace(/\s+/g, " ").trim();
  if (s.length <= tope) return s;
  const corte = s.slice(0, tope - 1);
  const esp = corte.lastIndexOf(" ");
  return `${(esp > tope * 0.6 ? corte.slice(0, esp) : corte).trimEnd()}…`;
}

export function ordenDeFila(f: FilaOrden, votos: readonly FilaVoto[]): OrdenUniverso | null {
  if (!esOrgano(f.organo) || !esEstado(f.estado)) return null;
  const propios = votos.filter((v) => v.orden_id === f.id && esMiembro(v.miembro));
  const porDirectorio = f.quien === "directorio";
  const aFavor = propios.filter((v) => v.a_favor).length;
  const aprobo = porDirectorio ? (propios.length ? `Directorio (${aFavor} de ${propios.length} a favor)` : "Directorio") : "Cerebro";
  return {
    id: f.id,
    titulo: linea(f.titulo, 160) || "Orden sin título",
    motivo: f.motivo ? linea(f.motivo, 400) : null,
    resultado: f.resultado ? linea(f.resultado, 300) : null,
    tipo: f.tipo,
    cuerpo: CUERPO_DE_ORGANO[f.organo],
    rubro: esRubro(f.rubro) ? f.rubro : null,
    estado: f.estado,
    estadoTexto: NOMBRE_ESTADO[f.estado],
    aprobo,
    porDirectorio,
    votos: propios.map((v) => ({ miembro: NOMBRE_MIEMBRO[v.miembro as MiembroVoto], aFavor: v.a_favor, porque: v.porque ? linea(v.porque, 200) : null })),
    creada: f.created_at,
  };
}

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

function cifraYDetalle(id: IdCuerpo, e: EntradaUniverso, ordenes: OrdenUniverso[], planetas: PlanetaUniverso[]): Pick<CuerpoUniverso, "cifra" | "unidad" | "detalle"> {
  const dato = (n: number | null | undefined, uno: string, varios: string, detalle: string) => ({
    cifra: n ?? null,
    unidad: n === 1 ? uno : varios,
    detalle,
  });
  switch (id) {
    case "arnes": {
      const leidos = planetas.filter((p) => p.encendida != null);
      const encendidos = leidos.length === planetas.length ? leidos.filter((p) => p.encendida).length : null;
      const detalle = leidos.length === planetas.length ? "Se leyeron todos los interruptores." : "Hay rubros sin dato del interruptor.";
      return dato(encendidos, "rubro con autonomía", "rubros con autonomía", detalle);
    }
    case "memoria":
      return dato(e.aprendidos, "entrada vigente", "entradas vigentes", "Notas, reglas, documentos y aprendizajes sin archivar.");
    case "mapa":
      return dato(e.nodosMapa, "pieza en el mapa", "piezas en el mapa", e.fechaMapa ? `Graphify · ${e.fechaMapa}` : "Código y documentos conectados.");
    case "bitacora":
      return dato(e.bitacora?.length, "anotación reciente", "anotaciones recientes", e.bitacora?.[0] ? linea(e.bitacora[0].que_hizo, 90) : e.bitacora ? "Sin anotaciones para mostrar." : "No se pudo leer la bitácora.");
    case "directorio":
      return dato(e.ordenes ? ordenes.filter((o) => o.porDirectorio).length : null, "orden votada", "órdenes votadas", "Entre las últimas órdenes del Cerebro.");
    case "jarvis":
      return dato(e.propuestasJarvis, "propuesta esperando", "propuestas esperando", "Propuestas de los últimos siete días que esperan tu confirmación.");
    case "claude":
      return dato(e.pedidosClaude, "pedido abierto", "pedidos abiertos", "En la bandeja de Claude, pendientes, en curso o en espera.");
    case "oficina":
      return dato(e.oficinaAbiertas, "tarea abierta", "tareas abiertas", "Incluye las entregas para repasar o aprobar.");
    case "empresa":
      return dato(e.ranking?.medidos || null, "agente con resultados medidos", "agentes con resultados medidos", "El tablero completo está en «Empresa y bitácora» de la Oficina.");
    default: {
      const propias = e.acciones?.filter((a) => esAccion(a.accion) && CUERPO_DE_ACCION[a.accion] === id);
      const permitidas = propias?.filter((a) => a.permitida).length ?? null;
      const actividad = propias == null ? "Actividad del arnés en 7 días · sin dato"
        : propias.length ? `Arnés en 7 días · ${permitidas} permitidas y ${propias.filter((a) => !a.permitida).length} frenadas.` : "Ninguna acción del arnés en los últimos 7 días.";
      // Al recibir solo el historial se puede informar actividad, nunca inferir el estado de la mano.
      if (!e.manos) return dato(permitidas, "acción permitida en 7 días", "acciones permitidas en 7 días", actividad);
      if (id === "campanas") return dato(e.manos.campanas, "campaña en curso", "campañas en curso", actividad);
      if (id === "plantillas") return dato(e.manos.plantillas, "plantilla aprobada", "plantillas aprobadas", actividad);
      if (id === "redes") return dato(e.manos.redes, "publicación programada", "publicaciones programadas", actividad);
      const versiones = new Map(e.manos.bot?.filter((b) => esRubro(b.rubro) && Number.isInteger(b.version) && b.version > 0).map((b) => [b.rubro, b.version]));
      const detalle = planetas.map((p) => `${p.nombre} · ${versiones.has(p.id) ? "v" + versiones.get(p.id) : e.manos?.bot ? "sin versión" : "sin dato"}`).join(" / ");
      return dato(e.manos.bot ? versiones.size : null, "rubro con versión asignada", "rubros con versión asignada", `${detalle}. ${actividad}`);
    }
  }
}

/** Qué puede hacer solo el Cerebro en ese rubro, con la misma regla que usa el tablero de la Oficina. */
function permisoDelPlaneta(f: FilaArnesRubro | undefined, ahora: Date): { encendida: boolean | null; estadoTexto: string } {
  if (typeof f?.encendida !== "boolean") return { encendida: null, estadoTexto: "Sin dato" };
  const p = permisosDe(f, ahora);
  if (p.estado === "desconocido") return { encendida: null, estadoTexto: "Sin dato" };
  const actuan = (["propuestas", "salidas", "publicacion"] as const).filter((i) => p.supervision.prendido && p[i].prendido);
  if (!actuan.length) return { encendida: false, estadoTexto: "Autonomía apagada" };
  if (actuan.length === 3) return { encendida: true, estadoTexto: "Autonomía encendida" };
  return { encendida: true, estadoTexto: `Autonomía parcial: ${actuan.map((i) => NOMBRE_INTERRUPTOR[i].toLowerCase()).join(" y ")}` };
}

/** Arma el universo con lo que se pudo leer. Lo que falta queda como «sin dato». */
export function armarUniverso(e: EntradaUniverso): Universo {
  const ordenes = ordenesDeFilas(e.ordenes ?? [], e.votos);
  const acciones = e.acciones;
  const interruptor = new Map((e.arnesRubro ?? []).filter((f) => esRubro(f.rubro)).map((f) => [f.rubro as SlugPerfil, f]));
  const planetas: PlanetaUniverso[] = (Object.keys(ORBITA_PLANETA) as SlugPerfil[]).map((slug) => {
    const f = interruptor.get(slug);
    const permiso = permisoDelPlaneta(f, e.ahora);
    const propias = acciones?.filter((a) => a.rubro === slug && esAccion(a.accion)) ?? null;
    return {
      id: slug,
      nombre: NOMBRE_RUBRO[slug],
      ...permiso,
      motivo: f?.motivo ? linea(f.motivo, 200) : null,
      salieron: propias ? propias.filter((a) => a.permitida).length : null,
      frenadas: propias ? propias.filter((a) => !a.permitida).length : null,
      ultimasAcciones: (propias ?? []).slice(0, 5).map((a) => ({ accion: NOMBRE_ACCION[a.accion as AccionArnesFila], permitida: a.permitida, motivo: a.motivo ? linea(a.motivo, 160) : null, cuando: a.created_at })),
      ordenes: ordenes.filter((o) => o.rubro === slug).slice(0, 8),
      orbita: ORBITA_PLANETA[slug],
    };
  });

  const cuerpos: CuerpoUniverso[] = CUERPOS.map((id) => {
    const propias = ordenes.filter((o) => o.cuerpo === id || (id === "directorio" && o.porDirectorio));
    return { id, ...FICHA_CUERPO[id], ...cifraYDetalle(id, e, ordenes, planetas), ordenes: propias.slice(0, 8), orbita: orbitaDeCuerpo(id) };
  });

  const frenos = e.ultimasFrenadas === undefined ? acciones : e.ultimasFrenadas;
  const frenadas = frenos?.flatMap((a) => a.permitida === false && esAccion(a.accion) && esRubro(a.rubro)
    ? [{ rubro: a.rubro, accion: NOMBRE_ACCION[a.accion], motivo: a.motivo ? linea(a.motivo, 160) : null, cuando: a.created_at }]
    : []).sort((a, b) => Date.parse(b.cuando) - Date.parse(a.cuando)).slice(0, 5) ?? null;

  const inicio = Date.parse(e.inicioDia);
  const ordenesHoy = e.ordenes == null ? null : ordenes.filter((o) => Date.parse(o.creada) >= inicio).length;
  const resumen =
    e.ordenes == null
      ? "Órdenes del Cerebro sin dato. No están activadas o no se pudieron leer."
      : ordenes.length === 0
        ? "El Cerebro todavía no decidió ninguna orden. Cuando lata, cada orden va a viajar del núcleo al órgano que la cumple."
        : `${ordenesHoy} ${plural(ordenesHoy ?? 0, "orden", "órdenes")} hoy. La última: «${linea(ordenes[0].titulo, 90)}» (${ordenes[0].estadoTexto.toLowerCase()}).`;

  return {
    nucleo: { ordenesHoy, ultima: ordenes[0]?.creada ?? null, resumen },
    cuerpos,
    planetas,
    frenadas,
    ranking: e.ranking?.medidos ? e.ranking : null,
    empresaEncendida: e.empresaEncendida ?? null,
    ordenes: ordenes.slice(0, 24),
    ordenesDisponibles: e.ordenes != null,
    bitacora: e.bitacora ? e.bitacora.slice(0, 8).map((b) => ({ quien: b.rol ? `${b.pieza} · ${b.rol}` : b.pieza, queHizo: linea(b.que_hizo, 160), cuando: b.created_at })) : null,
  };
}

/** Las órdenes que hay que hacer viajar: las más nuevas primero, una por astro de destino a la vez. */
export function viajesDe(ordenes: readonly OrdenUniverso[], tope = 18): { orden: string; hacia: IdCuerpo; luego: SlugPerfil | null; fallo: boolean }[] {
  return ordenes.slice(0, tope).map((o) => ({ orden: o.id, hacia: o.cuerpo, luego: o.rubro, fallo: o.estado === "rechazada" || o.estado === "fallida" }));
}

/** Ids que llegaron en una lectura nueva y no estaban en la anterior (para el pulso y el aviso). */
export function ordenesNuevas(antes: readonly { id: string }[], ahora: readonly { id: string }[]): string[] {
  const vistos = new Set(antes.map((o) => o.id));
  return ahora.filter((o) => !vistos.has(o.id)).map((o) => o.id);
}

/** Hora corta en Argentina («14:05» o «ayer 22:10» o «10/12»), estable en servidor y navegador. */
export function cuandoCorto(iso: string, ahora: Date): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const ar = (ms: number) => new Date(ms - 3 * 3600_000);
  const d = ar(t);
  const hoy = ar(ahora.getTime());
  const hh = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  const mismoDia = (a: Date, b: Date) => a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
  if (mismoDia(d, hoy)) return hh;
  if (mismoDia(d, ar(ahora.getTime() - 86_400_000))) return `ayer ${hh}`;
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Arma las órdenes desde las filas (lo que devuelve la lectura de cada minuto). */
export function ordenesDeFilas(ordenes: readonly FilaOrden[], votos: readonly FilaVoto[] | null): OrdenUniverso[] {
  return ordenes
    .map((f) => ordenDeFila(f, votos ?? []))
    .filter((o): o is OrdenUniverso => o !== null)
    .sort((a, b) => Date.parse(b.creada) - Date.parse(a.creada));
}

/** El mismo universo con las órdenes de una lectura nueva (no toca cifras ni interruptores). */
export function conOrdenes(u: Universo, ordenes: readonly OrdenUniverso[], inicioDia: string): Universo {
  const inicio = Date.parse(inicioDia);
  const hoy = ordenes.filter((o) => Date.parse(o.creada) >= inicio).length;
  return {
    ...u,
    nucleo: {
      ordenesHoy: hoy,
      ultima: ordenes[0]?.creada ?? null,
      resumen: ordenes.length ? `${hoy} ${plural(hoy, "orden", "órdenes")} hoy. La última: «${linea(ordenes[0].titulo, 90)}» (${ordenes[0].estadoTexto.toLowerCase()}).` : u.nucleo.resumen,
    },
    cuerpos: u.cuerpos.map((c) => ({ ...c, ordenes: ordenes.filter((o) => o.cuerpo === c.id || (c.id === "directorio" && o.porDirectorio)).slice(0, 8) })),
    planetas: u.planetas.map((p) => ({ ...p, ordenes: ordenes.filter((o) => o.rubro === p.id).slice(0, 8) })),
    ordenes: ordenes.slice(0, 24),
    ordenesDisponibles: true,
  };
}
