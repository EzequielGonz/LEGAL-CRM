import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { aSecciones, alcanceDe, claseDe, cuerpoDeCorreccion, leerVigencia, pieDeConocimiento, revisarComun, rotuloDeConocimiento, soloVigentes, validarMemoria, type Conocimiento } from "@/lib/cerebro/conocimiento";
import { leerAprendido, preguntarAlCerebro, ARCHIVO_AVISO, guardarConocimiento, archivarConocimiento } from "@/lib/cerebro/conocimiento-servidor";
import { decisionesDe, FUENTE_ORDENES } from "@/lib/cerebro/decisiones";
import { versionDelMapa } from "@/lib/cerebro/mapa";
import { elegirFragmentos, etiquetaFuente, recortarConPie, type Fragmento } from "@/lib/cerebro/memoria";
import { aislarSecciones, rubroParaBuscar } from "@/lib/conocimiento/aislamiento";
import { archivosDelCodigo, faltanEnElMapa, huellaDeArchivos, huellaDelCodigo, leerSello, regenerarYSellar, RUTA_GRAFO } from "@/lib/conocimiento/huella-codigo.mjs";
import { separarPorNegocio } from "@/lib/conocimiento/bloques";
import { buscarEnCerebro, seccionesDe, soloLoVigente } from "@/lib/jarvis/cerebro-memoria";
import { filtrarSeccionesPorRubro } from "@/lib/jarvis/alcance";
import { anotacionDeDecision, decisionesTomadas, seccionesDeDecisiones, validarMemoriaDecision, type FilaDecisionMemoria } from "@/lib/decisiones/memoria";
import { leerDecisionesParaMemoria } from "@/lib/decisiones/memoria-servidor";
import { armarColumna, type AsuntoDetectado } from "@/lib/decisiones/reglas";
import { RUBRO_IDS } from "@/lib/rubros";
import { fetchFalso } from "./soporte/base-falsa";

/** Etapa 2 del plan (25/12): memoria que aprende de resultados verificables. Textos inventados. */

const AHORA = new Date("2026-12-25T15:00:00Z");
const c = (p: Partial<Conocimiento>): Conocimiento => ({ id: "a", rubro_id: null, tipo: "regla", titulo: "Domingos", contenido: "No se envía los domingos.", fuente: null, creado_por: "operador", created_at: "2026-12-05T12:00:00Z", archivada_at: null, ...p });

// ---------------------------------------------------------------- página 22: vigente, con fuente y corregida

test("página 22: se recupera la decisión vigente con su fuente, su fecha y lo que corrigió; la vieja no se usa", () => {
  const vieja = c({ id: "v", contenido: "El seguimiento sale a las 72 horas.", titulo: "Seguimiento" });
  const nueva = c({ id: "n", contenido: "El seguimiento sale a las 48 horas.", titulo: "Seguimiento", fuente: "Reunión del equipo", created_at: "2026-12-20T12:00:00Z", reemplaza_id: "v", motivo: "A las 72 horas ya no contestaban", reemplaza: vieja });
  // La vieja se descarta aunque su archivado no haya llegado: alcanza con que otra la reemplace.
  const r = buscarEnCerebro(aSecciones(soloVigentes([nueva, vieja], AHORA)), "¿a cuántas horas sale el seguimiento?");
  assert.equal(r.length, 1);
  assert.match(r[0].texto, /48 horas/);
  assert.match(r[0].texto, /Fuente: Reunión del equipo · guardada el 20\/12\/2026 por el dueño/);
  assert.match(r[0].texto, /reemplaza a «Seguimiento» del 05\/12\/2026 · motivo: A las 72 horas ya no contestaban/);
});

test("lo vencido, lo archivado y lo que tiene una fecha rota no se usan", () => {
  const items = [c({ id: "1", vigente_hasta: "2026-12-24T00:00:00Z" }), c({ id: "2", archivada_at: "2026-12-10T00:00:00Z" }), c({ id: "3", vigente_hasta: "rota" }), c({ id: "4", vigente_hasta: "2026-12-26T00:00:00Z" })];
  assert.deepEqual(soloVigentes(items, AHORA).map((x) => x.id), ["4"]);
});

