import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GRUPOS_FILTRABLES_HOY, accesosGruposHoy, enlaceGrupoHoy, esGrupoFiltrableHoy } from "../../src/lib/hoy/grupos-hoy";
import { avisoDescartar, leerResultadoDescartar } from "../../src/lib/hoy/descartar-resultado";

// 21/12 · ola 3, funcionalidad y accesibilidad de «Hoy». Datos inventados, sin personas reales.
const leer = (r: string) => readFileSync(r, "utf8");

test("grupos de Hoy: solo los tres que la pantalla sabe abrir; lo demás se ignora", () => {
  assert.deepEqual([...GRUPOS_FILTRABLES_HOY], ["pide_persona", "bot_trabado", "se_enfrio"]);
  for (const g of GRUPOS_FILTRABLES_HOY) assert.equal(esGrupoFiltrableHoy(g), true, g);
  for (const g of ["por_cerrar", "no_interesado", "", "PIDE_PERSONA", undefined, null, 3, "pide_persona&x=1"]) assert.equal(esGrupoFiltrableHoy(g), false, String(g));
});

test("grupos de Hoy: el enlace lleva el perfil (rubros separados) y baja hasta la lista", () => {
  assert.equal(enlaceGrupoHoy("juridico", "bot_trabado"), "/hoy?perfil=juridico&grupo=bot_trabado#hoy-lista");
  const a = accesosGruposHoy("agencia_0km", "se_enfrio");
  assert.equal(a.length, 3);
  assert.ok(a.every((x) => x.href.startsWith("/hoy?perfil=agencia_0km&grupo=")), "ningún enlace abre otro perfil");
  assert.deepEqual(a.filter((x) => x.actual).map((x) => x.clave), ["se_enfrio"], "solo el abierto queda marcado");
  assert.ok(a.every((x) => x.titulo && x.detalle), "cada acceso tiene título y detalle legibles");
  assert.equal(accesosGruposHoy("marketing", "no_interesado").some((x) => x.actual), false);
});

test("grupos de Hoy: el tablero arma los enlaces y usa la misma regla para ?grupo=", () => {
  const t = leer("src/components/inicio/tablero-hoy.tsx");
  assert.match(t, /accesosGruposHoy\(slug, elegido\)/);
  assert.match(t, /esGrupoFiltrableHoy\(grupo\)/);
  assert.match(t, /aria-current=\{g\.actual \? "true" : undefined\}/);
  assert.match(t, /resumenPersonas\(rubroId, areas\)\.catch\(/, "si falla la lectura del grupo, Hoy sale igual");
});

test("descartar: cerradas y fallidas por separado, nunca «se cerraron N» si alguno falló", () => {
  assert.deepEqual(avisoDescartar({ cerrados: 3, fallidos: 0 }), { tono: "ok", texto: "Se cerraron 3 como perdidos." });
  assert.deepEqual(avisoDescartar({ cerrados: 1, fallidos: 0 }), { tono: "ok", texto: "Se cerró 1 como perdido." });
  const parcial = avisoDescartar({ cerrados: 2, fallidos: 1 });
  assert.equal(parcial.tono, "parcial");
  assert.match(parcial.texto, /Se cerraron 2 como perdidos; 1 no se pudo cerrar/);
  assert.match(avisoDescartar({ cerrados: 1, fallidos: 4 }).texto, /^Se cerró 1 como perdido; 4 no se pudieron cerrar/);
  const todo = avisoDescartar({ cerrados: 0, fallidos: 2 });
  assert.equal(todo.tono, "error");
  assert.match(todo.texto, /No se pudo cerrar ninguno de los 2\. No se cambió nada: probá de nuevo\./);
  assert.equal(avisoDescartar({ cerrados: 0, fallidos: 0 }).tono, "nada");
});

test("descartar: la respuesta del servidor se lee sin confiar en su forma", () => {
  assert.deepEqual(leerResultadoDescartar({ cerrados: 2, fallidos: 1 }), { cerrados: 2, fallidos: 1 });
  assert.deepEqual(leerResultadoDescartar({ cerrados: "2", fallidos: -1 }), { cerrados: 0, fallidos: 0 });
  assert.deepEqual(leerResultadoDescartar(null), { cerrados: 0, fallidos: 0 });
  assert.deepEqual(leerResultadoDescartar({ cerrados: 2.7, fallidos: NaN }), { cerrados: 2, fallidos: 0 });
});

test("descartar: la ruta exige sesión, informa fallidos y no manda errores técnicos a la pantalla", () => {
  const r = leer("src/app/api/hoy/descartar/route.ts");
  assert.match(r, /await requireSession\(request\)/);
  assert.match(r, /const resultado = \{ cerrados, fallidos \}/);
  assert.match(r, /aviso: avisoDescartar\(resultado\)/);
  assert.doesNotMatch(r, /errores: errores/, "los mensajes técnicos quedan en el registro del servidor");
  assert.match(r, /colasDeHoy\(rubroId, AREAS_DE_PERFIL\[perfil\]\)/, "solo descartes del perfil pedido");
});

test("descartar: el aviso del botón vive siempre en la página (role=status y alert con aria-live)", () => {
  const c = leer("src/components/inicio/cerrar-descartes.tsx");
  assert.match(c, /role="status" aria-live="polite" aria-atomic="true"/);
  assert.match(c, /role="alert" aria-live="assertive" aria-atomic="true"/);
  assert.doesNotMatch(c, /\{mensaje \? \(\s*<span role="status"/, "la zona no aparece recién con el texto");
  assert.match(c, /e\.key === "Escape"/, "Esc cancela la confirmación");
  assert.match(c, /aria-busy=\{paso === "enviando"/, "mientras cierra, el botón muestra que trabaja");
});

test("Hoy: los errores traen «Reintentar» y el vacío dice qué se comprobó", () => {
  const b = leer("src/components/inicio/hoy-bento.tsx");
  assert.match(b, /function AvisoError[\s\S]{0,400}role="alert"[\s\S]{0,600}<ReintentarHoy/);
  assert.match(b, /Nadie espera respuesta y no falta derivar a nadie/);
  const rz = leer("src/components/inicio/reintentar-hoy.tsx");
  assert.match(rz, /router\.refresh\(\)/);
  assert.match(rz, /aria-busy=\{leyendo \|\| undefined\}/);
  const ra = leer("src/components/inicio/resolver-aca.tsx");
  assert.match(ra, /e\.key !== "Escape"/, "Esc cierra la lista abierta en el lugar");
});
