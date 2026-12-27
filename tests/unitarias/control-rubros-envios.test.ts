/**
 * Control de separación de rubros en las rutas de envíos (25/12): lo de un perfil no se ve, no se abre ni se
 * cambia desde otro. Cada comprobación va con su contraprueba: el mismo pedido, desde el perfil dueño, pasa.
 * Sin contraprueba, un rechazo por cualquier otra causa (ruta rota, datos mal cargados) daría verde.
 *
 * Base falsa con memoria, proveedores simulados, datos inventados. Ningún pedido sale a la red.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import * as campana from "@/app/api/campaigns/[id]/route";
import * as campanaArchivo from "@/app/api/campaigns/[id]/archivo/route";
import * as campanaLanzar from "@/app/api/campaigns/[id]/launch/route";
import * as campanaPausar from "@/app/api/campaigns/[id]/pause/route";
import * as campanaPrevia from "@/app/api/campaigns/[id]/previa/route";
import * as campanaReintentar from "@/app/api/campaigns/[id]/reintentar-limitados/route";
import * as opciones from "@/app/api/plantillas/opciones/route";
import * as porUso from "@/app/api/plantillas/por-uso/route";
import * as propuestas from "@/app/api/plantillas/propuestas/route";
import * as waLineas from "@/app/api/wasender/lineas/route";
import * as waLinea from "@/app/api/wasender/lineas/[id]/route";
import * as waConectar from "@/app/api/wasender/lineas/[id]/conectar/route";
import * as waEstado from "@/app/api/wasender/lineas/[id]/estado/route";
import * as waPlantillas from "@/app/api/wasender/plantillas/route";
import * as waPlantilla from "@/app/api/wasender/plantillas/[id]/route";
import { PLANTILLAS_PROPUESTAS } from "@/lib/plantillas/propuestas";
import { conSesion, rechazado, type Contexto, type Pedir, type Perfil, type Respuesta } from "./soporte/separacion";
import { CIVIL, CUBIERTAS, DE, marca, marcaDe, otrosPerfiles, PERFILES, tablasDeRubros } from "./soporte/rubros-rutas-envios";

type Manejador = Parameters<Contexto["pedir"]>[0];

/** Wasender simulado: responde lo justo para que el dueño complete cada paso. */
function montar(t: TestContext) {
  return conSesion(t, {
    tablas: tablasDeRubros(),
    funciones: {
      // Como la función de la base: la elegida queda marcada y el resto de esa línea y ese uso, no.
      elegir_plantilla_preferida: (a, tablas) => {
        for (const f of tablas.template_assignments ?? []) if (f.line_id === a.p_line && f.purpose === a.p_purpose) f.preferida = f.id === a.p_assignment;
        return { antes: [] };
      },
    },
    entorno: {
      WASENDER_PAT: "token-inventado",
      WASENDER_CLAVE_CIFRADO: "frase-inventada-de-solo-pruebas",
      NEXT_PUBLIC_APP_URL: "https://panel.prueba.invalid",
    },
    externo: (p) => {
      assert.equal(p.url.host, "www.wasenderapi.com", `salida inesperada a ${p.url.host}`);
      const data = { id: "sesion-nueva", status: "connected", api_key: "clave-inventada", webhook_secret: "secreto-inventado" };
      return new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { "content-type": "application/json" } });
    },
  });
}

const fila = (c: Contexto, tabla: string, id: string) => c.base.filas(tabla).find((f) => f.id === id)!;

/** Cómo responde cada familia de rutas a lo que es de otro perfil: estado y un trozo del mensaje. */
type Rechazo = [status: number, mensaje: RegExp];
const DE_CAMPANA: Rechazo = [403, /campaña es de otro perfil/];
const DE_LINEA: Rechazo = [403, /línea es de otro perfil/];
const SIN_LINEA_WA: Rechazo = [404, /Línea no encontrada en este perfil/];
const SIN_PLANTILLA_WA: Rechazo = [404, /Plantilla no encontrada en este perfil/];

/**
 * Pide desde cada uno de los otros tres perfiles y exige el rechazo sin rastros. El pedido del dueño
 * (contraprueba) lo hace cada caso después, sobre la misma base.
 */
async function ningunOtroPuede(c: Contexto, dueno: Perfil, manejador: Manejador, pedido: Omit<Pedir, "perfil">, [status, mensaje]: Rechazo) {
  for (const perfil of otrosPerfiles(dueno)) {
    const antes = c.foto();
    const r = await c.pedir(manejador, { ...pedido, perfil });
    rechazado(c, antes, r, [marcaDe(dueno)], status, mensaje);
  }
}

