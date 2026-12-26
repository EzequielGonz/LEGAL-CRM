/**
 * Núcleo común del Cerebro (orden 22, 11/12): qué entra, en qué orden, con qué tope, rubros
 * separados, tapado de datos y la bitácora común. Solo funciones puras (sin base ni disco).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { armarNucleo, BLOQUES, compactar, limiteEfectivo, LIMITE_MINIMO, LIMITE_MAXIMO, LIMITE_POR_PIEZA, type FuentesNucleo } from "@/lib/cerebro/nucleo/armar";
import {
  faltaLaTabla,
  fechaCorta,
  filtrarBitacoraPorRubro,
  lineaDeBitacora,
  PIEZAS,
  queHizoConPropuestas,
  resumenDeHerramientas,
  TOPES_BITACORA,
  validarAnotacion,
  type EntradaBitacora,
} from "@/lib/cerebro/nucleo/bitacora";
import { HERRAMIENTAS_DEL_CEREBRO } from "@/lib/cerebro/nucleo/herramientas";
import { mensajeInicial, NOMBRES_PROPIAS } from "@/lib/claude/agente/definicion";
import { RUBRO_IDS } from "@/lib/rubros";
import type { CifrasPerfilSemana } from "@/lib/asistente/semana-reglas";

const cifras = (n: number): CifrasPerfilSemana =>
  ({
    enviados: { actual: n, anterior: n - 1 },
    respondieron: { actual: 2, anterior: null },
    captados: { actual: 1, anterior: 0 },
    citas: { actual: 0, anterior: 0 },
    derivados: { actual: null, anterior: null },
    campanas: { actual: 1, anterior: 1 },
    piden: { actual: 0, anterior: 0 },
  }) as unknown as CifrasPerfilSemana;

const entrada = (p: Partial<EntradaBitacora>): EntradaBitacora => ({
  pieza: "jarvis",
  rol: null,
  rubro_id: null,
  que_hizo: "Algo general.",
  que_aprendio: null,
  pendiente: null,
  referencia: null,
  created_at: "2026-12-11T17:05:00Z",
  ...p,
});

const fuentes = (extra: Partial<FuentesNucleo> = {}): FuentesNucleo => ({
  ordenes: "---\ndescription: x\n---\n# Órdenes\n\n1. **Quiénes:** dos dueños.\n2. **Plata:** nada se paga sin OK.\n3. **VITA:** prioridad uno.\n4. **Marketing:** ticket alto.",
  dueno: "# El dueño\n\n- Decide rápido.\n- Le molesta lo genérico.",
  ahora: "# Ahora\n\n| Frente | Estado | Qué sigue |\n| --- | --- | --- |\n| Captación VITA | 27 captados | seguir |\n| Marketing | 7 captados | revisar |\n| General | contacto prueba@correo.com y 1155550000 | nada |\nclave: token=abcdefghijklmnopqrstuvwxyz0123456789ABCDEF",
  aprendido: [
    { rubro_id: null, tipo: "regla", titulo: "Regla general", contenido: "Siempre voseo." },
    { rubro_id: RUBRO_IDS.juridico, tipo: "nota", titulo: "Nota de VITA", contenido: "Civil responde todo." },
    { rubro_id: RUBRO_IDS.marketing, tipo: "nota", titulo: "Nota de Marketing", contenido: "Presupuesto es interesado." },
    { rubro_id: null, tipo: "nota", titulo: "Archivada", contenido: "No entra.", archivada_at: "2026-12-01T00:00:00Z" },
  ],
  bitacora: [
    entrada({ pieza: "oficina", que_hizo: "Terminó la tarea general." }),
    entrada({ pieza: "jarvis", rubro_id: RUBRO_IDS.juridico, que_hizo: "Dejó 1 propuesta en el perfil." }),
    entrada({ pieza: "empresa", rubro_id: RUBRO_IDS.marketing, que_hizo: "Entregó algo del rubro." }),
  ],
  cifras: [
    { perfil: "juridico", cifras: cifras(120) },
    { perfil: "marketing", cifras: cifras(30) },
  ],
  mapa: { entradas: 412, generado: "2026-12-11" },
  ...extra,
});

test("Núcleo: los bloques salen siempre en el mismo orden (órdenes primero)", () => {
  for (const para of PIEZAS) {
    const r = armarNucleo(fuentes(), { para, limite: 20_000 });
    const ids = r.bloques.map((b) => b.id);
    const esperado = BLOQUES.filter((b) => ids.includes(b));
    assert.deepEqual(ids, esperado, para);
    assert.equal(ids[0], "ordenes", para);
    assert.ok(r.texto.indexOf("Órdenes vivas") < r.texto.indexOf("Mapa del código"), para);
  }
});

test("Núcleo: el mismo pedido da el mismo texto (estable)", () => {
  assert.equal(armarNucleo(fuentes(), { para: "jarvis" }).texto, armarNucleo(fuentes(), { para: "jarvis" }).texto);
});

test("Núcleo: nunca se pasa del tope y las órdenes entran siempre", () => {
  const largo = (n: number) => Array.from({ length: n }, (_, i) => `${i + 1}. **Regla ${i}:** ${"texto largo de la orden ".repeat(20)}`).join("\n");
  const grandes = fuentes({ ordenes: largo(30), dueno: largo(30), ahora: largo(30) });
  for (const para of PIEZAS) {
    for (const limite of [LIMITE_MINIMO, 3_000, LIMITE_POR_PIEZA[para]]) {
      const r = armarNucleo(grandes, { para, limite });
      assert.ok(r.texto.length <= limite, `${para} ${limite}: ${r.texto.length}`);
      assert.ok(r.bloques.some((b) => b.id === "ordenes" && b.recortado), `${para} ${limite}`);
    }
  }
});

test("Núcleo: con perfil entra solo ese rubro", () => {
  const r = armarNucleo(fuentes(), { para: "jarvis", perfil: "juridico", limite: 20_000 });
  assert.match(r.texto, /solo VITA/);
  assert.match(r.texto, /Captación VITA/);
  assert.doesNotMatch(r.texto, /Marketing/i);
  assert.match(r.texto, /Nota de VITA/);
  assert.match(r.texto, /Regla general/);
  assert.match(r.texto, /Dejó 1 propuesta/);
  assert.match(r.texto, /Terminó la tarea general/);
  assert.doesNotMatch(r.texto, /Entregó algo del rubro/);
  assert.match(r.texto, /- VITA: mensajes enviados 120 \(119\)/);
  assert.doesNotMatch(r.texto, /enviados 30/);
});

test("Núcleo: sin perfil entra solo la memoria común, nunca la de un negocio ni lo archivado", () => {
  const r = armarNucleo(fuentes(), { para: "chat_claude", limite: 20_000 });
  assert.match(r.texto, /los cuatro rubros/);
  assert.doesNotMatch(r.texto, /Nota de Marketing/);
  assert.doesNotMatch(r.texto, /Entregó algo del rubro/);
  assert.doesNotMatch(r.texto, /Archivada/);
});

test("Núcleo: tapa datos personales y saca renglones con claves", () => {
  const r = armarNucleo(fuentes(), { para: "oficina", limite: 20_000 });
  assert.doesNotMatch(r.texto, /prueba@correo\.com/);
  assert.doesNotMatch(r.texto, /1155550000/);
  assert.match(r.texto, /•••/);
  assert.doesNotMatch(r.texto, /token=/);
});

test("Núcleo: si falta una fuente no rompe; ese bloque no entra", () => {
  const r = armarNucleo(fuentes({ ordenes: null, dueno: null, ahora: null, aprendido: [], bitacora: [], cifras: null, mapa: null }), { para: "agente" });
  assert.deepEqual(r.bloques, []);
  assert.deepEqual(r.faltan, [...BLOQUES]);
  assert.match(r.texto, /Núcleo común del Cerebro · para Agente Claude/);
  const sinOrdenes = armarNucleo(fuentes({ ordenes: null }), { para: "agente" });
  assert.ok(sinOrdenes.faltan.includes("ordenes"));
  assert.equal(sinOrdenes.bloques[0].id, "dueno");
});

test("Núcleo: Claude Code no recibe cifras (cambian seguido y romperían la caché del prompt)", () => {
  const r = armarNucleo(fuentes(), { para: "claude_code", limite: 20_000 });
  assert.ok(r.faltan.includes("cifras"));
  assert.ok(r.bloques.some((b) => b.id === "bitacora"));
  assert.match(r.texto, /mapa_del_codigo/);
});

test("Núcleo: el tope pedido se acota entre el piso y el techo", () => {
  assert.equal(limiteEfectivo("jarvis"), LIMITE_POR_PIEZA.jarvis);
  assert.equal(limiteEfectivo("jarvis", 10), LIMITE_MINIMO);
  assert.equal(limiteEfectivo("jarvis", 1e9), LIMITE_MAXIMO);
  assert.equal(limiteEfectivo("jarvis", Number.NaN), LIMITE_POR_PIEZA.jarvis);
});

test("compactar: acorta cada renglón por igual antes de cortar al final, y pasa tablas a renglones", () => {
  const md = Array.from({ length: 10 }, (_, i) => `${i + 1}. ${"palabra ".repeat(40)}`).join("\n");
  const r = compactar(md, 1_000);
  assert.ok(r.recortado);
  assert.ok(r.texto.length <= 1_000);
  assert.match(r.texto, /^1\. /);
  assert.match(r.texto, /\n10\. /);
  const tabla = compactar("| A | B |\n| --- | --- |\n| uno | dos |", 500);
  assert.equal(tabla.texto, "A: B\nuno: dos");
  assert.equal(compactar("corto", 100).recortado, false);
});

test("Bitácora: valida, tapa y acota", () => {
  assert.equal(validarAnotacion(null).ok, false);
  assert.equal(validarAnotacion({ pieza: "otra", queHizo: "x" }).ok, false);
  assert.equal(validarAnotacion({ pieza: "jarvis", queHizo: "   " }).ok, false);
  assert.equal(validarAnotacion({ pieza: "jarvis", queHizo: "Probé con api_key: abc" }).ok, false);
  assert.equal(validarAnotacion({ pieza: "jarvis", queHizo: "x", rubro: "otro_rubro" }).ok, false);
  const ok = validarAnotacion({ pieza: "empresa", rol: "entrega", rubro: "marketing", queHizo: `Le escribí a alguien@correo.com ${"y más ".repeat(200)}`, pendiente: "" });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.fila.rubro_id, RUBRO_IDS.marketing);
    assert.doesNotMatch(ok.fila.que_hizo, /@/);
    assert.ok(ok.fila.que_hizo.length <= TOPES_BITACORA.que_hizo);
    assert.equal(ok.fila.pendiente, null);
  }
  const conId = validarAnotacion({ pieza: "oficina", rubro: RUBRO_IDS.juridico, queHizo: "Tarea lista." });
  assert.ok(conId.ok && conId.fila.rubro_id === RUBRO_IDS.juridico);
  const general = validarAnotacion({ pieza: "panel", rubro: null, queHizo: "El dueño confirmó." });
  assert.ok(general.ok && general.fila.rubro_id === null);
});

test("Bitácora: renglón, fecha en hora argentina, filtro por rubro y falta de tabla", () => {
  assert.equal(fechaCorta("2026-12-11T17:05:00Z"), "11/12 14:05");
  assert.equal(fechaCorta("no es fecha"), "");
  const l = lineaDeBitacora(entrada({ pieza: "claude_code", rol: "sesión", rubro_id: RUBRO_IDS.juridico, que_hizo: "Trabajó.", que_aprendio: "Algo.", pendiente: "Publicar." }));
  assert.equal(l, "- 11/12 14:05 · Claude Code (sesión) · VITA · hizo: Trabajó. · aprendió: Algo. · queda: Publicar.");
  const todas = [entrada({}), entrada({ rubro_id: RUBRO_IDS.juridico }), entrada({ rubro_id: RUBRO_IDS.marketing })];
  assert.equal(filtrarBitacoraPorRubro(todas, "juridico").length, 2);
  assert.equal(filtrarBitacoraPorRubro(todas, null).length, 1);
  assert.equal(faltaLaTabla({ code: "42P01" }), true);
  assert.equal(faltaLaTabla({ code: "PGRST205" }), true);
  assert.equal(faltaLaTabla({ code: "23514", message: "check violated" }), false);
  assert.equal(faltaLaTabla(null), false);
});

test("Bitácora: resúmenes sin datos (solo tipos y nombres de herramientas)", () => {
  assert.equal(queHizoConPropuestas(["mover_etapa", "mover_etapa", "derivar"], 1), "Dejó 3 propuestas para confirmar (mover_etapa, derivar) y 1 borrador de mensaje.");
  assert.equal(queHizoConPropuestas([], 2), "Dejó 2 borradores de mensaje.");
  assert.equal(resumenDeHerramientas([{ nombre: "leer" }, { nombre: "leer" }, { nombre: "escribir" }]), "3 pasos: leer ×2, escribir");
  assert.equal(resumenDeHerramientas([]), "sin herramientas");
});

test("Agente: tiene leer_cerebro y anotar_en_cerebro, y el núcleo va en el primer mensaje", () => {
  for (const h of HERRAMIENTAS_DEL_CEREBRO) assert.ok(NOMBRES_PROPIAS.includes(h.name), h.name);
  const m = mensajeInicial({ rama: "claude/x", texto: "hola", nucleo: "## Núcleo común del Cerebro" });
  assert.ok(m.indexOf("Núcleo común") < m.indexOf("hola"));
  assert.doesNotMatch(mensajeInicial({ rama: "claude/x", texto: "hola" }), /Núcleo/);
});
