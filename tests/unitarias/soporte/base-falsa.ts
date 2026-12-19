/**
 * Soporte de pruebas (19/12, plan de errores de Supabase, tanda 0): una base falsa para comprobar qué hace el
 * código cuando la base falla. No es una prueba (el glob `*.test.ts` no la toma); la importan las pruebas.
 *
 * - `clienteFalso(reglas)`: un cliente con `from(tabla)` y `rpc(nombre)` encadenables que responde
 *   `{ data, error, count }` según la tabla, el método y, si hace falta, la consulta. Para las funciones que
 *   reciben `supabase` por parámetro.
 * - `fetchFalso(t, reglas)`: para el código que crea su propio cliente (`createAdminClient`). Pone las
 *   variables de entorno y reemplaza `globalThis.fetch` mientras dura la prueba (el mismo truco de
 *   `campanas-pausa-meta.test.ts`). Anota cada pedido, así se puede comprobar «no hubo POST» o «un solo envío».
 *
 * Sin datos personales: teléfonos y nombres de las pruebas son inventados.
 */
import type { TestContext } from "node:test";
import type { createAdminClient } from "@/lib/supabase/admin";

type Db = ReturnType<typeof createAdminClient>;

export type ErrorFalso = { message?: string; code?: string };

export interface RespuestaFalsa {
  data?: unknown;
  error?: ErrorFalso | null;
  count?: number | null;
}

export type MetodoFalso = "select" | "insert" | "update" | "upsert" | "delete" | "rpc";

export interface LlamadaFalsa {
  /** Nombre de la tabla, o `rpc:<nombre>` para una función. */
  tabla: string;
  metodo: MetodoFalso | null;
  /** Argumentos del método principal (por ejemplo, las opciones de `select` o los cambios de `update`). */
  args: unknown[];
  /** Filtros y modificadores, en orden (`eq`, `in`, `order`, `maybeSingle`…). */
  cadena: { nombre: string; args: unknown[] }[];
}

export interface ReglaCliente {
  tabla: string;
  metodo?: MetodoFalso;
  /** Para distinguir dos consultas a la misma tabla (por ejemplo, la lista y el conteo). */
  cuando?: (l: LlamadaFalsa) => boolean;
  responde: RespuestaFalsa | ((l: LlamadaFalsa) => RespuestaFalsa);
  /** Cuántas veces se aplica la regla; sin número, siempre. */
  veces?: number;
}

/** Una falla de la base (por defecto, un error interno de Postgres). */
export const falla = (code = "XX000", message = "falla de prueba de la base"): RespuestaFalsa => ({ error: { code, message }, data: null, count: null });

/** La tabla todavía no existe (PostgREST nuevo responde PGRST205). */
export const tablaFaltante = (): RespuestaFalsa => falla("PGRST205", "Could not find the table in the schema cache");

/** ¿La consulta pide un conteo (`select(..., { count })`)? */
export function esConteo(l: LlamadaFalsa): boolean {
  const opciones = l.metodo === "select" ? (l.args[1] as { count?: string } | undefined) : undefined;
  return !!opciones?.count;
}

/** ¿La cadena de la consulta usó este modificador o filtro? */
export function usa(l: LlamadaFalsa, nombre: string): boolean {
  return l.cadena.some((c) => c.nombre === nombre);
}

const PRINCIPALES = new Set<string>(["select", "insert", "update", "upsert", "delete"]);

export function clienteFalso(reglas: ReglaCliente[] = []): Db & { llamadas: LlamadaFalsa[] } {
  const llamadas: LlamadaFalsa[] = [];
  const usos = new Map<ReglaCliente, number>();

  const responder = (l: LlamadaFalsa) => {
    const regla = reglas.find(
      (r) =>
        r.tabla === l.tabla &&
        (!r.metodo || r.metodo === l.metodo) &&
        (!r.cuando || r.cuando(l)) &&
        (r.veces === undefined || (usos.get(r) ?? 0) < r.veces)
    );
    if (regla) usos.set(regla, (usos.get(regla) ?? 0) + 1);
    const una = usa(l, "maybeSingle") || usa(l, "single");
    const r = regla ? (typeof regla.responde === "function" ? regla.responde(l) : regla.responde) : {};
    const error = r.error ?? null;
    return {
      data: "data" in r ? r.data : error ? null : una ? null : [],
      error,
      count: "count" in r ? (r.count ?? null) : error ? null : 0,
      status: error ? 500 : 200,
      statusText: error ? "Error" : "OK",
    };
  };

  const consulta = (l: LlamadaFalsa): unknown => {
    llamadas.push(l);
    const proxy: unknown = new Proxy(
      {},
      {
        get(_objetivo, prop) {
          if (prop === "then") {
            return (ok?: (v: unknown) => unknown, mal?: (e: unknown) => unknown) => Promise.resolve().then(() => responder(l)).then(ok, mal);
          }
          if (typeof prop === "symbol") return undefined;
          return (...args: unknown[]) => {
            if (l.metodo === null && PRINCIPALES.has(prop)) {
              l.metodo = prop as MetodoFalso;
              l.args = args;
            } else {
              l.cadena.push({ nombre: prop, args });
            }
            return proxy;
          };
        },
      }
    );
    return proxy;
  };

  const cliente = {
    llamadas,
    from(tabla: string) {
      return consulta({ tabla, metodo: null, args: [], cadena: [] });
    },
    rpc(nombre: string, args?: unknown) {
      return consulta({ tabla: `rpc:${nombre}`, metodo: "rpc", args: [args], cadena: [] });
    },
  };
  return cliente as unknown as Db & { llamadas: LlamadaFalsa[] };
}

