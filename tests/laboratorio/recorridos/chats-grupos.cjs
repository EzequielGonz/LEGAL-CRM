/**
 * Laboratorio aislado · los 25 casos de aceptación de Chats (docs/ejecucion-plan-2512/planos/04-bandeja.md, sección 5).
 *   LAB_PIN=… node tests/laboratorio/recorridos/chats-grupos.cjs <carpeta> [tanda | número de caso]…
 * Sin tanda corre todo. Cada tanda ronda el minuto, y `<carpeta>/informe.json` junta lo de todas las corridas.
 *   LAB_TEMA=claro      los mismos casos en claro (por defecto, oscuro)
 *   LAB_VISTA=cel,nota  solo esos tamaños: pc 1440×900, nota 1366×768, cel 390×844, chico 360×640
 *   LAB_FOTOS=1         capturas de los casos que pasan (de los que fallan se saca siempre)
 *
 * Necesita la base recién sembrada con sembrar.sql y sembrar-chats.sql: las ventanas de 24 h son de verdad.
 * Los pedidos se cortan o se demoran en el navegador. Lo que decide el servidor lo cubren las pruebas de integración
 * que nombra cada caso (`servidor`): acá se mira lo que se ve y se comprueba que esas pruebas sigan existiendo.
 */
const { chromium } = require("playwright");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { BASE, sql } = require("./lib.cjs");

const RAIZ = path.join(__dirname, "../../..");
const TEMA = process.env.LAB_TEMA === "claro" ? "claro" : "oscuro";
const [CARPETA, ...PEDIDO] = process.argv.slice(2);

const VISTAS = {
  pc: { viewport: { width: 1440, height: 900 } },
  nota: { viewport: { width: 1366, height: 768 } },
  cel: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  chico: { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true },
};
const SOLO = (process.env.LAB_VISTA ?? Object.keys(VISTAS).join(",")).split(",");
const esCel = (v) => !!VISTAS[v].isMobile;

const NEGOCIOS = {
  juridico: { lista: "/inbox", waba: "WABA-FALSA-LAB-CIVIL" },
  marketing: { lista: "/panel/marketing/chats", waba: "WABA-FALSA-LAB-MARKETING" },
  coberturas_medicas: { lista: "/panel/coberturas_medicas/chats", waba: "WABA-FALSA-LAB-COBERTURAS_MEDICAS" },
  agencia_0km: { lista: "/panel/agencia_0km/chats", waba: "WABA-FALSA-LAB-AGENCIA_0KM" },
};
const SLUGS = Object.keys(NEGOCIOS);
const NOMBRES = ["Captados", "Prioritarios", "Seguimiento", "Todas", "Incidencias"];

