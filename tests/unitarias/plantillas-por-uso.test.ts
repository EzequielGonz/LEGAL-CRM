import test from "node:test";
import assert from "node:assert/strict";
import {
  USOS,
  armarMatriz,
  cualSale,
  fuentesSugeridas,
  esDelPerfil,
  lineasVigentes,
  motivoOtroRubro,
  motivoRevision,
  ordenParaElMotor,
  type AsignacionUso,
  type LineaMatriz,
  type PlantillaMatriz,
} from "@/lib/plantillas/por-uso";
import { TEMPLATE_PURPOSES, purposeInfo } from "@/lib/plantillas/catalogo";

const A = (id: string, created_at: string, extra: Partial<AsignacionUso> = {}): AsignacionUso => ({
  id,
  line_id: "L1",
  purpose: "seguimiento",
  template_id: `T-${id}`,
  variable_sources: ["contacto.nombre"],
  active: true,
  created_at,
  ...extra,
});

test("por uso: el orden es primer mensaje, seguimiento, recontacto y reapertura", () => {
  assert.deepEqual(
    USOS.map((u) => u.key),
    ["primer_mensaje", "seguimiento", "seguimiento_3", "recontacto", "reapertura"]
  );
  // Cada uso es un propósito habilitado del catálogo (reapertura se suma el 05/12).
  for (const u of USOS) assert.equal(purposeInfo(u.purpose)?.enabled, true, u.purpose);
  assert.ok(TEMPLATE_PURPOSES.some((p) => p.key === "reapertura"));
});

test("por uso: el motor pone primero la elegida y después la más nueva", () => {
  const vieja = A("vieja", "2026-10-24T10:00:00Z");
  const nueva = A("nueva", "2026-11-25T10:00:00Z");
  const apagada = A("apagada", "2026-12-01T10:00:00Z", { active: false });
  assert.deepEqual(ordenParaElMotor([vieja, nueva, apagada]).map((a) => a.id), ["nueva", "vieja"]);
  const elegida = { ...vieja, preferida: true };
  assert.deepEqual(ordenParaElMotor([elegida, nueva]).map((a) => a.id), ["vieja", "nueva"]);
});

test("por uso: cuál sale hoy y qué avisa", () => {
  const ok = () => true;
  assert.equal(cualSale([], ok).estado, "sin_plantilla");

  const una = cualSale([A("a", "2026-11-01")], ok);
  assert.equal(una.estado, "unica");
  assert.equal(una.aviso, null);

  const dos = cualSale([A("a", "2026-10-01"), A("b", "2026-11-01")], ok);
  assert.equal(dos.estado, "mas_nueva");
  assert.equal(dos.sale?.id, "b");
  assert.match(dos.aviso ?? "", /Hay 2 y ninguna elegida/);

  const elegida = cualSale([A("a", "2026-10-01", { preferida: true }), A("b", "2026-11-01")], ok);
  assert.equal(elegida.estado, "elegida");
  assert.equal(elegida.sale?.id, "a");

  // La elegida no sirve (por ejemplo, Meta la pausó): sale la otra y se avisa.
  const reemplazo = cualSale([A("a", "2026-10-01", { preferida: true }), A("b", "2026-11-01")], (x) => x.id !== "a");
  assert.equal(reemplazo.estado, "reemplazo");
  assert.equal(reemplazo.sale?.id, "b");

  const ninguna = cualSale([A("a", "2026-10-01")], () => false);
  assert.equal(ninguna.estado, "ninguna_valida");
  assert.equal(ninguna.sale, null);
});

test("por uso: fuentes sugeridas según la cantidad de variables", () => {
  assert.deepEqual(fuentesSugeridas(0), []);
  assert.deepEqual(fuentesSugeridas(1), ["contacto.nombre"]);
  assert.deepEqual(fuentesSugeridas(2), ["contacto.nombre", "perfil.presentacion"]);
  assert.deepEqual(fuentesSugeridas(3), ["contacto.nombre", "perfil.presentacion", "perfil.marca"]);
  assert.equal(fuentesSugeridas(4).length, 4);
});

test("por uso: Autos no promete financiación ni entrega rápida", () => {
  const texto =
    "Hola {{1}}, soy {{2}}, de la concesionaria. Ayudamos a conseguir 0 km con financiación y entrega rápida. ¿Estás pensando en cambiar el auto este año?";
  const motivo = motivoRevision("agencia_0km", texto);
  assert.ok(motivo);
  assert.match(motivo!, /financiación y entrega rápida/);
  assert.match(motivo!, /Autos no promete/);
  // Un consejo sobre financiación no es una promesa.
  assert.equal(motivoRevision("agencia_0km", "Antes de elegir financiación, mirá el costo total."), null);
  assert.equal(motivoRevision("agencia_0km", "Tenemos stock disponible y cuotas sin interés"), motivoRevision("agencia_0km", "stock disponible, cuotas sin interés"));
  // En otro rubro, «financiación» no se marca; «garantizado» se marca en todos.
  assert.equal(motivoRevision("coberturas_medicas", "Te ayudamos con la financiación"), null);
  assert.match(motivoRevision("juridico", "Resultado garantizado") ?? "", /garantizado/);
  assert.equal(motivoRevision("agencia_0km", ""), null);
});

