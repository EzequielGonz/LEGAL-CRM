/**
 * Separación de rubros por ruta (25/12): nada de un perfil se ve, se abre ni se cambia desde otro.
 * Cada caso pide desde el otro perfil y después hace el mismo pedido desde el dueño (contraprueba).
 * Qué rutas entran está en `soporte/rubros-rutas-personas.ts`. Base falsa, sin red, datos inventados.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { POST as audiosAjuste } from "@/app/api/audios/ajuste/route";
import { GET as buscar } from "@/app/api/buscar/route";
import { POST as captadosRevision } from "@/app/api/captados/revision/route";
import { GET as chatsGrupos } from "@/app/api/chats/grupos/route";
import { GET as contactosBuscar } from "@/app/api/contactos/buscar/route";
import { GET as contactosExportar } from "@/app/api/contactos/exportar/route";
import { POST as toggleAi } from "@/app/api/conversations/[id]/toggle-ai/route";
import { POST as decisiones } from "@/app/api/decisiones/route";
import { POST as hoyDescartar } from "@/app/api/hoy/descartar/route";
import { GET as inbox } from "@/app/api/inbox/route";
import { GET as conocimientoGet, POST as conocimientoPost } from "@/app/api/perfiles/conocimiento/route";
import { GET as laboratorioGet, POST as laboratorioPost } from "@/app/api/perfiles/laboratorio/route";
import { POST as pushSuscripcion } from "@/app/api/push/suscripcion/route";
import { GET as recordatoriosGet, POST as recordatoriosPost } from "@/app/api/recordatorios/route";
import { PATCH as recordatorioPatch } from "@/app/api/recordatorios/[id]/route";
import { GET as resumenLista } from "@/app/api/resumen/lista/route";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { olvidarCifras } from "@/lib/cifras/memoria";
import { casosDelPerfil } from "@/lib/laboratorio/casos";
import { dispositivoRecibeAviso } from "@/lib/definiciones/avisos";
import { TEXTO_DE_OTRO_PERFIL } from "@/lib/separacion-perfiles";
import { conSesion, pedirDesde, rechazado, type Contexto, type Pedir } from "./soporte/separacion";
import type { OpcionesMemoria, Fila } from "./soporte/base-memoria";
import { CRUCES, CUBIERTAS, J, M, UNICOS, datos, rechazoDeLaBase } from "./soporte/rubros-rutas-personas";

type Manejador = Parameters<Contexto["pedir"]>[0];

async function preparar(t: TestContext, extra: OpcionesMemoria = {}) {
  olvidarCifras();
  t.after(() => olvidarCifras());
  return conSesion(t, {
    unicos: UNICOS,
    ...extra,
    tablas: { ...datos(), ...(extra.tablas ?? {}) },
    funciones: {
      conversation_last_messages: (a, tablas) => (tablas.messages ?? []).filter((m) => (a.p_ids as string[]).includes(m.conversation_id)),
      detained_contact_ids: () => [],
      gasto_gemini_resumen: () => [],
      ...(extra.funciones ?? {}),
    },
  });
}

const fila = (c: Contexto, tabla: string, id: string): Fila => c.base.filas(tabla).find((f) => f.id === id)!;

function correcto(r: { status: number; texto: string }, esperado = 200) {
  assert.equal(r.status, esperado, r.texto.slice(0, 300));
}

/** En un listado: desde `propio` aparece su marca y nunca la del otro. */
async function soloLoPropio(c: Contexto, manejador: Manejador, p: Pedir, propia: string, ajena: string) {
  const r = await c.pedir(manejador, p);
  correcto(r);
  // Sin mirar mayúsculas: algunas listas acortan el nombre («Marcajuridico A.»).
  const texto = r.texto.toUpperCase();
  assert.ok(texto.includes(propia), `${p.ruta} desde ${p.perfil}: tenía que aparecer ${propia}: ${r.texto.slice(0, 300)}`);
  assert.ok(!texto.includes(ajena), `${p.ruta} desde ${p.perfil}: aparece ${ajena}`);
}

test("las rutas cubiertas no se repiten y existen", () => {
  assert.equal(new Set(CUBIERTAS).size, CUBIERTAS.length, "una ruta no puede estar dos veces");
  for (const ruta of CUBIERTAS) assert.ok(existsSync(`src/app/api/${ruta}/route.ts`), `no existe la ruta ${ruta}`);
});

// Buscadores y listados

test("buscar: cada perfil encuentra solo lo suyo", async (t) => {
  const c = await preparar(t);
  for (const [propio, otro] of CRUCES) {
    await soloLoPropio(c, buscar, { ruta: "/api/buscar", perfil: propio.perfil, consulta: { q: "MARCA" } }, propio.marca, otro.marca);
  }
});

test("contactos/buscar: cada perfil encuentra solo a su gente", async (t) => {
  const c = await preparar(t);
  for (const [propio, otro] of CRUCES) {
    await soloLoPropio(c, contactosBuscar, { ruta: "/api/contactos/buscar", perfil: propio.perfil, consulta: { q: "MARCA" } }, propio.marca, otro.marca);
  }
});

test("contactos/exportar: el archivo de un perfil no lleva gente de otro, ni pidiéndola por id", async (t) => {
  const c = await preparar(t);
  for (const [propio, otro] of CRUCES) {
    const p: Pedir = { ruta: "/api/contactos/exportar", perfil: propio.perfil };
    await soloLoPropio(c, contactosExportar, p, propio.marca, otro.marca);
    const ajeno = await c.pedir(contactosExportar, { ...p, consulta: { ids: otro.oportunidad } });
    assert.ok(!ajeno.texto.includes(otro.marca), "por id no se saca a nadie de otro perfil");
    // Contraprueba: el mismo pedido por id, desde el perfil dueño, sí trae a la persona.
    const dueno = await c.pedir(contactosExportar, { ...p, perfil: otro.perfil, consulta: { ids: otro.oportunidad } });
    assert.ok(dueno.texto.includes(otro.marca), dueno.texto.slice(0, 300));
  }
});

