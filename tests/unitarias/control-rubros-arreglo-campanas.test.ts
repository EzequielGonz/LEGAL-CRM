/**
 * Cada rubro separado en las rutas de campañas y seguimiento (25/12). Por cada ruta y método: desde otro perfil
 * responde 403 sin mostrar, cambiar ni enviar nada; desde el dueño, anda. Datos inventados y red siempre falsa.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import * as campanas from "@/app/api/campaigns/route";
import * as campana from "@/app/api/campaigns/[id]/route";
import * as agregarBase from "@/app/api/campaigns/[id]/agregar-base/route";
import * as archivo from "@/app/api/campaigns/[id]/archivo/route";
import * as destinatario from "@/app/api/campaigns/[id]/destinatarios/[ccId]/route";
import * as lanzar from "@/app/api/campaigns/[id]/launch/route";
import * as pausar from "@/app/api/campaigns/[id]/pause/route";
import * as preparacion from "@/app/api/campaigns/[id]/preparacion/route";
import * as previa from "@/app/api/campaigns/[id]/previa/route";
import * as reintentar from "@/app/api/campaigns/[id]/reintentar-limitados/route";
import * as estado from "@/app/api/campaigns/[id]/status/route";
import * as importar from "@/app/api/campaigns/import/route";
import * as plan from "@/app/api/campaigns/plan/route";
import * as latido from "@/app/api/campaigns/tick/route";
import * as segConfig from "@/app/api/seguimiento/config/route";
import * as repesca from "@/app/api/seguimiento/repesca/route";
import * as tarea from "@/app/api/seguimiento/tareas/[id]/route";
import type { Fila, OpcionesMemoria } from "./soporte/base-memoria";
import { rechazoPorCosas } from "@/app/api/campaigns/control-de-perfil";
import { PANEL, conSesion, nadaDelOtro, type Contexto, type Perfil, type Respuesta } from "./soporte/separacion";
import { DE, PERFILES, marca, marcaDe, otrosPerfiles, tablasDeRubros } from "./soporte/rubros-rutas-envios";

/** Identificador inventado y estable: un tipo y el número del perfil. */
const uid = (tipo: string, d: Perfil) => `${tipo.padStart(8, "0")}-0000-4000-8000-00000000000${PERFILES.indexOf(d) + 1}`;
const canal = (d: Perfil) => uid("ca", d);
const base = (d: Perfil) => uid("ba", d);
const persona = (d: Perfil) => uid("c0", d);
const rol = (d: Perfil) => uid("a5", d);
const tareaDe = (d: Perfil) => uid("7a", d);
const AYER = "2026-10-05T12:00:00.000Z";

function tablas(): Record<string, Fila[]> {
  const t = tablasDeRubros();
  const por = <T>(f: (d: (typeof DE)[Perfil], i: number) => T) => PERFILES.map((p, i) => f(DE[p], i));
  Object.assign(t, {
    ops_change_log: [],
    change_log: [],
    opportunity_events: [],
    rubros: por((d) => ({ id: d.rubroId, slug: d.perfil, name: marca(d.perfil, "rubro"), followup_target_hours: 48, followup_enabled_since: AYER })),
    channels: por((d) => ({ id: canal(d.perfil), area: d.area, type: "whatsapp", label: marca(d.perfil, "canal") })),
    agent_roles: por((d) => ({ id: rol(d.perfil), rubro_id: d.rubroId, area: d.area, nombre: marca(d.perfil, "rol"), archived_at: null })),
    imported_bases: por((d) => ({ id: base(d.perfil), area: d.area, name: marca(d.perfil, "base"), archived_at: null, import_summary: {}, total_rows: 1, created_at: AYER })),
    imported_base_rows: por((d, i) => ({ id: uid("f0", d.perfil), base_id: base(d.perfil), contact_id: persona(d.perfil), row_number: 1, status: "creado", raw_data: { nombre: marca(d.perfil, "persona"), telefono: `549110000030${i}` } })),
    contacts: por((d, i) => ({ id: persona(d.perfil), rubro_id: d.rubroId, area: d.area, full_name: marca(d.perfil, "persona"), phone: `549110000030${i}`, qualification_data: {} })),
    followup_tasks: por((d) => ({ id: tareaDe(d.perfil), status: "pendiente", rubro_id: d.rubroId, contact_id: persona(d.perfil), scheduled_at: AYER, status_reason: marca(d.perfil, "tarea") })),
    opportunities: por((d) => ({ id: uid("0f", d.perfil), rubro_id: d.rubroId, area: d.area, contact_id: persona(d.perfil), followup_state: "caido", followup_exhausted_at: AYER, repesca_base_id: null, capture_state: "en_seguimiento", created_at: AYER })),
  });
  return t;
}

