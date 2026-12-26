// Etapa 4 · 4A — Los grupos de Chats contra la base (plano 04 · 3.1 y 3.3): cifra = lista = suma de páginas, nada de
// un negocio sale en otro y contestar saca a la persona en la siguiente lectura. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { randomUUID } from "node:crypto";
import { POST as formulario } from "@/app/api/landing/route";
import { GET as grupos } from "@/app/api/chats/grupos/route";
import { PATCH as editarContacto } from "@/app/api/contacts/[id]/route";
import { POST as responderManual } from "@/app/api/conversations/[id]/messages/route";
import { TEXTO_SIN_RESPUESTA } from "@/lib/agentes/automaticos";
import { TRATAMIENTO_ATENCION } from "@/lib/captacion/reglas";
import { olvidarCifras } from "@/lib/cifras/memoria";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import type { FilaGrupo, RespuestaConteos, RespuestaGrupo } from "@/lib/chats/tipos";
import { handleInboundMessage } from "@/lib/inbound";
import { SLUGS_PERFIL, type SlugPerfil } from "@/lib/marca";
import { TEXTO_EN_DUDA } from "@/lib/marketing/presupuestos";
import { ensureOpportunity } from "@/lib/opportunities";
import { RUBRO_IDS } from "@/lib/rubros";

const AREA = { juridico: "civil", coberturas_medicas: "coberturas_medicas", agencia_0km: "agencia_0km", marketing: "marketing" } as const;
const CON_CIFRA = ["captados", "prioritarios", "seguimiento", "incidencias"] as const;
const POR_DERIVAR = 45;
const hace = (horas: number) => new Date(Date.now() - horas * 3600_000).toISOString();

let red: RedSimulada;
/** Contactos sembrados: negocio → caso → id. */
const casos = Object.fromEntries(SLUGS_PERFIL.map((p) => [p, {}])) as Record<SlugPerfil, Record<string, { contacto: string; chat: string; telefono: string }>>;
const negocioDe = new Map<string, SlugPerfil>();

async function pedir<T>(consulta: string): Promise<{ status: number; cuerpo: T }> {
  const r = await grupos(pedido(`http://local/api/chats/grupos?${consulta}`));
  return { status: r.status, cuerpo: (await r.json()) as T };
}
async function todas(perfil: SlugPerfil, filtros: string): Promise<{ total: number | null; filas: FilaGrupo[] }> {
  const filas: FilaGrupo[] = [];
  for (let pagina = 1; ; pagina++) {
    const { status, cuerpo } = await pedir<RespuestaGrupo>(`perfil=${perfil}&${filtros}&pagina=${pagina}`);
    assert.equal(status, 200, filtros);
    assert.deepEqual([cuerpo.perfil, cuerpo.pagina, cuerpo.sinLeer], [perfil, pagina, []], filtros);
    filas.push(...cuerpo.filas);
    if (pagina >= cuerpo.paginas) return { total: cuerpo.total, filas };
  }
}

/** Una persona con chat y un mensaje suyo; `cambios` se aplica a su oportunidad. */
async function sembrar(perfil: SlugPerfil, caso: string, o: { hace?: number; ia?: boolean; cambios?: string; area?: "penal" } = {}) {
  const area = o.area ?? AREA[perfil];
  const c = await crearContacto({ area, rubroId: RUBRO_IDS[perfil], nombre: `Prueba ${caso}` });
  const chat = await crearConversacion(c.id, { area, aiEnabled: o.ia ?? true });
  const { error } = await db().from("messages").insert({ conversation_id: chat, sender_type: "prospecto", direction: "entrante", body: "Hola", created_at: hace(o.hace ?? 1) });
  if (error) throw new Error(error.message);
  if (o.cambios) sql(`update public.opportunities set ${o.cambios} where contact_id = '${c.id}'`);
  negocioDe.set(c.id, perfil);
  casos[perfil][caso] = { contacto: c.id, chat, telefono: c.phone };
  return casos[perfil][caso];
}
const turno = (chat: string, resultado: string, error: string | null) =>
  sql(`insert into public.agent_turn_logs (conversation_id, proveedor, modelo_pedido, resultado, error) values ('${chat}', 'prueba', 'prueba', '${resultado}', ${error ? `'${error}'` : "null"})`);

const PIDE = "attention_state = 'requiere_humano', attention_category = 'comercial'";
const interesado = (motivo: string, horas: number) => `interest_state = 'interesado', interest_state_reason = '${motivo}', interest_at = '${hace(horas)}', ultima_palabra = 'nosotros'`;

