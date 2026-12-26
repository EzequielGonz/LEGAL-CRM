/**
 * Cada rubro separado en las rutas del asistente (26/12): propuestas, planes y charlas de un perfil no se ven ni se
 * tocan desde la pantalla de otro. Las pantallas generales siguen trabajando sobre los cuatro.
 *
 * Cada rechazo lleva su contraprueba. Base falsa y red falsa; datos inventados.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import * as asistente from "@/app/api/asistente/route";
import * as accion from "@/app/api/asistente/acciones/[id]/route";
import * as deshacer from "@/app/api/asistente/acciones/[id]/deshacer/route";
import * as plan from "@/app/api/asistente/acciones/[id]/plan/route";
import * as charlas from "@/app/api/asistente/charlas/route";
import * as charla from "@/app/api/asistente/charlas/[id]/route";
import * as general from "@/app/api/asistente/general/route";
import * as planes from "@/app/api/asistente/general/planes/route";
import { SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import type { Fila, OpcionesMemoria } from "./soporte/base-memoria";
import { PANEL, rechazado, type Contexto, type Respuesta } from "./soporte/separacion";
import { JUR, MKT, PIN, datos, entrar, geminiDice, uid, type Rubro } from "./soporte/rubros-rutas-resto";

interface Desde {
  /** Página desde la que se pide (`referer`); null = el pedido no dice de dónde viene. */
  pagina: string | null;
  /** Último perfil recordado en la cookie. */
  recordado?: string;
  ruta: string;
  metodo?: string;
  cuerpo?: Record<string, unknown>;
  params?: Record<string, string>;
}

/** El pedido tal como sale del navegador: la sesión, la página de origen y lo que se diga a mano. */
async function desde(manejador: (req: any, ctx: any) => Response | Promise<Response>, p: Desde): Promise<Respuesta> {
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba-separacion" });
  const metodo = p.metodo ?? (p.cuerpo ? "POST" : "GET");
  const headers: Record<string, string> = { cookie: `${SESSION_COOKIE}=${token}${p.recordado ? `; perfil_activo=${p.recordado}` : ""}`, "content-type": "application/json" };
  if (p.pagina) headers.referer = `${PANEL}${p.pagina}`;
  const url = new URL(p.ruta, PANEL);
  const request = new Request(url, { method: metodo, headers, body: p.cuerpo ? JSON.stringify(p.cuerpo) : undefined });
  Object.defineProperty(request, "nextUrl", { value: url });
  const r = await manejador(request, { params: Object.assign(Promise.resolve(p.params ?? {}), p.params ?? {}) });
  return { status: r.status, texto: await r.text() };
}

/** La pantalla de chats de cada perfil. */
const pantalla = (r: Rubro) => (r.perfil === "juridico" ? "/inbox" : `/panel/${r.perfil}/chats`);
const ok = (r: Respuesta) => assert.ok(r.status >= 200 && r.status < 300, `respondió ${r.status}: ${r.texto.slice(0, 300)}`);
const OTRO = /otro perfil/;
const fila = (c: Contexto, tabla: string, id: string) => c.base.filas(tabla).find((f) => f.id === id)!;

/** El pedido se rechazó: sin datos de Marketing, sin cambios, sin salidas. */
const seRechaza = (c: Contexto, antes: Record<string, Fila[]>, r: Respuesta) => rechazado(c, antes, r, [MKT.marca], 403, OTRO);

/** No se pudo comprobar: 500, sin datos, sin cambios, sin salidas. */
function noSeComprueba(c: Contexto, antes: Record<string, Fila[]>, r: Respuesta) {
  assert.equal(r.status, 500, `tenía que responder 500 y respondió ${r.status}: ${r.texto.slice(0, 300)}`);
  assert.ok(!r.texto.includes(MKT.marca));
  assert.deepEqual(c.base.tablas, antes, "sin comprobar no se cambia nada");
  assert.equal(c.base.externos().length, 0);
}

/** Una base que no puede responder por esa columna. */
const sinColumna = (tabla: string, columnas: string): OpcionesMemoria => ({ esquema: { [tabla]: { columnas: columnas.split(" ") } } });
const ACCIONES_SIN_RUBRO = sinColumna("asistente_acciones", "id tipo titulo resumen estado payload resultado created_at decidida_at");
const CHARLAS_SIN_PERFIL = sinColumna("asistente_charlas", "id ambito titulo archivada_at updated_at");

