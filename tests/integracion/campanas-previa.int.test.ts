// Etapa 1B (25/12) · «Antes de lanzar» contra la base de pruebas: lo que dice la previa es lo que después hace el motor.
// Datos inventados y Meta simulado: ninguna llamada sale a internet.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { CON_PAUSA, RedSimulada, SIN_PAUSA, canalId, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, telefonoFicticio } from "./soporte/entorno";
import { AGENCIA, EN_HORARIO, crearCampana, estadoDestinatarios } from "./soporte/campanas";
import { tickCampaign } from "@/lib/campaigns";
import { createDetention } from "@/lib/detention";
import { GET } from "@/app/api/campaigns/[id]/previa/route";
import { controlarHuella, leerPreviaDeCampana, leerSolapesDeContactos, type CalculoPrevia } from "@/lib/campanas/previa-servidor";
import { POST as lanzar } from "@/app/api/campaigns/[id]/launch/route";
import { POST as planear } from "@/app/api/campaigns/plan/route";
import { POST as resolver } from "@/app/api/campaigns/[id]/destinatarios/[ccId]/route";
import { cifrar } from "@/lib/wasender/cifrado";

let original: typeof fetch;
let red: RedSimulada;
let interceptar: ((url: URL, metodo: string) => Response | void) | null = null;
let pedidos: { metodo: string; ruta: string }[] = [];
const falla = () => new Response(JSON.stringify({ code: "XX000", message: "falla de prueba" }), { status: 500, headers: { "content-type": "application/json" } });

before(async () => {
  original = globalThis.fetch;
  red = new RedSimulada();
  const simulada = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const metodo = String(init?.method ?? "GET").toUpperCase();
    if (url.pathname.startsWith("/rest/v1/")) pedidos.push({ metodo, ruta: url.pathname.slice(9) });
    return interceptar?.(url, metodo) ?? simulada(input, init);
  }) as typeof fetch;
  await esperarApi();
  await fijarPausa(SIN_PAUSA); // solo en la base de pruebas
});
after(() => {
  globalThis.fetch = original;
});

const bien = <T extends { error: any; data?: any }>(r: T): T => {
  assert.equal(r.error, null, r.error?.message);
  return r;
};
async function sumar(campaignId: string, contactId: string, x: Record<string, unknown> = {}): Promise<string> {
  return bien(await db().from("campaign_contacts").insert({ campaign_id: campaignId, contact_id: contactId, status: "pendiente", priority: 1, ...x } as any).select("id").single()).data!.id as string;
}
/** Automáticos ya enviados a alguien, del más viejo al más nuevo: cómo terminó cada uno, o «respondió». */
async function historial(contactId: string, pasos: ("fallido" | "leido" | "respondio")[], area = "agencia_0km") {
  const conv = await crearConversacion(contactId, { area });
  for (const [i, paso] of pasos.entries()) {
    const created_at = new Date(Date.UTC(2026, 8, 1 + i)).toISOString();
    bien(await db().from("messages").insert(
      (paso === "respondio"
        ? { conversation_id: conv, sender_type: "prospecto", direction: "entrante", body: "hola", created_at }
        : { conversation_id: conv, sender_type: "agente_ia", direction: "saliente", origin: "inicio_campana", body: "hola", delivery_status: paso, created_at }) as any
    ));
  }
}
const calcular = async (id: string) => (await leerPreviaDeCampana(id, { ahora: EN_HORARIO }))!;
function motivos(c: CalculoPrevia) {
  const m = new Map<string, string>();
  for (const g of c.previa.grupos) for (const x of g.motivos) for (const f of x.filas) {
    assert.ok(!m.has(f.id), "nadie está en dos listas");
    m.set(f.id, x.clave);
  }
  assert.equal(m.size, c.previa.total);
  assert.equal(c.previa.elegibles + c.previa.excluidos + c.previa.dudosos, c.previa.total);
  return m;
}