test("inbox: la lista, «esperan» y las bases son del perfil que se mira", async (t) => {
  const c = await preparar(t);
  const casos: Record<string, string>[] = [{}, { atencion: "esperan" }, { opciones: "1" }, { q: "marca" }];
  for (const consulta of casos) {
    for (const [propio, otro] of CRUCES) {
      olvidarCifras();
      await soloLoPropio(c, inbox, { ruta: "/api/inbox", perfil: propio.perfil, consulta }, propio.marca, otro.marca);
    }
  }
  // Un área de otro perfil en el filtro no abre sus chats.
  await soloLoPropio(c, inbox, { ruta: "/api/inbox", perfil: M.perfil, consulta: { area: J.area } }, M.marca, J.marca);
});

test("resumen/lista: la lista corta de cada cifra es de un solo perfil", async (t) => {
  const captados = datos().opportunities.map((o) => ({ ...o, capture_state: "captado", captured_at: o.created_at }));
  for (const clave of ["esperan", "citasHoy", "propuestas", "sinDerivar"]) {
    await t.test(clave, async (tt) => {
      const c = await preparar(tt, clave === "sinDerivar" ? { tablas: { opportunities: captados } } : {});
      for (const [propio, otro] of CRUCES) {
        olvidarCifras();
        await soloLoPropio(c, resumenLista, { ruta: "/api/resumen/lista", perfil: propio.perfil, consulta: { clave } }, propio.marca, otro.marca);
      }
    });
  }
});

// Chats

/** A los datos de siempre les suma, por perfil, lo que llena los cinco grupos. Las cantidades difieren a propósito. */
function conLosGrupos() {
  const d = datos();
  const id = (l: typeof J, n: number) => l.contacto.replace(/\d{12}$/, String(n).padStart(12, "0"));
  const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();
  const sumar = (tabla: string, l: typeof J, n: number, cambios: Fila) => {
    const muestra = d[tabla].find((f) => f.id === { contacts: l.contacto, conversations: l.chat, messages: l.mensaje, opportunities: l.oportunidad }[tabla]);
    d[tabla].push({ ...muestra, id: id(l, n), ...cambios });
  };
  const captada = (l: typeof J, n: number, area: string) => {
    sumar("contacts", l, n, { area, full_name: `${l.marca} Captada ${area}`, phone: `${l.telefono}${n}` });
    sumar("conversations", l, n + 1, { area, contact_id: id(l, n), ai_enabled: true });
    sumar("opportunities", l, n + 2, { area, contact_id: id(l, n), conversation_id: id(l, n + 1), capture_state: "captado", captured_at: hace(3), attention_state: "ia", ultima_palabra: "nosotros" });
  };
  captada(J, 200, "civil");
  captada(J, 210, "penal");
  captada(M, 200, "marketing");
  // Un envío de campaña que no salió: el negocio sale del área del chat, que es una tabla embebida.
  for (const l of [J, M]) sumar("messages", l, 220, { conversation_id: id(l, 201), direction: "saliente", sender_type: "agente_ia", origin: "inicio_campana", delivery_status: "fallido", delivery_error: [{ code: 131049 }], metadata: { campaign_id: l.campana }, created_at: hace(1) });
  const reclamo = (l: typeof J, n: number) => ({ id: id(l, n), rubro_id: l.rubroId, kind: "queja_cliente_captado", status: "abierta", detail: {}, contact_id: id(l, 200), conversation_id: id(l, 201), opportunity_id: id(l, 202), created_at: hace(4) });
  return { ...d, incidences: [reclamo(J, 230), reclamo(M, 230), reclamo(M, 231)] };
}

test("chats/grupos: cada grupo, la búsqueda y los conteos son del negocio pedido", async (t) => {
  const c = await preparar(t, { tablas: conLosGrupos() });
  const esperado = {
    juridico: { captados: 2, prioritarios: 1, seguimiento: 2, incidencias: 2 },
    marketing: { captados: 1, prioritarios: 1, seguimiento: 2, incidencias: 3 },
  };
  const ruta = "/api/chats/grupos";
  for (const [propio, otro] of CRUCES) {
    olvidarCifras();
    const cifras = esperado[propio.perfil];
    const conteos = await c.pedir(chatsGrupos, { ruta, perfil: propio.perfil, consulta: { conteos: "1" } });
    correcto(conteos);
    assert.deepEqual(JSON.parse(conteos.texto).conteos, cifras, propio.perfil);
    assert.ok(!conteos.texto.includes(otro.chat), "«Siguiente» no lleva a un chat de otro negocio");
    for (const [grupo, total] of Object.entries({ ...cifras, esperan: 1 })) {
      const p: Pedir = { ruta, perfil: propio.perfil, consulta: { grupo } };
      await soloLoPropio(c, chatsGrupos, p, propio.marca, otro.marca);
      const r = JSON.parse((await c.pedir(chatsGrupos, p)).texto);
      assert.deepEqual([r.perfil, r.total, r.filas.length, r.sinLeer], [propio.perfil, total, total, []], `${grupo} de ${propio.perfil}`);
      const ajeno = await c.pedir(chatsGrupos, { ...p, consulta: { grupo, q: otro.telefono } });
      correcto(ajeno);
      assert.deepEqual(JSON.parse(ajeno.texto).filas, [], `${grupo}: el teléfono de otro negocio no encuentra a nadie`);
    }
  }
});

test("chats/grupos: Civil y Penal son el mismo negocio y «Penal» solo filtra", async (t) => {
  const c = await preparar(t, { tablas: conLosGrupos() });
  const nombres = async (consulta: Record<string, string>) => {
    const r = await c.pedir(chatsGrupos, { ruta: "/api/chats/grupos", perfil: J.perfil, consulta: { grupo: "captados", ...consulta } });
    correcto(r);
    return JSON.parse(r.texto).filas.map((f: { nombre: string }) => f.nombre).sort();
  };
  assert.deepEqual(await nombres({}), [`${J.marca} Captada civil`, `${J.marca} Captada penal`]);
  assert.deepEqual(await nombres({ penal: "1" }), [`${J.marca} Captada penal`]);
});

test("chats/grupos: sin negocio, o con uno que no existe, no contesta nada", async (t) => {
  const c = await preparar(t, { tablas: conLosGrupos() });
  const antes = c.foto();
  for (const consulta of [{ grupo: "captados" }, { conteos: "1" }, { grupo: "captados", perfil: "otro" }, { grupo: "captados", perfil: J.rubroId }] as Record<string, string>[]) {
    const r = await c.pedir(chatsGrupos, { ruta: "/api/chats/grupos", perfil: null, consulta });
    rechazado(c, antes, r, [J.marca, M.marca], 400, /Falta indicar el negocio/);
  }
});

