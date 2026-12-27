import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  agruparResultados,
  cambioDeAncla,
  debeBuscarEnServidor,
  destinoDeResultado,
  enlaceCampana,
  enlaceChat,
  esAtajoBuscar,
  filtrarLocales,
  itemsLocales,
  moverIndice,
  normalizar,
  ordenVisible,
  puntajeCoincidencia,
  resultadosDelServidor,
  telefonoCorto,
} from "@/lib/paleta-busqueda";
import { SLUGS_PERFIL } from "@/lib/marca";
import { RUBRO_IDS } from "@/lib/rubros";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { NOMBRE_PANTALLA, PASOS, type PantallaTutorial } from "@/lib/tutorial/pasos";
import { debeArrancar, leerModo, leerVistos, marcarVisto, moverPaso, pantallaTutorialDeRuta, pasosDe, primerSelector, textoProgreso } from "@/lib/tutorial/reglas";

// ——— Búsqueda Ctrl+K ———

test("paleta: normaliza tildes y mayúsculas; cada palabra escrita tiene que aparecer", () => {
  assert.equal(normalizar("  Campañas  Activas "), "campanas activas");
  assert.equal(puntajeCoincidencia("Campañas", "camp"), 3);
  assert.equal(puntajeCoincidencia("Contactos · Captados", "capt"), 2);
  assert.equal(puntajeCoincidencia("Bandeja para Claude", "laude"), 1);
  assert.equal(puntajeCoincidencia("Bot IA", "campa"), -1);
  assert.equal(puntajeCoincidencia("Bot IA · Comparar", "bot comp"), 2);
});

test("paleta: pantallas y acciones son las del perfil activo, nunca las de otro", () => {
  for (const slug of SLUGS_PERFIL) {
    const items = itemsLocales(slug);
    assert.ok(items.some((i) => i.titulo === "Hoy"), `${slug}: Hoy`);
    assert.ok(items.some((i) => i.titulo.startsWith("Bot IA · Biblioteca")), `${slug}: Biblioteca de Bot IA`);
    assert.ok(items.some((i) => i.href === `/bandeja?perfil=${slug}`), `${slug}: Bandeja de este perfil`);
    assert.equal(new Set(items.map((i) => i.id)).size, items.length, `${slug}: ids únicos`);
    if (slug === "juridico") continue;
    for (const otro of SLUGS_PERFIL.filter((o) => o !== slug)) {
      assert.ok(!items.some((i) => i.href?.includes(`perfil=${otro}`) || i.href?.includes(`/panel/${otro}/`)), `${slug} no muestra ${otro}`);
    }
    assert.ok(!items.some((i) => i.href?.startsWith("/inbox") || i.href?.startsWith("/agentes")), `${slug}: sin rutas de Jurídico`);
  }
  // Fuera de un perfil: solo lo general, sin Jarvis del perfil ni Bandeja.
  const general = itemsLocales(null);
  assert.ok(general.length > 0, "hay algo general (con la lista vacía, lo de abajo da bien igual)");
  assert.ok(general.every((i) => i.tipo === "accion" || ["/perfiles/detalle#central", "/cerebro", "/cerebro#mapa", "/claude", "/claude-code", "https://claude.ai/code", "/oficina", "/asistente", "/perfiles"].includes(i.href ?? "")));
});

