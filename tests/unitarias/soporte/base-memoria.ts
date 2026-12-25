/**
 * Soporte de las pruebas `control-*` (25/12): una base falsa CON MEMORIA, que entiende los pedidos que hace
 * `@supabase/supabase-js` (PostgREST) y guarda las filas. Sirve para probar conducta de punta a punta («lo que
 * entra deja esto en la base y sale esto al proveedor») sin atarse a cómo está escrita cada consulta.
 * No es una prueba (el glob `*.test.ts` no la toma).
 *
 * - Tablas: arreglos de filas en memoria. Una tabla que no se cargó está vacía.
 * - Funciones de la base (`rpc`): las define cada prueba; una que falte responde error y queda en `sinSimular`.
 * - Cualquier pedido que no sea a la base va a `externo`. Sin `externo`, falla: nada sale a la red.
 *
 * No imita todo Postgres: sin disparadores, sin valores por defecto (salvo `id` y `created_at`) y sin
 * permisos. Lo que dependa de eso se carga a mano o se prueba en `tests/integracion`.
 */
import { randomUUID } from "node:crypto";
import type { TestContext } from "node:test";

export type Fila = Record<string, any>;

export interface Pedido {
  url: URL;
  metodo: string;
  /** Tabla o `rpc/<nombre>`; null si el pedido no es a la base. */
  tabla: string | null;
  cuerpo: any;
  encabezados: Headers;
}

export interface OpcionesMemoria {
  tablas?: Record<string, Fila[]>;
  funciones?: Record<string, (args: any, tablas: Record<string, Fila[]>) => unknown>;
  /** Columnas que no admiten repetidos, por tabla: un insert repetido responde 23505. */
  unicos?: Record<string, string[]>;
  /** Todo lo que no es la base (Meta, Wasender, IA). */
  externo?: (p: Pedido) => Response | Promise<Response>;
  /** Variables de entorno mientras dura la prueba. */
  entorno?: Record<string, string>;
}

export interface BaseMemoria {
  tablas: Record<string, Fila[]>;
  pedidos: Pedido[];
  /** Pedidos que salieron de la base: lo que iría al proveedor. */
  externos(): Pedido[];
  filas(tabla: string): Fila[];
  sinSimular: string[];
}

export const URL_MEMORIA = "https://prueba.invalid";

const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...extra } });

/** Corta por comas de primer nivel: `a,b(c,d),e` → tres partes. */
function partes(s: string): string[] {
  const out: string[] = [];
  let nivel = 0;
  let comillas = false;
  let actual = "";
  for (const c of s) {
    if (c === '"') comillas = !comillas;
    if (!comillas && c === "(") nivel++;
    if (!comillas && c === ")") nivel--;
    if (c === "," && nivel === 0 && !comillas) {
      out.push(actual);
      actual = "";
    } else actual += c;
  }
  if (actual) out.push(actual);
  return out.map((x) => x.trim()).filter(Boolean);
}

function valorDe(fila: Fila | null | undefined, columna: string): unknown {
  const trozos = columna.split(/->>?/);
  let v: any = fila?.[trozos[0]];
  for (const t of trozos.slice(1)) v = v?.[t.replace(/^'|'$/g, "")];
  return v;
}

const sinComillas = (s: string) => s.replace(/^"(.*)"$/, "$1");

function comparar(a: unknown, b: string): number {
  if (typeof a === "number") return a - Number(b);
  return String(a) < b ? -1 : String(a) > b ? 1 : 0;
}

function cumple(fila: Fila, columna: string, expresion: string): boolean {
  if (expresion.startsWith("not.")) return !cumple(fila, columna, expresion.slice(4));
  const punto = expresion.indexOf(".");
  const op = expresion.slice(0, punto);
  const arg = expresion.slice(punto + 1);
  const v = valorDe(fila, columna);
  switch (op) {
    case "eq":
      return v !== null && v !== undefined && String(v) === sinComillas(arg);
    case "neq":
      return v !== null && v !== undefined && String(v) !== sinComillas(arg);
    case "is":
      return arg === "null" ? v === null || v === undefined : String(v) === arg;
    case "in":
      return v !== null && v !== undefined && partes(arg.slice(1, -1)).map(sinComillas).includes(String(v));
    case "gt":
      return v != null && comparar(v, arg) > 0;
    case "gte":
      return v != null && comparar(v, arg) >= 0;
    case "lt":
      return v != null && comparar(v, arg) < 0;
    case "lte":
      return v != null && comparar(v, arg) <= 0;
    case "like":
    case "ilike": {
      const re = new RegExp(
        "^" + sinComillas(arg).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/[%*]/g, ".*").replace(/_/g, ".") + "$",
        op === "ilike" ? "i" : ""
      );
      return v != null && re.test(String(v));
    }
    case "cs": {
      if (arg.startsWith("{") && !arg.includes(":")) return Array.isArray(v) && partes(arg.slice(1, -1)).every((x) => v.map(String).includes(sinComillas(x)));
      const pedido = JSON.parse(arg);
      return Object.entries(pedido).every(([k, x]) => JSON.stringify((v as any)?.[k]) === JSON.stringify(x));
    }
    default:
      throw new Error(`Filtro no simulado en la base falsa: ${columna}=${expresion}`);
  }
}