test("la previa no escribe y coincide, persona por persona, con lo que después hace el motor", async () => {
  const c = await crearCampana("previa motor", 11);
  const [libre, baja, tresFallidos, mixto, salidas, contesto, dosFallos, otraFicha, reservado, enOtra, sinTelefono] = c.destinatarios;
  await createDetention({ contactId: baja.contactId, motive: "no_contacto", source: "operador" });
  await historial(tresFallidos.contactId, ["fallido", "fallido", "fallido"]);
  await historial(mixto.contactId, ["fallido", "leido", "fallido"]);
  await historial(salidas.contactId, ["leido", "leido", "leido"]);
  await historial(contesto.contactId, ["leido", "leido", "leido", "respondio", "leido"]);
  await historial(dosFallos.contactId, ["fallido", "fallido"]);
  // El mismo número en otro perfil: el tope es por persona y lo suma.
  const ajena = await crearContacto({ area: "civil", telefono: otraFicha.phone });
  await historial(ajena.id, ["leido", "leido", "leido"], "civil");
  bien(await db().from("contacts").update({ phone: null }).eq("id", sinTelefono.contactId));
  const otra = await crearCampana("previa otra", 0);
  await sumar(otra.campaignId, reservado.contactId, { status: "enviado", sent_at: new Date().toISOString(), telefono_reservado: reservado.phone, telefono_reservado_at: new Date().toISOString() });
  await sumar(otra.campaignId, enOtra.contactId);

  const antes = await estadoDestinatarios(c.campaignId);
  pedidos = [];
  // La reserva vence según el reloj de la base: esta prueba calcula con la hora real y abre el horario a mano.
  const calculo = (await leerPreviaDeCampana(c.campaignId))!;
  const escrituras = pedidos.filter((p) => !["GET", "HEAD"].includes(p.metodo)).map((p) => p.ruta);
  assert.deepEqual([...new Set(escrituras)].filter((r) => r !== "rpc/detained_contact_ids"), [], "solo lecturas");
  assert.deepEqual(await estadoDestinatarios(c.campaignId), antes);
  const base = new Map(calculo.previa.grupos.flatMap((g) => g.motivos.flatMap((m) => m.filas.map((f) => [f.id, f.base] as const))));
  motivos(calculo);
  const esperado: [typeof libre, string][] = [
    [libre, "sale"], [baja, "detenido"], [tresFallidos, "tope_fallidos"], [mixto, "tope_mixto"], [salidas, "tope_salidas"], [contesto, "sale"],
    [dosFallos, "sale"], [otraFicha, "tope_salidas"], [reservado, "reserva_activa"], [enOtra, "tambien_campana"], [sinTelefono, "sin_telefono"],
  ];
  for (const [d, motivo] of esperado) assert.equal(base.get(d.ccId), motivo, motivo);

  for (let i = 0; i < 14; i++) await tickCampaign(c.campaignId, { now: EN_HORARIO });
  const despues = await estadoDestinatarios(c.campaignId);
  for (const [d, motivo] of esperado) {
    const f = despues.get(d.ccId);
    const texto = `${motivo}: ${f.status} ${f.error ?? f.review_reason ?? ""}`;
    if (["sale", "tambien_campana"].includes(motivo)) assert.equal(f.status, "enviado", texto);
    else if (motivo === "detenido") assert.equal(f.status, "opt_out", texto);
    else if (motivo === "reserva_activa") assert.match(`${f.status} ${f.review_reason}`, /^revisar Conflicto entre campañas/, texto);
    else assert.match(`${f.status} ${f.error}`, motivo === "sin_telefono" ? /^fallo Sin teléfono/ : /^fallo Tope por persona/, texto);
  }
  const final = await calcular(c.campaignId);
  assert.deepEqual([final.previa.total, final.yaResueltos], [1, 10], "solo queda el que hay que revisar");
  assert.notEqual(final.huella, calculo.huella);
});