before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
  for (const p of SLUGS_PERFIL) {
    await sembrar(p, "pide", { hace: 30, ia: false, cambios: `${PIDE}, attention_reason = 'pide_persona'` });
    await sembrar(p, "volvio", { ia: false, cambios: `${PIDE}, attention_reason = 'mensaje_posterior_captado', capture_state = 'captado', captured_at = '${hace(90)}', derivation_state = 'derivado'` });
    await sembrar(p, "vos", { ia: false });
    await sembrar(p, "nadie");
    turno((await sembrar(p, "silencio")).chat, "sin_texto", null);
    turno((await sembrar(p, "contestador")).chat, "bloqueado", TEXTO_SIN_RESPUESTA.respuesta_automatica);
    await sembrar(p, "posible", { cambios: "posible_captacion = true, ultima_palabra = 'nosotros'" });
    await sembrar(p, "presupuesto", { cambios: interesado("pidio_presupuesto", 5) });
    await sembrar(p, "operador", { cambios: interesado("operador", 5) });
    await sembrar(p, "revisado", { cambios: interesado("revision_captado", 5) });
    await sembrar(p, "interes-viejo", { cambios: interesado("operador", 31 * 24) });
    // Interesados que ya decidiste: no son prioritarios.
    await sembrar(p, "interesado-captado", { cambios: `${interesado("operador", 5)}, capture_state = 'captado', captured_at = '${hace(1)}'` });
    await sembrar(p, "interesado-perdido", { cambios: `${interesado("pidio_presupuesto", 5)}, capture_state = 'perdido'` });
    await sembrar(p, "vos-12-dias", { hace: 12 * 24 + 1, ia: false });
    await sembrar(p, "ia-12-dias", { hace: 12 * 24 + 1 });
    await sembrar(p, "vos-31-dias", { hace: 31 * 24, ia: false });
    for (let i = 0; i < POR_DERIVAR; i++) await sembrar(p, `captado-${i}`, { cambios: `capture_state = 'captado', captured_at = '${hace(i ? 1 : 30)}', ultima_palabra = 'nosotros'` });
    const { contacto, chat } = casos[p].nadie;
    sql(`insert into public.recordatorios (rubro_id, contact_id, conversation_id, texto, vence_at) select '${RUBRO_IDS[p]}', '${contacto}', '${chat}', 'Recordatorio ' || n, now() + n * interval '1 hour' from generate_series(1, 43) n`);
    // En alguien que no está en Prioritarios: una amenaza abierta cambia el motivo.
    sql(`insert into public.incidences (rubro_id, contact_id, conversation_id, kind) values ('${RUBRO_IDS[p]}', '${casos[p].revisado.contacto}', '${casos[p].revisado.chat}', 'amenaza_legal')`);
    sql(`insert into public.contact_detentions (rubro_id, contact_id, motive, source) values ('${RUBRO_IDS[p]}', '${casos[p].silencio.contacto}', 'desinteres', 'operador')`);
  }
  await sembrar("juridico", "penal", { ia: false, area: "penal" });
  olvidarCifras();
});
after(() => red.restaurar());

test("por cada negocio, los conteos son el total y la suma de las páginas", async () => {
  for (const p of SLUGS_PERFIL) {
    const { conteos } = (await pedir<RespuestaConteos>(`perfil=${p}&conteos=1`)).cuerpo;
    for (const g of CON_CIFRA) {
      const { total, filas } = await todas(p, `grupo=${g}`);
      const suman = filas.filter((f) => g !== "incidencias" || f.tramo !== "Detenciones");
      assert.ok(total! > 0, `${p} ${g}`);
      assert.deepEqual([conteos[g], suman.length], [total, total], `${p} ${g}`);
      assert.equal(new Set(filas.map((f) => f.clave)).size, filas.length, `${p} ${g}: sin repetidos entre páginas`);
    }
  }
});

test("una fila de un negocio nunca sale en otro", async () => {
  for (const p of SLUGS_PERFIL) {
    for (const g of [...CON_CIFRA, "esperan"]) {
      for (const f of (await todas(p, `grupo=${g}`)).filas) if (f.contactId && negocioDe.has(f.contactId)) assert.equal(negocioDe.get(f.contactId), p, `${p} ${g}`);
    }
    const ajeno = casos[p === "marketing" ? "juridico" : "marketing"].pide.telefono;
    assert.equal((await todas(p, `grupo=prioritarios&q=${ajeno}`)).total, 0, "ni buscando su teléfono");
  }
});

test("Prioritarios: entra cada caso con su motivo y nivel, y nadie más", async () => {
  for (const p of SLUGS_PERFIL) {
    const { filas } = await todas(p, "grupo=prioritarios");
    const caso = new Map(Object.entries(casos[p]).map(([nombre, c]) => [c.contacto, nombre]));
    const mias = filas.flatMap((f) => (caso.has(f.contactId ?? "") && f.nombre !== "Prueba penal" ? [[caso.get(f.contactId!), f.motivo]] : []));
    assert.deepEqual(mias.slice(0, 4), [
      ["pide", TRATAMIENTO_ATENCION.pide_persona.label],
      ...mias.slice(1, 3),
      ["nadie", "Nadie le contestó"],
    ], p);
    assert.deepEqual(new Map(mias.slice(1, 3) as [string, string][]), new Map([["volvio", "Captado: volvió a escribir"], ["vos", "Te contestó: lo atendés vos"]]), p);
    assert.deepEqual(new Map(mias.slice(4) as [string, string][]), new Map([
      ["vos-12-dias", "Te contestó hace 12 días"],
      ["presupuesto", "Interesado: pidió presupuesto"],
      ["operador", "Interesado: lo marcaste vos"],
      ["posible", "¿Quedó captado? Decidilo vos"],
    ]), p);
  }
});

test("«piden_persona» son los mismos que cuenta el aviso de Hoy, y «esperan», la lista única", async () => {
  for (const p of SLUGS_PERFIL) {
    const { lista } = await leerQuienesEsperan(RUBRO_IDS[p], AREAS_DE_PERFIL[p]);
    const claves = (filas: { clave: string }[]) => filas.map((f) => f.clave).sort();
    assert.deepEqual(claves((await todas(p, "grupo=esperan")).filas), claves(lista!));
    assert.deepEqual(claves((await todas(p, "grupo=prioritarios&motivo=piden_persona")).filas), claves(lista!.filter((x) => x.motivos.includes("pidio_persona"))));
  }
});

