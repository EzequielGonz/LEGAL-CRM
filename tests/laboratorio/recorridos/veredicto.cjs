/** Reglas del corredor de recorridos. Puras: qué es falla nueva, qué es falla conocida y con qué código sale. */

/** 0 = todo en verde · 1 = falla nueva (o no se comprobó nada) · 2 = solo fallas ya conocidas. */
function resumir(casos, { esperados = [] } = {}) {
  const sinPasos = esperados
    .filter(([r, v]) => !casos.some((c) => c.recorrido === r && c.vista === v))
    .map(([recorrido, vista]) => ({ recorrido, vista, paso: "ejecución", esperado: "al menos un paso comprobado", observado: "no comprobó nada", ok: false }));
  const todos = [...casos, ...sinPasos];
  const nuevas = todos.filter((c) => !c.ok && !c.conocida);
  const conocidas = todos.filter((c) => !c.ok && c.conocida);
  const arregladas = todos.filter((c) => c.ok && c.conocida);
  const codigo = !todos.length || nuevas.length ? 1 : conocidas.length ? 2 : 0;
  return { codigo, pasaron: todos.filter((c) => c.ok).length, nuevas, conocidas, arregladas };
}

/** Destinos anotados por el bloqueo del laboratorio: «fecha vía destino» por línea. */
function destinosReales(registro) {
  return registro.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => l.split(" ").slice(2).join(" ") || l);
}

/** Primer número de un texto de pantalla; null si no hay (nunca cero). */
function cifraDe(texto) {
  const m = /\d{1,3}(?:\.\d{3})+|\d+/.exec(texto ?? "");
  return m ? Number(m[0].replace(/\./g, "")) : null;
}

module.exports = { resumir, destinosReales, cifraDe };
