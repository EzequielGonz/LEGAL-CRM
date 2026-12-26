/**
 * Plan de errores de Supabase (19/12), tanda 1 · envíos: topes y frenos de línea.
 * Regla: si la base falla al leer un tope o un freno, no sale nada (agotado o motivo de freno) y se reintenta
 * en el próximo latido. Una falla nunca se toma como 0 ni como lista vacía. Lo que ya salió no se reenvía.
 * Sin datos personales: teléfonos, nombres e ids son inventados.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { DETALLE_SIN_LEER, FallaDeBase } from "@/lib/base/resultado";
import { cupoDeLinea, frenoDeLinea } from "@/lib/wasender/campanas";
import { enviadosHoyDeCampana, enviadosHoyDeLineaMeta } from "@/lib/campaigns";
import { cerrarSegundoIntento, pasoLaPausa } from "@/lib/seguimiento/segundo-intento-motor";
import { campaignReadiness } from "@/lib/profiles";
import { MensajeEnviadoSinRegistroError, sendOutboundMessage } from "@/lib/messaging";
import { vigilarCalidadLineas } from "@/lib/whatsapp/calidad-servidor";
import { clienteFalso, esConteo, falla, fetchFalso, tablaFaltante, usa } from "./soporte/base-falsa";

const RUBRO_COBERTURAS = "33333333-3333-3333-3333-333333333333";
const ahora = new Date("2026-12-19T15:00:00Z");
const inicioDelDia = new Date("2026-12-19T03:00:00Z");
const lineaWasender = { id: "linea-w", nombre: "Prueba", rubro_id: RUBRO_COBERTURAS, limite_diario: 50, calentamiento_desde: null } as any;

/** Silencia el registro del servidor durante la prueba y devuelve lo que se anotó. */
function silenciarRegistro(t: import("node:test").TestContext): string[] {
  const anotado: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => {
    anotado.push(args.map(String).join(" "));
  });
  return anotado;
}

// ---------------------------------------------------------------- cupo de la línea de Wasender

test("cupo de Wasender: si falla la lectura de las campañas, la línea queda agotada por hoy", async (t) => {
  silenciarRegistro(t);
  const s = clienteFalso([{ tabla: "campaigns", responde: falla() }]);
  const cupo = await cupoDeLinea(lineaWasender, inicioDelDia, ahora, s);
  assert.equal(cupo.agotado, true);
  assert.equal(cupo.sinLeer, true, "el motor lo distingue del límite del día");
  assert.ok(cupo.enviadosHoy >= cupo.delDia, "nunca queda cupo libre");
  assert.match(cupo.detalle, new RegExp(DETALLE_SIN_LEER));
});

test("cupo de Wasender: si falla el conteo de campaign_contacts, la línea queda agotada", async (t) => {
  silenciarRegistro(t);
  const s = clienteFalso([
    { tabla: "campaigns", responde: { data: [{ id: "c1" }] } },
    { tabla: "campaign_contacts", responde: falla() },
  ]);
  const cupo = await cupoDeLinea(lineaWasender, inicioDelDia, ahora, s);
  assert.equal(cupo.agotado, true);
  assert.match(cupo.detalle, new RegExp(DETALLE_SIN_LEER));
});

test("cupo de Wasender: los segundos intentos cuentan 0 si la tabla no existe (PGRST205) y agotan con XX000", async (t) => {
  silenciarRegistro(t);
  const base = [
    { tabla: "campaigns", responde: { data: [{ id: "c1" }] } },
    { tabla: "campaign_contacts", responde: { count: 3 } },
  ];
  const sinTabla = await cupoDeLinea(lineaWasender, inicioDelDia, ahora, clienteFalso([...base, { tabla: "wasender_segundos_intentos", responde: tablaFaltante() }]));
  assert.equal(sinTabla.agotado, false);
  assert.equal(sinTabla.sinLeer, undefined);
  assert.equal(sinTabla.enviadosHoy, 3);

  const conFalla = await cupoDeLinea(lineaWasender, inicioDelDia, ahora, clienteFalso([...base, { tabla: "wasender_segundos_intentos", responde: falla() }]));
  assert.equal(conFalla.agotado, true);
  assert.match(conFalla.detalle, new RegExp(DETALLE_SIN_LEER));
});

// ---------------------------------------------------------------- freno de la línea de Wasender

test("freno de Wasender: con todo leído y sin envíos no frena (control)", async () => {
  const s = clienteFalso([{ tabla: "campaigns", responde: { data: [{ id: "c1" }] } }]);
  assert.equal(await frenoDeLinea("linea-w", ahora, s), null);
});

