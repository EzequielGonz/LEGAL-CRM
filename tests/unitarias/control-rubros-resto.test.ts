/**
 * Control de separación de rubros por ruta (25/12): nada de un perfil se ve, se abre ni se cambia desde otro.
 * Rutas de agentes, contenido, redes, Cerebro, asistente, Jarvis y laboratorio.
 *
 * Cada control de rechazo lleva su contraprueba: el mismo pedido desde el perfil dueño pasa. Los listados se
 * miran desde los dos perfiles: se ve lo propio y no lo del otro. Base falsa y red falsa; datos inventados.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test, { type TestContext } from "node:test";
import * as asignaciones from "@/app/api/agentes/asignaciones/route";
import * as biblioteca from "@/app/api/agentes/biblioteca/route";
import * as comparar from "@/app/api/agentes/comparar/route";
import * as conocimientoBot from "@/app/api/agentes/conocimiento/route";
import * as corpus from "@/app/api/agentes/corpus/route";
import * as crear from "@/app/api/agentes/crear/route";
import * as entrenamiento from "@/app/api/agentes/entrenamiento/route";
import * as evaluacion from "@/app/api/agentes/evaluacion/route";
import * as evaluacionReal from "@/app/api/agentes/evaluacion-real/route";
import * as ficha from "@/app/api/agentes/ficha/route";
import * as informes from "@/app/api/agentes/informes/route";
import * as aplicarInforme from "@/app/api/agentes/informes/[id]/aplicar/route";
import * as modelo from "@/app/api/agentes/modelo/route";
import * as pedidos from "@/app/api/agentes/pedidos/route";
import * as probarReal from "@/app/api/agentes/probar-real/route";
import * as publicar from "@/app/api/agentes/publicar/route";
import * as resumen from "@/app/api/agentes/resumen/route";
import * as contenido from "@/app/api/contenido/route";
import * as auditoria from "@/app/api/contenido/auditoria/route";
import * as brief from "@/app/api/contenido/brief/route";
import * as pieza from "@/app/api/contenido/pieza/route";
import * as piezas from "@/app/api/contenido/piezas/route";
import * as politicaContenido from "@/app/api/contenido/politica/route";
import * as accesos from "@/app/api/redes/accesos/route";
import * as conexion from "@/app/api/redes/conexion/route";
import * as facebook from "@/app/api/redes/facebook/route";
import * as instagram from "@/app/api/redes/instagram-enlace/route";
import * as publicidad from "@/app/api/redes/publicidad/route";
import * as whatsapp from "@/app/api/redes/whatsapp/route";
import * as searchConsole from "@/app/api/seo/search-console/conectar/route";
import * as asistente from "@/app/api/asistente/route";
import * as charlas from "@/app/api/asistente/charlas/route";
import * as bandeja from "@/app/api/bandeja-claude/route";
import * as tarea from "@/app/api/bandeja-claude/[id]/route";
import * as arreglar from "@/app/api/cerebro/arreglar/route";
import * as central from "@/app/api/cerebro/central/route";
import * as pendientes from "@/app/api/cerebro/pendientes/route";
import * as preguntar from "@/app/api/cerebro/preguntar/route";
import * as jarvisMensaje from "@/app/api/jarvis/mensaje/route";
import * as jarvisParte from "@/app/api/jarvis/parte/route";
import * as jarvisTablero from "@/app/api/jarvis/tablero/route";
import * as historial from "@/app/api/laboratorio/historial/route";
import * as simular from "@/app/api/laboratorio/simular/route";
import * as conocimientoVersiones from "@/app/api/perfiles/conocimiento/route";
import * as laboratorio from "@/app/api/perfiles/laboratorio/route";
import * as roles from "@/app/api/agentes/roles/route";
import * as simulador from "@/app/api/agentes/simulador/route";
import { CASOS } from "@/lib/agentes/casos";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { olvidarCifras } from "@/lib/cifras/memoria";
import { limpiarCacheConocimiento } from "@/lib/conocimiento/servicio";
import { claveInstagramEnlace } from "@/lib/redes/instagram-enlace";
import { verificarEstado } from "@/lib/seo/search-console";
import { nadaDelOtro, pedirDesde, rechazado, type Contexto, type Pedir, type Respuesta } from "./soporte/separacion";
import {
  AMBOS,
  CUBIERTAS,
  JUR,
  MKT,
  PIN,
  entrar,
  enviadoALaIA,
  geminiDice,
  geminiUsa,
  intacto,
  loDe,
  pedirFormulario,
  soloLoPropio,
  GENERALES,
  datos,
  pestana,
  tablasDeLaboratorio,
  uid,
  versionDe,
  type Rubro,
} from "./soporte/rubros-rutas-resto";

type Manejador = Parameters<Contexto["pedir"]>[0];

/** Listado: desde cada perfil se ve lo suyo y nada del otro. */
async function listado(t: TestContext, manejador: Manejador, ruta: string, extra: Partial<Pedir> = {}) {
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil} solo lo propio`, async (t) => {
      const c = await entrar(t);
      soloLoPropio(await c.pedir(manejador, { ruta, perfil: propio.perfil, ...extra }), propio, ajeno);
    });
  }
}

type Rechazo = [status: number, mensaje: RegExp];

/** Pedido sobre algo de Marketing: desde Jurídico se rechaza sin tocar nada; desde Marketing pasa. */
async function cruzado(
  t: TestContext,
  [status, mensaje]: Rechazo,
  manejador: Manejador,
  pedido: (r: Rubro) => Omit<Pedir, "perfil">,
  pasa: (c: Contexto, r: Respuesta, antes: ReturnType<Contexto["foto"]>) => void | Promise<void>,
  opciones: Parameters<typeof entrar>[1] = {},
) {
  await t.test("desde otro perfil se rechaza", async (t) => {
    const c = await entrar(t, opciones);
    const antes = c.foto();
    const r = await c.pedir(manejador, { ...pedido(MKT), perfil: JUR.perfil });
    // La constancia del PIN (quién lo puso y desde dónde) se anota antes de mirar el recurso: no es un cambio de rubro.
    antes.access_events = structuredClone(c.base.tablas.access_events);
    rechazado(c, antes, r, [MKT.marca], status, mensaje);
  });
  await t.test("contraprueba: desde el perfil dueño pasa", async (t) => {
    const c = await entrar(t, opciones);
    const antes = c.foto();
    const r = await c.pedir(manejador, { ...pedido(MKT), perfil: MKT.perfil });
    await pasa(c, r, antes);
  });
}

const ok = (r: Respuesta) => assert.ok(r.status >= 200 && r.status < 300, `respondió ${r.status}: ${r.texto.slice(0, 300)}`);
const fila = (c: Contexto, tabla: string, id: string) => c.base.filas(tabla).find((f) => f.id === id)!;
const bot = (r: Rubro) => `bot_${r.marca.toLowerCase()}`;
const conIA = { entorno: { GEMINI_API_KEY: "valor-de-prueba" }, externo: geminiDice("Respuesta inventada.") };

test("las rutas cubiertas no se repiten y existen", () => {
  assert.equal(new Set(CUBIERTAS).size, CUBIERTAS.length, "una ruta no puede estar dos veces");
  for (const r of CUBIERTAS) {
    assert.ok(existsSync(new URL(`../../src/app/api/${r}/route.ts`, import.meta.url)), `no existe ${r}`);
  }
});

// ---------------------------------------------------------------------------
// Agentes
// ---------------------------------------------------------------------------

test("agentes/asignaciones", async (t) => {
  const ruta = "/api/agentes/asignaciones";
  await listado(t, asignaciones.GET, ruta);
  const asignar = (area: Rubro, deQuien: Rubro) => ({ ruta, cuerpo: { area: area.area, clave: bot(deQuien), version: 1, estado: "pausada", pin: PIN } });
  const casos: [string, Rubro, Rubro, RegExp][] = [
    ["un bot de otro perfil en un área propia", JUR, MKT, /otro perfil o es la base común/],
    ["un bot propio en un área de otro perfil", MKT, JUR, /área no es de este perfil/],
  ];
  for (const [nombre, area, deQuien, mensaje] of casos) {
    await t.test(nombre, async (t) => {
      const c = await entrar(t);
      const antes = c.foto();
      const r = await c.pedir(asignaciones.POST, { ...asignar(area, deQuien), perfil: JUR.perfil });
      antes.access_events = structuredClone(c.base.tablas.access_events);
      rechazado(c, antes, r, [MKT.marca], 403, mensaje);
    });
  }
  for (const [propio] of AMBOS) {
    await t.test(`contraprueba: ${propio.perfil} asigna su bot en su área`, async (t) => {
      const c = await entrar(t);
      ok(await c.pedir(asignaciones.POST, { ...asignar(propio, propio), perfil: propio.perfil }));
      assert.equal(fila(c, "agent_assignments", uid("a3", propio)).estado, "pausada");
    });
  }
});

test("agentes/evaluacion-real: un bot de otro perfil no se evalúa", async (t) => {
  const c = await entrar(t, conIA);
  const antes = c.foto();
  const r = await c.pedir(evaluacionReal.POST, { ruta: "/api/agentes/evaluacion-real", perfil: JUR.perfil, cuerpo: { clave: bot(MKT), version: 1, confirmado: true } });
  nadaDelOtro(c, antes, r, [MKT.marca]);
});

test("agentes/biblioteca", async (t) => {
  const ruta = "/api/agentes/biblioteca";
  await listado(t, biblioteca.GET, ruta);
  await cruzado(
    t,
    [403, /otro perfil o es la base común/],
    biblioteca.PATCH,
    (r) => ({ ruta, metodo: "PATCH", cuerpo: { clave: bot(r), cambios: { objetivo: "Objetivo nuevo" }, pin: PIN } }),
    (c, r) => {
      ok(r);
      assert.equal(fila(c, "agent_library", uid("a1", MKT)).objetivo, "Objetivo nuevo");
    },
  );
});

test("agentes/comparar: confirmar una comparación", async (t) => {
  const ruta = "/api/agentes/comparar";
  await cruzado(
    t,
    [403, /comparación es de otro perfil/],
    comparar.POST,
    (r) => ({ ruta, cuerpo: { accion: "decidir", id: uid("c3", r) } }),
    (c, r) => {
      ok(r);
      assert.notEqual(fila(c, "model_comparisons", uid("c3", MKT)).decision, "sin_decidir");
    },
  );
});

test("agentes/comparar: correr con un bot de la biblioteca", async (t) => {
  const ruta = "/api/agentes/comparar";
  const cuerpo = { a: { tipo: "hoy" }, b: { tipo: "biblioteca", clave: bot(MKT), version: 1 }, preguntas: ["¿Me pasan información?"] };
  await t.test("desde otro perfil se rechaza", async (t) => {
    const c = await entrar(t, conIA);
    const antes = loDe(c.foto(), MKT);
    const r = await c.pedir(comparar.POST, { ruta, perfil: JUR.perfil, cuerpo });
    assert.equal(r.status, 403, r.texto);
    assert.match(JSON.parse(r.texto).error, /bot es de otro perfil/);
    assert.ok(!r.texto.includes(MKT.marca));
    assert.deepEqual(loDe(c.base.tablas, MKT), antes);
    assert.ok(!enviadoALaIA(c).includes(MKT.marca), "no se le manda a la IA nada del otro perfil");
  });
  await t.test("contraprueba: desde el perfil dueño corre", async (t) => {
    const c = await entrar(t, conIA);
    const r = await c.pedir(comparar.POST, { ruta, perfil: MKT.perfil, cuerpo });
    ok(r);
    assert.ok(enviadoALaIA(c).includes(MKT.marca));
    assert.ok(!enviadoALaIA(c).includes(JUR.marca));
  });
});

test("agentes/conocimiento: la ficha queda en el bot del perfil que la pide", async (t) => {
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil}`, async (t) => {
      const c = await entrar(t);
      const antes = c.foto();
      const r = await c.pedir(conocimientoBot.POST, { ruta: "/api/agentes/conocimiento", perfil: propio.perfil, cuerpo: { titulo: "Horario de atención", contenido: "Se atiende de lunes a viernes por la mañana.", disparadores: ["horario", "atienden"] } });
      ok(r);
      assert.deepEqual(
        c.base.filas("bot_knowledge_items").map((f) => f.rubro),
        [propio.perfil],
      );
      intacto(c, antes, ajeno);
    });
  }
});

