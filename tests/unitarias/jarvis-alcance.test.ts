import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ETIQUETA_ALCANCE,
  MAX_BUSQUEDAS_POR_TURNO,
  filtrarAprendidoPorRubro,
  leerAlcance,
  perfilDeHerramienta,
  puedeBuscarEnInternet,
  rubroDelAlcance,
  rubrosDelAlcance,
} from "../../src/lib/jarvis/alcance";
import { RUBRO_IDS } from "../../src/lib/rubros";
import { DECLARACIONES_JARVIS_TODOS } from "../../src/lib/asistente/motor";
import { soloCodigo } from "./soporte/codigo";

test("Jarvis único: los dos alcances se llaman como los ve el dueño", () => {
  assert.equal(ETIQUETA_ALCANCE.perfil, "Este perfil");
  assert.equal(ETIQUETA_ALCANCE.todos, "Los cuatro perfiles");
});

test("alcance: sin alcance vale «Este perfil» (como antes) y exige un perfil válido que coincida con la pantalla", () => {
  assert.deepEqual(leerAlcance({ perfil: "marketing", ruta: "/panel/marketing/chats" }), { ok: true, valor: { tipo: "perfil", perfil: "marketing" } });
  assert.deepEqual(leerAlcance({ alcance: "perfil", perfil: "juridico", ruta: "/inbox" }), { ok: true, valor: { tipo: "perfil", perfil: "juridico" } });
  assert.equal(leerAlcance({ perfil: "otro", ruta: "/" }).ok, false);
  assert.equal(leerAlcance({ ruta: "/" }).ok, false, "sin perfil no se elige Jurídico por defecto");
  const mezcla = leerAlcance({ perfil: "marketing", ruta: "/panel/agencia_0km/chats" });
  assert.equal(mezcla.ok, false, "si la pantalla es de otro perfil, no se mezcla");
  assert.equal(leerAlcance({ alcance: "cualquiera", perfil: "marketing" }).ok, false);
});

test("alcance: «Los cuatro perfiles» no depende del perfil de la pantalla", () => {
  assert.deepEqual(leerAlcance({ alcance: "todos", ruta: "/panel/marketing/chats" }), { ok: true, valor: { tipo: "todos" } });
  assert.deepEqual(rubrosDelAlcance({ tipo: "todos" }).sort(), Object.values(RUBRO_IDS).sort());
  assert.deepEqual(rubrosDelAlcance({ tipo: "perfil", perfil: "coberturas_medicas" }), [RUBRO_IDS.coberturas_medicas]);
  assert.equal(rubroDelAlcance({ tipo: "todos" }), null, "el gasto de los cuatro cuenta para el mes, no para el tope diario de un perfil");
  assert.equal(rubroDelAlcance({ tipo: "perfil", perfil: "marketing" }), RUBRO_IDS.marketing);
});

test("filtro por rubro: desde «Este perfil» una herramienta no puede ir a otro perfil", () => {
  const propio = { tipo: "perfil" as const, perfil: "agencia_0km" as const };
  assert.deepEqual(perfilDeHerramienta(propio, undefined), { ok: true, valor: "agencia_0km" });
  assert.deepEqual(perfilDeHerramienta(propio, "agencia_0km"), { ok: true, valor: "agencia_0km" });
  const otro = perfilDeHerramienta(propio, "juridico");
  assert.equal(otro.ok, false);
  assert.match((otro as any).error, /Los cuatro perfiles/);
});

test("filtro por rubro: en «Los cuatro perfiles» el perfil es obligatorio y válido (nunca se adivina)", () => {
  const todos = { tipo: "todos" as const };
  assert.equal(perfilDeHerramienta(todos, undefined).ok, false);
  assert.equal(perfilDeHerramienta(todos, "").ok, false);
  assert.equal(perfilDeHerramienta(todos, "inventado").ok, false);
  assert.deepEqual(perfilDeHerramienta(todos, "marketing"), { ok: true, valor: "marketing" });
});

test("memoria del cerebro: cada perfil ve lo suyo y lo general; lo archivado nunca", () => {
  const items = [
    { id: "1", rubro_id: null, archivada_at: null },
    { id: "2", rubro_id: RUBRO_IDS.juridico, archivada_at: null },
    { id: "3", rubro_id: RUBRO_IDS.marketing, archivada_at: null },
    { id: "4", rubro_id: RUBRO_IDS.marketing, archivada_at: "2026-12-01T00:00:00Z" },
    { id: "5", rubro_id: null, archivada_at: "2026-12-01T00:00:00Z" },
  ];
  assert.deepEqual(filtrarAprendidoPorRubro(items, RUBRO_IDS.marketing).map((x) => x.id), ["1", "3"]);
  assert.deepEqual(filtrarAprendidoPorRubro(items, RUBRO_IDS.juridico).map((x) => x.id), ["1", "2"]);
  assert.deepEqual(filtrarAprendidoPorRubro(items, RUBRO_IDS.coberturas_medicas).map((x) => x.id), ["1"]);
  assert.deepEqual(filtrarAprendidoPorRubro(items, null).map((x) => x.id), ["1", "2", "3"], "los cuatro: todo lo vigente");
});