test("freno de Wasender: frena si falla cualquiera de sus lecturas", async (t) => {
  silenciarRegistro(t);
  const campanas = { tabla: "campaigns", responde: { data: [{ id: "c1" }] } };
  const casos: { nombre: string; reglas: Parameters<typeof clienteFalso>[0] }[] = [
    { nombre: "las campañas de la línea", reglas: [{ tabla: "campaigns", responde: falla() }] },
    { nombre: "los últimos envíos", reglas: [campanas, { tabla: "campaign_contacts", cuando: (l) => usa(l, "order"), responde: falla() }] },
    { nombre: "el conteo de envíos de la semana", reglas: [campanas, { tabla: "campaign_contacts", cuando: (l) => esConteo(l) && !usa(l, "not"), responde: falla() }] },
    { nombre: "el conteo de respuestas de la semana", reglas: [campanas, { tabla: "campaign_contacts", cuando: (l) => esConteo(l) && usa(l, "not"), responde: falla() }] },
  ];
  for (const caso of casos) {
    const motivo = await frenoDeLinea("linea-w", ahora, clienteFalso(caso.reglas));
    assert.ok(motivo, `frena si falla ${caso.nombre}`);
    assert.match(motivo!, new RegExp(DETALLE_SIN_LEER), caso.nombre);
  }
});

// ---------------------------------------------------------------- topes de Meta en el motor de campañas

test("topes de Meta: los dos conteos lanzan FallaDeBase ante un error y cuentan bien sin error", async () => {
  const desde = inicioDelDia;
  await assert.rejects(enviadosHoyDeLineaMeta(clienteFalso([{ tabla: "campaigns", responde: falla() }]), "linea-m", desde), FallaDeBase);
  await assert.rejects(
    enviadosHoyDeLineaMeta(clienteFalso([{ tabla: "campaigns", responde: { data: [{ id: "c1" }] } }, { tabla: "campaign_contacts", responde: falla() }]), "linea-m", desde),
    FallaDeBase
  );
  await assert.rejects(enviadosHoyDeCampana(clienteFalso([{ tabla: "campaign_contacts", responde: falla() }]), "c1", desde), FallaDeBase);
  // Un conteo sin número tampoco se toma como 0.
  await assert.rejects(enviadosHoyDeCampana(clienteFalso([{ tabla: "campaign_contacts", responde: { count: null } }]), "c1", desde), FallaDeBase);

  assert.equal(await enviadosHoyDeCampana(clienteFalso([{ tabla: "campaign_contacts", responde: { count: 4 } }]), "c1", desde), 4);
  assert.equal(
    await enviadosHoyDeLineaMeta(clienteFalso([{ tabla: "campaigns", responde: { data: [{ id: "c1" }] } }, { tabla: "campaign_contacts", responde: { count: 7 } }]), "linea-m", desde),
    7
  );
});

test("el motor cuenta los topes de Meta antes de reservar un destinatario y frena si no puede contar", () => {
  const motor = readFileSync("src/lib/campaigns.ts", "utf8");
  const tick = motor.slice(motor.indexOf("async function tickLocked"), motor.indexOf("export async function tickAllActiveCampaigns"));
  const linea = tick.indexOf("enviadosHoyDeLineaMeta(");
  const campana = tick.indexOf("enviadosHoyDeCampana(");
  assert.ok(linea > 0 && campana > 0, "tickLocked usa las dos funciones de conteo");
  for (const reserva of ["campaign_claim_next", "campaign_claim_recipient", "pickNextMarketingContact("]) {
    const donde = tick.indexOf(reserva);
    assert.ok(donde > 0, `tickLocked reserva con ${reserva}`);
    assert.ok(linea < donde && campana < donde, `los topes se cuentan antes de ${reserva}`);
  }
  // Ante la falla devuelve not_running con el detalle, nunca sigue con 0.
  assert.match(tick, /cupo\.sinLeer \? "not_running"/);
  assert.match(tick, /sentByLine === null\)[\s\S]{0,80}not_running/);
  assert.match(tick, /sentToday === null\)[\s\S]{0,80}not_running/);
  assert.doesNotMatch(tick, /sentToday \?\? 0|sentByLine \?\? 0/);
});

// ---------------------------------------------------------------- segundo intento

test("segundo intento: pasoLaPausa devuelve false si no puede leer el último envío", async (t) => {
  silenciarRegistro(t);
  assert.equal(await pasoLaPausa(clienteFalso([{ tabla: "wasender_segundos_intentos", responde: falla() }]), "linea-w", ahora), false);
  // Control: sin envíos previos, la pausa pasó.
  assert.equal(await pasoLaPausa(clienteFalso(), "linea-w", ahora), true);
});

