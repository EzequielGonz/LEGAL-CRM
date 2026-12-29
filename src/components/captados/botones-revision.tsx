"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Dialogo } from "@/components/contactos/dialogo";

/** Ids de los títulos de la vista «Revisar captados viejos» (reciben el foco después de refrescar). */
export const TITULO_REVISAR = "cp-revisar";
export const TITULO_DECIDIDAS = "cp-decididas";

type Anuncio = { tipo: "ok" | "error"; texto: string };
type Avisar = (anuncio: Anuncio, foco?: string) => void;

const AvisosRevision = createContext<Avisar | null>(null);

/**
 * Región de avisos de toda la vista, fuera de las filas: al decidir, la fila se va de la lista
 * con el refresco y el aviso se perdería con ella. Los avisos quedan acá (siempre montados, así
 * el lector de pantalla los lee) y, cuando termina el refresco, el foco va al título de la sección
 * para que el teclado no quede en la nada.
 */
export function RegionAvisosRevision({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [anuncio, setAnuncio] = useState<Anuncio | null>(null);
  const [refrescando, startTransition] = useTransition();
  const foco = useRef<string | null>(null);

  const avisar = useCallback<Avisar>(
    (a, destino) => {
      setAnuncio(a);
      if (a.tipo === "ok") {
        foco.current = destino ?? TITULO_REVISAR;
        startTransition(() => router.refresh());
      }
    },
    [router]
  );

  useEffect(() => {
    if (refrescando || !foco.current) return;
    const destino = document.getElementById(foco.current) ?? document.getElementById(TITULO_REVISAR);
    foco.current = null;
    destino?.focus();
  }, [refrescando]);

  return (
    <AvisosRevision.Provider value={avisar}>
      <p role="status" aria-live="polite" className={anuncio?.tipo === "ok" ? "ct-aviso" : "ct-solo-lector"}>
        {anuncio?.tipo === "ok" ? anuncio.texto : ""}
      </p>
      <p role="alert" className={anuncio?.tipo === "error" ? "ct-error" : "ct-solo-lector"}>
        {anuncio?.tipo === "error" ? anuncio.texto : ""}
      </p>
      {children}
    </AvisosRevision.Provider>
  );
}

/** Sin la región (no debería pasar), al menos refresca la lista. */
function useAvisar(): Avisar {
  const avisar = useContext(AvisosRevision);
  const router = useRouter();
  return useCallback<Avisar>(
    (a, destino) => {
      if (avisar) return avisar(a, destino);
      if (a.tipo === "ok") router.refresh();
    },
    [avisar, router]
  );
}

type Decision = "interesado" | "confirmado";

const TEXTO: Record<Decision, { boton: string; titulo: string; explica: string; hecho: string }> = {
  interesado: {
    boton: "Pasar a Interesado",
    titulo: "Pasar a Interesado",
    explica: "Deja de contar como captado y se suspende el aviso de la llamada. No se borra nada y lo podés deshacer.",
    hecho: "Pasó a Interesado.",
  },
  confirmado: {
    boton: "Confirmar captado",
    titulo: "Confirmar captado",
    explica: "Queda como captado: confirmás que pidió o aceptó la llamada. Lo podés deshacer.",
    hecho: "Quedó confirmado como captado.",
  },
};

async function enviar(cuerpo: Record<string, unknown>): Promise<string | null> {
  try {
    const res = await fetch("/api/captados/revision", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    if (res.ok) return null;
    const j = await res.json().catch(() => ({}));
    return typeof j?.error === "string" ? j.error : "No se pudo guardar. Probá de nuevo.";
  } catch {
    return "Sin conexión. Probá de nuevo.";
  }
}

/** Lo que pasa con un derivado que pasa a Interesado (se muestra en la fila y en el diálogo). */
export const AVISO_DERIVADO =
  "Ya se le pasó al profesional. Si pasa a Interesado sigue derivado, pero deja de contar en «Derivados». Si lo deshacés, vuelve a contar.";

/** Botones por fila de «Revisar captados viejos»: decide el dueño, con confirmación. */
export function BotonesRevision({ perfil, opportunityId, nombre, derivado = false }: { perfil: string; opportunityId: string; nombre: string; derivado?: boolean }) {
  const avisar = useAvisar();
  const [pend, setPend] = useState<Decision | null>(null);
  const [nota, setNota] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmar() {
    if (!pend) return;
    setOcupado(true);
    setError(null);
    const e = await enviar({ perfil, opportunityId, decision: pend, nota: nota.trim() || undefined });
    setOcupado(false);
    if (e) return setError(e);
    const hecho = TEXTO[pend].hecho;
    setPend(null);
    avisar({ tipo: "ok", texto: `${nombre}: ${hecho}` }, TITULO_REVISAR);
  }

  return (
    <>
      <div className="ct-acciones-fila">
        <button type="button" className="pm-boton pm-boton--secundario ct-boton" onClick={() => { setNota(""); setError(null); setPend("interesado"); }}>
          {TEXTO.interesado.boton}
          <span className="ct-solo-lector">: {nombre}</span>
        </button>
        <button type="button" className="pm-boton pm-boton--primario ct-boton" onClick={() => { setNota(""); setError(null); setPend("confirmado"); }}>
          {TEXTO.confirmado.boton}
          <span className="ct-solo-lector">: {nombre}</span>
        </button>
      </div>
      <Dialogo abierto={!!pend} titulo={pend ? `${TEXTO[pend].titulo}: ${nombre}` : ""} onCerrar={() => { if (!ocupado) setPend(null); }}>
        {pend ? (
          <form className="ct-form" onSubmit={(e) => { e.preventDefault(); void confirmar(); }}>
            <p className="ct-ayuda">{TEXTO[pend].explica}</p>
            {pend === "interesado" && derivado ? <p className="ct-ayuda cp-derivado">{AVISO_DERIVADO}</p> : null}
            <label className="ct-campo">
              <span>Nota (opcional)</span>
              <textarea className="ct-input" rows={3} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} placeholder={pend === "confirmado" ? "Por ejemplo: lo llamé y pidió la reunión" : "Por ejemplo: solo pidió el precio"} />
            </label>
            {error ? <p role="alert" className="ct-error">{error}</p> : null}
            <div className="ct-acciones">
              <button type="button" className="pm-boton pm-boton--secundario" disabled={ocupado} onClick={() => setPend(null)}>Cancelar</button>
              <button type="submit" className="pm-boton pm-boton--primario" disabled={ocupado} aria-busy={ocupado}>{ocupado ? "Guardando…" : TEXTO[pend].boton}</button>
            </div>
          </form>
        ) : null}
      </Dialogo>
    </>
  );
}

/** «Deshacer» de una decisión ya tomada en la revisión. */
export function BotonDeshacer({ perfil, revisionId, nombre }: { perfil: string; revisionId: string; nombre: string }) {
  const avisar = useAvisar();
  const [ocupado, setOcupado] = useState(false);
  async function deshacer() {
    if (!window.confirm(`¿Deshacer lo que decidiste sobre ${nombre}? Vuelve a como estaba antes.`)) return;
    setOcupado(true);
    const e = await enviar({ perfil, revisionId, deshacer: true });
    setOcupado(false);
    if (e) return avisar({ tipo: "error", texto: `${nombre}: ${e}` });
    // La fila se va de «Lo que ya decidiste»; el foco vuelve a esa sección (o a la de arriba si quedó vacía).
    avisar({ tipo: "ok", texto: `${nombre}: se deshizo y volvió a «por revisar».` }, TITULO_DECIDIDAS);
  }
  return (
    <button type="button" className="pm-boton pm-boton--secundario ct-boton" disabled={ocupado} aria-busy={ocupado} onClick={() => void deshacer()}>
      {ocupado ? "Deshaciendo…" : "Deshacer"}
      <span className="ct-solo-lector">: {nombre}</span>
    </button>
  );
}