test("Captados: los tramos suman el grupo; un derivado que volvió a escribir está en los dos grupos", async () => {
  const total = (await todas("marketing", "grupo=captados")).total!;
  const [faltan, derivados] = [await todas("marketing", "grupo=captados&tramo=por-derivar"), await todas("marketing", "grupo=captados&tramo=derivados")];
  assert.equal(faltan.total! + derivados.total!, total);
  assert.ok(faltan.total! >= POR_DERIVAR);
  assert.ok(derivados.filas.some((f) => f.contactId === casos.marketing.volvio.contacto));
});

test("Penal y teléfono filtran en el servidor; el teléfono no viaja", async () => {
  const { penal, pide } = casos.juridico;
  const soloPenal = (await todas("juridico", "grupo=prioritarios&penal=1")).filas;
  assert.ok(soloPenal.some((f) => f.contactId === penal.contacto) && soloPenal.every((f) => f.penal));
  const buscado = await todas("juridico", `grupo=prioritarios&q=${pide.telefono}`);
  assert.deepEqual(buscado.filas.map((f) => f.contactId), [pide.contacto]);
  assert.ok(!JSON.stringify(buscado).includes(pide.telefono));
});

test("un presupuesto ya enviado no es prioritario en Marketing", async () => {
  sql(`insert into public.marketing_leads (contact_id, source_kind, sale_stage) values ('${casos.marketing.presupuesto.contacto}', 'directa', 'presupuesto_enviado') on conflict (contact_id) do update set sale_stage = excluded.sale_stage`);
  olvidarCifras();
  assert.ok(!(await todas("marketing", "grupo=prioritarios")).filas.some((f) => f.contactId === casos.marketing.presupuesto.contacto));
});

test("contestar saca a la persona en la siguiente lectura, de la fila y de la cifra", async () => {
  const leer = async () => ({
    conteo: (await pedir<RespuestaConteos>("perfil=juridico&conteos=1")).cuerpo.conteos.prioritarios!,
    quienes: new Set((await todas("juridico", "grupo=prioritarios")).filas.map((f) => f.contactId)),
  });
  for (const caso of ["pide", "vos", "nadie", "presupuesto"]) {
    const { chat, contacto } = casos.juridico[caso];
    // La persona escribió hace más de un día: con la ventana cerrada el texto a mano no sale.
    if (caso === "pide") sql(`update public.messages set created_at = '${hace(20)}' where conversation_id = '${chat}'`);
    const previo = await leer();
    assert.ok(previo.quienes.has(contacto), caso);
    const r = await responderManual(pedido("http://local/api", { method: "POST", body: JSON.stringify({ body: "Hola, te ayudo yo." }) }), { params: Promise.resolve({ id: chat }) });
    assert.equal(r.status, 200, `${caso}: ${await r.clone().text()}`);
    const luego = await leer();
    assert.ok(!luego.quienes.has(contacto), caso);
    assert.equal(luego.conteo, previo.conteo - 1, caso);
  }
});

test("tu mensaje que Meta avisa «fallido» devuelve a la persona a Prioritarios; un envío de campaña, no", async () => {
  for (const p of SLUGS_PERFIL) {
    const guardar = async (chat: string, cambios: Record<string, unknown>) => {
      const { error } = await db().from("messages").insert({ conversation_id: chat, sender_type: "admin", direction: "saliente", origin: "atencion_humana", body: "Te cuento", delivery_status: "enviado", metadata: {}, ...cambios });
      if (error) throw new Error(error.message);
    };
    const motivoDe = async (contacto: string) => (olvidarCifras(), (await todas(p, "grupo=prioritarios")).filas.filter((f) => f.contactId === contacto).map((f) => f.motivo));
    const { chat, contacto } = await sembrar(p, "fallido", { ia: false });
    await guardar(chat, { external_message_id: `wamid.falla-${p}` });
    assert.deepEqual(await motivoDe(contacto), [], `${p}: contestado`);
    // El aviso llega después: cambia la fila y no inserta nada, así que la última palabra sigue siendo tuya.
    sql(`update public.messages set delivery_status = 'fallido' where external_message_id = 'wamid.falla-${p}'`);
    assert.deepEqual(await motivoDe(contacto), ["Tu mensaje no salió"], p);
    await guardar(chat, {});
    assert.deepEqual(await motivoDe(contacto), [], `${p}: salió otro`);

    const campana = await sembrar(p, "campana-fallida", { ia: false });
    await guardar(campana.chat, { sender_type: "agente_ia", origin: "inicio_campana", delivery_status: "fallido" });
    await guardar(campana.chat, { metadata: { campaign_id: "x" }, delivery_status: "fallido" });
    assert.deepEqual(await motivoDe(campana.contacto), [], `${p}: campaña`);
  }
});

test("sin poder leer los turnos: error de Prioritarios, también con auto; conteos en null y los demás siguen", async () => {
  const deLaRed = globalThis.fetch;
  globalThis.fetch = (async (e: RequestInfo | URL, i?: RequestInit) =>
    String(e).includes("/agent_turn_logs?") && String(e).includes("error") ? new Response(JSON.stringify({ message: "falla de prueba" }), { status: 500 }) : deLaRed(e, i)) as typeof fetch;
  try {
    olvidarCifras();
    for (const grupo of ["prioritarios", "auto"]) {
      const r = await pedir<{ error: string; grupo: string; filas?: unknown }>(`perfil=marketing&grupo=${grupo}`);
      assert.deepEqual([r.status, r.cuerpo.grupo, r.cuerpo.filas], [500, "prioritarios", undefined]);
      assert.match(r.cuerpo.error, /^No se pudo leer Prioritarios/);
    }
    const { cuerpo } = await pedir<RespuestaConteos>("perfil=marketing&conteos=1");
    assert.deepEqual([cuerpo.conteos.prioritarios, cuerpo.proximos], [null, null]);
    assert.ok(cuerpo.conteos.captados! > 0);
  } finally {
    globalThis.fetch = deLaRed;
    olvidarCifras();
  }
});