test("la regla de la reserva es la misma que aplica la base", async () => {
  const casos: Record<string, unknown>[] = [
    { status: "enviado", sent_at: new Date().toISOString(), hace: 60 },
    { status: "enviado", sent_at: new Date().toISOString(), hace: 900 },
    { status: "enviando", claimed: 70, hace: 60 },
    { status: "enviando", claimed: 910, hace: 900 },
    { status: "enviando", claimed: 910, hace: 900, inicio: 890 },
    { status: "enviando", claimed: 10, hace: 60 },
    { status: "revisar", send_uncertain: true, hace: 9000 },
    { status: "revisar", hace: 60 },
    { status: "fallo", hace: 60 },
    { status: "opt_out", hace: 60 },
    { status: "opt_out", sent_at: new Date().toISOString(), hace: 60 },
  ];
  const at = (s: unknown) => (typeof s === "number" ? new Date(Date.now() - s * 1000).toISOString() : null);
  for (const { hace, claimed, inicio, ...x } of casos) {
    const a = await crearCampana("reserva espejo A", 1);
    const b = await crearCampana("reserva espejo B", 0);
    const d = a.destinatarios[0];
    await sumar(b.campaignId, d.contactId, { ...x, claimed_at: at(claimed), send_started_at: at(inicio), telefono_reservado: d.phone, telefono_reservado_at: at(hace) });
    const segunPrevia = (await leerPreviaDeCampana(a.campaignId))!.previa.grupos.flatMap((g) => g.motivos.flatMap((m) => m.filas))[0].base === "reserva_activa";
    const token = randomUUID();
    bien(await db().rpc("campaign_claim_next", { p_campaign: a.campaignId, p_token: token }));
    const r = bien(await db().rpc("campaign_reserve_phone", { p_campaign_contact: d.ccId, p_token: token })).data as any;
    assert.equal(segunPrevia, r.resultado === "conflicto", JSON.stringify({ hace, claimed, inicio, ...x }));
  }
});

test("tope diario, horario, pausa y falta de línea cambian el grupo, no el total", async () => {
  const c = await crearCampana("previa condiciones", 4);
  bien(await db().from("campaigns").update({ daily_send_limit: 3 }).eq("id", c.campaignId));
  const contarDe = (x: CalculoPrevia) => (motivos(x), Object.fromEntries(x.previa.grupos.flatMap((g) => g.motivos.map((m) => [m.clave, m.cantidad]))));
  const enHora = await calcular(c.campaignId);
  assert.deepEqual(contarDe(enHora), { sale: 3, tope_diario: 1 });
  const domingo = (await leerPreviaDeCampana(c.campaignId, { ahora: new Date("2026-10-04T15:00:00Z") }))!;
  assert.deepEqual(contarDe(domingo), { fuera_de_horario: 4 });
  assert.equal(domingo.huella, enHora.huella, "la hora no cambia la huella");
  await fijarPausa(CON_PAUSA);
  try {
    assert.deepEqual(contarDe(await calcular(c.campaignId)), { pausa_general: 4 });
  } finally {
    await fijarPausa(SIN_PAUSA);
  }
  bien(await db().from("campaigns").update({ line_id: null, status: "borrador" }).eq("id", c.campaignId));
  const sinLinea = await calcular(c.campaignId);
  assert.deepEqual([contarDe(sinLinea), sinLinea.ficha.linea], [{ sin_linea_o_plantilla: 4 }, null]);
  assert.equal((await controlarHuella(c.campaignId, enHora.huella, { ahora: EN_HORARIO }) as any).status, 409);
  assert.deepEqual(await controlarHuella(c.campaignId, sinLinea.huella, { ahora: EN_HORARIO }), { ok: true });
});

