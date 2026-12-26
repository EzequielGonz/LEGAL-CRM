/**
 * Ejecuta las herramientas del agente programador contra GitHub (11/12, ORDENES 20).
 * Solo servidor. Todo sobre la rama de la sesión; main solo se lee para comparar.
 */
import { arbolDeCommit, buscarCodigo, comparar, escribirArchivo, leerArchivo, mensajeErrorGithub, shaDeRama, verificacionesDeCommit } from "@/lib/github/repo";
import { aplicarReemplazo, numerarLineas, type EntradaHerramienta } from "./herramientas";
import { contarCambios, diffUnificado, normalizarArchivosComparacion, resumenCambios } from "./diff";
import { RAMA_PRINCIPAL } from "./ramas";
import { validarRutaRepo } from "./rutas";

export const MAX_RESULTADO = 60_000;

export interface ResultadoHerramienta {
  ok: boolean;
  /** Lo que lee el modelo. */
  texto: string;
  /** Una línea para la pantalla. */
  resumen: string;
  /** true si cambió la rama (el panel «Cambios» se actualiza). */
  cambio?: boolean;
}

const recortar = (t: string) => (t.length > MAX_RESULTADO ? `${t.slice(0, MAX_RESULTADO)}\n… (recortado)` : t);
const mal = (texto: string): ResultadoHerramienta => ({ ok: false, texto, resumen: texto.slice(0, 200) });

async function cabeza(rama: string): Promise<string> {
  const sha = await shaDeRama(rama);
  if (!sha) throw new Error(`No encontré la rama ${rama} en GitHub.`);
  return sha;
}

