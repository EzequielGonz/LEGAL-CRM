import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MAX_CONSULTA_CENTRAL,
  VISTAS_CENTRAL,
  entornoDe,
  hashDeVista,
  leerConsultaCentral,
  pedidoCentral,
  vistaDeHash,
} from "@/lib/cerebro/central";
import { DESTINOS_BORRADOR, MARCA_BORRADOR, direccionDeBorrador, prepararBorrador, tomarBorrador } from "@/lib/cerebro/traspaso";
import { SLUGS_PERFIL } from "@/lib/marca";
import { irAlAncla, type VentanaAncla } from "@/lib/ancla";
import { cambioDeAncla } from "@/lib/paleta-busqueda";

// 19/12 · Rescate de la rama de Codex: el centro de trabajo de /perfiles, con los rubros separados.

test("centro: tres vistas con nombres simples y su dirección", () => {
  assert.deepEqual(Object.values(VISTAS_CENTRAL), ["Mi trabajo", "Con IA", "Empresa"]);
  assert.equal(vistaDeHash(""), "manual");
  assert.equal(vistaDeHash("#central"), "asistido");
  assert.equal(vistaDeHash("#empresa"), "empresa");
  assert.equal(vistaDeHash("#otra-cosa"), "manual");
  for (const v of Object.keys(VISTAS_CENTRAL) as (keyof typeof VISTAS_CENTRAL)[]) assert.equal(vistaDeHash(hashDeVista(v)), v);
});

test("centro: la actividad separa lo hecho a mano, lo pedido a la IA y los turnos de la empresa", () => {
  assert.equal(entornoDe("panel"), "manual");
  for (const p of ["jarvis", "chat_claude", "agente", "claude_code", "oficina"] as const) assert.equal(entornoDe(p), "asistido", p);
  assert.equal(entornoDe("empresa"), "empresa");
});

test("centro: sin un negocio no se busca (nunca «todos los negocios» mezclados)", () => {
  for (const perfil of [undefined, null, "", "todos", "general", "JURIDICO"]) {
    const r = leerConsultaCentral({ texto: "captación", perfil });
    assert.equal(r.ok, false, String(perfil));
    if (!r.ok) assert.match(r.error, /Elegí un negocio/);
  }
  assert.equal(leerConsultaCentral(null).ok, false);
  assert.equal(leerConsultaCentral("texto suelto").ok, false);
  for (const perfil of SLUGS_PERFIL) assert.deepEqual(leerConsultaCentral({ texto: "  captación  ", perfil }), { ok: true, texto: "captación", perfil });
  // Leer solo la actividad (sin texto) también vale, siempre con negocio.
  assert.deepEqual(leerConsultaCentral({ texto: "", perfil: "marketing" }), { ok: true, texto: "", perfil: "marketing" });
});

test("centro: la consulta tiene tope y no acepta claves ni datos personales", () => {
  assert.equal(leerConsultaCentral({ texto: "x".repeat(MAX_CONSULTA_CENTRAL + 1), perfil: "juridico" }).ok, false);
  assert.equal(leerConsultaCentral({ texto: 42, perfil: "juridico" }).ok, false);
  const conDato = leerConsultaCentral({ texto: "llamar al 11 5555 4444", perfil: "juridico" });
  assert.equal(conDato.ok, false);
  if (!conDato.ok) assert.match(conDato.error, /datos personales/);
  assert.equal(leerConsultaCentral({ texto: "persona@correo.com", perfil: "juridico" }).ok, false);
  assert.equal(leerConsultaCentral({ texto: "sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789", perfil: "juridico" }).ok, false);
});

test("centro: el pedido para seguir con otro nombra el negocio y tiene tope", () => {
  assert.equal(pedidoCentral("VITA", "  ¿Cómo se registra una captación?  "), "Negocio: VITA. ¿Cómo se registra una captación?");
  assert.ok(pedidoCentral("VITA", "x".repeat(5000)).length <= 960);
});

