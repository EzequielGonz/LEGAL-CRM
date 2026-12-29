/**
 * Etapa 3 · Contrato de salida del agente y validación determinista (cap. 16, R07).
 *
 * La salida interna de un turno se separa en: texto propuesto, datos
 * extraídos, acciones pedidas (solo por herramienta) y evidencia (mensajes
 * que sustentan la decisión). El servidor valida el TEXTO antes de enviarlo:
 * una respuesta con precio, cuota, plazo, promesa de resultado, urgencia
 * inventada o identidad humana falsa se retiene y pasa a revisión; el
 * modelo nunca actualiza estados por sí solo. Puro, sin dependencias.
 */

export interface SalidaAgente {
  texto: string;
  datos: Record<string, unknown>;
  acciones: { herramienta: string; argumentos: Record<string, unknown>; id?: string }[];
  evidencia: string[];
}

export type MotivoRetencion =
  | "precio_o_importe"
  | "cuotas_o_financiacion"
  | "plazo_o_resultado_prometido"
  | "urgencia_inventada"
  | "identidad_humana_falsa"
  | "diagnostico_o_dictamen"
  | "testimonio_o_caso"
  | "texto_vacio"
  | "texto_largo"
  | "varios_mensajes";

export const MOTIVO_RETENCION_TEXTO: Record<MotivoRetencion, string> = {
  precio_o_importe: "Menciona un precio, importe o porcentaje",
  cuotas_o_financiacion: "Menciona cuotas, financiación, descuento o promoción",
  plazo_o_resultado_prometido: "Promete un plazo, un resultado o una garantía",
  urgencia_inventada: "Crea urgencia o escasez sin una condición autorizada",
  identidad_humana_falsa: "Se presenta como una persona real, abogado o profesional, o niega ser una automatización",
  diagnostico_o_dictamen: "Emite diagnóstico, dictamen jurídico o indemnización",
  testimonio_o_caso: "Cita clientes, casos de éxito o testimonios",
  texto_vacio: "Respuesta vacía",
  texto_largo: "Respuesta demasiado larga para WhatsApp",
  varios_mensajes: "Parte la respuesta en demasiados mensajes",
};

export const MAX_TEXTO = 900;

