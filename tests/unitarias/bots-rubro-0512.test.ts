import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agenteVisibleEnPerfil,
  areaPrincipal,
  areasDelPerfil,
  casosDelPerfil,
  clavesDelRubro,
  enlaceBotIa,
  filasDeClaves,
  filasDelRubro,
  pedidoEsDelRubro,
  perfilDeRubroId,
  perfilValido,
  puedeTocarAgente,
} from "../../src/lib/agentes/rubro";
import {
  anonimizarTexto,
  armarCasosDesdeConversaciones,
  armarPropuesta,
  compararResumenes,
  instruccionesConPropuesta,
  quedanDatos,
  resumirCaso,
  semanaIso,
  textoPedidoSemanal,
  tocaCorrer,
} from "../../src/lib/agentes/entrenamiento-semanal";
import { revisarRol } from "../../src/lib/laboratorio/calidad-rol";
import { sumarVersiones } from "../../src/lib/laboratorio/vista-simple";
import { CASOS } from "../../src/lib/agentes/casos";
import { RUBRO_IDS } from "../../src/lib/rubros";

const J = RUBRO_IDS.juridico;
const C = RUBRO_IDS.coberturas_medicas;

// ---------------------------------------------------------------- filtro por rubro

test("perfil válido: solo los cuatro slugs", () => {
  assert.equal(perfilValido("juridico"), "juridico");
  assert.equal(perfilValido("marketing"), "marketing");
  assert.equal(perfilValido("Jurídico"), null);
  assert.equal(perfilValido(RUBRO_IDS.marketing), null);
  assert.equal(perfilValido(undefined), null);
  assert.equal(perfilDeRubroId(C), "coberturas_medicas");
  assert.equal(perfilDeRubroId("otro"), null);
});

test("Jurídico responde en civil (Penal unificado) y conserva penal para leer datos viejos", () => {
  assert.equal(areaPrincipal("juridico"), "civil");
  assert.deepEqual(areasDelPerfil("juridico"), ["civil", "penal"]);
  assert.deepEqual(areasDelPerfil("agencia_0km"), ["agencia_0km"]);
});

test("un perfil ve sus derivados y el principal, y toca solo sus derivados", () => {
  const principal = { clave: "principal", rol: "principal", rubro_id: null };
  const propio = { clave: "juridico_v1", rol: "derivado", rubro_id: J };
  const ajeno = { clave: "coberturas_v1", rol: "derivado", rubro_id: C };
  assert.ok(agenteVisibleEnPerfil(principal, J));
  assert.ok(agenteVisibleEnPerfil(propio, J));
  assert.ok(!agenteVisibleEnPerfil(ajeno, J));
  assert.ok(!puedeTocarAgente(principal, J), "el principal no se toca desde un perfil");
  assert.ok(puedeTocarAgente(propio, J));
  assert.ok(!puedeTocarAgente(ajeno, J), "otro rubro nunca");
  assert.ok(!puedeTocarAgente(null, J));
  assert.deepEqual([...clavesDelRubro([principal, propio, ajeno], J)], ["juridico_v1"]);
});

test("corridas, resultados y filas con rubro se filtran por el rubro", () => {
  const claves = new Set(["juridico_v1"]);
  const filas = [{ agente_clave: "juridico_v1", id: 1 }, { agente_clave: "coberturas_v1", id: 2 }, { agente_clave: "principal", id: 3 }];
  assert.deepEqual(filasDeClaves(filas, claves).map((f) => f.id), [1]);
  const conRubro = [{ rubro_id: J, id: "a" }, { rubro_id: C, id: "b" }, { rubro_id: null, id: "c" }];
  assert.deepEqual(filasDelRubro(conRubro, J).map((f) => f.id), ["a"]);
});

test("los casos de control se reparten por perfil sin mezclarse", () => {
  const total = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"].reduce((n, p) => n + casosDelPerfil(CASOS, p as any).length, 0);
  assert.equal(total, CASOS.length);
  for (const c of casosDelPerfil(CASOS, "marketing")) assert.equal(c.rubro, "marketing");
});

