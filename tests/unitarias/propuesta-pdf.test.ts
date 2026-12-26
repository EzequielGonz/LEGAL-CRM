import { test } from "node:test";
import assert from "node:assert/strict";
import { datosDesdeLead, nombreArchivo, promptPropuesta, textoParaPdf, validarContenido } from "../../src/lib/marketing/propuesta/reglas";
import { armarPdfPropuesta } from "../../src/lib/marketing/propuesta/pdf";
import { analyzeTemplate } from "../../src/lib/plantillas/catalogo";

const bueno = {
  titulo: "Más pedidos desde Google",
  bajada: "Una propuesta para ordenar tu presencia digital.",
  situacion: "Tu ficha tiene muy buena calificación pero no tiene web ni menú.",
  hallazgos: [
    { aspecto: "Ficha sin reclamar", problema: "No podés editar horarios.", impacto: "Perdés control de tu perfil." },
    { aspecto: "Sin web", problema: "No hay página propia.", impacto: "Menos confianza de clientes nuevos." },
  ],
  solucion: [
    { modulo: "Web con carta", incluye: "Menú con fotos y precios.", beneficio: "Pedidos más ordenados." },
    { modulo: "Google Maps", incluye: "Reclamo y carga de datos.", beneficio: "Más visibilidad local." },
  ],
  etapas: [
    { nombre: "Diagnóstico", detalle: "Revisamos la ficha." },
    { nombre: "Diseño", detalle: "Armamos la web." },
  ],
  cierre: "Si te interesa, lo charlamos cuando te quede cómodo.",
};

test("validarContenido acepta JSON bueno (también en texto con ```)", () => {
  assert.ok(validarContenido(bueno, "La Esquina"));
  assert.ok(validarContenido("```json\n" + JSON.stringify(bueno) + "\n```", "La Esquina"));
});

test("validarContenido rechaza lo incompleto y las marcas prohibidas", () => {
  assert.equal(validarContenido({ ...bueno, hallazgos: [bueno.hallazgos[0]] }, "x"), null);
  assert.equal(validarContenido({ ...bueno, cierre: "" }, "x"), null);
  assert.equal(validarContenido({ ...bueno, bajada: "Te escribe Agencia Kocos" }, "x"), null);
  assert.equal(validarContenido("no es json", "x"), null);
});

test("el pedido a Gemini lleva los datos y prohíbe inventar", () => {
  const d = datosDesdeLead({ analysis: { hallazgos: [{ problema: "Sin web", mejora: "Hacer web" }] }, maps_data: { rating: 5, rubro_buscado: "hamburguesería" } }, "Burger X");
  const p = promptPropuesta(d);
  assert.match(p, /Burger X/);
  assert.match(p, /hamburguesería/);
  assert.match(p, /no inventes/);
  assert.match(p, /Kocos Marketing/);
});

test("texto y nombre de archivo aptos para PDF y WhatsApp", () => {
  assert.equal(textoParaPdf("“Hola” — ñandú 🍔"), '"Hola" - ñandú');
  assert.equal(nombreArchivo("Café Ñandú & Co."), "Propuesta_Cafe_Nandu_Co_Kocos_Marketing.pdf");
});

test("arma un PDF válido", async () => {
  const c = validarContenido(bueno, "La Esquina")!;
  const bytes = await armarPdfPropuesta(c, new Date("2026-12-04"));
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString(), "%PDF-");
  assert.ok(bytes.length > 2000);
});

test("plantilla con documento en el encabezado ya se puede usar en campañas", () => {
  const a = analyzeTemplate({ name: "mkt_propuesta_pdf", language: "es_AR", status: "APPROVED", category: "MARKETING", components: [{ type: "HEADER", format: "DOCUMENT" }, { type: "BODY", text: "Hola, soy {{1}}." }] } as any);
  assert.equal(a.campaignCompatible, true);
  assert.equal(a.header?.format, "DOCUMENT");
});