/* 25/12, segunda revisión: alguien espera y no figuraba. */

/** Dónde figura esa persona ahora: grupo → [motivo, chat que abre]. */
async function dondeEsta(perfil: SlugPerfil, contacto: string) {
  olvidarCifras();
  const r: Record<string, [string, string | null][]> = {};
  for (const g of ["captados", "prioritarios", "esperan"]) {
    const suyas = (await todas(perfil, `grupo=${g}`)).filas.filter((f) => f.contactId === contacto);
    if (suyas.length) r[g] = suyas.map((f) => [f.motivo, f.conversationId]);
  }
  return r;
}
const mensaje = async (chat: string, horas: number, cambios: Record<string, unknown> = {}) => {
  const { error } = await db().from("messages").insert({ conversation_id: chat, sender_type: "prospecto", direction: "entrante", body: "¿Me contestan?", created_at: hace(horas), ...cambios } as never);
  if (error) throw new Error(error.message);
};
const TUYO = { sender_type: "admin", direction: "saliente", origin: "atencion_humana", delivery_status: "entregado" };
const PLANTILLA = { sender_type: "agente_ia", direction: "saliente", origin: "inicio_campana", delivery_status: "entregado" };

/** Alguien que entró por el formulario web, con su chat de WhatsApp aparte y la oportunidad todavía en el del formulario. */
async function malAtado(caso: string, o: { web: number; ia?: boolean; cambios?: string }) {
  const c = await crearContacto({ area: "civil", rubroId: RUBRO_IDS.juridico, nombre: `Prueba ${caso}` });
  const web = await crearConversacion(c.id, { area: "civil", type: "landing" });
  await mensaje(web, o.web, { body: "Consulta desde la web" });
  const chat = await crearConversacion(c.id, { area: "civil", aiEnabled: o.ia ?? false });
  sql(`update public.conversations set last_message_at = now() where id = '${chat}'`);
  if (o.cambios) sql(`update public.opportunities set ${o.cambios} where contact_id = '${c.id}'`);
  return { contacto: c.id, web, chat };
}
const oportunidad = (contacto: string) => sql(`select conversation_id || '|' || ultima_palabra || '|' || (last_inbound_at > now() - interval '1 minute') from public.opportunities where contact_id = '${contacto}'`);

test("quien dejó el formulario y después escribe por WhatsApp pasa a ese chat, y contestarle ahí lo saca", async () => {
  const telefono = "5491100555001";
  const alta = await formulario(new Request("http://local/api/landing", { method: "POST", headers: { "x-forwarded-for": "10.9.0.1" }, body: JSON.stringify({ area: "civil", full_name: "Persona Web", phone: telefono, consulta: "Tuve un accidente" }) }));
  assert.equal(alta.status, 200);
  const contacto = sql(`select id from public.contacts where phone = '${telefono}'`);
  const web = sql(`select id from public.conversations where contact_id = '${contacto}'`);
  sql(`update public.messages set created_at = now() - interval '8 days' where conversation_id = '${web}'; update public.opportunities set last_inbound_at = now() - interval '8 days', followup_state = 'caido' where contact_id = '${contacto}'`);

  const escribe = (externalMessageId: string, channelType: "whatsapp" | "instagram" = "whatsapp") => handleInboundMessage({ area: "civil", channelType, externalUserId: telefono, phone: telefono, body: "Hola, soy el del formulario", externalMessageId });
  const { conversationId: chat } = await escribe("wamid.web.1");
  assert.notEqual(chat, web);
  assert.equal(oportunidad(contacto), `${chat}|persona|true`);
  assert.equal(sql(`select followup_state from public.opportunities where contact_id = '${contacto}'`), "ninguno", "volvió a escribir: deja de estar caído");

  sql(`update public.conversations set ai_enabled = false, human_takeover_at = now() where id = '${chat}'`);
  assert.deepEqual(await dondeEsta("juridico", contacto), { prioritarios: [["Te contestó: lo atendés vos", chat]], esperan: [["Te escribió", chat]] });
  const r = await responderManual(pedido("http://local/api", { method: "POST", body: JSON.stringify({ body: "Hola, te ayudo yo.", clave: randomUUID() }) }), { params: Promise.resolve({ id: chat! }) });
  assert.equal(r.status, 200, await r.clone().text());
  assert.deepEqual(await dondeEsta("juridico", contacto), {});
});

test("la oportunidad sigue el último mensaje de la persona: nunca uno nuestro, uno más viejo ni un chat ajeno", async () => {
  const { contacto, web, chat } = await malAtado("solo plantilla", { web: 2, ia: true });
  await mensaje(chat, 1, PLANTILLA);
  await ensureOpportunity({ contactId: contacto, conversationId: chat });
  assert.equal(sql(`select conversation_id from public.opportunities where contact_id = '${contacto}'`), web);

  await mensaje(chat, 0);
  await ensureOpportunity({ contactId: contacto, conversationId: chat });
  assert.equal(oportunidad(contacto), `${chat}|persona|true`);
  const instagram = await crearConversacion(contacto, { area: "civil", type: "instagram" });
  const donde = () => sql(`select conversation_id from public.opportunities where contact_id = '${contacto}'`);
  await mensaje(instagram, 5);
  await ensureOpportunity({ contactId: contacto, conversationId: instagram });
  assert.equal(donde(), chat, "lo de Instagram es más viejo");
  await mensaje(instagram, 0, TUYO);
  await ensureOpportunity({ contactId: contacto, conversationId: instagram });
  assert.equal(donde(), chat, "le escribiste vos");
  await mensaje(instagram, 0);
  await ensureOpportunity({ contactId: contacto, conversationId: instagram });
  assert.equal(oportunidad(contacto), `${instagram}|persona|true`);
  await ensureOpportunity({ contactId: contacto, conversationId: chat });
  assert.equal(donde(), instagram, "un segundo intento sobre el chat viejo no la devuelve");

  const ajeno = casos.juridico.vos.chat;
  const otro = await malAtado("chat ajeno", { web: 2 });
  await ensureOpportunity({ contactId: otro.contacto, conversationId: ajeno });
  assert.equal(sql(`select conversation_id from public.opportunities where contact_id = '${otro.contacto}'`), otro.web, "un chat de otra persona, nunca");
});