test("agentes/corpus", async (t) => {
  const ruta = "/api/agentes/corpus";
  await listado(t, corpus.GET, ruta);
  await cruzado(
    t,
    [404, /no existe en este perfil/],
    corpus.PATCH,
    (r) => ({ ruta, metodo: "PATCH", cuerpo: { id: uid("c6", r), revision: "aprobado" } }),
    (c, r) => {
      ok(r);
      assert.equal(fila(c, "training_cases", uid("c6", MKT)).revision, "aprobado");
    },
  );
});

test("agentes/crear", async (t) => {
  const ruta = "/api/agentes/crear";
  await cruzado(
    t,
    [403, /Solo se copia de la base común o de un bot de este perfil/],
    crear.POST,
    (r) => ({ ruta, cuerpo: { clave: "copia_nueva", nombre: "Copia nueva", desde: bot(r), pin: PIN } }),
    (c, r) => {
      ok(r);
      assert.equal(c.base.filas("agent_library").find((f) => f.clave === "copia_nueva")?.rubro_id, MKT.id);
    },
  );
  await t.test("no se crea un bot con el rubro de otro perfil", async (t) => {
    const c = await entrar(t);
    const antes = c.foto();
    const r = await c.pedir(crear.POST, { ruta, perfil: JUR.perfil, cuerpo: { clave: "copia_nueva", nombre: "Copia nueva", rubroId: MKT.id, pin: PIN } });
    rechazado(c, antes, r, [MKT.marca], 403, /No se cruzan perfiles/);
  });
});

test("agentes/entrenamiento", async (t) => {
  const ruta = "/api/agentes/entrenamiento";
  await listado(t, entrenamiento.GET, ruta);
  for (const accion of ["descartar", "aprobar"] as const) {
    await t.test(accion, async (t) => {
      await cruzado(
        t,
        [403, /propuesta es de otro perfil/],
        entrenamiento.POST,
        (r) => ({ ruta, cuerpo: { accion, id: uid("c4", r), pin: PIN } }),
        (c, r) => {
          ok(r);
          assert.equal(fila(c, "bot_entrenamiento_semanal", uid("c4", MKT)).estado, accion === "aprobar" ? "aprobada" : "descartada");
        },
      );
    });
  }
});

test("agentes/evaluacion", async (t) => {
  const ruta = "/api/agentes/evaluacion";
  await listado(t, evaluacion.GET, ruta);
  await cruzado(
    t,
    [403, /otro perfil o es la base común/],
    evaluacion.POST,
    (r) => ({ ruta, cuerpo: { clave: bot(r), proveedor: "simulado" } }),
    (c, r) => {
      ok(r);
      const nuevos = nuevas(c, "eval_results", 2);
      assert.ok(nuevos.length > 0, "tenían que quedar resultados guardados");
      assert.deepEqual([...new Set(nuevos.map((f) => f.agente_clave))], [bot(MKT)]);
      const deMarketing = new Set(CASOS.filter((x) => x.rubro === MKT.perfil).map((x) => x.id));
      assert.ok(nuevos.every((f) => deMarketing.has(f.case_id)), "solo corre los casos de su perfil");
    },
  );
});

test("agentes/ficha", async (t) => {
  const ruta = "/api/agentes/ficha";
  await listado(t, ficha.GET, ruta);
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`guardar desde ${propio.perfil} cambia solo la propia`, async (t) => {
      const c = await entrar(t);
      const antes = c.foto();
      const r = await c.pedir(ficha.POST, { ruta, perfil: propio.perfil, cuerpo: { ficha: "Ficha nueva del negocio, con horarios y zonas." } });
      ok(r);
      assert.ok(String(fila(c, "rubros", propio.id).business_sheet).startsWith("Ficha nueva"));
      intacto(c, antes, ajeno);
    });
  }
});

test("agentes/informes", async (t) => {
  await listado(t, informes.GET, "/api/agentes/informes");
});

test("agentes/informes/[id]/aplicar", async (t) => {
  await cruzado(
    t,
    [404, /informe no es de este perfil/],
    aplicarInforme.POST,
    (r) => ({ ruta: `/api/agentes/informes/${uid("c5", r)}/aplicar`, params: { id: uid("c5", r) }, cuerpo: { indice: 0, destino: "conocimiento" } }),
    (c, r) => {
      ok(r);
      assert.deepEqual(
        c.base.filas("bot_knowledge_items").map((f) => f.rubro),
        [MKT.perfil],
      );
    },
  );
});

test("agentes/modelo", async (t) => {
  await listado(t, modelo.GET, "/api/agentes/modelo");
});

test("agentes/pedidos", async (t) => {
  const ruta = "/api/agentes/pedidos";
  await listado(t, pedidos.GET, ruta);
  await t.test("pedir mejora sobre un bot", async (t) => {
    await cruzado(
      t,
      [403, /bot es de otro perfil/],
      pedidos.POST,
      (r) => ({ ruta, cuerpo: { clave: bot(r), pedido: "Que salude mejor" } }),
      (c, r) => {
        ok(r);
        const nuevo = c.base.filas("agent_requests").find((f) => String(f.pedido).includes("Que salude mejor"));
        assert.equal(nuevo?.rubro_id, MKT.id);
      },
    );
  });
  await t.test("cambiar el estado de un pedido", async (t) => {
    await cruzado(
      t,
      [403, /pedido es de otro perfil/],
      pedidos.PATCH,
      (r) => ({ ruta, metodo: "PATCH", cuerpo: { id: uid("a4", r), estado: "resuelto" } }),
      (c, r) => {
        ok(r);
        assert.equal(fila(c, "agent_requests", uid("a4", MKT)).estado, "resuelto");
      },
    );
  });
});

/** Una ficha de conocimiento por rubro, las dos con el mismo disparador. */
const conFichas = () => {
  limpiarCacheConocimiento();
  return {
    ...conIA,
    tablas: {
      bot_knowledge_items: [JUR, MKT].map((r) => ({ version: 2, clave: `ficha-${r.perfil}`, capa: "tema", rubro: r.perfil, titulo: `Tema ${r.marca}`, contenido: `Conocimiento reservado ${r.marca}`, disparadores: ["consultar"], activo: true, orden: 1 })),
      bot_knowledge_assignment: [JUR, MKT].map((r) => ({ rubro: r.perfil, version: 2, comparar_con: null, porcentaje: 100 })),
    },
  };
};

/** A la IA llega la ficha del perfil y nunca la del otro. */
function fichaPropia(c: Contexto, propio: Rubro, ajeno: Rubro) {
  const enviado = enviadoALaIA(c);
  assert.ok(enviado.includes(`Conocimiento reservado ${propio.marca}`), "la ficha propia tenía que llegar");
  assert.ok(!enviado.includes(`Conocimiento reservado ${ajeno.marca}`), "no llega la ficha del otro perfil");
}

test("agentes/probar-real", async (t) => {
  const ruta = "/api/agentes/probar-real";
  for (const [campo, tipo, mensaje] of [["base_id", "b1", /base no es de este perfil/], ["campaign_id", "b2", /campaña no es de este perfil/]] as const) {
    await t.test(campo, async (t) => {
      await cruzado(
        t,
        [400, mensaje],
        probarReal.POST,
        (r) => ({ ruta, cuerpo: { [campo]: uid(tipo, r), mensajes: ["Hola, quiero consultar"] } }),
        (c, r) => {
          ok(r);
          assert.ok(enviadoALaIA(c).includes(MKT.marca));
          assert.ok(!enviadoALaIA(c).includes(JUR.marca), "el bot de un perfil no lleva nada del otro");
          fichaPropia(c, MKT, JUR);
        },
        conFichas(),
      );
    });
  }
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`el conocimiento que usa ${propio.perfil} es el suyo`, async (t) => {
      const c = await entrar(t, conFichas());
      ok(await c.pedir(probarReal.POST, { ruta, perfil: propio.perfil, cuerpo: { mensajes: ["Hola, quiero consultar"] } }));
      fichaPropia(c, propio, ajeno);
    });
  }
});