/** Los datos de siempre con la propuesta de Marketing cambiada. */
async function conPropuesta(cambios: Fila, extra: OpcionesMemoria = {}): Promise<OpcionesMemoria> {
  const tablas = await datos();
  Object.assign(tablas.asistente_acciones.find((f) => f.id === uid("e2", MKT))!, cambios);
  return { ...extra, tablas: { ...tablas, ...extra.tablas } };
}

const ID = uid("e2", MKT);
const RUTA = `/api/asistente/acciones/${ID}`;
const pausar = () => conPropuesta({ payload: { campana_id: uid("b2", MKT), motivo: "Prueba" } });

// ---------------------------------------------------------------------------
// Confirmar
// ---------------------------------------------------------------------------

test("confirmar una propuesta", async (t) => {
  const pedido = { ruta: RUTA, params: { id: ID }, cuerpo: { confirmar_envio: true } };
  const pausada = (c: Contexto, r: Respuesta) => {
    ok(r);
    assert.equal(fila(c, "campaigns", uid("b2", MKT)).status, "pausada");
  };
  for (const [nombre, pagina] of [["la pantalla de otro perfil", pantalla(JUR)], ["el teléfono de otro perfil", "/telefono/juridico"]]) {
    await t.test(`desde ${nombre} se rechaza`, async (t) => {
      const c = await entrar(t, await pausar());
      const antes = c.foto();
      seRechaza(c, antes, await desde(accion.POST, { ...pedido, pagina }));
    });
  }
  for (const [nombre, pagina, recordado] of [
    ["la pantalla del dueño", pantalla(MKT), undefined],
    ["el teléfono del dueño", "/telefono/marketing", undefined],
    ["Jarvis en pantalla completa", "/asistente", "juridico"],
    ["otra pestaña dejó otro perfil recordado: manda la página", pantalla(MKT), "juridico"],
  ] as const) {
    await t.test(`contraprueba: ${nombre}`, async (t) => {
      const c = await entrar(t, await pausar());
      pausada(c, await desde(accion.POST, { ...pedido, pagina, recordado }));
    });
  }
  await t.test("sin poder leer la propuesta no se ejecuta", async (t) => {
    const c = await entrar(t, await conPropuesta({ payload: { campana_id: uid("b2", MKT) } }, ACCIONES_SIN_RUBRO));
    const antes = c.foto();
    noSeComprueba(c, antes, await desde(accion.POST, { ...pedido, pagina: pantalla(MKT) }));
  });
});

test("confirmar: a una propuesta de otro perfil ni se le pide ni se le prueba el PIN", async (t) => {
  const activar = () => conPropuesta({ tipo: "asignar_agente", payload: { clave: "bot_obsidiana", version: 1, estado: "activa", area: MKT.area } });
  const pedido = { ruta: RUTA, params: { id: ID } };
  for (const [nombre, cuerpo] of [["sin PIN", {}], ["con PIN", { pin: PIN }]] as const) {
    await t.test(nombre, async (t) => {
      const c = await entrar(t, await activar());
      const antes = c.foto();
      seRechaza(c, antes, await desde(accion.POST, { ...pedido, cuerpo, pagina: pantalla(JUR) }));
    });
  }
  await t.test("contraprueba: desde el dueño se pide el PIN", async (t) => {
    const c = await entrar(t, await activar());
    const r = await desde(accion.POST, { ...pedido, cuerpo: {}, pagina: pantalla(MKT) });
    assert.equal(r.status, 428, r.texto);
  });
});

test("confirmar un plan desde Jarvis: la llamada interna dice de qué perfil es", async (t) => {
  const payload = { perfil: MKT.perfil, area: MKT.area, partes: 2, lanzar: false, channel_id: "canal", campana: { nombre: "Plan nuevo", wasender_line_id: "l1", run_days: null, daily_send_limit: 20, entrenamiento: false } };
  const bases = [{ id: "base-1" }, { id: "base-2" }];
  for (const [paso, pasos] of [
    ["crear la campaña", { bases }],
    ["sumar la otra base", { bases, campana: { id: "campana-nueva", nombre: "Plan nuevo" } }],
  ] as const) {
    await t.test(paso, async (t) => {
      const referentes: (string | null)[] = [];
      const c = await entrar(
        t,
        await conPropuesta(
          { tipo: "plan_campanas", payload, resultado: { pasos } },
          { externo: (p) => (referentes.push(p.encabezados.get("referer")), Response.json({ campaign: { id: "campana-nueva", name: "Plan nuevo" }, agregados: 1 })) },
        ),
      );
      ok(await desde(accion.POST, { ruta: RUTA, params: { id: ID }, cuerpo: {}, pagina: "/asistente", recordado: "juridico" }));
      assert.equal(c.base.externos().length, 1);
      assert.deepEqual(referentes, [`${PANEL}/panel/marketing`]);
    });
  }
});

