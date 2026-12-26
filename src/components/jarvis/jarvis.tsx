"use client";

import { useCallback, useEffect, useRef } from "react";
import type { SlugPerfil } from "@/lib/marca";
import type { ParteDelDia } from "@/lib/jarvis/parte";
import type { Propuesta } from "@/lib/asistente/eventos";
import { acusarBorrador, tomarBorrador, type Borrador } from "@/lib/cerebro/traspaso";
import { avisarNegocio, cambiarAviso, guardarParteCache, guardarUltimaVisita, leerParteCache, leerParteCerrado, leerUltimaVisita, retirarNegocio } from "@/components/jarvis/almacen";

export interface DatosParte {
  parte: ParteDelDia;
  pendientes: Propuesta[];
  otrasEnAsistente: number;
  /** 25/12: lo que no se pudo leer. Con algo acá no se dice «todo al día». */
  sinLeer?: string[];
}

/**
 * El marco de cada negocio lo monta para decirle a Jarvis de qué negocio es la pantalla (hace falta en
 * /conversacion/ID y /ficha/ID, que no lo dicen en la dirección) y traer su parte del día. No dibuja nada:
 * Jarvis es uno solo, <JarvisGlobal />.
 */
export function Jarvis({ slug, nombrePerfil }: { slug: SlugPerfil; nombrePerfil: string }) {
  const marca = useRef<HTMLSpanElement>(null);
  const traspaso = useRef<Borrador | null>(null);

  // El traspaso se retira recién cuando el pedido ya está escrito en la caja (25/12).
  const alRecibirPedido = useCallback(
    (texto: string) => {
      if (traspaso.current?.texto !== texto) return;
      acusarBorrador(traspaso.current);
      traspaso.current = null;
      cambiarAviso(slug, () => ({ traspaso: null }));
    },
    [slug]
  );

  useEffect(() => {
    const propio = marca.current?.closest<HTMLElement>(".marco-panel")?.style;
    const estilo = Object.fromEntries(Array.from(propio ?? []).filter((v) => v.startsWith("--")).map((v) => [v, propio!.getPropertyValue(v)]));
    avisarNegocio({ slug, nombrePerfil, estilo, datosParte: null, parteVisible: false, traspaso: null, acusar: alRecibirPedido });
    return () => retirarNegocio(slug);
  }, [slug, nombrePerfil, alRecibirPedido]);

  // 19/12: borrador del centro de trabajo (/perfiles#central). Solo lo toma el Jarvis del mismo negocio;
  // queda escrito en la caja para revisarlo y nunca se envía solo.
  useEffect(() => {
    const b = tomarBorrador("Jarvis", slug) ?? traspaso.current;
    if (!b) return;
    traspaso.current = b;
    cambiarAviso(slug, () => ({ traspaso: b.texto }));
  }, [slug, nombrePerfil]);

  // ---- parte del día: se pide solo una vez por sesión (10 min) y se muestra una vez por día
  useEffect(() => {
    let vivo = true;
    const mostrar = (d: DatosParte) => {
      if (vivo) cambiarAviso(slug, () => ({ datosParte: d, parteVisible: leerParteCerrado(slug) !== d.parte.dia }));
    };
    const enCache = leerParteCache(slug, Date.now()) as DatosParte | null;
    if (enCache) {
      mostrar(enCache);
      return () => {
        vivo = false;
      };
    }
    const t = window.setTimeout(async () => {
      try {
        const desde = leerUltimaVisita(slug);
        const res = await fetch(`/api/jarvis/parte?perfil=${slug}${desde ? `&desde=${encodeURIComponent(desde)}` : ""}`);
        if (!res.ok) return;
        const d = (await res.json()) as DatosParte;
        guardarParteCache(slug, d, Date.now());
        guardarUltimaVisita(slug, new Date().toISOString());
        mostrar(d);
      } catch {
        /* sin parte: Jarvis anda igual */
      }
    }, 1200);
    return () => {
      vivo = false;
      window.clearTimeout(t);
    };
  }, [slug, nombrePerfil]);

  return <span ref={marca} hidden />;
}
