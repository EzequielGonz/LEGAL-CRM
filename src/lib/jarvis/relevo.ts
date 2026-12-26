/**
 * Relevo entre modelos (25/12, plan página 19). Sin red ni base propias: todo lo de afuera entra como función, así
 * las pruebas simulan proveedor agotado, respuesta vacía y cortes sin llamar a ningún modelo.
 *
 * Reglas:
 *  - Antes de empezar, un proveedor sin clave, sin saldo o en su tope se descarta y se prueba el otro, dentro de su tope.
 *  - Cada proveedor se usa una vez por pedido: nunca hay ida y vuelta. Si el otro no se puede usar y la falla fue
 *    pasajera, se repite una sola vez con el mismo. Como mucho, dos intentos y con el tiempo que queda.
 *  - Lo ya guardado (propuestas, borradores, pedidos) pasa con su identificador al que releva y no se crea de nuevo.
 *  - Si algo quedó sin saberse, no se repite nada: se contesta por reglas y queda a conciliar.
 */
import { createHash } from "node:crypto";
import { esFallaTransitoria } from "@/lib/ai-agent/reintento";
import { esFallaDeBase } from "@/lib/base/resultado";
import type { MotorClaude } from "@/lib/ia/motor";
import { TopeDeGastoError } from "@/lib/ia/gasto-turno";
import type { RespaldoListo } from "@/lib/jarvis/respaldo-servidor";
import { causaDeRespaldo, MARGEN_MINIMO_RESPALDO_MS, type CausaRespaldo } from "@/lib/jarvis/respaldo";

export type ProveedorTurno = "gemini" | "claude";
export const MAX_INTENTOS_TURNO = 2;

export interface MotorTurno {
  proveedor: ProveedorTurno;
  claude: MotorClaude | null;
  /** Para el registro de uso (respaldo o agente barato). */
  etiqueta: string | null;
  /** Lo que se le explica al dueño junto con la respuesta. */
  aviso: string | null;
  respaldo: boolean;
}

/** Lo que ya quedó guardado y pasa al que releva. */
export interface LoGuardado<P = unknown, B = unknown> {
  propuestas: P[];
  enlaces: { href: string; texto: string }[];
  borradores: B[];
  pedidos: number;
  /** Identificadores de esos pedidos en la Bandeja, para seguir desde ellos. */
  pedidosIds?: string[];
  /** Claves de lo hecho (`claveDeHecho`): esas herramientas no se vuelven a correr. */
  hechas: string[];
  /** Guardados que se cortaron sin saberse si entraron. */
  inciertas: string[];
}

export interface IntentoTurno {
  proveedor: ProveedorTurno;
  resultado: "respondio" | "descartado" | "fallo";
  motivo: string | null;
}

export type DecisionRelevo = { tipo: "otro"; proveedor: ProveedorTurno } | { tipo: "mismo" } | { tipo: "reglas"; motivo: string };

/** Qué hacer después de una falla. `otroDisponible` null = todavía no se probó si se puede usar. Pura. */
export function decidirRelevo(e: { fallo: ProveedorTurno; usados: readonly ProveedorTurno[]; intentos: number; causa: CausaRespaldo | null; pasajera: boolean; inciertas: number; restanteMs: number; otroDisponible: boolean | null }): DecisionRelevo {
  if (e.inciertas > 0) return { tipo: "reglas", motivo: "hay un guardado sin confirmar" };
  if (e.intentos >= MAX_INTENTOS_TURNO) return { tipo: "reglas", motivo: "ya se probó dos veces" };
  if (e.restanteMs < MARGEN_MINIMO_RESPALDO_MS) return { tipo: "reglas", motivo: "no queda tiempo" };
  // Un pedido que Gemini rechaza por mal formado (400) fallaría igual del otro lado.
  if (e.fallo === "gemini" && !e.causa) return { tipo: "reglas", motivo: "el error no justifica el relevo" };
  const otro: ProveedorTurno = e.fallo === "gemini" ? "claude" : "gemini";
  if (!e.usados.includes(otro) && e.otroDisponible !== false) return { tipo: "otro", proveedor: otro };
  if (e.pasajera) return { tipo: "mismo" };
  return { tipo: "reglas", motivo: "no hay otro proveedor disponible" };
}