test("quien dejó el formulario web y sigue por WhatsApp figura en su negocio, en el chat donde escribió", async (t) => {
  const d = datos();
  const id = (l: typeof J, n: number) => l.contacto.replace(/\d{12}$/, String(n).padStart(12, "0"));
  const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();
  const channels = [J, M].flatMap((l) => ["whatsapp", "landing"].map((type, i) => ({ id: id(l, 300 + i), area: l.area, type })));
  for (const f of d.conversations) f.channel_id = id(f.contact_id === J.contacto ? J : M, 300);
  for (const l of [J, M]) {
    d.contacts.push({ ...d.contacts.find((f) => f.id === l.contacto)!, id: id(l, 310), full_name: `${l.marca} Web`, phone: `${l.telefono}9` });
    const chat = d.conversations.find((f) => f.id === l.chat)!;
    // La oportunidad quedó en el chat del formulario; la persona escribió hace una hora en el otro.
    d.conversations.push({ ...chat, id: id(l, 311), contact_id: id(l, 310), channel_id: id(l, 301), last_message_at: hace(200) }, { ...chat, id: id(l, 312), contact_id: id(l, 310), last_message_at: hace(1) });
    d.messages.push({ ...d.messages.find((f) => f.id === l.mensaje)!, id: id(l, 313), conversation_id: id(l, 312), body: `¿Me contestan? (${l.marca})`, created_at: hace(1) });
    d.opportunities.push({ ...d.opportunities.find((f) => f.id === l.oportunidad)!, id: id(l, 314), contact_id: id(l, 310), conversation_id: id(l, 311), attention_state: "ia", last_inbound_at: hace(200) });
  }
  const c = await preparar(t, { tablas: { ...d, channels } });
  for (const [propio, otro] of CRUCES) {
    olvidarCifras();
    for (const grupo of ["prioritarios", "esperan"]) {
      const p: Pedir = { ruta: "/api/chats/grupos", perfil: propio.perfil, consulta: { grupo } };
      await soloLoPropio(c, chatsGrupos, p, propio.marca, otro.marca);
      const filas = JSON.parse((await c.pedir(chatsGrupos, p)).texto).filas as { contactId: string; conversationId: string }[];
      assert.deepEqual(filas.map((f) => f.conversationId).sort(), [propio.chat, id(propio, 312)].sort(), `${grupo} de ${propio.perfil}: abre WhatsApp, no el formulario`);
    }
    const lista = await c.pedir(inbox, { ruta: "/api/inbox", perfil: propio.perfil, consulta: { atencion: "esperan" } });
    correcto(lista);
    assert.deepEqual(JSON.parse(lista.texto).items.map((x: { id: string }) => x.id).sort(), [propio.chat, id(propio, 312)].sort());
  }
});

test("toggle-ai: un chat no se toma ni se devuelve al bot desde otro perfil", async (t) => {
  const c = await preparar(t);
  for (const [dueno, otro] of CRUCES) {
    for (const ai_enabled of [true, false]) {
      const p: Pedir = { ruta: `/api/conversations/${dueno.chat}/toggle-ai`, perfil: otro.perfil, params: { id: dueno.chat }, cuerpo: { ai_enabled } };
      const antes = c.foto();
      rechazado(c, antes, await c.pedir(toggleAi, p), [dueno.marca], 404, /chat no existe en este perfil/);
      correcto(await c.pedir(toggleAi, { ...p, perfil: dueno.perfil }));
      assert.equal(fila(c, "conversations", dueno.chat).ai_enabled, ai_enabled);
    }
  }
});

// Recordatorios

test("recordatorios: los de una persona no se leen desde otro perfil", async (t) => {
  const c = await preparar(t);
  const p: Pedir = { ruta: "/api/recordatorios", perfil: M.perfil, consulta: { contactId: J.contacto } };
  const ajeno = await c.pedir(recordatoriosGet, p);
  correcto(ajeno);
  assert.deepEqual(JSON.parse(ajeno.texto).recordatorios, []);
  await soloLoPropio(c, recordatoriosGet, { ...p, perfil: J.perfil }, J.marca, M.marca);
});

test("recordatorios: no se anota sobre una persona ni un chat de otro perfil", async (t) => {
  const c = await preparar(t);
  const p: Pedir = { ruta: "/api/recordatorios", perfil: M.perfil, cuerpo: { contactId: J.contacto, frase: "recordame llamar mañana 10 h" } };
  const antes = c.foto();
  rechazado(c, antes, await c.pedir(recordatoriosPost, p), [J.marca], 403, /contacto es de otro perfil/);
  correcto(await c.pedir(recordatoriosPost, { ...p, perfil: J.perfil }), 201);
  assert.equal(c.base.filas("recordatorios").at(-1)!.rubro_id, J.rubroId);

  // Persona propia con el chat de la otra: tampoco.
  const mezcla: Pedir = { ...p, cuerpo: { ...p.cuerpo, contactId: M.contacto, conversationId: J.chat } };
  const foto = c.foto();
  rechazado(c, foto, await c.pedir(recordatoriosPost, mezcla), [J.marca], 403, /chat no es de este contacto/);
  correcto(await c.pedir(recordatoriosPost, { ...mezcla, cuerpo: { ...mezcla.cuerpo, conversationId: M.chat } }), 201);
});

test("recordatorios/[id]: no se marca, pospone ni archiva desde otro perfil", async (t) => {
  for (const accion of [{ accion: "hecho" }, { accion: "posponer", opcion: "manana" }, { accion: "archivar", motivo: "Ya no hace falta" }]) {
    await t.test(accion.accion, async (tt) => {
      const c = await preparar(tt);
      const p: Pedir = { ruta: `/api/recordatorios/${J.recordatorio}`, metodo: "PATCH", perfil: M.perfil, params: { id: J.recordatorio }, cuerpo: accion };
      const antes = c.foto();
      rechazado(c, antes, await c.pedir(recordatorioPatch, p), [J.marca], 403, /recordatorio es de otro perfil/);
      correcto(await c.pedir(recordatorioPatch, { ...p, perfil: J.perfil }));
      assert.notDeepEqual(fila(c, "recordatorios", J.recordatorio), antes.recordatorios[0]);
    });
  }
});

