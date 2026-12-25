import test from "node:test";
import assert from "node:assert/strict";
import {
  AREA_JURIDICO,
  areaDeEntradaMeta,
  areasParaElegir,
  esAreaArchivada,
  esLineaMetaEnDesuso,
  esLineaPenal,
  temaPenal,
} from "@/lib/juridico/linea-unica";

test("Jurídico línea única (orden 18): lo que entra por Meta de Jurídico va a Civil", () => {
  assert.equal(AREA_JURIDICO, "civil");
  assert.equal(areaDeEntradaMeta("penal"), "civil");
  assert.equal(areaDeEntradaMeta("civil"), "civil");
  // Los otros rubros no se tocan.
  assert.equal(areaDeEntradaMeta("coberturas"), "coberturas");
  assert.equal(areaDeEntradaMeta("agencia_0km"), "agencia_0km");
  assert.equal(areaDeEntradaMeta("marketing"), "marketing");
});

test("Jurídico (orden 18): Penal NO está archivada; solo su línea de Meta quedó sin uso", () => {
  assert.equal(esAreaArchivada("penal"), false);
  assert.equal(esAreaArchivada("civil"), false);
  assert.equal(esAreaArchivada(null), false);
  assert.equal(esLineaMetaEnDesuso("penal"), true);
  assert.equal(esLineaMetaEnDesuso("civil"), false);
  // Penal se ofrece para elegir en filtros, selectores, bases, estudios, agentes y horarios.
  assert.deepEqual(areasParaElegir(["civil", "penal"]), ["civil", "penal"]);
  assert.deepEqual(areasParaElegir(["coberturas"]), ["coberturas"]);
});

test("Jurídico línea única: reconoce la línea de Penal por área, conexión o rótulo", () => {
  assert.equal(esLineaPenal({ area: "penal" }), true);
  assert.equal(esLineaPenal({ area: "civil", credential_key: "WHATSAPP_PENAL" }), true);
  assert.equal(esLineaPenal({ area: "civil", label: "Penal" }), true);
  assert.equal(esLineaPenal({ area: "civil", credential_key: "WHATSAPP_CIVIL", label: "Civil" }), false);
  // Que «penal» aparezca en medio de otra palabra no la vuelve la línea de Penal.
  assert.equal(esLineaPenal({ area: "civil", credential_key: "WHATSAPP_PENALIDAD", label: "Despenalizar" }), false);
});

test("Jurídico línea única: penal sigue como tema de la consulta", () => {
  assert.equal(temaPenal("Tipo: Consulta penal\nMe denunciaron"), true);
  assert.equal(temaPenal("Accidente laboral"), false);
  assert.equal(temaPenal(null), false);
});

test("Jurídico línea única: lo que llega al número de Penal no lo contesta el bot (06/12)", async () => {
  const { decidirLineaArchivada, MARCA_LINEA_ARCHIVADA } = await import("@/lib/juridico/linea-unica");
  const { clasificarAtencion } = await import("@/lib/captacion/reglas");
  const d = decidirLineaArchivada({ [MARCA_LINEA_ARCHIVADA]: "penal", phone_number_id: "x" });
  assert.ok(d);
  assert.equal(d!.responder, false);
  assert.equal(d!.motivo, "linea_archivada");
  assert.match(d!.nota, /número de Penal \(línea de Meta sin uso\)/);
  // El aviso del panel no lleva datos de la persona.
  assert.doesNotMatch(d!.aviso, /\d{6,}/);
  // Lo que llega por Civil o por otro rubro sigue como siempre.
  assert.equal(decidirLineaArchivada({ phone_number_id: "x" }), null);
  assert.equal(decidirLineaArchivada({ [MARCA_LINEA_ARCHIVADA]: "civil" }), null);
  assert.equal(decidirLineaArchivada(null), null);
  assert.equal(decidirLineaArchivada(undefined), null);
  // Pasa a una persona: atención principal y el bot pausado en ese chat.
  const t = clasificarAtencion("llego_por_linea_archivada");
  assert.equal(t.motivo, "llego_por_linea_archivada");
  assert.equal(t.principal, true);
  assert.equal(t.pausarChat, true);
  assert.equal(t.detener, null);
});

