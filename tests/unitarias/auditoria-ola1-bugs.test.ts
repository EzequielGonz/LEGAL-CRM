import { test } from "node:test";
import assert from "node:assert/strict";
import { armarColumna, decisionesDelPerfil, detectarDecisiones, type DatosDecisiones, type FilaDecision } from "@/lib/decisiones/reglas";
import { caeAGeminiTrasBarato, esTareaSencilla, ETIQUETA_USO_BARATO, etiquetaUsoRespaldo, preferenciaBarato } from "@/lib/jarvis/respaldo";

/** Auditoría ola 1 (20/12): bugs confirmados que son lógica pura. */

const AHORA = new Date("2026-12-20T12:00:00.000Z");

function datos(cambios: Partial<DatosDecisiones> = {}): DatosDecisiones {
  return {
    ahora: AHORA,
    secretos: { metaApp: true, marketingApp: true, marketingLineaPropia: true },
    firmasInvalidas: {},
    gemini: { vigente: false, okAt: null },
    claude: { hayClave: true, medido: true, estado: "libre", mesUsd: 3, mensualUsd: 30 },
    wasender: [],
    amenazas: {},
    pagosMeta: {},
    codigoAnterior: false,
    ...cambios,
  };
}

function rechazada(perfil: FilaDecision["perfil"], clave: string, firma: string): FilaDecision {
  return { perfil, clave, tipo: "requiere_dueno", titulo: "t", detalle: null, estado: "rechazada", firma, origen: "panel", decidido_at: AHORA.toISOString() };
}

test("agente barato: si Haiku falla se repite una vez con Gemini (no con el respaldo ni con propuestas guardadas)", () => {
  assert.equal(caeAGeminiTrasBarato({ etiqueta: ETIQUETA_USO_BARATO, respaldoUsado: false, hayGuardado: false }), true);
  assert.equal(caeAGeminiTrasBarato({ etiqueta: ETIQUETA_USO_BARATO, respaldoUsado: false, hayGuardado: true }), false);
  assert.equal(caeAGeminiTrasBarato({ etiqueta: etiquetaUsoRespaldo("limite"), respaldoUsado: true, hayGuardado: false }), false);
  // «Usar Claude» (sin etiqueta) no cae a Gemini: el dueño lo eligió.
  assert.equal(caeAGeminiTrasBarato({ etiqueta: null, respaldoUsado: false, hayGuardado: false }), false);
});

test("agente barato: la pantalla lee como el servidor (este navegador y, si no hay valor, la galleta)", () => {
  assert.equal(preferenciaBarato("1", null), true);
  assert.equal(preferenciaBarato("0", "ia_barato_jarvis=1"), false);
  assert.equal(preferenciaBarato(null, "x=2; ia_barato_jarvis=1"), true);
  assert.equal(preferenciaBarato(undefined, "ia_barato_jarvis=0"), false);
  assert.equal(preferenciaBarato(null, null), false);
});

test("agente barato: solo las preguntas son sencillas; las órdenes con verbos en voseo van al modelo completo", () => {
  for (const orden of ["Reactivá la línea de Wasender", "Apagá la línea de Wasender de Autos", "Archivá el contacto Juan", "Asigná el lead a Pedro", "Prendé el bot de Coberturas", "Derivá el chat a Laura", "Mové la cita al jueves", "¿Podés reactivar la línea?"]) {
    assert.equal(esTareaSencilla(orden), false, orden);
  }
  for (const pregunta of ["¿Cuántos captados hay hoy en jurídico?", "Qué pasó con las citas de mañana", "cuántas campañas en curso hay", "La línea de autos está conectada?"]) {
    assert.equal(esTareaSencilla(pregunta), true, pregunta);
  }
});

test("decisiones: la cruz sobre la clave de Meta que falta pospone hasta el día siguiente (no la apaga para siempre)", () => {
  const sinClave = { secretos: { metaApp: false, marketingApp: false, marketingLineaPropia: false } };
  const [hoy] = detectarDecisiones(datos(sinClave));
  assert.equal(hoy.firma, "falta:2026-12-20");
  assert.deepEqual(armarColumna([hoy], [rechazada("general", "secreto_meta_app", hoy.firma)], AHORA), []);
  const manana = new Date("2026-12-21T12:00:00.000Z");
  const [otroDia] = detectarDecisiones(datos({ ...sinClave, ahora: manana }));
  assert.equal(armarColumna([otroDia], [rechazada("general", "secreto_meta_app", hoy.firma)], manana).length, 1);
});

test("decisiones: un retenido por firma inválida de otro día vuelve a mostrar la alarma", () => {
  const [a] = detectarDecisiones(datos({ firmasInvalidas: { coberturas_medicas: { cantidad: 2, ultima: "2026-12-19T08:00:00.000Z" } } }));
  assert.equal(a.firma, "META_APP_SECRETS:2026-12-19");
  const [b] = detectarDecisiones(datos({ firmasInvalidas: { coberturas_medicas: { cantidad: 3, ultima: "2026-12-20T09:00:00.000Z" } } }));
  assert.equal(armarColumna([b], [rechazada("coberturas_medicas", "firma_meta_app", a.firma)], AHORA).length, 1);
});

test("decisiones: los retenidos sin perfil se ven solo en Jurídico (definición única), no en los cuatro perfiles", () => {
  const detectados = detectarDecisiones(datos({ firmasInvalidas: { general: { cantidad: 5, ultima: null } } }));
  assert.equal(detectados.length, 1);
  assert.equal(detectados[0].perfil, "juridico");
  assert.equal(detectados[0].clave, "firma_meta_app_sin_perfil");
  assert.match(detectados[0].titulo, /^Una línea sin perfil/);
  assert.equal(detectados[0].href, "/incidencias?vista=retenidos&perfil=juridico");
  assert.equal(decisionesDelPerfil(detectados, "juridico").length, 1);
  for (const otro of ["coberturas_medicas", "agencia_0km", "marketing"] as const) assert.equal(decisionesDelPerfil(detectados, otro).length, 0, otro);
});
