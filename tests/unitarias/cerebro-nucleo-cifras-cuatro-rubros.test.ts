/**
 * Recorte de cifras en el núcleo del Cerebro (19/12, auditoría de Gemini en la Oficina del 16/12).
 *
 * Gemini informó: «En la lectura actual del Cerebro no figuran los números semanales de envíos,
 * captados ni citas» de Automotores Kocos y Kocos Marketing, mientras VITA y Coberturas sí. La
 * causa: el bloque de cifras se cortaba al final de la lista (renglones enteros hasta llenar el
 * tope), y con el tope de la Oficina solo entraban los dos primeros rubros. Ahora entran los
 * cuatro siempre, con el mismo formato; si no alcanza el lugar, se achica parejo cada rubro.
 * Solo funciones puras y cifras inventadas (sin datos de personas).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { armarNucleo, cifrasConTope, LIMITE_POR_PIEZA, lineaCifras, PREFIJO_TITULO_CIFRAS, TITULO_BLOQUE, TITULO_CIFRAS_SIN_ANTERIOR, type FuentesNucleo } from "@/lib/cerebro/nucleo/armar";
import { PIEZAS, type Pieza } from "@/lib/cerebro/nucleo/bitacora";
import type { CifrasPerfilSemana } from "@/lib/asistente/semana-reglas";
import type { SlugPerfil } from "@/lib/marca";

const cifra = (actual: number, anterior: number) => ({ actual, anterior });

/** Cifras de una semana con números de varios dígitos, como en producción. */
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

/** Fuentes con todos los bloques llenos (el peor caso para el lugar de las cifras). */
const fuentesLlenas = (extra: Partial<FuentesNucleo> = {}): FuentesNucleo => ({
  ordenes: largo(40, "Orden"),
  dueno: largo(20, "Dueño"),
  ahora: largo(20, "Frente"),
  aprendido: Array.from({ length: 30 }, (_, i) => ({ rubro_id: null, tipo: "nota", titulo: `Nota ${i}`, contenido: "algo aprendido ".repeat(10) })),
  bitacora: Array.from({ length: 12 }, (_, i) => ({
    pieza: "oficina" as const,
    rol: null,
    rubro_id: null,
    que_hizo: `Tarea general ${i}. ${"detalle ".repeat(20)}`,
    que_aprendio: null,
    pendiente: null,
    referencia: null,
    created_at: "2026-12-16T12:00:00Z",
  })),
  cifras: CUATRO,
  mapa: { entradas: 412, generado: "2026-12-16" },
  ...extra,
});

/** Fuentes cortas (los demás bloques casi vacíos): así llegó en la Oficina el 16/12. */
const fuentesCortas = (): FuentesNucleo => ({
  ordenes: "# Órdenes\n\n1. **Plata:** nada se paga sin OK.",
  dueno: null,
  ahora: null,
  aprendido: [],
  bitacora: [],
  cifras: CUATRO,
  mapa: null,
});

/** El título del bloque de cifras tal como quedó en el texto. */
function tituloDeCifras(texto: string): string {
  const linea = texto.split("\n").find((l) => l.startsWith(`### ${PREFIJO_TITULO_CIFRAS}`));
  assert.ok(linea, "falta el bloque de cifras");
  return linea.slice(4);
}

/** El texto del bloque de cifras (entre su título y el bloque que sigue). */
function bloqueCifras(texto: string): string {
  const inicio = texto.indexOf(`### ${PREFIJO_TITULO_CIFRAS}`);
  assert.ok(inicio >= 0, "falta el bloque de cifras");
  const resto = texto.slice(inicio).split("\n").slice(1);
  const fin = resto.findIndex((l) => l.startsWith("### "));
  return (fin >= 0 ? resto.slice(0, fin) : resto).join("\n").trim();
}

/** Qué cifras nombra un renglón (sin los números), para comparar la estructura entre rubros. */
const estructura = (renglon: string) =>
  renglon
    .replace(/^- [^:]+:\s*/, "")
    .replace(/\((?:[\d.]+|s\/d)\)/g, "()")
    .replace(/[\d.]+|s\/d/g, "#");

const PIEZAS_CON_CIFRAS = PIEZAS.filter((p): p is Pieza => p !== "claude_code");

