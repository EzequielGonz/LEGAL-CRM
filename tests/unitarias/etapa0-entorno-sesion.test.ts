import { test } from "node:test";
import assert from "node:assert/strict";
import { hmacBase64Url, readSignedSession, signSession, type SessionPayload } from "@/lib/acceso/session";

/** Etapa 0B: la preview firma sus sesiones aparte. En producción la firma no cambia. */
process.env.SESSION_SECRET = "secreto-ficticio-de-prueba";
const PAYLOAD = { sid: "sesion-ficticia", v: 1, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 } as unknown as SessionPayload;

async function en<T>(vercel: string | undefined, fn: () => Promise<T>): Promise<T> {
  const antes = process.env.VERCEL_ENV;
  if (vercel === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = vercel;
  try {
    return await fn();
  } finally {
    if (antes === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = antes;
  }
}

test("producción y desarrollo firman igual que siempre", async () => {
  for (const e of ["production", undefined]) {
    const cookie = await en(e, () => signSession(PAYLOAD));
    const [cuerpo, firma] = cookie.split(".");
    assert.equal(firma, await hmacBase64Url("sesion", cuerpo), "las sesiones ya abiertas siguen valiendo");
  }
});

test("una sesión de la preview no abre producción, ni al revés", async () => {
  const dePreview = await en("preview", () => signSession(PAYLOAD));
  const deProd = await en("production", () => signSession(PAYLOAD));
  assert.equal(await en("production", () => readSignedSession(dePreview)), null);
  assert.equal(await en("preview", () => readSignedSession(deProd)), null);
  assert.ok(await en("preview", () => readSignedSession(dePreview)));
  assert.ok(await en("production", () => readSignedSession(deProd)));
});