test("la fuente no se pierde aunque el texto sea largo, y a igual puntaje gana lo más nuevo", () => {
  const largo = c({ titulo: "Envíos", contenido: `envíos ${"x ".repeat(1900)}`, fuente: "Manual" });
  const [s] = buscarEnCerebro(aSecciones([largo]), "envíos");
  assert.ok(s.texto.length <= 1400);
  assert.match(s.texto, /Fuente: Manual/);
  assert.equal("pie" in s, false);
  const dos = [c({ id: "n", contenido: "Tope de envíos: 100", created_at: "2026-12-20T00:00:00Z" }), c({ id: "v", contenido: "Tope de envíos: 50", created_at: "2026-12-01T00:00:00Z" })];
  assert.match(buscarEnCerebro(aSecciones(dos), "tope de envíos", 1)[0].texto, /100/);
});

test("vigencia: vale hasta el final del día en Argentina; rechaza fechas pasadas o que no existen", () => {
  assert.deepEqual(leerVigencia("2026-12-25", AHORA), { ok: true, valor: "2026-12-26T02:59:59.000Z" });
  assert.equal(leerVigencia("2026-12-24", AHORA).ok, false);
  assert.equal(leerVigencia("2027-02-31", AHORA).ok, false);
  assert.equal(leerVigencia("mañana", AHORA).ok, false);
  assert.deepEqual(leerVigencia("", AHORA), { ok: true, valor: null });
});

// ---------------------------------------------------------------- clases y alcance

test("se distinguen una conversación, una recomendación y una regla aprobada", () => {
  assert.equal(claseDe({ tipo: "regla" }), "regla_aprobada");
  assert.equal(claseDe({ tipo: "nota" }), "dato");
  assert.equal(rotuloDeConocimiento({ tipo: "nota", clase: "recomendacion" }), "Aprendido · Recomendación sin aprobar");
  assert.equal(rotuloDeConocimiento({ tipo: "regla" }), "Aprendido · Regla");
  const enComun = validarMemoria({ clase: "conversacion" }, "nota", null, AHORA);
  assert.equal(enComun.ok, false, "una conversación no pasa a común");
  assert.equal(validarMemoria({ clase: "conversacion" }, "nota", RUBRO_IDS.marketing, AHORA).ok, false, "ni al negocio");
  const s = validarMemoria({ clase: "conversacion", alcance: "sesion", sesion: "sesion-123" }, "nota", RUBRO_IDS.marketing, AHORA);
  assert.ok(s.ok && s.valor.alcance === "sesion" && s.valor.vigente_hasta === "2027-01-01T15:00:00.000Z", "lo de una sesión vence solo");
  assert.equal(validarMemoria({ alcance: "sesion" }, "nota", null, AHORA).ok, false);
  assert.equal(validarMemoria({ alcance: "negocio" }, "nota", null, AHORA).ok, false);
  assert.equal(validarMemoria({ alcance: "comun" }, "nota", RUBRO_IDS.marketing, AHORA).ok, false);
  assert.equal(validarMemoria({ clase: "otra" }, "nota", null, AHORA).ok, false);
  assert.equal(validarMemoria({ motivo: "Lo pidió ana@correo.com" }, "nota", null, AHORA).ok, false);
  assert.equal(alcanceDe({ rubro_id: RUBRO_IDS.marketing }), "negocio");
});

