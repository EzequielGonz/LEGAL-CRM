"use client";

import { useState } from "react";
import Link from "next/link";
import { esSlugPerfil } from "@/lib/marca";

/** Dónde están los chats de un perfil (Jurídico usa la bandeja de entrada). */
export function hrefChatsDe(slug: string): string {
  return slug === "juridico" ? "/inbox" : `/panel/${slug}/chats`;
}

export interface BorradorVista {
  para: string | null;
  texto: string;
  /** Perfil del borrador: los botones abren los chats de ese perfil. */
  perfil?: string;
}

/**
 * Tarjeta de un borrador que dejó Jarvis (06/12: una sola para la hoja y para
 * la pantalla de Jarvis). Se copia y se manda a mano desde el chat: no se
 * envía nada solo. Variante «jarvis» (escenario oscuro) o «clasica» (Cerebro y
 * Laboratorio, con los colores del panel).
 */
export function JvBorrador({ b, hrefDefecto, alIr, variante = "jarvis" }: { b: BorradorVista; hrefDefecto?: string; alIr?: () => void; variante?: "jarvis" | "clasica" }) {
  const [copiado, setCopiado] = useState(false);
  const href = b.perfil && esSlugPerfil(b.perfil) ? hrefChatsDe(b.perfil) : hrefDefecto;
  async function copiar() {
    try {
      await navigator.clipboard.writeText(b.texto);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* el navegador no deja copiar: el texto queda a la vista para seleccionarlo */
    }
  }
  const titulo = `Borrador${b.para ? ` para ${b.para}` : ""}`;
  if (variante === "clasica") {
    return (
      <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3">
        <p className="text-sm font-semibold text-slate-900">{titulo}</p>
        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{b.texto}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copiar}
            className="inline-flex min-h-[44px] items-center rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            {copiado ? "Copiado" : "Copiar"}
          </button>
          {href && (
            <Link prefetch={false} href={href} onClick={alIr} className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 hover:border-slate-300">
              Abrir los chats
            </Link>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-600">
          <span role="status">{copiado ? "Copiado. " : ""}</span>No se envió nada: lo mandás vos desde el chat.
        </p>
      </div>
    );
  }
  return (
    <div className="jv-tarjeta jv-borrador">
      <p className="jv-tarjeta-titulo">{titulo}</p>
      <p className="jv-tarjeta-texto jv-borrador-texto">{b.texto}</p>
      <div className="jv-fila-botones">
        <button type="button" className="jv-boton jv-boton-acento" onClick={copiar}>
          {copiado ? "Copiado" : "Copiar"}
        </button>
        {href && (
          <Link prefetch={false} href={href} onClick={alIr} className="jv-boton">
            Abrir los chats
          </Link>
        )}
      </div>
      <p className="jv-nota-chica">
        <span role="status">{copiado ? "Copiado. " : ""}</span>No se envió nada: lo mandás vos desde el chat.
      </p>
    </div>
  );
}
