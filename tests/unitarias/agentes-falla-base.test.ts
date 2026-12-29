/**
 * Plan de errores de Supabase (19/12), tanda T8 · agentes y datos personales.
 * Regla: si la base falla al leer los nombres de los contactos, no hay qué enmascarar: no se llama a Gemini,
 * no se da de alta nada en el corpus ni en Bandeja y el error sale. Aprobar una propuesta nunca informa éxito
 * sin el guardado de la foto de la versión; las bitácoras no lanzan.
 * Sin datos personales: nombres, mensajes e ids de las pruebas son inventados.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { FallaDeBase } from "@/lib/base/resultado";
import { prepararInforme } from "@/lib/agentes/informe-mejoras";
import { aprobarPropuesta, correrEntrenamientoSemanal, descartarPropuesta } from "@/lib/agentes/entrenamiento-servidor";
import { areaPrincipal, rubroIdDe } from "@/lib/agentes/rubro";
import { fetchFalso, type PedidoFalso } from "./soporte/base-falsa";

const PERFIL = "juridico" as const;
const RUBRO = rubroIdDe(PERFIL);
const AREA = areaPrincipal(PERFIL);

/** Silencia el registro del servidor durante la prueba y devuelve lo que se anotó. */
function silenciarRegistro(t: import("node:test").TestContext): string[] {
  const anotado: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => {
    anotado.push(args.map(String).join(" "));
  });
  return anotado;
}

const hacia = (p: PedidoFalso, tabla: string, metodo: string) => p.tabla === tabla && p.metodo === metodo;

/** Tres conversaciones con un mensaje entrante cada una (suficiente para un informe). */
const conversaciones = [1, 2, 3].map((n) => ({ id: `conv-${n}`, contact_id: `contacto-${n}`, last_message_at: "2026-12-18T12:00:00Z" }));
const mensajes = conversaciones.map((c) => ({ conversation_id: c.id, direction: "entrante", sender_type: "contacto", origin: "whatsapp", body: "Hola, quiero consultar por un trámite", audio_texto: null, created_at: "2026-12-18T12:01:00Z" }));

// ---------------------------------------------------------------- informe de mejoras

test("informe de mejoras: si falla la lectura de contactos, no hay llamada a Gemini ni alta «procesando»", async (t) => {
  silenciarRegistro(t);
  const externos: PedidoFalso[] = [];
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "conversations", filas: conversaciones },
      { tabla: "messages", filas: mensajes },
      { tabla: "contacts", falla: {} },
    ],
    {
      entorno: { GEMINI_API_KEY: "valor-de-prueba" },
      externo: (p) => {
        externos.push(p);
        return Response.json({}, { status: 500 });
      },
    }
  );
  await assert.rejects(() => prepararInforme(PERFIL, 14, "operador"), FallaDeBase);
  assert.equal(externos.length, 0, "no se manda nada a Gemini sin poder enmascarar los nombres");
  assert.equal(pedidos.filter((p) => hacia(p, "bot_informes_mejora", "POST")).length, 0, "no queda un informe «procesando» huérfano");
});

test("informe de mejoras: con los contactos leídos sí llega al alta del informe (control)", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "conversations", filas: conversaciones },
      { tabla: "messages", filas: mensajes },
      { tabla: "contacts", filas: conversaciones.map((c) => ({ id: c.contact_id, full_name: "Persona Inventada", status: "nuevo" })) },
      { tabla: "bot_informes_mejora", metodo: "POST", filas: [{ id: "informe-1", estado: "procesando" }] },
    ],
    { entorno: { GEMINI_API_KEY: "valor-de-prueba" } }
  );
  const r = await prepararInforme(PERFIL, 14, "operador");
  assert.equal(r.informe.id, "informe-1");
  assert.equal(pedidos.filter((p) => hacia(p, "bot_informes_mejora", "POST")).length, 1);
});

// ---------------------------------------------------------------- entrenamiento semanal

test("entrenamiento semanal: con contacts fallando no hay Gemini ni pedido en Bandeja, y la corrida queda en error", async (t) => {
  silenciarRegistro(t);
  const externos: PedidoFalso[] = [];
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "bot_entrenamiento_semanal", metodo: "POST", filas: [{ id: "corrida-1" }] },
      { tabla: "conversations", filas: conversaciones },
      { tabla: "messages", filas: mensajes },
      { tabla: "contacts", falla: {} },
    ],
    {
      externo: (p) => {
        externos.push(p);
        return Response.json({}, { status: 500 });
      },
    }
  );
  await assert.rejects(() => correrEntrenamientoSemanal(PERFIL, { ahora: new Date("2026-12-19T15:00:00Z") }), FallaDeBase);
  assert.equal(externos.length, 0, "no se llama a Gemini");
  assert.equal(pedidos.filter((p) => hacia(p, "agent_requests", "POST")).length, 0, "no se crea un pedido en Bandeja");
  const marcas = pedidos.filter((p) => hacia(p, "bot_entrenamiento_semanal", "PATCH"));
  assert.equal(marcas.length, 1, "la corrida se marca una vez");
  assert.equal((marcas[0].cuerpo as any).estado, "error", "queda en error, no «corriendo» para siempre");
  assert.ok(!marcas.some((p) => (p.cuerpo as any).estado === "propuesta" || (p.cuerpo as any).estado === "sin_casos"), "nunca se informa propuesta ni «sin casos»");
});

// ---------------------------------------------------------------- aprobar

