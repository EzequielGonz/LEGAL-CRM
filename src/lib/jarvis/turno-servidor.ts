/**
 * Un pedido a Jarvis de punta a punta (25/12, plan páginas 19 y 29). Lo usan las dos rutas (/api/jarvis/mensaje y
 * /api/asistente/general) para que el relevo, las restricciones, la ficha y el gasto sean uno solo.
 *
 * Las reglas están en módulos puros: `restricciones`, `relevo` y `ficha`. Acá solo se conectan con la base y los
 * proveedores. No ejecuta acciones: lo que cambia algo sigue saliendo como propuesta con su «¿Lo hago?».
 */
import { randomUUID } from "node:crypto";
import type { GuardadoJarvis, MensajeAsistente, RespuestaJarvis } from "@/lib/asistente/motor";
import { parcialesDelError } from "@/lib/asistente/motor";
import { marcarSinCreditoIA } from "@/lib/ia/credito-servidor";
import type { MotorResuelto } from "@/lib/ia/motor";
import { rubroDelAlcance, type AlcanceJarvis } from "@/lib/jarvis/alcance";
import { cerrarFicha, leerSeguir } from "@/lib/jarvis/ficha";
import { abrirFicha, cargarLoHecho, guardarCierre } from "@/lib/jarvis/ficha-servidor";
import { correrConRelevo, RelevoAgotadoError, type IntentoTurno, type MotorTurno } from "@/lib/jarvis/relevo";
import { ETIQUETA_USO_BARATO, type CausaRespaldo } from "@/lib/jarvis/respaldo";
import { prepararRespaldo, resolverClaudeBarato } from "@/lib/jarvis/respaldo-servidor";
import { PLAZO_RUTA_MS } from "@/lib/jarvis/sin-ia";
import { armarPermiso, leerRestricciones, type PermisoTurno } from "@/lib/jarvis/restricciones";

export interface TurnoAbierto {
  id: string;
  alcance: AlcanceJarvis;
  permiso: PermisoTurno;
  retomar: GuardadoJarvis | null;
  /** La ficha se guarda mientras el modelo piensa; al cerrar se espera. */
  ficha: Promise<boolean>;
}

/**
 * Abre el pedido: calcula permiso y restricciones con la charla ENTERA (antes de recortarla para el modelo) y, si se
 * sigue uno anterior, trae lo que ya quedó guardado. Lanza si no se puede saber qué había: seguir a ciegas duplicaría.
 */
export async function abrirTurno(o: { body: any; alcance: AlcanceJarvis; charla: MensajeAsistente[]; prepararPorDefecto?: boolean }): Promise<TurnoAbierto> {
  const rubroId = rubroDelAlcance(o.alcance);
  const seguir = leerSeguir(o.body?.seguir);
  const hecho = seguir ? await cargarLoHecho<GuardadoJarvis["borradores"][number]>(seguir, rubroId) : null;
  const permiso = armarPermiso(o.charla, { previas: [...leerRestricciones(o.body?.restricciones), ...(hecho?.restricciones ?? [])], prepararPorDefecto: o.prepararPorDefecto });
  const id = seguir?.id ?? randomUUID();
  const objetivo = o.charla[o.charla.length - 1]?.texto ?? "";
  return { id, alcance: o.alcance, permiso, retomar: hecho?.guardado ?? null, ficha: abrirFicha({ id, rubroId, objetivo, restricciones: permiso.restricciones, sigue: !!seguir }).catch(() => false) };
}

/** Con quién empieza: Claude si lo pidió y se puede, el agente barato para lo sencillo, y si no Gemini. */
export async function motorInicial(resuelto: MotorResuelto, usarBarato: boolean): Promise<MotorTurno> {
  if (resuelto.motor === "claude") return { proveedor: "claude", claude: resuelto.claude, etiqueta: null, aviso: resuelto.aviso, respaldo: false };
  if (usarBarato) {
    const b = await resolverClaudeBarato();
    if (b.ok) return { proveedor: "claude", claude: b.claude, etiqueta: ETIQUETA_USO_BARATO, aviso: b.avisoTope, respaldo: false };
  }
  return { proveedor: "gemini", claude: null, etiqueta: null, aviso: resuelto.aviso, respaldo: false };
}

/** El reloj de un pedido: una sola hora límite para todos los intentos, sea cual sea el modelo. */
export function relojDelTurno(t0: number): { venceEn: number; restanteMs: () => number } {
  const venceEn = t0 + PLAZO_RUTA_MS;
  return { venceEn, restanteMs: () => venceEn - Date.now() };
}

/** Lo que la ruta suma a su respuesta para que la pantalla pueda seguir el mismo pedido. */
export interface DatosDelPedido {
  pedido: { id: string; estado: string; propuestas: string[]; hechas: string[]; pedidos: number };
  restricciones: string[];
}

export async function cerrarTurno(t: TurnoAbierto, o: { respondio: boolean; guardado: GuardadoJarvis | null; intentos: IntentoTurno[] }): Promise<DatosDelPedido> {
  const cierre = cerrarFicha(o);
  if (await t.ficha) await guardarCierre(t.id, cierre);
  const { propuestas, hechas, inciertas, pedidos } = cierre.referencias;
  return { pedido: { id: t.id, estado: cierre.estado, propuestas, hechas: [...hechas, ...inciertas], pedidos }, restricciones: t.permiso.restricciones.map((r) => r.texto) };
}

/** Corre el pedido con su relevo. Lanza `RelevoAgotadoError` si ningún proveedor pudo. */
export function correrTurno(t: TurnoAbierto, o: { inicial: MotorTurno; /** Clave, tope y crédito de Gemini, que controla la ruta. */ descarteDeGemini: () => Promise<CausaRespaldo | null>; restanteMs: () => number; responder: (motor: MotorTurno, retomar: GuardadoJarvis | null) => Promise<RespuestaJarvis> }) {
  return correrConRelevo<RespuestaJarvis, GuardadoJarvis["propuestas"][number], GuardadoJarvis["borradores"][number]>({
    inicial: o.inicial,
    retomar: t.retomar,
    responder: o.responder,
    descarteDeGemini: o.descarteDeGemini,
    // Lo guardado no frena el relevo: pasa con su identificador. Lo incierto sí, y lo decide `decidirRelevo`.
    prepararClaude: ({ causa, restanteMs }) => prepararRespaldo({ causa, yaEsClaude: false, hayGuardado: false, restanteMs }),
    guardadoDelError: (err) => parcialesDelError(err),
    alFallar: (proveedor, err) => {
      console.error(`[jarvis] ${proveedor === "gemini" ? "Gemini" : "Claude"} no pudo responder:`, (err as Error)?.message ?? err);
      // El 402 se anota igual (Hoy y Salud lo muestran, y por 15 minutos no se vuelve a llamar).
      if (proveedor === "gemini") void marcarSinCreditoIA(err).catch(() => {});
    },
    restanteMs: o.restanteMs,
  });
}

/** Desarma la falla final: qué la causó, qué quedó guardado y con quién se intentó. */
export function fallaDelTurno(err: unknown): { causa: unknown; guardado: GuardadoJarvis | null; aviso: string | null; intentos: IntentoTurno[] } {
  if (err instanceof RelevoAgotadoError) return { causa: err.causa, guardado: err.guardado as GuardadoJarvis | null, aviso: err.aviso, intentos: err.intentos };
  return { causa: err, guardado: parcialesDelError(err), aviso: null, intentos: [] };
}
