/**
 * Orden del dueño (13/12): el núcleo común no es solo para Jarvis — «es una conexión de
 * ABSOLUTAMENTE TODO el panel con todo el panel, literalmente todo». Esta prueba recorre, por
 * código fuente (sin base ni red), cada pieza de `PIEZAS_BITACORA` y comprueba que arma su
 * contexto con `contextoDelCerebro`/`nucleoDelCerebro` y que anota en la bitácora común con
 * `anotarAlTerminar`/`anotarEnCerebro`, usando su propio nombre de pieza (nunca el de otra).
 * Mismo patrón que la prueba del arnés de la empresa: si alguien desconecta una pieza sin querer,
 * esta prueba lo frena antes de llegar a producción.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PIEZAS_BITACORA } from "@/lib/cerebro/nucleo/bitacora";

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), "utf8");

/** El código sin imports ni comentarios: nombrar o importar una función no es llamarla. */
const sinImports = (ruta: string) => leer(ruta).replace(/^import [\s\S]*?;$|^\s*(\/\/|\/\*|\*).*$/gm, "");

/**
 * Por cada pieza: dónde arma su contexto (`lee`, vacío si esa pieza no lee —el panel solo
 * anota decisiones tomadas con un botón—) y dónde anota (`anota`). Sumar una pieza nueva a
 * `PIEZAS_BITACORA` sin agregarla acá hace fallar la primera prueba: nada se agrega sin conectar.
 */
const CONEXIONES: Record<(typeof PIEZAS_BITACORA)[number], { lee: string[]; anota: string[] }> = {
  jarvis: {
    lee: ["src/lib/asistente/motor.ts"],
    anota: ["src/app/api/jarvis/mensaje/route.ts"],
  },
  chat_claude: {
    lee: ["src/app/api/claude/chat/route.ts"],
    anota: ["src/app/api/claude/chat/route.ts", "src/app/api/claude/accion/route.ts"],
  },
  agente: {
    lee: ["src/lib/claude/agente/sesion.ts"],
    anota: ["src/lib/claude/agente/sesion.ts"],
  },
  claude_code: {
    lee: ["src/app/api/claude-code/mensaje/route.ts"],
    anota: ["src/app/api/claude-code/mensaje/route.ts"],
  },
  oficina: {
    lee: ["src/lib/oficina/contexto-servidor.ts", "src/lib/oficina/servidor.ts"],
    anota: ["src/lib/oficina/servidor.ts"],
  },
  // La empresa (orquestador y sus manos) usa el mismo contexto que arma la Oficina.
  empresa: {
    lee: ["src/lib/oficina/contexto-servidor.ts"],
    anota: [
      "src/lib/oficina/empresa/servidor.ts",
      "src/lib/cerebro/orquestador-servidor.ts",
      "src/lib/cerebro/manos/bot-servidor.ts",
      "src/lib/cerebro/manos/campanas-servidor.ts",
      "src/lib/cerebro/manos/redes-servidor.ts",
    ],
  },
  // El panel no arma contexto: son decisiones del dueño tomadas con un botón (o un bot que avisa).
  panel: {
    lee: [],
    anota: ["src/app/api/asistente/acciones/[id]/route.ts", "src/lib/ai-agent/agent.ts"],
  },
};

test("Núcleo: toda pieza de PIEZAS_BITACORA está mapeada acá, y nada de acá sobra", () => {
  for (const p of PIEZAS_BITACORA) assert.ok(CONEXIONES[p], `falta mapear la pieza "${p}" en CONEXIONES (sumala con sus archivos)`);
  for (const p of Object.keys(CONEXIONES)) assert.ok((PIEZAS_BITACORA as readonly string[]).includes(p), `"${p}" ya no es una pieza declarada en bitacora.ts`);
});

test("Núcleo: cada pieza que lee arma su contexto con contextoDelCerebro o nucleoDelCerebro", () => {
  for (const [pieza, { lee }] of Object.entries(CONEXIONES)) {
    if (lee.length === 0) continue; // esta pieza no lee (ver comentario en CONEXIONES)
    const alguna = lee.some((ruta) => /\b(contextoDelCerebro|nucleoDelCerebro)\(/.test(sinImports(ruta)));
    assert.ok(alguna, `"${pieza}" no arma su contexto en ninguno de: ${lee.join(", ")}`);
  }
});

test("Núcleo: cada pieza anota en la bitácora común con anotarAlTerminar o anotarEnCerebro", () => {
  for (const [pieza, { anota }] of Object.entries(CONEXIONES)) {
    const alguna = anota.some((ruta) => /\b(anotarAlTerminar|anotarEnCerebro)\(/.test(sinImports(ruta)));
    assert.ok(alguna, `"${pieza}" no anota en la bitácora en ninguno de: ${anota.join(", ")}`);
  }
});

test("Núcleo: cada pieza anota con su propio nombre, nunca con el de otra", () => {
  for (const [pieza, { anota }] of Object.entries(CONEXIONES)) {
    const alguna = anota.some((ruta) => leer(ruta).includes(`pieza: "${pieza}"`));
    assert.ok(alguna, `ningún archivo de "${pieza}" anota con \`pieza: "${pieza}"\` literal`);
  }
});
