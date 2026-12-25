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
import { olvidarCifras } from "@/lib/cifras/memoria";
import { dispositivoRecibeAviso } from "@/lib/definiciones/avisos";
import { conSesion, nadaDelOtro, type Contexto, type Pedir } from "./soporte/separacion";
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
  // La búsqueda por texto (`q`) filtra una tabla embebida, que la base falsa no simula.
  const casos: Record<string, string>[] = [{}, { atencion: "esperan" }, { opciones: "1" }];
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

test("toggle-ai: un chat no se toma ni se devuelve al bot desde otro perfil", async (t) => {
  const c = await preparar(t);
  for (const [dueno, otro] of CRUCES) {
    for (const ai_enabled of [true, false]) {
      const p: Pedir = { ruta: `/api/conversations/${dueno.chat}/toggle-ai`, perfil: otro.perfil, params: { id: dueno.chat }, cuerpo: { ai_enabled } };
      const antes = c.foto();
      nadaDelOtro(c, antes, await c.pedir(toggleAi, p), [dueno.marca]);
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
  nadaDelOtro(c, antes, await c.pedir(recordatoriosPost, p), [J.marca]);
  correcto(await c.pedir(recordatoriosPost, { ...p, perfil: J.perfil }), 201);
  assert.equal(c.base.filas("recordatorios").at(-1)!.rubro_id, J.rubroId);

  // Persona propia con el chat de la otra: tampoco.
  const mezcla: Pedir = { ...p, cuerpo: { ...p.cuerpo, contactId: M.contacto, conversationId: J.chat } };
  const foto = c.foto();
  nadaDelOtro(c, foto, await c.pedir(recordatoriosPost, mezcla), [J.marca]);
  correcto(await c.pedir(recordatoriosPost, { ...mezcla, cuerpo: { ...mezcla.cuerpo, conversationId: M.chat } }), 201);
});

test("recordatorios/[id]: no se marca, pospone ni archiva desde otro perfil", async (t) => {
  for (const accion of [{ accion: "hecho" }, { accion: "posponer", opcion: "manana" }, { accion: "archivar", motivo: "Ya no hace falta" }]) {
    await t.test(accion.accion, async (tt) => {
      const c = await preparar(tt);
      const p: Pedir = { ruta: `/api/recordatorios/${J.recordatorio}`, metodo: "PATCH", perfil: M.perfil, params: { id: J.recordatorio }, cuerpo: accion };
      const antes = c.foto();
      nadaDelOtro(c, antes, await c.pedir(recordatorioPatch, p), [J.marca]);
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
  nadaDelOtro(c, antes, await c.pedir(decisiones, { ruta: "/api/decisiones", perfil: M.perfil, cuerpo: cuerpo(M.perfil) }), [J.marca]);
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
    nadaDelOtro(c, antes, await c.pedir(captadosRevision, p), [J.marca]);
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
    nadaDelOtro(c, antes, await c.pedir(laboratorioGet, p), [propio.marca]);
    await soloLoPropio(c, laboratorioGet, { ...p, perfil: propio.perfil }, propio.marca, otro.marca);
  }
});

/** Rechazo desde Marketing sobre algo de Jurídico y, después, el mismo pedido desde Jurídico. */
async function accionDelLab(c: Contexto, cuerpo: Record<string, unknown>, cuerpoDueno: Record<string, unknown> = cuerpo) {
  const antes = c.foto();
  nadaDelOtro(c, antes, await c.pedir(laboratorioPost, { ruta: LAB, perfil: M.perfil, cuerpo }), [J.marca]);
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
  correcto((await accionDelLab(c, { accion: "volver_atras", id: J.aplicacion, confirmado: true })).dueno);
  correcto((await accionDelLab(c, { accion: "cortar_ab", id: J.pruebaAB })).dueno);
  assert.deepEqual(llamadas, ["revertir", "cortar"]);
});

test("laboratorio: un rol de un perfil no se edita ni se copia desde otro", async (t) => {
  const c = await preparar(t);
  const rol = { rol_id: J.rol, nombre: "Rol cambiado", instrucciones: "Instrucciones nuevas e inventadas para la prueba." };
  const editado = await accionDelLab(c, { accion: "rol_copia_editada", ...rol });
  correcto(editado.dueno);
  assert.equal(c.base.filas("agent_roles").length, editado.antes.agent_roles.length + 1);

  const copia = await accionDelLab(c, { accion: "copiar_rol", rol_id: J.rol, destino: M.perfil }, { accion: "copiar_rol", rol_id: J.rol, destino: J.perfil });
  correcto(copia.dueno);
  assert.equal(c.base.filas("agent_roles").at(-1)!.rubro_id, J.rubroId);
});

test("laboratorio: una versión de un perfil no se cambia, archiva ni descarta desde otro", async (t) => {
  for (const cuerpo of [{ accion: "modelo_version" }, { accion: "archivar_version" }, { accion: "descartar_version" }]) {
    await t.test(cuerpo.accion, async (tt) => {
      const c = await preparar(tt, { tablas: { bot_lab_aplicaciones: [], bot_lab_pruebas_ab: [] } });
      const { antes, dueno } = await accionDelLab(c, { ...cuerpo, version: J.version, nota: "motivo" });
      correcto(dueno);
      if (cuerpo.accion !== "modelo_version") assert.notDeepEqual(c.base.filas("bot_lab_versiones"), antes.bot_lab_versiones);
    });
  }
  await t.test("crear_version", async (tt) => {
    const pedidas: string[][] = [];
    const c = await preparar(tt, { funciones: { laboratorio_crear_version: (a) => (pedidas.push(a.p_rubros), 9) } });
    const cuerpo = { accion: "crear_version", nombre: "Versión nueva", base_version: 2, rubros: [J.perfil], tono: "Más corto y claro" };
    const antes = c.foto();
    nadaDelOtro(c, antes, await c.pedir(laboratorioPost, { ruta: LAB, perfil: M.perfil, cuerpo }), [J.marca]);
    correcto(await c.pedir(laboratorioPost, { ruta: LAB, perfil: J.perfil, cuerpo }));
    assert.deepEqual(pedidas, [[J.perfil]], "solo llega a la base el pedido del dueño");
  });
});

test("laboratorio: una corrida de un perfil no se aplica ni se repite desde otro", async (t) => {
  const c = await preparar(t, { entorno: { GEMINI_API_KEY: "valor-de-prueba" }, tablas: { bot_lab_simulaciones: datos().bot_lab_simulaciones.map((s) => ({ ...s, estado: "listo" })) } });
  const aplicar = await accionDelLab(c, { accion: "aplicar_version", simulacion: J.simulacion, confirmado: true });
  // Contraprueba: desde el dueño llega a la regla de la batería, no al rechazo por perfil.
  assert.equal(aplicar.dueno.status, 400, aplicar.dueno.texto);
  assert.match(aplicar.dueno.texto, /no sirve para decidir/);

  const correr = await accionDelLab(c, { accion: "correr_bateria", version: J.version, confirmado: true });
  // Contraprueba: se anota la corrida (fuera de Next, `after` no existe y no llega a ejecutarse).
  assert.equal(c.base.filas("bot_lab_simulaciones").length, correr.antes.bot_lab_simulaciones.length + 1, correr.dueno.texto);
});

test("laboratorio: el bot de un perfil no se reescribe desde otro", async (t) => {
  for (const accion of ["instrucciones_bot", "volver_instrucciones"]) {
    await t.test(accion, async (tt) => {
      const c = await preparar(tt);
      const actual = fila(c, "ai_agents", J.agente).system_prompt;
      const cuerpo = { accion, agente_id: J.agente, anterior: actual, instrucciones: "Instrucciones escritas de cero para la prueba, bastante más largas que las mínimas.", confirmado: true };
      const { dueno } = await accionDelLab(c, cuerpo);
      correcto(dueno);
      assert.notEqual(fila(c, "ai_agents", J.agente).system_prompt, actual);
    });
  }
});

test("laboratorio: un rol o una prueba A/B no se aplican sobre algo de otro perfil", async (t) => {
  const c = await preparar(t, { funciones: { laboratorio_aplicar_rol: () => J.aplicacion, laboratorio_crear_ab: () => J.pruebaAB } });
  // Como las funciones de la base: comparan lo pedido con el perfil que les pasa la ruta.
  rechazoDeLaBase(t, "laboratorio_aplicar_rol", (a) => (a.p_rubro === J.perfil && a.p_rubro_id === J.rubroId && a.p_areas.includes(J.area) ? null : "El rol no es de este perfil o está archivado."));
  rechazoDeLaBase(t, "laboratorio_crear_ab", (a) => (a.p_rubro === J.perfil && a.p_areas.includes(J.area) ? null : "La campaña no es de este perfil o está archivada."));

  correcto((await accionDelLab(c, { accion: "aplicar_rol", tipo: "rol_campana", rol_id: J.rol, campaign_id: J.campana, confirmado: true })).dueno);
  correcto((await accionDelLab(c, { accion: "crear_ab", campaign_id: J.campana, version: J.version, porcentaje: 50, dias: 7, confirmado: true })).dueno);
});