test("a común pasa solo lo que se explica sin un caso, sin un cliente y sin ser de un solo negocio", () => {
  const e = (contenido: string) => revisarComun({ titulo: "Aprendido", contenido, fuente: null }).ok;
  assert.equal(e("Si un cliente pide hablar con una persona, se deriva en el momento."), true);
  assert.equal(e("Preguntar una sola cosa por mensaje."), true);
  assert.equal(e("El cliente Fulano pidió que lo llamen a la tarde."), false);
  assert.equal(e("Lo dijo la Sra. Ejemplo por chat."), false);
  assert.equal(e("Ver el expediente 1234/26."), false);
  assert.equal(e("En Marketing el primer mensaje es genérico."), false, "de un solo negocio");
  assert.equal(e("Marketing y Jurídico van siempre separados."), true, "regla entre negocios");
  assert.equal(revisarComun({ titulo: "Aprendido", contenido: "Preguntar una sola cosa.", fuente: null }, { motivo: "El cliente Fulano se quejó" }).ok, false, "el motivo tampoco cuenta el caso");
  // Nombres inventados, de las formas en que se escriben de verdad.
  for (const t of [
    "Juan Pérez se quejó del precio y pidió la baja.",
    "el cliente juan perez se quejó",
    "la clienta marta no quiere más mensajes",
    "Al cliente, Juan Pérez, se le ofreció una quita.",
    "Al señor Gómez no hay que insistirle.",
    "La clienta Marta no quiere más mensajes.",
    "El licenciado Ejemplo contesta tarde.",
    "Hablar con don carlos antes de escribir.",
    "Lo pidió Marta y se le bajó el precio.",
    "Marta pidió la baja.",
    "Se arregló con Ana de la Fuente.",
    "Cliente: JUAN",
  ]) assert.equal(e(t), false, t);
  for (const t of [
    "Si el contacto Meta falla, avisar.",
    "Si un cliente nuevo pidió la baja, no se le escribe más.",
    "El cliente que pidió hablar con una persona se deriva.",
    "Si el cliente ya compró, no se le ofrece lo mismo.",
    "Cuando el cliente finalmente aceptó, mandar el resumen.",
    "Los Lunes se revisa Google Ads y Meta Business Manager.",
    "En Buenos Aires se escribe de 9 a 18.",
    "Nadie contesta un mensaje largo: acortalo.",
    "Si el cliente no quiere seguir, se cierra. Después se archiva.",
    "Marketing y Jurídico usan WhatsApp Business.",
  ]) assert.equal(e(t), true, t);
  const r = revisarComun({ titulo: "Aprendido", contenido: "Hablar con Respuesta Rápida.", fuente: null });
  assert.ok(!r.ok && r.error.includes("«Respuesta Rápida»"), "dice qué le pareció un nombre");
});

// ---------------------------------------------------------------- negocios separados siempre

test("sin perfil entra solo lo común; si la pregunta nombra un negocio, solo ese", () => {
  assert.equal(rubroParaBuscar(null, "¿cuándo sale el seguimiento?"), null);
  assert.equal(rubroParaBuscar(null, "¿cómo abre Marketing?"), RUBRO_IDS.marketing);
  assert.equal(rubroParaBuscar(null, "comparame Marketing y Jurídico"), null, "dos a la vez no se juntan");
  assert.equal(rubroParaBuscar(RUBRO_IDS.juridico, "¿cómo abre Marketing?"), RUBRO_IDS.juridico, "desde un perfil no se abre otro");
  const docs = [
    { archivo: "a.md", titulo: "Frentes", texto: "Regla general de envíos\nMarketing: envíos a mano\nJurídico: envíos a las 9" },
    { archivo: "b.md", titulo: "Marketing", texto: "envíos con plantilla" },
    { archivo: "conversaciones/x.md", titulo: "Charla", texto: "envíos" },
  ];
  assert.deepEqual(aislarSecciones(docs, null).map((s) => s.texto), ["Regla general de envíos"]);
  assert.deepEqual(aislarSecciones(docs, "99999999-9999-9999-9999-999999999999").map((s) => s.texto), ["Regla general de envíos"], "un negocio desconocido no abre nada");
  const mkt = aislarSecciones(docs, RUBRO_IDS.marketing).map((s) => s.texto).join("\n");
  assert.match(mkt, /a mano/);
  assert.doesNotMatch(mkt, /Jurídico/);
});