test("Cifras del Cerebro: los cuatro rubros entran con envíos, captados y citas (Oficina, 16/12)", () => {
  for (const f of [fuentesCortas(), fuentesLlenas()]) {
    const r = armarNucleo(f, { para: "oficina" });
    const cifras = bloqueCifras(r.texto);
    const renglones = cifras.split("\n");
    assert.equal(renglones.length, 4, cifras);
    for (const [i, etiqueta] of ETIQUETAS.entries()) {
      assert.ok(renglones[i].startsWith(`- ${etiqueta}:`), `${etiqueta} no está: ${cifras}`);
      assert.match(renglones[i], /enviados \d/, etiqueta);
      assert.match(renglones[i], /captados \d/, etiqueta);
      assert.match(renglones[i], /citas \d/, etiqueta);
    }
  }
});

test("Cifras del Cerebro: en cada pieza que las lee entran los cuatro rubros con la misma estructura", () => {
  for (const para of PIEZAS_CON_CIFRAS) {
    for (const f of [fuentesCortas(), fuentesLlenas()]) {
      const r = armarNucleo(f, { para });
      assert.ok(r.texto.length <= LIMITE_POR_PIEZA[para], `${para}: ${r.texto.length}`);
      const renglones = bloqueCifras(r.texto).split("\n");
      assert.deepEqual(
        renglones.map((l) => l.slice(2, l.indexOf(":"))),
        ETIQUETAS,
        `${para}: ${renglones.join(" | ")}`,
      );
      const formas = new Set(renglones.map(estructura));
      assert.equal(formas.size, 1, `${para}: formatos distintos entre rubros: ${renglones.join(" | ")}`);
      for (const l of renglones) assert.match(l, /enviados \d.*captados \d.*citas \d/, `${para}: ${l}`);
    }
  }
});

test("Cifras del Cerebro: con lugar de sobra van completas, con la semana anterior", () => {
  const r = armarNucleo(fuentesCortas(), { para: "agente", limite: 20_000 });
  const renglones = bloqueCifras(r.texto).split("\n");
  assert.equal(renglones.length, 4);
  assert.match(renglones[2], /^- 0 km: mensajes enviados 2050 \(1820\) · personas que respondieron 432 \(400\)/);
  assert.match(renglones[3], /chats que piden una persona 2 \(1\)$/);
  assert.equal(r.bloques.find((b) => b.id === "cifras")?.recortado, false);
});

test("Cifras del Cerebro: con un rubro pedido, solo ese (rubros separados)", () => {
  const r = armarNucleo(fuentesLlenas(), { para: "oficina", perfil: "marketing" });
  const renglones = bloqueCifras(r.texto).split("\n");
  assert.equal(renglones.length, 1);
  assert.match(renglones[0], /^- Marketing: .*enviados 1950/);
  assert.doesNotMatch(r.texto, /- (VITA|Coberturas|0 km):/);
});

test("Cifras del Cerebro: Claude Code sigue sin cifras (caché del prompt)", () => {
  const r = armarNucleo(fuentesLlenas(), { para: "claude_code" });
  assert.ok(r.faltan.includes("cifras"));
});

test("Cifras del Cerebro: envíos de cuatro cifras no se tapan como si fueran un teléfono", () => {
  const r = armarNucleo(fuentesCortas(), { para: "chat_claude" });
  const cifras = bloqueCifras(r.texto);
  assert.doesNotMatch(cifras, /•••/);
  assert.match(cifras, /- VITA: [^\n]*enviados 2250/);
  assert.match(cifras, /- Marketing: [^\n]*enviados 1950/);
});

test("Cifras del Cerebro: en la Oficina y la empresa no se cortan Autos y Marketing al final (reproducción del 16/12)", () => {
  // Números de tres cifras: así el tapado no interviene y se ve solo el recorte por largo.
  const chicas = (k: number): CifrasPerfilSemana => ({ enviados: cifra(800 + k, 700), respondieron: cifra(212, 180), captados: cifra(27, 21), citas: cifra(6, 4), derivados: cifra(19, 15), campanas: cifra(3, 2), piden: cifra(2, 1) });
  const f = fuentesLlenas({ cifras: CUATRO.map((c, i) => ({ perfil: c.perfil, cifras: chicas(i) })) });
  for (const para of ["oficina", "empresa"] as const) {
    const cifras = bloqueCifras(armarNucleo(f, { para }).texto);
    assert.match(cifras, /^- 0 km: .*enviados 802.*captados 27.*citas 6/m, `${para}: ${cifras}`);
    assert.match(cifras, /^- Marketing: .*enviados 803.*captados 27.*citas 6/m, `${para}: ${cifras}`);
  }
});