test("los que ya quedaron en el chat del formulario figuran por lo que pasó en el otro chat", async () => {
  const espera = await malAtado("web espera", { web: 200 });
  await mensaje(espera.chat, 3);
  assert.deepEqual(await dondeEsta("juridico", espera.contacto), { prioritarios: [["Te contestó: lo atendés vos", espera.chat]], esperan: [["Te escribió", espera.chat]] });

  const conAsistente = await malAtado("web con asistente", { web: 5, ia: true });
  await mensaje(conAsistente.chat, 3);
  assert.deepEqual(await dondeEsta("juridico", conAsistente.contacto), { prioritarios: [["Nadie le contestó", conAsistente.chat]], esperan: [["Te escribió", conAsistente.chat]] });

  const contestado = await malAtado("web contestado", { web: 5 });
  await mensaje(contestado.chat, 3);
  await mensaje(contestado.chat, 2, TUYO);
  assert.deepEqual(await dondeEsta("juridico", contestado.contacto), {});

  const vieja = await malAtado("web hace 9 días", { web: 400 });
  await mensaje(vieja.chat, 9 * 24 + 1);
  assert.deepEqual(await dondeEsta("juridico", vieja.contacto), { prioritarios: [["Te contestó hace 9 días", vieja.chat]] });

  const plantilla = await malAtado("web con plantilla", { web: 5, ia: true });
  await mensaje(plantilla.chat, 4, PLANTILLA);
  assert.deepEqual(await dondeEsta("juridico", plantilla.contacto), { prioritarios: [["Nadie le contestó", plantilla.chat]], esperan: [["Te escribió", plantilla.chat]] }, "la plantilla automática no es una respuesta");

  const pidio = await malAtado("web pidió persona", { web: 5, cambios: `${PIDE}, attention_reason = 'pide_persona'` });
  await mensaje(pidio.chat, 3);
  assert.deepEqual((await dondeEsta("juridico", pidio.contacto)).prioritarios, [[TRATAMIENTO_ATENCION.pide_persona.label, pidio.chat]]);
  await mensaje(pidio.chat, 2, TUYO);
  assert.deepEqual(await dondeEsta("juridico", pidio.contacto), {});

  const captado = await malAtado("web captado", { web: 5, cambios: `capture_state = 'captado', captured_at = '${hace(1)}'` });
  await mensaje(captado.chat, 3);
  await mensaje(captado.chat, 2, TUYO);
  assert.deepEqual(await dondeEsta("juridico", captado.contacto), { captados: [["Sin llamada agendada", captado.chat]] });

  const interes = await malAtado("web interesado", { web: 30, cambios: interesado("operador", 20) });
  await mensaje(interes.chat, 10, TUYO);
  assert.deepEqual(await dondeEsta("juridico", interes.contacto), {}, "le contestaste por WhatsApp después de que se interesó");
});

test("un captado que atendés vos sigue en Prioritarios después de 7 días sin contestar", async () => {
  for (const [caso, cambios] of [["captado 8 días", ""], ["derivado 8 días", ", derivation_state = 'derivado'"]] as const) {
    const { contacto, chat } = await sembrar("marketing", caso, { hace: 8 * 24 + 1, ia: false, cambios: `capture_state = 'captado', captured_at = '${hace(300)}'${cambios}` });
    assert.deepEqual((await dondeEsta("marketing", contacto)).prioritarios, [["Te contestó hace 8 días", chat]], caso);
  }
});

test("un contacto de otro negocio no sale aunque la oportunidad o el chat digan otra cosa", async () => {
  const cruzar = async (caso: string, cambios: string) => {
    const c = await crearContacto({ area: "marketing", rubroId: RUBRO_IDS.marketing, nombre: `Prueba ${caso}` });
    const chat = await crearConversacion(c.id, { area: "agencia_0km", aiEnabled: false });
    await mensaje(chat, 1);
    sql(`update public.opportunities set rubro_id = '${RUBRO_IDS.agencia_0km}', area = 'agencia_0km', ${cambios} where contact_id = '${c.id}'`);
    return { contacto: c.id, chat };
  };
  const captado = await cruzar("cruzado captado", `capture_state = 'captado', captured_at = '${hace(1)}'`);
  const posible = await cruzar("cruzado posible", "posible_captacion = true, ultima_palabra = 'nosotros'");
  const fallido = await cruzar("cruzado fallido", "capture_state = 'en_conversacion'");
  await mensaje(fallido.chat, 0, { ...TUYO, delivery_status: "fallido" });
  for (const { contacto } of [captado, posible, fallido]) assert.deepEqual(await dondeEsta("agencia_0km", contacto), {});
});