test("lo que cuelga del encabezado de un negocio se va con él, sin perfil y con perfil", () => {
  const texto = [
    "Regla general: una pregunta por mensaje",
    "**Marketing:**",
    "",
    "- abre con plantilla y descuento del 20",
    "  - el segundo mensaje va a mano",
    "",
    "**Jurídico:**",
    "- horario 9 a 18",
    "",
    "Texto general después de la lista",
    "- Coberturas médicas:",
    "  - pide la edad",
    "- viñeta general",
    "**Marketing.** Tono cercano",
    "- sin signos dobles",
    "",
    "#### Autos 0 km",
    "Muestra dos modelos",
    "",
    "y la financiación",
    "#### Para todos",
    "Cierre general",
  ].join("\n");
  const docs = [{ archivo: "f.md", titulo: "Frentes", texto }];
  const de = (rubro: string | null, d = docs) => aislarSecciones(d, rubro).map((s) => s.texto).join("\n");
  const PROPIO = { marketing: /descuento del 20|a mano|signos dobles/, juridico: /9 a 18/, coberturas_medicas: /la edad/, agencia_0km: /dos modelos|financiación/ };
  const general = [/una pregunta por mensaje/, /después de la lista/, /viñeta general/, /Cierre general/];
  for (const r of general) assert.match(de(null), r);
  for (const r of Object.values(PROPIO)) assert.doesNotMatch(de(null), r);
  for (const [slug, suyo] of Object.entries(PROPIO)) {
    const t = de(RUBRO_IDS[slug as keyof typeof PROPIO]);
    assert.match(t, suyo);
    for (const r of general) assert.match(t, r);
    for (const [otro, r] of Object.entries(PROPIO)) if (otro !== slug) assert.doesNotMatch(t, r, `${slug} no ve ${otro}`);
  }
  // Los documentos ya salen separados de la lectura: el filtro por renglones de Jarvis tampoco los cruza.
  const jarvis = filtrarSeccionesPorRubro(separarPorNegocio(docs), "marketing").map((s) => s.texto).join("\n");
  assert.doesNotMatch(jarvis, /9 a 18|la edad|dos modelos/);
  // Dentro de la sección de un negocio, el bloque de otro no se le muestra a ninguno.
  const mezcla = [{ archivo: "f.md", titulo: "Marketing", texto: "tono cercano\nJurídico:\n- horario 9 a 18" }];
  assert.equal(de(RUBRO_IDS.marketing, mezcla), "tono cercano");
  assert.equal(de(RUBRO_IDS.juridico, mezcla), "");
  assert.equal(de(null, mezcla), "");
  // «Preguntale» conserva los dos pedazos: el general y el del negocio.
  const f = elegirFragmentos([{ origen: "archivo", archivo: "f.md", titulo: "Frentes", texto: "horario general\n**Marketing:**\n- horario 10 a 17\n**Jurídico:**\n- horario 9 a 18" }], "horario", { rubroId: RUBRO_IDS.marketing, ahora: AHORA });
  assert.deepEqual(f.map((x) => x.texto).sort(), ["**Marketing:**\n- horario 10 a 17", "horario general"]);
});

test("una subsección sin negocio en el título hereda el de arriba", () => {
  const s = seccionesDe("f.md", "# Panel\n## Marketing\n### Tono\ncercano\n### Jurídico\nformal\n## Horario\n9 a 18");
  assert.deepEqual(s.map((x) => x.titulo), ["Marketing · Tono", "Jurídico", "Horario"]);
  assert.deepEqual(aislarSecciones(s, null).map((x) => x.texto), ["9 a 18"]);
});

test("«Preguntale» no cruza negocios ni en lo enseñado ni en los documentos", () => {
  const base: Fragmento[] = [
    { origen: "aprendido", archivo: "x", titulo: "Horario", texto: "horario de A", rubroId: RUBRO_IDS.juridico },
    { origen: "aprendido", archivo: "x", titulo: "Horario", texto: "horario de B", rubroId: RUBRO_IDS.marketing },
    { origen: "aprendido", archivo: "x", titulo: "Horario", texto: "horario común", rubroId: null },
    { origen: "archivo", archivo: "f.md", titulo: "Frentes", texto: "horario general\nhorario de Jurídico: 9 a 18" },
    { origen: "archivo", archivo: "conversaciones/1.md", titulo: "Charla", texto: "horario dicho en una charla" },
    { origen: "archivo", archivo: "g.md", titulo: "Horario (reemplazado el 05/12)", texto: "horario viejo" },
  ];
  const textos = (rubroId: string | null, p = "horario") => elegirFragmentos(base, p, { rubroId, ahora: AHORA }).map((f) => f.texto).sort();
  assert.deepEqual(textos(null), ["horario común", "horario general"]);
  assert.deepEqual(textos(RUBRO_IDS.marketing), ["horario común", "horario de B", "horario general"]);
  assert.deepEqual(textos(null, "horario de marketing"), ["horario común", "horario de B", "horario general"]);
});

