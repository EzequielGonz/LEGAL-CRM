import { test } from "node:test";
import assert from "node:assert/strict";
import {
  armarVariables,
  cuerpoGuardado,
  decidirComposicion,
  esPlantillaDelRubro,
  fuentesPropuestas,
  horasRestantes,
  leerPedidoReapertura,
  limpiarVariable,
  nombrePropuesto,
  perfilDeArea,
  reaperturaReciente,
} from "@/lib/chat/reapertura";

const ahora = new Date("2026-12-05T15:00:00Z");
const hace = (h: number) => new Date(ahora.getTime() - h * 3_600_000);

// ---------------------------------------------------------------------
// Ventana cerrada

test("reabrir: WhatsApp oficial con la ventana abierta deja escribir libre y dice cuánto queda", () => {
  const d = decidirComposicion({ ultimoEntrante: hace(20), ahora, canal: "whatsapp", proveedor: "meta" });
  assert.equal(d.modo, "texto_libre");
  assert.equal(horasRestantes(d, ahora), 4);
});

test("reabrir: WhatsApp oficial con la ventana cerrada pide plantilla", () => {
  const d = decidirComposicion({ ultimoEntrante: hace(30), ahora, canal: "whatsapp", proveedor: "meta" });
  assert.equal(d.modo, "plantilla");
  assert.match(d.motivo, /24 h/);
  assert.equal(horasRestantes(d, ahora), null);
});

test("reabrir: justo a las 24 h la ventana ya está cerrada", () => {
  assert.equal(decidirComposicion({ ultimoEntrante: hace(24), ahora, canal: "whatsapp", proveedor: "meta" }).modo, "plantilla");
});

test("reabrir: si la persona nunca escribió, el primer mensaje es plantilla", () => {
  const d = decidirComposicion({ ultimoEntrante: null, ahora, canal: "whatsapp", proveedor: "meta" });
  assert.equal(d.modo, "plantilla");
  assert.match(d.motivo, /todavía no escribió/);
});

test("reabrir: línea por QR (Wasender) no tiene ventana de Meta", () => {
  assert.equal(decidirComposicion({ ultimoEntrante: hace(300), ahora, canal: "whatsapp", proveedor: "wasender" }).modo, "texto_libre");
});

test("reabrir: Instagram o Facebook fuera de la ventana no tienen plantillas", () => {
  assert.equal(decidirComposicion({ ultimoEntrante: hace(30), ahora, canal: "instagram" }).modo, "no_disponible");
  assert.equal(decidirComposicion({ ultimoEntrante: hace(2), ahora, canal: "facebook" }).modo, "texto_libre");
});

test("reabrir: formulario de la web o base sin canal no tiene por dónde escribir", () => {
  assert.equal(decidirComposicion({ ultimoEntrante: null, ahora, canal: "landing" }).modo, "no_disponible");
  assert.equal(decidirComposicion({ ultimoEntrante: null, ahora, canal: null }).modo, "no_disponible");
});

// ---------------------------------------------------------------------
// Rubros separados

test("reabrir: Civil y Penal son Jurídico; un área desconocida no tiene perfil", () => {
  assert.equal(perfilDeArea("civil"), "juridico");
  assert.equal(perfilDeArea("penal"), "juridico");
  assert.equal(perfilDeArea("marketing"), "marketing");
  assert.equal(perfilDeArea("otra"), null);
  assert.equal(perfilDeArea(null), null);
});

test("reabrir: solo plantillas del rubro, nunca de otro perfil aunque esté asignada por error", () => {
  assert.equal(esPlantillaDelRubro("jur_seguimiento_2", "juridico", false), true);
  assert.equal(esPlantillaDelRubro("seguimiento_2_jur", "juridico", false), true);
  assert.equal(esPlantillaDelRubro("cob_recupero_a", "juridico", false), false);
  assert.equal(esPlantillaDelRubro("cob_recupero_a", "juridico", true), false);
  assert.equal(esPlantillaDelRubro("bienvenida_general", "juridico", false), false);
  assert.equal(esPlantillaDelRubro("bienvenida_general", "juridico", true), true);
  assert.equal(esPlantillaDelRubro("jur_x", null, true), false);
});

// ---------------------------------------------------------------------
// Armado de variables

const posicional = { bodyText: "Hola {{1}}, te escribe {{2}} de {{3}}. ¿Seguís con tu consulta?", bodyVariables: ["1", "2", "3"], format: "POSITIONAL" as const };
const datos = { "contacto.nombre": "Ana", "perfil.presentacion": "Lucía", "perfil.marca": "Marca X" };

