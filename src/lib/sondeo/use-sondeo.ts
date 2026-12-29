import { useCallback, useEffect, useRef } from "react";
import { intervaloSondeo, tocaAlVolver, type RitmoSondeo } from "@/lib/sondeo/reglas";

/**
 * Sondeo compartido (11/12 noche, auditoría C8): un `setTimeout` encadenado que
 *  - no consulta con la pestaña oculta y, al volver, se pone al día una vez si ya tocaba;
 *  - nunca superpone dos consultas;
 *  - afloja el ritmo cuando no hay cambios (ver `intervaloSondeo`).
 * `consultar` devuelve true si trajo algo nuevo (así el ritmo vuelve a la base).
 * Devuelve `despertar()`: vuelve el ritmo a la base (por ejemplo, después de enviar un mensaje).
 * `clave` reinicia el sondeo cuando cambia (otra conversación, otros filtros).
 */
export function useSondeo(
  consultar: () => Promise<boolean | void>,
  ritmo: RitmoSondeo,
  opciones: { clave?: string; activo?: boolean; alMontar?: boolean } = {}
): () => void {
  const { clave = "", activo = true, alMontar = false } = opciones;
  const consultarRef = useRef(consultar);
  const ritmoRef = useRef(ritmo);
  useEffect(() => {
    consultarRef.current = consultar;
    ritmoRef.current = ritmo;
  });
  const despertarRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    let enCurso = false;
    let ultima: number | null = null;
    let ultimoCambio = Date.now();
    let reloj: ReturnType<typeof setTimeout> | null = null;
    const intervalo = () => intervaloSondeo(ritmoRef.current, Date.now() - ultimoCambio);
    const programar = () => {
      if (!vivo) return;
      if (reloj) clearTimeout(reloj);
      reloj = setTimeout(correr, intervalo());
    };
    async function correr() {
      reloj = null;
      if (!vivo) return;
      // Pestaña oculta: queda en pausa; `alVolver` la retoma.
      if (document.visibilityState !== "visible") return;
      if (enCurso) return programar();
      enCurso = true;
      try {
        if (await consultarRef.current()) ultimoCambio = Date.now();
      } catch {
        // sin conexión: se reintenta en la próxima vuelta
      } finally {
        enCurso = false;
        ultima = Date.now();
        programar();
      }
    }
    const alVolver = () => {
      if (!vivo || document.visibilityState !== "visible") return;
      if (tocaAlVolver(ultima, Date.now(), intervalo())) void correr();
      else programar();
    };
    despertarRef.current = () => {
      ultimoCambio = Date.now();
      programar();
    };
    document.addEventListener("visibilitychange", alVolver);
    if (alMontar) void correr();
    else programar();
    return () => {
      vivo = false;
      if (reloj) clearTimeout(reloj);
      document.removeEventListener("visibilitychange", alVolver);
      despertarRef.current = () => {};
    };
  }, [activo, clave, alMontar]);

  return useCallback(() => despertarRef.current(), []);
}