test("«Preguntale» no pierde la fuente en un texto largo ni presenta una recomendación como enseñada", () => {
  const pie = pieDeConocimiento(c({ fuente: "Reunión del equipo", reemplaza_id: "v" }));
  const [f] = elegirFragmentos([{ origen: "aprendido", archivo: "Aprendido · Regla", titulo: "Horario", texto: "horario ".repeat(400), pie, rubroId: null }], "horario", { ahora: AHORA });
  assert.ok(f.texto.length <= 1200 && f.texto.endsWith(pie));
  const corto = recortarConPie(f.texto, f.pie, 600);
  assert.ok(corto.length <= 600 && corto.endsWith(`…\n${pie}`) && corto.split(pie).length === 2, "recortar de nuevo no repite el pie");
  assert.equal(recortarConPie("abcdef", null, 4), "abc…");
  assert.match(etiquetaFuente({ origen: "aprendido", archivo: rotuloDeConocimiento({ tipo: "nota", clase: "recomendacion" }), fecha: "2026-12-20T12:00:00Z" }), /^Recomendación sin aprobar del 20\/12/);
  assert.match(etiquetaFuente({ origen: "aprendido", archivo: "Aprendido · Regla", fecha: null }), /^Lo enseñaste vos/);
});

test("de los documentos no se usa lo tachado ni lo marcado como reemplazado o vencido", () => {
  const s = soloLoVigente([
    { archivo: "a", titulo: "Tope (vencida)", texto: "50" },
    { archivo: "a", titulo: "Tope", texto: "~~50 por día~~ 100 por día" },
    { archivo: "a", titulo: "Qué hacer con lo reemplazado", texto: "archivarlo" },
  ]);
  assert.deepEqual(s.map((x) => x.texto), ["100 por día", "archivarlo"]);
});

// ---------------------------------------------------------------- base: con y sin la 0723

const pedidosDe = (ps: { tabla?: string | null; url?: string }[]) => ps.filter((p) => p.tabla === "cerebro_conocimiento");

