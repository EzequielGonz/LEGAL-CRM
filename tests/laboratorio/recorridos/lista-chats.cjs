/** La lista de Chats como se ve en pantalla (los cinco grupos): espera que cargue, la lee y la recorre entera. */
const { ir } = require("./lib.cjs");
const { cifraDe, juntarPaginas } = require("./veredicto.cjs");

const LISTA = ".marco-inbox > .cc:not(.cc-marco-chat)";
const DE_PERFIL = { juridico: "/inbox", coberturas_medicas: "/panel/coberturas_medicas/chats", agencia_0km: "/panel/agencia_0km/chats", marketing: "/panel/marketing/chats" };

/** Se listan al final de Incidencias como registro: no hay nada que resolver y no suman a la cifra (`cuentaEnElGrupo`). */
const REGISTRO = "Detenciones";

/** Con filas, con su «no hay nada» o con un aviso; y con los grupos ya contados. */
const lista = (p) =>
  p.waitForFunction((raiz) => {
    const l = document.querySelector(raiz);
    return l?.querySelector("nav a[aria-current]") && l.querySelector("[data-fila], .d-vacio, [role=alert]") && !l.querySelector("nav a > span.h-2");
  }, LISTA);

async function abrirLista(p, ruta) {
  await ir(p, ruta);
  await lista(p);
}

/** Lo que dice la página abierta: grupo, cifra de cada grupo, cifra del pie, filas y avisos. */
const mirar = (p) =>
  p.evaluate((raiz) => {
    const l = document.querySelector(raiz);
    let tramo = null;
    const seVe = (e) => e.getClientRects().length > 0;
    const grupos = [...l.querySelectorAll("nav a")].map((a) => ({ nombre: a.firstChild.textContent.trim(), cifra: a.querySelector("span")?.textContent ?? null, abierto: a.getAttribute("aria-current") === "page" }));
    const pie = [...l.querySelectorAll("button[aria-label='Página siguiente']")].filter(seVe)[0]?.closest("div")?.firstElementChild;
    return {
      grupos, pie: pie?.textContent ?? null,
      filas: [...l.querySelectorAll("ul > li")].filter(seVe).flatMap((li) => {
        const titulo = li.querySelector(":scope > h3");
        if (titulo) tramo = titulo.textContent.trim();
        return li.dataset.fila ? [{ clave: li.dataset.fila, tramo, texto: li.innerText }] : [];
      }),
      parte: [...l.querySelectorAll("a")].find((a) => a.textContent.trim() === "Ver todos")?.previousElementSibling?.textContent ?? null,
      avisos: [...l.querySelectorAll("[role=alert]")].filter(seVe).map((a) => a.innerText.trim()),
    };
  }, LISTA);

async function pasar(p) {
  const boton = p.locator(`${LISTA} button[aria-label='Página siguiente']:visible`);
  if (!(await boton.count()) || (await boton.isDisabled())) return false;
  const antes = await p.locator(`${LISTA} [data-fila]`).first().getAttribute("data-fila");
  await boton.click();
  await p.waitForFunction(([raiz, a]) => (document.querySelector(`${raiz} [data-fila]`)?.dataset.fila ?? a) !== a, [LISTA, antes]);
  await lista(p);
  return true;
}

/**
 * Abre `ruta` y lee la lista entera. `cifra` es la que muestra la pantalla para esa lista: la de su parte («3 por
 * derivar»), la del pie (Todas) o la del grupo. `filas` cuenta las de todas las páginas, sin repetir
 * y sin el registro, que va aparte en `registro`.
 */
async function leerLista(p, ruta) {
  await abrirLista(p, ruta);
  const una = await mirar(p);
  const abierto = una.grupos.find((g) => g.abierto);
  const filas = await juntarPaginas(async () => (await mirar(p)).filas, () => pasar(p));
  return {
    grupo: abierto?.nombre ?? null,
    cifra: cifraDe(una.parte ?? (abierto?.nombre === "Todas" ? una.pie : abierto?.cifra)),
    filas: new Set(filas.filter((f) => f.tramo !== REGISTRO).map((f) => f.clave)).size,
    registro: filas.filter((f) => f.tramo === REGISTRO).length,
    texto: filas.map((f) => f.texto).join("\n"),
    avisos: una.avisos,
  };
}

module.exports = { LISTA, DE_PERFIL, abrirLista, leerLista, mirar };