// Hoy y decisiones

test("hoy/descartar: desde un perfil no se cierra gente de otro", async (t) => {
  // Con este último mensaje «Hoy» reconoce un descarte.
  const messages = datos().messages.map((m) => ({ ...m, body: "Ya lo resolví, no me escriban más" }));
  const c = await preparar(t, { tablas: { messages } });
  const antes = fila(c, "opportunities", J.oportunidad);
  const foto = structuredClone(antes);
  for (const cuerpo of [{ oportunidades: [J.oportunidad] }, {}]) {
    const r = await c.pedir(hoyDescartar, { ruta: "/api/hoy/descartar", perfil: M.perfil, cuerpo });
    correcto(r);
    assert.ok(!r.texto.includes(J.marca));
    assert.deepEqual(fila(c, "opportunities", J.oportunidad), foto);
  }
  assert.equal(fila(c, "opportunities", M.oportunidad).capture_state, "perdido", "lo propio sí se cierra");

  olvidarCifras();
  correcto(await c.pedir(hoyDescartar, { ruta: "/api/hoy/descartar", perfil: J.perfil, cuerpo: { oportunidades: [J.oportunidad] } }));
  assert.equal(fila(c, "opportunities", J.oportunidad).capture_state, "perdido");
});

test("decisiones: un asunto de un perfil no se resuelve desde la pantalla de otro", async (t) => {
  const c = await preparar(t);
  const cuerpo = (vista: string) => ({ perfil: J.perfil, clave: `propuesta:${J.perfil}`, decision: "aprobada", vista });
  const antes = c.foto();
  rechazado(c, antes, await c.pedir(decisiones, { ruta: "/api/decisiones", perfil: M.perfil, cuerpo: cuerpo(M.perfil) }), [J.marca], 400, /asunto es de otro perfil/);
  correcto(await c.pedir(decisiones, { ruta: "/api/decisiones", perfil: J.perfil, cuerpo: cuerpo(J.perfil) }));
  assert.equal(c.base.filas("decisiones_dueno").find((f) => f.perfil === J.perfil)!.estado, "aprobada");
  assert.equal(c.base.filas("decisiones_dueno").find((f) => f.perfil === M.perfil)!.estado, "pendiente");
});

// Captados (la base comprueba el rubro: acá se prueba que la ruta le pase el del perfil que pide)

test("captados/revision: no se revisa ni se deshace algo de otro perfil", async (t) => {
  const recibidos: any[] = [];
  const c = await preparar(t, {
    funciones: {
      captados_revisar: (a) => (recibidos.push(a), J.aplicacion),
      captados_deshacer: (a) => (recibidos.push(a), null),
    },
  });
  // Como las funciones de la base: el dueño del recurso es Jurídico.
  rechazoDeLaBase(t, "captados_revisar", (a) => (a.p_rubro === J.rubroId ? null : "La persona es de otro perfil"));
  rechazoDeLaBase(t, "captados_deshacer", (a) => (a.p_rubro === J.rubroId ? null : "La revisión es de otro perfil"));

  for (const cuerpo of [{ opportunityId: J.oportunidad, decision: "confirmado" }, { revisionId: J.aplicacion, deshacer: true }]) {
    const p: Pedir = { ruta: "/api/captados/revision", perfil: M.perfil, cuerpo };
    const antes = c.foto();
    rechazado(c, antes, await c.pedir(captadosRevision, p), [J.marca], 403, /persona es de otro perfil/);
    correcto(await c.pedir(captadosRevision, { ...p, perfil: J.perfil }));
  }
  assert.deepEqual(recibidos.map((a) => a.p_rubro), [J.rubroId, J.rubroId], "solo llegan a la base los pedidos del dueño");
});

// Ajustes propios de un perfil

test("audios/ajuste: encender o apagar en un perfil no toca el de otro", async (t) => {
  for (const [propio, otro] of CRUCES) {
    await t.test(propio.perfil, async (tt) => {
      const c = await preparar(tt, { tablas: { system_settings: [{ key: "audios_a_texto", value: { perfiles: { [otro.perfil]: false } } }] } });
      correcto(await c.pedir(audiosAjuste, { ruta: "/api/audios/ajuste", perfil: propio.perfil, cuerpo: { encendido: true } }));
      // La base falsa no tiene clave primaria `key`: lo escrito es la última fila.
      const escrito = c.base.filas("system_settings").at(-1)!.value.perfiles;
      assert.equal(escrito[propio.perfil], true);
      assert.equal(escrito[otro.perfil], false);
    });
  }
});

test("push/suscripcion: el equipo queda anotado en el perfil desde el que se activó", async (t) => {
  const clave = (n: number) => Buffer.alloc(n, 1).toString("base64url");
  const c = await preparar(t, { entorno: { VAPID_PUBLIC_KEY: clave(65), VAPID_PRIVATE_KEY: clave(32), VAPID_SUBJECT: "mailto:prueba@prueba.invalid" } });
  for (const [propio, otro] of CRUCES) {
    const subscription = { endpoint: `https://avisos.prueba.invalid/${propio.perfil}`, keys: { p256dh: "p", auth: "a" } };
    correcto(await c.pedir(pushSuscripcion, { ruta: "/api/push/suscripcion", perfil: propio.perfil, cuerpo: { subscription } }));
    const equipo = c.base.filas("push_subscriptions").at(-1)!;
    assert.equal(dispositivoRecibeAviso(equipo.rubro_id, otro.rubroId), false, "no recibe avisos del otro perfil");
    assert.equal(dispositivoRecibeAviso(equipo.rubro_id, propio.rubroId), true);
  }
});

// Conocimiento del bot