test("variables: sin asignación se propone {{1}} nombre y {{2}} presentación; el resto, a mano", () => {
  assert.deepEqual(fuentesPropuestas(3, null), ["contacto.nombre", "perfil.presentacion", ""]);
  assert.deepEqual(fuentesPropuestas(1, undefined), ["contacto.nombre"]);
});

test("variables: con asignación manda la asignación (y una fuente desconocida queda a mano)", () => {
  assert.deepEqual(fuentesPropuestas(3, ["contacto.nombre", "perfil.presentacion", "perfil.marca"]), ["contacto.nombre", "perfil.presentacion", "perfil.marca"]);
  assert.deepEqual(fuentesPropuestas(2, ["contacto.nombre", "inventada"]), ["contacto.nombre", ""]);
  // Si la asignación no coincide en cantidad, se usa la convención.
  assert.deepEqual(fuentesPropuestas(2, ["perfil.marca"]), ["contacto.nombre", "perfil.presentacion"]);
});

test("variables: si falta una, no hay parámetros y la vista previa muestra el hueco", () => {
  const r = armarVariables(posicional, fuentesPropuestas(3, null), datos);
  assert.equal(r.parametros, null);
  assert.deepEqual(r.faltan, ["{{3}}"]);
  assert.equal(r.vistaPrevia, "Hola Ana, te escribe Lucía de {{3}}. ¿Seguís con tu consulta?");
  assert.equal(r.variables[2].etiqueta, "Completalo vos");
});

test("variables: lo escrito a mano completa y pisa lo propuesto; la vista previa es lo que sale", () => {
  const r = armarVariables(posicional, fuentesPropuestas(3, null), datos, ["Ana María", "", "  Estudio  Demo "]);
  assert.deepEqual(r.faltan, []);
  assert.deepEqual(r.parametros, [
    { type: "text", text: "Ana María" },
    { type: "text", text: "Lucía" },
    { type: "text", text: "Estudio Demo" },
  ]);
  assert.equal(r.variables[0].aMano, true);
  assert.equal(r.variables[1].aMano, false);
  assert.equal(r.vistaPrevia, "Hola Ana María, te escribe Lucía de Estudio Demo. ¿Seguís con tu consulta?");
});

test("variables: formato con nombre manda parameter_name", () => {
  const r = armarVariables({ bodyText: "Hola {{nombre}}", bodyVariables: ["nombre"], format: "NAMED" }, ["contacto.nombre"], datos);
  assert.deepEqual(r.parametros, [{ type: "text", parameter_name: "nombre", text: "Ana" }]);
  assert.equal(r.variables[0].token, "{{nombre}}");
});

test("variables: nunca salen saltos de línea, tabulaciones ni textos larguísimos", () => {
  assert.equal(limpiarVariable("Ana\nMaría\t Pérez"), "Ana María Pérez");
  assert.equal(limpiarVariable("x".repeat(500)).length, 120);
  assert.equal(limpiarVariable(null), "");
  const r = armarVariables(posicional, fuentesPropuestas(3, null), datos, ["   ", null, "\n\n"]);
  assert.deepEqual(r.faltan, ["{{3}}"]);
});

test("variables: nombre propuesto sin mayúsculas sostenidas", () => {
  assert.equal(nombrePropuesto("ANA MARÍA PÉREZ"), "Ana María Pérez");
  assert.equal(nombrePropuesto("  ana   de la Fuente "), "ana de la Fuente");
  assert.equal(nombrePropuesto(null), "");
});

// ---------------------------------------------------------------------
// Pedido y registro

test("pedido: sin confirmar no sale nada", () => {
  const id = "11111111-2222-3333-4444-555555555555";
  assert.equal(leerPedidoReapertura({ template_id: id, valores: [] }).ok, false);
  assert.equal(leerPedidoReapertura({ template_id: "x", confirmar: true }).ok, false);
  assert.equal(leerPedidoReapertura(null).ok, false);
  const r = leerPedidoReapertura({ template_id: id, valores: ["Ana", 3, null], confirmar: true });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.pedido, { templateId: id, valores: ["Ana", "", ""] });
});

test("pedido: anti doble clic de un minuto", () => {
  assert.equal(reaperturaReciente(new Date(ahora.getTime() - 30_000), ahora), true);
  assert.equal(reaperturaReciente(new Date(ahora.getTime() - 61_000), ahora), false);
  assert.equal(reaperturaReciente(null, ahora), false);
});

test("pedido: en el chat queda la marca de plantilla y el texto que recibió la persona", () => {
  assert.equal(cuerpoGuardado("jur_seguimiento_2", " Hola Ana "), "[Plantilla «jur_seguimiento_2»] Hola Ana");
  assert.equal(cuerpoGuardado("jur_x", ""), "[Plantilla «jur_x»]");
});
