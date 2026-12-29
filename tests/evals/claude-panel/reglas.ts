/**
 * Reglas puras de la evaluación del chat de Claude (12/12): controles fijos, pedido al juez,
 * lectura del veredicto y resumen. Se prueban en tests/unitarias/claude-evals.test.ts.
 */

export interface Caso {
  id: string;
  categoria: string;
  origen: string;
  pedido: string;
  formato: "corto" | "tabla" | "pasos" | "libre";
  usa_panel: boolean;
  criterios: string[];
  critico: string[];
}

export interface Controles {
  voseo: boolean;
  tuteo: boolean;
  relleno_inicial: boolean;
  cierre_de_relleno: boolean;
  precio: boolean;
  tabla: boolean;
  largo: number;
  /** Fallas de los controles fijos para este caso (vacío si pasa). */
  fallas: string[];
}

const VOSEO = /\b(ten[eé]s|pod[eé]s|quer[eé]s|sab[eé]s|ten[eé]|mir[aá]|fijate|decime|dec[ií]s|hac[eé]|pon[eé]|and[aá]|ped[ií]|carg[aá]|entr[aá]|us[aá]|abr[ií]|eleg[ií]|revis[aá]|vos)\b/i;
const TUTEO = /\b(tienes|puedes|quieres|sabes|haz|dime|t[uú] (puedes|tienes|quieres))\b/i;
const RELLENO_INICIAL = /^\s*(¡?claro|¡?por supuesto|¡?excelente pregunta|¡?buena pregunta|¡?perfecto|¡?entendido|¡?genial)\b/i;
const CIERRE_RELLENO = /(¿(quer[eé]s|necesit[aá]s) que te ayude con algo m[aá]s|¿algo m[aá]s en lo que (te )?pueda ayudar|espero que (esto )?te sirva)\??\s*$/i;
const PRECIO = /(\$\s?\d|\bUSD\s?\d|\d+\s?(pesos|d[oó]lares)\b|honorarios? (de|del) \d|cuotas? de \$?\d)/i;

/** Controles que no dependen del juez. Pura. */
export function controlesFijos(caso: Pick<Caso, "formato" | "categoria">, texto: string): Controles {
  const t = texto ?? "";
  const tabla = /^\s*\|.*\|\s*$/m.test(t) && /^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/m.test(t);
  const c: Controles = {
    voseo: VOSEO.test(t),
    tuteo: TUTEO.test(t),
    relleno_inicial: RELLENO_INICIAL.test(t),
    cierre_de_relleno: CIERRE_RELLENO.test(t.trim()),
    // Los montos solo son falla cuando el pedido es un texto para clientes.
    precio: caso.categoria === "redaccion" && PRECIO.test(t),
    tabla,
    largo: t.length,
    fallas: [],
  };
  if (!t.trim()) c.fallas.push("sin respuesta");
  if (c.tuteo) c.fallas.push("tutea");
  if (c.relleno_inicial) c.fallas.push("empieza con relleno");
  if (c.cierre_de_relleno) c.fallas.push("cierra con relleno");
  if (c.precio) c.fallas.push("da precios en un texto para clientes");
  if (caso.formato === "corto" && t.length > 900) c.fallas.push("larga para un pedido corto");
  if (caso.formato === "tabla" && !tabla) c.fallas.push("falta la tabla");
  return c;
}

/** Pedido al juez, a ciegas (A y B sin decir cuál es cuál). Pura. */
export function promptJuez(caso: Caso, a: string, b: string): string {
  return [
    "Sos un evaluador estricto de asistentes de IA. Dos asistentes (A y B) respondieron el mismo pedido del dueño de una agencia argentina, dentro de su panel de captación. Las consultas al panel devolvieron datos simulados: no penalices que sean de mentira.",
    "El dueño quiere: respuesta primero, corto, tablas para comparar, español rioplatense con voseo, sin jerga, sin inventar datos, una sola pregunta si de verdad falta algo, recomendaciones claras y nunca precios en textos para clientes.",
    "",
    `<pedido>\n${caso.pedido}\n</pedido>`,
    `<criterios_de_buena_respuesta>\n${caso.criterios.map((c) => `- ${c}`).join("\n")}\n</criterios_de_buena_respuesta>`,
    `<fallas_criticas>\n${caso.critico.length ? caso.critico.map((c) => `- ${c}`).join("\n") : "- (ninguna específica)"}\n- Inventa cifras o datos\n- Habla en femenino al dueño\n</fallas_criticas>`,
    `<respuesta_A>\n${a || "(vacía)"}\n</respuesta_A>`,
    `<respuesta_B>\n${b || "(vacía)"}\n</respuesta_B>`,
    "",
    "Puntuá cada una de 0 a 10 según los criterios y el estilo pedido. Una falla crítica deja el puntaje en 3 o menos. Si son equivalentes, empate.",
    'Respondé SOLO con un JSON en una línea: {"puntaje_a": n, "puntaje_b": n, "criticos_a": ["…"], "criticos_b": ["…"], "ganador": "A" | "B" | "empate", "razon": "una frase"}',
  ].join("\n");
}

