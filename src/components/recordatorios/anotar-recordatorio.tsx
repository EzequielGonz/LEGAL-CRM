"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { cuandoEnPalabras, interpretarRecordatorio, type OrigenRecordatorio } from "@/lib/recordatorios/reglas";
import { AccionesRecordatorio } from "@/components/recordatorios/acciones-recordatorio";
import { useFocoTrasQuitar } from "@/components/recordatorios/use-foco-tras-quitar";

interface Pendiente {
  id: string;
  texto: string;
  vence_at: string;
}

/**
 * Anotar un recordatorio para este contacto, desde la ficha o el chat (05/12, plan B2): se escribe como se
 * dice («llamar el martes 10 h») y antes de guardar se ve cómo se entendió. Debajo, los pendientes de este
 * contacto con «Hecho» y «Posponer». El día que vence aparece en «Hoy».
 */
export function AnotarRecordatorio({ perfil, contactId, conversationId, origen, fraseInicial }: { perfil: string; contactId: string; conversationId?: string | null; origen: OrigenRecordatorio; fraseInicial?: string }) {
  const [frase, setFrase] = useState(fraseInicial ?? "");
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendientes, setPendientes] = useState<Pendiente[] | null>(null);
  const [ahora, setAhora] = useState<Date | null>(null);
  /** Lo que se le lee al lector de pantalla al salir del campo (no en cada tecla). */
  const [anuncio, setAnuncio] = useState("");
  const idCampo = useId();
  const idAyuda = useId();
  const foco = useFocoTrasQuitar();

  useEffect(() => setAhora(new Date()), [frase]);
  const vista = useMemo(() => (ahora && frase.trim() ? interpretarRecordatorio(frase, ahora) : null), [frase, ahora]);

  const cargar = useCallback(async () => {
    try {
      const res = await fetch(`/api/recordatorios?perfil=${encodeURIComponent(perfil)}&contactId=${encodeURIComponent(contactId)}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setPendientes(data.recordatorios ?? []);
    } catch {
      /* La lista es un extra: si falla, el formulario sigue andando. */
    }
  }, [perfil, contactId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const guardar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!vista || vista.error) {
      setError(vista?.error ?? "Escribí qué hay que hacer y cuándo.");
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/recordatorios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil, contactId, conversationId: conversationId ?? null, frase, origen }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? "No se pudo guardar.");
      setFrase("");
      setAnuncio("");
      setAviso(`Anotado: «${data.recordatorio.texto}» · ${cuandoEnPalabras(new Date(data.recordatorio.vence_at), new Date())}. Lo vas a ver en «Hoy» ese día.`);
      void cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
      // «Guardar» se apaga mientras envía y el foco se perdía: vuelve al mensaje o, si falló, al campo.
      window.requestAnimationFrame(() => {
        if (document.activeElement !== document.body) return;
        const campo = document.getElementById(idCampo) as HTMLInputElement | null;
        (campo?.value ? campo : foco.estado.current)?.focus();
      });
    }
  };

  return (
    <section aria-labelledby={`${idCampo}-t`} className="rounded-lg border border-slate-200 px-3 py-3">
      <h3 id={`${idCampo}-t`} className="text-sm font-medium text-slate-600">
        Recordatorio
      </h3>
      <form onSubmit={guardar} className="mt-2 flex flex-wrap items-start gap-2">
        <label htmlFor={idCampo} className="sr-only">
          Qué hay que hacer y cuándo
        </label>
        <input
          id={idCampo}
          type="text"
          value={frase}
          onChange={(e) => {
            setFrase(e.target.value);
            setError(null);
            setAviso(null);
          }}
          maxLength={200}
          placeholder="Ej.: llamar el martes 10 h"
          aria-describedby={idAyuda}
          onBlur={() => {
            // 06/12 (accesibilidad): la interpretación se anuncia al salir del campo. Antes la ayuda tenía
            // aria-live y el lector la repetía con cada tecla.
            if (!vista) return setAnuncio("");
            setAnuncio(vista.error ? vista.error : vista.vence ? `Se va a anotar: ${vista.texto}, ${cuandoEnPalabras(vista.vence, ahora ?? new Date())}.` : "");
          }}
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950"
        />
        <button type="submit" className="btn-gold-sm" disabled={enviando || !frase.trim()}>
          {enviando ? "Guardando…" : "Guardar"}
        </button>
        <p id={idAyuda} className="w-full text-sm text-slate-600">
          {vista && !vista.error && vista.vence ? (
            <>
              Se va a anotar: <strong className="text-slate-950">{vista.texto}</strong> · {cuandoEnPalabras(vista.vence, ahora ?? new Date())}
            </>
          ) : vista?.error ? (
            vista.error
          ) : (
            "Escribilo como lo dirías: «mañana a la tarde mandar el presupuesto», «en 2 horas llamar»."
          )}
        </p>
      </form>
      {error ? (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <p ref={foco.estado} tabIndex={-1} role="status" aria-live="polite" className={aviso ? "mt-1 text-sm text-slate-800" : "sr-only"}>
        {aviso ?? ""}
      </p>
      <p role="status" aria-live="polite" className="sr-only">
        {anuncio}
      </p>
      {pendientes && pendientes.length > 0 ? (
        <ul className="mt-3 divide-y divide-slate-100" aria-label="Recordatorios pendientes de este contacto">
          {pendientes.map((r) => (
            <li key={r.id} ref={foco.fila(r.id)} tabIndex={-1} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0 text-sm text-slate-950">
                <strong>{r.texto}</strong> <span className="text-slate-600">· {cuandoEnPalabras(new Date(r.vence_at), new Date())}</span>
              </span>
              <AccionesRecordatorio
                id={r.id}
                perfil={perfil}
                texto={r.texto}
                alTerminar={(m) => {
                  setAviso(m);
                  // 10/12: el foco pasa a la fila siguiente antes de volver a leer la lista.
                  foco.alQuitar(r.id, pendientes.map((x) => x.id));
                  setPendientes((l) => (l ? l.filter((x) => x.id !== r.id) : l));
                  void cargar();
                }}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