const entrar = (t: TestContext, extra: OpcionesMemoria = {}) =>
  conSesion(t, {
    tablas: tablas(),
    unicos: { system_settings: ["key"], contact_identities: ["area,channel_type,external_user_id"], campaign_contacts: ["campaign_id,contact_id"] },
    funciones: {
      campaign_review_action: (a, tb) => {
        const f = tb.campaign_contacts.find((x) => x.id === a.p_campaign_contact);
        if (f) f.status = "descartado_en_prueba";
        return "ok";
      },
      detained_contact_ids: () => [],
      detained_phones: () => [],
      contact_detention: () => [],
      contacts_last_outbound: () => [],
    },
    entorno: { WASENDER_PAT: "token-inventado", WASENDER_CLAVE_CIFRADO: "frase-inventada-de-solo-pruebas", CRON_SECRET: "secreto-inventado" },
    // Sin `externo`: cualquier salida a la red falla sola.
    ...extra,
  });

type Manejador = (req: any, ctx: any) => Response | Promise<Response>;

interface Llamada {
  manejador: Manejador;
  ruta: string;
  metodo?: string;
  params?: Record<string, string>;
  cuerpo?: Record<string, unknown>;
}

/** El pedido como llega al servidor: la sesión, la página de origen y lo que arma quien llama. */
async function pedir(pagina: string | null, l: Llamada, { recordado, encabezados = {} }: { recordado?: Perfil; encabezados?: Record<string, string> } = {}): Promise<Respuesta> {
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba-separacion" });
  const headers: Record<string, string> = {
    cookie: `${SESSION_COOKIE}=${token}${recordado ? `; perfil_activo=${recordado}` : ""}`,
    "content-type": "application/json",
    ...encabezados,
  };
  if (pagina) headers.referer = `${PANEL}${pagina}`;
  const url = new URL(l.ruta, PANEL);
  const metodo = l.metodo ?? (l.cuerpo ? "POST" : "GET");
  const request = new Request(url, { method: metodo, headers, body: l.cuerpo && metodo !== "GET" ? JSON.stringify(l.cuerpo) : undefined });
  Object.defineProperty(request, "nextUrl", { value: url });
  const params = l.params ?? {};
  const r = await l.manejador(request, { params: Object.assign(Promise.resolve(params), params) });
  return { status: r.status, texto: await r.text() };
}

const pantallaDe = (p: Perfil) => (p === "juridico" ? "/configuracion" : `/panel/${p}/configuracion`);
const fila = (c: Contexto, tabla: string, id: string) => c.base.filas(tabla).find((f) => f.id === id)!;
const ok = (r: Respuesta) => assert.equal(r.status, 200, r.texto.slice(0, 300));

function esDeOtroPerfil(c: Contexto, antes: Record<string, Fila[]>, r: Respuesta, dueno: Perfil) {
  assert.equal(r.status, 403, `tenía que responder 403 y respondió ${r.status}: ${r.texto.slice(0, 300)}`);
  assert.match(String(JSON.parse(r.texto).error), /de otro perfil/);
  nadaDelOtro(c, antes, r, [marcaDe(dueno)]);
}

const sobre = (manejador: Manejador, d: Perfil, sufijo = "", extra: Partial<Llamada> = {}): Llamada => ({
  manejador,
  ruta: `/api/campaigns/${DE[d].campana}${sufijo}`,
  params: { id: DE[d].campana },
  ...extra,
});

const NUEVA = (d: Perfil) => ({ name: "Campaña nueva", channel_id: canal(d), base_id: base(d) });
const FILAS = [{ telefono: "1155550009", nombre: "Alguien Inventado" }];

interface Caso {
  nombre: string;
  llamada: (d: Perfil) => Llamada;
  preparar?: (c: Contexto, d: Perfil) => void;
  anduvo: (c: Contexto, r: Respuesta, d: Perfil) => void;
  /** Las rutas que ya exigían el perfil responden 400 sin página de origen. */
  exigePerfil?: boolean;
}

