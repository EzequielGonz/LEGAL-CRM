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
 * Como Postgres: `select` devuelve solo lo pedido (salvo `*`), un NULL no cumple `eq`, `not.eq` ni `not.in`,
 * `order ... desc` pone primero los NULL y un insert de varias filas con una repetida no guarda ninguna.
 * Con `esquema`, además, rechaza columnas que no existen (42703 al leer, PGRST204 al escribir) y valores
 * fuera de la lista (22P02 en enumerados, 23514 en restricciones `check`).
 *
 * No imita todo Postgres: sin disparadores, sin valores por defecto (salvo `id`, `created_at` y `porDefecto`)
 * y sin permisos. Un filtro sobre una tabla embebida (`conversations.channels.type`, también con alias y con `or`)
 * vale solo al leer y, como PostgREST, saca la fila de arriba únicamente si la relación lleva `!inner`. Si la relación
 * no está en el `select`, o se escribe con un filtro así, responde error y queda en `sinSimular`.
 * Lo que dependa de eso se carga a mano o se prueba en `tests/integracion`.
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

export interface EsquemaTabla {
  columnas: string[];
  /** Columnas de un tipo enumerado: otro valor responde 22P02, al filtrar y al escribir. */
  enumerados?: Record<string, string[]>;
  /** Columnas con `check (... in (...))`: otro valor responde 23514 al escribir. */
  restricciones?: Record<string, string[]>;
}

