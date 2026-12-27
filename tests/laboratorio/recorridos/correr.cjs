/**
 * Laboratorio aislado · los recorridos de la interfaz, en computadora (1440×900) y celular (390×844).
 *   node tests/laboratorio/recorridos/correr.cjs [carpeta] [--solo=pin,perfiles]
 * Necesita el panel del laboratorio andando. Deja resultados.json con pasos, esperado y observado.
 * Sale con 0 (todo en verde), 1 (falla nueva) o 2 (solo fallas ya conocidas).
 * Las fallas conocidas se leen de LAB_CONOCIDAS (por defecto LAB_DIR/conocidas.json), fuera del repositorio.
 * Sin ese archivo, toda falla cuenta como nueva.
 * Otro panel: LAB_URL, LAB_DIR (su registro de salidas) y LAB_DB (la base que ese panel lee).
 */
const fs = require("node:fs");
const path = require("node:path");
const { BASE, DB, VISTAS, cerrarNavegador, navegador, soltarFrenoDelPin } = require("./lib.cjs");
const { resumir, marcarConocidas } = require("./veredicto.cjs");

// En este orden: primero lo que solo mira y compara cifras; al final, el registro de salidas.
const RECORRIDOS = ["pin", "cifras", "diseno", "bandeja", "perfiles", "doble-clic", "presupuesto", "filtros", "salidas"];

(async () => {
  const args = process.argv.slice(2);
  const solo = args.find((a) => a.startsWith("--solo="))?.slice(7).split(",");
  const carpeta = args.find((a) => !a.startsWith("--")) ?? path.join(process.env.LAB_DIR ?? "/var/lib/crm-lab", "recorridos", new Date().toISOString().replace(/[:.]/g, "-"));
  fs.mkdirSync(carpeta, { recursive: true });
  const casos = [];
  const esperados = [];
  const tiempos = {};
  // Se lee antes de empezar: si está mal escrito, mejor cortar ya que después de correr todo.
  const archivo = process.env.LAB_CONOCIDAS ?? path.join(process.env.LAB_DIR ?? "/var/lib/crm-lab", "conocidas.json");
  const conocidasDeAfuera = fs.existsSync(archivo) ? JSON.parse(fs.readFileSync(archivo, "utf8")) : [];
  marcarConocidas([], conocidasDeAfuera);
  soltarFrenoDelPin();
  await navegador();
  try {
    for (const nombre of RECORRIDOS.filter((n) => !solo || solo.includes(n))) {
      const r = require(`./${nombre}.cjs`);
      for (const v of r.id === "6-salidas" ? ["panel"] : VISTAS.map((v) => v.nombre)) esperados.push([r.id, v]);
      const t = Date.now();
      try {
        await r.correr({ casos });
      } catch (e) {
        casos.push({ recorrido: r.id, vista: "pc", paso: "ejecución", esperado: "el recorrido termina", observado: e.message.split("\n")[0].slice(0, 200), ok: false });
      }
      tiempos[r.id] = Math.round((Date.now() - t) / 1000);
      const mios = casos.filter((c) => c.recorrido === r.id);
      console.log(`${r.id}: ${mios.filter((c) => c.ok).length}/${mios.length} en ${tiempos[r.id]} s`);
    }
  } finally {
    // Cada recorrido archiva sus propios contactos: acá no, para poder correr varios a la vez.
    soltarFrenoDelPin();
    await cerrarNavegador();
  }
  const marcados = marcarConocidas(casos, conocidasDeAfuera);
  const resumen = resumir(marcados, { esperados });
  const marcar = (c) => ({ ...c, ...(c.conocida && !c.ok ? { estado: "falla conocida" } : { estado: c.ok ? "pasó" : "falla nueva" }) });
  fs.writeFileSync(path.join(carpeta, "resultados.json"), JSON.stringify({
    cuando: new Date().toISOString(), panel: BASE, base: DB, segundos: tiempos, codigo: resumen.codigo,
    totales: { pasos: marcados.length, pasaron: resumen.pasaron, nuevas: resumen.nuevas.length, conocidas: resumen.conocidas.length },
    casos: marcados.map(marcar),
  }, null, 1));
  for (const [titulo, lista] of [["FALLA NUEVA", resumen.nuevas], ["falla conocida", resumen.conocidas], ["ya anda: sacale la marca de conocida", resumen.arregladas]]) {
    for (const c of lista) console.log(`${titulo} · ${c.recorrido} ${c.vista} · ${c.paso} · ${c.observado}`);
  }
  console.log(`\n${resumen.pasaron} pasos en verde, ${resumen.nuevas.length} fallas nuevas, ${resumen.conocidas.length} conocidas. ${path.join(carpeta, "resultados.json")}`);
  process.exit(resumen.codigo);
})().catch((e) => { console.error(e.message); process.exit(1); });