test("agentes/comparar: el conocimiento que usa cada perfil es el suyo", async (t) => {
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil}`, async (t) => {
      const c = await entrar(t, conFichas());
      const cuerpo = { a: { tipo: "hoy" }, b: { tipo: "biblioteca", clave: bot(propio), version: 1 }, preguntas: ["Quiero consultar"] };
      ok(await c.pedir(comparar.POST, { ruta: "/api/agentes/comparar", perfil: propio.perfil, cuerpo }));
      fichaPropia(c, propio, ajeno);
    });
  }
});

test("agentes/publicar", async (t) => {
  await cruzado(
    t,
    [403, /otro perfil o es la base común/],
    publicar.POST,
    (r) => ({ ruta: "/api/agentes/publicar", cuerpo: { clave: bot(r), version: 1, publicacion: "pausado", pin: PIN } }),
    (c, r) => {
      ok(r);
      assert.equal(fila(c, "agent_library", uid("a1", MKT)).publicacion, "pausado");
    },
  );
});

test("agentes/resumen", async (t) => {
  // Marketing tiene dos pedidos de más, un rol de más y ese rol en uso: las cuentas no coinciden entre perfiles.
  const conMasEnMarketing = async () => {
    const d = await datos();
    const otro = { ...d.agent_roles[1], id: uid("a7", MKT), nombre: `Otro rol ${MKT.marca}` };
    return {
      tablas: {
        agent_requests: [...d.agent_requests, ...["a8", "a9"].map((n) => ({ ...d.agent_requests[1], id: uid(n, MKT) }))],
        agent_roles: [...d.agent_roles, otro],
        imported_bases: d.imported_bases.map((b) => (b.area === MKT.area ? { ...b, agent_role_id: otro.id } : b)),
        ai_agents: d.ai_agents.map((a) => ({ ...a, updated_at: a.area === MKT.area ? "2027-02-02T00:00:00.000Z" : "2027-01-01T00:00:00.000Z" })),
      },
    };
  };
  for (const [propio, ajeno, cuentas] of [
    [JUR, MKT, { pedidos: 1, total: 1, enUso: 0, cambio: "2027-01-01T00:00:00.000Z" }],
    [MKT, JUR, { pedidos: 3, total: 2, enUso: 1, cambio: "2027-02-02T00:00:00.000Z" }],
  ] as const) {
    await t.test(`desde ${propio.perfil} las cifras son las propias`, async (t) => {
      const c = await entrar(t, await conMasEnMarketing());
      const r = await c.pedir(resumen.GET, { ruta: "/api/agentes/resumen", perfil: propio.perfil });
      soloLoPropio(r, propio, ajeno);
      const j = JSON.parse(r.texto);
      assert.deepEqual({ pedidos: j.pedidosAbiertos, total: j.roles.total, enUso: j.roles.enUso, cambio: j.ultimoCambio }, cuentas);
      assert.equal(j.responde.clave, bot(propio));
    });
  }
});

test("agentes/roles: listar, guardar, archivar y cargar a una base o campaña", async (t) => {
  const ruta = "/api/agentes/roles";
  await listado(t, roles.GET, ruta);
  await t.test("editar un rol", async (t) => {
    await cruzado(
      t,
      [400, /rol no existe en este perfil/],
      roles.POST,
      (r) => ({ ruta, cuerpo: { accion: "guardar", id: uid("a5", r), nombre: "Rol editado", objetivo: "Objetivo editado", tono: "claro", instrucciones: "Instrucciones editadas del rol." } }),
      (c, r) => {
        ok(r);
        assert.equal(fila(c, "agent_roles", uid("a5", MKT)).nombre, "Rol editado");
      },
    );
  });
  await t.test("archivar un rol", async (t) => {
    // Las bases y campañas de cada perfil usan su rol.
    const d = await datos();
    const enUso = (filas: Record<string, any>[]) => filas.map((f) => ({ ...f, agent_role_id: uid("a5", f.area === MKT.area ? MKT : JUR) }));
    await cruzado(
      t,
      [403, /de otro perfil/],
      roles.POST,
      (r) => ({ ruta, cuerpo: { accion: "archivar", id: uid("a5", r) } }),
      (c, r) => {
        ok(r);
        assert.ok(fila(c, "agent_roles", uid("a5", MKT)).archived_at);
        assert.equal(fila(c, "imported_bases", uid("b1", MKT)).agent_role_id, null);
        assert.equal(fila(c, "imported_bases", uid("b1", JUR)).agent_role_id, uid("a5", JUR));
        assert.equal(fila(c, "campaigns", uid("b2", JUR)).agent_role_id, uid("a5", JUR));
      },
      { tablas: { imported_bases: enUso(d.imported_bases), campaigns: enUso(d.campaigns) } },
    );
  });
  const destinos = [
    ["asignar", "base_id", "b1", "imported_bases", /base no es de este perfil/],
    ["asignar_campana", "campaign_id", "b2", "campaigns", /campaña no es de este perfil/],
  ] as const;
  for (const [accion, campo, tipo, tabla, ajeno] of destinos) {
    const cargar = (destino: Rubro, rol: Rubro | null) => ({ ruta, cuerpo: { accion, [campo]: uid(tipo, destino), rol_id: rol ? uid("a5", rol) : null } });
    const rechazos: [string, Rubro, Rubro | null, RegExp][] = [
      [`${accion}: destino de otro perfil con un rol propio`, MKT, JUR, ajeno],
      [`${accion}: quitar el rol a un destino de otro perfil`, MKT, null, ajeno],
      [`${accion}: rol de otro perfil en un destino propio`, JUR, MKT, /rol no es de este perfil/],
    ];
    for (const [nombre, destino, rol, mensaje] of rechazos) {
      await t.test(nombre, async (t) => {
        const c = await entrar(t);
        fila(c, tabla, uid(tipo, destino)).agent_role_id = uid("a5", destino);
        const antes = c.foto();
        const r = await c.pedir(roles.POST, { ...cargar(destino, rol), perfil: JUR.perfil });
        rechazado(c, antes, r, [MKT.marca], 400, mensaje);
      });
    }
    await t.test(`${accion}: contraprueba, lo propio se carga y se quita`, async (t) => {
      const c = await entrar(t);
      ok(await c.pedir(roles.POST, { ...cargar(MKT, MKT), perfil: MKT.perfil }));
      assert.equal(fila(c, tabla, uid(tipo, MKT)).agent_role_id, uid("a5", MKT));
      ok(await c.pedir(roles.POST, { ...cargar(MKT, null), perfil: MKT.perfil }));
      assert.equal(fila(c, tabla, uid(tipo, MKT)).agent_role_id, null);
    });
  }
});

test("agentes/simulador", async (t) => {
  const ruta = "/api/agentes/simulador";
  await listado(t, simulador.GET, ruta);
  await t.test("probar un bot", async (t) => {
    await cruzado(
      t,
      [403, /otro perfil o es la base común/],
      simulador.POST,
      (r) => ({ ruta, cuerpo: { clave: bot(r), mensajes: ["Hola"], proveedor: "simulado" } }),
      (c, r) => {
        ok(r);
        assert.equal(c.base.filas("simulation_runs").at(-1)?.rubro_id, MKT.id);
      },
    );
  });
  await t.test("un caso de control de otro perfil no se corre", async (t) => {
    const ajeno = CASOS.find((c) => c.rubro === MKT.perfil)!;
    const c = await entrar(t);
    const antes = c.foto();
    const r = await c.pedir(simulador.POST, { ruta, perfil: JUR.perfil, cuerpo: { clave: bot(JUR), casoId: ajeno.id, proveedor: "simulado" } });
    rechazado(c, antes, r, [MKT.marca], 403, /caso es de otro perfil/);
  });
});

// ---------------------------------------------------------------------------
// Contenido
// ---------------------------------------------------------------------------

/** Escritura que sale del perfil del pedido: se guarda en ese rubro y el otro queda igual. */
async function escribeSoloEnLoPropio(
  t: TestContext,
  manejador: Manejador,
  pedido: (r: Rubro) => Omit<Pedir, "perfil">,
  quedo: (c: Contexto, propio: Rubro, r: Respuesta) => void | Promise<void>,
  opciones: Parameters<typeof entrar>[1] = {},
) {
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`escribir desde ${propio.perfil} no toca ${ajeno.perfil}`, async (t) => {
      const c = await entrar(t, opciones);
      const antes = c.foto();
      const r = await c.pedir(manejador, { ...pedido(propio), perfil: propio.perfil });
      ok(r);
      assert.ok(!r.texto.includes(ajeno.marca), `la respuesta muestra algo de ${ajeno.perfil}`);
      await quedo(c, propio, r);
      intacto(c, antes, ajeno);
    });
  }
}

/** Las filas que aparecieron en una tabla. */
const nuevas = (c: Contexto, tabla: string, antes: number) => c.base.filas(tabla).slice(antes);

test("contenido: panorama y pedido de mejora", async (t) => {
  const ruta = "/api/contenido";
  await listado(t, contenido.GET, ruta);
  // Una pieza de cada rubro en cada sección del panorama.
  const conPiezas = async () => {
    const d = await datos();
    const piezasExtra = [JUR, MKT].flatMap((r) =>
      ["publicada", "retenida", "borrador"].map((estado, i) => ({ id: uid(`d8${i}`, r), rubro_id: r.id, canal: "instagram", formato: "imagen", titulo: `${estado} ${r.marca}`, texto: `Texto ${r.marca}`, estado, publicada_at: estado === "publicada" ? new Date().toISOString() : null, updated_at: new Date().toISOString() })),
    );
    return { tablas: { content_pieces: [...d.content_pieces, ...piezasExtra] } };
  };
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil} cada sección trae solo lo propio`, async (t) => {
      const c = await entrar(t, await conPiezas());
      const r = await c.pedir(contenido.GET, { ruta, perfil: propio.perfil });
      soloLoPropio(r, propio, ajeno);
      const j = JSON.parse(r.texto);
      const titulos = (lista: { titulo: string }[]) => lista.map((p) => p.titulo);
      assert.deepEqual(titulos(j.proximas), [`Pieza ${propio.marca}`]);
      assert.deepEqual(titulos(j.publicadas), [`publicada ${propio.marca}`]);
      assert.deepEqual(titulos(j.atencion), [`retenida ${propio.marca}`]);
      assert.deepEqual(titulos(j.borradores), [`borrador ${propio.marca}`]);
      assert.equal(j.searchConsole.propiedad, `propiedad-${propio.marca}`);
    });
  }
  await escribeSoloEnLoPropio(
    t,
    contenido.POST,
    () => ({ ruta, cuerpo: { tipo: "otro", pedido: "Publicar más seguido" } }),
    (c, propio) => assert.deepEqual(nuevas(c, "content_requests", 2).map((f) => f.rubro_id), [propio.id]),
  );
});

