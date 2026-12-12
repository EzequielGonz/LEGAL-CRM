/**
 * Evaluación del chat de Claude del panel (12/12): la configuración ACTUAL (prompt de sistema
 * del 11/12, 7 consultas, esfuerzo del modelo) contra la NUEVA (prompt v2 con guía de estilo,
 * caché, 9 consultas, propuesta de anotaciones, esfuerzo medio explícito y fallbacks).
 *
 * Todo en el simulador: las consultas al panel responden con `panel-simulado.json`, nunca con la
 * base; no se crean chats, mensajes ni anotaciones. Gemini queda afuera (se evalúa a Claude).
 *
 * Juez: un modelo de OTRA línea que el candidato (por defecto, el Sonnet más nuevo de la cuenta),
 * a ciegas y con el orden A/B sorteado, más controles fijos (voseo, precios, relleno, largo,
 * tablas). Informe con casos, empates, preferencia y costo real.
 *
 * Uso (siempre estima primero; NO llama a la API sin --correr):
 *   npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json tests/evals/claude-panel/correr.ts            # solo estima
 *   npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json tests/evals/claude-panel/correr.ts --muestra 10
 *   ANTHROPIC_API_KEY=… npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json tests/evals/claude-panel/correr.ts --correr [--tope 2]
 * Variables opcionales: EVAL_MODELO (candidato), EVAL_JUEZ (juez). Sin ellas, se eligen de la
 * lista de modelos de la cuenta (el Opus y el Sonnet más nuevos).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { textoSistema } from "@/lib/claude/estilos";
import { VERSION_SISTEMA, admiteFallbacks, bloquesSistema, esfuerzoAutomaticoChat, sistemaEstable, sistemaVolatil } from "@/lib/claude/sistema";
import { CONEXIONES, HERRAMIENTA_PROPONER, declaracionesClaude, declaracionesEspeciales, perfilDeArgs } from "@/lib/claude/conexiones";
import { costoClaudeUsd, precioDeModelo, tokensEstimados, usoDeRespuesta, type PrecioClaude, type UsoClaude } from "@/lib/claude/precios";
import { claude, listarModelosClaude } from "@/lib/claude/cliente";
import { masNuevoDeLinea, parametrosDeModelo, type Esfuerzo, type OpcionModelo } from "@/lib/claude/modelos";
import { controlesFijos, promptJuez, leerVeredicto, resumir, type Caso, type ResultadoCaso } from "./reglas";

const DIR = join(process.cwd(), "tests", "evals", "claude-panel");
const args = process.argv.slice(2);
const opcion = (n: string) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
const CORRER = args.includes("--correr");
const TOPE_USD = Number(opcion("--tope") ?? 2);
const MUESTRA = Number(opcion("--muestra") ?? 0);
const HOY = "sábado, 12 de diciembre de 2026";

const casosTodos = (JSON.parse(readFileSync(join(DIR, "casos.json"), "utf8")).casos as Caso[]);
const casos = MUESTRA > 0 ? muestraEstratificada(casosTodos, MUESTRA) : casosTodos;
const panel = JSON.parse(readFileSync(join(DIR, "panel-simulado.json"), "utf8")) as Record<string, any>;

/** El mismo núcleo del Cerebro para las dos configuraciones (órdenes, dueño y estado), recortado como en el chat. */
function cerebroFijo(): string {
  const leer = (r: string) => {
    try {
      return readFileSync(join(process.cwd(), r), "utf8");
    } catch {
      return "";
    }
  };
  return [leer("ORDENES.md"), leer("cerebro/DUENO.md"), leer("cerebro/AHORA.md")].join("\n\n").slice(0, 8000);
}
const CEREBRO = cerebroFijo();

interface Config {
  nombre: "actual" | "nueva";
  sistema: unknown;
  herramientas: Record<string, unknown>[];
  esfuerzo: (m: OpcionModelo) => Esfuerzo | null;
  fallbacks: boolean;
}