export interface PedidoFalso {
  url: URL;
  metodo: string;
  /** Tabla de `/rest/v1/<tabla>` (o `rpc/<nombre>`); null si el pedido no es a la base. */
  tabla: string | null;
  cuerpo: unknown;
  encabezados: Headers;
}

export interface ReglaFetch {
  /** Tabla (`campaigns`) o función (`rpc/claim_manual_send`). */
  tabla: string;
  metodo?: "GET" | "HEAD" | "POST" | "PATCH" | "DELETE";
  cuando?: (p: PedidoFalso) => boolean;
  /** Responde con este error (por defecto, HTTP 500). */
  falla?: ErrorFalso & { status?: number };
  /** Cuerpo de la respuesta: lista de filas, objeto o valor de una función. Por defecto, lista vacía. */
  filas?: unknown;
  /** Total para el encabezado `content-range` (los conteos). */
  conteo?: number;
  veces?: number;
}

export const URL_BASE_FALSA = "https://prueba.invalid";

/**
 * Reemplaza `fetch` durante la prueba. Los pedidos a la base se responden con las reglas (sin regla: lista
 * vacía y conteo 0). Cualquier otro pedido va a `externo`; si no hay, la prueba falla con un error claro.
 */
export function fetchFalso(
  t: TestContext,
  reglas: ReglaFetch[] = [],
  opciones: { externo?: (p: PedidoFalso) => Response | Promise<Response>; entorno?: Record<string, string> } = {}
): { pedidos: PedidoFalso[] } {
  const entorno: Record<string, string> = {
    NEXT_PUBLIC_SUPABASE_URL: URL_BASE_FALSA,
    SUPABASE_SERVICE_ROLE_KEY: "valor-de-prueba",
    ...(opciones.entorno ?? {}),
  };
  for (const [clave, valor] of Object.entries(entorno)) {
    const anterior = process.env[clave];
    t.after(() => {
      if (anterior === undefined) delete process.env[clave];
      else process.env[clave] = anterior;
    });
    process.env[clave] = valor;
  }

  const pedidos: PedidoFalso[] = [];
  const usos = new Map<ReglaFetch, number>();
  const base = new URL(URL_BASE_FALSA);

  t.mock.method(globalThis, "fetch", async (entrada: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url);
    const metodo = (init.method ?? "GET").toUpperCase();
    const encabezados = new Headers(init.headers);
    let cuerpo: unknown = init.body ?? null;
    if (typeof cuerpo === "string") {
      try {
        cuerpo = JSON.parse(cuerpo);
      } catch {
        // queda como texto
      }
    }
    const esBase = url.host === base.host && url.pathname.startsWith("/rest/v1/");
    const pedido: PedidoFalso = { url, metodo, tabla: esBase ? url.pathname.slice("/rest/v1/".length) : null, cuerpo, encabezados };
    pedidos.push(pedido);

    if (!esBase) {
      if (opciones.externo) return opciones.externo(pedido);
      throw new Error(`Pedido inesperado durante la prueba: ${metodo} ${url.host}${url.pathname}`);
    }

    const regla = reglas.find(
      (r) =>
        r.tabla === pedido.tabla &&
        (!r.metodo || r.metodo === metodo) &&
        (!r.cuando || r.cuando(pedido)) &&
        (r.veces === undefined || (usos.get(r) ?? 0) < r.veces)
    );
    if (regla) usos.set(regla, (usos.get(regla) ?? 0) + 1);

    if (regla?.falla) {
      const { status = 500, code = "XX000", message = "falla de prueba de la base" } = regla.falla;
      return Response.json({ code, message, details: null, hint: null }, { status });
    }

    let datos: unknown = regla && "filas" in regla ? regla.filas : [];
    const unaFila = (encabezados.get("accept") ?? "").includes("vnd.pgrst.object");
    if (unaFila && Array.isArray(datos)) {
      if (!datos.length) return Response.json({ code: "PGRST116", message: "No hay filas", details: null, hint: null }, { status: 406 });
      datos = datos[0];
    }
    const total = regla?.conteo ?? (Array.isArray(datos) ? datos.length : datos === null ? 0 : 1);
    const headers = { "content-type": "application/json", "content-range": total > 0 ? `0-${total - 1}/${total}` : "*/0" };
    if (metodo === "HEAD") return new Response(null, { status: 200, headers });
    return new Response(JSON.stringify(datos ?? null), { status: 200, headers });
  });

  return { pedidos };
}