test("cifrasConTope: si no entra ni lo esencial, achica parejo y no deja ningún rubro afuera", () => {
  for (const tope of [40, 120, 200, 330, 600, 2_000]) {
    const { texto, recortado } = cifrasConTope(CUATRO, tope);
    const renglones = texto.split("\n");
    assert.ok(texto.length <= tope, `${tope}: ${texto.length}`);
    assert.equal(renglones.length, 4, `${tope}`);
    for (const l of renglones) assert.ok(l.startsWith("- "), `${tope}: ${l}`);
    if (tope >= 200) for (const [i, e] of ETIQUETAS.entries()) assert.ok(renglones[i].startsWith(`- ${e}:`), `${tope}: ${renglones[i]}`);
    const largos = renglones.map((l) => l.length);
    assert.ok(Math.max(...largos) - Math.min(...largos) <= 30, `${tope}: ${largos.join(",")}`);
    if (tope >= 2_000) assert.equal(recortado, false);
    else assert.equal(recortado, true);
  }
  assert.deepEqual(cifrasConTope([], 500), { texto: "", recortado: false, antes: false });
});

test("Cifras del Cerebro: en la Oficina lo esencial conserva la semana anterior y el título dice lo que hay", () => {
  for (const para of ["oficina", "empresa"] as const) {
    const texto = armarNucleo(fuentesLlenas(), { para }).texto;
    const renglones = bloqueCifras(texto).split("\n");
    for (const l of renglones) assert.match(l, /enviados \d+ \(\d+\) · .*captados \d+ \(\d+\) · .*citas \d+ \(\d+\)/, `${para}: ${l}`);
    assert.equal(tituloDeCifras(texto), TITULO_BLOQUE.cifras);
  }
});

test("Cifras del Cerebro: sin lugar para la semana anterior, el título no promete paréntesis", () => {
  // Tope chico a propósito: solo entra lo esencial sin la semana anterior.
  const { texto, antes } = cifrasConTope(CUATRO, 210);
  assert.equal(antes, false);
  assert.doesNotMatch(texto, /\(/);
  const titulos = new Set<string>();
  for (let limite = 1_500; limite <= 20_000; limite += 250) {
    const r = armarNucleo(fuentesLlenas(), { para: "oficina", limite });
    if (r.faltan.includes("cifras")) continue;
    const cifras = bloqueCifras(r.texto);
    const titulo = tituloDeCifras(r.texto);
    const conParentesis = /\(/.test(cifras);
    assert.equal(titulo, conParentesis ? TITULO_BLOQUE.cifras : TITULO_CIFRAS_SIN_ANTERIOR, `${limite}: ${titulo} | ${cifras}`);
    titulos.add(titulo);
  }
  // Se probaron los dos casos: con y sin la semana anterior.
  assert.deepEqual([...titulos].sort(), [TITULO_BLOQUE.cifras, TITULO_CIFRAS_SIN_ANTERIOR].sort());
});

test("Cifras del Cerebro: un rubro sin semana anterior lleva «(s/d)» y la misma estructura que los otros", () => {
  const sinAnterior: CifrasPerfilSemana = Object.fromEntries(
    Object.entries(semana(20)).map(([k, v]) => [k, { actual: v.actual, anterior: null }]),
  ) as unknown as CifrasPerfilSemana;
  const cifras = CUATRO.map((c) => (c.perfil === "agencia_0km" ? { perfil: c.perfil, cifras: sinAnterior } : c));
  assert.match(lineaCifras("agencia_0km", sinAnterior), /mensajes enviados 2050 \(s\/d\)/);
  for (const tope of [330, 600, 2_000]) {
    const renglones = cifrasConTope(cifras, tope).texto.split("\n");
    assert.equal(new Set(renglones.map(estructura)).size, 1, `${tope}: ${renglones.join(" | ")}`);
    assert.match(renglones[2], /^- 0 km: .*\(s\/d\)/, `${tope}`);
  }
  for (const para of PIEZAS_CON_CIFRAS) {
    const renglones = bloqueCifras(armarNucleo(fuentesLlenas({ cifras }), { para }).texto).split("\n");
    assert.equal(new Set(renglones.map(estructura)).size, 1, `${para}: ${renglones.join(" | ")}`);
  }
});