test("contenido/auditoria", async (t) => {
  const ruta = "/api/contenido/auditoria";
  await listado(t, auditoria.GET, ruta);
  await escribeSoloEnLoPropio(
    t,
    auditoria.POST,
    () => ({ ruta, cuerpo: { url: "https://pagina.prueba.invalid/" } }),
    (c, propio) => assert.deepEqual(nuevas(c, "landing_audits", 2).map((f) => f.rubro_id), [propio.id]),
    { externo: () => new Response("<html><head><title>Prueba</title></head><body>Hola</body></html>", { headers: { "content-type": "text/html" } }) },
  );
});

test("contenido/brief", async (t) => {
  const ruta = "/api/contenido/brief";
  await listado(t, brief.GET, ruta);
  // Lo que el formulario no manda (colores y contacto) se conserva: tiene que ser lo guardado de ese perfil.
  const conMarca = async () => {
    const d = await datos();
    return { tablas: { brand_briefs: d.brand_briefs.map((b) => ({ ...b, colores: { principal: b.rubro_id === MKT.id ? "#222222" : "#111111" }, contacto: { email: b.rubro_id === MKT.id ? "obsidiana@prueba.invalid" : "zafiro@prueba.invalid" } })) } };
  };
  for (const [propio] of AMBOS) {
    await t.test(`la marca de ${propio.perfil} se arma y se conserva con lo suyo`, async (t) => {
      const c = await entrar(t, await conMarca());
      const color = propio === MKT ? "#222222" : "#111111";
      const correo = `${propio.marca.toLowerCase()}@prueba.invalid`;
      const r = await c.pedir(brief.GET, { ruta, perfil: propio.perfil });
      ok(r);
      const j = JSON.parse(r.texto);
      assert.deepEqual([j.marca.nombre, j.brief.colores.principal, j.brief.contacto.email], [`Marca ${propio.marca}`, color, correo]);
      await c.pedir(brief.PUT, { ruta, perfil: propio.perfil, metodo: "PUT", cuerpo: { nombre_publico: "Nombre nuevo" } }).catch((e) => assert.match(String(e), /static generation store|revalidate/i));
      const guardado = c.base.filas("brand_briefs").find((f) => f.rubro_id === propio.id)!;
      assert.deepEqual([guardado.colores.principal, guardado.contacto.email], [color, correo]);
    });
  }
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`guardar desde ${propio.perfil} no toca ${ajeno.perfil}`, async (t) => {
      const c = await entrar(t);
      const antes = c.foto();
      // Al final la ruta avisa a Next que la marca cambió; fuera de Next ese aviso no existe y puede saltar.
      await c.pedir(brief.PUT, { ruta, perfil: propio.perfil, metodo: "PUT", cuerpo: { nombre_publico: "Nombre nuevo" } }).catch((e) => assert.match(String(e), /static generation store|revalidate/i));
      assert.equal(c.base.filas("brand_briefs").find((f) => f.rubro_id === propio.id)?.nombre_publico, "Nombre nuevo");
      assert.equal(c.base.filas("brand_briefs").length, 2);
      intacto(c, antes, ajeno);
    });
  }
});

test("contenido/pieza: la vista y el borrador salen del brief propio", async (t) => {
  const ruta = "/api/contenido/pieza";
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`vista desde ${propio.perfil}`, async (t) => {
      const c = await entrar(t);
      soloLoPropio(await c.pedir(pieza.POST, { ruta, perfil: propio.perfil, cuerpo: { canal: "instagram", accion: "vista", indicePilar: 0 } }), propio, ajeno);
    });
  }
  await escribeSoloEnLoPropio(
    t,
    pieza.POST,
    () => ({ ruta, cuerpo: { canal: "instagram", accion: "borrador", textoPropio: "Texto propio para guardar" } }),
    (c, propio) => assert.deepEqual(nuevas(c, "content_pieces", 2).map((f) => f.rubro_id), [propio.id]),
  );
});

test("contenido/piezas", async (t) => {
  const ruta = "/api/contenido/piezas";
  await listado(t, piezas.GET, ruta);
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`las piezas de ${propio.perfil} salen de su marca`, async (t) => {
      const c = await entrar(t);
      const r = await c.pedir(piezas.POST, { ruta, perfil: propio.perfil, cuerpo: { canales: ["instagram"], semanas: 4, porSemana: 3, soloVista: true } });
      soloLoPropio(r, propio, ajeno);
      assert.ok(JSON.parse(r.texto).piezas.every((p: { texto: string; svg?: string }) => !`${p.texto}${p.svg ?? ""}`.includes(ajeno.marca)));
    });
  }
  await escribeSoloEnLoPropio(
    t,
    piezas.POST,
    () => ({ ruta, cuerpo: { canales: ["instagram"], semanas: 1, porSemana: 1 } }),
    (c, propio) => {
      const creadas = nuevas(c, "content_pieces", 2);
      assert.ok(creadas.length > 0, "tenía que encolar algo");
      assert.deepEqual([...new Set(creadas.map((f) => f.rubro_id))], [propio.id]);
    },
  );
});

test("contenido/politica: pausar cambia solo las propias", async (t) => {
  await escribeSoloEnLoPropio(
    t,
    politicaContenido.PATCH,
    () => ({ ruta: "/api/contenido/politica", metodo: "PATCH", cuerpo: { canal: "todos", cambios: { habilitada: false, calendario_pausado: true } } }),
    (c, propio) => assert.deepEqual(c.base.filas("content_policies").filter((f) => f.updated_by === "operador").map((f) => f.rubro_id), [propio.id, propio.id]),
  );
});

// ---------------------------------------------------------------------------
// Redes
// ---------------------------------------------------------------------------

/** Un ajuste guardado por perfil dentro de una misma clave de `system_settings`. */
const ajuste = (c: Contexto, clave: string) => c.base.filas("system_settings").find((f) => f.key === clave)?.value;

test("redes/accesos: guardar desde un perfil conserva los del otro", async (t) => {
  const inicial = { juridico: { instagram: "https://www.instagram.com/zafiro" }, marketing: { instagram: "https://www.instagram.com/obsidiana" } };
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil}`, async (t) => {
      const c = await entrar(t, { tablas: { system_settings: [{ key: "redes_accesos", value: structuredClone(inicial) }] } });
      const r = await c.pedir(accesos.POST, { ruta: "/api/redes/accesos", perfil: propio.perfil, cuerpo: { clave: "instagram", url: "https://www.instagram.com/nuevo" } });
      ok(r);
      assert.ok(!r.texto.toLowerCase().includes(ajeno.marca.toLowerCase()), r.texto);
      assert.equal(ajuste(c, "redes_accesos")[propio.perfil].instagram, "https://www.instagram.com/nuevo");
      assert.deepEqual(ajuste(c, "redes_accesos")[ajeno.perfil], inicial[ajeno.perfil as keyof typeof inicial]);
    });
  }
});

test("redes/conexion", async (t) => {
  const ruta = "/api/redes/conexion";
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil} se ve la conexión propia`, async (t) => {
      const c = await entrar(t);
      const r = await c.pedir(conexion.GET, { ruta, perfil: propio.perfil });
      ok(r);
      assert.equal(JSON.parse(r.texto).blogId, `90000${propio.n}`);
      assert.ok(!r.texto.includes(`90000${ajeno.n}`));
    });
  }
  await escribeSoloEnLoPropio(
    t,
    conexion.PUT,
    () => ({ ruta, metodo: "PUT", cuerpo: { blogId: "777000", publicarSolo: false } }),
    (c, propio) => assert.deepEqual(c.base.filas("content_policies").filter((f) => f.destino_ref === "777000").map((f) => f.rubro_id), [propio.id, propio.id]),
  );
});

/** Página e Instagram inventados de cada perfil, como vienen de la configuración del servidor. */
const REDES = {
  FACEBOOK_CIVIL_PAGE_ID: "pagina-zafiro",
  FACEBOOK_CIVIL_PAGE_ACCESS_TOKEN: "valor-de-prueba-zafiro",
  INSTAGRAM_CIVIL_BUSINESS_ID: "ig-zafiro",
  FACEBOOK_MARKETING_PAGE_ID: "pagina-obsidiana",
  FACEBOOK_MARKETING_PAGE_ACCESS_TOKEN: "valor-de-prueba-obsidiana",
  INSTAGRAM_MARKETING_BUSINESS_ID: "ig-obsidiana",
};
const metaDePrueba = { entorno: REDES, externo: (p: { url: URL }) => Response.json({ name: p.url.pathname.split("/").pop(), username: p.url.pathname.split("/").pop() }) };
/** Todo lo que salió hacia Meta: dirección y credencial. */
const haciaMeta = (c: Contexto) => c.base.externos().map((p) => `${p.url.href} ${p.encabezados.get("authorization")}`).join("\n");