/** `or=(a.eq.1,and(b.is.null,c.gt.2))` */
function cumpleLogico(fila: Fila, tipo: "or" | "and", grupo: string): boolean {
  const items = partes(grupo.slice(1, -1)).map((item) => {
    const logico = item.match(/^(not\.)?(or|and)(\(.*\))$/);
    if (logico) {
      const r = cumpleLogico(fila, logico[2] as "or" | "and", logico[3]);
      return logico[1] ? !r : r;
    }
    const punto = item.indexOf(".");
    return cumple(fila, item.slice(0, punto), item.slice(punto + 1));
  });
  return tipo === "or" ? items.some(Boolean) : items.every(Boolean);
}

const RESERVADOS = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);

/** `conversations` → `conversation_id`, `opportunities` → `opportunity_id`. */
const clave = (tabla: string) => `${tabla.replace(/ies$/, "y").replace(/s$/, "")}_id`;

function proyectar(tablas: Record<string, Fila[]>, tabla: string, fila: Fila, select: string | null): Fila | null {
  if (!select) return { ...fila };
  const salida: Fila = { ...fila };
  for (const item of partes(select)) {
    const m = item.match(/^(?:([a-z_0-9]+):)?([a-z_0-9]+)((?:![a-z_0-9]+)*)\((.*)\)$/i);
    if (!m) continue;
    const [, alias, relacion, marcas, adentro] = m;
    const filas = tablas[relacion] ?? [];
    let valor: unknown;
    if (clave(relacion) in fila) {
      const hija = filas.find((f) => f.id === fila[clave(relacion)]);
      valor = hija ? proyectar(tablas, relacion, hija, adentro) : null;
    } else {
      valor = filas.filter((f) => f[clave(tabla)] === fila.id).map((f) => proyectar(tablas, relacion, f, adentro));
    }
    if (marcas.includes("!inner") && (valor === null || (Array.isArray(valor) && !valor.length))) return null;
    salida[alias ?? relacion] = valor;
  }
  return salida;
}