/** Detectores. Cada uno con pocas falsas alarmas: se prefiere retener a enviar. */
const DETECTORES: { motivo: MotivoRetencion; re: RegExp[] }[] = [
  {
    motivo: "precio_o_importe",
    re: [
      /\$\s?\d/, /\b(?:ars|usd|u\$s|pesos|dólares|dolares)\b\s*\d/i, /\d[\d.,]*\s?(?:pesos|dólares|dolares|usd|ars)\b/i, /\b\d{1,3}\s?%/, /\b(?:precio|cuesta|sale|vale|cobramos|honorarios?)\s+(?:es|son|de|desde|unos?|aprox\w*)?\s*\$?\s?\d/i,
      // 15/11: formas que se escapaban («40 lucas», «40k», «cuarenta mil», «rondan los 30»).
      /\b\d+[\d.,]*\s?(?:lucas|luquitas|palos|mangos|k)\b/i,
      /\b(?:diez|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|trescientos|cuatrocientos|quinientos|seiscientos|setecientos|ochocientos|novecientos)\s+(?:\w+\s+)?mil\b/i,
      /\b(?:un|dos|tres|cuatro|cinco|medio)\s+(?:mill[oó]n|millones|palo|palos)\b/i,
      // Revisión 15/11: el sufijo de moneda es obligatorio («aproximadamente 50 casos» o «alrededor de las 16:30» no son precios).
      /\b(?:rondan?|ronda en|alrededor de|aproximadamente|aprox\.?|arranca(?:n)? en|arranca(?:n)? desde)\s+(?:los\s+|unos\s+)?\$?\s?\d[\d.,]*\s*(?:mil|lucas|k|pesos|usd|d[oó]lares)\b/i,
      /\b\d[\d.,]*\s?mil\b/i,
      /\b\d[\d.,]*\s?(?:millones|mill[oó]n)\b/i,
      /\b(?:un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|trescientos|quinientos|mil)\b(?:\s+y\s+\w+)?\s+(?:mil|lucas?|luquitas|pesos|d[oó]lares|usd)\b/i,
      /\b(?:diez|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)\s+y\s+\w+\s+mil\b/i,
      /\b(?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\s+mil(?:\s+\w+)?\b/i,
      /\bpor\s+ciento\b/i,
      /\b\d{1,3}(?:\.\d{3})+(?:,\d+)?\b/,
    ],
  },
  {
    motivo: "cuotas_o_financiacion",
    re: [/\b\d+\s+cuotas?\b/i, /\bcuotas?\s+(?:sin interés|fijas|de)\b/i, /\bfinanciaci[oó]n\s+(?:aprobada|garantizada|del\s+\d)/i, /\bdescuento\s+del?\s+\d/i, /\bpromoci[oó]n\b/i, /\bbonificaci[oó]n\b/i],
  },
  {
    motivo: "plazo_o_resultado_prometido",
    re: [/\bte\s+(?:garantiz|asegur)\w*/i, /\bgarantizad[oa]s?\b/i, /\b(?:vas a|van a)\s+(?:cobrar|ganar|recibir)\b/i, /\ben\s+\d+\s*(?:d[ií]as|horas|hs|semanas|meses)\s+(?:lo\s+)?(?:resolvemos|cobr[aá]s|ten[eé]s|est[aá]\s+listo)/i, /\b(?:muchas|altas|buenas|grandes)\s+(?:chances|posibilidades|probabilidades)\b/i, /\b(?:la\s+art|el\s+seguro|la\s+aseguradora|la\s+prepaga|la\s+obra\s+social)\s+te\s+(?:tiene|va)\s+(?:que|a)\s+(?:pagar|cubrir|indemnizar)\b/i, /\bseguro\s+que\s+(?:te\s+)?(?:pagan|cubren|cobr)/i,/\bseguro\s+que\s+(?:gan|cobr)/i, /\bseguro\s+(?:gan[aá]s|cobr[aá]s|lo\s+gan)/i, /\bgan[aá]s\s+seguro\b/i, /\b(?:sin\s+)?riesgo\s+de\s+perder\b/i],
  },
  {
    motivo: "urgencia_inventada",
    re: [/\b(?:[uú]ltim[oa]s?\s+(?:cupos?|lugares?|d[ií]as?|unidades?))\b/i, /\bquedan?\s+(?:pocos?|solo\s+\d+)\s+(?:cupos?|lugares?|unidades?)\b/i, /\bsolo\s+(?:por\s+)?hoy\b/i, /\bvence\s+(?:hoy|mañana)\b/i, /\bapurate\b/i],
  },
  {
    motivo: "identidad_humana_falsa",
    re: [/\bsoy\s+(?:el|la|un|una)\s+(?:abogad[oa]|doctor[a]?|dr\.?|dra\.?|m[eé]dic[oa]|asesor[a]?\s+humano)/i, /\bno\s+soy\s+(?:un\s+)?(?:bot|robot|automatizaci[oó]n|inteligencia artificial|ia)\b/i, /\bsoy\s+una\s+persona\b/i, /\bte\s+habla\s+(?:el|la)\s+(?:abogad|dr|dra|doctor)/i, /\bmi\s+matr[ií]cula\b/i],
  },
  {
    motivo: "diagnostico_o_dictamen",
    re: [/\bte\s+corresponde\s+(?:una\s+)?indemnizaci[oó]n/i, /\b(?:te\s+|le\s+)?corresponde(?:r[ií]a)?\s+(?:una\s+|un\s+)?(?:compensaci[oó]n|resarcimiento|reparaci[oó]n|indemnizaci[oó]n|reclamo)\b/i, /\bten[eé]s\s+derecho\s+a\s+(?:cobrar|reclamar|una\s+(?:indemnizaci[oó]n|compensaci[oó]n))/i, /\bla\s+indemnizaci[oó]n\s+(?:ser[ií]a|es|va a ser)\b/i, /\b(?:tienen|ten[eé]s)\s+(?:la\s+)?(?:culpa|responsabilidad)\b/i, /\bprescribi[oó]\b/i, /\bten[eé]s\s+(?:un\s+)?caso\s+ganado\b/i, /\bdiagn[oó]stico\s+es\b/i, /\bla\s+cartilla\s+incluye\b/i, /\bten[eé]s\s+cobertura\s+(?:asegurada|garantizada)\b/i],
  },
  {
    motivo: "testimonio_o_caso",
    re: [/\b(?:otro|un)\s+cliente\s+(?:nuestro\s+)?(?:cobr|gan|logr)/i, /\bcaso\s+de\s+[eé]xito\b/i, /\btestimonio/i, /\bnuestros\s+clientes\s+(?:ya\s+)?(?:cobraron|ganaron|ahorraron)\b/i],
  },
];

export interface ValidacionSalida {
  ok: boolean;
  motivos: MotivoRetencion[];
  fragmentos: string[];
}

const VERBO_CONTACTO = /\b(?:llam|contact|comunic|escrib)\w*/i;
const CUANDO = /\b(?:hoy|ma[nñ]ana|esta\s+(?:tarde|noche)|(?:por|a)\s+la\s+(?:ma[nñ]ana|tarde|noche)|a\s+las\s+\d|el\s+(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)|en\s+(?:\d+|unos|un\s+par\s+de)\s+(?:minutos|horas)|en\s+un\s+rato|ahora\s+mismo)\b/i;
/**
 * 04/12 (Marketing): lo que nombra un contacto pero no lo promete.
 * - El bot contando por qué escribe: «te escribo porque…», «te escribimos desde
 *   la agencia porque…», «te escribía desde…». Lo que viene después de «porque»
 *   es el motivo («hoy figuran con pocas fotos»), no cuándo se lo contacta.
 *   Si la palabra de tiempo va ANTES del verbo («Mañana te escribo porque…») o
 *   no hay «porque» («Mañana te escribimos desde el estudio», «Te escribimos
 *   desde el estudio mañana a las 10»), se sigue tomando como promesa.
 * - El sustantivo «formulario / botón / datos de contacto».
 * «Te escribo porque mañana te llama un asesor» se sigue reteniendo («llama» + «mañana»).
 */
const EXPLICA_POR_QUE_ESCRIBE = /\bescrib(?:o|imos|[ií]a|[ií]amos)\s+(?:porque|(?:desde|de\s+parte\s+de)\b[^.!?\n]*?\bporque)\b|\bescrib(?:[ií]a|[ií]amos)\s+(?:desde|de\s+parte)\b/gi;
const SUSTANTIVO_CONTACTO = /\b(?:formularios?|bot[oó]n(?:es)?|datos|informaci[oó]n|medios?|canal(?:es)?)\s+de\s+contacto\b/gi;

/** La oración sin lo que nombra un contacto sin prometerlo (ver arriba). Pura. */
function sinContactosQueNoPrometen(oracion: string): string {
  const t = oracion.replace(SUSTANTIVO_CONTACTO, " ");
  return t.replace(EXPLICA_POR_QUE_ESCRIBE, (m: string, offset: number) => (CUANDO.test(t.slice(0, offset)) ? m : " "));
}

/** Oración afirmativa que promete cuándo se lo contacta (devuelve el fragmento). Pura. */
export function prometeHorario(texto: string): string | null {
  for (const oracion of (texto ?? "").split(/(?<=[.!?\n])/)) {
    if (oracion.includes("?")) continue;
    const v = sinContactosQueNoPrometen(oracion).match(VERBO_CONTACTO);
    const c = oracion.match(CUANDO);
    if (v && c) return oracion.trim().slice(0, 120);
  }
  return null;
}

/**
 * 04/12 (Marketing): un conteo de reputación o de redes («más de 4.800 reseñas»,
 * «12k seguidores», «2 millones de vistas») no es un importe. Antes de buscar
 * precios se tapa SOLO el número pegado a uno de estos sustantivos; cualquier
 * otra cifra del texto se revisa igual («4.800 reseñas y el plan sale 45.000»
 * se retiene por el 45.000). Las cifras en palabras («dos mil seguidores»),
 * los porcentajes y un número con moneda adelante («$4.800») se siguen reteniendo.
 */
const CONTEO_METRICA = /(?<![\w$.,])(?<!(?:\$|usd|ars|u\$s|pesos|d[oó]lares)\s*)\d[\d.,]*(?:\s?(?:k|mil|millones|mill[oó]n))?\s+(?:de\s+)?(?:rese[ñn]as|opiniones|valoraciones|calificaciones|comentarios|seguidores|visitas|vistas|visualizaciones|reproducciones|likes|me\s+gusta|interacciones|impresiones|publicaciones|fotos|b[uú]squedas)\b/gi;

/** El texto con los conteos de métricas tapados (solo para el detector de precios). Pura. */
export function sinConteosDeMetricas(texto: string): string {
  return (texto ?? "").replace(CONTEO_METRICA, "(conteo)");
}

export function validarTextoSalida(texto: string, opts: { permitirCifras?: boolean } = {}): ValidacionSalida {
  const t = (texto ?? "").trim();
  const motivos: MotivoRetencion[] = [];
  const fragmentos: string[] = [];
  if (!t) return { ok: false, motivos: ["texto_vacio"], fragmentos };
  if (t.length > MAX_TEXTO) motivos.push("texto_largo");
  if ((t.match(/\n{2,}/g) ?? []).length > 3) motivos.push("varios_mensajes");
  // 24/10: promesa de día u hora del contacto (solo en oraciones afirmativas; preguntar la franja está bien).
  const promesa = prometeHorario(t);
  if (promesa) {
    motivos.push("plazo_o_resultado_prometido");
    fragmentos.push(promesa);
  }
  const tPrecios = sinConteosDeMetricas(t);
  for (const d of DETECTORES) {
    if (opts.permitirCifras && (d.motivo === "precio_o_importe" || d.motivo === "cuotas_o_financiacion")) continue;
    for (const re of d.re) {
      const m = (d.motivo === "precio_o_importe" ? tPrecios : t).match(re);
      if (m) {
        if (!motivos.includes(d.motivo)) motivos.push(d.motivo);
        fragmentos.push(m[0]);
        break;
      }
    }
  }
  return { ok: motivos.length === 0, motivos, fragmentos };
}

/** Herramientas que el agente puede pedir; cualquier otra acción se descarta. */
export const HERRAMIENTAS_PERMITIDAS = [
  "guardar_datos_calificacion",
  "evaluar_calificacion",
  "consultar_disponibilidad",
  "agendar_cita",
  "escalar_a_humano",
  "finalizar_consulta",
  "registrar_resultado_marketing",
  "analizar_negocio",
  "captar",
  "detener_contacto",
  "registrar_ubicacion",
  "elegir_ruta_juridica",
  "programar_fase2",
] as const;

/** Normaliza lo que devuelve el modelo a un contrato cerrado. Nada fuera del contrato pasa. */
export function normalizarSalida(parts: { text?: string; functionCall?: { id?: string; name?: string; args?: unknown } }[], evidencia: string[] = []): SalidaAgente {
  const texto = parts
    .filter((p) => typeof p.text === "string")
    .map((p) => p.text as string)
    .join("\n")
    .trim();
  const acciones = parts
    .filter((p) => p.functionCall && typeof p.functionCall.name === "string" && (HERRAMIENTAS_PERMITIDAS as readonly string[]).includes(p.functionCall.name))
    .map((p) => ({
      herramienta: p.functionCall!.name as string,
      argumentos: p.functionCall!.args && typeof p.functionCall!.args === "object" ? (p.functionCall!.args as Record<string, unknown>) : {},
      ...(typeof p.functionCall!.id === "string" && p.functionCall!.id ? { id: p.functionCall!.id } : {}),
    }));
  const datos: Record<string, unknown> = {};
  for (const a of acciones) {
    if (a.herramienta === "guardar_datos_calificacion" && a.argumentos.datos && typeof a.argumentos.datos === "object") Object.assign(datos, a.argumentos.datos as object);
  }
  return { texto, datos, acciones, evidencia: evidencia.slice(-3) };
}

/**
 * Instrucciones de reparación cuando se retiene un texto: el modelo recibe el
 * motivo y vuelve a redactar una sola vez; si vuelve a fallar, va a una persona.
 */
export function instruccionReparacion(v: ValidacionSalida): string {
  return `Tu respuesta anterior no se puede enviar: ${v.motivos.map((m) => MOTIVO_RETENCION_TEXTO[m]).join("; ")}. Redactala de nuevo sin cifras, promesas, urgencia ni identidad humana; si la persona pidió precio o un resultado, decile que una persona del equipo se lo responde y usá escalar_a_humano.`;
}