test("segundo intento: cerrarSegundoIntento reintenta una vez y, si vuelve a fallar, devuelve false sin lanzar", async (t) => {
  const anotado = silenciarRegistro(t);
  const datos = { status: "enviado", external_id: "wamid.prueba", updated_at: ahora.toISOString() };

  const alSegundo = clienteFalso([{ tabla: "wasender_segundos_intentos", metodo: "update", responde: falla(), veces: 1 }]);
  assert.equal(await cerrarSegundoIntento(alSegundo, "r1", datos), true);
  assert.equal(alSegundo.llamadas.filter((l) => l.metodo === "update").length, 2);

  const nunca = clienteFalso([{ tabla: "wasender_segundos_intentos", metodo: "update", responde: falla() }]);
  assert.equal(await cerrarSegundoIntento(nunca, "r1", datos), false);
  assert.equal(nunca.llamadas.filter((l) => l.metodo === "update").length, 2, "no reintenta más de una vez");
  assert.ok(anotado.some((a) => a.includes("wamid.prueba") && a.includes("r1")), "deja los ids en el registro del servidor");
});

// ---------------------------------------------------------------- preparación de campañas de Meta

test("campaignReadiness: si no se puede comprobar el paso a Wasender, queda un pendiente en missing", async (t) => {
  fetchFalso(t, [
    { tabla: "rubros", filas: [{ id: RUBRO_COBERTURAS, slug: "coberturas_medicas", name: "Coberturas", brand_name: "Marca de prueba", agent_presentation_name: "Agente" }] },
    { tabla: "profile_lines", filas: [{ id: "linea-m", label: "Línea de prueba", rubro_id: RUBRO_COBERTURAS, active: true, use_for_campaigns: true, credential_key: "WHATSAPP_PRUEBA" }] },
    { tabla: "wasender_lineas", falla: { code: "XX000" } },
  ]);
  const r = await campaignReadiness({ area: "coberturas_medicas", line_id: "linea-m", message_template_name: null, template_id: null }, { comprobarMeta: false });
  assert.equal(r.ready, false);
  assert.ok(
    r.missing.some((m) => m.includes("No se pudo comprobar si la línea «Línea de prueba» se pasó a Wasender") && m.includes(DETALLE_SIN_LEER)),
    `missing: ${r.missing.join(" | ")}`
  );
});

// ---------------------------------------------------------------- mensaje que ya salió

test("sendOutboundMessage: con dos fallas al guardar el historial, falla con el id externo y manda una sola vez", async (t) => {
  silenciarRegistro(t);
  let enviosAGraph = 0;
  const { pedidos } = fetchFalso(
    t,
    [
      {
        tabla: "conversations",
        metodo: "GET",
        filas: [
          {
            id: "conv-1",
            area: "coberturas_medicas",
            contact_id: "contacto-1",
            line_id: null,
            contacts: { phone: "5491100000000", contact_identities: [] },
            channels: { type: "whatsapp" },
            profile_lines: { credential_key: "WHATSAPP_PRUEBA", active: true },
          },
        ],
      },
      { tabla: "rpc/claim_manual_send", filas: null },
      { tabla: "rpc/contact_detention", filas: [] },
      { tabla: "messages", metodo: "POST", falla: { code: "XX000" } },
    ],
    {
      entorno: { WHATSAPP_PRUEBA_PHONE_NUMBER_ID: "000000000000", WHATSAPP_PRUEBA_ACCESS_TOKEN: "valor-de-prueba" },
      externo: (p) => {
        if (p.url.host === "graph.facebook.com") {
          enviosAGraph++;
          return Response.json({ messages: [{ id: "wamid.prueba" }] });
        }
        throw new Error(`Pedido externo inesperado: ${p.url.host}`);
      },
    }
  );

  await assert.rejects(
    sendOutboundMessage({ conversationId: "conv-1", senderType: "admin", body: "Hola, te escribo por la consulta." }),
    (err: unknown) => {
      assert.ok(err instanceof MensajeEnviadoSinRegistroError);
      assert.equal(err.externalId, "wamid.prueba");
      assert.match(err.message, /wamid\.prueba/);
      assert.match(err.message, /no se reenvía/);
      return true;
    }
  );
  assert.equal(enviosAGraph, 1, "un solo envío a Graph");
  assert.equal(pedidos.filter((p) => p.tabla === "messages" && p.metodo === "POST").length, 2, "guarda, reintenta una vez y frena");
});

// ---------------------------------------------------------------- calidad de las líneas de Meta

test("calidad de Meta: si no se pueden leer las líneas, lanza y no avanza la hora de la consulta", async (t) => {
  const { pedidos } = fetchFalso(t, [{ tabla: "profile_lines", metodo: "GET", falla: { code: "XX000" } }]);
  await assert.rejects(vigilarCalidadLineas(ahora), FallaDeBase);
  const escrituras = pedidos.filter((p) => p.tabla === "system_settings" && p.metodo !== "GET" && p.metodo !== "HEAD");
  assert.equal(escrituras.length, 0, "no guarda el estado (la próxima vuelta vuelve a consultar)");
});