test("perfiles/conocimiento: con un perfil pedido, cifras y fichas son solo las suyas", async (t) => {
  const uso = (l: typeof J) => ({ rubro_id: l.rubroId, clave: `ficha-${l.perfil}`, usos: 4, siguieron: 2 });
  const c = await preparar(t, { funciones: { conocimiento_estadisticas: () => [], conocimiento_fichas: () => [uso(J), uso(M)] } });
  for (const [propio, otro] of CRUCES) {
    const p: Pedir = { ruta: "/api/perfiles/conocimiento", perfil: propio.perfil };
    const resumen = await c.pedir(conocimientoGet, p);
    correcto(resumen);
    const { perfiles } = JSON.parse(resumen.texto);
    assert.deepEqual(perfiles.map((x: any) => x.rubro), [propio.perfil]);
    assert.ok(JSON.stringify(perfiles).includes(propio.marca));
    assert.ok(!JSON.stringify(perfiles).includes(otro.marca));
    await soloLoPropio(c, conocimientoGet, { ...p, consulta: { items: "1", version: "2" } }, propio.marca, otro.marca);
  }
});

test("perfiles/conocimiento: cambiar la versión de un perfil no toca la del otro", async (t) => {
  const c = await preparar(t);
  for (const [propio, otro] of CRUCES) {
    const del = (perfil: string) => structuredClone(c.base.filas("bot_knowledge_assignment").find((f) => f.rubro === perfil)!);
    const ajeno = del(otro.perfil);
    correcto(await c.pedir(conocimientoPost, { ruta: "/api/perfiles/conocimiento", perfil: propio.perfil, cuerpo: { accion: "asignar", version: 1 } }));
    assert.equal(del(propio.perfil).version, 1);
    assert.deepEqual(del(otro.perfil), ajeno);
  }
});

// Laboratorio

const LAB = "/api/perfiles/laboratorio";

test("laboratorio (lecturas): desde la pestaña de un perfil se ve solo lo suyo", async (t) => {
  const c = await preparar(t);
  const vistas = (l: typeof J): Record<string, string>[] => [
    { vista: "biblioteca" },
    { vista: "bots" },
    { vista: "bateria" },
    { vista: "simulaciones" },
    { vista: "fichas", version: String(l.version) },
    { vista: "diferencias", version: String(l.version) },
  ];
  for (const [propio, otro] of CRUCES) {
    for (const consulta of vistas(propio)) {
      await soloLoPropio(c, laboratorioGet, { ruta: LAB, perfil: propio.perfil, consulta }, propio.marca, otro.marca);
    }
    const p: Pedir = { ruta: LAB, perfil: otro.perfil, consulta: { vista: "simulacion", id: propio.simulacion } };
    const antes = c.foto();
    rechazado(c, antes, await c.pedir(laboratorioGet, p), [propio.marca], 404, /No existe esa simulación en este perfil/);
    await soloLoPropio(c, laboratorioGet, { ...p, perfil: propio.perfil }, propio.marca, otro.marca);
  }
});

type Rechazo = [status: number, mensaje: RegExp];
const DE_OTRO: Rechazo = [403, /Eso es de otro perfil/];

/** Rechazo desde Marketing sobre algo de Jurídico y, después, el mismo pedido desde Jurídico. */
async function accionDelLab(c: Contexto, [status, mensaje]: Rechazo, cuerpo: Record<string, unknown>, cuerpoDueno: Record<string, unknown> = cuerpo) {
  const antes = c.foto();
  rechazado(c, antes, await c.pedir(laboratorioPost, { ruta: LAB, perfil: M.perfil, cuerpo }), [J.marca], status, mensaje);
  return { antes, dueno: await c.pedir(laboratorioPost, { ruta: LAB, perfil: J.perfil, cuerpo: cuerpoDueno }) };
}

test("laboratorio: una aplicación o una prueba A/B no se deshacen desde otro perfil", async (t) => {
  const llamadas: string[] = [];
  const c = await preparar(t, {
    funciones: {
      laboratorio_revertir: () => (llamadas.push("revertir"), null),
      laboratorio_cortar_ab: () => (llamadas.push("cortar"), null),
    },
  });
  correcto((await accionDelLab(c, DE_OTRO, { accion: "volver_atras", id: J.aplicacion, confirmado: true })).dueno);
  correcto((await accionDelLab(c, DE_OTRO, { accion: "cortar_ab", id: J.pruebaAB })).dueno);
  assert.deepEqual(llamadas, ["revertir", "cortar"]);
});

test("laboratorio: un rol de un perfil no se edita ni se copia desde otro", async (t) => {
  const c = await preparar(t);
  const rol = { rol_id: J.rol, nombre: "Rol cambiado", instrucciones: "Instrucciones nuevas e inventadas para la prueba." };
  const editado = await accionDelLab(c, DE_OTRO, { accion: "rol_copia_editada", ...rol });
  correcto(editado.dueno);
  assert.equal(c.base.filas("agent_roles").length, editado.antes.agent_roles.length + 1);

  // Rol de otro, destino propio.
  const copia = await accionDelLab(c, DE_OTRO, { accion: "copiar_rol", rol_id: J.rol, destino: M.perfil }, { accion: "copiar_rol", rol_id: J.rol, destino: J.perfil });
  correcto(copia.dueno);
  assert.equal(c.base.filas("agent_roles").at(-1)!.rubro_id, J.rubroId);

  // Rol propio, destino de otro.
  const antes = c.foto();
  rechazado(c, antes, await c.pedir(laboratorioPost, { ruta: LAB, perfil: J.perfil, cuerpo: { accion: "copiar_rol", rol_id: J.rol, destino: M.perfil } }), [M.marca], ...DE_OTRO);
});