test("dos oportunidades de la misma persona: la perdida no tapa a la abierta y dos captadas son una fila", async () => {
  const otra = (contacto: string, chat: string, cambios: string) =>
    sql(`insert into public.opportunities (rubro_id, area, contact_id, conversation_id) values ('${RUBRO_IDS.marketing}', 'marketing', '${contacto}', '${chat}'); update public.opportunities set ${cambios} where contact_id = '${contacto}' and ultima_palabra is null`);
  const abierta = await sembrar("marketing", "perdida y abierta", { ia: false });
  otra(abierta.contacto, abierta.chat, "capture_state = 'perdido'");
  assert.deepEqual(await dondeEsta("marketing", abierta.contacto), { prioritarios: [["Te contestó: lo atendés vos", abierta.chat]], esperan: [["Te escribió", abierta.chat]] });

  const fallido = await sembrar("marketing", "perdida, abierta y mensaje que no salió", { ia: false });
  otra(fallido.contacto, fallido.chat, "capture_state = 'perdido'");
  await mensaje(fallido.chat, 0, { ...TUYO, delivery_status: "fallido" });
  assert.deepEqual((await dondeEsta("marketing", fallido.contacto)).prioritarios, [["Tu mensaje no salió", fallido.chat]]);

  const dos = await sembrar("marketing", "dos captadas", { cambios: `capture_state = 'captado', captured_at = '${hace(90)}', derivation_state = 'derivado'` });
  otra(dos.contacto, dos.chat, `capture_state = 'captado', captured_at = '${hace(200)}'`);
  assert.deepEqual((await dondeEsta("marketing", dos.contacto)).captados, [["Sin llamada agendada", dos.chat]], "queda la que falta derivar");
});

test("una crisis o una amenaza gana al presupuesto que salió solo, y la disculpa automática no la da por contestada", async () => {
  const alEscribir = { ...TUYO, metadata: { presupuesto_al_escribir: true } };
  const automatico = { sender_type: "agente_ia", direction: "saliente", origin: "respuesta_entrante", delivery_status: "entregado" };
  for (const [kind, motivo] of [["crisis", "Persona en crisis (urgente)"], ["amenaza_legal", "Amenaza o denuncia"]]) {
    const { contacto, chat } = await sembrar("marketing", `grave ${kind}`, { hace: 5, ia: false, cambios: PIDE });
    sql(`insert into public.incidences (rubro_id, contact_id, conversation_id, kind) values ('${RUBRO_IDS.marketing}', '${contacto}', '${chat}', '${kind}')`);
    const donde = async () => (await dondeEsta("marketing", contacto)).prioritarios;
    assert.deepEqual(await donde(), [[motivo, chat]], `${kind}: antes del presupuesto`);
    await mensaje(chat, 4, alEscribir);
    assert.deepEqual(await donde(), [[motivo, chat]], `${kind}: salió el presupuesto`);
    await mensaje(chat, 3, automatico);
    assert.deepEqual(await donde(), [[motivo, chat]], `${kind}: salió la disculpa automática`);
    await mensaje(chat, 2, TUYO);
    assert.equal(await donde(), undefined, `${kind}: le contestaste vos`);
  }
});

test("un presupuesto que no se sabe si salió lleva a la persona a Prioritarios de Marketing", async () => {
  const dudoso = (contacto: string, chat: string) =>
    sql(`insert into public.marketing_budgets (contact_id, conversation_id, detalle_pedido, estado, archivo_path, envio_reservado_at, programado_error) values ('${contacto}', '${chat}', 'x', 'listo', 'x/1.pdf', now() - interval '1 hour', '${TEXTO_EN_DUDA}')`);
  const filas = async (contacto: string) => {
    olvidarCifras();
    return (await todas("marketing", "grupo=prioritarios")).filas.filter((f) => f.contactId === contacto).map((f) => [f.motivo, f.conversationId, f.accion?.href]);
  };
  const HREF = "/panel/marketing/presupuestos?volver=%2Fpanel%2Fmarketing%2Fchats%3Fgrupo%3Dprioritarios";
  const tranquilo = await sembrar("marketing", "presupuesto en duda", { cambios: "ultima_palabra = 'nosotros'" });
  dudoso(tranquilo.contacto, tranquilo.chat);
  dudoso(tranquilo.contacto, tranquilo.chat);
  assert.deepEqual(await filas(tranquilo.contacto), [["No se sabe si le llegó el presupuesto", tranquilo.chat, HREF]], "dos presupuestos, una fila");
  sql(`update public.marketing_budgets set programado_error = null where contact_id = '${tranquilo.contacto}'`);
  assert.deepEqual(await filas(tranquilo.contacto), [], "resuelto en Presupuestos");

  const espera = await sembrar("marketing", "presupuesto en duda y espera", { ia: false });
  dudoso(espera.contacto, espera.chat);
  assert.deepEqual(await filas(espera.contacto), [["Te contestó: lo atendés vos", espera.chat, HREF]], "gana lo más urgente y no se pierde la acción");
  const perdido = await sembrar("marketing", "presupuesto en duda perdido", { cambios: "capture_state = 'perdido'" });
  dudoso(perdido.contacto, perdido.chat);
  assert.deepEqual(await filas(perdido.contacto), []);
});

