"use client";

/**
 * Datos de la lista de Chats (25/12, plano 04 · 4B): la lista del grupo abierto y las cifras de los grupos. Las
 * reglas (qué respuesta vale, qué se sabe del total) están en `estado.ts`; acá, solo la red y el ritmo.
 */
import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch } from "react";
import type { DireccionChats } from "@/lib/chats/direccion";
import type { GrupoChats, RespuestaConteos } from "@/lib/chats/tipos";
import type { SlugPerfil } from "@/lib/marca";
import { firmaDe } from "@/lib/sondeo/reglas";
import { useSondeo } from "@/lib/sondeo/use-sondeo";
import {
  estadoInicial, leerConteos, leerGrupo, leerTodas, pedidoDe, pideTotal, reducir, totalConocido, urlDeConteos, vistaDe,
  pieDe, type Accion, type DatosLista, type Estado, type Falla, type TotalConocido,
} from "./estado";

/** 15 s mientras hay movimiento; si no cambia, 30 y 60 s. Quieta con la pestaña oculta. */
const RITMO_LISTA = { baseMs: 15_000, quietoMs: 30_000, dormidoMs: 60_000 };
const RITMO_CONTEOS = { baseMs: 60_000, quietoMs: 60_000, dormidoMs: 60_000 };

/**
 * Al abrir un chat cambia la ruta y el panel vuelve a montar la lista (`EntradaContenido`). Con esto reaparece
 * como estaba, en vez de cargar de cero en cada chat. Solo se escribe en el navegador y dura un minuto.
 */
const VIGENCIA_MS = 60_000;
const memoria = new Map<string, { valor: unknown; en: number }>();
function recordar(clave: string, valor: unknown) {
  if (memoria.size > 40) memoria.clear();
  memoria.set(clave, { valor, en: Date.now() });
}
function recordado<T>(clave: string): T | null {
  const m = memoria.get(clave);
  return m && Date.now() - m.en < VIGENCIA_MS ? (m.valor as T) : null;
}

class SesionVencida extends Error {}
const fallaDe = (e: unknown): Falla => (e instanceof SesionVencida ? "sesion" : "red");

async function pedirJson(url: string, signal: AbortSignal): Promise<unknown> {
  const r = await fetch(url, { cache: "no-store", signal });
  if (r.status === 401) throw new SesionVencida();
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** Un pedido por vez: el nuevo corta al anterior, y una respuesta que igual llegue tarde no se usa. */
function usePedidos<T>(clave: string) {
  const [estado, despachar] = useReducer(reducir<T>, clave, (c) => estadoInicial<T>(c, recordado<T>(c)));
  const numero = useRef(0);
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), [clave]);
  const empezar = useCallback((c: string) => {
    control.current?.abort();
    const propio = (control.current = new AbortController());
    const n = ++numero.current;
    despachar({ tipo: "pedir", clave: c, numero: n, recordado: recordado<T>(c) });
    return { n, signal: propio.signal, vigente: () => n === numero.current && !propio.signal.aborted };
  }, []);
  return { vista: vistaDe(estado, clave, recordado<T>(clave)), despachar: despachar as Dispatch<Accion<T>>, empezar };
}

export function useListaChats({ perfil, direccion, alElegirGrupo, alCambiar }: {
  perfil: SlugPerfil;
  direccion: DireccionChats;
  /** El servidor eligió con qué grupo abrir. */
  alElegirGrupo: (grupo: GrupoChats) => void;
  /** La lista que ya se veía cambió: las cifras también. */
  alCambiar: () => void;
}): { vista: Estado<DatosLista>; pie: DatosLista | null; recargar: () => void } {
  const pedido = pedidoDe(perfil, direccion);
  const { vista, despachar, empezar } = usePedidos<DatosLista>(pedido.url);
  const total = useRef<TotalConocido | null>(null);
  const [ultimo, setUltimo] = useState<{ filtros: string; datos: DatosLista } | null>(null);
  /** La lista que ya vino con `grupo=auto`: al escribirse la dirección no se pide otra vez. */
  const yaVino = useRef<string | null>(null);

  const consultar = async (): Promise<boolean> => {
    const vino = yaVino.current;
    yaVino.current = null;
    if (vino === pedido.url) return false;
    const { n, signal, vigente } = empezar(pedido.url);
    try {
      let datos: DatosLista | null;
      if (pedido.grupo === "todas") {
        const contar = pideTotal(total.current, pedido.filtros);
        const cuerpo = await pedirJson(contar ? pedido.url : `${pedido.url}&sin_total=1`, signal);
        if (!vigente()) return false;
        total.current = totalConocido((cuerpo as { total?: unknown } | null)?.total, pedido.filtros, total.current);
        datos = leerTodas(pedido, cuerpo, total.current);
      } else {
        datos = leerGrupo(pedido, await pedirJson(pedido.url, signal));
        if (!vigente()) return false;
      }
      if (!datos) throw new Error("respuesta que no es de esta lista");
      const elegido = pedido.grupo === "auto" ? (datos.grupo as GrupoChats) : null;
      const claveFinal = elegido ? pedidoDe(perfil, { ...direccion, grupo: elegido }).url : pedido.url;
      const antes = vista.datos;
      recordar(claveFinal, datos);
      despachar({ tipo: "llego", clave: pedido.url, numero: n, datos, claveFinal });
      setUltimo({ filtros: pedido.filtros, datos });
      if (elegido) {
        yaVino.current = claveFinal;
        alElegirGrupo(elegido);
      }
      const cambio = !antes || firmaDe(antes) !== firmaDe(datos);
      if (cambio && antes) alCambiar();
      return cambio;
    } catch (e) {
      if (vigente()) despachar({ tipo: "fallo", clave: pedido.url, numero: n, falla: fallaDe(e) });
      return false;
    }
  };
  useSondeo(consultar, RITMO_LISTA, { clave: pedido.url, alMontar: true });

  return { vista, pie: pieDe(vista.datos, ultimo, pedido), recargar: () => void consultar() };
}

export function useConteos(perfil: SlugPerfil, penal: boolean): { vista: Estado<RespuestaConteos>; recargar: () => void } {
  const url = urlDeConteos(perfil, penal);
  const { vista, despachar, empezar } = usePedidos<RespuestaConteos>(url);
  const consultar = useCallback(async (): Promise<void> => {
    const { n, signal, vigente } = empezar(url);
    try {
      const datos = leerConteos(perfil, await pedirJson(url, signal));
      if (!vigente()) return;
      if (!datos) throw new Error("conteos de otro negocio");
      recordar(url, datos);
      despachar({ tipo: "llego", clave: url, numero: n, datos });
    } catch (e) {
      if (vigente()) despachar({ tipo: "fallo", clave: url, numero: n, falla: fallaDe(e) });
    }
  }, [url, perfil, empezar, despachar]);
  useSondeo(consultar, RITMO_CONTEOS, { clave: url, alMontar: true });
  return { vista, recargar: useCallback(() => void consultar(), [consultar]) };
}
