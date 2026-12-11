/**
 * Aviso único del sistema (11/12): un renglón con el problema principal, «y N más», enlace a Salud,
 * y cierre por el día que vuelve si aparece algo nuevo. También el texto de la IA sin crédito.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  armarAvisoUnico,
  CLAVE_CODIGO_INGRESO,
  debeMostrarse,
  diaArgentina,
  leerCierre,
  textoResto,
  valorCierre,
} from "@/lib/salud/aviso-unico";
import { evaluarSalud, lecturaSimple, type ItemSalud } from "@/lib/salud/reglas";

const it = (clave: string, estado: ItemSalud["estado"], titulo = clave, perfil?: string): ItemSalud => ({ clave, estado, titulo, detalle: "", ...(perfil ? { perfil } : {}) });

test("sin nada para avisar no hay aviso", () => {
  assert.equal(armarAvisoUnico([it("latido", "verde")], { slug: "juridico" }), null);
});

test("el principal es el primer rojo, aunque haya amarillos antes; «y N más» cuenta el resto", () => {
  const a = armarAvisoUnico([it("pausa", "amarillo", "Respuestas en pausa."), it("latido", "rojo", "El servidor no corre"), it("x", "verde")], { slug: "juridico" })!;
  assert.equal(a.tono, "rojo");
  assert.equal(a.principal, "El servidor no corre");
  assert.equal(a.resto, 1);
  assert.equal(a.rojos, 1);
  assert.equal(a.href, "/salud?perfil=juridico");
  assert.equal(textoResto(a.resto), "y 1 más");
  assert.equal(textoResto(0), "");
});

test("el código de ingreso anterior es un ítem más (amarillo), no una franja aparte", () => {
  const solo = armarAvisoUnico([], { slug: "agencia_marketing", codigoAnterior: true })!;
  assert.equal(solo.tono, "amarillo");
  assert.match(solo.principal, /código de ingreso/);
  assert.ok(solo.firma.some((k) => k.includes(CLAVE_CODIGO_INGRESO)));
  // Con un rojo, el código no tapa al problema que frena.
  const conRojo = armarAvisoUnico([it("latido", "rojo", "Frena")], { slug: "juridico", codigoAnterior: true })!;
  assert.equal(conRojo.principal, "Frena");
  assert.equal(conRojo.resto, 1);
});

test("cerrado hoy: no vuelve con lo mismo; vuelve con un problema nuevo, con un cambio de rojo o al otro día", () => {
  const hoy = "2026-12-11";
  const firma = ["/latido:rojo", "juridico/cuarentena:rojo"];
  const cierre = decodeURIComponent(valorCierre(firma, null, hoy));
  assert.equal(debeMostrarse(firma, cierre, hoy), false);
  assert.equal(debeMostrarse([...firma, "/pausa:amarillo"], cierre, hoy), true);
  assert.equal(debeMostrarse(["/latido:rojo"], cierre, hoy), false);
  assert.equal(debeMostrarse(firma, cierre, "2026-12-12"), true);
  assert.equal(debeMostrarse(firma, null, hoy), true);
  assert.equal(debeMostrarse(firma, "basura", hoy), true);
  assert.equal(debeMostrarse([], null, hoy), false);
});

test("cerrar en otro perfil suma las claves del día; de otro día, empieza de cero", () => {
  const primero = valorCierre(["/latido:rojo"], null, "2026-12-11");
  const segundo = valorCierre(["vita/linea:rojo"], primero, "2026-12-11");
  assert.deepEqual([...leerCierre(segundo)!.claves].sort(), ["/latido:rojo", "vita/linea:rojo"]);
  const otroDia = valorCierre(["vita/linea:rojo"], primero, "2026-12-12");
  assert.deepEqual([...leerCierre(otroDia)!.claves], ["vita/linea:rojo"]);
});

test("el día es el de la Argentina (corta a medianoche de acá, no en UTC)", () => {
  assert.equal(diaArgentina(new Date("2026-12-12T02:00:00Z")), "2026-12-11");
  assert.equal(diaArgentina(new Date("2026-12-12T03:30:00Z")), "2026-12-12");
});

test("IA sin crédito: el texto simple dice lo que pasa hoy, sin «La IA tuvo 0 errores»", () => {
  const datos = {
    ahora: new Date("2026-12-11T15:00:00Z"),
    ultimoLatido: "2026-12-11T14:59:00Z",
    pausa: { ia: false, envios: false },
    cuarentena24h: { cantidad: 0, motivo: null },
    secretoMeta: true,
    ultimoEntrante: null,
    perfiles: [],
    turnos24h: { errores: 3, total: 10, ultimo: { conversacionId: "c9", contactoId: "p9", perfil: "Coberturas", perfilSlug: "coberturas", error: "402 Payment Required: prepayment credits are depleted", at: "2026-12-11T14:00:00Z" } },
    presupuestosAtrasados: 0,
  } as Parameters<typeof evaluarSalud>[0];
  const items = evaluarSalud(datos);
  const i = items.find((x) => x.clave === "errores_ia")!;
  assert.equal(i.estado, "rojo");
  assert.doesNotMatch(i.detalle, /De \d+ turnos/);
  const l = lecturaSimple(i);
  assert.doesNotMatch(l.que, /tuvo \d+ error/);
  assert.match(l.que, /sin crédito/);
  // Afecta a todos los rubros: sin perfil y sin enlace a un chat de otro rubro.
  assert.equal(i.perfil, undefined);
  assert.doesNotMatch(i.href ?? "", /conversacion/);
  // Con la marca vigente no se duplica.
  const conMarca = evaluarSalud({ ...datos, iaSinCredito: true });
  assert.equal(conMarca.filter((x) => /sin crédito/.test(x.titulo)).length, 1);
  // Sin turnos con error pero con la marca vigente, igual se avisa.
  const sinTurnos = evaluarSalud({ ...datos, iaSinCredito: true, turnos24h: { errores: 0, total: 0 } });
  assert.equal(sinTurnos.find((x) => x.clave === "ia_credito")?.estado, "rojo");
});