// 24/12 (NAV-5): Ctrl+K usa los nombres y el orden del menú a medida; lo oculto se sigue encontrando.
test("paleta: respeta el menú a medida del perfil y lo oculto sigue apareciendo, al final", () => {
  const fabrica = itemsLocales("marketing");
  const menu = { secciones: { conversaciones: { nombre: "Charlas", pestanas: { Activos: "En curso" } }, captacion: { oculta: true } }, orden: ["contactos", "inicio"] };
  const items = itemsLocales("marketing", false, "oscuro", menu);
  const chats = fabrica.find((i) => i.titulo === "Chats")!;
  assert.equal(items.find((i) => i.id === chats.id)?.titulo, "Charlas");
  assert.ok(items.some((i) => i.titulo === "Charlas · En curso"));
  assert.ok(filtrarLocales(items, "chats").some((i) => i.id === chats.id), "por el nombre de antes también aparece");
  const campanas = fabrica.find((i) => i.titulo === "Campañas")!;
  const oculta = items.find((i) => i.id === campanas.id);
  assert.equal(oculta?.href, campanas.href, "lo oculto se sigue encontrando");
  assert.equal(oculta?.detalle, "Oculta en el menú");
  const pos = (titulo: string) => items.findIndex((i) => i.titulo === titulo);
  assert.ok(pos("Contactos") < pos("Hoy"), "orden a medida");
  assert.ok(pos("Campañas") > pos("Ajustes"), "lo oculto, después de lo visible");
  assert.deepEqual(items.map((i) => i.id).sort(), fabrica.map((i) => i.id).sort(), "mismas pantallas que de fábrica");
  assert.deepEqual(itemsLocales("marketing", false, "oscuro", null), fabrica, "sin menú a medida, el de fábrica");
});

test("paleta: el marco del perfil le pasa su menú a medida a la búsqueda", () => {
  assert.match(readFileSync("src/components/perfiles/marco-perfil.tsx", "utf8"), /data-menu=\{menu \? JSON\.stringify\(menu\) : undefined\}/);
  const paleta = readFileSync("src/components/ayuda/paleta-busqueda.tsx", "utf8");
  assert.match(paleta, /itemsLocales\(slug, tutorial, modoColor, menu\)/);
  assert.match(paleta, /destinoDeResultado\(r, window\.location\.pathname \+ window\.location\.search\)/);
});

// 24/12 (NAV-6): abrir una persona o un chat desde Ctrl+K guarda de dónde se vino.
test("paleta: contactos, chats y campañas llevan la vuelta con sus filtros; las pantallas van igual que siempre", () => {
  const aqui = "/resultados?perfil=juridico&dias=30";
  const r = (tipo: "contacto" | "chat" | "campana" | "pantalla", href: string) => ({ id: "x", tipo, titulo: "X", href });
  assert.equal(destinoDeResultado(r("contacto", "/prospectos/c1"), aqui), `/prospectos/c1?volver=${encodeURIComponent(aqui)}`);
  assert.equal(destinoDeResultado(r("chat", "/inbox/v1"), aqui), `/inbox/v1?volver=${encodeURIComponent(aqui)}`);
  assert.equal(destinoDeResultado(r("campana", "/campanas/k1"), aqui), `/campanas/k1?volver=${encodeURIComponent(aqui)}`);
  // Las pantallas no son un detalle.
  assert.equal(destinoDeResultado(r("pantalla", "/cerebro#mapa"), aqui), "/cerebro#mapa");
  // Elegir lo que ya está abierto no arma una vuelta a sí misma: conserva la que tenía.
  const abierta = "/prospectos/c1?volver=%2Fresultados";
  assert.equal(destinoDeResultado(r("contacto", "/prospectos/c1"), abierta), abierta);
});

test("paleta: filtra lo local y ordena por coincidencia", () => {
  const items = itemsLocales("marketing");
  assert.equal(filtrarLocales(items, "", 5).length, 5);
  const camp = filtrarLocales(items, "campa");
  assert.equal(camp[0].titulo, "Campañas");
  assert.ok(filtrarLocales(items, "tutorial").some((i) => i.accion === "tutorial"));
  assert.ok(filtrarLocales(items, "tour").some((i) => i.accion === "tutorial"), "encuentra por palabras extra");
  assert.deepEqual(filtrarLocales(items, "zzzz"), []);
  assert.equal(itemsLocales("marketing", true).find((i) => i.accion === "tutorial")?.titulo, "Apagar el modo tutorial");
});

