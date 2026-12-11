/**
 * 11/12 (Dirección): bloqueantes de seguridad del lote de integración.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { comprobarAsignacion, puedeActivarVersion } from "../../src/lib/agentes/servicio";
import { rubroIdDe } from "../../src/lib/agentes/rubro";

test("biblioteca: «gana biblioteca:X@N» sin evaluación aprobada no activa la versión", () => {
  const ag = { version: 5, publicacion: "publicado", version_aprobada: 4 };
  assert.equal(puedeActivarVersion(ag, { version: 5, ganoComparacion: true }), false);
  assert.equal(puedeActivarVersion(ag, { version: 5, ganoComparacion: true, evaluacionAprobada: true }), true);
  // Publicado no habilita cualquier versión: solo la aprobada.
  assert.equal(puedeActivarVersion(ag, { version: 5 }), false);
  assert.equal(puedeActivarVersion(ag, { version: 4 }), true);
  const rubro = rubroIdDe("juridico");
  assert.throws(
    () => comprobarAsignacion({ ...ag, rubro_id: rubro, rol: "derivado" }, { rubroId: rubro, version: 5, estado: "activa", ganoComparacion: true }),
    (e: any) => e.status === 409 && /evaluación/.test(e.message)
  );
});

test("biblioteca: la ruta de asignaciones pasa la evaluación y pide PIN", () => {
  const ruta = readFileSync("src/app/api/agentes/asignaciones/route.ts", "utf8");
  assert.match(ruta, /confirmPin\(/);
  assert.match(ruta, /evaluacionHabilitaVersion\(/);
  assert.match(ruta, /evaluacionAprobada = true/);
  assert.match(ruta, /comprobarAsignacion\(ag\.agente, \{[^}]*evaluacionAprobada/);
});

test("líneas: Penal no se registra ni por área, ni por conexión, ni por nombre", () => {
  const ruta = readFileSync("src/app/api/perfiles/[id]/lineas/route.ts", "utf8");
  assert.match(ruta, /requireSession\(/);
  assert.match(ruta, /esAreaArchivada\(area\)[\s\S]*status: 400/);
  assert.match(ruta, /esLineaPenal\(\{ area, label, credential_key: key \}\)/);
  const pantalla = readFileSync("src/components/perfiles/profile-settings.tsx", "utf8");
  assert.match(pantalla, /const areas = areasParaLineaNueva\(areasRecibidas\)/);
});

test("líneas: areasParaLineaNueva saca Penal del selector", async () => {
  const { areasParaLineaNueva, esLineaPenal } = await import("../../src/lib/juridico/linea-unica");
  assert.deepEqual(areasParaLineaNueva(["civil", "penal"]), ["civil"]);
  assert.equal(esLineaPenal({ area: "civil", credential_key: "WHATSAPP_PENAL" }), true);
  assert.equal(esLineaPenal({ area: "civil", label: "Penal viejo" }), true);
  assert.equal(esLineaPenal({ area: "civil", credential_key: "WHATSAPP_CIVIL", label: "Civil" }), false);
});

test("campañas: lanzar, pausar y reintentar limitados comprueban el perfil (400 sin perfil, 403 de otro)", async () => {
  const { controlPerfilCampana, perfilDelPedido, campanaEsDelPerfil } = await import("../../src/lib/campanas/perfil-campana");
  assert.equal(controlPerfilCampana("civil", null)?.status, 400);
  assert.equal(controlPerfilCampana("marketing", "juridico")?.status, 403);
  assert.equal(controlPerfilCampana("civil", "juridico"), null);
  assert.equal(controlPerfilCampana("penal", "juridico"), null);
  assert.equal(controlPerfilCampana("agencia_0km", "coberturas_medicas")?.status, 403);
  assert.equal(campanaEsDelPerfil(null, "marketing"), false);
  const url = "https://panel.example/api/campaigns/x/launch";
  assert.equal(perfilDelPedido({ cuerpo: { perfil: "marketing" }, url }), "marketing");
  assert.equal(perfilDelPedido({ cuerpo: { perfil: "otro" }, url }), null);
  assert.equal(perfilDelPedido({ cuerpo: {}, url: `${url}?perfil=agencia_0km` }), "agencia_0km");
  assert.equal(perfilDelPedido({ cuerpo: {}, url, referer: "https://panel.example/panel/marketing/campanas/1" }), "marketing");
  // Una página de otro sitio no cuenta.
  assert.equal(perfilDelPedido({ cuerpo: {}, url, referer: "https://otro.example/panel/marketing/campanas/1" }), null);
  for (const r of ["launch", "pause", "reintentar-limitados"]) {
    const ruta = readFileSync(`src/app/api/campaigns/[id]/${r}/route.ts`, "utf8");
    assert.match(ruta, /requireSession\(/, r);
    assert.match(ruta, /controlPerfilCampana\(/, r);
  }
});

test("cerebro/arreglar: reenviar seguimientos exige la confirmación también en el servidor", () => {
  const ruta = readFileSync("src/app/api/cerebro/arreglar/route.ts", "utf8");
  assert.match(ruta, /body\?\.confirmado !== true\)[^\n]*status: 409/);
  const pantalla = readFileSync("src/components/cerebro/cerebro-funciona.tsx", "utf8");
  assert.match(pantalla, /confirmado: true/);
});