const NOMBRES_VIEJOS = ["cifras_del_perfil", "chats_que_esperan", "captados_del_perfil", "campanas_del_perfil", "salud_del_bot", "memoria_del_cerebro", "mapa_del_codigo"];

const CONFIGS: Config[] = [
  {
    nombre: "actual",
    sistema: [textoSistema({ hoy: HOY, conexiones: true }), CEREBRO].join("\n\n"),
    herramientas: declaracionesClaude().filter((d) => NOMBRES_VIEJOS.includes(d.name)),
    esfuerzo: () => null,
    fallbacks: false,
  },
  {
    nombre: "nueva",
    sistema: bloquesSistema(sistemaEstable({ conexiones: true, busquedaWeb: false, delegar: false, modo: "solo" }), sistemaVolatil({ hoy: HOY, cerebro: CEREBRO })),
    herramientas: [...declaracionesClaude(), ...declaracionesEspeciales({ delegar: false, proponer: true })],
    esfuerzo: (m) => esfuerzoAutomaticoChat(m.esfuerzos, null) as Esfuerzo | null,
    fallbacks: true,
  },
];

/** Respuesta del simulador para una consulta (nunca la base). */
function simular(nombre: string, entrada: Record<string, unknown>): Record<string, unknown> {
  if (nombre === HERRAMIENTA_PROPONER) return { ok: true, nota: "Propuesta lista: el dueño ve un botón para confirmarla. No digas que ya quedó anotada." };
  const d = panel[nombre];
  if (!d) return { error: "Herramienta desconocida." };
  const c = CONEXIONES.find((x) => x.nombre === nombre);
  if (c?.perfil === "obligatorio") {
    const p = perfilDeArgs(entrada);
    return p ? (d[p] ?? { error: "Sin datos." }) : { error: "Falta el perfil: juridico, coberturas_medicas, agencia_0km o marketing." };
  }
  return d;
}

function muestraEstratificada(lista: Caso[], n: number): Caso[] {
  const porCat = new Map<string, Caso[]>();
  for (const c of lista) porCat.set(c.categoria, [...(porCat.get(c.categoria) ?? []), c]);
  const out: Caso[] = [];
  for (let i = 0; out.length < Math.min(n, lista.length); i++) for (const grupo of porCat.values()) if (grupo[i] && out.length < n) out.push(grupo[i]);
  return out;
}

// --- Estimación (sin llamar a la API) -------------------------------------------------

function estimar(precioCand: PrecioClaude, precioJuez: PrecioClaude): { usd: number; detalle: string[] } {
  const detalle: string[] = [];
  let total = 0;
  for (const cfg of CONFIGS) {
    const fijo = tokensEstimados(JSON.stringify(cfg.sistema)) + tokensEstimados(JSON.stringify(cfg.herramientas));
    let usd = 0;
    for (const c of casos) {
      const llamadas = c.usa_panel ? 2 : 1;
      // Primera llamada a precio de escritura de caché; las siguientes, lectura (el prefijo se repite).
      const entrada = (fijo + tokensEstimados(c.pedido)) * llamadas + (c.usa_panel ? 1500 : 0);
      const salida = 1400 + (c.usa_panel ? 250 : 0);
      usd += costoClaudeUsd({ entrada, salida }, precioCand);
    }
    detalle.push(`- Configuración ${cfg.nombre}: ~${fijo.toLocaleString("es-AR")} tokens fijos por llamada, USD ${usd.toFixed(2)} sin caché`);
    total += usd;
  }
  const juez = casos.length * costoClaudeUsd({ entrada: 3200, salida: 700 }, precioJuez);
  detalle.push(`- Juez: USD ${juez.toFixed(2)} (${casos.length} comparaciones)`);
  total += juez;
  return { usd: Math.round(total * 100) / 100, detalle };
}

// --- Corrida ----------------------------------------------------------------------------