test("Jarvis con «Los cuatro perfiles»: confirma y descarta lo de otro perfil desde la pantalla en la que está", async (t) => {
  await t.test("confirmar", async (t) => {
    const c = await entrar(t, await pausar());
    ok(await desde(accion.POST, { ruta: RUTA, params: { id: ID }, cuerpo: { desde: "jarvis", alcance: "todos", confirmar_envio: true }, pagina: pantalla(JUR) }));
    assert.equal(fila(c, "campaigns", uid("b2", MKT)).status, "pausada");
  });
  await t.test("descartar", async (t) => {
    const c = await entrar(t);
    ok(await desde(accion.DELETE, { ruta: `${RUTA}?alcance=todos`, params: { id: ID }, metodo: "DELETE", pagina: pantalla(JUR) }));
    assert.equal(fila(c, "asistente_acciones", ID).estado, "descartada");
  });
  await t.test("la tarjeta de Jarvis manda el alcance elegido", () => {
    const tarjeta = readFileSync(join(process.cwd(), "src/components/jarvis/jv-confirmar.tsx"), "utf8");
    assert.match(tarjeta, /JSON\.stringify\(\{ desde: "jarvis", alcance,/);
    assert.match(tarjeta, /alcance === "todos" \? "\?alcance=todos" : ""/);
    assert.match(readFileSync(join(process.cwd(), "src/components/jarvis/jarvis-hoja.tsx"), "utf8"), /<JvConfirmar key=\{p\.id\} p=\{p\} alcance=\{alcance\}/);
  });
});

test("confirmar un plan: si el panel lo rechaza diciendo por qué, se muestra eso y no que venció la sesión", async (t) => {
  const payload = { perfil: MKT.perfil, area: MKT.area, partes: 1, lanzar: false, channel_id: "canal", campana: { nombre: "Plan nuevo", wasender_line_id: "l1", run_days: null, daily_send_limit: 20, entrenamiento: false } };
  for (const [nombre, respuesta, esperado] of [
    ["403 con motivo", () => Response.json({ error: "Eso es de otro perfil." }, { status: 403 }), /Eso es de otro perfil\./],
    ["401", () => Response.json({ error: "No autorizado" }, { status: 401 }), /La sesión venció/],
    ["403 sin motivo", () => new Response("", { status: 403 }), /La sesión venció/],
  ] as const) {
    await t.test(nombre, async (t) => {
      const c = await entrar(t, await conPropuesta({ tipo: "plan_campanas", payload, resultado: { pasos: { bases: [{ id: "base-1" }] } } }, { externo: respuesta }));
      const r = await desde(accion.POST, { ruta: RUTA, params: { id: ID }, cuerpo: {}, pagina: "/asistente" });
      assert.match(`${r.texto} ${JSON.stringify(fila(c, "asistente_acciones", ID))}`, esperado);
    });
  }
});

// ---------------------------------------------------------------------------
// Descartar, deshacer y cambiar el boceto
// ---------------------------------------------------------------------------

test("descartar una propuesta", async (t) => {
  const pedido = { ruta: RUTA, params: { id: ID }, metodo: "DELETE" };
  await t.test("desde otro perfil se rechaza", async (t) => {
    const c = await entrar(t);
    const antes = c.foto();
    seRechaza(c, antes, await desde(accion.DELETE, { ...pedido, pagina: pantalla(JUR) }));
  });
  for (const pagina of [pantalla(MKT), "/asistente"]) {
    await t.test(`contraprueba: desde ${pagina}`, async (t) => {
      const c = await entrar(t);
      ok(await desde(accion.DELETE, { ...pedido, pagina }));
      assert.equal(fila(c, "asistente_acciones", ID).estado, "descartada");
    });
  }
  await t.test("sin poder comprobar no se descarta", async (t) => {
    const c = await entrar(t, ACCIONES_SIN_RUBRO);
    const antes = c.foto();
    noSeComprueba(c, antes, await desde(accion.DELETE, { ...pedido, pagina: pantalla(MKT) }));
  });
});

test("deshacer un cambio confirmado", async (t) => {
  const hecho = (extra: OpcionesMemoria = {}) => conPropuesta({ tipo: "cambio_agente", estado: "ejecutada", payload: { agente_id: uid("a6", MKT), anterior: "Prompt viejo", nuevo: `Prompt ${MKT.marca}` } }, extra);
  const pedido = { ruta: `${RUTA}/deshacer`, params: { id: ID }, metodo: "POST" };
  await t.test("desde otro perfil se rechaza", async (t) => {
    const c = await entrar(t, await hecho());
    const antes = c.foto();
    seRechaza(c, antes, await desde(deshacer.POST, { ...pedido, pagina: pantalla(JUR) }));
  });
  await t.test("contraprueba: desde el dueño se deshace", async (t) => {
    const c = await entrar(t, await hecho());
    ok(await desde(deshacer.POST, { ...pedido, pagina: pantalla(MKT) }));
    assert.equal(fila(c, "ai_agents", uid("a6", MKT)).system_prompt, "Prompt viejo");
  });
  await t.test("sin poder comprobar no se deshace", async (t) => {
    const c = await entrar(t, await hecho(ACCIONES_SIN_RUBRO));
    const antes = c.foto();
    noSeComprueba(c, antes, await desde(deshacer.POST, { ...pedido, pagina: pantalla(MKT) }));
  });
});

test("cambiar el boceto de un plan", async (t) => {
  const payload = {
    perfil: MKT.perfil,
    area: MKT.area,
    archivo_nombre: `${MKT.marca}.xlsx`,
    nombre_base: `Base ${MKT.marca}`,
    partes: 1,
    campana: { nombre: `Plan ${MKT.marca}`, wasender_line_id: "l1", run_days: [1, 2, 3], daily_send_limit: 20, entrenamiento: true },
    lanzar: false,
    boceto: { filas: 1, utilizables: 1, telefonos_distintos: 1, elegibles: 1, detenidos: 0, ya_contactados: 0, desde: "2026-12-28", repetido: null, lineas: [{ id: "l1", nombre: `Línea ${MKT.marca}`, conectada: true, limite: 50 }] },
  };
  const armado = (extra: OpcionesMemoria = {}) => conPropuesta({ tipo: "plan_campanas", payload }, extra);
  const pedido = { ruta: `${RUTA}/plan`, params: { id: ID }, metodo: "PATCH", cuerpo: { ajustes: { nombre: "Nombre cambiado" } } };
  await t.test("desde otro perfil se rechaza", async (t) => {
    const c = await entrar(t, await armado());
    const antes = c.foto();
    seRechaza(c, antes, await desde(plan.PATCH, { ...pedido, pagina: pantalla(JUR) }));
  });
  await t.test("contraprueba: desde el dueño se cambia", async (t) => {
    const c = await entrar(t, await armado());
    ok(await desde(plan.PATCH, { ...pedido, pagina: pantalla(MKT) }));
    assert.equal(fila(c, "asistente_acciones", ID).payload.campana.nombre, "Nombre cambiado");
  });
  await t.test("sin poder comprobar no se cambia", async (t) => {
    const c = await entrar(t, await armado(ACCIONES_SIN_RUBRO));
    const antes = c.foto();
    noSeComprueba(c, antes, await desde(plan.PATCH, { ...pedido, pagina: pantalla(MKT) }));
  });
});

// ---------------------------------------------------------------------------
// Charlas
// ---------------------------------------------------------------------------

/** La charla general (los cuatro perfiles). */
const GENERAL = "000000e5-0000-4000-8000-000000000009";
const tarjeta = (r: Rubro) => ({ id: uid("e2", r), tipo: "pausar_campana", titulo: `Propuesta ${r.marca}`, resumen: `Resumen ${r.marca}`, estado: "propuesta" });
const mensaje = (...de: Rubro[]) => ({ rol: "asistente", texto: "Ver", propuestas: de.map(tarjeta), enlaces: [] });

/** Las dos charlas de laboratorio y la general. La de Jurídico y la general tienen una propuesta de cada uno. */
async function conCharlas(extra: OpcionesMemoria = {}) {
  const tablas = await datos();
  tablas.asistente_charlas.push({ id: GENERAL, ambito: "general", perfil: null, titulo: `Charla general ${MKT.marca}`, archivada_at: null, updated_at: new Date().toISOString() });
  tablas.asistente_charla_mensajes = [
    { id: 1, charla_id: uid("e1", JUR), ...mensaje(JUR, MKT) },
    { id: 2, charla_id: uid("e1", MKT), ...mensaje(MKT) },
    { id: 3, charla_id: GENERAL, ...mensaje(JUR, MKT) },
  ];
  const guardados: { p_perfil: string | null; p_mensajes: any[] }[] = [];
  const funciones = {
    asistente_charla_crear: (args: any) => (guardados.push(args), uid("e9", JUR)),
    asistente_charla_agregar: (args: any) => (guardados.push(args), true),
  };
  return { guardados, opciones: { ...extra, tablas: { ...tablas, ...extra.tablas }, funciones } as OpcionesMemoria };
}

async function abrir(t: TestContext, extra: OpcionesMemoria = {}) {
  const { guardados, opciones } = await conCharlas(extra);
  const c = await entrar(t, opciones);
  return { c, antes: c.foto(), guardados };
}

const laCharla = (id: string, perfil?: string) => ({ ruta: `/api/asistente/charlas/${id}${perfil ? `?perfil=${perfil}` : ""}`, params: { id } });
const propuestasDe = (r: Respuesta) => (JSON.parse(r.texto).mensajes as any[]).flatMap((m) => m.propuestas.map((p: any) => p.id));

test("charlas: la lista de otro perfil o la general no se piden desde la pantalla de un perfil", async (t) => {
  for (const [nombre, ruta] of [["la de otro perfil", "/api/asistente/charlas?perfil=marketing"], ["la general", "/api/asistente/charlas"]]) {
    await t.test(nombre, async (t) => {
      const { c, antes } = await abrir(t);
      seRechaza(c, antes, await desde(charlas.GET, { ruta, pagina: pantalla(JUR) }));
    });
  }
  for (const [nombre, ruta, pagina] of [
    ["la propia desde su pantalla", "/api/asistente/charlas?perfil=marketing", pantalla(MKT)],
    ["la general desde Jarvis", "/api/asistente/charlas", "/asistente"],
    ["la de un perfil desde el laboratorio general", "/api/asistente/charlas?perfil=marketing", "/laboratorio"],
  ]) {
    await t.test(`contraprueba: ${nombre}`, async (t) => {
      await abrir(t);
      const r = await desde(charlas.GET, { ruta, pagina });
      ok(r);
      assert.ok(r.texto.includes(MKT.marca));
    });
  }
});

test("charlas/[id] GET: la charla de otro perfil no se abre", async (t) => {
  for (const [nombre, id, perfil] of [
    ["diciendo el perfil propio", uid("e1", MKT), JUR.perfil],
    ["diciendo el perfil ajeno", uid("e1", MKT), MKT.perfil],
    ["sin decir perfil", uid("e1", MKT), undefined],
    ["la general", GENERAL, undefined],
    ["la general diciendo el perfil propio", GENERAL, JUR.perfil],
  ] as const) {
    await t.test(nombre, async (t) => {
      const { c, antes } = await abrir(t);
      seRechaza(c, antes, await desde(charla.GET, { ...laCharla(id, perfil), pagina: pantalla(JUR) }));
    });
  }
  await t.test("desde una pantalla general diciendo otro perfil", async (t) => {
    const { c, antes } = await abrir(t);
    seRechaza(c, antes, await desde(charla.GET, { ...laCharla(uid("e1", MKT), JUR.perfil), pagina: "/laboratorio" }));
  });
  await t.test("contraprueba: desde el dueño se abre", async (t) => {
    await abrir(t);
    const r = await desde(charla.GET, { ...laCharla(uid("e1", MKT), MKT.perfil), pagina: pantalla(MKT) });
    ok(r);
    assert.deepEqual(propuestasDe(r), [uid("e2", MKT)]);
  });
  await t.test("contraprueba: la general desde Jarvis trae las de todos", async (t) => {
    await abrir(t);
    const r = await desde(charla.GET, { ...laCharla(GENERAL), pagina: "/asistente" });
    ok(r);
    assert.deepEqual(propuestasDe(r), [uid("e2", JUR), uid("e2", MKT)]);
  });
  await t.test("sin poder leer de quién es la charla no se abre", async (t) => {
    const { c, antes } = await abrir(t, CHARLAS_SIN_PERFIL);
    noSeComprueba(c, antes, await desde(charla.GET, { ...laCharla(uid("e1", MKT), MKT.perfil), pagina: pantalla(MKT) }));
  });
});

test("charlas/[id] GET: una propuesta de otro perfil guardada en la charla propia no se muestra", async (t) => {
  for (const pagina of [pantalla(JUR), "/laboratorio"]) {
    await t.test(`desde ${pagina}`, async (t) => {
      await abrir(t);
      const r = await desde(charla.GET, { ...laCharla(uid("e1", JUR), JUR.perfil), pagina });
      ok(r);
      assert.deepEqual(propuestasDe(r), [uid("e2", JUR)]);
      assert.ok(!r.texto.includes(MKT.marca));
    });
  }
  await t.test("sin poder comprobar las propuestas no se muestra ninguna", async (t) => {
    const { c, antes } = await abrir(t, ACCIONES_SIN_RUBRO);
    noSeComprueba(c, antes, await desde(charla.GET, { ...laCharla(uid("e1", JUR), JUR.perfil), pagina: pantalla(JUR) }));
  });
});

/** Las dos formas de guardar: charla nueva y sumar a una que ya existe. */
const GUARDAR = [
  { nombre: "charla nueva", manejador: charlas.POST as any, pedido: (_r: Rubro) => ({ ruta: "/api/asistente/charlas", params: {} }) },
  { nombre: "sumar a una charla", manejador: charla.POST as any, pedido: (r: Rubro) => laCharla(uid("e1", r)) },
];

for (const { nombre, manejador, pedido } of GUARDAR) {
  test(`charlas POST, ${nombre}`, async (t) => {
    const cuerpo = (perfil: string, ...de: Rubro[]) => ({ perfil, mensajes: [mensaje(...de)] });
    const idsGuardados = (g: { p_mensajes: any[] }[]) => g.flatMap((x) => x.p_mensajes.flatMap((m: any) => m.propuestas.map((p: any) => p.id)));
    await t.test("la lista de otro perfil se rechaza", async (t) => {
      const { c, antes, guardados } = await abrir(t);
      // Sin propuestas: lo único que la frena es de qué lista se trata.
      seRechaza(c, antes, await desde(manejador, { ...pedido(MKT), cuerpo: cuerpo(MKT.perfil), pagina: pantalla(JUR) }));
      assert.equal(guardados.length, 0);
    });
    await t.test("una propuesta de otro perfil desde la pantalla de un perfil se rechaza", async (t) => {
      const { c, antes, guardados } = await abrir(t);
      seRechaza(c, antes, await desde(manejador, { ...pedido(JUR), cuerpo: cuerpo(JUR.perfil, JUR, MKT), pagina: pantalla(JUR) }));
      assert.equal(guardados.length, 0);
    });
    await t.test("desde el laboratorio general se guarda sin la propuesta de otro perfil", async (t) => {
      const { guardados } = await abrir(t);
      ok(await desde(manejador, { ...pedido(JUR), cuerpo: cuerpo(JUR.perfil, JUR, MKT), pagina: "/laboratorio" }));
      assert.deepEqual(idsGuardados(guardados), [uid("e2", JUR)]);
    });
    await t.test("contraprueba: el dueño guarda la suya", async (t) => {
      const { guardados } = await abrir(t);
      ok(await desde(manejador, { ...pedido(MKT), cuerpo: cuerpo(MKT.perfil, MKT), pagina: pantalla(MKT) }));
      assert.deepEqual(idsGuardados(guardados), [uid("e2", MKT)]);
    });
    await t.test("sin poder comprobar las propuestas no se guarda", async (t) => {
      const { c, antes, guardados } = await abrir(t, ACCIONES_SIN_RUBRO);
      noSeComprueba(c, antes, await desde(manejador, { ...pedido(JUR), cuerpo: cuerpo(JUR.perfil, JUR), pagina: pantalla(JUR) }));
      assert.equal(guardados.length, 0);
    });
  });
}

test("charlas/[id] POST: la charla de otro perfil no se toca diciendo el propio", async (t) => {
  for (const pagina of [pantalla(JUR), "/laboratorio"]) {
    await t.test(`desde ${pagina}`, async (t) => {
      const { c, antes, guardados } = await abrir(t);
      seRechaza(c, antes, await desde(charla.POST, { ...laCharla(uid("e1", MKT)), cuerpo: { perfil: JUR.perfil, mensajes: [mensaje(JUR)] }, pagina }));
      assert.equal(guardados.length, 0);
    });
  }
});

test("charlas/[id] POST: sin poder leer de quién es la charla no se guarda", async (t) => {
  const { c, antes, guardados } = await abrir(t, CHARLAS_SIN_PERFIL);
  noSeComprueba(c, antes, await desde(charla.POST, { ...laCharla(uid("e1", MKT)), cuerpo: { perfil: MKT.perfil, mensajes: [mensaje(MKT)] }, pagina: pantalla(MKT) }));
  assert.equal(guardados.length, 0);
});

test("charlas/[id] PATCH: quitar de la lista", async (t) => {
  const quitar = (id: string, perfil?: string) => ({ ...laCharla(id), metodo: "PATCH", cuerpo: { ...(perfil ? { perfil } : {}), archivar: true } });
  for (const [nombre, id, perfil] of [
    ["la de otro perfil", uid("e1", MKT), MKT.perfil],
    ["la de otro perfil diciendo el propio", uid("e1", MKT), JUR.perfil],
    ["la general", GENERAL, undefined],
  ] as const) {
    await t.test(`desde la pantalla de un perfil no se quita ${nombre}`, async (t) => {
      const { c, antes } = await abrir(t);
      seRechaza(c, antes, await desde(charla.PATCH, { ...quitar(id, perfil), pagina: pantalla(JUR) }));
    });
  }
  for (const [nombre, id, perfil, pagina] of [
    ["el dueño quita la suya", uid("e1", MKT), MKT.perfil, pantalla(MKT)],
    ["Jarvis quita la general", GENERAL, undefined, "/asistente"],
  ] as const) {
    await t.test(`contraprueba: ${nombre}`, async (t) => {
      const { c } = await abrir(t);
      ok(await desde(charla.PATCH, { ...quitar(id, perfil), pagina }));
      assert.ok(fila(c, "asistente_charlas", id).archivada_at);
    });
  }
});

// ---------------------------------------------------------------------------
// Pedirle algo al asistente
// ---------------------------------------------------------------------------

const pregunta = [{ rol: "usuario", texto: "¿Cómo viene el día?" }];
const conIA = { entorno: { GEMINI_API_KEY: "valor-de-prueba" }, externo: geminiDice("Respuesta inventada.") };

test("asistente POST: la pantalla de un perfil no le pide datos de otro", async (t) => {
  const pedido = { ruta: "/api/asistente", cuerpo: { perfil: MKT.perfil, mensajes: pregunta } };
  await t.test("se rechaza sin llamar a la IA", async (t) => {
    const c = await entrar(t, conIA);
    const antes = c.foto();
    seRechaza(c, antes, await desde(asistente.POST, { ...pedido, pagina: pantalla(JUR) }));
  });
  for (const [pagina, recordado] of [[pantalla(MKT), "juridico"], ["/claude", "juridico"]]) {
    await t.test(`contraprueba: desde ${pagina}`, async (t) => {
      const c = await entrar(t, conIA);
      ok(await desde(asistente.POST, { ...pedido, pagina, recordado }));
      assert.ok(c.base.externos().length > 0);
    });
  }
});

test("asistente/general POST: es de los cuatro, no se pide desde la pantalla de un perfil", async (t) => {
  const pedido = { ruta: "/api/asistente/general", cuerpo: { mensajes: pregunta } };
  await t.test("se rechaza sin llamar a la IA", async (t) => {
    const c = await entrar(t, conIA);
    const antes = c.foto();
    seRechaza(c, antes, await desde(general.POST, { ...pedido, pagina: pantalla(JUR) }));
  });
  for (const pagina of ["/asistente", "/cerebro", "/laboratorio"]) {
    await t.test(`contraprueba: desde ${pagina}`, async (t) => {
      const c = await entrar(t, conIA);
      ok(await desde(general.POST, { ...pedido, pagina, recordado: "juridico" }));
      assert.ok(c.base.externos().length > 0);
    });
  }
});

test("asistente/general/planes: desde un perfil solo se ven sus planes", async (t) => {
  const tablas = await datos();
  for (const f of tablas.asistente_acciones) f.tipo = "plan_campanas";
  const ruta = "/api/asistente/general/planes";
  const ids = (r: Respuesta) => (JSON.parse(r.texto).planes as any[]).map((p) => p.id).sort();
  for (const propio of [JUR, MKT]) {
    await t.test(`desde ${propio.perfil}`, async (t) => {
      await entrar(t, { tablas });
      const r = await desde(planes.GET, { ruta, pagina: pantalla(propio) });
      ok(r);
      assert.deepEqual(ids(r), [uid("e2", propio)]);
    });
  }
  await t.test("contraprueba: desde Jarvis se ven todos", async (t) => {
    await entrar(t, { tablas });
    const r = await desde(planes.GET, { ruta, pagina: "/asistente", recordado: "juridico" });
    ok(r);
    assert.deepEqual(ids(r), [uid("e2", JUR), uid("e2", MKT)]);
  });
});

test("confirmar en tandas: la siguiente sigue si sale como de la primera pantalla", async (t) => {
  const calendario = () => conPropuesta({ tipo: "publicaciones", estado: "ejecutando", payload: { piezas: [] } });
  const pedido = { ruta: RUTA, params: { id: ID }, cuerpo: {} };
  await t.test("si la segunda tanda sale con la pantalla nueva de otro perfil, se rechaza", async (t) => {
    const c = await entrar(t, await calendario());
    const antes = c.foto();
    seRechaza(c, antes, await desde(accion.POST, { ...pedido, pagina: "/panel/juridico" }));
  });
  await t.test("contraprueba: con la pantalla donde se confirmó, termina", async (t) => {
    const c = await entrar(t, await calendario());
    ok(await desde(accion.POST, { ...pedido, pagina: pantalla(MKT), recordado: "juridico" }));
    assert.equal(fila(c, "asistente_acciones", ID).estado, "ejecutada");
  });
});

const fuente = (ruta: string) => readFileSync(join(process.cwd(), "src/components", ruta), "utf8");

test("las tareas de varios pasos guardan la pantalla donde empezaron y la mandan en cada pedido", () => {
  // Archivo y cuántos pedidos tienen que salir como de esa pantalla.
  const casos: [string, number][] = [
    ["asistente/asistente-panel.tsx", 1],
    ["asistente/boceto-campanas.tsx", 1],
    ["asistente/chat-asistente-general.tsx", 2],
    ["bases/import-flow.tsx", 2],
    ["contactos/tabla-contactos.tsx", 1],
    ["jarvis/jv-confirmar.tsx", 1],
    ["marketing/cargar-presupuesto.tsx", 3],
    ["resumen/propuesta-en-lugar.tsx", 1],
  ];
  for (const [ruta, pedidos] of casos) {
    const codigo = fuente(ruta);
    assert.match(codigo, /const pagina = window\.location\.href;/, `${ruta} no guarda la pantalla`);
    assert.equal(codigo.split("referrer: pagina").length - 1, pedidos, `${ruta}: cambió cuántos pedidos mandan la pantalla`);
  }
});

test("los pedidos de una campaña dicen su perfil aunque el navegador no mande la página", () => {
  const casos: [string, RegExp][] = [
    ["campanas/campaign-controls.tsx", /preparacion\$\{perfil \? `\?perfil=/],
    ["campanas/campaign-live-modal.tsx", /status\$\{perfil \? `\?perfil=/],
    ["campanas/add-base-to-campaign.tsx", /campaigns\/plan\$\{perfil \? `\?perfil=/],
    ["campanas/add-base-to-campaign.tsx", /agregar-base\$\{perfil \? `\?perfil=/],
    ["campanas/recipient-review.tsx", /confirmar_incierto: confirm, perfil \}/],
    ["telefono/phone-campaign-flow.tsx", /preparacion\?perfil=\$\{perfil\}/],
  ];
  for (const [ruta, patron] of casos) assert.match(fuente(ruta), patron, ruta);
});

test("la pantalla de Jarvis junta los cuatro aunque la dirección traiga un perfil", async (t) => {
  const pagina = "/asistente?perfil=juridico";
  await t.test("la lista general de charlas se ve", async (t) => {
    await entrar(t, { tablas: await datos() });
    ok(await desde(charlas.GET, { ruta: "/api/asistente/charlas", pagina }));
  });
  await t.test("se confirma la propuesta de otro perfil que la pantalla muestra", async (t) => {
    const c = await entrar(t, await pausar());
    ok(await desde(accion.POST, { ruta: RUTA, params: { id: ID }, cuerpo: { confirmar_envio: true }, pagina }));
    assert.equal(fila(c, "campaigns", uid("b2", MKT)).status, "pausada");
  });
  await t.test("contraprueba: si el pedido dice otro perfil, se sigue rechazando", async (t) => {
    const c = await entrar(t, await pausar());
    const antes = c.foto();
    seRechaza(c, antes, await desde(accion.POST, { ruta: RUTA, params: { id: ID }, cuerpo: { confirmar_envio: true, perfil: "juridico" }, pagina }));
  });
});