test("sin poder leer los presupuestos o las incidencias, Prioritarios es «—» y nunca cero", async () => {
  const deLaRed = globalThis.fetch;
  try {
    for (const tabla of ["marketing_budgets", "incidences"]) {
      globalThis.fetch = (async (e: RequestInfo | URL, i?: RequestInit) => (String(e).includes(`/${tabla}?`) ? new Response(JSON.stringify({ message: "falla de prueba" }), { status: 500 }) : deLaRed(e, i))) as typeof fetch;
      olvidarCifras();
      assert.equal((await pedir<RespuestaConteos>("perfil=marketing&conteos=1")).cuerpo.conteos.prioritarios, null, tabla);
      assert.equal((await pedir("perfil=marketing&grupo=prioritarios")).status, 500, tabla);
    }
  } finally {
    globalThis.fetch = deLaRed;
    olvidarCifras();
  }
});

/** Alguien de Instagram con otro chat de WhatsApp y la oportunidad todavía en el de Instagram. */
async function deInstagram(caso: string, o: { instagram: number; ia?: boolean; cambios?: string }) {
  const c = await crearContacto({ area: "civil", rubroId: RUBRO_IDS.juridico, nombre: `Prueba ${caso}` });
  const instagram = await crearConversacion(c.id, { area: "civil", type: "instagram", aiEnabled: o.ia ?? false });
  await mensaje(instagram, o.instagram, { body: "Hola, vi el anuncio" });
  await mensaje(instagram, o.instagram - 0.1, { ...TUYO, body: "Pasame tu número" });
  const chat = await crearConversacion(c.id, { area: "civil", aiEnabled: o.ia ?? false });
  sql(`update public.conversations set last_message_at = now() where contact_id = '${c.id}'`);
  if (o.cambios) sql(`update public.opportunities set ${o.cambios} where contact_id = '${c.id}'`);
  return { contacto: c.id, instagram, chat };
}
const tarea = (contacto: string, chat: string, status = "programada") =>
  sql(`insert into public.followup_tasks (rubro_id, opportunity_id, contact_id, conversation_id, step, base_at, target_hours, scheduled_at, status) select rubro_id, id, contact_id, '${chat}', 2, now() - interval '1 day', 72, now() + interval '1 day', '${status}' from public.opportunities where contact_id = '${contacto}'`);
const tareas = (contacto: string) => sql(`select string_agg(status, ',') from public.followup_tasks where contact_id = '${contacto}'`);

test("alguien de Instagram al que le cargás el teléfono y escribe por WhatsApp sigue ahí, sin seguimientos por el chat viejo", async () => {
  const ig = await handleInboundMessage({ area: "civil", channelType: "instagram", externalUserId: "ig-prueba-1", fullName: "Persona Instagram", body: "Hola, vi el anuncio", externalMessageId: "ig.prueba.1" });
  const contacto = ig.contactId!;
  await mensaje(ig.conversationId!, 0, TUYO);
  tarea(contacto, ig.conversationId!);
  const telefono = "5491100555002";
  const ficha = await editarContacto(pedido("http://local/x", { method: "PATCH", body: JSON.stringify({ phone: telefono }) }), { params: Promise.resolve({ id: contacto }) });
  assert.equal(ficha.status, 200, await ficha.clone().text());

  const wa = await handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: telefono, phone: telefono, body: "Hola, soy yo, ¿me llaman?", externalMessageId: "wamid.ig.1" });
  assert.equal(wa.contactId, contacto);
  assert.equal(oportunidad(contacto), `${wa.conversationId}|persona|true`);
  assert.equal(tareas(contacto), "cancelada");
  sql(`update public.conversations set ai_enabled = false, human_takeover_at = now() where id = '${wa.conversationId}'`);
  assert.deepEqual(await dondeEsta("juridico", contacto), { prioritarios: [["Te contestó: lo atendés vos", wa.conversationId]], esperan: [["Te escribió", wa.conversationId]] });
});

test("al pasar del formulario a WhatsApp también se cancela el seguimiento abierto; lo ya enviado queda", async () => {
  const { contacto, web, chat } = await malAtado("web con seguimiento", { web: 30 });
  tarea(contacto, web, "enviada");
  tarea(contacto, web, "conflicto");
  await mensaje(chat, 0);
  await ensureOpportunity({ contactId: contacto, conversationId: chat });
  assert.deepEqual(tareas(contacto).split(",").sort(), ["cancelada", "enviada"]);
});

test("mover una oportunidad vieja sin un mensaje nuevo no la saca de Caídos", async () => {
  const caido = "followup_state = 'caido', followup_reason = 'Dejó de responder'";
  const estado = (contacto: string) => sql(`select followup_state || '|' || coalesce(followup_reason, '') from public.opportunities where contact_id = '${contacto}'`);
  const vieja = await malAtado("web vieja y caída", { web: 30 * 24, cambios: caido });
  await mensaje(vieja.chat, 29 * 24);
  await mensaje(vieja.chat, 28 * 24, TUYO);
  await ensureOpportunity({ contactId: vieja.contacto, conversationId: vieja.chat });
  assert.equal(sql(`select conversation_id from public.opportunities where contact_id = '${vieja.contacto}'`), vieja.chat);
  assert.equal(estado(vieja.contacto), "caido|Dejó de responder");

  const anterior = await malAtado("web con WhatsApp anterior", { web: 24, cambios: caido });
  await mensaje(anterior.chat, 48);
  await ensureOpportunity({ contactId: anterior.contacto, conversationId: anterior.chat });
  assert.equal(estado(anterior.contacto), "caido|Dejó de responder", "lo último que escribió ya estaba contado");
});

