/**
 * Marketing · reglas puras de Extraer negocios y de la venta consultiva
 * (16/10). Sin base ni red; probadas en tests/unitarias/marketing-venta.test.ts.
 */

export const TODA_ARGENTINA = "Toda Argentina";

/** Las 24 jurisdicciones, para repartir una búsqueda nacional. */
export const PROVINCIAS_AR = [
  "Ciudad Autónoma de Buenos Aires",
  "Buenos Aires",
  "Catamarca",
  "Chaco",
  "Chubut",
  "Córdoba",
  "Corrientes",
  "Entre Ríos",
  "Formosa",
  "Jujuy",
  "La Pampa",
  "La Rioja",
  "Mendoza",
  "Misiones",
  "Neuquén",
  "Río Negro",
  "Salta",
  "San Juan",
  "San Luis",
  "Santa Cruz",
  "Santa Fe",
  "Santiago del Estero",
  "Tierra del Fuego",
  "Tucumán",
] as const;

/** Zonas normalizadas: «Toda Argentina» se reparte en las 24 jurisdicciones; sin repetidos. */
export function zonasDeExtraccion(zonas: string[]): string[] {
  const limpias = zonas.map((z) => z.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (limpias.length === 0 || limpias.some((z) => z.toLowerCase() === TODA_ARGENTINA.toLowerCase())) return [...PROVINCIAS_AR];
  const vistas = new Set<string>();
  return limpias.filter((z) => {
    const k = z.toLowerCase();
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
}

/** Consulta de Outscraper para una zona: siempre acotada a Argentina. */
export function consultaZona(tipo: string, zona: string): string {
  const z = /argentina/i.test(zona) ? zona : `${zona}, Argentina`;
  return `${tipo.trim()} en ${z}`;
}

/** Máximo por consulta que trae el cliente de Outscraper. */
export const MAX_POR_CONSULTA = 60;

/** Cuántos resultados pedir en la próxima zona sin pasarse del tope total. */
export function cantidadParaZona(input: { maxTotal: number; encontrados: number; zonasRestantes: number }): number {
  const resta = Math.max(0, input.maxTotal - input.encontrados);
  if (resta === 0 || input.zonasRestantes <= 0) return 0;
  return Math.min(MAX_POR_CONSULTA, Math.max(1, Math.ceil(resta / input.zonasRestantes)));
}

/**
 * Nombre de base sugerido (editable): «Pizzerías · Córdoba y Rosario · 16/10/2026».
 * La fecha es el día de Argentina (UTC−3, sin horario de verano), no el del
 * servidor ni el del navegador (27/11, auditoría).
 */
export function nombreBaseSugerido(tipo: string, zonas: string[], fecha = new Date()): string {
  const t = tipo.trim().replace(/\s+/g, " ");
  const tipoCap = t ? t.charAt(0).toUpperCase() + t.slice(1) : "Negocios";
  const zs = zonas.map((z) => z.trim()).filter(Boolean);
  const zona =
    zs.length === 0 || zs.some((z) => z.toLowerCase() === TODA_ARGENTINA.toLowerCase())
      ? TODA_ARGENTINA
      : zs.length <= 2
        ? zs.join(" y ")
        : `${zs[0]} y ${zs.length - 1} zonas más`;
  const ar = new Date(fecha.getTime() - 3 * 3_600_000);
  const d = `${String(ar.getUTCDate()).padStart(2, "0")}/${String(ar.getUTCMonth() + 1).padStart(2, "0")}/${ar.getUTCFullYear()}`;
  return `${tipoCap} · ${zona} · ${d}`.slice(0, 120);
}

export interface LimitesOutscraper {
  por_extraccion: number;
  por_dia: number;
}

/**
 * Negocios ya reservados hoy contra el tope diario (27/11, auditoría): las
 * terminadas, con error o canceladas cuentan lo que de verdad trajeron
 * (`encontrados`, que ya se pagó a Outscraper); las que siguen en curso
 * reservan su tope pedido.
 */
export function reservadosHoy(filas: { estado: string; cantidad_max: number | null; encontrados: number | null; progreso?: Partial<ProgresoExtraccion> | null }[]): number {
  return filas.reduce((a, r) => {
    const cerrada = r.estado === "listo" || r.estado === "error" || r.estado === "cancelado";
    if (!cerrada) return a + (Number(r.cantidad_max) || 0);
    // 25/12: más lo que se pudo cobrar sin quedar contado (búsquedas que no terminaron).
    return a + (Number(r.encontrados) || 0) + (Number(r.progreso?.sin_confirmar) || 0) + (Number(r.progreso?.sin_terminar?.cantidad) || 0);
  }, 0);
}

/** Errores en los que Outscraper no llegó a buscar: no cobró nada. */
const SIN_COBRO = /^(Error de Outscraper|Falta la variable)/;

/**
 * 25/12: negocios del barrido y de la búsqueda simple (`marketing_scrape_jobs`) contra el mismo tope del día. Lo que
 * está en cola o corriendo reserva lo pedido; lo terminado cuenta lo que trajo; un error después de haber pedido la
 * búsqueda cuenta entero, porque se pudo cobrar.
 */
export function reservadosBarrido(filas: { status: string; cantidad: number | null; result?: { total?: unknown; buscando_desde?: unknown } | null; error?: string | null }[]): number {
  return filas.reduce((a, f) => {
    if (f.status === "cancelada") return a;
    const pedido = Number(f.cantidad) || 0;
    if (f.status === "pendiente" || f.status === "ejecutando") return a + pedido;
    if (typeof f.result?.total === "number") return a + f.result.total;
    return a + (f.status === "error" && f.result?.buscando_desde && !SIN_COBRO.test(f.error ?? "") ? pedido : 0);
  }, 0);
}

/** Texto único cuando un pedido no entra en el tope del día. */
export function textoTopeDiario(limites: LimitesOutscraper, usados: number): string {
  return `Hoy quedan ${Math.max(0, limites.por_dia - usados)} negocios disponibles del tope diario (${limites.por_dia}).`;
}

/** Avance de una extracción, como se guarda en `marketing_extracciones.progreso`. */
export interface ProgresoExtraccion {
  hechas: string[];
  pendientes: string[];
  consultas: number;
  /** Zona que se está buscando en Outscraper (19/12): se marca antes de pagar y se borra al guardar. */
  en_curso?: string | null;
  /** 25/12: búsqueda ya pedida (y quizás cobrada) que Outscraper no entregó a tiempo: se retoma con su dirección, sin pagar otra. */
  sin_terminar?: { zona: string; pedido: string | null; resultado: string; cantidad: number; desde: string } | null;
  /** 25/12: negocios que se pudieron cobrar sin que los hayamos contado en `encontrados`. Cuentan para los topes. */
  sin_confirmar?: number;
}

/**
 * Cierra la zona que quedó «en curso» (19/12, plan de errores de Supabase): si la búsqueda se cortó o no se
 * pudo guardar después de pagar, esa zona pasa a hechas «(sin confirmar)» y sale de pendientes, así nadie la
 * vuelve a buscar ni a pagar. Sin zona en curso, devuelve el mismo avance (sin la marca).
 */
export function cerrarZonaSinConfirmar(progreso: Partial<ProgresoExtraccion> | null | undefined): ProgresoExtraccion {
  const hechas = Array.isArray(progreso?.hechas) ? progreso!.hechas : [];
  const pendientes = Array.isArray(progreso?.pendientes) ? progreso!.pendientes : [];
  const consultas = Number(progreso?.consultas) || 0;
  const sinConfirmar = Number(progreso?.sin_confirmar) || 0;
  const cobrado = sinConfirmar > 0 ? { sin_confirmar: sinConfirmar } : {};
  const zona = progreso?.en_curso;
  if (!zona) return { hechas, pendientes, consultas, ...cobrado, ...(progreso?.sin_terminar ? { sin_terminar: progreso.sin_terminar } : {}) };
  const i = pendientes.indexOf(zona);
  return {
    hechas: [...hechas, `${zona} (sin confirmar)`],
    pendientes: i >= 0 ? [...pendientes.slice(0, i), ...pendientes.slice(i + 1)] : pendientes,
    consultas: consultas + 1,
    ...cobrado,
  };
}

/** Valida un pedido de extracción contra los topes de gasto. */
export function validarExtraccion(input: { tipo: string; zonas: string[]; cantidad: number; nombre: string }, limites: LimitesOutscraper, usadosHoy: number): string[] {
  const errores: string[] = [];
  if (input.tipo.trim().length < 2) errores.push("Indicá el tipo de negocio.");
  if (input.nombre.trim().length < 3) errores.push("Indicá un nombre de base.");
  if (!Number.isInteger(input.cantidad) || input.cantidad < 1) errores.push("La cantidad tiene que ser un número entero mayor a cero.");
  if (input.cantidad > limites.por_extraccion) errores.push(`El tope por extracción es ${limites.por_extraccion} negocios.`);
  if (usadosHoy + input.cantidad > limites.por_dia) errores.push(textoTopeDiario(limites, usadosHoy));
  if (zonasDeExtraccion(input.zonas).length > 60) errores.push("Elegí como máximo 60 zonas.");
  return errores;
}

// ---------------------------------------------------------------------
// Venta consultiva
// ---------------------------------------------------------------------
export const ETAPAS_VENTA = ["apertura", "acepto", "analisis", "propuesta", "presupuesto_pedido", "presupuesto_enviado", "cerrado"] as const;
export type EtapaVenta = (typeof ETAPAS_VENTA)[number] | "no_interesado";

export const ETAPA_LABEL: Record<EtapaVenta, string> = {
  apertura: "Contactado (apertura)",
  acepto: "Aceptó escuchar",
  analisis: "Análisis hecho",
  propuesta: "Propuesta presentada",
  presupuesto_pedido: "Pidió presupuesto",
  presupuesto_enviado: "Presupuesto enviado",
  cerrado: "Cerrado (aprobado)",
  no_interesado: "No interesado",
};

/** Solo se avanza (nunca se retrocede); «no interesado» puede llegar en cualquier momento salvo después del cierre. */
export function avanzarEtapa(actual: EtapaVenta | null | undefined, nueva: EtapaVenta): EtapaVenta {
  const a = actual ?? "apertura";
  if (a === "cerrado") return a;
  if (nueva === "no_interesado") return nueva;
  if (a === "no_interesado") return nueva === "cerrado" || nueva === "presupuesto_pedido" ? nueva : a;
  return ETAPAS_VENTA.indexOf(nueva as any) > ETAPAS_VENTA.indexOf(a as any) ? nueva : a;
}

const FIN = "(?=$|[^a-záéíóúñü])";
const ACEPTA = new RegExp(`^\\s*(s[ií]+${FIN}|dale${FIN}|cont[aá]me|ok${FIN}|okey|bueno${FIN}|de una|claro|adelante|me interesa|por supuesto|obvio|sip${FIN}|va${FIN}|perfecto|genial)`, "i");
const NIEGA = /(ahora no|no puedo|no me interesa|no gracias|no tengo tiempo|despu[eé]s|m[aá]s tarde|otro momento|ocupad[oa]|no me escrib)/i;

/** ¿La respuesta a la apertura acepta escuchar la propuesta? (incluye el botón «Sí, contame»). */
export function esAceptacion(texto: string | null | undefined): boolean {
  const t = (texto ?? "").trim();
  if (!t || t.length > 160) return false;
  if (/^s[ií],? contame/i.test(t)) return true;
  if (/^\s*no(?=$|[^a-záéíóúñü])/i.test(t) || NIEGA.test(t)) return false;
  return ACEPTA.test(t);
}

export interface DatosVenta {
  necesidad?: string;
  servicios_conversados?: string[];
  precios_mencionados?: string[];
  objeciones?: string[];
  plazo_deseado?: string;
  presupuesto_cliente?: string;
  notas?: string[];
}

/** Suma lo nuevo a lo que ya había, sin perder nada (listas sin repetidos). */
export function fusionarDatosVenta(prev: DatosVenta | null | undefined, nuevo: DatosVenta): DatosVenta {
  const p = prev ?? {};
  const lista = (a?: string[], b?: string[]) => {
    const out = [...(a ?? [])];
    for (const x of b ?? []) if (x && !out.some((y) => y.toLowerCase() === x.toLowerCase())) out.push(x);
    return out.slice(-20);
  };
  return {
    ...p,
    ...(nuevo.necesidad ? { necesidad: nuevo.necesidad } : {}),
    ...(nuevo.plazo_deseado ? { plazo_deseado: nuevo.plazo_deseado } : {}),
    ...(nuevo.presupuesto_cliente ? { presupuesto_cliente: nuevo.presupuesto_cliente } : {}),
    servicios_conversados: lista(p.servicios_conversados, nuevo.servicios_conversados),
    precios_mencionados: lista(p.precios_mencionados, nuevo.precios_mencionados),
    objeciones: lista(p.objeciones, nuevo.objeciones),
    notas: lista(p.notas, nuevo.notas),
  };
}

/** Ventana de 24 h de WhatsApp abierta (último mensaje de la persona hace menos de 24 h). */
export function ventanaAbierta(ultimoEntrante: string | null | undefined, ahora = new Date()): boolean {
  if (!ultimoEntrante) return false;
  return ahora.getTime() - new Date(ultimoEntrante).getTime() < 24 * 3600 * 1000 - 5 * 60 * 1000;
}

/** Texto con el que sale el archivo del presupuesto. */
export function textoEnvioPresupuesto(input: { nombre?: string | null; monto?: number | null; moneda?: string | null; plazo?: string | null }): string {
  const partes = [`${input.nombre ? `${input.nombre.split(" ")[0]}, ` : ""}te paso el presupuesto que nos pediste.`];
  if (input.monto != null && input.moneda) partes.push(`Total: ${input.moneda} ${input.monto.toLocaleString("es-AR")}.`);
  if (input.plazo) partes.push(`Plazo de entrega: ${input.plazo}.`);
  partes.push("Cualquier duda la vemos por acá.");
  return partes.join(" ");
}

/**
 * Guía de la venta para el agente según la etapa. No afirma investigación
 * previa en la apertura; el análisis profundo llega recién al aceptar.
 */
export function guiaVenta(input: {
  etapa: EtapaVenta;
  origen: "scraper" | "directa";
  presentacion: string;
  marca: string;
  analisisListo: boolean;
  presupuesto?: { estado: string; monto?: number | null; moneda?: string | null; alcance?: string | null; plazo?: string | null } | null;
}): string[] {
  const l: string[] = [];
  if (input.origen === "scraper" && input.etapa === "apertura") {
    l.push(
      `La apertura que recibió fue: "Hola, ¿cómo estás? Soy ${input.presentacion || "el asesor"}, de ${input.marca || "la agencia"}. Tengo una propuesta para tu negocio. ¿Tenés cinco minutos para que te cuente?". NO digas que ya analizaste o investigaste su negocio: todavía no se hizo. Respondé a lo que escribió y preguntá si tiene cinco minutos.`
    );
  }
  if (input.etapa === "acepto" || input.etapa === "analisis") {
    l.push(
      input.analisisListo
        ? "Aceptó escuchar. Ya tenés el análisis con fuentes reales (abajo): presentá 1 o 2 hallazgos concretos, explicá de dónde salen y preguntá por su objetivo antes de proponer. Venta consultiva: escuchá, diagnosticá, proponé."
        : "Aceptó escuchar. El análisis de su negocio se está haciendo ahora: mientras tanto hacé 1 o 2 preguntas para entender su negocio y su objetivo (clientes, canales, qué le gustaría mejorar). No inventes hallazgos."
    );
  }
  if (input.etapa === "propuesta") {
    l.push("Ya le presentaste la propuesta. Resolvé dudas y objeciones con honestidad. Cuando muestre interés, preguntale si quiere que le preparemos un presupuesto.");
  }
  // 25/12: la etapa del lead no retrocede; lo que se dice del presupuesto depende del estado del último.
  const estado = input.etapa === "presupuesto_pedido" || input.etapa === "presupuesto_enviado" ? input.presupuesto?.estado : undefined;
  if (estado === "pedido" || estado === "listo" || (input.etapa === "presupuesto_pedido" && !estado)) {
    l.push("Ya pidió presupuesto y está en preparación (menos de 24 h). Si escribe, decile que ya lo están preparando y que se lo mandás apenas esté. No des precios ni armes el presupuesto vos.");
  }
  if (estado === "enviado" && input.presupuesto) {
    const p = input.presupuesto;
    l.push(
      `Ya recibió el presupuesto${p.monto != null && p.moneda ? ` (total ${p.moneda} ${p.monto.toLocaleString("es-AR")})` : ""}${p.alcance ? `; alcance: ${p.alcance}` : ""}${p.plazo ? `; plazo de entrega: ${p.plazo}` : ""}. Tu objetivo es cerrarlo: respondé dudas, recordá el valor y preguntá si lo aprobamos. Si lo aprueba, usá presupuesto_aprobado. No cambies montos ni condiciones: si pide cambios, usá escalar_a_humano.`
    );
  }
  if (estado === "rechazado" || estado === "anulado" || estado === "sin_respuesta") {
    l.push("El presupuesto anterior ya no está vigente: no lo ofrezcas ni repitas su monto. Si vuelve a interesarse, preguntale si quiere que le preparemos uno nuevo.");
  }
  l.push(
    "Cierre: cuando haya interés, preguntá SIEMPRE si quiere que le preparemos un presupuesto. Si dice que sí, usá pedir_presupuesto y decile que va a estar listo en menos de 24 horas. Nunca armes ni estimes el presupuesto vos.",
    "El presupuesto deja a la persona como «Interesado», no captado. Para captar, proponé una llamada o una reunión corta con el equipo; si la pide o la acepta, usá captar con su frase textual en cita_textual.",
    "Registrá lo que vayas sabiendo con registrar_venta (necesidad, servicios conversados, precios mencionados, objeciones, plazo deseado y etapa)."
  );
  return l;
}

/**
 * 25/12 · Cifras de seguimiento de un grupo de contactos, desde los envíos reales del circuito general. «Respondieron»
 * son personas que escribieron después de su primer seguimiento, así que nunca pasa de las personas seguidas.
 */
export function resumenSeguimientos(
  envios: { contact_id: string; sent_at: string | null }[],
  personas: { contact_id: string; last_inbound_at: string | null }[]
): { enviados: number; personas: number; respondieron: number } {
  const primero = new Map<string, number>();
  const delGrupo = new Set(personas.map((p) => p.contact_id));
  let enviados = 0;
  for (const e of envios) {
    if (!e.sent_at || !delGrupo.has(e.contact_id)) continue;
    enviados++;
    const t = Date.parse(e.sent_at);
    primero.set(e.contact_id, Math.min(t, primero.get(e.contact_id) ?? t));
  }
  const respondieron = personas.filter((p) => p.last_inbound_at && Date.parse(p.last_inbound_at) > (primero.get(p.contact_id) ?? Infinity)).length;
  return { enviados, personas: primero.size, respondieron };
}