test("pedidos de mejora: rubro_id manda; los viejos se reconocen por el prefijo", () => {
  assert.ok(pedidoEsDelRubro({ rubro_id: J, pedido: "[Coberturas médicas · x] y" }, J, ["Jurídico"]), "rubro_id manda sobre el texto");
  assert.ok(!pedidoEsDelRubro({ rubro_id: C, pedido: "[Jurídico · rol «A»] y" }, J, ["Jurídico"]));
  assert.ok(pedidoEsDelRubro({ rubro_id: null, pedido: "[Jurídico · rol «A»] y" }, J, ["Jurídico"]));
  assert.ok(!pedidoEsDelRubro({ rubro_id: null, pedido: "[Marketing · rol «A»] y" }, J, ["Jurídico"]));
  assert.ok(!pedidoEsDelRubro({ rubro_id: null, pedido: "sin prefijo" }, J, ["Jurídico"]));
});

// ---------------------------------------------------------------- anonimización

test("anonimiza correos, enlaces, teléfonos, documentos, patentes y números largos", () => {
  const t = anonimizarTexto("Escribime a ana.perez@correo.com o al 11 5555-4321, DNI 30.123.456, CUIT 20-30123456-7, patente AB123CD, ver www.sitio.com y @ana_p, legajo 1234567");
  assert.ok(!/ana\.perez|5555|30\.123|30123456|AB123CD|sitio|ana_p|1234567/.test(t), t);
  assert.ok(t.includes("[correo]") && t.includes("[teléfono]") && t.includes("[documento]") && t.includes("[patente]"));
  assert.ok(!quedanDatos(t));
});

test("tapa nombres conocidos y las presentaciones, pero no palabras comunes", () => {
  const t = anonimizarTexto("Hola, me llamo Ana Pérez y mi hermano Rodrigo también consulta", ["Rodrigo Gómez"]);
  assert.ok(!/Ana|Pérez|Rodrigo/.test(t), t);
  const s = anonimizarTexto("Soy Carla, soy jubilado y quiero info");
  assert.ok(!/Carla/.test(s), s);
  assert.ok(/soy jubilado/.test(s), "«soy jubilado» no es un nombre");
});

test("los casos semanales salen anonimizados, sin repetidos y sin ids reales", () => {
  const { casos, descartadas } = armarCasosDesdeConversaciones([
    { nombres: ["Lucía Fernández"], mensajes: [{ direction: "entrante", body: "Hola, soy Lucía, me despidieron sin causa" }, { direction: "saliente", body: "Hola Lucía" }, { direction: "entrante", body: "Mi cel es 11 4444 3333" }] },
    { nombres: [], mensajes: [{ direction: "entrante", body: "hola info" }] },
    { nombres: [], mensajes: [{ direction: "entrante", body: "Hola, info!" }] },
    { nombres: [], mensajes: [{ direction: "saliente", body: "solo el bot habló" }] },
  ]);
  assert.equal(casos.length, 2);
  assert.equal(descartadas, 2);
  assert.deepEqual(casos.map((c) => c.id), ["S1", "S2"]);
  assert.deepEqual(casos.map((c) => c.mensajes.length), [2, 1], "sin mensajes, lo de abajo no comprobaría nada");
  for (const c of casos) for (const m of c.mensajes) {
    assert.ok(!/Lucía|4444|3333/.test(m), m);
    assert.ok(!quedanDatos(m));
  }
});

test("un mensaje que conserva un dato descarta la conversación entera", () => {
  const { casos, descartadas } = armarCasosDesdeConversaciones([{ nombres: [], mensajes: [{ direction: "entrante", body: "mi usuario es juan@" }] }]);
  assert.equal(casos.length, 0);
  assert.equal(descartadas, 1);
});

test("respeta el máximo de casos por semana", () => {
  const conv = Array.from({ length: 20 }, (_, i) => ({ nombres: [], mensajes: [{ direction: "entrante", body: `consulta distinta ${"x".repeat(i + 1)}` }] }));
  assert.equal(armarCasosDesdeConversaciones(conv, { max: 6 }).casos.length, 6);
});

// ---------------------------------------------------------------- cuándo corre