/** Se terminaron los proveedores: la ruta contesta por reglas con lo que quedó guardado. */
export class RelevoAgotadoError<P = unknown, B = unknown> extends Error {
  constructor(
    /** La falla que explica la respuesta (la de Gemini si se descartó antes de empezar). */
    readonly causa: unknown,
    readonly guardado: LoGuardado<P, B> | null,
    /** Por qué no respondió el otro proveedor, si hay que contarlo. */
    readonly aviso: string | null,
    readonly intentos: IntentoTurno[],
  ) {
    super(String((causa as Error | null)?.message ?? "sin proveedor de IA"));
    this.name = "RelevoAgotadoError";
  }
}

/** Error que representa un descarte previo, con el nombre que ya entiende `motivoDeFalla`. Pura. */
export function errorDeDescarte(causa: CausaRespaldo): Error {
  if (causa === "tope") return new TopeDeGastoError("gemini", "mes", "Gemini llegó a su tope de gasto.");
  if (causa === "sin_credito") return Object.assign(new Error("Gemini sin crédito prepago"), { status: 402 });
  return Object.assign(new Error("Falta la clave de Gemini"), { name: causa === "sin_clave" ? "SinClaveError" : "Error" });
}

export interface DepsRelevo<R, P, B> {
  inicial: MotorTurno;
  /** Lo guardado en un pedido anterior que se está retomando. */
  retomar?: LoGuardado<P, B> | null;
  responder: (motor: MotorTurno, guardado: LoGuardado<P, B> | null) => Promise<R>;
  /** Clave, crédito y tope de Gemini. null = se puede usar. */
  descarteDeGemini: () => Promise<CausaRespaldo | null>;
  /** Claude de respaldo dentro de su tope. */
  prepararClaude: (o: { causa: CausaRespaldo; restanteMs: number }) => Promise<RespaldoListo>;
  guardadoDelError: (err: unknown) => LoGuardado<P, B> | null;
  alFallar?: (proveedor: ProveedorTurno, err: unknown) => void;
  restanteMs: () => number;
  /** Lo detuvo la persona: no sigue nadie más. */
  detenido?: () => boolean;
}

export interface ResultadoRelevo<R> {
  respuesta: R;
  motor: MotorTurno;
  intentos: IntentoTurno[];
}

