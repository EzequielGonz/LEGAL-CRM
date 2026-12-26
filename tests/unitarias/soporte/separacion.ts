/**
 * Soporte de los controles `control-rubros-*` (25/12): pedir desde un perfil algo de otro y comprobar que no se
 * vea ni se cambie. No es una prueba (el glob `*.test.ts` no la toma).
 *
 * Uso: `const c = await conSesion(t, { tablas })` y después `c.pedir(POST, { ruta, perfil, ... })`. El perfil
 * viaja como lo manda el panel: `?perfil=`, en el cuerpo y en el encabezado `referer`.
 */
import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { SESSION_COOKIE, invalidateSessionVersionCache, signSession } from "@/lib/acceso/session";
import { baseMemoria, type BaseMemoria, type Fila, type OpcionesMemoria } from "./base-memoria";

export type Perfil = "juridico" | "coberturas_medicas" | "agencia_0km" | "marketing";

export const PANEL = "https://panel.prueba.invalid";

export interface Pedir {
  /** Ruta sin parámetros, por ejemplo `/api/campaigns/<id>`. */
  ruta: string;
  /** Desde qué perfil se pide; `null` = sin perfil. */
  perfil: Perfil | null;
  metodo?: string;
  params?: Record<string, string>;
  cuerpo?: Record<string, unknown>;
  consulta?: Record<string, string>;
}

export interface Respuesta {
  status: number;
  texto: string;
}

export interface Contexto {
  base: BaseMemoria;
  pedir(manejador: (req: any, ctx: any) => Response | Promise<Response>, p: Pedir): Promise<Respuesta>;
  /** Foto de las tablas, para comprobar que un pedido rechazado no cambió nada. */
  foto(): Record<string, Fila[]>;
}

export async function conSesion(t: TestContext, opciones: OpcionesMemoria = {}): Promise<Contexto> {
  const base = baseMemoria(t, {
    ...opciones,
    tablas: { access_pin: [{ id: true, session_version: 1 }], ...(opciones.tablas ?? {}) },
    entorno: { SESSION_SECRET: "solo-pruebas-de-separacion", ...(opciones.entorno ?? {}) },
  });
  invalidateSessionVersionCache();
  t.after(() => invalidateSessionVersionCache());
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba-separacion" });

  return {
    base,
    foto: () => structuredClone(base.tablas),
    async pedir(manejador, p) {
      const url = new URL(p.ruta, PANEL);
      const metodo = p.metodo ?? (p.cuerpo ? "POST" : "GET");
      if (p.perfil) url.searchParams.set("perfil", p.perfil);
      for (const [k, v] of Object.entries(p.consulta ?? {})) url.searchParams.set(k, v);
      const headers: Record<string, string> = { cookie: `${SESSION_COOKIE}=${token}`, "content-type": "application/json" };
      if (p.perfil) headers.referer = `${PANEL}/panel/${p.perfil}`;
      const sinCuerpo = metodo === "GET" || metodo === "HEAD";
      const request = new Request(url, {
        method: metodo,
        headers,
        body: sinCuerpo ? undefined : JSON.stringify({ ...(p.perfil ? { perfil: p.perfil } : {}), ...(p.cuerpo ?? {}) }),
      });
      // Algunas rutas leen `request.nextUrl`, como en Next.
      Object.defineProperty(request, "nextUrl", { value: url });
      const params = p.params ?? {};
      const r = await manejador(request, { params: Object.assign(Promise.resolve(params), params) });
      return { status: r.status, texto: await r.text() };
    },
  };
}

/** El pedido desde otro perfil se rechazó de verdad: sin datos del otro, sin cambios y sin salir nada. */
export function nadaDelOtro(c: Contexto, antes: Record<string, Fila[]>, r: Respuesta, marcas: string[]) {
  assert.ok([400, 403, 404].includes(r.status), `tenía que rechazarse y respondió ${r.status}: ${r.texto.slice(0, 200)}`);
  for (const m of marcas) assert.ok(!r.texto.includes(m), `la respuesta muestra algo del otro perfil (${m})`);
  assert.deepEqual(c.base.tablas, antes, "un pedido rechazado no puede cambiar nada");
  assert.equal(c.base.externos().length, 0, "un pedido rechazado no puede salir a ningún proveedor");
}
