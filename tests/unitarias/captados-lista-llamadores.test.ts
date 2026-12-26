/**
 * 24/12 (RES-LLAMADA): Contactos → Captados y «Revisar captados viejos» le avisan a `estadoLlamada` si la persona
 * sigue derivada. La base se simula con `fetch`: no sale a la red. Datos inventados.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { listarCaptados, listarRevision } from "@/lib/captacion/lista";

const RUBRO = "rubro-prueba";
const persona = (id: string, derivation_state: string) => ({
  id,
  rubro_id: RUBRO,
  contact_id: `c-${id}`,
  conversation_id: null,
  area: null,
  captured_at: "2026-12-01T10:00:00Z",
  capture_reason: null,
  post_derivation_state: "contactado_por_profesional",
  derivation_state,
  contacts: { full_name: "Persona de prueba" },
  capture_events: [],
});

async function conBaseSimulada<T>(leer: () => Promise<T>): Promise<T> {
  const antes = { fetch: globalThis.fetch, url: process.env.NEXT_PUBLIC_SUPABASE_URL, clave: process.env.SUPABASE_SERVICE_ROLE_KEY };
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://base.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "prueba";
  globalThis.fetch = (async (entrada: RequestInfo | URL) => {
    const tabla = new URL(String(entrada)).pathname.split("/").pop();
    const filas = tabla === "opportunities" ? [persona("sigue", "derivado"), persona("deshecha", "no_derivado")] : [];
    return new Response(JSON.stringify(filas), { status: 200, headers: { "content-type": "application/json", "content-range": `0-1/${filas.length}` } });
  }) as typeof fetch;
  try {
    return await leer();
  } finally {
    globalThis.fetch = antes.fetch;
    if (antes.url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = antes.url;
    if (antes.clave === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = antes.clave;
  }
}

const textos = (filas: { id: string; llamada: { texto: string } }[]) => Object.fromEntries(filas.map((f) => [f.id, f.llamada.texto]));
const ESPERADO = { sigue: "Llamada hecha", deshecha: "Sin llamada agendada" };

test("Captados: al deshacer la derivación deja de decir «Llamada hecha»", async () => {
  const r = await conBaseSimulada(() => listarCaptados(RUBRO));
  assert.equal(r.error, null);
  assert.deepEqual(textos(r.filas), ESPERADO);
});

test("Revisar captados viejos: al deshacer la derivación deja de decir «Llamada hecha»", async () => {
  const r = await conBaseSimulada(() => listarRevision(RUBRO));
  assert.equal(r.error, null);
  assert.deepEqual(textos(r.pendientes), ESPERADO);
});