test("lee en tandas: 1.250 personas entran completas y con pocas consultas", async () => {
  const c = await crearCampana("previa grande", 0);
  const lote = Date.now().toString().slice(-4);
  const N = 1250;
  for (let i = 0; i < N; i += 250) {
    const filas = Array.from({ length: 250 }, (_, k) => ({ area: "agencia_0km", rubro_id: AGENCIA, full_name: `Lote ${i + k}`, phone: `54935${lote}${String(i + k).padStart(4, "0")}`, source: "base_de_datos" }));
    const { data } = bien(await db().from("contacts").insert(filas as any).select("id"));
    bien(await db().from("campaign_contacts").insert((data as any[]).map((x) => ({ campaign_id: c.campaignId, contact_id: x.id, status: "pendiente", priority: 1 })) as any));
  }
  pedidos = [];
  const r = await calcular(c.campaignId);
  motivos(r);
  assert.deepEqual([r.previa.total, r.previa.elegibles], [N, N]);
  assert.ok(pedidos.length < N / 8, `${pedidos.length} consultas`);
});

test("una lectura que falla nunca da un número: ni en el cálculo, ni en la ruta, ni al comparar la huella", async () => {
  const c = await crearCampana("previa falla", 2);
  await historial(c.destinatarios[0].contactId, ["leido"]);
  const cookie = await prepararSesionDePrueba();
  assert.ok(cookie !== null);
  const { huella } = await calcular(c.campaignId);
  const lecturas = ["conversations", "messages", "contacts", "campaign_contacts", "followup_tasks", "wasender_segundos_intentos", "rpc/detained_contact_ids", "contact_calendar_exceptions", "profile_lines", "rubros", "whatsapp_templates", "template_assignments"];
  for (const tabla of lecturas) {
    interceptar = (u) => (u.pathname === `/rest/v1/${tabla}` ? falla() : undefined);
    try {
      await assert.rejects(calcular(c.campaignId), (e: Error) => e instanceof Error, tabla);
      const res = await GET(pedido(`http://localhost/api/campaigns/${c.campaignId}/previa?perfil=agencia_0km`), { params: Promise.resolve({ id: c.campaignId }) });
      assert.equal(res.status, 503, tabla);
      assert.deepEqual(Object.keys(await res.json()), ["error"], "sin cifras ni detalle interno");
      const control = await controlarHuella(c.campaignId, huella, { ahora: EN_HORARIO });
      assert.equal(!control.ok && control.status, 503, tabla);
    } finally {
      interceptar = null;
    }
  }
});

test("la ruta: solo desde su perfil, resumen sin datos de personas y lista exacta", async () => {
  await prepararSesionDePrueba();
  const c = await crearCampana("previa ruta", 2);
  const ver = async (q: string, id = c.campaignId) => {
    const r = await GET(pedido(`http://localhost/api/campaigns/${id}/previa${q}`), { params: Promise.resolve({ id }) });
    return { status: r.status, cuerpo: await r.json() };
  };
  assert.equal((await ver("?perfil=juridico")).status, 403);
  assert.equal((await ver("")).status, 400);
  assert.equal((await ver("?perfil=agencia_0km", randomUUID())).status, 404);
  assert.equal((await ver("?perfil=agencia_0km&motivo=nada")).status, 400);
  const { status, cuerpo } = await ver("?perfil=agencia_0km");
  assert.deepEqual([status, cuerpo.total], [200, 2]);
  assert.ok(!JSON.stringify(cuerpo).includes(c.destinatarios[0].phone));
  const motivo = cuerpo.grupos.flatMap((g: any) => g.motivos)[0];
  const lista = await ver(`?perfil=agencia_0km&motivo=${motivo.clave}`);
  assert.deepEqual([lista.cuerpo.total, lista.cuerpo.filas.length, lista.cuerpo.huella], [motivo.cantidad, 2, cuerpo.huella]);
});