export interface OpcionesMemoria {
  /** Columnas y valores que existen, por tabla. Una tabla sin declarar acepta cualquier cosa. */
  esquema?: Record<string, EsquemaTabla>;
  tablas?: Record<string, Fila[]>;
  funciones?: Record<string, (args: any, tablas: Record<string, Fila[]>) => unknown>;
  /**
   * Claves que no admiten repetidos, por tabla (`"telefono"` o compuesta, `"contact_id,channel_id"`): un insert
   * repetido responde 23505. Un `on_conflict` que no sea `id` ni una de estas responde 42P10, como Postgres.
   */
  unicos?: Record<string, string[]>;
  /** Claves únicas de índice parcial: frenan el repetido igual, pero no sirven para `on_conflict` (42P10). */
  parciales?: Record<string, string[]>;
  /** Valores por defecto de la base, por tabla: se completan en cada insert que no los traiga. */
  porDefecto?: Record<string, Fila>;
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

/** Lógica de tres valores, como SQL: `null` es «no se sabe», también negado, y la fila no entra. */
type Logico = boolean | null;

function cumple(fila: Fila, columna: string, expresion: string): Logico {
  if (expresion.startsWith("not.")) {
    const r = cumple(fila, columna, expresion.slice(4));
    return r === null ? null : !r;
  }
  const punto = expresion.indexOf(".");
  const op = expresion.slice(0, punto);
  const arg = expresion.slice(punto + 1);
  const v = valorDe(fila, columna);
  if (op !== "is" && (v === null || v === undefined)) return null;
  switch (op) {
    case "eq":
      return String(v) === sinComillas(arg);
    case "neq":
      return String(v) !== sinComillas(arg);
    case "is":
      return arg === "null" ? v === null || v === undefined : String(v) === arg;
    case "in":
      return partes(arg.slice(1, -1)).map(sinComillas).includes(String(v));
    case "gt":
      return comparar(v, arg) > 0;
    case "gte":
      return comparar(v, arg) >= 0;
    case "lt":
      return comparar(v, arg) < 0;
    case "lte":
      return comparar(v, arg) <= 0;
    case "like":
    case "ilike": {
      const re = new RegExp(
        "^" + sinComillas(arg).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/[%*]/g, ".*").replace(/_/g, ".") + "$",
        op === "ilike" ? "i" : ""
      );
      return re.test(String(v));
    }
    case "imatch":
      return new RegExp(sinComillas(arg), "i").test(String(v ?? ""));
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
function cumpleLogico(fila: Fila, tipo: "or" | "and", grupo: string): Logico {
  const items = partes(grupo.slice(1, -1)).map((item): Logico => {
    const logico = item.match(/^(not\.)?(or|and)(\(.*\))$/);
    if (logico) {
      const r = cumpleLogico(fila, logico[2] as "or" | "and", logico[3]);
      return logico[1] && r !== null ? !r : r;
    }
    const punto = item.indexOf(".");
    return cumple(fila, item.slice(0, punto), item.slice(punto + 1));
  });
  const decide = tipo === "or";
  if (items.includes(decide)) return decide;
  return items.includes(null) ? null : !decide;
}

const esLogico = (k: string) => /^(not\.)?(or|and)$/.test(k);
/** `relacion.columna` (o `relacion.or`): filtra la tabla embebida, no la fila. */
const esEmbebido = (k: string) => k.includes(".") && !esLogico(k);

type Filtros = [string, string][];

/** Los filtros de la propia fila; los de sus tablas embebidas los aplica `proyectar`. */
function cumpleTodos(fila: Fila, filtros: Filtros): boolean {
  return filtros.every(([k, v]) => {
    if (esEmbebido(k)) return true;
    if (!esLogico(k)) return cumple(fila, k, v) === true;
    const r = cumpleLogico(fila, k.endsWith("or") ? "or" : "and", v);
    return k.startsWith("not.") ? r === false : r === true;
  });
}

const RESERVADOS = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);

const RELACION = /^(?:([a-z_0-9]+):)?([a-z_0-9]+)((?:![a-z_0-9]+)*)\((.*)\)$/i;

/** Un elemento del `select` que no es una relación: `col`, `alias:col`, `col::text`, `col->>clave`. */
function columnaPedida(item: string): { nombre: string; ruta: string; base: string } {
  const [, alias, resto] = item.match(/^(?:([A-Za-z_0-9]+):(?!:))?(.*)$/)!;
  const ruta = resto.replace(/::[a-z_0-9]+(\[\])?$/i, "");
  const trozos = ruta.split(/->>?/);
  return { nombre: alias ?? trozos[trozos.length - 1].replace(/^'|'$/g, ""), ruta, base: trozos[0] };
}

interface Rechazo {
  status: number;
  code: string;
  message: string;
}

const sinColumna = (tabla: string, columna: string): Rechazo => ({ status: 400, code: "42703", message: `column ${tabla}.${columna} does not exist` });

function revisarSelect(esquema: Record<string, EsquemaTabla>, tabla: string, select: string): Rechazo | null {
  for (const item of partes(select)) {
    const m = item.match(RELACION);
    if (m) {
      const r = revisarSelect(esquema, m[2], m[4]);
      if (r) return r;
    } else if (item !== "*" && item !== "count" && !item.includes("(")) {
      const { base } = columnaPedida(item);
      if (esquema[tabla] && !esquema[tabla].columnas.includes(base)) return sinColumna(tabla, base);
    }
  }
  return null;
}

/** La tabla embebida a la que apunta un filtro y su columna; null si esa relación no está en el `select`. */
function embebida(select: string, k: string): { tabla: string; columna: string } | null {
  const [nombre, ...resto] = k.split(".");
  const columna = resto.join(".");
  const m = partes(select).map((item) => item.match(RELACION)).find((x) => x && (x[1] ?? x[2]) === nombre);
  if (!m) return null;
  return esEmbebido(columna) ? embebida(m[4], columna) : { tabla: m[2], columna };
}

/** Los filtros simples de un parámetro, abriendo los grupos `or` / `and`. */
function hojas(k: string, v: string): [string, string][] {
  if (!/^(not\.)?(or|and)$/.test(k)) return [[k, v]];
  return partes(v.slice(1, -1)).flatMap((item) => {
    const logico = item.match(/^((?:not\.)?(?:or|and))(\(.*\))$/);
    if (logico) return hojas(logico[1], logico[2]);
    const punto = item.indexOf(".");
    return hojas(item.slice(0, punto), item.slice(punto + 1));
  });
}

function revisarLectura(esquema: Record<string, EsquemaTabla>, tabla: string, url: URL): Rechazo | null {
  const select = url.searchParams.get("select");
  if (select) {
    const r = revisarSelect(esquema, tabla, select);
    if (r) return r;
  }
  const filtros = [...url.searchParams].filter(([k]) => !RESERVADOS.has(k) && !/\.(order|limit|offset)$/.test(k));
  for (const [k, v] of filtros.filter(([k]) => esEmbebido(k))) {
    const e = embebida(select ?? "", k);
    const r = e && revisarFiltro(esquema, e.tabla, e.columna, v);
    if (r) return r;
  }
  const def = esquema[tabla];
  if (!def) return null;
  for (const orden of partes(url.searchParams.get("order") ?? "")) {
    const base = orden.split(".")[0].split(/->>?/)[0];
    if (!orden.includes("(") && !def.columnas.includes(base)) return sinColumna(tabla, base);
  }
  for (const [k, v] of filtros.filter(([k]) => !esEmbebido(k))) {
    const r = revisarFiltro(esquema, tabla, k, v);
    if (r) return r;
  }
  return null;
}

function revisarFiltro(esquema: Record<string, EsquemaTabla>, tabla: string, parametro: string, valor: string): Rechazo | null {
  const def = esquema[tabla];
  if (!def) return null;
  for (const [k, v] of hojas(parametro, valor)) {
    const base = k.split(/->>?/)[0];
    if (!def.columnas.includes(base)) return sinColumna(tabla, base);
    const validos = def.enumerados?.[k];
    if (!validos) continue;
    const [, op, arg] = v.match(/^(?:not\.)?([a-z]+)\.(.*)$/s) ?? [];
    const valores = op === "in" ? partes(arg.slice(1, -1)) : op === "eq" || op === "neq" ? [arg] : [];
    const malo = valores.map(sinComillas).find((x) => !validos.includes(x));
    if (malo !== undefined) return { status: 400, code: "22P02", message: `invalid input value for enum ${tabla}.${k}: "${malo}"` };
  }
  return null;
}

function revisarEscritura(esquema: Record<string, EsquemaTabla>, tabla: string, filas: Fila[]): Rechazo | null {
  const def = esquema[tabla];
  if (!def) return null;
  for (const [columna, valor] of filas.flatMap((f) => Object.entries(f ?? {}))) {
    if (!def.columnas.includes(columna))
      return { status: 400, code: "PGRST204", message: `Could not find the '${columna}' column of '${tabla}' in the schema cache` };
    if (valor === null || valor === undefined) continue;
    if (def.enumerados?.[columna] && !def.enumerados[columna].includes(String(valor)))
      return { status: 400, code: "22P02", message: `invalid input value for enum ${tabla}.${columna}: "${valor}"` };
    if (def.restricciones?.[columna] && !def.restricciones[columna].includes(String(valor)))
      return { status: 400, code: "23514", message: `new row for relation "${tabla}" violates check constraint on ${columna}` };
  }
  return null;
}

/** `conversations` → `conversation_id`, `opportunities` → `opportunity_id`. */
const clave = (tabla: string) => `${tabla.replace(/ies$/, "y").replace(/s$/, "")}_id`;

/** Lo pedido de una fila, o null si le falta una relación `!inner`. `filtros`: los de sus tablas embebidas, sin abrir. */
function proyectar(tablas: Record<string, Fila[]>, tabla: string, fila: Fila, select: string | null, filtros: Filtros): Fila | null {
  if (!select) return { ...fila };
  const items = partes(select);
  const salida: Fila = items.includes("*") ? { ...fila } : {};
  for (const item of items) {
    const m = item.match(RELACION);
    if (!m) {
      if (item !== "*" && !item.includes("(")) {
        const { nombre, ruta } = columnaPedida(item);
        salida[nombre] = valorDe(fila, ruta) ?? null;
      }
      continue;
    }
    const [, alias, relacion, marcas, adentro] = m;
    const prefijo = `${alias ?? relacion}.`;
    const suyos = filtros.filter(([k]) => k.startsWith(prefijo)).map(([k, v]): [string, string] => [k.slice(prefijo.length), v]);
    const filas = (tablas[relacion] ?? []).filter((f) => cumpleTodos(f, suyos));
    let valor: unknown;
    if (clave(relacion) in fila) {
      const hija = filas.find((f) => f.id === fila[clave(relacion)]);
      valor = hija ? proyectar(tablas, relacion, hija, adentro, suyos) : null;
    } else {
      valor = filas.filter((f) => f[clave(tabla)] === fila.id).map((f) => proyectar(tablas, relacion, f, adentro, suyos)).filter(Boolean);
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

    const rechazar = (r: Rechazo) => json(r.status, { code: r.code, message: r.message });

    // El orden y el tope de una relación embebida se ignoran; un filtro que no se puede aplicar, no: haría pasar
    // pruebas que no deberían.
    const select = url.searchParams.get("select");
    const filtros = [...url.searchParams].filter(([k]) => !RESERVADOS.has(k) && !/\.(order|limit|offset)$/.test(k));
    const lectura = metodo === "GET" || metodo === "HEAD";
    const embebido = filtros.map(([k]) => k).find((k) => esEmbebido(k) && (!lectura || !embebida(select ?? "", k)));
    if (embebido) {
      sinSimular.push(`${tabla}?${embebido}`);
      return json(400, { code: "PRUEBA_NO_SIMULADO", message: `Filtro sobre tabla embebida no simulado: ${tabla}?${embebido}` });
    }
    const esquema = opciones.esquema ?? {};
    const malaLectura = revisarLectura(esquema, tabla, url);
    if (malaLectura) return rechazar(malaLectura);

    const filas = (tablas[tabla] ??= []);
    const coincide = (f: Fila) => cumpleTodos(f, filtros);

    const responder = (lista: Fila[], status: number, total: number) => {
      const out = lista.map((f) => proyectar(tablas, tabla, f, select, filtros)).filter(Boolean) as Fila[];
      const extra: Record<string, string> = preferir.includes("count=") ? { "content-range": `0-${Math.max(out.length - 1, 0)}/${total}` } : {};
      if (metodo === "HEAD") return new Response(null, { status: 200, headers: extra });
      if (unObjeto) {
        if (out.length !== 1) return json(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${out.length} rows` });
        return json(status, out[0], extra);
      }
      return json(status, out, extra);
    };

    if (lectura) {
      // Lo que cae por un `!inner` tampoco cuenta ni ocupa lugar en la página.
      let lista = filas.filter((f) => coincide(f) && proyectar(tablas, tabla, f, select, filtros));
      const orden = url.searchParams.get("order");
      if (orden) {
        const criterios = partes(orden).map((o) => o.split("."));
        lista = [...lista].sort((a, b) => {
          for (const [col, ...mods] of criterios) {
            const va: any = valorDe(a, col);
            const vb: any = valorDe(b, col);
            if (va === vb || (va == null && vb == null)) continue;
            // Como Postgres: sin indicarlo, los NULL van al final al subir y al principio al bajar.
            const nulosPrimero = mods.includes("nullsfirst") || (mods.includes("desc") && !mods.includes("nullslast"));
            if (va == null) return nulosPrimero ? -1 : 1;
            if (vb == null) return nulosPrimero ? 1 : -1;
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
      const malaEscritura = revisarEscritura(esquema, tabla, nuevas);
      if (malaEscritura) return rechazar(malaEscritura);
      const enConflicto = url.searchParams.get("on_conflict");
      if (enConflicto && enConflicto !== "id") {
        const pedidas = enConflicto.split(",").sort().join(",");
        if (!(opciones.unicos?.[tabla] ?? []).some((u) => u.split(",").sort().join(",") === pedidas))
          return json(400, { code: "42P10", message: `there is no unique or exclusion constraint matching the ON CONFLICT specification (${tabla}.${enConflicto})` });
      }
      // La sentencia entera o nada: se prepara todo y se aplica recién si ninguna fila choca.
      const puestas: Fila[] = [];
      const agregadas: Fila[] = [];
      const mezclas: [Fila, Fila][] = [];
      const claves = [...(opciones.unicos?.[tabla] ?? []), ...(opciones.parciales?.[tabla] ?? [])];
      for (const nueva of nuevas) {
        const vistas = [...filas, ...agregadas];
        const igual = conflicto && vistas.find((f) => conflicto.every((c) => nueva[c] != null && f[c] === nueva[c]));
        if (igual) {
          if (preferir.includes("resolution=merge-duplicates")) {
            mezclas.push([igual, nueva]);
            puestas.push(igual);
          }
          continue;
        }
        const repetida = claves.find((clave) => {
          const columnas = clave.split(",");
          return columnas.every((c) => nueva[c] != null) && vistas.some((f) => columnas.every((c) => f[c] === nueva[c]));
        });
        if (repetida) return json(409, { code: "23505", message: `duplicate key value violates unique constraint (${tabla}.${repetida})` });
        const fila = { id: randomUUID(), created_at: new Date().toISOString(), ...(opciones.porDefecto?.[tabla] ?? {}), ...nueva };
        agregadas.push(fila);
        puestas.push(fila);
      }
      for (const [fila, cambios] of mezclas) Object.assign(fila, cambios);
      filas.push(...agregadas);
      return devolver ? responder(puestas, 201, puestas.length) : json(201, undefined);
    }

    if (metodo === "PATCH") {
      const malaEscritura = revisarEscritura(esquema, tabla, [cuerpo]);
      if (malaEscritura) return rechazar(malaEscritura);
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

const AREAS = ["civil", "penal", "agencia_0km", "coberturas_medicas", "marketing"];
const CANALES = ["whatsapp", "instagram", "facebook", "landing", "database_import"];
const ESTADOS_CHARLA = ["nuevo", "en_conversacion", "esperando_respuesta_prospecto", "calificando", "calificado", "no_califica", "agendado", "cerrado_ganado", "cerrado_perdido", "requiere_atencion_humana"];
const ENTREGA = ["enviado", "entregado", "leido", "fallido"];
const columnas = (s: string) => s.split(" ");

/**
 * Las tablas del chat como las dejan `tests/integracion/sql/01_estructura_previa_etapa1.sql` y
 * `supabase/migrations/`: columnas, valores, claves únicas y valores por defecto. Se usa con
 * `baseMemoria(t, { ...REGLAS_CHAT, ... })`. Una migración que agregue columnas a estas tablas se suma acá.
 */
export const REGLAS_CHAT: Pick<OpcionesMemoria, "esquema" | "unicos" | "parciales" | "porDefecto"> = {
  esquema: {
    messages: {
      columnas: columnas(
        "id conversation_id sender_type direction body external_message_id metadata created_at message_type duplicate_of delivery_status delivery_status_at delivery_error origin audio_texto audio_texto_estado audio_texto_idioma audio_texto_detalle audio_texto_at audio_seg audio_tokens audio_ms"
      ),
      enumerados: { sender_type: ["prospecto", "agente_ia", "admin"], direction: ["entrante", "saliente"] },
      restricciones: {
        delivery_status: ENTREGA,
        origin: ["respuesta_entrante", "inicio_campana", "seguimiento", "reagendamiento", "inicio_cita", "recuperacion", "atencion_humana", "recordatorio_cita"],
        audio_texto_estado: ["hecha", "no_se_entiende", "demasiado_largo", "error"],
      },
    },
    campaign_contacts: {
      columnas: columnas("id campaign_id contact_id status sent_at responded_at error message_id priority queued_at claim_token claimed_at send_started_at attempts send_uncertain review_reason diferido_hasta"),
      enumerados: { status: ["pendiente", "enviando", "enviado", "entregado", "leido", "respondio", "fallo", "opt_out", "revisar"] },
    },
    conversations: {
      columnas: columnas(
        "id contact_id channel_id area status ai_enabled last_message_at created_at intake_step line_id ai_ack_token ai_ack_expires_at human_takeover_at text_request_at turn_rescue_at wasender_line_id wasender_toma_automatica_at"
      ),
      enumerados: { area: AREAS, status: ESTADOS_CHARLA },
    },
    contacts: {
      columnas: columnas(
        "id area full_name phone email source first_channel_id campaign_id status qualification_data meets_criteria assigned_studio_id notes created_at updated_at dni_cuil imported_base_id derived_at rubro_id phone_original base_text"
      ),
      enumerados: {
        area: AREAS,
        status: ESTADOS_CHARLA,
        source: ["organico_instagram", "organico_facebook", "organico_whatsapp", "anuncio_instagram", "anuncio_facebook", "landing", "base_de_datos", "google_maps"],
      },
    },
    contact_identities: {
      columnas: columnas("id contact_id area channel_type external_user_id created_at"),
      enumerados: { area: AREAS, channel_type: CANALES },
    },
    channels: {
      columnas: columnas("id area type label external_id phone_number is_connected config created_at"),
      enumerados: { area: AREAS, type: CANALES },
    },
    // `created_at` no existe en estas dos: se lista porque la base falsa lo completa en cada insert.
    message_status_events: {
      columnas: columnas("id received_at external_message_id status status_at recipient errors raw created_at"),
      restricciones: { status: ENTREGA },
    },
    webhook_quarantine: {
      columnas: columnas("id received_at source reason account_id payload detail reviewed_at reviewed_action note rubro_id created_at"),
      restricciones: {
        source: ["whatsapp", "meta"],
        reason: ["firma_invalida", "firma_ausente", "linea_no_asignada", "error_procesamiento"],
      },
    },
  },
  unicos: {
    channels: ["area,type"],
    conversations: ["contact_id,channel_id"],
    contact_identities: ["area,channel_type,external_user_id"],
    campaign_contacts: ["campaign_id,contact_id"],
    message_attachments: ["message_id,position"],
  },
  // Índices parciales: frenan el repetido, pero no sirven para `on_conflict`.
  parciales: { messages: ["external_message_id"], contacts: ["area,phone"] },
  porDefecto: {
    messages: { metadata: {}, message_type: "text", duplicate_of: null, delivery_status: null },
    conversations: { status: "nuevo", ai_enabled: true, line_id: null },
    contacts: { status: "nuevo", qualification_data: {} },
  },
};
