// Cerebro funcional (11/12): las cinco tarjetas salen de las mismas fuentes que la Oficina, Salud y los pendientes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { armarTarjetas, cifrasOficina, contar, fechaCorta, tarjetaAprendido, tarjetaDecidir, tarjetaMemoria, tarjetaOficina, tarjetaSalud } from "../../src/lib/cerebro/tarjetas";
import { colasDeTareas, type TareaOficina } from "../../src/lib/oficina/reglas";
import type { PendienteVivo } from "../../src/lib/cerebro/pendientes";
import type { ItemSalud } from "../../src/lib/salud/reglas";

let n = 0;
const tarea = (estado: string, extra: Partial<TareaOficina> = {}): TareaOficina =>
  ({ id: `t${++n}`, estado, decision: null, ruta: [], recorrido: [], ejecutor: null, repaso: null, updated_at: "2026-12-11T10:00:00Z", created_at: "2026-12-10T10:00:00Z", ...extra }) as unknown as TareaOficina;

const pendiente = (extra: Partial<PendienteVivo> = {}): PendienteVivo =>
  ({ id: `p${++n}`, columna: "duenos", texto: "Algo", rubro_id: null, urgente: false, estado: "abierto", created_at: "2026-12-01T00:00:00Z", ...extra }) as PendienteVivo;

const item = (estado: ItemSalud["estado"], titulo = "Control"): ItemSalud => ({ clave: `${titulo}-${++n}`, estado, titulo, detalle: "" });

test("Oficina: las cifras son las mismas colas del tablero de /oficina", () => {
  const tareas = [
    tarea("pendiente"),
    tarea("en_espera"),
    tarea("en_curso"),
    tarea("lista"),
    tarea("lista"),
    tarea("lista", { ejecutor: "gemini", repaso: "sin_repasar" } as Partial<TareaOficina>),
    tarea("lista", { decision: "aprobada" }),
    tarea("descartada"),
  ];
  const c = cifrasOficina(tareas);
  const colas = colasDeTareas(tareas);
  assert.equal(c.esperanOk, colas.ok.length);
  assert.equal(c.enMarcha, colas.marcha.length);
  assert.equal(c.repasar, colas.repasar.length);
  assert.equal(c.entrada, colas.entrada.length);
  assert.deepEqual(c, { entrada: 2, enMarcha: 1, repasar: 1, esperanOk: 2, abiertas: 6 });
  // Las aprobadas y descartadas no cuentan como abiertas (antes el Cerebro sumaba las aprobadas).
  assert.equal(c.abiertas, tareas.length - colas.cerradas.length);
});

test("Oficina: la cifra grande es «esperan tu OK» y el desglose no habla de escritorios", () => {
  const t = tarjetaOficina([tarea("en_curso"), tarea("lista")]);
  assert.equal(t.numero, 1);
  assert.equal(t.unidad, "espera tu OK");
  assert.match(t.detalle, /1 en marcha/);
  assert.ok(!/escritorio/.test(t.detalle));
  assert.equal(t.href, "/oficina");
  assert.equal(t.estado, "atencion");
  const sin = tarjetaOficina(null);
  assert.equal(sin.numero, null);
  assert.equal(sin.estado, "sin_dato");
});