test("sin la 0723 se sigue leyendo; lo que cambia cuándo se usa no se guarda a medias", async (t) => {
  t.mock.method(console, "error", () => undefined);
  const falta = { code: "42703", message: "column cerebro_conocimiento.motivo does not exist" };
  let veces = 0;
  const original = globalThis.fetch;
  fetchFalso(t, []);
  globalThis.fetch = (async (input: any, init?: any) => {
    const u = decodeURIComponent(String(input?.url ?? input));
    veces++;
    const cuerpo = String(init?.body ?? "");
    if (u.includes("vigente_hasta") || cuerpo.includes("vigente_hasta")) return new Response(JSON.stringify(falta), { status: 400, headers: { "content-type": "application/json" } });
    const fila = c({ id: "1" });
    return new Response(JSON.stringify(init?.method === "POST" ? fila : [fila]), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  t.after(() => void (globalThis.fetch = original));
  const r = await leerAprendido(10, { rubroId: null });
  assert.equal(r.disponible, true);
  assert.equal(r.items.length, 1);
  const e = { tipo: "regla" as const, titulo: "Domingos", contenido: "No se envía.", fuente: null };
  const m = validarMemoria({ motivo: "Se quejaban" }, "regla", null, AHORA);
  assert.ok(m.ok);
  const g = await guardarConocimiento(e, m.valor, null);
  assert.ok(g.ok && /sin el motivo/.test(g.aviso ?? ""), "avisa lo que no pudo guardar");
  veces = 0;
  const conFecha = await guardarConocimiento(e, { ...m.valor, vigente_hasta: "2027-01-01T00:00:00Z" }, null);
  assert.ok(!conFecha.ok && conFecha.status === 503);
  assert.equal(veces, 1, "no guardó una regla fija en lugar de una con fecha");
});

test("si no se puede leer, lo dice: ni «no hay nada» ni «falta activar»", async (t) => {
  t.mock.method(console, "error", () => undefined);
  fetchFalso(t, [{ tabla: "cerebro_conocimiento", falla: { code: "XX000", message: "falla de prueba" } }]);
  const r = await leerAprendido(10);
  assert.deepEqual([r.disponible, r.motivo], [false, "no_se_pudo_leer"]);
  const s = await preguntarAlCerebro("zzqqxx inexistente");
  assert.equal(s[0].archivo, ARCHIVO_AVISO);
  assert.match(s[0].titulo, /No pude leer/);
});

test("sin perfil la base recibe el filtro de lo común; archivar algo de otro negocio no hace nada", async (t) => {
  const { pedidos } = fetchFalso(t, []) as unknown as { pedidos: { tabla: string | null; url: string }[] };
  await leerAprendido(10, { rubroId: null });
  await leerAprendido(10, { rubroId: RUBRO_IDS.marketing });
  const urls = pedidosDe(pedidos).map((p) => decodeURIComponent(String((p as any).url)));
  assert.match(urls[0], /rubro_id=is\.null/);
  assert.match(urls[1], new RegExp(`rubro_id\\.eq\\.${RUBRO_IDS.marketing}`));
  await leerAprendido(10);
  await leerAprendido(10, { todosLosNegocios: true });
  const mas = pedidosDe(pedidos).map((p) => decodeURIComponent(String((p as any).url)));
  assert.match(mas[2], /rubro_id=is\.null/, "olvidarse de pasar el negocio no los mezcla");
  assert.doesNotMatch(mas[3], /rubro_id=/, "los cuatro juntos hay que pedirlos");
  const a = await archivarConocimiento("11111111-2222-3333-4444-555555555555", "prueba", RUBRO_IDS.marketing);
  assert.ok(!a.ok && a.status === 404);
});

test("quien pide lo aprendido sin negocio recibe solo lo común, aunque la base devuelva de más", async (t) => {
  fetchFalso(t, [{ tabla: "cerebro_conocimiento", filas: [c({ id: "1", titulo: "Común" }), c({ id: "2", titulo: "M", rubro_id: RUBRO_IDS.marketing }), c({ id: "3", titulo: "J", rubro_id: RUBRO_IDS.juridico })] }] as any);
  assert.deepEqual((await leerAprendido(10)).items.map((x) => x.titulo), ["Común"]);
  assert.deepEqual((await leerAprendido(10, { rubroId: RUBRO_IDS.marketing })).items.map((x) => x.titulo), ["Común", "M"]);
  assert.equal((await leerAprendido(10, { todosLosNegocios: true })).items.length, 3);
});

test("corregir algo de una sesión manda la sesión; lo demás no", () => {
  const cambio = { contenido: "Queda así.", motivo: "Se definió", vigente_hasta: null };
  const s = cuerpoDeCorreccion(c({ clase: "conversacion", alcance: "sesion", sesion: "sesion-uno", rubro_id: RUBRO_IDS.marketing }), "marketing", cambio);
  assert.equal(validarMemoria(s, "nota", RUBRO_IDS.marketing, AHORA).ok, true);
  assert.equal("sesion" in cuerpoDeCorreccion(c({}), null, cambio), false);
});

// ---------------------------------------------------------------- decisiones del dueño

const fila = (p: Partial<FilaDecisionMemoria>): FilaDecisionMemoria => ({ perfil: "marketing", clave: "k", tipo: "propuesta", titulo: "Mandar el catálogo antes", detalle: null, estado: "aprobada", firma: null, origen: "cerebro", decidido_at: "2026-12-20T12:00:00Z", decidido_por: "dueño", ...p });

test("la decisión corregida muestra cuál reemplazó y por qué; la vencida, la pendiente y la ajena no se citan", () => {
  const corregida = fila({ estado: "rechazada", motivo: "Bajó la respuesta", historial: [{ estado: "aprobada", decidido_at: "2026-12-10T12:00:00Z" }] });
  const [d] = decisionesTomadas([corregida], AHORA);
  assert.deepEqual(d.antes, { estado: "aprobada", fecha: "2026-12-10T12:00:00Z" });
  const [s] = seccionesDeDecisiones([corregida], "marketing", AHORA);
  assert.match(s.texto, /rechazó esto, no se hace/);
  assert.match(s.pie ?? "", /Fuente: decisión del dueño en el panel, 20\/12\/2026 · reemplaza a la del 10\/12\/2026, que estaba aprobada · motivo: Bajó la respuesta/);
  assert.equal(seccionesDeDecisiones([fila({ vigente_hasta: "2026-12-21T00:00:00Z" })], "marketing", AHORA).length, 0);
  assert.equal(seccionesDeDecisiones([fila({ estado: "pendiente", decidido_at: null })], "marketing", AHORA).length, 0);
  assert.equal(seccionesDeDecisiones([fila({ tipo: "requiere_dueno" })], "marketing", AHORA).length, 0);
  assert.equal(seccionesDeDecisiones([fila({})], "juridico", AHORA).length, 0);
  assert.equal(seccionesDeDecisiones([fila({})], null, AHORA).length, 0);
});

test("lo ya decidido se muestra completo y las vencidas no le sacan lugar a las que se citan", () => {
  const muchas = Array.from({ length: 25 }, (_, i) => fila({ clave: `k${i}` }));
  assert.equal(decisionesTomadas(muchas, AHORA).length, 25);
  const vencidas = Array.from({ length: 60 }, (_, i) => fila({ clave: `v${i}`, vigente_hasta: "2026-12-21T00:00:00Z" }));
  assert.equal(seccionesDeDecisiones([...vencidas, fila({ clave: "vale", decidido_at: "2026-12-01T00:00:00Z" })], "marketing", AHORA).length, 1);
});

test("la lectura para la memoria trae las decisiones con un tope holgado: las vencidas no tapan a la vigente", async (t) => {
  const { pedidos } = fetchFalso(t, [{ tabla: "decisiones_dueno", filas: [...Array.from({ length: 60 }, (_, i) => fila({ clave: `v${i}`, vigente_hasta: "2026-12-21T00:00:00Z" })), fila({ clave: "vale" })] }] as any) as unknown as { pedidos: { tabla: string | null; url: string }[] };
  const r = await leerDecisionesParaMemoria("marketing", AHORA);
  assert.deepEqual([r.fallo, r.secciones.length], [false, 1]);
  assert.match(String(pedidos.find((p) => p.tabla === "decisiones_dueno")?.url), /limit=500/);
});

test("corregir una decisión pide el motivo, y la bitácora no presenta un aviso como regla", () => {
  assert.equal(validarMemoriaDecision({ corrige: true }, AHORA).ok, false);
  const m = validarMemoriaDecision({ corrige: true, motivo: "Bajó la respuesta" }, AHORA);
  assert.ok(m.ok);
  const p = { perfil: "marketing" as const, clave: "k", decision: "rechazada" as const };
  assert.match(anotacionDeDecision({ tipo: "propuesta", titulo: "X" }, p, m.valor, "aprobada"), /rechazó la propuesta: X\. Reemplaza su decisión anterior \(aprobada\)\. Motivo: Bajó la respuesta/);
  assert.match(anotacionDeDecision({ tipo: "propuesta", titulo: "X" }, p, m.valor, "rechazada"), /Renueva su decisión anterior/);
  assert.match(anotacionDeDecision({ tipo: "requiere_dueno", titulo: "X" }, p, m.valor, null), /no es una regla/);
});

test("un asunto rechazado vuelve a preguntarse cuando vence la decisión", () => {
  const a: AsuntoDetectado = { perfil: "general", clave: "x", tipo: "requiere_dueno", gravedad: "revisar", titulo: "X", detalle: "", si: "Sí", no: "No", firma: "f" };
  const f = (vigente_hasta: string | null) => [fila({ perfil: "general", clave: "x", tipo: "requiere_dueno", estado: "rechazada", firma: "f", vigente_hasta })];
  assert.equal(armarColumna([a], f(null), AHORA).length, 0);
  assert.equal(armarColumna([a], f("2027-01-01T00:00:00Z"), AHORA).length, 0);
  assert.equal(armarColumna([a], f("2026-12-24T00:00:00Z"), AHORA).length, 1);
});

test("las órdenes escritas dicen su fuente y a cuál reemplazan; las vencidas y lo tachado no salen", () => {
  const d = decisionesDe("## Tope (vencida)\n- 50 por día\n## Órdenes del 19/12\n- ~~50 por día~~\n- Tope de 100 por día. Reemplaza los escalones por línea.");
  assert.equal(d.length, 1);
  assert.equal(d[0].fuente, FUENTE_ORDENES);
  assert.equal(d[0].reemplaza, "los escalones por línea");
  assert.deepEqual(d[0].puntos.filter((p) => p.includes("50")), []);
});

// ---------------------------------------------------------------- mapa del código

test("el mapa dice su versión y se compara por contenido; sin huella nunca dice «al día»", () => {
  const i = { generado: "2026-12-11", huella: "h1", commit: "abcdef1234567" };
  assert.equal(versionDelMapa(i, "h1").estado, "al_dia");
  assert.match(versionDelMapa(i, "h2").texto, /11\/12\/2026, versión abcdef12: quedó viejo/);
  assert.equal(versionDelMapa(i, null).estado, "sin_comparar");
  assert.equal(versionDelMapa({ generado: "2026-12-11" }, "h1").estado, "sin_comparar");
  assert.equal(versionDelMapa(null, "h1").estado, "sin_comparar");
  const real = JSON.parse(readFileSync(join(__dirname, "../../cerebro/mapa-indice/indice.json"), "utf8"));
  assert.match(versionDelMapa(real, "x").texto, /Mapa del \d{2}\/\d{2}\/\d{4}/);
});

test("la huella cambia con el código y no con los documentos ni con Windows", () => {
  const a = [{ ruta: "src/a.ts", texto: "uno\ndos" }, { ruta: "src/b.ts", texto: "tres" }];
  assert.equal(huellaDeArchivos(a), huellaDeArchivos([{ ruta: "src\\b.ts", texto: "tres" }, { ruta: "src/a.ts", texto: "uno\r\ndos" }]));
  assert.notEqual(huellaDeArchivos(a), huellaDeArchivos([a[0], { ruta: "src/b.ts", texto: "cuatro" }]));
  assert.notEqual(huellaDeArchivos(a), huellaDeArchivos([a[0], { ruta: "src/c.ts", texto: "tres" }]));

  const raiz = mkdtempSync(join(tmpdir(), "mapa-"));
  mkdirSync(join(raiz, "src"));
  mkdirSync(join(raiz, "cerebro/mapa-codigo"), { recursive: true });
  writeFileSync(join(raiz, "src/a.ts"), "uno");
  assert.deepEqual(archivosDelCodigo(raiz), ["src/a.ts"]);
  const antes = huellaDelCodigo(raiz);
  writeFileSync(join(raiz, "cerebro/nota.md"), "un documento");
  assert.equal(huellaDelCodigo(raiz), antes);

  // Sin mapa nuevo no hay sello; tampoco con uno al que le falta el código.
  const mapa = (nodes: unknown[]) => (dir: string) => {
    mkdirSync(join(dir, "graphify-out"));
    writeFileSync(join(dir, "graphify-out/graph.json"), JSON.stringify({ nodes }));
  };
  assert.equal(regenerarYSellar(raiz, null, mapa([])).ok, false);
  assert.equal(regenerarYSellar(raiz, "c0", mapa([{ source_file: "src/a.ts" }])).ok, true);
  assert.deepEqual(leerSello(raiz), { huella: antes, commit: "c0" });

  // Cambió el código: sin regenerar no se puede volver a sellar, y el sello viejo delata que el mapa quedó viejo.
  writeFileSync(join(raiz, "src/a.ts"), "dos");
  const grafoViejo = readFileSync(join(raiz, RUTA_GRAFO), "utf8");
  assert.equal(regenerarYSellar(raiz, "c1", () => undefined).ok, false);
  assert.equal(regenerarYSellar(raiz, "c1", () => { throw new Error("no instalado"); }).ok, false);
  assert.equal(readFileSync(join(raiz, RUTA_GRAFO), "utf8"), grafoViejo, "si falla no toca el mapa");
  assert.deepEqual(leerSello(raiz), { huella: antes, commit: "c0" });
  assert.equal(versionDelMapa({ generado: "2026-12-11", ...leerSello(raiz)! }, huellaDelCodigo(raiz)).estado, "viejo");

  // Si alguien edita mientras se arma, el sello es del código que se leyó, no del último.
  const leido = huellaDelCodigo(raiz);
  const conEdicion = regenerarYSellar(raiz, "c2", (dir) => {
    mapa([{ source_file: "src/a.ts" }])(dir);
    writeFileSync(join(raiz, "src/a.ts"), "tres");
  });
  assert.ok(conEdicion.ok && conEdicion.huella === leido && leido !== huellaDelCodigo(raiz));
  writeFileSync(join(raiz, RUTA_GRAFO), JSON.stringify({ nodes: [{ source_file: "src/a.ts" }, {}] }));
  assert.equal(leerSello(raiz), null, "el sello deja de valer si el mapa cambia");
  assert.deepEqual(faltanEnElMapa(["src/a.ts", "src/b.tsx", "supabase/x.sql"], [{ source_file: "src/a.ts" }]), ["src/b.tsx"]);
  assert.equal(huellaDelCodigo(join(raiz, "cerebro")), null, "sin el código a mano no inventa una huella");
});

test("el pie de una anotación sin datos nuevos sigue diciendo de dónde salió", () => {
  assert.equal(pieDeConocimiento(c({})), "Fuente: cargada en el panel · guardada el 05/12/2026 por el dueño");
});
