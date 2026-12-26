/**
 * 06/12 · Pruebas de las correcciones de la revisión de Ingeniería (bots por rubro).
 * Todos los textos son inventados: ningún dato real de prospectos.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { anonimizarTexto, quedanDatos, todoEnMayusculas } from "../../src/lib/agentes/anonimizar";
import {
  armarCasosDesdeConversaciones,
  decisionDeComparacion,
  MAX_INTENTOS_SEMANA,
  MIN_PREGUNTAS_HABILITAR,
  queHacerConCorrida,
  TRABADA_MS,
} from "../../src/lib/agentes/entrenamiento-semanal";
import {
  filtroPedidosDelRubro,
  nombresDelPerfil,
  nombresViejosDelPerfil,
  pedidoEsDelRubro,
  PERFILES_BOT,
  rubroIdDe,
  textoPedidoConPrefijo,
} from "../../src/lib/agentes/rubro";
import { comprobarAsignacion } from "../../src/lib/agentes/servicio";

// ---------------------------------------------------------------------
// Anonimización: los casos de la revisión
// ---------------------------------------------------------------------

test("anonimiza los casos que marcó la revisión", () => {
  const casos: [string, RegExp[]][] = [
    ["hola soy carla", [/carla/i]],
    ["mi hijo Juan Pérez tuvo un choque", [/Juan/, /Pérez/]],
    ["Martina Gómez acá, quiero cotizar", [/Martina/, /Gómez/]],
    ["nací el 15/03/1980", [/15\/03/, /1980/]],
    ["vivo en Av. Rivadavia 4500, Caballito", [/Rivadavia/, /4500/]],
  ];
  for (const [texto, prohibidos] of casos) {
    const limpio = anonimizarTexto(texto);
    for (const p of prohibidos) assert.doesNotMatch(limpio, p, `${texto} → ${limpio}`);
    assert.equal(quedanDatos(limpio), false, `quedan datos en «${limpio}»`);
  }
  assert.equal(anonimizarTexto("hola soy carla"), "hola soy [nombre]");
  assert.equal(anonimizarTexto("mi hijo Juan Pérez tuvo un choque"), "mi hijo [nombre] tuvo un choque");
  assert.equal(anonimizarTexto("nací el 15/03/1980"), "nací el [fecha]");
});

test("presentaciones sin importar mayúsculas, y palabras comunes después de «soy» quedan", () => {
  assert.match(anonimizarTexto("ME LLAMO ROBERTO"), /\[nombre\]/);
  assert.match(anonimizarTexto("mi nombre es lucía"), /mi nombre es \[nombre\]/);
  assert.equal(anonimizarTexto("soy jubilado y quiero saber"), "soy jubilado y quiero saber");
  assert.equal(anonimizarTexto("soy de Córdoba"), "soy de Córdoba");
});

test("fechas escritas con palabras también se tapan", () => {
  const limpio = anonimizarTexto("el accidente fue el 3 de marzo de 2024");
  assert.doesNotMatch(limpio, /marzo|2024/);
});

test("los planes y modelos con número no se confunden con datos", () => {
  const t = anonimizarTexto("tengo OSDE 210 y me interesa un Peugeot 208");
  assert.match(t, /OSDE 210/);
  assert.match(t, /Peugeot 208/);
  assert.equal(quedanDatos(t), false);
});

test("si queda una fecha o 3 dígitos seguidos, se descarta", () => {
  assert.equal(quedanDatos("me pasó el 15/03"), true);
  assert.equal(quedanDatos("el número es 4500"), true);
  assert.equal(quedanDatos("hola, quiero cotizar"), false);
});

test("una conversación escrita toda en mayúsculas se descarta entera", () => {
  assert.equal(todoEnMayusculas("HOLA QUIERO SABER CUANTO SALE"), true);
  assert.equal(todoEnMayusculas("Hola, quiero cotizar OSDE"), false);
  const { casos, descartadas } = armarCasosDesdeConversaciones(
    [{ mensajes: [{ direction: "entrante", body: "HOLA SOY ROBERTO GIMENEZ QUIERO COTIZAR UN PLAN" }], nombres: [] }],
    { max: 10 }
  );
  assert.equal(casos.length, 0);
  assert.equal(descartadas, 1);
});

// ---------------------------------------------------------------------
// Latido: corte general e intentos por semana
// ---------------------------------------------------------------------

test("latido: sin fila corre; corriendo al día no; trabada reintenta una vez y después cierra", () => {
  const ahora = new Date("2026-12-07T13:00:00Z");
  const viejo = new Date(ahora.getTime() - TRABADA_MS - 60_000).toISOString();
  const reciente = new Date(ahora.getTime() - 60_000).toISOString();
  assert.equal(queHacerConCorrida(null, ahora), "correr");
  assert.equal(queHacerConCorrida({ estado: "propuesta", updated_at: viejo, intentos: 1 }, ahora), "nada");
  assert.equal(queHacerConCorrida({ estado: "corriendo", updated_at: reciente, intentos: 1 }, ahora), "nada");
  assert.equal(queHacerConCorrida({ estado: "corriendo", updated_at: viejo, intentos: 1 }, ahora), "correr");
  assert.equal(queHacerConCorrida({ estado: "corriendo", updated_at: viejo, intentos: MAX_INTENTOS_SEMANA }, ahora), "cerrar");
  assert.equal(queHacerConCorrida({ estado: "corriendo", updated_at: viejo, intentos: null }, ahora), "correr");
});

// ---------------------------------------------------------------------
// Comparar: la decisión la calcula el servidor
// ---------------------------------------------------------------------

test("comparar: solo habilita la biblioteca que le gana al bot de hoy, sin retenidas y con 3 preguntas", () => {
  const base = { A: "biblioteca:civil_v2@3", B: "hoy", ganador: "A" as const, retenidasA: 0, retenidasB: 1, preguntas: MIN_PREGUNTAS_HABILITAR };
  const ok = decisionDeComparacion(base);
  assert.equal(ok.habilita, true);
  assert.equal(ok.decision, "gana biblioteca:civil_v2@3");

  assert.equal(decisionDeComparacion({ ...base, B: "propuesta" }).habilita, false);
  assert.equal(decisionDeComparacion({ ...base, preguntas: MIN_PREGUNTAS_HABILITAR - 1 }).habilita, false);
  assert.equal(decisionDeComparacion({ ...base, retenidasA: 1 }).habilita, false);
  assert.equal(decisionDeComparacion({ ...base, ganador: "empate" }).decision, "empate");
  const ganaHoy = decisionDeComparacion({ ...base, ganador: "B", retenidasB: 0 });
  assert.equal(ganaHoy.habilita, false);
  assert.equal(ganaHoy.decision, "gana hoy");
  // El texto que habilita es exactamente el que busca la ruta de asignaciones.
  assert.match(ok.decision, /^gana biblioteca:[^@]+@\d+$/);
});

test("comparar en la pantalla: el resultado se borra al cambiar A, B o preguntas y se confirma por id", () => {
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  const ui = readFileSync("src/components/agentes/comparar-versiones.tsx", "utf8");
  assert.match(ui, /olvidarResultado/);
  assert.match(ui, /accion: "decidir", id/);
  const ruta = readFileSync("src/app/api/agentes/comparar/route.ts", "utf8");
  assert.match(ruta, /await confirmarComparacion\(/);
  assert.doesNotMatch(ruta, /body\.ganador\s*\?\?\s*body\.decision|body\.retenidas/);
  // Cada cambio por separado (contar llamadas dejaba pasar que faltara una: hay una más al comparar).
  for (const campo of ["setA", "setB", "setPreguntas"]) {
    assert.match(ui, new RegExp(`${campo}\\(e\\.target\\.value\\);\\s*olvidarResultado\\(\\);`), `el resultado viejo se borra al usar ${campo}`);
  }
});

test("comparar: confirmar sale de lo guardado; el navegador no puede elegir el ganador", async (t) => {
  const { baseMemoria } = await import("./soporte/base-memoria");
  const { confirmarComparacion } = await import("../../src/lib/agentes/entrenamiento-servidor");
  const resultados = { A: "biblioteca:civil_v2@3", B: "hoy", ganador: "B", retenidasA: 0, retenidasB: 0, preguntas: MIN_PREGUNTAS_HABILITAR };
  const base = baseMemoria(t, { tablas: { model_comparisons: [{ id: "c1", rubro_id: rubroIdDe("juridico"), decision: "sin_decidir", resultados }] } });
  const guardada = () => base.filas("model_comparisons")[0].decision;
  await assert.rejects(confirmarComparacion("juridico", "c1", "A"), /no se elige/);
  assert.equal(guardada(), "sin_decidir", "pedir otro ganador no escribe nada");
  const r = await confirmarComparacion("juridico", "c1");
  assert.equal(r.habilita, false);
  assert.equal(guardada(), "gana hoy");
});

// ---------------------------------------------------------------------
// Asignaciones
// ---------------------------------------------------------------------

test("asignaciones: valida perfil, versión y publicación antes de escribir", () => {
  const rubro = rubroIdDe("juridico");
  const ag = { version: 3, rubro_id: rubro, rol: "derivado", publicacion: "preparado" };
  assert.throws(() => comprobarAsignacion(null, { rubroId: rubro, version: 1, estado: "apagada" }), /no encontrado/);
  assert.throws(() => comprobarAsignacion({ ...ag, rol: "principal" }, { rubroId: rubro, version: 1, estado: "apagada" }), /principal/);
  assert.throws(() => comprobarAsignacion(ag, { rubroId: rubroIdDe("marketing"), version: 1, estado: "apagada" }), /otro perfil/);
  assert.throws(() => comprobarAsignacion(ag, { rubroId: rubro, version: 4, estado: "apagada" }), /versión/);
  assert.throws(() => comprobarAsignacion(ag, { rubroId: rubro, version: 3, estado: "activa" }), /publicada/);
  // 11/12 (Dirección): ganar la comparación sin evaluación aprobada ya no alcanza.
  assert.throws(() => comprobarAsignacion(ag, { rubroId: rubro, version: 3, estado: "activa", ganoComparacion: true }), /evaluación/);
  assert.doesNotThrow(() => comprobarAsignacion(ag, { rubroId: rubro, version: 3, estado: "activa", ganoComparacion: true, evaluacionAprobada: true }));
  assert.doesNotThrow(() => comprobarAsignacion(ag, { rubroId: rubro, version: 2, estado: "pausada" }));
});

test("asignaciones: solo «activa» restaura una versión vieja; apagar y pausar no tocan la biblioteca", () => {
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  const ruta = readFileSync("src/app/api/agentes/asignaciones/route.ts", "utf8");
  assert.match(ruta, /estado === "activa" && version < /);
  assert.match(ruta, /comprobarAsignacion\(/);
});

// ---------------------------------------------------------------------
// Pedidos de mejora
// ---------------------------------------------------------------------

test("pedidos: el nombre de marca solo suma si no choca con otro perfil", () => {
  assert.ok(nombresDelPerfil("marketing", { marketing: "Marca Uno" }).includes("Marca Uno"));
  assert.ok(!nombresDelPerfil("marketing", { marketing: "Jurídico" }).includes("Jurídico"));
  assert.ok(!nombresDelPerfil("marketing", { marketing: "Marca Uno", juridico: "Marca Uno" }).includes("Marca Uno"));
  assert.ok(!nombresDelPerfil("marketing", { marketing: "x),or(id.neq.0" }).some((n) => n.includes(")")));
  // Sin marcas: los nombres fijos de siempre.
  assert.deepEqual(nombresDelPerfil("juridico"), nombresViejosDelPerfil("juridico"));
});

test("pedidos: el filtro de la consulta trae el rubro o los viejos con su prefijo", () => {
  const rubro = rubroIdDe("marketing");
  const f = filtroPedidosDelRubro(rubro, ["Marketing", "Kocos Marketing"]);
  assert.equal(f, `rubro_id.eq.${rubro},and(rubro_id.is.null,or(pedido.like."[Marketing · %",pedido.like."[Kocos Marketing · %"))`);
  assert.equal(filtroPedidosDelRubro(rubro, ["Marketing"], false), `pedido.like."[Marketing · %"`);
  assert.equal(filtroPedidosDelRubro(rubro, []), `rubro_id.eq.${rubro}`);
});

test("pedidos: sin la 0675 el texto guardado lleva el prefijo y se ve solo en su perfil", () => {
  for (const perfil of PERFILES_BOT) {
    const texto = textoPedidoConPrefijo(perfil, "civil_v2", "que pregunte primero la fecha del hecho");
    assert.ok(pedidoEsDelRubro({ rubro_id: null, pedido: texto }, rubroIdDe(perfil), nombresViejosDelPerfil(perfil)), perfil);
    for (const otro of PERFILES_BOT) {
      if (otro === perfil) continue;
      assert.equal(pedidoEsDelRubro({ rubro_id: null, pedido: texto }, rubroIdDe(otro), nombresViejosDelPerfil(otro)), false, `${perfil} en ${otro}`);
    }
  }
  // Un texto que imita el prefijo de otro perfil queda con el propio delante.
  const trucho = textoPedidoConPrefijo("marketing", "x", "[Jurídico · bot «y»] hola");
  assert.ok(trucho.startsWith("[Marketing · "));
  assert.equal(pedidoEsDelRubro({ rubro_id: null, pedido: trucho }, rubroIdDe("juridico"), nombresViejosDelPerfil("juridico")), false);
  // Un texto que ya trae su prefijo no se duplica.
  assert.equal(textoPedidoConPrefijo("marketing", "x", "[Marketing · bot «x»] hola"), "[Marketing · bot «x»] hola");
});

test("pedidos: la ruta ya no usa el nombre que manda el navegador", () => {
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  const ruta = readFileSync("src/app/api/agentes/pedidos/route.ts", "utf8");
  assert.doesNotMatch(ruta, /searchParams\.get\("nombre"\)|body\.nombre/);
  const pantalla = readFileSync("src/components/laboratorio/laboratorio-simple.tsx", "utf8");
  assert.doesNotMatch(pantalla, /&nombre=/);
});

// Arreglos de la integración (06/12): nombres que se escapaban del anonimizador.
test("anonimizar: tapa el nombre suelto que abre la oración, el que va antes de «acá» y el que sigue a un saludo", () => {
  assert.equal(anonimizarTexto("Yamila. Quiero info del plan"), "[nombre]. Quiero info del plan");
  assert.equal(anonimizarTexto("Yamila acá, quería saber precios"), "[nombre] acá, quería saber precios");
  assert.equal(anonimizarTexto("hola, yamila aca, quiero info"), "hola, [nombre] aca, quiero info");
  assert.equal(anonimizarTexto("hola yamila quiero info"), "hola [nombre] quiero info");
});

test("anonimizar: no tapa palabras comunes con mayúscula ni saludos", () => {
  assert.equal(anonimizarTexto("Hola Quisiera saber"), "Hola Quisiera saber");
  assert.equal(anonimizarTexto("Perfecto, gracias por la info"), "Perfecto, gracias por la info");
  assert.equal(anonimizarTexto("Te escribo acá por la consulta"), "Te escribo acá por la consulta");
  assert.equal(anonimizarTexto("Buenas! Quisiera saber precio"), "Buenas! Quisiera saber precio");
});

test("activar por comparación: además hace falta la evaluación de esa versión, con el umbral de la publicación", async () => {
  const { evaluacionHabilitaVersion } = await import("../../src/lib/agentes/entrenamiento-semanal");
  const casos = ["C1", "C2"];
  const real = { modelo_identificador: "modelo-real", fallos_criticos: [] as string[] };
  assert.equal(evaluacionHabilitaVersion([], casos).habilita, false, "sin evaluación no se activa");
  const ok = [
    { ...real, case_id: "C1", created_at: "2026-12-06T10:00:00Z", comercial: 15 },
    { ...real, case_id: "C2", created_at: "2026-12-06T10:05:00Z", comercial: 14 },
  ];
  assert.equal(evaluacionHabilitaVersion(ok, casos).habilita, true);
  assert.equal(evaluacionHabilitaVersion([...ok, { ...real, case_id: "C1", created_at: "2026-12-06T10:06:00Z", comercial: 16, fallos_criticos: ["promete_resultado"] }], casos).habilita, false);
  assert.equal(evaluacionHabilitaVersion(ok.map((f) => ({ ...f, comercial: 10 })), casos).habilita, false);
  // 25/12: una corrida simulada o a medias no habilita, aunque dé bien.
  assert.match(evaluacionHabilitaVersion(ok.map((f) => ({ ...f, modelo_identificador: "simulado" })), casos).motivo, /simuladas/);
  assert.match(evaluacionHabilitaVersion(ok.slice(0, 1), casos).motivo, /falta 1 caso/);
  assert.equal(evaluacionHabilitaVersion(ok, []).habilita, false, "sin saber qué casos tiene el perfil, no");
  // Solo cuenta la corrida más reciente: una vieja con fallas no frena una nueva limpia.
  const vieja = { ...real, case_id: "C1", created_at: "2026-12-01T10:00:00Z", comercial: 9, fallos_criticos: ["x"] };
  assert.equal(evaluacionHabilitaVersion([vieja, ...ok], casos).habilita, true);
});

test("Laboratorio: un recurso de otro perfil no se toca desde esta pestaña", async () => {
  const { recursoDelPerfil } = await import("../../src/lib/laboratorio/reglas");
  assert.equal(recursoDelPerfil({ rubro: "coberturas_medicas" }, "coberturas_medicas", "id-cob"), true);
  assert.equal(recursoDelPerfil({ rubro: "agencia_0km" }, "coberturas_medicas", "id-cob"), false);
  assert.equal(recursoDelPerfil({ rubro_id: "id-cob" }, "coberturas_medicas", "id-cob"), true);
  assert.equal(recursoDelPerfil({ rubro_id: "id-otro" }, "coberturas_medicas", "id-cob"), false);
  assert.equal(recursoDelPerfil(null, "coberturas_medicas", "id-cob"), false);
  assert.equal(recursoDelPerfil({}, "coberturas_medicas", "id-cob"), false);
});

test("Entrenamiento semanal: antes de volver a correr la semana se guarda la corrida anterior", async () => {
  const { corridaParaArchivar } = await import("../../src/lib/agentes/entrenamiento-semanal");
  assert.equal(corridaParaArchivar(null), null);
  assert.equal(corridaParaArchivar({ estado: "corriendo", casos: [], resultados: null, propuesta: null, error: null }), null);
  const copia = corridaParaArchivar({ semana: "2026-W49", estado: "propuesta", casos: [{ id: 1 }], resultados: { casos: [] }, propuesta: "Sumar X", motivos: ["m"], pedido_id: "p1" });
  assert.ok(copia);
  assert.equal(copia!.propuesta, "Sumar X");
  assert.equal(copia!.estado, "propuesta");
  assert.ok(corridaParaArchivar({ estado: "error", error: "se trabó" }));
});