export function baseMemoria(t: TestContext, opciones: OpcionesMemoria = {}): BaseMemoria {
  const tablas: Record<string, Fila[]> = structuredClone(opciones.tablas ?? {});
  const pedidos: Pedido[] = [];
  const sinSimular: string[] = [];

  const entorno = { NEXT_PUBLIC_SUPABASE_URL: URL_MEMORIA, SUPABASE_SERVICE_ROLE_KEY: "valor-de-prueba", ...(opciones.entorno ?? {}) };
  for (const [nombre, valor] of Object.entries(entorno)) {
    const anterior = process.env[nombre];
    t.after(() => {
      if (anterior === undefined) delete process.env[nombre];
      else process.env[nombre] = anterior;
    });
    process.env[nombre] = valor;
  }

  const atender = (tabla: string, metodo: string, url: URL, cuerpo: any, encabezados: Headers): Response => {
    const preferir = encabezados.get("prefer") ?? "";
    const unObjeto = (encabezados.get("accept") ?? "").includes("vnd.pgrst.object");

    if (tabla.startsWith("rpc/")) {
      const nombre = tabla.slice(4);
      const funcion = opciones.funciones?.[nombre];
      if (!funcion) {
        sinSimular.push(tabla);
        return json(404, { code: "PGRST202", message: `Función no simulada en la prueba: ${nombre}` });
      }
      return json(200, funcion(cuerpo ?? Object.fromEntries(url.searchParams), tablas) ?? null);
    }

    const filas = (tablas[tabla] ??= []);
    const filtros = [...url.searchParams].filter(([k]) => !RESERVADOS.has(k) && !k.includes("."));
    const coincide = (f: Fila) =>
      filtros.every(([k, v]) => {
        const logico = k.match(/^(not\.)?(or|and)$/);
        if (logico) return cumpleLogico(f, logico[2] as "or" | "and", v);
        return cumple(f, k, v);
      });

    const responder = (lista: Fila[], status: number, total: number) => {
      const select = url.searchParams.get("select");
      const out = lista.map((f) => proyectar(tablas, tabla, f, select)).filter(Boolean) as Fila[];
      const extra: Record<string, string> = preferir.includes("count=") ? { "content-range": `0-${Math.max(out.length - 1, 0)}/${total}` } : {};
      if (metodo === "HEAD") return new Response(null, { status: 200, headers: extra });
      if (unObjeto) {
        if (out.length !== 1) return json(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${out.length} rows` });
        return json(status, out[0], extra);
      }
      return json(status, out, extra);
    };

    if (metodo === "GET" || metodo === "HEAD") {
      let lista = filas.filter(coincide);
      const orden = url.searchParams.get("order");
      if (orden) {
        const criterios = partes(orden).map((o) => o.split("."));
        lista = [...lista].sort((a, b) => {
          for (const [col, ...mods] of criterios) {
            const va: any = valorDe(a, col);
            const vb: any = valorDe(b, col);
            if (va === vb) continue;
            if (va == null) return mods.includes("nullsfirst") ? -1 : 1;
            if (vb == null) return mods.includes("nullsfirst") ? 1 : -1;
            return (va < vb ? -1 : 1) * (mods.includes("desc") ? -1 : 1);
          }
          return 0;
        });
      }
      const total = lista.length;
      const desde = Number(url.searchParams.get("offset") ?? 0);
      const tope = url.searchParams.get("limit");
      lista = lista.slice(desde, tope === null ? undefined : desde + Number(tope));
      return responder(lista, 200, total);
    }

    const devolver = preferir.includes("return=representation");

    if (metodo === "POST") {
      const nuevas: Fila[] = (Array.isArray(cuerpo) ? cuerpo : [cuerpo]).map((f) => ({ ...f }));
      const conflicto = url.searchParams.get("on_conflict")?.split(",") ?? (preferir.includes("resolution=") ? ["id"] : null);
      const puestas: Fila[] = [];
      for (const nueva of nuevas) {
        const igual = conflicto && filas.find((f) => conflicto.every((c) => f[c] === nueva[c]));
        if (igual) {
          if (preferir.includes("resolution=merge-duplicates")) {
            Object.assign(igual, nueva);
            puestas.push(igual);
          }
          continue;
        }
        const repetida = (opciones.unicos?.[tabla] ?? []).find((c) => nueva[c] != null && filas.some((f) => f[c] === nueva[c]));
        if (repetida) return json(409, { code: "23505", message: `duplicate key value violates unique constraint (${tabla}.${repetida})` });
        const fila = { id: randomUUID(), created_at: new Date().toISOString(), ...nueva };
        filas.push(fila);
        puestas.push(fila);
      }
      return devolver ? responder(puestas, 201, puestas.length) : json(201, undefined);
    }

    if (metodo === "PATCH") {
      const tocadas = filas.filter(coincide);
      for (const f of tocadas) Object.assign(f, cuerpo);
      if (devolver) return responder(tocadas, 200, tocadas.length);
      return new Response(null, { status: 204, headers: preferir.includes("count=") ? { "content-range": `*/${tocadas.length}` } : {} });
    }

    if (metodo === "DELETE") {
      const fuera = filas.filter(coincide);
      tablas[tabla] = filas.filter((f) => !fuera.includes(f));
      return devolver ? responder(fuera, 200, fuera.length) : new Response(null, { status: 204 });
    }

    throw new Error(`Método no simulado: ${metodo} ${tabla}`);
  };

  t.mock.method(globalThis, "fetch", async (entrada: RequestInfo | URL, init: RequestInit = {}) => {
    const pedidoEntero = typeof entrada === "object" && "method" in entrada ? entrada : null;
    const url = new URL(typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url);
    const metodo = (init.method ?? pedidoEntero?.method ?? "GET").toUpperCase();
    const encabezados = new Headers(init.headers ?? pedidoEntero?.headers);
    let cuerpo: any = init.body ?? null;
    if (typeof cuerpo === "string") {
      try {
        cuerpo = JSON.parse(cuerpo);
      } catch {
        // queda como texto
      }
    }
    const esBase = url.origin === URL_MEMORIA && url.pathname.startsWith("/rest/v1/");
    const pedido: Pedido = { url, metodo, tabla: esBase ? url.pathname.slice("/rest/v1/".length) : null, cuerpo, encabezados };
    pedidos.push(pedido);
    if (esBase) return atender(pedido.tabla!, metodo, url, cuerpo, encabezados);
    if (opciones.externo) return opciones.externo(pedido);
    throw new Error(`Pedido inesperado durante la prueba: ${metodo} ${url.host}${url.pathname}`);
  });

  return {
    get tablas() {
      return tablas;
    },
    pedidos,
    externos: () => pedidos.filter((p) => p.tabla === null),
    filas: (tabla) => tablas[tabla] ?? [],
    sinSimular,
  };
}
