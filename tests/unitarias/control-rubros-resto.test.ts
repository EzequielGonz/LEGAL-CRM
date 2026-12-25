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
import * as roles from "@/app/api/agentes/roles/route";
import * as simulador from "@/app/api/agentes/simulador/route";
import { CASOS } from "@/lib/agentes/casos";
import { claveInstagramEnlace } from "@/lib/redes/instagram-enlace";
import { verificarEstado } from "@/lib/seo/search-console";
import { nadaDelOtro, type Contexto, type Pedir, type Respuesta } from "./soporte/separacion";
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
  datos,
  uid,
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

/** Pedido sobre algo de Marketing: desde Jurídico se rechaza sin tocar nada; desde Marketing pasa. */
async function cruzado(
  t: TestContext,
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
    nadaDelOtro(c, antes, r, [MKT.marca]);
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
  await cruzado(
    t,
    asignaciones.POST,
    (r) => ({ ruta, cuerpo: { area: r.area, clave: bot(r), version: 1, estado: "pausada", pin: PIN } }),
    (c, r) => {
      ok(r);
      assert.equal(fila(c, "agent_assignments", uid("a3", MKT)).estado, "pausada");
    },
  );
  await t.test("un bot de otro perfil no se asigna en un área propia", async (t) => {
    const c = await entrar(t);
    const antes = c.foto();
    const r = await c.pedir(asignaciones.POST, { ruta, perfil: JUR.perfil, cuerpo: { area: JUR.area, clave: bot(MKT), version: 1, estado: "pausada", pin: PIN } });
    nadaDelOtro(c, antes, r, [MKT.marca]);
  });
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
    nadaDelOtro(c, antes, r, [MKT.marca]);
  });
});