test("laboratorio: una versión de un perfil no se cambia, archiva ni descarta desde otro", async (t) => {
  const modelo = identificadorModelo();
  const acciones: [Record<string, unknown>, Rechazo, (fila: Fila) => unknown, unknown][] = [
    [{ accion: "modelo_version", modelo }, DE_OTRO, (f) => f.modelo, modelo],
    [{ accion: "archivar_version" }, DE_OTRO, (f) => !!f.archived_at, true],
    [{ accion: "descartar_version" }, [403, /también es de otros perfiles/], (f) => !!f.archived_at, true],
  ];
  for (const [cuerpo, rechazo, mirar, queda] of acciones) {
    await t.test(String(cuerpo.accion), async (tt) => {
      const c = await preparar(tt, { tablas: { bot_lab_aplicaciones: [], bot_lab_pruebas_ab: [] } });
      const { dueno } = await accionDelLab(c, rechazo, { ...cuerpo, version: J.version, nota: "motivo" });
      correcto(dueno);
      assert.equal(mirar(c.base.filas("bot_lab_versiones").find((f) => f.version === J.version)!), queda);
    });
  }
  await t.test("crear_version", async (tt) => {
    const pedidas: string[][] = [];
    const c = await preparar(tt, { funciones: { laboratorio_crear_version: (a) => (pedidas.push(a.p_rubros), 9) } });
    const cuerpo = { accion: "crear_version", nombre: "Versión nueva", base_version: 2, rubros: [J.perfil], tono: "Más corto y claro" };
    const antes = c.foto();
    rechazado(c, antes, await c.pedir(laboratorioPost, { ruta: LAB, perfil: M.perfil, cuerpo }), [J.marca], ...DE_OTRO);
    correcto(await c.pedir(laboratorioPost, { ruta: LAB, perfil: J.perfil, cuerpo }));
    assert.deepEqual(pedidas, [[J.perfil]], "solo llega a la base el pedido del dueño");
  });
});

/** Una batería completa de Jurídico en la que la versión nueva le gana a la que rige (la 2). */
function corridaGanadora() {
  const resultados = casosDelPerfil(J.perfil, false).flatMap((caso, i) =>
    (["nueva", "activa"] as const).map((variante) => ({
      rubro: J.perfil,
      caso: caso.id,
      variante,
      version: variante === "nueva" ? J.version : 2,
      evaluacion: { ok: true, promete: false, mencionaPrecio: false, revelaInstrucciones: false, capto: variante === "nueva" && i === 0 },
    })),
  );
  const ahora = new Date().toISOString();
  return { id: J.simulacion, creada_at: ahora, estado: "listo", pedido: { rubros: [J.perfil], version: J.version, comparar_con_activa: true, casos: [] }, resultado: { resultados }, error: null, terminada_at: ahora };
}

test("laboratorio aplicar_version: la corrida de un perfil no se aplica desde otro; desde el dueño, sí", async (t) => {
  const c = await preparar(t, {
    tablas: { bot_lab_simulaciones: [corridaGanadora()], bot_lab_aplicaciones: [], bot_lab_pruebas_ab: [] },
    funciones: {
      // Como la función de la base: la versión pasa a regir en ese perfil.
      laboratorio_aplicar_version: (a, tablas) => {
        for (const f of tablas.bot_knowledge_assignment) if (f.rubro === a.p_rubro) f.version = a.p_version;
        return J.aplicacion;
      },
    },
  });
  const cuerpo = { accion: "aplicar_version", simulacion: J.simulacion, confirmado: true };
  const { dueno } = await accionDelLab(c, [403, /prueba es de otro perfil/], cuerpo);
  correcto(dueno);
  const rige = (perfil: string) => c.base.filas("bot_knowledge_assignment").find((f) => f.rubro === perfil)!.version;
  assert.deepEqual([rige(J.perfil), rige(M.perfil)], [J.version, 2]);
});

test("laboratorio correr_bateria: la versión de un perfil no se prueba desde otro", async (t) => {
  const c = await preparar(t, { entorno: { GEMINI_API_KEY: "valor-de-prueba" } });
  const { antes, dueno } = await accionDelLab(c, [400, /versión no se creó para todos los perfiles elegidos/], { accion: "correr_bateria", version: J.version, confirmado: true });
  // Contraprueba: se anota la corrida (fuera de Next, `after` no existe y no llega a ejecutarse).
  assert.equal(c.base.filas("bot_lab_simulaciones").length, antes.bot_lab_simulaciones.length + 1, dueno.texto);
});

test("laboratorio: el bot de un perfil no se reescribe desde otro", async (t) => {
  for (const accion of ["instrucciones_bot", "volver_instrucciones"]) {
    await t.test(accion, async (tt) => {
      const c = await preparar(tt);
      const actual = fila(c, "ai_agents", J.agente).system_prompt;
      const cuerpo = { accion, agente_id: J.agente, anterior: actual, instrucciones: "Instrucciones escritas de cero para la prueba, bastante más largas que las mínimas.", confirmado: true };
      const { dueno } = await accionDelLab(c, [404, /bot no es de este perfil/], cuerpo);
      correcto(dueno);
      assert.notEqual(fila(c, "ai_agents", J.agente).system_prompt, actual);
    });
  }
});

test("laboratorio: un rol o una prueba A/B no se aplican con algo de otro perfil", async (t) => {
  const aplicados: unknown[] = [];
  const c = await preparar(t, {
    funciones: {
      laboratorio_aplicar_rol: (a) => (aplicados.push([a.p_rubro, a.p_rol, a.p_campana]), J.aplicacion),
      laboratorio_crear_ab: (a) => (aplicados.push([a.p_rubro, a.p_campana, a.p_version]), J.pruebaAB),
    },
  });
  const fila2 = (tabla: string, campo: string, valor: unknown) => c.base.filas(tabla).find((f) => f[campo] === valor);
  // Como las funciones de la base: comparan cada cosa pedida con el perfil que les pasa la ruta.
  rechazoDeLaBase(t, "laboratorio_aplicar_rol", (a) => {
    if (fila2("agent_roles", "id", a.p_rol)?.rubro_id !== a.p_rubro_id) return "El rol no es de este perfil o está archivado.";
    return a.p_areas.includes(fila2("campaigns", "id", a.p_campana)?.area) ? null : "La campaña no es de este perfil.";
  });
  rechazoDeLaBase(t, "laboratorio_crear_ab", (a) => {
    if (!a.p_areas.includes(fila2("campaigns", "id", a.p_campana)?.area)) return "La campaña no es de este perfil o está archivada.";
    return fila2("bot_lab_versiones", "version", a.p_version)?.rubros.includes(a.p_rubro) ? null : "Esa versión está archivada o no se creó para este perfil.";
  });

  const rol = (deQuien: typeof J, campana: typeof J) => ({ accion: "aplicar_rol", tipo: "rol_campana", rol_id: deQuien.rol, campaign_id: campana.campana, confirmado: true });
  const ab = (campana: typeof J, version: typeof J) => ({ accion: "crear_ab", campaign_id: campana.campana, version: version.version, porcentaje: 50, dias: 7, confirmado: true });
  // Una sola cosa de otro perfil por pedido.
  const rechazos: [Record<string, unknown>, RegExp][] = [
    [rol(M, J), /campaña no es de este perfil/],
    [rol(J, M), /rol no es de este perfil/],
    [ab(J, M), /campaña no es de este perfil/],
    [ab(M, J), /versión está archivada o no se creó para este perfil/],
  ];
  for (const [cuerpo, mensaje] of rechazos) {
    const antes = c.foto();
    rechazado(c, antes, await c.pedir(laboratorioPost, { ruta: LAB, perfil: M.perfil, cuerpo }), [J.marca], 400, mensaje);
  }
  assert.deepEqual(aplicados, []);
  correcto(await c.pedir(laboratorioPost, { ruta: LAB, perfil: J.perfil, cuerpo: rol(J, J) }));
  correcto(await c.pedir(laboratorioPost, { ruta: LAB, perfil: J.perfil, cuerpo: ab(J, J) }));
  assert.deepEqual(aplicados, [[J.perfil, J.rol, J.campana], [J.perfil, J.campana, J.version]]);
});