export async function ejecutarHerramienta(e: EntradaHerramienta, rama: string): Promise<ResultadoHerramienta> {
  try {
    switch (e.nombre) {
      case "listar_archivos": {
        const { entradas, truncado } = await arbolDeCommit(await cabeza(rama));
        const pref = e.carpeta ? `${e.carpeta}/` : "";
        const elegidas = entradas
          .filter((x) => x.ruta.startsWith(pref) && x.ruta !== e.carpeta)
          .filter((x) => e.recursivo || !x.ruta.slice(pref.length).includes("/"))
          .filter((x) => validarRutaRepo(x.ruta).ok);
        if (elegidas.length === 0) return mal(e.carpeta ? `No hay nada en «${e.carpeta}» (o no existe).` : "El repo está vacío.");
        const lista = elegidas.slice(0, 400).map((x) => (x.tipo === "carpeta" ? `${x.ruta}/` : x.ruta));
        const notas = [elegidas.length > 400 ? `(mostrando 400 de ${elegidas.length})` : "", truncado ? "(GitHub recortó el árbol: pedí una carpeta más chica)" : ""].filter(Boolean);
        return { ok: true, texto: recortar([...lista, ...notas].join("\n")), resumen: `${Math.min(elegidas.length, 400)} entradas` };
      }
      case "buscar_archivos": {
        const { entradas } = await arbolDeCommit(await cabeza(rama));
        const p = e.patron.toLowerCase();
        const hallados = entradas.filter((x) => x.tipo === "archivo" && x.ruta.toLowerCase().includes(p) && validarRutaRepo(x.ruta).ok).map((x) => x.ruta);
        if (hallados.length === 0) return mal(`Ningún archivo contiene «${e.patron}» en la ruta.`);
        return { ok: true, texto: recortar(hallados.slice(0, 200).join("\n") + (hallados.length > 200 ? `\n(mostrando 200 de ${hallados.length})` : "")), resumen: `${hallados.length} archivos` };
      }
      case "leer_archivo": {
        const a = await leerArchivo(e.ruta, rama);
        if (!a) return mal(`No existe ${e.ruta} en la rama.`);
        const n = numerarLineas(a.contenido, e.desde, e.hasta);
        const pie = n.recortado || n.mostradas[1] < n.total ? `\n(líneas ${n.mostradas[0]}–${n.mostradas[1]} de ${n.total}; pedí otro rango para seguir)` : `\n(${n.total} líneas)`;
        return { ok: true, texto: n.texto + pie, resumen: `${n.mostradas[0]}–${n.mostradas[1]} de ${n.total} líneas` };
      }
      case "buscar_texto": {
        const salida: string[] = [];
        let notaMain = "";
        try {
          const rutas = (await buscarCodigo(e.texto, e.carpeta)).filter((r) => validarRutaRepo(r).ok);
          salida.push(rutas.length ? `En main (buscador de GitHub):\n${rutas.join("\n")}` : "En main (buscador de GitHub): sin resultados.");
        } catch (err) {
          notaMain = `El buscador de GitHub no respondió (${mensajeErrorGithub(err)}). Probá con buscar_archivos y leer_archivo.`;
        }
        // Los archivos que esta sesión ya cambió no están indexados: se revisan uno por uno.
        const cmp = await comparar(RAMA_PRINCIPAL, rama);
        const cambiados = normalizarArchivosComparacion(cmp.archivos)
          .filter((a) => a.estado !== "eliminado" && (!e.carpeta || a.ruta.startsWith(`${e.carpeta}/`)) && validarRutaRepo(a.ruta).ok)
          .slice(0, 20);
        const aguja = e.texto.toLowerCase();
        const coincidencias: string[] = [];
        for (const a of cambiados) {
          const arch = await leerArchivo(a.ruta, rama).catch(() => null);
          if (!arch) continue;
          arch.contenido.split("\n").forEach((l, k) => {
            if (coincidencias.length < 200 && l.toLowerCase().includes(aguja)) coincidencias.push(`${a.ruta}:${k + 1}: ${l.trim().slice(0, 200)}`);
          });
        }
        if (cambiados.length) salida.push(coincidencias.length ? `En los archivos que cambió esta sesión:\n${coincidencias.join("\n")}` : "En los archivos que cambió esta sesión: sin resultados.");
        if (notaMain) salida.push(notaMain);
        return { ok: true, texto: recortar(salida.join("\n\n")), resumen: notaMain ? "búsqueda parcial" : "búsqueda lista" };
      }
      case "escribir_archivo": {
        // Si es binario o carpeta, leerArchivo lanza y no se pisa.
        const previo = await leerArchivo(e.ruta, rama);
        if (previo && previo.contenido === e.contenido) return { ok: true, texto: "El archivo ya tenía ese contenido: no hice commit.", resumen: "sin cambios" };
        await escribirArchivo({ ruta: e.ruta, contenido: e.contenido, rama, mensaje: e.mensaje, shaPrevio: previo?.sha ?? null });
        const c = contarCambios(diffUnificado(previo?.contenido ?? "", e.contenido, 0));
        return { ok: true, texto: `${previo ? "Actualicé" : "Creé"} ${e.ruta} (+${c.sumas} −${c.restas}) en la rama ${rama}.`, resumen: `${previo ? "actualizado" : "creado"} · +${c.sumas} −${c.restas}`, cambio: true };
      }
      case "reemplazar_texto": {
        const previo = await leerArchivo(e.ruta, rama);
        if (!previo) return mal(`No existe ${e.ruta} en la rama. Para crearlo usá escribir_archivo.`);
        const r = aplicarReemplazo(previo.contenido, e.buscar, e.reemplazo);
        if (!r.ok) return mal(r.error);
        if (r.contenido === previo.contenido) return { ok: true, texto: "El reemplazo no cambia nada: no hice commit.", resumen: "sin cambios" };
        await escribirArchivo({ ruta: e.ruta, contenido: r.contenido, rama, mensaje: e.mensaje, shaPrevio: previo.sha });
        const c = contarCambios(diffUnificado(previo.contenido, r.contenido, 0));
        return { ok: true, texto: `Edité ${e.ruta} (+${c.sumas} −${c.restas}) en la rama ${rama}.`, resumen: `editado · +${c.sumas} −${c.restas}`, cambio: true };
      }
      case "ver_cambios": {
        const cmp = await comparar(RAMA_PRINCIPAL, rama);
        const archivos = normalizarArchivosComparacion(cmp.archivos);
        const lineas = archivos.map((a) => `${a.estado.padEnd(10)} ${a.ruta}${a.rutaAnterior ? ` (antes ${a.rutaAnterior})` : ""}  +${a.sumas} −${a.restas}`);
        const atras = cmp.atras > 0 ? `\nOjo: main avanzó ${cmp.atras} commits desde que salió esta rama.` : "";
        return { ok: true, texto: `${resumenCambios(archivos)}\n${lineas.join("\n")}${atras}`, resumen: resumenCambios(archivos) };
      }
      case "estado_verificacion": {
        const sha = await cabeza(rama);
        const v = await verificacionesDeCommit(sha);
        if (v.length === 0) return { ok: true, texto: `El commit ${sha.slice(0, 7)} todavía no tiene verificaciones (la vista previa de Vercel puede tardar un par de minutos).`, resumen: "sin verificaciones todavía" };
        const t = v.map((x) => `${x.estado === "ok" ? "OK" : x.estado === "falla" ? "FALLA" : x.estado === "en_curso" ? "EN CURSO" : "?"} · ${x.nombre}${x.detalle ? ` — ${x.detalle}` : ""}${x.url ? ` (${x.url})` : ""}`);
        const fallas = v.filter((x) => x.estado === "falla").length;
        const curso = v.filter((x) => x.estado === "en_curso").length;
        return { ok: true, texto: `Commit ${sha.slice(0, 7)}:\n${t.join("\n")}`, resumen: fallas ? `${fallas} con falla` : curso ? `${curso} en curso` : "todo OK" };
      }
    }
  } catch (err) {
    return mal((err as any)?.name === "ErrorGithub" || (err as any)?.name === "TimeoutError" ? mensajeErrorGithub(err) : `No pude completar la herramienta: ${(err as Error)?.message ?? "error"}`);
  }
}