test("paleta: el servidor busca desde dos letras", () => {
  assert.equal(debeBuscarEnServidor("a"), false);
  assert.equal(debeBuscarEnServidor(" - "), false);
  assert.equal(debeBuscarEnServidor("an"), true);
  assert.equal(debeBuscarEnServidor("11"), true);
});

test("paleta: los resultados del servidor se vuelven a filtrar por rubro y área", () => {
  const slug = "coberturas_medicas";
  const rubro = RUBRO_IDS[slug];
  const areas = AREAS_DE_PERFIL[slug];
  const r = resultadosDelServidor(
    {
      contactos: [
        { id: "c1", full_name: "Persona Uno", phone: "5491100001234", area: slug, rubro_id: rubro },
        { id: "c2", full_name: "De otro rubro", phone: "1", area: "marketing", rubro_id: RUBRO_IDS.marketing },
        { id: "c3", full_name: "Rubro bien, área mal", area: "civil", rubro_id: rubro },
      ],
      chats: [
        { id: "v1", area: slug, contacts: { full_name: "Persona Uno", phone: "5491100001234" } },
        { id: "v2", area: "penal", contacts: { full_name: "Otro" } },
      ],
      campanas: [
        { id: "k1", name: "Planes", status: "en_curso", area: slug },
        { id: "k2", name: "Ajena", status: "borrador", area: "agencia_0km" },
      ],
    },
    slug,
    rubro,
    areas,
  );
  assert.deepEqual(r.map((x) => x.id), ["contacto:c1", "chat:v1", "campana:k1"]);
  assert.equal(r[0].href, "/ficha/c1");
  assert.equal(r[0].detalle, "Ficha · termina en 1234", "no muestra el teléfono entero");
  assert.equal(r[1].href, "/panel/coberturas_medicas/chats/v1");
  assert.equal(r[2].href, "/panel/coberturas_medicas/campanas/k1");
  assert.equal(r[2].detalle, "Campaña · Enviando");
});

test("paleta: Jurídico conserva sus direcciones (ficha, chat y campaña)", () => {
  const r = resultadosDelServidor(
    { contactos: [{ id: "c1", full_name: "X", area: "penal", rubro_id: RUBRO_IDS.juridico }], chats: [{ id: "v1", area: "civil" }], campanas: [{ id: "k1", name: "C", area: "civil" }] },
    "juridico",
    RUBRO_IDS.juridico,
    AREAS_DE_PERFIL.juridico,
  );
  assert.deepEqual(r.map((x) => x.href), ["/prospectos/c1", "/inbox/v1", "/campanas/k1"]);
  assert.equal(enlaceChat("marketing", "a"), "/panel/marketing/chats/a");
  assert.equal(enlaceCampana("juridico", "b"), "/campanas/b");
  assert.equal(telefonoCorto("12"), null);
});

test("paleta: grupos en orden fijo y flechas que dan la vuelta", () => {
  const items = [
    { id: "p", tipo: "pantalla" as const, titulo: "P" },
    { id: "a", tipo: "accion" as const, titulo: "A" },
    { id: "c", tipo: "contacto" as const, titulo: "C" },
  ];
  assert.deepEqual(agruparResultados(items, true).map((g) => g.tipo), ["contacto", "pantalla", "accion"]);
  assert.deepEqual(ordenVisible(agruparResultados(items, false)).map((r) => r.id), ["a", "p", "c"]);
  assert.equal(moverIndice(-1, 3, "ArrowDown"), 0);
  assert.equal(moverIndice(2, 3, "ArrowDown"), 0);
  assert.equal(moverIndice(0, 3, "ArrowUp"), 2);
  assert.equal(moverIndice(1, 3, "Home"), 0);
  assert.equal(moverIndice(1, 3, "End"), 2);
  assert.equal(moverIndice(0, 0, "ArrowDown"), -1);
});