const CASOS: Caso[] = [
  {
    nombre: "campaigns POST",
    llamada: (d) => ({ manejador: campanas.POST, ruta: "/api/campaigns", cuerpo: NUEVA(d) }),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(JSON.parse(r.texto).destinatarios.elegibles, 1);
      assert.equal(c.base.filas("campaigns").filter((x) => x.name === "Campaña nueva" && x.area === DE[d].area).length, 1);
    },
  },
  {
    nombre: "campaigns/[id] PATCH",
    llamada: (d) => sobre(campana.PATCH, d, "", { metodo: "PATCH", cuerpo: { daily_send_limit: 7 } }),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "campaigns", DE[d].campana).daily_send_limit, 7);
    },
    exigePerfil: true,
  },
  {
    nombre: "campaigns/[id] DELETE",
    llamada: (d) => sobre(campana.DELETE, d, "", { metodo: "DELETE" }),
    anduvo: (c, r, d) => {
      ok(r);
      assert.ok(fila(c, "campaigns", DE[d].campana).archived_at);
    },
    exigePerfil: true,
  },
  {
    nombre: "campaigns/[id]/agregar-base POST",
    llamada: (d) => sobre(agregarBase.POST, d, "/agregar-base", { cuerpo: { base_id: base(d) } }),
    anduvo: (_c, r) => {
      ok(r);
      assert.equal(JSON.parse(r.texto).agregados, 1);
    },
  },
  {
    nombre: "campaigns/[id]/archivo POST",
    llamada: (d) => sobre(archivo.POST, d, "/archivo", { cuerpo: { accion: "archivar" } }),
    anduvo: (c, r, d) => {
      ok(r);
      assert.ok(fila(c, "campaigns", DE[d].campana).archived_at);
    },
    exigePerfil: true,
  },
  {
    nombre: "campaigns/[id]/destinatarios/[ccId] POST descartar",
    llamada: (d) => ({
      manejador: destinatario.POST,
      ruta: `/api/campaigns/${DE[d].campana}/destinatarios/${DE[d].destinatario}`,
      params: { id: DE[d].campana, ccId: DE[d].destinatario },
      cuerpo: { accion: "descartar" },
    }),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "campaign_contacts", DE[d].destinatario).status, "descartado_en_prueba");
    },
  },
  {
    nombre: "campaigns/[id]/destinatarios/[ccId] POST reintentar",
    llamada: (d) => ({
      manejador: destinatario.POST,
      ruta: `/api/campaigns/${DE[d].campana}/destinatarios/${DE[d].destinatario}`,
      params: { id: DE[d].campana, ccId: DE[d].destinatario },
      cuerpo: { accion: "reintentar", confirmar_incierto: true },
    }),
    anduvo: (_c, r) => ok(r),
  },
  {
    nombre: "campaigns/[id]/launch POST",
    llamada: (d) => sobre(lanzar.POST, d, "/launch", { metodo: "POST" }),
    // Sin las claves de Meta no llega a salir: responde qué falta, que ya es haber pasado el control.
    anduvo: (_c, r) => {
      assert.equal(r.status, 409, r.texto);
      assert.ok(JSON.parse(r.texto).faltantes?.length);
    },
    exigePerfil: true,
  },
  {
    nombre: "campaigns/[id]/pause POST",
    llamada: (d) => sobre(pausar.POST, d, "/pause", { cuerpo: { motivo: "prueba" } }),
    preparar: (c, d) => void (fila(c, "campaigns", DE[d].campana).status = "en_curso"),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "campaigns", DE[d].campana).status, "pausada");
    },
    exigePerfil: true,
  },
  {
    nombre: "campaigns/[id]/preparacion GET",
    llamada: (d) => sobre(preparacion.GET, d, "/preparacion"),
    anduvo: (_c, r) => {
      ok(r);
      assert.ok(Array.isArray(JSON.parse(r.texto).missing));
    },
  },
  {
    nombre: "campaigns/[id]/previa GET",
    llamada: (d) => sobre(previa.GET, d, "/previa?motivo=sale"),
    anduvo: (_c, r) => ok(r),
    exigePerfil: true,
  },
  {
    nombre: "campaigns/[id]/reintentar-limitados POST",
    llamada: (d) => sobre(reintentar.POST, d, "/reintentar-limitados", { metodo: "POST" }),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "campaign_contacts", DE[d].destinatario).status, "pendiente");
    },
    exigePerfil: true,
  },
  {
    nombre: "campaigns/[id]/status GET",
    llamada: (d) => sobre(estado.GET, d, "/status"),
    anduvo: (_c, r) => ok(r),
  },
  {
    nombre: "campaigns/import POST",
    llamada: (d) => ({ manejador: importar.POST, ruta: "/api/campaigns/import", cuerpo: { campaign_id: DE[d].campana, rows: FILAS } }),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(c.base.filas("imported_bases").filter((b) => b.area === DE[d].area).length, 2);
    },
  },
  {
    nombre: "campaigns/plan POST",
    llamada: (d) => ({ manejador: plan.POST, ruta: "/api/campaigns/plan", cuerpo: { base_id: base(d), campaign_id: DE[d].campana } }),
    anduvo: (_c, r, d) => {
      ok(r);
      assert.ok(r.texto.includes(marca(d, "base")));
    },
  },
  {
    nombre: "seguimiento/config POST",
    llamada: (d) => ({ manejador: segConfig.POST, ruta: "/api/seguimiento/config", cuerpo: { rubro_id: DE[d].rubroId, target_hours: 72 } }),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "rubros", DE[d].rubroId).followup_target_hours, 72);
    },
  },
  {
    nombre: "seguimiento/repesca POST",
    llamada: (d) => ({ manejador: repesca.POST, ruta: "/api/seguimiento/repesca", cuerpo: { rubro_id: DE[d].rubroId } }),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(c.base.filas("imported_bases").filter((b) => b.area === DE[d].area).length, 2);
    },
  },
  {
    nombre: "seguimiento/tareas/[id] PATCH",
    llamada: (d) => ({ manejador: tarea.PATCH, ruta: `/api/seguimiento/tareas/${tareaDe(d)}`, params: { id: tareaDe(d) }, metodo: "PATCH", cuerpo: { action: "descartar" } }),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "followup_tasks", tareaDe(d)).status, "cancelada");
    },
  },
];