test("por uso: la línea de Penal archivada no aparece", () => {
  const lineas: LineaMatriz[] = [
    { id: "civil", label: "Civil", area: "civil", credential_key: "WHATSAPP_CIVIL", active: true },
    { id: "penal", label: "Penal", area: "civil", credential_key: "WHATSAPP_PENAL", active: false },
    { id: "penal2", label: "Penal", area: "civil", credential_key: "WHATSAPP_PENAL", active: true },
  ];
  assert.deepEqual(lineasVigentes(lineas).map((l) => l.id), ["civil"]);
});

test("por uso: la matriz muestra cuál sale, avisos y la plantilla en revisión", () => {
  const lineas: LineaMatriz[] = [{ id: "L1", label: "Autos", area: "agencia_0km", credential_key: "WHATSAPP_AGENCIA_0KM", active: true }];
  const base = {
    language: "es_AR",
    status: "APPROVED",
    variables: { bodyVariables: ["1"], format: "POSITIONAL" as const },
    campaign_compatible: true,
    missing_since: null,
    lines: ["L1"],
  };
  const plantillas: PlantillaMatriz[] = [
    {
      ...base,
      id: "T1",
      name: "autos_base_fria_a",
      body_text: "Hola {{1}}, 0 km con financiación y entrega rápida.",
      assignments: [{ id: "a1", line_id: "L1", purpose: "campana", template_id: "T1", variable_sources: ["contacto.nombre"], active: true, created_at: "2026-11-01" }],
    },
    {
      ...base,
      id: "T2",
      name: "autos_seguimiento",
      body_text: "Hola {{1}}, ¿pudiste ver lo que te mandé?",
      assignments: [
        { id: "a2", line_id: "L1", purpose: "seguimiento", template_id: "T2", variable_sources: ["contacto.nombre"], active: true, created_at: "2026-11-01" },
      ],
    },
    {
      ...base,
      id: "T3",
      name: "autos_seguimiento_b",
      body_text: "Hola {{1}}, sigo por acá.",
      assignments: [
        { id: "a3", line_id: "L1", purpose: "seguimiento", template_id: "T3", variable_sources: ["contacto.nombre"], active: true, created_at: "2026-11-20" },
      ],
    },
    { ...base, id: "T4", name: "pausada", status: "PAUSED", body_text: "x", assignments: [] },
  ];
  const m = armarMatriz(lineas, plantillas, "agencia_0km");
  assert.deepEqual(m.lineas, [{ id: "L1", label: "Autos" }]);
  const fila = (k: string) => m.filas.find((f) => f.key === k)!.celdas[0];

  assert.equal(fila("primer_mensaje").estado, "unica");
  assert.equal(fila("primer_mensaje").sale?.name, "autos_base_fria_a");
  assert.match(fila("primer_mensaje").sale?.revision ?? "", /financiación/);

  assert.equal(fila("seguimiento").estado, "mas_nueva");
  assert.equal(fila("seguimiento").sale?.name, "autos_seguimiento_b");

  assert.equal(fila("recontacto").estado, "sin_plantilla");
  assert.equal(fila("reapertura").estado, "sin_plantilla");
  // Para elegir se ofrecen las aprobadas de la cuenta de la línea (no la pausada sin asignar).
  assert.ok(!fila("recontacto").opciones.some((o) => o.name === "pausada"));
  assert.equal(fila("recontacto").opciones.length, 3);
  assert.deepEqual(fila("recontacto").opciones[0].fuentes, ["contacto.nombre"]);

  assert.deepEqual(m.enRevision.map((t) => t.name), ["autos_base_fria_a"]);
});

test("por uso: el motivo guardado en la base tiene prioridad", () => {
  const lineas: LineaMatriz[] = [{ id: "L1", label: "Civil", area: "civil", credential_key: "WHATSAPP_CIVIL", active: true }];
  const m = armarMatriz(
    lineas,
    [
      {
        id: "T1",
        name: "jur_x",
        language: "es_AR",
        status: "APPROVED",
        body_text: "Hola",
        variables: { bodyVariables: [], format: "POSITIONAL" },
        campaign_compatible: true,
        missing_since: null,
        lines: ["L1"],
        assignments: [],
        revision_motivo: "Marcada a mano",
      },
    ],
    "juridico"
  );
  assert.deepEqual(m.enRevision.map((t) => t.motivo), ["Marcada a mano"]);
});

