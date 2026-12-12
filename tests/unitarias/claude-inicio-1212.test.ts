/**
 * 12/12 · /claude: inicio, pestañas, barra izquierda y cuentas (cerebro/diseno-claude-inicio.md). Reglas puras y guardas de forma.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { armarCuenta, armarCuentas, armarSeguir, ATAJOS_INICIO, disponibilidad, fechaLarga, haceCuanto, PROYECTOS_CLAUDE } from "../../src/lib/claude/inicio";
import { RUBRO_IDS } from "../../src/lib/rubros";

const leer = (p: string) => readFileSync(p, "utf8");

test("fecha larga en castellano: «Sábado, 12 de diciembre»", () => {
  assert.equal(fechaLarga(new Date(2026, 11, 12, 10)), "Sábado, 12 de diciembre");
  assert.equal(fechaLarga(new Date(2026, 0, 1, 10)), "Jueves, 1 de enero");
});

test("disponibilidad: lista, con el agente sin preparar, bloqueada y cargando", () => {
  assert.deepEqual(disponibilidad({ cargando: false, trabaja: "agente", bloqueado: false }), { nivel: "ok", texto: "Claude está disponible." });
  const a = disponibilidad({ cargando: false, trabaja: "chat", motivoAgente: "Falta prepararlo una sola vez", bloqueado: false });
  assert.equal(a.nivel, "aviso");
  assert.match(a.texto, /disponible para charlar/);
  assert.match(a.texto, /falta prepararlo una sola vez\.$/);
  const n = disponibilidad({ cargando: false, trabaja: "chat", bloqueado: true, motivoBloqueo: "Falta la clave de Claude en Vercel" });
  assert.equal(n.nivel, "no");
  assert.match(n.texto, /no está disponible: falta la clave/);
  assert.equal(disponibilidad({ cargando: true, trabaja: "chat", bloqueado: false }).nivel, "aviso");
});

test("atajos: cuatro, tres cargan un pedido y «Nuevo chat» no", () => {
  assert.deepEqual(ATAJOS_INICIO.map((a) => a.etiqueta), ["Qué pasó hoy", "Qué falta", "Seguí la última tarea", "Nuevo chat"]);
  assert.equal(ATAJOS_INICIO.filter((a) => a.texto === null).length, 1);
  assert.equal(ATAJOS_INICIO[3].texto, null);
});

test("proyectos: los cuatro perfiles con su panel y «General del panel»", () => {
  assert.equal(PROYECTOS_CLAUDE.length, 5);
  assert.deepEqual(PROYECTOS_CLAUDE.filter((p) => p.slug).map((p) => p.href).sort(), ["/panel/agencia_0km", "/panel/coberturas_medicas", "/panel/juridico", "/panel/marketing"]);
  assert.equal(PROYECTOS_CLAUDE[4].href, "/perfiles");
});

test("«Seguí donde lo dejaste»: junta bitácora, chats y sesiones, lo más nuevo primero, con perfil y tope", () => {
  const items = armarSeguir({
    bitacora: [
      { pieza: "oficina", rubro_id: RUBRO_IDS.juridico, que_hizo: "Cerró la tarea del cartel.\n\nSin tocar nada más.", pendiente: "Revisar el texto", referencia: null, created_at: "2026-12-12T10:00:00Z" },
      { pieza: "jarvis", rubro_id: null, que_hizo: "Resumió la semana", pendiente: null, referencia: null, created_at: "2026-12-11T08:00:00Z" },
    ],
    chats: [{ id: "c1", titulo: "Plan de campañas", updated_at: "2026-12-12T12:00:00Z" }],
    sesiones: [{ id: "s1", titulo: "Rediseño de /claude", updated_at: "2026-12-12T11:00:00Z" }],
  });
  assert.deepEqual(items.map((i) => i.clave), ["chat:c1", "agente:s1", "cerebro:2026-12-12T10:00:00Z:oficina", "cerebro:2026-12-11T08:00:00Z:jarvis"]);
  const cer = items[2];
  assert.equal(cer.titulo, "La Oficina");
  assert.equal(cer.perfil, "Civil y Penal");
  assert.equal(cer.resumen, "Cerró la tarea del cartel. Sin tocar nada más.");
  assert.match(cer.pedido ?? "", /Quedó pendiente: Revisar el texto/);
  assert.equal(items[3].perfil, "General");
  assert.equal(armarSeguir({ bitacora: [], chats: Array.from({ length: 20 }, (_, i) => ({ id: String(i), titulo: "x", updated_at: "2026-12-12T00:00:00Z" })), sesiones: [] }).length, 6);
  assert.equal(armarSeguir({ bitacora: [], chats: [], sesiones: [] }).length, 0);
});

test("hace cuánto: recién, minutos, horas, ayer y fecha", () => {
  const ahora = new Date(2026, 11, 12, 15, 0, 0);
  assert.equal(haceCuanto(new Date(2026, 11, 12, 14, 59, 40).toISOString(), ahora), "recién");
  assert.equal(haceCuanto(new Date(2026, 11, 12, 14, 30, 0).toISOString(), ahora), "hace 30 min");
  assert.equal(haceCuanto(new Date(2026, 11, 12, 11, 0, 0).toISOString(), ahora), "hace 4 h");
  assert.equal(haceCuanto(new Date(2026, 11, 11, 9, 0, 0).toISOString(), ahora), "ayer");
  assert.equal(haceCuanto(new Date(2026, 11, 8, 9, 0, 0).toISOString(), ahora), "el 8/12");
  assert.equal(haceCuanto("no es fecha", ahora), "");
});

test("cuentas: la barra pasa a aviso desde el 80 %, a tope desde el 100 % y nunca se pasa del ancho", () => {
  assert.equal(armarCuenta({ clave: "gemini", nombre: "Gemini", usadoUsd: 10, topeUsd: 30 }).nivel, "libre");
  assert.equal(armarCuenta({ clave: "gemini", nombre: "Gemini", usadoUsd: 24, topeUsd: 30 }).nivel, "aviso");
  const tope = armarCuenta({ clave: "claude", nombre: "Claude", usadoUsd: 130, topeUsd: 100 });
  assert.equal(tope.nivel, "tope");
  assert.equal(tope.ancho, 100);
  assert.equal(tope.porcentaje, 130);
  const sin = armarCuenta({ clave: "claude", nombre: "Claude", usadoUsd: null, topeUsd: 100 });
  assert.equal(sin.nivel, "sin_dato");
  assert.equal(sin.usadoUsd, null);
});

test("cuentas: Claude contra USD 100, Gemini contra USD 30 y la Oficina con sus dos topes; lo que no se midió sale «sin dato»", () => {
  const c = armarCuentas({ claude: { mesUsd: 12.345, mensualUsd: 100, medido: true }, gemini: { mesUsd: 6, mensualUsd: 30 }, oficina: { gemini: { mesUsd: 1, mensualUsd: 5 }, claude: { mesUsd: 3.5, mensualUsd: 30 } } });
  assert.deepEqual(c.map((x) => x.clave), ["claude", "gemini", "oficina"]);
  assert.equal(c[0].usadoUsd, 12.35);
  assert.equal(c[0].topeUsd, 100);
  assert.equal(c[1].topeUsd, 30);
  assert.equal(c[2].topeUsd, 35);
  assert.equal(c[2].usadoUsd, 4.5);
  assert.match(c[2].nota, /Gemini 1 de 5 · Claude 3,5 de 30/);
  const vacio = armarCuentas({ claude: { mesUsd: 0, mensualUsd: 100, medido: false }, gemini: null, oficina: null });
  assert.deepEqual(vacio.map((x) => x.nivel), ["sin_dato", "sin_dato", "sin_dato"]);
});

test("la pantalla: pestañas, barra izquierda, inicio y una sola caja; el agente no duplica la caja", () => {
  const chat = leer("src/components/claude/chat-claude.tsx");
  assert.match(chat, /<PestanasClaude /);
  assert.match(chat, /<MenuLateral /);
  assert.match(chat, /<ProyectosLateral \/>/);
  assert.match(chat, /\/api\/claude\/seguir/);
  assert.equal((chat.match(/className="cl-caja"/g) ?? []).length, 1, "una sola caja en la charla");
  const ag = leer("src/components/claude/agente/agente-claude.tsx");
  assert.match(ag, /despuesCaja\?: /);
  assert.match(ag, /alEstado\?: /);
  const css = leer("src/app/claude/inicio.css");
  // Movimiento: solo tokens --mv-*, sin tiempos sueltos ni animación de layout.
  const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(sinComentarios, /transition:\s*all/);
  for (const linea of sinComentarios.split("\n").filter((l) => /^\s*(?:animation|transition)(?:-duration)?\s*:/.test(l))) {
    assert.ok(!/(?<![\w-])\d+(?:\.\d+)?m?s\b/.test(linea) || /var\(--mv-/.test(linea), `tiempo suelto: ${linea.trim()}`);
  }
  for (const k of sinComentarios.matchAll(/@keyframes\s+[\w-]+\s*\{([\s\S]*?\})\s*\}/g)) {
    assert.doesNotMatch(k[1], /\b(?:width|height|top|left|right|bottom|margin|padding)\s*:/, "ningún keyframe mueve el layout");
  }
  assert.match(sinComentarios, /@media \(prefers-reduced-motion: no-preference\)/);
});
