import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_MENSAJE_JARVIS, avisoTextoLargo } from "@/lib/jarvis/largo";

// 24/12 (JAR-7) · Nada de lo que escribe el dueño se corta en silencio: si no entra, se avisa y no se manda.

test("largo: lo que entra no avisa y lo que no entra dice cuánto sobra", () => {
  assert.equal(avisoTextoLargo("", 10), "");
  assert.equal(avisoTextoLargo("a".repeat(MAX_MENSAJE_JARVIS), MAX_MENSAJE_JARVIS), "");
  assert.equal(avisoTextoLargo(`  ${"a".repeat(10)}\n`, 10), "", "los espacios de los bordes no cuentan: no se mandan");
  const pegado = `${"a".repeat(4087)} No publicar.`;
  assert.equal(pegado.length, 4100);
  assert.match(avisoTextoLargo(pegado, MAX_MENSAJE_JARVIS), /4\.100 caracteres y entran 4\.000/);
});

const fuente = (ruta: string) => readFileSync(ruta, "utf8");

test("las dos cajas de Jarvis miden antes de mandar y no vacían lo escrito", () => {
  for (const ruta of ["src/components/jarvis/jarvis-hoja.tsx", "src/components/asistente/chat-asistente-general.tsx"]) {
    const src = fuente(ruta);
    const enviar = src.slice(src.search(/const enviar = useCallback|async function enviar\(/));
    const freno = enviar.search(/if \(avisoTextoLargo\(limpio, MAX_MENSAJE_JARVIS\)\) return;/);
    assert.ok(freno > -1, ruta);
    assert.ok(freno < enviar.indexOf('setTexto("")'), `${ruta}: se frena antes de vaciar la caja`);
    assert.ok(freno < enviar.indexOf("fetch("), `${ruta}: se frena antes del pedido`);
    assert.match(src, /\{avisoLargo && \(/, `${ruta}: el aviso se ve`);
  }
});

test("el servidor rechaza un pedido nuevo que no entra, en vez de cortarlo", () => {
  for (const ruta of ["src/app/api/jarvis/mensaje/route.ts", "src/app/api/asistente/general/route.ts"]) {
    const src = fuente(ruta);
    const control = src.indexOf("avisoTextoLargo(");
    assert.ok(control > -1, ruta);
    assert.ok(control < src.indexOf(".slice(0, MAX_MENSAJE_JARVIS)"), `${ruta}: se mide antes de recortar el historial`);
  }
});
