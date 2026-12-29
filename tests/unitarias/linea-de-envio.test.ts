import test from "node:test";
import assert from "node:assert/strict";
import { entroPorOtroNumero, lineaDeEnvio } from "@/lib/linea-de-envio";
import { profileIdForArea } from "@/lib/profiles";

const linea = (id: string, extra: Record<string, unknown> = {}) => ({ id, rubro_id: profileIdForArea("civil"), area: "civil", label: id, credential_key: `PRUEBA_${id}`, active: true, answers_with_agent: true, ...extra });
const base = (lineas: unknown[]) => ({ from: () => ({ select: () => ({ order: async () => ({ data: lineas, error: null }) }) }) }) as any;

test("Civil y Penal comparten área y línea: un chat de Penal con la línea apagada sale por la de Civil", async () => {
  const lineas = [linea("vieja", { area: "penal", active: false }), linea("nueva")];
  const r = await lineaDeEnvio({ area: "penal", line_id: "vieja" }, base(lineas));
  assert.equal(r.ok && r.line?.id, "nueva");
});

test("la línea de Penal, en desuso, no cuenta como línea nueva", async () => {
  const vieja = linea("vieja", { active: false });
  const penal = linea("penal", { area: "penal" });
  assert.equal((await lineaDeEnvio({ area: "civil", line_id: "vieja" }, base([vieja, penal]))).ok, false);
  const r = await lineaDeEnvio({ area: "civil", line_id: "vieja" }, base([vieja, penal, linea("nueva")]));
  assert.equal(r.ok && r.line?.id, "nueva");
});

test("el número por el que escribió la persona: solo frena si se sabe y es otro", (t) => {
  process.env.PRUEBA_A_PHONE_NUMBER_ID = "111";
  t.after(() => delete process.env.PRUEBA_A_PHONE_NUMBER_ID);
  const a = { credential_key: "PRUEBA_A" };
  assert.equal(entroPorOtroNumero({ phone_number_id: "222" }, "civil", a), true);
  assert.equal(entroPorOtroNumero({ phone_number_id: "111" }, "civil", a), false);
  assert.equal(entroPorOtroNumero({}, "civil", a), false);
  assert.equal(entroPorOtroNumero({ phone_number_id: "222" }, "civil", { credential_key: "PRUEBA_SIN_VARIABLE" }), false);
});

test("chat sin línea: sin ninguna cargada sigue por la conexión de siempre; con líneas cargadas busca la activa", async () => {
  const chat = { area: "civil", line_id: null };
  assert.deepEqual(await lineaDeEnvio(chat, base([])), { ok: true, line: null });
  const unica = await lineaDeEnvio(chat, base([linea("nueva")]));
  assert.equal(unica.ok && unica.line?.id, "nueva");
  assert.equal((await lineaDeEnvio(chat, base([linea("a"), linea("b")]))).ok, false);
  // La conexión de siempre apagada no se usa, ni para contestar.
  const apagada = linea("vieja", { credential_key: "WHATSAPP_CIVIL", active: false });
  assert.equal((await lineaDeEnvio(chat, base([apagada]), { conexionDeSiempre: true })).ok, false);
});
