/**
 * Lista de «Puestos» de la Torre (25/12): buscar por varias palabras, filtrar por actividad y ver quién
 * recibe pedidos. Corre sobre los agentes reales del organigrama, no sobre una lista armada a mano.
 */
import test from "node:test";
import assert from "node:assert/strict";
import React, { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import type { SlugPerfil } from "../../src/lib/marca";
import type { TareaOficina } from "../../src/lib/oficina/reglas";
import { estadoEmpresaSinBase } from "../../src/lib/oficina/empresa/tipos";
import { cajonInforme } from "../../src/lib/oficina/panel";
import { PanelAgente, TorreOficina, TorrePlano } from "../../src/components/oficina/torre-oficina";
import {
  busquedaDeMesa,
  FILTROS_PUESTOS,
  actividadLeida,
  buscarPuestos,
  contarPuestos,
  estadoTorre,
  listaDePuestos,
  nombreCompleto,
  recibePedidos,
  respuestaRapida,
  resumenPiso,
  resumenPuestos,
  textoDeEstado,
  textoDePiso,
  type AgenteTorre,
} from "../../src/lib/oficina/torre";

// El corredor de pruebas compila JSX con React global.
(globalThis as { React?: unknown }).React = React;

const AHORA = new Date("2026-12-25T15:00:00Z");
const quieta = estadoTorre({ tareas: [], motor: null, gasto: null, ahora: AHORA }).agentes;
const leido = { ...estadoEmpresaSinBase(AHORA), migracionAplicada: true };

/** La empresa encendida con un rol en cada estado: el resto sigue libre. */
function conMotor(estados: Record<string, "trabajando" | "listo">) {
  const base = estadoEmpresaSinBase(AHORA);
  const motor = { ...base, migracionAplicada: true, encendida: true, agentes: base.agentes.map((a) => (estados[a.id] ? { ...a, estado: estados[a.id] } : a)) };
  return estadoTorre({ tareas: [], motor, gasto: null, ahora: AHORA }).agentes;
}
const ids = (xs: { id: string }[]) => xs.map((a) => a.id).sort();
const ROLES_MOTOR = estadoEmpresaSinBase(AHORA).agentes.filter((a) => !a.jefe).map((a) => a.id);
/** Una tarea de análisis en curso: pone a trabajar puestos de la Torre y de la Oficina de apoyo a la vez. */
const analisis = { id: "a1", estado: "en_curso", area: "analisis", ruta: ["analisis", "direccion"], recorrido: [], titulo: "Informe de la semana", pedido: "", decision: null, resultado: null, updated_at: AHORA.toISOString(), created_at: AHORA.toISOString(), alcance: null } as unknown as TareaOficina;
const enMarcha = estadoTorre({ tareas: [analisis], motor: null, gasto: null, ahora: AHORA }).agentes;
const activo = (a: AgenteTorre) => a.estado === "trabajando" || a.estado === "revisando";

const texto = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
/** El plano tal como se dibuja, y el texto de cada puesto en el orden en que aparece. */
function dibujar(agentes: AgenteTorre[], actividadComprobada: boolean, alIr: ComponentProps<typeof TorrePlano>["alIr"] = null) {
  const html = renderToStaticMarkup(createElement(TorrePlano, { agentes, actividadComprobada, actual: "lobby", alAbrir: () => {}, alIr }));
  return { html, texto: texto(html), puestos: [...html.matchAll(/<button[^>]*class="tr-agente"[^>]*>(.*?)<\/button>/g)].map((m) => texto(m[1])) };
}

test("buscador: «Captación VITA» encuentra los 21 puestos, en cualquier orden, sin acentos y con signos", () => {
  const r = buscarPuestos(quieta, "Captación VITA");
  assert.equal(r.length, 21);
  assert.ok(r.every((a) => a.piso === "captacion" && a.rubro === "juridico"), "solo la mesa de VITA");
  for (const texto of ["VITA Captación", "vita captacion", "  CAPTACIÓN   vita ", "Captación · VITA", "captación, vita"]) {
    assert.deepEqual(ids(buscarPuestos(quieta, texto)), ids(r), texto);
  }
});

test("buscador: las cuatro mesas de Captación aparecen por su rubro, y «Kocos» no trae las ajenas", () => {
  const mesa = (...slugs: SlugPerfil[]) => ids(quieta.filter((a) => a.piso === "captacion" && a.rubro && slugs.includes(a.rubro)));
  const casos: Record<SlugPerfil, string[]> = {
    juridico: ["Captación VITA", "Captación Jurídico"],
    coberturas_medicas: ["Captación Coberturas médicas", "Captación coberturas", "coberturas medicas captacion", "Captación Compara tu Obra Social"],
    agencia_0km: ["Captación 0km", "Captación 0 km", "Captación Autos 0 km", "captacion autos", "Captación Automotores Kocos"],
    marketing: ["Captación Marketing", "Captación Kocos Marketing"],
  };
  for (const [slug, textos] of Object.entries(casos) as [SlugPerfil, string[]][]) {
    assert.ok(mesa(slug).length >= 15, slug);
    for (const t of textos) assert.deepEqual(ids(buscarPuestos(quieta, t)), mesa(slug), t);
  }
  // Dos marcas llevan «Kocos»; el nombre de la Torre («Grupo Kocos») no cuenta.
  assert.deepEqual(ids(buscarPuestos(quieta, "Captación Kocos")), mesa("agencia_0km", "marketing"));
  assert.equal(buscarPuestos(quieta, "Torre").length, quieta.filter((a) => a.sede === "edificio").length);
  assert.equal(buscarPuestos(quieta, "Oficina de apoyo").length, quieta.filter((a) => a.sede === "oficina").length);
});

test("buscador: hacen falta todas las palabras; sin texto están todos y el nombre que se ve se encuentra", () => {
  assert.equal(buscarPuestos(quieta, "").length, quieta.length);
  assert.equal(buscarPuestos(quieta, " · ").length, quieta.length);
  assert.equal(buscarPuestos(quieta, "captacion zzz").length, 0);
  for (const a of quieta) assert.ok(buscarPuestos(quieta, nombreCompleto(a)).some((x) => x.id === a.id), nombreCompleto(a));
});

test("filtros: cada número es lo que muestra la lista al tocarlo", () => {
  const [uno, dos] = ROLES_MOTOR;
  const agentes = conMotor({ [uno]: "trabajando", [dos]: "listo" });
  assert.deepEqual(FILTROS_PUESTOS.map((f) => f.etiqueta), ["Todos", "En actividad", "En auditoría", "Reciben pedidos"]);
  const cuentas = contarPuestos(agentes, true);
  for (const f of FILTROS_PUESTOS) assert.equal(cuentas[f.id], buscarPuestos(agentes, "", f.id).length, f.etiqueta);
  assert.deepEqual(buscarPuestos(agentes, "", "actividad").map((a) => a.id), [uno]);
  assert.deepEqual(buscarPuestos(agentes, "", "auditoria").map((a) => a.id), [dos]);
  assert.ok(buscarPuestos(agentes, "", "pedidos").every(recibePedidos));
  assert.ok(cuentas.pedidos! > 0 && cuentas.pedidos! < agentes.length, "hay puestos que reciben y puestos de consulta");
  // Con texto, el filtro cuenta dentro de lo buscado: en la mesa de VITA reciben pedidos los 4 puestos de bots.
  assert.equal(buscarPuestos(agentes, "captacion vita", "pedidos").length, 4);
});

test("orden: en lo que se dibuja, primero todos los que trabajan, de las dos sedes, en cualquier vista", () => {
  const activos = enMarcha.filter(activo);
  assert.deepEqual([...new Set(activos.map((a) => a.sede))].sort(), ["edificio", "oficina"], "hay gente trabajando en las dos sedes");
  for (const busqueda of ["", "analista", "oficina de apoyo"]) {
    for (const f of FILTROS_PUESTOS) {
      const visibles = buscarPuestos(enMarcha, busqueda, f.id);
      for (const acotado of [false, true]) {
        const lista = listaDePuestos(visibles, acotado);
        const dibujada = [...lista.enActividad, ...lista.sedes.flatMap((s) => s.pisos.flatMap((p) => p.agentes))];
        const donde = `${busqueda || "sin texto"} · ${f.etiqueta} · ${acotado}`;
        assert.deepEqual(ids(dibujada), ids(visibles), `${donde}: no se pierde ni se repite nadie`);
        const cuantos = visibles.filter(activo).length;
        assert.ok(dibujada.slice(0, cuantos).every(activo), `${donde}: los que trabajan van arriba`);
      }
    }
  }
  // La pantalla respeta ese orden y dice dónde está cada uno, porque arriba no hay encabezado de piso.
  const { puestos, texto: t } = dibujar(enMarcha, true, () => {});
  assert.equal(puestos.length, enMarcha.length);
  puestos.forEach((p, i) => assert.equal(/Trabajando|Revisando/.test(p), i < activos.length, `${i}: ${p}`));
  assert.ok(puestos.slice(0, activos.length).some((p) => /Oficina · Piso 1 · Planta de apoyo/.test(p)));
  assert.match(t, /En actividad ahora/);
  assert.doesNotMatch(dibujar(quieta, true).texto, /En actividad ahora/, "sin nadie trabajando no hay bloque vacío");
});

test("orden: después de los que trabajan, lo que está en auditoría; los que empatan siguen el organigrama", () => {
  const [uno, dos] = [ROLES_MOTOR.at(-1)!, ROLES_MOTOR.at(-2)!];
  const lista = buscarPuestos(conMotor({ [uno]: "trabajando", [dos]: "listo" }), "");
  assert.deepEqual(lista.slice(0, 2).map((a) => a.id), [uno, dos]);
  assert.deepEqual(buscarPuestos(quieta, "").map((a) => a.id), quieta.map((a) => a.id));
});

test("pisos: sin buscar, el edificio de arriba abajo; al buscar, sin pisos vacíos y primero lo que está en auditoría", () => {
  const agente = quieta.find((a) => a.sede === "edificio" && a.piso === "redes" && ROLES_MOTOR.includes(a.id))!;
  const visibles = buscarPuestos(conMotor({ [agente.id]: "listo" }), "");
  const completo = listaDePuestos(visibles, false).sedes;
  assert.deepEqual(completo.map((g) => g.sede), ["edificio", "oficina"]);
  assert.deepEqual(completo[0].pisos.map((g) => g.piso.id), ["direccion", "landing-seo", "panel", "redes", "cerebro", "diseno-preferencias", "captacion", "lobby"]);
  assert.equal(completo[0].pisos.find((g) => g.piso.id === "redes")!.agentes[0].id, agente.id);
  const acotado = listaDePuestos(visibles, true).sedes;
  assert.equal(acotado[0].pisos[0].piso.id, "redes");
  assert.ok(acotado.every((g) => g.pisos.length > 0 && g.pisos.every((p) => p.agentes.length > 0)), "sin pisos vacíos");
  assert.deepEqual(listaDePuestos([], true), { enActividad: [], sedes: [] });
});

test("un cero de actividad solo se muestra si la empresa se pudo leer", () => {
  assert.equal(actividadLeida(null), false);
  assert.equal(actividadLeida(estadoEmpresaSinBase(AHORA)), false, "sin base o con la lectura caída");
  assert.equal(actividadLeida({ ...leido, avisos: ["No pude leer toda la empresa ahora; probá recargar en un rato."] }), false);
  assert.equal(actividadLeida({ ...leido, avisos: ["No pude leer el gasto de la empresa ahora: las cifras de abajo pueden estar en cero."] }), true, "el gasto no cambia quién trabaja");
  assert.equal(actividadLeida(leido), true);
  // El aviso lo escribe el servidor: si cambia el texto, esta prueba avisa.
  assert.match(readFileSync("src/lib/oficina/empresa/servidor.ts", "utf8"), /avisos\.push\("No pude leer toda la empresa/);

  const sinLeer = contarPuestos(quieta, false);
  assert.equal(sinLeer.actividad, null);
  assert.equal(sinLeer.auditoria, null);
  assert.equal(sinLeer.todos, quieta.length, "el organigrama no depende de la base");
  assert.equal(sinLeer.pedidos, quieta.filter(recibePedidos).length);
  assert.equal(contarPuestos(quieta, true).actividad, 0);

  const n = quieta.length;
  assert.equal(resumenPuestos(0, "", "actividad", true, n), "Nadie está en actividad ahora.");
  assert.equal(resumenPuestos(0, "", "auditoria", true, n), "Nada está en auditoría ahora.");
  for (const f of ["actividad", "auditoria"] as const) assert.doesNotMatch(resumenPuestos(0, "", f, false, n), /Nadie|Nada/);
  assert.match(resumenPuestos(0, "vita", "actividad", true, 28), /en este filtro\. Probá con «Todos»/);
  assert.equal(resumenPuestos(1, "", "todos", true, 1), "1 puesto");
  assert.equal(resumenPuestos(21, "vita", "todos", true, 21), "21 puestos");
});

test("búsqueda sin resultados: con cualquier filtro dice que no lo encontró y no manda a «Todos»", () => {
  for (const f of FILTROS_PUESTOS) {
    for (const leida of [true, false]) assert.equal(resumenPuestos(0, "zzz", f.id, leida, 0), "No encontré ese puesto. Probá con otro nombre o piso.", f.etiqueta);
  }
});

test("sin leer la empresa, ningún piso ni puesto muestra «0 trabajando» o «En pausa»", () => {
  const caida = dibujar(quieta, false);
  assert.doesNotMatch(caida.texto, /\b0 trabajando|En pausa/);
  assert.match(caida.texto, /28 personas · sin datos de actividad/);
  assert.ok(caida.puestos.every((p) => /Sin datos de actividad/.test(p)));
  // Leída, el cero está comprobado y se muestra.
  const bien = dibujar(quieta, true);
  assert.match(bien.texto, /28 personas · 0 trabajando/);
  assert.ok(bien.puestos.every((p) => /En pausa/.test(p)));
  // Lo que sí se sabe (tareas de la Oficina) se muestra, sin darlo por completo.
  const parcial = dibujar(enMarcha, false);
  assert.equal(parcial.puestos.filter((p) => /Trabajando|Revisando/.test(p)).length, enMarcha.filter(activo).length);
  assert.match(parcial.texto, /[1-9]\d* trabajando · puede haber más/);
  assert.doesNotMatch(parcial.texto, /\b0 trabajando|En pausa/);

  assert.equal(textoDePiso({ personas: 28, trabajando: 2, esperanOk: 1 }, true), "28 personas · 2 trabajando · 1 en auditoría");
  assert.equal(textoDePiso({ personas: 28, trabajando: 0, esperanOk: 1 }, false), "28 personas · 1 en auditoría · puede haber más");
  assert.equal(textoDePiso(resumenPiso(quieta, "cochera"), false), "0 personas", "un piso sin puestos no tiene actividad que leer");
  assert.equal(textoDeEstado("revisando", false), "Revisando");
});

test("sin leer la empresa: el ascensor y los carteles del edificio usan el mismo criterio", () => {
  const torre = (motor: ComponentProps<typeof TorreOficina>["motor"]) =>
    texto(renderToStaticMarkup(createElement(TorreOficina, { sector: null, tareas: [], gasto: null, motor, renderEnMarcha: () => null, renderAprobar: () => null, renderFormulario: () => null, alMandarAAgente: async () => ({ ok: true, texto: "" }), resumen: null, tablero: null, empresa: null })));
  for (const motor of [null, estadoEmpresaSinBase(AHORA)]) {
    assert.doesNotMatch(torre(motor), /\b0 trabajando/);
    assert.match(torre(motor), /28 personas · sin datos de actividad/);
  }
  assert.match(torre(leido), /28 personas · 0 trabajando/);
  // La cabecera del piso y el directorio solo se dibujan con el 3D abierto: acá se cuida que usen el mismo texto.
  const src = readFileSync("src/components/oficina/torre-oficina.tsx", "utf8");
  assert.match(src, /textoDePiso\(resumenPiso\(torre\.agentes, piso\), leida\)/);
  assert.match(src, /detalle: leida \? `\$\{r\.personas\} personas · \$\{r\.trabajando\} trabajando` : `\$\{r\.personas\} personas`/);
  assert.doesNotMatch(src, /ETIQUETA_ESTADO_AGENTE/, "el estado siempre sale de textoDeEstado");
});

test("sin leer la empresa: la ficha y el chat del puesto no dicen que está libre ni que no entregó nada", () => {
  const agente = quieta.find((a) => a.area && a.estado === "en_pausa")!;
  const ficha = (motor: ComponentProps<typeof PanelAgente>["motor"], a = agente) =>
    texto(renderToStaticMarkup(createElement(PanelAgente, { agente: a, abierto: true, tareas: [], motor, alCerrar: () => {}, alMandar: async () => ({ ok: true, texto: "" }) })));
  assert.match(ficha(null), /Sin datos de actividad.*No pude leer sus tareas ahora.*No pude leer sus entregas ahora/);
  assert.doesNotMatch(ficha(null), /En pausa|Nada ahora|Todavía no entregó nada/);
  assert.match(ficha(leido), /En pausa.*Nada ahora.*Todavía no entregó nada/);
  const ocupado = enMarcha.find((a) => activo(a) && a.tarea)!;
  assert.ok(ficha(null, ocupado).includes(ocupado.tarea!), "lo que sí se sabe se muestra");

  for (const p of ["que", "problemas", "cuanto"] as const) {
    assert.match(respuestaRapida(agente, p, false), /^No pude leer mis tareas ahora/);
    assert.doesNotMatch(respuestaRapida(agente, p, true), /No pude leer/);
    assert.ok(respuestaRapida(ocupado, p, false) === respuestaRapida(ocupado, p, true));
  }
  assert.match(respuestaRapida(agente, "sigue", false), /Lo que me dejes/);
  assert.match(respuestaRapida(quieta.find((a) => !a.area)!, "que", false), /no recibe pedidos directos/);
});

test("pantalla: filtros accesibles, quién recibe pedidos y a dónde va el pedido", () => {
  const src = readFileSync("src/components/oficina/torre-oficina.tsx", "utf8");
  assert.match(src, /role="group" aria-label="Filtrar puestos"/);
  assert.match(src, /aria-pressed=\{filtro === f\.id\}/);
  assert.match(src, /recibePedidos\(a\) \? "Recibe pedidos" : "Solo consulta"/);
  // Lo que pide el dueño vuelve a él (`propias`); el comité vota los informes de la empresa.
  const propia = { id: "p1", titulo: "Armame un borrador" } as TareaOficina;
  assert.deepEqual(cajonInforme([propia], []).propias, [propia]);
  assert.match(src, /Va a la mesa de entrada de su sector\. El resultado vuelve para tu decisión\./);
  assert.doesNotMatch(src, /Antes de salir, lo vota el comité/);
});

test("desde el planeta de un rubro: la lista se abre sola y muestra solo la mesa de Captación de ese rubro", () => {
  const abrir = (mesa: unknown) =>
    renderToStaticMarkup(createElement(TorreOficina, { sector: "bots", buscar: busquedaDeMesa(mesa), tareas: [], gasto: null, motor: leido, renderEnMarcha: () => null, renderAprobar: () => null, renderFormulario: () => null, alMandarAAgente: async () => ({ ok: true, texto: "" }), resumen: null, tablero: null, empresa: null }));
  for (const slug of ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const) {
    const mesa = quieta.filter((a) => a.piso === "captacion" && a.rubro === slug);
    assert.deepEqual(ids(buscarPuestos(quieta, busquedaDeMesa(slug))), ids(mesa), slug);
    const html = abrir(slug);
    assert.match(html, /role="dialog"[^>]*aria-label="Puestos"/, slug);
    assert.equal((html.match(/class="tr-agente"/g) ?? []).length, mesa.length, `${slug}: solo su mesa`);
  }
  // Un rubro que no existe, repetido o vacío no abre nada ni busca cualquier cosa.
  for (const malo of ["otro", "", undefined, ["juridico", "marketing"], "__proto__"]) {
    assert.equal(busquedaDeMesa(malo), "");
    assert.doesNotMatch(abrir(malo), /aria-label="Puestos"/);
  }
  assert.match(readFileSync("src/components/cerebro/universo-cerebro.tsx", "utf8"), /\/oficina\?sector=bots&mesa=\$\{p\.id\}#oficina/);
});