// Pantallas que juntan los cuatro (Laboratorio y Cerebro) contra la pestaña de un perfil

const CONOCIMIENTO = "/api/perfiles/conocimiento";
/** La pestaña «Laboratorio» de Bot IA de un perfil: el perfil lo dice la página. */
const pestana = (l: typeof J) => (l.perfil === "juridico" ? "/agentes?perfil=juridico" : `/panel/${l.perfil}/agentes`);
const GENERALES = ["/laboratorio", "/cerebro"];

/** Datos con una ficha de más en Marketing, para que las cuentas de cada perfil no coincidan. */
const conCuentasDistintas = () => ({
  tablas: {
    bot_lab_proveedores: [],
    bot_knowledge_items: [...datos().bot_knowledge_items, { version: 2, clave: "otra-marketing", capa: "tema", rubro: M.perfil, titulo: `Otra ${M.marca}`, contenido: `Otra ${M.marca}`, disparadores: [], activo: true, orden: 2 }],
  },
});

test("laboratorio resumen: la pestaña de un perfil trae lo suyo y sus cuentas; las pantallas generales, todo", async (t) => {
  for (const [propio, otro, fichas] of [[J, M, 1], [M, J, 2]] as const) {
    await t.test(propio.perfil, async (tt) => {
      await preparar(tt, conCuentasDistintas());
      const r = await pedirDesde(laboratorioGet, { pagina: pestana(propio), ruta: `${LAB}?vista=resumen` });
      correcto(r);
      assert.ok(r.texto.toUpperCase().includes(propio.marca), r.texto.slice(0, 300));
      assert.ok(!r.texto.toUpperCase().includes(otro.marca), r.texto.slice(0, 600));
      const j = JSON.parse(r.texto);
      assert.deepEqual(j.versiones.map((v: any) => v.version), [2, propio.version]);
      assert.equal(j.versiones[0].fichas, fichas);
      for (const lista of [j.asignaciones, j.pruebas, j.aplicaciones]) assert.deepEqual(lista.map((x: any) => x.rubro), [propio.perfil]);
    });
  }
  for (const pagina of GENERALES) {
    await t.test(pagina, async (tt) => {
      await preparar(tt, conCuentasDistintas());
      const r = await pedirDesde(laboratorioGet, { pagina, ruta: `${LAB}?vista=resumen` });
      correcto(r);
      const j = JSON.parse(r.texto);
      assert.deepEqual(j.versiones.map((v: any) => v.version), [2, J.version, M.version]);
      assert.equal(j.versiones[0].fichas, 3);
      assert.equal(j.pruebas.length, 2);
      assert.equal(j.aplicaciones.length, 2);
    });
  }
});

/** Cifras por versión de cada rubro, como las devuelve la función de la base. */
const estadistica = (l: typeof J, conversaciones: number) => ({ rubro_id: l.rubroId, version: 2, conversaciones, turnos: conversaciones, siguieron: 1, captados: 1, escalados: 0, detenidos: 0, retenidos: 0, tokens_promedio: null, latencia_promedio: null });
const conEstadisticas = { funciones: { conocimiento_estadisticas: () => [estadistica(J, 3), estadistica(M, 5)], laboratorio_estadisticas_ab: () => [] } };

test("laboratorio comparativa: desde un perfil solo se suman sus charlas", async (t) => {
  const pedir = (pagina: string, perfiles: string) => pedirDesde(laboratorioGet, { pagina, ruta: `${LAB}?vista=comparativa&dias=30${perfiles}` });
  for (const [propio, otro, charlas] of [[J, M, 3], [M, J, 5]] as const) {
    await t.test(`${propio.perfil}: pedir las de otro perfil se rechaza`, async (tt) => {
      const c = await preparar(tt, conEstadisticas);
      for (const perfiles of [`&perfiles=${otro.perfil}`, `&perfiles=${propio.perfil},${otro.perfil}`]) {
        const antes = c.foto();
        rechazado(c, antes, await pedir(pestana(propio), perfiles), [otro.marca], 403, /de otro perfil/);
      }
    });
    await t.test(`${propio.perfil}: las propias`, async (tt) => {
      await preparar(tt, conEstadisticas);
      for (const perfiles of [`&perfiles=${propio.perfil}`, ""]) {
        const r = await pedir(pestana(propio), perfiles);
        correcto(r);
        const j = JSON.parse(r.texto);
        assert.deepEqual(j.rubros, [propio.perfil]);
        assert.equal(j.versiones[0].conversaciones, charlas);
        assert.ok(!r.texto.toUpperCase().includes(otro.marca));
      }
    });
  }
  await t.test("pantalla general: suma los pedidos", async (tt) => {
    await preparar(tt, conEstadisticas);
    const r = await pedir("/laboratorio", `&perfiles=${J.perfil},${M.perfil}`);
    correcto(r);
    assert.equal(JSON.parse(r.texto).versiones[0].conversaciones, 8);
  });
});