test("traspaso: Jarvis abre en el inicio del mismo negocio, nunca en el Jarvis de los cuatro perfiles", () => {
  assert.deepEqual([...DESTINOS_BORRADOR], ["Jarvis", "Claude", "Oficina"]);
  for (const perfil of SLUGS_PERFIL) {
    const jarvis = direccionDeBorrador("Jarvis", perfil);
    assert.equal(jarvis, `/hoy?perfil=${perfil}${MARCA_BORRADOR}`);
    assert.ok(!jarvis.startsWith("/asistente"));
  }
  assert.equal(direccionDeBorrador("Claude", "marketing"), "/claude#borrador-central");
  assert.equal(direccionDeBorrador("Oficina", "agencia_0km"), "/oficina#borrador-central");
});

test("traspaso: el borrador siempre lleva negocio, lo toma solo su destinatario, una vez y antes de vencer", (t) => {
  const mem = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: { setItem: (k: string, v: string) => mem.set(k, v), getItem: (k: string) => mem.get(k) ?? null, removeItem: (k: string) => mem.delete(k) },
  });
  const ubicacion = { hash: MARCA_BORRADOR };
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: ubicacion } });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "sessionStorage");
    Reflect.deleteProperty(globalThis, "window");
  });

  // Sin negocio, con un negocio inventado, vacío o con datos personales: no se prepara.
  assert.equal(prepararBorrador("Jarvis", { texto: "Revisar captaciones", perfil: null as never }), false);
  assert.equal(prepararBorrador("Jarvis", { texto: "Revisar captaciones", perfil: "todos" as never }), false);
  assert.equal(prepararBorrador("Jarvis", { texto: "   ", perfil: "juridico" }), false);
  assert.equal(prepararBorrador("Jarvis", { texto: "Escribile al 11 5555 4444", perfil: "juridico" }), false);
  assert.equal(mem.size, 0);

  const datos = { texto: "Revisar captaciones", perfil: "juridico" as const };
  assert.ok(prepararBorrador("Jarvis", datos));
  assert.equal(tomarBorrador("Oficina"), null, "otro destino no lo toma");
  assert.deepEqual(tomarBorrador("Jarvis"), datos);
  assert.equal(tomarBorrador("Jarvis"), null, "una sola vez");

  // Sin la marca en la dirección no se toma (abrir la pantalla a mano no pega un borrador viejo).
  assert.ok(prepararBorrador("Claude", datos));
  ubicacion.hash = "";
  assert.equal(tomarBorrador("Claude"), null);
  ubicacion.hash = MARCA_BORRADOR;
  assert.deepEqual(tomarBorrador("Claude"), datos);

  // Vencido (2 minutos): se descarta.
  assert.ok(prepararBorrador("Oficina", datos));
  const ahora = Date.now();
  t.mock.method(Date, "now", () => ahora + 150_000);
  assert.equal(tomarBorrador("Oficina"), null);

  // Un borrador guardado a mano sin negocio válido tampoco se toma.
  mem.set("central:borrador", JSON.stringify({ texto: "x", perfil: null, destino: "Claude", vence: ahora + 999_999 }));
  assert.equal(tomarBorrador("Claude"), null);
});

const fuente = (ruta: string) => readFileSync(ruta, "utf8");