test("Jurídico línea única: el webhook marca lo del número de Penal y el entrante corta antes del bot", async () => {
  const { readFileSync } = await import("node:fs");
  const proc = readFileSync("src/lib/webhooks/process.ts", "utf8");
  assert.match(proc, /llego_por_linea_archivada: "penal"/);
  const inbound = readFileSync("src/lib/inbound.ts", "utf8");
  const corte = inbound.indexOf("decidirLineaArchivada(metadata)");
  const bot = inbound.indexOf("runAgentTurn(conversation.id)");
  assert.ok(corte > 0 && bot > corte, "la regla de la línea archivada tiene que ir antes de la respuesta del bot");
  // Y antes de cualquier disculpa automática (que también saldría por el número de Civil).
  assert.ok(corte < inbound.indexOf("pideOrigenOBajaDeDatos(body)"));
  assert.ok(corte < inbound.indexOf("esEnojoConNosotros(body)"));
});

test("Jurídico (orden 18): Penal vuelve a ofrecerse para crear y editar (bases, estudios, agentes, horarios)", async () => {
  const { PHONE_PROFILES } = await import("@/lib/telefono");
  assert.deepEqual(PHONE_PROFILES.juridico.areas.map((a) => a.value), ["civil", "penal"]);
  assert.deepEqual(PHONE_PROFILES.juridico.areasLectura, ["civil", "penal"]);
  assert.deepEqual(PHONE_PROFILES.marketing.areasLectura, ["marketing"]);
  // Jarvis: si piden «penal» en Jurídico, es Penal; sin pedir nada, Civil.
  const { areaDePerfil } = await import("@/lib/asistente/general");
  assert.equal(areaDePerfil("juridico", "penal"), "penal");
  assert.equal(areaDePerfil("juridico"), "civil");
  assert.equal(areaDePerfil("marketing", "penal"), "marketing");

  const { readFileSync } = await import("node:fs");
  const leer = (p: string) => readFileSync(p, "utf8");
  // Las rutas que crean ya no normalizan ni rechazan «penal».
  for (const ruta of ["src/app/api/bases/route.ts", "src/app/api/bases/upload-url/route.ts", "src/app/api/studios/route.ts"]) {
    assert.doesNotMatch(leer(ruta), /areaVigente/, ruta);
  }
  assert.doesNotMatch(leer("src/app/api/agents/[area]/route.ts"), /esAreaArchivada/);
  assert.doesNotMatch(leer("src/app/api/agenda/availability/route.ts"), /esAreaArchivada/);
  assert.match(leer("src/lib/wasender/rutas.ts"), /areas: areasForProfile\(rubroId\)/);
  // /agentes: los dos agentes de Jurídico; Civil atiende la línea y sabe lo penal.
  const agentes = leer("src/app/(dashboard)/agentes/page.tsx");
  assert.match(agentes, /areas=\{\["civil", "penal"\]\}/);
  assert.match(agentes, /responde también las consultas penales/);
  // El filtro de la bandeja vuelve a tener Penal: solo en Jurídico y en los cinco grupos (25/12).
  assert.match(leer("src/components/inbox/conversation-list.tsx"), /perfil === "juridico" \? \(\s*<Interruptor puesto=\{direccion\.penal\}[\s\S]*?penal: !direccion\.penal[\s\S]*?>\s*Penal\s*</);
  const { pedidoDe } = await import("@/components/chats/estado");
  const { leerDireccion } = await import("@/lib/chats/direccion");
  const pide = (consulta: string) => pedidoDe("juridico", leerDireccion(new URLSearchParams(consulta))).url;
  for (const grupo of ["captados", "prioritarios", "seguimiento", "incidencias"]) assert.match(pide(`grupo=${grupo}&penal=1`), /&penal=1$/);
  assert.match(pide("grupo=todas&penal=1"), /^\/api\/inbox\?.*area=penal/);
});