/** Los mismos ids fijos de sembrar-chats.sql. */
const id = (clave) => createHash("md5").update(`labchat:${clave}`).digest("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
const chatDe = (slug, caso) => id(`chat:${slug}:${caso}`);
const contactoDe = (slug, caso) => id(`${slug}:${caso}`);

const nombreDe = (slug, caso) => sql(`select full_name from contacts where id = '${contactoDe(slug, caso)}'`);
/** Quién atiende, la última toma y cuántos mensajes hay: lo que un envío que no salió no puede cambiar. */
const estadoDelChat = (chat) => sql(`select ai_enabled, human_takeover_at, (select count(*) from messages where conversation_id = c.id) from conversations c where id = '${chat}'`);

/* ───────────── Resultado e informe ───────────── */

/** Sin panel no hay recorrido: corta la corrida y no toca lo que ya estaba en el informe. */
class SinPanel extends Error {}
const resultados = [];
const errores = [];
let ctx = null;
let p = null;
let vista = null;
let caso = null;
let navegador = null;
let sesion = null;
/** Mientras un caso corta pedidos a propósito, lo que se queja el navegador va marcado. */
let provocando = false;

function ok(que, paso, detalle = "") {
  const texto = typeof detalle === "string" ? detalle : JSON.stringify(detalle);
  caso.pasos.push({ vista, que, paso: !!paso, ...(texto && !paso ? { detalle: texto.slice(0, 900) } : {}) });
  return !!paso;
}
const noSePuede = (porque) => caso.fuera.push(porque);

async function foto(nombre, siempre = false) {
  if (!siempre && !process.env.LAB_FOTOS) return;
  await p.screenshot({ path: path.join(CARPETA, `caso${String(caso.n).padStart(2, "0")}-${nombre}-${vista}-${TEMA}.png`) }).catch(() => {});
}

/* ───────────── Navegador: un contexto y una página por vez ───────────── */

async function cerrar() {
  const viejo = ctx;
  // Un pedido a medio contestar no puede tirar abajo la corrida.
  await p?.unrouteAll({ behavior: "ignoreErrors" }).catch(() => {});
  ctx = p = null;
  await viejo?.close().catch(() => {});
}

async function abrirVista(v, opciones = {}) {
  await cerrar();
  vista = v;
  ctx = await navegador.newContext({ ...VISTAS[v], deviceScaleFactor: Number(process.env.LAB_ESCALA ?? 1), locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires", storageState: sesion ?? undefined, ...opciones });
  if (!sesion) {
    const r = await ctx.request.post(`${BASE}/api/acceso/ingresar`, { data: { pin: process.env.LAB_PIN } }).catch(() => null);
    if (!r?.ok()) throw new SinPanel(`No se pudo ingresar al panel (${r?.status() ?? "no contesta"}): no se corrió nada más.`);
    sesion = await ctx.storageState();
    // En modo desarrollo la primera vez compila la ruta y tarda más de lo que el saludo espera.
    await ctx.request.get(`${BASE}/api/conversations/${chatDe("juridico", "rvenc")}/plantilla?perfil=juridico`, { timeout: 90_000 });
  }
  // La entrada en 3D se muestra una vez por sesión. El tema es el que guarda el interruptor del panel, no el del sistema.
  await ctx.addInitScript((tema) => {
    try {
      sessionStorage.setItem("lab", "1");
      if (!localStorage.getItem("panel-modo")) localStorage.setItem("panel-modo", tema);
    } catch {}
  }, TEMA);
  p = await ctx.newPage();
  const anotar = (tipo, texto) => errores.push({ caso: caso.n, vista, tema: TEMA, tipo, provocado: provocando, url: p?.url().replace(BASE, "") ?? "", texto: String(texto).slice(0, 4000) });
  p.on("pageerror", (e) => anotar("excepción", e.stack ?? e.message));
  p.on("console", (m) => m.type() === "error" && anotar("consola", `${m.text()}${m.location().url ? ` [${m.location().url.replace(BASE, "")}]` : ""}`));
  p.on("response", (r) => r.status() >= 500 && anotar("respuesta", `${r.status()} ${r.request().method()} ${r.url().replace(BASE, "")}`));
}

const porVista = (vistas, fn) => async () => {
  for (const v of vistas.filter((x) => SOLO.includes(x))) {
    await abrirVista(v);
    await fn(v);
    await avisosDeNext();
  }
};

/** El cartel «N Issues» de Next en desarrollo, con lo que diga adentro. */
async function avisosDeNext() {
  const texto = await p?.evaluate(() => document.querySelector("nextjs-portal")?.shadowRoot?.textContent?.replace(/\s+/g, " ") ?? "").catch(() => "");
  if (/\d+\s*Issues?/i.test(texto ?? "")) {
    await p.evaluate(() => document.querySelector("nextjs-portal").shadowRoot.querySelector("[data-issues-open]")?.click()).catch(() => {});
    await p.waitForTimeout(400);
    const abierto = await p.evaluate(() => document.querySelector("nextjs-portal")?.shadowRoot?.querySelector("[data-nextjs-dialog]")?.innerText ?? "").catch(() => "");
    errores.push({ caso: caso.n, vista, tema: TEMA, tipo: "cartel de Next", provocado: provocando, url: p.url().replace(BASE, ""), texto: (abierto || texto).slice(0, 4000) });
    await foto("cartel-next", true);
  }
}

const tocar = (l) => (esCel(vista) ? l.tap({ timeout: 15_000 }) : l.click({ timeout: 15_000 }));
const pausa = (ms) => p.waitForTimeout(ms);
/** Espera hasta que `fn` sea cierta. No corta: devuelve si llegó. */
async function espera(fn, ms = 8_000) {
  const fin = Date.now() + ms;
  for (;;) {
    if (await Promise.resolve().then(fn).catch(() => false)) return true;
    if (Date.now() > fin) return false;
    await pausa(100);
  }
}

const RAIZ_LISTA = ".marco-inbox > .cc:not(.cc-marco-chat)";
/** Con filas, vacía o con error, y con las cifras puestas (también «—»). */
const listaLista = (ms = 45_000) =>
  p.waitForFunction(
    (raiz) => {
      const l = document.querySelector(raiz);
      return l && l.querySelector("[data-fila], .d-vacio, [role=alert]") && !l.querySelector("nav[aria-label='Grupos de chats'] a > span.h-2") && l.querySelector("nav a[aria-current]");
    },
    RAIZ_LISTA,
    { timeout: ms }
  );
async function irLista(slug, consulta = "") {
  await p.goto(`${BASE}${NEGOCIOS[slug].lista}${consulta}`, { waitUntil: "load", timeout: 90_000 });
  await listaLista();
}
async function irChat(slug, caso, consulta = "") {
  await p.goto(`${BASE}${NEGOCIOS[slug].lista}/${chatDe(slug, caso)}${consulta}`, { waitUntil: "load", timeout: 90_000 });
  await chatListo();
}
/** El editor, o el saludo ya resuelto. El servidor manda siempre el editor: si la ventana cerró se sabe después de montar. */
async function chatListo() {
  const listo = () =>
    p.waitForFunction(
      () => {
        const e = document.querySelector(".cc-campo, .rp-saludo .rp-quien, .rp-saludo [role=alert]");
        return e && Object.keys(e).some((k) => k.startsWith("__reactProps"));
      },
      null,
      { timeout: 60_000 }
    );
  await listo();
  await pausa(500);
  await listo();
}

const leerGrupos = () =>
  p.evaluate(
    (raiz) =>
      [...document.querySelectorAll(`${raiz} nav[aria-label='Grupos de chats'] a`)].map((a) => {
        const [nombre, cifra] = [a.firstChild.textContent.trim(), a.querySelector("span")];
        const texto = cifra?.firstElementChild?.textContent ?? cifra?.textContent ?? null;
        return { nombre, cifra: texto === null ? undefined : texto === "—" ? null : Number(texto.replace(/\./g, "")), actual: a.getAttribute("aria-current") === "page" };
      }),
    RAIZ_LISTA
  );
const leerFilas = () =>
  p.evaluate((raiz) => {
    const lista = document.querySelector(raiz);
    let tramo = null;
    return [...lista.querySelectorAll("ul > li")].flatMap((li) => {
      const titulo = li.querySelector(":scope > h3");
      if (titulo) tramo = titulo.textContent.trim();
      if (!li.dataset.fila) return [];
      return [{ clave: li.dataset.fila, tramo, texto: li.innerText.replace(/\s+/g, " ").trim(), motivo: li.querySelector("[title^='Motivo: ']")?.title.slice(8) ?? "", href: li.querySelector("a")?.getAttribute("href") ?? null, enlaces: [...li.querySelectorAll("a, button")].map((e) => e.textContent.trim()) }];
    });
  }, RAIZ_LISTA);
/** Toca un grupo y espera su lista. */
async function abrirGrupo(nombre) {
  await tocar(p.locator(`${RAIZ_LISTA} nav[aria-label='Grupos de chats'] a`, { hasText: nombre }));
  await p.waitForFunction(([raiz, n]) => document.querySelector(`${raiz} nav a[aria-current]`)?.textContent.startsWith(n) && document.querySelector(`${raiz} h2`)?.textContent === n, [RAIZ_LISTA, nombre], { timeout: 15_000 });
  await listaLista();
}
const filaDe = (filas, slug, caso) => filas.find((f) => (f.href ?? "").includes(chatDe(slug, caso)));
const consulta = () => new URL(p.url()).searchParams;
const pastilla = () => p.locator(".cc-cabecera-chat .pm-pastilla").innerText();
const boton = (nombre) => p.getByRole("button", { name: nombre, exact: true });

/** Le pide al panel desde la página: compilado, la sesión solo viaja por el navegador. */
const alPanel = (ruta, cuerpo) =>
  p.evaluate(
    async ([u, c]) => {
      const x = await fetch(u, c ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c) } : undefined);
      return { ok: x.ok, estado: x.status, json: await x.json().catch(() => ({})) };
    },
    [ruta, cuerpo ?? null]
  );

/** Contesta en lugar del servidor y anota cada pedido. */
async function interceptar(patron, metodo, responder) {
  const pedidos = [];
  await p.route(patron, async (r) => {
    if (r.request().method() !== metodo) return r.fallback();
    pedidos.push(r.request().postDataJSON?.() ?? null);
    return responder(r, pedidos.length);
  });
  return pedidos;
}
const responder = (json, status = 200, demora = 0) => async (r) => {
  if (demora) await new Promise((s) => setTimeout(s, demora));
  await r.fulfill({ status, json }).catch(() => {});
};
/**
 * El laboratorio no tiene cargada la cuenta de Meta de cada línea, así que el servidor contesta «no hay plantillas». Se
 * completa esa respuesta con las aprobadas del negocio y un saludo corto; el motivo, la línea y si puede seguir el
 * asistente son los del servidor. `mandar` contesta el envío.
 */
async function conPlantillas(slug, mandar) {
  const nombres = sql(`select name || '|' || body_text from whatsapp_templates where waba_id = '${NEGOCIOS[slug].waba}' and status = 'APPROVED' order by name`).split("\n").map((l) => l.split("|"));
  const una = (nombre, texto, variables = []) => ({ id: id(`plantilla:${nombre}`), nombre, texto, variables, asignada: false, paraReabrir: false, elegida: false, encabezado: null, pie: null, botones: [], huella: "laboratorio" });
  const pedidos = [];
  await p.route(PLANTILLA, async (r) => {
    if (r.request().method() === "POST") {
      pedidos.push(r.request().postDataJSON());
      return mandar(r);
    }
    const real = await (await r.fetch()).json();
    const chat = r.request().url().match(/conversations\/([^/]+)/)[1];
    const persona = sql(`select split_part(full_name, ' ', 1) from contacts c join conversations v on v.contact_id = c.id where v.id = '${chat}'`);
    const saludo = una(`${slug}_saludo_corto`, "Hola {{1}}, ¿cómo estás?", [{ token: "{{1}}", etiqueta: "Nombre", propuesto: persona }]);
    return r.fulfill({ json: { ...real, bloqueo: null, plantillas: [saludo, ...nombres.map(([n, t]) => una(n, t))] } });
  });
  return pedidos;
}
const NO_TENIA_QUE_SALIR = responder({ error: "no tenía que salir", incierto: false }, 409);
const SIN_CUENTA = "El laboratorio no tiene cargada la cuenta de Meta de cada línea: el servidor no ofrece plantillas y la lista se completa en el navegador.";
const ENVIO = /\/api\/conversations\/[^/]+\/messages/;
const PLANTILLA = /\/api\/conversations\/[^/]+\/plantilla/;

/** Contraste AA de lo que se ve adentro de `donde`, con axe. */
async function contraste(donde, que) {
  await p.evaluate(fs.readFileSync(require.resolve("axe-core/axe.min.js", { paths: [RAIZ] }), "utf8"));
  const malos = await p.evaluate(async (d) => {
    const r = await window.axe.run(document.querySelector(d), { runOnly: { type: "rule", values: ["color-contrast"] } });
    return r.violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(" ").slice(-90)} · «${n.html.replace(/<[^>]+>/g, "").slice(0, 30)}» · ${n.any[0]?.data?.contrastRatio} de ${n.any[0]?.data?.expectedContrastRatio}`));
  }, donde);
  ok(`${que}: contraste AA`, malos.length === 0, malos.slice(0, 6));
}

const sinDesborde = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
/** Entero en la pantalla y sin nada encima. */
const aLaVista = (l) =>
  l.evaluate((e) => {
    const b = e.getBoundingClientRect();
    if (!b.width || b.top < 0 || b.left < 0 || b.bottom > innerHeight + 0.5 || b.right > innerWidth + 0.5) return false;
    return [[b.left + b.width / 2, b.top + 3], [b.left + b.width / 2, b.bottom - 3], [b.left + 4, b.top + b.height / 2], [b.right - 4, b.top + b.height / 2]].every(([x, y]) => {
      const t = document.elementFromPoint(x, y);
      return t && (e === t || e.contains(t));
    });
  });
/** Filas enteras en lo que se ve de la lista. */
const filasEnteras = () =>
  p.evaluate((raiz) => {
    const caja = document.querySelector(`${raiz} .overflow-y-auto`).getBoundingClientRect();
    return [...document.querySelectorAll(`${raiz} [data-fila]`)].filter((f) => {
      const b = f.getBoundingClientRect();
      return b.top >= caja.top - 0.5 && b.bottom <= Math.min(caja.bottom, innerHeight) + 0.5;
    }).length;
  }, RAIZ_LISTA);

/* ───────────── Los casos ───────────── */

const CASOS = [
  {
    n: 1, tanda: "cifras", titulo: "Mismo orden de grupos y cada cifra igual a su cantidad de filas",
    correr: porVista(["pc", "nota", "cel"], async () => {
      for (const slug of SLUGS) {
        await irLista(slug);
        const orden = (await leerGrupos()).map((g) => g.nombre);
        ok(`${slug}: orden de los grupos`, orden.join() === NOMBRES.join(), orden);
        ok(`${slug}: los cinco a la vista`, (await Promise.all((await p.locator(`${RAIZ_LISTA} nav a`).all()).map(aLaVista))).every(Boolean));
        for (const g of NOMBRES.filter((x) => x !== "Todas")) {
          await abrirGrupo(g);
          const filas = await leerFilas();
          for (let siguiente = p.locator("button[aria-label='Página siguiente']:visible"); (await siguiente.count()) && (await siguiente.isEnabled()); ) {
            const antes = filas.at(-1).clave;
            await tocar(siguiente);
            await espera(async () => (await leerFilas()).at(-1)?.clave !== antes);
            filas.push(...(await leerFilas()));
          }
          const { cifra } = (await leerGrupos()).find((x) => x.nombre === g);
          // Las detenciones son un registro: se ven y no suman.
          const suman = filas.filter((f) => f.tramo !== "Detenciones").length;
          ok(`${slug} · ${g}: cifra = filas`, cifra === suman && suman > 0, { cifra, suman });
          ok(`${slug} · ${g}: ninguna repetida`, new Set(filas.map((f) => f.clave)).size === filas.length);
        }
        await abrirGrupo("Todas");
        const pie = await p.locator("button[aria-label='Página siguiente']:visible").locator("xpath=../..").innerText();
        const total = Number(pie.match(/[\d.]+/)?.[0].replace(/\./g, ""));
        const enBase = Number(sql(`select count(*) from conversations where area::text = any('{${slug === "juridico" ? "civil,penal" : slug}}')`));
        ok(`${slug} · Todas: el total del pie es el de la base`, total === enBase, { total, enBase });
        if (slug === "juridico") await foto("todas");
      }
    }),
  },
  {
    n: 2, tanda: "cambio", titulo: "Una persona pide hablar con alguien: cifra y fila cambian juntas, y al contestarle bajan juntas",
    correr: async () => {
      const slug = "marketing";
      const chat = chatDe(slug, "prog");
      const mensaje = id(`msg:${slug}:prog:respuesta-del-recorrido`);
      // Siempre el mismo mensaje: «sin contestar» es dejarlo antes de lo último que escribió la persona.
      const contestar = (cuando) =>
        sql(`insert into messages (id, conversation_id, sender_type, direction, body, created_at, delivery_status, delivery_status_at, origin)
             values ('${mensaje}', '${chat}', 'admin', 'saliente', 'Hola, soy del equipo. Contame.', ${cuando}, 'entregado', ${cuando}, 'atencion_humana')
             on conflict (id) do update set created_at = excluded.created_at, delivery_status_at = excluded.delivery_status_at`);
      const pedir = (si) =>
        sql(`update opportunities set attention_state = '${si ? "requiere_humano" : "ia"}', attention_reason = ${si ? "'pide_persona'" : "null"}, attention_category = ${si ? "'comercial'" : "null"} where contact_id = '${contactoDe(slug, "prog")}'`);
      const antesDeTodo = `(select min(created_at) - interval '1 minute' from messages where conversation_id = '${chat}' and id <> '${mensaje}')`;
      const ver = async () => {
        await irLista(slug, "?grupo=prioritarios");
        const filas = await leerFilas();
        return { cifra: (await leerGrupos())[1].cifra, filas: filas.length, esta: filaDe(filas, slug, "prog") };
      };
      /** El servidor guarda la lista 20 s: se espera a que la suelte. */
      const hasta = (n) => espera(async () => (await alPanel(`/api/chats/grupos?perfil=${slug}&conteos=1`)).json.conteos.prioritarios === n, 30_000);
      const vistas = ["pc", "cel"].filter((v) => SOLO.includes(v));
      if (!vistas.length) return;
      contestar(antesDeTodo);
      pedir(false);
      try {
        await abrirVista(vistas[0]);
        await pausa(20_500);
        const antes = await ver();
        ok("antes: no está y la cifra es la cantidad de filas", !antes.esta && antes.cifra === antes.filas, antes);
        pedir(true);
        await hasta(antes.cifra + 1);
        for (const v of vistas) {
          await abrirVista(v);
          const x = await ver();
          ok("pide una persona: suben juntas", x.cifra === antes.cifra + 1 && x.filas === antes.filas + 1, { antes: antes.cifra, cifra: x.cifra, filas: x.filas });
          ok("la fila dice por qué", x.esta?.motivo === "Pide hablar con una persona", x.esta);
          await foto("pide");
        }
        contestar("now()");
        await hasta(antes.cifra);
        for (const v of vistas) {
          await abrirVista(v);
          const x = await ver();
          ok("se le contesta: bajan juntas", x.cifra === antes.cifra && x.filas === antes.filas && !x.esta, { antes: antes.cifra, cifra: x.cifra, filas: x.filas });
        }
      } finally {
        contestar(antesDeTodo);
        pedir(false);
      }
    },
    nota: "La respuesta del equipo se carga en la base: el laboratorio no manda mensajes.",
  },
  {
    n: 3, tanda: "filas", titulo: "Un captado derivado sigue en Captados, en «Derivados»",
    correr: porVista(["pc", "nota", "cel"], async () => {
      for (const slug of SLUGS) {
        await irLista(slug, "?grupo=captados");
        const f = filaDe(await leerFilas(), slug, "der1");
        ok(`${slug}: está en «Derivados» y no ofrece derivar`, f?.tramo === "Derivados" && !f.enlaces.some((e) => e.startsWith("Derivar")), f ?? "no está");
      }
    }),
  },
  {
    n: 4, tanda: "filas", titulo: "Un captado derivado que vuelve a escribir está en Captados y en Prioritarios, con su motivo",
    correr: porVista(["pc", "nota", "cel"], async () => {
      for (const slug of SLUGS) {
        await irLista(slug, "?grupo=captados");
        const f = filaDe(await leerFilas(), slug, "der2");
        ok(`${slug}: sigue en Captados`, f?.tramo === "Derivados", f ?? "no está");
        await abrirGrupo("Prioritarios");
        const pr = filaDe(await leerFilas(), slug, "der2");
        ok(`${slug}: está en Prioritarios con su motivo`, pr?.motivo === "Captado: volvió a escribir", pr ?? "no está");
      }
    }),
  },
  {
    n: 5, tanda: "toques", titulo: "En celular, dos toques hasta un chat pendiente, desde el inicio y desde el menú",
    correr: porVista(["cel", "chico"], async (v) => {
      const segundoToque = async (que) => {
        await listaLista();
        // La primera con chat: quien no tiene abre la ficha.
        await tocar(p.locator(`${RAIZ_LISTA} [data-fila] a[href*='${new URL(p.url()).pathname}/']`).first());
        const llego = await p.waitForSelector(".cc-marco-chat", { timeout: 45_000 }).then(() => true, () => false);
        ok(`${que}: al segundo toque se ve el chat`, llego && (await p.locator(".cc-cabecera-chat").isVisible()), p.url());
      };
      for (const slug of v === "cel" ? SLUGS : ["juridico"]) {
        await p.goto(`${BASE}/hoy?perfil=${slug}`, { waitUntil: "load", timeout: 90_000 });
        await tocar(p.locator("nav.barra-inferior a[aria-label='Chats']"));
        await p.waitForURL((u) => u.pathname === NEGOCIOS[slug].lista, { timeout: 45_000 });
        await listaLista();
        ok(`${slug} · menú: abre en Prioritarios`, (await leerGrupos())[1].actual, p.url());
        await segundoToque(`${slug} · menú`);
        await p.goto(`${BASE}/perfiles/detalle`, { waitUntil: "load", timeout: 90_000 });
        await tocar(p.locator(`a[href^='/hoy/responder?perfil=${slug}']:visible`).first());
        await p.waitForURL((u) => u.pathname === NEGOCIOS[slug].lista, { timeout: 45_000 });
        await segundoToque(`${slug} · inicio`);
      }
    }),
  },
  {
    n: 6, tanda: "vuelta", titulo: "Penal y búsqueda, abrir, escribir sin enviar, ficha, volver y reabrir: todo sigue",
    correr: porVista(["pc", "nota", "cel"], async (v) => {
      const texto = "Texto sin enviar del recorrido";
      const volver = () => (esCel(v) ? tocar(p.getByRole("link", { name: "Volver a la lista" })) : p.goBack());
      const enLista = () => p.waitForURL((u) => u.pathname === "/inbox", { timeout: 45_000 }).then(() => listaLista());

      await irLista("juridico", "?grupo=prioritarios");
      await tocar(boton("Penal"));
      await p.getByLabel("Buscar por nombre o teléfono").fill("echague");
      await p.keyboard.press("Enter");
      await espera(async () => consulta().get("q") === "echague" && (await leerFilas()).length === 1);
      const filtrada = await leerFilas();
      ok("Penal y búsqueda dejan a esa persona", filtrada.length === 1 && filaDe(filtrada, "juridico", "toma"), filtrada.map((f) => f.texto));
      const abrir = async () => {
        await tocar(p.locator(`${RAIZ_LISTA} [data-fila] a`).first());
        await p.waitForURL(new RegExp(chatDe("juridico", "toma")), { timeout: 45_000 });
        await chatListo();
      };
      await abrir();
      await p.fill(".cc-campo", texto);
      const verFicha = boton("Ver ficha");
      if (await verFicha.isVisible()) {
        await tocar(verFicha);
        ok("la ficha se abre encima", await p.locator("#cc-panel-ficha[role=dialog]").isVisible());
        await foto("ficha");
        await tocar(boton("Cerrar ficha y volver al chat"));
        ok("al cerrarla, el texto sigue", (await p.inputValue(".cc-campo")) === texto);
      } else ok("la ficha está al lado", await p.locator("#cc-panel-ficha").isVisible());
      await volver();
      await enLista();
      const c = consulta();
      ok("al volver siguen grupo, Penal y búsqueda en la dirección", c.get("grupo") === "prioritarios" && c.get("penal") === "1" && c.get("q") === "echague", p.url());
      ok("y en la pantalla", (await p.getByLabel("Buscar por nombre o teléfono").inputValue()) === "echague" && (await boton("Penal").getAttribute("aria-pressed")) === "true" && (await leerFilas()).length === 1);
      await abrir();
      ok("al reabrir está el texto", (await p.inputValue(".cc-campo")) === texto, await p.inputValue(".cc-campo"));
      await p.fill(".cc-campo", "");

      await irLista("juridico", "?grupo=todas");
      await tocar(p.locator("button[aria-label='Página siguiente']:visible"));
      await espera(() => consulta().get("pagina") === "2");
      await listaLista();
      await pausa(600);
      const caja = p.locator(`${RAIZ_LISTA} .overflow-y-auto`);
      const lugar = () => caja.evaluate((e) => Math.round(e.scrollTop));
      await caja.evaluate((e) => e.scrollTo(0, 600));
      await pausa(300);
      const cual = await p.evaluate((raiz) => {
        const y = document.querySelector(`${raiz} .overflow-y-auto`).getBoundingClientRect().top + 100;
        return [...document.querySelectorAll(`${raiz} [data-fila]`)].find((f) => f.getBoundingClientRect().top > y).dataset.fila;
      }, RAIZ_LISTA);
      const antes = await lugar();
      await tocar(p.locator(`${RAIZ_LISTA} [data-fila="${cual}"] a`).first());
      await p.waitForURL(new RegExp(cual), { timeout: 45_000 });
      await p.waitForSelector(".cc-marco-chat", { timeout: 45_000 });
      await volver();
      await enLista();
      ok("sigue la página", consulta().get("pagina") === "2", p.url());
      await espera(async () => Math.abs((await lugar()) - antes) <= 4, 4_000);
      ok("sigue la posición", Math.abs((await lugar()) - antes) <= 4, { antes, despues: await lugar() });
    }),
  },
  {
    n: 7, tanda: "negocio", titulo: "De un chat de VITA con borrador a Compara Tu Obra Social: nada de VITA, tampoco con su respuesta demorada 5 s",
    correr: porVista(["pc", "nota", "cel"], async () => {
      const borrador = "Borrador de VITA que no tiene que viajar";
      await irChat("juridico", "toma", "?grupo=prioritarios&penal=1&q=echague");
      await p.fill(".cc-campo", borrador);
      // La lista de VITA vuelve a pedirse y su respuesta llega 5 s después, con el otro negocio ya abierto.
      let demoradas = 0;
      await p.route(/\/api\/(chats\/grupos|inbox)\?.*perfil=juridico/, async (r) => {
        const x = await r.fetch().catch(() => null);
        demoradas++;
        await new Promise((s) => setTimeout(s, 5_000));
        await (x ? r.fulfill({ response: x }) : r.abort()).catch(() => {});
      });
      if (esCel(vista)) await tocar(p.getByRole("link", { name: "Volver a la lista" }));
      else await tocar(p.locator(`${RAIZ_LISTA} nav a`, { hasText: "Todas" }));
      await espera(() => demoradas > 0);
      const deVita = new Set(sql("select full_name from contacts where area in ('civil', 'penal')").split("\n"));
      // Por adentro del panel, sin recargar: es donde podría quedar algo del anterior.
      await p.evaluate(() => window.next.router.push("/panel/coberturas_medicas/chats"));
      await p.waitForURL(/coberturas_medicas\/chats/, { timeout: 60_000 });
      await listaLista();
      const mirar = async (cuando) => {
        const filas = await leerFilas();
        const nombres = await p.locator(`${RAIZ_LISTA} [data-fila] [title]`).evaluateAll((es) => es.map((e) => e.title));
        ok(`${cuando}: ninguna fila de VITA`, filas.length > 0 && filas.every((f) => !f.href?.startsWith("/inbox")) && !nombres.some((n) => deVita.has(n)), filas.map((f) => f.href));
        ok(`${cuando}: ningún filtro de VITA`, !consulta().get("q") && !consulta().get("penal") && (await p.getByLabel("Buscar por nombre o teléfono").inputValue()) === "" && !(await boton("Penal").count()), p.url());
      };
      await mirar("al llegar");
      await pausa(5_500);
      ok("la respuesta de VITA se demoró de verdad", demoradas > 0);
      await mirar("cuando llega la respuesta vieja");
      await irChat("coberturas_medicas", "toma");
      ok("el chat no trae el borrador", (await p.inputValue(".cc-campo")) === "", await p.inputValue(".cc-campo"));
    }),
  },
  {
    n: 8, tanda: "ventana", titulo: "Ventana cerrada en la línea oficial: motivo, vista previa y solo plantillas de esa línea y negocio",
    servidor: [["integracion/chat-envio-unico.int", "ventana cerrada"], ["unitarias/etapa4-previas-reapertura", "solo plantillas del rubro, nunca de otro perfil"]],
    correr: porVista(["pc", "nota", "cel", "chico"], async (v) => {
      // Lo que contesta el servidor tal cual: sin ninguna aprobada, dice por qué, lleva a Plantillas y no deja mandar.
      await irChat("juridico", "rvenc", "?grupo=seguimiento");
      ok("sin plantillas aprobadas: lo dice, lleva a Plantillas y no ofrece enviar", /No hay plantillas aprobadas/.test(await p.locator(".rp-saludo").innerText()) && (await p.getByRole("link", { name: "Ir a Plantillas" }).isVisible()) && !(await boton("Enviar y seguir yo").count()), await p.locator(".rp-saludo").innerText());
      for (const slug of v === "chico" ? ["juridico"] : SLUGS) {
        await conPlantillas(slug, NO_TENIA_QUE_SALIR);
        await irChat(slug, "rvenc", "?grupo=seguimiento");
        ok(`${slug}: no se puede escribir libre`, !(await p.locator(".cc-campo").count()) && !(await boton("Enviar").count()));
        const saludo = p.locator(".rp-saludo");
        ok(`${slug}: dice por qué`, /24 h/.test(await saludo.innerText()), await saludo.innerText());
        const primerNombre = nombreDe(slug, "rvenc").split(" ")[0];
        ok(`${slug}: vista previa con el nombre puesto`, (await p.locator(".rp-burbuja").innerText()).trim() === `Hola ${primerNombre}, ¿cómo estás?`, await p.locator(".rp-burbuja").innerText());
        const linea = sql(`select l.label from profile_lines l join contacts c on c.rubro_id = l.rubro_id where c.id = '${contactoDe(slug, "rvenc")}'`);
        ok(`${slug}: dice por qué línea sale`, (await saludo.innerText()).includes(`Sale por «${linea}»`), linea);
        for (const b of ["Enviar y seguir yo", "Enviar y que siga el asistente"]) ok(`${slug}: «${b}» a la vista`, await aLaVista(boton(b)), await boton(b).boundingBox());
        if (slug === "juridico") await foto("cerrada");
        await tocar(p.getByRole("button", { name: /Otras plantillas/ }));
        ok(`${slug}: «Otras plantillas» las despliega ahí mismo`, (await p.locator(".rp-otras select option").count()) === 3 && (await p.locator(".rp-otras select").isVisible()));
        // Aunque el pedido venga armado a mano, el servidor no lo deja pasar.
        provocando = true;
        const r = await alPanel(`/api/conversations/${chatDe(slug, "rvenc")}/messages`, { body: "Texto libre", perfil: slug, clave: `recorrido-${Date.now()}-${slug}` });
        ok(`${slug}: el servidor rechaza el texto libre`, !r.ok && r.json.code === "ventana_cerrada", r);
        await pausa(50);
        provocando = false;
        await p.unrouteAll({ behavior: "ignoreErrors" });
      }
      noSePuede(`${SIN_CUENTA} Que sean solo las de esa línea y ese negocio lo decide el servidor.`);
    }),
  },
  {
    n: 12, tanda: "ventana", titulo: "Captado con la ventana cerrada: el botón del asistente dice por qué no se puede",
    servidor: [["integracion/quien-sigue.int", "captado: no deja elegir asistente"]],
    correr: porVista(["pc", "nota", "cel"], async () => {
      for (const slug of SLUGS) {
        const pedidos = await conPlantillas(slug, NO_TENIA_QUE_SALIR);
        await irChat(slug, "cap1", "?grupo=captados");
        const b = boton("Enviar y que siga el asistente");
        ok(`${slug}: está frenado y explica el motivo`, (await b.getAttribute("aria-disabled")) === "true" && (await p.locator(".rp-quien .rp-nota").innerText()) === "Ya está captado: sus mensajes los atendés vos.", await p.locator(".rp-quien").innerText());
        await b.dispatchEvent("click");
        await pausa(200);
        ok(`${slug}: tocarlo no manda nada`, pedidos.length === 0);
        ok(`${slug}: «seguir yo» sí se puede`, (await boton("Enviar y seguir yo").getAttribute("aria-disabled")) !== "true");
        if (slug === "juridico") await foto("captado");
        await p.unrouteAll({ behavior: "ignoreErrors" });
      }
    }),
  },
  {
    n: 9, tanda: "quien-sigue", titulo: "«Enviar y seguir yo» y llega respuesta",
    servidor: [["integracion/quien-sigue.int", "seguir yo: el asistente queda apagado"]],
    correr: porVista(["pc", "nota", "cel"], async () => {
      const pedidos = await conPlantillas("juridico", responder({ ok: true, quienSigue: "persona" }));
      await irChat("juridico", "vos8", "?grupo=prioritarios");
      await tocar(boton("Enviar y seguir yo"));
      await p.waitForSelector(".rp-hecho", { timeout: 10_000 });
      ok("pide seguir con la persona", pedidos.length === 1 && pedidos[0].quien_sigue === "persona" && pedidos[0].confirmar === true && pedidos[0].perfil === "juridico", pedidos);
      ok("dice quién sigue", (await p.locator(".rp-hecho").innerText()).includes("lo atendés vos"), await p.locator(".rp-hecho").innerText());
      ok("la cabecera dice «Atendés vos»", (await pastilla()) === "Atendés vos");
      for (const slug of SLUGS) {
        await irLista(slug, "?grupo=prioritarios");
        const f = filaDe(await leerFilas(), slug, "toma");
        ok(`${slug}: cuando contesta en un chat tuyo, está en Prioritarios`, f?.motivo === "Te contestó: lo atendés vos", f ?? "no está");
      }
    }),
  },
  {
    n: 10, tanda: "quien-sigue", titulo: "«Enviar y que siga el asistente» y llega respuesta",
    servidor: [["integracion/quien-sigue.int", "seguir el asistente: se enciende solo después"], ["integracion/quien-sigue.int", "dos clics a la vez mandan una"]],
    correr: porVista(["pc", "nota", "cel"], async () => {
      const pedidos = await conPlantillas("marketing", responder({ ok: true, quienSigue: "asistente" }, 200, 900));
      await irChat("marketing", "rvenc", "?grupo=seguimiento");
      await boton("Enviar y que siga el asistente").dblclick();
      await p.waitForSelector(".rp-hecho", { timeout: 10_000 });
      ok("doble clic, un solo pedido, y sigue el asistente", pedidos.length === 1 && pedidos[0].quien_sigue === "asistente", pedidos);
      ok("dice quién sigue", (await p.locator(".rp-hecho").innerText()).includes("sigue el asistente"), await p.locator(".rp-hecho").innerText());
      ok("la cabecera dice «Atiende el asistente»", (await pastilla()) === "Atiende el asistente");
    }),
  },
  {
    n: 11, tanda: "quien-sigue", titulo: "La respuesta llega durante el envío del caso 10",
    servidor: [["integracion/quien-sigue.int", "carrera 1:"], ["integracion/quien-sigue.int", "carrera 2:"], ["integracion/quien-sigue.int", "contesta en cualquier momento alrededor del envío"]],
    correr: porVista(["pc", "cel"], async () => {
      const pedidos = await conPlantillas("coberturas_medicas", responder({ ok: true, quienSigue: "asistente" }, 200, 2_500));
      await irChat("coberturas_medicas", "rvenc", "?grupo=seguimiento");
      await tocar(boton("Enviar y que siga el asistente"));
      const enviando = p.getByRole("button", { name: "Enviando…" });
      ok("mientras sale lo dice y frena los dos botones", (await enviando.getAttribute("aria-disabled")) === "true" && (await boton("Enviar y seguir yo").getAttribute("aria-disabled")) === "true");
      await boton("Enviar y seguir yo").dispatchEvent("click");
      await p.waitForSelector(".rp-hecho", { timeout: 10_000 });
      ok("sale una sola plantilla", pedidos.length === 1, pedidos);
    }),
  },
  {
    n: 13, tanda: "quien-sigue", titulo: "Él escribe mientras atiende el asistente: el asistente se pausa",
    servidor: [["integracion/quien-sigue.int", "si él escribe mientras atiende el asistente"], ["integracion/chat-envio-unico.int", "escribir con el asistente encendido lo apaga"]],
    correr: porVista(["pc", "nota", "cel"], async () => {
      await irChat("agencia_0km", "arch", "?grupo=incidencias");
      ok("empieza con el asistente", (await pastilla()) === "Atiende el asistente");
      ok("el campo avisa que al enviar lo tomás", (await p.locator(".cc-campo").getAttribute("placeholder")) === "Al enviar, tomás el chat");
      const pedidos = await interceptar(ENVIO, "POST", responder({ ok: true }));
      await p.fill(".cc-campo", "Hola, sigo yo");
      const paso = p.waitForFunction(() => document.querySelector(".cc-cabecera-chat .pm-pastilla")?.textContent === "Atendés vos", null, { timeout: 8_000 }).then(() => true, () => false);
      await tocar(boton("Enviar"));
      ok("pasa a «Atendés vos»", await paso, await pastilla());
      ok("sale un solo mensaje y el campo queda vacío", pedidos.length === 1 && (await p.inputValue(".cc-campo")) === "", pedidos);
    }),
  },
  {
    n: 14, tanda: "quien-sigue", titulo: "Presupuesto pendiente en un chat tomado: sale el documento y el chat sigue siendo suyo",
    servidor: [["integracion/presupuesto-chat-tomado.int", "tomado antes: sale y sigue la persona"], ["integracion/presupuesto-chat-tomado.int", "tomado mientras salía"]],
    correr: async () => {
      // Un envío en duda, puesto a mano: así queda cuando se corta la respuesta de Meta. Al terminar vuelve como estaba.
      const cual = sql("select id from marketing_budgets where estado = 'listo' and enviado_at is null order by id limit 1");
      const enDuda = (si) => sql(`update marketing_budgets set envio_reservado_at = ${si ? "now() - interval '40 minutes'" : "null"}, programado_error = ${si ? "'No se pudo confirmar si el presupuesto salió'" : "null"} where id = '${cual}'`);
      const nombre = sql(`select c.full_name from contacts c join marketing_budgets b on b.contact_id = c.id where b.id = '${cual}'`);
      const MOTIVO = "No se sabe si le llegó el presupuesto";
      const abrir = async () => {
        await p.goto(`${BASE}/panel/marketing/presupuestos`, { waitUntil: "load", timeout: 90_000 });
        await p.waitForSelector("h1:has-text('Pide presupuesto')", { timeout: 45_000 });
      };
      try {
        await porVista(["pc", "nota", "cel"], async () => {
          enDuda(false);
          await abrir();
          const texto = await p.locator("main").innerText();
          ok("la pantalla avisa que un chat tomado sigue con la persona", /sigue el asistente, salvo que hayas tomado el chat/.test(texto), texto.slice(0, 400));
          ok("hay un presupuesto listo que espera", /Listo \(espera que la persona escriba\)/.test(texto));
          enDuda(true);
          await abrir();
          const fila = p.locator("main li", { hasText: nombre });
          ok("en duda: dice «Sin confirmar» y que no se reenvía solo", /Sin confirmar/.test(await fila.innerText()) && /No se reenvía solo/.test(await fila.innerText()), await fila.innerText());
          for (const b of ["Ya le llegó", "Mandarlo de nuevo"]) {
            const l = fila.getByRole("button", { name: b, exact: true });
            await l.scrollIntoViewIfNeeded();
            ok(`en duda: «${b}» entero y con 44 px de alto en celular`, (await aLaVista(l)) && (!esCel(vista) || (await l.boundingBox()).height >= 44), await l.boundingBox());
          }
          ok("sin desplazamiento de costado", await sinDesborde());
          ok("la pantalla está en el tema pedido", (await p.evaluate(() => document.documentElement.dataset.modo)) === TEMA);
          await contraste("main", "Presupuestos");
          await foto("en-duda");
          // El servidor guarda la lista 20 s.
          await espera(async () => (await alPanel("/api/chats/grupos?perfil=marketing&grupo=prioritarios")).json.filas.some((f) => f.motivo === MOTIVO), 30_000);
          await irLista("marketing", "?grupo=prioritarios");
          const suya = (await leerFilas()).find((f) => f.motivo === MOTIVO);
          ok("en duda: está en Prioritarios y lleva a Presupuestos", !!suya?.texto.includes(nombre) && suya.enlaces.some((e) => e.startsWith("Ver en Presupuestos")), suya ?? "no está");
          await irChat("marketing", "toma");
          ok("el chat tomado dice «Atendés vos»", (await pastilla()) === "Atendés vos");
        })();
      } finally {
        enDuda(false);
      }
      noSePuede("Que salga el documento: en el laboratorio no sale nada. Lo cubre la prueba de integración.");
    },
  },
  {
    n: 15, tanda: "envio", titulo: "Doble clic, corte de red y reintento: un solo mensaje",
    servidor: [["integracion/chat-envio-unico.int", "la misma clave en paralelo manda una sola vez"], ["integracion/chat-envio-unico.int", "si se corta, queda en duda"]],
    correr: porVista(["pc", "nota", "cel"], async () => {
      await irChat("juridico", "toma");
      let pedidos = await interceptar(ENVIO, "POST", responder({ ok: true }, 200, 700));
      await p.fill(".cc-campo", "Una sola vez");
      await boton("Enviar").dblclick();
      await p.locator(".cc-campo").press("Enter");
      await espera(async () => (await p.inputValue(".cc-campo")) === "");
      ok("doble clic y Enter: un pedido", pedidos.length === 1, pedidos);

      await p.unrouteAll({ behavior: "ignoreErrors" });
      provocando = true;
      pedidos = await interceptar(ENVIO, "POST", (r, n) => (n < 3 ? r.abort("connectionreset") : r.fulfill({ json: { ok: true } })));
      const texto = "Se cortó la red";
      await p.fill(".cc-campo", texto);
      await tocar(boton("Enviar"));
      await p.waitForSelector(".cc-compositor [role=alert]", { timeout: 8_000 });
      ok("al cortarse avisa y no borra el texto", /No se pudo confirmar el envío/.test(await p.locator(".cc-compositor [role=alert]").innerText()) && (await p.inputValue(".cc-campo")) === texto);
      await foto("corte");
      await tocar(boton("Enviar"));
      await espera(() => pedidos.length === 2);
      ok("el reintento lleva la misma clave", !!pedidos[0].clave && pedidos[0].clave === pedidos[1]?.clave, pedidos);
      await p.reload({ waitUntil: "load" });
      await chatListo();
      ok("al recargar vuelve el texto, con el aviso de duda", (await p.inputValue(".cc-campo")) === texto && /sin confirmar/.test(await p.locator(".cc-compositor").innerText()), await p.locator(".cc-compositor").innerText());
      await tocar(boton("Enviar"));
      await espera(async () => (await p.inputValue(".cc-campo")) === "");
      ok("después de recargar, también la misma", pedidos.length === 3 && pedidos[2].clave === pedidos[0].clave, pedidos);
      provocando = false;
    }),
  },
  {
    n: 25, tanda: "envio", titulo: "En un entorno frenado: dice que no salió, no queda como enviado y el asistente no se enciende",
    servidor: [["integracion/quien-sigue.int", "frenado por el entorno"], ["integracion/chat-envio-unico.int", "frenado por el entorno"]],
    // El texto lo contesta el servidor del laboratorio, que se frena igual que la preview.
    correr: porVista(["pc", "nota", "cel"], async () => {
      provocando = true;
      const slug = "marketing";
      const abierto = chatDe(slug, "toma");
      const cerrado = chatDe(slug, "vos8");
      const antes = [estadoDelChat(abierto), estadoDelChat(cerrado)];
      await irChat(slug, "toma");
      await p.fill(".cc-campo", "Prueba frenada");
      await tocar(boton("Enviar"));
      await p.waitForSelector(".cc-compositor [role=alert]", { timeout: 40_000 });
      ok("texto: dice que no salió", /^No salió: estás en (el laboratorio|la preview)/.test(await p.locator(".cc-compositor [role=alert]").innerText()), await p.locator(".cc-compositor [role=alert]").innerText());
      ok("texto: sigue en el editor", (await p.inputValue(".cc-campo")) === "Prueba frenada");
      ok("texto: no aparece en el chat", !(await p.locator(".cc-hilo").innerText()).includes("Prueba frenada"));
      await foto("texto");
      const motivo = await p.locator(".cc-compositor [role=alert]").innerText();
      await p.fill(".cc-campo", "");
      await conPlantillas(slug, responder({ error: motivo, incierto: false, releer: false }, 409));
      await irChat(slug, "vos8");
      await tocar(boton("Enviar y que siga el asistente"));
      await p.waitForSelector(".rp-saludo [role=alert]", { timeout: 40_000 });
      ok("plantilla: dice que no salió", /No salió: estás en (el laboratorio|la preview)/.test(await p.locator(".rp-saludo").innerText()), await p.locator(".rp-saludo").innerText());
      ok("plantilla: no dice que salió", !(await p.locator(".rp-hecho").count()));
      ok("plantilla: sigue «Atendés vos»", (await pastilla()) === "Atendés vos", await pastilla());
      await foto("plantilla");
      const despues = [estadoDelChat(abierto), estadoDelChat(cerrado)];
      ok("en la base: mismos mensajes y misma persona a cargo", despues.join() === antes.join(), { antes, despues });
      noSePuede(`${SIN_CUENTA} El freno de la plantilla en el servidor lo cubre la prueba de integración.`);
      provocando = false;
    }),
  },
  {
    n: 16, tanda: "filas", titulo: "Mensaje retenido que ya está guardado: primero «Abrir chat», sin reprocesar",
    correr: porVista(["pc", "nota", "cel"], async () => {
      for (const slug of SLUGS) {
        await irLista(slug, "?grupo=incidencias");
        const retenidos = (await leerFilas()).filter((f) => f.tramo === "Mensajes retenidos");
        const f = filaDe(retenidos, slug, "retsi");
        ok(`${slug}: la fila abre el chat`, !!f, retenidos);
        ok(`${slug}: no ofrece reprocesar`, !!f && !/reproces/i.test(`${f.texto} ${f.enlaces.join(" ")}`), f);
        const sin = retenidos.find((x) => x.texto.includes("Persona Sin Guardar"));
        ok(`${slug}: el que no se guardó no lleva a un chat`, !!sin && !sin.href?.includes(`${NEGOCIOS[slug].lista}/`), sin ?? "no está");
      }
      const enlace = p.locator(`${RAIZ_LISTA} [data-fila] a[href*='${chatDe("agencia_0km", "retsi")}']`).first();
      await tocar(enlace);
      const llego = await p.waitForSelector(".cc-hilo", { timeout: 45_000 }).then(() => true, () => false);
      ok("al tocarla se ve el mensaje guardado", llego && (await p.locator(".cc-hilo").innerText()).includes("¿entregan el 0 km con anticipo?"));
    }),
  },
  {
    n: 17, tanda: "fallas", titulo: "Se cae una lectura: «—», aviso y «Reintentar»; nunca cero ni «no hay nada»",
    correr: porVista(["pc", "nota", "cel", "chico"], async (v) => {
      provocando = true;
      const alerta = p.locator(`${RAIZ_LISTA} [role=alert]`);
      const VACIOS = /Nadie te necesita|No tenés nada anotado|No hay nada para resolver|Todavía no hay/;
      const cifra = async (n) => (await leerGrupos()).find((g) => g.nombre === n).cifra;
      const revisar = async (que, grupo) => {
        await p.waitForSelector(`${RAIZ_LISTA} [role=alert]`, { timeout: 20_000 });
        const texto = await p.locator(RAIZ_LISTA).innerText();
        ok(`${que}: aviso con «Reintentar»`, (await alerta.innerText()).startsWith("No se pudo") && (await boton("Reintentar").isVisible()), await alerta.innerText());
        ok(`${que}: no dice que no hay nada`, !VACIOS.test(texto), texto);
        if (grupo) ok(`${que}: la cifra es «—»`, (await cifra(grupo)) === null, await leerGrupos());
      };
      const recuperar = async (que) => {
        await p.unrouteAll({ behavior: "ignoreErrors" });
        await tocar(boton("Reintentar"));
        ok(`${que}: «Reintentar» la trae`, await espera(async () => (await leerFilas()).length > 0 && !(await alerta.count()), 15_000));
      };
      for (const slug of v === "pc" ? SLUGS : ["juridico"]) {
        // Se cae Prioritarios entero, que es con lo que abre.
        await p.route(/\/api\/chats\/grupos\?/, async (r) => {
          if (!/conteos=1/.test(r.request().url())) return r.fulfill({ status: 500, json: { error: "x" } });
          const j = await (await r.fetch()).json();
          await r.fulfill({ json: { ...j, conteos: { ...j.conteos, prioritarios: null }, proximos: null } });
        });
        await p.goto(`${BASE}${NEGOCIOS[slug].lista}`, { waitUntil: "load", timeout: 90_000 });
        await revisar(`${slug} · Prioritarios caído`, "Prioritarios");
        ok(`${slug}: no pasa a Captados callado`, (await leerGrupos())[1].actual);
        if (slug === "juridico") await foto("caido");
        await recuperar(`${slug} · Prioritarios`);
      }
      // Falta una sola fuente: lo demás se ve y la cifra no se afirma.
      for (const [grupo, nombre, fuente] of [["seguimiento", "Seguimiento", "los recordatorios"], ["incidencias", "Incidencias", "los reclamos"]]) {
        await p.route(/\/api\/chats\/grupos\?/, async (r) => {
          const j = await (await r.fetch()).json();
          await r.fulfill({ json: j.conteos ? { ...j, conteos: { ...j.conteos, [grupo]: null } } : { ...j, total: null, sinLeer: [fuente] } });
        });
        await p.goto(`${BASE}/inbox?grupo=${grupo}`, { waitUntil: "load", timeout: 90_000 });
        await revisar(`falta una fuente de ${nombre}`, nombre);
        ok(`${nombre}: nombra la que falta y muestra lo demás`, (await alerta.innerText()).includes(fuente) && (await leerFilas()).length > 0);
        if (grupo === "seguimiento") await foto("falta-una");
        await p.unrouteAll({ behavior: "ignoreErrors" });
      }
      await p.route(/\/api\/inbox\?/, (r) => r.fulfill({ status: 500, json: { error: "x" } }));
      await p.goto(`${BASE}/inbox?grupo=todas`, { waitUntil: "load", timeout: 90_000 });
      await revisar("Todas caído");
      await recuperar("Todas");
      // El saludo con la ventana cerrada.
      await p.route(PLANTILLA, (r) => r.fulfill({ status: 500, json: { error: "No se pudieron traer las plantillas." } }));
      await p.goto(`${BASE}/inbox/${chatDe("juridico", "rvenc")}`, { waitUntil: "load", timeout: 90_000 });
      await p.waitForSelector(".rp-saludo [role=alert]", { timeout: 45_000 });
      ok("saludo caído: avisa, deja reintentar y no ofrece enviar", (await p.locator(".rp-saludo").getByRole("button", { name: "Reintentar" }).isVisible()) && !(await boton("Enviar y seguir yo").count()));
      await p.unrouteAll({ behavior: "ignoreErrors" });
      provocando = false;
    }),
  },
  {
    n: 18, tanda: "direcciones", titulo: "Las direcciones viejas llegan a la vista correcta, con el mismo negocio",
    correr: porVista(["pc", "nota", "cel"], async (v) => {
      const base = sql("select id from imported_bases where area = 'civil' and archived_at is null limit 1") || "00000000-0000-4000-8000-000000000001";
      const REDIRIGEN = [
        ["/hoy/responder?perfil=X&volver=%2Fhoy", "Todas", { atencion: "esperan", volver: "/hoy" }],
        ["/conversaciones?perfil=X", "Prioritarios", {}],
        ["/conversaciones?perfil=X&grupo=captados", "Captados", {}],
        ["/conversaciones?perfil=X&grupo=posibles", "Prioritarios", {}],
        ["/conversaciones?perfil=X&grupo=escribieron", "Prioritarios", {}],
        ["/conversaciones?perfil=X&grupo=piden", "Prioritarios", {}],
        ["/conversaciones?perfil=X&grupo=agendaron", "Seguimiento", {}],
        ["/conversaciones?perfil=X&grupo=hablando", "Todas", {}],
      ];
      const DE_LA_LISTA = [
        ["", "Prioritarios", {}],
        ["?atencion=esperan", "Todas", { boton: "Espera respuesta" }],
        ["?atencion=piden_persona", "Prioritarios", { cabeza: /pidi(ó|eron) hablar con alguien/ }],
        ["?atencion=tomados", "Todas", { boton: "Atendés vos" }],
        ["?atencion=todas", "Todas", {}],
        ["?atencion=requiere_humano", "Todas", { mas: 1 }],
        ["?atencion=humano_en_curso", "Todas", { mas: 1 }],
        ["?atencion=ia", "Todas", { mas: 1 }],
        ["?atencion=detenidos", "Todas", { mas: 1 }],
        ["?q=demo", "Todas", { q: "demo" }],
        [`?base=${base}`, "Todas", { mas: 1 }],
        ["?respuesta=respondieron", "Todas", { mas: 1 }],
        ["?canal=whatsapp", "Todas", { mas: 1 }],
        ["?area=penal", "Todas", { boton: "Penal", solo: "juridico" }],
        ["?grupo=incidencias&causa=131042", "Incidencias", { cabeza: /con ese error de envío/ }],
        ["?grupo=captados&tramo=por-derivar", "Captados", { cabeza: /\d+ por derivar/ }],
        ["?grupo=captados&tramo=derivados", "Captados", { cabeza: /\d+ derivados/ }],
        ["?grupo=captados&tramo=cualquiera", "Captados", { sinCabeza: true }],
        ["?grupo=prioritarios&tramo=por-derivar", "Prioritarios", { sinCabeza: true }],
      ];
      const mirar = async (slug, dir, grupo, x) => {
        await p.goto(BASE + dir, { waitUntil: "commit", timeout: 90_000 });
        await p.waitForURL((u) => u.pathname === NEGOCIOS[slug].lista, { timeout: 45_000 }).catch(() => {});
        await listaLista();
        const actual = (await leerGrupos()).find((g) => g.actual)?.nombre;
        const c = consulta();
        const cabeza = await p.locator(`${RAIZ_LISTA} .overflow-y-auto`).innerText();
        const bien =
          new URL(p.url()).pathname === NEGOCIOS[slug].lista && actual === grupo &&
          (!x.atencion || c.get("atencion") === x.atencion) && (!x.volver || c.get("volver") === x.volver) &&
          (!x.q || (await p.getByLabel("Buscar por nombre o teléfono").inputValue()) === x.q) &&
          (!x.boton || (await boton(x.boton).getAttribute("aria-pressed")) === "true") &&
          (!x.mas || (await p.getByRole("button", { name: `Más filtros (${x.mas} puesto)` }).count()) === 1) &&
          (!x.cabeza || x.cabeza.test(cabeza)) && (!x.sinCabeza || !/Ver todos/.test(cabeza));
        ok(`${slug} · ${dir} → ${grupo}`, bien, { url: p.url(), actual });
      };
      // En la computadora, la tabla entera; en los otros tamaños alcanza con las que redirigen.
      for (const slug of v === "pc" ? SLUGS : ["juridico"]) {
        for (const [dir, grupo, x] of REDIRIGEN) await mirar(slug, dir.replace("X", slug), grupo, x);
        if (v === "pc" && (slug === "juridico" || slug === "marketing")) for (const [dir, grupo, x] of DE_LA_LISTA) if (!x.solo || x.solo === slug) await mirar(slug, NEGOCIOS[slug].lista + dir, grupo, x);
      }
    }),
  },
  {
    n: 19, tanda: "teclado", titulo: "Solo teclado: los cinco grupos, una fila y Enviar, con el foco siempre visible",
    correr: porVista(["pc", "nota"], async () => {
      const foco = () =>
        p.evaluate(() => {
          const e = document.activeElement;
          const pinta = (c) => (c.outlineStyle !== "none" && parseFloat(c.outlineWidth) >= 2) || c.boxShadow !== "none";
          const b = e.getBoundingClientRect();
          // La fila con dos acciones dibuja el aro en el área extendida; un control escondido, en su etiqueta.
          const aro = pinta(getComputedStyle(e)) || pinta(getComputedStyle(e, "::after")) || (b.width <= 1 && !!e.parentElement && pinta(getComputedStyle(e.parentElement)));
          return { que: (e.getAttribute("aria-label") || e.textContent || e.tagName).replace(/\s+/g, " ").trim().slice(0, 50), etiqueta: e.tagName, grupo: !!e.closest("nav[aria-label='Grupos de chats']"), fila: e.closest("[data-fila]")?.dataset.fila ?? null, campo: e.classList.contains("cc-campo"), aro, visible: b.bottom > 0 && b.top < innerHeight };
        });
      const sinAro = [];
      const avanzar = async (hasta, tope = 40) => {
        for (let i = 0; i < tope; i++) {
          await p.keyboard.press("Tab");
          await pausa(40);
          const f = await foco();
          if (!f.aro || !f.visible) sinAro.push(f);
          if (hasta(f)) return f;
        }
        return null;
      };
      await irLista("juridico", "?grupo=prioritarios");
      await p.keyboard.press("Tab");
      const salto = await foco();
      ok("lo primero es «Saltar al contenido»", salto.que === "Saltar al contenido" && salto.aro, salto);
      await p.keyboard.press("Enter");
      const grupos = [];
      for (let i = 0; i < 5; i++) grupos.push((await avanzar((f) => f.grupo))?.que.replace(/[\d—].*$/, "").trim());
      ok("se llega a los cinco grupos, en orden", grupos.join() === NOMBRES.join(), grupos);
      const fila = await avanzar((f) => !!f.fila);
      ok("se llega a una fila", !!fila);
      // Hasta la de un chat que se puede contestar.
      const objetivo = (await leerFilas()).find((f) => f.href?.includes(chatDe("juridico", "toma")))?.clave;
      if (fila?.fila !== objetivo) await avanzar((f) => f.fila === objetivo && f.etiqueta === "A");
      await foto("foco-fila");
      await p.keyboard.press("Enter");
      await p.waitForURL(new RegExp(chatDe("juridico", "toma")), { timeout: 45_000 });
      await chatListo();
      const campo = await avanzar((f) => f.campo, 60);
      ok("se llega al campo del mensaje", !!campo);
      await p.keyboard.type("Hola");
      const enviar = await avanzar((f) => f.que === "Enviar", 6);
      ok("se llega a Enviar", !!enviar);
      await foto("foco-enviar");
      ok("el foco se ve en todo el camino", sinAro.length === 0, sinAro);
      const pedidos = await interceptar(ENVIO, "POST", responder({ ok: true }));
      await p.keyboard.press("Enter");
      await espera(() => pedidos.length === 1, 4_000);
      ok("Intro en Enviar lo manda", pedidos.length === 1 && pedidos[0].body === "Hola", pedidos);
    }),
  },
  {
    n: 20, tanda: "tamanos", titulo: "Teclado abierto en el celular, zoom 200 % y nombre de 60 letras: nada tapado, cortado ni de costado",
    correr: async () => {
      const revisar = async (que, nombre) => {
        const titulo = p.locator(".cc-cabecera-chat h2");
        ok(`${que}: el nombre entero`, (await titulo.innerText()) === nombre && (await titulo.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)));
        const campo = p.locator(".cc-campo");
        await campo.focus();
        await pausa(250);
        ok(`${que}: campo y Enviar a la vista, sin nada encima`, (await aLaVista(campo)) && (await aLaVista(boton("Enviar"))), await p.locator(".cc-redactar").boundingBox());
        ok(`${que}: sin desplazamiento de costado`, await sinDesborde(), await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
      };
      for (const v of ["cel", "chico"].filter((x) => SOLO.includes(x))) {
        const { width, height } = VISTAS[v].viewport;
        await abrirVista(v);
        for (const slug of v === "cel" ? SLUGS : ["juridico"]) {
          const nombre = nombreDe(slug, "pide");
          await irLista(slug, "?grupo=prioritarios");
          const enlace = p.locator(`${RAIZ_LISTA} [data-fila] a[href*='${chatDe(slug, "pide")}'] [title="${nombre}"]`);
          ok(`${slug}: en la lista se lee entero (${nombre.length} letras)`, nombre.length >= 55 && (await enlace.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && getComputedStyle(e).textOverflow !== "ellipsis")));
          ok(`${slug}: lista sin desplazamiento de costado`, await sinDesborde());
          await irChat(slug, "pide");
          await p.fill(".cc-campo", "Hola");
          // El teclado ocupa unos 300 px. Playwright no lo dibuja: se achica la pantalla, que es lo que pasa en Android.
          await p.setViewportSize({ width, height: height - 300 });
          await pausa(300);
          await revisar(`${slug}, con el teclado`, nombre);
          if (slug === "juridico") await foto("teclado");
          await p.setViewportSize({ width, height });
        }
        await avisosDeNext();
      }
      for (const v of ["pc", "nota"].filter((x) => SOLO.includes(x))) {
        const { width, height } = VISTAS[v].viewport;
        // Con zoom de 200 % la página mide la mitad y cada punto se dibuja doble.
        await abrirVista(v, { viewport: { width: Math.round(width / 2), height: Math.round(height / 2) }, deviceScaleFactor: 2 });
        const nombre = nombreDe("juridico", "pide");
        await irLista("juridico", "?grupo=prioritarios");
        ok("zoom 200 %: lista sin desplazamiento de costado", await sinDesborde());
        ok("zoom 200 %: los cinco grupos a la vista", (await Promise.all((await p.locator(`${RAIZ_LISTA} nav a`).all()).map(aLaVista))).every(Boolean));
        await irChat("juridico", "pide");
        await p.fill(".cc-campo", "Hola");
        await revisar("zoom 200 %", nombre);
        await foto("zoom");
        await avisosDeNext();
      }
      noSePuede("El teclado de un iPhone: se achica la pantalla, que no es lo mismo. Queda para mirar en un teléfono.");
    },
  },
  {
    n: 21, tanda: "filas", titulo: "Contestó hace 8 días en un chat tuyo: sigue en Prioritarios, al final y con su antigüedad",
    correr: porVista(["pc", "nota", "cel"], async () => {
      const URGENTES = /^(Captado: volvió|Pide hablar|Consulta de|Te contestó: lo|Nadie le contestó|Tu mensaje no salió|Contestale: solo salió|Solo salió el presupuesto)/;
      for (const slug of SLUGS) {
        await irLista(slug, "?grupo=prioritarios");
        const filas = await leerFilas();
        const i = filas.findIndex((f) => f.href?.includes(chatDe(slug, "vos8")));
        ok(`${slug}: está y dice hace cuánto`, /^Te contestó hace [89] días$/.test(filas[i]?.motivo ?? ""), filas[i] ?? "no está");
        ok(`${slug}: después de todos los urgentes`, i >= 0 && !filas.slice(i).some((f) => URGENTES.test(f.motivo)) && filas.slice(0, i).some((f) => URGENTES.test(f.motivo)), filas.map((f) => f.motivo));
      }
    }),
  },
  {
    n: 22, tanda: "tamanos", titulo: "Notebook de 1366 × 768: cinco filas enteras en los cuatro negocios",
    correr: porVista(["nota"], async () => {
      const cuenta = {};
      for (const slug of SLUGS) {
        await irLista(slug, "?grupo=captados");
        for (const g of NOMBRES) {
          await abrirGrupo(g);
          await p.locator(`${RAIZ_LISTA} .overflow-y-auto`).evaluate((e) => e.scrollTo(0, 0));
          await pausa(120);
          const n = await filasEnteras();
          (cuenta[slug] ??= []).push(n);
          ok(`${slug} · ${g}: cinco filas enteras`, n >= 5, `se ven ${n}`);
        }
        if (slug === "marketing") await foto("filas");
      }
      caso.datos = cuenta;
    }),
    nota: "Con la franja de 24 px que el laboratorio y la preview ponen arriba: en producción hay más lugar.",
  },
  {
    n: 23, tanda: "tema", titulo: "Movimiento reducido, claro y oscuro: mismas acciones y contraste AA",
    correr: async () => {
      const acciones = () => p.evaluate(() => [...document.querySelectorAll(".marco-inbox a, .marco-inbox button, .marco-inbox input, .marco-inbox select")].filter((e) => e.getClientRects().length).map((e) => `${e.tagName} ${(e.getAttribute("aria-label") ?? e.textContent).replace(/\d+ (min|h|días?)|\d\d:\d\d/g, "").trim()}`));
      // El fondo se mira en una fila: la caja de la lista es el material del negocio, igual de día y de noche (26/12).
      const pantalla = () => p.evaluate(() => ({ modo: document.documentElement.dataset.modo, fondo: getComputedStyle(document.querySelector(".marco-inbox > .cc li[data-fila]")).backgroundColor }));
      const alternar = async () => {
        if (esCel(vista)) await tocar(p.locator("nav.barra-inferior button[aria-label='Más secciones']"));
        await tocar(p.locator("button:visible", { hasText: "Modo oscuro" }).first());
        if (esCel(vista)) await p.keyboard.press("Escape");
        await pausa(500);
      };
      for (const v of ["pc", "nota", "cel"].filter((x) => SOLO.includes(x))) {
        await abrirVista(v, { reducedMotion: "no-preference" });
        await irLista("juridico", "?grupo=prioritarios");
        const conMovimiento = await acciones();
        await abrirVista(v, { reducedMotion: "reduce" });
        await irLista("juridico", "?grupo=prioritarios");
        await pausa(500);
        ok("movimiento reducido: mismas acciones", (await acciones()).join() === conMovimiento.join());
        const quieto = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.target?.closest?.(".marco-inbox") && a.effect.getComputedTiming().duration > 100).map((a) => a.animationName ?? a.transitionProperty));
        ok("movimiento reducido: nada se mueve en Chats", quieto.length === 0, quieto);
        // Con el interruptor del panel, y comprobando que cambió lo que se ve y no solo la marca.
        const uno = await pantalla();
        const accionesUno = await acciones();
        await alternar();
        const otro = await pantalla();
        ok("el interruptor cambia el tema de verdad", uno.modo !== otro.modo && uno.fondo !== otro.fondo, { uno, otro });
        ok("claro y oscuro: mismas acciones", (await acciones()).join() === accionesUno.join());
        for (const vuelta of [otro.modo, uno.modo]) {
          if ((await pantalla()).modo !== vuelta) await alternar();
          for (const slug of v === "nota" ? ["juridico"] : SLUGS) {
            await irLista(slug, "?grupo=prioritarios");
            ok(`${slug}: sigue en ${vuelta} al navegar`, (await pantalla()).modo === vuelta, await pantalla());
            await contraste(".marco-inbox", `${slug} · ${vuelta} · lista`);
            if (slug === "marketing") await foto(`lista-${vuelta}`);
            if (slug !== "juridico") continue;
            await irChat(slug, "toma");
            await contraste(".marco-inbox", `${slug} · ${vuelta} · chat`);
            await conPlantillas(slug, NO_TENIA_QUE_SALIR);
            await irChat(slug, "cap1");
            await contraste(".marco-inbox", `${slug} · ${vuelta} · ventana cerrada`);
            await foto(`cerrada-${vuelta}`);
            await p.unrouteAll({ behavior: "ignoreErrors" });
          }
          // Desde una lista: con un chat abierto, en el celular no está la barra.
          await irLista("juridico", "?grupo=prioritarios");
        }
        await avisosDeNext();
      }
    },
  },
  {
    n: 24, tanda: "cambio", titulo: "«N sin derivar» desde el inicio: la lista muestra esas N y solo esas",
    correr: porVista(["pc", "nota", "cel"], async (v) => {
      for (const slug of v === "pc" ? SLUGS : ["juridico"]) {
        await irLista(slug, "?grupo=captados");
        const faltan = (await leerFilas()).filter((f) => f.tramo === "Por derivar").map((f) => f.clave);
        await irLista(slug, "?grupo=captados&tramo=por-derivar");
        const filas = (await leerFilas()).map((f) => f.clave);
        ok(`${slug}: el tramo muestra esas y solo esas`, faltan.length > 0 && filas.join() === faltan.join(), { faltan: faltan.length, filas: filas.length });
        ok(`${slug}: lo dice arriba`, (await p.locator(`${RAIZ_LISTA} .overflow-y-auto`).innerText()).startsWith(`${faltan.length} por derivar`));
        if (slug === "juridico") await foto("tramo");
        await p.goto(`${BASE}/perfiles/detalle`, { waitUntil: "load", timeout: 90_000 });
        const aviso = p.locator("a:visible", { hasText: /captados? sin derivar/ }).and(p.locator(`[href*='${slug}'], [href^='${NEGOCIOS[slug].lista}?']`)).first();
        const n = Number((await aviso.innerText({ timeout: 30_000 })).match(/\d+/)[0]);
        const href = await aviso.getAttribute("href");
        await tocar(aviso);
        await p.waitForURL((u) => u.pathname === NEGOCIOS[slug].lista, { timeout: 45_000 });
        await listaLista();
        const llegadas = (await leerFilas()).map((f) => f.clave);
        ok(`${slug} · inicio: el aviso cuenta las mismas`, n === faltan.length, { aviso: n, lista: faltan.length });
        ok(`${slug} · inicio: al tocarlo se ven esas y solo esas`, llegadas.join() === faltan.join(), { enlace: href, llega: p.url().replace(BASE, ""), filas: llegadas.length, tenianQueSer: faltan.length });
      }
    }),
  },
];
const TANDAS = [...new Set(CASOS.map((c) => c.tanda))];

/* ───────────── Corrida ───────────── */

/** La prueba que cubre el caso tiene que seguir existiendo con ese nombre. */
function enlaces(c) {
  return (c.servidor ?? []).map(([archivo, titulo]) => {
    const ruta = `tests/${archivo}.test.ts`;
    const linea = fs.readFileSync(path.join(RAIZ, ruta), "utf8").split("\n").findIndex((l) => /^\s*test\(/.test(l) && l.includes(titulo)) + 1;
    return linea ? `${ruta}:${linea}` : `FALTA «${titulo}» en ${ruta}`;
  });
}

function guardar() {
  const archivo = path.join(CARPETA, "informe.json");
  const antes = fs.existsSync(archivo) ? JSON.parse(fs.readFileSync(archivo, "utf8")) : { resultados: [], errores: [] };
  const mismo = (a, b) => a.caso === b.caso && a.vista === b.vista && a.tema === b.tema;
  // Se reemplaza solo lo que se volvió a correr, por caso, tamaño y tema.
  const juntos = [...antes.resultados.filter((a) => !resultados.some((b) => mismo(a, b))), ...resultados].sort((a, b) => a.caso - b.caso);
  const quejas = [...antes.errores.filter((a) => !resultados.some((b) => mismo(a, b))), ...errores];
  fs.writeFileSync(archivo, JSON.stringify({ resultados: juntos, errores: quejas }, null, 1));
}

(async () => {
  if (!CARPETA) throw new Error(`Uso: LAB_PIN=… node tests/laboratorio/recorridos/chats-grupos.cjs <carpeta> [${TANDAS.join(" | ")} | número]…`);
  if (!process.env.LAB_PIN) throw new Error("Falta LAB_PIN: el código de ingreso del laboratorio (el que usa levantar.sh).");
  const elegidos = CASOS.filter((c) => !PEDIDO.length || PEDIDO.includes(c.tanda) || PEDIDO.includes(String(c.n)));
  if (!elegidos.length) throw new Error(`No conozco «${PEDIDO.join(" ")}». Tandas: ${TANDAS.join(", ")}.`);
  const horas = Number(sql(`select coalesce(round(extract(epoch from now() - max(created_at)) / 3600, 1), -1) from messages where conversation_id = '${chatDe("juridico", "arch")}' and direction = 'entrante'`));
  if (horas < 0) throw new Error("Falta sembrar-chats.sql.");
  if (horas > 23.5) throw new Error("La siembra ya tiene más de medio día y los chats «abiertos» se cerraron: rehacé la base (levantar.sh base) y volvé a sembrar.");
  fs.mkdirSync(CARPETA, { recursive: true });

  navegador = await chromium.launch();
  const inicio = Date.now();
  for (const c of elegidos) {
    const t = Date.now();
    caso = { n: c.n, pasos: [], fuera: [] };
    vista = null;
    provocando = false;
    try {
      await c.correr();
    } catch (e) {
      if (e instanceof SinPanel) throw e;
      ok("el recorrido llegó al final", false, `${e.message.split("\n").slice(0, 3).join(" ")} · ${p?.url() ?? ""}`);
      if (p) await foto("corte", true);
    }
    await cerrar();
    const servidor = enlaces(c);
    for (const e of servidor.filter((x) => x.startsWith("FALTA"))) ok(e, false);
    const vistas = [...new Set(caso.pasos.map((x) => x.vista))];
    for (const v of vistas) {
      const pasos = caso.pasos.filter((x) => x.vista === v);
      resultados.push({
        caso: c.n, titulo: c.titulo, tanda: c.tanda, vista: v, tema: TEMA, resultado: pasos.every((x) => x.paso) ? "pasa" : "falla", comprobaciones: pasos.length,
        fallas: pasos.filter((x) => !x.paso).map(({ que, detalle }) => ({ que, detalle })),
        ...(caso.fuera.length ? { noSePuedeAca: [...new Set(caso.fuera)] } : {}), ...(servidor.length ? { servidor } : {}), ...(c.nota ? { nota: c.nota } : {}), ...(caso.datos ? { datos: caso.datos } : {}),
      });
    }
    guardar();
    const mal = caso.pasos.filter((x) => !x.paso);
    console.log(`${mal.length ? "FALLA" : vistas.length ? "PASA " : "NADA "} caso ${c.n} · ${vistas.join(", ") || "sin tamaños para correr"} · ${TEMA} · ${caso.pasos.length} comprobaciones · ${Math.round((Date.now() - t) / 1000)} s · ${c.titulo}`);
    for (const m of mal) console.log(`      ${m.vista}: ${m.que}${m.detalle ? ` → ${m.detalle.slice(0, 300)}` : ""}`);
  }
  await navegador.close();
  const sueltos = errores.filter((e) => !e.provocado);
  for (const e of sueltos.slice(0, 5)) console.log(`QUEJA caso ${e.caso} ${e.vista} ${e.url} · ${e.tipo}: ${e.texto.slice(0, 300)}`);
  console.log(`${Math.round((Date.now() - inicio) / 1000)} s · ${sueltos.length} quejas del navegador sin provocar · ${path.join(CARPETA, "informe.json")}`);
  process.exitCode = resultados.some((r) => r.resultado === "falla") ? 1 : 0;
})().catch(async (e) => {
  console.error(e.message);
  await navegador?.close().catch(() => {});
  process.exit(1);
});
