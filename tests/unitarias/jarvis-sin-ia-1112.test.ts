/**
 * Jarvis anda mal (11/12): «tiempo agotado» al armar la respuesta y Gemini con 402 (sin crédito).
 * - Sin Gemini, Jarvis contesta igual por reglas con las cifras del panel y una línea que dice por qué.
 * - «Esperan» se cuenta igual que en Hoy (hallazgo de alta gravedad del 06/12).
 * - Cada llamada tiene límite, la charla un presupuesto total y el contexto va liviano.
 * Datos ficticios, sin personas reales.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  JarvisSinTiempoError,
  PLAZOS_JARVIS,
  conLimite,
  fraseParteSinIA,
  lineaParciales,
  textoSinRespuesta,
  planDeHerramientas,
  plazoParaHerramienta,
  SALIDA_HERRAMIENTA_VENCIDA,
  frasesDelPanel,
  historialLiviano,
  lineaEstadoIA,
  motivoDeFalla,
  motivoDePausaLegible,
  plazoParaLlamada,
  respuestaPorReglas,
  salidaLiviana,
  type PanelSinIA,
} from "@/lib/jarvis/sin-ia";
import { cifrasDeEspera, textoResponder } from "@/lib/cifras";
import { anillosDe, armarParte, datosSinLeer, frasesPorReglas, type DatosParte } from "@/lib/jarvis/parte";
import type { PersonaQueEspera } from "@/lib/cifras/esperan";
import { TiempoAgotadoError } from "@/lib/ai-agent/reintento";

const persona = (i: number, motivos: PersonaQueEspera["motivos"]): PersonaQueEspera => ({
  clave: `c:${i}`,
  contactId: String(i),
  conversationId: `conv-${i}`,
  nombre: null,
  desde: null,
  texto: null,
  oportunidadId: null,
  sinRespuesta: false,
  motivos,
});

const panel = (p: Partial<PanelSinIA> = {}): PanelSinIA => ({
  perfil: "Jurídico",
  esperan: 3,
  captadosHoy: 2,
  captadosSinDerivar: 1,
  campanasPausadas: [
    { nombre: "ART Graves", motivo: "Límite diario alcanzado" },
    { nombre: "Despidos", motivo: "Meta 131049: frenó envíos" },
  ],
  ...p,
});

test("sin crédito (402): contesta por reglas con esperan, captados y campañas pausadas con su motivo, y una sola línea de IA", () => {
  const r = respuestaPorReglas([panel()], "sin_credito");
  assert.match(r.texto, /La IA está sin crédito/);
  assert.equal((r.texto.match(/La IA está/g) ?? []).length, 1, "una sola línea sobre la IA");
  assert.match(r.texto, /Responder a 3 personas \(las mismas de Hoy\)/);
  assert.match(r.texto, /Hoy se captaron 2 personas/);
  assert.match(r.texto, /1 captado sin derivar/);
  assert.match(r.texto, /Hay 2 campañas pausadas: «ART Graves» \(llegó al límite diario\); «Despidos» \(un freno viejo por límites de Meta que ya no se usa: se puede reanudar\)/);
  assert.doesNotMatch(r.texto, /131049/, "sin códigos internos");
  assert.equal(r.tarjetas.length, 1);
  const t = r.tarjetas[0];
  assert.equal(t.tipo, "estado");
  assert.deepEqual(t.tipo === "estado" && t.filas.map((f) => [f.etiqueta, f.valor]), [
    ["Esperan respuesta", "3"],
    ["Captados hoy", "2"],
    ["Campañas pausadas", "2"],
  ]);
});

test("tiempo agotado o caída: lo dice en una línea y contesta igual", () => {
  for (const motivo of ["tiempo", "caida"] as const) {
    const r = respuestaPorReglas([panel({ campanasPausadas: [] })], motivo);
    assert.match(r.texto, /La IA está caída/);
    assert.match(r.texto, /No hay campañas pausadas/);
    assert.match(r.texto, /Responder a 3 personas/);
  }
  assert.match(lineaEstadoIA("tope"), /tope de gasto/);
  assert.match(lineaEstadoIA("sin_clave"), /clave/);
  assert.match(fraseParteSinIA("sin_credito"), /sin crédito.*el parte sale con los números del panel, sin IA/);
});

test("sin poder leer: dice que no pudo, nunca «nadie espera» ni cero", () => {
  const f = frasesDelPanel(panel({ esperan: null, captadosHoy: null, campanasPausadas: null }));
  assert.ok(f.some((x) => /No pude leer quiénes esperan/.test(x)));
  assert.ok(!f.some((x) => /Nadie espera/.test(x)));
  assert.ok(f.some((x) => /No pude leer los captados/.test(x)));
  assert.ok(f.some((x) => /No pude leer las campañas/.test(x)));
  const r = respuestaPorReglas([panel({ esperan: null })], "sin_credito");
  const fila = r.tarjetas[0].tipo === "estado" ? r.tarjetas[0].filas[0] : null;
  assert.equal(fila?.valor, "—");
  // Sin ningún panel: lo dice, sin inventar números.
  assert.match(respuestaPorReglas([], "caida").texto, /No pude leer los números del panel/);
  assert.equal(frasesDelPanel(panel({ esperan: 0 }))[0], "Nadie espera respuesta.");
});

test("Los cuatro perfiles: un bloque por perfil, sin sumar cifras de perfiles distintos", () => {
  const r = respuestaPorReglas([panel(), panel({ perfil: "Marketing", esperan: 5, campanasPausadas: [] })], "sin_credito");
  assert.match(r.texto, /Jurídico: Responder a 3 personas/);
  assert.match(r.texto, /Marketing: Responder a 5 personas/);
  assert.doesNotMatch(r.texto, /Responder a 8 personas/);
  assert.equal(r.tarjetas.length, 2);
});

test("esperan: Hoy y Jarvis dan la misma N con la misma lista (parte, respuesta sin IA y herramienta)", () => {
  const lista = [persona(1, ["te_escribio"]), persona(2, ["pidio_persona"]), persona(3, ["te_escribio", "pidio_persona"])];
  // Hoy: cifrasDeEspera(lista) → «Responder a N personas».
  const n = cifrasDeEspera(lista).esperanRespuesta;
  assert.equal(n, 3);
  const enHoy = textoResponder(n!);
  // Jarvis, parte del día: la decisión dice lo mismo que Hoy.
  const datos: DatosParte = { perfil: "Jurídico", hora: 10, dia: "2026-12-11", captadosHoy: 0, captadosAyer: 0, esperandoPersona: n, enConversacion: 7, sinDerivar: 0, tareasParaOk: 0, tareasResueltasHoy: 0, lineasCaidas: 0, nuevosDesdeUltimaVisita: null, diasDesdeUltimaVisita: null };
  assert.equal(armarParte(datos, "/hoy/responder?perfil=juridico").decisiones[0].texto, enHoy);
  // Jarvis sin IA: la misma frase.
  assert.match(respuestaPorReglas([panel({ esperan: n })], "sin_credito").texto, new RegExp(enHoy));
  // Lista sin leer: null en los dos lados (nunca cero).
  assert.equal(cifrasDeEspera(null).esperanRespuesta, null);

  // Y en el servidor las tres vías cuentan con leerQuienesEsperan + cifrasDeEspera (no con requiere_humano).
  const servidor = readFileSync("src/lib/jarvis/servidor.ts", "utf8");
  const usos = servidor.match(/leerQuienesEsperan\(rubroId, (AREAS_DE_PERFIL\[slug\] \?\? \[\]|areas)\)\.then\(\(q\) => cifrasDeEspera\(q\.lista\)\.esperanRespuesta\)/g) ?? [];
  assert.equal(usos.length, 2, "leerDatosParte y leerPanelSinIA");
  assert.doesNotMatch(servidor, /esperandoPersona: metricas\?\.atencion\.requiere_humano/);
  const motor = readFileSync("src/lib/asistente/motor.ts", "utf8");
  assert.match(motor, /esperan_respuesta: esperan/);
  assert.match(motor, /leerQuienesEsperan\(ctx\.rubroId, areas\)/);
});

test("motivo de la falla: 402 es sin crédito; plazo vencido es tiempo; lo demás, caída", () => {
  assert.equal(motivoDeFalla({ status: 402, message: "Payment required" }), "sin_credito");
  assert.equal(motivoDeFalla(new Error("Your prepayment credits are depleted")), "sin_credito");
  assert.equal(motivoDeFalla(new JarvisSinTiempoError("llamada", 15_000)), "tiempo");
  assert.equal(motivoDeFalla(new TiempoAgotadoError(20_000)), "tiempo");
  const abort = new Error("This operation was aborted");
  abort.name = "AbortError";
  assert.equal(motivoDeFalla(abort), "tiempo");
  assert.equal(motivoDeFalla(new Error("503 UNAVAILABLE")), "caida");
  assert.equal(motivoDeFalla(null), "caida");
});

test("límites de tiempo: por llamada, total y nunca una vuelta sin margen", () => {
  const t0 = 1_000_000;
  assert.equal(plazoParaLlamada(t0, t0), PLAZOS_JARVIS.porLlamadaMs);
  assert.equal(plazoParaLlamada(t0, t0 + 30_000), 10_000, "lo que queda del total");
  assert.equal(plazoParaLlamada(t0, t0 + 38_000), 0, "menos de 3 s: no se intenta otra vuelta");
  assert.equal(plazoParaLlamada(t0, t0 + 60_000), 0);
  // El total queda por debajo del máximo de la ruta de mensajes (60 s) con margen para la respuesta sin IA.
  assert.ok(PLAZOS_JARVIS.totalMs + PLAZOS_JARVIS.lecturaMs < 60_000);
  const ruta = readFileSync("src/app/api/jarvis/mensaje/route.ts", "utf8");
  assert.match(ruta, /maxDuration = 60/);
  // Ninguna falla deja a Jarvis sin contestar: cae a la respuesta por reglas.
  assert.match(ruta, /return await sinIA\(motivoDeFalla\(err\), parciales(, avisoSinRespaldo)?\)/);
  const motor = readFileSync("src/lib/asistente/motor.ts", "utf8");
  assert.match(motor, /abortSignal: corte\.signal/);
  assert.match(motor, /plazoParaLlamada\(inicio, Date\.now\(\)\)/);
  assert.match(motor, /await Promise\.all\(llamadas\.map\(correr\)\)/, "herramientas de una vuelta en paralelo");
});

test("conLimite: devuelve el valor a tiempo, o el de reserva si tarda o falla", async () => {
  assert.equal(await conLimite(Promise.resolve(5), 50, 0), 5);
  assert.equal(await conLimite(new Promise<number>((r) => setTimeout(() => r(9), 200)), 20, -1), -1);
  assert.equal(await conLimite(Promise.reject(new Error("x")), 50, 7), 7);
});

test("contexto liviano: últimos 10 mensajes, los viejos recortados y la salida de herramientas sin datos pesados", () => {
  const largo = "a".repeat(5000);
  const mensajes = Array.from({ length: 14 }, (_, i) => ({ rol: (i % 2 === 0 ? "usuario" : "asistente") as "usuario" | "asistente", texto: `${i} ${largo}` }));
  const h = historialLiviano(mensajes);
  assert.equal(h.length, 10);
  assert.ok(h[0].texto.startsWith("4 "));
  assert.ok(h[0].texto.length <= 1201);
  assert.ok(h[9].texto.length <= 4001);
  assert.ok(h[9].texto.length > 1201, "el último pedido va casi entero");

  const salida = salidaLiviana({ filas: Array.from({ length: 100 }, (_, i) => ({ i, nota: "x".repeat(3000) })) });
  const texto = JSON.stringify(salida);
  assert.ok(texto.length <= 8200);
  const chica = salidaLiviana({ ok: true, lista: [1, 2, 3] });
  assert.deepEqual(chica, { ok: true, lista: [1, 2, 3] });
});

test("motivo de pausa en palabras simples", () => {
  assert.equal(motivoDePausaLegible("Límite diario alcanzado"), "llegó al límite diario");
  assert.equal(motivoDePausaLegible(null), "sin motivo anotado");
  assert.equal(motivoDePausaLegible("  "), "sin motivo anotado");
  assert.equal(motivoDePausaLegible("Pausa general del dueño"), "la pausaron a mano");
  assert.equal(motivoDePausaLegible("Otro motivo 1234567"), "Otro motivo");
});

// ---------------------------------------------------------------------------
// Revisión del 11/12
// ---------------------------------------------------------------------------

test("revisión: la búsqueda en internet va en serie y al final; el lugar se reserva antes del primer await", () => {
  assert.deepEqual(planDeHerramientas(["resumen_perfil", "listar_captados"]), { enSerie: false, orden: [0, 1] });
  assert.deepEqual(planDeHerramientas(["buscar_en_internet", "listar_captados", "buscar_chat"]), { enSerie: true, orden: [1, 2, 0] });
  assert.deepEqual(planDeHerramientas(["buscar_en_internet", "buscar_en_internet"]), { enSerie: true, orden: [0, 1] });
  const servidor = readFileSync("src/lib/jarvis/servidor.ts", "utf8");
  const reserva = servidor.indexOf("if (ctx.busquedas) ctx.busquedas.hechas += 1;");
  const primerAwait = servidor.indexOf("await chequearTopeGemini({ rubroId: ctx.rubroGasto ?? null }");
  assert.ok(reserva > 0 && primerAwait > reserva, "hechas se incrementa antes del await");
  const motor = readFileSync("src/lib/asistente/motor.ts", "utf8");
  assert.match(motor, /if \(plan\.enSerie\) \{\s*for \(const k of plan\.orden\) salidas\[k\] = await correr\(llamadas\[k\]\);/);
});

test("revisión: cada herramienta tiene como límite lo que queda del total y, si vence, «tardó demasiado»", async () => {
  const t0 = 1_000_000;
  assert.equal(plazoParaHerramienta(t0, t0), PLAZOS_JARVIS.totalMs);
  assert.equal(plazoParaHerramienta(t0, t0 + 39_500), 0, "menos de 1 s: no se corre");
  assert.deepEqual(SALIDA_HERRAMIENTA_VENCIDA, { error: "tardó demasiado" });
  const VENCIDA = Symbol("v");
  const r = await conLimite(new Promise((res) => setTimeout(() => res({ ok: true }), 200)), 20, VENCIDA);
  assert.equal(r, VENCIDA);
  const motor = readFileSync("src/lib/asistente/motor.ts", "utf8");
  assert.match(motor, /salida === VENCIDA \? \{ \.\.\.SALIDA_HERRAMIENTA_VENCIDA \}/);
});

test("revisión: el preámbulo de una vuelta con herramientas no es la respuesta; lo guardado antes del corte se informa", () => {
  const motor = readFileSync("src/lib/asistente/motor.ts", "utf8");
  // Solo la vuelta final (sin herramientas) devuelve texto; al agotar las vueltas no se devuelve un preámbulo.
  assert.match(motor, /if \(llamadas\.length === 0\) return partes\.filter/);
  assert.doesNotMatch(motor, /texto = partes\.filter\(\(p\) => typeof p\.text === "string"\)/);
  assert.match(motor, /Object\.assign\(err, \{ parcialesJarvis: parciales \}\)/);
  const ruta = readFileSync("src/app/api/jarvis/mensaje/route.ts", "utf8");
  assert.match(ruta, /propuestas: parciales\?\.propuestas \?\? \[\]/);
  assert.match(ruta, /borradores: parciales\?\.borradores \?\? \[\]/);

  assert.equal(lineaParciales(null), "");
  assert.equal(lineaParciales({ propuestas: 0, borradores: 0 }), "");
  assert.match(lineaParciales({ propuestas: 2, borradores: 0 }), /quedaron 2 propuestas guardadas/);
  assert.match(lineaParciales({ propuestas: 1, borradores: 1 }), /quedó 1 propuesta guardada y quedó 1 borrador listo/);
  // 24/12: un pedido de código ya escrito en la Bandeja también cuenta, así el respaldo no lo carga dos veces.
  assert.match(lineaParciales({ propuestas: 0, borradores: 0, pedidos: 1 }), /quedó 1 pedido esperando tu permiso/);
  assert.match(motor, /borradores\.length > 0 \|\| pedidos > 0/);
  assert.match(motor, /n === "pedir_cambio_de_codigo" && r\.pedido\) pedidos \+= 1/);
  // 24/12: sin texto del modelo no se dice «Listo.».
  assert.match(textoSinRespuesta({ propuestas: 0, borradores: 0 }), /no cambié nada/);
  assert.match(textoSinRespuesta({ propuestas: 1, borradores: 0 }), /quedó 1 propuesta guardada/);
  assert.doesNotMatch(motor, /texto \|\| "Listo\."/);
  const r = respuestaPorReglas([panel()], "tiempo", { propuestas: 3, borradores: 0 });
  assert.match(r.texto, /La IA está caída o tardó demasiado.*quedaron 3 propuestas guardadas/);
  assert.match(respuestaPorReglas([], "tiempo", { propuestas: 1, borradores: 0 }).texto, /quedó 1 propuesta guardada/);
});

test("revisión: el parte dice «no pude leer X» y nunca cuenta como cero lo que no leyó", () => {
  const base: DatosParte = { perfil: "Jurídico", hora: 10, dia: "2026-12-11", captadosHoy: 0, captadosAyer: 0, esperandoPersona: 0, enConversacion: 0, sinDerivar: 0, tareasParaOk: 0, tareasResueltasHoy: 0, lineasCaidas: 0, nuevosDesdeUltimaVisita: null, diasDesdeUltimaVisita: null };
  assert.deepEqual(datosSinLeer(base), []);
  assert.ok(frasesPorReglas(base).includes("Está todo al día."));
  const sinLeer = { ...base, captadosHoy: null, tareasParaOk: null };
  assert.deepEqual(datosSinLeer(sinLeer), ["los captados de hoy", "las tareas para tu OK"]);
  const f = frasesPorReglas(sinLeer);
  assert.ok(f.some((x) => /No pude leer los captados de hoy ni las tareas para tu OK/.test(x)), f.join(" | "));
  assert.ok(!f.some((x) => /todo al día|Todavía no hay captados/.test(x)));
  const anillos = anillosDe(sinLeer);
  assert.equal(anillos.find((a) => a.clave === "captados")?.valor, null);
  assert.equal(anillos.find((a) => a.clave === "tareas")?.valor, null);
  // El servidor deja null (no 0) y el conteo mira el error de la respuesta.
  const servidor = readFileSync("src/lib/jarvis/servidor.ts", "utf8");
  const parte = servidor.slice(servidor.indexOf("export async function leerDatosParte"), servidor.indexOf("export async function leerPanelSinIA"));
  assert.match(parte, /if \(r\.error\) throw new Error\("conteo"\)/);
  assert.doesNotMatch(parte, /, 0, "/, "ningún dato cae a 0 si falla");
  assert.match(parte, /enConversacion: metricas \? metricas\.captacion\.en_conversacion : null/);
  assert.match(parte, /tareasParaOk: pend \? pend\.visibles\.length : null/);
});