test("redes/facebook: cada perfil usa solo su página", async (t) => {
  const ruta = "/api/redes/facebook";
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`leer desde ${propio.perfil}`, async (t) => {
      const c = await entrar(t, metaDePrueba);
      soloLoPropio(await c.pedir(facebook.GET, { ruta, perfil: propio.perfil }), propio, ajeno);
      assert.ok(!haciaMeta(c).toLowerCase().includes(ajeno.marca.toLowerCase()), haciaMeta(c));
    });
    await t.test(`guardar desde ${propio.perfil}`, async (t) => {
      const c = await entrar(t, metaDePrueba);
      const r = await pedirFormulario(facebook.POST, ruta, propio.perfil, { datos: JSON.stringify({ about: "Texto nuevo" }) });
      ok(r);
      assert.ok(c.base.externos().some((p) => p.metodo === "POST" && p.url.pathname.endsWith(`/pagina-${propio.marca.toLowerCase()}`)));
      assert.ok(!haciaMeta(c).toLowerCase().includes(ajeno.marca.toLowerCase()), haciaMeta(c));
    });
  }
});

test("redes/instagram-enlace", async (t) => {
  const ruta = "/api/redes/instagram-enlace";
  const guardado = () => ({
    tablas: {
      system_settings: [JUR, MKT].map((r) => ({ key: claveInstagramEnlace(r.perfil), value: { usuario: r.marca.toLowerCase() } })),
    },
  });
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil} se lee y se guarda el propio`, async (t) => {
      const c = await entrar(t, guardado());
      soloLoPropio(await c.pedir(instagram.GET, { ruta, perfil: propio.perfil }), propio, ajeno);
      ok(await c.pedir(instagram.POST, { ruta, perfil: propio.perfil, cuerpo: { enlace: "@cuentanueva" } }));
      assert.equal(ajuste(c, claveInstagramEnlace(propio.perfil)).usuario, "cuentanueva");
      assert.equal(ajuste(c, claveInstagramEnlace(ajeno.perfil)).usuario, ajeno.marca.toLowerCase());
    });
  }
});

test("redes/publicidad", async (t) => {
  const ruta = "/api/redes/publicidad";
  const guardado = () => ({
    tablas: { system_settings: [{ key: "publicidad", value: { habilitada: false, perfiles: { juridico: { nota: "Zafiro" }, marketing: { nota: "Obsidiana" } } } }] },
  });
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil} se lee y se guarda la propia`, async (t) => {
      // Esta ruta guarda sin decir la clave de choque (usa la primaria, `key`), que la base falsa no conoce:
      // acá el guardado queda como una fila más y se mira la última.
      const c = await entrar(t, { ...guardado(), unicos: { system_settings: [] } });
      soloLoPropio(await c.pedir(publicidad.GET, { ruta, perfil: propio.perfil }), propio, ajeno);
      ok(await c.pedir(publicidad.PUT, { ruta, perfil: propio.perfil, metodo: "PUT", cuerpo: { config: {} } }));
      const guardada = c.base.filas("system_settings").filter((f) => f.key === "publicidad").at(-1)!.value;
      assert.equal(guardada.perfiles[propio.perfil].nota, undefined);
      assert.deepEqual(guardada.perfiles[ajeno.perfil], { nota: ajeno.marca });
    });
  }
});

/** Líneas de cada rubro con su credencial inventada. */
const LINEAS = {
  LINEA_ZAFIRO_PHONE_NUMBER_ID: "numero-zafiro",
  LINEA_ZAFIRO_ACCESS_TOKEN: "valor-de-prueba-zafiro",
  LINEA_OBSIDIANA_PHONE_NUMBER_ID: "numero-obsidiana",
  LINEA_OBSIDIANA_ACCESS_TOKEN: "valor-de-prueba-obsidiana",
};

test("redes/whatsapp", async (t) => {
  const ruta = "/api/redes/whatsapp";
  const opciones = { entorno: LINEAS, externo: () => Response.json({ data: [{ about: "Perfil de prueba" }] }) };
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil} se leen solo sus líneas`, async (t) => {
      const c = await entrar(t, opciones);
      soloLoPropio(await c.pedir(whatsapp.GET, { ruta, perfil: propio.perfil }), propio, ajeno);
      assert.ok(!haciaMeta(c).toLowerCase().includes(ajeno.marca.toLowerCase()), haciaMeta(c));
    });
  }
  const datos = JSON.stringify({ about: "Estamos para ayudar" });
  await t.test("la línea de otro perfil no se toca", async (t) => {
    const c = await entrar(t, opciones);
    const antes = c.foto();
    const r = await pedirFormulario(whatsapp.POST, ruta, JUR.perfil, { line_id: uid("d7", MKT), datos });
    rechazado(c, antes, r, [MKT.marca], 404, /línea no es de este perfil/);
  });
  await t.test("contraprueba: desde el perfil dueño se guarda", async (t) => {
    const c = await entrar(t, opciones);
    ok(await pedirFormulario(whatsapp.POST, ruta, MKT.perfil, { line_id: uid("d7", MKT), datos }));
    assert.ok(c.base.externos().some((p) => p.metodo === "POST" && p.url.pathname.includes("numero-obsidiana")));
  });
});

test("seo/search-console/conectar: la conexión que se inicia es la del propio perfil", async (t) => {
  const entorno = {
    SEARCH_CONSOLE_ENABLED: "true",
    GSC_CLIENT_ID: "cliente-de-prueba",
    GSC_CLIENT_SECRET: "valor-de-prueba",
    GSC_REDIRECT_URI: "https://panel.prueba.invalid/api/seo/search-console/vuelta",
    GSC_TOKEN_KEY: "0".repeat(64),
  };
  for (const [propio] of AMBOS) {
    await t.test(`desde ${propio.perfil}`, async (t) => {
      const c = await entrar(t, { entorno });
      let destino = "";
      const r = await c.pedir(
        async (request: Request) => {
          const respuesta = await searchConsole.GET(request);
          destino = respuesta.headers.get("location") ?? "";
          return respuesta;
        },
        { ruta: "/api/seo/search-console/conectar", perfil: propio.perfil },
      );
      assert.ok(r.status >= 300 && r.status < 400, `${r.status} ${r.texto}`);
      const estado = verificarEstado(new URL(destino).searchParams.get("state") ?? "", Date.now());
      assert.ok(estado.ok);
      assert.equal(estado.ok && estado.rubroId, propio.id);
    });
  }
});

// ---------------------------------------------------------------------------
// Bandeja
// ---------------------------------------------------------------------------

test("bandeja-claude: la lista y el aviso de un perfil", async (t) => {
  const ruta = "/api/bandeja-claude";
  await listado(t, bandeja.GET, ruta);
  for (const [propio] of AMBOS) {
    await t.test(`el aviso del menú de ${propio.perfil} cuenta solo lo suyo`, async (t) => {
      const c = await entrar(t);
      const r = await c.pedir(bandeja.GET, { ruta, perfil: propio.perfil, consulta: { resumen: "1" } });
      ok(r);
      // Cargadas hay dos tareas esperando permiso (una por rubro).
      assert.equal(JSON.parse(r.texto).resumen.espera_permiso, 1, r.texto);
    });
  }
  await escribeSoloEnLoPropio(
    t,
    bandeja.POST,
    () => ({ ruta, cuerpo: { pedido: "Revisar los textos de la página" } }),
    (c, propio) => assert.deepEqual(nuevas(c, "bandeja_claude", 2).map((f) => f.rubro_id), [propio.id]),
  );
});

test("bandeja-claude/[id]: aprobar y descartar", async (t) => {
  const pedido = (accion: string) => (r: Rubro) => ({ ruta: `/api/bandeja-claude/${uid("e3", r)}`, params: { id: uid("e3", r) }, metodo: "PATCH", cuerpo: { accion, motivo: "Ya no hace falta" } });
  await t.test("aprobar", async (t) => {
    await cruzado(t, [404, /no se puede aprobar desde este perfil/], tarea.PATCH, pedido("aprobar"), (c, r) => {
      ok(r);
      assert.equal(fila(c, "bandeja_claude", uid("e3", MKT)).estado, "pendiente");
    });
  });
  const enCola = async () => ({ tablas: { bandeja_claude: (await datos()).bandeja_claude.map((f) => ({ ...f, estado: "pendiente" })) } });
  await t.test("descartar desde otro perfil se rechaza", async (t) => {
    const c = await entrar(t, await enCola());
    const antes = c.foto();
    const r = await c.pedir(tarea.PATCH, { ...pedido("descartar")(MKT), perfil: JUR.perfil });
    assert.equal(r.status, 409, r.texto);
    assert.match(JSON.parse(r.texto).error, /no se puede descartar desde este perfil/);
    assert.ok(!r.texto.includes(MKT.marca));
    assert.deepEqual(c.base.tablas, antes);
  });
  await t.test("contraprueba: descartar desde el perfil dueño pasa", async (t) => {
    const c = await entrar(t, await enCola());
    ok(await c.pedir(tarea.PATCH, { ...pedido("descartar")(MKT), perfil: MKT.perfil }));
    assert.equal(fila(c, "bandeja_claude", uid("e3", MKT)).estado, "descartada");
  });
});

// ---------------------------------------------------------------------------
// Cerebro
// ---------------------------------------------------------------------------

test("cerebro/preguntar: con un perfil no entra lo enseñado para otro", async (t) => {
  await listado(t, preguntar.POST, "/api/cerebro/preguntar", { cuerpo: { pregunta: "¿Cuál es el horario zurubí?" } });
});

test("cerebro/central: memoria y actividad de un solo negocio", async (t) => {
  await listado(t, central.POST, "/api/cerebro/central", { cuerpo: { texto: "horario zurubí" } });
});

test("cerebro/arreglar: reintenta solo los seguimientos del perfil", async (t) => {
  await escribeSoloEnLoPropio(
    t,
    arreglar.POST,
    () => ({ ruta: "/api/cerebro/arreglar", cuerpo: { accion: "reintentar_seguimientos", confirmado: true } }),
    (c, propio, r) => {
      assert.equal(JSON.parse(r.texto).reintentados, 1, r.texto);
      assert.notEqual(fila(c, "followup_tasks", uid("f4", propio)).status, "fallida");
    },
  );
});

// Los pendientes del Cerebro: uno por rubro (cargados en los datos) y uno general.

const PENDIENTES = "/api/cerebro/pendientes";
const GENERAL = "00000f30-0000-4000-8000-000000000000";

/** Los pendientes de los datos (con uno general) en el estado pedido, y una tarea abierta de cada rubro. */
async function conPendientes(estado = "abierto") {
  const d = await datos();
  const general = { ...d.cerebro_pendientes[0], id: GENERAL, rubro_id: null, texto: "Pendiente general" };
  return {
    tablas: {
      cerebro_pendientes: [...d.cerebro_pendientes, general].map((f) => ({ ...f, estado })),
      bandeja_claude: d.bandeja_claude.map((f) => ({ ...f, estado: "pendiente", titulo: String(f.pedido), ruta: [], recorrido: [] })),
    },
  };
}

const accionSobre = (id: string, accion: string, extra: Record<string, unknown> = {}) => ({ ruta: PENDIENTES, metodo: "PATCH", cuerpo: { id, accion, ...extra } });

test("cerebro/pendientes GET: con un perfil, lo suyo y lo general; la pantalla del Cerebro, todo", async (t) => {
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil}`, async (t) => {
      const c = await entrar(t, await conPendientes());
      const r = await c.pedir(pendientes.GET, { ruta: PENDIENTES, perfil: propio.perfil });
      soloLoPropio(r, propio, ajeno);
      const j = JSON.parse(r.texto);
      assert.deepEqual(j.items.map((i: any) => i.texto).sort(), ["Pendiente general", `Pendiente ${propio.marca}`].sort());
      assert.deepEqual(j.claude.map((x: any) => x.rubro_id), [propio.id]);
    });
  }
  await t.test("sin perfil", async (t) => {
    await entrar(t, await conPendientes());
    const r = await pedirDesde(pendientes.GET, { pagina: "/cerebro", ruta: PENDIENTES });
    ok(r);
    assert.equal(JSON.parse(r.texto).items.length, 3);
    assert.equal(JSON.parse(r.texto).claude.length, 2);
  });
});

