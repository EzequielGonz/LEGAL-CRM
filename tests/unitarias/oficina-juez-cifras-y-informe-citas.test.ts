/**
 * Revisión del recorte de cifras (19/12, auditoría de Gemini en la Oficina del 16/12).
 *
 * 1. El juez de la arena recibía el contexto cortado a ciegas con `slice(0, 4000)`; como el
 *    núcleo pone las cifras casi al final, el juez no veía VITA, Coberturas, 0 km ni Marketing,
 *    aunque su criterio le pide bajar el puntaje a la respuesta que invente cifras.
 * 2. El informe semanal (que también lee Gemini) no traía las citas de cada rubro.
 *
 * Solo funciones puras y cifras inventadas (sin datos de personas).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { armarNucleo, PREFIJO_TITULO_CIFRAS, type FuentesNucleo } from "@/lib/cerebro/nucleo/armar";
import { armarInforme } from "@/lib/cerebro/informe";
import { MAX_CONTEXTO, recortarContexto } from "@/lib/oficina/contexto";
import { MAX_CONTEXTO_JUEZ, promptCandidato, promptJuez, type EntradaTarea } from "@/lib/oficina/ejecucion";
import type { CifrasPerfilSemana } from "@/lib/asistente/semana-reglas";
import type { SlugPerfil } from "@/lib/marca";

const cifra = (actual: number, anterior: number | null) => ({ actual, anterior });

const semana = (base: number): CifrasPerfilSemana => ({
  enviados: cifra(base * 10 + 1850, base * 10 + 1620),
  respondieron: cifra(base + 412, base + 380),
  captados: cifra(base + 27, base + 21),
  citas: cifra(6, 4),
  derivados: cifra(base + 19, base + 15),
  campanas: cifra(3, 2),
  piden: cifra(2, 1),
});

const CUATRO: { perfil: SlugPerfil; cifras: CifrasPerfilSemana }[] = [
  { perfil: "juridico", cifras: semana(40) },
  { perfil: "coberturas_medicas", cifras: semana(30) },
  { perfil: "agencia_0km", cifras: semana(20) },
  { perfil: "marketing", cifras: semana(10) },
];

const ETIQUETAS = ["VITA", "Coberturas", "0 km", "Marketing"];

const largo = (n: number, que: string) => Array.from({ length: n }, (_, i) => `${i + 1}. **${que} ${i}:** ${"texto largo para llenar el lugar ".repeat(12)}`).join("\n");

/** Núcleo lleno, como el de la Oficina con ORDENES.md, DUENO.md y AHORA.md reales (las cifras quedan casi al final). */
const fuentes: FuentesNucleo = {
  ordenes: largo(40, "Orden"),
  dueno: largo(20, "Dueño"),
  ahora: largo(20, "Frente"),
  aprendido: Array.from({ length: 30 }, (_, i) => ({ rubro_id: null, tipo: "nota", titulo: `Nota ${i}`, contenido: "algo aprendido ".repeat(10) })),
  bitacora: [],
  cifras: CUATRO,
  mapa: { entradas: 412, generado: "2026-12-16" },
};

/** El contexto tal como lo arma `contextoParaGemini`: núcleo y después lo del cerebro que toca la tarea. */
const contextoOficina = () => {
  const nucleo = armarNucleo(fuentes, { para: "oficina" }).texto;
  const propio = Array.from({ length: 30 }, (_, i) => `- [03-crm-y-bots.md · Sección ${i}] ${"Atención humana y captados para derivar. ".repeat(6)}`).join("\n");
  return `${nucleo}\n\n### Lo del cerebro que toca esta tarea\nCerebro (memoria del proyecto):\n${propio}`;
};

const tarea = (contexto: string | null): EntradaTarea => ({ titulo: "Informe de la semana", pedido: "Resumí cómo anduvo cada rubro", plan: null, ruta: [], alcance: null, contexto });

/** El bloque de contexto que viajó en el pedido. */
const contextoDelPrompt = (p: string) => {
  const inicio = p.indexOf("<<<contexto\n");
  const fin = p.indexOf("\ncontexto>>>");
  assert.ok(inicio >= 0 && fin > inicio, "falta el contexto");
  return p.slice(inicio + "<<<contexto\n".length, fin);
};

const renglonesDeCifras = (texto: string) => texto.split("\n").filter((l) => ETIQUETAS.some((e) => l.startsWith(`- ${e}:`)));