test("paleta: Ctrl+K y Cmd+K abren; con Alt o Mayúsculas no", () => {
  const e = (o: Partial<{ key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }>) => ({ key: "k", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...o });
  assert.equal(esAtajoBuscar(e({ ctrlKey: true })), true);
  assert.equal(esAtajoBuscar(e({ metaKey: true, key: "K" })), true);
  assert.equal(esAtajoBuscar(e({ ctrlKey: true, shiftKey: true })), false);
  assert.equal(esAtajoBuscar(e({ ctrlKey: true, altKey: true })), false);
  assert.equal(esAtajoBuscar(e({})), false);
});

// 19/12 (revisión): router.push no avisa «hashchange» si solo cambia el ancla; ese salto lo hace la paleta.
test("paleta: en la misma página, un cambio de solo el ancla se salta a mano; lo demás va por router.push", () => {
  const base = "https://panel.example";
  // Ya en /perfiles/detalle: «Centro de trabajo» cambia solo el ancla.
  assert.equal(cambioDeAncla("/perfiles/detalle#central", `${base}/perfiles/detalle`), "/perfiles/detalle#central");
  // Desde «Con IA», «Cambiar de perfil» saca el ancla (vuelve a «Mi trabajo»), y entre vistas también.
  assert.equal(cambioDeAncla("/perfiles/detalle", `${base}/perfiles/detalle#central`), "/perfiles/detalle");
  assert.equal(cambioDeAncla("/perfiles/detalle#empresa", `${base}/perfiles/detalle#central`), "/perfiles/detalle#empresa");
  assert.equal(cambioDeAncla("/cerebro#mapa", `${base}/cerebro`), "/cerebro#mapa");
  // Desde la sala es otra página.
  assert.equal(cambioDeAncla("/perfiles/detalle#central", `${base}/perfiles`), null);
  // La misma dirección, otra página, otra consulta u otro sitio: router.push de siempre.
  assert.equal(cambioDeAncla("/perfiles/detalle#central", `${base}/perfiles/detalle#central`), null);
  assert.equal(cambioDeAncla("/perfiles/detalle", `${base}/perfiles/detalle`), null);
  assert.equal(cambioDeAncla("/perfiles/detalle#central", `${base}/cerebro`), null);
  assert.equal(cambioDeAncla("/perfiles/detalle#central", `${base}/perfiles/detalle?next=%2Fcerebro`), null);
  assert.equal(cambioDeAncla("https://otro.example/perfiles/detalle#central", `${base}/perfiles/detalle`), null);
  assert.equal(cambioDeAncla("/perfiles/detalle#central", "no es una dirección"), null);
  // Cada pantalla general con ancla, elegida desde su propia página, se salta a mano.
  const conAncla = itemsLocales(null).filter((i) => i.href?.includes("#"));
  assert.deepEqual(conAncla.map((r) => r.href), ["/perfiles/detalle#central", "/cerebro#mapa"]);
  for (const r of conAncla) assert.equal(cambioDeAncla(r.href!, `${base}${r.href!.split("#")[0]}`), r.href, r.id);
});

// ——— Modo tutorial ———

test("tutorial: cada pantalla pedida tiene pasos cortos y con dónde señalar", () => {
  // 11/12: se suman las pantallas que faltaban (menú «Más», Contactos, Resultados, conversación, ficha de Marketing…).
  const pedidas: PantallaTutorial[] = [
    "hoy", "chats", "ficha", "captados", "campanas", "bot", "oficina", "cerebro", "mapa", "jarvis", "bandeja",
    "conversacion", "ficha_marketing", "etapas", "citas", "seguimiento", "prospectos", "presupuestos", "por_base", "bases", "extraer",
    "resultados", "salud", "configuracion", "lineas", "plantillas", "perfil_whatsapp", "wasender", "redes", "laboratorio", "inicio", "perfiles",
  ];
  assert.deepEqual(Object.keys(PASOS).sort(), [...pedidas].sort());
  for (const p of pedidas) {
    assert.ok(NOMBRE_PANTALLA[p], p);
    assert.ok(PASOS[p].length >= 1, `${p}: al menos un paso`);
    for (const paso of PASOS[p]) {
      assert.ok(paso.donde.length > 0 && paso.donde.every((s) => s.trim()), `${p}: selector`);
      assert.ok(paso.titulo.length <= 40, `${p}: título corto «${paso.titulo}»`);
      const frases = paso.texto.split(/[.!?](\s|$)/).filter((x) => x.trim()).length;
      assert.ok(frases <= 2 && paso.texto.length <= 160, `${p}: una o dos frases «${paso.texto}»`);
      assert.ok(!/Kocos|ORVIAN/i.test(paso.texto + paso.titulo), "sin nombres prohibidos");
    }
  }
});