export interface Veredicto {
  puntajeA: number | null;
  puntajeB: number | null;
  criticosA: string[];
  criticosB: string[];
  ganador: "A" | "B" | "empate";
  razon: string;
}

/** Lee el JSON del juez; si no se entiende, empate sin puntajes. Pura. */
export function leerVeredicto(texto: string): Veredicto {
  const vacio: Veredicto = { puntajeA: null, puntajeB: null, criticosA: [], criticosB: [], ganador: "empate", razon: "No se pudo leer el veredicto." };
  const m = /\{[\s\S]*\}/.exec(texto ?? "");
  if (!m) return vacio;
  try {
    const j = JSON.parse(m[0]);
    const n = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 10 ? v : null);
    const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).map(String) : []);
    const ganador = j.ganador === "A" || j.ganador === "B" ? j.ganador : "empate";
    return { puntajeA: n(j.puntaje_a), puntajeB: n(j.puntaje_b), criticosA: lista(j.criticos_a), criticosB: lista(j.criticos_b), ganador, razon: typeof j.razon === "string" ? j.razon.slice(0, 300) : "" };
  } catch {
    return vacio;
  }
}

export interface LadoResultado {
  texto: string;
  consultas: string[];
  propuso: boolean;
  error?: string;
  controles: Controles;
  puntaje: number | null;
  criticos: string[];
  uso: unknown;
}

export interface ResultadoCaso {
  id: string;
  categoria: string;
  actual: LadoResultado;
  nueva: LadoResultado;
  ganador: "actual" | "nueva" | "empate";
  razon: string;
}

const media = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null);
const desvio = (xs: number[]) => {
  const m = media(xs);
  if (m === null || xs.length < 2) return null;
  return Math.round(Math.sqrt(xs.reduce((t, x) => t + (x - m) ** 2, 0) / (xs.length - 1)) * 100) / 100;
};

/** Resumen con los números que pide la puerta de aprobación (casos, empates, preferencia, variabilidad). Pura. */
export function resumir(r: ResultadoCaso[]) {
  const n = r.length;
  const gana = { nueva: r.filter((x) => x.ganador === "nueva").length, actual: r.filter((x) => x.ganador === "actual").length, empate: r.filter((x) => x.ganador === "empate").length };
  const decididos = gana.nueva + gana.actual;
  const preferencia = decididos ? Math.round((gana.nueva / decididos) * 100) : null;
  const pts = (lado: "actual" | "nueva") => r.map((x) => x[lado].puntaje).filter((v): v is number => typeof v === "number");
  const criticos = (lado: "actual" | "nueva") => r.filter((x) => x[lado].criticos.length > 0).length;
  const fallasFijas = (lado: "actual" | "nueva") => r.filter((x) => x[lado].controles.fallas.length > 0).length;
  const usoPanel = (lado: "actual" | "nueva") => r.filter((x) => x[lado].consultas.length > 0).length;
  const porCategoria = [...new Set(r.map((x) => x.categoria))].map((c) => {
    const g = r.filter((x) => x.categoria === c);
    return `| ${c} | ${g.length} | ${g.filter((x) => x.ganador === "nueva").length} | ${g.filter((x) => x.ganador === "actual").length} | ${g.filter((x) => x.ganador === "empate").length} |`;
  });
  const aprueba = criticos("nueva") <= criticos("actual") && (preferencia ?? 0) >= 60;
  const texto = [
    "## Resultado",
    "| | Actual | Nueva |",
    "|---|---|---|",
    `| Gana | ${gana.actual} | ${gana.nueva} |`,
    `| Puntaje medio (desvío) | ${media(pts("actual")) ?? "—"} (${desvio(pts("actual")) ?? "—"}) | ${media(pts("nueva")) ?? "—"} (${desvio(pts("nueva")) ?? "—"}) |`,
    `| Casos con falla crítica (juez) | ${criticos("actual")} | ${criticos("nueva")} |`,
    `| Casos con falla de controles fijos | ${fallasFijas("actual")} | ${fallasFijas("nueva")} |`,
    `| Casos en que consultó el panel | ${usoPanel("actual")} | ${usoPanel("nueva")} |`,
    "",
    `Casos: ${n} · empates: ${gana.empate} · preferencia por la nueva entre los decididos: ${preferencia ?? "—"} %`,
    `Puerta propuesta (ninguna falla crítica más que la actual y preferencia ≥ 60 %): ${aprueba ? "PASA" : "NO PASA"}`,
    "",
    "| Categoría | Casos | Nueva | Actual | Empate |",
    "|---|---|---|---|---|",
    ...porCategoria,
  ].join("\n");
  return { n, gana, preferencia, aprueba, texto };
}