/** Corre el turno con su relevo. Lanza `RelevoAgotadoError` si nadie pudo responder. */
export async function correrConRelevo<R, P = unknown, B = unknown>(d: DepsRelevo<R, P, B>): Promise<ResultadoRelevo<R>> {
  const intentos: IntentoTurno[] = [];
  const usados: ProveedorTurno[] = [];
  let motor = d.inicial;
  let guardado = d.retomar ?? null;
  let aviso: string | null = null;
  let llamadas = 0;
  let descarteGemini: CausaRespaldo | null | undefined;

  const pasarAClaude = async (causa: CausaRespaldo): Promise<boolean> => {
    const r = await d.prepararClaude({ causa, restanteMs: d.restanteMs() });
    if (!r.usar) {
      aviso = r.aviso ?? aviso;
      intentos.push({ proveedor: "claude", resultado: "descartado", motivo: r.motivo });
      return false;
    }
    motor = { proveedor: "claude", claude: r.claude, etiqueta: r.etiqueta, aviso: r.aviso, respaldo: true };
    return true;
  };

  if (motor.proveedor === "gemini") {
    descarteGemini = await d.descarteDeGemini();
    if (descarteGemini) {
      intentos.push({ proveedor: "gemini", resultado: "descartado", motivo: descarteGemini });
      usados.push("gemini");
      if (!(await pasarAClaude(descarteGemini))) throw new RelevoAgotadoError(errorDeDescarte(descarteGemini), guardado, aviso, intentos);
    }
  }

  for (;;) {
    llamadas += 1;
    if (!usados.includes(motor.proveedor)) usados.push(motor.proveedor);
    try {
      const respuesta = await d.responder(motor, guardado);
      intentos.push({ proveedor: motor.proveedor, resultado: "respondio", motivo: null });
      return { respuesta, motor, intentos };
    } catch (err) {
      const fallo = motor.proveedor;
      if (d.detenido?.()) throw new RelevoAgotadoError(err, d.guardadoDelError(err) ?? guardado, null, [...intentos, { proveedor: fallo, resultado: "fallo", motivo: "detenido" }]);
      const causa = causaDeRespaldo(err);
      intentos.push({ proveedor: fallo, resultado: "fallo", motivo: causa ?? "error" });
      d.alFallar?.(fallo, err);
      guardado = d.guardadoDelError(err) ?? guardado;
      const decidir = (otroDisponible: boolean | null) =>
        decidirRelevo({ fallo, usados, intentos: llamadas, causa, pasajera: causa !== "tope" && esFallaTransitoria(err), inciertas: guardado?.inciertas.length ?? 0, restanteMs: d.restanteMs(), otroDisponible });
      let paso = decidir(null);
      if (paso.tipo === "otro") {
        let listo: boolean;
        if (paso.proveedor === "claude") listo = await pasarAClaude(causa ?? "caida");
        else {
          descarteGemini = await d.descarteDeGemini();
          listo = !descarteGemini;
          if (descarteGemini) intentos.push({ proveedor: "gemini", resultado: "descartado", motivo: descarteGemini });
          // El agente barato promete «si no se puede, sigue Gemini»: no hace falta avisar de más.
          else motor = { proveedor: "gemini", claude: null, etiqueta: null, aviso: motor.etiqueta ? null : "Claude no pudo terminar: respondió Gemini.", respaldo: !motor.etiqueta };
        }
        if (listo) continue;
        paso = decidir(false);
      }
      if (paso.tipo === "mismo") continue;
      throw new RelevoAgotadoError(err, guardado, aviso, intentos);
    }
  }
}

/**
 * Una lectura que falla por algo pasajero se repite una sola vez, si queda tiempo. Nunca para lo que guarda o manda:
 * ahí no se sabe si la primera entró. Pura salvo la espera.
 */
export async function leerConRepeticion<T>(leer: () => Promise<T>, restanteMs: () => number, esperaMs = 250): Promise<T> {
  try {
    return await leer();
  } catch (err) {
    if ((!esFallaTransitoria(err) && !esFallaDeBase(err)) || restanteMs() < 3_000) throw err;
    await new Promise((r) => setTimeout(r, esperaMs));
    return leer();
  }
}

const CAMPO_DE_DESTINO = /(^|_)id$|^(persona|campana|base|para|clave|sobre|identificar|agente|rol|area|version|que_cambiar)$/;

/** Los identificadores que hay adentro de un objeto (hasta tres niveles), en orden fijo. */
function destinosDe(o: unknown, campo: RegExp, nivel = 0, prefijo = ""): string[] {
  if (!o || typeof o !== "object" || nivel > 2) return [];
  return Object.entries(o as Record<string, unknown>)
    .filter(([k]) => k !== "perfil")
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([k, v]) => ((typeof v === "string" || typeof v === "number") && campo.test(k) ? [`${prefijo}${k}=${String(v).trim().toLowerCase()}`] : destinosDe(v, campo, nivel + 1, `${prefijo}${k}.`)));
}

/** Lo que un modelo puede contar con otras palabras sin que sea otro pedido. */
const PROSA = /^(perfil|temas|motivo|por_que|titulo|resumen)$/;

