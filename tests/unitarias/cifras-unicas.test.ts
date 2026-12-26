import { test } from "node:test";
import assert from "node:assert/strict";
import { claveDePersona, etiquetaDeEspera, personasQueEsperan } from "../../src/lib/cifras/esperan";
import { cifrasDeEspera, enlaceEsperan, textoResponder } from "../../src/lib/cifras";
import { conTope, crearMemoriaCorta } from "../../src/lib/cifras/memoria";

// 05/12 · plan A7: «Esperan respuesta» es una sola cuenta. Datos inventados, sin personas reales.
const escribio = (id: string, desde: string, contacto: string | null = `k${id}`) => ({ contactId: contacto, conversationId: `v${id}`, nombre: `Persona ${id}`, desde });

test("cifras únicas: une «te escribió» y «pidió una persona» sin repetir a nadie", () => {
  const lista = personasQueEsperan({
    escribieron: [escribio("1", "2026-12-05T10:00:00Z"), escribio("2", "2026-12-05T08:00:00Z")],
    pidieron: [escribio("2", "2026-12-04T09:00:00Z"), escribio("3", "2026-12-05T11:00:00Z")],
  });
  assert.equal(lista.length, 3, "la persona 2 está en las dos fuentes y cuenta una vez");
  assert.deepEqual(lista.map((p) => p.contactId), ["k2", "k1", "k3"], "el que más esperó primero (la 2, desde el 4/12)");
  assert.deepEqual(lista[0].motivos, ["te_escribio", "pidio_persona"]);
  assert.equal(etiquetaDeEspera(lista[0]), "Te escribió y pidió una persona");
  assert.equal(etiquetaDeEspera(lista[2]), "Pidió hablar con una persona");
  assert.equal(etiquetaDeEspera(lista[1]), "Te escribió");
});

test("cifras únicas: «Responder a N» abre exactamente N (la cifra es el largo de la lista)", () => {
  const lista = personasQueEsperan({
    escribieron: [escribio("1", "2026-12-05T10:00:00Z"), escribio("4", "2026-12-05T10:00:00Z")],
    pidieron: [escribio("1", "2026-12-05T10:00:00Z"), escribio("5", "2026-12-01T10:00:00Z")],
    descartadas: ["v4"],
  });
  const c = cifrasDeEspera(lista);
  assert.equal(c.esperanRespuesta, lista.length);
  assert.equal(c.esperanRespuesta, 2, "el descarte (v4) no cuenta");
  assert.equal(c.pidieronPersona, 2);
  assert.equal(c.teEscribieron, 1);
  assert.equal(textoResponder(c.esperanRespuesta!), "Responder a 2 personas");
  assert.equal(textoResponder(1), "Responder a 1 persona");
});

test("cifras únicas: Autos con una persona que pidió hablar no dice «nadie espera»", () => {
  // Caso de la auditoría: Activos decía 0 y Hoy 1 el mismo día. Con la lista única, las dos dicen 1.
  const lista = personasQueEsperan({ escribieron: [], pidieron: [escribio("9", "2026-12-05T10:00:00Z")] });
  assert.equal(cifrasDeEspera(lista).esperanRespuesta, 1);
});

test("cifras únicas: sin lectura la cifra es null (se muestra «—», nunca cero)", () => {
  assert.deepEqual(cifrasDeEspera(null), { esperanRespuesta: null, pidieronPersona: null, teEscribieron: null });
});

test("cifras únicas: sin contacto se identifica por el chat; sin ninguno no se cuenta", () => {
  assert.equal(claveDePersona({ contactId: null, conversationId: "v1" }), "v:v1");
  assert.equal(claveDePersona({ contactId: "k1", conversationId: "v1" }), "c:k1");
  assert.equal(claveDePersona({ contactId: null, conversationId: null }), null);
  const lista = personasQueEsperan({ escribieron: [{ contactId: null, conversationId: null, nombre: "x", desde: null }], pidieron: [] });
  assert.equal(lista.length, 0);
});

test("cifras únicas: el enlace de la lista lleva el perfil y una vuelta segura", () => {
  assert.equal(enlaceEsperan("agencia_0km"), "/hoy/responder?perfil=agencia_0km");
  assert.equal(enlaceEsperan("marketing", "/hoy?perfil=marketing"), "/hoy/responder?perfil=marketing&volver=%2Fhoy%3Fperfil%3Dmarketing");
});

test("memoria corta: dos pedidos seguidos leen una vez; vencida, vuelve a leer; si falla, no guarda", async () => {
  let ahora = 0;
  const m = crearMemoriaCorta<number>(1000, () => ahora);
  let lecturas = 0;
  const leer = async () => ++lecturas;
  assert.equal(await m.leer("a", leer), 1);
  assert.equal(await m.leer("a", leer), 1);
  ahora = 1500;
  assert.equal(await m.leer("a", leer), 2);
  await assert.rejects(m.leer("b", async () => Promise.reject(new Error("x"))));
  await new Promise((r) => setImmediate(r));
  assert.equal(await m.leer("b", async () => 7), 7, "tras un fallo, la próxima lectura va a la base");
});

test("conTope: si la consulta tarda más que el tope, devuelve el respaldo", async () => {
  const lenta = new Promise<string>((r) => setTimeout(() => r("tarde"), 200));
  assert.equal(await conTope(lenta, 20, "respaldo"), "respaldo");
  assert.equal(await conTope(Promise.resolve("rápida"), 50, "respaldo"), "rápida");
  assert.equal(await conTope(Promise.reject(new Error("x")), 50, "respaldo"), "respaldo");
});

test("cifras únicas: Hoy, Resumen, Perfiles, Activos y Chats leen la misma lista", async () => {
  const { readFileSync } = await import("node:fs");
  const usa = (p: string) => assert.match(readFileSync(p, "utf8"), /leerQuienesEsperan\(/, `${p} usa la lista única`);
  for (const p of ["src/components/inicio/tablero-hoy.tsx", "src/lib/resumen/lista.ts", "src/lib/perfiles-stats.ts", "src/components/cartera/vista-cartera.tsx", "src/app/api/inbox/route.ts", "src/lib/chats/prioritarios.ts"]) usa(p);
  // /hoy/responder ahora redirige a Chats (lote 4F): la lista la leen el grupo y `/api/inbox`, ya contados arriba.
  // Activos ya no manda a recargar Hoy: abre la lista.
  const activos = readFileSync("src/components/cartera/vista-cartera.tsx", "utf8");
  assert.ok(!activos.includes("cola=responder#hoy-cola"));
  assert.match(activos, /enlaceEsperan\(slug/);
});
