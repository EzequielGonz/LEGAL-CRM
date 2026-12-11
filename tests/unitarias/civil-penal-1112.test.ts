/**
 * Orden 18 (10/12): la única línea de Meta de Jurídico es la de Civil y su agente responde también lo penal.
 * Una consulta penal que llega por Civil se reconoce, se marca como penal y se avisa así; una civil sigue igual.
 * Textos ficticios, sin datos de personas reales.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  SABER_PENAL,
  datosConMarcaPenal,
  esConsultaPenal,
  esPenalSegura,
  estaMarcadaPenal,
  lineaAvisoRama,
  notasConMarcaPenal,
  ramaDeConsulta,
  urgenciaPenal,
} from "@/lib/juridico/rama-penal";
import { criterioDelRubro } from "@/lib/ai-agent/prompt";
import { toolsForArea } from "@/lib/ai-agent/tools";

test("consulta penal por Civil: se reconoce, se marca como penal y el aviso al dueño dice penal", () => {
  const mensaje = "Hola, me llegó una citación de la fiscalía, me citaron a declarar el jueves. ¿Qué hago?";
  assert.equal(esConsultaPenal(mensaje), true);
  assert.equal(urgenciaPenal(mensaje), true);
  assert.equal(ramaDeConsulta({ datos: {}, entrantes: ["hola", mensaje] }), "penal");

  const qd = datosConMarcaPenal({ localidad: "Quilmes", tema_legal: "laboral" }, { rol: "denunciado", tipo_de_causa: "citación a declarar", estado_de_la_causa: "citación recibida", urgente: true }, "2026-12-11T10:00:00Z");
  assert.equal(qd.rama, "penal");
  assert.equal(qd.tipo_de_causa, "citación a declarar");
  assert.equal(qd.tema_legal, "laboral", "tema_legal no se pisa: el tema penal va en rama y tipo_de_causa");
  assert.equal(qd.derivar_a, "abogado penal");
  assert.equal(qd.rol_penal, "denunciado");
  assert.equal(qd.estado_de_la_causa, "citación recibida");
  assert.equal(qd.urgencia_penal, true);
  assert.equal(qd.localidad, "Quilmes", "no se pierden los datos que ya había");
  assert.equal(estaMarcadaPenal(qd), true);
  assert.equal(lineaAvisoRama(qd), "Rama: PENAL · derivar al abogado penal · URGENTE");

  const notas = notasConMarcaPenal("Nota previa", true);
  assert.match(notas, /^Nota previa\n\[Penal\] .*abogado penal \(URGENTE\)/);
  assert.equal(notasConMarcaPenal(notas), notas, "la nota no se repite");
});

test("consulta penal sin urgencia (denuncia en contra, estafa): penal pero no urgente", () => {
  for (const t of ["Me denunciaron por algo que no hice", "Quiero hacer una denuncia penal, me estafaron con una compra", "Mi hermano está preso, quiero saber de la excarcelación"]) {
    assert.equal(esConsultaPenal(t), true, t);
  }
  assert.equal(urgenciaPenal("Me denunciaron por algo que no hice"), false);
  assert.equal(urgenciaPenal("Detuvieron a mi hijo anoche, está en la comisaría"), true);
  // El rol desconocido queda como «otro»; sin urgencia no se marca urgente.
  const qd = datosConMarcaPenal({}, { rol: "cualquiera" });
  assert.equal(qd.rol_penal, "otro");
  assert.equal(qd.urgencia_penal, undefined);
  assert.equal(lineaAvisoRama(qd), "Rama: PENAL · derivar al abogado penal");
});

test("consulta civil por Civil: sigue igual (sin marca penal)", () => {
  const civiles = [
    "Me despidieron sin causa y no me pagaron la indemnización",
    "Tuve un accidente de trabajo, hice la denuncia a la ART",
    "Choque con lesiones en la ruta, quiero reclamar al seguro",
    "Quiero iniciar la sucesión de mi papá",
    "La penalidad del contrato de alquiler me parece abusiva",
  ];
  for (const t of civiles) assert.equal(esConsultaPenal(t), false, t);
  assert.equal(ramaDeConsulta({ datos: { tema_legal: "laboral", que_paso: "despido" }, entrantes: civiles.slice(0, 3) }), "civil");
  assert.equal(lineaAvisoRama({ tema_legal: "laboral" }), "");
  assert.equal(estaMarcadaPenal({}), false);
  assert.equal(esConsultaPenal(""), false);
  assert.equal(esConsultaPenal(null), false);
});

test("el tema penal guardado en los datos también marca (respaldo si el modelo no usó la herramienta)", () => {
  assert.equal(ramaDeConsulta({ datos: { tema_legal: "penal" }, entrantes: [] }), "penal");
  assert.equal(ramaDeConsulta({ datos: { rama: "penal" } }), "penal");
  // Sin tema_legal previo, la marca no lo inventa.
  assert.equal(datosConMarcaPenal({}).tema_legal, undefined);
});

test("marca automática: cuatro reclamos civiles con palabras «penales» NO se marcan", () => {
  const civiles = [
    "Me amenazó mi jefe con despedirme si reclamaba las horas extra",
    "Me robaron el auto y el seguro no me quiere pagar",
    "Me estafó la aseguradora, me cobró una póliza que no contraté",
    "Tengo una deuda fiscal con ARBA y me quieren embargar",
  ];
  for (const t of civiles) {
    assert.equal(esPenalSegura(t), false, t);
    assert.equal(ramaDeConsulta({ datos: {}, entrantes: [t] }), "civil", t);
  }
  // Juntos en una misma charla tampoco: la marca mira señales fuertes o dos débiles en los últimos mensajes.
  assert.equal(ramaDeConsulta({ datos: {}, entrantes: [civiles[0]] }), "civil");
  // Con una señal fuerte, sí (aunque venga con otra palabra débil).
  assert.equal(esPenalSegura("Me robaron y ahora me citaron a declarar en la fiscalía"), true);
  // Dos señales débiles distintas en el mismo pedido también.
  assert.equal(esPenalSegura("Me amenazaron y fui a la comisaría a denunciarlo"), true);
});

test("marca automática: mira solo los últimos mensajes de la persona, no todo el historial", () => {
  const viejos = ["Hace un año detuvieron a mi primo", "ya se resolvió todo eso"];
  const recientes = ["Ahora te consulto por un despido", "me echaron sin causa", "y no me pagaron nada"];
  assert.equal(ramaDeConsulta({ datos: {}, entrantes: [...viejos, ...recientes] }), "civil");
  assert.equal(ramaDeConsulta({ datos: {}, entrantes: [...recientes, "y además me citaron a indagatoria"] }), "penal");
});

test("la marca no guarda texto libre: solo tipo de causa, etapa y rol (cortos)", () => {
  const qd = datosConMarcaPenal({}, { rol: "familiar", tipo_de_causa: "x".repeat(300), estado_de_la_causa: "persona detenida", resumen: "relato largo con nombres" } as any);
  assert.equal(qd.resumen_penal, undefined);
  assert.equal((qd.tipo_de_causa as string).length, 80);
  assert.deepEqual(Object.keys(qd).sort(), ["derivar_a", "estado_de_la_causa", "marcada_penal_en", "rama", "rol_penal", "tipo_de_causa"]);
  const props = Object.keys(((toolsForArea("civil").find((t) => t.name === "marcar_consulta_penal")!.parametersJsonSchema as any).properties));
  assert.deepEqual(props.sort(), ["estado_de_la_causa", "rol", "tipo_de_causa", "urgente"]);
});

test("el agente de Civil sabe lo penal (prompt) y tiene la herramienta para marcarlo; los demás no", () => {
  for (const modo of ["campana", "entrante"] as const) {
    const c = criterioDelRubro("civil", null, modo);
    assert.ok(c.includes(SABER_PENAL), `Civil ${modo} incluye el saber penal`);
  }
  assert.ok(!criterioDelRubro("penal", null, "entrante").includes(SABER_PENAL));
  assert.ok(!criterioDelRubro("marketing", null, "entrante").includes(SABER_PENAL));
  assert.ok(toolsForArea("civil").some((t) => t.name === "marcar_consulta_penal"));
  assert.ok(!toolsForArea("penal").some((t) => t.name === "marcar_consulta_penal"));
  assert.ok(!toolsForArea("marketing").some((t) => t.name === "marcar_consulta_penal"));
  // Admisión penal, urgencias y derivación tomadas de Penal.
  assert.match(SABER_PENAL, /marcar_consulta_penal/);
  assert.match(SABER_PENAL, /escalar_a_humano/);
  assert.match(SABER_PENAL, /etapa/);
  assert.match(SABER_PENAL, /causa penal iniciada o un riesgo real/);
});

test("el saber penal no trae cuotas, montos ni promesas de resultado", () => {
  assert.doesNotMatch(SABER_PENAL, /\$|\bcuotas?\s+de\b|\bte\s+(van|vamos)\s+a\s+(liberar|sacar)\b|garantiz/i);
  assert.match(SABER_PENAL, /Nunca: prometer la liberación/);
  assert.match(SABER_PENAL, /honorarios, montos o cuotas/);
});

test("la migración 0666 no se aplica (orden 18) y lo dice al principio", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync("supabase/migrations/no-aplicar/0666_penal_unificado_en_civil.sql", "utf8");
  assert.match(sql.split("\n")[0], /NO APLICAR: orden 18 del 10\/12/);
  // Fuera de supabase/migrations/ (ningún «db push» la toma) y salteada en la base de pruebas.
  const { existsSync } = await import("node:fs");
  assert.equal(existsSync("supabase/migrations/0666_penal_unificado_en_civil.sql"), false);
  const preparar = readFileSync("tests/integracion/preparar_base.sh", "utf8");
  assert.match(preparar, /\*0666_penal_unificado_en_civil\.sql\) echo .*continue ;;/);
});

test("el agente en vivo ejecuta la marca y la asegura antes de captar, cerrar o escalar", async () => {
  const { readFileSync } = await import("node:fs");
  const agent = readFileSync("src/lib/ai-agent/agent.ts", "utf8");
  assert.match(agent, /case "marcar_consulta_penal":/);
  const asegura = agent.match(/await asegurarMarcaPenal\(ctx\);/g) ?? [];
  assert.ok(asegura.length >= 3, "captar, finalizar_consulta y escalar_a_humano");
  const notify = readFileSync("src/lib/notify.ts", "utf8");
  assert.match(notify, /lineaAvisoRama\(contact\.qualification_data/);
  const sim = readFileSync("src/lib/agentes/simulador.ts", "utf8");
  assert.match(sim, /case "marcar_consulta_penal":/);
});
