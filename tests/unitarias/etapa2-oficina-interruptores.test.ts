/**
 * Etapa 2 (25/12): interruptores separados por rubro. Mirar no es actuar; si el permiso no se conoce, se frena; y el
 * texto de cada interruptor dice lo mismo que hace el código.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluarAccion, MOTIVO_PAUSA_DESCONOCIDA, RUTAS_PROTEGIDAS, type EntradaArnes } from "@/lib/oficina/empresa/arnes";
import {
  accionesQueFrena,
  cambiosDeInterruptor,
  INTERRUPTOR_DE,
  INTERRUPTORES,
  leerPedidoInterruptor,
  miraElRubro,
  permisoPara,
  permisosDe,
  permisosDesconocidos,
  textoQueFrena,
  textoQueNoFrena,
  type AccionDeRubro,
  type FilaInterruptores,
} from "@/lib/oficina/empresa/interruptores";
import { cambiarInterruptor, estadoInterruptores, leerPermisosDelRubro } from "@/lib/oficina/empresa/interruptores-servidor";
import { ejecutarOrdenDeCampana } from "@/lib/cerebro/manos/campanas-servidor";
import { ejecutarPublicacionRedes, leerRedesDelRubro } from "@/lib/cerebro/manos/redes-servidor";
import { estadoDeLinea, pausaDeLinea } from "@/lib/cerebro/manos/linea-servidor";
import { avisosDeSentidos, mejorLinea, motivoSinLinea, ordenesDeRubro, type SentidoLinea } from "@/lib/cerebro/orquestador";
import { SLUGS_PERFIL } from "@/lib/marca";
import { RUBRO_IDS } from "@/lib/rubros";
import { PATCH } from "@/app/api/oficina/empresa/interruptores/route";
import { signSession } from "@/lib/acceso/session";
import { fetchFalso, type ReglaFetch } from "./soporte/base-falsa";

const AHORA = new Date("2026-12-22T15:00:00Z"); // martes a las 12 de Argentina
const ACCIONES = Object.keys(INTERRUPTOR_DE) as AccionDeRubro[];
const TODO: FilaInterruptores = { rubro: "juridico", encendida: false, supervision: true, propuestas: true, salidas: true, publicacion: true, salidas_vence_at: null, publicacion_vence_at: null };

const callar = (t: import("node:test").TestContext) => {
  t.mock.method(console, "error", () => undefined);
  t.mock.method(console, "warn", () => undefined);
};

test("sin la 0722 todo vale como hoy: los tres que actúan heredan el interruptor viejo y la supervisión sigue", () => {
  for (const encendida of [true, false]) {
    const p = permisosDe({ rubro: "juridico", encendida }, AHORA);
    assert.equal(p.estado, "conocido");
    if (p.estado !== "conocido") return;
    assert.equal(p.separados, false);
    assert.equal(p.supervision.prendido, true);
    for (const a of ACCIONES) assert.equal(permisoPara(p, a).ok, encendida, a);
  }
  // Recién aplicada la 0722 (todo en NULL) da lo mismo.
  const nueva = permisosDe({ ...TODO, encendida: true, supervision: null, propuestas: null, salidas: null, publicacion: null }, AHORA);
  assert.ok(nueva.estado === "conocido" && nueva.separados && ACCIONES.every((a) => permisoPara(nueva, a).ok));
});

test("cada interruptor frena exactamente las acciones que dice, y el texto nombra esas y ninguna otra", () => {
  const palabra: Record<AccionDeRubro, RegExp> = { lanzar_campana: /campañas nuevas/, recontactar: /recontactos/, subir_plantilla: /plantillas/, cambiar_bot: /versión del bot/, publicar_en_redes: /publicaciones/ };
  for (const i of INTERRUPTORES) {
    const p = permisosDe({ ...TODO, [i]: false }, AHORA);
    const frenadas = ACCIONES.filter((a) => !permisoPara(p, a).ok);
    assert.deepEqual(frenadas.sort(), [...accionesQueFrena(i)].sort(), i);
    for (const a of ACCIONES) assert.equal(palabra[a].test(textoQueFrena(i)), frenadas.includes(a), `${i} · ${a}`);
  }
});

test("mirar no es actuar: con la supervisión prendida y lo demás apagado, mira y no hace nada", () => {
  const p = permisosDe({ ...TODO, propuestas: false, salidas: false, publicacion: false }, AHORA);
  assert.equal(miraElRubro(p), true);
  assert.ok(ACCIONES.every((a) => !permisoPara(p, a).ok));
  assert.equal(miraElRubro(permisosDe({ ...TODO, supervision: false }, AHORA)), false);
});

test("permiso vencido o con una fecha que no se entiende: frena; vigente: deja", () => {
  const con = (salidas_vence_at: string) => permisoPara(permisosDe({ ...TODO, salidas_vence_at }, AHORA), "lanzar_campana");
  assert.equal(con("2026-12-23T00:00:00Z").ok, true);
  for (const f of ["2026-12-22T15:00:00Z", "2026-12-01T00:00:00Z", "cualquier cosa"]) {
    const r = con(f);
    assert.ok(!r.ok && /venció/.test(r.motivo), f);
  }
});

test("permiso desconocido: frena toda acción, explica por qué y conserva las lecturas", () => {
  const p = permisosDesconocidos("No se pudo leer el permiso de este rubro.");
  assert.equal(miraElRubro(p), true);
  for (const a of ACCIONES) {
    const r = permisoPara(p, a);
    assert.ok(!r.ok && /No se pudo leer/.test(r.motivo) && /atención a mano/.test(r.motivo), a);
  }
});

test("permiso desconocido en las manos: no se crea campaña ni publicación", async (t) => {
  callar(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "empresa_arnes_rubro", falla: {} }]);
  assert.equal((await leerPermisosDelRubro("juridico")).estado, "desconocido");
  const base = { clave: "k", rubro: "juridico", lineaId: "l", cantidad: 5, aprobadaAt: AHORA.toISOString() };
  for (const tipo of ["lanzar_campana", "recontactar"]) {
    const r = await ejecutarOrdenDeCampana({ ...base, tipo } as any, AHORA);
    assert.equal(r.estado, "rechazada");
    assert.match(r.texto, /No se pudo leer el permiso/);
  }
  assert.equal((await ejecutarPublicacionRedes({ ...base, tipo: "publicar_en_redes" } as any, AHORA)).estado, "rechazada");
  assert.ok(!pedidos.some((p) => p.metodo !== "GET" && (p.tabla === "campaigns" || p.tabla === "content_pieces")));
});

test("redes: si el permiso se apaga, vence o no se lee, o hay pausa, entre una pieza y otra, la segunda no sale", async (t) => {
  callar(t);
  const pieza = (id: string) => ({ id, rubro_id: RUBRO_IDS.juridico, canal: "facebook", formato: "post", titulo: "Titular de prueba", texto: "Texto de prueba para la pieza.", cta_url: "https://prueba.invalid/consulta", media: [{ tipo: "imagen", ref: `https://panel.prueba.invalid/piezas/${id}/1.png`, alt: "Imagen de prueba" }], afirmaciones: [] });
  const pausa = (outbound: boolean) => [{ value: { ai_replies_paused: false, outbound_automations_paused: outbound } }];
  const orden = { clave: "k", tipo: "publicar_en_redes", rubro: "juridico", cantidad: 2, aprobadaAt: AHORA.toISOString() } as any;
  const correr = async (cambio: ReglaFetch[], o = orden) => {
    const { pedidos } = fetchFalso(
      t,
      [
        ...cambio,
        { tabla: "empresa_arnes_rubro", filas: [TODO] },
        { tabla: "system_settings", filas: pausa(false) },
        { tabla: "content_policies", filas: [{ rubro_id: RUBRO_IDS.juridico, canal: "facebook", habilitada: true, calendario_pausado: false, proveedor: "metricool", destino_ref: "12345", ctas: [{ tipo: "consulta", url: "https://prueba.invalid/consulta" }], zona_horaria: "America/Argentina/Buenos_Aires" }] },
        { tabla: "content_pieces", metodo: "GET", cuando: (p) => p.url.searchParams.get("estado") === "eq.lista", filas: [pieza("p1"), pieza("p2")] },
        { tabla: "content_pieces", metodo: "PATCH", filas: [{ id: "p" }] },
      ],
      { entorno: { METRICOOL_USER_TOKEN: "token-de-prueba", METRICOOL_USER_ID: "99", NEXT_PUBLIC_APP_URL: "https://panel.prueba.invalid" }, externo: () => Response.json({ data: { id: "mc-1" } }) }
    );
    const r = await ejecutarPublicacionRedes(o, AHORA);
    return { r, metricool: pedidos.filter((p) => !p.tabla).length };
  };
  const control = await correr([]);
  assert.equal(control.metricool, 2, control.r.texto);

  // El permiso se lee al empezar y antes de cada pieza: las dos primeras lecturas lo encuentran prendido.
  const bien: ReglaFetch = { tabla: "empresa_arnes_rubro", filas: [TODO], veces: 2 };
  const casos: [ReglaFetch[], RegExp][] = [
    [[bien, { tabla: "empresa_arnes_rubro", filas: [{ ...TODO, publicacion: false }] }], /apagada/],
    [[bien, { tabla: "empresa_arnes_rubro", filas: [{ ...TODO, publicacion_vence_at: "2020-01-01T00:00:00Z" }] }], /venció/],
    [[bien, { tabla: "empresa_arnes_rubro", falla: {} }], /No se pudo leer el permiso/],
    [[{ tabla: "system_settings", filas: pausa(false), veces: 1 }, { tabla: "system_settings", filas: pausa(true) }], /pausa general/i],
  ];
  for (const [cambio, motivo] of casos) {
    const { r, metricool } = await correr(cambio);
    assert.equal(metricool, 1, String(motivo));
    assert.equal(r.cantidad, 1);
    assert.match(r.texto, motivo);
  }
  for (const aprobadaAt of [undefined, "2026-12-22T14:40:00Z"]) {
    const { r, metricool } = await correr([], { ...orden, aprobadaAt });
    assert.equal(metricool, 0);
    assert.match(r.texto, /La aprobación venció/);
  }
});

test("«Supervisión» avisa que el control de los cambios de bot sigue corriendo", () => {
  assert.match(textoQueNoFrena("supervision"), /volver atrás una versión del bot/);
});

test("en la preview con la base de producción las manos no hacen nada", async (t) => {
  callar(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "empresa_arnes_rubro", filas: [TODO] }], { entorno: { VERCEL_ENV: "preview" } });
  const r = await ejecutarOrdenDeCampana({ clave: "k", tipo: "lanzar_campana", rubro: "juridico", lineaId: "l", cantidad: 5 } as any, AHORA);
  assert.match(r.texto, /preview/);
  assert.equal(pedidos.filter((p) => p.metodo !== "GET").length, 0);
});

// ------------------------------------------------------------------------------------------- pausa de la línea

const LINEA: SentidoLinea = { lineaId: "l", etiqueta: "Principal", calidad: "verde", conectada: true, tierMeta: null, enviadosHoyPerfil: 0, pausadaHasta: null, recientes: { enviados: 0, con131049: 0, bajas: 0 }, plantillasAprobadas: 1 };

test("OF-7: si no se puede leer la pausa de la línea, no queda como «sin pausa»", async (t) => {
  callar(t);
  fetchFalso(t, [{ tabla: "empresa_arnes_linea", falla: {} }]);
  assert.deepEqual(await pausaDeLinea("l"), { conocida: false });
  const e = await estadoDeLinea({ id: "l", label: "Principal", area: "civil", credential_key: null }, AHORA, new Map(), 0);
  assert.equal(e.linea.pausaDesconocida, true);
  assert.ok(e.fallas.includes("pausa de las líneas"));
  fetchFalso(t, []);
  assert.deepEqual(await pausaDeLinea("l"), { conocida: true, hasta: null }, "sin fila: no está en pausa");
});

test("OF-7: con la pausa desconocida el arnés frena, el Cerebro no elige esa línea y lo avisa", () => {
  const l = { ...LINEA, pausaDesconocida: true };
  const entrada: EntradaArnes = { accion: "recontactar", rubroDelRol: "juridico", rubroDeLaAccion: "juridico", autonomiaEncendida: true, pausaGeneral: false, ahora: AHORA, linea: l, plantilla: { aprobada: true, calidadBaja: false }, cantidad: 1 };
  assert.deepEqual(evaluarAccion(entrada), { permitida: false, motivo: MOTIVO_PAUSA_DESCONOCIDA });
  assert.equal(evaluarAccion({ ...entrada, linea: LINEA }).permitida, true, "control: conocida y sin pausa, sale");
  assert.equal(mejorLinea([l], AHORA), null);
  assert.match(motivoSinLinea("VITA", [l], AHORA), /No se pudo leer si la línea/);
  const rubro: any = { rubro: "juridico", autonomiaEncendida: true, frios: 0, basesSinContactar: 5, campanasEnCurso: 0, campanasEmpresaEnCurso: 0, campanasEnPausa: {}, chatsEsperandoPersona: 0, fallasBot24h: 0, lineas: [l], plantillasHoy: 0, publicacionesHoy: 0, versionBotCandidata: null };
  assert.ok(avisosDeSentidos({ leidoEn: "", pausaGeneral: false, rubros: [rubro], landingsBajas: 0, fallas: [] }).some((a) => /no pude leer si la línea/.test(a)));
  assert.equal(ordenesDeRubro({ ...rubro, lineas: [LINEA], campanasSinLeer: true }, AHORA).length, 0, "sin saber qué campañas hay en curso no se lanza otra");
  assert.equal(ordenesDeRubro({ ...rubro, lineas: [LINEA] }, AHORA).length, 1, "control");
});

test("la cola de redes ilegible lanza: no se informa como «0 piezas»", async (t) => {
  fetchFalso(t, [{ tabla: "content_pieces", falla: {} }]);
  await assert.rejects(leerRedesDelRubro("juridico"));
});

// ------------------------------------------------------------------------------------------- cambio desde el tablero

test("el pedido se valida: rubro, interruptor, estado que se veía y días", () => {
  const bien = { rubro: "juridico", interruptor: "salidas", prender: true, estaba: false, dias: 7 };
  assert.equal(leerPedidoInterruptor(bien, SLUGS_PERFIL).ok, true);
  for (const mal of [{ rubro: "otro" }, { interruptor: "encendida" }, { prender: "si" }, { estaba: undefined }, { dias: 0 }, { dias: 91 }, { dias: 1.5 }, { interruptor: "propuestas" }, { prender: false }]) {
    assert.equal(leerPedidoInterruptor({ ...bien, ...mal }, SLUGS_PERFIL).ok, false, JSON.stringify(mal));
  }
});

test("cambiar uno no toca los otros ni el interruptor viejo", () => {
  const c = cambiosDeInterruptor({ rubro: "juridico", interruptor: "salidas", prender: true, estaba: false, dias: 2 }, AHORA);
  assert.deepEqual(c, { salidas: true, salidas_vence_at: "2026-12-24T15:00:00.000Z" });
  assert.deepEqual(cambiosDeInterruptor({ rubro: "juridico", interruptor: "supervision", prender: false, estaba: true, dias: null }, AHORA), { supervision: false });
});

test("guardar: con la fila igual a la que se vio, cambia una vez; si cambió o falta la 0722, no guarda", async (t) => {
  callar(t);
  const pedido = { rubro: "juridico", interruptor: "salidas", prender: false, estaba: true, dias: null } as const;
  const fila = { ...TODO, updated_at: "2026-12-20T00:00:00+00:00" };
  let f = fetchFalso(t, [{ tabla: "empresa_arnes_rubro", metodo: "GET", filas: [fila] }, { tabla: "empresa_arnes_rubro", metodo: "PATCH", filas: [{ rubro: "juridico" }] }]);
  assert.deepEqual(await cambiarInterruptor(pedido, "prueba", AHORA), { ok: true });
  const parche = f.pedidos.find((p) => p.metodo === "PATCH")!;
  assert.equal(parche.url.searchParams.get("rubro"), "eq.juridico");
  assert.equal(parche.url.searchParams.get("updated_at"), `eq.${fila.updated_at}`);
  assert.deepEqual(Object.keys(parche.cuerpo as object).sort(), ["salidas", "salidas_vence_at", "updated_at"]);

  f = fetchFalso(t, [{ tabla: "empresa_arnes_rubro", metodo: "GET", filas: [{ ...fila, salidas: false }] }]);
  const viejo = await cambiarInterruptor(pedido, "prueba", AHORA);
  assert.ok(!viejo.ok && viejo.status === 409);
  f = fetchFalso(t, [{ tabla: "empresa_arnes_rubro", metodo: "GET", filas: [{ rubro: "juridico", encendida: true }] }]);
  const sin = await cambiarInterruptor(pedido, "prueba", AHORA);
  assert.ok(!sin.ok && sin.status === 503 && /0722/.test(sin.error));
  assert.equal(f.pedidos.filter((p) => p.metodo !== "GET").length, 0);
});

test("cargar el tablero no escribe nada; si la base falla, los cuatro rubros quedan «desconocido»", async (t) => {
  callar(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "empresa_arnes_rubro", falla: {} }]);
  const e = await estadoInterruptores(AHORA);
  assert.equal(e.rubros.length, 4);
  assert.ok(e.rubros.every((r) => r.permisos.estado === "desconocido"));
  assert.ok(pedidos.every((p) => p.metodo === "GET"));
});

const pedir = async (cuerpo: unknown, conSesion: boolean) => {
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "sesion-de-prueba" });
  return PATCH(new Request("https://prueba.invalid/api/oficina/empresa/interruptores", { method: "PATCH", headers: { "content-type": "application/json", ...(conSesion ? { cookie: `crm_sesion=${encodeURIComponent(token)}` } : {}) }, body: JSON.stringify(cuerpo) }));
};

test("la ruta pide sesión y código: sin alguno de los dos no cambia nada", async (t) => {
  callar(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "access_pin", filas: [{ session_version: 1, pin_hash: null }] }]);
  const cuerpo = { rubro: "juridico", interruptor: "salidas", prender: true, estaba: false };
  assert.equal((await pedir(cuerpo, false)).status, 401);
  const sinCodigo = await pedir(cuerpo, true);
  assert.ok(sinCodigo.status >= 400, String(sinCodigo.status));
  assert.equal(pedidos.filter((p) => p.tabla === "empresa_arnes_rubro" && p.metodo === "PATCH").length, 0);
});

test("la empresa no puede proponer código que toque sus propios permisos", () => {
  for (const f of ["interruptores", "interruptores-servidor"]) assert.ok((RUTAS_PROTEGIDAS as readonly string[]).includes(`src/lib/oficina/empresa/${f}.ts`));
});

test("línea frenada por spam: el Cerebro no arma una campaña nueva, y si no puede leer el freno tampoco (26/12)", async (t) => {
  callar(t);
  const freno = (horas: number) => ({ key: "freno_spam:l", value: { at: new Date(AHORA.getTime() - horas * 3_600_000).toISOString(), label: "CIVIL", rubroId: RUBRO_IDS.juridico, pausadas: [] } });
  const correr = async (tipo: string, regla: Omit<ReglaFetch, "tabla">) => {
    const { pedidos } = fetchFalso(t, [
      { tabla: "empresa_arnes_rubro", filas: [TODO] },
      { tabla: "profile_lines", filas: [{ id: "l", label: "CIVIL", area: "civil", credential_key: "PRUEBA", rubro_id: RUBRO_IDS.juridico, active: true, use_for_campaigns: true }] },
      { tabla: "system_settings", ...regla },
    ]);
    const r = await ejecutarOrdenDeCampana({ clave: "k", tipo, rubro: "juridico", lineaId: "l", cantidad: 5, aprobadaAt: AHORA.toISOString() } as any, AHORA);
    assert.ok(!pedidos.some((p) => p.metodo !== "GET" && p.metodo !== "HEAD" && p.tabla === "campaigns"), tipo);
    return r;
  };
  for (const tipo of ["recontactar", "lanzar_campana"]) {
    const r = await correr(tipo, { filas: [freno(1)] });
    assert.equal(r.estado, "rechazada");
    assert.match(r.texto, /131048.*nada automático sale por ella/);
  }
  assert.match((await correr("recontactar", { falla: {} })).texto, /No se pudo comprobar si Meta limitó la línea/);
  // Pasadas las 24 horas, este freno ya no es el motivo.
  assert.doesNotMatch((await correr("recontactar", { filas: [freno(25)] })).texto, /131048|limitó la línea/);
});