test("internet: solo con el gasto libre, con la clave y una vez por turno", () => {
  assert.deepEqual(puedeBuscarEnInternet({ tieneClave: true, estadoPresupuesto: "libre", busquedasEnTurno: 0 }), { puede: true });
  for (const estado of ["aviso", "tope_dia", "tope_mes"] as const) {
    assert.equal(puedeBuscarEnInternet({ tieneClave: true, estadoPresupuesto: estado, busquedasEnTurno: 0 }).puede, false, estado);
  }
  assert.equal(puedeBuscarEnInternet({ tieneClave: false, estadoPresupuesto: "libre", busquedasEnTurno: 0 }).puede, false);
  assert.equal(puedeBuscarEnInternet({ tieneClave: true, estadoPresupuesto: "libre", busquedasEnTurno: MAX_BUSQUEDAS_POR_TURNO }).puede, false);
});

test("internet: la búsqueda chequea el tope compartido antes y registra el gasto después", () => {
  const servidor = readFileSync(join(__dirname, "../../src/lib/jarvis/servidor.ts"), "utf8");
  // El recorte es solo esa función: con el resto del archivo, la llamada de otra función tapaba la que faltara acá.
  const inicio = servidor.indexOf("async function buscarEnInternet");
  const fin = inicio + servidor.slice(inicio).search(/\r?\n\}\r?\n/);
  assert.ok(inicio >= 0 && fin > inicio, "existe buscarEnInternet y se encuentra su cierre");
  const funcion = servidor.slice(inicio, fin);
  const iTope = funcion.indexOf("chequearTopeGemini");
  const iPermiso = funcion.indexOf("puedeBuscarEnInternet");
  const iLlamada = funcion.indexOf("googleSearch");
  const iGasto = funcion.indexOf("registrarGastoJarvis");
  assert.ok(iTope > 0 && iPermiso > iTope && iLlamada > iPermiso && iGasto > iLlamada, "tope → permiso → búsqueda → gasto");
  // El camino bueno tiene que anotar el gasto por su cuenta: con el registro del `catch` solo no alcanza.
  const caminoBueno = funcion.slice(iLlamada, funcion.indexOf("catch (", iLlamada));
  assert.ok(funcion.indexOf("catch (", iLlamada) > iLlamada, "la búsqueda tiene su manejo de errores");
  assert.match(caminoBueno, /registrarGastoJarvis\([^;]*COSTO_BUSQUEDA_GOOGLE_USD/, "la búsqueda que sale bien anota su costo");
});

test("«Los cuatro perfiles»: cada herramienta del panel pide «perfil» y no hay nombres repetidos", () => {
  const nombres = DECLARACIONES_JARVIS_TODOS.map((d: any) => d.name);
  assert.equal(new Set(nombres).size, nombres.length, "sin nombres repetidos");
  for (const n of ["estado_lineas", "dejar_borrador", "proponer_reabrir_con_plantilla", "buscar_chat", "pedir_cambio_de_codigo"]) {
    const d: any = DECLARACIONES_JARVIS_TODOS.find((x: any) => x.name === n);
    assert.ok(d, n);
    assert.ok("perfil" in d.parametersJsonSchema.properties, `${n} lleva perfil`);
  }
  for (const n of ["consultar_cerebro", "buscar_en_internet"]) assert.ok(DECLARACIONES_JARVIS_TODOS.some((x: any) => x.name === n), n);
});

test("el servidor comprueba el alcance: la ruta de Jarvis lee el alcance y repite la comprobación del perfil", () => {
  const ruta = readFileSync(join(__dirname, "../../src/app/api/jarvis/mensaje/route.ts"), "utf8");
  assert.match(ruta, /leerAlcance\(body\)/);
  assert.match(ruta, /requireSession\(request\)/);
  assert.match(soloCodigo(ruta), /await chequearTopeGemini\(/);
  const motor = readFileSync(join(__dirname, "../../src/lib/asistente/motor.ts"), "utf8");
  assert.match(motor, /perfilDeHerramienta\(alcance, a\.perfil\)/, "en «Este perfil» se rechaza otro perfil");
});

test("reabrir con plantilla: siempre pregunta antes de enviar (confirmación reforzada en el servidor)", async () => {
  const { decisionConfirmar, esPropuestaSensible } = await import("../../src/lib/jarvis/seguridad");
  const { faltaParaConfirmar, nivelDeAccion } = await import("../../src/lib/asistente/permisos");
  assert.equal(nivelDeAccion("reabrir_plantilla"), "contacto");
  assert.equal(esPropuestaSensible({ tipo: "reabrir_plantilla" }), true);
  assert.deepEqual(
    { nivel: decisionConfirmar({ tipo: "reabrir_plantilla" }).nivel, extra: decisionConfirmar({ tipo: "reabrir_plantilla" }).extra },
    { nivel: "contacto", extra: "reforzada" }
  );
  assert.equal(faltaParaConfirmar("contacto", {})?.codigo, "envio", "sin marcar que se revisó, no sale");
  assert.equal(faltaParaConfirmar("contacto", { confirmar_envio: true }), null);
  const reabrir = readFileSync(join(__dirname, "../../src/lib/jarvis/reabrir-servidor.ts"), "utf8");
  const desde = reabrir.indexOf("export async function proponerReabrirConPlantilla");
  const hasta = reabrir.indexOf("export async function ejecutarReabrirConPlantilla");
  // Si una de las dos cambia de nombre o de lugar, el recorte queda vacío y «nunca envía» pasaría solo.
  assert.ok(desde >= 0 && hasta > desde, "se encuentran las dos funciones, proponer antes que ejecutar");
  assert.ok(reabrir.slice(hasta).includes("enviarReapertura("), "confirmar sí envía, con el nombre que se busca");
  const proponer = reabrir.slice(desde, hasta);
  assert.ok(!proponer.includes("enviarReapertura("), "proponer nunca envía");
  assert.match(reabrir, /no es de este perfil/, "al confirmar vuelve a comprobar que el chat sea del perfil");
});