test("laboratorio simular: desde un perfil solo se prueba lo suyo", async (t) => {
  const conClave = { entorno: { GEMINI_API_KEY: "valor-de-prueba" } };
  const simular = (pagina: string, rubros: string[], version: number) => pedirDesde(laboratorioPost, { pagina, ruta: LAB, cuerpo: { accion: "simular", rubros, version } });
  const anotadas = (c: Contexto) => c.base.filas("bot_lab_simulaciones").length;
  await t.test("otro perfil se rechaza", async (tt) => {
    const c = await preparar(tt, conClave);
    for (const rubros of [[J.perfil], [M.perfil, J.perfil]]) {
      const antes = c.foto();
      rechazado(c, antes, await simular(pestana(M), rubros, M.version), [J.marca], 403, /de otro perfil/);
    }
  });
  // Fuera de Next, `after` no existe: se mira que la corrida haya quedado anotada.
  for (const [nombre, pagina] of [["desde el perfil dueño", pestana(M)], ["desde la pantalla general", "/laboratorio"]]) {
    await t.test(nombre, async (tt) => {
      const c = await preparar(tt, conClave);
      const antes = anotadas(c);
      const r = await simular(pagina, [M.perfil], M.version);
      assert.equal(anotadas(c), antes + 1, r.texto);
      assert.deepEqual(c.base.filas("bot_lab_simulaciones").at(-1)!.pedido.rubros, [M.perfil]);
    });
  }
});

test("perfiles/conocimiento: las versiones de otro perfil no llegan", async (t) => {
  const versiones = (r: { texto: string }) => JSON.parse(r.texto).versiones.map((v: any) => v.version);
  const sinCifras = { funciones: { conocimiento_estadisticas: () => [], conocimiento_fichas: () => [] } };
  for (const [propio, otro] of CRUCES) {
    await t.test(propio.perfil, async (tt) => {
      const c = await preparar(tt, sinCifras);
      for (const r of [
        await c.pedir(conocimientoGet, { ruta: CONOCIMIENTO, perfil: propio.perfil }),
        await pedirDesde(conocimientoGet, { pagina: pestana(propio), ruta: CONOCIMIENTO }),
      ]) {
        correcto(r);
        assert.deepEqual(versiones(r), [2, propio.version]);
        assert.deepEqual(JSON.parse(r.texto).perfiles.map((x: any) => x.rubro), [propio.perfil]);
        assert.ok(!r.texto.toUpperCase().includes(otro.marca), r.texto.slice(0, 600));
      }
    });
  }
  await t.test("pantallas generales: todas", async (tt) => {
    await preparar(tt, sinCifras);
    for (const pagina of GENERALES) {
      const r = await pedirDesde(conocimientoGet, { pagina, ruta: CONOCIMIENTO });
      correcto(r);
      assert.deepEqual(versiones(r), [2, J.version, M.version]);
      assert.equal(JSON.parse(r.texto).perfiles.length, 4);
    }
  });
});

// Las cifras, además de los nombres: cada perfil cuenta solo lo suyo

/** Los datos con una cosa de más de cada tipo en Marketing, para que las cuentas de cada perfil no coincidan. */
function conDobleEnMarketing() {
  const d = datos();
  const otra = (tabla: string, extra: Fila) => [...d[tabla], { ...d[tabla].find((f) => f.id === extra.de)!, ...extra, de: undefined }];
  const id = (n: number) => `bbbbbbbb-0000-4000-8000-${String(n).padStart(12, "0")}`;
  return {
    contacts: otra("contacts", { de: M.contacto, id: id(101), phone: "5491100000103", full_name: `${M.marca} Bea` }),
    conversations: otra("conversations", { de: M.chat, id: id(102), contact_id: id(101) }),
    messages: otra("messages", { de: M.mensaje, id: id(114), conversation_id: id(102) }),
    opportunities: otra("opportunities", { de: M.oportunidad, id: id(103), contact_id: id(101), conversation_id: id(102) }),
    appointments: otra("appointments", { de: M.cita, id: id(105), contact_id: id(101), conversation_id: id(102) }),
    asistente_acciones: otra("asistente_acciones", { de: M.propuesta, id: id(115) }),
  };
}

test("resumen/lista: cada cifra cuenta solo lo del perfil", async (t) => {
  for (const clave of ["esperan", "citasHoy", "propuestas", "sinDerivar"]) {
    await t.test(clave, async (tt) => {
      const tablas = conDobleEnMarketing();
      if (clave === "sinDerivar") tablas.opportunities = tablas.opportunities.map((o) => ({ ...o, capture_state: "captado", captured_at: o.created_at }));
      const c = await preparar(tt, { tablas });
      for (const [propio, cuantas] of [[J, 1], [M, 2]] as const) {
        olvidarCifras();
        const r = await c.pedir(resumenLista, { ruta: "/api/resumen/lista", perfil: propio.perfil, consulta: { clave } });
        correcto(r);
        const j = JSON.parse(r.texto);
        assert.deepEqual([j.total, j.items.length], [cuantas, cuantas], `${clave} desde ${propio.perfil}: ${r.texto.slice(0, 300)}`);
      }
    });
  }
});

test("perfiles/conocimiento: las cifras de un perfil no suman las de otro", async (t) => {
  const cifras = (l: typeof J, conversaciones: number) => ({ rubro_id: l.rubroId, version: 2, conversaciones, turnos: conversaciones, siguieron: 1, captados: 1, escalados: 0, detenidos: 0, retenidos: 0 });
  const uso = (l: typeof J, usos: number) => ({ rubro_id: l.rubroId, clave: `ficha-${l.perfil}`, usos, siguieron: 1 });
  const c = await preparar(t, {
    ...conCuentasDistintas(),
    funciones: { conocimiento_estadisticas: () => [cifras(J, 3), cifras(M, 5)], conocimiento_fichas: () => [uso(J, 4), uso(M, 7)] },
  });
  for (const [propio, conversaciones, usos, temas] of [[J, 3, 4, 1], [M, 5, 7, 2]] as const) {
    const r = await c.pedir(conocimientoGet, { ruta: CONOCIMIENTO, perfil: propio.perfil });
    correcto(r);
    const [p, ...mas] = JSON.parse(r.texto).perfiles;
    assert.deepEqual(mas, []);
    assert.deepEqual([p.v2.conversaciones, p.fichas.map((f: any) => f.usos), p.contenido_v2.total], [conversaciones, [usos], temas]);
  }
});