test("agentes/entrenamiento", async (t) => {
  const ruta = "/api/agentes/entrenamiento";
  await listado(t, entrenamiento.GET, ruta);
  for (const accion of ["descartar", "aprobar"] as const) {
    await t.test(accion, async (t) => {
      await cruzado(
        t,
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
    evaluacion.POST,
    (r) => ({ ruta, cuerpo: { clave: bot(r), proveedor: "simulado" } }),
    (_c, r) => ok(r),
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
      pedidos.PATCH,
      (r) => ({ ruta, metodo: "PATCH", cuerpo: { id: uid("a4", r), estado: "resuelto" } }),
      (c, r) => {
        ok(r);
        assert.equal(fila(c, "agent_requests", uid("a4", MKT)).estado, "resuelto");
      },
    );
  });
});

test("agentes/probar-real", async (t) => {
  const ruta = "/api/agentes/probar-real";
  for (const [campo, tipo] of [["base_id", "b1"], ["campaign_id", "b2"]] as const) {
    await t.test(campo, async (t) => {
      await cruzado(
        t,
        probarReal.POST,
        (r) => ({ ruta, cuerpo: { [campo]: uid(tipo, r), mensajes: ["Hola, quiero consultar"] } }),
        (c, r) => {
          ok(r);
          assert.ok(enviadoALaIA(c).includes(MKT.marca));
          assert.ok(!enviadoALaIA(c).includes(JUR.marca), "el bot de un perfil no lleva nada del otro");
        },
        conIA,
      );
    });
  }
});

test("agentes/publicar", async (t) => {
  await cruzado(
    t,
    publicar.POST,
    (r) => ({ ruta: "/api/agentes/publicar", cuerpo: { clave: bot(r), version: 1, publicacion: "pausado", pin: PIN } }),
    (c, r) => {
      ok(r);
      assert.equal(fila(c, "agent_library", uid("a1", MKT)).publicacion, "pausado");
    },
  );
});

test("agentes/resumen", async (t) => {
  for (const [propio, ajeno] of AMBOS) {
    await t.test(`desde ${propio.perfil} las cifras son las propias`, async (t) => {
      const c = await entrar(t);
      const r = await c.pedir(resumen.GET, { ruta: "/api/agentes/resumen", perfil: propio.perfil });
      soloLoPropio(r, propio, ajeno);
      const cifras = JSON.parse(r.texto);
      assert.equal(cifras.pedidosAbiertos, 1);
      assert.equal(cifras.roles.total, 1);
    });
  }
});

test("agentes/roles: listar, guardar y cargar a una base o campaña", async (t) => {
  const ruta = "/api/agentes/roles";
  await listado(t, roles.GET, ruta);
  await t.test("editar un rol", async (t) => {
    await cruzado(
      t,
      roles.POST,
      (r) => ({ ruta, cuerpo: { accion: "guardar", id: uid("a5", r), nombre: "Rol editado", objetivo: "Objetivo editado", tono: "claro", instrucciones: "Instrucciones editadas del rol." } }),
      (c, r) => {
        ok(r);
        assert.equal(fila(c, "agent_roles", uid("a5", MKT)).nombre, "Rol editado");
      },
    );
  });
  for (const [accion, campo, tipo, tabla] of [["asignar", "base_id", "b1", "imported_bases"], ["asignar_campana", "campaign_id", "b2", "campaigns"]] as const) {
    await t.test(accion, async (t) => {
      await cruzado(
        t,
        roles.POST,
        (r) => ({ ruta, cuerpo: { accion, [campo]: uid(tipo, r), rol_id: uid("a5", r) } }),
        (c, r) => {
          ok(r);
          assert.equal(fila(c, tabla, uid(tipo, MKT)).agent_role_id, uid("a5", MKT));
        },
      );
    });
  }
});

test("agentes/simulador", async (t) => {
  const ruta = "/api/agentes/simulador";
  await listado(t, simulador.GET, ruta);
  await t.test("probar un bot", async (t) => {
    await cruzado(
      t,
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
    nadaDelOtro(c, antes, r, [MKT.marca]);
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
    nadaDelOtro(c, antes, r, [MKT.marca]);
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
    await cruzado(t, tarea.PATCH, pedido("aprobar"), (c, r) => {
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

test("cerebro/pendientes: un pendiente de un rubro solo se delega a ese rubro", async (t) => {
  const delegar = (a: Rubro) => ({ ruta: "/api/cerebro/pendientes", metodo: "PATCH", cuerpo: { id: uid("f3", MKT), accion: "delegar", alcance: { tipo: "rubros", rubros: [a.perfil] } } });
  await t.test("a otro rubro se rechaza", async (t) => {
    const c = await entrar(t);
    const antes = c.foto();
    const r = await c.pedir(pendientes.PATCH, { ...delegar(JUR), perfil: JUR.perfil });
    nadaDelOtro(c, antes, r, [MKT.marca]);
  });
  await t.test("contraprueba: al rubro dueño pasa", async (t) => {
    const c = await entrar(t);
    ok(await c.pedir(pendientes.PATCH, { ...delegar(MKT), perfil: MKT.perfil }));
    assert.deepEqual(nuevas(c, "bandeja_claude", 2).map((f) => f.rubro_id), [MKT.id]);
  });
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
    nadaDelOtro(c, antes, r, [MKT.marca]);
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

test("jarvis/parte", async (t) => {
  await listado(t, jarvisParte.GET, "/api/jarvis/parte");
});

test("jarvis/tablero", async (t) => {
  await listado(t, jarvisTablero.GET, "/api/jarvis/tablero");
});

test("laboratorio/historial", async (t) => {
  await listado(t, historial.GET, "/api/laboratorio/historial");
});

test("laboratorio/simular: un rol de otro perfil no se prueba", async (t) => {
  await cruzado(
    t,
    simular.POST,
    (r) => ({ ruta: "/api/laboratorio/simular", cuerpo: { mensajes: ["Hola"], roles: [uid("a5", r)] } }),
    (c, r) => {
      ok(r);
      assert.ok(enviadoALaIA(c).includes(`Instrucciones ${MKT.marca}`));
      assert.ok(!enviadoALaIA(c).includes(JUR.marca));
    },
    conIA,
  );
});