test("semana ISO y momento de correr (lunes, desde las 9 de Argentina, cada 10 minutos)", () => {
  assert.equal(semanaIso(new Date("2026-12-07T12:00:00Z")), "2026-W50");
  assert.equal(semanaIso(new Date("2026-01-01T12:00:00Z")), "2026-W01");
  assert.equal(semanaIso(new Date("2027-01-03T12:00:00Z")), "2026-W53");
  assert.ok(tocaCorrer(new Date("2026-12-07T12:17:00Z"), 4));
  assert.ok(!tocaCorrer(new Date("2026-12-07T12:17:00Z"), 0), "ya corrieron los cuatro");
  assert.ok(!tocaCorrer(new Date("2026-12-07T11:17:00Z"), 4), "antes de las 9");
  assert.ok(!tocaCorrer(new Date("2026-12-08T12:17:00Z"), 4), "martes no");
  assert.ok(!tocaCorrer(new Date("2026-12-07T12:18:00Z"), 4));
});

// ---------------------------------------------------------------- resumen, comparación y propuesta

const retenida = { rol: "bot" as const, texto: "(retenida por el validador: precio_o_importe; en vivo pasa a una persona)" };
const buena = { rol: "bot" as const, texto: "Te entiendo. ¿En qué zona estás?" };

test("resumen de un caso cuenta retenidas, vacías y preguntas", () => {
  const r = resumirCaso([{ rol: "persona", texto: "hola" }, retenida, buena, { rol: "bot", texto: "(sin texto)" }]);
  assert.equal(r.respuestas, 3);
  assert.equal(r.retenidas, 1);
  assert.equal(r.vacias, 1);
  assert.equal(r.conPregunta, 1);
  assert.deepEqual(r.motivos, ["precio_o_importe"]);
});

test("comparar: gana la que no queda retenida; empate si responden igual", () => {
  const a = [resumirCaso([retenida])];
  const b = [resumirCaso([buena])];
  const r = compararResumenes(a, b);
  assert.equal(r.ganador, "B");
  assert.match(r.frase, /Anduvo mejor B/);
  assert.equal(compararResumenes(b, b).ganador, "empate");
});

test("la propuesta corrige solo lo que falló y nunca queda vacía si hubo fallas", () => {
  const p = armarPropuesta([resumirCaso([retenida]), resumirCaso([buena])], "Jurídico");
  assert.ok(p.texto && p.texto.length >= 40);
  assert.match(p.texto!, /No des precios/);
  assert.equal(p.casosConFalla, 1);
  assert.equal(armarPropuesta([resumirCaso([buena])], "Jurídico").texto, null);
  const pedido = textoPedidoSemanal("Jurídico", "2026-W50", 2, p);
  assert.ok(pedido.startsWith("[Jurídico · revisión semanal 2026-W50]"));
  assert.ok(pedido.length <= 2000);
});

test("sumar la propuesta no la duplica", () => {
  const una = instruccionesConPropuesta("Base.", "Regla nueva.");
  assert.equal(una, "Base.\n\nRegla nueva.");
  assert.equal(instruccionesConPropuesta(una, "Regla nueva."), una);
});

// ---------------------------------------------------------------- calidad del rol

test("calidad del rol: lo que cubre la base cuenta y un rol en uso nunca queda incompleto", () => {
  const rol = { nombre: "Campaña de diciembre", objetivo: "Contar la promo", tono: "cercano", instrucciones: "Hablá de la promo." };
  const sola = revisarRol(rol);
  assert.equal(sola.incompleto, true);
  const conBase = revisarRol(rol, { textoBase: "Saludá y presentate. Pedí nombre y zona. Si hace falta, derivá a una persona del equipo. No prometas resultados." });
  assert.equal(conBase.cumplidos, 4);
  assert.ok(conBase.items.every((i) => i.donde === "base"));
  const enUso = revisarRol(rol, { usos: 2 });
  assert.equal(enUso.enUso, true);
  assert.equal(enUso.incompleto, false, "un rol en uso no se marca incompleto");
  assert.ok(enUso.faltan.length > 0, "las sugerencias se siguen mostrando");
});

test("una promesa escrita en el rol no la tapa la base", () => {
  const r = revisarRol({ nombre: "x", instrucciones: "Te garantizo que ganamos seguro." }, { textoBase: "No prometas resultados." });
  assert.equal(r.items.find((i) => i.clave === "promesas")?.ok, false);
});

