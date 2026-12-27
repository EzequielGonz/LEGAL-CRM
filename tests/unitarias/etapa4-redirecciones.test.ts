import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { leerDireccion } from "../../src/lib/chats/direccion";
import { COOKIE_PERFIL } from "../../src/lib/perfil-ruta";

// 25/12 · plano 04, lote 4F: las pantallas viejas solo redirigen. Se corren las páginas de verdad, con la
// sesión y las cookies simuladas; `redirect` es el de Next.
// El aviso de «sesión no comprobable» es JSX.
(globalThis as { React?: unknown }).React = React;
let recordado: string | undefined;
let sesion: "valida" | "no_comprobable" | "sin_sesion";
let ruta: string | null;
const doblar = (modulo: string, exportado: object) => {
  const id = require.resolve(modulo);
  require.cache[id] = { id, filename: id, loaded: true, exports: exportado } as unknown as NodeJS.Module;
};
doblar("next/headers", {
  cookies: async () => ({ get: (n: string) => (n === COOKIE_PERFIL && recordado ? { value: recordado } : undefined) }),
  headers: async () => ({ get: (n: string) => (n === "x-ruta" ? ruta : null) }),
});
doblar("../../src/lib/acceso/session", {
  SESSION_COOKIE: "crm_sesion",
  validateSession: async () => (sesion === "valida" ? { status: "valida", session: {} } : { status: sesion }),
});

beforeEach(() => {
  recordado = undefined;
  sesion = "valida";
  ruta = null;
});

type Pagina = (props: { searchParams: Promise<Record<string, string | string[]>> }) => Promise<unknown>;
const RUTAS = { "/hoy/responder": "../../src/app/hoy/responder/page", "/conversaciones": "../../src/app/conversaciones/page" };

/** Abre una dirección vieja y devuelve adónde redirige. */
async function destino(vieja: keyof typeof RUTAS, params: Record<string, string | string[]> = {}): Promise<string> {
  const pagina = ((await import(RUTAS[vieja])) as { default: Pagina }).default;
  try {
    await pagina({ searchParams: Promise.resolve(params) });
  } catch (e) {
    const digest = String((e as { digest?: unknown }).digest ?? "");
    if (!digest.startsWith("NEXT_REDIRECT;")) throw e;
    return digest.split(";").slice(2, -2).join(";");
  }
  assert.fail(`${vieja} no redirigió`);
}

const NEGOCIOS = [
  ["juridico", "/inbox"],
  ["coberturas_medicas", "/panel/coberturas_medicas/chats"],
  ["agencia_0km", "/panel/agencia_0km/chats"],
  ["marketing", "/panel/marketing/chats"],
] as const;

const TABLA: [keyof typeof RUTAS, Record<string, string>, string][] = [
  ["/hoy/responder", {}, "?grupo=todas&atencion=esperan"],
  ["/conversaciones", { grupo: "captados" }, "?grupo=captados"],
  ["/conversaciones", { grupo: "posibles" }, "?grupo=prioritarios"],
  ["/conversaciones", { grupo: "escribieron" }, "?grupo=prioritarios"],
  ["/conversaciones", { grupo: "piden" }, "?grupo=prioritarios"],
  ["/conversaciones", { grupo: "agendaron" }, "?grupo=seguimiento"],
  ["/conversaciones", { grupo: "hablando" }, "?grupo=todas"],
  ["/conversaciones", {}, ""],
  ["/conversaciones", { grupo: "cualquiera" }, ""],
];

test("cada dirección vieja llega a su vista, en el mismo negocio", async () => {
  for (const [perfil, lista] of NEGOCIOS) {
    for (const [vieja, params, consulta] of TABLA) {
      assert.equal(await destino(vieja, { ...params, perfil }), `${lista}${consulta}`, `${vieja} ${perfil} ${params.grupo ?? ""}`);
    }
  }
  assert.equal(leerDireccion({}).grupo, "auto", "sin consulta elige el servidor");
});

test("sin negocio en la dirección, o con uno inválido, se usa el último", async () => {
  recordado = "marketing";
  for (const params of [{}, { perfil: "inventado" }, { perfil: ["juridico", "marketing"] }] as Record<string, string | string[]>[]) {
    assert.equal(await destino("/conversaciones", params), "/panel/marketing/chats");
    assert.equal(await destino("/hoy/responder", params), "/panel/marketing/chats?grupo=todas&atencion=esperan");
  }
});

test("sin ningún negocio se vuelve a elegir, y se guarda adónde iba", async () => {
  ruta = "/hoy/responder?perfil=inventado";
  assert.equal(await destino("/hoy/responder", { perfil: "inventado" }), `/perfiles?next=${encodeURIComponent(ruta)}`);
});

test("«volver» se conserva solo si es del panel", async () => {
  assert.equal(
    await destino("/hoy/responder", { perfil: "juridico", volver: "/hoy?perfil=juridico" }),
    "/inbox?grupo=todas&atencion=esperan&volver=%2Fhoy%3Fperfil%3Djuridico",
  );
  assert.equal(await destino("/conversaciones", { perfil: "marketing", volver: "/resumen" }), "/panel/marketing/chats?volver=%2Fresumen");
  for (const volver of ["https://otro.invalid", "//otro.invalid", "/\\otro.invalid", "/\t/otro.invalid", "javascript:alert(1)"]) {
    assert.equal(await destino("/conversaciones", { perfil: "juridico", volver }), "/inbox", JSON.stringify(volver));
  }
});

test("la sesión se exige antes de redirigir", async () => {
  for (const vieja of Object.keys(RUTAS) as (keyof typeof RUTAS)[]) {
    sesion = "sin_sesion";
    assert.equal(await destino(vieja, { perfil: "juridico" }), "/login");
    sesion = "no_comprobable";
    const pagina = ((await import(RUTAS[vieja])) as { default: Pagina }).default;
    assert.ok(await pagina({ searchParams: Promise.resolve({ perfil: "juridico" }) }), "muestra el aviso, sin redirigir");
  }
});