const corrida = { id: "corrida-1", rubro_id: RUBRO, estado: "propuesta", propuesta: "Responder con más calidez.", semana: "2026-W51", pedido_id: "pedido-1" };
const asignacion = { id: "asig-1", rubro_id: RUBRO, area: AREA, estado: "activa", agente_clave: "agente-prueba", version: 1 };
const agente = { clave: "agente-prueba", nombre: "Agente de prueba", rol: "derivado", rubro_id: RUBRO, version: 1, instrucciones: "Instrucciones de prueba." };

/** Reglas comunes de aprobar por la biblioteca (el bot que atiende es una versión activa del rubro). */
const reglasAprobar = () => [
  { tabla: "bot_entrenamiento_semanal", metodo: "GET" as const, filas: [corrida] },
  { tabla: "agent_assignments", metodo: "GET" as const, filas: [asignacion] },
  { tabla: "agent_library", metodo: "GET" as const, filas: [agente] },
  { tabla: "agent_library", metodo: "PATCH" as const, filas: [{ ...agente, version: 2 }] },
];

test("aprobar: si falla la foto de la versión no se informa éxito, se reintenta una vez y no se marca aprobada", async (t) => {
  const registro = silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [...reglasAprobar(), { tabla: "agent_library_versions", metodo: "POST", falla: {} }]);
  await assert.rejects(() => aprobarPropuesta(PERFIL, "corrida-1", "operador"), FallaDeBase);
  assert.equal(pedidos.filter((p) => hacia(p, "agent_library_versions", "POST")).length, 2, "un reintento y nada más");
  assert.ok(registro.some((l) => l.includes("falló dos veces")), "queda en el registro del servidor");
  assert.equal(pedidos.filter((p) => hacia(p, "bot_entrenamiento_semanal", "PATCH")).length, 0, "la corrida no se marca aprobada");
  assert.equal(pedidos.filter((p) => hacia(p, "agent_requests", "PATCH")).length, 0, "el pedido no se cierra como resuelto");
  assert.equal(pedidos.filter((p) => hacia(p, "agent_assignments", "PATCH")).length, 0, "la versión nueva no se activa sin su foto");
});

test("aprobar: un fallo pasajero de la foto se reintenta y la aprobación sigue", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    ...reglasAprobar(),
    { tabla: "agent_library_versions", metodo: "POST", falla: {}, veces: 1 },
    { tabla: "agent_assignments", metodo: "PATCH", filas: [{ id: "asig-1" }] },
  ]);
  const r = await aprobarPropuesta(PERFIL, "corrida-1", "operador");
  assert.equal(r.ok, true);
  assert.equal(pedidos.filter((p) => hacia(p, "agent_library_versions", "POST")).length, 2);
  assert.equal(pedidos.filter((p) => hacia(p, "bot_entrenamiento_semanal", "PATCH")).length, 1, "se marca aprobada una sola vez");
});

test("aprobar: si falla la bitácora igual se aprueba y no lanza", async (t) => {
  const registro = silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    ...reglasAprobar(),
    { tabla: "agent_assignments", metodo: "PATCH", filas: [{ id: "asig-1" }] },
    { tabla: "ops_change_log", metodo: "POST", falla: {} },
  ]);
  const r = await aprobarPropuesta(PERFIL, "corrida-1", "operador");
  assert.equal(r.ok, true);
  assert.equal(pedidos.filter((p) => hacia(p, "ops_change_log", "POST")).length, 1);
  assert.ok(registro.some((l) => l.includes("bitácora")), "la falla de la bitácora queda en el registro del servidor");
});

test("aprobar: si falla la lectura de la corrida no se toca el bot", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "bot_entrenamiento_semanal", metodo: "GET", falla: {} }]);
  await assert.rejects(() => aprobarPropuesta(PERFIL, "corrida-1", "operador"));
  assert.equal(pedidos.filter((p) => p.metodo !== "GET").length, 0, "no hubo ninguna escritura");
});

// ---------------------------------------------------------------- descartar

test("descartar: si falla marcar la corrida no se informa éxito (el pedido ya descartado se reescribe igual al reintentar)", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    { tabla: "bot_entrenamiento_semanal", metodo: "GET", filas: [corrida] },
    { tabla: "bot_entrenamiento_semanal", metodo: "PATCH", falla: {} },
  ]);
  await assert.rejects(() => descartarPropuesta(PERFIL, "corrida-1", "operador"), FallaDeBase);
  assert.equal(pedidos.filter((p) => hacia(p, "bot_entrenamiento_semanal", "PATCH")).length, 1, "la corrida se intentó marcar una vez y falló");
});

test("descartar: si falla el pedido la corrida sigue en «propuesta» y el reintento funciona", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    { tabla: "bot_entrenamiento_semanal", metodo: "GET", filas: [corrida] },
    { tabla: "agent_requests", metodo: "PATCH", falla: {} },
  ]);
  await assert.rejects(() => descartarPropuesta(PERFIL, "corrida-1", "operador"), FallaDeBase);
  assert.equal(pedidos.filter((p) => hacia(p, "bot_entrenamiento_semanal", "PATCH")).length, 0, "la corrida no se marca descartada");
});

test("aprobar: si falla la lectura de la asignación no se escribe ni el bot de base ni la biblioteca", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    { tabla: "bot_entrenamiento_semanal", metodo: "GET", filas: [corrida] },
    { tabla: "agent_assignments", metodo: "GET", falla: {} },
  ]);
  await assert.rejects(() => aprobarPropuesta(PERFIL, "corrida-1", "operador"), FallaDeBase);
  assert.equal(pedidos.filter((p) => p.metodo !== "GET").length, 0, "no hubo ninguna escritura (ni PATCH a ai_agents ni a agent_library)");
});