test("Para decidir: la cifra grande son los abiertos y los urgentes van en el desglose", () => {
  const items = [pendiente({ urgente: true }), pendiente({ columna: "pregunta" }), pendiente(), pendiente({ estado: "hecho" })];
  const t = tarjetaDecidir({ pendientes: { disponible: true, items }, propuestasJarvis: 2 });
  assert.equal(t.numero, 3);
  assert.equal(t.unidad, "pendientes abiertos");
  assert.equal(t.detalle, "1 urgente · 1 pregunta · 2 propuestas de Jarvis");
  assert.equal(t.estado, "grave");
  const sinUrgentes = tarjetaDecidir({ pendientes: { disponible: true, items: [pendiente()] }, propuestasJarvis: 0 });
  assert.equal(sinUrgentes.estado, "atencion");
  assert.equal(sinUrgentes.detalle, "0 urgentes · 0 preguntas");
  const vacio = tarjetaDecidir({ pendientes: { disponible: true, items: [] }, propuestasJarvis: null });
  assert.equal(vacio.numero, 0);
  assert.equal(vacio.estado, "ok");
  assert.equal(vacio.detalle, "Nada para decidir ahora.");
  const roto = tarjetaDecidir({ pendientes: { disponible: false, items: [] }, propuestasJarvis: 3 });
  assert.equal(roto.numero, null);
  assert.equal(roto.estado, "sin_dato");
});

test("Salud: cuenta rojos y amarillos con resumenSalud y nombra el primero que frena", () => {
  const t = tarjetaSalud([item("verde"), item("amarillo", "Latido atrasado"), item("rojo", "Línea de Meta caída"), item("rojo")]);
  assert.equal(t.numero, 3);
  assert.equal(t.unidad, "problemas activos");
  assert.match(t.detalle, /^2 frenan el trabajo · 1 para revisar · Línea de Meta caída$/);
  assert.equal(t.estado, "grave");
  assert.equal(t.href, "/salud");
  const bien = tarjetaSalud([item("verde"), item("verde")]);
  assert.equal(bien.numero, 0);
  assert.equal(bien.estado, "ok");
  assert.equal(bien.detalle, "Todo en orden · 2 controles en verde");
  assert.equal(tarjetaSalud([item("amarillo", "Gasto")]).detalle, "1 para revisar · Gasto");
  assert.equal(tarjetaSalud(null).numero, null);
});

test("Aprendido: cuenta lo vigente y muestra lo último con su fecha argentina", () => {
  const t = tarjetaAprendido([
    { titulo: "Penal se responde en la línea de Civil", created_at: "2026-12-11T02:00:00Z" },
    { titulo: "Vieja", created_at: "2026-11-01T00:00:00Z" },
  ]);
  assert.equal(t.numero, 2);
  assert.equal(t.detalle, "Lo último (10/12): «Penal se responde en la línea de Civil»");
  assert.equal(tarjetaAprendido([]).numero, 0);
  assert.equal(tarjetaAprendido(null).estado, "sin_dato");
});

test("Memoria y mapa: piezas del mapa y decisiones, sin inventar cifras si falta el mapa", () => {
  const grafo = { fecha: "2026-12-10", archivos: 10, nodos: 1500, relaciones: 4200, comunidades: 30, centrales: [] } as any;
  const t = tarjetaMemoria({ decisiones: 18, grafo });
  assert.equal(t.numero, 1500);
  assert.match(t.detalle, /18 decisiones guardadas · 4\.200 conexiones/);
  const sin = tarjetaMemoria({ decisiones: 1, grafo: null });
  assert.equal(sin.numero, null);
  assert.match(sin.detalle, /^1 decisión guardada/);
});

test("Armado: cinco tarjetas en orden, cada una con enlace", () => {
  const ts = armarTarjetas({ pendientes: { disponible: true, items: [] }, propuestasJarvis: 0, oficina: [], salud: [], aprendido: [], decisiones: 0, grafo: null });
  assert.deepEqual(
    ts.map((t) => t.id),
    ["decidir", "oficina", "salud", "aprendido", "memoria"]
  );
  for (const t of ts) assert.ok(t.href.startsWith("/") || t.href.startsWith("#"));
});

test("Ayudas: plural y fecha corta", () => {
  assert.equal(contar(1, "tarea", "tareas"), "1 tarea");
  assert.equal(contar(1200, "tarea", "tareas"), "1.200 tareas");
  assert.equal(fechaCorta("2026-12-01T01:00:00Z"), "30/11");
  assert.equal(fechaCorta("no"), null);
  assert.equal(fechaCorta(null), null);
});