async function responder(cfg: Config, modelo: OpcionModelo, caso: Caso): Promise<{ texto: string; uso: Required<UsoClaude>; consultas: string[]; propuso: boolean; error?: string }> {
  const uso: Required<UsoClaude> = { entrada: 0, salida: 0, cacheEscritura: 0, cacheLectura: 0 };
  const consultas: string[] = [];
  let propuso = false;
  let mensajes: any[] = [{ role: "user", content: caso.pedido }];
  let texto = "";
  for (let vuelta = 0; vuelta < 5; vuelta++) {
    const pedido: any = { model: modelo.id, ...parametrosDeModelo(modelo, cfg.esfuerzo(modelo), 16_000), system: cfg.sistema, messages: mensajes, tools: cfg.herramientas };
    const usaFallback = cfg.fallbacks && admiteFallbacks(modelo.id);
    const r: any = usaFallback
      ? await (claude() as any).beta.messages.create({ ...pedido, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
      : await claude().messages.create(pedido);
    const u = usoDeRespuesta(r.usage);
    uso.entrada += u.entrada;
    uso.salida += u.salida;
    uso.cacheEscritura += u.cacheEscritura;
    uso.cacheLectura += u.cacheLectura;
    const bloques: any[] = r.content ?? [];
    texto += bloques.filter((b) => b.type === "text").map((b) => b.text).join("");
    if (r.stop_reason !== "tool_use") return { texto, uso, consultas, propuso, ...(r.stop_reason === "refusal" ? { error: "rechazo" } : {}) };
    const resultados = bloques
      .filter((b) => b.type === "tool_use")
      .map((b) => {
        if (b.name === HERRAMIENTA_PROPONER) propuso = true;
        else consultas.push(`${b.name}${perfilDeArgs(b.input) ? `:${perfilDeArgs(b.input)}` : ""}`);
        return { type: "tool_result", tool_use_id: b.id, content: JSON.stringify(simular(String(b.name), b.input ?? {})) };
      });
    mensajes = [...mensajes, { role: "assistant", content: bloques }, { role: "user", content: resultados }];
  }
  return { texto, uso, consultas, propuso, error: "demasiadas vueltas" };
}

async function juzgar(juez: OpcionModelo, caso: Caso, a: string, b: string): Promise<{ veredicto: ReturnType<typeof leerVeredicto>; uso: Required<UsoClaude> }> {
  const r: any = await claude().messages.create({
    model: juez.id,
    ...parametrosDeModelo(juez, juez.esfuerzos.includes("low") ? "low" : null, 4000),
    messages: [{ role: "user", content: promptJuez(caso, a, b) }],
  } as any);
  const texto = ((r.content ?? []) as any[]).filter((x) => x.type === "text").map((x) => x.text).join("");
  return { veredicto: leerVeredicto(texto), uso: usoDeRespuesta(r.usage) };
}

async function main() {
  // Precios para estimar: de la cuenta si hay clave; si no, los de la tabla del panel.
  let candidato: OpcionModelo | null = null;
  let juez: OpcionModelo | null = null;
  if (process.env.ANTHROPIC_API_KEY) {
    const lista = await listarModelosClaude();
    candidato = lista.find((m) => m.id === process.env.EVAL_MODELO) ?? lista.find((m) => m.id === process.env.ANTHROPIC_MODELO_PREDETERMINADO) ?? masNuevoDeLinea(lista, "opus");
    juez = lista.find((m) => m.id === process.env.EVAL_JUEZ) ?? masNuevoDeLinea(lista.filter((m) => m.linea !== candidato?.linea), "sonnet");
  }
  const precioCand = candidato?.precio ?? precioDeModelo("opus", "Claude Opus 5.5");
  const precioJuez = juez?.precio ?? precioDeModelo("sonnet", "Claude Sonnet 5.5");
  const est = estimar(precioCand, precioJuez);
  const encabezado = [
    `# Evaluación del chat de Claude · ${new Date().toISOString().slice(0, 10)}`,
    `Casos: ${casos.length} de ${casosTodos.length}${MUESTRA ? " (muestra por categoría)" : ""} · prompt nuevo: ${VERSION_SISTEMA}`,
    `Candidato: ${candidato?.nombre ?? "Opus más nuevo (precio de tabla)"} · juez: ${juez?.nombre ?? "Sonnet más nuevo (precio de tabla)"}`,
    `Costo estimado: USD ${est.usd.toFixed(2)} (tope de esta corrida: USD ${TOPE_USD})`,
    ...est.detalle,
  ];
  console.log(encabezado.join("\n"));
  mkdirSync(join(DIR, "resultados"), { recursive: true });
  if (!CORRER) {
    console.log("\nSolo estimación: agregá --correr para llamar a la API (gasta de verdad y cuenta en el tope de Claude).");
    return;
  }
  if (!process.env.ANTHROPIC_API_KEY || !candidato || !juez) throw new Error("Falta ANTHROPIC_API_KEY o no hay modelos en la cuenta.");
  if (est.usd > TOPE_USD) throw new Error(`El costo estimado (USD ${est.usd.toFixed(2)}) pasa el tope de USD ${TOPE_USD}: usá --muestra o subí --tope con el OK de los dueños.`);
  if (juez.id === candidato.id) throw new Error("El juez no puede ser el mismo modelo que el candidato.");

  const resultados: ResultadoCaso[] = [];
  let gastoUsd = 0;
  for (const caso of casos) {
    const [ra, rn] = [await responder(CONFIGS[0], candidato, caso), await responder(CONFIGS[1], candidato, caso)];
    gastoUsd += costoClaudeUsd(ra.uso, candidato.precio) + costoClaudeUsd(rn.uso, candidato.precio);
    // A ciegas: el orden A/B se sortea por caso.
    const nuevaEsA = Math.random() < 0.5;
    const j = await juzgar(juez, caso, nuevaEsA ? rn.texto : ra.texto, nuevaEsA ? ra.texto : rn.texto);
    gastoUsd += costoClaudeUsd(j.uso, juez.precio);
    resultados.push({
      id: caso.id,
      categoria: caso.categoria,
      actual: { texto: ra.texto, consultas: ra.consultas, propuso: ra.propuso, error: ra.error, controles: controlesFijos(caso, ra.texto), puntaje: nuevaEsA ? j.veredicto.puntajeB : j.veredicto.puntajeA, criticos: nuevaEsA ? j.veredicto.criticosB : j.veredicto.criticosA, uso: ra.uso },
      nueva: { texto: rn.texto, consultas: rn.consultas, propuso: rn.propuso, error: rn.error, controles: controlesFijos(caso, rn.texto), puntaje: nuevaEsA ? j.veredicto.puntajeA : j.veredicto.puntajeB, criticos: nuevaEsA ? j.veredicto.criticosA : j.veredicto.criticosB, uso: rn.uso },
      ganador: j.veredicto.ganador === "empate" ? "empate" : (j.veredicto.ganador === "A") === nuevaEsA ? "nueva" : "actual",
      razon: j.veredicto.razon,
    });
    console.log(`${caso.id}: ${resultados[resultados.length - 1].ganador} · gastado USD ${gastoUsd.toFixed(3)}`);
    if (gastoUsd > TOPE_USD * 1.25) {
      console.log("Corte: el gasto real pasó el tope con margen. Se guarda lo hecho.");
      break;
    }
  }
  const fecha = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const resumen = resumir(resultados);
  writeFileSync(join(DIR, "resultados", `${fecha}.json`), JSON.stringify({ encabezado, gastoUsd, resumen, resultados }, null, 2));
  writeFileSync(join(DIR, "resultados", `${fecha}.md`), [...encabezado, `Gasto real: USD ${gastoUsd.toFixed(3)}`, "", resumen.texto].join("\n"));
  console.log(resumen.texto);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
