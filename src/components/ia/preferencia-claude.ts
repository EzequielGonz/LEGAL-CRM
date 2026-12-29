"use client";
/**
 * Preferencia del interruptor «Usar Claude» (11/12, ORDENES 19), por ámbito
 * (jarvis, oficina, cerebro) y por navegador: se guarda en localStorage y en
 * una galleta (así el servidor la lee aunque la pantalla no la mande en el
 * cuerpo, como en la Oficina). Los interruptores del mismo ámbito se
 * sincronizan solos (Jarvis en /asistente y la hoja flotante).
 */
import { useCallback, useEffect, useState } from "react";
import { galletaMotor, leerPedidoMotor, valorGalletaMotor, type AmbitoIA, type PedidoMotor } from "@/lib/ia/eleccion";
import type { OpcionModeloPantalla } from "@/lib/claude/modelos";

const EVENTO = "ia-claude-cambio";
const clave = (a: AmbitoIA) => `ia-claude:${a}`;

export function leerPreferenciaClaude(ambito: AmbitoIA): PedidoMotor {
  if (typeof window === "undefined") return { usar: "gemini", modelo: null, esfuerzo: null };
  try {
    const crudo = JSON.parse(window.localStorage.getItem(clave(ambito)) ?? "null");
    // Modelo y esfuerzo se guardan aunque esté apagado («los del último uso»).
    const guardado = leerPedidoMotor({ usar: "claude", modelo: crudo?.modelo, esfuerzo: crudo?.esfuerzo });
    return { usar: crudo?.usar === "claude" ? "claude" : "gemini", modelo: guardado.modelo, esfuerzo: guardado.esfuerzo };
  } catch {
    return { usar: "gemini", modelo: null, esfuerzo: null };
  }
}

export function guardarPreferenciaClaude(ambito: AmbitoIA, p: PedidoMotor) {
  try {
    window.localStorage.setItem(clave(ambito), JSON.stringify(p));
  } catch {
    /* modo privado: queda solo la galleta */
  }
  document.cookie = `${galletaMotor(ambito)}=${valorGalletaMotor(p)}; path=/; max-age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: ambito }));
}

/** Lo que va en el cuerpo de un pedido (`motor`): undefined con el interruptor apagado. */
export function motorParaEnviar(ambito: AmbitoIA): PedidoMotor | undefined {
  const p = leerPreferenciaClaude(ambito);
  return p.usar === "claude" ? p : undefined;
}

export function usePreferenciaClaude(ambito: AmbitoIA): [PedidoMotor, (p: PedidoMotor) => void] {
  const [pref, setPref] = useState<PedidoMotor>({ usar: "gemini", modelo: null, esfuerzo: null });
  useEffect(() => {
    setPref(leerPreferenciaClaude(ambito));
    const al = (e: Event) => {
      if ((e as CustomEvent).detail === ambito) setPref(leerPreferenciaClaude(ambito));
    };
    window.addEventListener(EVENTO, al);
    return () => window.removeEventListener(EVENTO, al);
  }, [ambito]);
  const cambiar = useCallback((p: PedidoMotor) => {
    guardarPreferenciaClaude(ambito, p);
    setPref(p);
  }, [ambito]);
  return [pref, cambiar];
}

export interface EstadoClaude {
  hayClave: boolean;
  /** Gemini como opción del selector del chat Claude (si hay clave de Gemini). */
  gemini?: (OpcionModeloPantalla & { proveedor: "gemini" }) | null;
  aviso: string | null;
  modelos: OpcionModeloPantalla[];
  predeterminado: string | null;
  /** 11/12: predeterminado del modo Agente (la Opus más nueva, por familia). */
  predeterminadoAgente?: string | null;
  presupuesto: { mensualUsd: number; mesUsd: number; porcentajeMes: number; estado: string; bloquea: boolean; motivo: string; medido: boolean } | null;
}

let _estado: Promise<EstadoClaude> | null = null;

/** Modelos y tope de Claude (una sola lectura por página; `refrescar` la repite). */
export function leerEstadoClaude(refrescar = false): Promise<EstadoClaude> {
  if (!_estado || refrescar) {
    _estado = fetch("/api/claude/modelos", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`respuesta ${r.status}`);
        return r.json();
      })
      .then((d) => ({ hayClave: !!d?.hayClave, gemini: d?.gemini ?? null, aviso: d?.aviso ?? null, modelos: Array.isArray(d?.modelos) ? d.modelos : [], predeterminado: d?.predeterminado ?? null, predeterminadoAgente: d?.predeterminadoAgente ?? null, presupuesto: d?.presupuesto ?? null }))
      .catch(() => {
        _estado = null;
        // 12/12: la clave puede estar bien; lo que falló es la consulta. No se acusa a la clave.
        return { hayClave: true, aviso: "No pude consultar Claude ahora. Probá de nuevo en unos segundos.", modelos: [], predeterminado: null, presupuesto: null };
      });
  }
  return _estado;
}

export function useEstadoClaude(activo = true): [EstadoClaude | null, () => void] {
  const [estado, setEstado] = useState<EstadoClaude | null>(null);
  const cargar = useCallback((refrescar = false) => {
    void leerEstadoClaude(refrescar).then(setEstado);
  }, []);
  useEffect(() => {
    if (activo) cargar();
  }, [activo, cargar]);
  return [estado, () => cargar(true)];
}