/** Cada acción, con el estado del que parte y el estado en que deja el pendiente. */
const ACCIONES = [
  { accion: "hecho", desde: "abierto", queda: "hecho", extra: {} },
  { accion: "responder", desde: "abierto", queda: "hecho", extra: { respuesta: "Se atiende por la mañana." } },
  { accion: "delegar", desde: "abierto", queda: "delegado", extra: { alcance: MKT.perfil } },
  { accion: "archivar", desde: "abierto", queda: "archivado", extra: {} },
  { accion: "reabrir", desde: "hecho", queda: "abierto", extra: {} },
];

test("cerebro/pendientes PATCH: cada acción, solo desde su perfil o desde la pantalla del Cerebro", async (t) => {
  for (const a of ACCIONES) {
    const pedido = accionSobre(uid("f3", MKT), a.accion, a.extra);
    await t.test(`${a.accion}: desde otro perfil se rechaza`, async (t) => {
      const c = await entrar(t, await conPendientes(a.desde));
      const antes = c.foto();
      const r = await c.pedir(pendientes.PATCH, { ...pedido, perfil: JUR.perfil });
      rechazado(c, antes, r, [MKT.marca], 403, /de otro perfil/);
    });
    await t.test(`${a.accion}: desde el perfil dueño pasa`, async (t) => {
      const c = await entrar(t, await conPendientes(a.desde));
      ok(await c.pedir(pendientes.PATCH, { ...pedido, perfil: MKT.perfil }));
      assert.equal(fila(c, "cerebro_pendientes", uid("f3", MKT)).estado, a.queda);
    });
    await t.test(`${a.accion}: desde la pantalla del Cerebro pasa`, async (t) => {
      const c = await entrar(t, await conPendientes(a.desde));
      ok(await pedirDesde(pendientes.PATCH, { pagina: "/cerebro", ...pedido }));
      assert.equal(fila(c, "cerebro_pendientes", uid("f3", MKT)).estado, a.queda);
    });
  }
});

test("cerebro/pendientes PATCH delegar: el destino no puede ser de otro perfil", async (t) => {
  const casos: [string, string, unknown, number, RegExp][] = [
    ["un pendiente propio a otro rubro", uid("f3", JUR), MKT.perfil, 403, /de otro perfil/],
    ["un pendiente general a otro rubro", GENERAL, MKT.perfil, 403, /de otro perfil/],
    ["un pendiente general a los rubros juntos", GENERAL, { tipo: "rubros", rubros: [JUR.perfil, MKT.perfil], modo: "juntos" }, 403, /de otro perfil/],
  ];
  for (const [nombre, id, alcance, estado, mensaje] of casos) {
    await t.test(nombre, async (t) => {
      const c = await entrar(t, await conPendientes());
      const antes = c.foto();
      const r = await c.pedir(pendientes.PATCH, { ...accionSobre(id, "delegar", { alcance }), perfil: JUR.perfil });
      rechazado(c, antes, r, [MKT.marca], estado, mensaje);
    });
  }
  await t.test("contraprueba: el general se delega al propio perfil", async (t) => {
    const c = await entrar(t, await conPendientes());
    ok(await c.pedir(pendientes.PATCH, { ...accionSobre(GENERAL, "delegar", { alcance: JUR.perfil }), perfil: JUR.perfil }));
    assert.deepEqual(nuevas(c, "bandeja_claude", 2).map((f) => f.rubro_id), [JUR.id]);
  });
  await t.test("sin perfil, un pendiente de un rubro se delega solo a ese rubro", async (t) => {
    const c = await entrar(t, await conPendientes());
    const antes = c.foto();
    const r = await pedirDesde(pendientes.PATCH, { pagina: "/cerebro", ...accionSobre(uid("f3", MKT), "delegar", { alcance: JUR.perfil }) });
    rechazado(c, antes, r, [MKT.marca], 400, /delegalo a ese rubro/);
  });
});

test("cerebro/pendientes POST: desde un perfil no se anota en otro", async (t) => {
  const nuevo = (perfil?: string) => ({ ruta: PENDIENTES, cuerpo: { columna: "duenos", texto: "Revisar los horarios", ...(perfil ? { perfil } : {}) } });
  await t.test("para otro perfil se rechaza", async (t) => {
    const c = await entrar(t);
    const antes = c.foto();
    const r = await pedirDesde(pendientes.POST, { pagina: `/panel/${MKT.perfil}/chats`, ...nuevo(JUR.perfil) });
    rechazado(c, antes, r, [JUR.marca], 403, /de otro perfil/);
  });
  for (const [nombre, pagina, perfil, rubro] of [
    ["para el propio", `/panel/${MKT.perfil}/chats`, MKT.perfil, MKT.id],
    ["general", `/panel/${MKT.perfil}/chats`, undefined, null],
    ["desde la pantalla del Cerebro, para cualquiera", "/cerebro", JUR.perfil, JUR.id],
  ] as const) {
    await t.test(nombre, async (t) => {
      const c = await entrar(t);
      const r = await pedirDesde(pendientes.POST, { pagina, ...nuevo(perfil) });
      ok(r);
      assert.equal(c.base.filas("cerebro_pendientes").at(-1)!.rubro_id, rubro);
    });
  }
});

// ---------------------------------------------------------------------------
// Asistente, Jarvis y laboratorio
// ---------------------------------------------------------------------------

const pregunta = [{ rol: "usuario", texto: "¿Cómo venimos con las campañas de este perfil?" }];
/** 25/12: con una pregunta sola no se propone nada; para que haya propuesta, el pedido la tiene que ordenar. */
const orden = [{ rol: "usuario", texto: "Decime cómo venimos con las campañas de este perfil y pausá la que está en curso." }];
/** El modelo de mentira pide las cifras del perfil y después pide pausar la campaña en curso. */
const conHerramientas = () => ({
  entorno: { GEMINI_API_KEY: "valor-de-prueba" },
  externo: geminiUsa([
    { name: "resumen_perfil", args: {} },
    { name: "proponer_pausa_campana", args: {} },
  ]),
});

/** A la IA le llega lo propio y nada del otro; la propuesta queda en el rubro del perfil. */
function soloLoPropioEnLaCharla(c: Contexto, propio: Rubro, ajeno: Rubro) {
  const enviado = enviadoALaIA(c);
  assert.ok(enviado.includes(`Campaña ${propio.marca}`), "las herramientas tenían que leer lo propio");
  assert.ok(!enviado.includes(ajeno.marca), "a la IA no le llega nada del otro perfil");
  assert.deepEqual(nuevas(c, "asistente_acciones", 2).map((f) => [f.rubro_id, f.payload.campana_id]), [[propio.id, uid("b2", propio)]]);
}

test("asistente: las herramientas leen y proponen solo sobre el perfil", async (t) => {
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil}`, async (t) => {
      const c = await entrar(t, conHerramientas());
      const antes = c.foto();
      const r = await c.pedir(asistente.POST, { ruta: "/api/asistente", perfil: propio.perfil, cuerpo: { mensajes: orden } });
      ok(r);
      assert.ok(!r.texto.includes(ajeno.marca));
      soloLoPropioEnLaCharla(c, propio, ajeno);
      assert.deepEqual(c.base.filas("campaigns"), antes.campaigns, "proponer no cambia ninguna campaña");
    });
  }
});

test("asistente/charlas: cada perfil ve y guarda las suyas", async (t) => {
  const ruta = "/api/asistente/charlas";
  await listado(t, charlas.GET, ruta);
  for (const [propio] of AMBOS) {
    await t.test(`guardar desde ${propio.perfil}`, async (t) => {
      const pedidas: string[] = [];
      const c = await entrar(t, { funciones: { asistente_charla_crear: (args) => (pedidas.push(args.p_perfil), uid("e9", propio)) } });
      ok(await c.pedir(charlas.POST, { ruta, perfil: propio.perfil, cuerpo: { mensajes: pregunta } }));
      assert.deepEqual(pedidas, [propio.perfil]);
    });
  }
});

/** La pantalla de chats de cada perfil, como la manda el panel. */
const pantalla = (r: Rubro) => (r.perfil === "juridico" ? "/inbox" : `/panel/${r.perfil}/chats`);
const pausadas = async () => ({ tablas: { campaigns: (await datos()).campaigns.map((f) => ({ ...f, status: "pausada" })) } });

test("jarvis/mensaje: la pantalla de un perfil no puede pedir otro", async (t) => {
  const ruta = "/api/jarvis/mensaje";
  await t.test("se rechaza", async (t) => {
    const c = await entrar(t);
    const antes = c.foto();
    const r = await c.pedir(jarvisMensaje.POST, { ruta, perfil: JUR.perfil, cuerpo: { perfil: MKT.perfil, ruta: pantalla(JUR), mensajes: pregunta } });
    rechazado(c, antes, r, [MKT.marca], 400, /perfil no coincide con la pantalla/);
  });
  // Sin clave de IA contesta por reglas con las cifras del panel: solo las del perfil.
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`contraprueba: en la pantalla de ${propio.perfil} contesta con lo suyo`, async (t) => {
      const c = await entrar(t, await pausadas());
      soloLoPropio(await c.pedir(jarvisMensaje.POST, { ruta, perfil: propio.perfil, cuerpo: { ruta: pantalla(propio), mensajes: pregunta } }), propio, ajeno);
    });
  }
});

test("jarvis/mensaje: con «Este perfil», el modelo no puede pasarse a otro", async (t) => {
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil}`, async (t) => {
      const c = await entrar(t, {
        entorno: { GEMINI_API_KEY: "valor-de-prueba" },
        externo: geminiUsa([
          { name: "resumen_perfil", args: { perfil: ajeno.perfil } },
          { name: "resumen_perfil", args: {} },
          { name: "proponer_pausa_campana", args: {} },
        ]),
      });
      const r = await c.pedir(jarvisMensaje.POST, { ruta: "/api/jarvis/mensaje", perfil: propio.perfil, cuerpo: { ruta: pantalla(propio), mensajes: orden } });
      ok(r);
      assert.ok(!r.texto.includes(ajeno.marca));
      soloLoPropioEnLaCharla(c, propio, ajeno);
    });
  }
});