test("los que ya quedaron en Instagram figuran por lo que pasó en WhatsApp", async () => {
  const espera = await deInstagram("ig espera", { instagram: 50 });
  await mensaje(espera.chat, 3);
  assert.deepEqual(await dondeEsta("juridico", espera.contacto), { prioritarios: [["Te contestó: lo atendés vos", espera.chat]], esperan: [["Te escribió", espera.chat]] });

  const conAsistente = await deInstagram("ig con asistente", { instagram: 50, ia: true });
  await mensaje(conAsistente.chat, 3);
  assert.deepEqual((await dondeEsta("juridico", conAsistente.contacto)).prioritarios, [["Nadie le contestó", conAsistente.chat]]);

  const pidio = await deInstagram("ig pidió persona", { instagram: 50, cambios: `${PIDE}, attention_reason = 'pide_persona'` });
  await mensaje(pidio.chat, 3);
  assert.deepEqual((await dondeEsta("juridico", pidio.contacto)).prioritarios, [[TRATAMIENTO_ATENCION.pide_persona.label, pidio.chat]]);

  const vieja = await deInstagram("ig hace 9 días", { instagram: 400 });
  await mensaje(vieja.chat, 9 * 24 + 1);
  assert.deepEqual(await dondeEsta("juridico", vieja.contacto), { prioritarios: [["Te contestó hace 9 días", vieja.chat]] });

  for (const donde of ["chat", "instagram"] as const) {
    const contestado = await deInstagram(`ig contestado por ${donde}`, { instagram: 50, cambios: interesado("operador", 40) });
    await mensaje(contestado.chat, 3);
    await mensaje(contestado[donde], 2, TUYO);
    assert.deepEqual(await dondeEsta("juridico", contestado.contacto), {}, `le contestaste por ${donde}`);
  }

  const captado = await deInstagram("ig captado", { instagram: 50, cambios: `capture_state = 'captado', captured_at = '${hace(60)}'` });
  await mensaje(captado.chat, 3);
  assert.deepEqual(await dondeEsta("juridico", captado.contacto), {
    captados: [["Sin llamada agendada", captado.chat]],
    prioritarios: [["Te contestó: lo atendés vos", captado.chat]],
    esperan: [["Te escribió", captado.chat]],
  });
});

test("un WhatsApp donde la persona no escribió después no cambia nada: ni una plantilla ni un mensaje viejo", async () => {
  const captado = `capture_state = 'captado', captured_at = '${hace(60)}'`;
  const plantilla = await deInstagram("ig con plantilla", { instagram: 50, cambios: captado });
  await mensaje(plantilla.chat, 3, PLANTILLA);
  assert.deepEqual(await dondeEsta("juridico", plantilla.contacto), { captados: [["Sin llamada agendada", plantilla.instagram]] });
  const viejo = await deInstagram("ig con WhatsApp viejo", { instagram: 50, cambios: captado });
  await mensaje(viejo.chat, 90);
  assert.deepEqual(await dondeEsta("juridico", viejo.contacto), { captados: [["Sin llamada agendada", viejo.instagram]] });
});

test("quién sigue por otro chat se lee una sola vez por pedido", async () => {
  const deLaRed = globalThis.fetch;
  let lecturas = 0;
  globalThis.fetch = (async (e: RequestInfo | URL, i?: RequestInit) => {
    if (decodeURIComponent(String(e)).includes("conversations.channels.type=")) lecturas++;
    return deLaRed(e, i);
  }) as typeof fetch;
  try {
    for (const consulta of ["grupo=prioritarios", "conteos=1"]) {
      olvidarCifras();
      lecturas = 0;
      assert.equal((await pedir(`perfil=juridico&${consulta}`)).status, 200);
      assert.equal(lecturas, 1, consulta);
    }
  } finally {
    globalThis.fetch = deLaRed;
  }
});

test("sin sesión 401; sin negocio o con un grupo que no existe, 400", async () => {
  assert.equal((await grupos(new Request("http://local/api/chats/grupos?perfil=juridico&conteos=1"))).status, 401);
  for (const consulta of ["conteos=1", "perfil=otro&grupo=captados", "perfil=juridico&grupo=todas"]) assert.equal((await pedir(consulta)).status, 400, consulta);
});

test("26/12: quien deja en la web un teléfono incompleto figura en Seguimiento y en Prioritarios, con cómo llegar a su ficha", async () => {
  const alta = await formulario(new Request("http://local/api/landing", { method: "POST", headers: { "x-forwarded-for": "10.9.0.77" }, body: JSON.stringify({ area: "civil", full_name: "Web Sin Telefono", phone: "4444-55", consulta: "Me despidieron" }) }));
  assert.equal(alta.status, 200);
  const id = sql("select id from public.contacts where full_name = 'Web Sin Telefono'");
  assert.equal(sql(`select phone is null from public.contacts where id = '${id}'`), "t");
  olvidarCifras();
  const suyas = async (grupo: string) => (await todas("juridico", `grupo=${grupo}`)).filas.filter((f) => f.contactId === id);
  const [seguimiento] = await suyas("seguimiento");
  assert.match(seguimiento?.detalle ?? seguimiento?.motivo ?? "", /teléfono está incompleto/);
  // Los diez minutos de gracia son del asistente; acá no contesta nadie, pero la regla de tiempo es la misma.
  sql(`update public.messages set created_at = now() - interval '20 minutes' where conversation_id in (select id from public.conversations where contact_id = '${id}')`);
  sql(`update public.opportunities set last_inbound_at = now() - interval '20 minutes' where contact_id = '${id}'`);
  olvidarCifras();
  assert.equal((await suyas("prioritarios")).length, 1);
  for (const otro of ["marketing", "coberturas_medicas", "agencia_0km"] as const) assert.ok(!(await todas(otro, "grupo=seguimiento")).filas.some((f) => f.contactId === id));
});
