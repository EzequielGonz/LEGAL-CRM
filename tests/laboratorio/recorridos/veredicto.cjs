/** Reglas del corredor de recorridos. Puras: qué es falla nueva, qué es falla conocida y con qué código sale. */

/**
 * Las fallas ya conocidas no se nombran en el repositorio (es público): vienen de un archivo de afuera,
 * una lista de { recorrido, vista, paso, motivo }. Sin `vista` (o con «*») vale para las dos. Una entrada
 * incompleta corta la corrida: nunca puede tapar más de un paso por recorrido.
 */
function marcarConocidas(casos, lista) {
  if (!Array.isArray(lista) || lista.some((k) => !k?.recorrido || !k.paso || !k.motivo)) throw new Error("El archivo de fallas conocidas tiene que ser una lista con recorrido, paso y motivo.");
  return casos.map((c) => {
    const k = lista.find((x) => x.recorrido === c.recorrido && x.paso === c.paso && (!x.vista || x.vista === "*" || x.vista === c.vista));
    return k ? { ...c, conocida: k.motivo } : c;
  });
}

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

/**
 * Junta lo que hay en todas las páginas de una lista. `leer` devuelve lo de la página abierta;
 * `avanzar` abre la siguiente y devuelve false si no hay más. Con `tope` corta una lista que no termina.
 */
async function juntarPaginas(leer, avanzar, tope = 50) {
  const todo = [];
  for (let n = 1; n <= tope; n++) {
    todo.push(...(await leer()));
    if (!(await avanzar())) return todo;
  }
  throw new Error(`La lista pasa de ${tope} páginas: no se pudo contar entera.`);
}

module.exports = { marcarConocidas, resumir, destinosReales, cifraDe, juntarPaginas };