const caso = (nombre: string) => CASOS.find((x) => x.nombre === nombre)!;

async function listo(t: TestContext, k: Caso, d: Perfil) {
  const c = await entrar(t);
  k.preparar?.(c, d);
  return c;
}

for (const k of CASOS) {
  test(`${k.nombre}: cada perfil solo toca lo suyo`, async (t) => {
    for (const dueno of PERFILES) {
      for (const otro of otrosPerfiles(dueno)) {
        await t.test(`de ${dueno}, pedido desde ${otro}: 403`, async (t) => {
          const c = await listo(t, k, dueno);
          const antes = c.foto();
          esDeOtroPerfil(c, antes, await pedir(pantallaDe(otro), k.llamada(dueno)), dueno);
        });
      }
      await t.test(`de ${dueno}, desde su pantalla: anda`, async (t) => {
        const c = await listo(t, k, dueno);
        k.anduvo(c, await pedir(pantallaDe(dueno), k.llamada(dueno)), dueno);
      });
      if (!k.exigePerfil) {
        await t.test(`de ${dueno}, sin página de origen: sigue igual`, async (t) => {
          const c = await listo(t, k, dueno);
          k.anduvo(c, await pedir(null, k.llamada(dueno)), dueno);
        });
      }
    }
    // Dos pestañas: manda la página, no el último perfil recordado.
    await t.test("con otro perfil recordado, manda la página", async (t) => {
      const c = await listo(t, k, "marketing");
      k.anduvo(c, await pedir(pantallaDe("marketing"), k.llamada("marketing"), { recordado: "juridico" }), "marketing");
    });
    await t.test("con ?perfil= de otro: 403", async (t) => {
      const c = await listo(t, k, "agencia_0km");
      const antes = c.foto();
      const l = k.llamada("agencia_0km");
      const ruta = `${l.ruta}${l.ruta.includes("?") ? "&" : "?"}perfil=marketing`;
      esDeOtroPerfil(c, antes, await pedir(pantallaDe("marketing"), { ...l, ruta }), "agencia_0km");
    });
  });
}

