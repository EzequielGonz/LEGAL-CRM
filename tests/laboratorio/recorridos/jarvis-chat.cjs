/**
 * Laboratorio aislado · Jarvis adentro del chat (plano 02, 3.7).
 *   node tests/laboratorio/recorridos/jarvis-chat.cjs <carpeta>
 * Necesita la base sembrada en el día con sembrar.sql y sembrar-chats.sql. No hay modelos en el laboratorio: la lectura
 * con IA se simula en el navegador; la lectura sin IA sale del servidor de verdad.
 */
const fs = require("node:fs");
const path = require("node:path");
const { BASE, sql, contexto, cerrarNavegador } = require("./lib.cjs");

const CARPETA = process.argv[2] ?? "/tmp/jarvis-chat";
fs.mkdirSync(CARPETA, { recursive: true });
const VISTAS = {
  pc: { viewport: { width: 1440, height: 900 } },
  nota: { viewport: { width: 1280, height: 720 } },
  cel: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  teclado: { viewport: { width: 390, height: 440 }, isMobile: true, hasTouch: true },
};
const LISTAS = { civil: "/inbox", marketing: "/panel/marketing/chats", coberturas_medicas: "/panel/coberturas_medicas/chats", agencia_0km: "/panel/agencia_0km/chats" };
const PERFIL = { civil: "juridico" };
const chat = (area, ventana) =>
  sql(`select c.id from conversations c join contacts k on k.id = c.contact_id join messages m on m.conversation_id = c.id and m.direction = 'entrante'
       where k.area = '${area}' group by c.id having max(m.created_at) ${ventana === "abierta" ? ">" : "<"} now() - interval '23 hours' order by max(m.created_at) desc limit 1`);

let fallas = 0;
const ok = (nombre, vale, detalle = "") => {
  if (!vale) fallas++;
  console.log(`${vale ? "✔" : "✖"} ${nombre}${vale || !detalle ? "" : ` · ${detalle}`}`);
};
const mensajesDe = (id) => sql(`select count(*) from messages where conversation_id = '${id}'`);

