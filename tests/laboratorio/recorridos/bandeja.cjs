/** Recorrido 2 · Resumen y bandeja: la cifra y las filas cambian juntas; volver conserva; otro negocio no arrastra. */
const { VISTAS, contexto, ir, anotador, esperar, hasta } = require("./lib.cjs");
const { cifraDe } = require("./veredicto.cjs");
const { preparar, archivar, PROPIOS } = require("./propios.cjs");
const { leerEsperan } = require("./cifras.cjs");

/** La cifra se guarda hasta 30 s en la memoria del panel; un cambio hecho por SQL no la vacía. */
const MEMORIA_MS = 31_000;
const BORRADOR = "Borrador inventado del recorrido";

async function chip(p) {
  await ir(p, "/perfiles");
  const a = p.locator('a[href^="/hoy/responder?perfil=juridico"]:visible').first();
  return cifraDe(await a.innerText().catch(() => null));
}

async function cifraYFilas(casos, vistas) {
  archivar("uno");
  await esperar(MEMORIA_MS);
  const antes = await Promise.all(vistas.map(async (v) => ({ lista: await leerEsperan(v.p, "juridico"), chip: await chip(v.p) })));
  const yo = preparar("uno", { pidePersona: true });
  await esperar(MEMORIA_MS);
  await Promise.all(vistas.map(async (v, i) => {
    await anotador(casos, "2-bandeja", v.nombre)("Un dato nuevo por SQL", "la cifra (Perfiles y lista) y las filas suben juntas en 1", async () => {
      const chipDespues = await chip(v.p);
      const l = await leerEsperan(v.p, "juridico");
      const a = antes[i];
      const esta = l.texto.includes(yo.nombre);
      return {
        ok: a.lista.cifra !== null && l.cifra === a.lista.cifra + 1 && l.filas === a.lista.filas + 1 && chipDespues === a.chip + 1 && chipDespues === l.cifra && esta,
        observado: `antes: chip=${a.chip} lista=${a.lista.cifra}/${a.lista.filas}; después: chip=${chipDespues} lista=${l.cifra}/${l.filas}; aparece=${esta}`,
      };
    });
  }));
}

async function volver(casos, v) {
  const paso = anotador(casos, "2-bandeja", v.nombre);
  const yo = preparar("uno", { pidePersona: true });
  const p = v.p;
  const lista = () => ({ q: new URL(p.url()).searchParams.get("q"), at: new URL(p.url()).searchParams.get("atencion") });
  const buscador = () => p.locator('input[placeholder="Buscar nombre o teléfono"]');
  await ir(p, "/inbox");
  await p.getByRole("button", { name: "Todas", exact: true }).click();
  await buscador().fill("Recorrido Uno");
  await buscador().press("Enter");
  await p.waitForURL(/q=Recorrido/);
  const filtros = lista();
  await p.locator(`a.cc-fila[href*="${yo.chat}"]`).click();
  await p.getByLabel("Mensaje", { exact: true }).fill(BORRADOR);
  await paso("Volver conserva los filtros", "al volver del chat siguen la búsqueda y el filtro", async () => {
    const enlace = p.getByRole("link", { name: /Volver a la lista/ });
    if (await enlace.isVisible()) await enlace.click();
    else await p.goBack();
    await p.waitForURL((u) => !u.pathname.endsWith(yo.chat));
    const escrito = await hasta(async () => (await buscador().inputValue()) === "Recorrido Uno", 5_000);
    const ahora = lista();
    return { ok: !!escrito && ahora.q === filtros.q && ahora.at === filtros.at, observado: `antes q=${filtros.q} atencion=${filtros.at}; después q=${ahora.q} atencion=${ahora.at} buscador=«${await buscador().inputValue()}»` };
  });
  await paso("Volver conserva el borrador", "al reabrir el chat está lo escrito sin enviar", async () => {
    await p.locator(`a.cc-fila[href*="${yo.chat}"]`).click();
    await hasta(async () => (await p.getByLabel("Mensaje", { exact: true }).inputValue().catch(() => "")) === BORRADOR, 6_000);
    const valor = await p.getByLabel("Mensaje", { exact: true }).inputValue();
    return { ok: valor === BORRADOR, observado: `«${valor}»` };
  });
  await paso("Otro negocio no arrastra datos", "Marketing: buscador y borrador vacíos, sin la persona de Jurídico", async () => {
    await ir(p, "/panel/marketing/chats");
    const q = await buscador().inputValue();
    const texto = await p.locator("main").innerText();
    const otro = p.locator("a.cc-fila").first();
    await otro.click();
    const borrador = await p.getByLabel("Mensaje", { exact: true }).inputValue({ timeout: 6_000 }).catch(() => null);
    const chat = await p.locator("main").innerText();
    const limpio = !texto.includes(yo.nombre) && !chat.includes(yo.nombre) && !chat.includes(BORRADOR);
    return { ok: q === "" && borrador === "" && limpio, observado: `buscador=«${q}» borrador=«${borrador}» datos de Jurídico=${!limpio}` };
  });
}

module.exports = {
  id: "2-bandeja",
  async correr({ casos }) {
    const vistas = [];
    for (const vista of VISTAS) {
      const ctx = await contexto(vista);
      vistas.push({ nombre: vista.nombre, ctx, p: await ctx.newPage() });
    }
    try {
      await cifraYFilas(casos, vistas);
      for (const v of vistas) await volver(casos, v).catch((e) => casos.push({ recorrido: "2-bandeja", vista: v.nombre, paso: "Volver y cambiar de negocio", esperado: "recorrido completo", observado: e.message.split("\n")[0], ok: false }));
    } finally {
      archivar("uno");
      for (const v of vistas) await v.ctx.close();
    }
  },
};
