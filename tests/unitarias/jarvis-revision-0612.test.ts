/**
 * Revisión de Ingeniería del 06/12 sobre Jarvis único: charla por alcance,
 * memoria .md filtrada por rubro, búsqueda en internet sin datos de personas
 * y con su cargo fijo en el tope, pantalla real en la ruta general y botón de
 * quitar adjunto con área táctil de 44 px.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { claveCharla, consultaDeBusquedaSegura, filtrarSeccionesPorRubro, perfilDeRubro, rubrosNombrados } from "../../src/lib/jarvis/alcance";
import { RUBRO_IDS } from "../../src/lib/rubros";
import { COSTO_BUSQUEDA_GOOGLE_USD, CONFIG_PRESUPUESTO_POR_DEFECTO, costoEstimadoUsd, tokensEquivalentesUsd } from "../../src/lib/presupuesto/reglas";
import { pantallaDeRuta } from "../../src/lib/jarvis/pantallas";
import { avisoDescartados } from "../../src/lib/asistente/motor";
import { soloCodigo } from "./soporte/codigo";

const raiz = join(__dirname, "..", "..");

test("charla: una por perfil en «Este perfil» y una aparte para «Los cuatro perfiles»", () => {
  assert.equal(claveCharla("juridico", "perfil"), "juridico");
  assert.equal(claveCharla("marketing", "perfil"), "marketing");
  assert.equal(claveCharla("juridico", "todos"), "todos");
  assert.notEqual(claveCharla("coberturas_medicas", "perfil"), claveCharla("coberturas_medicas", "todos"));
  const hoja = readFileSync(join(raiz, "src/components/jarvis/jarvis-hoja.tsx"), "utf8");
  assert.match(hoja, /guardarCharla\(claveCharla\(slug!?, alcance\)/, "se guarda con la clave del alcance");
  assert.match(hoja, /leerCharla\(claveCharla\(slug!?, a\)\)/, "al cambiar de alcance se abre la otra charla");
  assert.match(hoja, /alcance === "perfil"(?: && slug)? \? \(\s*<JvBento/, "el bento de un perfil no se ve en «Los cuatro»");
});

test("memoria del cerebro (.md): en «Este perfil» no entran conversaciones ni secciones o renglones de otros rubros", () => {
  const secciones = [
    { archivo: "AHORA.md", titulo: "Ahora: cada frente", texto: "- VITA (Jurídico): campaña civil lista.\n- Coberturas médicas: falta la plantilla.\n- Autos 0 km: concesionaria sin línea.\n- General: el panel anda." },
    { archivo: "08-pendientes-y-plan.md", titulo: "Pendientes de Marketing", texto: "Mandar el PDF a los negocios." },
    { archivo: "conversaciones/2026-12-05.md", titulo: "Mensaje del dueño", texto: "Hablamos de VITA y de prepagas." },
    { archivo: "02-ordenes-vigentes.md", titulo: "Reglas", texto: "Nada se borra: se archiva." },
  ];
  const juridico = filtrarSeccionesPorRubro(secciones, "juridico");
  const texto = juridico.map((s) => `${s.archivo} ${s.titulo} ${s.texto}`).join("\n");
  assert.ok(texto.includes("campaña civil"));
  assert.ok(texto.includes("el panel anda"), "lo general queda");
  assert.ok(texto.includes("Nada se borra"));
  for (const ajeno of ["Coberturas", "concesionaria", "Marketing", "PDF a los negocios", "conversaciones/", "prepagas"]) assert.ok(!texto.includes(ajeno), `no debe entrar «${ajeno}»`);
  // Arreglos 06/12: «Los cuatro perfiles» ve todo menos las carpetas mezcladas (conversaciones/ y chats/).
  assert.equal(
    filtrarSeccionesPorRubro(secciones, null).length,
    secciones.filter((s) => !/^(conversaciones|chats)\//.test(s.archivo)).length,
    "«Los cuatro perfiles» ve todo salvo conversaciones/ y chats/"
  );
  const marketing = filtrarSeccionesPorRubro(secciones, "marketing").map((s) => s.texto).join("\n");
  assert.ok(marketing.includes("PDF a los negocios"));
  assert.ok(!marketing.includes("VITA"));
  assert.deepEqual(rubrosNombrados("Compara Tu Obra Social y Automotores"), ["coberturas_medicas", "agencia_0km"]);
  assert.equal(perfilDeRubro(RUBRO_IDS.agencia_0km), "agencia_0km");
  assert.equal(perfilDeRubro(null), null);
  assert.equal(perfilDeRubro("otro"), null);
  const servidor = readFileSync(join(raiz, "src/lib/cerebro/conocimiento-servidor.ts"), "utf8");
  assert.match(servidor, /filtrarSeccionesPorRubro\(seccionesDelCerebro\(\), perfilDeRubro\(rubroId\)\)/);
});

test("internet: el servidor no busca datos de personas y anota el cargo fijo de la búsqueda en el tope", () => {
  assert.equal(consultaDeBusquedaSegura("precio del dólar hoy").ok, true);
  assert.equal(consultaDeBusquedaSegura("novedades de prepagas 2026").ok, true);
  assert.equal(consultaDeBusquedaSegura("quién es el dueño del 11 5555-1234").ok, false);
  assert.equal(consultaDeBusquedaSegura("buscar a juan@correo.com").ok, false);
  const t = tokensEquivalentesUsd(COSTO_BUSQUEDA_GOOGLE_USD, CONFIG_PRESUPUESTO_POR_DEFECTO);
  const usd = costoEstimadoUsd({ entrada: t.entrada, salida: t.salida }, CONFIG_PRESUPUESTO_POR_DEFECTO);
  assert.ok(usd >= COSTO_BUSQUEDA_GOOGLE_USD && usd < COSTO_BUSQUEDA_GOOGLE_USD + 0.001, "los tokens equivalentes valen lo mismo en el cálculo del tope");
  assert.deepEqual(tokensEquivalentesUsd(0.01, { precioEntradaMillon: 0, precioSalidaMillon: 2 }), { entrada: 0, salida: 5000 });
  assert.deepEqual(tokensEquivalentesUsd(0.01, { precioEntradaMillon: 0, precioSalidaMillon: 0 }), { entrada: 0, salida: 0 });
  const servidor = readFileSync(join(raiz, "src/lib/jarvis/servidor.ts"), "utf8");
  assert.match(servidor, /consultaDeBusquedaSegura\(q, ctx\.nombresDelTurno\?\.\(\) \?\? \[\]\)/);
  assert.match(servidor, /cargoFijoUsd: COSTO_BUSQUEDA_GOOGLE_USD/);
});

test("ruta general: Cerebro y Laboratorio llevan su pantalla real; los adjuntos descartados se avisan", () => {
  assert.equal(pantallaDeRuta("/cerebro").pantalla, "cerebro");
  assert.equal(pantallaDeRuta("/laboratorio").pantalla, "agentes");
  assert.equal(pantallaDeRuta("/asistente").pantalla, "asistente");
  const chat = readFileSync(join(raiz, "src/components/asistente/chat-asistente-general.tsx"), "utf8");
  assert.match(soloCodigo(chat), /\busePathname\(\)/);
  assert.match(chat, /<ResultadosJarvis /, "los borradores y tarjetas se ven en la pantalla de Jarvis, el Cerebro y el Laboratorio");
  const sin = [{ rol: "usuario" as const, texto: "mirá" }];
  assert.equal(avisoDescartados(sin, 0), sin);
  assert.match(avisoDescartados(sin, 2)[0].texto, /2 adjuntos .* no llegaron/);
});

test("botón de quitar adjunto: área táctil de 44 px", () => {
  const css = readFileSync(join(raiz, "src/components/jarvis/jarvis-vivo.css"), "utf8");
  const regla = /\.jv-adjunto-quitar \{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(regla, /width: 2\.75rem/);
  assert.match(regla, /height: 2\.75rem/);
});
