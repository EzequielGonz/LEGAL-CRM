import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cifrasDeEspera, personasQueEsperan, soloPidieronPersona, type EntradaEspera } from "../../src/lib/cifras";
import { ATENCION_PIDEN_PERSONA, avisoPidenPersona, enlaceChatsPidenPersona } from "../../src/lib/hoy/piden-persona";
import { VISTAS_DE_LA_LISTA_UNICA, esVistaDeLaListaUnica } from "../../src/lib/inbox/vista-inicial";
import { leerDireccion } from "../../src/lib/chats/direccion";
import { pedidoDe } from "../../src/components/chats/estado";
import { seccionCss } from "./apoyo-hoja-panel";

// 19/12 · prioridad 5 de la auditoría del 16/12: en Hoy, un aviso destacado con cuántas personas pidieron hablar
// con alguien del equipo, que abre Chats filtrado en esas mismas personas. Datos inventados, sin personas reales.

const e = (contactId: string, conversationId: string | null, desde = "2026-12-18T10:00:00Z"): EntradaEspera => ({ contactId, conversationId, nombre: null, desde });

const lista = personasQueEsperan({
  escribieron: [e("c1", "v1"), e("c2", "v2")],
  pidieron: [e("c2", "v2"), e("c3", "v3"), e("c4", null)],
});

test("piden persona: la lista y la cifra salen de la misma definición (sin repetir a nadie)", () => {
  const piden = soloPidieronPersona(lista)!;
  assert.deepEqual(piden.map((p) => p.clave).sort(), ["c:c2", "c:c3", "c:c4"]);
  assert.equal(cifrasDeEspera(lista).pidieronPersona, piden.length);
  // Siguen dentro de «Responder a N»: el aviso destaca una parte, no suma gente.
  assert.ok(piden.length <= (cifrasDeEspera(lista).esperanRespuesta ?? 0));
  assert.equal(soloPidieronPersona(null), null);
});

test("piden persona: el aviso aparece solo con gente esperando y nunca convierte «no se pudo leer» en cero", () => {
  assert.equal(avisoPidenPersona({ pidieron: 0, slug: "juridico" }), null);
  assert.equal(avisoPidenPersona({ pidieron: null, slug: "juridico" }), null);
  const vita = avisoPidenPersona({ pidieron: 18, slug: "juridico" })!;
  assert.equal(vita.titulo, "Piden hablar con alguien");
  assert.equal(vita.cifra, 18);
  assert.equal(vita.detalle, "18 personas pidieron hablar con alguien del equipo y nadie les contestó todavía.");
  assert.equal(vita.boton, "Ver en Chats");
  const una = avisoPidenPersona({ pidieron: 1, slug: "coberturas_medicas" })!;
  assert.equal(una.detalle, "Una persona pidió hablar con alguien del equipo y nadie le contestó todavía.");
  for (const t of [vita.titulo, vita.detalle, vita.boton, una.detalle]) assert.ok(!/lead|handoff|bot|ia\b|requiere_humano|cola/i.test(t), `sin jerga: ${t}`);
});

test("piden persona: el enlace abre los Chats del mismo rubro, filtrados en esa vista", () => {
  assert.equal(ATENCION_PIDEN_PERSONA, "piden_persona");
  assert.equal(enlaceChatsPidenPersona("juridico"), "/inbox?atencion=piden_persona");
  assert.equal(enlaceChatsPidenPersona("coberturas_medicas"), "/panel/coberturas_medicas/chats?atencion=piden_persona");
  assert.equal(enlaceChatsPidenPersona("agencia_0km"), "/panel/agencia_0km/chats?atencion=piden_persona");
  assert.equal(avisoPidenPersona({ pidieron: 7, slug: "coberturas_medicas" })!.href, "/panel/coberturas_medicas/chats?atencion=piden_persona");
});

test("piden persona: Chats arma esa vista con la lista única, no con la etiqueta de la oportunidad", () => {
  assert.ok((VISTAS_DE_LA_LISTA_UNICA as readonly string[]).includes(ATENCION_PIDEN_PERSONA));
  assert.ok(esVistaDeLaListaUnica("esperan"));
  assert.ok(esVistaDeLaListaUnica("piden_persona"));
  assert.ok(!esVistaDeLaListaUnica("requiere_humano"));
  assert.ok(!esVistaDeLaListaUnica(null));

  const api = readFileSync("src/app/api/inbox/route.ts", "utf8");
  assert.match(api, /requireSession\(request\)/);
  assert.match(api, /esVistaDeLaListaUnica\(atencion\)/);
  assert.match(api, /soloPidieronPersona\(/);
  // La lectura es la del rubro del perfil activo (rubros separados).
  assert.match(api, /leerQuienesEsperan\(rubroId, areasPerfil\)/);

  // 25/12: en pantalla son una parte de Prioritarios. El enlace de Hoy pide solo a esas personas, en su negocio.
  const direccion = leerDireccion(new URLSearchParams(enlaceChatsPidenPersona("coberturas_medicas").split("?")[1]));
  assert.equal(direccion.grupo, "prioritarios");
  assert.equal(pedidoDe("coberturas_medicas", direccion).url, "/api/chats/grupos?perfil=coberturas_medicas&grupo=prioritarios&motivo=piden_persona");
});

test("piden persona: Hoy muestra el aviso con la cifra de la lectura que ya hace (sin consultas nuevas)", () => {
  const tablero = readFileSync("src/components/inicio/tablero-hoy.tsx", "utf8");
  assert.match(tablero, /avisoPidenPersona\(\{ pidieron: espera\.pidieronPersona, slug \}\)/);
  const bento = readFileSync("src/components/inicio/hoy-bento.tsx", "utf8");
  assert.match(bento, /d\.pidenPersona/);
  assert.match(bento, /role="status"/);
  assert.match(bento, /hy-piden__cifra/);
});

test("piden persona: el movimiento del aviso es corto, solo opacidad y desplazamiento, y respeta «reducir movimiento»", () => {
  const css = seccionCss("panel-premium");
  const bloque = css.slice(css.indexOf("/* 19/12 · Piden hablar con alguien"));
  assert.ok(bloque.length > 0 && bloque.includes(".hy-piden"));
  const anim = bloque.match(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/);
  assert.ok(anim, "la animación va solo con «sin preferencia de movimiento»");
  // 20/12: las duraciones usan la familia --mv-* (sección de movimiento); se leen con su valor.
  const mv = Object.fromEntries([...seccionCss("motion").matchAll(/--mv-([a-z-]+): (\d+)ms;/g)].map((m) => [m[1], m[2]]));
  const conValores = anim![0].replace(/var\(--mv-([a-z-]+)\)/g, (todo, n: string) => (mv[n] ? `${mv[n]}ms` : todo));
  const ms = [...conValores.matchAll(/(\d+)ms/g)].map((m) => Number(m[1]));
  assert.ok(ms.length > 0 && ms.every((x) => x >= 100 && x <= 300), `duraciones entre 100 y 300 ms: ${ms}`);
  const claves = bloque.match(/@keyframes hy-piden-entra \{[^}]*\{[^}]*\}[^}]*\{[^}]*\}\s*\}/);
  assert.ok(claves, "tiene su animación propia");
  const props = [...claves![0].matchAll(/([a-z-]+):/g)].map((m) => m[1]);
  assert.ok(props.every((p) => p === "opacity" || p === "transform"), `solo opacity y transform: ${props}`);
  assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(bloque.split("/* ")[1] ?? bloque), "sin colores sueltos");
});
