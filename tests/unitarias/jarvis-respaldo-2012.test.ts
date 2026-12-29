/**
 * Jarvis con Claude de respaldo y agente barato (20/12, orden 19): decisión de respaldo, modelo barato y
 * clasificación de tareas sencillas. Sin llamadas reales.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { avisoRespaldo, avisoRespaldoFrenado, causaDeRespaldo, decidirRespaldo, elegirModeloBarato, esTareaSencilla, etiquetaUsoRespaldo, leerPedidoBarato, valorGalletaBarato, type EntradaRespaldo } from "@/lib/jarvis/respaldo";
import { normalizarModelos } from "@/lib/claude/modelos";

test("causaDeRespaldo: 402, 429, 5xx y tiempo agotado sí; un 400 común no", () => {
  assert.equal(causaDeRespaldo({ status: 402, message: "Your prepayment credits are depleted" }), "sin_credito");
  assert.equal(causaDeRespaldo({ status: 429 }), "limite");
  assert.equal(causaDeRespaldo({ status: 503 }), "caida");
  assert.equal(causaDeRespaldo(Object.assign(new Error("Jarvis se quedó sin tiempo (40 s en total)."), { name: "JarvisSinTiempoError" })), "tiempo");
  assert.equal(causaDeRespaldo({ status: 400, message: "invalid argument" }), null);
});

const base: EntradaRespaldo = { causa: "sin_credito", yaEsClaude: false, hayClave: true, tope: { bloquea: false, motivo: "" }, hayGuardado: false, restanteMs: 40_000 };

test("decidirRespaldo: usa Claude si hay clave, tope libre y tiempo", () => {
  assert.deepEqual(decidirRespaldo(base), { usar: true, causa: "sin_credito" });
});

test("decidirRespaldo: sin clave, tope alcanzado o sin medir → no, y el error de hoy sigue", () => {
  assert.equal(decidirRespaldo({ ...base, hayClave: false }).usar, false);
  const t = decidirRespaldo({ ...base, tope: { bloquea: true, motivo: "Tope del mes alcanzado." } });
  assert.deepEqual(t, { usar: false, motivo: "Tope del mes alcanzado." });
  assert.equal(decidirRespaldo({ ...base, tope: null }).usar, false);
});

test("decidirRespaldo: no repite si ya era Claude, si había propuestas guardadas, si no hay causa o no queda tiempo", () => {
  assert.equal(decidirRespaldo({ ...base, yaEsClaude: true }).usar, false);
  assert.equal(decidirRespaldo({ ...base, hayGuardado: true }).usar, false);
  assert.equal(decidirRespaldo({ ...base, causa: null }).usar, false);
  assert.equal(decidirRespaldo({ ...base, restanteMs: 3_000 }).usar, false);
});

test("avisos y etiqueta de uso nombran el respaldo", () => {
  assert.match(avisoRespaldo("sin_credito"), /Claude de respaldo/);
  assert.equal(etiquetaUsoRespaldo("limite"), "respaldo de Gemini (limite)");
});

test("elegirModeloBarato: Haiku si hay; si no, el de menor precio; null con lista vacía", () => {
  const modelos = normalizarModelos([
    { id: "claude-opus-x", display_name: "Claude Opus 5.5", line: "opus", lifecycle: "active" },
    { id: "claude-haiku-5-5", display_name: "Claude Haiku 5.5", line: "haiku", lifecycle: "active" },
    { id: "claude-sonnet-x", display_name: "Claude Sonnet 5.5", line: "sonnet", lifecycle: "active" },
  ]);
  assert.equal(elegirModeloBarato(modelos)?.id, "claude-haiku-5-5");
  assert.equal(elegirModeloBarato(modelos.filter((m) => m.linea !== "haiku"))?.linea, "sonnet");
  assert.equal(elegirModeloBarato([]), null);
});

test("esTareaSencilla: preguntas cortas sí; pedidos de acción, largos, con adjuntos o varias líneas no", () => {
  assert.equal(esTareaSencilla("¿Cuántos captados hay hoy en jurídico?"), true);
  assert.equal(esTareaSencilla("Qué pasó con las citas de mañana"), true);
  assert.equal(esTareaSencilla("Pausá la campaña de autos"), false);
  assert.equal(esTareaSencilla("Armame una campaña con esta base"), false);
  assert.equal(esTareaSencilla("Cambiá el horario del bot"), false);
  assert.equal(esTareaSencilla("¿Cuántos hay?", { adjuntos: 1 }), false);
  assert.equal(esTareaSencilla("hola\ncomo estás"), false);
  assert.equal(esTareaSencilla("a".repeat(161)), false);
  assert.equal(esTareaSencilla("   "), false);
  assert.equal(esTareaSencilla(null), false);
  assert.equal(esTareaSencilla("Explicame por qué bajaron los captados"), false);
});

test("leerPedidoBarato: apagado por defecto; el cuerpo manda sobre la galleta", () => {
  assert.equal(leerPedidoBarato({}, null), false);
  assert.equal(leerPedidoBarato(undefined, "otra=1"), false);
  assert.equal(leerPedidoBarato({ barato: true }, null), true);
  assert.equal(leerPedidoBarato({}, "x=1; ia_barato_jarvis=1"), true);
  assert.equal(leerPedidoBarato({ barato: false }, "ia_barato_jarvis=1"), false);
  assert.equal(leerPedidoBarato({ barato: "si" }, null), false);
  assert.equal(valorGalletaBarato(true), "1");
  assert.equal(valorGalletaBarato(false), "0");
});

test("avisoRespaldoFrenado: con el tope de Claude alcanzado lo dice claro; en otros casos, nada", () => {
  const motivo = "El gasto del mes (US$ 125,00) llegó al presupuesto de US$ 120,00.";
  const a = avisoRespaldoFrenado({ ...base, tope: { bloquea: true, motivo } });
  assert.ok(a && a.includes(motivo) && /no gastar por encima de su tope/.test(a));
  assert.match(avisoRespaldoFrenado({ ...base, tope: { bloquea: true, motivo: "" } }) ?? "", /tope del mes/);
  assert.equal(avisoRespaldoFrenado(base), null);
  assert.equal(avisoRespaldoFrenado({ ...base, causa: null, tope: { bloquea: true, motivo } }), null);
  assert.equal(avisoRespaldoFrenado({ ...base, hayClave: false, tope: { bloquea: true, motivo } }), null);
  assert.equal(avisoRespaldoFrenado({ ...base, yaEsClaude: true, tope: { bloquea: true, motivo } }), null);
});