/** La contraprueba: el dueño recibe 200. */
function pasa(r: Respuesta, que: string) {
  assert.equal(r.status, 200, `el perfil dueño tenía que poder ${que} y respondió ${r.status}: ${r.texto.slice(0, 300)}`);
}

/** Cada campaña con su dueño: las cuatro y, además, la de Civil (la otra área de Jurídico). */
const CAMPANAS = [...PERFILES.map((p) => ({ dueno: p, id: DE[p].campana })), { dueno: "juridico" as Perfil, id: CIVIL }];

const sobreCampana = (id: string, sufijo = "") => ({ ruta: `/api/campaigns/${id}${sufijo}`, params: { id } });

/** Un listado desde un perfil trae lo propio y nada de los otros. */
function soloLoPropio(r: Respuesta, perfil: Perfil, propias: string[]) {
  pasa(r, "ver su listado");
  for (const m of propias) assert.ok(r.texto.includes(m), `falta lo propio (${m}) en el listado de ${perfil}`);
  for (const otro of otrosPerfiles(perfil)) assert.ok(!r.texto.includes(marcaDe(otro)), `el listado de ${perfil} muestra algo de ${otro}`);
}

const CASOS: Record<string, (t: TestContext) => Promise<void>> = {
  "campaigns/[id]": async (t) => {
    const c = await montar(t);
    for (const { dueno, id } of CAMPANAS) {
      const cambiar = { ...sobreCampana(id), metodo: "PATCH", cuerpo: { daily_send_limit: 7 } };
      await ningunOtroPuede(c, dueno, campana.PATCH, cambiar, DE_CAMPANA);
      pasa(await c.pedir(campana.PATCH, { ...cambiar, perfil: dueno }), "configurar su campaña");
      assert.equal(fila(c, "campaigns", id).daily_send_limit, 7);

      const archivar = { ...sobreCampana(id), metodo: "DELETE" };
      await ningunOtroPuede(c, dueno, campana.DELETE, archivar, DE_CAMPANA);
      pasa(await c.pedir(campana.DELETE, { ...archivar, perfil: dueno }), "archivar su campaña");
      assert.ok(fila(c, "campaigns", id).archived_at);
    }

    // Sobre la campaña propia tampoco se puede enganchar la línea ni la plantilla de otro perfil.
    for (const dueno of PERFILES) {
      const propia = DE[dueno];
      const sobrePropia = { ...sobreCampana(propia.campana), metodo: "PATCH", perfil: dueno };
      for (const otro of otrosPerfiles(dueno)) {
        const ajenos: [Record<string, unknown>, RegExp][] = [
          [{ line_id: DE[otro].lineaMeta }, /línea no pertenece al perfil/],
          [{ template_id: DE[otro].plantillaMeta }, /plantilla no está asignada a la línea/],
          [{ proveedor: "wasender", wasender_line_id: DE[otro].lineaWa }, /línea de Wasender no es de este perfil/],
          [{ proveedor: "wasender", wasender_plantilla_id: DE[otro].plantillaWa }, /plantilla de Wasender no es de este perfil/],
        ];
        for (const [cuerpo, mensaje] of ajenos) {
          const antes = c.foto();
          rechazado(c, antes, await c.pedir(campana.PATCH, { ...sobrePropia, cuerpo }), [marcaDe(otro)], 400, mensaje);
        }
      }
      pasa(await c.pedir(campana.PATCH, { ...sobrePropia, cuerpo: { line_id: propia.lineaMeta, template_id: propia.plantillaMeta } }), "elegir su línea y su plantilla");
      assert.equal(fila(c, "campaigns", propia.campana).template_id, propia.plantillaMeta);
      pasa(
        await c.pedir(campana.PATCH, { ...sobrePropia, cuerpo: { proveedor: "wasender", wasender_line_id: propia.lineaWa, wasender_plantilla_id: propia.plantillaWa } }),
        "elegir su línea y su plantilla de Wasender"
      );
      const guardada = fila(c, "campaigns", propia.campana);
      assert.deepEqual([guardada.proveedor, guardada.wasender_line_id, guardada.wasender_plantilla_id], ["wasender", propia.lineaWa, propia.plantillaWa]);
    }
  },

  "campaigns/[id]/archivo": async (t) => {
    const c = await montar(t);
    for (const { dueno, id } of CAMPANAS) {
      for (const accion of ["archivar", "recuperar"]) {
        const pedido = { ...sobreCampana(id, "/archivo"), cuerpo: { accion } };
        await ningunOtroPuede(c, dueno, campanaArchivo.POST, pedido, DE_CAMPANA);
        pasa(await c.pedir(campanaArchivo.POST, { ...pedido, perfil: dueno }), `${accion} su campaña`);
        assert.equal(!!fila(c, "campaigns", id).archived_at, accion === "archivar");
      }
    }
  },

  "campaigns/[id]/launch": async (t) => {
    const c = await montar(t);
    for (const { dueno, id } of CAMPANAS) {
      const pedido = { ...sobreCampana(id, "/launch"), metodo: "POST" };
      await ningunOtroPuede(c, dueno, campanaLanzar.POST, pedido, DE_CAMPANA);
      // Sin las claves de Meta no llega a salir: responde qué falta, que ya es haber pasado el control.
      const r = await c.pedir(campanaLanzar.POST, { ...pedido, perfil: dueno });
      assert.equal(r.status, 409, `el dueño tenía que pasar el control y respondió ${r.status}: ${r.texto.slice(0, 300)}`);
      assert.ok(JSON.parse(r.texto).faltantes?.length, "la contraprueba tiene que llegar hasta la revisión de lo que falta");
    }
  },

  "campaigns/[id]/pause": async (t) => {
    const c = await montar(t);
    for (const { dueno, id } of CAMPANAS) {
      fila(c, "campaigns", id).status = "en_curso";
      const pedido = { ...sobreCampana(id, "/pause"), cuerpo: { motivo: "prueba" } };
      await ningunOtroPuede(c, dueno, campanaPausar.POST, pedido, DE_CAMPANA);
      pasa(await c.pedir(campanaPausar.POST, { ...pedido, perfil: dueno }), "pausar su campaña");
      assert.equal(fila(c, "campaigns", id).status, "pausada");
    }
  },

  "campaigns/[id]/previa": async (t) => {
    const c = await montar(t);
    for (const { dueno, id } of CAMPANAS) {
      // Las cantidades, y la lista con nombres de un motivo.
      for (const lista of ["", "&motivo=sale"]) {
        const pedido = { ...sobreCampana(id, `/previa?x=1${lista}`), metodo: "GET" };
        await ningunOtroPuede(c, dueno, campanaPrevia.GET, pedido, DE_CAMPANA);
        pasa(await c.pedir(campanaPrevia.GET, { ...pedido, perfil: dueno }), "ver qué saldría de su campaña");
      }
    }
  },

  "campaigns/[id]/reintentar-limitados": async (t) => {
    const c = await montar(t);
    for (const dueno of PERFILES) {
      const d = DE[dueno];
      const pedido = { ...sobreCampana(d.campana, "/reintentar-limitados"), metodo: "POST" };
      await ningunOtroPuede(c, dueno, campanaReintentar.POST, pedido, DE_CAMPANA);
      pasa(await c.pedir(campanaReintentar.POST, { ...pedido, perfil: dueno }), "volver a la cola sus limitados");
      assert.equal(fila(c, "campaign_contacts", d.destinatario).status, "pendiente");
    }
  },

  "plantillas/opciones": async (t) => {
    const c = await montar(t);
    for (const dueno of PERFILES) {
      const pedido = { ruta: "/api/plantillas/opciones", consulta: { line_id: DE[dueno].lineaMeta, purpose: "campana" } };
      await ningunOtroPuede(c, dueno, opciones.GET, pedido, DE_LINEA);
      soloLoPropio(await c.pedir(opciones.GET, { ...pedido, perfil: dueno }), dueno, [marca(dueno, "plantilla_meta")]);
    }
  },

  "plantillas/por-uso": async (t) => {
    const c = await montar(t);
    for (const dueno of PERFILES) {
      const d = DE[dueno];
      const elegir = { ruta: "/api/plantillas/por-uso", cuerpo: { line_id: d.lineaMeta, purpose: "campana", template_id: d.plantillaMeta } };
      // La línea es de otro; la plantilla (o ninguna), del que pide.
      for (const perfil of otrosPerfiles(dueno)) {
        for (const template_id of [DE[perfil].plantillaMeta, null]) {
          const antes = c.foto();
          const r = await c.pedir(porUso.POST, { ...elegir, perfil, cuerpo: { ...elegir.cuerpo, template_id } });
          rechazado(c, antes, r, [marcaDe(dueno)], ...DE_LINEA);
        }
      }
      assert.equal(fila(c, "template_assignments", d.asignacion).preferida, false);
      pasa(await c.pedir(porUso.POST, { ...elegir, perfil: dueno }), "elegir su plantilla");
      assert.equal(fila(c, "template_assignments", d.asignacion).preferida, true);

      // Desde la línea propia tampoco entra la plantilla de otro perfil.
      for (const otro of otrosPerfiles(dueno)) {
        const antes = c.foto();
        const r = await c.pedir(porUso.POST, { ...elegir, perfil: dueno, cuerpo: { ...elegir.cuerpo, template_id: DE[otro].plantillaMeta } });
        rechazado(c, antes, r, [marcaDe(otro)], 403, /no lleva la marca de este perfil ni está asignada/);
      }
    }
  },

  "plantillas/propuestas": async (t) => {
    const c = await montar(t);
    for (const perfil of PERFILES) {
      const propias = PLANTILLAS_PROPUESTAS.filter((x) => x.rubro === perfil);
      assert.ok(propias.length, `${perfil} no tiene propuestas: este control no estaría probando nada`);
      const r = await c.pedir(propuestas.GET, { ruta: "/api/plantillas/propuestas", perfil });
      pasa(r, "descargar sus propuestas");
      // Hay nombres repetidos entre rubros (a propósito): se mira la columna «perfil» de cada renglón.
      const delRenglon = Array.from(r.texto.matchAll(/^"(juridico|coberturas_medicas|agencia_0km|marketing)",/gm), (m) => m[1]);
      assert.deepEqual(delRenglon, propias.map(() => perfil), `la descarga de ${perfil} tiene que traer sus renglones y ninguno de otro`);
    }
  },

  "wasender/lineas": async (t) => {
    const c = await montar(t);
    for (const perfil of PERFILES) {
      const r = await c.pedir(waLineas.GET, { ruta: "/api/wasender/lineas", perfil });
      soloLoPropio(r, perfil, [marca(perfil, "linea-wa"), marca(perfil, "linea-meta")]);
    }

    // Alta: el área de otro perfil no sirve para crear una línea allá.
    const alta = (area: string) => ({ ruta: "/api/wasender/lineas", cuerpo: { area, nombre: "Línea nueva", telefono: "+54 9 11 0000 0999" } });
    const antes = c.foto();
    rechazado(c, antes, await c.pedir(waLineas.POST, { ...alta("marketing"), perfil: "juridico" }), [marcaDe("marketing")], 400, /Elegí el área de la línea/);
    // Un perfil de un área sola ignora la que le manden: la línea queda en el suyo.
    pasa(await c.pedir(waLineas.POST, { ...alta("penal"), perfil: "marketing" }), "crear su línea");
    const nueva = c.base.filas("wasender_lineas").find((l) => l.nombre === "Línea nueva")!;
    assert.deepEqual([nueva.rubro_id, nueva.area], [DE.marketing.rubroId, "marketing"]);
  },

  "wasender/lineas/[id]": async (t) => {
    const c = await montar(t);
    for (const dueno of PERFILES) {
      const d = DE[dueno];
      const base = { ruta: `/api/wasender/lineas/${d.lineaWa}`, params: { id: d.lineaWa } };
      const editar = { ...base, metodo: "PATCH", cuerpo: { nombre: marca(dueno, "linea-renombrada") } };
      await ningunOtroPuede(c, dueno, waLinea.PATCH, editar, SIN_LINEA_WA);
      pasa(await c.pedir(waLinea.PATCH, { ...editar, perfil: dueno }), "editar su línea");
      assert.equal(fila(c, "wasender_lineas", d.lineaWa).nombre, marca(dueno, "linea-renombrada"));

      // La línea propia no puede reemplazar a una línea de Meta de otro perfil.
      for (const otro of otrosPerfiles(dueno)) {
        const antes = c.foto();
        const r = await c.pedir(waLinea.PATCH, { ...base, perfil: dueno, metodo: "PATCH", cuerpo: { reemplaza_linea_meta_id: DE[otro].lineaMeta } });
        rechazado(c, antes, r, [marcaDe(otro)], 400, /línea de Meta no es de este perfil/);
      }
      // 26/12: para reemplazar, la línea tiene que poder enviar.
      Object.assign(fila(c, "wasender_lineas", d.lineaWa), { habilitada: true, api_key_cifrada: "clave-inventada" });
      pasa(await c.pedir(waLinea.PATCH, { ...base, perfil: dueno, metodo: "PATCH", cuerpo: { reemplaza_linea_meta_id: d.lineaMeta } }), "reemplazar su línea de Meta");

      const archivar = { ...base, cuerpo: { accion: "archivar", motivo: "prueba" } };
      await ningunOtroPuede(c, dueno, waLinea.POST, archivar, SIN_LINEA_WA);
      pasa(await c.pedir(waLinea.POST, { ...archivar, perfil: dueno }), "archivar su línea");
      assert.ok(fila(c, "wasender_lineas", d.lineaWa).archivada_at);
    }
  },

  "wasender/lineas/[id]/conectar": async (t) => {
    const c = await montar(t);
    for (const dueno of PERFILES) {
      const d = DE[dueno];
      for (const accion of ["conectar", "recibir_aqui", "desconectar"]) {
        const pedido = { ruta: `/api/wasender/lineas/${d.lineaWa}/conectar`, params: { id: d.lineaWa }, cuerpo: { accion } };
        // Cuenta nueva de salidas en cada vuelta: `rechazado` exige que no haya ninguna.
        c.base.pedidos.length = 0;
        await ningunOtroPuede(c, dueno, waConectar.POST, pedido, SIN_LINEA_WA);
        pasa(await c.pedir(waConectar.POST, { ...pedido, perfil: dueno }), `${accion} su línea`);
        assert.ok(c.base.externos().length, "la contraprueba tiene que llegar al proveedor");
      }
    }
  },

  "wasender/lineas/[id]/estado": async (t) => {
    const c = await montar(t);
    for (const dueno of PERFILES) {
      const d = DE[dueno];
      const pedido = { ruta: `/api/wasender/lineas/${d.lineaWa}/estado`, params: { id: d.lineaWa } };
      c.base.pedidos.length = 0;
      await ningunOtroPuede(c, dueno, waEstado.GET, pedido, SIN_LINEA_WA);
      soloLoPropio(await c.pedir(waEstado.GET, { ...pedido, perfil: dueno }), dueno, [marca(dueno, "linea-wa")]);
    }
  },

  "wasender/plantillas": async (t) => {
    const c = await montar(t);
    for (const perfil of PERFILES) {
      soloLoPropio(await c.pedir(waPlantillas.GET, { ruta: "/api/wasender/plantillas", perfil }), perfil, [marca(perfil, "plantilla-wa")]);
    }

    // Alta: aunque el cuerpo diga el rubro de otro, queda en el perfil desde el que se pide.
    for (const perfil of PERFILES) {
      const cuerpo = { nombre: `Nueva de ${perfil}`, cuerpo: "Hola, esto es una prueba.", rubro_id: DE[otrosPerfiles(perfil)[0]].rubroId };
      pasa(await c.pedir(waPlantillas.POST, { ruta: "/api/wasender/plantillas", perfil, cuerpo }), "crear su plantilla");
      assert.equal(c.base.filas("wasender_plantillas").find((p) => p.nombre === `Nueva de ${perfil}`)!.rubro_id, DE[perfil].rubroId);
    }
  },

  "wasender/plantillas/[id]": async (t) => {
    const c = await montar(t);
    for (const dueno of PERFILES) {
      const d = DE[dueno];
      const base = { ruta: `/api/wasender/plantillas/${d.plantillaWa}`, params: { id: d.plantillaWa } };
      const editar = { ...base, metodo: "PATCH", cuerpo: { nombre: marca(dueno, "plantilla-editada"), cuerpo: "Texto nuevo." } };
      await ningunOtroPuede(c, dueno, waPlantilla.PATCH, editar, SIN_PLANTILLA_WA);
      pasa(await c.pedir(waPlantilla.PATCH, { ...editar, perfil: dueno }), "editar su plantilla");
      assert.equal(fila(c, "wasender_plantillas", d.plantillaWa).cuerpo, "Texto nuevo.");

      const archivar = { ...base, cuerpo: { accion: "archivar", motivo: "prueba" } };
      await ningunOtroPuede(c, dueno, waPlantilla.POST, archivar, SIN_PLANTILLA_WA);
      pasa(await c.pedir(waPlantilla.POST, { ...archivar, perfil: dueno }), "archivar su plantilla");
      assert.ok(fila(c, "wasender_plantillas", d.plantillaWa).archivada_at);
    }
  },
};

test("control rubros (envíos): cada ruta cubierta tiene su caso y ninguna figura dos veces", () => {
  assert.deepEqual(Object.keys(CASOS).sort(), [...CUBIERTAS].sort());
  assert.equal(new Set(CUBIERTAS).size, CUBIERTAS.length, "una ruta no puede figurar dos veces");
  for (const ruta of CUBIERTAS) assert.ok(existsSync(join(process.cwd(), "src/app/api", ruta, "route.ts")), `la ruta ${ruta} ya no existe: actualizá el soporte`);
});

for (const ruta of CUBIERTAS) test(`control rubros (envíos): ${ruta} no deja ver ni tocar lo de otro perfil`, (t) => CASOS[ruta](t));