/** Contenido con las claves en orden, para comparar entero. */
function enOrden(v: unknown, sin?: RegExp): unknown {
  if (Array.isArray(v)) return v.map((x) => enOrden(x));
  if (!v || typeof v !== "object") return v;
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k, x]) => x !== undefined && !sin?.test(k)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, enOrden(x)]));
}

/**
 * Identifica qué guardó una herramienta y sobre qué, para no repetirlo. Si no apunta a nadie (un cambio de menú, un
 * calendario), vale el contenido: dos cambios distintos no son el mismo. Sin datos a la vista: va resumido. Pura.
 */
export function claveDeHecho(nombre: string, args: Record<string, unknown>, perfil: string | null): string {
  const destinos = destinosDe(args, CAMPO_DE_DESTINO).join("|") || JSON.stringify(enOrden(args, PROSA)).replace(/^\{\}$/, "");
  return `${nombre}|${perfil ?? ""}|${destinos ? createHash("sha256").update(destinos).digest("hex").slice(0, 16) : ""}`;
}

const PEDIDO_DE_CODIGO = "pedir_cambio_de_codigo";

/**
 * ¿Esto ya quedó hecho antes en el mismo pedido? El pedido de código es texto libre: el modelo que releva lo escribe
 * con otras palabras, así que alcanza con que haya uno del mismo perfil. Pura.
 */
export function yaHecha(hechas: ReadonlySet<string>, clave: string): boolean {
  if (hechas.has(clave)) return true;
  if (!clave.startsWith(`${PEDIDO_DE_CODIGO}|`)) return false;
  const delPerfil = clave.slice(0, clave.lastIndexOf("|") + 1);
  return [...hechas].some((h) => h.startsWith(delPerfil));
}

/**
 * Segunda red del relevo, al guardar: dos modelos pueden nombrar distinto a la misma persona, pero la propuesta
 * apunta al mismo chat o campaña. Si una que espera el OK es del mismo negocio, tipo y destino, se usa esa; sin
 * destino, solo si el contenido es igual. Una descartada o ya hecha no se reutiliza. Pura.
 */
export function yaGuardada<P extends { tipo: string; detalle?: unknown; rubroId?: string; estado?: string }>(lista: readonly P[], nueva: { tipo: string; rubroId: string; payload: unknown }): P | null {
  const campo = /(^|_)id$|^clave$/;
  const d = destinosDe(nueva.payload, campo).join("|");
  const contenido = d ? "" : JSON.stringify(enOrden(nueva.payload));
  return lista.find((p) => {
    if (p.tipo !== nueva.tipo || p.rubroId !== nueva.rubroId || (p.estado ?? "propuesta") !== "propuesta") return false;
    return destinosDe(p.detalle, campo).join("|") === d && (d !== "" || JSON.stringify(enOrden(p.detalle)) === contenido);
  }) ?? null;
}

/** Lo que se le dice al modelo que releva: qué ya existe, para que siga desde ahí. Vacío si no hay nada. Pura. */
export function bloqueRetomar(g: LoGuardado<{ id: string; titulo: string; estado?: string }, { para: string | null }> | null): string {
  if (!g || (g.propuestas.length === 0 && g.borradores.length === 0 && g.pedidos === 0)) return "";
  return [
    "ESTE PEDIDO YA EMPEZÓ. Lo de abajo ya quedó guardado: no lo crees de nuevo, seguí desde ahí y nombralo en la respuesta.",
    ...g.propuestas.map((p) => `- Propuesta ${p.id}: ${p.titulo}${p.estado && p.estado !== "propuesta" ? ` (${p.estado})` : ""}`),
    ...g.borradores.map((b) => `- Borrador de respuesta${b.para ? ` para ${b.para}` : ""}`),
    ...(g.pedidos > 0 ? [`- ${g.pedidos === 1 ? "Un pedido de código" : `${g.pedidos} pedidos de código`} esperando el permiso del dueño${g.pedidosIds?.length ? ` (${g.pedidosIds.join(", ")})` : ""}`] : []),
  ].join("\n");
}