test("ruta /api/cerebro/central: sesión primero, negocio obligatorio, solo lectura y sin modelos", () => {
  const src = fuente("src/app/api/cerebro/central/route.ts");
  const cuerpo = src.slice(src.indexOf("export async function POST"));
  assert.ok(cuerpo.indexOf("requireSession(request)") > -1);
  assert.ok(cuerpo.indexOf("requireSession(request)") < cuerpo.indexOf("request.json"), "la sesión se comprueba antes de leer el pedido");
  assert.match(src, /leerConsultaCentral\(/);
  assert.match(src, /referenciasMapa\(indice\.entradas, texto, perfil\)/);
  assert.match(src, /preguntarAlCerebro\(texto, \d, rubroId\)/);
  assert.match(src, /leerBitacora\(\d+, perfil\)/);
  assert.match(src, /private, no-store/);
  assert.doesNotMatch(src, /export async function (GET|PUT|PATCH|DELETE)/);
  assert.doesNotMatch(src, /openai|anthropic|gemini|@\/lib\/claude\/|\.insert\(|\.update\(|\.delete\(/i);
});

test("centro de trabajo: sin «todos los negocios», sin modo vista previa y sin envíos automáticos", () => {
  const src = fuente("src/components/perfiles/centro-trabajo.tsx");
  assert.doesNotMatch(src, /Todos los negocios|Todo el panel/);
  assert.doesNotMatch(src, /beta|esPreviewPanel|acceso\/preview/);
  assert.match(src, /Elegí un negocio/);
  assert.match(src, /prepararBorrador\(/);
  // Solo lee: el único fetch es la búsqueda; nada llama a Claude, Jarvis ni la Oficina directo.
  assert.equal((src.match(/fetch\(/g) ?? []).length, 1);
  assert.match(src, /fetch\("\/api\/cerebro\/central"/);
  const page = fuente("src/app/perfiles/page.tsx");
  assert.match(page, /<CentroTrabajo/);
  assert.doesNotMatch(page, /esPreviewPanel|beta=/);
});

test("los destinos del borrador solo completan la caja: no envían nada solos", () => {
  const jarvis = fuente("src/components/jarvis/jarvis.tsx");
  assert.match(jarvis, /tomarBorrador\("Jarvis"\)/);
  assert.match(jarvis, /b\.perfil === slug/, "Jarvis solo toma el borrador de su propio negocio");
  const efecto = (src: string, destino: string) => {
    const i = src.indexOf(`tomarBorrador("${destino}")`);
    assert.ok(i > -1, destino);
    return src.slice(i, src.indexOf("}, [", i));
  };
  const claude = efecto(fuente("src/components/claude/chat-claude.tsx"), "Claude");
  assert.match(claude, /setPerfil\(borrador\.perfil\)/);
  assert.match(claude, /setTexto\(borrador\.texto\)/);
  assert.doesNotMatch(claude, /ejecutar\(|enviar\(|fetch\(/);
  const oficina = efecto(fuente("src/components/cerebro/oficina.tsx"), "Oficina");
  assert.match(oficina, /opcion: borrador\.perfil/);
  assert.doesNotMatch(oficina, /dejarTarea\(|fetch\(|requestSubmit|submit\(/);
  // El Jarvis de los cuatro perfiles no toma borradores del centro (mezclaría los negocios).
  assert.doesNotMatch(fuente("src/components/asistente/chat-asistente-general.tsx"), /tomarBorrador/);
});

// 19/12 (revisión): la paleta lleva a /perfiles#central estando ya en /perfiles. router.push no avisaba
// «hashchange» y la vista quedaba en «Mi trabajo». Ventana falsa: anota cada paso, en orden.
function ventanaFalsa(inicial: string, ids: string[]) {
  const pasos: string[] = [];
  const eventos = new EventTarget();
  let url = new URL(inicial);
  class AvisoAncla extends Event {
    oldURL: string;
    newURL: string;
    constructor(tipo: string, datos: { oldURL: string; newURL: string }) {
      super(tipo);
      this.oldURL = datos.oldURL;
      this.newURL = datos.newURL;
    }
  }
  const w = {
    location: {
      get href() {
        return url.href;
      },
      get hash() {
        return url.hash;
      },
    },
    history: {
      pushState(estado: unknown, _titulo: string, direccion: string) {
        pasos.push(`push ${JSON.stringify(estado)} ${direccion}`);
        url = new URL(direccion, url);
      },
    },
    document: { getElementById: (id: string) => (ids.includes(id) ? { scrollIntoView: () => pasos.push(`ir a #${id}`) } : null) },
    scrollTo: (o: { top: number }) => pasos.push(`arriba ${o.top}`),
    dispatchEvent: (e: Event) => {
      pasos.push(`aviso ${e.type}`);
      return eventos.dispatchEvent(e);
    },
    HashChangeEvent: AvisoAncla,
  };
  return { w: w as unknown as VentanaAncla, pasos, eventos, url: () => url.href };
}

test("centro: desde la paleta, ya en /perfiles, «Centro de trabajo» abre «Con IA» y «Cambiar de perfil» vuelve a «Mi trabajo»", () => {
  const { w, pasos, eventos, url } = ventanaFalsa("https://panel.example/perfiles", ["central"]);
  // Como el centro de trabajo: la vista sale del ancla al montar y en cada aviso.
  let vista = vistaDeHash(w.location.hash);
  const avisos: { oldURL: string; newURL: string }[] = [];
  eventos.addEventListener("hashchange", (e) => {
    vista = vistaDeHash(w.location.hash);
    const { oldURL, newURL } = e as unknown as { oldURL: string; newURL: string };
    avisos.push({ oldURL, newURL });
  });
  assert.equal(vista, "manual");

  const ida = cambioDeAncla("/perfiles#central", url());
  assert.equal(ida, "/perfiles#central");
  irAlAncla(ida!, w);
  assert.equal(vista, "asistido");
  // Como el navegador: la dirección (con estado nulo, para que Next la adopte), la vista al ancla y el aviso.
  assert.deepEqual(pasos, ["push null /perfiles#central", "ir a #central", "aviso hashchange"]);
  assert.deepEqual(avisos, [{ oldURL: "https://panel.example/perfiles", newURL: "https://panel.example/perfiles#central" }]);

  pasos.length = 0;
  const vuelta = cambioDeAncla("/perfiles", url());
  assert.equal(vuelta, "/perfiles");
  irAlAncla(vuelta!, w);
  assert.equal(vista, "manual");
  assert.deepEqual(pasos, ["push null /perfiles", "arriba 0", "aviso hashchange"]);
  assert.equal(url(), "https://panel.example/perfiles");
});

test("centro: un ancla mal escrita o que no está en la página no rompe el salto y avisa igual", () => {
  const { w, pasos } = ventanaFalsa("https://panel.example/perfiles", ["central"]);
  irAlAncla("/perfiles#%E0%A4%A", w);
  irAlAncla("/perfiles#empresa", w);
  assert.deepEqual(pasos, ["push null /perfiles#%E0%A4%A", "aviso hashchange", "push null /perfiles#empresa", "aviso hashchange"]);
});

test("centro y paleta: la vista sigue a la dirección (avisos del navegador y de la paleta, y Next al día)", () => {
  const centro = fuente("src/components/perfiles/centro-trabajo.tsx");
  assert.match(centro, /addEventListener\("hashchange", alNavegar\)/);
  assert.match(centro, /addEventListener\("popstate", alNavegar\)/);
  assert.match(centro, /removeEventListener\("popstate", alNavegar\)/);
  // Con el estado de Next, Next tomaba el cambio por propio y después volvía a escribir la dirección sin el ancla.
  assert.match(centro, /history\.replaceState\(null, "", /);
  assert.doesNotMatch(centro, /replaceState\(history\.state/);
  const paleta = fuente("src/components/ayuda/paleta-busqueda.tsx");
  assert.match(paleta, /const ancla = cambioDeAncla\(r\.href, window\.location\.href\);\s*if \(ancla !== null\) irAlAncla\(ancla\);\s*else router\.push\(r\.href\);/);
});

test("ruta /api/cerebro/central: si la memoria falla, avisa en pantalla y deja la causa en el registro", () => {
  const src = fuente("src/app/api/cerebro/central/route.ts");
  assert.doesNotMatch(src, /preguntarAlCerebro\([^)]*\)\.catch\(\(\) => null\)/, "el error no se cambia por null sin registrarlo");
  const captura = src.slice(src.indexOf("preguntarAlCerebro(texto"), src.indexOf("return null;"));
  assert.match(captura, /console\.error\(`\[cerebro\/central\] No se pudo consultar la memoria/);
  // Solo el error: lo buscado (que puede traer datos de alguien) no va al registro.
  assert.doesNotMatch(captura.slice(captura.indexOf("console.error")), /texto/);
  assert.match(src, /No se pudo consultar la memoria\./);
});
