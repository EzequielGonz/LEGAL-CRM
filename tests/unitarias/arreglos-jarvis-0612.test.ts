/**
 * Arreglos de la integración (06/12) · Jarvis: pedidos de código de «Todo el panel», privacidad de planillas
 * y búsquedas, y cerebro sin carpetas mezcladas. Datos inventados.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DECLARACIONES_JARVIS_TODOS, esPedidoDeTodoElPanel, validarTextos } from "@/lib/asistente/motor";
import { consultaDeBusquedaSegura, filtrarSeccionesPorRubro, nombresDeResultados, perfilDeHerramienta } from "@/lib/jarvis/alcance";
import { planillaATexto, rangoDeEdad, tipoDeColumna } from "@/lib/jarvis/adjuntos";
import { taparDatosPersonales } from "@/lib/bandeja-claude";
import { bloqueJarvis } from "@/lib/jarvis/prompt";

test("pedido de código en «Los cuatro»: sin perfil o «todos» es de todo el panel", () => {
  assert.equal(esPedidoDeTodoElPanel(undefined), true);
  assert.equal(esPedidoDeTodoElPanel(""), true);
  assert.equal(esPedidoDeTodoElPanel("todos"), true);
  assert.equal(esPedidoDeTodoElPanel("juridico"), false);
  const d: any = (DECLARACIONES_JARVIS_TODOS as any[]).find((x) => x.name === "pedir_cambio_de_codigo");
  assert.ok(d, "la herramienta está en «Los cuatro»");
  assert.ok(d.parametersJsonSchema.properties.perfil.enum.includes("todos"));
  assert.ok(d.parametersJsonSchema.properties.perfil.enum.includes("juridico"));
  // Las otras herramientas no aceptan «todos».
  const otra: any = (DECLARACIONES_JARVIS_TODOS as any[]).find((x) => x.name !== "pedir_cambio_de_codigo" && x.parametersJsonSchema?.properties?.perfil?.enum);
  assert.ok(otra && !otra.parametersJsonSchema.properties.perfil.enum.includes("todos"));
});

test("el pedido sin rubro se guarda como «Todo el panel» y se aprueba desde la Oficina", () => {
  const servidor = readFileSync("src/lib/jarvis/pedido-codigo-servidor.ts", "utf8");
  assert.match(servidor, /ctx\.rubroId === null \? \{ alcance: \{ tipo: "panel" \} \}/);
  const pagina = readFileSync("src/app/oficina/page.tsx", "utf8");
  assert.match(pagina, /<PermisosCodigo \/>/);
  const ruta = readFileSync("src/app/api/bandeja-claude/[id]/route.ts", "utf8");
  // Se lee el estado actual antes de validar la transición y, si nadie se actualizó, 409.
  assert.match(ruta, /transicionPedidoCodigo\(String\(\(actual\.data as any\)\.estado/);
  assert.match(ruta, /status: 409/);
  const lista = readFileSync("src/app/api/bandeja-claude/route.ts", "utf8");
  assert.match(lista, /tipo_pedido, propuesta_codigo, aprobado_at/);
});

test("mensajes de Jarvis en masculino: «el dueño»", () => {
  const r = perfilDeHerramienta({ tipo: "todos" }, "");
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.error, /al dueño/);
});

test("cerebro: conversaciones/ y chats/ nunca entran, tampoco en «Los cuatro»", () => {
  const secciones = [
    { archivo: "conversaciones/2026-12-01.md", titulo: "Mensaje", texto: "texto del dueño" },
    { archivo: "chats/uno.md", titulo: "Chat", texto: "charla" },
    { archivo: "cerebro/AHORA.md", titulo: "Frentes", texto: "lo general" },
  ];
  assert.deepEqual(filtrarSeccionesPorRubro(secciones, null).map((s) => s.archivo), ["cerebro/AHORA.md"]);
  assert.deepEqual(filtrarSeccionesPorRubro(secciones, "marketing").map((s) => s.archivo), ["cerebro/AHORA.md"]);
});

test("búsqueda en internet: no lleva nombres de personas del mismo turno", () => {
  const nombres = nombresDeResultados({ chats: [{ nombre: "Rosaura Demoinventada", espera: 3 }, { contacto: "Tadeo Prueba" }] });
  assert.deepEqual(nombres, ["Rosaura Demoinventada", "Tadeo Prueba"]);
  assert.equal(consultaDeBusquedaSegura("requisitos para jubilarse", nombres).ok, true);
  assert.equal(consultaDeBusquedaSegura("demoinventada antecedentes", nombres).ok, false);
  assert.equal(consultaDeBusquedaSegura("Rosaura abogado", nombres).ok, false);
  // Palabras cortas de un nombre (3 letras o menos) no bloquean.
  assert.equal(consultaDeBusquedaSegura("ana de la costa", ["Ana Paz"]).ok, true);
});

test("planillas: la fecha de nacimiento o la edad solo salen como rango", () => {
  const hoy = new Date("2026-12-06T12:00:00Z");
  assert.equal(rangoDeEdad("1990-05-01", hoy), "30 a 39");
  assert.equal(rangoDeEdad("15/03/2012", hoy), "menor de 18");
  assert.equal(rangoDeEdad("47", hoy), "40 a 49");
  assert.equal(rangoDeEdad("no sabe", hoy), "•••");
  const det = { telefono: "Celular", nombre: null };
  assert.equal(tipoDeColumna("Fecha de nacimiento", det), "edad");
  assert.equal(tipoDeColumna("fecha_nac", det), "edad");
  assert.equal(tipoDeColumna("Edad", det), "edad");
  assert.equal(tipoDeColumna("Nacionalidad", det), "otro");
  const texto = planillaATexto("demo.csv", [{ nombre: null, filas: [{ Celular: "1155550000", Nacimiento: "1985-02-03", Ciudad: "Demo" }] }]);
  assert.ok(!texto.includes("1985-02-03"), "la fecha de nacimiento no sale en claro");
});

test("el servidor vuelve a tapar correos, teléfonos y documentos de los textos adjuntos", () => {
  assert.equal(taparDatosPersonales("escribile a demo@ejemplo.com"), "escribile a •••");
  assert.equal(taparDatosPersonales("tel 11 5555-0000 y DNI 30.123.456"), "tel ••• y DNI •••");
  assert.equal(taparDatosPersonales("alta 2026-11-01, precio $ 15.000.000, años 2025-2026"), "alta 2026-11-01, precio $ 15.000.000, años 2025-2026");
  const [t] = validarTextos([{ nombre: "base.csv", contenido: "nombre,tel\nDemo,1155550000" }]);
  assert.ok(!t.contenido.includes("1155550000"));
});

test("prompt: en «Los cuatro» no ofrece campañas desde planillas", () => {
  const p = bloqueJarvis({ pantalla: "hoy" as any, ruta: "/hoy", perfilNombre: "los cuatro perfiles", alcance: "todos" });
  assert.match(p, /no llegan planillas para importar/);
  const perfil = bloqueJarvis({ pantalla: "hoy" as any, ruta: "/hoy", perfilNombre: "Demo", alcance: "perfil" });
  assert.doesNotMatch(perfil, /no llegan planillas para importar/);
});
