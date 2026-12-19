/**
 * Acción del chat confirmada dos veces (auditoría de Codex 12/12, arreglo 19/12): dos pestañas a
 * la vez o un reintento después de que falló guardar el estado dejan UNA sola anotación en la
 * bitácora. Sin base ni red: la base se simula en memoria con el índice único de la migración 0716.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PREFIJO_REFERENCIA_ACCION, decidirAccionChat, referenciaAccionChat, type DependenciasAccionChat } from "@/lib/claude/accion-chat";
import { empacarHerramientas, desempacarHerramientas } from "@/lib/claude/colaboracion";
import { TOPES_BITACORA, esAnotacionRepetida, type AnotacionCerebro } from "@/lib/cerebro/nucleo/bitacora";

const CHAT = "11111111-1111-4111-8111-111111111111";
const MENSAJE = "22222222-2222-4222-8222-222222222222";

function herramientasIniciales(): unknown[] {
  return (
    empacarHerramientas(["leer_resumen"], {
      modo: "solo",
      pasos: [],
      propuesta: null,
      geminiUsd: 0,
      acciones: [
        { id: "acc-1", tipo: "anotar_en_cerebro", resumen: "Probar el horario de la tarde", rubro: null, queAprendio: "Responden más a la tarde.", pendiente: null, estado: "propuesta" },
        { id: "acc-2", tipo: "anotar_en_cerebro", resumen: "Otra cosa", rubro: null, queAprendio: null, pendiente: "Revisar el lunes.", estado: "propuesta" },
      ],
    } as any) ?? []
  );
}

/** Base simulada: el mensaje y la bitácora, con el índice único parcial de la 0716. */
function baseSimulada(o: { fallaGuardar?: number; esperaLectura?: Promise<void> } = {}) {
  let herramientas: unknown = herramientasIniciales();
  const bitacora: AnotacionCerebro[] = [];
  let fallas = o.fallaGuardar ?? 0;
  const deps: DependenciasAccionChat = {
    leer: async (chatId, mensajeId) => {
      const copia = structuredClone(herramientas);
      if (o.esperaLectura) await o.esperaLectura;
      return chatId === CHAT && mensajeId === MENSAJE ? copia : undefined;
    },
    anotar: async (a) => {
      const unica = a.pieza === "chat_claude" && typeof a.referencia === "string" && a.referencia.startsWith(PREFIJO_REFERENCIA_ACCION);
      if (unica && bitacora.some((b) => b.pieza === a.pieza && b.referencia === a.referencia)) return { ok: true, repetida: true };
      bitacora.push(a);
      return { ok: true };
    },
    guardar: async (_c, _m, h) => {
      if (fallas > 0) {
        fallas--;
        throw new Error("La base no respondió.");
      }
      herramientas = h;
    },
  };
  return { deps, bitacora, estado: (id: string) => desempacarHerramientas(herramientas).colaboracion?.acciones.find((a) => a.id === id)?.estado };
}

test("dos pestañas confirman la misma acción a la vez: una sola anotación", async () => {
  let soltar!: () => void;
  const barrera = new Promise<void>((r) => (soltar = r));
  const b = baseSimulada({ esperaLectura: barrera });
  const pedido = { chatId: CHAT, mensajeId: MENSAJE, accionId: "acc-1", decision: "hecha" as const };
  const dos = Promise.all([decidirAccionChat(pedido, b.deps), decidirAccionChat(pedido, b.deps)]);
  soltar();
  const [r1, r2] = await dos;
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);
  assert.equal(b.bitacora.length, 1);
  assert.equal(b.estado("acc-1"), "hecha");
});

test("falla guardar el estado y el dueño reintenta: una sola anotación y queda hecha", async () => {
  const b = baseSimulada({ fallaGuardar: 1 });
  const pedido = { chatId: CHAT, mensajeId: MENSAJE, accionId: "acc-1", decision: "hecha" as const };
  await assert.rejects(decidirAccionChat(pedido, b.deps));
  assert.equal(b.bitacora.length, 1);
  assert.equal(b.estado("acc-1"), "propuesta");
  const r = await decidirAccionChat(pedido, b.deps);
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo, { ok: true, estado: "hecha", yaAnotada: true });
  assert.equal(b.bitacora.length, 1);
  assert.equal(b.estado("acc-1"), "hecha");
  // Ya decidida: un tercer intento responde 409 y no anota.
  assert.equal((await decidirAccionChat(pedido, b.deps)).status, 409);
  assert.equal(b.bitacora.length, 1);
});

test("dos acciones distintas del mismo mensaje se anotan las dos", async () => {
  const b = baseSimulada();
  await decidirAccionChat({ chatId: CHAT, mensajeId: MENSAJE, accionId: "acc-1", decision: "hecha" }, b.deps);
  await decidirAccionChat({ chatId: CHAT, mensajeId: MENSAJE, accionId: "acc-2", decision: "hecha" }, b.deps);
  assert.equal(b.bitacora.length, 2);
  assert.notEqual(b.bitacora[0].referencia, b.bitacora[1].referencia);
});

test("descartar no anota; mensaje que no existe da 404; si la bitácora falla no se guarda el estado", async () => {
  const b = baseSimulada();
  const r = await decidirAccionChat({ chatId: CHAT, mensajeId: MENSAJE, accionId: "acc-2", decision: "descartada" }, b.deps);
  assert.deepEqual(r, { status: 200, cuerpo: { ok: true, estado: "descartada" } });
  assert.equal(b.bitacora.length, 0);
  assert.equal(b.estado("acc-2"), "descartada");
  assert.equal((await decidirAccionChat({ chatId: CHAT, mensajeId: CHAT, accionId: "acc-1", decision: "hecha" }, b.deps)).status, 404);

  const c = baseSimulada();
  c.deps.anotar = async () => ({ ok: false, aviso: "Falta la tabla." });
  const r2 = await decidirAccionChat({ chatId: CHAT, mensajeId: MENSAJE, accionId: "acc-1", decision: "hecha" }, c.deps);
  assert.deepEqual(r2, { status: 502, cuerpo: { error: "Falta la tabla." } });
  assert.equal(c.estado("acc-1"), "propuesta");
});

test("referencia única: misma entrada, mismo texto; entra en el tope de la bitácora", () => {
  const r = referenciaAccionChat(CHAT, MENSAJE, "a".repeat(60));
  assert.equal(r, referenciaAccionChat(CHAT, MENSAJE, "a".repeat(60)));
  assert.ok(r.startsWith(PREFIJO_REFERENCIA_ACCION));
  assert.ok(r.length <= TOPES_BITACORA.referencia);
  assert.notEqual(referenciaAccionChat(CHAT, MENSAJE, "acc-1"), referenciaAccionChat(MENSAJE, CHAT, "acc-1"));
});

test("esAnotacionRepetida solo reconoce la violación de unicidad", () => {
  assert.equal(esAnotacionRepetida({ code: "23505" }), true);
  assert.equal(esAnotacionRepetida({ code: "42P01" }), false);
  assert.equal(esAnotacionRepetida(null), false);
});

test("migración 0716: índice único parcial con el mismo prefijo, repetible y sin borrados", () => {
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/0716_bitacora_accion_chat_unica.sql"), "utf8");
  const codigo = sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  assert.match(codigo, /create unique index if not exists cerebro_bitacora_accion_chat_unica/);
  assert.ok(codigo.includes(`referencia like '${PREFIJO_REFERENCIA_ACCION}%'`));
  assert.match(codigo, /pieza = 'chat_claude'/);
  assert.doesNotMatch(codigo, /\b(delete|drop|truncate|grant)\b/i);
});