test("tutorial: reconoce la pantalla por la dirección, en los cuatro perfiles", () => {
  const casos: [string, string, PantallaTutorial | null][] = [
    ["/hoy", "", "hoy"],
    ["/conversaciones", "", "chats"],
    ["/inbox/abc", "", "chats"],
    ["/panel/marketing/chats", "", "chats"],
    ["/prospectos/abc", "", "ficha"],
    ["/ficha/abc", "", "ficha"],
    ["/contactos/captados", "", "captados"],
    ["/campanas", "", "campanas"],
    ["/panel/agencia_0km/campanas/xyz", "", "campanas"],
    ["/agentes", "", "bot"],
    ["/panel/coberturas_medicas/agentes", "", "bot"],
    ["/oficina", "", "oficina"],
    ["/cerebro", "", "cerebro"],
    ["/cerebro", "#mapa", "mapa"],
    ["/asistente", "", "jarvis"],
    ["/bandeja", "", "bandeja"],
    ["/prospectos", "", "prospectos"],
    ["/conversacion/abc", "", "conversacion"],
    ["/panel/marketing/lead/abc", "", "ficha_marketing"],
    ["/contactos", "", "etapas"],
    ["/redes/plantillas", "", "plantillas"],
    ["/redes", "", "redes"],
    ["/login", "", null],
  ];
  for (const [ruta, hash, esperado] of casos) assert.equal(pantallaTutorialDeRuta(ruta, hash), esperado, `${ruta}${hash}`);
});

test("tutorial: pasos, progreso y arranque", () => {
  const total = pasosDe("hoy").length;
  assert.equal(moverPaso(0, total, -1), 0);
  assert.equal(moverPaso(total - 1, total, 1), total - 1);
  assert.equal(moverPaso(0, total, 1), 1);
  assert.equal(textoProgreso(0, 3), "Paso 1 de 3");
  assert.deepEqual(pasosDe(null), []);
  assert.equal(debeArrancar(false, [], "hoy"), false, "apagado no arranca");
  assert.equal(debeArrancar(true, [], "hoy"), true);
  assert.equal(debeArrancar(true, ["hoy"], "hoy"), false, "ya visto no arranca solo");
  assert.equal(debeArrancar(true, [], null), false);
});

test("tutorial: lo guardado en el navegador se lee siempre sin romperse", () => {
  assert.equal(leerModo("1"), true);
  assert.equal(leerModo(null), false);
  assert.equal(leerModo("true"), false);
  assert.deepEqual(leerVistos('["hoy","inventada",3]'), ["hoy"]);
  assert.deepEqual(leerVistos("{roto"), []);
  assert.deepEqual(leerVistos('{"a":1}'), []);
  assert.deepEqual(marcarVisto(["hoy"], "hoy"), ["hoy"]);
  assert.deepEqual(marcarVisto(["hoy"], "mapa"), ["hoy", "mapa"]);
  assert.equal(primerSelector(["#no", "#si"], (s) => s === "#si"), "#si");
  assert.equal(primerSelector(["::roto"], () => { throw new Error("x"); }), null);
});