test("por uso: con la cuenta de Meta compartida, Jurídico no ve ni puede elegir plantillas de Autos", () => {
  const lineas: LineaMatriz[] = [{ id: "L1", label: "Civil", area: "civil", credential_key: "WHATSAPP_CIVIL", active: true }];
  const base = {
    language: "es_AR",
    status: "APPROVED",
    variables: { bodyVariables: [], format: "POSITIONAL" as const },
    campaign_compatible: true,
    missing_since: null,
    lines: ["L1"],
  };
  const plantillas: PlantillaMatriz[] = [
    { ...base, id: "TA", name: "autos_base_fria_a", body_text: "0 km con financiación y entrega rápida.", assignments: [] },
    // Asignada por error a una línea de Jurídico: igual no se ofrece (la marca manda).
    {
      ...base,
      id: "TB",
      name: "autos_seguimiento",
      body_text: "Hola",
      assignments: [{ id: "b1", line_id: "L1", purpose: "seguimiento", template_id: "TB", variable_sources: [], active: true, created_at: "2026-11-01" }],
    },
    { ...base, id: "TJ", name: "jur_bienvenida", body_text: "Hola, te escribe el estudio.", assignments: [] },
    { ...base, id: "TS", name: "sin_marca", body_text: "Hola", assignments: [] },
    {
      ...base,
      id: "TM",
      name: "sin_marca_asignada",
      body_text: "Hola, resultado garantizado.",
      assignments: [{ id: "m1", line_id: "L1", purpose: "campana", template_id: "TM", variable_sources: [], active: true, created_at: "2026-11-01" }],
    },
  ];
  const m = armarMatriz(lineas, plantillas, "juridico");
  const nombres = m.filas.find((f) => f.key === "seguimiento")!.celdas[0].opciones.map((o) => o.name).sort();
  assert.deepEqual(nombres, ["jur_bienvenida", "sin_marca_asignada"]);
  assert.equal(m.filas.find((f) => f.key === "seguimiento")!.celdas[0].estado, "sin_plantilla");
  // El aviso de Autos no aparece en Jurídico; el de la plantilla propia, sí.
  assert.deepEqual(m.enRevision.map((t) => t.name), ["sin_marca_asignada"]);

  assert.equal(esDelPerfil(plantillas[0], "juridico"), false);
  assert.equal(esDelPerfil(plantillas[0], "agencia_0km"), true);
  assert.equal(esDelPerfil(plantillas[3], "juridico"), false);
  assert.equal(esDelPerfil(plantillas[4], "juridico"), true);
});

test("por uso: el servidor rechaza elegir una plantilla de otro rubro", () => {
  assert.match(motivoOtroRubro("autos_base_fria_a", "juridico", true) ?? "", /otro perfil/);
  assert.match(motivoOtroRubro("cob_bienvenida", "agencia_0km", false) ?? "", /otro perfil/);
  assert.match(motivoOtroRubro("bienvenida", "juridico", false) ?? "", /marca de este perfil/);
  assert.equal(motivoOtroRubro("bienvenida", "juridico", true), null);
  assert.equal(motivoOtroRubro("jur_bienvenida", "juridico", false), null);
  assert.equal(motivoOtroRubro("seguimiento_mkt", "marketing", false), null);
});

test("por uso: cada opción que no se puede usar dice por qué", () => {
  const lineas: LineaMatriz[] = [{ id: "L1", label: "Civil", area: "civil", credential_key: "WHATSAPP_CIVIL", active: true }];
  const m = armarMatriz(
    lineas,
    [
      {
        id: "TP",
        name: "jur_pausada",
        language: "es_AR",
        status: "PAUSED",
        body_text: "Hola",
        variables: { bodyVariables: [], format: "POSITIONAL" },
        campaign_compatible: true,
        missing_since: null,
        lines: ["L1"],
        assignments: [{ id: "p1", line_id: "L1", purpose: "recontacto", template_id: "TP", variable_sources: [], active: true, created_at: "2026-11-01" }],
      },
      {
        id: "TO",
        name: "jur_ok",
        language: "es_AR",
        status: "APPROVED",
        body_text: "Hola",
        variables: { bodyVariables: [], format: "POSITIONAL" },
        campaign_compatible: true,
        missing_since: null,
        lines: ["L1"],
        assignments: [],
      },
    ],
    "juridico"
  );
  const opciones = m.filas.find((f) => f.key === "recontacto")!.celdas[0].opciones;
  const pausada = opciones.find((o) => o.name === "jur_pausada")!;
  assert.equal(pausada.usable, false);
  assert.match(pausada.problemas[0], /^Está /);
  assert.deepEqual(opciones.find((o) => o.name === "jur_ok")!.problemas, []);
});

test("por uso: «Primer mensaje» aclara que no envía nada por sí sola", () => {
  assert.match(USOS.find((u) => u.key === "primer_mensaje")!.cuando, /No envía nada por sí sola/);
});