/** Más de todo en Marketing, para que ninguna cuenta coincida con la de Jurídico. */
async function cuentasDeJarvis() {
  olvidarCifras();
  const d = await datos();
  const ahora = new Date().toISOString();
  const veces = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
  const cuantos = (r: Rubro) => (r === JUR ? { captados: 1, hechas: 1, propuestas: 1, enviados: 2, respondieron: 1 } : { captados: 3, hechas: 2, propuestas: 2, enviados: 4, respondieron: 3 });
  return {
    tablas: {
      // Cada captado, además, está esperando que le conteste una persona.
      contacts: [JUR, MKT].flatMap((r) => veces(cuantos(r).captados, (i) => ({ id: uid(`4${i}`, r), rubro_id: r.id, area: r.area, full_name: `Persona ${r.marca}`, phone: `549110000${i}00${r.n}`, qualification_data: {}, created_at: ahora }))),
      conversations: [JUR, MKT].flatMap((r) => veces(cuantos(r).captados, (i) => ({ id: uid(`5${i}`, r), contact_id: uid(`4${i}`, r), area: r.area, status: "requiere_atencion_humana", ai_enabled: false, last_message_at: ahora, wasender_line_id: null, created_at: ahora }))),
      messages: [JUR, MKT].flatMap((r) => veces(cuantos(r).captados, (i) => ({ id: uid(`3${i}`, r), conversation_id: uid(`5${i}`, r), direction: "entrante", sender_type: "prospecto", message_type: "text", body: `Sigo esperando (${r.marca})`, duplicate_of: null, created_at: ahora }))),
      opportunities: [JUR, MKT].flatMap((r) => veces(cuantos(r).captados, (i) => ({ id: uid(`9${i}`, r), rubro_id: r.id, contact_id: uid(`4${i}`, r), conversation_id: uid(`5${i}`, r), area: r.area, capture_state: "captado", derivation_state: "no_derivado", attention_state: "requiere_humano", attention_category: null, contact_state: "respondio", followup_state: "ninguno", ultima_palabra: "persona", posible_captacion: false, review_required: false, captured_at: ahora, last_inbound_at: ahora, updated_at: ahora, created_at: ahora }))),
      asistente_acciones: [JUR, MKT].flatMap((r) => [
        ...veces(cuantos(r).propuestas, (i) => ({ ...d.asistente_acciones[0], id: uid(`8${i}`, r), rubro_id: r.id, titulo: `Propuesta ${r.marca}`, resumen: `Resumen ${r.marca}` })),
        ...veces(cuantos(r).hechas, (i) => ({ ...d.asistente_acciones[0], id: uid(`7${i}`, r), rubro_id: r.id, titulo: `Hecha ${r.marca}`, resumen: `Resumen ${r.marca}`, estado: "ejecutada", decidida_at: ahora })),
      ]),
      campaign_contacts: [JUR, MKT].flatMap((r) => veces(cuantos(r).enviados, (i) => ({ id: uid(`6${i}`, r), campaign_id: uid("b2", r), status: i < cuantos(r).respondieron ? "respondio" : "enviado", sent_at: ahora }))),
    },
  };
}

test("jarvis/parte: las cifras son del perfil", async (t) => {
  for (const [propio, ajeno, captados, hechas, propuestas] of [[JUR, MKT, 1, 1, 1], [MKT, JUR, 3, 2, 2]] as const) {
    await t.test(`desde ${propio.perfil}`, async (t) => {
      const c = await entrar(t, await cuentasDeJarvis());
      const r = await c.pedir(jarvisParte.GET, { ruta: "/api/jarvis/parte", perfil: propio.perfil });
      soloLoPropio(r, propio, ajeno);
      const { parte, pendientes } = JSON.parse(r.texto);
      const anillo = (clave: string) => parte.anillos.find((a: { clave: string }) => a.clave === clave);
      assert.equal(anillo("captados").valor, captados);
      assert.equal(anillo("chats").valor, captados, "esperan respuesta");
      assert.deepEqual([anillo("tareas").valor, anillo("tareas").nota], [propuestas, `${hechas} resuelta${hechas === 1 ? "" : "s"} hoy`]);
      assert.equal(pendientes.length, propuestas);
      assert.ok(parte.decisiones.some((x: { texto: string }) => x.texto.startsWith(`Derivar ${captados} captado`)), JSON.stringify(parte.decisiones));
    });
  }
});

test("jarvis/tablero: gráficos y campañas del perfil", async (t) => {
  for (const [propio, ajeno, captados, enviados, respondieron] of [[JUR, MKT, 1, 2, 1], [MKT, JUR, 3, 4, 3]] as const) {
    await t.test(`desde ${propio.perfil}`, async (t) => {
      // El tablero se guarda dos minutos en memoria (las pruebas de arriba ya lo armaron): se pide más tarde.
      t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 10 * 60_000 });
      const c = await entrar(t, await cuentasDeJarvis());
      const r = await c.pedir(jarvisTablero.GET, { ruta: "/api/jarvis/tablero", perfil: propio.perfil });
      soloLoPropio(r, propio, ajeno);
      const j = JSON.parse(r.texto);
      assert.equal(j.captadosPorDia.reduce((n: number, p: { valor: number }) => n + p.valor, 0), captados);
      assert.deepEqual(j.campanas, [{ nombre: `Campaña ${propio.marca}`, enviados, respondieron }]);
      // Los enviados por día filtran por la campaña embebida, que la base falsa no suma: se mira el filtro pedido.
      const areas = c.base.pedidos.map((p) => p.url.searchParams.get("campaigns.area")).filter(Boolean);
      assert.ok(areas.length > 0 && areas.every((a) => a!.includes(propio.area) && !a!.includes(ajeno.area)), areas.join(" "));
    });
  }
});

test("laboratorio/historial", async (t) => {
  await listado(t, historial.GET, "/api/laboratorio/historial");
});

test("laboratorio/simular: un rol de otro perfil no se prueba", async (t) => {
  await cruzado(
    t,
    [400, /rol no es de este perfil/],
    simular.POST,
    (r) => ({ ruta: "/api/laboratorio/simular", cuerpo: { mensajes: ["Hola, quiero consultar"], roles: [uid("a5", r)] } }),
    (c, r) => {
      ok(r);
      assert.ok(enviadoALaIA(c).includes(`Instrucciones ${MKT.marca}`));
      assert.ok(!enviadoALaIA(c).includes(JUR.marca));
      fichaPropia(c, MKT, JUR);
    },
    conFichas(),
  );
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`el conocimiento que usa ${propio.perfil} es el suyo`, async (t) => {
      const c = await entrar(t, conFichas());
      ok(await c.pedir(simular.POST, { ruta: "/api/laboratorio/simular", perfil: propio.perfil, cuerpo: { mensajes: ["Quiero consultar"] } }));
      fichaPropia(c, propio, ajeno);
    });
  }
});

// ---------------------------------------------------------------------------
// Conocimiento del bot y laboratorio (perfiles/*)
// ---------------------------------------------------------------------------

const CONOCIMIENTO = "/api/perfiles/conocimiento";
const LAB = "/api/perfiles/laboratorio";

const conLaboratorio = (extra: Parameters<typeof entrar>[1] = {}) => ({ ...extra, tablas: { ...tablasDeLaboratorio(), ...extra.tablas } });
const itemDe = (c: Contexto, clave: string) => c.base.filas("bot_knowledge_items").find((f) => f.clave === clave)!;
const editar = (clave: string, extra: Record<string, unknown> = {}) => ({ ruta: CONOCIMIENTO, cuerpo: { accion: "editar", version: 2, clave, titulo: "Título nuevo", ...extra } });

