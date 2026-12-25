// Etapa 4 · 4A — Los grupos de Chats contra la base (plano 04 · 3.1 y 3.3): cifra = lista = suma de páginas, nada de
// un negocio sale en otro y contestar saca a la persona en la siguiente lectura. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { GET as grupos } from "@/app/api/chats/grupos/route";
import { POST as responderManual } from "@/app/api/conversations/[id]/messages/route";
import { TEXTO_SIN_RESPUESTA } from "@/lib/agentes/automaticos";
import { TRATAMIENTO_ATENCION } from "@/lib/captacion/reglas";
import { olvidarCifras } from "@/lib/cifras/memoria";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import type { FilaGrupo, RespuestaConteos, RespuestaGrupo } from "@/lib/chats/tipos";
import { SLUGS_PERFIL, type SlugPerfil } from "@/lib/marca";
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
    sql(`insert into public.incidences (rubro_id, contact_id, conversation_id, kind) values ('${RUBRO_IDS[p]}', '${contacto}', '${chat}', 'amenaza_legal')`);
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

test("sin sesión 401; sin negocio o con un grupo que no existe, 400", async () => {
  assert.equal((await grupos(new Request("http://local/api/chats/grupos?perfil=juridico&conteos=1"))).status, 401);
  for (const consulta of ["conteos=1", "perfil=otro&grupo=captados", "perfil=juridico&grupo=todas"]) assert.equal((await pedir(consulta)).status, 400, consulta);
});