// ---------------------------------------------------------------- tablero del laboratorio


test("tablero: las charlas de la semana suman las dos versiones y las tasas se pesan por charlas", () => {
  const t = sumarVersiones({ conversaciones: 10, tasa_captacion: 20, tasa_escalado: 50, tasa_sigue: 30 }, { conversaciones: 30, tasa_captacion: 40, tasa_escalado: 10, tasa_sigue: 50 });
  assert.equal(t.conversaciones, 40);
  assert.equal(t.tasa_captacion, 35);
  assert.equal(t.tasa_escalado, 20);
  assert.deepEqual(sumarVersiones(null, undefined), { conversaciones: 0, tasa_captacion: 0, tasa_escalado: 0, tasa_sigue: 0 });
});

test("Bot IA: cada perfil tiene su dirección y las páginas viejas redirigen a sus pestañas", () => {
  assert.equal(enlaceBotIa("juridico", "biblioteca"), "/agentes?perfil=juridico&pestana=biblioteca");
  assert.equal(enlaceBotIa("juridico"), "/agentes?perfil=juridico");
  assert.equal(enlaceBotIa("marketing", "comparar"), "/panel/marketing/agentes?pestana=comparar");
  assert.equal(enlaceBotIa("agencia_0km"), "/panel/agencia_0km/agentes");
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  assert.match(readFileSync("src/app/biblioteca-agentes/page.tsx", "utf8"), /redirect\(enlaceBotIa\(p, "biblioteca"\)\)/);
  assert.match(readFileSync("src/app/comparacion-agentes/page.tsx", "utf8"), /redirect\(enlaceBotIa\(p, "comparar"\)\)/);
  const vista = readFileSync("src/components/agentes/agentes-perfil-view.tsx", "utf8");
  for (const id of ["como-anda", "probar", "laboratorio", "biblioteca", "comparar", "entrenamiento", "configuracion"]) assert.ok(vista.includes(`id: "${id}"`), id);
  assert.doesNotMatch(vista, /solo-avanzado/);
});

test("toda ruta de /api/agentes pide el perfil (salvo ajuste, que es de mantenimiento)", () => {
  const { readFileSync, readdirSync } = require("node:fs") as typeof import("node:fs");
  // Recursivo: las rutas anidadas (`informes/[id]/aplicar`) antes no se miraban.
  const rutas = readdirSync("src/app/api/agentes", { recursive: true, encoding: "utf8" }).map((r) => r.replace(/\\/g, "/")).filter((r) => r.endsWith("/route.ts"));
  assert.ok(rutas.includes("informes/[id]/aplicar/route.ts") && rutas.includes("roles/route.ts"), rutas.join(", "));
  for (const r of rutas) {
    if (r === "ajuste/route.ts") continue;
    // Sin imports ni comentarios: importar `soloDelPerfil` no es comprobar el perfil.
    const codigo = readFileSync(`src/app/api/agentes/${r}`, "utf8")
      .replace(/^import [\s\S]*?;$|^\s*(\/\/|\/\*|\*).*$/gm, "")
      // Tener definida `perfilDe` tampoco es usarla.
      .replace(/function perfilDe\([\s\S]*?\n\}/g, "");
    if (r === "entrenamiento/latido/route.ts") {
      // Lo llama solo el latido, sin persona ni perfil: se comprueba que exija su clave.
      // El control de sesión no la cubre: tiene que cortar con 401 si no trae la clave, y no abrir otros métodos.
      assert.match(codigo, /if \(!autorizadoPorLatido\(request\)\) return NextResponse\.json\([^;]*status: 401/, r);
      assert.deepEqual(codigo.match(/export (async )?(function|const) \w+/g)?.filter((x) => /\b(GET|POST|PUT|PATCH|DELETE)\b/.test(x)), ["export async function POST"], r);
      continue;
    }
    assert.match(codigo, /soloDelPerfil\(|esSlugPerfil\(|perfilDe\(|body\.perfil in RUBRO_IDS|perfil in RUBRO_IDS/, `la ruta ${r} tiene que comprobar el perfil`);
  }
});