/** Sobre lo propio tampoco se engancha nada de otro perfil. */
const MEZCLAS: [string, (propio: Perfil, otro: Perfil) => Llamada][] = [
  ["campaigns POST con el canal de otro", (_p, o) => ({ manejador: campanas.POST, ruta: "/api/campaigns", cuerpo: { name: "Campaña nueva", channel_id: canal(o) } })],
  ["campaigns POST con la base de otro", (p, o) => ({ manejador: campanas.POST, ruta: "/api/campaigns", cuerpo: { ...NUEVA(p), base_id: base(o) } })],
  [
    "campaigns POST con la base de origen de otro",
    (p, o) => ({ manejador: campanas.POST, ruta: "/api/campaigns", cuerpo: { name: "Campaña nueva", channel_id: canal(p), contact_ids: [persona(o)], origen_base_id: base(o) } }),
  ],
  ["campaigns POST con la línea de otro", (p, o) => ({ manejador: campanas.POST, ruta: "/api/campaigns", cuerpo: { ...NUEVA(p), line_id: DE[o].lineaMeta } })],
  ["campaigns POST con el rol de otro", (p, o) => ({ manejador: campanas.POST, ruta: "/api/campaigns", cuerpo: { ...NUEVA(p), agent_role_id: rol(o) } })],
  [
    "campaigns POST con la línea de Wasender de otro",
    (p, o) => ({ manejador: campanas.POST, ruta: "/api/campaigns", cuerpo: { ...NUEVA(p), proveedor: "wasender", wasender_line_id: DE[o].lineaWa, wasender_rotar_inicio: true } }),
  ],
  [
    "campaigns POST con la plantilla de Wasender de otro",
    (p, o) => ({ manejador: campanas.POST, ruta: "/api/campaigns", cuerpo: { ...NUEVA(p), proveedor: "wasender", wasender_line_id: DE[p].lineaWa, wasender_plantilla_id: DE[o].plantillaWa } }),
  ],
  ["agregar-base con la campaña de otro", (p, o) => sobre(agregarBase.POST, o, "/agregar-base", { cuerpo: { base_id: base(p) } })],
  ["agregar-base con la base de otro", (p, o) => sobre(agregarBase.POST, p, "/agregar-base", { cuerpo: { base_id: base(o) } })],
  ["plan con la base de otro", (p, o) => ({ manejador: plan.POST, ruta: "/api/campaigns/plan", cuerpo: { base_id: base(o) } })],
  ["plan con la base de otro, en una lista", (p, o) => ({ manejador: plan.POST, ruta: "/api/campaigns/plan", cuerpo: { base_id: [base(o)], channel_id: canal(p) } })],
  ["plan con la campaña de otro", (p, o) => ({ manejador: plan.POST, ruta: "/api/campaigns/plan", cuerpo: { base_id: base(p), campaign_id: DE[o].campana } })],
  [
    "plan con el canal de otro",
    (p, o) => ({ manejador: plan.POST, ruta: "/api/campaigns/plan", cuerpo: { contact_ids: [persona(o)], origen_base_id: base(p), channel_id: canal(o) } }),
  ],
  [
    "plan con la base de origen de otro",
    (p, o) => ({ manejador: plan.POST, ruta: "/api/campaigns/plan", cuerpo: { contact_ids: [persona(o)], origen_base_id: base(o), channel_id: canal(p) } }),
  ],
];

for (const [nombre, llamada] of MEZCLAS) {
  test(`${nombre}: 403`, async (t) => {
    for (const [propio, otro] of [["marketing", "juridico"], ["agencia_0km", "coberturas_medicas"]] as const) {
      await t.test(`desde ${propio}, algo de ${otro}`, async (t) => {
        const c = await entrar(t);
        const antes = c.foto();
        esDeOtroPerfil(c, antes, await pedir(pantallaDe(propio), llamada(propio, otro)), otro);
      });
    }
  });
}

test("seguimiento/config: apagar el de otro perfil no llega ni a pedir el código", async (t) => {
  const c = await entrar(t);
  const antes = c.foto();
  const l: Llamada = { manejador: segConfig.POST, ruta: "/api/seguimiento/config", cuerpo: { rubro_id: DE.agencia_0km.rubroId, enabled: false } };
  esDeOtroPerfil(c, antes, await pedir(pantallaDe("marketing"), l), "agencia_0km");
});

test("seguimiento: el identificador de perfil escrito de otra forma no se acepta", async (t) => {
  // Mismos dígitos, con los guiones corridos.
  const rubro_id = "2222-2222-2222-2222-2222222222222222";
  assert.equal(rubro_id.length, 36);
  for (const [nombre, manejador, cuerpo] of [["config", segConfig.POST, { rubro_id, target_hours: 72 }], ["repesca", repesca.POST, { rubro_id }]] as const) {
    await t.test(nombre, async (t) => {
      const c = await entrar(t);
      const antes = c.foto();
      const r = await pedir(pantallaDe("marketing"), { manejador, ruta: `/api/seguimiento/${nombre}`, cuerpo });
      assert.equal(r.status, 400, r.texto);
      nadaDelOtro(c, antes, r, [marcaDe("agencia_0km")]);
    });
  }
});

