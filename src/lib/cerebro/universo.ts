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
 * No importa nada del orquestador para que la pantalla no arrastre el arnés al navegador.
 */
import type { SlugPerfil } from "@/lib/marca";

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
export interface FilaArnesRubro {
  rubro: string;
  encendida: boolean;
  motivo: string | null;
  updated_at?: string | null;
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

export const CUERPOS = ["memoria", "mapa", "bitacora", "directorio", "jarvis", "claude", "oficina", "campanas", "plantillas", "redes", "bot"] as const;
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
  memoria: { nombre: "Memoria", grupo: "memoria", queEs: "Lo que el Cerebro aprendió y guarda: notas, reglas e informes semanales.", href: "#aprendido" },
  mapa: { nombre: "Mapa", grupo: "memoria", queEs: "El mapa del código y de los documentos del cerebro, para buscar y saltar.", href: "#mapa" },
  bitacora: { nombre: "Bitácora", grupo: "memoria", queEs: "Lo que hizo cada pieza (Jarvis, Claude, la Oficina, la empresa) y lo que aprendió.", href: "#czf-bitacora-tit" },
  directorio: { nombre: "Directorio de jefes", grupo: "gobierno", queEs: "Votan las órdenes grandes: captación, marca y tecnología. Se aprueba con 2 de 3 y nunca contra el arnés.", href: "/oficina" },
  jarvis: { nombre: "Jarvis", grupo: "gobierno", queEs: "Responde y propone; lo que propone espera tu confirmación.", href: "#jarvis" },
  claude: { nombre: "Claude", grupo: "gobierno", queEs: "Arregla y mejora código en una rama propia: landings, panel y motor gráfico.", href: "#claude" },
  oficina: { nombre: "La Oficina", grupo: "gobierno", queEs: "Los roles de la empresa: escriben, analizan y preparan trabajo por turnos.", href: "#oficina" },
  campanas: { nombre: "Campañas", grupo: "manos", queEs: "Recontacta prospectos fríos y lanza campañas, dentro del cupo del arnés.", href: "/perfiles" },
  plantillas: { nombre: "Plantillas", grupo: "manos", queEs: "Escribe y sube plantillas a Meta (2 por día por rubro como máximo).", href: "/perfiles" },
  redes: { nombre: "Redes", grupo: "manos", queEs: "Publica contenido por marca (2 por día como máximo).", href: "/perfiles" },
  bot: { nombre: "Bot", grupo: "manos", queEs: "Versiones del bot: un cambio solo entra si gana la evaluación.", href: "#laboratorio" },
};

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
  aprendidos?: number | null;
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
const RADIO_GRUPO: Record<GrupoCuerpo, number> = { memoria: 3.2, gobierno: 5.1, manos: 8.9 };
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
const esRubro = (v: unknown): v is SlugPerfil => typeof v === "string" && v in NOMBRE_RUBRO;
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

function cifraYDetalle(id: IdCuerpo, e: EntradaUniverso, ordenes: OrdenUniverso[], acciones: FilaAccion[] | null): { cifra: number | null; unidad: string; detalle: string } {
  const deMano = (cuerpo: IdCuerpo) => {
    if (!acciones) return { cifra: null, unidad: "acciones", detalle: "Sin dato del arnés todavía." };
    const propias = acciones.filter((a) => esAccion(a.accion) && CUERPO_DE_ACCION[a.accion] === cuerpo);
    const salieron = propias.filter((a) => a.permitida).length;
    const frenadas = propias.length - salieron;
    return {
      cifra: salieron,
      unidad: plural(salieron, "acción salió en 7 días", "acciones salieron en 7 días"),
      detalle: propias.length ? `${frenadas} ${plural(frenadas, "frenada", "frenadas")} por el arnés.` : "Ninguna acción en los últimos 7 días.",
    };
  };
  const sinDato = (unidad: string) => ({ cifra: null, unidad, detalle: "No se pudo leer ahora." });
  switch (id) {
    case "memoria":
      return e.aprendidos == null ? sinDato("cosas aprendidas") : { cifra: e.aprendidos, unidad: plural(e.aprendidos, "cosa aprendida", "cosas aprendidas"), detalle: "Notas, reglas e informes vigentes." };
    case "mapa":
      return e.nodosMapa == null ? sinDato("piezas en el mapa") : { cifra: e.nodosMapa, unidad: "piezas en el mapa", detalle: "Código y documentos conectados." };
    case "bitacora":
      return e.bitacora == null
        ? { cifra: null, unidad: "anotaciones", detalle: "Falta activar la bitácora común." }
        : { cifra: e.bitacora.length, unidad: plural(e.bitacora.length, "anotación reciente", "anotaciones recientes"), detalle: e.bitacora[0] ? linea(e.bitacora[0].que_hizo, 90) : "Todavía nadie anotó." };
    case "directorio": {
      if (!e.ordenes) return { cifra: null, unidad: "votaciones", detalle: "Falta activar las órdenes del Cerebro." };
      const n = ordenes.filter((o) => o.porDirectorio).length;
      return { cifra: n, unidad: plural(n, "orden votada", "órdenes votadas"), detalle: n ? "Las grandes pasan por el voto de los jefes." : "Ninguna orden grande votada todavía." };
    }
    case "jarvis":
      return e.propuestasJarvis == null ? sinDato("propuestas") : { cifra: e.propuestasJarvis, unidad: plural(e.propuestasJarvis, "propuesta esperando", "propuestas esperando"), detalle: "Las confirmás en Jarvis." };
    case "claude":
      return e.pedidosClaude == null ? sinDato("pedidos") : { cifra: e.pedidosClaude, unidad: plural(e.pedidosClaude, "pedido abierto", "pedidos abiertos"), detalle: "Bandeja para Claude y órdenes de código." };
    case "oficina":
      return e.oficinaAbiertas == null ? sinDato("tareas") : { cifra: e.oficinaAbiertas, unidad: plural(e.oficinaAbiertas, "tarea abierta", "tareas abiertas"), detalle: "Roles trabajando por turnos." };
    default:
      return deMano(id);
  }
}