test("Civil y Penal comparten: la otra ficha del mismo número avisa; la de otro rubro no se nombra", async () => {
  const c = await crearCampana("previa aislada", 1);
  const d = c.destinatarios[0];
  const civil = await crearContacto({ area: "civil", telefono: d.phone });
  const penal = await crearContacto({ area: "penal", telefono: d.phone });
  const camp = async (area: string, nombre: string) => {
    const otra = await crearCampana(nombre, 0);
    bien(await db().from("campaigns").update({ area, status: "borrador" } as any).eq("id", otra.campaignId));
    return otra.campaignId;
  };
  const [idCivil, idPenal] = [await camp("civil", "de civil"), await camp("penal", "de penal")];
  const [ccCivil] = [await sumar(idCivil, civil.id), await sumar(idPenal, penal.id)];
  const enJuridico = (await calcular(idCivil)).previa.grupos.flatMap((g) => g.motivos.flatMap((m) => m.filas)).find((f) => f.id === ccCivil)!;
  assert.equal(enJuridico.base, "tambien_campana");
  const deAfuera = await calcular(c.campaignId);
  assert.equal(motivos(deAfuera).get(d.ccId), "sale");
  assert.doesNotMatch(JSON.stringify(deAfuera), /de civil|de penal/);
  assert.deepEqual(await leerSolapesDeContactos([civil.id], { area: "civil", campaignId: idCivil }), { frenados_por_tope: 0, en_otra_campana: 1 });
  await historial(d.contactId, ["leido", "leido", "leido"]);
  assert.deepEqual(await leerSolapesDeContactos([civil.id], { area: "civil", campaignId: idCivil }), { frenados_por_tope: 1, en_otra_campana: 1 });
});

const cuerpo = (x: unknown) => ({ method: "POST", body: JSON.stringify(x) });
const campana = async (id: string) => bien(await db().from("campaigns").select("status, archived_at").eq("id", id).single()).data as any;
const todasLasFilas = (c: CalculoPrevia) => c.previa.grupos.flatMap((g) => g.motivos.flatMap((m) => m.filas));

test("lanzar con una lista vieja: 409 sin tocar ni enviar; sin poder comprobarla: 503; con la actual: lanza", async () => {
  await prepararSesionDePrueba();
  const c = await crearCampana("previa lanzar", 1);
  bien(await db().from("campaigns").update({ status: "borrador", started_at: null }).eq("id", c.campaignId));
  const mirar = async () => {
    const r = await GET(pedido(`http://localhost/api/campaigns/${c.campaignId}/previa?perfil=agencia_0km`), { params: Promise.resolve({ id: c.campaignId }) });
    return (await r.json()).huella as string;
  };
  const pedir = async (huella: string) => {
    const r = await lanzar(pedido(`http://localhost/api/campaigns/${c.campaignId}/launch`, cuerpo({ perfil: "agencia_0km", huella })), { params: Promise.resolve({ id: c.campaignId }) });
    return { status: r.status, dicho: (await r.json()) as any };
  };
  // Meta simulado: al lanzar se confirma la plantilla.
  const enMeta = () => Response.json({ data: [{ id: "meta-prueba-primer-contacto", name: "prueba_primer_contacto", language: "es_AR", status: "APPROVED", category: "MARKETING", components: [{ type: "BODY", text: "Hola {{1}}, soy {{2}} de {{3}}.", example: { body_text: [["Juan", "Ana", "Marca"]] } }] }] });
  const meta = (u: URL) => (u.pathname.endsWith("/message_templates") ? enMeta() : undefined);
  interceptar = meta;
  const vieja = await mirar();
  await sumar(c.campaignId, (await crearContacto({ area: "agencia_0km", rubroId: AGENCIA })).id);
  const enviados = red.envios.length;

  const conVieja = await pedir(vieja);
  assert.deepEqual([conVieja.status, conVieja.dicho.lista_cambio], [409, true], JSON.stringify(conVieja.dicho));
  interceptar = (u) => (u.pathname === "/rest/v1/conversations" ? falla() : undefined);
  try {
    assert.equal((await pedir(vieja)).status, 503);
  } finally {
    interceptar = meta;
  }
  assert.equal((await campana(c.campaignId)).status, "borrador");
  assert.equal(red.envios.length, enviados);

  const conActual = await pedir(await mirar());
  assert.equal(conActual.status, 200, JSON.stringify(conActual.dicho));
  assert.equal((await campana(c.campaignId)).status, "en_curso");
  interceptar = null;
});