test("perfiles/conocimiento editar: la ficha de un rubro no se cambia desde otro", async (t) => {
  for (const [propio, ajeno] of AMBOS) {
    const clave = `ficha-${ajeno.perfil}`;
    await t.test(`desde la página de ${propio.perfil}`, async (t) => {
      const c = await entrar(t, conLaboratorio());
      const antes = c.foto();
      const r = await pedirDesde(conocimientoVersiones.POST, { pagina: pestana(propio), ...editar(clave) });
      rechazado(c, antes, r, [ajeno.marca], 403, /de otro perfil/);
    });
    await t.test(`con ${propio.perfil} dicho solo en el cuerpo`, async (t) => {
      const c = await entrar(t, conLaboratorio());
      const antes = c.foto();
      const r = await pedirDesde(conocimientoVersiones.POST, { pagina: "/laboratorio", ...editar(clave, { perfil: propio.perfil }) });
      rechazado(c, antes, r, [ajeno.marca], 403, /de otro perfil/);
    });
  }
  for (const pagina of [pestana(MKT), ...GENERALES]) {
    await t.test(`contraprueba: desde ${pagina} se edita`, async (t) => {
      const c = await entrar(t, conLaboratorio());
      ok(await pedirDesde(conocimientoVersiones.POST, { pagina, ...editar(`ficha-${MKT.perfil}`) }));
      assert.equal(itemDe(c, `ficha-${MKT.perfil}`).titulo, "Título nuevo");
    });
  }
  for (const clave of ["ficha-comun", "ficha-suelta"]) {
    await t.test(`${clave}: la comparten todos y se edita como hasta ahora`, async (t) => {
      const c = await entrar(t, conLaboratorio());
      ok(await pedirDesde(conocimientoVersiones.POST, { pagina: pestana(MKT), ...editar(clave) }));
      assert.equal(itemDe(c, clave).titulo, "Título nuevo");
    });
  }
  await t.test("si no se puede leer de qué rubro es, no se cambia nada", async (t) => {
    t.mock.method(console, "error", () => {});
    const c = await entrar(t, conLaboratorio({ esquema: { bot_knowledge_items: { columnas: ["version", "clave", "titulo", "updated_at", "updated_by"] } } }));
    const antes = c.foto();
    const r = await pedirDesde(conocimientoVersiones.POST, { pagina: pestana(MKT), ...editar(`ficha-${MKT.perfil}`) });
    assert.equal(r.status, 500, r.texto);
    assert.deepEqual(c.base.tablas, antes);
  });
});

test("perfiles/conocimiento GET: si no se sabe de quién es cada versión, con un perfil van solo la 1 y la 2", async (t) => {
  const anotado: unknown[][] = [];
  t.mock.method(console, "error", (...a: unknown[]) => void anotado.push(a));
  await entrar(
    t,
    conLaboratorio({
      // Sin la columna `rubros`, esa lectura falla.
      esquema: { bot_lab_versiones: { columnas: ["version"] } },
      funciones: { conocimiento_estadisticas: () => [], conocimiento_fichas: () => [] },
    }),
  );
  const r = await pedirDesde(conocimientoVersiones.GET, { pagina: pestana(MKT), ruta: CONOCIMIENTO });
  ok(r);
  const j = JSON.parse(r.texto);
  assert.deepEqual(j.versiones.map((v: { version: number }) => v.version), [1, 2]);
  assert.deepEqual(j.perfiles.map((p: { rubro: string }) => p.rubro), [MKT.perfil]);
  assert.ok(anotado.some((a) => String(a[0]).includes("[conocimiento]")), "la falla queda en el registro");
});

test("perfiles/laboratorio GET: la página de un perfil ve su biblioteca y sus corridas; las generales, las dos", async (t) => {
  const ver = (pagina: string, consulta: string) => pedirDesde(laboratorio.GET, { pagina, ruta: `${LAB}?${consulta}` });
  for (const vista of ["biblioteca", "simulaciones"]) {
    for (const [propio, ajeno] of AMBOS) {
      await t.test(`${vista} desde ${propio.perfil}`, async (t) => {
        await entrar(t, conLaboratorio());
        soloLoPropio(await ver(pestana(propio), `vista=${vista}`), propio, ajeno);
      });
    }
    for (const pagina of GENERALES) {
      await t.test(`${vista} desde ${pagina}`, async (t) => {
        await entrar(t, conLaboratorio());
        const r = await ver(pagina, `vista=${vista}`);
        ok(r);
        assert.ok(r.texto.includes(JUR.marca) && r.texto.includes(MKT.marca), r.texto.slice(0, 300));
      });
    }
    await t.test(`${vista} con un perfil que no existe`, async (t) => {
      await entrar(t, conLaboratorio());
      const r = await ver(pestana(MKT), `vista=${vista}&perfil=otro`);
      assert.equal(r.status, 400, r.texto);
      assert.match(JSON.parse(r.texto).error, /Perfil no válido/);
    });
  }
  const corrida = `vista=simulacion&id=${uid("c8", MKT)}`;
  await t.test("una corrida ajena no se abre", async (t) => {
    const c = await entrar(t, conLaboratorio());
    const antes = c.foto();
    rechazado(c, antes, await ver(pestana(JUR), corrida), [MKT.marca], 404, /No existe esa simulación en este perfil/);
  });
  for (const pagina of [pestana(MKT), ...GENERALES]) {
    await t.test(`contraprueba: la corrida se abre desde ${pagina}`, async (t) => {
      await entrar(t, conLaboratorio());
      const r = await ver(pagina, corrida);
      ok(r);
      assert.ok(r.texto.includes(`Corrida ${MKT.marca}`));
    });
  }
});

test("perfiles/laboratorio POST: sin perfil en el cuerpo, vale el de la página", async (t) => {
  const modelo = identificadorModelo();
  const version = versionDe(MKT);
  const deLaVersion = (c: Contexto) => c.base.filas("bot_lab_versiones").find((f) => f.version === version)!;
  const acciones: [string, Record<string, unknown>, (c: Contexto, creadas: string[][]) => unknown, unknown][] = [
    ["archivar_version", { accion: "archivar_version", version, nota: "motivo" }, (c) => !!deLaVersion(c).archived_at, true],
    ["modelo_version", { accion: "modelo_version", version, modelo }, (c) => deLaVersion(c).modelo, modelo],
    ["crear_version", { accion: "crear_version", nombre: "Versión nueva", base_version: 2, rubros: [MKT.perfil], tono: "Más corto y claro" }, (_c, creadas) => creadas, [[MKT.perfil]]],
  ];
  for (const [nombre, cuerpo, mirar, queda] of acciones) {
    const pedir = async (t: TestContext, pagina: string) => {
      const creadas: string[][] = [];
      const c = await entrar(t, conLaboratorio({ funciones: { laboratorio_crear_version: (a) => (creadas.push(a.p_rubros), 9) } }));
      const antes = c.foto();
      const r = await pedirDesde(laboratorio.POST, { pagina, ruta: LAB, cuerpo });
      return { c, antes, r, creadas };
    };
    await t.test(`${nombre}: desde la página de otro perfil se rechaza`, async (t) => {
      const { c, antes, r, creadas } = await pedir(t, pestana(JUR));
      rechazado(c, antes, r, [MKT.marca], 403, /de otro perfil/);
      assert.deepEqual(creadas, []);
    });
    for (const pagina of [pestana(MKT), ...GENERALES]) {
      await t.test(`${nombre}: contraprueba desde ${pagina}`, async (t) => {
        const { c, r, creadas } = await pedir(t, pagina);
        ok(r);
        assert.deepEqual(mirar(c, creadas), queda);
      });
    }
  }
  for (const accion of ["volver_atras", "rol_copia_editada", "copiar_rol", "cortar_ab"]) {
    await t.test(`${accion}: sigue pidiendo el perfil en el cuerpo`, async (t) => {
      const c = await entrar(t, conLaboratorio());
      const antes = c.foto();
      const r = await pedirDesde(laboratorio.POST, { pagina: pestana(MKT), ruta: LAB, cuerpo: { accion, id: uid("c9", MKT), rol_id: uid("a5", MKT), destino: MKT.perfil, confirmado: true } });
      rechazado(c, antes, r, [MKT.marca], 400, /Falta el perfil/);
    });
  }
});

// El perfil dicho solo en el cuerpo, desde una pantalla que no dice ninguno.

test("perfiles/laboratorio simular: con el perfil solo en el cuerpo, los rubros tienen que ser de ese perfil", async (t) => {
  const conClave = () => conLaboratorio({ entorno: { GEMINI_API_KEY: "valor-de-prueba" } });
  const simularComo = (perfil: Rubro) => ({ pagina: "/laboratorio", ruta: LAB, cuerpo: { accion: "simular", perfil: perfil.perfil, rubros: [MKT.perfil], version: versionDe(MKT) } });
  await t.test("otro perfil se rechaza", async (t) => {
    const c = await entrar(t, conClave());
    const antes = c.foto();
    rechazado(c, antes, await pedirDesde(laboratorio.POST, simularComo(JUR)), [MKT.marca], 403, /de otro perfil/);
  });
  await t.test("contraprueba: el perfil dueño", async (t) => {
    const c = await entrar(t, conClave());
    // Fuera de Next, `after` no existe: se mira que la corrida haya quedado anotada.
    const r = await pedirDesde(laboratorio.POST, simularComo(MKT));
    assert.equal(c.base.filas("bot_lab_simulaciones").length, 3, r.texto);
  });
});

test("cerebro/pendientes PATCH: con el perfil solo en el cuerpo, lo de otro no se cambia", async (t) => {
  const marcar = (perfil: Rubro) => ({ pagina: "/cerebro", ...accionSobre(uid("f3", MKT), "hecho", { perfil: perfil.perfil }) });
  await t.test("otro perfil se rechaza", async (t) => {
    const c = await entrar(t, await conPendientes());
    const antes = c.foto();
    rechazado(c, antes, await pedirDesde(pendientes.PATCH, marcar(JUR)), [MKT.marca], 403, /de otro perfil/);
  });
  await t.test("contraprueba: el perfil dueño", async (t) => {
    const c = await entrar(t, await conPendientes());
    ok(await pedirDesde(pendientes.PATCH, marcar(MKT)));
    assert.equal(fila(c, "cerebro_pendientes", uid("f3", MKT)).estado, "hecho");
  });
});

test("perfiles/laboratorio resumen: las fichas comunes y sin rubro cuentan en cada perfil", async (t) => {
  for (const [pagina, fichas] of [[pestana(JUR), 3], [pestana(MKT), 3], ["/laboratorio", 4]] as const) {
    await t.test(pagina, async (t) => {
      await entrar(t, conLaboratorio());
      const r = await pedirDesde(laboratorio.GET, { pagina, ruta: `${LAB}?vista=resumen` });
      ok(r);
      assert.equal(JSON.parse(r.texto).versiones.find((v: { version: number }) => v.version === 2).fichas, fichas);
    });
  }
});