/** Arma el universo con lo que se pudo leer. Lo que falta queda como «sin dato». */
export function armarUniverso(e: EntradaUniverso): Universo {
  const votos = e.votos ?? [];
  const ordenes = (e.ordenes ?? []).map((f) => ordenDeFila(f, votos)).filter((o): o is OrdenUniverso => o !== null);
  ordenes.sort((a, b) => Date.parse(b.creada) - Date.parse(a.creada));
  const acciones = e.acciones;

  const cuerpos: CuerpoUniverso[] = CUERPOS.map((id) => {
    const ficha = FICHA_CUERPO[id];
    // El directorio también «recibe» las órdenes que votó.
    const propias = ordenes.filter((o) => o.cuerpo === id || (id === "directorio" && o.porDirectorio));
    return { id, ...ficha, ...cifraYDetalle(id, e, ordenes, acciones), ordenes: propias.slice(0, 8), orbita: orbitaDeCuerpo(id) };
  });

  const interruptor = new Map((e.arnesRubro ?? []).filter((f) => esRubro(f.rubro)).map((f) => [f.rubro as SlugPerfil, f]));
  const planetas: PlanetaUniverso[] = (Object.keys(ORBITA_PLANETA) as SlugPerfil[]).map((slug) => {
    const f = interruptor.get(slug);
    const encendida = e.arnesRubro == null || !f ? null : f.encendida;
    const propias = acciones ? acciones.filter((a) => a.rubro === slug && esAccion(a.accion)) : null;
    return {
      id: slug,
      nombre: NOMBRE_RUBRO[slug],
      encendida,
      estadoTexto: encendida == null ? "Sin dato" : encendida ? "Autonomía encendida" : "Autonomía apagada",
      motivo: f?.motivo ? linea(f.motivo, 200) : null,
      salieron: propias ? propias.filter((a) => a.permitida).length : null,
      frenadas: propias ? propias.filter((a) => !a.permitida).length : null,
      ultimasAcciones: (propias ?? []).slice(0, 5).map((a) => ({ accion: NOMBRE_ACCION[a.accion as AccionArnesFila], permitida: a.permitida, motivo: a.motivo ? linea(a.motivo, 160) : null, cuando: a.created_at })),
      ordenes: ordenes.filter((o) => o.rubro === slug).slice(0, 8),
      orbita: ORBITA_PLANETA[slug],
    };
  });

  const inicio = Date.parse(e.inicioDia);
  const ordenesHoy = e.ordenes == null ? null : ordenes.filter((o) => Date.parse(o.creada) >= inicio).length;
  const resumen =
    e.ordenes == null
      ? "Las órdenes del Cerebro todavía no están activadas en la base."
      : ordenes.length === 0
        ? "El Cerebro todavía no decidió ninguna orden. Cuando lata, cada orden va a viajar del núcleo al órgano que la cumple."
        : `${ordenesHoy} ${plural(ordenesHoy ?? 0, "orden", "órdenes")} hoy. La última: «${linea(ordenes[0].titulo, 90)}» (${ordenes[0].estadoTexto.toLowerCase()}).`;

  return {
    nucleo: { ordenesHoy, ultima: ordenes[0]?.creada ?? null, resumen },
    cuerpos,
    planetas,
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