test("sumar una base: la vista previa dice cuántos frena el tope y cuántos esperan en otra campaña; si no se sabe, no es cero", async () => {
  await prepararSesionDePrueba();
  const destino = await crearCampana("previa suma destino", 0);
  const otra = await crearCampana("previa suma otra", 2);
  const base = bien(await db().from("imported_bases").insert({ area: "agencia_0km", name: "PRUEBA solapes", source_label: "prueba", total_rows: 2, created_rows: 2 } as any).select("id").single()).data!.id as string;
  bien(await db().from("imported_base_rows").insert(otra.destinatarios.map((d, i) => ({ base_id: base, contact_id: d.contactId, row_number: i + 1, raw_data: {}, status: "creado" })) as any));
  // Con mensajes sin respuesta pero sin contar como «ya contactado» no hay forma: se incluye a propósito.
  await historial(otra.destinatarios[0].contactId, ["fallido", "fallido", "fallido"]);
  const ver = async () => {
    const r = await planear(pedido("http://localhost/api/campaigns/plan", cuerpo({ base_id: base, campaign_id: destino.campaignId, include_previously_contacted: true, channel_id: await canalId("agencia_0km") })));
    assert.equal(r.status, 200);
    return (await r.json()).plan;
  };
  const plan = await ver();
  assert.deepEqual([plan.elegibles, plan.frenados_por_tope, plan.en_otra_campana], [2, 1, 2]);
  interceptar = (u) => (u.pathname === "/rest/v1/conversations" ? falla() : undefined);
  try {
    const sinLeer = await ver();
    assert.deepEqual([sinLeer.elegibles, sinLeer.frenados_por_tope, sinLeer.en_otra_campana], [2, null, null]);
  } finally {
    interceptar = null;
  }
});

test("línea por QR antes de arrancar, y pausa entre tandas: nadie figura como que puede salir ahora", async () => {
  process.env.WASENDER_HABILITADO = "true";
  process.env.WASENDER_CLAVE_CIFRADO = "clave-de-cifrado-solo-de-prueba";
  const s = db();
  const linea = bien(await s.from("wasender_lineas" as any).insert({ rubro_id: AGENCIA, area: "agencia_0km", nombre: "PRUEBA previa por QR", telefono: `+${telefonoFicticio()}`, estado: "connected", habilitada: true, api_key_cifrada: cifrar("llave-de-prueba"), calentamiento_desde: "2026-08-01T00:00:00Z" } as any).select("id").single()).data as any;
  const plantilla = bien(await s.from("wasender_plantillas" as any).insert({ rubro_id: AGENCIA, nombre: `prueba_previa_${Date.now()}`, uso: "campana", cuerpo: "Hola {nombre}, ¿seguís buscando auto?", variantes: ["Buenas {nombre}, te escribo por el auto que mirabas.", "Qué tal {nombre}: ¿querés ver opciones de cuotas?", "{nombre}, tenemos novedades de modelos para vos, ¿te cuento?"] } as any).select("id").single()).data as any;
  const qr = await crearCampana("previa por qr", 2);
  bien(await s.from("campaigns").update({ proveedor: "wasender", wasender_line_id: linea.id, wasender_plantilla_id: plantilla.id, wasender_rotar_inicio: false } as any).eq("id", qr.campaignId));
  // El horario abre a las 8 y el plan de la línea siempre arranca unos minutos después.
  const alAbrir = new Date("2026-10-06T11:00:00Z");
  const antes = (await leerPreviaDeCampana(qr.campaignId, { ahora: alAbrir }))!;
  assert.deepEqual([antes.previa.elegibles, todasLasFilas(antes).map((f) => f.base)], [0, ["sale", "sale"]]);
  assert.match(todasLasFilas(antes)[0].detalle!, /empieza a enviar a las/);
  assert.equal((await tickCampaign(qr.campaignId, { now: alAbrir })).action, "batch_pause", "lo mismo que hace el motor");

  const meta = await crearCampana("previa entre tandas", 2);
  bien(await s.from("campaigns").update({ batch_paused_until: new Date(EN_HORARIO.getTime() + 300_000).toISOString() }).eq("id", meta.campaignId));
  const enPausa = await calcular(meta.campaignId);
  assert.equal(enPausa.previa.elegibles, 0);
  assert.match(todasLasFilas(enPausa)[0].detalle!, /pausa entre tandas hasta las 12:05/i);
  // Al lanzar o reanudar, el motor limpia esa pausa: en una pausada no frena.
  bien(await s.from("campaigns").update({ status: "pausada" }).eq("id", meta.campaignId));
  assert.equal((await calcular(meta.campaignId)).previa.elegibles, 2);
});

