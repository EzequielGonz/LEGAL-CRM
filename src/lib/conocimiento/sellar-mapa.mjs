/**
 * Regenera el mapa del código con Graphify (sin IA y sin costo) y lo sella:
 *   node src/lib/conocimiento/sellar-mapa.mjs      (desde la raíz; después, npm run mapa:indice)
 */
import { execFileSync } from "node:child_process";
import { regenerarYSellar } from "./huella-codigo.mjs";

let commit = null;
try {
  commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
} catch {
  // sin git, el sello lleva solo la huella
}
const r = regenerarYSellar(process.cwd(), commit, (carpeta) => void execFileSync("graphify", ["update", "."], { cwd: carpeta, stdio: "inherit" }));
console.log(r.ok ? `Mapa regenerado y sellado: ${r.huella.slice(0, 12)}` : r.error);
if (!r.ok) process.exitCode = 1;