test("Juez de la arena: ve las cifras de los cuatro rubros aunque el contexto sea largo (revisión del 16/12)", () => {
  const contexto = contextoOficina();
  // La reproducción: con el corte a ciegas, las cifras quedaban después del carácter 4.000.
  assert.ok(contexto.indexOf(`### ${PREFIJO_TITULO_CIFRAS}`) > MAX_CONTEXTO_JUEZ, "el caso no reproduce el recorte");
  const bloque = contextoDelPrompt(promptJuez(tarea(contexto), [{ id: "R1", texto: "hola" }]));
  assert.ok(bloque.length <= MAX_CONTEXTO_JUEZ, `${bloque.length}`);
  const renglones = renglonesDeCifras(bloque);
  assert.deepEqual(renglones.map((l) => l.slice(2, l.indexOf(":"))), ETIQUETAS, bloque.slice(0, 600));
  for (const l of renglones) assert.match(l, /enviados \d.*captados \d.*citas \d/, l);
  assert.ok(bloque.includes(`### ${PREFIJO_TITULO_CIFRAS}`));
  // Lo demás del núcleo sigue entrando, cortado en un renglón completo.
  assert.match(bloque, /## Núcleo común del Cerebro/);
});

test("Candidatos de la arena: también reciben las cuatro cifras", () => {
  const bloque = contextoDelPrompt(promptCandidato(tarea(contextoOficina()), "directo"));
  assert.ok(bloque.length <= MAX_CONTEXTO);
  assert.deepEqual(renglonesDeCifras(bloque).map((l) => l.slice(2, l.indexOf(":"))), ETIQUETAS);
});

test("recortarContexto: si entra, no toca nada; si no, corta en un renglón completo y respeta el tope", () => {
  assert.equal(recortarContexto("  hola\nchau  ", 100), "hola\nchau");
  assert.equal(recortarContexto(null, 100), "");
  const sinCifras = Array.from({ length: 50 }, (_, i) => `- renglón ${i} ${"x".repeat(40)}`).join("\n");
  for (const max of [100, 333, 1_000]) {
    const r = recortarContexto(sinCifras, max);
    assert.ok(r.length <= max, `${max}: ${r.length}`);
    for (const l of r.split("\n").filter((x) => x && x !== "…")) assert.ok(sinCifras.split("\n").includes(l), `${max}: renglón partido «${l}»`);
  }
  const contexto = contextoOficina();
  for (const max of [800, 1_500, MAX_CONTEXTO_JUEZ, 5_000]) {
    const r = recortarContexto(contexto, max);
    assert.ok(r.length <= max, `${max}: ${r.length}`);
    assert.equal(renglonesDeCifras(r).length, 4, `${max}`);
  }
});

test("Informe semanal: cada rubro trae envíos, captados y citas con la misma estructura", () => {
  const inf = armarInforme({
    semana: "2026-12-14",
    desde: "2026-12-14T15:00:00Z",
    hasta: "2026-12-21T15:00:00Z",
    turnos: [],
    captacion: [
      ...CUATRO.slice(0, 3),
      // Marketing sin semana anterior en las citas: el renglón tiene que seguir igual.
      { perfil: "marketing", cifras: { ...semana(10), citas: cifra(3, null) } },
    ],
    latidoMs: 12_000,
    rubrosActivos: ["juridico", "coberturas_medicas", "agencia_0km", "marketing"],
  });
  const seccion = inf.texto.slice(inf.texto.indexOf("## Captación por rubro"));
  const renglones = seccion.split("\n").filter((l) => l.startsWith("- "));
  assert.equal(renglones.length, 4, seccion);
  for (const l of renglones) assert.match(l, /\d[\d.]* enviados, .*\d+ captados.*, \d+ citas.*, \d+ derivados\.$/, l);
  assert.match(renglones[0], /6 citas \(\+50 % contra la semana anterior\)/);
  assert.match(renglones[3], /3 citas, /);
  const rubros = (inf.cifras as { rubros: Record<string, { captacion: { citas: number | null; citasAntes: number | null } }> }).rubros;
  assert.deepEqual(rubros.marketing.captacion.citas, 3);
  assert.deepEqual(rubros.marketing.captacion.citasAntes, null);
  assert.deepEqual(rubros.juridico.captacion.citas, 6);
});