test("con días de ejecución, el día que anuncia es uno en el que envía", async () => {
  const c = await crearCampana("previa dias", 1);
  bien(await db().from("campaigns").update({ run_days: [1] } as any).eq("id", c.campaignId));
  const lunesDeNoche = new Date("2026-10-06T02:00:00Z");
  const r = (await leerPreviaDeCampana(c.campaignId, { ahora: lunesDeNoche }))!;
  assert.match(todasLasFilas(r)[0].detalle!, /abre el lunes/i);
});

test("sin la migración de reservas, el teléfono repetido no se anuncia como frenado", async () => {
  const c = await crearCampana("previa sin reservas", 1);
  const gemela = await crearContacto({ area: "civil", telefono: c.destinatarios[0].phone });
  await sumar(c.campaignId, gemela.id, { queued_at: new Date(Date.now() + 1000).toISOString() });
  const explicacion = async () => (await calcular(c.campaignId)).previa.grupos[2].motivos.find((m) => m.clave === "telefono_repetido")!.explicacion;
  assert.match(await explicacion(), /a revisar/);
  interceptar = (u) =>
    u.pathname === "/rest/v1/campaign_contacts" && u.searchParams.has("telefono_reservado")
      ? new Response(JSON.stringify({ code: "42703", message: "no existe la columna" }), { status: 400, headers: { "content-type": "application/json" } })
      : undefined;
  try {
    assert.match(await explicacion(), /recibiría dos mensajes/);
  } finally {
    interceptar = null;
  }
});

test("un envío incierto en una campaña archivada se resuelve sin reactivarla, y libera el teléfono", async () => {
  await prepararSesionDePrueba();
  for (const accion of ["descartar", "reintentar"] as const) {
    const vieja = await crearCampana(`previa archivada ${accion}`, 1);
    const d = vieja.destinatarios[0];
    bien(await db().from("campaign_contacts").update({ status: "revisar", send_uncertain: true, telefono_reservado: d.phone, telefono_reservado_at: new Date().toISOString() } as any).eq("id", d.ccId));
    bien(await db().from("campaigns").update({ status: "pausada", archived_at: new Date().toISOString() }).eq("id", vieja.campaignId));
    const nueva = await crearCampana(`previa trabada ${accion}`, 0);
    await sumar(nueva.campaignId, d.contactId);
    const motivo = async () => todasLasFilas((await leerPreviaDeCampana(nueva.campaignId))!)[0].base;
    assert.equal(await motivo(), "reserva_activa");

    const antes = await campana(vieja.campaignId);
    const enviados = red.envios.length;
    const r = await resolver(pedido(`http://localhost/api/campaigns/${vieja.campaignId}/destinatarios/${d.ccId}`, cuerpo({ accion, confirmar_incierto: true })), { params: Promise.resolve({ id: vieja.campaignId, ccId: d.ccId }) });
    assert.equal(r.status, 200, JSON.stringify(await r.json()));
    assert.deepEqual(await campana(vieja.campaignId), antes);
    assert.equal((await tickCampaign(vieja.campaignId, { now: EN_HORARIO })).action, "not_running");
    assert.equal(red.envios.length, enviados);
    assert.notEqual(await motivo(), "reserva_activa");
  }
});
