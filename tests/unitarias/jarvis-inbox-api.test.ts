import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../../src/app/api/jarvis/mensaje/route";
import { invalidateSessionVersionCache, SESSION_COOKIE, signSession } from "../../src/lib/acceso/session";
import { SLUGS_PERFIL } from "../../src/lib/marca";
import { rutaDePerfil } from "../../src/lib/perfil-ruta";

test("la API de Jarvis aplica el aislamiento de /inbox después de comprobar una sesión", async (t) => {
  const env = ["SESSION_SECRET", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"] as const;
  const anterior = env.map((key) => process.env[key]);
  process.env.SESSION_SECRET = "solo-pruebas-de-jarvis";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://sesion.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "clave-ficticia";
  invalidateSessionVersionCache();

  const consultas: string[] = [];
  const red = t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = String(input);
    consultas.push(url);
    assert.equal(url, "https://sesion.invalid/rest/v1/access_pin?select=session_version&id=eq.true");
    return Response.json([{ session_version: 1 }]);
  });

  try {
    const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba-jarvis" });
    const pedir = (body: object, autenticada = true) => POST(new Request("http://localhost/api/jarvis/mensaje", {
      method: "POST",
      headers: { "content-type": "application/json", ...(autenticada ? { cookie: SESSION_COOKIE + "=" + token } : {}) },
      body: JSON.stringify(body),
    }));

    const sinSesion = await pedir({ ruta: "/inbox", perfil: "marketing" }, false);
    assert.equal(sinSesion.status, 401);
    assert.equal((await sinSesion.json()).code, "sesion_ausente");

    // Un pedido sin texto válido se detiene antes de consultar IA o datos.
    for (const ruta of ["/inbox", "/inbox/", "/inbox?perfil=marketing", "/inbox#pendientes"]) {
      for (const perfil of SLUGS_PERFIL) {
        const respuesta = await pedir({ alcance: "perfil", perfil, ruta });
        assert.equal(respuesta.status, 400);
        assert.match((await respuesta.json()).error, perfil === "juridico" ? /Escribí qué necesitás/ : /El perfil no coincide/, ruta + " " + perfil);
      }
    }

    for (const perfil of SLUGS_PERFIL) {
      const ruta = rutaDePerfil(perfil, "chats");
      for (const otro of SLUGS_PERFIL) {
        const respuesta = await pedir({ perfil: otro, ruta });
        assert.equal(respuesta.status, 400);
        assert.match((await respuesta.json()).error, perfil === otro ? /Escribí qué necesitás/ : /El perfil no coincide/);
      }
    }

    // Un pedido completo con texto válido también se rechaza antes de elegir motor o consultar datos.
    for (const perfil of SLUGS_PERFIL.filter((slug) => slug !== "juridico")) {
      const respuesta = await pedir({
        alcance: "perfil",
        perfil,
        ruta: "/inbox",
        mensajes: [{ rol: "usuario", texto: "Mostrame los pendientes de este perfil." }],
      });
      assert.equal(respuesta.status, 400);
      assert.match((await respuesta.json()).error, /El perfil no coincide/);
    }
    const general = await pedir({ alcance: "todos", ruta: "/inbox" });
    assert.equal(general.status, 400);
    assert.match((await general.json()).error, /Escribí qué necesitás/);
    assert.equal(red.mock.callCount(), 1);
    assert.equal(consultas.length, 1);
  } finally {
    invalidateSessionVersionCache();
    for (let index = 0; index < env.length; index++) {
      const valor = anterior[index];
      if (valor === undefined) delete process.env[env[index]];
      else process.env[env[index]] = valor;
    }
  }
});
