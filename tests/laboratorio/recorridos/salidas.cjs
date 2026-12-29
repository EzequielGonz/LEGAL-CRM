/** Recorrido 6 · Cero salidas: el bloqueo del panel no anotó ningún intento hacia afuera. Va último. */
const fs = require("node:fs");
const path = require("node:path");
const { anotador } = require("./lib.cjs");
const { destinosReales } = require("./veredicto.cjs");

const REGISTRO = path.join(process.env.LAB_DIR ?? "/var/lib/crm-lab", "salidas.log");

module.exports = {
  id: "6-salidas",
  async correr({ casos }) {
    await anotador(casos, "6-salidas", "panel")("Registro de salidas bloqueadas", "existe y está vacío", async () => {
      if (!fs.existsSync(REGISTRO)) return { ok: false, observado: `no existe ${REGISTRO}: no se puede saber si hubo salidas` };
      const destinos = destinosReales(fs.readFileSync(REGISTRO, "utf8"));
      return { ok: destinos.length === 0, observado: destinos.length ? `${destinos.length} intentos: ${[...new Set(destinos)].slice(0, 5).join(", ")}` : "cero intentos" };
    });
  },
};
