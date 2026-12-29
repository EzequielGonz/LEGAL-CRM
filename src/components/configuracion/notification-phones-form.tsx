"use client";

import { clasesBoton } from "@/components/premium/boton";
import { useState } from "react";
import { useRouter } from "next/navigation";

export interface NotificationPhone {
  id: string;
  phone: string;
  label: string | null;
}

export function NotificationPhonesForm({ phones }: { phones: NotificationPhone[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // 20/12: antes se cerraba el formulario y se vaciaban los campos aunque el guardado fallara, sin decir nada.
  const [error, setError] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/notification-phones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, label }),
      });
      if (!res.ok) {
        setError("No se pudo guardar el número. Revisá que tenga el código de país y reintentá.");
        return;
      }
      setPhone("");
      setLabel("");
      setOpen(false);
      router.refresh();
    } catch {
      setError("No se pudo guardar el número: sin conexión. Reintentá.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/notification-phones/${id}`, { method: "DELETE" });
      if (!res.ok) {
        setError("No se pudo quitar el número. Reintentá.");
        return;
      }
      router.refresh();
    } catch {
      setError("No se pudo quitar el número: sin conexión. Reintentá.");
    } finally {
      setDeletingId(null);
      setConfirmando(null);
    }
  }

  return (
    <div>
      <ul className="mb-2 divide-y divide-[var(--e-borde)]">
        {phones.map((p) => (
          <li key={p.id} className="flex items-center justify-between py-2 text-sm">
            <span className="text-[var(--e-texto-2)]">
              {p.phone}
              {p.label && <span className="ml-2 text-xs text-[var(--e-texto-3)]">({p.label})</span>}
            </span>
            {confirmando === p.id ? (
              <span className="flex items-center gap-1">
                <button type="button" onClick={() => handleDelete(p.id)} disabled={deletingId === p.id} aria-busy={deletingId === p.id} className={`tactil ${clasesBoton("secundario", "sm")}`}>
                  {deletingId === p.id ? "Quitando..." : `Sí, quitar ${p.phone}`}
                </button>
                <button type="button" onClick={() => setConfirmando(null)} disabled={deletingId === p.id} className={`tactil ${clasesBoton("fantasma", "sm")}`}>
                  No
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmando(p.id)}
                aria-label={`Quitar el número ${p.phone}`}
                className="tactil inline-flex items-center rounded-lg px-3 text-sm font-medium text-[var(--e-error)] underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
              >
                Quitar
              </button>
            )}
          </li>
        ))}
        {phones.length === 0 && (
          <li className="py-2 text-sm text-[var(--e-texto-3)]">Sin números adicionales cargados.</li>
        )}
      </ul>

      {error ? <p role="alert" className="mb-2 text-sm font-medium text-[var(--e-error)]">{error}</p> : null}

      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className={clasesBoton("secundario", "sm")}>
          + Agregar número
        </button>
      ) : (
        <form onSubmit={handleAdd} className="mt-2 space-y-2 rounded-lg border border-[var(--e-borde)] p-3">
          <label className="block text-sm font-medium text-[var(--e-texto-2)]">
            Teléfono, con código de país
            <input
              required
              inputMode="tel"
              placeholder="5491139435473"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm focus-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
            />
          </label>
          <label className="block text-sm font-medium text-[var(--e-texto-2)]">
            Etiqueta (opcional)
            <input
              placeholder="Ej.: Responsable"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm focus-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
            />
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} aria-busy={saving} className={clasesBoton("secundario", "sm")}>
              Guardar
            </button>
            <button type="button" onClick={() => setOpen(false)} className={clasesBoton("fantasma", "sm")}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
