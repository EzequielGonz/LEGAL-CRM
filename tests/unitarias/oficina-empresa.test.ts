import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PISOS, PISOS_DE_ARRIBA, ROLES, TIPOS_TRABAJO, erroresOrganigrama, jefeDe, rolPorId } from "../../src/lib/oficina/empresa/organigrama";
import {
  TOPES_POR_DEFECTO,
  admitirTarea,
  cupoDiarioUsd,
  decidirTurno,
  dentroDeHorario,
  estimarTarea,
  evaluarCupo,
  normalizarTopes,
  pausaPorBots,
  proximoLatido,
  sumarGasto,
  tokensSalidaParaTope,
  validarCambioTopes,
} from "../../src/lib/oficina/empresa/presupuesto";
import { candidatosDeAuditoria, candidatosDeErrores, candidatosDeMetricas, candidatosDeOficina, candidatosDePendientes, candidatosDeSalud, type Candidato } from "../../src/lib/oficina/empresa/fuentes";
import { elegirProductor, elegirRevisor, ordenarCandidatos, planificar, rangoDeCandidato } from "../../src/lib/oficina/empresa/director";
import {
  ACCIONES_CON_AUDITORIA,
  ACCIONES_SOLO_DUENO,
  ACCIONES_SIN_BOTON,
  SalidaSinBotonError,
  datoPersonalEnEntrega,
  exigirSinBoton,
  filaParaTuOk,
  leerProduccion,
  leerRevision,
  leerRevisionCodigo,
  necesitaBoton,
  textoEntrega,
  type Entrega,
} from "../../src/lib/oficina/empresa/salidas";
import { armarEstadoEmpresa, estadoEmpresaSinBase, type FilaTareaEmpresa } from "../../src/lib/oficina/empresa/tipos";
import { NOMBRES_HERRAMIENTAS } from "../../src/lib/claude-code/herramientas";
import { RUBRO_IDS } from "../../src/lib/rubros";

const RAIZ = path.join(__dirname, "..", "..");
const PRECIOS = { gemini: { entradaMillon: 0.3, salidaMillon: 2.5 }, claude: { entradaMillon: 3, salidaMillon: 15 } };

const cand = (o: Partial<Candidato> & { clave: string }): Candidato => ({
  fuente: "auditoria",
  titulo: o.clave,
  detalle: "",
  rubro: null,
  piso: "panel",
  tipo: "analisis",
  gravedad: 2,
  referencia: null,
  ...o,
});

// --- Organigrama ---------------------------------------------------------------------------------

test("organigrama: 6 pisos, un jefe y de 3 a 5 roles por piso, cada rol con un puesto real de la Oficina", () => {
  assert.deepEqual(erroresOrganigrama(), []);
  assert.deepEqual(
    PISOS.map((p) => p.nombre).sort(),
    ["Cerebro", "Diseño y preferencias", "Dirección", "Landing y SEO", "Panel", "Redes"].sort()
  );
  assert.equal(PISOS_DE_ARRIBA[0].id, "direccion", "Dirección arriba de todo");
  assert.equal(jefeDe("direccion").oficio, "Director");
  for (const oficio of ["SEO técnico", "Redactor de landings", "QA", "Front-end", "Analista de datos", "Community manager", "Curador de memoria", "Director de arte"]) {
    assert.ok(ROLES.some((r) => r.oficio === oficio), oficio);
  }
});

