import { test } from "node:test";
import assert from "node:assert/strict";
import { barraCelular, MAXIMO_BARRA_CELULAR, seccionesDePerfil } from "@/lib/menu";
import { esAtajoNuevo, ESPERA_SECUENCIA_MS, hrefDeDestino, leerAtajo, tablaDeAtajos, type TeclaAtajo } from "@/lib/atajos";
import { fusionarMenu } from "@/lib/personalizacion/menu";

// 19/12 · guía §5 (atajos) y §7 (barra del celular con cuatro destinos y «Más»).

const tecla = (key: string, extra: Partial<TeclaAtajo> = {}): TeclaAtajo => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...extra });
const claves = (s: { clave: string }[]) => s.map((x) => x.clave);

test("barra del celular: cuatro destinos y Resultados pasa a «Más», en los cuatro perfiles", () => {
  for (const slug of ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const) {
    const { barra, aMas } = barraCelular(seccionesDePerfil(slug));
    assert.equal(barra.length, MAXIMO_BARRA_CELULAR, slug);
    assert.deepEqual(claves(barra), ["inicio", "conversaciones", "contactos", "captacion"], slug);
    assert.deepEqual(claves(aMas), ["resultados"], slug);
  }
});

test("barra del celular: Salud nunca va abajo (va arriba con su contador) y no se pierde ningún destino", () => {
  const secciones = seccionesDePerfil("marketing");
  const { barra, aMas } = barraCelular(secciones);
  assert.ok(!barra.some((s) => s.clave === "salud"));
  const trabajo = secciones.filter((s) => s.grupo === "trabajo" && s.clave !== "salud");
  assert.deepEqual([...claves(barra), ...claves(aMas)].sort(), claves(trabajo).sort(), "lo que sale de la barra sigue a un toque en «Más»");
});

test("barra del celular: con el menú a medida, si una sección se ocultó y ya entran, Resultados vuelve a la barra", () => {
  const fabrica = seccionesDePerfil("marketing");
  const f = fusionarMenu(null, [{ seccion: "Campañas", oculta: true }], fabrica);
  assert.ok(f.ok);
  const { barra, aMas } = barraCelular(seccionesDePerfil("marketing", f.ok ? f.valor : null));
  assert.deepEqual(claves(barra), ["inicio", "conversaciones", "contactos", "resultados"]);
  assert.deepEqual(aMas, []);
});

test("atajos: G y después H, C, P u O llevan a Hoy, Chats, Contactos y Oficina", () => {
  const g = leerAtajo(tecla("g"), null, 1000, false);
  assert.deepEqual(g.accion, { tipo: "esperar" });
  for (const [letra, destino] of [["h", "hoy"], ["c", "chats"], ["p", "contactos"], ["o", "oficina"]] as const) {
    assert.deepEqual(leerAtajo(tecla(letra), g.secuencia, 1500, false).accion, { tipo: "ir", destino });
  }
  // Una letra sola no hace nada, y la secuencia vence.
  assert.equal(leerAtajo(tecla("h"), null, 1000, false).accion, null);
  assert.equal(leerAtajo(tecla("h"), g.secuencia, 1000 + ESPERA_SECUENCIA_MS + 1, false).accion, null);
  // Otra tecla corta la secuencia.
  const otra = leerAtajo(tecla("x"), g.secuencia, 1200, false);
  assert.equal(otra.accion, null);
  assert.equal(otra.secuencia, null);
});

test("atajos: ninguno actúa mientras se escribe en un campo ni con Ctrl, Alt o Cmd en las letras", () => {
  assert.equal(leerAtajo(tecla("g"), null, 0, true).accion, null);
  assert.equal(leerAtajo(tecla("?", { shiftKey: true }), null, 0, true).accion, null);
  assert.equal(leerAtajo(tecla("o", { ctrlKey: true, shiftKey: true }), null, 0, true).accion, null);
  assert.equal(leerAtajo(tecla("g", { ctrlKey: true }), null, 0, false).accion, null);
  assert.equal(leerAtajo(tecla("g", { altKey: true }), null, 0, false).accion, null);
  const g = leerAtajo(tecla("g"), null, 0, false).secuencia;
  assert.equal(leerAtajo(tecla("h", { metaKey: true }), g, 100, false).accion, null);
});

test("atajos: «?» abre la tabla y Ctrl+Mayús+O (⌘⇧O) es «Nuevo», no Ctrl+N (Chrome no lo deja tomar)", () => {
  assert.deepEqual(leerAtajo(tecla("?", { shiftKey: true }), null, 0, false).accion, { tipo: "ayuda" });
  assert.ok(esAtajoNuevo(tecla("O", { ctrlKey: true, shiftKey: true })));
  assert.ok(esAtajoNuevo(tecla("o", { metaKey: true, shiftKey: true })));
  assert.equal(esAtajoNuevo(tecla("n", { ctrlKey: true })), false);
  assert.equal(esAtajoNuevo(tecla("o", { ctrlKey: true })), false);
  assert.equal(esAtajoNuevo(tecla("o", { ctrlKey: true, shiftKey: true, altKey: true })), false);
  assert.deepEqual(leerAtajo(tecla("O", { ctrlKey: true, shiftKey: true }), null, 0, false).accion, { tipo: "nuevo" });
});

test("atajos: Hoy, Chats y Contactos van al perfil en pantalla; sin perfil, solo la Oficina", () => {
  const vita = seccionesDePerfil("juridico");
  const mk = seccionesDePerfil("marketing");
  assert.equal(hrefDeDestino("hoy", vita), "/hoy?perfil=juridico");
  assert.equal(hrefDeDestino("chats", vita), "/inbox");
  assert.equal(hrefDeDestino("chats", mk), "/panel/marketing/chats");
  assert.equal(hrefDeDestino("contactos", mk), "/contactos?perfil=marketing");
  assert.equal(hrefDeDestino("oficina", null), "/oficina");
  assert.equal(hrefDeDestino("hoy", null), null);
  // Rubros separados: nada de un perfil lleva a otro.
  for (const d of ["hoy", "chats", "contactos"] as const) assert.ok(!hrefDeDestino(d, mk)?.includes("juridico"));
});

test("atajos: la tabla de «?» muestra ⌘ en Mac y Ctrl en el resto, y no ofrece Ctrl+N", () => {
  const pc = tablaDeAtajos(false);
  const mac = tablaDeAtajos(true);
  assert.equal(pc.length, mac.length);
  assert.ok(pc.some((f) => f.teclas.join("+") === "Ctrl+Mayús+O"));
  assert.ok(mac.some((f) => f.teclas.join("") === "⌘⇧O"));
  assert.ok(!pc.some((f) => f.teclas.join("+") === "Ctrl+N"));
});