test("desde el teléfono de otro perfil: 403", async (t) => {
  for (const nombre of ["campaigns POST", "campaigns/[id]/preparacion GET", "campaigns/[id]/agregar-base POST"]) {
    await t.test(nombre, async (t) => {
      const c = await entrar(t);
      const antes = c.foto();
      esDeOtroPerfil(c, antes, await pedir("/telefono/marketing/campana", caso(nombre).llamada("juridico")), "juridico");
    });
  }
});

/** El asistente llama desde el servidor con la cookie de quien confirma y dice el perfil del plan en `referer`. */
test("el asistente crea y suma para el perfil del plan aunque haya otro recordado", async (t) => {
  for (const nombre of ["campaigns POST", "campaigns/[id]/agregar-base POST"]) {
    await t.test(nombre, async (t) => {
      const c = await entrar(t);
      const k = caso(nombre);
      k.anduvo(c, await pedir("/panel/marketing", k.llamada("marketing"), { recordado: "juridico", encabezados: { "x-origen-asistente": "1" } }), "marketing");
    });
  }
});

/** La base contesta todo menos la columna que dice de qué perfil es la cosa. */
const SIN_DUENO: [string, string, string[]][] = [
  ["campaigns POST", "channels", ["id", "type", "label"]],
  ["campaigns/[id]/agregar-base POST", "campaigns", ["id", "name", "status", "archived_at"]],
  ["campaigns/[id]/destinatarios/[ccId] POST descartar", "campaigns", ["id", "name", "status"]],
  ["campaigns/[id]/preparacion GET", "campaigns", ["id", "name", "status"]],
  ["campaigns/[id]/status GET", "campaigns", ["id", "name", "status"]],
  ["campaigns/import POST", "campaigns", ["id", "name", "status", "archived_at"]],
  ["campaigns/plan POST", "campaigns", ["id", "name", "status", "archived_at"]],
  ["seguimiento/tareas/[id] PATCH", "followup_tasks", ["id", "status", "status_reason", "contact_id"]],
];

for (const [nombre, tabla, columnas] of SIN_DUENO) {
  test(`${nombre}: si no se puede comprobar de qué perfil es, 500 y no se sigue`, async (t) => {
    const c = await entrar(t, { esquema: { [tabla]: { columnas } } });
    t.mock.method(console, "error", () => {});
    const antes = c.foto();
    const r = await pedir(pantallaDe("marketing"), caso(nombre).llamada("marketing"));
    assert.equal(r.status, 500, r.texto);
    assert.deepEqual(c.base.tablas, antes);
    assert.equal(c.base.externos().length, 0);
  });
}

test("campaigns POST: con la base vacía se comprueba igual de dónde salen los contactos elegidos", async (t) => {
  const c = await entrar(t);
  const antes = c.foto();
  const cuerpo = { ...NUEVA("marketing"), base_id: "", contact_ids: [persona("marketing")], origen_base_id: base("juridico") };
  const r = await pedir(pantallaDe("marketing"), { ...caso("campaigns POST").llamada("marketing"), cuerpo });
  assert.equal(r.status, 403, r.texto);
  assert.deepEqual(c.base.tablas, antes);
});

test("control de campañas: un identificador que la base no reconoce no es un 500, y sin perfil no se lee nada", async (t) => {
  const columnas = ["id", "label"];
  const c = await entrar(t, { esquema: { channels: { columnas: [...columnas, "area"], enumerados: { id: [canal("marketing")] } } } });
  const desdeMarketing = new Request(`${PANEL}/api/campaigns`, { headers: { referer: `${PANEL}/panel/marketing` } });
  assert.equal(await rechazoPorCosas(desdeMarketing, [["channels", "no-es-un-id"]]), null);
  // Sin página ni perfil no hay contra qué comparar: ni se consulta.
  const antes = c.base.pedidos.length;
  assert.equal(await rechazoPorCosas(new Request(`${PANEL}/api/campaigns`), [["channels", canal("juridico")]]), null);
  assert.equal(c.base.pedidos.length, antes);
});

test("campaigns/tick: sin el secreto de las tareas programadas no corre nada", async (t) => {
  for (const [metodo, manejador] of [["GET", latido.GET], ["POST", latido.POST]] as const) {
    await t.test(metodo, async (t) => {
      const c = await entrar(t);
      const antes = c.foto();
      const r = await pedir(pantallaDe("marketing"), { manejador, ruta: "/api/campaigns/tick", metodo });
      assert.equal(r.status, 401, r.texto);
      assert.deepEqual(c.base.tablas, antes);
    });
  }
});
