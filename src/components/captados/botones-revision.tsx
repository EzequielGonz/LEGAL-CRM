"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dialogo } from "@/components/contactos/dialogo";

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

/** Botones por fila de «Revisar captados viejos»: decide el dueño, con confirmación. */
export function BotonesRevision({ perfil, opportunityId, nombre }: { perfil: string; opportunityId: string; nombre: string }) {
  const router = useRouter();
  const [pend, setPend] = useState<Decision | null>(null);
  const [nota, setNota] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function confirmar() {
    if (!pend) return;
    setOcupado(true);
    setError(null);
    const e = await enviar({ perfil, opportunityId, decision: pend, nota: nota.trim() || undefined });
    setOcupado(false);
    if (e) return setError(e);
    setAviso(`${nombre}: ${TEXTO[pend].hecho}`);
    setPend(null);
    router.refresh();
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
      <p role="status" aria-live="polite" className={aviso ? "ct-aviso" : "ct-solo-lector"}>{aviso ?? ""}</p>
      <Dialogo abierto={!!pend} titulo={pend ? `${TEXTO[pend].titulo}: ${nombre}` : ""} onCerrar={() => { if (!ocupado) setPend(null); }}>
        {pend ? (
          <form className="ct-form" onSubmit={(e) => { e.preventDefault(); void confirmar(); }}>
            <p className="ct-ayuda">{TEXTO[pend].explica}</p>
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
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  async function deshacer() {
    if (!window.confirm(`¿Deshacer lo que decidiste sobre ${nombre}? Vuelve a como estaba antes.`)) return;
    setOcupado(true);
    const e = await enviar({ perfil, revisionId, deshacer: true });
    setOcupado(false);
    if (e) return setMensaje({ tipo: "error", texto: e });
    setMensaje({ tipo: "ok", texto: `${nombre}: se deshizo.` });
    router.refresh();
  }
  return (
    <>
      <button type="button" className="pm-boton pm-boton--secundario ct-boton" disabled={ocupado} aria-busy={ocupado} onClick={() => void deshacer()}>
        {ocupado ? "Deshaciendo…" : "Deshacer"}
        <span className="ct-solo-lector">: {nombre}</span>
      </button>
      <span role={mensaje?.tipo === "error" ? "alert" : "status"} aria-live="polite" className={mensaje ? (mensaje.tipo === "error" ? "ct-error" : "ct-aviso") : "ct-solo-lector"}>{mensaje?.texto ?? ""}</span>
    </>
  );
}