test("la migración 0705 trae el mismo catálogo de roles que el organigrama (no se desalinean)", () => {
  const sql = readFileSync(path.join(RAIZ, "supabase/migrations/0705_oficina_empresa.sql"), "utf8");
  const filas = [...sql.matchAll(/\('([a-z0-9-]+)', '([a-z_]+)', '([^']+)', '([a-z]+)', '([a-z-]+)', (true|false), (true|false), array\[([^\]]*)\]/g)];
  assert.equal(filas.length, ROLES.length);
  for (const f of filas) {
    const r = rolPorId(f[1]);
    assert.ok(r, `rol de la migración que no está en el código: ${f[1]}`);
    assert.equal(r!.piso, f[2], f[1]);
    assert.equal(r!.oficio, f[3], f[1]);
    assert.equal(r!.area, f[4], f[1]);
    assert.equal(r!.puesto, f[5], f[1]);
    assert.equal(String(r!.jefe), f[6], `${f[1]} jefe`);
    assert.equal(String(r!.revisa), f[7], `${f[1]} revisa`);
    const produce = [...f[8].matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
    assert.deepEqual(produce, [...r!.produce], `${f[1]} produce`);
  }
});

test("la migración 0705 arranca apagada, con RLS, sin permisos públicos, sin borrados y con los topes de los dueños", () => {
  const sql = readFileSync(path.join(RAIZ, "supabase/migrations/0705_oficina_empresa.sql"), "utf8");
  assert.match(sql, /encendida boolean not null default false/);
  assert.match(sql, /gemini_mensual_usd numeric\(10, 4\) not null default 5 check \(gemini_mensual_usd >= 0 and gemini_mensual_usd <= 30\)/);
  assert.match(sql, /claude_mensual_usd numeric\(10, 4\) not null default 30 check \(claude_mensual_usd >= 0 and claude_mensual_usd <= 100\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.%I from anon, authenticated/);
  assert.match(sql, /claude_sin_borrar/);
  assert.match(sql, /revisor_rol <> productor_rol/);
  for (const t of ["oficina_empresa_config", "oficina_empresa_pisos", "oficina_empresa_roles", "oficina_empresa_turnos", "oficina_empresa_tareas", "oficina_empresa_registro"]) assert.ok(sql.includes(`'${t}'`), t);
  assert.doesNotMatch(sql, /\bdelete\s+from\b|\bdrop\s+table\b|\btruncate\b/i);
});

// --- Topes ---------------------------------------------------------------------------------------

test("cupo diario = mensual / 30 (Gemini 5 → USD 0,17 por día; Claude 30 → USD 1 por día)", () => {
  assert.equal(TOPES_POR_DEFECTO.geminiMensualUsd, 5);
  assert.equal(TOPES_POR_DEFECTO.claudeMensualUsd, 30);
  assert.equal(cupoDiarioUsd(5), 0.166667);
  assert.equal(cupoDiarioUsd(30), 1);
  const c = evaluarCupo("claude", { diaUsd: 0, mesUsd: 0 }, TOPES_POR_DEFECTO);
  assert.equal(c.cupoDiaUsd, 1);
  assert.equal(c.restanteUsd, 1);
});

test("aviso al 80 % y corte al 100 % del cupo del día o del tope del mes", () => {
  const t = TOPES_POR_DEFECTO;
  assert.equal(evaluarCupo("claude", { diaUsd: 0.79, mesUsd: 5 }, t).estado, "libre");
  assert.equal(evaluarCupo("claude", { diaUsd: 0.8, mesUsd: 5 }, t).estado, "aviso");
  const cortado = evaluarCupo("claude", { diaUsd: 1, mesUsd: 5 }, t);
  assert.equal(cortado.estado, "cortado");
  assert.equal(cortado.restanteUsd, 0);
  assert.equal(evaluarCupo("claude", { diaUsd: 0, mesUsd: 30 }, t).estado, "cortado", "tope del mes aunque hoy no haya gastado");
  assert.equal(evaluarCupo("gemini", { diaUsd: 0, mesUsd: 3.9 }, t).estado, "libre", "78 % del mes");
  assert.equal(evaluarCupo("gemini", { diaUsd: 0, mesUsd: 4 }, t).estado, "aviso", "80 % del mes");
  assert.equal(evaluarCupo("gemini", { diaUsd: 0, mesUsd: 0 }, { ...t, geminiMensualUsd: 0 }).estado, "cortado", "tope 0 = apagado");
  // Corte duro en medio de un turno: sumar el gasto de una tarea pasa el cupo y corta.
  const antes = evaluarCupo("claude", { diaUsd: 0.7, mesUsd: 1 }, t);
  assert.equal(sumarGasto(antes, 0.31, t).estado, "cortado");
});

test("los topes se cambian desde el panel pero nunca pasan el total de cada proveedor", () => {
  assert.deepEqual(normalizarTopes({ gemini_mensual_usd: "50", claude_mensual_usd: 500, tope_tarea_usd: 9, tareas_por_turno: 9 }), { geminiMensualUsd: 30, claudeMensualUsd: 100, topeTareaUsd: 2, tareasPorTurno: 5 });
  assert.deepEqual(normalizarTopes(null), TOPES_POR_DEFECTO);
  assert.equal(validarCambioTopes({ geminiMensualUsd: 31 }, TOPES_POR_DEFECTO).ok, false);
  assert.equal(validarCambioTopes({ claudeMensualUsd: 101 }, TOPES_POR_DEFECTO).ok, false);
  assert.equal(validarCambioTopes({ tareasPorTurno: "x" }, TOPES_POR_DEFECTO).ok, false);
  const ok = validarCambioTopes({ geminiMensualUsd: "3,5", claudeMensualUsd: 20 }, TOPES_POR_DEFECTO);
  assert.ok(ok.ok);
  if (ok.ok) assert.deepEqual(ok.topes, { ...TOPES_POR_DEFECTO, geminiMensualUsd: 3.5, claudeMensualUsd: 20 });
});

test("los bots tienen prioridad: con el 70 % de Gemini usado por los bots, la empresa se pausa sola", () => {
  assert.equal(pausaPorBots(20.9).pausada, false);
  assert.equal(pausaPorBots(21).pausada, true);
  assert.equal(pausaPorBots(29).pausada, true);
  assert.equal(pausaPorBots(null).pausada, true, "si no se puede medir, por las dudas se pausa");
  const libre = evaluarCupo("gemini", { diaUsd: 0, mesUsd: 0 }, TOPES_POR_DEFECTO);
  const claude = evaluarCupo("claude", { diaUsd: 0, mesUsd: 0 }, TOPES_POR_DEFECTO);
  const d = decidirTurno({ encendida: true, origen: "panel", dentroDeHorario: true, gemini: libre, claude, pausaBots: pausaPorBots(22) });
  assert.equal(d.corre, false, "ni con el botón");
  assert.match(d.motivo, /bots/);
});

test("turnos: el latido necesita la empresa encendida y el horario; el botón corre igual; sin Claude no hay turno", () => {
  const g = evaluarCupo("gemini", { diaUsd: 0, mesUsd: 0 }, TOPES_POR_DEFECTO);
  const c = evaluarCupo("claude", { diaUsd: 0, mesUsd: 0 }, TOPES_POR_DEFECTO);
  const bots = pausaPorBots(3);
  assert.equal(decidirTurno({ encendida: false, origen: "cron", dentroDeHorario: true, gemini: g, claude: c, pausaBots: bots }).corre, false);
  assert.equal(decidirTurno({ encendida: true, origen: "cron", dentroDeHorario: false, gemini: g, claude: c, pausaBots: bots }).corre, false);
  assert.equal(decidirTurno({ encendida: true, origen: "cron", dentroDeHorario: true, gemini: g, claude: c, pausaBots: bots }).corre, true);
  assert.equal(decidirTurno({ encendida: false, origen: "panel", dentroDeHorario: false, gemini: g, claude: c, pausaBots: bots }).corre, true);
  const claudeCortado = evaluarCupo("claude", { diaUsd: 1, mesUsd: 1 }, TOPES_POR_DEFECTO);
  assert.equal(decidirTurno({ encendida: true, origen: "cron", dentroDeHorario: true, gemini: g, claude: claudeCortado, pausaBots: bots }).corre, false);
  const geminiCortado = evaluarCupo("gemini", { diaUsd: 0.17, mesUsd: 1 }, TOPES_POR_DEFECTO);
  const soloCodigo = decidirTurno({ encendida: true, origen: "cron", dentroDeHorario: true, gemini: geminiCortado, claude: c, pausaBots: bots });
  assert.equal(soloCodigo.corre, true);
  assert.equal(soloCodigo.usaGemini, false);
});

test("tope por tarea: se estima antes de arrancar y no arranca si no entra", () => {
  const texto = estimarTarea("texto", PRECIOS, 0.4);
  assert.equal(texto.produccion.proveedor, "gemini");
  assert.equal(texto.revision.proveedor, "claude");
  assert.ok(texto.totalUsd > 0 && texto.totalUsd < 0.4);
  const codigo = estimarTarea("codigo", PRECIOS, 0.4);
  assert.equal(codigo.porProveedor.gemini, 0, "el código nunca lo hace Gemini");
  assert.ok(Math.abs(codigo.totalUsd - 0.4) < 1e-9, "el peor caso es el tope entero");
  const g = evaluarCupo("gemini", { diaUsd: 0, mesUsd: 0 }, TOPES_POR_DEFECTO);
  const c = evaluarCupo("claude", { diaUsd: 0, mesUsd: 0 }, TOPES_POR_DEFECTO);
  assert.deepEqual(admitirTarea(texto, { gemini: g, claude: c }, 0.4), { ok: true });
  assert.equal(admitirTarea(texto, { gemini: g, claude: c }, 0.01).ok, false, "pasa el tope por tarea");
  const casiSinClaude = evaluarCupo("claude", { diaUsd: 0.99, mesUsd: 2 }, TOPES_POR_DEFECTO);
  assert.equal(admitirTarea(codigo, { gemini: g, claude: casiSinClaude }, 0.4).ok, false, "no entra en lo que queda del día");
  // Corte duro dentro de una llamada.
  assert.equal(tokensSalidaParaTope(0.001, 10_000, PRECIOS.claude, 8_000), 0, "ni la entrada entra");
  assert.equal(tokensSalidaParaTope(1, 0, PRECIOS.claude, 8_000), 8_000);
  assert.equal(tokensSalidaParaTope(0.015, 0, PRECIOS.claude, 8_000), 1_000);
});

test("horario de 8 a 22 de Argentina y próximo latido", () => {
  // 12/12: la empresa trabaja las 24 horas.
  assert.equal(dentroDeHorario(new Date("2026-12-11T10:59:00Z")), true, "7:59");
  assert.equal(dentroDeHorario(new Date("2026-12-12T06:00:00Z")), true, "3:00");
  assert.equal(dentroDeHorario(new Date("2026-12-12T01:30:00Z")), true, "22:30");
  assert.equal(proximoLatido(new Date("2026-12-11T15:10:00Z")).toISOString(), "2026-12-11T15:30:00.000Z");
  assert.equal(proximoLatido(new Date("2026-12-12T02:10:00Z")).toISOString(), "2026-12-12T02:30:00.000Z", "de noche también");
});

// --- Prioridad por rubro y Director ----------------------------------------------------------------

test("prioridad por rubro: VITA → Marketing → Coberturas y Autos → todo el panel (lo grave del panel va con VITA)", () => {
  const orden = ordenarCandidatos([
    cand({ clave: "panel-normal", gravedad: 2 }),
    cand({ clave: "autos", rubro: "agencia_0km", gravedad: 3 }),
    cand({ clave: "marketing", rubro: "marketing", gravedad: 1 }),
    cand({ clave: "vita", rubro: "juridico", gravedad: 1 }),
    cand({ clave: "coberturas", rubro: "coberturas_medicas", gravedad: 2 }),
    cand({ clave: "panel-grave", gravedad: 3 }),
  ]).map((c) => c.clave);
  assert.deepEqual(orden, ["panel-grave", "vita", "marketing", "autos", "coberturas", "panel-normal"]);
  assert.equal(rangoDeCandidato({ rubro: "coberturas_medicas", gravedad: 1 }), rangoDeCandidato({ rubro: "agencia_0km", gravedad: 1 }));
});

test("el Director asigna como mucho N por turno, no repite y escribe por qué", () => {
  const candidatos = [cand({ clave: "a", rubro: "marketing" }), cand({ clave: "b", rubro: "juridico" }), cand({ clave: "c" }), cand({ clave: "b", rubro: "juridico" })];
  const plan = planificar({ candidatos, yaVistas: new Set(["c"]), n: 1, enCola: 0, maxCola: 6, permiteCodigo: true, usaGemini: true });
  assert.equal(plan.asignaciones.length, 1);
  assert.equal(plan.asignaciones[0].candidato.clave, "b", "VITA primero");
  assert.match(plan.asignaciones[0].porque, /VITA/);
  assert.match(plan.asignaciones[0].porque, /prioridad 1/);
  const llena = planificar({ candidatos, yaVistas: new Set(), n: 2, enCola: 6, maxCola: 6, permiteCodigo: true, usaGemini: true });
  assert.equal(llena.asignaciones.length, 0, "cola llena: no asigna");
  const dos = planificar({ candidatos: [cand({ clave: "x" }), cand({ clave: "y" }), cand({ clave: "z" })], yaVistas: new Set(), n: 2, enCola: 0, maxCola: 6, permiteCodigo: true, usaGemini: true });
  assert.equal(dos.asignaciones.length, 2);
  assert.notEqual(dos.asignaciones[0].productor.id, dos.asignaciones[1].productor.id, "reparte entre roles");
});

test("un revisor distinto del que produce, para cada piso y cada tipo de trabajo", () => {
  for (const p of PISOS) {
    for (const tipo of TIPOS_TRABAJO) {
      const productor = elegirProductor(p.id, tipo);
      assert.ok(productor, `${p.id}/${tipo}`);
      assert.ok(productor!.produce.includes(tipo), `${productor!.id} no hace ${tipo}`);
      const revisor = elegirRevisor(productor!, tipo);
      assert.notEqual(revisor.id, productor!.id, `${p.id}/${tipo}`);
      assert.ok(revisor.revisa, `${revisor.id} no revisa`);
    }
  }
});

test("sin agente programador el código se vuelve un plan; con Gemini al tope solo se asigna código", () => {
  const sinCodigo = planificar({ candidatos: [cand({ clave: "k", tipo: "codigo" })], yaVistas: new Set(), n: 2, enCola: 0, maxCola: 6, permiteCodigo: false, usaGemini: true });
  assert.equal(sinCodigo.asignaciones[0].tipo, "analisis");
  assert.match(sinCodigo.asignaciones[0].porque, /plan de arreglo/);
  const soloCodigo = planificar({ candidatos: [cand({ clave: "t" }), cand({ clave: "k", tipo: "codigo" })], yaVistas: new Set(), n: 2, enCola: 0, maxCola: 6, permiteCodigo: true, usaGemini: false });
  assert.deepEqual(soloCodigo.asignaciones.map((a) => a.candidato.clave), ["k"]);
});

// --- Fuentes -------------------------------------------------------------------------------------

test("fuentes: auditorías, pendientes, Salud, tareas abiertas, métricas y errores", () => {
  const md = [
    "| # | Mirada | Archivo:línea | Problema | Gravedad |",
    "|---|---|---|---|---|",
    "| C1 | Backend | `src/lib/x.ts:9` | VITA: el bot no pasa por el tope | Crítico |",
    "| C2 | Diseño | pantalla Hoy | El contraste del botón es bajo | Media |",
    "| ~~C3~~ | Backend | — | ~~ya arreglado~~ | Alta |",
  ].join("\n");
  const aud = candidatosDeAuditoria("full-audit/B.md", md);
  assert.equal(aud.length, 2);
  assert.equal(aud[0].gravedad, 3);
  assert.equal(aud[0].rubro, "juridico");
  assert.equal(aud[0].tipo, "codigo", "apunta a un archivo de código");
  assert.equal(aud[1].piso, "diseno");
  assert.equal(aud[1].tipo, "analisis");

  const pend = candidatosDePendientes(["| # | Qué | Quién | Estado |", "| --- | --- | --- | --- |", "| 1 | Revisión senior | Claude | Pendiente |", "| 2 | Cargar el secreto | Dueño (OK) · Claude aplica | Pendiente |", "| 3 | Landings | Claude | En curso |", "| 4 | Algo | Claude | Hecho |"].join("\n"));
  assert.deepEqual(pend.map((p) => p.titulo), ["Revisión senior"]);

  const salud = candidatosDeSalud([
    { clave: "a", estado: "verde", titulo: "Ok", detalle: "" },
    { clave: "b", estado: "rojo", titulo: "Latido caído", detalle: "No corre", perfil: "marketing" },
  ]);
  assert.equal(salud.length, 1);
  assert.equal(salud[0].gravedad, 3);
  assert.equal(salud[0].rubro, "marketing");

  const ahora = new Date("2026-12-11T15:00:00Z");
  const of = candidatosDeOficina(
    [
      { id: "1", titulo: "Vieja", pedido: "p", clase: "texto", rubro: "juridico", estado: "pendiente", ejecutor: null, origen: "oficina", created_at: "2026-12-11T10:00:00Z" },
      { id: "2", titulo: "Nueva", pedido: "p", clase: "texto", rubro: null, estado: "pendiente", ejecutor: null, origen: "oficina", created_at: "2026-12-11T14:30:00Z" },
      { id: "3", titulo: "Envío", pedido: "p", clase: "envio", rubro: null, estado: "pendiente", ejecutor: null, origen: "oficina", created_at: "2026-12-11T09:00:00Z" },
    ],
    ahora
  );
  assert.deepEqual(of.map((c) => c.bandejaId), ["1"], "solo las de más de 2 horas y nunca envíos");

  const met = candidatosDeMetricas([{ id: "a1", url: "https://x/landing", puntaje: 45, problemas: 7, rubro: "marketing" }, { id: "a2", url: "https://y", puntaje: 90, problemas: 0, rubro: null }], [{ rubro: "juridico", ultimos7: 2, previos7: 10, semana: "2026-12-11" }]);
  assert.equal(met.length, 2);
  assert.equal(met[0].piso, "landing_seo");

  assert.equal(candidatosDeErrores([{ uso: "conversacion", errores: 4 }, { uso: "oficina", errores: 25 }], "2026-12-11").length, 1);
});

test("fuentes reales del repo: las auditorías de reviews/ y los pendientes del cerebro se leen sin romper", () => {
  const dir = path.join(RAIZ, "reviews");
  const archivos: string[] = [];
  const recorrer = (d: string) => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      if (n.isDirectory()) recorrer(path.join(d, n.name));
      else if (n.name.endsWith(".md")) archivos.push(path.join(d, n.name));
    }
  };
  recorrer(dir);
  const todos = archivos.flatMap((a) => candidatosDeAuditoria(path.relative(dir, a), readFileSync(a, "utf8")));
  assert.ok(todos.length > 0, "hay hallazgos en las auditorías");
  assert.ok(new Set(todos.map((c) => c.clave)).size >= todos.length / 2, "el mismo hallazgo en dos informes comparte clave");
  for (const c of todos) assert.ok(c.titulo.length <= 120 && c.detalle.length <= 1200);
  candidatosDePendientes(readFileSync(path.join(RAIZ, "cerebro/08-pendientes-y-plan.md"), "utf8"));
});

// --- Nada sale sin botón -------------------------------------------------------------------------

const entregaBase = (o: Partial<Entrega> = {}): Entrega => ({
  titulo: "Mejorar la landing",
  tipo: "texto",
  rubro: "juridico",
  productor: rolPorId("redactor-landings")!,
  revisor: rolPorId("seo-tecnico")!,
  produccion: { resumen: "Nuevo título", queCambia: "El título de la landing", dondeSeVe: "Landing de VITA", desarrollo: "Texto completo" },
  revision: { veredicto: "aprobada", nota: "Bien", correccion: null },
  porque: "Es de VITA.",
  costo: { geminiUsd: 0.004, claudeUsd: 0.02 },
  ...o,
});

test("12/12: lo del dueño pide su botón; lo que antes pedía botón pasa por el comité y el arnés; nada sale por la puerta interna", () => {
  for (const a of ACCIONES_SOLO_DUENO) {
    assert.equal(necesitaBoton(a), true, a);
    assert.throws(() => exigirSinBoton(a), SalidaSinBotonError);
  }
  for (const a of ACCIONES_CON_AUDITORIA) {
    assert.equal(necesitaBoton(a), false, a);
    assert.throws(() => exigirSinBoton(a), SalidaSinBotonError);
  }
  for (const a of ACCIONES_SIN_BOTON) assert.equal(necesitaBoton(a), false, a);
  assert.equal(necesitaBoton("algo_nuevo"), true, "lo desconocido también pide botón");
  for (const n of NOMBRES_HERRAMIENTAS) assert.doesNotMatch(n, /fusion|merge|public|borr|elimin|delete|envi/i, `el agente programador no tiene «${n}»`);
});

test("toda entrega deja su informe (lista, sin decisión del dueño): sin decisión, con resumen, qué cambia, dónde se ve, costo y revisor", () => {
  const ahora = new Date("2026-12-11T15:00:00Z");
  const f = filaParaTuOk(entregaBase(), ahora);
  assert.equal(f.estado, "lista");
  assert.equal(f.decision, null);
  assert.equal(f.origen, "oficina");
  assert.equal(f.ejecutor, "gemini");
  assert.equal(f.repaso, "repasada", "repasado por Claude: el dueño lo puede aprobar");
  assert.equal(f.rubro_id, RUBRO_IDS.juridico);
  assert.deepEqual(f.alcance, { tipo: "rubros", rubros: ["juridico"], modo: "juntos" });
  const texto = String(f.resultado);
  for (const parte of ["Resumen", "Qué cambia", "Dónde se ve", "Costo", "Revisó", "comité de auditoría"]) assert.ok(texto.includes(parte), parte);

  const corregida = filaParaTuOk(entregaBase({ revision: { veredicto: "corregida", nota: "Ajusté el tono", correccion: { resumen: "R2", queCambia: "Q2", dondeSeVe: "D2", desarrollo: "T2" } } }), ahora);
  assert.equal(corregida.repaso, "corregida");
  assert.match(String(corregida.resultado), /T2/);

  const panel = filaParaTuOk(entregaBase({ rubro: null }), ahora);
  assert.equal(panel.rubro_id, null);
  assert.deepEqual(panel.alcance, { tipo: "panel" });

  const codigo = filaParaTuOk(entregaBase({ tipo: "codigo", rama: { nombre: "claude-panel/20261211-abc123", comparacion: "https://github.com/x/y/compare/main...claude-panel/20261211-abc123", sesionId: "s" } }), ahora);
  assert.equal(codigo.estado, "lista");
  assert.equal(codigo.ejecutor, "claude");
  assert.equal(codigo.clase, "codigo");
  assert.deepEqual(codigo.resultado_enlaces, ["https://github.com/x/y/compare/main...claude-panel/20261211-abc123"]);
  assert.match(String(codigo.resultado), /5 controles/);
  assert.match(textoEntrega(entregaBase()), /Hizo:.*Redactor de landings.*Revisó:.*SEO técnico/);
});

test("la revisión que no se entiende cuenta como rechazada; los datos personales no se entregan", () => {
  assert.equal(leerRevision("no es json").veredicto, "rechazada");
  assert.equal(leerRevision('{"veredicto":"corregida","nota":"x"}').veredicto, "rechazada", "corregida sin corrección");
  assert.equal(leerRevision('```json\n{"veredicto":"aprobada","nota":"ok"}\n```').veredicto, "aprobada");
  assert.equal(leerRevisionCodigo('{"veredicto":"corregida"}').veredicto, "rechazada");
  assert.equal(leerProduccion('{"resumen":"a","desarrollo":"b"}')?.desarrollo, "b");
  assert.equal(leerProduccion("texto suelto")?.desarrollo, "texto suelto");
  assert.ok(datoPersonalEnEntrega(entregaBase({ produccion: { resumen: "Llamar al 11 5555-1234", queCambia: "", dondeSeVe: "", desarrollo: "" } })));
  assert.ok(datoPersonalEnEntrega(entregaBase({ produccion: { resumen: "Escribir a alguien@correo.com", queCambia: "", dondeSeVe: "", desarrollo: "" } })));
  assert.equal(datoPersonalEnEntrega(entregaBase()), null);
});

// --- Estado para la escena -----------------------------------------------------------------------

const fila = (o: Partial<FilaTareaEmpresa> & { id: string }): FilaTareaEmpresa => ({
  clave: o.id,
  fuente: "auditoria",
  titulo: `Tarea ${o.id}`,
  rubro: null,
  piso_id: "panel",
  tipo: "analisis",
  gravedad: 2,
  productor_rol: "guardia-errores",
  revisor_rol: "lider-tecnico",
  porque: "Porque sí",
  presupuesto_usd: 0.03,
  gasto_gemini_usd: 0,
  gasto_claude_usd: 0,
  estado: "en_cola",
  bandeja_id: null,
  rama: null,
  motivo: null,
  created_at: "2026-12-11T12:00:00Z",
  updated_at: "2026-12-11T12:00:00Z",
  entregada_at: null,
  ...o,
});

test("estadoEmpresa: pisos, agentes y en qué trabaja cada uno, cola, gasto y entregas en «Para tu OK»", () => {
  const e = armarEstadoEmpresa({
    ahora: new Date("2026-12-11T15:00:00Z"),
    migracionAplicada: true,
    encendida: true,
    topes: TOPES_POR_DEFECTO,
    dentroDeHorario: true,
    proximoLatido: new Date("2026-12-11T15:30:00Z"),
    gasto: { gemini: { diaUsd: 0.05, mesUsd: 1 }, claude: { diaUsd: 0.85, mesUsd: 10 } },
    botsGeminiMesUsd: 6,
    tareas: [
      fila({ id: "p", estado: "produciendo", productor_rol: "front-end", revisor_rol: "lider-tecnico", tipo: "codigo" }),
      fila({ id: "r", estado: "revisando", productor_rol: "guardia-errores", revisor_rol: "seguridad" }),
      fila({ id: "c", estado: "en_cola", productor_rol: "qa", revisor_rol: "lider-tecnico" }),
      fila({ id: "e", estado: "entregada", productor_rol: "redactor-landings", revisor_rol: "seo-tecnico", piso_id: "landing_seo", tipo: "texto", rubro: "juridico", bandeja_id: "b1", entregada_at: "2026-12-11T14:00:00Z" }),
      fila({ id: "d", estado: "entregada", productor_rol: "community", revisor_rol: "jefe-redes", piso_id: "redes", tipo: "texto", bandeja_id: "b2" }),
    ],
    entregas: [
      { id: "b1", titulo: "x", estado: "lista", decision: null, costo_usd: 0.02, cerrada_at: "2026-12-11T14:00:00Z" },
      { id: "b2", titulo: "y", estado: "lista", decision: "aprobada", costo_usd: 0.02, cerrada_at: null },
    ],
    registro: [{ id: "g1", created_at: "2026-12-11T14:00:00Z", tipo: "decision", texto: "Elegí…", proveedor: null, costo_usd: 0, tarea_id: null }],
    ultimoTurno: { id: "t", origen: "cron", estado: "corriendo", motivo: null, inicio_at: "2026-12-11T14:59:00Z", fin_at: null, asignadas: 1, entregadas: 0 },
  });
  const ag = (id: string) => e.agentes.find((a) => a.id === id)!;
  assert.equal(e.pisos.length, 6);
  assert.equal(e.pisos[0].id, "direccion");
  assert.equal(ag("front-end").estado, "trabajando");
  assert.equal(ag("front-end").actividad, "produce");
  assert.equal(ag("seguridad").estado, "trabajando");
  assert.equal(ag("seguridad").actividad, "revisa");
  assert.equal(ag("qa").estado, "en_cola");
  assert.equal(ag("redactor-landings").estado, "listo");
  assert.equal(ag("community").estado, "libre", "ya decidida: no espera OK");
  assert.equal(ag("director").estado, "trabajando", "turno corriendo");
  assert.deepEqual(e.cola.map((t) => t.id).sort(), ["c", "p", "r"]);
  assert.deepEqual(e.entregas.map((x) => x.bandejaId), ["b1"]);
  assert.equal(e.gasto.claude.estado, "aviso");
  assert.ok(e.avisos.some((a) => a.includes("Claude")));
  assert.equal(e.gasto.pausaBots.pausada, false);
  assert.equal(e.bitacora.length, 1);

  const vacio = estadoEmpresaSinBase(new Date("2026-12-11T15:00:00Z"));
  assert.equal(vacio.migracionAplicada, false);
  assert.equal(vacio.encendida, false);
  assert.ok(vacio.agentes.every((a) => a.estado === "libre"));
});
