import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estadoDeCanal, resumenDeCanales } from "@/lib/canales-estado";
import { evaluarSalud } from "@/lib/salud/reglas";

const ENV = { WHATSAPP_MARKETING_ACCESS_TOKEN: "x", WHATSAPP_MARKETING_PHONE_NUMBER_ID: "1", FACEBOOK_MARKETING_PAGE_ACCESS_TOKEN: "y" };
const wa = { area: "marketing", type: "whatsapp" };

test("canal: con credenciales pero las dos líneas apagadas no dice «Conectado»", () => {
  const e = estadoDeCanal(wa, [{ activa: false, ok: null }, { activa: false, ok: null }], ENV);
  assert.equal(e.clave, "sin_linea_activa");
  assert.equal(e.funciona, false);
  assert.doesNotMatch(e.etiqueta, /^Conectado/);
});

test("canal: línea activa con el token rechazado dice que no puede enviar y por qué", () => {
  const e = estadoDeCanal(wa, [{ activa: true, ok: false, etiqueta: "Token inválido o vencido" }], ENV);
  assert.equal(e.clave, "linea_con_problema");
  assert.equal(e.tono, "rojo");
  assert.equal(e.etiqueta, "No puede enviar: token inválido o vencido");
});

test("canal: «Conectado» solo con una línea activa confirmada por Meta", () => {
  assert.equal(estadoDeCanal(wa, [{ activa: false, ok: null }, { activa: true, ok: true }], ENV).clave, "conectado");
  assert.equal(estadoDeCanal(wa, [{ activa: true, ok: null }], ENV).clave, "sin_comprobar");
  assert.equal(estadoDeCanal(wa, null, ENV).clave, "sin_comprobar");
  assert.equal(estadoDeCanal(wa, [{ activa: true, ok: true }], {}).clave, "sin_conectar");
});

test("canal: la landing recibe siempre; Instagram y Facebook dicen «credenciales cargadas», no «Conectado»", () => {
  assert.equal(estadoDeCanal({ area: "marketing", type: "landing" }, [], {}).funciona, true);
  const fb = estadoDeCanal({ area: "marketing", type: "facebook" }, [], ENV);
  assert.equal(fb.etiqueta, "Credenciales cargadas");
  assert.equal(fb.funciona, false);
});

test("resumen de canales: cuenta los que funcionan y avisa los que no pueden enviar", () => {
  const estados = [
    estadoDeCanal(wa, [{ activa: true, ok: false, etiqueta: "Sin acceso al número" }], ENV),
    estadoDeCanal({ area: "marketing", type: "landing" }, [], ENV),
    estadoDeCanal({ area: "marketing", type: "instagram" }, [], {}),
  ];
  assert.equal(resumenDeCanales(estados), "1 de 3 canales funcionan · 1 no puede enviar");
  assert.equal(resumenDeCanales([]), "Sin canales cargados");
});

test("Configuración ya no muestra «Conectado» por tener credenciales", () => {
  for (const ruta of ["src/components/configuracion/configuracion-perfil.tsx", "src/app/(dashboard)/configuracion/page.tsx"]) {
    const codigo = readFileSync(ruta, "utf8");
    assert.doesNotMatch(codigo, /is_connected \? "Conectado"/);
    // La llamada, no el nombre: el import solo ya alcanzaba.
    assert.match(codigo, /await conEstadoComprobado\(/);
  }
});

test("Salud: un perfil con credenciales y sin línea activa queda en rojo", () => {
  const base: any = {
    ahora: new Date("2026-12-04T15:00:00Z"),
    ultimoLatido: "2026-12-04T14:59:30Z",
    pausa: { ia: false, envios: false, problema: null },
    cuarentena24h: { cantidad: 0, motivo: null },
    secretoMeta: true,
    ultimoEntrante: "2026-12-04T14:00:00Z",
    perfiles: [{ slug: "marketing", nombre: "Marketing", whatsapp: true, agenteActivo: true, agenteListo: true, faltante: [] }],
    turnos24h: { errores: 0, total: 5 },
    presupuestosAtrasados: 0,
  };
  const con = evaluarSalud({ ...base, perfilesSinLineaActiva: ["marketing"] });
  const item = con.find((i) => i.clave === "whatsapp_marketing");
  assert.equal(item?.estado, "rojo");
  assert.match(item?.titulo ?? "", /no tiene una línea de WhatsApp activa/);
  assert.equal(evaluarSalud({ ...base, perfilesSinLineaActiva: null }).find((i) => i.clave === "whatsapp_marketing"), undefined);
  assert.equal(evaluarSalud({ ...base, perfilesSinLineaActiva: [] }).find((i) => i.clave === "whatsapp_marketing"), undefined);
});
