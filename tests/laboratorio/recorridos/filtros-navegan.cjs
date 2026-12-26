/**
 * Laboratorio aislado · ¿Cambiar un filtro en la misma pantalla cambia la pantalla? (26/12)
 *   node tests/laboratorio/recorridos/filtros-navegan.cjs
 * Hoy falla: el servidor contesta y, a veces, la dirección y la lista no cambian hasta otro toque. Pasa también en la
 * rama común (a3935e2c), sin Jarvis. `demora` imita la red real.
 */
const { BASE, contexto, cerrarNavegador } = require("./lib.cjs");
const RUTAS = ["/contactos?perfil=juridico", "/prospectos", "/campanas", "/agenda", "/bases"];
(async () => {
  let fallas = 0;
  for (const demora of [0, 150, 500]) {
    for (const ruta of RUTAS) {
      const ctx = await contexto({ nombre: "pc", opciones: { viewport: { width: 1440, height: 900 } } }, { movimiento: "no-preference" });
      const p = await ctx.newPage();
      await p.route(/_rsc=/, async (r) => {
        await new Promise((ok) => setTimeout(ok, demora));
        await r.continue();
      });
      await p.goto(BASE + ruta, { waitUntil: "load" });
      await p.waitForTimeout(1500);
      const tiempos = [];
      for (const n of [1, 2, 3]) {
        const destino = `${ruta}${ruta.includes("?") ? "&" : "?"}prueba=${n}`;
        const t = Date.now();
        await p.evaluate((u) => window.next.router.push(u), destino);
        while (!p.url().endsWith(destino) && Date.now() - t < 3000) await p.waitForTimeout(50);
        const llego = p.url().endsWith(destino);
        if (!llego) fallas++;
        tiempos.push(llego ? `${Date.now() - t} ms` : "NO CAMBIA");
      }
      console.log(`${tiempos.includes("NO CAMBIA") ? "✖" : "✔"} demora ${demora} · ${ruta}: ${tiempos.join(" · ")}`);
      await ctx.close();
    }
  }
  await cerrarNavegador();
  console.log(fallas ? `\n${fallas} de ${3 * 3 * RUTAS.length} no cambiaron la pantalla` : "\nTodo bien");
  process.exit(fallas ? 1 : 0);
})();
