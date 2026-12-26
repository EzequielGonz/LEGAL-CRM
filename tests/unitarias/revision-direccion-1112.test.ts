/**
 * 11/12 (Dirección): bloqueantes de la revisión de integración que no son de seguridad.
 * Recordatorios sin 0680, aprobar dispara la Oficina, Salud sin nombres, sin pasteles en claro,
 * foco e interruptor en claro, tutorial desde «Más» y modo sincronizado.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { esTablaFaltante } from "../../src/lib/base/falta-tabla";
import { RUTA_OFICINA, textoTrasAprobar } from "../../src/lib/jarvis/pedido-codigo";
import { accionesDePaleta } from "../../src/lib/paleta-busqueda";
import { seccionCss } from "./apoyo-hoja-panel";

const leer = (p: string) => readFileSync(p, "utf8");

test("recordatorios: la tabla faltante se reconoce (42P01, PGRST205 o el mensaje)", () => {
  assert.equal(esTablaFaltante({ code: "42P01" }), true);
  assert.equal(esTablaFaltante({ code: "PGRST205", message: "x" }), true);
  assert.equal(esTablaFaltante({ message: 'relation "public.recordatorios" does not exist' }), true);
  assert.equal(esTablaFaltante({ message: "Could not find the table 'public.recordatorios' in the schema cache" }), true);
  assert.equal(esTablaFaltante({ code: "23505", message: "duplicate key" }), false);
  assert.equal(esTablaFaltante(null), false);
});

test("recordatorios: Hoy dice que falta un cambio en la base y no culpa a las cifras", () => {
  const bento = leer("src/components/inicio/hoy-bento.tsx");
  assert.match(bento, /recordatoriosSinMigracion/);
  // 12/12: sin el número interno de la migración en pantalla (texto para el dueño, no para el equipo).
  // 20/12 (ola 2): el aviso ya no habla de la base; dice qué hacer (avisar al equipo técnico) y que nada se perdió.
  assert.match(bento, /no se pueden mostrar ahora\. Avisá al equipo técnico/);
  const servidor = leer("src/lib/recordatorios/servidor.ts");
  assert.match(servidor, /esTablaFaltante\(/);
  assert.match(servidor, /Falta aplicar la migración 0680/);
  // La ficha (y el chat) solo muestran «Anotar recordatorio» si la tabla existe.
  const ficha = leer("src/components/ficha/ficha-section.tsx");
  assert.match(ficha, /tablaRecordatoriosLista\(\)/);
  assert.match(ficha, /recordatoriosListos \? <AnotarRecordatorio/);
});

test("bandeja: aprobar un pedido de código intenta arrancar la Oficina y lo dice claro", () => {
  assert.match(textoTrasAprobar("sin_disparador").texto, /Arrancar ahora/);
  assert.equal(textoTrasAprobar("sin_disparador").arrancoSolo, false);
  assert.equal(textoTrasAprobar(undefined).arrancoSolo, false);
  assert.equal(textoTrasAprobar("disparado").arrancoSolo, true);
  assert.equal(RUTA_OFICINA, "/oficina");
  const ruta = leer("src/app/api/bandeja-claude/[id]/route.ts");
  assert.match(ruta, /disparoConectado\(\)/);
  assert.match(ruta, /disparar\(/);
  assert.match(ruta, /puedeArrancar\(/);
  const tarjeta = leer("src/components/bandeja/propuesta-codigo.tsx");
  assert.match(tarjeta, /RUTA_OFICINA/);
  assert.match(tarjeta, /href=\{RUTA_OFICINA\}/, "el enlace a la Oficina, no solo el import");
  assert.doesNotMatch(tarjeta, /pasó a la cola de la Oficina/);
});

test("salud: la alerta de IA no lee ni muestra nombres de prospectos", () => {
  const index = leer("src/lib/salud/index.ts").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(index, /full_name/);
  const reglas = leer("src/lib/salud/reglas.ts").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(reglas, /ultimo\.nombre|u\.nombre/);
});

test("modo claro: sin cajas pastel en la Bandeja y el retoque las tapa en todo el panel", () => {
  const bandeja = leer("src/components/bandeja/bandeja-claude.tsx");
  assert.doesNotMatch(bandeja, /\bbg-(violet|amber|purple|pink|rose|yellow)-50\b/);
  const retoque = seccionCss("retoque");
  assert.match(retoque, /html\[data-modo="claro"\] :is\(\.bg-violet-50/);
  assert.match(retoque, /html\[data-modo="claro"\] :is\(\.bg-amber-50/);
});

test("ayuda en claro: foco visible y el interruptor muestra prendido o apagado", () => {
  const css = leer("src/components/ayuda/ayuda.css");
  assert.match(css, /html\[data-modo="claro"\][^{]*:focus-visible[^{]*\{[^}]*outline-color:\s*#7a5c22/);
  assert.match(css, /html\[data-modo="claro"\] \.ayuda-interruptor\[data-prendido="1"\]\s*\{[^}]*background:\s*#7a5c22/);
  // Sin comentarios: el de cabecera ya nombra «Prendido», «Apagado» y `alPrender`.
  const interruptor = leer("src/components/ayuda/interruptor-tutorial.tsx").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
  assert.match(interruptor, /Prendido/);
  assert.match(interruptor, /Apagado/);
  assert.match(interruptor, /alPrender/);
  assert.match(interruptor, /\(alPrender \?\? verRecorrido\)\(\)/, "al prender llama a `alPrender` si lo recibe");
});

test("«Más»: prender el tutorial cierra la hoja antes de arrancar el recorrido", () => {
  const mas = leer("src/components/menu-mas.tsx");
  assert.match(mas, /alPrender=\{\(\) => \{\s*alCerrar\(\);\s*window\.setTimeout\(verRecorrido, 0\);/);
});

test("modo: la paleta avisa el cambio y el botón del menú lo escucha; el título dice a qué modo pasa", () => {
  const selector = leer("src/components/ui/selector-modo.tsx");
  assert.match(selector, /panel:modo/);
  assert.match(selector, /dispatchEvent\(/);
  assert.match(selector, /addEventListener\("storage"/);
  const titulo = (m: "oscuro" | "claro") => accionesDePaleta(null, false, m).find((a) => a.id === "accion:modo")?.titulo;
  assert.equal(titulo("oscuro"), "Pasar a modo claro");
  assert.equal(titulo("claro"), "Pasar a modo oscuro");
});

test("búsqueda: la opción activa sigue marcada cuando llegan resultados del servidor", async () => {
  const { indiceActivo } = await import("../../src/lib/paleta-busqueda");
  const antes = [{ id: "pantalla:a" }, { id: "pantalla:b" }, { id: "pantalla:c" }];
  assert.equal(indiceActivo(antes, "pantalla:c"), 2);
  // Llegan contactos arriba: la marcada sigue siendo «c», ahora en la posición 4.
  const despues = [{ id: "contacto:1" }, { id: "contacto:2" }, ...antes];
  assert.equal(indiceActivo(despues, "pantalla:c"), 4);
  assert.equal(indiceActivo(despues, null), 0);
  assert.equal(indiceActivo(despues, "ya-no-esta"), 0);
  assert.equal(indiceActivo([], "x"), -1);
});

test("búsqueda en el celular: «Cerrar» en vez de «Esc», sin ayuda de teclas, y el error se anuncia", () => {
  const comp = readFileSync("src/components/ayuda/paleta-busqueda.tsx", "utf8");
  assert.match(comp, /aria-label="Cerrar la búsqueda"/);
  assert.match(comp, /role="alert"[\s\S]{0,80}No pude buscar contactos/);
  assert.match(comp, /indiceActivo\(lista, activoId\)/);
  const css = readFileSync("src/components/ayuda/ayuda.css", "utf8");
  assert.match(css, /@media \(pointer: coarse\)[\s\S]*\.paleta-pie-teclas \{ display: none; \}/);
});

test("tutorial con teclado: Escape global, F6 vuelve a la tarjeta, el paso se anuncia y el hash se relee", () => {
  const comp = readFileSync("src/components/ayuda/recorrido-tutorial.tsx", "utf8");
  assert.match(comp, /aria-describedby="tutorial-progreso tutorial-texto"/);
  assert.match(comp, /id="tutorial-progreso"/);
  assert.match(comp, /window\.addEventListener\("keydown", alTeclear\)/);
  assert.match(comp, /e\.key === "F6"/);
  assert.match(comp, /role="status" aria-live="polite"/);
  assert.match(comp, /const empezar = useCallback\(\(\) => \{[\s\S]{0,200}setHash\(window\.location\.hash\)/);
});

test("dentro de un perfil hay un botón visible para ver el recorrido, y el atajo dice ⌘K en Mac", () => {
  const enc = readFileSync("src/components/perfiles/encabezado-panel.tsx", "utf8");
  assert.match(enc, /onClick=\{verRecorrido\}[\s\S]{0,700}Ver cómo se usa/);
  assert.match(enc, /useTextoAtajoBuscar\(\)/);
  const ev = readFileSync("src/components/ayuda/eventos.ts", "utf8");
  assert.match(ev, /"⌘K"/);
  const global = readFileSync("src/components/ayuda/ayuda-global.tsx", "utf8");
  assert.doesNotMatch(global, /<kbd>Ctrl K<\/kbd>/);
});