(async () => {
  for (const [nombre, opciones] of Object.entries(VISTAS)) {
    for (const area of nombre === "pc" ? Object.keys(LISTAS) : ["marketing"]) {
      const v = `${nombre}/${area}`;
      const ctx = await contexto({ nombre, opciones });
      const p = await ctx.newPage();
      const errores = [];
      p.on("pageerror", (e) => errores.push(e.message));
      const pedidos = [];
      p.on("request", (r) => r.method() === "POST" && pedidos.push(new URL(r.url()).pathname));
      const id = chat(area, "abierta");
      const antes = mensajesDe(id);
      await p.goto(`${BASE}${LISTAS[area]}/${id}`, { waitUntil: "load" });
      await p.waitForTimeout(1200); // que la página tome vida: el hilo consulta siempre y nunca queda quieto
      const boton = p.getByRole("button", { name: "Jarvis", exact: true });
      const tarjeta = p.locator('[data-parte="tarjeta-jarvis"]');
      ok(`${v}: no pide nada hasta tocarlo`, (await boton.count()) === 1 && !pedidos.some((x) => x.startsWith("/api/jarvis/chat")), `botones ${await boton.count()}`);

      // 1. Sin modelo: lo contesta el servidor.
      const espera = p.waitForResponse((r) => r.url().includes("/api/jarvis/chat/"));
      await boton.click();
      const real = await (await espera).json();
      await tarjeta.getByText("Próximo paso").waitFor();
      ok(`${v}: sin IA igual sale la tarjeta con su paso`, real.lectura?.pasos?.length > 0 && (await tarjeta.getByText("No pude leer la charla ahora").isVisible()), JSON.stringify(real).slice(0, 200));

      // 2. Con lectura simulada sobre la respuesta real del servidor.
      const ultimo = sql(`select id from messages where conversation_id = '${id}' and direction = 'entrante' order by created_at desc limit 1`);
      const cita = sql(`select left(body, 40) from messages where id = '${ultimo}'`);
      await p.route("**/api/jarvis/chat/*", (r) =>
        r.fulfill({ json: { lectura: { ...real.lectura, aviso: null, leidoA: new Date().toISOString(), resumen: "Pregunta por el servicio y contó su situación.", senales: [{ que: "Lo último que dijo", cita: { texto: cita, mensajeId: ultimo } }], falta: ["confirmar el horario"], respuesta: "Hola, ¿te sirve que hablemos mañana a las 16?", fraseRecordatorio: "llamar mañana 16 h" } } }),
      );
      await tarjeta.getByRole("button", { name: "Releer" }).click();
      await tarjeta.getByText("Pregunta por el servicio").waitFor();
      await p.screenshot({ path: path.join(CARPETA, `${nombre}-${area}.png`) });

      const campo = p.getByRole("textbox", { name: "Mensaje", exact: true });
      const enviar = p.getByRole("button", { name: "Enviar", exact: true });
      const alto = opciones.viewport.height;
      const entero = (c) => c && c.y >= 0 && c.y + c.height <= alto + 0.5;
      const alLado = opciones.viewport.width >= 1280;
      const releer = await tarjeta.getByRole("button", { name: "Releer" }).boundingBox();
      const caja = await tarjeta.boundingBox();
      ok(`${v}: la tarjeta entra entera y su encabezado se puede tocar`, entero(caja) && entero(releer), JSON.stringify([caja, releer]));
      if (alLado) {
        const cajas = await Promise.all([campo.boundingBox(), enviar.boundingBox()]);
        ok(`${v}: al lado de la charla, sin tapar el campo ni «Enviar»`, cajas.every((c) => entero(c) && c.x + c.width <= caja.x), JSON.stringify([cajas, caja]));
      } else ok(`${v}: pantalla propia: lo de atrás no se alcanza`, !(await campo.isVisible()) && !(await enviar.isVisible()));
      const reabrir = async () => {
        if (await tarjeta.isVisible()) return;
        ok(`${v}: al volver a la charla, el campo y «Enviar» quedan enteros`, entero(await campo.boundingBox()) && entero(await enviar.boundingBox()));
        await boton.click();
      };
      ok(`${v}: sin desborde a lo ancho`, await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

      if (!alLado) await tarjeta.getByRole("button", { name: "Cerrar" }).click();
      await campo.fill("Buenas.");
      await reabrir();
      await tarjeta.getByRole("button", { name: "Pasar al mensaje" }).click();
      ok(`${v}: la respuesta se suma a lo escrito`, (await campo.inputValue()) === "Buenas. Hola, ¿te sirve que hablemos mañana a las 16?", await campo.inputValue());
      await reabrir();
      await tarjeta.getByRole("button", { name: `«${cita}»` }).click();
      ok(`${v}: la cita lleva a su mensaje`, await p.locator(`[data-mensaje="${ultimo}"]`).evaluate((e) => document.activeElement === e));
      await reabrir();
      await tarjeta.getByRole("button", { name: "Otro momento" }).click();
      ok(`${v}: el recordatorio viene escrito y no se guarda solo`, (await tarjeta.getByRole("textbox", { name: "Qué hay que hacer y cuándo" }).inputValue()) === "llamar mañana 16 h" && !pedidos.includes("/api/recordatorios"));
      await tarjeta.getByRole("button", { name: "Mañana 9:00" }).click();
      ok(`${v}: el encabezado no se corre al ir hasta abajo`, await tarjeta.evaluate((t) => t.scrollTop === 0 && t.querySelector('[data-parte="encabezado"]').getBoundingClientRect().top >= t.getBoundingClientRect().top));
      ok(`${v}: la tecla deja la frase escrita`, (await tarjeta.getByRole("textbox", { name: "Qué hay que hacer y cuándo" }).inputValue()) === "Retomar la charla mañana 9 h");
      ok(`${v}: el relevo a Claude está a la vista y apagado`, (await tarjeta.getByRole("switch", { name: "Si no puede leer, probar con el más capaz" }).getAttribute("aria-checked")) === "false");
      await tarjeta.getByRole("button", { name: "Cerrar" }).press("Escape");
      ok(`${v}: Escape cierra y el foco vuelve al botón`, !(await tarjeta.isVisible()) && (await boton.evaluate((e) => document.activeElement === e)));
      ok(`${v}: no salió ningún mensaje`, mensajesDe(id) === antes && !pedidos.some((x) => /\/messages|\/plantilla/.test(x)), pedidos.join(" "));

      // 3. Ventana cerrada: el botón está y lleva al saludo, sin texto libre.
      const cerrado = chat(area, "cerrada");
      if (cerrado) {
        await p.unroute("**/api/jarvis/chat/*");
        await p.goto(`${BASE}${LISTAS[area]}/${cerrado}`, { waitUntil: "load" });
        await p.waitForTimeout(1200);
        await p.getByRole("button", { name: "Jarvis", exact: true }).click();
        await tarjeta.getByText("Próximo paso").waitFor();
        ok(`${v}: ventana cerrada, sin texto libre`, (await tarjeta.getByRole("button", { name: "Pasar al mensaje" }).count()) === 0);
        await p.screenshot({ path: path.join(CARPETA, `${nombre}-${area}-cerrada.png`) });
      }

      // 4. Rubros separados: el mismo chat pedido desde otro negocio no existe.
      const ajeno = (PERFIL[area] ?? area) === "marketing" ? "juridico" : "marketing";
      await p.unrouteAll();
      const estado = await p.evaluate(([url, perfil]) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil, turnoId: crypto.randomUUID(), tarea: "leer" }) }).then((r) => r.status), [`/api/jarvis/chat/${id}`, ajeno]);
      ok(`${v}: desde otro negocio da 404`, estado === 404, String(estado));
      ok(`${v}: sin errores en la página`, errores.length === 0, errores.join(" | ").slice(0, 300));
      await ctx.close();
    }
  }
  await cerrarNavegador();
  console.log(fallas ? `${fallas} fallas` : "Todo bien");
  process.exit(fallas ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
